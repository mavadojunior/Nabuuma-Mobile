# Nabuuma Mobile — Technical Audit

**Audit date:** 2026-12-13  
**Repository:** `mavadojunior/Nabuuma-Mobile`  
**Local branch:** `feat/mobile-android-ci`  
**Local base:** `d6713c65d30355e7797de31d1a03ce679185d454`  
**GitHub branch head observed:** `ed51ca7171df2ddaf5558bc69debee6db7b6c501`  
**Branch divergence:** local checkout is 13 commits behind the fetched GitHub branch.  
**Execution environment:** Android / ARM64 Termux, Node 24.17.0, npm 12.2.3.

## Executive result

The local mobile source gate passes after a bounded dependency and correctness update. Android and iOS Continuous Native Generation (CNG) both complete successfully in a disposable audit copy. This is not a signed release or a fresh native Android/iOS binary build.

Existing local edits and untracked assets/documents were preserved. No reset, clean, stash, merge, commit, push, tag, EAS action, production configuration, or deployment was performed.

## Changes applied

1. Updated Expo SDK-compatible packages to the SDK 58 versions reported by Expo:
   - `expo`: `~58.1.3`
   - `expo-dev-client`: `~58.0.23`
   - `expo-status-bar`: `~58.0.6`
   - `react-native`: `0.88.2`
   - Expo added the `expo-status-bar` config plugin. Existing dependency overrides were retained.
2. Updated the local API preflight to require `EXPO_PUBLIC_AUTH0_CLIENT_ID`, matching the app's actual startup requirement. Added a missing-variable regression case.
3. Corrected the Academy API URL validator to accept IPv6 loopback (`http://[::1]`) consistently with the local preflight policy. Added a regression assertion.
4. Changed the authentication error UI to avoid displaying raw Auth0/provider error messages to end users.
5. Reset all learner/course/certificate view state after successful logout to prevent stale state carrying into a later account session.
6. Added the Android debug build workflow to pull-request events so native Android build validation can run before merge.

## Validation evidence

| Check | Result |
|---|---|
| `npm ls --depth=0` | PASS; direct dependency tree consistent |
| npm install security audit | PASS; 0 reported vulnerabilities |
| `npm run verify:mobile-source` | PASS |
| Local API preflight unit tests | PASS; 10 tests, 0 failures |
| TypeScript | PASS |
| Academy client regression suite | PASS; 59 assertions |
| Android release-security plugin tests | PASS; 12 assertions |
| Expo dependency compatibility | PASS; dependencies up to date |
| Expo Doctor | PASS; 20/20 checks |
| `npm run verify:local-api` | PASS; local env mode 0600, ignored by Git, configuration checks pass, liveness/readiness HTTP 200 |
| Android CNG in disposable copy | PASS; generated security assertions 12/12; minSdk 26 |
| iOS CNG in disposable copy | PASS; Auth0 callback scheme `nabuuma`; project and Podfile generated |
| `git diff --check` | PASS |

The npm install warning about `browser-tabs-lock` was inspected: its blocked postinstall only prints an informational banner; it does not generate required runtime artifacts. No install-script approval was granted.

## Findings requiring separate work

### HIGH — Academy progress cannot be restored when a learner reopens a course

The mobile app resets `completedLessonIds` when opening a course. The backend exposes a PUT route to update one lesson's progress, but the inspected Academy HTTP routes do not expose a GET/list-progress route. The backend repository has an internal `getLessonProgress` repository method, but it is not exposed to the mobile client.

Impact: a learner who returns to an active course cannot see previously completed lessons and must mark them complete again. Repeated completion updates can also create duplicate progress audit events. Do not fabricate client-side progress. Add an authenticated, enrolment-scoped progress-read endpoint in the backend, test its tenant/learner isolation, then consume it in the mobile client before changing the completion UI.

### HIGH — Local branch is stale relative to GitHub

The fetched GitHub branch is 13 commits ahead and includes dependency updates plus publication-related files/workflows. The working tree already contains valuable uncommitted changes. Automatic merge/rebase was intentionally avoided to prevent overwriting or entangling those changes. Reconcile the current working tree against `ed51ca7` in a dedicated integration step.

### MEDIUM — Book manuscript is a purposeful knowledge source; release lifecycles must remain separate

The book manuscript is an intentional educational source for the Nabuuma Academy and mobile learning experience. It should remain part of the Nabuuma education ecosystem; a repository split is not a prerequisite and should not be performed merely because the book and app have different release schedules.

The publishing lifecycle and platform-content lifecycle must remain independently gated. The V9 canonical candidate SHA-256 is `c45c8b09576abd394ed3b90c3c04ce0325106672943b0613fd206234ac3d7ea2`. Its source manifest still records P3 proof validation as open and P4 rights/publication permission as not established, with the publication release hold active. Therefore V9 is registered as a potential knowledge source, but manuscript-derived content must not be extracted for user-facing distribution until documented platform-use permission is approved.

The backend knowledge-base architecture and source registration are documented in `Nabuuma-Hospitality-platform-/docs/architecture/KNOWLEDGE-BASE-CONTENT-PIPELINE.md` and `content/knowledge-base/sources/timeless-edition-v9.source.json`. The source registration contains metadata only; no manuscript text has been ingested.

### MEDIUM — Fresh native binary builds remain pending

This audit verified clean Android and iOS CNG generation only. It did not run a fresh Gradle APK build or Xcode simulator build against the updated dependency set. The existing workflows should run on the next authorised PR/push. Production signing, production API configuration, and production learner journey remain separate release gates.

## Protected boundaries

- No secrets or local environment values were printed or added to Git.
- The existing `.env.local` remained mode 0600 and Git-ignored.
- The backend repository's pre-existing modified and untracked work was preserved. Only the following additive knowledge-base architecture files were created: `docs/architecture/KNOWLEDGE-BASE-CONTENT-PIPELINE.md`, `content/knowledge-base/README.md`, and `content/knowledge-base/sources/timeless-edition-v9.source.json`.
- The mobile audit document was updated to reflect the approved product direction. Existing uncommitted mobile assets and application changes were preserved.
- No manuscript, publication-ready output, database data, runtime configuration, Git history or remote branch was modified.
- No commit, push, merge, tag, EAS action, deployment or publication was performed.

## Recommended next engineering sequence

1. Obtain and record documented permission for platform extraction, adaptation, storage, search and learner access. Keep V9 ingestion blocked until this is approved.
2. Define and implement the backend knowledge-unit schema, provenance records, editorial lifecycle and immutable content snapshot importer.
3. Add authenticated, tenant-scoped knowledge catalogue/search/detail APIs and security tests.
4. Add mobile knowledge discovery and reader experiences against the approved API contract.
5. Separately implement and security-test the Academy lesson-progress read endpoint and mobile progress hydration.
6. Reconcile the mobile branch's 13-commit upstream gap without discarding local work, then run Android and iOS native CI builds.
7. Keep production signing, production API cutover and content publication blocked until their respective release evidence is approved.
