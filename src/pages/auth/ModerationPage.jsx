import { useEffect, useState, useCallback } from 'react';
import {
  ShieldAlert,
  CheckCircle,
  XCircle,
  MessageSquare,
  FileText,
  Trash2,
  Users,
  UserX,
  Flag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime, formatFileSize } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';

export default function ModerationPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('reports'); // 'reports' | 'profiles'
  const [reports, setReports] = useState([]);
  const [profilesList, setProfilesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setActionError('');

    const { data: rawReports, error } = await supabase
      .from('content_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading reports:', error.message);
      setReports([]);
      setLoading(false);
      return;
    }

    const reportList = rawReports || [];

    const chatIds = Array.from(
      new Set(
        reportList
          .filter((r) => r.target_type === 'chat_message' && r.target_id)
          .map((r) => r.target_id)
      )
    );

    const resourceIds = Array.from(
      new Set(
        reportList
          .filter((r) => r.target_type === 'resource' && r.target_id)
          .map((r) => r.target_id)
      )
    );

    const reportedProfileIds = Array.from(
      new Set(
        reportList
          .filter((r) => r.target_type === 'profile' && r.target_id)
          .map((r) => r.target_id)
      )
    );

    let msgList = [];
    if (chatIds.length > 0) {
      const { data: messages } = await supabase
        .from('chat_messages')
        .select('*')
        .in('id', chatIds);
      msgList = messages || [];
    }

    let resList = [];
    if (resourceIds.length > 0) {
      const { data: resources } = await supabase
        .from('resources')
        .select('*')
        .in('id', resourceIds);
      resList = resources || [];
    }

    const userIds = Array.from(
      new Set([
        ...msgList.map((m) => m.user_id).filter(Boolean),
        ...resList.map((res) => res.uploader_id || res.user_id).filter(Boolean),
        ...reportedProfileIds,
      ])
    );

    const groupIds = Array.from(
      new Set([
        ...msgList.map((m) => m.group_id).filter(Boolean),
        ...resList.map((res) => res.group_id).filter(Boolean),
      ])
    );

    let profileMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, role, major, semester')
        .in('id', userIds);
      (profiles || []).forEach((p) => {
        profileMap[p.id] = p;
      });
    }

    let groupMap = {};
    if (groupIds.length > 0) {
      const { data: groups } = await supabase
        .from('study_groups')
        .select('id, name')
        .in('id', groupIds);
      (groups || []).forEach((g) => {
        groupMap[g.id] = g;
      });
    }

    const chatMap = {};
    msgList.forEach((m) => {
      chatMap[m.id] = {
        ...m,
        senderName: profileMap[m.user_id]?.full_name || 'Unknown User',
        groupName: groupMap[m.group_id]?.name || 'Study Group',
      };
    });

    const resourceMap = {};
    resList.forEach((res) => {
      const ownerId = res.uploader_id || res.user_id;
      resourceMap[res.id] = {
        ...res,
        uploaderName: profileMap[ownerId]?.full_name || 'Unknown Member',
        groupName: groupMap[res.group_id]?.name || 'Study Group',
      };
    });

    const enriched = reportList.map((r) => ({
      ...r,
      reportedMessage: r.target_type === 'chat_message' ? chatMap[r.target_id] || null : null,
      reportedResource: r.target_type === 'resource' ? resourceMap[r.target_id] || null : null,
      reportedProfile: r.target_type === 'profile' ? profileMap[r.target_id] || null : null,
    }));

    setReports(enriched);
    setLoading(false);
  }, []);

  const loadProfiles = useCallback(async () => {
    setLoadingProfiles(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading profiles:', error.message);
      setProfilesList([]);
    } else {
      setProfilesList(data || []);
    }
    setLoadingProfiles(false);
  }, []);

  useEffect(() => {
    loadReports();
    loadProfiles();
  }, [loadReports, loadProfiles]);

  async function updateStatus(reportId, status) {
    setActionError('');
    setActionNotice('');
    setBusyId(reportId);

    const { error } = await supabase
      .from('content_reports')
      .update({
        status,
        reviewed_by: user?.id || null,
      })
      .eq('id', reportId);

    setBusyId(null);

    if (error) {
      console.error('Error updating report:', error.message);
      setActionError(error.message);
      return;
    }

    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status, reviewed_by: user?.id } : r))
    );
  }

  async function handleDeleteResource(report) {
    const res = report.reportedResource;
    if (!res?.id) {
      setActionError('Resource not found or already deleted.');
      return;
    }

    setActionError('');
    setActionNotice('');
    setBusyId(report.id);

    try {
      if (res.file_path) {
        const { error: storageErr } = await supabase.storage
          .from('group-resources')
          .remove([res.file_path]);
        if (storageErr) {
          console.warn('Storage removal warning:', storageErr.message);
        }
      }

      const { error: delErr } = await supabase
        .from('resources')
        .delete()
        .eq('id', res.id);

      if (delErr) {
        setActionError(delErr.message);
        setBusyId(null);
        return;
      }

      const { error: updErr } = await supabase
        .from('content_reports')
        .update({
          status: 'reviewed',
          reviewed_by: user?.id || null,
        })
        .eq('id', report.id);

      if (updErr) {
        setActionError(updErr.message);
        setBusyId(null);
        return;
      }

      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id
            ? { ...r, status: 'reviewed', reviewed_by: user?.id, reportedResource: null }
            : r
        )
      );
      setActionNotice('Resource deleted and report marked as reviewed.');
    } catch (err) {
      console.error('Delete resource failed:', err);
      setActionError('Failed to delete resource.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveFromGroups(report) {
    const targetUserId = report.target_id;
    if (!targetUserId) return;

    setActionError('');
    setActionNotice('');
    setBusyId(report.id);

    try {
      const { error: delMembersErr } = await supabase
        .from('group_members')
        .delete()
        .eq('user_id', targetUserId);

      if (delMembersErr) {
        setActionError(delMembersErr.message);
        setBusyId(null);
        return;
      }

      const { error: updErr } = await supabase
        .from('content_reports')
        .update({
          status: 'reviewed',
          reviewed_by: user?.id || null,
        })
        .eq('id', report.id);

      if (updErr) {
        setActionError(updErr.message);
        setBusyId(null);
        return;
      }

      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id ? { ...r, status: 'reviewed', reviewed_by: user?.id } : r
        )
      );
      setActionNotice('Removed reported account from all study groups and marked report reviewed.');
    } catch (err) {
      console.error('Failed to remove from groups:', err);
      setActionError('Could not remove user from groups.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveProfile(profileRow) {
    if (!profileRow?.id || profileRow.id === user?.id) return;
    setActionError('');
    setActionNotice('');
    setBusyId(profileRow.id);

    try {
      await supabase.from('group_members').delete().eq('user_id', profileRow.id);

      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', profileRow.id);

      if (error) {
        setActionError(error.message);
        setBusyId(null);
        return;
      }

      setProfilesList((prev) => prev.filter((p) => p.id !== profileRow.id));
      setActionNotice(`Removed profile "${profileRow.full_name || profileRow.id}".`);
    } catch (err) {
      console.error('Error removing profile:', err);
      setActionError('Failed to remove profile.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Content & Account Moderation</h1>
          <p className="text-sm text-ink-500 mt-0.5">
            Review reported chats, resources, and accounts, and manage user profiles
          </p>
        </div>

        <div className="flex items-center gap-2 bg-ink-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'reports'
                ? 'bg-white text-ink-900 shadow-xs'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            <Flag size={15} /> Reports ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profiles')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'profiles'
                ? 'bg-white text-ink-900 shadow-xs'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            <Users size={15} /> Profiles ({profilesList.length})
          </button>
        </div>
      </div>

      {actionError && (
        <div className="text-sm text-error-600 bg-error-50 border border-error-200 rounded-xl p-3">
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div className="text-sm text-success-700 bg-success-50 border border-success-200 rounded-xl p-3">
          {actionNotice}
        </div>
      )}

      {activeTab === 'reports' ? (
        loading ? (
          <div className="text-center py-12 text-ink-500">Loading reports...</div>
        ) : reports.length === 0 ? (
          <div className="card p-8">
            <EmptyState
              description="Reported messages, shared resources, or accounts will appear here for review."
              icon={ShieldAlert}
              title="No reports submitted"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => {
              const isBusy = busyId === r.id;

              return (
                <div key={r.id} className="card p-4 flex items-start justify-between gap-4 flex-wrap">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-brand-50 text-brand-700">
                        {r.target_type}
                      </span>
                      <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-ink-100 text-ink-700 capitalize">
                        {r.status}
                      </span>
                      <span className="text-xs text-ink-400">{formatRelativeTime(r.created_at)}</span>
                    </div>

                    <p className="text-sm text-ink-900 font-medium">{r.reason || 'No reason provided'}</p>

                    {r.target_type === 'chat_message' && (
                      <div className="bg-ink-50 border border-ink-100 rounded-xl p-3 text-xs space-y-1">
                        {r.reportedMessage ? (
                          <>
                            <div className="flex items-center gap-1.5 text-ink-500 font-medium">
                              <MessageSquare size={13} />
                              <span>
                                {r.reportedMessage.groupName} · Sent by {r.reportedMessage.senderName}
                              </span>
                            </div>
                            <p className="text-sm text-ink-800">"{r.reportedMessage.content}"</p>
                          </>
                        ) : (
                          <p className="text-ink-500">Reported message no longer available or restricted.</p>
                        )}
                      </div>
                    )}

                    {r.target_type === 'resource' && (
                      <div className="bg-ink-50 border border-ink-100 rounded-xl p-3 text-xs space-y-1">
                        {r.reportedResource ? (
                          <>
                            <div className="flex items-center gap-1.5 text-ink-500 font-medium">
                              <FileText size={13} />
                              <span>
                                {r.reportedResource.groupName} · Uploaded by {r.reportedResource.uploaderName}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-ink-900">
                              {r.reportedResource.title}{' '}
                              <span className="text-xs font-normal text-ink-500">
                                ({formatFileSize(r.reportedResource.file_size)})
                              </span>
                            </p>
                            {r.reportedResource.description && (
                              <p className="text-ink-600">{r.reportedResource.description}</p>
                            )}
                          </>
                        ) : (
                          <p className="text-ink-500">Resource already deleted or unavailable.</p>
                        )}
                      </div>
                    )}

                    {r.target_type === 'profile' && (
                      <div className="bg-ink-50 border border-ink-100 rounded-xl p-3 text-xs space-y-1">
                        <p className="font-medium text-ink-900">
                          Reported Account: {r.reportedProfile?.full_name || 'Member'} ({r.reportedProfile?.role || 'student'})
                        </p>
                        <p className="text-ink-500">
                          {r.reportedProfile?.major || 'No major'} · {r.reportedProfile?.semester || 'No semester'}
                        </p>
                      </div>
                    )}

                    <p className="text-xs text-ink-500 break-all">
                      Target ID: {r.target_id} · Reporter ID: {r.reporter_id}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {r.target_type === 'resource' && r.reportedResource && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteResource(r)}
                        className="btn-secondary text-xs py-1.5 px-3 text-error-600 hover:bg-error-50 border-error-200"
                      >
                        <Trash2 size={14} /> Delete Resource
                      </button>
                    )}

                    {r.target_type === 'profile' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemoveFromGroups(r)}
                        className="btn-secondary text-xs py-1.5 px-3 text-error-600 hover:bg-error-50 border-error-200"
                      >
                        <UserX size={14} /> Remove from Groups
                      </button>
                    )}

                    {r.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateStatus(r.id, 'reviewed')}
                          className="btn-primary text-xs py-1.5 px-3"
                        >
                          <CheckCircle size={14} /> Mark Reviewed
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateStatus(r.id, 'dismissed')}
                          className="btn-secondary text-xs py-1.5 px-3"
                        >
                          <XCircle size={14} /> Dismiss
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : loadingProfiles ? (
        <div className="text-center py-12 text-ink-500">Loading profiles...</div>
      ) : (
        <div className="card divide-y divide-ink-100">
          {profilesList.map((p) => {
            const isSelf = p.id === user?.id;
            return (
              <div key={p.id} className="p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={p.full_name || 'User'} url={p.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-ink-900 truncate">
                        {p.full_name || 'Unnamed User'}
                      </p>
                      <span className="px-2 py-0.5 text-xs rounded-full bg-brand-50 text-brand-700 capitalize">
                        {p.role || 'student'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-500 truncate">
                      {p.major || 'No major'} · {p.semester || 'No semester'} · ID: {p.id}
                    </p>
                  </div>
                </div>

                {!isSelf && p.role !== 'admin' && (
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleRemoveProfile(p)}
                    className="btn-secondary text-xs py-1.5 px-3 text-error-600 hover:bg-error-50 border-error-200"
                  >
                    <Trash2 size={14} /> Remove Profile
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}