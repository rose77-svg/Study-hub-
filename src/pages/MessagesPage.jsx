import { useEffect, useState, useRef } from 'react';
import { Send, Users, MessageSquare, Hash } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useUserGroups } from '@/lib/hooks';
import Avatar from '@/components/ui/Avatar';
import EmptyState from '@/components/ui/EmptyState';
import { formatTime } from '@/lib/utils';

export default function MessagesPage() {
  const { user } = useAuth();
  const { groups, loading: groupsLoading } = useUserGroups();
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  function scrollToBottom() {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }

  // Auto-select the first group when groups are loaded
  useEffect(() => {
    if (groups && groups.length > 0 && !selectedGroup) {
      setSelectedGroup(groups[0]);
    }
  }, [groups]);

  useEffect(() => {
    if (!selectedGroup?.id) return;

    async function loadMessages() {
      setLoading(true);

      try {
        // 1. Fetch raw messages directly from chat_messages
        const { data: rawMsgs, error } = await supabase
          .from('chat_messages')
          .select('*')
          .eq('group_id', selectedGroup.id)
          .order('created_at', { ascending: true })
          .limit(100);

        if (error) {
          console.error('Error fetching chat messages:', error.message);
          setLoading(false);
          return;
        }

        const messageList = rawMsgs || [];

        // 2. Safely get unique user IDs
        const userIds = Array.from(new Set(messageList.map((m) => m.user_id).filter(Boolean)));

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

        // 3. Attach profiles to messages
        const enrichedMessages = messageList.map((m) => ({
          ...m,
          profile: profileMap[m.user_id] || { full_name: 'User' },
        }));

        setMessages(enrichedMessages);
      } catch (err) {
        console.error('Failed to load chat:', err);
      } finally {
        setLoading(false);
        setTimeout(scrollToBottom, 100);
      }
    }

    loadMessages();

    // 4. Real-time channel for live messages
    const channel = supabase
      .channel(`chat:${selectedGroup.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `group_id=eq.${selectedGroup.id}`,
        },
        async (payload) => {
          const newMsg = payload.new;

          const { data: prof } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', newMsg.user_id)
            .maybeSingle();

          const fullMsg = {
            ...newMsg,
            profile: prof || { full_name: 'User' },
          };

          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, fullMsg];
          });

          setTimeout(scrollToBottom, 50);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedGroup?.id]);

  async function send(e) {
    e.preventDefault();
    if (!input.trim() || !user || !selectedGroup?.id) return;

    const content = input.trim();
    setInput('');

    const { data: newMsg, error } = await supabase
      .from('chat_messages')
      .insert({
        group_id: selectedGroup.id,
        user_id: user.id,
        content,
      })
      .select('*')
      .single();

    if (error) {
      console.error('Error sending message:', error.message);
      return;
    }

    const { data: userProf } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const fullMsg = {
      ...newMsg,
      profile: userProf || { full_name: user.email?.split('@')[0] || 'You' },
    };

    setMessages((prev) => {
      if (prev.some((m) => m.id === fullMsg.id)) return prev;
      return [...prev, fullMsg];
    });

    setTimeout(scrollToBottom, 50);

    await supabase.from('activity_feed').insert({
      group_id: selectedGroup.id,
      user_id: user.id,
      type: 'chat_message',
    });
  }

  if (groupsLoading) {
    return <div className="p-8 text-center text-ink-500">Loading channels...</div>;
  }

  return (
    <div className="h-[calc(100vh-6.5rem)] bg-white rounded-2xl border border-ink-100 flex overflow-hidden shadow-sm">
      {/* Left Sidebar: List of Study Groups */}
      <div className="w-80 border-r border-ink-100 flex flex-col shrink-0 bg-ink-50/50">
        <div className="p-4 border-b border-ink-100 bg-white">
          <h2 className="font-bold text-ink-900 flex items-center gap-2">
            <MessageSquare size={18} className="text-brand-600" />
            Group Messages
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {groups.length === 0 ? (
            <div className="text-center py-8 text-ink-400 text-xs px-4">
              You haven't joined any study groups yet.
            </div>
          ) : (
            groups.map((g) => {
              const isSelected = selectedGroup?.id === g.id;
              return (
                <button
                  key={g.id}
                  onClick={() => setSelectedGroup(g)}
                  className={`w-full text-left p-3 rounded-xl transition-all flex items-center gap-3 ${
                    isSelected
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'hover:bg-ink-100/80 text-ink-700'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-brand-500 text-white' : 'bg-brand-50 text-brand-600'
                    }`}
                  >
                    <Hash size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold text-sm truncate ${isSelected ? 'text-white' : 'text-ink-900'}`}>
                      {g.name}
                    </p>
                    <p className={`text-xs truncate ${isSelected ? 'text-brand-100' : 'text-ink-400'}`}>
                      {g.subject || g.course_code || 'Study Group'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {!selectedGroup ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-ink-400">
            <Users size={40} className="stroke-1 mb-2 text-ink-300" />
            <p className="text-sm font-medium">Select a group to start chatting</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-6 py-3.5 border-b border-ink-100 flex items-center gap-2.5">
              <Hash size={18} className="text-brand-600" />
              <div>
                <h3 className="font-bold text-ink-900 leading-none">{selectedGroup.name}</h3>
                <span className="text-xs text-ink-400 font-medium">
                  {selectedGroup.subject || 'Group Chat'}
                </span>
              </div>
            </div>

            {/* Messages Feed */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-1">
              {loading ? (
                <p className="text-center text-ink-400 py-8">Loading messages...</p>
              ) : messages.length === 0 ? (
                <EmptyState
                  icon={Send}
                  title={`Welcome to #${selectedGroup.name}!`}
                  description="Be the first to say hello."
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
                      className={`flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''} ${
                        showAvatar ? 'mt-3' : 'mt-0.5'
                      }`}
                    >
                      <div className="w-8 shrink-0">
                        {showAvatar && (
                          <Avatar
                            name={m.profile?.full_name || 'U'}
                            url={m.profile?.avatar_url}
                            size="sm"
                          />
                        )}
                      </div>
                      <div className={`max-w-[70%] ${isMine ? 'items-end' : ''} flex flex-col`}>
                        {showAvatar && (
                          <div
                            className={`flex items-center gap-2 mb-0.5 ${
                              isMine ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <span className="text-xs font-medium text-ink-700">
                              {isMine ? 'You' : m.profile?.full_name || 'Unknown'}
                            </span>
                            <span className="text-[10px] text-ink-400">
                              {formatTime(m.created_at)}
                            </span>
                          </div>
                        )}
                        <div
                          className={`px-3.5 py-2 rounded-2xl text-sm ${
                            isMine
                              ? 'bg-brand-600 text-white rounded-tr-md'
                              : 'bg-ink-100 text-ink-800 rounded-tl-md'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Input Bar */}
            <form onSubmit={send} className="p-4 border-t border-ink-100 flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="input flex-1"
                placeholder={`Message #${selectedGroup.name}...`}
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="btn-primary shrink-0 px-3"
              >
                <Send size={18} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}