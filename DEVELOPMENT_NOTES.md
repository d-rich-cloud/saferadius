# SafeRadius — Development Notes

Internal field-safety app (TestFlight / Android internal track). Stack: Expo SDK 58, Expo Router, react-native-maps, Supabase, TanStack Query, Zustand.

## Architecture overview

```
App (JWT)
  ├─ Map home (threats / services / team sheet)
  ├─ Supabase Auth (password + magic link)
  ├─ Supabase DB (RLS) + Realtime + Storage(avatars)
  └─ Edge Functions
       ├─ intel-proxy   (Dataminr, Citizen, Crimeometer, SpotCrime, Places, Places-OSM)
       ├─ push-dispatch (Expo Push; drains push_outbox)
       └─ delete-account (service role; personal data wipe)
```

## Data sources

| Source                     | Kind              | Status                                                          |
| -------------------------- | ----------------- | --------------------------------------------------------------- |
| Socrata Chicago / NYC / LA | Official          | Live when city covers coords; **lag** ~8d / 5+ weeks / ~3 weeks |
| Dataminr                   | Real-time intel   | Optional; needs secrets                                         |
| Citizen Enterprise         | Real-time intel   | Dormant until credentials                                       |
| Crimeometer / SpotCrime    | Official          | Optional via proxy                                              |
| Team reports               | Team              | Live with Supabase                                              |
| Google Places (New)        | Services          | Optional (`GOOGLE_PLACES_API_KEY`)                              |
| OSM Overpass               | Services fallback | Always available via proxy                                      |
| Mock provider              | Demo              | **Dev only** — blocked in preview/production                    |

## Secrets

| Secret                                                                             | Where                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL` / `ANON_KEY`                                            | EAS env / local `.env` (gitignored)                                     |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`                                                  | EAS / `.env` (Maps SDK only)                                            |
| `EXPO_PUBLIC_EAS_PROJECT_ID`                                                       | EAS / `.env`                                                            |
| `EXPO_PUBLIC_APP_CHANNEL`                                                          | EAS profiles (`development` / `preview` / `production`)                 |
| `DATAMINR_*`, `CITIZEN_*`, `CRIMEOMETER_*`, `SPOTCRIME_*`, `GOOGLE_PLACES_API_KEY` | **Supabase Edge secrets only**                                          |
| `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEYS`                               | **Auto-injected** into Edge Functions — do not ask Dave to set manually |
| Optional `EXPO_ACCESS_TOKEN`                                                       | Edge secret for Expo push higher limits                                 |

## Supabase dashboard settings (Dave)

1. Auth redirect URLs: `saferadius://auth/callback` (+ Expo Go URL if used)
2. Enable Email OTP / magic link (same project as password auth)
3. Push drain is scheduled in SQL (`pg_cron` + `pg_net` every 10 seconds) once Vault has `project_url` and `secret_key`. A dashboard webhook on `push_outbox` INSERT is optional and only lowers latency. See `docs/VERIFY_LOCALLY.md`.
4. Storage bucket `avatars` is created by migration
5. Deploy functions: `intel-proxy`, `push-dispatch`, `delete-account`

## Migrations (order)

1. `20261107120000_team_reports_min.sql`
2. `20261107180000_m6_teams_profiles.sql`
3. `20261107190000_m7_chat_location_push.sql`
4. `20261107200000_m8_privacy_disclaimer.sql`
5. `20261107201000_m8_push_outbox_invoke_note.sql`
6. `20261108113000_live_verify_cron_location_redaction.sql`

```bash
supabase db reset   # local
supabase db push    # linked remote
```

## Account deletion

- Edge Function `delete-account`; JWT verified; service role inside only
- Chat policy constant: `KEEP_REDACTED` (`src/constants/deletion.ts`) — messages kept, sender shown as deleted/redacted
- Owner of multi-member team → **409 transfer_ownership_required**
- Sole owner → team deleted

## Sign-out hygiene

Clears: TanStack Query cache, active team, location row, push tokens, location-sharing persist.  
**Kept on device:** radius + map filters (per-device UX).

## Tests

```bash
npm test                 # Jest unit (skips live RLS; banner if you run rls script without env)
npm run test:rls         # soft skip with loud banner if no env
npm run test:rls:live    # fails if no Supabase env
./scripts/run-rls-tests.sh --require-live
```

See `docs/VERIFY_LOCALLY.md` when Docker/CLI unavailable in CI agents.

## Costs to watch

- Google Places Nearby Search (field mask limited)
- Crimeometer monthly caps
- Dataminr API usage
- Supabase tier (Realtime, Storage, Edge)
- Expo push volume

## Known data lag (observed M3)

- Chicago ~8 days · NYC 5+ weeks · LA ~3 weeks

## Map stress (M4 open item)

Settings → **Stress: 300 map markers** (hidden in production). On Android emulator: enable Perf Monitor, toggle stress, pan map, record fps. Steps for Dave if agent cannot measure.

## Roadmap

- Background alerts when entering a high-activity area
- Per-city provider expansion
- Offline maps
- SOS button to alert the team
- Push for high-severity Dataminr alerts in the team's area
- Citizen Enterprise activation
- Optional crash reporting (Sentry) behind env flag — not shipped

## Error-state audit

See `docs/ERROR_STATE_AUDIT.md`.

## Release

See `docs/RELEASE_CHECKLIST.md` and `eas.json` profiles.
