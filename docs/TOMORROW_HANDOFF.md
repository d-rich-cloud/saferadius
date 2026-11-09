# SafeRadius — next-session handoff

Updated November 9, 2026

## Current position

- Repository: `/Users/davidrich/saferadius`.
- Branch: `cursor/saferadius-ui-fixes-529d` (tracks `origin/cursor/saferadius-ui-fixes-529d`).
- The branch was three commits ahead of GitHub before this handoff; the keyboard-layout fix was also uncommitted. The handoff and keyboard fix are being included in the GitHub update requested by David. Check `git status -sb` and `git log -3 --oneline --decorate` at pickup for the final state.
- I did not inspect or modify `.env`. Expo lint loaded the app's configured environment as part of its normal startup; no values were printed or inspected. Do not paste, request, or commit a Maps key. If Dave configures one, it belongs only in his private, gitignored `.env`.
- No production/remote Supabase, account/team creation or deletion, device clear, signing changes, or push notifications were part of this handoff.

## Completed in the latest session

- Fixed the Team chat keyboard layout: the tab bar hides while the keyboard is open, and the chat panel height is constrained so the composer and Send control stay above the keyboard.
- Added a focused unit test for the keyboard-aware panel-height calculation.
- The keyboard behavior was visually checked on the iPhone 18 Pro: composer and Send visible with the keyboard, tab bar hidden; no chat message was sent.
- Latest reported checks passed: Jest (43 suites / 137 tests), TypeScript (`npm run typecheck`), Expo lint (`npm run lint`), Prettier on the four changed source/test files, and `git diff --check`. Jest emitted a non-failing React `act()` warning in the team-chat sheet test.

## Native build state / first step next time

- The earlier `device_build` attempts reported that the iOS project and Android Gradle wrapper were missing. A later filesystem check on this machine found `ios/SafeRadius.xcodeproj/project.pbxproj` and executable `android/gradlew` present.
- Both native directories are ignored by Git (`/ios` and `/android`); they are local generated files and are not part of the GitHub update. Do not clean or regenerate them blindly: preserve existing native edits and inspect before any Expo prebuild.
- Resolve the discrepancy first, then attempt fresh debug builds from the repo using the existing native project/wrapper. If either build fails, record the exact error and continue with independent checks rather than deleting/regenerating native state.
- Devices last reported booted: iPhone 18 Pro (iOS 27.2, UDID `4BA295E5-5CAD-4A05-B5FC-BB329522C1DD`) and Pixel 6a (`emulator-5554`). Confirm current status before relying on it.
- Xcode is `/Applications/Xcode.app/Contents/Developer`; Device Hub is available. A separate `Simulator.app` is not required.

## Remaining first-user-test work

1. Fresh-build and install the latest source on iPhone 18 Pro and Pixel 6a; recheck the iPhone chat keyboard layout on that build.
2. Cold-launch the Pixel and check whether the earlier Android “Process system isn't responding” dialog recurs. Classify using app-filtered logs; it was previously assessed as a system-server issue, not a SafeRadius crash.
3. Android map tiles and valid marker/FPS testing require Dave to configure a Maps SDK key privately. Until then, keep the existing missing-key fallback and record map/FPS as blocked; do not claim a performance result.
4. Remaining controlled-test gaps: full disposable-account sign-up/delete smoke, iPhone Settings/Perf Monitor checks, 300-marker JS/UI performance on devices, and any desired two-device smoke under a confirmed local-only backend.
5. Optionally clean up the accidentally created `SafeRadius Smoke` fixture only after verifying its exact identity and that it is local/test-only. It was left pending deletion.

## Safety / operating boundaries

- Supabase tests and fixtures: local only (`127.0.0.1:54321` API / `54322` DB). Never switch to production or a remote project for smoke tests.
- Use only disposable `@example.com` / `@test.local` fixtures; do not create/delete real people or teams.
- Do not modify `.env`, paste a Maps key into chat, change the Android missing-key fallback, or change iOS signing entitlements.
- Do not send a push, clear a real device, or commit/push unless David explicitly asks. (David explicitly requested the GitHub update for this handoff.)
- Remote per-device clear is best-effort and requires the device to reconnect/open the app; it is not a guaranteed wipe of an offline or uninstalled device.

## Useful commands

```bash
cd /Users/davidrich/saferadius
git status -sb
npm run typecheck
npm run lint
npm test -- --runInBand
npm run format:check
```

For local-only live Supabase checks, confirm the API URL is exactly `http://127.0.0.1:54321` before running the documented scripts. Never print environment values while checking configuration.
