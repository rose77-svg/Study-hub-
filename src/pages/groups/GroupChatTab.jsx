import { useEffect, useState, useRef, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Send, Flag, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';

export default function GroupChatTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [reportingMsg, setReportingMsg] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [reportBanner, setReportBanner] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const scrollRef = useRef(null);
  const profileCacheRef = useRef({});

  function scrollToBottom() {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }

  const fetchMessages = useCallback(async (showSpinner = false) => {
    if (!group?.id) return;
    if (showSpinner) setLoading(true);

    try {
      const { data: rawMsgs, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('group_id', group.id)
        .order('created_at', { ascending: true })
        .limit(100);

      if (error) {
        console.error('Error fetching chat messages:', error.message);
        return;
      }

      const messageList = rawMsgs || [];
      const missingIds = Array.from(
        new Set(
          messageList
            .map((m) => m.user_id)
            .filter((uid) => uid && !profileCacheRef.current[uid])
        )
      );

      if (missingIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', missingIds);

        (profiles || []).forEach((p) => {
          profileCacheRef.current[p.id] = p;
        });
      }

      const enrichedMessages = messageList.map((m) => ({
        ...m,
        profile: profileCacheRef.current[m.user_id] || { full_name: 'Member' },
      }));

      setMessages((prev) => {
        const isSame =
          prev.length === enrichedMessages.length &&
          prev[prev.length - 1]?.id === enrichedMessages[enrichedMessages.length - 1]?.id;
        if (isSame) return prev;
        setTimeout(scrollToBottom, 50);
        return enrichedMessages;
      });
    } catch (err) {
      console.error('Failed to load chat:', err);
    } finally {
      if (showSpinner) {
        setLoading(false);
        setTimeout(scrollToBottom, 100);
      }
    }
  }, [group?.id]);

  useEffect(() => {
    if (!group?.id) return;
    let active = true;

    fetchMessages(true);

    const channelName = `chat:${group.id}:${crypto.randomUUID()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `group_id=eq.${group.id}`,
        },
        (payload) => {
          if (!active) return;
          const newMsg = payload.new;
          const cachedProfile = profileCacheRef.current[newMsg.user_id];

          // Render immediately without waiting on a profile query
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [
              ...prev,
              {
                ...newMsg,
                profile: cachedProfile || { full_name: 'Member' },
              },
            ];
          });
          setTimeout(scrollToBottom, 30);

          // Fetch sender profile in the background if not cached yet
          if (!cachedProfile && newMsg.user_id) {
            supabase
              .from('profiles')
              .select('*')
              .eq('id', newMsg.user_id)
              .maybeSingle()
              .then(({ data: prof }) => {
                if (!prof || !active) return;
                profileCacheRef.current[newMsg.user_id] = prof;
                setMessages((prev) =>
                  prev.map((m) => (m.id === newMsg.id ? { ...m, profile: prof } : m))
                );
              });
          }
        }
      )
      .subscribe();

    // Lightweight fallback sync in case a WebSocket event is delayed
    const interval = setInterval(() => {
      if (active) fetchMessages(false);
    }, 4000);

    return () => {
      active = false;
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [group?.id, fetchMessages]);

  async function send(e) {
    e.preventDefault();
    if (!input.trim() || !user || !group?.id) return;

    const content = input.trim();
    setInput('');

    const { data: newMsg, error } = await supabase
      .from('chat_messages')
      .insert({
        group_id: group.id,
        user_id: user.id,
        content,
      })
      .select('*')
      .single();

    if (error) {
      console.error('Error sending message:', error.message);
      setInput(content);
      return;
    }

    let userProf = profileCacheRef.current[user.id];
    if (!userProf) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
      if (data) {
        profileCacheRef.current[user.id] = data;
        userProf = data;
      }
    }

    const fullMsg = {
      ...newMsg,
      profile: userProf || { full_name: user.email?.split('@')[0] || 'You' },
    };

    setMessages((prev) => {
      if (prev.some((m) => m.id === fullMsg.id)) return prev;
      return [...prev, fullMsg];
    });
    setTimeout(scrollToBottom, 30);

    await supabase.from('activity_feed').insert({
      group_id: group.id,
      user_id: user.id,
      type: 'chat_message',
    });
  }

  function openReportModal(msg) {
    setReportingMsg(msg);
    setReportReason('');
    setReportStatus('');
  }

  async function submitReport(e) {
    e.preventDefault();
    if (!reportingMsg || !user || !reportReason.trim()) return;

    setSubmittingReport(true);
    setReportStatus('');

    const { error } = await supabase.from('content_reports').insert({
      reporter_id: user.id,
      target_type: 'chat_message',
      target_id: reportingMsg.id,
      reason: reportReason.trim(),
      status: 'pending',
    });

    setSubmittingReport(false);

    if (error) {
      setReportStatus(error.message);
      return;
    }

    setReportingMsg(null);
    setReportReason('');
    setReportBanner('Report submitted to moderators for review.');
    setTimeout(() => setReportBanner(''), 4000);
  }

  return (
    <div className="card flex flex-col h-[calc(100vh-220px)] min-h-[400px]">
      <div className="px-5 py-3 border-b border-ink-100 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink-900">Group Chat</h3>
          <p className="text-xs text-ink-500">Real-time messaging with {group?.name}</p>
        </div>
        {reportBanner && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-success-700 bg-success-50 px-3 py-1.5 rounded-full">
            <CheckCircle2 size={14} />
            {reportBanner}
          </div>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-1">
        {loading ? (
          <p className="text-center text-ink-400 py-8">Loading messages...</p>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={Send}
            title="No messages yet"
            description="Start the conversation by sending a message below"
          />
        ) : (
          messages.map((m, i) => {
            const isMine = m.user_id === user?.id;
            const prevMsg = messages[i - 1];
            const showAvatar =
              !prevMsg ||
              prevMsg.user_id !== m.user_id ||
              new Date(m.created_at).getTime() - new Date(prevMsg.created_at).getTime() > 5 * 60 * 1000;

            return (
              <div
                key={m.id || i}
                className={`flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''} ${showAvatar ? 'mt-3' : 'mt-0.5'}`}
              >
                <div className="w-8 shrink-0">
                  {showAvatar && (
                    <Avatar name={m.profile?.full_name || 'U'} url={m.profile?.avatar_url} size="sm" />
                  )}
                </div>
                <div className={`max-w-[75%] ${isMine ? 'items-end' : ''} flex flex-col`}>
                  {showAvatar && (
                    <div className={`flex items-center gap-2 mb-0.5 ${isMine ? 'flex-row-reverse' : ''}`}>
                      <span className="text-xs font-medium text-ink-700">
                        {isMine ? 'You' : m.profile?.full_name || 'Unknown'}
                      </span>
                      <span className="text-[10px] text-ink-400">{formatTime(m.created_at)}</span>
                    </div>
                  )}
                  <div className={`flex items-center gap-1.5 ${isMine ? 'flex-row-reverse' : ''}`}>
                    <div
                      className={`px-3.5 py-2 rounded-2xl text-sm ${
                        isMine
                          ? 'bg-brand-600 text-white rounded-tr-md'
                          : 'bg-ink-100 text-ink-800 rounded-tl-md'
                      }`}
                    >
                      {m.content}
                    </div>
                    {!isMine && m.id && (
                      <button
                        type="button"
                        onClick={() => openReportModal(m)}
                        className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-error-600 transition-colors shrink-0"
                        title="Report message"
                        aria-label="Report message"
                      >
                        <Flag size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={send} className="p-3 border-t border-ink-100 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="input flex-1"
          placeholder="Type a message..."
        />
        <button type="submit" disabled={!input.trim()} className="btn-primary shrink-0 px-3">
          <Send size={18} />
        </button>
      </form>

      <Modal
        open={Boolean(reportingMsg)}
        onClose={() => setReportingMsg(null)}
        title="Report Message"
      >
        <form onSubmit={submitReport} className="space-y-4">
          <p className="text-sm text-ink-600">
            Reporting message from{' '}
            <span className="font-medium text-ink-900">{reportingMsg?.profile?.full_name || 'Member'}</span>:
          </p>
          <p className="text-xs bg-ink-50 border border-ink-100 rounded-xl p-3 text-ink-700">
            "{reportingMsg?.content}"
          </p>
          <div>
            <label className="label">Reason</label>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="input min-h-[70px] resize-y"
              placeholder="Why is this message inappropriate?"
              required
            />
          </div>
          {reportStatus && <p className="text-xs text-error-600">{reportStatus}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setReportingMsg(null)} className="btn-secondary flex-1">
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