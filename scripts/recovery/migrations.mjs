import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function auditMigrations(root) {
  root = await fs.realpath(root);
  const errors = [], files = [], assigned = new Set(), versions = new Set();
  async function read(relative) {
    if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) throw new Error('Unsafe catalog path');
    const full = await fs.realpath(path.join(root, relative)).catch(() => { throw new Error(`Missing file: ${relative}`); });
    if (!full.startsWith(root + path.sep)) throw new Error('Catalog path escapes repository');
    if (!(await fs.stat(full)).isFile()) throw new Error('Catalog entry is not a regular file');
    return fs.readFile(full, 'utf8');
  }
  let catalog;
  try { catalog = JSON.parse(await read('migration-manifests/ownership.json')); }
  catch { return { ok: false, errors: ['Missing or invalid ownership catalog'], counts: {}, files }; }
  if (catalog.version !== 1 || !catalog.targets || typeof catalog.targets !== 'object' || !Array.isArray(catalog.excluded)) return { ok: false, errors: ['Invalid ownership catalog shape'], counts: {}, files };
  async function add(file, owner, disposition) {
    if (assigned.has(file)) { errors.push(`Duplicate ownership: ${file}`); return; }
    assigned.add(file);
    try {
      const source = await read(file);
      if (disposition === 'migration') {
        if (!/^supabase\/migrations\/\d{14}_[^/]+\.sql$/.test(file)) throw new Error('Invalid migration path');
        const version = path.basename(file).split('_')[0];
        if (versions.has(`${owner}:${version}`)) errors.push(`Duplicate version: ${owner}:${version}`);
        versions.add(`${owner}:${version}`);
      }
      files.push({ path: file, owner, disposition, sha256: createHash('sha256').update(source).digest('hex') });
    } catch (e) { errors.push(e.message); }
  }
  for (const [owner, config] of Object.entries(catalog.targets)) {
    try {
      for (const file of (await read(config.manifest)).split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('#'))) await add(file, owner, 'migration');
      if (!Array.isArray(config.bootstrap)) throw new Error('Invalid bootstrap list');
      for (const file of config.bootstrap) await add(file, owner, 'bootstrap');
    } catch (e) { errors.push(e.message); }
  }
  for (const item of catalog.excluded) {
    if (!item || !catalog.targets[item.owner] || !item.reason?.trim() || !files.some(f => f.path === item.replacedBy && f.owner === item.owner && f.disposition === 'migration')) {
      errors.push('Invalid exclusion: owner, reason and owned replacement are required');
      continue;
    }
    await add(item.path, item.owner, 'excluded');
  }
  try {
    // Discover independently of the catalog, including the analytics bootstrap.
    // Do not inventory dependency copies, generated output or private runtime data.
    const skipNames = new Set(['.git', '.superpowers', '.worktrees', 'node_modules', 'dist', 'dist-ssr', '__pycache__', '.pytest_cache', '.cache']);
    async function discover(directory = '') {
      for (const entry of await fs.readdir(path.join(root, directory), { withFileTypes: true })) {
        const relative = directory ? `${directory}/${entry.name}` : entry.name;
        if (skipNames.has(entry.name) || entry.name.startsWith('.venv') || ['bay-area-u15/storage', 'artifacts/reports'].includes(relative)) continue;
        if (entry.isDirectory()) await discover(relative);
        else if (entry.name.endsWith('.sql') && !assigned.has(relative)) errors.push(`Unassigned SQL: ${relative}`);
      }
    }
    await discover();
  } catch { errors.push('Unable to inventory repository SQL'); }
  const counts = {};
  for (const item of files) counts[`${item.owner}:${item.disposition}`] = (counts[`${item.owner}:${item.disposition}`] || 0) + 1;
  return { ok: errors.length === 0, errors, counts, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await auditMigrations(path.resolve(import.meta.dirname, '../..'));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
