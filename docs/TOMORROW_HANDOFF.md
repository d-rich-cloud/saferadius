# SafeRadius — pickup notes for Monday, November 9, 2026

## Where things are

- App repository: `/Users/davidrich/saferadius` (not the Desktop `xcode` folder; that folder contains Xcode and its downloads).
- Local branch: `cursor/saferadius-ui-fixes-529d`.
- Latest project commit: `c7923ad` (`feat: add per-device access revocation and clear requests`), on top of `eeeb173`.
- At wrap-up, the tracked/untracked Git working tree was clean and the branch was two commits ahead of `origin/cursor/saferadius-ui-fixes-529d`. Nothing was pushed.
- iOS build artifact exists at `/tmp/saferadius-ios-derived/Build/Products/Debug-iphonesimulator/SafeRadius.app`.
- Android debug APK exists at `/Users/davidrich/saferadius/android/app/build/outputs/apk/debug/app-debug.apk`.
- No build was run during wrap-up; artifact presence was checked only.

## Simulator and device state

- The iPhone 18 Pro on iOS 27.2 is booted (UDID `4BA295E5-5CAD-4A05-B5FC-BB329522C1DD`).
- Xcode selected by `xcode-select` is `/Applications/Xcode.app/Contents/Developer`.
- The downloaded Xcode 27.2 copy is `/Users/davidrich/Desktop/xcode/Xcode.app`; it contains `Contents/Applications/DeviceHub.app` and has no `Contents/Developer/Applications/Simulator.app`.
- For this Xcode version, use **Device Hub** to view and interact with the simulator; do not keep looking for a separately bundled `Simulator.app` in this copy.
- Accessibility was enabled for Cursor earlier. Device Hub interaction was not freshly exercised at wrap-up.

## App status and test gaps

- Earlier, iOS and Android debug builds were reported successful. iOS opened to the map screen; Android showed its UI behind a system/launcher dialog. The Android dialog was not confirmed to be an app crash.
- The remote per-device revoke-and-clear feature and shared team-asset/local-clear work are in the two local commits. Earlier reported checks: TypeScript, Expo lint, Prettier, Jest (43 suites / 136 tests), Expo Doctor (20/20), and local iOS/Android debug builds. Those checks were not rerun tonight.
- No authenticated two-device smoke test, local-clear interaction test, iPhone Settings/Perf Monitor/300-marker measurement, or Android 300-marker FPS measurement has been completed.
- Android map tiles / marker performance still need a valid Maps SDK key. Do not request or add a key in chat or change `.env`; Dave may configure it privately if desired.
- Earlier live Supabase verification passed against local Supabase, but the later rerun refused because the shell could not confirm the exact local API URL. Never apply migrations or run live tests against remote/production Supabase.

## Tomorrow's order

1. Open Device Hub, select the already-booted iPhone 18 Pro, and verify that its screen is visible and interactive.
2. On iPhone, exercise Settings and the remote-device list/revoke UI, then verify app launch/foreground behavior and local clear using only disposable test accounts/devices. Do not perform zeroization on a real device.
3. Run the two-device revoke smoke test against an explicitly confirmed non-production backend: revoke only one registered phone; confirm that phone's still-valid session is denied immediately; reconnect/open it and confirm SafeRadius-local data is cleared and the request acknowledged; confirm the second phone remains usable and account/team/membership/chat data remains intact.
4. Cold-boot the Android emulator and assess the earlier system/launcher dialog. If it is clear, capture the 300-marker FPS; without the Maps key, record the map limitation instead of claiming a valid measurement.
5. Continue the Settings-screen, keyboard, and smoke-list checks from `docs/RELEASE_CHECKLIST.md`. Keep the work local; do not push without Dave's explicit approval.

## Safety and boundaries

- Do not edit `.env`, add/request a Maps key, change the Android missing-key fallback, or touch production data.
- Do not create or delete real users/teams. Remove only uniquely identifiable disposable local fixtures created for tests.
- Remote clearing is not guaranteed for an offline, powered-off, force-quit, uninstalled, or permanently disconnected phone. Push is best effort and does not itself execute a wipe.
- No project source changes, database changes, device clear, or push were performed during wrap-up.
