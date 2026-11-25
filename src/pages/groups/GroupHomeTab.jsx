import { useEffect, useState } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { Users, Calendar, FileText, Activity, BookOpen, Presentation } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime, formatDateTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';

export default function GroupHomeTab() {
  const { group, members } = useOutletContext();
  const { user } = useAuth();
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [resources, setResources] = useState([]);

  useEffect(() => {
    supabase
      .from('activity_feed')
      .select('*, profile:profiles(*)')
      .eq('group_id', group.id)
      .order('created_at', { ascending: false })
      .limit(8)
      .then(({ data }) => setActivities(data || []));

    supabase
      .from('study_sessions')
      .select('*')
      .eq('group_id', group.id)
      .gte('scheduled_at', new Date().toISOString())
      .order('scheduled_at', { ascending: true })
      .limit(3)
      .then(({ data }) => setSessions(data || []));

    supabase
      .from('resources')
      .select('*, profile:profiles(*)')
      .eq('group_id', group.id)
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setResources(data || []));
  }, [group.id]);

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <QuickLink to={`/app/groups/${group.id}/resources`} icon={FileText} label="Resources" sublabel="Files & videos" />
          <QuickLink to={`/app/groups/${group.id}/whiteboard`} icon={Presentation} label="Whiteboard" sublabel="Draw together" />
          <QuickLink to={`/app/groups/${group.id}/wiki`} icon={BookOpen} label="Wiki" sublabel="Shared notes" />
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-ink-900">Upcoming Sessions</h3>
            <Link to={`/app/groups/${group.id}/sessions`} className="text-sm text-brand-600 hover:text-brand-700">View all</Link>
          </div>
          {sessions.length === 0 ? (
            <p className="text-sm text-ink-400 py-4 text-center">No sessions scheduled</p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl bg-ink-50">
                  <div className="w-10 h-10 rounded-lg bg-brand-100 flex items-center justify-center shrink-0">
                    <Calendar size={18} className="text-brand-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-ink-900 truncate">{s.title}</p>
                    <p className="text-xs text-ink-500">{formatDateTime(s.scheduled_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-ink-900">Recent Resources</h3>
            <Link to={`/app/groups/${group.id}/resources`} className="text-sm text-brand-600 hover:text-brand-700">View all</Link>
          </div>
          {resources.length === 0 ? (
            <p className="text-sm text-ink-400 py-4 text-center">No resources yet</p>
          ) : (
            <div className="space-y-2">
              {resources.map((r) => (
                <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-ink-50">
                  <div className="w-10 h-10 rounded-lg bg-accent-100 flex items-center justify-center shrink-0">
                    <FileText size={18} className="text-accent-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink-900 truncate">{r.title}</p>
                    <p className="text-xs text-ink-500">{r.profile?.full_name} · {formatRelativeTime(r.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><Activity size={18} className="text-ink-400" /> Activity Feed</h3>
          {activities.length === 0 ? (
            <p className="text-sm text-ink-400 py-4 text-center">No recent activity</p>
          ) : (
            <div className="space-y-3">
              {activities.map((a) => (
                <div key={a.id} className="flex items-start gap-3">
                  <Avatar name={a.profile?.full_name || ''} url={a.profile?.avatar_url} size="xs" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-ink-700">
                      <span className="font-medium text-ink-900">{a.profile?.full_name || 'Someone'}</span>{' '}
                      {activityLabel(a.type)}
                    </p>
                    <p className="text-xs text-ink-400">{formatRelativeTime(a.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5 h-fit">
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <Users size={18} className="text-ink-400" /> Members ({members.length})
        </h3>
        <div className="space-y-3">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3">
              <Avatar name={m.profile?.full_name || ''} url={m.profile?.avatar_url} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink-900 truncate">
                  {m.profile?.full_name || 'Unknown'}
                  {m.user_id === user?.id && <span className="text-ink-400 font-normal"> (you)</span>}
                </p>
                <p className="text-xs text-ink-500">{m.profile?.major || ''}</p>
              </div>
              {m.role === 'creator' && <span className="badge-brand text-[10px]">Creator</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuickLink({ to, icon: Icon, label, sublabel }) {
  return (
    <Link to={to} className="card-hover p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
        <Icon size={18} className="text-brand-600" />
      </div>
      <div>
        <p className="font-medium text-ink-900 text-sm">{label}</p>
        <p className="text-xs text-ink-500">{sublabel}</p>
      </div>
    </Link>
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
    poll_created: 'created a poll',
  };
  return labels[type] || 'performed an action';
}
