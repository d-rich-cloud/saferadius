/**
 * Pure helpers for the local live scripts. They never print credentials.
 */

export const LOCAL_API_URL = 'http://127.0.0.1:54321';

export function assertLocalApi(url) {
  if (url !== LOCAL_API_URL) {
    throw new Error('Refusing live test: Supabase URL is not the local API.');
  }
}

export function messagesForTeam(received, teamId) {
  const matched = [];
  for (const batch of received ?? []) {
    const items = Array.isArray(batch) ? batch : [batch];
    for (const message of items) {
      if (!message || typeof message !== 'object') continue;
      const data = message.data;
      if (!data || typeof data !== 'object') continue;
      if (data.teamId === teamId || data.team_id === teamId) matched.push(message);
    }
  }
  return matched;
}

export function parseReplicationTable(stdout) {
  return String(stdout)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [active, state] = line.split('|');
      return {
        active: active === 't' || active === 'true',
        state: state ?? '',
      };
    });
}

export function replicationIsStreaming(rows) {
  return rows.some((row) => row.active === true && row.state === 'streaming');
}

export function replicationDiagnostic(rows) {
  if (!rows.length) return 'no realtime replication slots';
  return rows.map((row) => `active=${row.active} state=${row.state || 'none'}`).join('; ');
}

async function deleteMatching(admin, table, column, values) {
  const { error } = await admin.from(table).delete().in(column, values);
  if (error) throw new Error(`${table}: ${error.message}`);
}

export async function cleanupOwnedFixtures(admin, owned) {
  const teamIds = [...new Set((owned.teamIds ?? []).filter(Boolean))];
  const userIds = [...new Set((owned.userIds ?? []).filter(Boolean))];

  if (teamIds.length > 0) {
    await deleteMatching(admin, 'push_outbox', 'team_id', teamIds);
    await deleteMatching(admin, 'team_message_rate', 'team_id', teamIds);
    await deleteMatching(admin, 'team_report_rate', 'team_id', teamIds);
    const members = await admin
      .from('team_members')
      .delete()
      .in('team_id', teamIds)
      .neq('role', 'owner');
    if (members.error) throw new Error(`team_members: ${members.error.message}`);
    await deleteMatching(admin, 'teams', 'id', teamIds);
  }

  for (const userId of userIds) {
    const listed = await admin.storage.from('avatars').list(userId);
    if (listed.error) throw new Error(`avatars ${userId}: ${listed.error.message}`);
    const paths = (listed.data ?? [])
      .map((file) => file.name)
      .filter(Boolean)
      .map((name) => `${userId}/${name}`);
    if (paths.length > 0) {
      const removed = await admin.storage.from('avatars').remove(paths);
      if (removed.error) throw new Error(`avatars ${userId}: ${removed.error.message}`);
    }
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error && !/not found/i.test(error.message)) {
      throw new Error(`user ${userId}: ${error.message}`);
    }
  }
}

export async function leftoverFixtures(admin, owned) {
  const teamIds = [...new Set((owned.teamIds ?? []).filter(Boolean))];
  const userIds = [...new Set((owned.userIds ?? []).filter(Boolean))];
  const users = [];
  for (const userId of userIds) {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (data?.user) users.push(userId);
    else if (error && !/not found/i.test(error.message)) users.push(userId);
  }

  let teams = [];
  let outbox = [];
  if (teamIds.length > 0) {
    const teamRows = await admin.from('teams').select('id').in('id', teamIds);
    if (teamRows.error) throw new Error(`teams: ${teamRows.error.message}`);
    teams = (teamRows.data ?? []).map((row) => row.id);
    const outboxRows = await admin.from('push_outbox').select('id').in('team_id', teamIds);
    if (outboxRows.error) throw new Error(`push_outbox: ${outboxRows.error.message}`);
    outbox = (outboxRows.data ?? []).map((row) => row.id);
  }
  return { users, teams, outbox };
}

export function formatLeftovers(left) {
  if (!left.users.length && !left.teams.length && !left.outbox.length) return null;
  return `cleanup incomplete users=${left.users.join(',')} teams=${left.teams.join(',')} outbox=${left.outbox.join(',')}`;
}
