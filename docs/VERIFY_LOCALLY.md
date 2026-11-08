# Verify SafeRadius locally (Dave's Mac)

Run this on a Mac with Docker (Docker Desktop or OrbStack), the Supabase CLI, Node 22+, Xcode, and Android Studio. A cloud agent VM has no Docker, so live checks belong here.

## Tools that were used on this Mac

- OrbStack (`docker context` = `orbstack`). Docker Desktop is fine if that is the context that is actually running. `docker run hello-world` must succeed before `supabase start`.
- Supabase CLI 3.x (`supabase --version`). `supabase status -o env` prints `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY`. CLI 3 also prints `PUBLISHABLE_KEY` and `SECRET_KEY`. The app and the live scripts still use the anon and service-role values.
- Node 22 or newer (`node -v`).
- Xcode, opened once so the license is accepted. An iOS simulator for a current iPhone (this machine has iPhone 18 Pro on iOS 27.2).
- Android Studio with an emulator. This machine has an AVD named `Pixel_6a`.
- `psql` is not required. The database container is `supabase_db_saferadius`; use `docker exec` when a SQL prompt is needed.
- Local mail is Mailpit, not the old Inbucket UI: `http://127.0.0.1:54324`.

`supabase/config.toml` allows the magic-link redirect `saferadius://auth/callback`. Without that entry, local Auth falls back to `http://127.0.0.1:3000` and the app never receives the session. Restart the stack after changing it (`supabase stop && supabase start`). Hosted projects need the same URL in Authentication → Redirect URLs.

## Start and reset

```bash
cd saferadius
supabase start
supabase db reset
```

`db reset` rebuilds from an empty database and applies every file in `supabase/migrations`, in order:

1. `20261107120000_team_reports_min.sql`
2. `20261107180000_m6_teams_profiles.sql`
3. `20261107190000_m7_chat_location_push.sql`
4. `20261107200000_m8_privacy_disclaimer.sql`
5. `20261107201000_m8_push_outbox_invoke_note.sql`
6. `20261108113000_live_verify_cron_location_redaction.sql`

The last migration schedules two jobs with `pg_cron`:

- `clear-expired-team-locations` every 10 seconds. It deletes expired `team_locations` rows inside Postgres. No dashboard click.
- `push-outbox-drain` every 10 seconds. It calls `push-dispatch` through `pg_net` only when Vault has `project_url` and `secret_key` and the outbox has an unprocessed row.

`db reset` wipes Vault. Put the secrets back (values stay in the local database, not in git):

```bash
eval "$(supabase status -o env)"
export SUPABASE_URL="$API_URL"
export SUPABASE_ANON_KEY="$ANON_KEY"
export SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
node scripts/configure-push-drain-vault.mjs
```

On this Mac the script stores `http://kong:8000` as `project_url`, because Postgres reaches the API through the Docker network, not through `127.0.0.1`.

Hosted projects: run the equivalent once in the SQL editor. Use the project URL and the secret key from the dashboard. Do not commit them.

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url', 'push-dispatch base url');
select vault.create_secret('<secret key>', 'secret_key', 'push-dispatch bearer');
```

## App env

Copy `.env.example` to `.env` (gitignored). For the iOS simulator, `http://127.0.0.1:54321` works. The Android emulator cannot use the host's `127.0.0.1`. Use the Mac's LAN address for both, for example `http://192.168.1.137:54321`, with `EXPO_PUBLIC_SUPABASE_ANON_KEY` set from `ANON_KEY`.

`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` is the Maps SDK key for Android map tiles. It is not the Places key. Places and Dataminr stay in Edge Function secrets.

Restart the stack after changing `supabase/functions/.env`. That file is gitignored. Local push tests set:

```bash
EXPO_PUSH_URL=http://host.docker.internal:8787/push
```

Without that line, `push-dispatch` calls `https://exp.host/--/api/v2/push/send`.

## Live tests

```bash
npm run test:rls:live
npm run test:edge:live
npm run test:realtime:live
```

`npm test` is Jest only. `test:rls:live` exits non-zero when the env is missing (no skip banner). `test:edge:live` covers `intel-proxy`, `push-dispatch` (mocked Expo, iOS-style and Android-style tokens), and `delete-account`. `test:realtime:live` uses two API clients. It is the realtime and location-cleanup check when running the iOS simulator and the Android emulator together is too heavy.

## Simulators

Development build (Expo Go does not include every native module this app uses):

```bash
npx expo run:ios --device "iPhone 18 Pro"
npx expo run:android --device Pixel_6a
```

Create a local account with **Create account** and a password. That returns a session when email confirmations are off (`enable_confirmations = false` in `supabase/config.toml`). A magic link only signs in an existing account. It does not create one: creating the user that way leaves no password, so **Create account** then says "User already registered" and password sign-in says "Invalid login credentials."

To use a magic link after the account exists, open Mailpit at `http://127.0.0.1:54324` and copy the `saferadius://auth/callback...` link. On the iOS simulator, if tapping does nothing:

```bash
xcrun simctl openurl booted "saferadius://auth/callback?..."
```

On the Android emulator:

```bash
adb shell am start -a android.intent.action.VIEW -d "saferadius://auth/callback?..."
```

Perf Monitor is the React Native dev menu (shake, or `Cmd+D` in the iOS simulator, `adb shell input keyevent 82` on Android). Turn on **Show Perf Monitor**, then Settings → **Stress: 300 map markers**, then pan and zoom. The stress toggle is hidden when the channel is production.

The Pixel 6a emulator does not publish a GPS fix on its own. After location permission is allowed, send one:

```bash
adb emu geo fix -87.63 41.88
```

That is longitude then latitude (Chicago). On the API 34 Pixel 6a image, that command can return OK while the fused provider's last location stays empty. If `dumpsys location` still shows `last location=null`, allow a mock provider and set the fix directly:

```bash
adb shell appops set 2000 android:mock_location allow
adb shell cmd location providers add-test-provider gps --requiresSatellite
adb shell cmd location providers set-test-provider-enabled gps true
adb shell cmd location providers set-test-provider-location gps --location 41.88,-87.63 --accuracy 5
```

The app reads the last known fix before waiting for a new one, so the map can leave "Waiting for location" when the emulator already has a point and does not emit another. Android map tiles need `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in the gitignored `.env`. That value is compiled into the native manifest and the JS bundle, so add it and rebuild the Android app before tiles can load. Without the key, the home screen does not mount `MapView` (that mount crashes with "API key not found") and explains that the map is unavailable. Teams, chat, and Settings stay usable. Do not put the key in source or in chat.

## What still needs a hosted project or a phone

Real-device push, a real-iPhone frame-rate check, TestFlight, and Play internal testing need an EAS development build and store accounts. Live Google Places and Dataminr need secrets on a hosted Supabase project. Steps for those are in the live-verification report, not in this local loop.
