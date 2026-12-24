# SafeRadius — Live test punch list (two outside phones)

**Audience:** David hosting a private live test for a friend and that friend’s coworker.  
**Code tip reviewed:** `cursor/saferadius-ui-fixes-529d` @ `1b5989e` (latest SafeRadius branch; there is **no `main`** — GitHub default is still `cursor/saferadius-m1-m2-529d`).  
**Stack:** Expo SDK 58 (managed / CNG), Expo Router, TypeScript, Supabase (Auth, Postgres+RLS, Realtime, Storage, Edge Functions), EAS Build/Submit profiles in `eas.json`.  
**Scope of this doc:** what must be true before those two people can install SafeRadius on **their own phones** and run a shared team session. Docs only — no code fixes in the commit that adds this file.

Legend: **Status** = Done / Partial / Not done. **Size** = S / M / L. **Owner** = David (accounts, money, store, hosted backend) or Agent (code/docs/build commands once David provides access).

---

## Snapshot: where the product actually stands

| Area | Status on tip |
| --- | --- |
| Map + radius + location permission (foreground only) | **Done** in code (`src/features/map`, `expo-location`; no background location keys in `app.config.ts`) |
| Threat layer (Socrata cities + optional intel proxy) | **Done** in code; paid intel optional |
| Emergency places (Google Places via Edge, OSM fallback) | **Done** in code; Places key optional |
| Teams, invite codes, roles, chat, live location, push pipeline | **Done** in code (M6–M7+); invite deep link `saferadius://join?code=` + post-disclaimer onboarding on post–Build 9 branch |
| Shared team asset (`teams.asset_user_id` / `set_team_asset`) | **Done** in code + migration `20261108170000_team_asset.sql` |
| Local “Clear app data” / ZEROIZE + owner/admin device revoke | **Done** in code + migrations `20261108190000_device_lock.sql`, `…_role_check.sql` |
| Disclaimer gate + delete-account Edge Function | **Done** in code |
| EAS profiles (`development` / `preview` / `production`) | **Done** in `eas.json` (env wiring still David’s) |
| Local Mac live suites (RLS / Edge / Realtime) | **Partial** — documented as passed on David’s Mac against **local** Supabase (`docs/TOMORROW_HANDOFF.md`); **not** a physical-phone or hosted-backend certification |
| Hosted Supabase for outsider phones | **Not done** (phones cannot use `127.0.0.1:54321`) |
| Installable builds on outsider iOS/Android | **Not done** (no evidence of TestFlight / Play / EAS internal links in repo) |
| Android map tiles without Maps SDK key | **Blocked** until key + rebuild (`src/features/map/nativeMapAvailability.ts`) |
| Counsel-approved Privacy / Terms | **Not done** (placeholders still in `content/*.md` and `src/content/legalText.ts`) |
| Firebase / Twilio / SMS / Sentry / background geofencing | **Absent** from code — not required for this test |

---

## Ordered punch list (blockers first)

### 1. Lock the ship tip — no `main` yet

| | |
| --- | --- |
| **Status** | Not done |
| **Size** | S |
| **Owner** | David (decision); Agent can open a follow-up PR later |
| **What’s missing** | GitHub has no `main`. Default branch is the old M1–M2 tip. The live-test-capable tip is **`cursor/saferadius-ui-fixes-529d` @ `1b5989e`**, which already contains live-verify, form-routes/settings fixes, team asset, device lock, keyboard/composer work, and “private test readiness.” |
| **Where** | Remote branches under `cursor/saferadius-*`; compare from `ffb59ea` (m8–m9) → `1b5989e` |
| **Do this first** | Treat `cursor/saferadius-ui-fixes-529d` as the build source for the friend test (or merge it to a new `main` when ready). Do not build from M1–M2. |

### 2. Hosted Supabase project the phones can reach

