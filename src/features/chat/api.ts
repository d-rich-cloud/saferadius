import { messageBodySchema, sanitizePlainText } from '@/features/teams/validators';
import { getSupabase } from '@/lib/supabase';
import type { MessageKind, TeamMessage } from '@/types/team';

export async function fetchLatestMessages(teamId: string, limit = 50): Promise<TeamMessage[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('team_messages')
    .select('*')
    .eq('team_id', teamId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as TeamMessage[]).reverse();
}

export async function fetchOlderMessages(
  teamId: string,
  beforeCreatedAt: string,
  beforeId: string,
  limit = 50,
): Promise<TeamMessage[]> {
  const supabase = getSupabase();
  // Keyset: (created_at, id) < (beforeCreatedAt, beforeId)
  const { data, error } = await supabase
    .from('team_messages')
    .select('*')
    .eq('team_id', teamId)
    .or(`created_at.lt.${beforeCreatedAt},and(created_at.eq.${beforeCreatedAt},id.lt.${beforeId})`)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as TeamMessage[]).reverse();
}

export async function sendMessage(input: {
  teamId: string;
  body: string;
  kind?: MessageKind;
  payload?: Record<string, unknown>;
  clientId: string;
}): Promise<TeamMessage> {
  const body = sanitizePlainText(messageBodySchema.parse(input.body));
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('send_team_message', {
    p_team_id: input.teamId,
    p_body: body,
    p_kind: input.kind ?? 'text',
    p_payload: input.payload ?? {},
    p_client_id: input.clientId,
  });
  if (error) {
    if (error.message.includes('message_rate_limited')) {
      throw new Error('Sending too fast — wait a moment and try again.');
    }
    throw error;
  }
  return data as TeamMessage;
}

export async function softDeleteMessage(messageId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('team_messages')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw error;
}

export async function markTeamRead(teamId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('mark_team_read', { p_team_id: teamId });
  if (error) throw error;
}

export async function fetchLastReadAt(teamId: string): Promise<string | null> {
  const supabase = getSupabase();
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data } = await supabase
    .from('team_message_reads')
    .select('last_read_at')
    .eq('team_id', teamId)
    .eq('user_id', uid)
    .maybeSingle();
  return data?.last_read_at ?? null;
}
