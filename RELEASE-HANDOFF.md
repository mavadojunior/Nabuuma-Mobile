# Nabuuma Mobile EAS handoff

Required EAS public environment variables for **development, preview, and production**:

- `EXPO_PUBLIC_AUTH0_DOMAIN`
- `EXPO_PUBLIC_AUTH0_AUDIENCE`
- `EXPO_PUBLIC_AUTH0_CLIENT_ID`
- `EXPO_PUBLIC_NABUUMA_API_BASE_URL`

These values are embedded in the mobile bundle. Do not put database credentials, Auth0 client secrets, signing keys, refresh tokens, or management tokens in `EXPO_PUBLIC_*`.

## Profiles

- **development**: development client, internal distribution, Android APK, environment `development`.
- **preview**: internal distribution, Android APK, environment `preview`.
- **production**: environment `production`.

## Handoff commands (requires authorised Expo account/project)

```sh
npx eas-cli@latest env:list --environment development
npx eas-cli@latest env:list --environment preview
npx eas-cli@latest env:list --environment production
npx eas-cli@latest build --platform android --profile development
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile production
```

After project/account authority is available, create/update each public variable in the appropriate EAS environment using the account's approved values. No remote EAS mutation or credential retry is performed by this handoff.

## Local source validation

```sh
npm run verify:mobile-source
npx expo-doctor@latest
```

The typed Academy client uses the Auth0 SDK access token and sends it as a Bearer token to the Fastify Academy API. No Expo Router `+api.ts` business backend is introduced.
