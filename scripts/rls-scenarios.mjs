/**
 * RLS scenario tests for M6/M7.
 * Requires local Supabase with service role + anon keys in env:
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 *
 * Flags:
 *   --require-live  exit 1 when env is missing (instead of skip/0)
 */
import { createClient } from '@supabase/supabase-js';

import {
  assertLocalApi,
  cleanupOwnedFixtures,
  formatLeftovers,
  leftoverFixtures,
} from './live-harness.mjs';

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
assertLocalApi(url);

const admin = createClient(url, service, { auth: { persistSession: false } });
const owned = { userIds: [], teamIds: [] };

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
  passed += 1;
  console.log(`ok ${passed} — ${msg}`);
}

async function makeUser(email, password) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  owned.userIds.push(data.user.id);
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
let cleanupError = null;

try {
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
  owned.teamIds.push(team.id);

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

  // Avatars bucket: own folder only
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { error: avatarOwnErr } = await b.storage
    .from('avatars')
    .upload(`${userB.id}/avatar.png`, png, { contentType: 'image/png', upsert: true });
  assert(!avatarOwnErr, 'member can upload avatar into own folder');
  const { error: avatarOtherErr } = await c.storage
    .from('avatars')
    .upload(`${userA.id}/nope.png`, png, { contentType: 'image/png', upsert: true });
  assert(!!avatarOtherErr, 'outsider cannot upload into another user avatar folder');
  const { data: avatarRead, error: avatarReadErr } = await a.storage
    .from('avatars')
    .download(`${userB.id}/avatar.png`);
  assert(!avatarReadErr && avatarRead, 'teammate can read avatar object');

  // push_tokens: own row only
  const iosToken = 'ExponentPushToken[ios-live-rls]';
  const { error: tokenInsErr } = await b.from('push_tokens').insert({
    user_id: userB.id,
    token: iosToken,
    platform: 'ios',
  });
  assert(!tokenInsErr, 'member can insert own push token');
  const { error: tokenOtherIns } = await c.from('push_tokens').insert({
    user_id: userA.id,
    token: 'ExponentPushToken[spoof]',
    platform: 'android',
  });
  assert(!!tokenOtherIns, 'outsider cannot insert a push token for someone else');
  const { data: tokensOther } = await c.from('push_tokens').select('*').eq('user_id', userB.id);
  assert((tokensOther ?? []).length === 0, 'outsider cannot read another user push token');

  // notification_settings own row
  const { error: settingsErr } = await b.from('notification_settings').upsert({
    user_id: userB.id,
    push_enabled: true,
    chat_enabled: true,
    urgent_reports_enabled: true,
    muted_team_ids: [],
  });
  assert(!settingsErr, 'member can write own notification settings');
  const { data: settingsC } = await c
    .from('notification_settings')
    .select('*')
    .eq('user_id', userB.id);
  assert((settingsC ?? []).length === 0, 'outsider cannot read notification settings');

  // team_message_reads are private to the reader
  const { data: readsA } = await a
    .from('team_message_reads')
    .select('*')
    .eq('team_id', team.id)
    .eq('user_id', userB.id);
  assert((readsA ?? []).length === 0, 'another member cannot read someone else read receipt');

  // profiles: teammate yes, outsider no
  const { data: membersListed, error: membersListedErr } = await a
    .from('team_members')
    .select('user_id, profiles:user_id(display_name)')
    .eq('team_id', team.id);
  assert(
    !membersListedErr && (membersListed ?? []).length >= 2,
    'member can list teammates and their profiles',
  );
  const { data: profileB, error: profileBErr } = await a
    .from('profiles')
    .select('id')
    .eq('id', userB.id);
  assert(!profileBErr && (profileB ?? []).length === 1, 'teammate can read profile');
  const { data: profileOut } = await c.from('profiles').select('id').eq('id', userA.id);
  assert((profileOut ?? []).length === 0, 'outsider cannot read a non-teammate profile');

  // team_reports: member insert, outsider cannot read
  const { error: reportErr } = await b.from('team_reports').insert({
    team_id: team.id,
    user_id: userB.id,
    category: 'hazard',
    severity: 2,
    note: 'wet floor',
    latitude: 41.88,
    longitude: -87.63,
  });
  assert(!reportErr, 'member can insert team report');
  const { data: reportsC } = await c.from('team_reports').select('*').eq('team_id', team.id);
  assert((reportsC ?? []).length === 0, 'outsider cannot read team reports');

  // direct membership insert is blocked (RPC only)
  const { error: directMemberErr } = await c.from('team_members').insert({
    team_id: team.id,
    user_id: userC.id,
    role: 'member',
  });
  assert(!!directMemberErr, 'direct team_members insert is blocked');

  // Plain member cannot regenerate, change roles, or remove
  const emailD = `plain_${stamp}@example.com`;
  const userD = await makeUser(emailD, password);
  await admin.from('profiles').upsert({ id: userD.id, display_name: 'Plain' });
  const d = await clientAs(emailD, password);
  const { error: dJoinErr } = await d.rpc('join_team', { p_invite_code: newCode });
  if (dJoinErr) throw dJoinErr;

  const { data: marked, error: markErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userD.id,
  });
  if (markErr) throw markErr;
  assert(marked.asset_user_id === userD.id, 'owner can set the team asset');
  const { data: seenByAdmin } = await b
    .from('teams')
    .select('asset_user_id')
    .eq('id', team.id)
    .single();
  assert(seenByAdmin.asset_user_id === userD.id, 'admin sees the shared team asset');
  const { data: markedByAdmin, error: adminMarkErr } = await b.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userA.id,
  });
  if (adminMarkErr) throw adminMarkErr;
  assert(markedByAdmin.asset_user_id === userA.id, 'admin can set the team asset');
  const { data: cleared, error: clearAssetErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: null,
  });
  if (clearAssetErr) throw clearAssetErr;
  assert(cleared.asset_user_id === null, 'owner can clear the team asset');
  const { error: memberAssetErr } = await d.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userA.id,
  });
  assert(
    !!memberAssetErr && /forbidden/i.test(memberAssetErr.message),
    'member cannot set the team asset',
  );
  const { error: outsiderAssetErr } = await c.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userA.id,
  });
  assert(
    !!outsiderAssetErr && /not_a_member|forbidden/i.test(outsiderAssetErr.message),
    'nonmember cannot set the team asset',
  );
  const { error: strangerAssetErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userC.id,
  });
  assert(
    !!strangerAssetErr && /asset_not_member/i.test(strangerAssetErr.message),
    'asset must be a current member',
  );
  const { error: markAdminErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userB.id,
  });
  if (markAdminErr) throw markAdminErr;
  const { error: memberUpdateErr } = await d
    .from('teams')
    .update({ asset_user_id: userD.id })
    .eq('id', team.id);
  assert(!memberUpdateErr, 'member update is filtered rather than crashing');
  const { data: afterMemberUpdate } = await a
    .from('teams')
    .select('asset_user_id')
    .eq('id', team.id)
    .single();
  assert(afterMemberUpdate.asset_user_id === userB.id, 'member cannot change the team asset');

  const { error: memberRegenErr } = await d.rpc('regenerate_invite_code', { p_team_id: team.id });
  assert(!!memberRegenErr, 'member cannot regenerate invite code');
  const { error: memberRoleErr } = await d.rpc('set_member_role', {
    p_team_id: team.id,
    p_user_id: userB.id,
    p_role: 'member',
  });
  assert(!!memberRoleErr, 'member cannot change roles');
  const { error: memberRemoveErr } = await d.rpc('remove_member', {
    p_team_id: team.id,
    p_user_id: userB.id,
  });
  assert(!!memberRemoveErr, 'member cannot remove another member');

  // Second admin: admin cannot remove admin
  const emailE = `admin2_${stamp}@example.com`;
  const userE = await makeUser(emailE, password);
  await admin.from('profiles').upsert({ id: userE.id, display_name: 'Admin2' });
  const e = await clientAs(emailE, password);
  const { error: eJoinErr } = await e.rpc('join_team', { p_invite_code: newCode });
  if (eJoinErr) throw eJoinErr;
  const { error: promoteErr } = await a.rpc('set_member_role', {
    p_team_id: team.id,
    p_user_id: userE.id,
    p_role: 'admin',
  });
  assert(!promoteErr, 'owner can promote a second admin');
  const { error: adminRemoveAdminErr } = await b.rpc('remove_member', {
    p_team_id: team.id,
    p_user_id: userE.id,
  });
  assert(!!adminRemoveAdminErr, 'admin cannot remove another admin');

  // Leaving deletes the leaver's location row
  await d.rpc('upsert_team_location', {
    p_team_id: team.id,
    p_lat: 41.89,
    p_lng: -87.64,
    p_accuracy_m: 8,
    p_sharing_until: new Date(Date.now() + 60_000).toISOString(),
  });
  const { error: markLeaverErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userD.id,
  });
  assert(!markLeaverErr, 'owner can mark the member who is about to leave');
  const { error: leaveMemberErr } = await d.rpc('leave_team', { p_team_id: team.id });
  assert(!leaveMemberErr, 'plain member can leave');
  const { data: assetAfterLeave } = await a
    .from('teams')
    .select('asset_user_id')
    .eq('id', team.id)
    .single();
  assert(
    assetAfterLeave.asset_user_id === null,
    'leaving clears the asset when that member was it',
  );
  const { data: locsAfterLeave } = await a
    .from('team_locations')
    .select('*')
    .eq('team_id', team.id);
  assert(
    (locsAfterLeave ?? []).every((r) => r.user_id !== userD.id),
    'leave_team deletes the leaver location row',
  );

  // Remove member deletes their location and ends access
  await b.rpc('upsert_team_location', {
    p_team_id: team.id,
    p_lat: 41.88,
    p_lng: -87.63,
    p_accuracy_m: 10,
    p_sharing_until: new Date(Date.now() + 60_000).toISOString(),
  });
  const { error: markRemovedErr } = await a.rpc('set_team_asset', {
    p_team_id: team.id,
    p_user_id: userB.id,
  });
  assert(!markRemovedErr, 'owner can mark the member who will be removed');
  await a.rpc('remove_member', { p_team_id: team.id, p_user_id: userB.id });
  const { data: assetAfterRemove } = await a
    .from('teams')
    .select('asset_user_id')
    .eq('id', team.id)
    .single();
  assert(
    assetAfterRemove.asset_user_id === null,
    'removing the asset member clears the designation',
  );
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

  const { data: locsAfterRemove } = await a
    .from('team_locations')
    .select('*')
    .eq('team_id', team.id);
  assert(
    (locsAfterRemove ?? []).every((r) => r.user_id !== userB.id),
    'remove_member deletes the removed member location row',
  );

  // Sole owner leave deletes the team
  const { data: solo, error: soloErr } = await c.rpc('create_team', { p_name: 'Solo' });
  if (soloErr) throw soloErr;
  owned.teamIds.push(solo.id);
  const { error: soloLeaveErr } = await c.rpc('leave_team', { p_team_id: solo.id });
  assert(!soloLeaveErr, 'sole owner can leave');
  const { data: soloLeft } = await admin.from('teams').select('id').eq('id', solo.id);
  assert((soloLeft ?? []).length === 0, 'sole owner leave deletes the team');

  console.log(`RLS scenarios passed (${passed}).`);
} finally {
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
