import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const save = (file, value) => fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });

export function createCaptureDirectory(destination) {
  if (!path.isAbsolute(destination)) throw new Error('Absolute new destination required');
  const parent = fs.realpathSync(path.dirname(destination));
  if (parent !== path.dirname(destination)) throw new Error('Aliased destination rejected');
  fs.mkdirSync(destination, { mode: 0o700 });
}

export function captureTarget(value, projectRef) {
  if (!/^[a-z]{20}$/.test(projectRef)) throw new Error('Invalid project identity');
  const url = new URL(value);
  const direct = url.hostname === `db.${projectRef}.supabase.co` && url.username === 'postgres';
  const pooler = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) && url.username === `postgres.${projectRef}`;
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || (!direct && !pooler) || url.pathname !== '/postgres' || url.search || url.hash || !url.password || (url.port && url.port !== '5432')) throw new Error('Capture target identity mismatch');
  // Older private configuration contains a literal trailing %. Preserve it without
  // changing the source file; valid percent-encoded characters still decode once.
  return { host: url.hostname, port: 5432, database: 'postgres', user: decodeURIComponent(url.username), password: decodeURIComponent(url.password.replace(/%(?![0-9a-f]{2})/gi, '%25')) };
}

export function verifyArtifacts(root, manifest) {
  root = fs.realpathSync(root);
  if (!Array.isArray(manifest?.artifacts) || manifest.artifacts.length === 0) throw new Error('No artifacts');
  const seen = new Set();
  for (const item of manifest.artifacts) {
    if (typeof item.path !== 'string' || path.isAbsolute(item.path) || item.path.includes('\\') || item.path.split('/').some(s => !s || s === '.' || s === '..') || seen.has(item.path)) throw new Error('Unsafe artifact path');
    seen.add(item.path);
    let file = root;
    for (const part of item.path.split('/')) {
      file = path.join(file, part);
      if (fs.lstatSync(file).isSymbolicLink()) throw new Error('Artifact symlink rejected');
    }
    const stat = fs.statSync(file);
    if (!stat.isFile() || !Number.isSafeInteger(item.bytes) || stat.size !== item.bytes || !/^[a-f0-9]{64}$/.test(item.sha256) || hash(file) !== item.sha256) throw new Error('Artifact integrity failure');
  }
  return { verified: seen.size };
}

export function artifact(root, relative) {
  const file = path.join(root, relative);
  const result = { path: relative, bytes: fs.statSync(file).size, sha256: hash(file) };
  verifyArtifacts(root, { artifacts: [result] });
  return result;
}

// PostgreSQL's text COPY escapes embedded newlines/tabs. Never retain Auth rows.
export function copyInventory(sql) {
  const tables = [], objects = [], buckets = [];
  let current = null;
  const unquote = text => text.replace(/^"(.*)"$/, '$1').replaceAll('""', '"');
  const decode = text => text === '\\N' ? null : text.replace(/\\([btnrfv\\])/g, (_, c) => ({ b: '\b', t: '\t', n: '\n', r: '\r', f: '\f', v: '\v', '\\': '\\' })[c]);
  for (const line of sql.split('\n')) {
    if (current) {
      if (line === '\\.') {
        tables.push({ schema: current.schema, table_name: current.table, count: String(current.count) });
        current = null;
      } else {
        current.count++;
        if (current.schema === 'storage' && ['objects', 'buckets'].includes(current.table)) {
          const values = line.split('\t').map(decode);
          if (values.length !== current.columns.length) throw new Error('Malformed Storage COPY');
          (current.table === 'objects' ? objects : buckets).push(Object.fromEntries(current.columns.map((c, i) => [c, values[i]])));
        }
      }
    } else {
      const match = /^COPY ("(?:[^"]|"")+"|[\w]+)\.("(?:[^"]|"")+"|[\w]+) \((.*)\) FROM stdin;$/.exec(line);
      if (match) current = { schema: unquote(match[1]), table: unquote(match[2]), columns: match[3].split(', ').map(unquote), count: 0 };
      else if (line.startsWith('COPY ')) throw new Error('Unsupported COPY header');
    }
  }
  if (current) throw new Error('Unterminated COPY');
  if (!tables.length) throw new Error('No COPY tables');
  return { tables, objects, buckets };
}

function readEnvironment(file) {
  if (!path.isAbsolute(file) || fs.lstatSync(file).isSymbolicLink() || !fs.statSync(file).isFile()) throw new Error('Explicit credential file required');
  const result = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) result[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return result;
}

function command(executable, args, env, timeout = 600000) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'], timeout });
    let stdout = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    // Database/client errors can include credentials or record values. Never relay them.
    child.stderr.resume();
    child.on('error', () => reject(new Error('Capture subprocess unavailable')));
    child.on('close', code => code === 0 ? resolve(stdout) : reject(new Error('Capture subprocess failed')));
  });
}

