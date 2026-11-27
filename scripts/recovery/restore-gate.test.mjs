import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as runtime from './isolated-runtime.mjs';

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'restore-gate-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'archive'), 'abc');
  const manifest = { artifacts: [{ path: 'archive', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }] };
  const binding = { containerId: 'a'.repeat(64), containerName: 'supabase_db_drill', projectId: 'drill', network: 'drill-isolated', volumeName: 'supabase_db_drill', volumeCreatedAt: '2026-11-26T00:00:00Z', port: '55422', marker: 'drill-unique-marker', systemIdentifier: '1234567890123456789' };
  const container = { Id: binding.containerId, Name: '/' + binding.containerName, State: { Running: true }, Config: { Labels: { 'com.supabase.cli.project': 'drill' } }, NetworkSettings: { Ports: { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '55422' }] }, Networks: { 'drill-isolated': {} } }, Mounts: [{ Type: 'volume', Name: binding.volumeName, Destination: '/var/lib/postgresql/data' }] };
  const identity = { database: 'postgres', marker: binding.marker, system_identifier: binding.systemIdentifier, public_tables: 0, auth_users: 0, storage_objects: 0, analytics_exists: false };
  const queries = [];
  const client = { async query(sql) { queries.push(sql); return { rows: [identity] }; } };
  return { args: { captures: [{ root, manifest }, { root, manifest: structuredClone(manifest) }], destination: { host: '127.0.0.1', port: 55422, database: 'postgres' }, binding, container, volume: { Name: binding.volumeName, CreatedAt: binding.volumeCreatedAt } }, identity, client, queries };
}

test('restore rejects a corrupt second capture before any database query', async t => {
  const f = fixture(t); f.args.captures[1].manifest.artifacts[0].sha256 = '0'.repeat(64);
  assert.equal(typeof runtime.preflightRestore, 'function', 'restore gate must exist before writes');
  await assert.rejects(runtime.preflightRestore(f.args, f.client), /integrity/);
  assert.equal(f.queries.length, 0);
});

test('restore rejects an unrelated empty cluster without writing a marker', async t => {
  const f = fixture(t); f.identity.system_identifier = '9999999999999999999';
  assert.equal(typeof runtime.preflightRestore, 'function', 'restore gate must exist before writes');
  await assert.rejects(runtime.preflightRestore(f.args, f.client), /identity/);
  assert(f.queries.every(q => /^(BEGIN READ ONLY|SELECT|ROLLBACK)/.test(q)));
  assert.equal(f.queries.at(-1), 'ROLLBACK');
});

test('restore requires recorded container, volume, network and loopback port binding', async t => {
  assert.equal(typeof runtime.preflightRestore, 'function', 'restore gate must exist before writes');
  for (const change of [f => f.args.container.Id = 'b'.repeat(64), f => f.args.volume.CreatedAt = 'old', f => f.args.container.NetworkSettings.Ports['5432/tcp'][0].HostIp = '0.0.0.0', f => f.args.container.NetworkSettings.Networks.other = {}, f => f.args.binding.marker = '']) {
    const f = fixture(t); change(f);
    await assert.rejects(runtime.preflightRestore(f.args, f.client)); assert.equal(f.queries.length, 0);
  }
});

test('restore refuses nonempty Auth, Storage or an existing analytics destination', async t => {
  assert.equal(typeof runtime.preflightRestore, 'function', 'restore gate must exist before writes');
  for (const [key, value] of [['public_tables', 1], ['auth_users', 1], ['storage_objects', 1], ['analytics_exists', true], ['marker', 'wrong']]) {
    const f = fixture(t); f.identity[key] = value;
    await assert.rejects(runtime.preflightRestore(f.args, f.client));
    assert(f.queries.every(q => /^(BEGIN READ ONLY|SELECT|ROLLBACK)/.test(q)));
  }
});

test('valid restore preflight checks both captures and makes only read-only SQL queries', async t => {
  const f = fixture(t);
  assert.equal(typeof runtime.preflightRestore, 'function', 'restore gate must exist before writes');
  const result = await runtime.preflightRestore(f.args, f.client);
  assert.equal(result.ok, true); assert.equal(result.captures, 2);
  assert.equal(f.queries[0], 'BEGIN READ ONLY'); assert.equal(f.queries.at(-1), 'ROLLBACK');
  assert.match(f.queries[1], /pg_control_system/);
  assert.doesNotMatch(f.queries.join('\n'), /ALTER|INSERT|CREATE|UPDATE|DELETE/);
});
