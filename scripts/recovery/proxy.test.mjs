import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import { createServer } from 'vite';

test('default local Vite proxy reaches API port 4010 and preserves request path', async t => {
  const upstream = http.createServer((req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ path: req.url, source: 'owned-test-api' })); });
  upstream.listen(4010, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const prior = process.env.CRICKET_API_PROXY_TARGET;
  delete process.env.CRICKET_API_PROXY_TARGET;
  t.after(() => { if (prior === undefined) delete process.env.CRICKET_API_PROXY_TARGET; else process.env.CRICKET_API_PROXY_TARGET = prior; });
  const server = await createServer({ configFile: path.resolve(import.meta.dirname, '../../vite.config.ts'), mode: 'test', server: { host: '127.0.0.1', port: 0, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'silent' });
  t.after(() => server.close());
  await server.listen();
  const response = await fetch(`http://127.0.0.1:${server.httpServer.address().port}/cricket-api/health?probe=1`, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { path: '/health?probe=1', source: 'owned-test-api' });
});
