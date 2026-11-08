/**
 * delete-account Edge Function
 * Verifies caller JWT, uses injected service role / secret key, deletes personal data.
 *
 * Chat policy: KEEP_REDACTED — messages remain; sender identity cleared for display.
 * Constant mirrored in src/constants/deletion.ts
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CHAT_POLICY = 'KEEP_REDACTED' as const;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
      (() => {
        try {
          return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')['default'];
        } catch {
          return '';
        }
      })();

    if (!supabaseUrl || !anon || !serviceKey) {
      return json({ error: 'server_misconfigured' }, 500);
    }

    const userClient = createClient(supabaseUrl, anon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return json({ error: 'unauthorized' }, 401);
    }
    const { data: sessionActive, error: sessionError } =
      await userClient.rpc('caller_session_active');
    if (sessionError || sessionActive !== true) {
      return json({ error: 'unauthorized' }, 401);
    }

    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE') {
      return json({ error: 'confirmation_required' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Ownership gate: owner of a team with other members must transfer first
    const { data: memberships } = await admin
      .from('team_members')
      .select('team_id, role')
      .eq('user_id', userId);

    for (const m of memberships ?? []) {
      if (m.role !== 'owner') continue;
      const { count } = await admin
        .from('team_members')
        .select('*', { count: 'exact', head: true })
        .eq('team_id', m.team_id);
      if ((count ?? 0) > 1) {
        return json(
          {
            error: 'transfer_ownership_required',
            message:
              'You own a team with other members. Transfer ownership (or remove members) before deleting your account.',
            teamId: m.team_id,
          },
          409,
        );
      }
    }

    // Sole-owner teams: delete team (cascades messages, reports, etc.)
    for (const m of memberships ?? []) {
      if (m.role === 'owner') {
        await admin.from('teams').delete().eq('id', m.team_id);
      }
    }

    // Personal data
    await admin.from('team_locations').delete().eq('user_id', userId);
    await admin.from('push_tokens').delete().eq('user_id', userId);
    await admin.from('notification_settings').delete().eq('user_id', userId);
    await admin.from('team_message_reads').delete().eq('user_id', userId);
    await admin.from('team_reports').delete().eq('user_id', userId);
    await admin.from('team_members').delete().eq('user_id', userId);
    await admin.from('invite_join_attempts').delete().eq('user_id', userId);

    if (CHAT_POLICY === 'KEEP_REDACTED') {
      // Body stays. Sender is cleared so the auth.users delete does not
      // cascade the row away (FK is ON DELETE SET NULL). Clients show "Deleted user".
      await admin
        .from('team_messages')
        .update({
          sender_id: null,
          payload: { redactedSender: true },
        })
        .eq('sender_id', userId);
    } else {
      await admin.from('team_messages').delete().eq('sender_id', userId);
    }

    // Avatars storage
    const { data: files } = await admin.storage.from('avatars').list(userId);
    if (files && files.length > 0) {
      await admin.storage.from('avatars').remove(files.map((f) => `${userId}/${f.name}`));
    }

    await admin.from('profiles').delete().eq('id', userId);

    const { error: delAuthErr } = await admin.auth.admin.deleteUser(userId);
    if (delAuthErr) {
      return json({ error: 'auth_delete_failed', detail: delAuthErr.message }, 500);
    }

    return json({ ok: true, chatPolicy: CHAT_POLICY });
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'delete_account_failed',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return json({ error: 'internal_error' }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
