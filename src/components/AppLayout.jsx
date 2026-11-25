import { NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  GraduationCap, Home, Users, Calendar, MessageSquare, Settings,
  LogOut, Menu, Search, ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import Avatar from '@/components/ui/Avatar';
import { cn } from '@/lib/utils';
import NotificationDropdown from './ui/NotificationDropdown';

const navItems = [
  { to: '/app', icon: Home, label: 'Dashboard', end: true },
  { to: '/app/groups', icon: Users, label: 'Study Groups' },
  { to: '/app/calendar', icon: Calendar, label: 'Calendar' },
  { to: '/app/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/app/profile', icon: Settings, label: 'Profile' },
];

export default function AppLayout({ children }) {
  const { profile, user, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    setMobileOpen(false);
    await signOut();
    navigate('/login');
  }

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-ink-100">
        <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center shrink-0">
          <GraduationCap size={20} className="text-white" />
        </div>
        <span className="text-lg font-bold text-ink-900">StudyHub</span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) => cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
            )}
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}

        {isAdmin && (
          <NavLink
            to="/app/moderation"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) => cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
            )}
          >
            <ShieldAlert size={18} />
            Moderation
          </NavLink>
        )}
      </nav>

      <div className="px-3 py-4 border-t border-ink-100">
        <div className="flex items-center gap-3 px-3 py-2">
          <Avatar name={profile?.full_name || user?.email || ''} url={profile?.avatar_url} size="sm" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-ink-900 truncate">{profile?.full_name || 'Student'}</p>
            <p className="text-xs text-ink-500 truncate">{profile?.major || 'Add your major'}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-700 transition-colors"
            title="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ink-50 flex">
      <aside className="hidden lg:flex w-64 bg-white border-r border-ink-100 shrink-0 sticky top-0 h-screen">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-64 bg-white shadow-floating animate-slide-in-right">
            {sidebar}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-ink-100 h-16 flex items-center px-4 lg:px-6 gap-3">
          <button type="button" onClick={() => setMobileOpen(true)} className="lg:hidden p-2 rounded-lg text-ink-600 hover:bg-ink-100">
            <Menu size={20} />
          </button>
          <div className="flex-1 max-w-md relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="text"
              placeholder="Search groups, resources, people..."
              className="input pl-10 py-2 text-sm"
              onFocus={(e) => e.target.blur()}
              readOnly
            />
          </div>

          <NotificationDropdown />

          <button type="button" onClick={() => navigate('/app/profile')} className="lg:hidden">
            <Avatar name={profile?.full_name || ''} url={profile?.avatar_url} size="sm" />
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}