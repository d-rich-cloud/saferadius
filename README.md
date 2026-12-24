# SafeRadius

Cross-platform mobile app (iOS and Android) that shows criminal-threat information within a user-selected radius of the user's live GPS location, plus nearest emergency services and team collaboration.

Built with Expo SDK 58 (managed / CNG), Expo Router, TypeScript (strict), and Supabase.

## Status

The current ship tip includes the map, radius, official open-data sources (Chicago, NYC, LA, Boston), emergency services, teams, invite codes, chat, optional live location sharing, and privacy controls.

Internal testing uses:

- iOS: EAS `testflight` profile, then App Store Connect / TestFlight
- Android: EAS `android-preview` profile, which produces an installable APK

See `DEVELOPMENT_NOTES.md`, `docs/RELEASE_CHECKLIST.md`, and `docs/KEYS-AND-ACCOUNTS.md` for release and key setup. Do not commit secrets.

## Prerequisites

- Node.js 20+ (22 recommended)
- A development build or internal preview build on a physical device, or an iOS Simulator / Android Emulator
- Hosted Supabase URL and anon key for preview/production builds
- For Android map tiles: `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in the EAS **preview** environment (or local gitignored `.env`)

## Setup

```bash
cp .env.example .env
npm install
```

Fill in `.env` as needed. iOS uses Apple Maps. Android needs `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` for Google tiles in a native build.

## Run

```bash
npm start
# then press i (iOS), a (Android), or scan the QR code

# or directly:
npm run ios
npm run android
npm run web
```

## Quality checks

```bash
npx tsc --noEmit
npx expo lint
npm test
```

## Builds (do not submit unless asked)

```bash
# iOS TestFlight candidate — uses EAS preview environment
eas build -p ios --profile testflight

# Android internal APK — needs the Maps SDK key in EAS preview
eas build -p android --profile android-preview
```

Submit credentials (App Store Connect API key path, key ID, issuer ID) are passed at submit time. They are not stored in git. `eas.json` submit profiles set `ascAppId` to `6850225086`.

This project does not ship `expo-updates`. EAS build profiles do not set update channels.

## Folder structure

```
app/                         # Expo Router screens
src/
  components/                # shared UI
  features/
    map/                     # map screen, radius selector
    location/                # permission gate + GPS hook
    threats/ services/ teams/ chat/ auth/
  lib/                       # env + API clients
  store/                     # Zustand stores
  theme/
  types/
  utils/radius.ts            # single source of truth for radius meters
```

## Notes

- Foreground location only (`expo-location` plugin disables background modes).
- Block length is defined as **80 m** in `src/utils/radius.ts`.
- Boston geocoded map rows often lag by weeks. The map shows an "as of" date when Boston open data is in use.
- Invite shares lead with the plain join code. `saferadius://join?code=` is included as a secondary link because Messages often will not make that scheme tappable.
