import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditMigrations } from './migrations.mjs';

const frontendKeys = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_CRICKET_API_BASE', 'CRICKET_API_PROXY_TARGET'];
const disabledKeys = ['OPENAI_API_KEY', 'LOVABLE_API_KEY', 'RESEND_API_KEY', 'FIRECRAWL_API_KEY'];
const apiKeys = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'DATABASE_URL', 'DATABASE_SSL_MODE', 'PORT', 'T20_LEARNING_ENABLED', 'LOCAL_OPS_ENABLE_UI', ...disabledKeys];
const record = value => value && typeof value === 'object' && !Array.isArray(value);

function localUrl(value, protocols) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (!protocols.includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.search || url.hash) return null;
    return url;
  } catch { return null; }
}
function publicKey(value, authOrigin) {
  if (typeof value !== 'string' || !value) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  try {
    if (value.split('.').length !== 3) return false;
    const claims = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString());
    if (!record(claims) || claims.role !== 'anon' || Object.hasOwn(claims, 'ref')) return false;
    if (claims.iss === undefined || ['supabase', 'supabase-demo'].includes(claims.iss)) return true;
    const issuer = localUrl(claims.iss, ['http:']);
    return Boolean(issuer && !issuer.username && !issuer.password && issuer.origin === authOrigin?.origin && issuer.pathname.replace(/\/$/, '') === '/auth/v1');
  }
  catch { return false; }
}

// Structural guard only: loopback is not proof of an isolated database or tunnel.
// No network requests, service startup, SQL, key validation or file mutation.
export function checkLocalConfig(input) {
  const errors = [];
  const summary = { scope: 'local-configuration-only', apiPort: 4010, frontendPort: 8080, isolationVerified: false, credentialsVerified: false };
  if (!record(input) || !record(input.frontend) || !record(input.api)) return { ok: false, errors: ['Explicit frontend and API configurations are required'], summary };
  const { frontend, api } = input;
  for (const [label, config, allowed] of [['frontend', frontend, frontendKeys], ['API', api, apiKeys]]) {
    if (Object.keys(config).some(key => !allowed.includes(key))) errors.push(`${label}: unrecognized settings are not allowed`);
    for (const key of allowed) if (typeof config[key] !== 'string') errors.push(`${label}: ${key} must be explicitly supplied as text`);
  }
  const frontAuth = localUrl(frontend.VITE_SUPABASE_URL, ['http:']);
  const apiAuth = localUrl(api.SUPABASE_URL, ['http:']);
  const isOrigin = url => url && !url.username && !url.password && url.pathname === '/';
  if (!isOrigin(frontAuth) || !isOrigin(apiAuth) || frontAuth.href !== apiAuth.href) errors.push('Auth endpoints must be the same explicit loopback HTTP origin');
  if (!publicKey(frontend.VITE_SUPABASE_PUBLISHABLE_KEY, frontAuth) || api.SUPABASE_ANON_KEY !== frontend.VITE_SUPABASE_PUBLISHABLE_KEY) errors.push('Frontend and API must use the same public local anon/publishable key without a hosted-project or issuer conflict, never a privileged key');
  const database = localUrl(api.DATABASE_URL, ['postgres:', 'postgresql:']);
  if (!database || database.pathname.length < 2) errors.push('DATABASE_URL must name a loopback database without query overrides');
  if (api.DATABASE_SSL_MODE !== 'disable') errors.push('Local DATABASE_SSL_MODE must be disable');
  if (api.PORT !== '4010') errors.push('Local API PORT must be 4010 to match the recovery proxy contract');
  if (frontend.VITE_CRICKET_API_BASE !== '/cricket-api') errors.push('Local frontend must use the /cricket-api proxy');
  const proxy = localUrl(frontend.CRICKET_API_PROXY_TARGET, ['http:']);
  if (!isOrigin(proxy) || proxy.port !== '4010') errors.push('Proxy must be a loopback HTTP origin on port 4010');
  for (const key of ['T20_LEARNING_ENABLED', 'LOCAL_OPS_ENABLE_UI']) if (api[key] !== 'false') errors.push(`${key} must explicitly be false`);
  for (const key of disabledKeys) if (api[key] !== '') errors.push(`${key} must explicitly be empty for recovery testing`);
  return { ok: errors.length === 0, errors, summary };
}

async function readConfig(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) throw new Error('Config files must use explicit absolute paths');
  const stat = await fs.stat(file);
  if (!stat.isFile() || (stat.mode & 0o077) !== 0) throw new Error('Config files must be regular owner-only files (mode 600)');
  const values = {};
  for (const line of (await fs.readFile(file, 'utf8')).split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    // Deliberately limited syntax shared with the templates; no shell expansion.
    const match = /^([A-Z][A-Z0-9_]*)=([^\r\n]*)$/.exec(line);
    if (!match || Object.hasOwn(values, match[1]) || /["'`$]/.test(match[2])) throw new Error('Invalid or duplicate environment entry; use unquoted literal values');
    values[match[1]] = match[2];
  }
  return values;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let result;
  try {
    const args = process.argv.slice(2);
    if (args.length !== 4 || args[0] !== '--frontend-env' || args[2] !== '--api-env') throw new Error('Use --frontend-env ABSOLUTE_FILE --api-env ABSOLUTE_FILE');
    result = checkLocalConfig({ frontend: await readConfig(args[1]), api: await readConfig(args[3]) });
    const audit = await auditMigrations(path.resolve(import.meta.dirname, '../..'));
    result.migrationAudit = { ok: audit.ok, counts: audit.counts, errors: audit.errors };
    result.ok = result.ok && audit.ok;
  } catch {
    result = { ok: false, errors: ['Unable to validate explicit configuration. Supply two owner-only files using the documented flags and literal KEY=value syntax. No values or paths are logged.'] };
  }
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
