import { useEffect, useState, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Calendar, Plus, Clock, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/lib/utils';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupSessionsTab() {
  const { group, isCreator } = useOutletContext();
  const { user, isAdmin } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [durationMin, setDurationMin] = useState(60);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadSessions = useCallback(async () => {
    if (!group?.id) return;
    setLoading(true);

    const { data, error: fetchErr } = await supabase
      .from('study_sessions')
      .select('*')
      .eq('group_id', group.id)
      .order('scheduled_at', { ascending: true });

    if (fetchErr) {
      console.error('Error loading study sessions:', fetchErr.message);
      setSessions([]);
    } else {
      setSessions(data || []);
    }
    setLoading(false);
  }, [group?.id]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!user || !group?.id || !title.trim() || !scheduledAt) return;

    setSaving(true);
    setError('');

    const { error: insErr } = await supabase.from('study_sessions').insert({
      group_id: group.id,
      title: title.trim(),
      description: description.trim(),
      scheduled_at: new Date(scheduledAt).toISOString(),
      duration_min: Number(durationMin) || 60,
    });

    setSaving(false);

    if (insErr) {
      setError(insErr.message);
      return;
    }

    setTitle('');
    setDescription('');
    setScheduledAt('');
    setDurationMin(60);
    setShowCreate(false);
    loadSessions();
  }

  async function handleDelete(sessionId) {
    const { error: delErr } = await supabase
      .from('study_sessions')
      .delete()
      .eq('id', sessionId);

    if (delErr) {
      console.error('Error deleting session:', delErr.message);
      return;
    }

    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-ink-900">Study Sessions</h3>
          <p className="text-xs text-ink-500">Schedule and view upcoming group sessions</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> Schedule Session
        </button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading sessions...</div>
      ) : sessions.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={Calendar}
            title="No study sessions yet"
            description="Schedule a study session for this group so members can plan ahead."
            action={
              <button onClick={() => setShowCreate(true)} className="btn-primary">
                <Plus size={16} /> Schedule Session
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => {
            const canDelete = isCreator || isAdmin || (s.user_id && s.user_id === user?.id);
            const dateObj = new Date(s.scheduled_at);

            return (
              <div key={s.id} className="card p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-brand-50 flex flex-col items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-brand-700 leading-none">
                      {dateObj.toLocaleDateString('en-US', { month: 'short' })}
                    </span>
                    <span className="text-lg font-bold text-brand-700 leading-none mt-0.5">
                      {dateObj.getDate()}
                    </span>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-ink-900">{s.title}</p>
                    <p className="text-xs text-ink-500 flex items-center gap-1">
                      <Clock size={12} /> {formatDateTime(s.scheduled_at)} · {s.duration_min} min
                    </p>
                    {s.description && (
                      <p className="text-sm text-ink-600 pt-0.5">{s.description}</p>
                    )}
                  </div>
                </div>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    className="p-1.5 rounded-lg text-ink-400 hover:bg-error-50 hover:text-error-600 transition-colors shrink-0"
                    title="Delete session"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Schedule Study Session">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label">Session Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              placeholder="e.g. Chapter 4 Practice & Q&A"
              required
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Date & Time</label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="input"
                required
              />
            </div>
            <div>
              <label className="label">Duration (minutes)</label>
              <input
                type="number"
                min={10}
                max={480}
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className="input"
                required
              />
            </div>
          </div>

          <div>
            <label className="label">Notes / Agenda (optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input min-h-[70px] resize-y"
              placeholder="Topics to cover, prep work, or meeting details..."
            />
          </div>

          {error && <p className="text-xs text-error-600">{error}</p>}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? <Spinner size={16} /> : 'Save Session'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}