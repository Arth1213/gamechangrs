import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function hashFile(file) {
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const block = Buffer.allocUnsafe(1024 * 1024);
  try {
    let n;
    while ((n = fs.readSync(fd, block, 0, block.length, null))) hash.update(block.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return hash.digest('hex');
}

export function inventory(root, { exclude = [] } = {}) {
  root = path.resolve(root);
  if (!fs.lstatSync(root).isDirectory()) throw new Error('Input must be a real directory, not a symlink');
  for (const item of exclude) {
    if (!item || path.isAbsolute(item) || item.split('/').some(p => !p || p === '.' || p === '..') || /[?*\[\]\\]/.test(item)) {
      throw new Error('Exclusions must name exact relative subtrees');
    }
  }
  const entries = []; let fileCount = 0; let bytes = 0;
  function visit(relative) {
    if (exclude.some(e => relative === e || relative.startsWith(e + '/'))) return;
    const absolute = path.join(root, relative);
    const stat = fs.lstatSync(absolute);
    const entry = { path: relative, type: '', mode: stat.mode & 0o7777 };
    if (stat.isSymbolicLink()) {
      entry.type = 'symlink'; entry.target = fs.readlinkSync(absolute);
    } else if (stat.isDirectory()) {
      entry.type = 'directory'; entries.push(entry);
      for (const child of fs.readdirSync(absolute).sort()) visit(relative === '.' ? child : relative + '/' + child);
      return;
    } else if (stat.isFile()) {
      entry.type = 'file'; entry.size = stat.size; entry.sha256 = hashFile(absolute);
      const after = fs.lstatSync(absolute);
      if (stat.ino !== after.ino || stat.size !== after.size || stat.mtimeMs !== after.mtimeMs || stat.ctimeMs !== after.ctimeMs) {
        throw new Error('Source changed while hashing: ' + relative);
      }
      fileCount++; bytes += stat.size;
    } else {
      throw new Error('Unsupported special file requires an explicit disposition: ' + relative);
    }
    entries.push(entry);
  }
  visit('.');
  return { root, createdAt: new Date().toISOString(), exclude, entries, fileCount, bytes, specialFiles: [] };
}

export function differences(before, after) {
  const old = new Map(before.entries.map(e => [e.path, e]));
  const current = new Map(after.entries.map(e => [e.path, e]));
  const result = [];
  for (const [name, value] of old) {
    if (!current.has(name)) result.push('missing:' + name);
    else if (JSON.stringify(value) !== JSON.stringify(current.get(name))) result.push('changed:' + name);
  }
  for (const name of current.keys()) if (!old.has(name)) result.push('added:' + name);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [command, first, second, ...exclude] = process.argv.slice(2);
  if (command === 'scan' && first && second) {
    const result = inventory(first, { exclude });
    fs.writeFileSync(second, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ fileCount: result.fileCount, entries: result.entries.length, bytes: result.bytes, manifest: second }));
  } else if (command === 'compare' && first && second) {
    const diff = differences(JSON.parse(fs.readFileSync(first, 'utf8')), JSON.parse(fs.readFileSync(second, 'utf8')));
    console.log(JSON.stringify({ mismatches: diff.length, firstDifferences: diff.slice(0, 30) }));
    if (diff.length) process.exitCode = 1;
  } else {
    console.error('Usage: scan ROOT OUTPUT [EXCLUDE ...] | compare BEFORE AFTER'); process.exitCode = 2;
  }
}
