import { useEffect, useState } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { BookOpen, Plus, ArrowLeft, Pencil, Save, X, History, Clock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/hooks';
import { slugify, formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupWikiTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [revisions, setRevisions] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  async function loadArticles() {
    setLoading(true);

    // 1. Fetch articles directly for this group
    const { data: articlesData, error: articlesError } = await supabase
      .from('wiki_articles')
      .select('*')
      .eq('group_id', group.id)
      .order('updated_at', { ascending: false });

    if (articlesError) {
      console.error('Error fetching wiki articles:', articlesError);
      setLoading(false);
      return;
    }

    if (!articlesData || articlesData.length === 0) {
      console.log('No wiki articles found for group.id:', group.id);
      setArticles([]);
      setLoading(false);
      return;
    }

    // 2. Safely fetch profile details for author without rely-on foreign key constraints
    const articlesWithProfiles = await Promise.all(
      articlesData.map(async (a) => {
        let profile = null;
        const authorId = a.author_id || a.user_id; // Support author_id or fallback user_id
        if (authorId) {
          const { data: pData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authorId)
            .maybeSingle();
          profile = pData;
        }
        return { ...a, profile };
      })
    );

    setArticles(articlesWithProfiles);
    setLoading(false);
  }

  useEffect(() => {
    if (group?.id) {
      loadArticles();
    }
  }, [group?.id]);

  async function openArticle(a) {
    setSelected(a);
    setEditing(false);
    setShowHistory(false);
  }

  async function loadRevisions(articleId) {
    const { data: revisionsData, error: revError } = await supabase
      .from('wiki_revisions')
      .select('*')
      .eq('article_id', articleId)
      .order('edited_at', { ascending: false });

    if (revError) {
      console.error('Error loading revisions:', revError);
      return;
    }

    const revisionsWithProfiles = await Promise.all(
      (revisionsData || []).map(async (r) => {
        let profile = null;
        const authorId = r.author_id || r.user_id;
        if (authorId) {
          const { data: pData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authorId)
            .maybeSingle();
          profile = pData;
        }
        return { ...r, profile };
      })
    );

    setRevisions(revisionsWithProfiles);
  }

  function startEdit() {
    if (!selected) return;
    setEditTitle(selected.title);
    setEditContent(selected.content);
    setEditing(true);
  }

  async function saveEdit() {
    if (!selected || !user) return;

    // Save previous snapshot to revisions
    await supabase.from('wiki_revisions').insert({
      article_id: selected.id,
      author_id: user.id,
      content: selected.content,
    });

    // Update article
    const { error } = await supabase
      .from('wiki_articles')
      .update({
        title: editTitle,
        content: editContent,
        updated_at: new Date().toISOString(),
      })
      .eq('id', selected.id);

    if (error) {
      console.error('Error saving article edit:', error);
      return;
    }

    await logActivity(group.id, user.id, 'wiki_edit', selected.id);
    setEditing(false);
    loadArticles();
    setSelected({ ...selected, title: editTitle, content: editContent });
  }

  if (selected) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <button
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-700"
        >
          <ArrowLeft size={16} /> Back to Wiki
        </button>

        <div className="card p-6">
          {editing ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ink-900">Edit Article</h2>
                <div className="flex gap-2">
                  <button onClick={() => setEditing(false)} className="btn-ghost">
                    <X size={16} /> Cancel
                  </button>
                  <button onClick={saveEdit} className="btn-primary">
                    <Save size={16} /> Save
                  </button>
                </div>
              </div>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="input text-lg font-semibold"
              />
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="input min-h-[400px] resize-y font-mono text-sm"
              />
            </div>
          ) : (
            <div>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-2xl font-bold text-ink-900">{selected.title}</h1>
                  <p className="text-sm text-ink-500 mt-1">
                    By {selected.profile?.full_name || 'Member'} · Last updated{' '}
                    {formatRelativeTime(selected.updated_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      loadRevisions(selected.id);
                      setShowHistory(!showHistory);
                    }}
                    className="btn-secondary"
                  >
                    <History size={16} /> History
                  </button>
                  <button onClick={startEdit} className="btn-primary">
                    <Pencil size={16} /> Edit
                  </button>
                </div>
              </div>
              <div className="prose prose-sm max-w-none text-ink-700 whitespace-pre-wrap">
                {selected.content || 'This article has no content yet. Click Edit to add some.'}
              </div>
            </div>
          )}
        </div>

        {showHistory && (
          <div className="card p-5">
            <h3 className="font-semibold text-ink-900 mb-3">Revision History</h3>
            {revisions.length === 0 ? (
              <p className="text-sm text-ink-400 text-center py-4">No edits have been made yet</p>
            ) : (
              <div className="space-y-2">
                {revisions.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-ink-50">
                    <Clock size={16} className="text-ink-400 shrink-0" />
                    <Avatar name={r.profile?.full_name || ''} url={r.profile?.avatar_url} size="xs" />
                    <span className="text-sm text-ink-700">{r.profile?.full_name || 'Member'}</span>
                    <span className="text-xs text-ink-400 ml-auto">
                      {formatRelativeTime(r.edited_at || r.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Knowledge Wiki</h3>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> New Article
        </button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading...</div>
      ) : articles.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={BookOpen}
            title="No wiki articles yet"
            description="Create a wiki article to start building shared knowledge for your group"
            action={
              <button onClick={() => setShowCreate(true)} className="btn-primary">
                <Plus size={16} /> New Article
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {articles.map((a) => (
            <button key={a.id} onClick={() => openArticle(a)} className="card-hover p-4 text-left">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
                  <BookOpen size={18} className="text-brand-600" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-ink-900">{a.title}</p>
                  <p className="text-sm text-ink-500 mt-0.5 line-clamp-2">{a.content || 'No content'}</p>
                  <p className="text-xs text-ink-400 mt-2">
                    {a.profile?.full_name || 'Member'} · {formatRelativeTime(a.updated_at)}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <CreateArticleModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        groupId={group.id}
        userId={user?.id || ''}
        onCreated={() => {
          setShowCreate(false);
          loadArticles();
        }}
      />
    </div>
  );
}

function CreateArticleModal({ open, onClose, groupId, userId, onCreated }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [subject, setSubject] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);

    const { data, error } = await supabase
      .from('wiki_articles')
      .insert({
        group_id: groupId,
        author_id: userId,
        title,
        slug: slugify(title),
        content,
        subject,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating wiki article:', error);
      setLoading(false);
      return;
    }

    if (data) {
      await logActivity(groupId, userId, 'wiki_edit', data.id);
    }

    setLoading(false);
    setTitle('');
    setContent('');
    setSubject('');
    onCreated();
  }

  return (
    <Modal open={open} onClose={onClose} title="New Wiki Article" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input"
            placeholder="Article title"
          />
        </div>
        <div>
          <label className="label">Subject (optional)</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="input"
            placeholder="e.g. Chapter 3 Notes"
          />
        </div>
        <div>
          <label className="label">Content</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="input min-h-[200px] resize-y font-mono text-sm"
            placeholder="Write your article content..."
          />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? <Spinner size={16} /> : 'Create Article'}
          </button>
        </div>
      </form>
    </Modal>
  );
}