export async function captureDatabase({ envFile, projectRef, destination, pgBin, caFile }) {
  const source = readEnvironment(envFile);
  const target = captureTarget(source.DATABASE_URL, projectRef);
  if (!path.isAbsolute(pgBin)) throw new Error('Explicit PostgreSQL tools directory required');
  for (const tool of ['pg_dump', 'pg_dumpall', 'pg_restore']) if (!fs.statSync(path.join(pgBin, tool)).isFile()) throw new Error('Missing PostgreSQL tool');
  createCaptureDirectory(destination);
  const startedAt = new Date().toISOString();
  const { Client } = require('../../bay-area-u15/node_modules/pg');
  const ca = caFile ? fs.readFileSync(caFile, 'utf8') : undefined;
  const client = new Client({ ...target, ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) }, connectionTimeoutMillis: 15000, query_timeout: 300000, application_name: 'gamechangrs-readonly-recovery-capture' });
  const env = { PATH: process.env.PATH, LANG: 'C', PGHOST: target.host, PGPORT: '5432', PGDATABASE: target.database, PGUSER: target.user, PGPASSWORD: target.password, PGSSLMODE: 'verify-full', ...(caFile ? { PGSSLROOTCERT: caFile } : {}), PGCONNECT_TIMEOUT: '20', PGOPTIONS: '-c default_transaction_read_only=on -c statement_timeout=300000 -c lock_timeout=10000', PGAPPNAME: 'gamechangrs-readonly-recovery-capture' };
  let stage = 'connect';
  try {
    await client.connect();
    stage = 'identity';
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const identity = (await client.query("select current_database() as database, current_user as role, version() as version, current_setting('transaction_read_only') as read_only")).rows[0];
    if (identity.database !== 'postgres' || identity.role !== 'postgres' || identity.read_only !== 'on') throw new Error('Live identity/read-only gate failed');
    const snapshot = (await client.query('select pg_export_snapshot() as snapshot')).rows[0].snapshot;
    const tables = (await client.query("select n.nspname as schema, c.relname as table_name from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and not c.relispartition order by 1,2")).rows;
    const counts = [];
    stage = 'table-counts';
    for (const table of tables) {
      const qualified = [table.schema, table.table_name].map(s => '"' + s.replaceAll('"', '""') + '"').join('.');
      const count = (await client.query(`select count(*)::text as count from ${qualified}`)).rows[0].count;
      counts.push({ ...table, count });
    }
    save(path.join(destination, 'table-counts.json'), { snapshot, tables: counts });
    save(path.join(destination, 'identity.json'), { projectRef, ...identity });
    const roles = (await client.query('select rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolconnlimit, rolvaliduntil, rolbypassrls, rolconfig from pg_roles order by rolname')).rows;
    save(path.join(destination, 'roles-catalog.json'), roles);
    const archive = path.join(destination, 'database.backup');
    stage = 'database-dump';
    await command(path.join(pgBin, 'pg_dump'), ['--format=custom', '--compress=zstd:3', '--snapshot=' + snapshot, '--lock-wait-timeout=10000', '--file=' + archive], env);
    fs.chmodSync(archive, 0o600);
    await client.query('COMMIT');
    stage = 'archive-verification';
    save(path.join(destination, 'archive-toc.txt'), await command(path.join(pgBin, 'pg_restore'), ['--list', archive], { PATH: process.env.PATH }));
    await command(path.join(pgBin, 'pg_restore'), ['--file=/dev/null', archive], { PATH: process.env.PATH });
    const names = ['database.backup', 'table-counts.json', 'identity.json', 'roles-catalog.json', 'archive-toc.txt'];
    const manifest = { schemaVersion: 1, status: 'CAPTURED_NOT_RESTORED', projectRef, startedAt, endedAt: new Date().toISOString(), databaseSnapshot: 'Schema/data and counts use one exported repeatable-read snapshot', roles: 'Role attributes only; login passwords intentionally excluded', storageBytesIncluded: false, artifacts: names.map(name => artifact(destination, name)) };
    verifyArtifacts(destination, manifest);
    save(path.join(destination, 'manifest.json'), manifest);
    return { projectRef, tables: counts.length, archiveBytes: fs.statSync(archive).size, destination, status: manifest.status };
  } catch (error) {
    const code = /^[A-Z0-9_]{1,50}$/.test(error.code || '') ? error.code : 'CAPTURE_ERROR';
    save(path.join(destination, 'FAILED.json'), { status: 'INCOMPLETE_DO_NOT_RESTORE', projectRef, startedAt, failedAt: new Date().toISOString(), stage, code });
    throw new Error('Database capture failed; partial artifacts retained and not certified');
  } finally { await client.end().catch(() => {}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.umask(0o077);
  try {
    const args = process.argv.slice(2);
    if (![8, 10].includes(args.length) || args[0] !== '--env-file' || args[2] !== '--project' || args[4] !== '--output' || args[6] !== '--pg-bin' || (args.length === 10 && args[8] !== '--ca-file')) throw new Error('Invalid arguments');
    console.log(JSON.stringify(await captureDatabase({ envFile: args[1], projectRef: args[3], destination: args[5], pgBin: args[7], caFile: args[9] })));
  } catch { console.error('Capture failed. No credentials or database records are logged. Inspect the private failure receipt and documented inputs.'); process.exitCode = 1; }
}
