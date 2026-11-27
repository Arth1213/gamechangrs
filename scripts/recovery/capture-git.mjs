import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { hashFile } from './tree-inventory.mjs';

const gitEnv = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1' };
function git(cwd, args) {
  return execFileSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', cwd, ...args], {
    env: gitEnv, maxBuffer: 128 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
  });
}
function text(cwd, args) { return git(cwd, args).toString('utf8').trim(); }
function save(file, value) { fs.writeFileSync(file, value, { flag: 'wx', mode: 0o600 }); }

export function captureGit(root, destination) {
  root = fs.realpathSync(root); destination = path.resolve(destination);
  if (fs.existsSync(destination)) throw new Error('Destination already exists');
  const originals = [];
  function discover(dir) {
    if (dir === destination) return;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.name === '.git') {
        if (item.isDirectory()) originals.push(dir);
      } else if (item.isDirectory() && item.name !== 'node_modules') discover(full);
    }
  }
  discover(root);
  fs.mkdirSync(destination, { mode: 0o700 });
  const records = [];
  for (const [index, repo] of originals.sort().entries()) {
    const common = fs.realpathSync(path.resolve(repo, text(repo, ['rev-parse', '--git-common-dir'])));
    if (common !== root && !common.startsWith(root + path.sep)) throw new Error('External Git common directory requires separate capture');
    const alternate = path.join(common, 'objects/info/alternates');
    if (fs.existsSync(alternate) && fs.readFileSync(alternate, 'utf8').trim()) throw new Error('Git object alternates require separate capture');
    const folder = path.join(destination, `repo-${index + 1}`); fs.mkdirSync(folder, { mode: 0o700 });
    const refs = text(repo, ['for-each-ref', '--format=%(refname) %(objectname)']).split('\n').filter(Boolean);
    const head = text(repo, ['rev-parse', 'HEAD']);
    const rawWorktrees = git(repo, ['worktree', 'list', '--porcelain', '-z']).toString('utf8');
    const worktrees = rawWorktrees.split('\0').filter(v => v.startsWith('worktree ')).map(v => v.slice(9));
    const record = { id: `repo-${index + 1}`, path: repo, common, head, refs, worktrees: [] };
    for (const [n, tree] of worktrees.entries()) {
      const realTree = fs.realpathSync(tree);
      if (realTree !== root && !realTree.startsWith(root + path.sep)) throw new Error('External worktree requires separate capture');
      const treeFolder = path.join(folder, `worktree-${n + 1}`); fs.mkdirSync(treeFolder, { mode: 0o700 });
      const gitDir = fs.realpathSync(path.resolve(tree, text(tree, ['rev-parse', '--git-dir'])));
      const indexFile = path.join(gitDir, 'index');
      const state = { id: `worktree-${n + 1}`, path: tree, gitDir, head: text(tree, ['rev-parse', 'HEAD']), branch: text(tree, ['branch', '--show-current']), indexSha256: fs.existsSync(indexFile) ? hashFile(indexFile) : null };
      save(path.join(treeFolder, 'status.z'), git(tree, ['status', '--porcelain=v1', '-z', '--untracked-files=all']));
      save(path.join(treeFolder, 'staged.patch'), git(tree, ['diff', '--cached', '--binary', '--full-index', '--no-ext-diff', '--no-textconv']));
      save(path.join(treeFolder, 'unstaged.patch'), git(tree, ['diff', '--binary', '--full-index', '--no-ext-diff', '--no-textconv']));
      save(path.join(treeFolder, 'state.json'), JSON.stringify(state, null, 2));
      record.worktrees.push(state);
    }
    const bundle = path.join(folder, 'repository.bundle');
    git(repo, ['bundle', 'create', bundle, '--all', 'HEAD']); fs.chmodSync(bundle, 0o600);
    save(path.join(folder, 'bundle-verification.txt'), git(repo, ['bundle', 'verify', bundle]));
    record.bundleSha256 = hashFile(bundle);
    records.push(record);
  }
  save(path.join(destination, 'repositories.json'), JSON.stringify(records, null, 2));
  return records;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [root, destination] = process.argv.slice(2);
  if (!root || !destination) throw new Error('Usage: capture-git.mjs ROOT NEW_DESTINATION');
  process.umask(0o077);
  const records = captureGit(root, destination);
  console.log(JSON.stringify({ repositories: records.length, worktrees: records.reduce((n, r) => n + r.worktrees.length, 0), destination }));
}
