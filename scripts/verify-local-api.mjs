import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parseEnv, validatePublicConfig } from './local-api-preflight-lib.mjs';

const root = process.cwd();
const envPath = resolve(root, '.env.local');
const appConfigPath = resolve(root, 'app.json');

function fail(message) {
  console.error(`LOCAL_API_PREFLIGHT=FAIL ${message}`);
  process.exit(1);
}

async function main() {
  let env;
  let app;
  try {
    env = parseEnv(readFileSync(envPath, 'utf8'));
    app = JSON.parse(readFileSync(appConfigPath, 'utf8')).expo;
  } catch (error) {
    fail(`configuration unavailable: ${error.message}`);
  }

  const mode = statSync(envPath).mode & 0o777;
  if (mode !== 0o600) fail(`.env.local permissions must be 0600; found ${mode.toString(8)}`);
  console.log('ENV_FILE_PERMISSIONS=PASS mode=0600');

  const ignored = spawnSync('git', ['check-ignore', '--quiet', '.env.local'], { cwd: root });
  if (ignored.status !== 0) fail('.env.local is not ignored by Git');
  console.log('ENV_FILE_GIT_IGNORED=PASS');

  let config;
  try {
    config = validatePublicConfig(env, app);
  } catch (error) {
    fail(error.message);
  }
  console.log('PUBLIC_ENV_SECRET_SCAN=PASS');
  console.log('AUTH0_PUBLIC_CONFIG=PASS');
  console.log('API_BASE_URL_POLICY=PASS loopback-only');

  for (const endpoint of ['/health/live', '/health/ready']) {
    const url = new URL(endpoint, config.base);
    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    } catch (error) {
      fail(`${endpoint} unreachable: ${error.name}`);
    }
    if (response.status !== 200) fail(`${endpoint} returned HTTP ${response.status}`);
    console.log(`API_HEALTH=PASS endpoint=${endpoint} http=200`);
  }

  console.log('LOCAL_API_PREFLIGHT=PASS');
}

await main();
