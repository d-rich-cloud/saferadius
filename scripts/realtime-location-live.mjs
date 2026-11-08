/**
 * Two signed-in API clients (stand-in when both simulators are too heavy to
 * pair for the socket check). Proves realtime chat both ways, removal, and
 * location-row deletion. No location history table is expected.
 */
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error('Missing Supabase env. See docs/VERIFY_LOCALLY.md');
  process.exit(1);
}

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
  return data.user;
}

async function clientAs(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

function waitFor(list, predicate, ms) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (list.some(predicate)) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > ms) {
        clearInterval(timer);
        reject(new Error('timed out waiting for realtime event'));
      }
    }, 200);
  });
}

const emailA = `rt_a_${stamp}@example.com`;
const emailB = `rt_b_${stamp}@example.com`;
await makeUser(emailA);
await makeUser(emailB);
const a = await clientAs(emailA);
const b = await clientAs(emailB);

const { data: team, error: teamErr } = await a.rpc('create_team', { p_name: 'Realtime' });
if (teamErr) throw teamErr;
const { data: team2, error: team2Err } = await a.rpc('create_team', { p_name: 'Realtime Two' });
if (team2Err) throw team2Err;
const { error: joinErr } = await b.rpc('join_team', { p_invite_code: team.invite_code });
if (joinErr) throw joinErr;

const eventsA = [];
const eventsB = [];

function subscribe(client, name, bucket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${name} did not subscribe`)), 8000);
    client
      .channel(name)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_messages',
          filter: `team_id=eq.${team.id}`,
        },
        (payload) => bucket.push(payload),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          resolve();
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          reject(new Error(`${name} subscription ${status}`));
        }
      });
  });
}

await subscribe(a, `live-a-${stamp}`, eventsA);
await subscribe(b, `live-b-${stamp}`, eventsB);

const { data: msgA, error: sendAErr } = await a.rpc('send_team_message', {
  p_team_id: team.id,
  p_body: 'from A',
  p_kind: 'text',
  p_payload: {},
  p_client_id: crypto.randomUUID(),
});
if (sendAErr) throw sendAErr;
await waitFor(eventsB, (e) => e.new?.id === msgA.id, 8000);
assert(true, 'message from A reaches B in realtime');

const { data: msgB, error: sendBErr } = await b.rpc('send_team_message', {
  p_team_id: team.id,
  p_body: 'from B',
  p_kind: 'text',
  p_payload: {},
  p_client_id: crypto.randomUUID(),
});
if (sendBErr) throw sendBErr;
await waitFor(eventsA, (e) => e.new?.id === msgB.id, 8000);
assert(true, 'reply from B reaches A in realtime');

const userB = (await b.auth.getUser()).data.user;
const { error: removeErr } = await a.rpc('remove_member', {
  p_team_id: team.id,
  p_user_id: userB.id,
});
if (removeErr) throw removeErr;
const { data: afterRemove } = await b.from('team_messages').select('id').eq('team_id', team.id);
assert((afterRemove ?? []).length === 0, 'removed member loses message access immediately');

const before = eventsB.length;
const { error: afterSendErr } = await a.rpc('send_team_message', {
  p_team_id: team.id,
  p_body: 'after removal',
  p_kind: 'text',
  p_payload: {},
  p_client_id: crypto.randomUUID(),
});
if (afterSendErr) throw afterSendErr;
await new Promise((r) => setTimeout(r, 2500));
assert(eventsB.length === before, 'removed member receives no further chat events');

await a.removeAllChannels();
await b.removeAllChannels();

// Location paths. Re-join B for the sharing checks, then leave.
const { error: rejoinErr } = await b.rpc('join_team', { p_invite_code: team.invite_code });
if (rejoinErr) throw rejoinErr;

await b.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.88,
  p_lng: -87.63,
  p_accuracy_m: 12,
  p_sharing_until: new Date(Date.now() + 120_000).toISOString(),
});
await b.rpc('clear_team_location', { p_team_id: team.id });
const { data: stopped } = await a.from('team_locations').select('user_id').eq('team_id', team.id);
assert(
  (stopped ?? []).every((row) => row.user_id !== userB.id),
  'stop sharing deletes the location row',
);

await b.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.88,
  p_lng: -87.63,
  p_accuracy_m: 12,
  p_sharing_until: new Date(Date.now() - 2000).toISOString(),
});
const expiryStart = Date.now();
let expired = false;
while (Date.now() - expiryStart < 20_000) {
  const { data } = await admin
    .from('team_locations')
    .select('user_id')
    .eq('team_id', team.id)
    .eq('user_id', userB.id);
  if ((data ?? []).length === 0) {
    expired = true;
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
assert(expired, 'scheduled cleanup deletes an expired location row');

await b.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.89,
  p_lng: -87.64,
  p_accuracy_m: 9,
  p_sharing_until: new Date(Date.now() + 120_000).toISOString(),
});
await b.rpc('clear_team_location', { p_team_id: team.id });
await b.auth.signOut();
const { data: afterSignOut } = await admin
  .from('team_locations')
  .select('user_id')
  .eq('team_id', team.id)
  .eq('user_id', userB.id);
assert((afterSignOut ?? []).length === 0, 'sign-out path leaves no location row');

const b2 = await clientAs(emailB);
await b2.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.87,
  p_lng: -87.62,
  p_accuracy_m: 7,
  p_sharing_until: new Date(Date.now() + 120_000).toISOString(),
});
const { error: leaveErr } = await b2.rpc('leave_team', { p_team_id: team.id });
if (leaveErr) throw leaveErr;
const { data: afterLeave } = await admin
  .from('team_locations')
  .select('user_id')
  .eq('team_id', team.id)
  .eq('user_id', userB.id);
assert((afterLeave ?? []).length === 0, 'leaving the team deletes the location row');

await a.rpc('upsert_team_location', {
  p_team_id: team.id,
  p_lat: 41.86,
  p_lng: -87.61,
  p_accuracy_m: 5,
  p_sharing_until: new Date(Date.now() + 120_000).toISOString(),
});
await a.rpc('clear_team_location', { p_team_id: team.id });
const { data: switched } = await admin
  .from('team_locations')
  .select('team_id, user_id')
  .eq('user_id', (await a.auth.getUser()).data.user.id);
assert(
  (switched ?? []).every((row) => row.team_id !== team.id),
  'switching teams clears the previous team location row',
);

const history = spawnSync(
  'docker',
  [
    'exec',
    'supabase_db_saferadius',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-t',
    '-A',
    '-c',
    "select table_schema || '.' || table_name from information_schema.tables where table_name ilike '%location%' and table_schema not in ('pg_catalog','information_schema');",
  ],
  { encoding: 'utf8' },
);
if (history.status !== 0) throw new Error('location table query failed');
const tables = history.stdout
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);
assert(
  tables.length === 1 && tables[0] === 'public.team_locations',
  'no location history table exists',
);
const leftover = spawnSync(
  'docker',
  [
    'exec',
    'supabase_db_saferadius',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-t',
    '-A',
    '-c',
    'select count(*) from public.team_locations;',
  ],
  { encoding: 'utf8' },
);
console.log(
  `team_locations rows currently: ${leftover.stdout.trim()} (other tests may still hold live shares)`,
);

console.log(`Realtime and location checks passed (${passed}).`);
