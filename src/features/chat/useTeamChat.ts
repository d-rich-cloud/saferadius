import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  fetchLatestMessages,
  fetchOlderMessages,
  markTeamRead,
  sendMessage,
} from '@/features/chat/api';
import { countUnread, dedupeOptimistic, mergeMessagesById } from '@/features/chat/pagination';
import { useAuthStore } from '@/features/auth/authStore';
import { nextRealtimeTopic } from '@/lib/realtimeTopic';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { MessageKind, TeamMessage } from '@/types/team';

function randomClientId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function useTeamChat(teamId: string | null, chatVisible: boolean) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [optimistic, setOptimistic] = useState<TeamMessage[]>([]);
  const [lastReadAt, setLastReadAt] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>(() => {
    const current = AppState.currentState;
    return current === 'active' || current === 'background' || current === 'inactive'
      ? current
      : 'active';
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState);
    return () => sub.remove();
  }, []);

  const query = useQuery({
    queryKey: ['team-messages', teamId],
    enabled: Boolean(teamId) && isSupabaseConfigured(),
    queryFn: () => fetchLatestMessages(teamId!),
  });

  const serverMessages = teamId ? (query.data ?? []) : [];
  const messages = mergeMessagesById(serverMessages, optimistic);

  useEffect(() => {
    if (!teamId || !isSupabaseConfigured() || appState !== 'active') return;
    const supabase = getSupabase();
    const channel = supabase
      .channel(nextRealtimeTopic(`chat:${teamId}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'team_messages',
          filter: `team_id=eq.${teamId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['team-messages', teamId] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [teamId, appState, queryClient]);

  useEffect(() => {
    if (!teamId || !chatVisible || !user) return;
    void markTeamRead(teamId).then(() => {
      setLastReadAt(new Date().toISOString());
    });
  }, [teamId, chatVisible, user, messages.length]);

  const send = useCallback(
    async (body: string, kind: MessageKind = 'text', payload: Record<string, unknown> = {}) => {
      if (!teamId || !user) throw new Error('No active team');
      const clientId = randomClientId();
      const pending: TeamMessage = {
        id: `local:${clientId}`,
        team_id: teamId,
        sender_id: user.id,
        body,
        kind,
        payload,
        client_id: clientId,
        created_at: new Date().toISOString(),
        edited_at: null,
        deleted_at: null,
        _status: 'pending',
      };
      setOptimistic((prev) => mergeMessagesById(prev, [pending]));
      try {
        const confirmed = await sendMessage({
          teamId,
          body,
          kind,
          payload,
          clientId,
        });
        setOptimistic((prev) =>
          dedupeOptimistic(prev, { ...confirmed, _status: 'sent' }).filter(
            (m) => m.id.startsWith('local:') || m._status === 'failed',
          ),
        );
        void queryClient.invalidateQueries({ queryKey: ['team-messages', teamId] });
        return confirmed;
      } catch (error) {
        setOptimistic((prev) =>
          prev.map((m) => (m.client_id === clientId ? { ...m, _status: 'failed' as const } : m)),
        );
        throw error;
      }
    },
    [teamId, user, queryClient],
  );

  const retry = useCallback(
    async (failed: TeamMessage) => {
      if (!teamId || !failed.client_id) return;
      setOptimistic((prev) =>
        prev.map((m) =>
          m.client_id === failed.client_id ? { ...m, _status: 'pending' as const } : m,
        ),
      );
      try {
        const confirmed = await sendMessage({
          teamId,
          body: failed.body,
          kind: failed.kind,
          payload: failed.payload,
          clientId: failed.client_id,
        });
        setOptimistic((prev) =>
          dedupeOptimistic(prev, { ...confirmed, _status: 'sent' }).filter((m) =>
            m.id.startsWith('local:'),
          ),
        );
        void queryClient.invalidateQueries({ queryKey: ['team-messages', teamId] });
      } catch {
        setOptimistic((prev) =>
          prev.map((m) =>
            m.client_id === failed.client_id ? { ...m, _status: 'failed' as const } : m,
          ),
        );
      }
    },
    [teamId, queryClient],
  );

  const loadOlder = useCallback(async () => {
    if (!teamId || messages.length === 0 || loadingOlder) return;
    const oldest = messages[0]!;
    setLoadingOlder(true);
    try {
      const older = await fetchOlderMessages(teamId, oldest.created_at, oldest.id);
      queryClient.setQueryData<TeamMessage[]>(['team-messages', teamId], (prev) =>
        mergeMessagesById(older, prev ?? []),
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [teamId, messages, loadingOlder, queryClient]);

  const unread = user ? countUnread(messages, lastReadAt, user.id) : 0;

  return {
    messages,
    loading: query.isLoading,
    loadingOlder,
    send,
    retry,
    loadOlder,
    unread: chatVisible ? 0 : unread,
  };
}
