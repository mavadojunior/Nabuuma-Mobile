# Nabuuma Mobile

The `nabuuma-mobile` repository contains the Nabuuma mobile application. The package is configured with Expo and React Native; its package manifest does not provide a description field.

## Confirmed package stack

### Runtime dependencies
- `expo`: `~58.1.3`
- `expo-build-properties`: `~58.0.12`
- `expo-dev-client`: `~58.0.23`
- `expo-status-bar`: `~58.0.6`
- `expo-system-ui`: `~58.0.7`
- `react`: `19.3.0`
- `react-native`: `0.88.2`
- `react-native-auth0`: `^6.2.0`

### Development dependencies
- `@types/react`: `~19.3.0`
- `typescript`: `~6.0.3`

### Dependency overrides
```json
{
  "@expo/fingerprint": {
    "minimatch": "11.0.10"
  },
  "@expo/metro": {
    "metro": {
      "ws": "7.5.14"
    }
  },
  "terser": "5.51.4"
}
```

## Available npm scripts

These names and commands are taken directly from `package.json`:

```json
{
  "android": "expo run:android",
  "ios": "expo run:ios",
  "start": "expo start",
  "test:academy-client": "node scripts/test-academy-client.mjs",
  "test:android-security": "node scripts/test-android-release-security-plugin.mjs",
  "test:api-client": "node scripts/test-academy-client.mjs",
  "test:local-api-preflight": "node --test tests/local-api-preflight.test.mjs",
  "typecheck": "tsc --noEmit",
  "verify:local-api": "node scripts/verify-local-api.mjs",
  "verify:mobile-source": "npm run test:local-api-preflight && npm run typecheck && npm run test:academy-client && npx expo install --check && npm run test:android-security",
  "web": "expo start --web"
}
```

The `verify:mobile-source` script chains the local API preflight test, TypeScript typecheck, Academy client test, Expo dependency check, and Android security test. The presence of a script documents an available check; it does not by itself assert that the check has passed in the current environment.

## Git state recorded for this README

- Branch: `feat/mobile-android-ci`
- Full HEAD: `8e4c34b5d95235adbe919da1e84454c46645e03d`
- Configured upstream: `origin/pr/mobile-android-ci-sync-2`
- Comparison target: `origin/feat/mobile-android-ci` (cached local remote-tracking ref)
- Divergence: `8` commits ahead and `0` behind, using `git rev-list --left-right --count origin/feat/mobile-android-ci...HEAD`.
- Ahead commits:
  - `8e4c34b docs(mobile): trim trailing whitespace in milestone audit docs`
  - `fb499be chore(repo): ignore .artifacts directory`
  - `71681f6 docs(mobile): add README, icon guide, and December audit milestones`
  - `c0f72dc feat(mobile): add KnowledgeReader component`
  - `8ccfa42 ci(mobile): add Android debug workflow, release security, and branch rules`
  - `c2e05b9 feat(mobile): add Nabuuma adaptive/icon assets and update app identity`
  - `9738e2f feat(mobile): update Academy learner client, preflight, and tests`
  - `a56359a chore(mobile): reconcile Expo 58.1.3 deps and security overrides`

The comparison above uses the locally cached remote-tracking ref; no fetch was performed as part of this documentation update. The GitHub Actions workflows that declare `pull_request` triggers include `feat/mobile-android-ci` among their target branches. This describes CI triggers, not PR creation or automatic merging.

## GitHub Actions workflows

Workflow files present in `.github/workflows`:
- `android-debug-build.yml`
- `ios-cng-build.yml`
- `mobile-source-gate.yml`
- `react-native-dependency-experiment.yml`
- `v8_proof_build.yml`
- `v9_proof_build.yml`

The mobile source gate runs source checks. The Android debug workflow validates mobile source and builds/uploads a debug APK. The iOS CNG workflow validates source and builds an unsigned iOS Simulator app. The React Native dependency experiment is manually dispatched. The v8 and v9 proof-build workflows are also manually dispatched and concern document proof builds.

## Local repository safety

- Keep `.env.local` out of version control; `.gitignore` contains an explicit `.env.local` ignore rule.
- `.artifacts/` is ignored by `.gitignore`.
- Do not place private credentials in files or configuration intended for inclusion in a mobile application.

## Current dependency note

The manifest's `@expo/fingerprint` override currently pins `minimatch` to `11.0.10`. This README records the checked-in manifest value, not a later or proposed version.
