import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inventory, differences } from './tree-inventory.mjs';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-preserve-test-'));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, 'empty'));
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  fs.writeFileSync(path.join(root, '.env'), 'TEST_ONLY=not-a-secret\n');
  fs.writeFileSync(path.join(root, 'code.js'), 'abc');
  return root;
}

test('captures hidden files, empty directories and content hashes', () => {
  const result = inventory(fixture());
  assert.deepEqual(result.entries.map(e => e.path), ['.', '.env', '.git', '.git/HEAD', 'code.js', 'empty']);
  assert.equal(result.entries.find(e => e.path === 'code.js').sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(result.fileCount, 3);
});

test('detects same-length content replacement and deleted directories', () => {
  const root = fixture(); const before = inventory(root);
  fs.writeFileSync(path.join(root, 'code.js'), 'xyz');
  fs.renameSync(path.join(root, 'empty'), path.join(root, 'renamed'));
  assert.deepEqual(differences(before, inventory(root)), ['changed:code.js', 'missing:empty', 'added:renamed']);
});

test('detects executable permission loss', () => {
  const root = fixture(); fs.chmodSync(path.join(root, 'code.js'), 0o755);
  const before = inventory(root); fs.chmodSync(path.join(root, 'code.js'), 0o644);
  assert.deepEqual(differences(before, inventory(root)), ['changed:code.js']);
});

test('does not dereference external or broken symlinks and detects retargeting', () => {
  const root = fixture(); fs.symlinkSync('/not/a/real/target', path.join(root, 'outside'));
  const before = inventory(root);
  assert.ok(before.entries.some(e => e.path === 'outside'));
  assert.equal(before.entries.find(e => e.path === 'outside').target, '/not/a/real/target');
  fs.renameSync(path.join(root, 'outside'), path.join(root, 'old-link'));
  fs.symlinkSync('/a/different/target', path.join(root, 'outside'));
  assert.ok(differences(before, inventory(root)).includes('changed:outside'));
});

test('excludes only exact destination subtree, not similar sibling', () => {
  const root = fixture(); fs.mkdirSync(path.join(root, 'capture')); fs.mkdirSync(path.join(root, 'capture-old'));
  fs.writeFileSync(path.join(root, 'capture', 'new'), 'exclude');
  fs.writeFileSync(path.join(root, 'capture-old', 'keep'), 'include');
  const result = inventory(root, { exclude: ['capture'] });
  assert.ok(!result.entries.some(e => e.path === 'capture' || e.path.startsWith('capture/')));
  assert.ok(result.entries.some(e => e.path === 'capture-old/keep'));
});

test('rejects broad or traversal exclusions and linked input roots', () => {
  const root = fixture();
  for (const exclude of ['.', '/', '../escape', 'a/../b', '*']) {
    assert.throws(() => inventory(root, { exclude: [exclude] }));
  }
  const link = root + '-link'; fs.symlinkSync(root, link);
  assert.throws(() => inventory(link));
});

test('comparison ignores source-root relocation but not missing or extra files', () => {
  const root = fixture(); const before = inventory(root);
  assert.deepEqual(differences(before, { ...before, root: '/a/restored/path' }), []);
  fs.writeFileSync(path.join(root, 'extra'), 'new');
  assert.deepEqual(differences(before, inventory(root)), ['added:extra']);
});
