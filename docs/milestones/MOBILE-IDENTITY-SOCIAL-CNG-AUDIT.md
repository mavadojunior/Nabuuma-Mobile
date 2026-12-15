# Mobile Identity, Social Connections and CNG Audit

**Audit date:** 2026-12-02  
**Repository:** `mavadojunior/Nabuuma-Mobile`  
**Branch:** `feat/mobile-android-ci`  
**Audited commit:** `60814f6d4b8cc1933eab184b83310b2bec45299b`  
**Scope:** Expo native generation, Auth0 mobile authentication, social identity-provider selection, LinkedIn integration boundaries, backend identity-resolution readiness.

## 1. Executive result

The mobile application already has a working Auth0 SDK integration at source level and a successful Android debug CI build. Expo Continuous Native Generation (CNG) is in use for Android: the app configuration and config plugins generate the native project during CI. This is a build and authentication/UI smoke-test milestone, not a production learner release.

LinkedIn is not implemented in the mobile source as a distinct feature. The current app delegates sign-in choices to the Auth0 Universal Login experience. Enabling a LinkedIn connection for the Auth0 application could add a sign-in option, but it would not implement professional-profile linking, certificate publishing, or direct LinkedIn posting.

No Auth0 tenant connection was enabled or modified during this audit. No LinkedIn developer application was created or changed. No secrets were read or printed. No production configuration, database, deployment, commit, or push was performed.

## 2. Evidence and status

| Control | Status | Evidence |
|---|---|---|
| Mobile worktree baseline | VERIFIED | Clean at audit start; branch and commit recorded above |
| Auth0 React Native SDK | VERIFIED | `react-native-auth0` dependency; `Auth0Provider`, `useAuth0`, `authorize`, `getCredentials`, and `clearSession` in `App.tsx` |
| OIDC request scopes | VERIFIED | Mobile authorization requests `openid profile email` |
| API access-token use | SOURCE VERIFIED | `getCredentials()` supplies the bearer access token to `AcademyApiClient` |
| Native redirect scheme | SOURCE VERIFIED | Expo scheme `nabuuma`; Auth0 config plugin and generated Android redirect activity present |
| Android minimum SDK | VERIFIED | `expo-build-properties` plugin config generates `android.minSdkVersion=26` in Gradle properties |
| CNG Android generation | CI VERIFIED | Workflow executes `npx expo prebuild --platform android --no-install` |
| Mobile typecheck | PASS | Included in `npm run verify:mobile-source`, command exit 0 |
| Academy client regression test | PASS | 57 assertions, 0 skipped |
| Expo dependency compatibility check | PASS | `expo install --check`: dependencies up to date |
| Android debug build | CI PASS | Run `46662472942`, job `142695455329`, conclusion success |
| Android artifact metadata | VERIFIED | Artifact `nabuuma-android-debug-smoke-test`, 69,521,210 bytes, not expired at audit time |
| APK local download and checksum | VERIFIED | Downloaded `app-debug.apk` (176,283,500 bytes); SHA-256 `dcdf28ab6d18f6458850e2c1f732f5edd12277be359e8c7b91dd53c48680eda8` |
| iOS CNG/build | NOT VERIFIED | No iOS build or simulator validation in this audit |
| LinkedIn Auth0 connection | NOT VERIFIED | Dashboard listing supplied by user does not prove a connection is configured or enabled for the Nabuuma application |
| LinkedIn direct API publishing | NOT IMPLEMENTED | No LinkedIn API client, token vault, or publishing workflow found in mobile source |
| Production Academy API endpoint | BLOCKED | `.env.local` has no `EXPO_PUBLIC_NABUUMA_API_BASE_URL`; CI workflow treats the API endpoint as optional and labels absent endpoint as auth/UI smoke-only |
| Production learner journey | BLOCKED | No verified production HTTPS API URL, production database, or live Auth0 cutover evidence |

## 3. Mobile authentication architecture observed

