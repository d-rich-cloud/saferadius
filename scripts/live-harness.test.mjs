import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertLocalApi,
  cleanupOwnedFixtures,
  formatLeftovers,
  leftoverFixtures,
  LOCAL_API_URL,
  messagesForTeam,
  parseReplicationTable,
  replicationDiagnostic,
  replicationIsStreaming,
} from './live-harness.mjs';

test('accepts only the exact local API', () => {
  assert.equal(assertLocalApi(LOCAL_API_URL), undefined);
  assert.throws(() => assertLocalApi('https://example.supabase.co'), /local API/);
  assert.throws(() => assertLocalApi('http://127.0.0.1:54322'), /local API/);
});

test('counts only messages for this run team', () => {
  const teamId = 'team-this-run';
  const received = [
    [
      { to: 'old-ios', data: { teamId: 'old-team' } },
      { to: 'device-check', data: { kind: 'device_check' } },
    ],
    [
      { to: 'ios-this', data: { teamId } },
      { to: 'sender-this', data: { team_id: teamId } },
      { to: 'malformed' },
    ],
  ];
  const mine = messagesForTeam(received, teamId);
  assert.deepEqual(
    mine.map((message) => message.to),
    ['ios-this', 'sender-this'],
  );
  assert.deepEqual(messagesForTeam([], teamId), []);
});

test('replication is ready only when a slot is active and streaming', () => {
  const rows = parseReplicationTable('f|startup\nt|streaming\n');
  assert.equal(replicationIsStreaming(rows), true);
  assert.equal(replicationIsStreaming(parseReplicationTable('f|\n')), false);
  assert.equal(replicationIsStreaming([]), false);
  assert.match(replicationDiagnostic(rows), /active=false state=startup/);
  assert.match(replicationDiagnostic(rows), /active=true state=streaming/);
  assert.equal(replicationDiagnostic([]), 'no realtime replication slots');
});

test('cleanup deletes only the supplied team and user ids', async () => {
  const calls = [];
  const admin = {
    from(table) {
      return {
        delete() {
          return {
            in(column, values) {
              const call = { op: 'delete', table, column, values: [...values], neq: null };
              const done = () => {
                calls.push(call);
                return Promise.resolve({ error: null });
              };
              return {
                neq(neqColumn, neqValue) {
                  call.neq = [neqColumn, neqValue];
                  return done();
                },
                then(resolve, reject) {
                  return done().then(resolve, reject);
                },
              };
            },
          };
        },
        select() {
          return {
            in(column, values) {
              calls.push({ op: 'select', table, column, values: [...values] });
              return Promise.resolve({ data: [], error: null });
            },
          };
        },
      };
    },
    storage: {
      from() {
        return {
          async list(userId) {
            calls.push({ op: 'list', userId });
            return { data: [{ name: 'avatar.png' }], error: null };
          },
          async remove(paths) {
            calls.push({ op: 'remove', paths });
            return { error: null };
          },
        };
      },
    },
    auth: {
      admin: {
        async deleteUser(userId) {
          calls.push({ op: 'deleteUser', userId });
          return { error: null };
        },
        async getUserById(userId) {
          calls.push({ op: 'getUser', userId });
          return { data: { user: null }, error: { message: 'User not found' } };
        },
      },
    },
  };

  const owned = { teamIds: ['team-1', 'team-1'], userIds: ['user-1'] };
  await cleanupOwnedFixtures(admin, owned);
  assert.deepEqual(
    calls.filter((call) => call.op === 'delete').map((call) => `${call.table}:${call.column}`),
    [
      'push_outbox:team_id',
      'team_message_rate:team_id',
      'team_report_rate:team_id',
      'team_members:team_id',
      'teams:id',
    ],
  );
  assert.deepEqual(calls.find((call) => call.table === 'team_members').neq, ['role', 'owner']);
  assert.deepEqual(calls.find((call) => call.table === 'teams').values, ['team-1']);
  assert.deepEqual(calls.find((call) => call.op === 'remove').paths, ['user-1/avatar.png']);
  assert.equal(calls.find((call) => call.op === 'deleteUser').userId, 'user-1');

  const left = await leftoverFixtures(admin, owned);
  assert.equal(formatLeftovers(left), null);
});
