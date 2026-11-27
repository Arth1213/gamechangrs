import fs from 'node:fs';
import path from 'node:path';
import { checkLocalConfig } from './preflight.mjs';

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
