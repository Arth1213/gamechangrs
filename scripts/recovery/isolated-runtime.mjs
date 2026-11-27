import fs from 'node:fs';
import path from 'node:path';
import { checkLocalConfig } from './preflight.mjs';
import { verifyArtifacts } from './live-capture.mjs';

// The binding is recorded from the newly provisioned container before import,
// not manufactured from whichever server happens to answer on the chosen port.
// This gate NEVER provisions or marks a target. Every SQL statement is read-only.
export async function preflightRestore({ captures, destination, binding: b, container: c, volume: v }, client) {
  if (!Array.isArray(captures) || captures.length !== 2) throw new Error('Both capture manifests required');
  for (const capture of captures) verifyArtifacts(capture.root, capture.manifest);
  const ports = c?.NetworkSettings?.Ports?.['5432/tcp'];
  const data = c?.Mounts?.filter(m => m.Destination === '/var/lib/postgresql/data');
  if (!b || !/^[a-f0-9]{64}$/.test(b.containerId) || !/^[0-9]{16,22}$/.test(b.systemIdentifier) ||
      !/^[a-z0-9-]{8,100}$/.test(b.marker) || !b.volumeName || !b.volumeCreatedAt || !b.projectId || !b.network ||
      destination?.host !== '127.0.0.1' || String(destination.port) !== b.port || destination.database !== 'postgres' ||
      c.Id !== b.containerId || c.Name !== '/' + b.containerName || !c.State?.Running ||
      c.Config?.Labels?.['com.supabase.cli.project'] !== b.projectId ||
      !Array.isArray(ports) || ports.length !== 1 || ports[0].HostIp !== '127.0.0.1' || ports[0].HostPort !== b.port ||
      Object.keys(c.NetworkSettings.Networks || {}).length !== 1 || !Object.hasOwn(c.NetworkSettings.Networks || {}, b.network) ||
      data?.length !== 1 || data[0].Type !== 'volume' || data[0].Name !== b.volumeName ||
      v?.Name !== b.volumeName || v.CreatedAt !== b.volumeCreatedAt) throw new Error('Restore container/volume binding mismatch');
  await client.query('BEGIN READ ONLY');
  try {
    const row = (await client.query(`SELECT current_database() AS database,
      current_setting('app.recovery_id', true) AS marker,
      (SELECT system_identifier::text FROM pg_control_system()) AS system_identifier,
      (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') AS public_tables,
      (SELECT count(*)::int FROM auth.users) AS auth_users,
      (SELECT count(*)::int FROM storage.objects) AS storage_objects,
      EXISTS(SELECT 1 FROM pg_database WHERE datname='analytics_restore') AS analytics_exists`)).rows[0];
    if (!row || row.database !== 'postgres' || row.marker !== b.marker || row.system_identifier !== b.systemIdentifier) throw new Error('Restore database identity mismatch');
    if (row.public_tables !== 0 || row.auth_users !== 0 || row.storage_objects !== 0 || row.analytics_exists !== false) throw new Error('Nonempty restore target rejected');
    return { ok: true, captures: captures.length, containerId: b.containerId };
  } finally { await client.query('ROLLBACK'); }
}

export function isolatedEnvironment(config, inherited = process.env) {
  if (!checkLocalConfig(config).ok) throw new Error('Invalid isolated configuration');
  return { PATH: inherited.PATH, LANG: 'en_US.UTF-8', TZ: 'America/Los_Angeles', ...config.frontend, ...config.api, NODE_ENV: 'production' };
}

export function assertFreshCheckout(root) {
  if (!path.isAbsolute(root) || fs.realpathSync(root) !== root) throw new Error('Explicit non-aliased checkout required');
  if (!fs.lstatSync(path.join(root, '.git')).isDirectory()) throw new Error('A standalone Git checkout is required');
  for (const p of ['supabase/.temp/project-ref', '.supabase/project.json', '.git/objects/info/alternates']) {
    if (fs.existsSync(path.join(root, p))) throw new Error('Linked production or source metadata rejected');
  }
  return root;
}

export function assertLocalDatabase(value, identity) {
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || url.port !== '55422' || url.search || url.hash) throw new Error('Explicit recovery loopback database required');
  if (url.pathname !== '/analytics_restore' || identity.database !== 'analytics_restore' || identity.marker !== 'gc-recovery-20261126') throw new Error('Recovery database identity mismatch');
  return true;
}
