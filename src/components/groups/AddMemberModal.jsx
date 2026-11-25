import { useState } from 'react';
import { UserPlus, Search, Check, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Modal from '@/components/ui/Modal';
import Avatar from '@/components/ui/Avatar';
import Spinner from '@/components/ui/Spinner';

export default function AddMemberModal({ open, onClose, groupId, existingMemberIds = [], onMemberAdded }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState(null);
  const [addedIds, setAddedIds] = useState(new Set());
  const [error, setError] = useState('');

  // Search users in Supabase profiles
  async function handleSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    setError('');

    const { data, error: searchError } = await supabase
      .from('profiles')
      .select('*')
      .or(`full_name.ilike.%${searchQuery}%,email.ilike.%${searchQuery}%`)
      .limit(8);

    if (searchError) {
      setError('Error searching users: ' + searchError.message);
    } else {
      setSearchResults(data || []);
    }
    setSearching(false);
  }

  // Add user directly into group_members
  async function handleAddUser(userId) {
    setAddingId(userId);
    setError('');

    const { error: insertError } = await supabase
      .from('group_members')
      .insert({
        group_id: groupId,
        user_id: userId,
        role: 'member',
        status: 'active',
      });

    if (insertError) {
      setError('Could not add member: ' + insertError.message);
    } else {
      setAddedIds((prev) => new Set([...prev, userId]));
      if (onMemberAdded) onMemberAdded();
    }
    setAddingId(null);
  }

  function handleClose() {
    setSearchQuery('');
    setSearchResults([]);
    setError('');
    onClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Add Member to Group" size="md">
      <div className="space-y-4">
        {/* Search Input */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user by name or email..."
              className="input pl-10"
            />
          </div>
          <button type="submit" disabled={searching} className="btn-primary">
            {searching ? <Spinner size={16} /> : 'Search'}
          </button>
        </form>

        {error && (
          <div className="flex items-center gap-2 text-sm text-error-600 bg-error-50 p-3 rounded-xl">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Results List */}
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {searchResults.length === 0 && searchQuery && !searching && (
            <p className="text-sm text-ink-400 text-center py-4">No users found.</p>
          )}

          {searchResults.map((user) => {
            const isAlreadyMember = existingMemberIds.includes(user.id) || addedIds.has(user.id);

            return (
              <div
                key={user.id}
                className="flex items-center justify-between p-2.5 rounded-xl border border-ink-100 hover:bg-ink-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Avatar name={user.full_name || 'U'} url={user.avatar_url} size="sm" />
                  <div>
                    <p className="text-sm font-medium text-ink-900">{user.full_name || 'User'}</p>
                    <p className="text-xs text-ink-400">{user.email}</p>
                  </div>
                </div>

                {isAlreadyMember ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">
                    <Check size={14} /> Added
                  </span>
                ) : (
                  <button
                    onClick={() => handleAddUser(user.id)}
                    disabled={addingId === user.id}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    {addingId === user.id ? <Spinner size={14} /> : <><UserPlus size={14} /> Add</>}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}