`App.tsx` wraps the application in `Auth0Provider`. The login handler requests an API audience and `openid profile email`, using the `nabuuma` custom scheme. The API client obtains an access token from the Auth0 credentials manager and sends it as a bearer token. The ID token is used by the SDK to establish the authenticated user profile; it must not be sent to the Academy API as an API bearer token.

The application does not currently pass a LinkedIn-specific `connection` parameter. Consequently, provider choices are controlled by the Auth0 Universal Login configuration and the connections enabled for the relevant Auth0 application.

## 4. Identity and data-selection policy

Nabuuma must not use a social provider's email address as its permanent learner key. The stable external subject (`sub`) must be scoped to the Auth0 issuer/tenant and mapped to Nabuuma's internal user through the backend's external-identity resolver.

Recommended claim handling:

- `sub`: required external identity key; map through the existing provider-qualified identity resolver.
- `email`: optional contact attribute; use only when verified and required by a defined workflow.
- `name`, `given_name`, `family_name`, `picture`: optional display/profile attributes; do not use for authorisation.
- Organisation and application role: authoritative in Nabuuma's membership database, not copied from LinkedIn profile data.
- Employer, job history, connections, profile network, and other unrelated profile data: do not collect for sign-in or certificate verification.

The backend source contains an Auth0-specific request authenticator and provider-qualified external identity resolver. The resolver obtains internal user, organisation, and role information from PostgreSQL. This is the correct authority boundary in principle. The current backend worktree contains extensive uncommitted security changes and must be preserved; no files in that worktree were changed by this audit.

## 5. Social-provider selection

Do not enable every provider in the Auth0 catalogue. Select providers against learner demand and support cost.

| Provider | Proposed use | Decision |
|---|---|---|
| Existing Auth0 database/primary login | Stable baseline account access | RETAIN; verify tenant settings separately |
| Google | Broad consumer/mobile sign-in | CANDIDATE; enable only after app-level testing |
| Apple | iOS sign-in parity and platform expectations | CANDIDATE; requires iOS-specific configuration and testing |
| LinkedIn | Optional professional sign-in for learners who prefer it | OPTIONAL; not a prerequisite for the learner platform |
| Microsoft | Organisation-managed or institutional identity | DEFER until an organisation SSO requirement exists |
| GitHub, Slack, Discord, Spotify, gaming and other catalogue providers | No established Nabuuma learner requirement | DO NOT ENABLE by default |

The Auth0 dashboard catalogue is a list of available integrations, not evidence of tenant configuration. For each selected connection, record provider strategy/version, application enablement, requested scopes, callback configuration, credential ownership, test result, and rollback procedure.

## 6. LinkedIn integration boundaries

Treat the following as three separate product capabilities:

1. **Sign in with LinkedIn:** Auth0 social connection using LinkedIn's OpenID Connect sign-in product. This authenticates the member and returns limited identity claims. It does not verify a real-world professional identity and does not publish posts.
2. **Connect LinkedIn to an existing Nabuuma account:** a separate account-linking workflow. Require the learner to be signed into the existing Nabuuma account and to re-authenticate/consent to the secondary identity. Never merge accounts automatically because email strings match.
3. **Share a Nabuuma achievement:** first release should use a verified certificate URL and the operating system's native share sheet. The learner reviews the content and chooses the destination. This avoids holding LinkedIn publishing tokens in the first release.

Direct LinkedIn publishing is a later, separate integration. LinkedIn documents `w_member_social` under the Share on LinkedIn product; this permission is distinct from OIDC `openid`, `profile`, and `email`. If direct publishing is later approved, use a backend-mediated authorisation flow, store refresh/access credentials only in a protected server-side secret store, request minimum scopes, support revocation, and obtain explicit learner consent for each publish action. Never place provider client secrets or member access tokens in `EXPO_PUBLIC_*` variables or the mobile bundle.

For the Auth0 LinkedIn connection, confirm the current connection strategy/version and LinkedIn Developer application product requirements before configuration. Auth0's current support guidance identifies the OIDC product as required for its LinkedIn Social Connection strategy v3. Use the callback URL shown by the actual Auth0 connection settings; do not guess or copy a callback from another tenant.

