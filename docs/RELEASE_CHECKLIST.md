# SafeRadius — Internal release checklist

## Client must provide

- [ ] Apple Developer team ID + App Store Connect access
- [ ] Google Play Console access (internal testing track)
- [ ] Final iOS bundle ID and Android application id (replace `[CLIENT_BUNDLE_ID]` / env `IOS_BUNDLE_ID` / `ANDROID_PACKAGE`)
- [ ] Counsel-approved Privacy Policy and Terms (replace `[PLACEHOLDER: client legal review required]` copy)
- [ ] Privacy contact email
- [ ] Expo / EAS project (`EXPO_PUBLIC_EAS_PROJECT_ID`)
- [ ] Production + preview Supabase projects (URLs + anon keys as EAS secrets — never local)

## EAS environment variables (per profile)

| Variable                          | development       | preview         | production    |
| --------------------------------- | ----------------- | --------------- | ------------- |
| `EXPO_PUBLIC_APP_CHANNEL`         | development       | preview         | production    |
| `EXPO_PUBLIC_SUPABASE_URL`        | local/dev project | preview project | **prod only** |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`   | matching          | matching        | matching      |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | maps SDK          | maps SDK        | maps SDK      |
| `EXPO_PUBLIC_EAS_PROJECT_ID`      | yes               | yes             | yes           |
| `EXPO_PUBLIC_USE_MOCK_THREATS`    | optional          | **unset**       | **unset**     |

Production startup **throws** if Supabase URL is localhost / `:54321`.

## Build & submit

```bash
# Internal iOS (TestFlight via dedicated profile — needs ASC app id + Apple creds)
eas build -p ios --profile testflight
# eas submit -p ios --profile testflight   # only when David asks

# Internal Android APK (no Google Play account required)
# Requires EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in EAS env or the map falls back on device.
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
4. Create team / join by code; regenerate invite
5. Map: radius, markers, freshness / offline / (dev only) demo
6. Share incident + service to chat; tap card centers map
7. Live location on/off/expiry; teammate marker
8. Push opt-in (dev build); mute settings
9. 911 sheet shows “Not for emergencies”; dialer only on confirm
10. Sign-out clears team/location/push; delete account (sole owner + blocked multi-owner)
11. Confirm production build: no debug screen, no stress toggle, no mock DEMO banner

## Live verification before first internal flight

```bash
# On a Docker machine — see docs/VERIFY_LOCALLY.md
npm run test:rls:live
```
