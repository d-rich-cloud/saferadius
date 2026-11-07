# SafeRadius — Development Notes

## Product context (Milestone 3B)

Internal team app (TestFlight / internal Android), not a public App Store product. The client has a Dataminr subscription; free city feeds lag ~1–5 weeks, so near-real-time intel + team reports are required.

## Proxy architecture

```
App (JWT) → Supabase Edge Function `intel-proxy`
              ├─ /dataminr
              ├─ /citizen
              ├─ /crimeometer
              ├─ /spotcrime
              └─ /status
```

- Unauthenticated requests → **401**
- Missing provider secrets → `status: 'unsupported_area'`, `error: 'not_configured'` (not a hard error)
- In-memory cache keyed by `provider + lat/lng(~3dp) + radius`
  - Dataminr / Citizen / SpotCrime: **60s**
  - Crimeometer: **15 min**
- Per-user rate limit: 30 req / minute
- Logs are structured JSON and **never** include secrets/tokens

### Deploy Edge Function

```bash
supabase functions deploy intel-proxy
supabase secrets set DATAMINR_CLIENT_ID=... DATAMINR_CLIENT_SECRET=... # etc.
```

Local:

```bash
supabase start
supabase functions serve intel-proxy --env-file ./supabase/.env.local
```

## Supabase secrets (Edge Function)

| Secret                                                       | Purpose                                              |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `DATAMINR_CLIENT_ID` / `DATAMINR_CLIENT_SECRET`              | OAuth client credentials from Dataminr account rep   |
| `DATAMINR_PRODUCT`                                           | `pulse` (default) or `first_alert`                   |
| `DATAMINR_LIST_IDS`                                          | Comma-separated Pulse alert list IDs                 |
| `DATAMINR_FIRST_ALERT_ALERTS_URL`                            | Required when product=`first_alert` (URL not public) |
| `DATAMINR_FIRST_ALERT_FIELD_MAP`                             | Optional JSON field map for First Alert              |
| `CITIZEN_API_KEY` / `CITIZEN_BASE_URL` / `CITIZEN_FIELD_MAP` | Citizen Enterprise (dormant until set)               |
| `CRIMEOMETER_API_KEY`                                        | Crimeometer `x-api-key`                              |
| `SPOTCRIME_API_KEY`                                          | SpotCrime key (**moved off** `EXPO_PUBLIC_*`)        |
| `USE_INTEL_MOCKS`                                            | `true` → proxy returns fixture-like mocks            |

### TODO before release — key exposure

Paid credentials must remain server-side only. Never add them to `EXPO_PUBLIC_*` or commit them.

## Dataminr setup

1. Ask the Dataminr account rep for **API** credentials (separate from web/app seat). Confirm the contract allows showing alerts in a **custom internal team app**.
2. Choose product: Pulse (corporate) vs First Alert (public sector) → set `DATAMINR_PRODUCT`.
3. Pulse (verified against Google SecOps / gateway docs, 2026-11):
   - Token: `POST https://gateway.dataminr.com/auth/2/token` with `grant_type=api_key`
   - Alerts: `GET https://gateway.dataminr.com/api/3/alerts?lists=...&num=40&from=<cursor>`
   - Fields used: `alertId`, `caption`, `alertType.name`, `eventTime`, `eventLocation.coordinates`, `expandAlertURL`, urgency/headerLabel
4. Sign in at `https://app.dataminr.com`, copy Alert List IDs → `DATAMINR_LIST_IDS`.
5. First Alert: public field/endpoint docs were **not** available; set `DATAMINR_FIRST_ALERT_ALERTS_URL` + optional field map from the account rep. Until then the route returns `not_configured`.

### Urgency → severity mapping

| Input                                          | Severity                   |
| ---------------------------------------------- | -------------------------- |
| urgency/priority ≤ 1, or critical/urgent/flash | 5                          |
| 2 / high                                       | 4                          |
| 3 / medium                                     | 3                          |
| 4 / low                                        | 2                          |
| else                                           | categorizeOffense fallback |

## Citizen turn-on checklist

1. Obtain official **Citizen Enterprise** API access (sales-led; do not use undocumented public endpoints).
2. Read their docs; fill `CITIZEN_FIELD_MAP` JSON (`id`, `title`, `category`, `lat`, `lng`, `timestamp`, `link`, `severity`).
3. Set `CITIZEN_BASE_URL` (search URL) + `CITIZEN_API_KEY`.
4. Deploy secrets; confirm Settings → Intel Sources shows Connected.
5. Enable the toggle for the team.

## Crimeometer

- Docs: `GET https://api.crimeometer.com/v2/crime-incidents` with `lat`, `lon`, `datetime_ini`, `datetime_end`, `distance`, header `x-api-key`.
- Plans often have low monthly caps → 15-minute proxy cache; only called when the source is enabled.
- Cost: confirm current plan with Crimeometer before enabling in production.

## SpotCrime

- Key is **server-only** (`SPOTCRIME_API_KEY`). Static IP binding still applies on SpotCrime’s side.
- Terms restrict AI/LLM use of their data; client key must never ship in the app bundle.

## City open data (unchanged from M3)

| City                 | Dataset   | Observed lag (2026-11-07) |
| -------------------- | --------- | ------------------------- |
| Chicago `ijzp-q8t2`  | ~8 days   |                           |
| NYC `5uac-w243`      | ~5+ weeks |                           |
| LA NIBRS `k7nn-b2ep` | ~3 weeks  |                           |

Default official lookback: **7 days**. Realtime intel + team reports: **24 hours**.

## Team reports

- Migration: `supabase/migrations/20261107120000_team_reports_min.sql`
- Tables: `profiles`, `teams`, `team_members`, `team_reports` with RLS
- Non-members cannot read/insert another team’s reports
- Default expiry 6 hours; unresolved + unexpired only
- Never deduped against official/realtime kinds
- Realtime publication on `team_reports`

Seed after first user:

```sql
insert into teams (name, invite_code, created_by) values ('Client Team', 'TEAMCODE', '<user-uuid>');
insert into team_members (team_id, user_id, role) values ('<team-uuid>', '<user-uuid>', 'owner');
```

Paste the team UUID into the debug screen “Active team id” field.

## Source visual legend

| Kind            | Color                         | Shape   | Label                    |
| --------------- | ----------------------------- | ------- | ------------------------ |
| Official        | Red/orange/yellow by severity | Circle  | Official report          |
| Real-time intel | Purple by severity            | Diamond | Real-time alert          |
| Team            | Blue `#1E88E5` by severity    | Pin     | Team report — unverified |

Defined in `src/theme/sourceStyles.ts` (+ `SourceLegend` component).

## App env (client)

Only:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- maps / places keys
- mock flags

## Verification status (3B)

| Provider               | Docs                        | Live                 | Tests                          |
| ---------------------- | --------------------------- | -------------------- | ------------------------------ |
| Dataminr Pulse         | Gateway + Chronicle mapping | No credentials here  | Mapper + partition fixtures    |
| Dataminr First Alert   | Stub / configurable         | N/A                  | Field-map mapper               |
| Citizen                | Configurable map only       | Dormant              | Fixture mapper                 |
| Crimeometer            | Official site + Postman     | No key               | Fixture mapper                 |
| SpotCrime (proxy)      | spotcrime.io docs           | No key               | Mapper                         |
| Team reports           | SQL RLS                     | Needs local Supabase | Mapping + aggregator isolation |
| Proxy cache/rate limit | N/A                         | Unit                 | Jest                           |
