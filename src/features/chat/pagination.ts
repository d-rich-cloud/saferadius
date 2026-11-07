import type { TeamMessage } from '@/types/team';

export type MessageCursor = {
  createdAt: string;
  id: string;
};

export function cursorFromMessage(message: TeamMessage): MessageCursor {
  return { createdAt: message.created_at, id: message.id };
}

/** Keyset: older than cursor (for infinite scroll upward). */
export function isOlderThanCursor(message: TeamMessage, cursor: MessageCursor): boolean {
  if (message.created_at < cursor.createdAt) return true;
  if (message.created_at > cursor.createdAt) return false;
  return message.id < cursor.id;
}

export function mergeMessagesById(existing: TeamMessage[], incoming: TeamMessage[]): TeamMessage[] {
  const map = new Map<string, TeamMessage>();
  for (const m of existing) {
    const key = m.client_id ? `c:${m.client_id}` : m.id;
    map.set(key, m);
  }
  for (const m of incoming) {
    const key = m.client_id ? `c:${m.client_id}` : m.id;
    const prev = map.get(key);
    if (!prev || prev._status === 'pending' || prev._status === 'failed') {
      map.set(key, { ...m, _status: 'sent' });
    } else if (prev.id.startsWith('local:') && !m.id.startsWith('local:')) {
      map.set(key, { ...m, _status: 'sent' });
    } else {
      map.set(key, { ...prev, ...m, _status: m._status ?? 'sent' });
    }
  }
  return [...map.values()].sort((a, b) => {
    const t = Date.parse(a.created_at) - Date.parse(b.created_at);
    if (t !== 0) return t;
    return a.id.localeCompare(b.id);
  });
}

export function dedupeOptimistic(messages: TeamMessage[], confirmed: TeamMessage): TeamMessage[] {
  return mergeMessagesById(
    messages.filter(
      (m) =>
        !(m._status === 'pending' && confirmed.client_id && m.client_id === confirmed.client_id),
    ),
    [confirmed],
  );
}

export function countUnread(
  messages: TeamMessage[],
  lastReadAt: string | null,
  viewerId: string,
): number {
  if (!lastReadAt) {
    return messages.filter((m) => m.sender_id !== viewerId && !m.deleted_at).length;
  }
  const readMs = Date.parse(lastReadAt);
  return messages.filter(
    (m) => m.sender_id !== viewerId && !m.deleted_at && Date.parse(m.created_at) > readMs,
  ).length;
}
