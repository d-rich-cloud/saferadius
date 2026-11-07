#!/usr/bin/env bash
# Run M6/M7 RLS checks against a local Supabase stack.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v supabase >/dev/null 2>&1; then
  echo "supabase CLI not found. Install: https://supabase.com/docs/guides/cli"
  exit 1
fi

echo "Resetting local DB (applies migrations)…"
supabase db reset --yes

DB_URL="${DATABASE_URL:-$(supabase status -o env 2>/dev/null | sed -n 's/^DB_URL=//p' || true)}"
if [[ -z "${DB_URL}" ]]; then
  echo "Could not resolve DB URL. Export DATABASE_URL and re-run."
  exit 1
fi

echo "Running SQL harness…"
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_m6_m7.sql

echo "Running Node RLS scenario tests (service role + anon)…"
node --experimental-strip-types scripts/rls-scenarios.mjs

echo "RLS tests finished."
