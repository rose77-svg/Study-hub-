import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Video, Clock, Calendar } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUserGroups } from '@/lib/hooks';
import { cn, formatTime } from '@/lib/utils';
import EmptyState from '@/components/ui/EmptyState';

export default function CalendarPage() {
  const { groups, loading: groupsLoading } = useUserGroups();
  const [sessions, setSessions] = useState([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    if (groups.length === 0) return;
    const groupIds = groups.map((g) => g.id);
    supabase
      .from('study_sessions')
      .select('*, study_groups(name)')
      .in('group_id', groupIds)
      .order('scheduled_at', { ascending: true })
      .then(({ data }) => setSessions(data || []));
  }, [groups]);

  const monthData = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const days = [];
    for (let i = 0; i < startWeekday; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) days.push(d);
    return { year, month, days };
  }, [currentMonth]);

  const sessionsByDay = useMemo(() => {
    const map = {};
    sessions.forEach((s) => {
      const d = new Date(s.scheduled_at);
      if (d.getFullYear() === monthData.year && d.getMonth() === monthData.month) {
        const day = d.getDate();
        if (!map[day]) map[day] = [];
        map[day].push(s);
      }
    });
    return map;
  }, [sessions, monthData]);

  const upcomingSessions = sessions
    .filter((s) => new Date(s.scheduled_at) >= new Date())
    .slice(0, 5);

  if (groupsLoading) return <div className="text-center py-8 text-ink-400">Loading...</div>;

  const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Calendar</h1>
        <p className="text-sm text-ink-500 mt-0.5">All your study sessions across every group</p>
      </div>

      {groups.length === 0 ? (
        <div className="card p-8">
          <EmptyState icon={Calendar} title="No calendar yet" description="Join a study group to see your scheduled sessions here" action={<Link to="/app/groups" className="btn-primary">Browse Groups</Link>} />
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-ink-900">{monthName}</h2>
              <div className="flex gap-1">
                <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))} className="p-1.5 rounded-lg text-ink-500 hover:bg-ink-100"><ChevronLeft size={18} /></button>
                <button onClick={() => setCurrentMonth(new Date())} className="px-3 py-1 rounded-lg text-sm text-ink-600 hover:bg-ink-100">Today</button>
                <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))} className="p-1.5 rounded-lg text-ink-500 hover:bg-ink-100"><ChevronRight size={18} /></button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="text-center text-xs font-semibold text-ink-400 py-2">{d}</div>
              ))}
              {monthData.days.map((day, i) => {
                const daySessions = day ? sessionsByDay[day] || [] : [];
                const isToday = day === new Date().getDate() && currentMonth.getMonth() === new Date().getMonth() && currentMonth.getFullYear() === new Date().getFullYear();
                return (
                  <div key={i} className={cn('min-h-[80px] rounded-lg p-1.5 border', day ? 'border-ink-100' : 'border-transparent', isToday && 'bg-brand-50 border-brand-200')}>
                    {day && (
                      <>
                        <p className={cn('text-xs font-medium', isToday ? 'text-brand-700' : 'text-ink-600')}>{day}</p>
                        <div className="space-y-0.5 mt-1">
                          {daySessions.slice(0, 2).map((s) => (
                            <Link key={s.id} to={`/app/groups/${s.group_id}`} className="block text-[10px] px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 truncate hover:bg-brand-200">
                              {formatTime(s.scheduled_at)} {s.title}
                            </Link>
                          ))}
                          {daySessions.length > 2 && <p className="text-[10px] text-ink-400 px-1">+{daySessions.length - 2} more</p>}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card p-5 h-fit">
            <h3 className="font-semibold text-ink-900 mb-3">Next Up</h3>
            {upcomingSessions.length === 0 ? (
              <p className="text-sm text-ink-400 text-center py-6">No upcoming sessions</p>
            ) : (
              <div className="space-y-3">
                {upcomingSessions.map((s) => (
                  <Link key={s.id} to={`/app/groups/${s.group_id}`} className="block p-3 rounded-xl border border-ink-100 hover:border-ink-200 hover:bg-ink-50 transition-colors">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-2 h-2 rounded-full bg-brand-500" />
                      <p className="text-sm font-medium text-ink-900 truncate">{s.title}</p>
                    </div>
                    <p className="text-xs text-ink-500 flex items-center gap-1">
                      <Clock size={11} /> {new Date(s.scheduled_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                    {s.study_groups?.name && <p className="text-xs text-ink-400 mt-0.5">{s.study_groups.name}</p>}
                    {s.meeting_url && <p className="text-xs text-success-600 flex items-center gap-1 mt-1"><Video size={11} /> Meeting link available</p>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
