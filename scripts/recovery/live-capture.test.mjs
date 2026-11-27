import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createCaptureDirectory, captureTarget, verifyArtifacts, copyInventory } from './live-capture.mjs';

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-capture-test-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'data'), 'abc', { mode: 0o600 });
  return root;
}
const manifest = { artifacts: [{ path: 'data', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }] };

test('artifact verification reads bytes and rejects changed content or missing files', t => {
  const root = fixture(t);
  assert.equal(verifyArtifacts(root, manifest).verified, 1);
  fs.writeFileSync(path.join(root, 'data'), 'abd');
  assert.throws(() => verifyArtifacts(root, manifest), /integrity/i);
  fs.unlinkSync(path.join(root, 'data'));
  assert.throws(() => verifyArtifacts(root, manifest));
});

test('artifact verification rejects parent traversal, absolute paths, duplicates and symlinks', t => {
  const root = fixture(t);
  fs.symlinkSync(path.join(root, 'data'), path.join(root, 'alias'));
  fs.symlinkSync(root, path.join(root, 'alias-dir'));
  for (const p of ['../data', path.join(root, 'data'), 'alias', 'alias-dir/data']) {
    assert.throws(() => verifyArtifacts(root, { artifacts: [{ ...manifest.artifacts[0], path: p }] }));
  }
  assert.throws(() => verifyArtifacts(root, { artifacts: [manifest.artifacts[0], manifest.artifacts[0]] }));
  assert.throws(() => verifyArtifacts(root, { artifacts: [] }));
});

test('capture output is private and existing output is never overwritten', t => {
  const root = fixture(t), output = path.join(root, 'capture');
  createCaptureDirectory(output);
  assert.equal(fs.statSync(output).mode & 0o777, 0o700);
  fs.writeFileSync(path.join(output, 'keep'), 'original');
  assert.throws(() => createCaptureDirectory(output));
  assert.equal(fs.readFileSync(path.join(output, 'keep'), 'utf8'), 'original');
});

test('capture target pins both Supabase hostname and project identity', () => {
  const ref = 'azgebbtasywunltdhdby';
  const url = 'postgresql://postgres.' + ref + ':private-password@aws-1-us-east-2.pooler.supabase.com:5432/postgres';
  assert.equal(captureTarget(url, ref).host, 'aws-1-us-east-2.pooler.supabase.com');
  for (const value of [url.replace(ref, 'differentproject'), url.replace('pooler.supabase.com', 'attacker.example'), url + '?host=attacker.example', url.replace('/postgres', '/another')]) {
    assert.throws(() => captureTarget(value, ref));
  }
});

test('CLI failure does not disclose supplied credentials', () => {
  const result = spawnSync(process.execPath, [path.join(import.meta.dirname, 'live-capture.mjs'), '--database-url', 'postgresql://owner:secret-sentinel@invalid.example/db'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout + result.stderr, /secret-sentinel|owner:|invalid\.example/);
  assert.match(result.stderr, /capture failed/i);
});

test('capture decodes valid escapes and treats a lone password percent as literal', () => {
  const base = 'postgresql://postgres.azgebbtasywunltdhdby:';
  const end = '@aws-1-us-east-2.pooler.supabase.com:5432/postgres';
  assert.equal(captureTarget(base + 'test%25' + end, 'azgebbtasywunltdhdby').password, 'test%');
  assert.equal(captureTarget(base + 'test%' + end, 'azgebbtasywunltdhdby').password, 'test%');
});

test('COPY inventory counts records without exposing Auth records and inventories Storage', () => {
  const sql = 'COPY auth.users (id, email) FROM stdin;\nuser1\tprivate@example.test\n\\.\n' +
    'COPY storage.objects (id, bucket_id, name, metadata) FROM stdin;\nobj1\tanalysis-videos\tu/video.mp4\t{"size":12}\n\\.\n' +
    'COPY public."match" (id) FROM stdin;\n1\n2\n\\.\n';
  const actual = copyInventory(sql);
  assert.deepEqual(actual.tables.map(t => t.count), ['1', '1', '2']);
  assert.equal(actual.objects[0].name, 'u/video.mp4');
  assert.doesNotMatch(JSON.stringify(actual), /private@example|user1/);
  assert.throws(() => copyInventory('COPY public.x (id) FROM stdin;\n1\n'), /unterminated/i);
});
