import { useEffect, useState, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { MessageSquarePlus, GraduationCap, Users, Send, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';

export default function GroupFeedbackTab() {
  const { group } = useOutletContext();
  const { user, profile, role, isAdmin } = useAuth();
  const canPostGuidance = role === 'teacher' || isAdmin;

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [entryType, setEntryType] = useState(canPostGuidance ? 'guidance' : 'feedback');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setEntryType(canPostGuidance ? 'guidance' : 'feedback');
  }, [canPostGuidance]);

  const loadEntries = useCallback(async () => {
    if (!group?.id) return;
    setLoading(true);

    const { data: rawRows, error: fetchErr } = await supabase
      .from('group_feedback_guidance')
      .select('*')
      .eq('group_id', group.id)
      .order('created_at', { ascending: false });

    if (fetchErr) {
      console.error('Error loading group feedback/guidance:', fetchErr.message);
      setEntries([]);
      setLoading(false);
      return;
    }

    const rows = rawRows || [];
    const authorIds = Array.from(new Set(rows.map((r) => r.author_id).filter(Boolean)));

    let profileMap = {};
    if (authorIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, role')
        .in('id', authorIds);

      (profiles || []).forEach((p) => {
        profileMap[p.id] = p;
      });
    }

    setEntries(
      rows.map((r) => ({
        ...r,
        author: profileMap[r.author_id] || { full_name: 'Member', role: r.author_role || 'student' },
      }))
    );
    setLoading(false);
  }, [group?.id]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user || !group?.id || !message.trim()) return;

    const chosenType = canPostGuidance ? entryType : 'feedback';
    setSubmitting(true);
    setError('');

    const { data: created, error: insErr } = await supabase
      .from('group_feedback_guidance')
      .insert({
        group_id: group.id,
        author_id: user.id,
        author_role: role || 'student',
        entry_type: chosenType,
        message: message.trim(),
      })
      .select('*')
      .single();

    setSubmitting(false);

    if (insErr) {
      setError(insErr.message);
      return;
    }

    setMessage('');
    setEntries((prev) => [
      {
        ...created,
        author: {
          full_name: profile?.full_name || user.email?.split('@')[0] || 'You',
          avatar_url: profile?.avatar_url,
          role: role || 'student',
        },
      },
      ...prev,
    ]);
  }

  async function handleDelete(id) {
    const { error: delErr } = await supabase
      .from('group_feedback_guidance')
      .delete()
      .eq('id', id);

    if (delErr) {
      setError(delErr.message);
      return;
    }

    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div>
            <h3 className="font-semibold text-ink-900">
              {canPostGuidance ? 'Group Guidance & Peer Feedback' : 'Peer Feedback & Teacher Guidance'}
            </h3>
            <p className="text-xs text-ink-500">
              {canPostGuidance
                ? 'Share guidance with the study group and review feedback from peers.'
                : 'Share helpful feedback with your study group and view guidance from teachers.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          {canPostGuidance && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEntryType('guidance')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  entryType === 'guidance'
                    ? 'bg-brand-600 text-white'
                    : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                }`}
              >
                Teacher Guidance
              </button>
              <button
                type="button"
                onClick={() => setEntryType('feedback')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  entryType === 'feedback'
                    ? 'bg-brand-600 text-white'
                    : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                }`}
              >
                Feedback Note
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="input flex-1 text-sm"
              placeholder={
                entryType === 'guidance'
                  ? 'Write study guidance, tips, or direction for this group...'
                  : 'Write constructive feedback for your study group...'
              }
              required
            />
            <button
              type="submit"
              disabled={submitting || !message.trim()}
              className="btn-primary shrink-0 text-sm"
            >
              <Send size={15} /> {submitting ? 'Posting...' : 'Post'}
            </button>
          </div>

          {error && <p className="text-xs text-error-600">{error}</p>}
        </form>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading group notes...</div>
      ) : entries.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={MessageSquarePlus}
            title="No feedback or guidance yet"
            description="Start the conversation with peer feedback or teacher guidance for this study group."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => {
            const isGuidance = item.entry_type === 'guidance';
            const canDelete = item.author_id === user?.id || isAdmin;

            return (
              <div
                key={item.id}
                className={`card p-4 ${
                  isGuidance ? 'border-brand-200 bg-brand-50/20' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar
                      name={item.author?.full_name || 'Member'}
                      url={item.author?.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-ink-900">
                          {item.author?.full_name || 'Member'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${
                            isGuidance
                              ? 'bg-brand-100 text-brand-800'
                              : 'bg-ink-100 text-ink-700'
                          }`}
                        >
                          {isGuidance ? <GraduationCap size={12} /> : <Users size={12} />}
                          {isGuidance ? 'Teacher Guidance' : 'Peer Feedback'}
                        </span>
                        <span className="text-xs text-ink-400">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                      <p className="text-sm text-ink-800">{item.message}</p>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-ink-400 hover:bg-error-50 hover:text-error-600 transition-colors shrink-0"
                      title="Delete note"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}