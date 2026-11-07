# Verify M6–M7 live (Dave)

This Cloud Agent environment has **no Docker** and **no Supabase CLI**, so Phase 0 live verification is blocked here. Run these on a machine with Docker Desktop (or equivalent) and the Supabase CLI.

## Prerequisites

- Docker running
- [Supabase CLI](https://supabase.com/docs/guides/cli)
- Node 22+
- `psql` (comes with Postgres client tools)

## Start and reset

```bash
cd saferadius
supabase start
supabase db reset   # applies migrations in order from empty DB
```

Confirm migrations applied:

- `20261107120000_team_reports_min.sql`
- `20261107180000_m6_teams_profiles.sql`
- `20261107190000_m7_chat_location_push.sql`
- plus any M8 migrations that land after this doc

## Export keys for live RLS

```bash
eval "$(supabase status -o env)"
export SUPABASE_URL="$API_URL"
export SUPABASE_ANON_KEY="$ANON_KEY"
export SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
```

## Run live RLS (must not skip)

```bash
npm run test:rls:live
# equivalent:
./scripts/run-rls-tests.sh --require-live
node scripts/rls-scenarios.mjs --require-live
```

Plain `npm test` still runs Jest unit tests only. If you invoke `rls-scenarios.mjs` without env, you will see a loud **RLS TESTS SKIPPED** banner (exit 0). `--require-live` exits **non-zero** when env is missing.

## Push-dispatch smoke (mocked Expo)

```bash
supabase functions serve push-dispatch --env-file ./supabase/.env.local
# In another terminal, insert into push_outbox (as service role) or call the function:
curl -X POST "$SUPABASE_URL/functions/v1/push-dispatch" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

Point Expo push at a mock by temporarily patching the function URL in a local branch, or use Expo's push tool with a test token.

## Realtime check (two sessions)

1. Create two users in Studio → Authentication.
2. User A: `create_team`; User B: `join_team`.
3. Subscribe B to `team_messages` for that `team_id`.
4. A sends via `send_team_message` → B receives.
5. A `remove_member` B → B’s subsequent selects return empty.

## Location cleanup

Prove each path deletes the `team_locations` row (no history table exists):

1. Stop sharing (`clear_team_location`)
2. Expiry: set `sharing_until` in the past → `select clear_expired_team_locations();`
3. Sign-out (app clears row then signs out)
4. Leave team / remove member
5. Switch active team (app clears previous team’s row)

## Blocker recorded by agent

| Item                          | Status                                                        |
| ----------------------------- | ------------------------------------------------------------- |
| `supabase start` / `db reset` | **Blocked** — Docker and Supabase CLI unavailable in agent VM |
| Live RLS scenarios            | **Not tested** — run `npm run test:rls:live` locally          |
| Realtime / push live          | **Not tested** — same                                         |
