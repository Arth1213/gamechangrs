import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { auditMigrations } from './migrations.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'gc-migration-audit-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'migration-manifests'));
  await fs.mkdir(path.join(root, 'supabase/migrations'), { recursive: true });
  const sql = 'supabase/migrations/20260101000000_first.sql';
  await fs.writeFile(path.join(root, sql), 'select 1;');
  await fs.writeFile(path.join(root, 'migration-manifests/main.txt'), sql + '\n');
  const catalog = { version: 1, targets: { 'main-app': { manifest: 'migration-manifests/main.txt', bootstrap: [] } }, excluded: [] };
  const save = () => fs.writeFile(path.join(root, 'migration-manifests/ownership.json'), JSON.stringify(catalog));
  await save();
  return { root, sql, catalog, save };
}

test('audit inventories every SQL file with owner and content hash, without executing SQL', async t => {
  const { root, sql } = await fixture(t);
  const result = await auditMigrations(root);
  assert.equal(result.ok, true);
  assert.equal(result.files[0].path, sql);
  assert.equal(result.files[0].owner, 'main-app');
  assert.equal(result.files[0].sha256, '354b7196c9ba5fb4b21cf615bb6ec4cd5c07503c34229feef033fc081a8c03f4');
});

test('new unassigned SQL fails instead of disappearing from recovery', async t => {
  const { root } = await fixture(t);
  await fs.writeFile(path.join(root, 'supabase/migrations/20260102000000_missing.sql'), 'select 2;');
  assert.match((await auditMigrations(root)).errors.join(' '), /Unassigned/);
});

test('independent discovery catches an unlisted base schema and nested source SQL', async t => {
  const { root } = await fixture(t);
  await fs.mkdir(path.join(root, 'bay-area-u15'));
  await fs.writeFile(path.join(root, 'bay-area-u15/bay_area_u15_schema.sql'), 'select 3;');
  assert.equal((await auditMigrations(root)).ok, false, 'base schema cannot disappear by removing its catalog entry');
  await fs.mkdir(path.join(root, 'supabase/migrations/nested'));
  await fs.writeFile(path.join(root, 'supabase/migrations/nested/missed.sql'), 'select 4;');
  assert.match((await auditMigrations(root)).errors.join(' '), /nested\/missed\.sql/);
});

test('dependency and generated SQL is excluded from source discovery', async t => {
  const { root } = await fixture(t);
  for (const directory of ['node_modules/package', 'bay-area-u15/storage/private', 'dist/assets']) {
    await fs.mkdir(path.join(root, directory), { recursive: true });
    await fs.writeFile(path.join(root, directory, 'generated.sql'), 'select 1;');
  }
  assert.equal((await auditMigrations(root)).ok, true);
});

test('duplicate ownership, duplicate versions and missing files fail closed', async t => {
  const { root, sql, catalog, save } = await fixture(t);
  catalog.targets.analytics = { manifest: 'migration-manifests/main.txt', bootstrap: [] };
  await save();
  assert.match((await auditMigrations(root)).errors.join(' '), /Duplicate ownership/);
  delete catalog.targets.analytics;
  await save();
  await fs.writeFile(path.join(root, 'migration-manifests/main.txt'), `${sql}\nsupabase/migrations/20260101000000_other.sql\n`);
  await fs.writeFile(path.join(root, 'supabase/migrations/20260101000000_other.sql'), 'select 2;');
  assert.match((await auditMigrations(root)).errors.join(' '), /Duplicate version/);
  await fs.unlink(path.join(root, sql));
  assert.match((await auditMigrations(root)).errors.join(' '), /Missing/);
});

test('exclusion requires known owner, reason and a valid replacement', async t => {
  const { root, sql, catalog, save } = await fixture(t);
  const old = 'supabase/migrations/20260102000000_duplicate.sql';
  await fs.writeFile(path.join(root, old), 'select 1;');
  catalog.excluded.push({ path: old, owner: 'main-app', reason: 'Historical duplicate', replacedBy: sql });
  await save();
  assert.equal((await auditMigrations(root)).ok, true);
  catalog.excluded[0].reason = '';
  await save();
  assert.equal((await auditMigrations(root)).ok, false);
});

test('catalog paths cannot escape the repository via traversal or symlinks', async t => {
  const { root, catalog, save } = await fixture(t);
  catalog.targets['main-app'].manifest = '../outside.txt';
  await save();
  assert.equal((await auditMigrations(root)).ok, false);
  await fs.symlink(os.tmpdir(), path.join(root, 'alias'));
  catalog.targets['main-app'].manifest = 'alias/outside.txt';
  await save();
  assert.equal((await auditMigrations(root)).ok, false);
});

test('real repository assigns threat scores and report revisions to analytics only', async () => {
  const result = await auditMigrations(path.resolve(import.meta.dirname, '../..'));
  assert.deepEqual(result.errors, []);
  for (const suffix of ['ncca_player_series_threat_score.sql', 'grizzlies_report_revisions.sql', 'grizzlies_prematch_game_plans.sql']) {
    const item = result.files.find(f => f.path.endsWith(suffix));
    assert.equal(item?.owner, 'analytics');
    assert.equal(item?.disposition, 'migration');
  }
});