## 7. Backend readiness and test limitation

The inspected backend source supports `SUPABASE` and `AUTH0` provider selection. The configuration defaults to `SUPABASE`; prior milestone documentation records the live Auth0 cutover as not executed. The Auth0 post-login Action currently emits the namespaced roles claim. PostgreSQL remains the authority for organisation membership and effective application role through external identity resolution.

A focused backend Auth0 test command was attempted against the existing security worktree. Vitest failed during startup because the installed `rolldown` package could not load its optional `@rolldown/binding-wasm32-wasi` native binding. This is an environment/dependency-installation blocker, not a test assertion failure. No dependency reinstall, lockfile deletion, database connection, migration, or source modification was attempted to work around it.

The backend worktree was already dirty at audit start (45 modified tracked files and multiple untracked files). Preserve all existing changes. Do not reset, clean, stash, overwrite, commit, or push this worktree as part of the LinkedIn workstream.

## 8. CNG engineering standard

- Treat `app.json` and versioned config plugins as the source of truth for native configuration.
- Keep Auth0 redirect scheme, Android minimum SDK, permissions, and future native integrations declarative and testable.
- Do not rely on hand-edits inside generated `android/` or `ios/` directories when using CNG.
- Run clean Prebuild only in a disposable/clean CI workspace or after verifying there are no valuable generated-native edits.
- Validate Android and iOS generation independently; Android CI success does not establish iOS correctness.
- Keep native build output separate from source-validation results and from production-release acceptance.

## 9. Acceptance gates for the next milestones

### Milestone A — Auth0 connection configuration (no code change until tenant facts are known)

- Inspect Auth0 application connection settings and LinkedIn connection strategy/version.
- Confirm LinkedIn Developer app and OIDC product enablement.
- Confirm exact Auth0 callback URL and allowed callback/logout/web-origin settings.
- Enable the connection only for the intended Nabuuma application.
- Test successful sign-in, cancellation, denied consent, unverified email, duplicate email, and unknown external subject.

### Milestone B — backend identity and account-linking security

- Run backend authentication tests in a supported environment with the correct optional dependencies.
- Verify issuer, audience, signature, expiry, and nonce/state protections in the applicable flows.
- Verify unknown subject, ambiguous membership, inactive membership, wrong organisation, and wrong role fail closed.
- Design user-initiated account linking with proof of control of both accounts; no email-only auto-linking.
- Do not enable account linking until the complete test matrix and rollback are documented.

### Milestone C — certificate sharing

- Confirm certificate issuance and public verification are production-ready.
- Build a privacy-minimised share payload and canonical verification URL.
- Use native share sheet first; do not require LinkedIn API credentials.
- Test revoked, invalid, expired, and valid certificate links.

### Milestone D — direct LinkedIn publishing (optional)

- Confirm LinkedIn product access and permissions for the developer application.
- Implement backend token exchange, protected token storage, revocation, consent records, and audit events.
- Add idempotency and failure/retry handling for publish operations.
- Require an explicit learner action before every post.

### Release gate

A successful Android debug build is not a production release. Production acceptance requires a verified public HTTPS API, production database and migration authority, live Auth0 configuration and external-identity mappings, end-to-end learner tests, platform build/signing, privacy review, and release approval.

## 10. References

- Expo CNG: https://docs.expo.dev/workflow/continuous-native-generation/
- Expo config plugins: https://docs.expo.dev/config-plugins/introduction/
- Auth0 LinkedIn integration: https://marketplace.auth0.com/integrations/linkedin-social-connection
- Auth0 account linking: https://auth0.com/docs/manage-users/user-accounts/user-account-linking/link-user-accounts
- LinkedIn OpenID Connect: https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2
- LinkedIn API access and permissions: https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access


## 11. CNG implementation follow-up — 2026-12-04

