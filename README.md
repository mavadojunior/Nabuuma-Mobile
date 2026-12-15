# Nabuuma Mobile

The Nabuuma Hospitality Academy mobile learner application. The app provides an authenticated mobile entry point to published Academy courses, structured lessons, enrolment, learner progress actions and certificates.

Repository: [mavadojunior/Nabuuma-Mobile](https://github.com/mavadojunior/Nabuuma-Mobile)

## Current status

This repository contains an Expo / React Native application targeting Android and iOS. The current implementation includes:

- Auth0-based sign-in and sign-out using the `nabuuma://` callback scheme.
- Authenticated requests to the Nabuuma Academy API using the access token supplied by the Auth0 SDK.
- Published-course discovery.
- Course enrolment and published lesson retrieval.
- Structured lesson rendering for headings, paragraphs, ordered/unordered lists and note, key-point and caution callouts.
- Lesson-completion requests and course-completion/certificate flows.
- Certificate listing.
- Android debug-build automation through GitHub Actions.

The learner progress screen currently tracks completed lesson IDs in application state during the active session. The API client sends progress updates, but reopening a course does not yet hydrate previously saved lesson progress into the screen. Do not interpret the current UI state as a complete offline or cross-session progress-sync implementation.

The Android workflow creates a **debug APK** for CI verification. It is not a production release workflow. EAS development, preview and production profiles are defined in `eas.json`; account/project configuration and release authorization are separate prerequisites.

## Knowledge Reader

The authenticated learner home includes **Open Knowledge**. Knowledge Reader V1 resolves the organisation's current published snapshot, browses its units, opens structured learning content, and searches within that current snapshot. It displays source edition, source hash and section-anchor provenance with each opened unit.

The mobile client uses these authenticated endpoints:

- GET /api/v1/knowledge/current
- GET /api/v1/knowledge/search?q=...

Knowledge publication, rights approval, technical/editorial review and snapshot activation remain backend-controlled. The mobile application has no import, review, rights-approval or publication mutation capability. Learner responses omit internal rights and reviewer records.

## Technology

- Expo SDK 58
- React Native 0.88
- TypeScript
- Auth0 React Native SDK
- Expo Application Services (EAS) build profiles
- Fastify Academy API integration

The Android minimum SDK is intentionally set to API 26 (Android 8.0). Do not lower or bypass this requirement without a reviewed compatibility decision.

## Requirements

- Node.js 22 or a version supported by the installed Expo SDK and project lockfile.
- npm.
- Android Studio / Android SDK and a compatible JDK for local Android native builds.
- An Auth0 Native Application configured with the Nabuuma callback scheme.
- Access to a deployed Nabuuma Academy API for authenticated course operations.

For iOS native builds, use macOS with the supported Xcode toolchain. Expo Go is not a substitute for a development build when testing the Auth0 native integration.

## Configuration

Create an untracked local environment file:

```sh
cp .env.example .env.local
```

Set the following values in `.env.local`:

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_AUTH0_DOMAIN` | Auth0 tenant domain |
| `EXPO_PUBLIC_AUTH0_AUDIENCE` | API audience requested during authentication |
| `EXPO_PUBLIC_AUTH0_CLIENT_ID` | Auth0 Native Application client ID |
| `EXPO_PUBLIC_NABUUMA_API_BASE_URL` | Absolute origin of the Academy API |

Use the Auth0 application and API values issued for the environment being tested. The callback scheme is `nabuuma`; the configured Auth0 application must allow the corresponding Android/iOS callback and logout URLs.

**Security:** every `EXPO_PUBLIC_*` value is bundled into the client application and is visible to app users. These variables may contain public client configuration only. Never place database passwords, Auth0 client secrets, management tokens, signing keys, service-role keys or other private credentials in the mobile app or its environment variables.

The API base URL must use HTTPS outside local development. HTTP is accepted only for loopback development addresses. The client rejects URLs containing credentials, a path, query string or fragment.

## Install and run

```sh
npm ci
npm run start
```

Run on a locally configured Android device/emulator:

```sh
npm run android
```

Run on iOS (macOS and Xcode required):

```sh
npm run ios
```

The Auth0 integration requires a native development build. Generate native projects when needed with Expo prebuild; generated `android/` and `ios/` directories are intentionally excluded from version control.

## Validation

Run the checks before opening a pull request:

```sh
npm run test:local-api-preflight
npm run typecheck
npm run test:academy-client
npm run test:android-security
npx expo install --check
npm run verify:local-api
```

The consolidated source validation command is:

```sh
npm run verify:mobile-source
```

For a broader environment check, run:

```sh
npx expo-doctor@latest
```

## Android CI

The workflow is [Android Debug Build](.github/workflows/android-debug-build.yml). It runs for pull requests and pushes targeting `main`, `master` or `feat/mobile-android-ci`, and can also be started manually.

The workflow:

1. Checks out the source.
2. Sets up Node.js 22 and Java 21.
3. Validates required public Auth0 configuration.
4. Validates the configured API origin when present.
5. Installs dependencies with `npm ci`.
6. Runs `npm run verify:mobile-source`.
7. Generates the Android project with Expo prebuild.
8. Verifies Android release-security configuration.
9. Assembles a debug APK.
10. Uploads the APK as a seven-day workflow artifact.

Configure these GitHub **Actions repository variables** for the intended CI environment:

- `EXPO_PUBLIC_AUTH0_DOMAIN`
- `EXPO_PUBLIC_AUTH0_AUDIENCE`
- `EXPO_PUBLIC_AUTH0_CLIENT_ID`
- `EXPO_PUBLIC_NABUUMA_API_BASE_URL` (optional for auth/UI smoke builds; required for Academy API operations)

Do not configure secrets as `EXPO_PUBLIC_*` values. The workflow uses repository variables because the values are public client configuration.

## EAS profiles and release handoff

The EAS profiles are:

- `development`: internal Android APK with a development client.
- `preview`: internal Android APK.
- `production`: production environment and automatic version increment.

See [RELEASE-HANDOFF.md](RELEASE-HANDOFF.md) for the required EAS environment variables and authorised build commands. A profile definition does not mean an EAS project is linked, credentials are available, or a production build has been authorised.

## Repository branch protection

The active GitHub ruleset **Protect mobile integration branches** protects feat/mobile-android-ci, main and master. It requires pull requests, linear history and resolved review threads, and blocks branch deletion and force pushes. It currently requires zero formal approvals because the repository has one visible contributor; this does not replace human review as a project practice.

The ruleset intentionally has no required status-check name yet. See [docs/BRANCH-RULESET.md](docs/BRANCH-RULESET.md) for the exact scope, ruleset ID and CI-gating rationale.

## Project layout

```text
.
├── .github/workflows/       # Android debug CI
├── assets/                  # App and adaptive icon assets
├── docs/                    # Technical, identity and release documentation
├── plugins/                 # Expo config plugins
├── scripts/                 # Validation and security checks
├── src/api/                 # Typed Academy API client and payload validation
├── tests/                   # Client and configuration tests
├── App.tsx                  # Authenticated learner application
├── app.json                 # Expo application and native plugin configuration
├── eas.json                 # EAS build profiles
└── RELEASE-HANDOFF.md       # EAS configuration and release handoff
```

## Architecture boundaries

- Authentication is performed by Auth0; the mobile app does not issue or validate its own identity tokens.
- Academy requests use the typed API client and send the Auth0 access token as a Bearer token.
- Tenant authorization, course publication, enrolment rules, progress persistence and certificate issuance belong to the backend.
- The mobile client must not contain database credentials, service-role shortcuts or privileged publication logic.
- Structured lesson content is rendered from the supported Academy content-block contract. Do not add arbitrary HTML execution or dynamic script rendering.
- Book publication and mobile application release are separate workflows. Manuscript-derived learning content must only be delivered through the backend's approved rights, review and publication controls.

## License

This repository is distributed under the [MIT License](LICENSE).
