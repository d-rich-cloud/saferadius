/**
 * Live Edge Function checks against local Supabase.
 * Requires SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
 * Push calls go to EXPO_PUSH_URL (see supabase/functions/.env), not exp.host.
 */
import { createServer } from 'node:http';
import { createClient } from '@supabase/supabase-js';

import {
  assertLocalApi,
  cleanupOwnedFixtures,
  formatLeftovers,
  leftoverFixtures,
  messagesForTeam,
} from './live-harness.mjs';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error('Missing Supabase env. See docs/VERIFY_LOCALLY.md');
  process.exit(1);
}
assertLocalApi(url);

const admin = createClient(url, service, { auth: { persistSession: false } });
const password = 'TestPass123!';
const stamp = Date.now();
let passed = 0;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
  passed += 1;
  console.log(`ok ${passed} — ${msg}`);
}

async function makeUser(email) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  owned.userIds.push(data.user.id);
  return data.user;
}

async function clientAs(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { client: c, token: data.session.access_token };
}

const received = [];
const mock = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(chunks).toString('utf8');
    let body = [];
    try {
      body = JSON.parse(raw);
    } catch {
      body = [];
    }
    received.push(body);
    const tickets = (Array.isArray(body) ? body : []).map((message) => {
      if (String(message.to).includes('android-invalid')) {
        return {
          status: 'error',
          message: 'not a registered push token',
          details: { error: 'DeviceNotRegistered' },
        };
      }
      return { status: 'ok' };
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: tickets }));
  });
});

await new Promise((resolve) => mock.listen(8787, '0.0.0.0', resolve));