**Repository branch:** `feat/mobile-android-ci`  
**Source commit at verification:** `60814f6d4b8cc1933eab184b83310b2bec45299b`  
**Execution environment:** Android/ARM64 Termux; disposable temporary copy for native generation  
**Evidence log:** `~/.config/nabuuma/cng-verification-20261203T200523Z/run.log`

### 11.1 Local verification results

| Control | Status | Evidence |
|---|---|---|
| `npm run verify:mobile-source` | PASS | Exit 0; TypeScript check, Academy client suite, and Expo dependency check completed |
| Academy learner-client regression suite | PASS | `ACADEMY_LEARNER_JOURNEY=PASS assertions=59 skipped=0` |
| Expo dependency compatibility | PASS | `Dependencies are up to date` |
| Expo Doctor | PASS | Initial run identified unsupported `expo.android.minSdkVersion`; field removed and SDK 58 `expo-build-properties` retained as the sole min-SDK source; final run: `20/20 checks passed` |
| Clean Android Prebuild | PASS | `expo prebuild --platform android --no-install --clean`, exit 0 |
| Clean iOS Prebuild | PASS | `expo prebuild --platform ios --no-install --clean`, exit 0 |
| Android Auth0 callback scheme | PASS | Generated `android/app/src/main/AndroidManifest.xml` contains `nabuuma` |
| iOS Auth0 callback scheme | PASS | Parsed `CFBundleURLTypes` / `CFBundleURLSchemes` from generated `ios/Nabuuma/Info.plist`; exact `nabuuma` entry present |
| Generated Android project structure | PASS | `android/gradlew` and `android/app/build.gradle` present in disposable output |
| Generated iOS project structure | PASS | `ios/Nabuuma.xcodeproj/project.pbxproj`, `ios/Nabuuma/Info.plist`, `ios/Podfile`, and shared `Nabuuma.xcscheme` present in disposable output |
| Android minimum SDK generation | PASS | `android/gradle.properties` contains `android.minSdkVersion=26` after removing the invalid top-level app-config field |
| Android native compile in this run | NOT VERIFIED | No Android Gradle build was run in this local CNG verification |
| iOS native compile in this run | NOT VERIFIED | Termux has no Xcode or CocoaPods toolchain; GitHub-hosted Xcode job added for this gate |
| GitHub iOS workflow execution | NOT VERIFIED | Workflow has not been pushed or dispatched |

Both platform projects were generated in a disposable copy. The existing `android/` and `ios/` working-tree paths were excluded from the copy operation and were not modified by Prebuild.

### 11.2 CI implementation

- Added `.github/workflows/ios-cng-build.yml` using the generally available `xcode-27` GitHub-hosted runner. It requires the same public Auth0 repository variables as the Android workflow, installs npm dependencies, runs the mobile source gate, performs clean iOS Prebuild, validates the generated Auth0 URL scheme, installs CocoaPods dependencies, verifies the generated Xcode workspace/scheme, builds an unsigned iOS Simulator app, and uploads the simulator artifact.
- Updated `.github/workflows/android-debug-build.yml` to use `expo prebuild --platform android --no-install --clean`. GitHub Actions uses a fresh checkout, so clean generation is appropriate and tests the declarative CNG source of truth.
- The repository is public; GitHub documents standard hosted runners as free and unlimited for public repositories. The iOS job uses the generally available `xcode-27` runner and does not require EAS or Apple signing credentials.
- The iOS artifact is an unsigned simulator build for CI validation. It is not an App Store archive, signed release, or production distribution artifact.

### 11.3 Acceptance state and constraints

**Local CNG generation, Expo Doctor, and source gate: PASS.**  
**Native platform build pipeline: IMPLEMENTED; CI execution pending.**  
**iOS native build: NOT VERIFIED until the new workflow completes successfully.**  
**Production release: OUT OF SCOPE and NOT APPROVED.**

