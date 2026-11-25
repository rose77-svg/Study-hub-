import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Calendar, FileText, MessageSquare, BookOpen,
  ArrowRight, Clock, Send, GraduationCap, Lightbulb, CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useUserGroups } from '@/lib/hooks';
import { formatRelativeTime, formatDateTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';

export default function DashboardPage() {
  const { user, profile, role, isAdmin } = useAuth();
  const { groups, loading: groupsLoading } = useUserGroups();
  const [sessions, setSessions] = useState([]);
  const [activities, setActivities] = useState([]);
  const [resourcesCount, setResourcesCount] = useState(0);

  
  useEffect(() => {
    if (!user || !groups || groups.length === 0) return;
    const groupIds = groups.map((g) => g.id);

    // 1. Fetch upcoming study sessions
    supabase
      .from('study_sessions')
      .select('*, study_groups(name)')
      .in('group_id', groupIds)
      .gte('scheduled_at', new Date().toISOString())
      .order('scheduled_at', { ascending: true })
      .limit(5)
      .then(({ data, error }) => {
        if (error) console.error('Error fetching sessions:', error);
        setSessions(data || []);
      });

    // 2. Fetch total resources shared across user's groups
    supabase
      .from('resources')
      .select('id', { count: 'exact', head: true })
      .in('group_id', groupIds)
      .then(({ count, error }) => {
        if (error) console.error('Error fetching resources count:', error);
        setResourcesCount(count || 0);
      });

    // 3. Fetch recent activity without risky foreign key joins
    async function loadActivities() {
      let tableToQuery = 'activity_logs';
      let { data: rawActivities, error } = await supabase
        .from(tableToQuery)
        .select('*')
        .in('group_id', groupIds)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        tableToQuery = 'activity_feed';
        const fallbackRes = await supabase
          .from(tableToQuery)
          .select('*')
          .in('group_id', groupIds)
          .order('created_at', { ascending: false })
          .limit(10);
        rawActivities = fallbackRes.data;
      }

      const activityList = rawActivities || [];
      if (activityList.length === 0) {
        setActivities([]);
        return;
      }

      const userIds = Array.from(
        new Set(activityList.map((a) => a.user_id || a.profile_id || a.actor_id).filter(Boolean))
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

      const enrichedActivities = activityList.map((a) => {
        const uid = a.user_id || a.profile_id || a.actor_id;
        return {
          ...a,
          profile: profileMap[uid] || { full_name: 'Member' },
        };
      });

      setActivities(enrichedActivities);
    }

    loadActivities();
  }, [user, groups]);

  
  if (groupsLoading) return <div className="text-center py-12 text-ink-500">Loading...</div>;

  const firstName = profile?.full_name?.split(' ')[0] || 'there';

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-ink-900">Welcome back, {firstName}</h1>
            <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-brand-50 text-brand-700 capitalize">
              {role}
            </span>
          </div>
          <p className="text-sm text-ink-500 mt-0.5">Here's what's happening across your study groups</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link to="/app/moderation" className="btn-secondary">
              Review Reports
            </Link>
          )}
          <Link to="/app/groups" className="btn-primary">
            <Users size={18} /> Browse Groups
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Study Groups" value={groups.length} color="bg-brand-50 text-brand-600" />
        <StatCard icon={Calendar} label="Upcoming Sessions" value={sessions.length} color="bg-success-50 text-success-600" />
        <StatCard icon={FileText} label="Resources Shared" value={resourcesCount} color="bg-accent-50 text-accent-600" />
        <StatCard icon={MessageSquare} label="Recent Activity" value={activities.length} color="bg-warning-50 text-warning-600" />
      </div>

  
      {groups.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={Users}
            title="No study groups yet"
            description="Join or create a study group to get started with collaborative learning"
            action={<Link to="/app/groups" className="btn-primary"><Users size={18} /> Find Groups</Link>}
          />
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold text-ink-900">Upcoming Study Sessions</h2>
                <Link to="/app/calendar" className="text-sm text-brand-600 hover:text-brand-700 font-medium">View all</Link>
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-ink-400 py-6 text-center">No sessions scheduled yet</p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => (
                    <Link
                      key={s.id}
                      to={`/app/groups/${s.group_id}`}
                      className="flex items-center gap-3 p-3 rounded-xl border border-ink-100 hover:border-ink-200 hover:bg-ink-50 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-xl bg-brand-50 flex flex-col items-center justify-center shrink-0">
                        <span className="text-xs font-bold text-brand-700 leading-none">
                          {new Date(s.scheduled_at).toLocaleDateString('en-US', { month: 'short' })}
                        </span>
                        <span className="text-lg font-bold text-brand-700 leading-none mt-0.5">
                          {new Date(s.scheduled_at).getDate()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink-900 truncate">{s.title}</p>
                        <p className="text-xs text-ink-500 flex items-center gap-1 mt-0.5">
                          <Clock size={12} /> {formatDateTime(s.scheduled_at)} · {s.duration_min}min
                        </p>
                      </div>
                      <ArrowRight size={16} className="text-ink-400" />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold text-ink-900">My Study Groups</h2>
                <Link to="/app/groups" className="text-sm text-brand-600 hover:text-brand-700 font-medium">View all</Link>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {groups.map((g) => (
                  <Link
                    key={g.id}
                    to={`/app/groups/${g.id}`}
                    className="card-hover p-4 flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center shrink-0">
                      <BookOpen size={18} className="text-brand-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-ink-900 truncate">{g.name}</p>
                      <p className="text-xs text-ink-500 truncate">{g.subject || g.course_code || 'Study group'}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-ink-900 mb-4">Recent Activity</h2>
            {activities.length === 0 ? (
              <p className="text-sm text-ink-400 py-6 text-center">No recent activity</p>
            ) : (
              <div className="space-y-3">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-start gap-3">
                    <Avatar name={a.profile?.full_name || ''} url={a.profile?.avatar_url} size="xs" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-ink-700">
                        <span className="font-medium text-ink-900">{a.profile?.full_name || 'Someone'}</span>{' '}
                        {activityLabel(a.type || a.action)}
                      </p>
                      <p className="text-xs text-ink-400 mt-0.5">{formatRelativeTime(a.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="card p-4">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${color}`}>
        <Icon size={20} />
      </div>
      <p className="text-2xl font-bold text-ink-900">{value}</p>
      <p className="text-xs text-ink-500 mt-0.5">{label}</p>
    </div>
  );
}

function activityLabel(type) {
  const labels = {
    resource_added: 'shared a new resource',
    session_scheduled: 'scheduled a study session',
    forum_post: 'posted a discussion topic',
    wiki_edit: 'edited a wiki article',
    quiz_created: 'created a quiz',
    member_joined: 'joined the group',
    chat_message: 'sent a message',
    whiteboard_created: 'created a whiteboard',
  };
  return labels[type] || 'performed an action';
}