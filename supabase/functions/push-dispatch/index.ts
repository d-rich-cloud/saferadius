/**
 * Push dispatch Edge Function.
 * Trigger via Database Webhook on `push_outbox` INSERT (or cron poll).
 * Uses Expo Push API. Deletes invalid tokens. Never logs tokens in full.
 *
 * Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional: EXPO_ACCESS_TOKEN (for Expo push higher limits)
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type OutboxRow = {
  id: number;
  event_type: string;
  team_id: string | null;
  actor_user_id: string | null;
  title: string;
  body: string;
  data: Record<string, unknown>;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceKey) {
      return json({ error: 'server_misconfigured' }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

    // Webhook may send record; otherwise process unprocessed batch
    let rows: OutboxRow[] = [];
    if (body?.record?.id) {
      rows = [body.record as OutboxRow];
    } else {
      const { data } = await supabase
        .from('push_outbox')
        .select('id, event_type, team_id, actor_user_id, title, body, data')
        .is('processed_at', null)
        .order('id', { ascending: true })
        .limit(50);
      rows = (data ?? []) as OutboxRow[];
    }

    let sent = 0;
    for (const row of rows) {
      await dispatchRow(supabase, row);
      await supabase
        .from('push_outbox')
        .update({ processed_at: new Date().toISOString() })
        .eq('id', row.id);
      sent += 1;
    }

    // Also clear expired locations
    await supabase.rpc('clear_expired_team_locations');

    return json({ ok: true, processed: sent });
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'push_dispatch_failed',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return json({ error: 'internal_error' }, 500);
  }
});

async function dispatchRow(
  supabase: ReturnType<typeof createClient>,
  row: OutboxRow,
): Promise<void> {
  if (row.event_type === 'device_check') {
    await dispatchDeviceCheck(supabase, row);
    return;
  }
  if (!row.team_id) return;

  const { data: members } = await supabase
    .from('team_members')
    .select('user_id')
    .eq('team_id', row.team_id);

  const recipientIds = (members ?? [])
    .map((m: { user_id: string }) => m.user_id)
    .filter((id: string) => id !== row.actor_user_id);

  if (recipientIds.length === 0) return;

  const { data: settings } = await supabase
    .from('notification_settings')
    .select('user_id, push_enabled, chat_enabled, urgent_reports_enabled, muted_team_ids')
    .in('user_id', recipientIds);

  const settingsByUser = new Map(
    (settings ?? []).map(
      (s: {
        user_id: string;
        push_enabled: boolean;
        chat_enabled: boolean;
        urgent_reports_enabled: boolean;
        muted_team_ids: string[] | null;
      }) => [s.user_id, s],
    ),
  );

  const allowed = recipientIds.filter((uid: string) => {
    const s = settingsByUser.get(uid);
    // Default off until user enables push
    if (!s || !s.push_enabled) return false;
    if ((s.muted_team_ids ?? []).includes(row.team_id!)) return false;
    if (row.event_type === 'chat_message' && !s.chat_enabled) return false;
    if (row.event_type === 'urgent_report' && !s.urgent_reports_enabled) return false;
    return true;
  });

  if (allowed.length === 0) return;

  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('user_id, token')
    .in('user_id', allowed);

  const messages = (tokens ?? []).map((t: { token: string }) => ({
    to: t.token,
    title: row.title,
    body: sanitizeLockScreen(row.body),
    data: row.data ?? {},
    sound: 'default',
  }));

  if (messages.length === 0) return;
  await sendExpoMessages(supabase, messages);
}

async function dispatchDeviceCheck(
  supabase: ReturnType<typeof createClient>,
  row: OutboxRow,
): Promise<void> {
  const deviceId = row.data?.device_id;
  if (typeof deviceId !== 'string') return;
  const { data: device } = await supabase
    .from('user_devices')
    .select('push_token')
    .eq('id', deviceId)
    .maybeSingle();
  const token = (device as { push_token?: string | null } | null)?.push_token;
  if (!token) return;
  await sendExpoMessages(supabase, [
    {
      to: token,
      title: 'SafeRadius',
      body: 'Open SafeRadius to check this phone.',
      data: { type: 'device_check' },
      sound: 'default',
    },
  ]);
}

async function sendExpoMessages(
  supabase: ReturnType<typeof createClient>,
  messages: {
    to: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    sound: string;
  }[],
): Promise<void> {
  if (messages.length === 0) return;
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;
  const pushUrl = Deno.env.get('EXPO_PUSH_URL') ?? 'https://exp.host/--/api/v2/push/send';
  const response = await fetch(pushUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(messages),
  });
  const result = await response.json().catch(() => ({}));
  const tickets = Array.isArray(result?.data) ? result.data : [];
  for (let i = 0; i < tickets.length; i++) {
    const ticket = tickets[i];
    if (
      ticket?.status === 'error' &&
      (ticket?.details?.error === 'DeviceNotRegistered' ||
        ticket?.message?.includes('not a registered'))
    ) {
      const bad = messages[i]?.to;
      if (bad) {
        await supabase.from('push_tokens').delete().eq('token', bad);
      }
    }
  }
}

/** Avoid precise coordinates on the lock screen. */
function sanitizeLockScreen(text: string): string {
  return text
    .replace(/\b-?\d{1,3}\.\d{3,}\b/g, '[loc]')
    .replace(/\b\d{1,3}\.\d{4,},\s*-?\d{1,3}\.\d{4,}\b/g, '[location]')
    .slice(0, 120);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