The repository already contained user changes in `App.tsx`, `package.json`, `package-lock.json`, `scripts/test-academy-client.mjs`, and `src/api/academy-client.ts`, plus untracked documentation. Those changes were preserved. The only additional app-config correction was removal of the schema-invalid `expo.android.minSdkVersion`; `expo-build-properties` continues to generate Android min SDK 26, confirmed in the generated Gradle properties. No package or lockfile changes were made by this correction. No commit, push, tag, EAS action, production configuration, or credential operation was performed.

### 11.4 References

- Expo CNG and Prebuild: https://docs.expo.dev/workflow/continuous-native-generation/
- Expo SDK 58 release notes: https://expo.dev/changelog/sdk-58
- GitHub-hosted Xcode 27 runner availability: https://blog.github.com/changelog/2026-10-15-xcode-27-runner-image-generally-available/

## 12. Native CNG CI acceptance — 2026-12-04

This section supersedes the pending native-build statuses in §11.3. It records the completed GitHub Actions runs for source commit `be1f16f07f8de9b32de51a9cc861846220701be7` on `feat/mobile-android-ci`.

### 12.1 Final workflow results

| Gate | Workflow run | Result | Evidence |
|---|---:|---|---|
| Mobile Source Gate | `47196202851` | PASS | All source-gate jobs completed successfully |
| Android Debug Build | `47196202783` | PASS | Clean Android Prebuild, `./gradlew --no-daemon assembleDebug`, and artifact upload all succeeded; Gradle reported `BUILD SUCCESSFUL` |
| iOS CNG Build | `47196202681` | PASS | Clean iOS Prebuild, Auth0 callback validation, CocoaPods install, Xcode workspace/scheme validation, unsigned iOS Simulator build, and artifact upload all succeeded |

Run URLs:

- https://github.com/mavadojunior/Nabuuma-Mobile/actions/runs/47196202851
- https://github.com/mavadojunior/Nabuuma-Mobile/actions/runs/47196202783
- https://github.com/mavadojunior/Nabuuma-Mobile/actions/runs/47196202681

### 12.2 Produced artifacts

| Artifact | Artifact ID | Size | SHA-256 (ZIP) | Retention |
|---|---:|---:|---|---|
| `nabuuma-android-debug-smoke-test` | `15769343584` | 69,521,152 bytes | `65c01b220ae9e18d9887cabda47009cbfd075d2436371036b36edb12195ff336` | Expires 2026-12-10 20:35:22 UTC |
| `nabuuma-ios-simulator-debug` | `15770859082` | 40,947,322 bytes | `313571cf7837b34ec2544a24699dc6ad34ec9daa07b9b7f9e3a622c3bf175404` | Expires 2026-12-10 20:37:03 UTC |

Artifact links:

- https://github.com/mavadojunior/Nabuuma-Mobile/actions/runs/47196202783/artifacts/15769343584
- https://github.com/mavadojunior/Nabuuma-Mobile/actions/runs/47196202681/artifacts/15770859082

The Android build log confirms the generated `android/app/build/outputs/apk/debug/app-debug.apk` was uploaded. The iOS build log confirms the generated `Nabuuma.app` simulator bundle (165 files) was uploaded. Artifact ZIP digests are recorded from GitHub's artifact metadata and upload logs.

### 12.3 Scope and limitations

- Android result is a debug APK intended for authentication/UI smoke testing, not a release-signed application. The workflow explicitly reports that the Academy API endpoint is not configured; backend-connected learner journeys are therefore not validated by this artifact.
- iOS result is an unsigned Simulator `.app`, built for simulator architectures. It is not a device-signed IPA, App Store archive, TestFlight build, or production release.
- No Apple signing, EAS build, production deployment, backend provisioning, or secret configuration was performed.
- GitHub Actions emitted a non-blocking Node.js 20 deprecation warning for `actions/checkout@v4`, `actions/setup-node@v4`, and `actions/upload-artifact@v4`, which the runner forced to Node.js 24. Track an action-version migration separately; it did not fail either build.

### 12.4 Acceptance decision

