import { useEffect, useState } from 'react';
import { User as UserIcon, BookOpen, Calendar, X, Plus, Mail, Save, AlertCircle, Flag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useUserGroups } from '@/lib/hooks';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import Spinner from '@/components/ui/Spinner';

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const { groups } = useUserGroups();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [major, setMajor] = useState(profile?.major || '');
  const [semester, setSemester] = useState(profile?.semester || '');
  const [subjects, setSubjects] = useState(profile?.subjects || []);
  const [subjectInput, setSubjectInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [myReports, setMyReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    async function loadMyReports() {
      setLoadingReports(true);
      const { data, error: repErr } = await supabase
        .from('content_reports')
        .select('*')
        .eq('reporter_id', user.id)
        .order('created_at', { ascending: false });

      if (!active) return;
      if (repErr) {
        console.error('Error loading my reports:', repErr.message);
        setMyReports([]);
      } else {
        setMyReports(data || []);
      }
      setLoadingReports(false);
    }

    loadMyReports();
    return () => {
      active = false;
    };
  }, [user?.id]);

  function addSubject() {
    const s = subjectInput.trim();
    if (s && !subjects.includes(s)) {
      setSubjects([...subjects, s]);
      setSubjectInput('');
    }
  }

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    setError('');
    const { error } = await supabase.from('profiles').upsert({
      id: user.id, full_name: fullName, bio, major, semester, subjects,
    });
    if (error) { setError(error.message); setSaving(false); return; }
    await refreshProfile();
    setSaving(false);
    setEditing(false);
  }

  function startEdit() {
    setFullName(profile?.full_name || '');
    setBio(profile?.bio || '');
    setMajor(profile?.major || '');
    setSemester(profile?.semester || '');
    setSubjects(profile?.subjects || []);
    setEditing(true);
  }

  function statusBadgeClass(status) {
    if (status === 'reviewed') return 'bg-success-50 text-success-700';
    if (status === 'dismissed') return 'bg-ink-100 text-ink-600';
    return 'bg-warning-50 text-warning-700';
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="card overflow-hidden">
        <div className="h-28 bg-gradient-to-br from-brand-500 to-brand-800" />
        <div className="px-6 pb-6">
          <div className="flex items-end gap-4 -mt-10">
            <div className="rounded-full border-4 border-white shadow-card">
              <Avatar name={profile?.full_name || user?.email || ''} url={profile?.avatar_url} size="xl" />
            </div>
            <div className="flex-1 pb-1">
              {editing ? (
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input text-lg font-bold" placeholder="Your name" />
              ) : (
                <h1 className="text-xl font-bold text-ink-900">{profile?.full_name || 'Student'}</h1>
              )}
              <p className="text-sm text-ink-500 flex items-center gap-1 mt-0.5">
                <Mail size={12} /> {user?.email}
              </p>
            </div>
            {!editing && <button onClick={startEdit} className="btn-secondary"><BookOpen size={16} /> Edit Profile</button>}
          </div>

          {editing ? (
            <div className="mt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="label">Major</label><input type="text" value={major} onChange={(e) => setMajor(e.target.value)} className="input" placeholder="e.g. Computer Science" /></div>
                <div><label className="label">Semester</label><input type="text" value={semester} onChange={(e) => setSemester(e.target.value)} className="input" placeholder="e.g. Fall 2026" /></div>
              </div>
              <div>
                <label className="label">Bio</label>
                <textarea value={bio} onChange={(e) => setBio(e.target.value)} className="input min-h-[80px] resize-y" placeholder="Tell others about yourself..." />
              </div>
              <div>
                <label className="label">Subjects of Interest</label>
                <div className="flex gap-2">
                  <input type="text" value={subjectInput} onChange={(e) => setSubjectInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubject())} className="input" placeholder="Add a subject..." />
                  <button type="button" onClick={addSubject} className="btn-secondary shrink-0"><Plus size={16} /></button>
                </div>
                {subjects.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {subjects.map((s) => (
                      <span key={s} className="badge-brand">{s}<button type="button" onClick={() => setSubjects(subjects.filter((x) => x !== s))} className="ml-0.5"><X size={12} /></button></span>
                    ))}
                  </div>
                )}
              </div>
              {error && (
                <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3"><AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span></div>
              )}
              <div className="flex gap-3">
                <button onClick={() => setEditing(false)} className="btn-secondary flex-1">Cancel</button>
                <button onClick={handleSave} disabled={saving} className="btn-primary flex-1">{saving ? <Spinner size={16} /> : <><Save size={16} /> Save</>}</button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <InfoItem icon={BookOpen} label="Major" value={profile?.major || 'Not set'} />
                <InfoItem icon={Calendar} label="Semester" value={profile?.semester || 'Not set'} />
              </div>
              {profile?.bio && <div><p className="text-sm font-medium text-ink-700 mb-1">Bio</p><p className="text-sm text-ink-600">{profile.bio}</p></div>}
              {profile?.subjects && profile.subjects.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-ink-700 mb-2">Subjects</p>
                  <div className="flex flex-wrap gap-2">
                    {profile.subjects.map((s) => <span key={s} className="badge-brand">{s}</span>)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold text-ink-900 mb-3">My Study Groups ({groups.length})</h3>
        {groups.length === 0 ? (
          <p className="text-sm text-ink-400 text-center py-4">You haven't joined any groups yet. <Link to="/app/groups" className="text-brand-600">Browse groups</Link></p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {groups.map((g) => (
              <Link key={g.id} to={`/app/groups/${g.id}`} className="card-hover p-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center shrink-0"><BookOpen size={18} className="text-brand-600" /></div>
                <div className="min-w-0"><p className="font-medium text-ink-900 truncate">{g.name}</p><p className="text-xs text-ink-500">{g.subject || 'Study group'} · {formatRelativeTime(g.created_at)}</p></div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <Flag size={16} className="text-ink-500" />
          <h3 className="font-semibold text-ink-900">My Reports ({myReports.length})</h3>
        </div>
        {loadingReports ? (
          <p className="text-sm text-ink-400 text-center py-4">Loading your reports...</p>
        ) : myReports.length === 0 ? (
          <p className="text-sm text-ink-400 text-center py-4">You haven't submitted any reports.</p>
        ) : (
          <div className="space-y-2.5">
            {myReports.map((rep) => (
              <div key={rep.id} className="p-3 rounded-xl border border-ink-100 flex items-start justify-between gap-3 flex-wrap">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-brand-50 text-brand-700">
                      {rep.target_type}
                    </span>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${statusBadgeClass(rep.status)}`}>
                      {rep.status}
                    </span>
                    <span className="text-xs text-ink-400">{formatRelativeTime(rep.created_at)}</span>
                  </div>
                  <p className="text-sm text-ink-800">{rep.reason || 'No reason provided'}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoItem({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-ink-50">
      <Icon size={18} className="text-ink-400 shrink-0" />
      <div><p className="text-xs text-ink-500">{label}</p><p className="text-sm font-medium text-ink-900">{value}</p></div>
    </div>
  );
}