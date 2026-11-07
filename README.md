# SafeRadius

Cross-platform mobile app (iOS & Android) that shows the most current criminal-threat information available within a user-selected radius of the user's live GPS location, plus nearest emergency services and team collaboration features.

**Working title.** Built with Expo (managed), Expo Router, TypeScript (strict), and Supabase (later milestones).

## Status

Milestones **1–3B** are implemented (setup, location/radius, threat providers, intel proxy, Dataminr/Citizen/Crimeometer/team reports). Full map UI (M4), services (M5), and full teams/chat (M6–7) are not built yet.

See `DEVELOPMENT_NOTES.md` for proxy secrets, Dataminr setup, and source legend.

## Prerequisites

- Node.js 20+ (22 recommended)
- Expo Go app on a physical device, **or** an iOS Simulator / Android Emulator
- For Android maps in a production/dev build: a Google Maps API key in `.env`

## Setup

```bash
cd saferadius
cp .env.example .env
npm install
```

Fill in `.env` as needed. Milestone 1–2 run without API keys; the map uses Apple Maps on iOS and Google Maps on Android (Android needs `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` for Google tiles outside Expo Go defaults).

## Run

```bash
npm start
# then press i (iOS), a (Android), or scan the QR code with Expo Go

# or directly:
npm run ios
npm run android
npm run web
```

## Quality checks

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
```

### Threat debug screen (Milestone 3)

1. `npm start` → open on a device/simulator
2. Allow location (or simulate coordinates — see city points below)
3. Settings → **Open threat debug screen** (dev only)
4. Confirm freshness, provider statuses, and incident list

Simulated coordinates:

| City                    | Lat     | Lng       |
| ----------------------- | ------- | --------- |
| Chicago (City Hall)     | 41.8781 | -87.6298  |
| NYC (Times Square)      | 40.7580 | -73.9855  |
| Los Angeles (City Hall) | 34.0522 | -118.2437 |

Set `EXPO_PUBLIC_USE_MOCK_THREATS=true` to force mock data anywhere.

**Note:** The default lookback is 7 days. Chicago/NYC/LA open-data often lag longer than that, so the list may be empty while freshness shows `stale`. For verification of real rows, temporarily call with a longer window (debug shows provider `newestRecordAt`) or force mock.

## Milestone 2 manual test checklist

1. Fresh install → explanation screen appears **before** the system location prompt.
2. Tap **Continue** → system permission dialog appears.
3. Grant permission → map shows user location and a teal radius circle.
4. Switch radius segments: **1 block / 3 blocks / 5 blocks / 1 mile** → circle resizes; status strip updates meters.
5. Kill and reopen the app → last selected radius is restored.
6. Deny permission / disable Location Services → helpful message + **Open Settings** works.
7. Walk ~25 m (or simulate location change) → position updates without rapid battery-heavy polling.

## Folder structure

```
app/                         # Expo Router screens
src/
  components/                # shared UI
  features/
    map/                     # map screen, radius selector
    location/                # permission gate + GPS hook
    threats/ services/ teams/ chat/ auth/  # later milestones
  lib/                       # env + future API clients
  store/                     # Zustand (persisted radius)
  theme/
  types/
  utils/radius.ts            # single source of truth for radius meters
```

## Notes

- Foreground location only in v1 (`expo-location` plugin disables background modes).
- Block length is defined as **80 m** in `src/utils/radius.ts` (typical US city block); may become a user setting later.
- Expo SDK 58 also ships first-party `expo-maps`. This project follows the product stack and uses `react-native-maps` for Circle overlays and broader Expo Go familiarity.
