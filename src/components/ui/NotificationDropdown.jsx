import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Calendar, Clock, MessageSquare, CheckCheck, BookOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useUserGroups } from '@/lib/hooks';
import { formatRelativeTime, formatDateTime } from '@/lib/utils';

export default function NotificationDropdown() {
  const { user } = useAuth();
  const { groups } = useUserGroups();
  
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('activity'); // 'activity' | 'sessions'
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [hasUnread, setHasUnread] = useState(false);

  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load activity feed & upcoming sessions
  useEffect(() => {
    if (!user || !groups || groups.length === 0) return;
    const groupIds = groups.map((g) => g.id);

    async function loadNotifications() {
      // 1. Fetch upcoming sessions for user's groups
      const { data: sessionData } = await supabase
        .from('study_sessions')
        .select('*, study_groups(name)')
        .in('group_id', groupIds)
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at', { ascending: true })
        .limit(5);

      setSessions(sessionData || []);

      // 2. Fetch recent activity (logs or feed)
      let { data: rawActivities } = await supabase
        .from('activity_logs')
        .select('*')
        .in('group_id', groupIds)
        .order('created_at', { ascending: false })
        .limit(8);

      if (!rawActivities || rawActivities.length === 0) {
        const { data: fallbackFeed } = await supabase
          .from('activity_feed')
          .select('*')
          .in('group_id', groupIds)
          .order('created_at', { ascending: false })
          .limit(8);
        rawActivities = fallbackFeed || [];
      }

      // Safely attach profile data
      const userIds = Array.from(
        new Set((rawActivities || []).map((a) => a.user_id || a.profile_id || a.actor_id).filter(Boolean))
      );

      let profileMap = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);

        (profiles || []).forEach((p) => {
          profileMap[p.id] = p;
        });
      }

      const enriched = (rawActivities || []).map((a) => {
        const uid = a.user_id || a.profile_id || a.actor_id;
        return {
          ...a,
          profile: profileMap[uid] || { full_name: 'Member' },
        };
      });

      setActivities(enriched);

      // Simple unread badge check (if there are items)
      if (enriched.length > 0 || (sessionData && sessionData.length > 0)) {
        setHasUnread(true);
      }
    }

    loadNotifications();
  }, [user, groups]);

  const handleToggle = () => {
    setOpen(!open);
    if (!open) setHasUnread(false); // Clear red dot on open
  };

  const totalCount = activities.length + sessions.length;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={handleToggle}
        className="relative p-2 text-ink-500 hover:text-ink-900 hover:bg-ink-100 rounded-xl transition-colors"
        title="Notifications"
      >
        <Bell size={20} />
        {hasUnread && (
          <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-brand-600 rounded-full ring-2 ring-white" />
        )}
      </button>

      {/* Popover Card */}
      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-ink-100 z-50 overflow-hidden text-left">
          {/* Header & Tabs */}
          <div className="p-3 border-b border-ink-100 bg-ink-50/50">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="font-semibold text-sm text-ink-900">Notifications</span>
              <span className="text-xs text-ink-400 font-medium">{totalCount} updates</span>
            </div>
            
            <div className="grid grid-cols-2 gap-1 bg-ink-100/60 p-1 rounded-lg text-xs font-medium">
              <button
                onClick={() => setActiveTab('activity')}
                className={`py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'activity' ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                <MessageSquare size={13} />
                Activity ({activities.length})
              </button>
              <button
                onClick={() => setActiveTab('sessions')}
                className={`py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'sessions' ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                <Calendar size={13} />
                Sessions ({sessions.length})
              </button>
            </div>
          </div>

          {/* List Content */}
          <div className="max-h-80 overflow-y-auto divide-y divide-ink-50">
            {activeTab === 'activity' ? (
              activities.length === 0 ? (
                <p className="text-xs text-ink-400 text-center py-8">No recent activity</p>
              ) : (
                activities.map((a) => (
                  <Link
                    key={a.id}
                    to={`/app/groups/${a.group_id}`}
                    onClick={() => setOpen(false)}
                    className="p-3 flex items-start gap-3 hover:bg-ink-50 transition-colors block"
                  >
                    <div className="w-8 h-8 rounded-full bg-brand-50 flex items-center justify-center text-brand-600 shrink-0 mt-0.5 text-xs font-bold">
                      {a.profile?.full_name?.[0] || 'U'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-ink-700 leading-snug">
                        <span className="font-semibold text-ink-900">{a.profile?.full_name || 'Member'}</span>{' '}
                        {getActivityText(a.type || a.action)}
                      </p>
                      <span className="text-[10px] text-ink-400 mt-1 block">
                        {formatRelativeTime(a.created_at)}
                      </span>
                    </div>
                  </Link>
                ))
              )
            ) : (
              sessions.length === 0 ? (
                <p className="text-xs text-ink-400 text-center py-8">No upcoming study sessions</p>
              ) : (
                sessions.map((s) => (
                  <Link
                    key={s.id}
                    to={`/app/groups/${s.group_id}`}
                    onClick={() => setOpen(false)}
                    className="p-3 flex items-start gap-3 hover:bg-ink-50 transition-colors block"
                  >
                    <div className="w-8 h-8 rounded-lg bg-success-50 text-success-600 flex flex-col items-center justify-center shrink-0">
                      <Calendar size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-ink-900 truncate">{s.title}</p>
                      <p className="text-[11px] text-ink-500 flex items-center gap-1 mt-0.5">
                        <Clock size={11} /> {formatDateTime(s.scheduled_at)}
                      </p>
                      <p className="text-[10px] text-brand-600 font-medium mt-0.5">
                        {s.study_groups?.name || 'Study Group'}
                      </p>
                    </div>
                  </Link>
                ))
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function getActivityText(type) {
  const map = {
    resource_added: 'uploaded a new resource',
    session_scheduled: 'scheduled a study session',
    forum_post: 'posted a discussion',
    wiki_edit: 'updated a wiki article',
    quiz_created: 'created a quiz',
    member_joined: 'joined your group',
  };
  return map[type] || 'performed an action';
}