import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { createServer } from 'vite';

test('default local Vite proxy ignores private env overrides and reaches only the owned API', async t => {
  const priorCwd = process.cwd();
  const fixtureDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'recovery-proxy-env-'));
  await fs.writeFile(path.join(fixtureDirectory, '.env.local'), 'CRICKET_API_PROXY_TARGET=http://127.0.0.1:49999\n');
  process.chdir(fixtureDirectory);
  t.after(async () => { process.chdir(priorCwd); await fs.rm(fixtureDirectory, { recursive: true, force: true }); });
  const upstream = http.createServer((req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ path: req.url, source: 'owned-test-api' })); });
  upstream.listen(4010, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const prior = process.env.CRICKET_API_PROXY_TARGET;
  delete process.env.CRICKET_API_PROXY_TARGET;
  t.after(() => { if (prior === undefined) delete process.env.CRICKET_API_PROXY_TARGET; else process.env.CRICKET_API_PROXY_TARGET = prior; });
  const isolatedEnvDirectory = path.join(fixtureDirectory, 'empty');
  await fs.mkdir(isolatedEnvDirectory);
  // The config itself calls loadEnv(process.cwd()), independently of envDir.
  // Isolate both layers rather than relying on an after-request assertion.
  process.chdir(isolatedEnvDirectory);
  const server = await createServer({ configFile: path.resolve(import.meta.dirname, '../../vite.config.ts'), envDir: isolatedEnvDirectory, mode: 'test', server: { host: '127.0.0.1', port: 0, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'silent' });
  process.chdir(fixtureDirectory);
  t.after(() => server.close());
  // Assert before any HTTP request; a bad env override must never be contacted.
  assert.equal(server.config.server.proxy['/cricket-api'].target, 'http://127.0.0.1:4010');
  await server.listen();
  const response = await fetch(`http://127.0.0.1:${server.httpServer.address().port}/cricket-api/health?probe=1`, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { path: '/health?probe=1', source: 'owned-test-api' });
});
