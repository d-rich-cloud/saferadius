#!/usr/bin/env bash
# Run M6/M7 RLS checks against a local Supabase stack.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

REQUIRE_LIVE=0
for arg in "$@"; do
  if [[ "$arg" == "--require-live" ]]; then
    REQUIRE_LIVE=1
  fi
done

banner_skip() {
  cat <<'EOF'
╔══════════════════════════════════════════════════════════════╗
║  RLS TESTS SKIPPED: no Supabase env                          ║
║  Need: supabase CLI + Docker, or SUPABASE_* env vars.        ║
║  See docs/VERIFY_LOCALLY.md                                  ║
╚══════════════════════════════════════════════════════════════╝
EOF
}

if ! command -v supabase >/dev/null 2>&1; then
  banner_skip
  echo "supabase CLI not found. Install: https://supabase.com/docs/guides/cli"
  if [[ "$REQUIRE_LIVE" == "1" ]]; then
    exit 1
  fi
  exit 0
fi

if ! command -v docker >/dev/null 2>&1; then
  banner_skip
  echo "Docker not found (required by supabase start)."
  if [[ "$REQUIRE_LIVE" == "1" ]]; then
    exit 1
  fi
  exit 0
fi

echo "Resetting local DB (applies migrations)…"
supabase db reset --yes

DB_URL="${DATABASE_URL:-$(supabase status -o env 2>/dev/null | sed -n 's/^DB_URL=//p' || true)}"
if [[ -z "${DB_URL}" ]]; then
  banner_skip
  echo "Could not resolve DB URL. Export DATABASE_URL and re-run."
  if [[ "$REQUIRE_LIVE" == "1" ]]; then
    exit 1
  fi
  exit 0
fi

echo "Running SQL harness…"
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_m6_m7.sql

echo "Running Node RLS scenario tests (service role + anon)…"
if [[ "$REQUIRE_LIVE" == "1" ]]; then
  RLS_REQUIRE_LIVE=1 node scripts/rls-scenarios.mjs --require-live
else
  node scripts/rls-scenarios.mjs
fi

echo "RLS tests finished."
