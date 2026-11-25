import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, BookOpen, Calendar, AlertCircle, X, ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import Spinner from '@/components/ui/Spinner';

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [major, setMajor] = useState('');
  const [semester, setSemester] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectInput, setSubjectInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || user?.user_metadata?.full_name || '');
      setMajor(profile.major || '');
      setSemester(profile.semester || '');
      setSubjects(Array.isArray(profile.subjects) ? profile.subjects : []);
    } else if (user?.user_metadata?.full_name) {
      setFullName((prev) => prev || user.user_metadata.full_name);
    }
  }, [profile, user]);

  function addSubject() {
    const s = subjectInput.trim();
    if (s && !subjects.includes(s)) {
      setSubjects([...subjects, s]);
      setSubjectInput('');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) return;
    setError('');
    setLoading(true);

    const resolvedName =
      fullName.trim() ||
      profile?.full_name ||
      user.user_metadata?.full_name ||
      user.email?.split('@')[0] ||
      'Student';

    const payload = {
      id: user.id,
      full_name: resolvedName,
      major: major.trim() ? major.trim() : (profile?.major ?? ''),
      semester: semester.trim() ? semester.trim() : (profile?.semester ?? ''),
      subjects: subjects.length > 0 ? subjects : (profile?.subjects ?? []),
      role: profile?.role || 'student',
    };

    const { error } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      await refreshProfile();
      navigate('/app');
    }
  }

  return (
    <div className="min-h-screen bg-ink-50 flex items-center justify-center p-6">
      <div className="w-full max-w-lg card p-8 animate-slide-up">
        <div className="flex items-center justify-between gap-2.5 mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center">
              <GraduationCap size={22} className="text-white" />
            </div>
            <span className="text-xl font-bold text-ink-900">StudyHub</span>
          </div>
          {profile && (
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="text-xs font-medium text-brand-600 hover:text-brand-700 flex items-center gap-1"
            >
              Skip to app <ArrowRight size={14} />
            </button>
          )}
        </div>

        <h2 className="text-2xl font-bold text-ink-900 mb-1">
          {profile ? 'Update your profile details' : 'Tell us about yourself'}
        </h2>
        <p className="text-sm text-ink-500 mb-6">
          This helps us recommend study groups and resources for you
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input"
              placeholder={user?.user_metadata?.full_name || 'Jane Doe'}
            />
          </div>

          <div>
            <label className="label">Major / Field of Study</label>
            <div className="relative">
              <BookOpen size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                className="input pl-10"
                placeholder="e.g. Computer Science"
              />
            </div>
          </div>

          <div>
            <label className="label">Current Semester / Year</label>
            <div className="relative">
              <Calendar size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="input pl-10"
                placeholder="e.g. Fall 2026, Year 2"
              />
            </div>
          </div>

          <div>
            <label className="label">Subjects of Interest</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubject())}
                className="input"
                placeholder="e.g. Calculus, Organic Chemistry"
              />
              <button type="button" onClick={addSubject} className="btn-secondary shrink-0">Add</button>
            </div>
            {subjects.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {subjects.map((s) => (
                  <span key={s} className="badge-brand">
                    {s}
                    <button
                      type="button"
                      onClick={() => setSubjects(subjects.filter((x) => x !== s))}
                      className="ml-0.5 hover:text-brand-900"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? <Spinner size={18} /> : 'Get started'}
          </button>
        </form>
      </div>
    </div>
  );
}