**Local CNG generation: PASS.**  
**Mobile source gate: PASS.**  
**Android debug native compilation and artifact upload: PASS.**  
**iOS Simulator native compilation and artifact upload: PASS.**  
**Backend-connected learner journey: NOT VERIFIED (API endpoint not configured in CI).**  
**Device signing, store distribution, and production release: NOT RUN / NOT APPROVED.**

At the final repository check, `HEAD` and `origin/feat/mobile-android-ci` both resolved to `be1f16f07f8de9b32de51a9cc861846220701be7`. Existing user modifications in `App.tsx`, `scripts/test-academy-client.mjs`, and `src/api/academy-client.ts`, together with the untracked `docs/` directory, remain preserved. This evidence update is local only and has not been committed or pushed.

### 12.5 Local backend integration preflight — 2026-12-04

The approved local recovery-copy was started for a read-only integration preflight. No backend source files or protected runtime configuration were changed.

| Check | Result | Evidence |
|---|---|---|
| PostgreSQL recovery-copy | PASS | `127.0.0.1:55433` accepts connections for `nabuuma_rls_test` |
| Runtime database identity | PASS | `current_database=nabuuma_rls_test`, `current_user=nabuuma_runtime`, server port `55433` |
| Runtime role privilege flags | PASS | `rolsuper=false`, `rolbypassrls=false` |
| Legacy database port | PASS | `55432` remained closed |
| Backend API live health | PASS | `GET /health/live` returned `{"status":"LIVE"}` |
| Backend API readiness | PASS | `GET /health/ready` returned `{"status":"READY"}` |
| Academy route authentication boundary | PASS | Unauthenticated `GET /api/v1/academy/courses` returned HTTP 401 `UNAUTHENTICATED` |
| Academy HTTP API tests | PASS | `npx vitest run tests/AcademyHttpApi.spec.ts`: 1 file, 17 tests passed, exit 0; harness uses injected/mock services, not database E2E |
| Compiled runtime freshness | VERIFIED | `dist/server.js` was newer than all source files under `src/` at inspection time |

**Initial preflight status: BLOCKED, subsequently resolved.** The first read-only check found that the protected runtime defaulted to `SUPABASE` and its JWT issuer, audience, and JWKS URI did not match the mobile Auth0 configuration. The temporary API process was stopped at that point. Following explicit authorization, the settings were aligned and verified as recorded in §12.6. This initial preflight is retained here as chronological evidence, not as the current runtime status.

The successful Android and iOS artifacts from §12.2 were built with `EXPO_PUBLIC_NABUUMA_API_BASE_URL` absent. They remain authentication/UI smoke-test builds and do not connect to the local API. A new device-local debug build and user-initiated Auth0 sign-in are still required to verify the physical mobile app against the aligned local API. The backend repository's existing branch and uncommitted changes were preserved.

### 12.6 Auth0 runtime alignment and verification — 2026-12-04

Following explicit user authorization, the local backend runtime was aligned to the mobile app's existing Auth0 tenant using the public GitHub repository variables. No client secret or signing credential was retrieved or written.

- `AUTH_PROVIDER=AUTH0` is now explicit in `~/.config/nabuuma/runtime.env`.
- `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE`, and `AUTH_JWKS_URI` now match the mobile app's Auth0 domain and API audience.
- The JWKS HTTPS endpoint returned valid JSON containing two public keys.
- The runtime configuration loader accepted the values and resolved `AUTH0`, the expected issuer/audience/JWKS URI, and algorithms `RS256, ES256`.
- The protected runtime file remains owned by the Termux user with mode `0600`; unrelated database configuration was preserved.

Focused authentication verification:

| Test suite | Result |
|---|---|
| `AuthenticationProviderConfig.spec.ts` | 8 passed |
| `RuntimeProviderComposition.spec.ts` | 6 passed |
| `Auth0HttpComposition.spec.ts` | 12 passed |
| `JoseJwtVerifier.spec.ts` | 17 passed |
| Total | **43 passed, 0 failed, 0 skipped** |

