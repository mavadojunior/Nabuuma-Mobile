# Android release security gate

The Expo config plugin at plugins/with-android-release-security.js owns the Android security settings so they survive Continuous Native Generation (CNG) and expo prebuild.

## Manifest policy

- Main manifest: android:allowBackup=false.
- Main manifest: android:usesCleartextTraffic=false.
- Debug-only manifest: cleartext traffic is enabled for Metro/dev-client workflows. It is not added to the release source set.

## Release signing

Release builds must use a dedicated upload keystore. The Android debug keystore is never accepted for release.

Provide these values to the Gradle process through protected CI/EAS environment variables or Gradle project properties. Do not commit them, put them in EXPO_PUBLIC_*, or print them in build logs:

- MYAPP_UPLOAD_STORE_FILE — path to the keystore file available to the build worker.
- MYAPP_UPLOAD_STORE_PASSWORD
- MYAPP_UPLOAD_KEY_ALIAS
- MYAPP_UPLOAD_KEY_PASSWORD

The assembleRelease and bundleRelease tasks depend on verifyReleaseSigning. The task fails if any signing input is missing, the keystore file does not exist, or the configured file resolves to android/app/debug.keystore.

## Required public application configuration

Release builds also require:

- EXPO_PUBLIC_AUTH0_DOMAIN
- EXPO_PUBLIC_AUTH0_AUDIENCE
- EXPO_PUBLIC_AUTH0_CLIENT_ID
- EXPO_PUBLIC_NABUUMA_API_BASE_URL

The Academy API base URL must be an HTTPS origin only (no credentials, path, query, or fragment). The endpoint is intentionally not hard-coded; supply the verified production API origin through the production EAS environment before building.

These values are public client configuration, not secrets. Never put client secrets, signing passwords, or private keys in EXPO_PUBLIC_*.

## Validation

Run:

    npm run test:android-security
    npm run verify:mobile-source

The plugin test checks the generated manifest policy, debug-only cleartext override, release signing selection, and release build gates. A real Android release build and inspection of its merged manifest/signature are still required before distribution.