| | |
| --- | --- |
| **Status** | Not done (local-only verification exists) |
| **Size** | M |
| **Owner** | **David** |
| **What’s missing** | A shared cloud Supabase project (URL + anon key) that is not localhost. Outsider phones cannot talk to OrbStack/Docker on David’s Mac without a tunnel (not recommended for this test). |
| **Where** | App reads `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (`src/lib/env.ts`, `src/lib/supabase.ts`). Migrations under `supabase/migrations/` (nine files through device-lock). Edge Functions: `intel-proxy`, `push-dispatch`, `delete-account`. |
| **David must** | Create a project at [https://supabase.com/dashboard](https://supabase.com/dashboard); apply migrations (`supabase db push` or SQL in order); deploy the three functions; set Auth → Redirect URLs to include `saferadius://auth/callback`; configure email auth (password sign-up works for the friend test; magic link only signs in **existing** accounts — see sign-in copy in `app/(tabs)/settings/sign-in.tsx`). |
| **Also configure** | Vault secrets `project_url` + `secret_key` so `pg_cron` / `pg_net` can drain `push_outbox` (see `docs/VERIFY_LOCALLY.md`). Without this, chat/location push may sit in the outbox until something invokes `push-dispatch`. |
| **Done already** | Migrations and Edge Function source exist in the tip; local `db reset` path is documented. |

### 3. Apple / Google / Expo accounts for distribution

| | |
| --- | --- |
| **Status** | Not done (placeholders in `eas.json` / checklist) |
| **Size** | L (mostly calendar + fees, not code) |
| **Owner** | **David** |
| **What’s missing** | Ability to put a **development or preview binary** on two physical phones. Expo Go is **not** the documented path: `docs/VERIFY_LOCALLY.md` says to use a development build because not every native module is in Expo Go (`expo-secure-store`, notifications project id, maps, etc.). |
| **Recommended path for a 2-person friend test** | |
| **iOS** | Apple Developer Program → EAS `preview` (or `development`) build → **TestFlight** internal / external testing, **or** EAS internal distribution if devices are registered. `eas.json` submit profiles set `ascAppId` to `6850225086`. Pass App Store Connect API credentials at submit time. |
| **Android** | EAS **`android-preview`** profile → downloadable **APK** (no Play account). Optional later: Play Console internal track (`eas.json` submit `android.track: "internal"`). |
| **Both** | Expo account + EAS project; set `EXPO_PUBLIC_EAS_PROJECT_ID` (required for reliable Expo push tokens on modern Android — `src/features/push/api.ts`, `src/lib/env.ts`). |
| **Fees (approx.)** | Apple Developer ~US$99/year; Google Play one-time ~US$25; Expo/EAS free tier often enough for a couple of preview builds (check current Expo pricing); Supabase free tier usually enough for two testers. |
| **Done already** | `eas.json` profiles (`development` internal + dev client, `preview` internal + autoIncrement, `production`); `app.config.ts` scheme `saferadius`, default bundle/package `com.saferadius.app`. |

### 4. Wire EAS / build-time public env (preview channel)

| | |
| --- | --- |
| **Status** | Not done |
| **Size** | S–M |
| **Owner** | **David** (values); Agent can list exact `eas secret` / dashboard steps later |
| **What’s missing** | Preview/production builds **throw** at startup if Supabase URL/anon are missing (`src/lib/appEnv.ts` `assertRequiredPublicEnv`). Production also rejects localhost URLs. |
| **Must set for preview builds** | `EXPO_PUBLIC_APP_CHANNEL=preview` (already in `eas.json` profile env), `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_EAS_PROJECT_ID`, and for **Android map tiles** `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`. Leave `EXPO_PUBLIC_USE_MOCK_THREATS` **unset** on preview so testers are not stuck in demo mode. |
| **Where** | EAS project environment / secrets; also baked via `app.config.ts` (`extra.eas.projectId`, Maps keys under ios/android `config`). |
| **Done already** | Channel gating for mock threats / debug / stress toggle in production-like channels. |