const owned = { userIds: [], teamIds: [] };
let cleanupError = null;
try {
  const owner = await makeUser(`edge_owner_${stamp}@example.com`);
  const member = await makeUser(`edge_member_${stamp}@example.com`);
  const muted = await makeUser(`edge_muted_${stamp}@example.com`);
  const disabled = await makeUser(`edge_off_${stamp}@example.com`);
  const invalid = await makeUser(`edge_bad_${stamp}@example.com`);
  const ownerSession = await clientAs(`edge_owner_${stamp}@example.com`);
  const memberSession = await clientAs(`edge_member_${stamp}@example.com`);

  const { data: team, error: teamErr } = await ownerSession.client.rpc('create_team', {
    p_name: 'Edge Team',
  });
  if (teamErr) throw teamErr;
  owned.teamIds.push(team.id);
  for (const email of [
    `edge_member_${stamp}@example.com`,
    `edge_muted_${stamp}@example.com`,
    `edge_off_${stamp}@example.com`,
    `edge_bad_${stamp}@example.com`,
  ]) {
    const session = await clientAs(email);
    const { error } = await session.client.rpc('join_team', { p_invite_code: team.invite_code });
    if (error) throw error;
  }

  const iosToken = `ExponentPushToken[ios-live-edge-${stamp}]`;
  const androidOk = `ExponentPushToken[android-live-edge-${stamp}]`;
  const androidBad = `ExponentPushToken[android-invalid-${stamp}]`;
  const senderToken = `ExponentPushToken[ios-sender-excluded-${stamp}]`;
  const disabledToken = `ExponentPushToken[android-push-disabled-${stamp}]`;

  const tokenRows = [
    { user_id: member.id, token: iosToken, platform: 'ios' },
    { user_id: muted.id, token: androidOk, platform: 'android' },
    { user_id: invalid.id, token: androidBad, platform: 'android' },
    { user_id: owner.id, token: senderToken, platform: 'ios' },
    { user_id: disabled.id, token: disabledToken, platform: 'android' },
  ];
  const { error: tokenErr } = await admin.from('push_tokens').insert(tokenRows);
  if (tokenErr) throw tokenErr;

  const { error: settingsErr } = await admin.from('notification_settings').insert([
    {
      user_id: member.id,
      push_enabled: true,
      chat_enabled: true,
      urgent_reports_enabled: true,
      muted_team_ids: [],
    },
    {
      user_id: muted.id,
      push_enabled: true,
      chat_enabled: true,
      urgent_reports_enabled: true,
      muted_team_ids: [team.id],
    },
    {
      user_id: disabled.id,
      push_enabled: false,
      chat_enabled: true,
      urgent_reports_enabled: true,
      muted_team_ids: [],
    },
    {
      user_id: invalid.id,
      push_enabled: true,
      chat_enabled: true,
      urgent_reports_enabled: true,
      muted_team_ids: [],
    },
    {
      user_id: owner.id,
      push_enabled: true,
      chat_enabled: true,
      urgent_reports_enabled: true,
      muted_team_ids: [],
    },
  ]);
  if (settingsErr) throw settingsErr;

  const { data: outbox, error: outboxErr } = await admin
    .from('push_outbox')
    .insert({
      event_type: 'chat_message',
      team_id: team.id,
      actor_user_id: owner.id,
      title: 'New team message',
      body: 'Meet at 41.878100, -87.629800',
      data: { teamId: team.id },
    })
    .select('id')
    .single();
  if (outboxErr) throw outboxErr;

  const started = Date.now();
  let processed = null;
  while (Date.now() - started < 25_000) {
    const { data } = await admin
      .from('push_outbox')
      .select('processed_at')
      .eq('id', outbox.id)
      .single();
    if (data?.processed_at) {
      processed = data;
      break;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  assert(!!processed?.processed_at, 'push outbox row processed by the scheduled drain');

  const mine = messagesForTeam(received, team.id);
  const tos = mine.map((message) => message.to);
  assert(mine.length > 0, 'push mock received this run only');
  assert(tos.includes(iosToken), 'iOS Expo token was sent');
  assert(tos.includes(androidBad), 'Android Expo token was sent');
  assert(!tos.includes(senderToken), 'sender token is excluded');
  assert(!tos.includes(androidOk), 'muted team is excluded');
  assert(!tos.includes(disabledToken), 'push_enabled false is excluded');
  assert(
    mine.every(
      (message) =>
        !String(message.body).includes('41.878') && !String(message.body).includes('-87.629'),
    ),
    'push text has no coordinates',
  );
  assert(
    mine.some(
      (message) =>
        String(message.body).includes('[loc]') || String(message.body).includes('[location]'),
    ),
    'coordinates were replaced in the push text',
  );

  const { data: badLeft } = await admin.from('push_tokens').select('token').eq('token', androidBad);
  assert((badLeft ?? []).length === 0, 'invalid Android token was deleted');
  const { data: iosLeft } = await admin.from('push_tokens').select('token').eq('token', iosToken);
  assert((iosLeft ?? []).length === 1, 'valid iOS token was kept');

  // intel-proxy
  const anonNoAuth = await fetch(`${url}/functions/v1/intel-proxy/status`);
  assert(anonNoAuth.status === 401, 'intel-proxy rejects a missing JWT');
  const statusRes = await fetch(`${url}/functions/v1/intel-proxy/status`, {
    headers: { Authorization: `Bearer ${ownerSession.token}`, apikey: anon },
  });
  assert(statusRes.status === 200, 'intel-proxy status accepts a user JWT');
  const statusBody = await statusRes.json();
  assert(statusBody?.providers?.placesOsm === true, 'intel-proxy reports OSM places available');

  // delete-account: multi-member owner is blocked
  const blocked = await fetch(`${url}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerSession.token}`,
      apikey: anon,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  assert(blocked.status === 409, 'multi-member owner delete returns 409');

  const { data: memberMsg, error: msgErr } = await memberSession.client.rpc('send_team_message', {
    p_team_id: team.id,
    p_body: 'keep this message',
    p_kind: 'text',
    p_payload: {},
    p_client_id: crypto.randomUUID(),
  });
  if (msgErr) throw msgErr;

  const avatarBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const { error: upErr } = await admin.storage
    .from('avatars')
    .upload(`${member.id}/avatar.png`, avatarBytes, { contentType: 'image/png', upsert: true });
  if (upErr) throw upErr;

  await admin.from('push_tokens').insert({
    user_id: member.id,
    token: `ExponentPushToken[member-delete-${stamp}]`,
    platform: 'ios',
  });
  await admin.from('team_locations').insert({
    team_id: team.id,
    user_id: member.id,
    latitude: 41.8,
    longitude: -87.6,
    sharing_until: new Date(Date.now() + 60_000).toISOString(),
  });

  const deleted = await fetch(`${url}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memberSession.token}`,
      apikey: anon,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  const deletedBody = await deleted.json();
  assert(deleted.status === 200 && deletedBody.ok === true, 'member delete-account succeeds');

  const { data: kept } = await admin
    .from('team_messages')
    .select('id, body, sender_id, payload')
    .eq('id', memberMsg.id)
    .maybeSingle();
  assert(kept?.body === 'keep this message', 'chat body remains after member deletion');
  assert(kept?.sender_id == null, 'sender id is cleared');
  assert(kept?.payload?.redactedSender === true, 'payload marks the sender redacted');

  const tables = [
    ['profiles', 'id'],
    ['team_members', 'user_id'],
    ['team_locations', 'user_id'],
    ['push_tokens', 'user_id'],
    ['notification_settings', 'user_id'],
    ['team_message_reads', 'user_id'],
    ['team_reports', 'user_id'],
    ['invite_join_attempts', 'user_id'],
  ];
  for (const [table, column] of tables) {
    const { data, error } = await admin.from(table).select(column).eq(column, member.id);
    if (error) throw error;
    assert((data ?? []).length === 0, `member has zero rows in ${table}`);
  }
  const { data: files } = await admin.storage.from('avatars').list(member.id);
  assert((files ?? []).length === 0, 'member avatar folder is empty');
  const { data: authUser, error: authErr } = await admin.auth.admin.getUserById(member.id);
  assert(!!authErr || !authUser?.user, 'auth user is deleted');

  // Sole owner: a fresh team is removed with the account
  const soloEmail = `edge_solo_${stamp}@example.com`;
  const solo = await makeUser(soloEmail);
  const soloSession = await clientAs(soloEmail);
  const { data: soloTeam, error: soloTeamErr } = await soloSession.client.rpc('create_team', {
    p_name: 'Solo Edge',
  });
  if (soloTeamErr) throw soloTeamErr;
  owned.teamIds.push(soloTeam.id);
  const soloDelete = await fetch(`${url}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${soloSession.token}`,
      apikey: anon,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  assert(soloDelete.status === 200, 'sole owner delete-account succeeds');
  const { data: teamGone } = await admin.from('teams').select('id').eq('id', soloTeam.id);
  assert((teamGone ?? []).length === 0, 'sole owner deletion removes the team');
  const { data: soloProfile } = await admin.from('profiles').select('id').eq('id', solo.id);
  assert((soloProfile ?? []).length === 0, 'sole owner profile row is gone');

  console.log(`Edge live checks passed (${passed}).`);
} finally {
  mock.close();
  try {
    await cleanupOwnedFixtures(admin, owned);
    const left = await leftoverFixtures(admin, owned);
    const message = formatLeftovers(left);
    if (message) cleanupError = new Error(message);
  } catch (error) {
    cleanupError = error instanceof Error ? error : new Error('cleanup failed');
  }
  if (cleanupError) console.error(cleanupError.message);
}
if (cleanupError) throw cleanupError;
