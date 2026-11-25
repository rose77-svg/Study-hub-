import { useState, useEffect, useCallback } from 'react';
import { useParams, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Home,
  Folder,
  MessageSquare,
  HelpCircle,
  BookOpen,
  Edit3,
  Award,
  Calendar,
  MessageSquarePlus,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import AddMemberModal from '@/components/groups/AddMemberModal';
import Spinner from '@/components/ui/Spinner';

export default function GroupDetailPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddMember, setShowAddMember] = useState(false);

  const loadGroupMembers = useCallback(async () => {
    if (!groupId) return;

    try {
      const { data: memberRows, error: memberErr } = await supabase
        .from('group_members')
        .select('*')
        .eq('group_id', groupId);

      if (memberErr || !memberRows || memberRows.length === 0) {
        setMembers([]);
        return;
      }

      const activeMemberRows = memberRows.filter(
        (m) => !m.status || m.status === 'active'
      );

      const userIds = Array.from(new Set(activeMemberRows.map((m) => m.user_id).filter(Boolean)));

      let profileMap = {};
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);

        (profileRows || []).forEach((p) => {
          profileMap[p.id] = p;
        });
      }

      const enrichedMembers = activeMemberRows.map((m) => ({
        ...m,
        profile: profileMap[m.user_id] || { full_name: 'Member' },
      }));

      setMembers(enrichedMembers);
    } catch (err) {
      console.error('Failed to load members:', err);
    }
  }, [groupId]);

  useEffect(() => {
    let isMounted = true;

    async function loadGroupData() {
      if (!groupId) return;
      setLoading(true);

      try {
        let { data: groupData, error: groupErr } = await supabase
          .from('study_groups')
          .select('*, creator:profiles(*)')
          .eq('id', groupId)
          .maybeSingle();

        if (groupErr || !groupData) {
          const fallback = await supabase
            .from('study_groups')
            .select('*')
            .eq('id', groupId)
            .maybeSingle();
          groupData = fallback.data;
        }

        if (isMounted) {
          setGroup(groupData || null);
        }
      } catch (err) {
        console.error('Failed to load group:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadGroupData();
    loadGroupMembers();

    return () => {
      isMounted = false;
    };
  }, [groupId, loadGroupMembers]);

  useEffect(() => {
    if (location.pathname === `/app/groups/${groupId}` || location.pathname === `/app/groups/${groupId}/`) {
      navigate(`/app/groups/${groupId}/home`, { replace: true });
    }
  }, [location.pathname, groupId, navigate]);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20">
        <Spinner size={32} />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="text-center py-12 text-ink-500">
        Study group not found or you don't have permission to view it.
      </div>
    );
  }

  const isCreator = user && group.creator_id === user.id;
  const existingMemberIds = members.map((m) => m.user_id);

  const tabs = [
    { label: 'Home', path: `/app/groups/${groupId}/home`, icon: Home },
    { label: 'Resources', path: `/app/groups/${groupId}/resources`, icon: Folder },
    { label: 'Chat', path: `/app/groups/${groupId}/chat`, icon: MessageSquare },
    { label: 'Forum', path: `/app/groups/${groupId}/forum`, icon: HelpCircle },
    { label: 'Wiki', path: `/app/groups/${groupId}/wiki`, icon: BookOpen },
    { label: 'Whiteboard', path: `/app/groups/${groupId}/whiteboard`, icon: Edit3 },
    { label: 'Quizzes', path: `/app/groups/${groupId}/quizzes`, icon: Award },
    { label: 'Sessions', path: `/app/groups/${groupId}/sessions`, icon: Calendar },
    { label: 'Feedback & Guidance', path: `/app/groups/${groupId}/feedback`, icon: MessageSquarePlus },
  ];

  return (
    <div className="space-y-6">
      <div className="card p-6 bg-white border border-ink-200 rounded-2xl shadow-sm space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">{group.name}</h1>
            <p className="text-sm text-ink-500 mt-1">
              {group.subject || 'General'} {group.course_code && `· ${group.course_code}`}
            </p>
            {group.description && (
              <p className="text-sm text-ink-600 mt-2 max-w-2xl">{group.description}</p>
            )}
          </div>

          {isCreator && (
            <button
              onClick={() => setShowAddMember(true)}
              className="btn-primary text-sm flex items-center gap-1.5"
            >
              <UserPlus size={16} /> Add Member
            </button>
          )}
        </div>

        <div className="flex gap-2 border-b border-ink-100 overflow-x-auto pt-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = location.pathname.startsWith(tab.path);

            return (
              <Link
                key={tab.path}
                to={tab.path}
                className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-brand-600 text-brand-600'
                    : 'border-transparent text-ink-500 hover:text-ink-800'
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div>
        <Outlet context={{ group, members, isCreator, loadGroupMembers }} />
      </div>

      <AddMemberModal
        open={showAddMember}
        onClose={() => setShowAddMember(false)}
        groupId={group.id}
        existingMemberIds={existingMemberIds}
        onMemberAdded={loadGroupMembers}
      />
    </div>
  );
}