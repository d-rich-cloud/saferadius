# SafeRadius — Keys, accounts, and config (no secret values)

**Code tip reviewed:** Build 11 prep on top of `cursor/saferadius-post-build9-529d` @ `85b5f34`.  
**Rule:** only items the **code or checked-in config actually references**. No real secret values belong in this file or in git.  
**Not used by this codebase:** Firebase, Twilio/SMS, Sentry (roadmap only), background-location / Always keys, geofencing SDKs.

Who needs what:

- **David (builder/host):** creates accounts, pays fees, puts values in EAS secrets / hosted Supabase / local gitignored `.env`.
- **Testers (phones):** do **not** need API keys. They install the build, grant OS permissions, and create SafeRadius user accounts (email + password).

---

## 1. Accounts and paid programs (host)

| Account / service           | What it’s for                                                                     | Who         | Where to get it                                                                                          | Cost (approx.)                                                                          | Where it shows up in config                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Expo / EAS**              | Cloud builds, internal distribution, submit to stores, project id for push tokens | David       | [https://expo.dev/signup](https://expo.dev/signup) → create project matching slug `saferadius`           | Free tier often enough for a few preview builds; paid plans if you exceed build minutes | `EXPO_PUBLIC_EAS_PROJECT_ID` → `app.config.ts` `extra.eas.projectId` / `src/lib/env.ts` `easProjectId`; profiles in `eas.json`                                                                                                                                                                                                                                         |
| **Apple Developer Program** | Sign iOS builds, TestFlight, device install                                       | David       | [https://developer.apple.com/programs/](https://developer.apple.com/programs/)                           | ~US$99 / year                                                                           | EAS credentials; `eas.json` submit `ios.ascAppId` is `6850225086`; bundle id `IOS_BUNDLE_ID` or default `com.saferadius.app` in `app.config.ts`                                                                                                                                                                                                                        |
| **App Store Connect**       | TestFlight invites for the two testers                                            | David       | [https://appstoreconnect.apple.com/](https://appstoreconnect.apple.com/)                                 | Included with Apple Developer                                                           | Same `ascAppId`. Pass the App Store Connect API key (`.p8` path, key ID, issuer ID) at `eas submit` time. Do not commit those values. Tester Apple IDs invited in TestFlight                                                                                                                                                                                           |
| **Google Play Console**     | Optional later — Play internal testing track                                      | David       | [https://play.google.com/console/signup](https://play.google.com/console/signup)                         | One-time ~US$25                                                                         | **Not required** for friend APKs: use EAS profile `android-preview` (`eas.json` → APK). Submit profile still has `android.track: "internal"` for when Play exists; package `ANDROID_PACKAGE` or default `com.saferadius.app`                                                                                                                                           |
| **Google Cloud (Maps SDK)** | Android map tiles via `react-native-maps`                                         | David       | [https://console.cloud.google.com/](https://console.cloud.google.com/) → enable **Maps SDK for Android** | Free monthly credit then usage-based                                                    | **`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`** in the EAS **preview** environment / local `.env`. Restrict the key to Android package `com.saferadius.app` and the EAS signing SHA-1. Wired in `app.config.ts` `android.config.googleMaps.apiKey` and the `react-native-maps` plugin; read in `src/lib/env.ts`. iOS uses Apple Maps and does not need this key for basic tiles. |
| **Supabase**                | Auth, Postgres+RLS, Realtime, Storage (avatars), Edge Functions                   | David       | [https://supabase.com/dashboard](https://supabase.com/dashboard)                                         | Free tier usually fine for 2 testers; Pro if you need more                              | Public: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Server: project URL + service role / secret key in dashboard & Vault (never in the app bundle)                                                                                                                                                                                                    |
| **Tester email inboxes**    | Receive magic links if used; password sign-up is enough for the friend test       | Each tester | Their own email                                                                                          | Free                                                                                    | Supabase Auth users — not env vars                                                                                                                                                                                                                                                                                                                                     |

---

## 2. App / EAS public environment variables

Set in the matching **EAS environment** (`preview` for `preview`, `android-preview`, and `testflight` builds), or in **gitignored** `.env` for local. Names match `.env.example` and `src/lib/env.ts` unless noted.

| Variable                          | Purpose                                       | Who sets                        | Required for 2-phone live test?                          | Notes                                                                                                                                                                  |
| --------------------------------- | --------------------------------------------- | ------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`        | Supabase API base URL                         | David                           | **Yes** (hosted URL, not localhost)                      | Startup check in preview/production (`src/lib/appEnv.ts`)                                                                                                              |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`   | Public anon key (RLS still enforced)          | David                           | **Yes**                                                  | Safe to embed in the client; never confuse with service role                                                                                                           |
| `EXPO_PUBLIC_EAS_PROJECT_ID`      | Expo project UUID for push token registration | David                           | **Strongly yes** if testing push / modern Android tokens | `src/features/push/api.ts` passes `projectId` into `getExpoPushTokenAsync`                                                                                             |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | Native Maps SDK                               | David                           | **Yes if any Android phone** must show the map           | Put this in the EAS **preview** environment before the next Android build. Restrict to package `com.saferadius.app` + signing SHA-1. iOS can use Apple Maps without it |
| `EXPO_PUBLIC_APP_CHANNEL`         | `development` / `preview` / `production`      | Set by `eas.json` profile `env` | Yes (automatic per profile)                              | Gates mocks, debug, stress UI (`src/lib/appEnv.ts`)                                                                                                                    |
| `EXPO_PUBLIC_USE_MOCK_THREATS`    | Force client mock threat provider             | David                           | **No** — leave unset on preview                          | Blocked in production-like channels anyway                                                                                                                             |
| `EXPO_PUBLIC_USE_INTEL_MOCKS`     | Client hint when proxy mocks are on           | David                           | **No** for real live test                                | Real mocks are Edge `USE_INTEL_MOCKS`                                                                                                                                  |
| `IOS_BUNDLE_ID`                   | Override iOS bundle id at build               | David                           | Optional (default `com.saferadius.app`)                  | `app.config.ts`                                                                                                                                                        |
| `ANDROID_PACKAGE`                 | Override Android application id               | David                           | Optional (default `com.saferadius.app`)                  | `app.config.ts`                                                                                                                                                        |

**Stale example only:** `.env.example` still lists `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY`, but **`src/lib/env.ts` does not read it**. Places uses Edge secret `GOOGLE_PLACES_API_KEY` instead. Do not put a Places key in `EXPO_PUBLIC_*`.

---

## 3. Supabase — injected into Edge Functions (do not put in the app)

These are read inside Deno functions. On hosted Supabase, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEYS` are normally **auto-provided** to Edge Functions. David should **not** paste the service role into the mobile app or git.

| Name                                                  | Purpose                                                   | Who                | Where used                                                      |
| ----------------------------------------------------- | --------------------------------------------------------- | ------------------ | --------------------------------------------------------------- |
| `SUPABASE_URL`                                        | Function → database/Auth                                  | Platform / David   | `intel-proxy`, `push-dispatch`, `delete-account`                |
| `SUPABASE_ANON_KEY`                                   | JWT validation paths                                      | Platform / David   | `intel-proxy`, `delete-account`                                 |
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEYS` | Privileged server operations (delete account, push drain) | Platform / David   | `delete-account`, `push-dispatch`                               |
| `EXPO_ACCESS_TOKEN`                                   | Optional Expo push higher rate limits                     | David              | `push-dispatch` (optional)                                      |
| `EXPO_PUSH_URL`                                       | Override Expo push endpoint (local mock harness)          | David (local only) | `push-dispatch`; default `https://exp.host/--/api/v2/push/send` |

### Vault secrets (hosted SQL once)

Used by cron/`pg_net` to invoke `push-dispatch` (see `docs/VERIFY_LOCALLY.md`):

| Vault name    | Purpose                  | Who   |
| ------------- | ------------------------ | ----- |
| `project_url` | Base URL for Edge invoke | David |
| `secret_key`  | Bearer for invoke        | David |

---

## 4. Supabase Edge secrets for `intel-proxy` (optional vendors)

Set via Supabase Dashboard → Edge Functions → secrets (or CLI). **None** are required for a minimal team live test (open data + team reports + OSM fallback).

| Secret                                                       | Purpose                                      | Who   | Cost                               | Required?                                   |
| ------------------------------------------------------------ | -------------------------------------------- | ----- | ---------------------------------- | ------------------------------------------- |
| `GOOGLE_PLACES_API_KEY`                                      | Places Nearby (New) via proxy                | David | Google Cloud usage                 | Optional (OSM fallback exists)              |
| `USE_INTEL_MOCKS`                                            | `true` to serve mock intel/places from proxy | David | Free                               | Local/dev only; avoid on friend preview     |
| `DATAMINR_CLIENT_ID` / `DATAMINR_CLIENT_SECRET`              | Dataminr OAuth                               | David | Vendor contract                    | Optional — see **`docs/DATAMINR_SETUP.md`** |
| `DATAMINR_PRODUCT`                                           | `pulse` or `first_alert`                     | David | —                                  | Optional (default pulse)                    |
| `DATAMINR_LIST_IDS`                                          | Pulse list IDs                               | David | —                                  | Optional for Pulse                          |
| `DATAMINR_FIRST_ALERT_ALERTS_URL`                            | First Alert alerts URL                       | David | —                                  | If product=`first_alert`                    |
| `DATAMINR_FIRST_ALERT_FIELD_MAP`                             | Optional JSON field map                      | David | —                                  | Optional                                    |
| `CITIZEN_API_KEY` / `CITIZEN_BASE_URL` / `CITIZEN_FIELD_MAP` | Citizen Enterprise                           | David | Vendor / dormant until credentials | Optional                                    |
| `CRIMEOMETER_API_KEY`                                        | Crimeometer                                  | David | Vendor / caps                      | Optional                                    |
| `SPOTCRIME_API_KEY`                                          | SpotCrime                                    | David | Vendor                             | Optional                                    |

Socrata city feeds used by the client threat layer do **not** require a David-held API key in the current open-data path (rate limits / lag still apply).

---

## 5. Local-only / CI script env (not for tester phones)

Used by live scripts on a Docker machine (`scripts/rls-scenarios.mjs`, `edge-live.mjs`, `realtime-location-live.mjs`, `configure-push-drain-vault.mjs`, etc.):

| Variable                    | Purpose                                           |
| --------------------------- | ------------------------------------------------- |
| `SUPABASE_URL`              | Local API e.g. `http://127.0.0.1:54321`           |
| `SUPABASE_ANON_KEY`         | From `supabase status`                            |
| `SUPABASE_SERVICE_ROLE_KEY` | From `supabase status` — **never** ship to phones |
| `RLS_REQUIRE_LIVE`          | Force fail if env missing                         |

Testers never set these.

---

## 6. Auth redirects and app scheme (config, not a “key”)

| Setting               | Value / place                                                                                                                                               | Who                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| App scheme            | `saferadius` in `app.config.ts` (+ Android `intentFilters`)                                                                                                 | Already in code                          |
| Auth redirect         | `saferadius://auth/callback` in Supabase Auth → Redirect URLs (and `supabase/config.toml` for local)                                                        | **David** on hosted project              |
| Team invite deep link | Share message leads with the plain invite code. `saferadius://join?code=INVITECODE` is secondary because Messages often will not make that scheme tappable. | Already in code; manual join still works |
| Email confirmations   | Hosted project policy; local config may disable confirmations for password sign-up                                                                          | David                                    |

Magic link does **not** create accounts in this app’s intended flow; testers should **Create account** with a password first.

**Tester invite path:** owner shares a message that starts with the invite code and join steps → invitee opens SafeRadius → Settings → Teams → Join with invite code. If the deep link opens, it still pre-fills the code.

---

## 7. OS permissions (testers grant; not API keys)

| Permission            | Why                                      | Configured in                                           |
| --------------------- | ---------------------------------------- | ------------------------------------------------------- |
| Location while in use | Map radius, reports, optional live share | `app.config.ts` / `expo-location` — **foreground only** |
| Photo library         | Avatar                                   | `expo-image-picker`                                     |
| Notifications         | Chat / urgent report pushes              | `expo-notifications`, Android `POST_NOTIFICATIONS`      |

---

## 8. What each tester needs on their phone

| Item                                                   | Needed?                      |
| ------------------------------------------------------ | ---------------------------- |
| TestFlight or Android install link from David          | Yes                          |
| Their own email + password for SafeRadius              | Yes                          |
| Apple ID / Google account for store install            | Yes (platform)               |
| Any Maps / Supabase / Expo secret typed into the phone | **No**                       |
| VPN to David’s laptop Docker                           | **No** (use hosted Supabase) |

---

## 9. Quick “minimum host checklist” for the friend test

1. Supabase project + migrations + three Edge Functions + Auth redirect `saferadius://auth/callback`.
2. Expo/EAS project + `EXPO_PUBLIC_EAS_PROJECT_ID`.
3. EAS **preview** environment: Supabase URL + anon key, plus a Maps SDK for Android key if any tester is on Android.
4. Apple Developer (for iOS) and/or EAS `android-preview` APK link (Play Console optional later).
5. `eas.json` submit profiles already set `ascAppId` `6850225086`. Pass App Store Connect API credentials only when submitting.
6. Preview builds installed by both testers.

Optional later: Places/Dataminr Edge secrets (see `docs/DATAMINR_SETUP.md`), Play Console, counsel legal text.
