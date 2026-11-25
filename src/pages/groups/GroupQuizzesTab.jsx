import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ClipboardList, Plus, ArrowLeft, CheckCircle2, XCircle, Trophy,
  Plus as PlusIcon, Trash2, Play, ListChecks,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/hooks';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupQuizzesTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [view, setView] = useState('list');

  async function loadQuizzes() {
    setLoading(true);

    // 1. Fetch quizzes directly for this group
    const { data: quizzesData, error: quizzesError } = await supabase
      .from('quizzes')
      .select('*')
      .eq('group_id', group.id)
      .order('created_at', { ascending: false });

    if (quizzesError) {
      console.error('Error fetching quizzes:', quizzesError);
      setLoading(false);
      return;
    }

    if (!quizzesData || quizzesData.length === 0) {
      console.log('No quizzes found for group.id:', group.id);
      setQuizzes([]);
      setLoading(false);
      return;
    }

    // 2. Fetch profile details for creator safely
    const quizzesWithProfiles = await Promise.all(
      quizzesData.map(async (q) => {
        let profile = null;
        const creatorId = q.creator_id || q.user_id; // Check both potential creator keys
        if (creatorId) {
          const { data: pData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', creatorId)
            .maybeSingle();
          profile = pData;
        }
        return { ...q, profile };
      })
    );

    setQuizzes(quizzesWithProfiles);
    setLoading(false);
  }

  useEffect(() => {
    if (group?.id) {
      loadQuizzes();
    }
  }, [group?.id]);

  if (activeQuiz && view === 'take') {
    return (
      <QuizPlayer
        quiz={activeQuiz}
        userId={user?.id || ''}
        onDone={() => setView('result')}
        onBack={() => {
          setActiveQuiz(null);
          setView('list');
        }}
      />
    );
  }

  if (activeQuiz && view === 'leaderboard') {
    return (
      <QuizLeaderboard
        quiz={activeQuiz}
        onBack={() => {
          setActiveQuiz(null);
          setView('list');
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Quizzes</h3>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> Create Quiz
        </button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading quizzes...</div>
      ) : quizzes.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={ClipboardList}
            title="No quizzes yet"
            description="Create a quiz to test your group's knowledge and track progress with leaderboards"
            action={
              <button onClick={() => setShowCreate(true)} className="btn-primary">
                <Plus size={16} /> Create Quiz
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quizzes.map((q) => (
            <div key={q.id} className="card-hover p-4 flex flex-col">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
                  <ClipboardList size={22} className="text-brand-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink-900 truncate">{q.title}</p>
                  <p className="text-xs text-ink-500 mt-0.5">
                    {q.subject || 'General'} · {formatRelativeTime(q.created_at)}
                  </p>
                </div>
              </div>
              {q.description && (
                <p className="text-sm text-ink-600 line-clamp-2 mb-3">{q.description}</p>
              )}
              <div className="flex items-center justify-between mt-auto pt-3 border-t border-ink-100">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Avatar
                    name={q.profile?.full_name || ''}
                    url={q.profile?.avatar_url}
                    size="xs"
                  />
                  <span className="text-xs text-ink-500 truncate">
                    {q.profile?.full_name || 'Member'}
                  </span>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => {
                      setActiveQuiz(q);
                      setView('leaderboard');
                    }}
                    className="p-1.5 rounded-lg text-ink-400 hover:bg-warning-50 hover:text-warning-600 transition-colors"
                    title="Leaderboard"
                  >
                    <Trophy size={16} />
                  </button>
                  <button
                    onClick={() => {
                      setActiveQuiz(q);
                      setView('take');
                    }}
                    className="p-1.5 rounded-lg text-ink-400 hover:bg-brand-50 hover:text-brand-600 transition-colors"
                    title="Take quiz"
                  >
                    <Play size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateQuizModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        groupId={group?.id}
        userId={user?.id || ''}
        onCreated={() => {
          setShowCreate(false);
          loadQuizzes();
        }}
      />
    </div>
  );
}

function QuizPlayer({ quiz, userId, onDone, onBack }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    supabase
      .from('quiz_questions')
      .select('*')
      .eq('quiz_id', quiz.id)
      .then(({ data, error }) => {
        if (error) console.error('Error fetching questions:', error);
        setQuestions(data || []);
        setLoading(false);
      });
  }, [quiz.id]);

  async function submit() {
    let s = 0;
    questions.forEach((q) => {
      const ans = answers[q.id]?.trim().toLowerCase();
      if (ans && ans === q.correct_answer?.trim().toLowerCase()) s += q.points || 1;
    });
    const t = questions.reduce((sum, q) => sum + (q.points || 1), 0);
    setScore(s);
    setTotal(t);
    setSubmitted(true);

    await supabase
      .from('quiz_attempts')
      .insert({ quiz_id: quiz.id, user_id: userId, answers, score: s, total: t });
    
    await logActivity(quiz.group_id, userId, 'quiz_completed', quiz.id);
  }

  if (loading) return <div className="text-center py-8"><Spinner size={24} /></div>;

  if (submitted) {
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="card p-8 text-center">
          <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center mb-4 ${pct >= 70 ? 'bg-success-100' : 'bg-warning-100'}`}>
            <Trophy size={32} className={pct >= 70 ? 'text-success-600' : 'text-warning-600'} />
          </div>
          <h2 className="text-2xl font-bold text-ink-900">Quiz Complete!</h2>
          <p className="text-lg text-ink-600 mt-2">
            You scored <span className="font-bold text-brand-600">{score}</span> out of {total}
          </p>
          <p className="text-sm text-ink-500 mt-1">{pct}% correct</p>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3">Review Answers</h3>
          <div className="space-y-3">
            {questions.map((q, i) => {
              const userAns = answers[q.id] || 'No answer';
              const correct = userAns.trim().toLowerCase() === q.correct_answer?.trim().toLowerCase();
              return (
                <div key={q.id} className="p-3 rounded-xl border border-ink-100">
                  <div className="flex items-start gap-2">
                    {correct ? (
                      <CheckCircle2 size={18} className="text-success-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle size={18} className="text-error-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900">{i + 1}. {q.question}</p>
                      <p className="text-sm text-ink-600 mt-1">
                        Your answer: <span className={correct ? 'text-success-600 font-medium' : 'text-error-600'}>{userAns}</span>
                      </p>
                      {!correct && (
                        <p className="text-sm text-success-600 mt-0.5">Correct answer: {q.correct_answer}</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <button onClick={onBack} className="btn-secondary w-full">
          <ArrowLeft size={16} /> Back to Quizzes
        </button>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="card p-8 text-center">
          <p className="text-ink-500">This quiz has no questions yet.</p>
        </div>
        <button onClick={onBack} className="btn-secondary w-full">
          <ArrowLeft size={16} /> Back
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-700">
        <ArrowLeft size={16} /> Back to Quizzes
      </button>
      <div className="card p-5">
        <h1 className="text-xl font-bold text-ink-900">{quiz.title}</h1>
        <p className="text-sm text-ink-500">
          {questions.length} questions · {questions.reduce((s, q) => s + (q.points || 1), 0)} total points
        </p>
      </div>
      <div className="space-y-3">
        {questions.map((q, i) => (
          <div key={q.id} className="card p-4">
            <p className="font-medium text-ink-900 mb-3">{i + 1}. {q.question}</p>
            {q.type === 'multiple_choice' && (q.options || []).map((opt, j) => (
              <label key={j} className="flex items-center gap-2 p-2 rounded-lg hover:bg-ink-50 cursor-pointer">
                <input
                  type="radio"
                  name={`q-${q.id}`}
                  value={opt}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  className="accent-brand-600"
                />
                <span className="text-sm text-ink-700">{opt}</span>
              </label>
            ))}
            {q.type === 'true_false' && (
              <div className="flex gap-3">
                {['True', 'False'].map((opt) => (
                  <label key={opt} className="flex-1 flex items-center justify-center gap-2 p-2.5 rounded-lg border border-ink-200 hover:bg-ink-50 cursor-pointer">
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      value={opt}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      className="accent-brand-600"
                    />
                    <span className="text-sm text-ink-700">{opt}</span>
                  </label>
                ))}
              </div>
            )}
            {q.type === 'short_answer' && (
              <input
                type="text"
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                className="input"
                placeholder="Type your answer..."
              />
            )}
          </div>
        ))}
      </div>
      <button onClick={submit} className="btn-primary w-full">
        <ListChecks size={18} /> Submit Quiz
      </button>
    </div>
  );
}

function QuizLeaderboard({ quiz, onBack }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLeaderboard() {
      const { data, error } = await supabase
        .from('quiz_attempts')
        .select('*')
        .eq('quiz_id', quiz.id)
        .order('score', { ascending: false });

      if (error) {
        console.error('Error fetching attempts:', error);
        setLoading(false);
        return;
      }

      // Filter best attempt per user & fetch profile safely
      const best = {};
      (data || []).forEach((a) => {
        if (!best[a.user_id] || a.score > best[a.user_id].score) best[a.user_id] = a;
      });

      const attemptsList = Object.values(best).sort((a, b) => b.score - a.score);

      const attemptsWithProfiles = await Promise.all(
        attemptsList.map(async (a) => {
          let profile = null;
          if (a.user_id) {
            const { data: pData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', a.user_id)
              .maybeSingle();
            profile = pData;
          }
          return { ...a, profile };
        })
      );

      setAttempts(attemptsWithProfiles);
      setLoading(false);
    }

    loadLeaderboard();
  }, [quiz.id]);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-700">
        <ArrowLeft size={16} /> Back to Quizzes
      </button>
      <div className="card p-5">
        <div className="flex items-center gap-3">
          <Trophy size={24} className="text-warning-500" />
          <div>
            <h2 className="text-lg font-bold text-ink-900">Leaderboard</h2>
            <p className="text-sm text-ink-500">{quiz.title}</p>
          </div>
        </div>
      </div>
      {loading ? (
        <div className="text-center py-8"><Spinner size={24} /></div>
      ) : attempts.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-ink-500">No attempts yet. Be the first to take this quiz!</p>
        </div>
      ) : (
        <div className="card divide-y divide-ink-100">
          {attempts.map((a, i) => (
            <div key={a.id} className="flex items-center gap-3 p-4">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                i === 0 ? 'bg-warning-100 text-warning-700' :
                i === 1 ? 'bg-ink-200 text-ink-700' :
                i === 2 ? 'bg-accent-100 text-accent-700' : 'bg-ink-50 text-ink-500'
              }`}>
                {i + 1}
              </div>
              <Avatar name={a.profile?.full_name || ''} url={a.profile?.avatar_url} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-ink-900 truncate">{a.profile?.full_name || 'Member'}</p>
                <p className="text-xs text-ink-500">{formatRelativeTime(a.created_at)}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-brand-600">{a.score}/{a.total}</p>
                <p className="text-xs text-ink-400">{a.total > 0 ? Math.round((a.score / a.total) * 100) : 0}%</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateQuizModal({ open, onClose, groupId, userId, onCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [questions, setQuestions] = useState([
    { type: 'multiple_choice', question: '', options: ['', '', '', ''], correct_answer: '', points: 1 }
  ]);
  const [loading, setLoading] = useState(false);

  function updateQ(i, patch) {
    setQuestions((prev) => prev.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  }
  function addQ() {
    setQuestions([...questions, { type: 'multiple_choice', question: '', options: ['', '', '', ''], correct_answer: '', points: 1 }]);
  }
  function removeQ(i) {
    setQuestions(questions.filter((_, j) => j !== i));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const valid = questions.filter((q) => q.question && q.correct_answer);
    if (valid.length === 0) return;
    setLoading(true);

    const { data: quiz, error: quizError } = await supabase
      .from('quizzes')
      .insert({ group_id: groupId, creator_id: userId, title, description, subject })
      .select()
      .single();

    if (quizError || !quiz) {
      console.error('Quiz creation error:', quizError);
      setLoading(false);
      return;
    }

    await supabase.from('quiz_questions').insert(
      valid.map((q) => ({
        quiz_id: quiz.id,
        type: q.type || 'multiple_choice',
        question: q.question,
        options: q.type === 'multiple_choice' ? (q.options || []) : q.type === 'true_false' ? ['True', 'False'] : [],
        correct_answer: q.correct_answer,
        points: q.points || 1,
      }))
    );

    await logActivity(groupId, userId, 'quiz_created', quiz.id);

    setLoading(false);
    setTitle('');
    setDescription('');
    setSubject('');
    setQuestions([{ type: 'multiple_choice', question: '', options: ['', '', '', ''], correct_answer: '', points: 1 }]);
    onCreated();
  }

  return (
    <Modal open={open} onClose={onClose} title="Create Quiz" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Quiz Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input"
            placeholder="e.g. Chapter 3 Review"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input"
              placeholder="Optional"
            />
          </div>
          <div>
            <label className="label">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="input"
              placeholder="Optional"
            />
          </div>
        </div>

        <div className="space-y-3">
          {questions.map((q, i) => (
            <div key={i} className="border border-ink-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink-700">Question {i + 1}</span>
                {questions.length > 1 && (
                  <button type="button" onClick={() => removeQ(i)} className="p-1 text-ink-400 hover:text-error-500">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                value={q.question || ''}
                onChange={(e) => updateQ(i, { question: e.target.value })}
                className="input"
                placeholder="Question text"
              />
              <div className="grid grid-cols-3 gap-2">
                <select value={q.type} onChange={(e) => updateQ(i, { type: e.target.value })} className="input">
                  <option value="multiple_choice">Multiple Choice</option>
                  <option value="true_false">True / False</option>
                  <option value="short_answer">Short Answer</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={q.points || 1}
                  onChange={(e) => updateQ(i, { points: parseInt(e.target.value) || 1 })}
                  className="input"
                  placeholder="Points"
                />
              </div>
              {q.type === 'multiple_choice' && (
                <div className="space-y-2">
                  {(q.options || []).map((opt, j) => (
                    <input
                      key={j}
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const opts = [...(q.options || [])];
                        opts[j] = e.target.value;
                        updateQ(i, { options: opts });
                      }}
                      className="input"
                      placeholder={`Option ${j + 1}`}
                    />
                  ))}
                  <input
                    type="text"
                    value={q.correct_answer || ''}
                    onChange={(e) => updateQ(i, { correct_answer: e.target.value })}
                    className="input border-success-300"
                    placeholder="Correct answer (must match an option)"
                  />
                </div>
              )}
              {q.type === 'true_false' && (
                <select value={q.correct_answer || ''} onChange={(e) => updateQ(i, { correct_answer: e.target.value })} className="input">
                  <option value="">Select correct answer</option>
                  <option value="True">True</option>
                  <option value="False">False</option>
                </select>
              )}
              {q.type === 'short_answer' && (
                <input
                  type="text"
                  value={q.correct_answer || ''}
                  onChange={(e) => updateQ(i, { correct_answer: e.target.value })}
                  className="input border-success-300"
                  placeholder="Correct answer"
                />
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={addQ} className="btn-secondary w-full">
          <PlusIcon size={16} /> Add Question
        </button>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? <Spinner size={16} /> : 'Create Quiz'}
          </button>
        </div>
      </form>
    </Modal>
  );
}