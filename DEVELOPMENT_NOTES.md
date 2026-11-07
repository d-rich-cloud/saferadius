# SafeRadius — Development Notes (Milestone 3)

## Data sources

### City open data (Socrata SODA 2)

Generic factory: `src/features/threats/providers/socrataProvider.ts`  
City configs: `src/features/threats/providers/socrataConfig.ts`

| City          | Domain                   | Dataset id  | Title                                      | Geo filter                                                                                             | Fields (verified)                                                                                        | Observed lag (sampled 2026-11-07)                                                      |
| ------------- | ------------------------ | ----------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Chicago       | `data.cityofchicago.org` | `ijzp-q8t2` | Crimes - 2001 to Present                   | `within_circle(location,…)`                                                                            | `id`, `date`, `primary_type`, `description`, `latitude`, `longitude`, `updated_on`                       | Portal: daily refresh ~7-day lag. Live newest `date` ≈ **2026-10-30** (~8 days).       |
| New York City | `data.cityofnewyork.us`  | `5uac-w243` | NYPD Complaint Data Current (Year To Date) | `within_circle(lat_lon,…)`                                                                             | `cmplnt_num`, `cmplnt_fr_dt`, `cmplnt_fr_tm`, `ofns_desc`, `pd_desc`, `latitude`, `longitude`, `rpt_dt`  | Live newest `cmplnt_fr_dt` ≈ **2026-09-30** (~5+ weeks). Treat as delayed/stale often. |
| Los Angeles   | `data.lacity.org`        | `k7nn-b2ep` | LAPD NIBRS Offenses Dataset                | Bounding box on `hndrdth_lat` / `hndrdth_lon` (no Location/Point column → `within_circle` unsupported) | `uniquenibrno`, `date_occ`, `date_rptd`, `nibr_description`, `premis_desc`, `hndrdth_lat`, `hndrdth_lon` | Portal: bi-weekly NIBRS refresh. Live newest `date_occ` ≈ **2026-10-16** (~3 weeks).   |

**Not used for LA current data:** `2nrs-mtv8` (Crime Data from 2020 to 2024) — LAPD states this legacy UCR feed is **no longer updated** after the NIBRS transition.

SoQL docs: https://dev.socrata.com/docs/functions/within_circle  
No API key required for light anonymous use; app tokens raise rate limits (optional; not wired yet).

Licensing: city open-data terms / public domain (LA CC0 for legacy). Always show source + timestamp in UI (Milestone 4).

### SpotCrime API

- Docs: https://spotcrime.io/api/docs (also https://spotcrime.io/llms-full.txt)
- Endpoint verified: `GET https://api.spotcrime.com/crimes.json`
- Params: `lat`, `lon`, `radius` (**decimal degrees**, not meters; 1 mi ≈ 0.01448°), `key`, optional `since` (`YYYY-MM-DD`), `max_records`
- Response shape (docs example): `{ crimes: [{ cdid, type, date, address, link, lat, lon }] }`
- Auth: query `key=…`. Docs explicitly warn **not to embed keys in client-side code**; every plan requires a **registered static IP**.
- Pricing: paid (Developer ~$199/mo as of docs check). **Ask before enabling in production.**
- Terms highlights (https://spotcrime.io/api-terms): no sharing of API keys; static IP binding; AI/LLM use of SpotCrime data prohibited without a separate written arrangement; content removal obligations on notice.
- Implementation: `spotCrimeProvider.ts` — if `EXPO_PUBLIC_SPOTCRIME_KEY` is missing, `supportsArea()` is false and the provider is skipped quietly.
- **Live calls were not verified** in this environment (no key / no static IP). Mapper tests use the documented sample response fixture only.

### Mock provider

- `mockProvider.ts` — 15–40 synthetic incidents, always `source: 'mock'`.
- Enabled when `EXPO_PUBLIC_USE_MOCK_THREATS=true`, or (default) in `__DEV__` when no real provider covers the area.

## API keys required

| Variable                          | Required for      | Notes                                                |
| --------------------------------- | ----------------- | ---------------------------------------------------- |
| `EXPO_PUBLIC_SPOTCRIME_KEY`       | SpotCrime         | Paid; static IP; **do not ship in client long-term** |
| `EXPO_PUBLIC_USE_MOCK_THREATS`    | Force mock on/off | `true` / `false`; omit for default policy            |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | Android maps (M2) | Maps SDK                                             |
| `EXPO_PUBLIC_SUPABASE_*`          | Later milestones  | Unused in M3                                         |

### TODO before release — key exposure

> **TODO:** Any `EXPO_PUBLIC_*` secret (especially SpotCrime) is visible in the app bundle. Proxy paid keys through a **Supabase Edge Function** (or similar server) with rate limiting and IP allowlisting before production. Do not build that proxy in Milestone 3.

## Freshness model

- `fresh` < 6h, `delayed` 6–24h, `stale` > 24h, `none` no coverage, `mock` mock-only.
- Provider `newestRecordAt` is used when the radius has no incidents so emptiness ≠ “source has no recent data”.
- Default lookback is **7 days**. When city lag exceeds that (Chicago ~7–8d, NYC weeks, LA bi-weekly), the incident list can be empty while freshness still reports **stale** via a 1-row newest-record probe. Milestone 4 time-window filters (7d+) will surface those lagged rows.

## Coverage limits

- Socrata providers only activate inside city bounding boxes in `socrataConfig.ts`.
- SpotCrime claims broad US coverage but is key/IP gated.
- Outside covered cities with mock disabled → `freshness: 'none'`.

## Costs to watch

- SpotCrime monthly + call quotas.
- Socrata anonymous rate limits (add app token if throttled).
- Future Google Places (Milestone 5).

## Roadmap (unchanged from product plan)

- Background alerts near high-activity areas
- Per-city provider expansion
- Offline maps
- SOS button to alert the team
- Server-side proxy for paid APIs

## Verification status (Milestone 3)

| Provider         | Docs read          | Live sample fetched     | Automated tests              |
| ---------------- | ------------------ | ----------------------- | ---------------------------- |
| Chicago Socrata  | Yes                | Yes (fixture committed) | Mapper + geo/aggregate       |
| NYC Socrata      | Yes                | Yes (fixture committed) | Mapper                       |
| LA NIBRS Socrata | Yes                | Yes (fixture committed) | Mapper                       |
| SpotCrime        | Yes (docs + terms) | **No** (no key)         | Docs-fixture mapper only     |
| Mock             | N/A                | N/A                     | Via aggregate / manual debug |
