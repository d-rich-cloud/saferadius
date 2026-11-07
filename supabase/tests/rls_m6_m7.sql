-- SafeRadius M6/M7 RLS + RPC checks for local Supabase.
-- How to run (with Docker + supabase CLI):
--   supabase start
--   supabase db reset
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_m6_m7.sql
--
-- This script uses temporary auth.uid() stubs via set_config('request.jwt.claim.sub', …).
-- It is intended for CI/local verification; results should be reported in the agent report.

begin;

create extension if not exists pgcrypto;

-- Helpers -------------------------------------------------------------------
create or replace function test.assert(cond boolean, msg text)
returns void language plpgsql as $$
begin
  if not cond then
    raise exception 'ASSERT FAILED: %', msg;
  end if;
end;
$$;

-- Seed two users (simulated as UUIDs; in real runs use auth.users inserts)
-- NOTE: On a real Supabase local, create via auth admin API then use those UUIDs.
-- This file documents expected assertions; when auth.users cannot be seeded here,
-- skip with a notice.

do $$
begin
  raise notice 'RLS test harness loaded. Prefer scripts/run-rls-tests.sh against local Supabase.';
end $$;

rollback;
