# SafeRadius — Internal release checklist

## Client must provide

- [ ] Apple Developer team ID + App Store Connect access
- [ ] App Store Connect API credentials at submit time only (`.p8` path, key ID, issuer ID). Do not commit these.
- [ ] Google Maps SDK for Android key, restricted to package `com.saferadius.app` and the EAS signing SHA-1
- [ ] Final iOS bundle ID and Android application id (defaults are `com.saferadius.app`; override with `IOS_BUNDLE_ID` / `ANDROID_PACKAGE` if needed)
- [ ] Counsel-approved Privacy Policy and Terms (replace `[PLACEHOLDER: client legal review required]` copy)
- [ ] Privacy contact email
- [ ] Expo / EAS project (`EXPO_PUBLIC_EAS_PROJECT_ID`)
- [ ] Preview Supabase project URL + anon key in the EAS **preview** environment
- [ ] Production Supabase project URL + anon key in the EAS **production** environment when that track is used
- [ ] Google Play Console access only if submitting to the Play internal track later

## EAS environment variables (per profile)

Build profiles set `environment` explicitly:

| Build profile     | EAS environment |
| ----------------- | --------------- |
| `development`     | `development`   |
| `preview`         | `preview`       |
| `android-preview` | `preview`       |
| `testflight`      | `preview`       |
| `production`      | `production`    |

| Variable                          | development       | preview         | production    |
| --------------------------------- | ----------------- | --------------- | ------------- |
| `EXPO_PUBLIC_APP_CHANNEL`         | development       | preview         | production    |
| `EXPO_PUBLIC_SUPABASE_URL`        | local/dev project | preview project | **prod only** |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`   | matching          | matching        | matching      |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | maps SDK          | maps SDK        | maps SDK      |
| `EXPO_PUBLIC_EAS_PROJECT_ID`      | yes               | yes             | yes           |
| `EXPO_PUBLIC_USE_MOCK_THREATS`    | optional          | **unset**       | **unset**     |

`app.config.ts` reads `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` into `android.config.googleMaps.apiKey` and the `react-native-maps` plugin (`androidGoogleMapsApiKey`). Without that key, the Android APK shows a friendly map-unavailable screen.

Production startup **throws** if Supabase URL is localhost / `:54321`.

This app does not install `expo-updates`. Build profiles do not set Expo Update channels.

## Build & submit

```bash
# Internal iOS TestFlight candidate. Uses EAS preview environment variables.
eas build -p ios --profile testflight
# eas submit -p ios --profile testflight
# ascAppId is 6850225086. Pass App Store Connect API credentials at submit time.

# Internal Android APK (no Google Play account required)
# Requires EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in the EAS preview environment.
eas build -p android --profile android-preview
# Install: download the .apk from the EAS build page (or eas build:run -p android)

# Optional later — Play internal track (needs Play Console ~US$25)
# eas build -p android --profile preview
# eas submit -p android --profile preview
```

## App Store Connect privacy questionnaire (draft from code)

| Data type           | Collected?                                      | Linked to user? | Used for tracking? |
| ------------------- | ----------------------------------------------- | --------------- | ------------------ |
| Email               | Yes (Auth)                                      | Yes             | No                 |
| Name                | Yes (display name)                              | Yes             | No                 |
| Photos              | Yes (avatar, optional)                          | Yes             | No                 |
| Location            | Yes (foreground; reports + optional live share) | Yes             | No                 |
| Product interaction | Chat / reports                                  | Yes             | No                 |
| Identifiers         | Push tokens (opt-in)                            | Yes             | No                 |

Purpose: app functionality for an internal team. No third-party advertising.

## Play Data safety (draft)

- Data collected: email, name, photos, location (approx / precise while in use), app activity (messages/reports), device IDs (push)
- Data shared with: infrastructure processors (Supabase, Google Places via server, Expo Push, configured intel vendors via server proxy)
- Security: data encrypted in transit; users can request deletion via in-app Delete account
- Location: not collected in background in this build

## Pre-release smoke (two accounts, two devices)

1. First launch → disclaimer → I understand; version bump re-prompts
2. Sign-in (password + magic link on device)
3. Display name gate; avatar upload
4. Create team / join by code; share invite (message leads with the plain code)
5. Map: radius, markers, freshness / offline / (dev only) demo. Android map needs the Maps SDK key in the build.
6. Share incident + service to chat; tap card centers map
7. Live location on/off/expiry; teammate marker
8. Push opt-in (dev build); mute settings
9. 911 sheet shows “Not for emergencies”; dialer only on confirm
10. Sign-out clears team/location/push; delete account (sole owner + blocked multi-owner)
11. Confirm production build: no debug screen, no stress toggle, no mock DEMO banner
12. In Boston, confirm the map shows an "as of" date for geocoded open data

## Live verification before first internal flight

```bash
# On a Docker machine — see docs/VERIFY_LOCALLY.md
npm run test:rls:live
```
