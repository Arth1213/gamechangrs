const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { gzipSync } = require('node:zlib');
const express = require('express');

const expressRequire = createRequire(require.resolve('express'));

function assertAtLeast(version, minimum) {
  const actual = version.split('.').map(Number);
  const expected = minimum.split('.').map(Number);
  const difference = actual.findIndex((part, i) => part !== expected[i]);
  assert.ok(difference === -1 || actual[difference] > expected[difference],
    `Installed ${version}; require at least ${minimum}`);
}

test('Express resolves body-parser with the compressed-request crash fix', () => {
  // GHSA-27r3-jxmh-p828: body-parser 2.x before 2.4.0 can crash before auth.
  assertAtLeast(expressRequire('body-parser/package.json').version, '2.4.0');
});

test('Express resolves the patched trusted-proxy dependency', () => {
  // GHSA-jqcg-44mw-7w3h. Production currently leaves trust proxy disabled.
  assertAtLeast(expressRequire('proxy-addr/package.json').version, '2.0.8');
});

test('updated parsers preserve JSON, compressed JSON, form and rejection behavior', async t => {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.post('/fixture', (req, res) => res.json(req.body));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.type }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/fixture`;
  for (const compressed of [false, true]) {
    const text = JSON.stringify({ message: 'local parser regression' });
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(compressed ? { 'content-encoding': 'gzip' } : {}) },
      body: compressed ? gzipSync(text) : text,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { message: 'local parser regression' });
  }
  const form = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'player[name]=Fixture&phase=middle' });
  assert.equal(form.status, 200);
  assert.deepEqual(await form.json(), { player: { name: 'Fixture' }, phase: 'middle' });
  const invalid = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{invalid' });
  assert.equal(invalid.status, 400);
  const oversized = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: 'x'.repeat(2 * 1024 * 1024) }) });
  assert.equal(oversized.status, 413);
});
