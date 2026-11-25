import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Plus, Search, BookOpen, Trash2, AlertTriangle, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import CreateGroupModal from '@/components/groups/CreateGroupModal';

export default function GroupsListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [joinedIds, setJoinedIds] = useState(new Set());
  const [joiningId, setJoiningId] = useState(null);

  // State for Delete Confirmation Modal
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadGroups();
  }, [user?.id]);

  async function loadGroups() {
    setLoading(true);

    // 1. Fetch study groups along with active member counts
    let { data, error } = await supabase
      .from('study_groups')
      .select('*, creator:profiles(*), group_members(count)')
      .eq('group_members.status', 'active')
      .order('created_at', { ascending: false });

    if (error) {
      // Fallback query
      const fallback = await supabase
        .from('study_groups')
        .select('*, group_members(count)')
        .order('created_at', { ascending: false });
      data = fallback.data || [];
    }

    setGroups(data || []);

    // 2. Fetch current user's active group memberships
    if (user) {
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('status', 'active');

      setJoinedIds(new Set((memberships || []).map((m) => m.group_id)));
    }

    setLoading(false);
  }

  // Handler to join a group instantly
  async function handleJoinGroup(e, group) {
    e.stopPropagation();
    e.preventDefault();
    if (!user || joiningId) return;

    setJoiningId(group.id);

    const { error } = await supabase.from('group_members').insert({
      group_id: group.id,
      user_id: user.id,
      role: 'member',
      status: 'active',
    });

    if (!error) {
      setJoinedIds((prev) => new Set([...prev, group.id]));
      loadGroups(); // Reload to update member counts and state
      navigate(`/app/groups/${group.id}`);
    } else {
      alert('Failed to join group: ' + error.message);
    }

    setJoiningId(null);
  }

  // Handler to delete group
  async function handleDeleteGroup() {
    if (!groupToDelete || !user) return;
    setIsDeleting(true);

    const { error } = await supabase
      .from('study_groups')
      .delete()
      .eq('id', groupToDelete.id)
      .eq('creator_id', user.id);

    if (!error) {
      setGroups((prev) => prev.filter((g) => g.id !== groupToDelete.id));
      setGroupToDelete(null);
    } else {
      alert('Failed to delete group: ' + error.message);
    }

    setIsDeleting(false);
  }

  const filtered = groups.filter((g) => {
    if (filter === 'mine' && !joinedIds.has(g.id)) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        g.name?.toLowerCase().includes(q) ||
        g.subject?.toLowerCase().includes(q) ||
        g.course_code?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Study Groups</h1>
          <p className="text-sm text-ink-500 mt-0.5">Find a group to join or create your own</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={18} /> Create Group
        </button>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-10"
            placeholder="Search by name, subject, or course code..."
          />
        </div>
        <div className="flex gap-1 bg-white border border-ink-200 rounded-xl p-1">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === 'all' ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100'
            }`}
          >
            All Groups
          </button>
          <button
            onClick={() => setFilter('mine')}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === 'mine' ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100'
            }`}
          >
            My Groups
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-ink-500">Loading groups...</div>
      ) : filtered.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={Users}
            title={filter === 'mine' ? "You haven't joined any groups" : "No groups found"}
            description={
              filter === 'mine'
                ? "Browse all groups and join one to get started"
                : search
                ? "Try a different search term"
                : "Be the first to create a study group"
            }
            action={
              filter === 'mine' ? (
                <button onClick={() => setFilter('all')} className="btn-primary">
                  Browse All Groups
                </button>
              ) : (
                <button onClick={() => setShowCreate(true)} className="btn-primary">
                  <Plus size={18} /> Create Group
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((g) => {
            const isCreator = user && g.creator_id === user.id;
            const isJoined = joinedIds.has(g.id) || isCreator;
            
            // Extract total active member count safely
            const memberCount = g.group_members?.[0]?.count ?? 0;

            return (
              <div key={g.id} className="card-hover overflow-hidden group relative flex flex-col justify-between">
                {/* Header Banner */}
                <div className="h-24 bg-gradient-to-br from-brand-400 to-brand-700 relative">
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      backgroundImage: 'radial-gradient(circle at 30% 50%, white 0%, transparent 60%)',
                    }}
                  />
                  {g.join_policy === 'request' && !isJoined && (
                    <span className="absolute top-3 right-3 badge bg-white/90 text-ink-700">
                      Request to join
                    </span>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-4 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-ink-900 group-hover:text-brand-700 transition-colors">
                      {g.name}
                    </h3>
                    {/* Real Dynamic Member Badge */}
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 bg-ink-100 px-2 py-0.5 rounded-full shrink-0">
                      <Users size={12} />
                      {memberCount}
                    </span>
                  </div>

                  <p className="text-xs text-ink-500 mt-0.5 flex items-center gap-1">
                    <BookOpen size={12} />
                    {g.subject || 'General'}
                    {g.course_code && ` · ${g.course_code}`}
                  </p>
                  <p className="text-sm text-ink-600 mt-2 line-clamp-2">
                    {g.description || 'No description'}
                  </p>
                </div>

                {/* Card Footer */}
                <div className="p-4 pt-0">
                  <div className="flex items-center justify-between pt-3 border-t border-ink-100">
                    <div className="flex items-center gap-1.5">
                      <Avatar name={g.creator?.full_name || 'U'} url={g.creator?.avatar_url} size="xs" />
                      <span className="text-xs text-ink-500">{g.creator?.full_name || 'Group Admin'}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* ACTION BUTTON: Join vs Open */}
                      {isJoined ? (
                        <Link
                          to={`/app/groups/${g.id}`}
                          className="btn-secondary py-1 px-3 text-xs"
                        >
                          View Group
                        </Link>
                      ) : (
                        <button
                          onClick={(e) => handleJoinGroup(e, g)}
                          disabled={joiningId === g.id}
                          className="btn-primary py-1 px-3 text-xs flex items-center gap-1"
                        >
                          <UserPlus size={14} />
                          {joiningId === g.id ? 'Joining...' : 'Join Group'}
                        </button>
                      )}

                      {/* EXCLUSIVE DELETE BUTTON FOR CREATOR */}
                      {isCreator && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setGroupToDelete(g);
                          }}
                          className="p-1.5 text-ink-400 hover:text-error-600 hover:bg-error-50 rounded-lg transition-colors"
                          title="Delete Group"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE MODAL */}
      <CreateGroupModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => {
          setShowCreate(false);
          loadGroups();
        }}
      />

      {/* CONFIRM DELETE MODAL */}
      {groupToDelete && (
        <Modal
          open={!!groupToDelete}
          onClose={() => setGroupToDelete(null)}
          title="Delete Study Group"
          size="sm"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-error-50 text-error-700 rounded-xl text-sm">
              <AlertTriangle size={20} className="shrink-0" />
              <p>
                Are you sure you want to delete <b>{groupToDelete.name}</b>? This action is permanent and will remove all members and resources.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGroupToDelete(null)}
                className="btn-secondary"
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteGroup}
                className="bg-error-600 hover:bg-error-700 text-white font-medium px-4 py-2 rounded-xl text-sm transition-colors"
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Yes, Delete Group'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}