The local API was restarted under the Auth0 provider. `GET /health/live` and `GET /health/ready` returned `LIVE` and `READY`. Unauthenticated and malformed-bearer requests to `/api/v1/academy/courses` both returned HTTP 401 `UNAUTHENTICATED`. The API process remains running on loopback port 3000. Its database connection is `nabuuma_rls_test` as `nabuuma_runtime` on port 55433; the legacy port 55432 remains closed.

### 12.7 Auth0-to-PostgreSQL integration acceptance — 2026-12-04

Two integration suites were run against the script-approved disposable PostgreSQL target `127.0.0.1:55434/nabuuma_rls_test`, using the private disposable test environment. This is separate from the local runtime recovery-copy on port 55433. The target guard and `NABUUMA_DISPOSABLE_TEST_DATABASE=1` flag were checked before execution.

- `scripts/test-auth0-http-postgres.mjs`: **PASS — 19 assertions, 0 skipped**. It exercised signed synthetic Auth0-shaped JWTs through the HTTP route, PostgreSQL external-identity resolution, internal UUID/tenant/role mapping, tenant isolation, and rejection of cross-tenant selectors, role elevation, unknown identities, wrong issuer/audience, expired tokens, unknown KID, invalid signatures, and missing subject.
- `scripts/test-academy-learner-e2e-postgres.mjs`: **PASS — 16 assertions, 0 skipped**. It exercised the database-backed learner journey including course discovery, tenant isolation, enrolment, lesson progress, completion, certificate issue/verification, and authorised revocation.

These are synthetic-token integration tests; they do not constitute a real user login against the Auth0 tenant. **Real Auth0-issued access-token acceptance and the physical Android app's API call remain NOT VERIFIED.** The GitHub repository variable `EXPO_PUBLIC_NABUUMA_API_BASE_URL` is still absent, so the already-built APK remains an authentication/UI smoke-test artifact without Academy API connectivity. A separate device-local debug build and user-initiated Auth0 sign-in are still required to close that final mobile end-to-end gate.

### 12.8 Current local mobile security configuration validation — 2026-12-04

The current local working tree includes an uncommitted Android security config plugin and its test. These user changes were preserved and validated without staging or pushing them.

- `npm run verify:mobile-source`: **PASS**, including TypeScript, Academy client suite (**59 assertions, 0 skipped**), Expo dependency compatibility, and `ANDROID_RELEASE_SECURITY_PLUGIN=PASS assertions=12`.
- `npx expo config --type prebuild --json`: **PASS**; the custom Android security plugin resolves as a separate plugin entry alongside Auth0 and `expo-build-properties`.
- Isolated clean Android CNG Prebuild using `EXPO_PUBLIC_NABUUMA_API_BASE_URL=http://127.0.0.1:3000`: **PASS**. The generated project was created in a disposable cache directory; the working tree's existing generated `android/` directory was not overwritten.
- Generated main manifest: `android:allowBackup=false`, `android:usesCleartextTraffic=false`, `INTERNET` permission retained, and `SYSTEM_ALERT_WINDOW` removed.
- Generated debug manifest: cleartext traffic is enabled only for the debug variant; the main/release manifest remains cleartext-disabled.
- Generated Gradle file: release signing is conditional on all four release keystore inputs; release assembly/bundle tasks depend on `verifyReleaseSigning`; release API base URL must be an HTTPS origin; debug signing is not assigned to the release build type.

The repository's pre-existing ignored `android/` directory predates this latest plugin configuration and therefore still reflects the earlier manifest. The clean isolated Prebuild above is the authoritative validation of the current plugin source. A physical Android device is not currently visible to ADB (`adb devices` returned no attached devices), so no APK was installed and no real Auth0 sign-in was performed.

**Current mobile integration status:** local Auth0 backend runtime and database-backed synthetic-token tests PASS; current mobile source/security checks and isolated CNG policy generation PASS; real Auth0-issued token through the physical app remains NOT VERIFIED. The GitHub Actions artifacts in §12.2 remain the earlier UI/auth smoke-test builds, not builds containing the uncommitted local API/security-plugin changes.
