# SafeRadius — next-session handoff

Updated November 11, 2026

## Current position

- Repository: `/Users/davidrich/saferadius`.
- Branch: `cursor/saferadius-ui-fixes-529d` at `412fa43`. It matches `origin/cursor/saferadius-ui-fixes-529d` (0 ahead, 0 behind).
- Additional work is uncommitted and unstaged. Do not reset, discard, stage, commit, or push it unless David asks. Check `git status -sb` at pickup.
- Uncommitted app work: account deletion (exact `DELETE`, keyboard clearance, signed-out message), secure-store auth persistence on iOS and Android, splash wait for session restore, and development-only clearance so the warning toast does not cover the location-share options.
- Uncommitted test work: deletion and session-persistence tests, the location-share explainer test, and the local live-test harness (`scripts/live-harness.mjs` plus updates to the RLS, Realtime, and Edge scripts).
- `.env` and `supabase/functions/.env` were not read or modified. Expo lint loads the app environment and prints export names only. Do not paste, request, or commit a Maps key. A private key belongs only in the gitignored `.env`.
- This handoff does not include a production or remote Supabase change, a signing change, or a real push.

## Verified

Environment: iPhone 18 Pro simulator (iOS 27.2, UDID `4BA295E5-5CAD-4A05-B5FC-BB329522C1DD`) and Pixel 6a emulator (`emulator-5554`) only. No physical phone was tested.

Local API was `http://127.0.0.1:54321` and healthy when the live suites ran on November 11:

- RLS: 57 passed.
- Realtime and location cleanup: 10 passed, including scheduled deletion of an expired location row.
- Edge: 32 passed. Push dispatch used the local mock on port 8787.

Also verified on that local stack and the simulator/emulator:

- Auth session persists across force-stop and relaunch on iPhone and Pixel, and sign-out stays signed out. Web has no secure-store adapter, so a web session does not survive reload.
- Account deletion on the iPhone simulator: the confirmation stays `DELETE`, the confirm control stays reachable with the keyboard open, and a disposable account was deleted.
- Team chat keyboard on the iPhone 18 Pro: composer and Send stay above the keyboard, and the tab bar hides. No chat message was sent in that check.
- Location sharing writes one `team_locations` row for the signed-in user and team, and stopping sharing removes that row, on both the iPhone simulator and the Pixel emulator.
- With location permission revoked, sharing does not stay active and no row is created. On the Pixel, the “Location permission needed” gate blocks the duration buttons until permission is granted.
- On the Pixel, turning Wi-Fi and mobile data off left the existing row in place and did not change it. The sharing pill stayed on screen. After reconnect, stopping sharing removed the row. No new location was delivered while disconnected.
- The development warning banner stays below every location-share option, including “Until I turn it off” and “Not now,” on both the iPhone simulator and the Pixel emulator. Warnings were not hidden.

Checks run against this worktree on November 11, after those results: typecheck passed, lint passed, Prettier check passed, Jest passed (47 suites, 151 tests, 0 failures). The live suites were not run again in the wrap-up.

## Known limits

- The iPhone offline/reconnect case was not run. The simulator uses this Mac’s network, and cutting that network would also drop the local API.
- An earlier Pixel “isn’t responding” dialog was not reproduced in the later log window. The earlier dialogs belonged to Android system processes, not SafeRadius. Do not treat that as a fix.
- Android map tiles and marker frame rate are blocked until a Maps SDK key is configured privately. The home screen still shows the missing-key fallback. Leave that fallback unchanged.
- Terms of Use in `src/content/legalText.ts` still contain the counsel-review placeholders, including governing law, liability, and acceptance. They are visible in Settings and are not approved legal text. Do not draft or replace them here.
- Web auth persistence is not supported.

## Local test account

`persist_check_1529@example.com` is an existing local test account. Do not remove or modify it without explicit approval.

## Friend’s private test

Use the friend’s own accounts and the team they intend to use. Do not delete existing local fixtures. This is not a physical-device certification and not legal approval.

1. Both people can sign in and see their own account after a force-close and relaunch.
2. Both join the intended team.
3. Each person can start location sharing and stop it. Confirm the teammate appears, then disappears, only while the app is open.
4. Both can open team chat, type, and send. The composer stays usable with the keyboard open.
5. Tell them the Android map is unfinished until a private Maps key is configured, and that Terms of Use still show counsel-review placeholders.

## Native build state

- `ios/` and `android/` are gitignored generated projects. `ios/SafeRadius.xcodeproj/project.pbxproj` and executable `android/gradlew` were present on this Mac. Do not clean or regenerate them blindly.
- Xcode is `/Applications/Xcode.app/Contents/Developer`. A separate `Simulator.app` is not required.
- Confirm the simulator and emulator are booted before relying on them.

## Safety

- Supabase tests and fixtures: local only (`127.0.0.1:54321` API / `54322` DB). Never use a remote or production project. Do not run `supabase db reset` for this test.
- Do not read, print, or commit `.env` or `supabase/functions/.env`.
- Do not send a real push, place a call, or change signing and entitlements.
- An older local fixture named `SafeRadius Smoke` was left in place. Remove it only after confirming its exact local identity, and do not touch `persist_check_1529@example.com`.

## Useful commands

```bash
cd /Users/davidrich/saferadius
git status -sb
npm run typecheck
npm run lint
npm test -- --ci --watchman=false --forceExit
npm run format:check
```

For local live checks, confirm the API URL is exactly `http://127.0.0.1:54321` before `npm run test:rls:live`, `npm run test:edge:live`, or `npm run test:realtime:live`. Never print environment values. See `docs/VERIFY_LOCALLY.md` and `docs/RELEASE_CHECKLIST.md`.
