import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

export function useUserGroups() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('group_members')
      .select('group_id, study_groups(*)')
      .eq('user_id', user.id)
      .eq('status', 'active');
    const userGroups = (data || []).map((d) => d.study_groups).filter(Boolean);
    setGroups(userGroups);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  return { groups, loading, reload: load };
}

export function useGroupMembership(groupId) {
  const { user } = useAuth();
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId || !user) { setLoading(false); return; }
    supabase
      .from('group_members')
      .select('*')
      .eq('group_id', groupId)
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        setMembership(data);
        setLoading(false);
      });
  }, [groupId, user]);

  return { membership, loading, isMember: membership?.status === 'active', isCreator: membership?.role === 'creator' };
}

export function logActivity(groupId, userId, type, entityId, metadata) {
  return supabase.from('activity_feed').insert({
    group_id: groupId,
    user_id: userId,
    type,
    entity_id: entityId || null,
    metadata: metadata || {},
  });
}
