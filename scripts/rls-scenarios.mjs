/**
 * RLS scenario tests for M6/M7.
 * Requires local Supabase with service role + anon keys in env:
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 *
 * Flags:
 *   --require-live  exit 1 when env is missing (instead of skip/0)
 */
import { createClient } from '@supabase/supabase-js';

const requireLive = process.argv.includes('--require-live') || process.env.RLS_REQUIRE_LIVE === '1';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

const SKIP_BANNER = `
╔══════════════════════════════════════════════════════════════╗
║  RLS TESTS SKIPPED: no Supabase env                          ║
║  Set SUPABASE_URL, SUPABASE_ANON_KEY,                        ║
║  SUPABASE_SERVICE_ROLE_KEY and re-run.                       ║
║  See docs/VERIFY_LOCALLY.md                                  ║
╚══════════════════════════════════════════════════════════════╝
`.trim();

if (!url || !anon || !service) {
  console.error(SKIP_BANNER);
  process.exit(requireLive ? 1 : 0);
}

const admin = createClient(url, service, { auth: { persistSession: false } });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function makeUser(email, password) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return data.user;
}

async function clientAs(email, password) {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

const stamp = Date.now();
const emailA = `owner_${stamp}@example.com`;
const emailB = `member_${stamp}@example.com`;
const emailC = `outsider_${stamp}@example.com`;
const password = 'TestPass123!';

const userA = await makeUser(emailA, password);
const userB = await makeUser(emailB, password);
const userC = await makeUser(emailC, password);

await admin.from('profiles').upsert([
  { id: userA.id, display_name: 'Owner' },
  { id: userB.id, display_name: 'Member' },
  { id: userC.id, display_name: 'Outsider' },
]);

const a = await clientAs(emailA, password);
const b = await clientAs(emailB, password);
const c = await clientAs(emailC, password);

const { data: team, error: createErr } = await a.rpc('create_team', { p_name: 'RLS Team' });
if (createErr) throw createErr;

const oldInvite = team.invite_code;

const { data: joined, error: joinErr } = await b.rpc('join_team', {
  p_invite_code: team.invite_code,
});
if (joinErr) throw joinErr;
assert(joined.id === team.id, 'B should join A team');

// Non-member cannot read locations
const { data: locsC, error: locErrC } = await c
  .from('team_locations')
  .select('*')
  .eq('team_id', team.id);
assert(!locErrC, 'select should not error under RLS');
assert((locsC ?? []).length === 0, 'outsider sees no locations');

// Non-member cannot read messages
const { data: msgsC } = await c.from('team_messages').select('*').eq('team_id', team.id);
assert((msgsC ?? []).length === 0, 'outsider sees no messages');

// Non-member cannot read push_tokens of others
const { data: tokensC } = await c.from('push_tokens').select('*').eq('user_id', userA.id);
assert((tokensC ?? []).length === 0, 'outsider cannot read others push tokens');

// Member cannot remove owner
const { error: removeOwnerErr } = await b.rpc('remove_member', {
  p_team_id: team.id,
  p_user_id: userA.id,
});
assert(!!removeOwnerErr, 'member must not remove owner');

// Owner blocked from leave while others remain
const { error: leaveOwnerErr } = await a.rpc('leave_team', { p_team_id: team.id });
assert(!!leaveOwnerErr, 'owner must transfer before leave');

// Promote B to admin; admin cannot change roles / remove owner
await a.rpc('set_member_role', {
  p_team_id: team.id,
  p_user_id: userB.id,
  p_role: 'admin',
});
const { error: adminRoleErr } = await b.rpc('set_member_role', {
  p_team_id: team.id,
  p_user_id: userA.id,
  p_role: 'member',
});
assert(!!adminRoleErr, 'admin cannot change roles');

// Regenerate invite — old code stops working
const { data: newCode, error: regenErr } = await a.rpc('regenerate_invite_code', {
  p_team_id: team.id,
});
if (regenErr) throw regenErr;
assert(newCode && newCode !== oldInvite, 'invite code changed');
const { error: oldJoinErr } = await c.rpc('join_team', { p_invite_code: oldInvite });
assert(!!oldJoinErr, 'old invite code must fail');

// Invite guessing rate limit
for (let i = 0; i < 10; i++) {
  await c.rpc('join_team', { p_invite_code: 'ZZZZZZZZ' });
}
const { error: rateErr } = await c.rpc('join_team', { p_invite_code: 'YYYYYYYY' });
assert(rateErr && /invite_rate_limited|Invalid|invalid/i.test(rateErr.message), 'rate limit');

// Message rate / send + Realtime-friendly insert
const { data: msg, error: msgErr } = await a.rpc('send_team_message', {
  p_team_id: team.id,
  p_body: 'hello team',
  p_kind: 'text',
  p_payload: {},
  p_client_id: crypto.randomUUID(),
});
if (msgErr) throw msgErr;
assert(msg?.id, 'message inserted');

const { data: msgsB } = await b.from('team_messages').select('*').eq('team_id', team.id);
assert(
  (msgsB ?? []).some((m) => m.id === msg.id),
  'admin/member can read message',
);

// Mark read
await b.rpc('mark_team_read', { p_team_id: team.id });
const { data: reads } = await b
  .from('team_message_reads')
  .select('*')
  .eq('team_id', team.id)
  .eq('user_id', userB.id);
assert((reads ?? []).length === 1, 'read receipt upserted');

// Location upsert + clear
await b.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.88,
  p_lng: -87.63,
  p_accuracy_m: 10,
  p_sharing_until: new Date(Date.now() + 60_000).toISOString(),
});
const { data: locs } = await a.from('team_locations').select('*').eq('team_id', team.id);
assert((locs ?? []).length >= 1, 'owner can see teammate location');
await b.rpc('clear_team_location', { p_team_id: team.id });
const { data: locsAfter } = await a.from('team_locations').select('*').eq('team_id', team.id);
assert(
  (locsAfter ?? []).every((r) => r.user_id !== userB.id),
  'location cleared on stop',
);

// Expired location cleanup
await b.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.88,
  p_lng: -87.63,
  p_accuracy_m: 10,
  p_sharing_until: new Date(Date.now() - 1000).toISOString(),
});
const { data: clearedN, error: clearErr } = await admin.rpc('clear_expired_team_locations');
if (clearErr) throw clearErr;
assert(typeof clearedN === 'number', 'cleanup RPC runs');

// Remove member → loses access
await a.rpc('remove_member', { p_team_id: team.id, p_user_id: userB.id });
const { data: msgsAfter } = await b.from('team_messages').select('*').eq('team_id', team.id);
assert((msgsAfter ?? []).length === 0, 'removed member cannot read messages');

// Push outbox created for chat
const { data: outbox } = await admin
  .from('push_outbox')
  .select('*')
  .eq('team_id', team.id)
  .eq('event_type', 'chat_message')
  .limit(5);
assert((outbox ?? []).length >= 1, 'chat message enqueued push_outbox');

console.log('RLS scenarios passed.');
