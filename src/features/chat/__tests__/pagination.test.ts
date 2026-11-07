import { countUnread, dedupeOptimistic, mergeMessagesById } from '@/features/chat/pagination';
import type { TeamMessage } from '@/types/team';

function msg(partial: Partial<TeamMessage> & Pick<TeamMessage, 'id'>): TeamMessage {
  return {
    team_id: 't1',
    sender_id: 'u1',
    body: 'hello',
    kind: 'text',
    payload: {},
    client_id: null,
    created_at: '2026-11-07T12:00:00Z',
    edited_at: null,
    deleted_at: null,
    ...partial,
  };
}

describe('chat pagination / dedupe', () => {
  it('dedupes optimistic pending with confirmed client_id', () => {
    const pending = msg({
      id: 'local:abc',
      client_id: 'abc',
      _status: 'pending',
      sender_id: 'u1',
    });
    const confirmed = msg({
      id: 'server-1',
      client_id: 'abc',
      sender_id: 'u1',
      created_at: '2026-11-07T12:00:01Z',
    });
    const merged = dedupeOptimistic([pending], confirmed);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe('server-1');
    expect(merged[0]?._status).toBe('sent');
  });

  it('mergeMessagesById keeps chronological order', () => {
    const a = msg({ id: 'a', created_at: '2026-11-07T12:00:00Z' });
    const b = msg({ id: 'b', created_at: '2026-11-07T12:01:00Z' });
    const out = mergeMessagesById([b], [a]);
    expect(out.map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('counts unread excluding own messages', () => {
    const list = [
      msg({ id: '1', sender_id: 'me', created_at: '2026-11-07T12:05:00Z' }),
      msg({ id: '2', sender_id: 'other', created_at: '2026-11-07T12:06:00Z' }),
      msg({ id: '3', sender_id: 'other', created_at: '2026-11-07T11:00:00Z' }),
    ];
    expect(countUnread(list, '2026-11-07T12:00:00Z', 'me')).toBe(1);
  });
});
