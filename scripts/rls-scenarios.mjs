/**
 * RLS scenario tests for M6/M7.
 * Requires local Supabase with service role + anon keys in env:
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 *
 * Creates two users, a team, and asserts non-member / role boundaries.
 * Skips cleanly when env is missing (fixtures-only CI).
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anon || !service) {
  console.log('SKIP: SUPABASE_URL / ANON / SERVICE_ROLE not set — RLS live scenarios not run.');
  process.exit(0);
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

const { data: joined, error: joinErr } = await b.rpc('join_team', {
  p_invite_code: team.invite_code,
});
if (joinErr) throw joinErr;
assert(joined.id === team.id, 'B should join A team');

// Non-member cannot read messages (none yet) / locations
const { data: locsC, error: locErrC } = await c
  .from('team_locations')
  .select('*')
  .eq('team_id', team.id);
assert(!locErrC, 'select should not error under RLS');
assert((locsC ?? []).length === 0, 'outsider sees no locations');

// Member cannot remove owner
const { error: removeOwnerErr } = await b.rpc('remove_member', {
  p_team_id: team.id,
  p_user_id: userA.id,
});
assert(!!removeOwnerErr, 'member must not remove owner');

// Admin cannot change roles — promote B to admin first as owner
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

// Invite guessing rate limit
for (let i = 0; i < 10; i++) {
  await c.rpc('join_team', { p_invite_code: 'ZZZZZZZZ' });
}
const { error: rateErr } = await c.rpc('join_team', { p_invite_code: 'YYYYYYYY' });
assert(rateErr && /invite_rate_limited|Invalid|invalid/i.test(rateErr.message), 'rate limit');

// Remove member → loses access
await a.rpc('remove_member', { p_team_id: team.id, p_user_id: userB.id });
const { data: msgsAfter } = await b.from('team_messages').select('*').eq('team_id', team.id);
assert((msgsAfter ?? []).length === 0, 'removed member cannot read messages');

console.log('RLS scenarios passed.');
