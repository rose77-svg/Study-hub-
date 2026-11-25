import { useEffect, useState, useCallback } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { FileText, Upload, Download, Video, File, Image, AlertCircle, X, Flag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/hooks';
import { formatRelativeTime, formatFileSize } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupResourcesTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportType, setReportType] = useState('resource');
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadResources = useCallback(async () => {
    if (!group?.id) return;
    setLoading(true);

    try {
      const { data: rawResources, error } = await supabase
        .from('resources')
        .select('*')
        .eq('group_id', group.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching resources:', error.message);
        setResources([]);
        setLoading(false);
        return;
      }

      const resourceList = rawResources || [];
      const uploaderIds = Array.from(
        new Set(resourceList.map((r) => r.uploader_id || r.user_id).filter(Boolean))
      );

      let profileMap = {};
      if (uploaderIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', uploaderIds);

        (profiles || []).forEach((p) => {
          profileMap[p.id] = p;
        });
      }

      const enrichedResources = resourceList.map((r) => {
        const uid = r.uploader_id || r.user_id;
        return {
          ...r,
          profile: profileMap[uid] || { full_name: 'Member' },
        };
      });

      setResources(enrichedResources);
    } catch (err) {
      console.error('Failed to load resources:', err);
    } finally {
      setLoading(false);
    }
  }, [group?.id]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  function fileIcon(type) {
    if (!type) return File;
    if (type.startsWith('video/')) return Video;
    if (type.startsWith('image/')) return Image;
    if (type === 'application/pdf') return FileText;
    return File;
  }

  function openReport(resource, type) {
    setReportTarget(resource);
    setReportType(type);
    setReportReason('');
    setReportError('');
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!reportTarget || !user || !reportReason.trim()) return;

    const targetId = reportType === 'profile'
      ? (reportTarget.uploader_id || reportTarget.user_id)
      : reportTarget.id;

    if (!targetId) {
      setReportError('Could not identify target to report.');
      return;
    }

    setSubmittingReport(true);
    setReportError('');

    const { error } = await supabase.from('content_reports').insert({
      reporter_id: user.id,
      target_type: reportType,
      target_id: targetId,
      reason: reportReason.trim(),
      status: 'pending',
    });

    setSubmittingReport(false);

    if (error) {
      setReportError(error.message);
      return;
    }

    setReportTarget(null);
    setReportReason('');
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Resource Library</h3>
        <button onClick={() => setShowUpload(true)} className="btn-primary">
          <Upload size={16} /> Upload
        </button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading resources...</div>
      ) : resources.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={FileText}
            title="No resources yet"
            description="Upload PDFs, slides, videos, or any study materials to share with the group"
            action={
              <button onClick={() => setShowUpload(true)} className="btn-primary">
                <Upload size={16} /> Upload Resource
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((r) => {
            const Icon = fileIcon(r.file_type);
            const isPdf = r.file_type === 'application/pdf';
            const ownerId = r.uploader_id || r.user_id;
            const isMine = ownerId === user?.id;

            return (
              <div key={r.id} className="card-hover p-4 flex flex-col">
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-11 h-11 rounded-xl bg-accent-50 flex items-center justify-center shrink-0">
                    <Icon size={22} className="text-accent-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink-900 truncate">{r.title}</p>
                    <p className="text-xs text-ink-500">
                      {formatFileSize(r.file_size)} · {formatRelativeTime(r.created_at)}
                    </p>
                  </div>
                </div>
                {r.description && <p className="text-sm text-ink-600 line-clamp-2 mb-3">{r.description}</p>}
                <div className="flex items-center justify-between mt-auto pt-3 border-t border-ink-100">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Avatar name={r.profile?.full_name || 'U'} url={r.profile?.avatar_url} size="xs" />
                    <span className="text-xs text-ink-500 truncate">{r.profile?.full_name || 'Member'}</span>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {isPdf && (
                      <button
                        onClick={() => navigate(`/app/groups/${group.id}/resources/${r.id}`)}
                        className="p-1.5 rounded-lg text-ink-400 hover:bg-brand-50 hover:text-brand-600 transition-colors"
                        title="View & annotate"
                      >
                        <FileText size={16} />
                      </button>
                    )}
                    <a
                      href={r.file_url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-700 transition-colors"
                      title="Download"
                    >
                      <Download size={16} />
                    </a>
                    {!isMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => openReport(r, 'resource')}
                          className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-error-600 transition-colors"
                          title="Report resource"
                        >
                          <Flag size={15} />
                        </button>
                        {ownerId && (
                          <button
                            type="button"
                            onClick={() => openReport(r, 'profile')}
                            className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-error-600 transition-colors"
                            title="Report uploader account"
                          >
                            <AlertCircle size={15} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UploadModal
        open={showUpload}
        onClose={() => setShowUpload(false)}
        groupId={group.id}
        userId={user?.id || ''}
        onUploaded={() => {
          setShowUpload(false);
          loadResources();
        }}
      />

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={reportType === 'profile' ? 'Report Account' : 'Report Resource'}
      >
        <form onSubmit={handleReportSubmit} className="space-y-4">
          <p className="text-sm text-ink-600">
            {reportType === 'profile' ? (
              <>Reporting account: <span className="font-medium text-ink-900">{reportTarget?.profile?.full_name || 'Member'}</span></>
            ) : (
              <>Reporting resource: <span className="font-medium text-ink-900">{reportTarget?.title}</span></>
            )}
          </p>
          <div>
            <label className="label">Reason</label>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="input min-h-[70px] resize-y"
              placeholder="Describe the issue..."
              required
            />
          </div>
          {reportError && <p className="text-xs text-error-600">{reportError}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setReportTarget(null)} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="submit" disabled={submittingReport} className="btn-primary flex-1">
              {submittingReport ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function UploadModal({ open, onClose, groupId, userId, onUploaded }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select a file');
      return;
    }
    setError('');
    setUploading(true);

    try {
      const filePath = `${groupId}/${crypto.randomUUID()}-${file.name}`;

      const { error: upErr } = await supabase.storage.from('group-resources').upload(filePath, file);
      if (upErr) {
        setError(upErr.message);
        setUploading(false);
        return;
      }

      const { data: urlData } = supabase.storage.from('group-resources').getPublicUrl(filePath);

      const { data, error: insErr } = await supabase
        .from('resources')
        .insert({
          group_id: groupId,
          uploader_id: userId,
          title: title.trim() || file.name,
          description: description.trim(),
          subject: subject.trim(),
          file_path: filePath,
          file_url: urlData.publicUrl,
          file_type: file.type,
          file_size: file.size,
        })
        .select()
        .single();

      if (insErr) {
        setError(insErr.message);
        setUploading(false);
        return;
      }

      if (typeof logActivity === 'function') {
        await logActivity(groupId, userId, 'resource_added', data?.id, { title: title || file.name });
      }

      setTitle('');
      setDescription('');
      setSubject('');
      setFile(null);
      setUploading(false);
      onUploaded();
    } catch (err) {
      console.error('Upload failed:', err);
      setError('An unexpected error occurred during upload.');
      setUploading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Upload Resource">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input"
            placeholder="Leave blank to use filename"
          />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input min-h-[60px] resize-y"
            placeholder="What is this resource about?"
          />
        </div>
        <div>
          <label className="label">Subject (optional)</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="input"
            placeholder="e.g. Calculus, Week 3"
          />
        </div>
        <div>
          <label className="label">File</label>
          <div className="border-2 border-dashed border-ink-200 rounded-xl p-4 text-center">
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
              id="file-input"
            />
            <label htmlFor="file-input" className="cursor-pointer">
              {file ? (
                <div className="flex items-center justify-center gap-2 text-ink-700">
                  <FileText size={18} />
                  <span className="text-sm font-medium">{file.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setFile(null);
                    }}
                    className="p-0.5 text-ink-400 hover:text-error-500"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <div className="text-ink-500">
                  <Upload size={24} className="mx-auto mb-2 text-ink-400" />
                  <p className="text-sm">Click to select a file</p>
                  <p className="text-xs text-ink-400 mt-0.5">PDFs, images, videos, documents</p>
                </div>
              )}
            </label>
          </div>
        </div>
        {error && (
          <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={uploading} className="btn-primary flex-1">
            {uploading ? <Spinner size={16} /> : 'Upload'}
          </button>
        </div>
      </form>
    </Modal>
  );
}