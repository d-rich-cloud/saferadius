/**
 * Local-only device lock checks. Creates uniquely named users and deletes them.
 * Refuses any Supabase URL that is not http://127.0.0.1:54321.
 *
 * Requires SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL ?? '';
const anon = process.env.SUPABASE_ANON_KEY ?? '';
const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

if (url !== 'http://127.0.0.1:54321') {
  console.error('Refusing device-lock live test: Supabase URL is not the local API.');
  process.exit(2);
}
if (!anon || !service) {
  console.error('Missing local Supabase anon or service role key.');
  process.exit(2);
}

const admin = createClient(url, service, { auth: { persistSession: false } });
const stamp = Date.now();
const password = 'TestPass123!';
const createdUserIds = [];
let teamId = null;

function claims(accessToken) {
  const payload = accessToken.split('.')[1];
  const json = Buffer.from(payload, 'base64url').toString('utf8');
  return JSON.parse(json);
}

async function makeUser(email) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  createdUserIds.push(data.user.id);
  return data.user;
}

async function signIn(email) {
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { client, session: data.session };
}

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
  passed += 1;
  console.log(`ok ${passed} — ${msg}`);
}

try {
  const owner = await makeUser(`device_owner_${stamp}@example.com`);
  const member = await makeUser(`device_member_${stamp}@example.com`);
  const outsider = await makeUser(`device_outsider_${stamp}@example.com`);
  await admin.from('profiles').upsert([
    { id: owner.id, display_name: 'Owner' },
    { id: member.id, display_name: 'Member' },
    { id: outsider.id, display_name: 'Outsider' },
  ]);

  const ownerClient = await signIn(`device_owner_${stamp}@example.com`);
  const memberA = await signIn(`device_member_${stamp}@example.com`);
  const memberB = await signIn(`device_member_${stamp}@example.com`);
  const outsiderClient = await signIn(`device_outsider_${stamp}@example.com`);
  const sessionA = claims(memberA.session.access_token).session_id;
  const sessionB = claims(memberB.session.access_token).session_id;
  assert(sessionA && sessionB && sessionA !== sessionB, 'two phones have distinct sessions');

  const { data: team, error: teamErr } = await ownerClient.client.rpc('create_team', {
    p_name: `Device ${stamp}`,
  });
  if (teamErr) throw teamErr;
  teamId = team.id;
  const { error: joinErr } = await memberA.client.rpc('join_team', {
    p_invite_code: team.invite_code,
  });
  if (joinErr) throw joinErr;

  const installA = crypto.randomUUID();
  const installB = crypto.randomUUID();
  const installOut = crypto.randomUUID();
  const secretA = `secret-a-${stamp}-0123456789abcdef`;
  const secretB = `secret-b-${stamp}-0123456789abcdef`;
  const secretOut = `secret-o-${stamp}-0123456789abcdef`;

  const { error: regA } = await memberA.client.rpc('register_device', {
    p_install_id: installA,
    p_secret: secretA,
    p_platform: 'ios',
    p_label: 'Phone A',
    p_push_token: `ExponentPushToken[a${stamp}]`,
  });
  if (regA) throw regA;
  const { error: regB } = await memberB.client.rpc('register_device', {
    p_install_id: installB,
    p_secret: secretB,
    p_platform: 'android',
    p_label: 'Phone B',
    p_push_token: `ExponentPushToken[b${stamp}]`,
  });
  if (regB) throw regB;
  const { error: regOut } = await outsiderClient.client.rpc('register_device', {
    p_install_id: installOut,
    p_secret: secretOut,
    p_platform: 'ios',
    p_label: 'Outsider',
    p_push_token: null,
  });
  if (regOut) throw regOut;

  const { data: listed, error: listErr } = await ownerClient.client.rpc('list_team_devices', {
    p_team_id: teamId,
  });
  if (listErr) throw listErr;
  assert(
    listed.some((row) => row.id === installA) && listed.some((row) => row.id === installB),
    'owner lists both member phones',
  );
  assert(
    listed.every((row) => row.secret_hash == null && row.push_token == null),
    'device list has no secret or push token',
  );
  assert(!listed.some((row) => row.id === installOut), 'outsider phone is not on this team');

  const { error: memberLock } = await memberA.client.rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: installB,
  });
  assert(memberLock && /forbidden/i.test(memberLock.message), 'member cannot revoke a phone');

  const { error: outsiderLock } = await outsiderClient.client.rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: installA,
  });
  assert(
    outsiderLock && /forbidden/i.test(outsiderLock.message),
    `nonmember cannot revoke a phone (${outsiderLock?.message ?? 'no error'})`,
  );

  const { error: wrongTeamDevice } = await ownerClient.client.rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: installOut,
  });
  assert(
    wrongTeamDevice && /not_a_member/i.test(wrongTeamDevice.message),
    'cannot revoke a phone that is not on the team',
  );

  const { error: tokenErr } = await admin.from('push_tokens').insert([
    { user_id: member.id, token: `ExponentPushToken[a${stamp}]`, platform: 'ios' },
    { user_id: member.id, token: `ExponentPushToken[b${stamp}]`, platform: 'android' },
  ]);
  if (tokenErr) throw tokenErr;

  const { data: locked, error: lockErr } = await ownerClient.client.rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: installA,
  });
  if (lockErr) throw lockErr;
  assert(locked.status === 'pending', 'owner queues one phone');
  const { data: lockedAgain } = await ownerClient.client.rpc('request_device_lock', {
    p_team_id: teamId,
    p_device_id: installA,
  });
  assert(
    lockedAgain.request_id === locked.request_id,
    'a second request returns the same pending row',
  );

  const { data: teamsA, error: readA } = await memberA.client
    .from('teams')
    .select('id')
    .eq('id', teamId);
  if (readA) {
    assert(/device_revoked|permission|jwt/i.test(readA.message), 'revoked phone read is rejected');
  } else {
    assert((teamsA ?? []).length === 0, 'revoked phone cannot read the team');
  }
  const { error: writeA } = await memberA.client.rpc('create_team', { p_name: 'nope' });
  assert(writeA && /device_revoked/i.test(writeA.message), 'revoked phone RPC is rejected');

  const { data: teamsB, error: readB } = await memberB.client
    .from('teams')
    .select('id')
    .eq('id', teamId);
  if (readB) throw readB;
  assert(
    (teamsB ?? []).some((row) => row.id === teamId),
    'the other phone still has access',
  );

  const anonClient = createClient(url, anon, { auth: { persistSession: false } });
  const { data: pendingA } = await anonClient.rpc('poll_device_clear', {
    p_device_id: installA,
    p_secret: secretA,
  });
  assert(pendingA.pending === true, 'revoked phone can see its own pending clear');
  const { data: wrongSecret } = await anonClient.rpc('poll_device_clear', {
    p_device_id: installA,
    p_secret: secretB,
  });
  assert(wrongSecret.pending === false, 'another phone secret cannot read the request');
  const { data: pendingB } = await anonClient.rpc('poll_device_clear', {
    p_device_id: installB,
    p_secret: secretB,
  });
  assert(pendingB.pending === false, 'the other phone has no pending clear');

  const { data: ack } = await anonClient.rpc('ack_device_clear', {
    p_device_id: installA,
    p_secret: secretA,
  });
  assert(ack.status === 'acknowledged', 'phone acknowledges its own request');
  const { data: ackAgain } = await anonClient.rpc('ack_device_clear', {
    p_device_id: installA,
    p_secret: secretA,
  });
  assert(ackAgain.status === 'acknowledged', 'acknowledgement is idempotent');
  const { data: afterAck } = await anonClient.rpc('poll_device_clear', {
    p_device_id: installA,
    p_secret: secretA,
  });
  assert(afterAck.pending === false, 'acknowledged request is no longer pending');

  const { data: outbox } = await admin
    .from('push_outbox')
    .select('title, body, data')
    .eq('team_id', teamId)
    .eq('event_type', 'device_check');
  assert((outbox ?? []).length >= 1, 'a check-in push was queued');
  const notice = outbox[0];
  const noticeText = `${notice.title} ${notice.body} ${JSON.stringify(notice.data)}`;
  assert(!/wipe|zeroize|secret/i.test(noticeText), 'push text has no wipe command or secret');

  const { data: audit } = await admin
    .from('device_access_audit')
    .select('actor_user_id, target_user_id, device_id, team_id, status')
    .eq('device_id', installA);
  assert(
    (audit ?? []).some((row) => row.status === 'revoked' && row.actor_user_id === owner.id),
    'audit records the owner revoke',
  );
  assert(
    (audit ?? []).some((row) => row.status === 'acknowledged' && row.target_user_id === member.id),
    'audit records acknowledgement',
  );
  assert(
    (audit ?? []).every((row) => row.secret_hash == null),
    'audit has no device secret',
  );

  const { data: tokenB } = await admin
    .from('push_tokens')
    .select('token')
    .eq('token', `ExponentPushToken[b${stamp}]`);
  assert((tokenB ?? []).length === 1, 'the other phone push token remains');
  const { data: tokenA } = await admin
    .from('push_tokens')
    .select('token')
    .eq('token', `ExponentPushToken[a${stamp}]`);
  assert((tokenA ?? []).length === 0, 'only the revoked phone push token was removed');

  console.log(`Device lock live checks passed (${passed}).`);
} finally {
  if (teamId) {
    const { error: membersError } = await admin
      .from('team_members')
      .delete()
      .eq('team_id', teamId)
      .neq('role', 'owner');
    if (membersError) console.error(`cleanup members failed: ${membersError.message}`);
    const { error } = await admin.from('teams').delete().eq('id', teamId);
    if (error) console.error(`cleanup team failed: ${error.message}`);
  }
  for (const id of createdUserIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.error(`cleanup user failed: ${error.message}`);
  }
}
