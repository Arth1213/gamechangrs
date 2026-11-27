import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLocalConfig } from './preflight.mjs';

const anon = `e30.${Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')}.test-signature`;
function fixture() {
  return {
    frontend: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: anon, VITE_CRICKET_API_BASE: '/cricket-api', CRICKET_API_PROXY_TARGET: 'http://127.0.0.1:4010' },
    api: { SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_ANON_KEY: anon, DATABASE_URL: 'postgresql://recovery:local-only@127.0.0.1:5433/analytics_restore', DATABASE_SSL_MODE: 'disable', PORT: '4010', T20_LEARNING_ENABLED: 'false', LOCAL_OPS_ENABLE_UI: 'false', OPENAI_API_KEY: '', LOVABLE_API_KEY: '', RESEND_API_KEY: '', FIRECRAWL_API_KEY: '' },
  };
}

test('complete isolated config passes without including keys or DB credentials in output', () => {
  const result = checkLocalConfig(fixture());
  assert.equal(result.ok, true);
  assert.equal(result.summary.apiPort, 4010);
  assert.equal(result.summary.frontendPort, 8080);
  assert.doesNotMatch(JSON.stringify(result), /local-only|test-signature/);
});

test('rejects remote, mismatched and disguised targets', () => {
  for (const [side, key, value] of [
    ['frontend', 'VITE_SUPABASE_URL', 'https://production.supabase.co'],
    ['api', 'SUPABASE_URL', 'http://127.0.0.1:54322'],
    ['api', 'DATABASE_URL', 'postgresql://x:secret@production.example/db'],
    ['api', 'DATABASE_URL', 'postgresql://x:secret@127.0.0.1/db?host=production.example'],
    ['frontend', 'VITE_CRICKET_API_BASE', 'https://production.example'],
    ['frontend', 'CRICKET_API_PROXY_TARGET', 'http://localhost:4011'],
    ['frontend', 'CRICKET_API_PROXY_TARGET', 'http://127.0.0.1:4010@production.example'],
    ['frontend', 'VITE_SUPABASE_URL', 'http://127.0.0.1:54321/production'],
  ]) {
    const input = fixture(); input[side][key] = value;
    assert.equal(checkLocalConfig(input).ok, false, `${side}.${key}`);
  }
});

test('rejects privileged keys, missing keys and frontend key disagreement', () => {
  for (const value of ['', 'sb_secret_fake', `e30.${Buffer.from('{"role":"service_role"}').toString('base64url')}.x`]) {
    const input = fixture(); input.frontend.VITE_SUPABASE_PUBLISHABLE_KEY = value;
    input.api.SUPABASE_ANON_KEY = value;
    assert.equal(checkLocalConfig(input).ok, false);
  }
  const input = fixture(); input.api.SUPABASE_ANON_KEY = 'sb_publishable_different';
  assert.equal(checkLocalConfig(input).ok, false);
});

test('rejects identical anon keys declaring hosted project or mismatched issuer', () => {
  for (const claims of [
    { role: 'anon', ref: 'snlutvotzeijzqdwlank' },
    { role: 'anon', ref: 'another-hosted-project' },
    { role: 'anon', iss: 'https://production.example/auth/v1' },
    { role: 'anon', iss: 'http://127.0.0.1:54322/auth/v1' },
  ]) {
    const input = fixture();
    const key = `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.test-signature`;
    input.frontend.VITE_SUPABASE_PUBLISHABLE_KEY = key; input.api.SUPABASE_ANON_KEY = key;
    assert.equal(checkLocalConfig(input).ok, false, JSON.stringify(claims));
  }
  for (const iss of ['supabase-demo', 'supabase', 'http://127.0.0.1:54321/auth/v1']) {
    const input = fixture();
    const key = `e30.${Buffer.from(JSON.stringify({ role: 'anon', iss })).toString('base64url')}.test-signature`;
    input.frontend.VITE_SUPABASE_PUBLISHABLE_KEY = key; input.api.SUPABASE_ANON_KEY = key;
    assert.equal(checkLocalConfig(input).ok, true);
    assert.equal(checkLocalConfig(input).summary.credentialsVerified, false);
  }
});

test('requires explicit disabled side effects and rejects unknown settings without echoing them', () => {
  for (const key of ['T20_LEARNING_ENABLED', 'LOCAL_OPS_ENABLE_UI', 'OPENAI_API_KEY', 'LOVABLE_API_KEY', 'RESEND_API_KEY', 'FIRECRAWL_API_KEY']) {
    const input = fixture(); input.api[key] = 'secret-canary-123';
    const result = checkLocalConfig(input);
    assert.equal(result.ok, false, key);
    assert.doesNotMatch(JSON.stringify(result), /secret-canary/);
    delete input.api[key];
    assert.equal(checkLocalConfig(input).ok, false, `missing ${key}`);
  }
  const input = fixture(); input.frontend['SECRET-CANARY-KEY-NAME'] = 'value';
  assert.equal(checkLocalConfig(input).ok, false);
  assert.doesNotMatch(JSON.stringify(checkLocalConfig(input)), /CANARY/);
});

test('fails closed for missing config, malformed types and invalid ports', () => {
  for (const input of [{}, { frontend: null, api: {} }, { frontend: [], api: [] }]) assert.equal(checkLocalConfig(input).ok, false);
  for (const port of ['', '0', '-1', '65536', '4010x', '4010.5', '4011']) {
    const input = fixture(); input.api.PORT = port;
    assert.equal(checkLocalConfig(input).ok, false, port);
  }
  const input = fixture(); input.api.DATABASE_URL = {};
  assert.equal(checkLocalConfig(input).ok, false);
});

test('CLI requires explicit private files, validates migrations, and redacts invalid content', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'recovery-preflight-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const files = ['frontend', 'api'].map(name => path.join(directory, `${name}.env`));
  const config = fixture();
  for (let i = 0; i < files.length; i++) await fs.writeFile(files[i], Object.entries(config[i === 0 ? 'frontend' : 'api']).map(([k,v]) => `${k}=${v}`).join('\n'), { mode: 0o600 });
  const run = (...args) => spawnSync(process.execPath, [path.join(import.meta.dirname, 'preflight.mjs'), ...args], { encoding: 'utf8' });
  assert.equal(run().status, 1);
  const args = ['--frontend-env', files[0], '--api-env', files[1]];
  const good = run(...args);
  assert.equal(good.status, 0, good.stdout);
  assert.equal(JSON.parse(good.stdout).migrationAudit.ok, true);
  await fs.appendFile(files[1], '\nOPENAI_API_KEY=secret-canary-123\n');
  const bad = run(...args);
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stdout + bad.stderr, /secret-canary/);
  await fs.chmod(files[0], 0o644);
  assert.equal(run(...args).status, 1);
});
