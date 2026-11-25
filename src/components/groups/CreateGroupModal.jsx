import { useState } from 'react';
import { Plus, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/hooks';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function CreateGroupModal({ open, onClose, onCreated }) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [semester, setSemester] = useState('');
  const [joinPolicy, setJoinPolicy] = useState('open');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) return;
    setError('');
    setLoading(true);

    // 1. Insert new group
    const { data, error: createError } = await supabase
      .from('study_groups')
      .insert({
        name,
        description,
        subject,
        course_code: courseCode,
        semester,
        join_policy: joinPolicy,
        creator_id: user.id,
      })
      .select()
      .single();

    if (createError) {
      setError(createError.message);
      setLoading(false);
      return;
    }

    // 2. Add creator as member
    const { error: memberError } = await supabase.from('group_members').insert({
      group_id: data.id,
      user_id: user.id,
      role: 'creator',
      status: 'active',
    });

    if (memberError) {
      console.warn('Could not automatically join group member:', memberError.message);
    }

    // 3. Log activity safely
    try {
      await logActivity(data.id, user.id, 'member_joined');
    } catch (err) {
      console.warn('Log activity error:', err);
    }

    setLoading(false);
    resetForm();
    onClose(); // Explicitly close modal
    onCreated(); // Trigger list reload
  }

  function resetForm() {
    setName('');
    setDescription('');
    setSubject('');
    setCourseCode('');
    setSemester('');
    setJoinPolicy('open');
    setError('');
  }

  return (
    <Modal open={open} onClose={onClose} title="Create Study Group" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Group Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input"
            placeholder="e.g. CS 101 Study Squad"
          />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input min-h-[80px] resize-y"
            placeholder="What is this group about?"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="input"
              placeholder="e.g. Computer Science"
            />
          </div>
          <div>
            <label className="label">Course Code</label>
            <input
              type="text"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              className="input"
              placeholder="e.g. CS101"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Semester</label>
            <input
              type="text"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="input"
              placeholder="e.g. Fall 2026"
            />
          </div>
          <div>
            <label className="label">Join Policy</label>
            <select
              value={joinPolicy}
              onChange={(e) => setJoinPolicy(e.target.value)}
              className="input"
            >
              <option value="open">Open — anyone can join</option>
              <option value="request">Request — requires approval</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? <Spinner size={18} /> : <><Plus size={18} /> Create Group</>}
          </button>
        </div>
      </form>
    </Modal>
  );
}