### 5. Google Maps SDK key (Android map usable)

| | |
| --- | --- |
| **Status** | Partial — code has a clear missing-key fallback; key not in repo (correct) |
| **Size** | S |
| **Owner** | **David** |
| **What’s missing** | Without `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, Android builds show the no-map fallback copy (`src/features/map/nativeMapAvailability.ts`). iOS uses Apple Maps and does not need this key for basic tiles. Teams/chat/settings still work without it. |
| **For the friend test** | If either tester is on Android, create a Maps SDK key (Google Cloud) restricted to the Android package, put it in EAS env, **rebuild**. |
| **Not the same as** | Edge secret `GOOGLE_PLACES_API_KEY` (Places Nearby via `intel-proxy`). |

### 6. Build and install binaries on both phones

| | |
| --- | --- |
| **Status** | Not done |
| **Size** | M |
| **Owner** | **David** runs EAS (Agent can coach commands) |
| **Commands (from `docs/RELEASE_CHECKLIST.md`)** | `eas build -p ios --profile preview` then `eas submit -p ios --profile preview` (TestFlight), and/or `eas build -p android --profile preview` then internal install link or `eas submit -p android --profile preview`. |
| **Testers need** | TestFlight invite or Android install link; each creates **their own** SafeRadius account (password sign-up). Do not share David’s local fixtures. |
| **Done already** | Profile definitions; splash/icon assets exist under `assets/images/`. |

### 7. Push notifications end-to-end on real devices (optional but valuable)

| | |
| --- | --- |
| **Status** | Partial — pipeline in code; device path unverified for outsiders |
| **Size** | M |
| **Owner** | David (Apple/Google push credentials via EAS credentials + Vault); Agent for debugging |
| **What’s missing** | Physical-device push was not certified in `docs/TOMORROW_HANDOFF.md` (“Do not send a real push” on the local Mac pass). Needs: EAS project id, notification permission on device, `push_tokens` rows, `push-dispatch` + outbox drain on **hosted** Supabase. |
| **Where** | `src/features/push/api.ts`, Edge `push-dispatch`, migrations for `push_outbox` / tokens, Settings → Notifications. |
| **Live-test minimum** | Team chat + live location can be validated **without** push if both keep the app open. Mark push as stretch for the first friend session. |

### 8. Permissions on-device (no David “key”, but must be granted)

| | |
| --- | --- |
| **Status** | Done in config; testers must accept prompts |
| **Size** | S |
| **Owner** | Each tester |
| **Configured** | Foreground location only (`NSLocationWhenInUse…`, Android fine/coarse); photos for avatars; `POST_NOTIFICATIONS` on Android. **No** background location. |
| **Where** | `app.config.ts` plugins: `expo-location`, `expo-image-picker`, `expo-notifications`. |

### 9. Legal / disclaimer honesty for friends

| | |
| --- | --- |
| **Status** | Partial |
| **Size** | S for warning; L for real legal text |
| **Owner** | David (counsel); Agent must not invent legal copy |
| **What’s missing** | Privacy Policy and Terms still say `[PLACEHOLDER: client legal review required]` (`content/privacy-policy.md`, `content/terms.md`, `src/content/legalText.ts`). First-run **disclaimer** with “I understand” **is** implemented (`src/constants/disclaimer.ts`, `DisclaimerGate`). |
| **For this friend test** | Tell testers the legal screens are placeholders; the blocking disclaimer still applies. Do not treat this as App Store submission readiness. |

### 10. Paid intel providers (Dataminr / Citizen / Crimeometer / SpotCrime / Places)

| | |
| --- | --- |
| **Status** | Optional — **not blockers** for a team live test |
| **Size** | M–L each (vendor accounts) |
| **Owner** | David |
| **Minimum map usefulness without them** | Open-data Socrata providers (city-dependent lag) + **team reports** + OSM places fallback via proxy. |
| **Where** | Edge secrets only (see `docs/KEYS-AND-ACCOUNTS.md`). |

### 11. README / docs drift (non-blocking for install)

| | |
| --- | --- |
| **Status** | Not done |
| **Size** | S |
| **Owner** | Agent (later code/docs PR) |
| **What’s missing** | Root `README.md` still says M4–M7 are not built (stale). `docs/VERIFY_LOCALLY.md` migration list stops before team-asset / device-lock files that exist on this tip. |
| **Impact on friend test** | Confusion only — do not use README as the ship checklist; use this punch list + `docs/RELEASE_CHECKLIST.md`. |

### 12. Physical two-phone certification

| | |
| --- | --- |
| **Status** | Not done |
| **Size** | M |
| **Owner** | Friend + coworker (script below); David observes |
| **What’s missing** | Handoff verified simulators/emulators + local API only. No outsider-phone pass recorded in-repo. |

---

## How the app gets onto their phones (summary)

1. David hosts **cloud Supabase** + deploys functions/migrations (item 2).  
2. David creates **EAS preview** builds with public env pointing at that project (items 3–5).  
3. **iOS:** TestFlight (or registered-device internal build). **Android:** EAS install link or Play internal track.  
4. Testers install, accept location (and notifications if testing push), create accounts with password, join one team.  
5. **Do not** expect Expo Go QR from `npm start` against David’s laptop for this outsider test.

---

## Short live-test script (two testers, A and B)

**Prep (David):** one invite code from a team A creates; preview builds installed; disclaimer version current.

| Step | A does | B does | Expect |
| --- | --- | --- | --- |
| 1 | Fresh launch → read disclaimer → **I understand** | Same | Cannot use app until accepted; Settings still shows “Not for emergencies — call 911” |
| 2 | Settings → create account (email + password) → set display name | Same with **different** email | Both stay signed in after force-quit / relaunch (secure store) |
| 3 | Teams → **Create team** → Share / Copy link | Open invite link or Join with code (onboarding may prompt after disclaimer) | Both see same team as active |
| 4 | Open map; allow location; set radius | Same | Map/radius (iOS always; Android only if Maps key was baked in) |
| 5 | Start **live location** sharing | Confirm A’s marker (initial + color) appears; then A stops | Marker appears then disappears; no location history table for testers to browse |
| 6 | Swap: B shares, A watches | — | Same behavior |
| 7 | Team chat: send a short text | Receive / reply (app open) | Messages appear; composer usable above keyboard |
| 8 | Optional: share a team report / incident card into chat | Tap card | Map centers / card opens per existing behavior |
| 9 | Owner/admin: set **team asset** on the other person | See asset mark (flag bar, not bullseye) | Both devices show the same designated asset after refresh/realtime |
| 10 | Optional stretch: enable notifications | Trigger a chat while backgrounded | Push arrives **only if** item 7 is fully wired; otherwise note failure without failing the whole test |
| 11 | Do **not** call 911 for real; open 911 sheet only | — | Sheet shows non-emergency warning; confirm opens dialer only if they choose |

**Pass bar for “friend live test”:** steps 1–9 on two physical phones against hosted Supabase. Push and Android maps are call-outs if skipped.

---

## Already done (do not rebuild)

- App feature set for teams, chat, foreground live location, shared asset, local clear-data, device revoke, disclaimer, delete-account function source, EAS profile skeletons, local verification scripts (`npm run test:rls:live`, `test:edge:live`, `test:realtime:live`).  
- Unit/integration Jest suite on tip (handoff: 151 tests as of Nov 11, 2026 — re-run before ship).  
- Privacy stance: no background location; no Firebase/Twilio in tree.

---

## Explicitly out of scope for this friend flight

- App Store / Play **production** listing and counsel-final legal.  
- Remote guaranteed wipe / night-vision / Zello PTT (roadmap or deferred in `DEVELOPMENT_NOTES.md`).  
- Applying migrations to production from a cloud agent (David’s machine / intentional hosted project only).
