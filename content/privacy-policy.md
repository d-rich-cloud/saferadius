# Privacy Policy

**[PLACEHOLDER: client legal review required]**

This placeholder describes what SafeRadius actually collects today, based on the shipped code. Replace with counsel-approved text before public or wide internal distribution.

## Who we are

SafeRadius is an internal field-safety app for a single client team (TestFlight / Android internal track).

## What we collect

- **Account email** — Supabase Auth sign-in (password or magic link)
- **Display name** — shown to teammates on reports, chat, and the map
- **Avatar image** — optional; stored in the Supabase `avatars` bucket under your user id
- **Team membership** — which teams you belong to and your role (owner / admin / member)
- **Chat messages** — text and shared incident/service cards you send to a team
- **Team reports** — category, severity, note, and the location where you filed the report (6-hour expiry)
- **Live location** — only if you opt in; shared with the active team while the app is open; **no history table** (one current row, deleted when you stop, expire, sign out, leave, or switch teams)
- **Push tokens** — only if you enable notifications; removed on sign-out or account deletion

## Third-party services (via server proxy where paid)

- Google Places API (New) — nearest hospitals / police / fire (server-side key)
- Dataminr, SpotCrime, Crimeometer, Citizen (when configured) — via Supabase `intel-proxy`
- OpenStreetMap Overpass — free places fallback
- City open data (Socrata) for Chicago / NYC / LA official incidents
- Expo Push Service — device notifications when enabled
- Supabase — auth, database, storage, realtime, edge functions

## What we do not do in this build

- Background location tracking
- Heat maps or neighborhood “safety scores”
- Selling personal data

## Your choices

- Live location and push are **off by default**
- You can leave teams, stop sharing location, disable push, or **Delete account** in Settings (removes personal data as described in-app)

## Contact

**[PLACEHOLDER: client legal / privacy contact]**
