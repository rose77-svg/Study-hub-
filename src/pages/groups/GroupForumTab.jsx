import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { MessageSquare, Plus, Pin, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/hooks';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupForumTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState(null);

  async function loadTopics() {
    setLoading(true);

    // 1. Fetch topics directly for this group
    const { data: topicsData, error: topicsError } = await supabase
      .from('forum_topics')
      .select('*')
      .eq('group_id', group.id)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false });

    if (topicsError) {
      console.error('Error fetching forum topics:', topicsError);
      setLoading(false);
      return;
    }

    if (!topicsData || topicsData.length === 0) {
      console.log('No forum topics found for group.id:', group.id);
      setTopics([]);
      setLoading(false);
      return;
    }

    // 2. Fetch profiles and reply counts safely without relying on implicit foreign key joins
    const topicsWithDetails = await Promise.all(
      topicsData.map(async (t) => {
        let profile = null;
        if (t.user_id) {
          const { data: pData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', t.user_id)
            .maybeSingle();
          profile = pData;
        }

        const { data: replies } = await supabase
          .from('forum_replies')
          .select('id')
          .eq('topic_id', t.id);

        return {
          ...t,
          profile,
          replies: replies || [],
        };
      })
    );

    setTopics(topicsWithDetails);
    setLoading(false);
  }

  useEffect(() => {
    if (group?.id) {
      loadTopics();
    }
  }, [group?.id]);

  async function openTopic(topic) {
    // Fetch replies with author profiles when a topic is selected
    const { data: repliesData } = await supabase
      .from('forum_replies')
      .select('*')
      .eq('topic_id', topic.id)
      .order('created_at', { ascending: true });

    const repliesWithProfiles = await Promise.all(
      (repliesData || []).map(async (r) => {
        let profile = null;
        if (r.user_id) {
          const { data: pData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', r.user_id)
            .maybeSingle();
          profile = pData;
        }
        return { ...r, profile };
      })
    );

    setSelectedTopic({ ...topic, replies: repliesWithProfiles });
  }

  if (selectedTopic) {
    return (
      <TopicView
        topic={selectedTopic}
        group={group}
        onBack={() => {
          setSelectedTopic(null);
          loadTopics();
        }}
        userId={user?.id || ''}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Discussion Forum</h3>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> New Topic
        </button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-ink-400">Loading topics...</div>
      ) : topics.length === 0 ? (
        <div className="card p-8">
          <EmptyState
            icon={MessageSquare}
            title="No discussions yet"
            description="Start a discussion topic to get the conversation going"
            action={
              <button onClick={() => setShowCreate(true)} className="btn-primary">
                <Plus size={16} /> New Topic
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-2">
          {topics.map((t) => (
            <button
              key={t.id}
              onClick={() => openTopic(t)}
              className="card-hover p-4 w-full text-left flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
                <MessageSquare size={18} className="text-brand-600" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  {t.pinned && <Pin size={14} className="text-accent-500" />}
                  <p className="font-medium text-ink-900 truncate">{t.title}</p>
                </div>
                <p className="text-xs text-ink-500 mt-0.5">
                  {t.profile?.full_name || 'Member'} · {formatRelativeTime(t.updated_at || t.created_at)} ·{' '}
                  {t.replies.length} {t.replies.length === 1 ? 'reply' : 'replies'}
                </p>
              </div>
              <Avatar
                name={t.profile?.full_name || ''}
                url={t.profile?.avatar_url}
                size="sm"
              />
            </button>
          ))}
        </div>
      )}

      <CreateTopicModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        groupId={group?.id}
        userId={user?.id || ''}
        onCreated={() => {
          setShowCreate(false);
          loadTopics();
        }}
      />
    </div>
  );
}

function TopicView({ topic, group, onBack, userId }) {
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  async function postReply(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setReplying(true);

    const { error } = await supabase
      .from('forum_replies')
      .insert({ topic_id: topic.id, user_id: userId, content: replyText.trim() });

    if (error) {
      console.error('Error posting reply:', error);
      setReplying(false);
      return;
    }

    await supabase
      .from('forum_topics')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', topic.id);

    setReplyText('');
    setReplying(false);
    onBack();
  }

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-700"
      >
        <ArrowLeft size={16} /> Back to Forum
      </button>

      <div className="card p-5">
        <div className="flex items-start gap-3">
          <Avatar
            name={topic.profile?.full_name || ''}
            url={topic.profile?.avatar_url}
            size="md"
          />
          <div className="flex-1">
            <h2 className="text-lg font-bold text-ink-900">{topic.title}</h2>
            <p className="text-xs text-ink-500 mt-0.5">
              {topic.profile?.full_name || 'Member'} · {formatRelativeTime(topic.created_at)}
            </p>
          </div>
        </div>
        {topic.content && (
          <p className="text-sm text-ink-700 mt-3 whitespace-pre-wrap">{topic.content}</p>
        )}
      </div>

      <div className="space-y-3">
        {topic.replies.map((r) => (
          <div key={r.id} className="card p-4 flex items-start gap-3">
            <Avatar name={r.profile?.full_name || ''} url={r.profile?.avatar_url} size="sm" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink-900 text-sm">
                  {r.profile?.full_name || 'Member'}
                </span>
                <span className="text-xs text-ink-400">
                  {formatRelativeTime(r.created_at)}
                </span>
              </div>
              <p className="text-sm text-ink-700 mt-1 whitespace-pre-wrap">{r.content}</p>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={postReply} className="card p-4">
        <label className="label">Post a reply</label>
        <textarea
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          className="input min-h-[80px] resize-y"
          placeholder="Write your reply..."
        />
        <div className="flex justify-end mt-3">
          <button
            type="submit"
            disabled={!replyText.trim() || replying}
            className="btn-primary"
          >
            {replying ? <Spinner size={16} /> : 'Post Reply'}
          </button>
        </div>
      </form>
    </div>
  );
}

function CreateTopicModal({ open, onClose, groupId, userId, onCreated }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);

    const { data, error } = await supabase
      .from('forum_topics')
      .insert({ group_id: groupId, user_id: userId, title: title.trim(), content: content.trim() })
      .select()
      .single();

    if (error) {
      console.error('Error creating topic:', error);
      setLoading(false);
      return;
    }

    if (data) {
      await logActivity(groupId, userId, 'forum_post', data.id);
    }

    setLoading(false);
    setTitle('');
    setContent('');

    if (onCreated) {
      onCreated();
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Discussion Topic">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input"
            placeholder="Topic title"
          />
        </div>
        <div>
          <label className="label">Content</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="input min-h-[100px] resize-y"
            placeholder="Describe the topic..."
          />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? <Spinner size={16} /> : 'Create Topic'}
          </button>
        </div>
      </form>
    </Modal>
  );
}