import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv, validatePublicConfig } from '../scripts/local-api-preflight-lib.mjs';

const app = { plugins: [['react-native-auth0', { domain: 'tenant.example.auth0.com' }]] };
const valid = () => new Map([
  ['EXPO_PUBLIC_AUTH0_DOMAIN', 'tenant.example.auth0.com'],
  ['EXPO_PUBLIC_AUTH0_CLIENT_ID', 'synthetic-client-id'],
  ['EXPO_PUBLIC_AUTH0_AUDIENCE', 'https://api.nabuuma.com'],
  ['EXPO_PUBLIC_NABUUMA_API_BASE_URL', 'http://127.0.0.1:3000'],
]);

test('parses comments, blank lines and quoted values', () => {
  const env = parseEnv('# comment\n\nA=one\nB="two words"\n');
  assert.equal(env.get('A'), 'one');
  assert.equal(env.get('B'), 'two words');
});

test('rejects malformed and duplicate environment keys', () => {
  assert.throws(() => parseEnv('=bad'), /syntax/);
  assert.throws(() => parseEnv('A=one\nA=two'), /duplicate/);
});

test('accepts matching Auth0 configuration and loopback API', () => {
  const config = validatePublicConfig(valid(), app);
  assert.equal(config.base.href, 'http://127.0.0.1:3000/');
});

test('rejects secret-bearing EXPO_PUBLIC variables', () => {
  const env = valid();
  env.set('EXPO_PUBLIC_CLIENT_SECRET', 'redacted-test-value');
  assert.throws(() => validatePublicConfig(env, app), /must not use EXPO_PUBLIC_/);
});

test('rejects Auth0 domain mismatch and non-HTTPS audience', () => {
  const wrongDomain = valid();
  wrongDomain.set('EXPO_PUBLIC_AUTH0_DOMAIN', 'other.example.com');
  assert.throws(() => validatePublicConfig(wrongDomain, app), /differs from app.json/);

  const insecureAudience = valid();
  insecureAudience.set('EXPO_PUBLIC_AUTH0_AUDIENCE', 'http://api.nabuuma.com');
  assert.throws(() => validatePublicConfig(insecureAudience, app), /HTTPS/);
});

test('rejects remote, credentialed and path-bearing API URLs', () => {
  for (const url of [
    'http://example.com',
    'http://user:pass@127.0.0.1:3000',
    'http://127.0.0.1:3000/private',
    'https://127.0.0.1:3000',
  ]) {
    const env = valid();
    env.set('EXPO_PUBLIC_NABUUMA_API_BASE_URL', url);
    assert.throws(() => validatePublicConfig(env, app), /loopback/);
  }
});


test('rejects missing Auth0 and API configuration', () => {
  for (const key of [
    'EXPO_PUBLIC_AUTH0_DOMAIN',
    'EXPO_PUBLIC_AUTH0_CLIENT_ID',
    'EXPO_PUBLIC_AUTH0_AUDIENCE',
    'EXPO_PUBLIC_NABUUMA_API_BASE_URL',
  ]) {
    const env = valid();
    env.delete(key);
    assert.throws(() => validatePublicConfig(env, app));
  }
});

test('rejects malformed or credential-bearing Auth0 audiences', () => {
  for (const audience of [
    'not-a-url',
    'http://api.nabuuma.com',
    'https://user:pass@api.nabuuma.com',
    'https://api.nabuuma.com?debug=1',
    'https://api.nabuuma.com#fragment',
  ]) {
    const env = valid();
    env.set('EXPO_PUBLIC_AUTH0_AUDIENCE', audience);
    assert.throws(() => validatePublicConfig(env, app), /Auth0 audience/);
  }
});

test('accepts localhost and IPv6 loopback API URLs', () => {
  for (const url of ['http://localhost:3000', 'http://[::1]:3000']) {
    const env = valid();
    env.set('EXPO_PUBLIC_NABUUMA_API_BASE_URL', url);
    assert.equal(validatePublicConfig(env, app).base.hostname, new URL(url).hostname);
  }
});

test('rejects API URL query strings and fragments', () => {
  for (const url of [
    'http://127.0.0.1:3000?debug=1',
    'http://127.0.0.1:3000#fragment',
  ]) {
    const env = valid();
    env.set('EXPO_PUBLIC_NABUUMA_API_BASE_URL', url);
    assert.throws(() => validatePublicConfig(env, app), /loopback/);
  }
});
