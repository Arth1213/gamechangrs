import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../integrations/supabase/previewAuthStorage.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const project = 'e14399ba-fbf2-42cf-bf82-4c38048ee762';

function fixture(hostname, { framed = true, ancestor = 'https://lovable.dev' } = {}) {
  const values = new Map(), listeners = new Set(), posts = [], exports = {};
  const localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const window = { addEventListener: (_type, handler) => listeners.add(handler), removeEventListener: (_type, handler) => listeners.delete(handler) };
  window.parent = framed ? { postMessage: (message, targetOrigin) => posts.push({ message, targetOrigin }) } : window;
  vm.runInNewContext(code, { exports, window, location: { hostname, ancestorOrigins: [ancestor] }, document: { referrer: '' }, localStorage, URL, setTimeout, clearTimeout });
  const reply = (value, origin = 'https://lovable.dev', requestId = posts.at(-1)?.message.requestId) => {
    for (const listener of [...listeners]) listener({ origin, data: { type: 'lovable-preview-auth:result', requestId, ok: true, value } });
  };
  return { storage: exports.brokeredPreviewStorage(), localStorage, values, posts, reply, listeners };
}

test('production and unframed preview keep local auth storage without broker messages', () => {
  for (const h of [fixture('game-changrs.com'), fixture(`${project}.lovableproject.com`, { framed: false })]) {
    assert.equal(h.storage, h.localStorage);
    h.storage.setItem('fixture-session', 'reserved-test-value');
    assert.equal(h.storage.getItem('fixture-session'), 'reserved-test-value');
    assert.equal(h.posts.length, 0);
  }
});

test('user-named preview hostname cannot select another project broker', () => {
  const h = fixture(`preview--${project}.lovable.app`);
  assert.equal(h.storage, h.localStorage);
  assert.equal(h.posts.length, 0);
});

test('preview broker restricts token targets and ignores untrusted or mismatched replies', async () => {
  const h = fixture(`${project}.lovableproject.com`, { ancestor: 'https://attacker.example' });
  const pending = h.storage.setItem('fixture-session', 'reserved-test-value');
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].targetOrigin, 'https://lovable.dev');
  assert.equal(h.posts[0].message.projectId, project);
  h.reply('', 'https://attacker.example');
  h.reply('', 'https://lovable.dev', 'wrong-id');
  assert.equal(h.listeners.size, 1);
  h.reply('reserved-test-value');
  await pending;
  assert.equal(h.listeners.size, 0);
  assert.equal(h.localStorage.getItem('fixture-session'), 'reserved-test-value');
});

test('live preview host uses the same trusted project broker', async () => {
  const h = fixture(`live--${project}.lovable.app`);
  const pending = h.storage.getItem('fixture-session');
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].message.projectId, project);
  assert.equal(h.posts[0].targetOrigin, 'https://lovable.dev');
  h.reply('reserved-test-value');
  assert.equal(await pending, 'reserved-test-value');
});

test('broker logout tombstone removes stale local preview session', async () => {
  const h = fixture(`${project}.lovableproject.com`);
  h.localStorage.setItem('fixture-session', 'reserved-test-value');
  const pending = h.storage.getItem('fixture-session');
  h.reply('');
  assert.equal(await pending, null);
  assert.equal(h.localStorage.getItem('fixture-session'), null);
});
