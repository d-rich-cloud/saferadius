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

| Source                     | Kind              | Status                                                                                   |
| -------------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| Socrata Chicago / NYC / LA | Official          | Live when city covers coords; **lag** ~8d / 5+ weeks / ~3 weeks                          |
| Boston Analyze Boston CKAN | Official          | Live in Boston bbox (`boston-open-data`); geocoded lag often weeks (see provider config) |
| Dataminr                   | Real-time intel   | Optional; needs secrets                                                                  |
| Citizen Enterprise         | Real-time intel   | Dormant until credentials                                                                |
| Crimeometer / SpotCrime    | Official          | Optional via proxy                                                                       |
| Team reports               | Team              | Live with Supabase                                                                       |
| Google Places (New)        | Services          | Optional (`GOOGLE_PLACES_API_KEY`)                                                       |
| OSM Overpass               | Services fallback | Always available via proxy                                                               |
| Mock provider              | Demo              | **Dev only** — blocked in preview/production                                             |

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

1. Auth redirect URLs: `saferadius://auth/callback` (+ Expo Go URL if used). Team invites use `saferadius://join?code=…` (no Supabase config needed). Dataminr: `docs/DATAMINR_SETUP.md`.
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

## Known data lag (observed M3 / Boston 2026-12-22)

- Chicago ~8 days · NYC 5+ weeks · LA ~3 weeks
- Boston CKAN: overall OCCURRED_ON_DATE ~3 days; **geocoded** map rows ~55 days (Lat/Long often null on the newest reports)

## Map stress (M4 open item)

Settings → **Stress: 300 map markers** (hidden in production). On Android emulator: enable Perf Monitor, toggle stress, pan map, record fps. Steps for Dave if agent cannot measure.

## First user-test version requirements — do not miss

Before the first user test, include:

- Clear visual ways to distinguish individual team members on the map and in team views.
- A way to designate a teammate's location as the team's asset; make the marker identifiable but not a bullseye/target symbol.
- A user-operated emergency zero/zeroize action for situations involving phone compromise, confiscation, or risk of harm, plus an authorized teammate's ability to remotely initiate zeroization if a phone is accidentally lost. Define exactly what is erased (app data vs. device data), authorization, confirmation, and failure/offline behavior before implementation; do not imply a remote wipe is guaranteed.

Teammate markers use a stable color and the person's initial on the map, in the team sheet, and on the Teams screen. The shared team asset is `teams.asset_user_id`. Owner and admin set or clear it through `set_team_asset`; other members see it and cannot edit it. The database rejects a non-member, and removing that member or deleting the user clears the pointer. The asset glyph is a square with a small flag bar, not a circle or bullseye. There is no generated Database types file; `Team.asset_user_id` in `src/types/team.ts` is the app type.

Local app-data clearing is implemented in Settings as “Clear app data on this phone.” The person using the phone types ZEROIZE and then presses the button. Cancel does nothing. It is not remote zeroization, not a device wipe, and not account deletion.

What this phone clears, even if the network fails: the sign-in session in app state, the query cache (teams, members, messages, locations), the active team and member list, location-sharing state, map filters, search radius, appearance and field switches, intel last-success timestamps, the disclaimer acknowledgement, cached threat results, the unsent chat draft, and any stored Supabase auth-token key. The shared team asset stays on the team row.

Server cleanup for the person holding the phone, only while that phone is still signed in: this user’s live location row and this user’s push-token rows. If either call fails, the screen says so and still finishes the local clear. The account, teams, memberships, and chat history are not deleted. The delete-account function is not called. This local action does not write an audit record.

An owner or admin of a shared team can revoke one current member’s registered phone. The server deletes that phone’s auth session immediately, so its still-unexpired access token no longer passes row security, client RPCs, storage policies, or the PostgREST pre-request check. Other phones of the same person keep their own sessions. The device secret used to poll and acknowledge is stored in the OS keystore, and only its hash is stored on the server. Push, when it is sent, says only to open SafeRadius. It does not carry a wipe command, and it is not guaranteed to arrive or to open the app.

That phone clears SafeRadius app data only when the app is running and can reach the server, then acknowledges the one-time request. This does not delete the account, the team, memberships, or chat history, and it does not remove other phones’ push tokens. It does not erase iOS or Android, photos, or other apps. A phone that is off, offline, force-quit, uninstalled, or permanently disconnected is not cleared. Powering the phone on is not enough. The audit row records the actor, target user, device id, team, time, and status, and never the device secret.

Night-vision mode is deferred until Dave gathers the target NVG information and limitations and evaluates the existing contrast mode. Do not claim NOD compatibility or safety without testing on the intended phone and equipment.

### Possible feature: Zello Work push-to-talk

Explore embedding Zello Work push-to-talk in SafeRadius as a possible feature; this is not yet committed for the first user-test release.

- The official Zello Mobile SDK supports React Native, iOS, and Android. Integration requires access to a Zello Work network and its authorized configuration; having the standalone Zello app alone is not sufficient for embedded PTT.
- Zello requires its branding on screens that reference Zello features and approval before distributing an app with the SDK. Confirm current SDK access, licensing/account eligibility, supported OS versions, branding, and approval requirements directly with Zello before implementation or release.
- Treat this as a native mobile integration, not a simple deep link. Confirm SDK compatibility with the current Expo app and required native capabilities/build configuration before estimating or committing to it.
- Define how Zello channels map to SafeRadius teams, what happens when Zello is unavailable or the user is offline, and which app provides emergency communication. Do not imply PTT or emergency delivery is guaranteed.

Reference: https://sdk.zello.com/ and https://zello.com/developers/.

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
