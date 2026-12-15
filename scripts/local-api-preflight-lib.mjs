export function parseEnv(source) {
  const result = new Map();
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) throw new Error(`invalid .env.local syntax at line ${index + 1}`);
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!key) throw new Error(`invalid .env.local key at line ${index + 1}`);
    if (result.has(key)) throw new Error(`duplicate environment key: ${key}`);
    result.set(key, value);
  }
  return result;
}

export function validatePublicConfig(env, app) {
  const forbidden = [...env.keys()].filter((key) =>
    /^EXPO_PUBLIC_.*(CLIENT_SECRET|SECRET|PASSWORD|PRIVATE_KEY|ACCESS_TOKEN|REFRESH_TOKEN)$/i.test(key)
  );
  if (forbidden.length) throw new Error(`sensitive values must not use EXPO_PUBLIC_: ${forbidden.join(', ')}`);

  const domain = env.get('EXPO_PUBLIC_AUTH0_DOMAIN');
  const clientId = env.get('EXPO_PUBLIC_AUTH0_CLIENT_ID');
  const audience = env.get('EXPO_PUBLIC_AUTH0_AUDIENCE');
  const apiBase = env.get('EXPO_PUBLIC_NABUUMA_API_BASE_URL');
  const auth0Plugin = app?.plugins?.find((entry) =>
    Array.isArray(entry) && entry[0] === 'react-native-auth0'
  )?.[1];

  if (!domain || domain !== auth0Plugin?.domain) {
    throw new Error('Auth0 domain is missing or differs from app.json plugin configuration');
  }
  if (!clientId || !clientId.trim()) throw new Error('EXPO_PUBLIC_AUTH0_CLIENT_ID is missing');
  if (!audience) throw new Error('EXPO_PUBLIC_AUTH0_AUDIENCE is missing');
  let audienceUrl;
  try { audienceUrl = new URL(audience); } catch { throw new Error('Auth0 audience must be a valid HTTPS URL'); }
  if (audienceUrl.protocol !== 'https:' || !audienceUrl.hostname ||
      audienceUrl.username || audienceUrl.password || audienceUrl.search || audienceUrl.hash) {
    throw new Error('Auth0 audience must be an HTTPS URL without credentials, query or fragment');
  }

  if (!apiBase) throw new Error('EXPO_PUBLIC_NABUUMA_API_BASE_URL is missing');
  let base;
  try { base = new URL(apiBase); } catch { throw new Error('local API URL must be a valid loopback URL'); }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname);
  if (!loopback || base.protocol !== 'http:' || base.username || base.password ||
      base.search || base.hash || (base.pathname !== '/' && base.pathname !== '')) {
    throw new Error('local API URL must be plain HTTP on loopback, without credentials, path, query or fragment');
  }
  return { base, domain, clientId, audience };
}
