#!/usr/bin/env python3
"""Private, non-destructive recovery preparation. Never deploys or connects to a DB."""
import argparse
import configparser
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import pwd
import re
import shlex
import shutil
import stat
import subprocess
import sys
import tarfile
import unicodedata
import uuid

HERE = Path(__file__).resolve().parent
MANIFEST = 'CONTENTS-SHA256.private.json'
STATE = 'restore-state.private.json'
MAX_MANIFEST = 16 * 1024 * 1024
# Historical root gitlink is recorded in the fixed source revision but not an app dependency.
# Never initialize or fetch it. Its original related work remains in the backup payload.
INERT_GITLINKS = {'gamechangrs': '2b3cfd957e3c2410c9fc44d4db383bf24d531afd'}


class RecoveryError(Exception):
    pass


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''): h.update(block)
    return h.hexdigest()


def absolute_path(path):
    p = Path(path).expanduser()
    if not p.is_absolute() or '..' in p.parts:
        raise RecoveryError('Use an absolute path with no .. components.')
    for part in (p, *p.parents):
        if part.is_symlink(): raise RecoveryError('Symlink paths are not accepted.')
    return p


def regular_file(path):
    p = absolute_path(path)
    if not p.is_file() or not stat.S_ISREG(p.stat().st_mode):
        raise RecoveryError('Required regular file is missing: ' + str(p))
    return p


def private_directory(path):
    p = absolute_path(path)
    if not p.is_dir() or p.stat().st_uid != os.getuid() or p.stat().st_mode & 0o077:
        raise RecoveryError('Recovery directory must be owned by you and private (mode 700).')
    return p


def validate_destination(destination, account_home=None):
    home = absolute_path(account_home or pwd.getpwuid(os.getuid()).pw_dir)
    downloads = absolute_path(home / 'Downloads')
    target = absolute_path(destination)
    if not downloads.is_dir() or downloads.stat().st_uid != os.getuid():
        raise RecoveryError('Your real local Downloads folder must exist and be owned by you.')
    if downloads.stat().st_dev != home.stat().st_dev or target.parent != downloads:
        raise RecoveryError('Use a new direct child of your local Downloads folder, not Desktop, Documents, a cloud folder or a mounted volume.')
    return target


def write_new(path, data):
    with open(path, 'x', encoding='utf-8', opener=lambda p, f: os.open(p, f, 0o600)) as f:
        f.write(data); f.flush(); os.fsync(f.fileno())


def save_state(root, state):
    # Only the installer-owned state file is atomically replaced. Data is never replaced.
    private_directory(root)
    target = root / STATE
    if target.exists(): regular_file(target)
    tmp = root / ('state-' + uuid.uuid4().hex + '.tmp')
    write_new(tmp, json.dumps(state, indent=2) + '\n')
    os.replace(tmp, target)


def new_workspace(destination, catalog_hash):
    p = absolute_path(destination)
    if p.exists(): raise RecoveryError('Destination already exists. Choose a new folder or resume it explicitly.')
    if not p.parent.is_dir(): raise RecoveryError('Destination parent must already exist.')
    if len(p.parts) < 4: raise RecoveryError('Choose a dedicated folder under your Downloads folder.')
    for part in (p, *p.parents):
        name = part.name.casefold()
        if (part / '.git').exists() or any(s in name for s in ['onedrive', 'clouddocs', 'dropbox', 'googledrive', 'cloudstorage']) or name == 'game-changrs':
            raise RecoveryError('Do not restore inside a repository, existing GAME-CHANGRS tree or cloud-sync folder.')
    p.mkdir(mode=0o700)
    s = {'schema': 1, 'root': str(p), 'inode': p.stat().st_ino, 'device': p.stat().st_dev,
         'catalog_sha256': catalog_hash, 'created_utc': datetime.now(timezone.utc).isoformat(),
         'recovered': [], 'checkout': None, 'dependencies': 'NOT_RUN', 'application': 'NOT_RESTORED',
         'external_services': 'NOT_TESTED', 'attempts': []}
    save_state(p, s)
    for name in ['archives', 'attempts', 'logs']:
        (p / name).mkdir(mode=0o700)
    return s


def read_state(root, catalog_hash):
    p = private_directory(root)
    f = regular_file(p / STATE)
    if f.stat().st_mode & 0o077: raise RecoveryError('State file is not private.')
    s = json.loads(f.read_text())
    if s.get('schema') != 1 or s.get('catalog_sha256') != catalog_hash:
        raise RecoveryError('Different installer/snapshot state. Do not reuse this destination.')
    if (s.get('root'), s.get('inode'), s.get('device')) != (str(p), p.stat().st_ino, p.stat().st_dev):
        raise RecoveryError('Destination identity changed. Copies cannot be resumed as the original workspace.')
    for name in ['archives', 'attempts', 'logs']:
        private_directory(p / name)
    return s


@contextmanager
def workspace_lock(root):
    p = root / '.installer.lock'
    if p.exists(): regular_file(p)
    fd = os.open(p, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        try: fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: raise RecoveryError('Another installer is using this destination.')
        yield
    finally: os.close(fd)


def require_space(path, required, free_bytes=None):
    free = shutil.disk_usage(path).free if free_bytes is None else free_bytes
    if free < required:
        raise RecoveryError(f'Need at least {required / 2**30:.1f} GiB free; {free / 2**30:.1f} GiB available. Nothing will be removed.')


def verify_archive(path, item):
    p = regular_file(path)
    if p.stat().st_size != item['bytes'] or digest(p) != item['sha256']:
        raise RecoveryError('Archive checksum/size mismatch: ' + p.name)


def child_path(raw):
    if raw == '.': return '.'
    while raw.startswith('./'): raw = raw[2:]
    raw = raw.rstrip('/')
    if not raw or raw.startswith('/') or '\\' in raw or any(ord(c) < 32 for c in raw):
        raise RecoveryError('Unsafe archive path.')
    if any(p in ['', '.', '..'] for p in raw.split('/')):
        raise RecoveryError('Unsafe archive path component.')
    return str(PurePosixPath(raw))


def parse_manifest(data, item):
    if len(data) > MAX_MANIFEST or hashlib.sha256(data).hexdigest() != item['manifest_sha256']:
        raise RecoveryError('Inner manifest checksum mismatch.')
    doc = json.loads(data)
    entries = {}; folded = set(); total = 0; count = 0
    for entry in doc['entries']:
        name = child_path(entry['path'])
        fold = unicodedata.normalize('NFC', name).casefold()
        if name in entries or fold in folded or name == MANIFEST:
            raise RecoveryError('Duplicate or case-colliding manifest path.')
        if entry['type'] not in ['file', 'directory']:
            raise RecoveryError('Links and special files are not supported.')
        if entry['type'] == 'file':
            if name == '.' or not isinstance(entry['size'], int) or entry['size'] < 0 or not re.fullmatch('[a-f0-9]{64}', entry['sha256']):
                raise RecoveryError('Invalid file entry.')
            total += entry['size']; count += 1
        entries[name] = entry; folded.add(fold)
    if total != item['expanded_bytes'] or total != doc['bytes'] or count != doc['fileCount']:
        raise RecoveryError('Manifest total does not match the pinned snapshot.')
    for name in entries:
        parent = PurePosixPath(name).parent
        while str(parent) != '.':
            if entries.get(str(parent), {}).get('type') != 'directory':
                raise RecoveryError('File has an invalid or missing parent directory.')
            parent = parent.parent
    return entries


def inspect_tar(tf, item):
    members = {}; folded = set(); size = 0
    for member in tf:
        name = child_path(member.name)
        fold = unicodedata.normalize('NFC', name).casefold()
        if name in members or fold in folded or not (member.isfile() or member.isdir()):
            raise RecoveryError('Archive contains duplicate, case-colliding, linked or special files.')
        size += member.size
        if size > item['expanded_bytes'] + MAX_MANIFEST:
            raise RecoveryError('Archive exceeds expected expanded size.')
        members[name] = member; folded.add(fold)
    m = members.get(MANIFEST)
    if not m or not m.isfile() or m.size > MAX_MANIFEST: raise RecoveryError('Missing inner manifest.')
    manifest_data = tf.extractfile(m).read()
    entries = parse_manifest(manifest_data, item)
    if set(members) - {'.', MANIFEST} != set(entries) - {'.'}:
        raise RecoveryError('Archive membership differs from the verified manifest.')
    for name, entry in entries.items():
        if name == '.': continue
        member = members[name]
        if member.isdir() != (entry['type'] == 'directory') or (member.isfile() and member.size != entry['size']):
            raise RecoveryError('Archive type or size differs from manifest.')
    return entries, members, manifest_data


def extract_verified(tar_path, destination, item):
    destination = absolute_path(destination)
    if destination.exists(): raise RecoveryError('Extraction refuses an existing destination.')
    with tarfile.open(regular_file(tar_path), 'r:*') as tf:
        entries, members, manifest_data = inspect_tar(tf, item)
        destination.mkdir(mode=0o700)
        for name, entry in sorted(entries.items(), key=lambda kv: (kv[0].count('/'), kv[0])):
            if name == '.': continue
            if entry['type'] == 'directory': (destination / name).mkdir(mode=0o700)
        # gzip seeks backwards by reinflating. File reads must stay in archive order.
        for name, member in sorted(members.items(), key=lambda kv: kv[1].offset_data):
            if name == MANIFEST or not member.isfile(): continue
            entry = entries[name]; target = destination / name; h = hashlib.sha256()
            with tf.extractfile(member) as src, open(target, 'xb') as out:
                os.chmod(target, 0o600 | (entry.get('mode', 0) & 0o111))
                for block in iter(lambda: src.read(1024 * 1024), b''):
                    out.write(block); h.update(block)
            if h.hexdigest() != entry['sha256']: raise RecoveryError('Recovered file checksum mismatch.')
        write_new(destination / MANIFEST, manifest_data.decode('utf-8'))
    verify_payload(destination, item)


def verify_payload(root, item):
    private_directory(root)
    manifest = regular_file(root / MANIFEST)
    entries = parse_manifest(manifest.read_bytes(), item)
    found = set()
    for folder, dirs, files in os.walk(root, followlinks=False):
        for name in dirs + files:
            p = Path(folder) / name; rel = p.relative_to(root).as_posix()
            if rel == MANIFEST: continue
            if p.is_symlink(): raise RecoveryError('Recovered payload now contains a link.')
            entry = entries.get(rel)
            if not entry: raise RecoveryError('Unexpected file added to recovered payload.')
            if entry['type'] == 'file':
                if not p.is_file() or p.stat().st_size != entry['size'] or digest(p) != entry['sha256']:
                    raise RecoveryError('Recovered payload changed: ' + rel)
            elif not p.is_dir(): raise RecoveryError('Recovered directory changed.')
            found.add(rel)
    if found != set(entries) - {'.'}: raise RecoveryError('Recovered payload is incomplete.')


def clean_env():
    return {'PATH': '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
            'LANG': 'en_US.UTF-8', 'LC_ALL': 'en_US.UTF-8', 'TZ': 'UTC',
            'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null',
            'GIT_TERMINAL_PROMPT': '0', 'GIT_LFS_SKIP_SMUDGE': '1'}


def decrypt_archive(encrypted, key, destination):
    key = regular_file(key)
    if key.stat().st_uid != os.getuid() or key.stat().st_mode & 0o077:
        raise RecoveryError('Key file must be owned by you with mode 600. Never paste it into chat.')
    destination = absolute_path(destination)
    if destination.exists(): raise RecoveryError('Decryption refuses an existing output.')
    age = shutil.which('age', path=clean_env()['PATH'])
    if not age: raise RecoveryError('Install age first; see PRE-SETUP.md.')
    with open(destination, 'xb') as out:
        os.chmod(destination, 0o600)
        result = subprocess.run([age, '--decrypt', '-i', str(key), str(regular_file(encrypted))],
                                stdout=out, stderr=subprocess.PIPE, env=clean_env())
    if result.returncode:
        raise RecoveryError('Decryption failed. Partial output is private and will never be extracted. Check the key in your password manager.')


def run_logged(args, cwd, log, env=None):
    with open(log, 'xb') as out:
        os.chmod(log, 0o600)
        result = subprocess.run(args, cwd=cwd, env=env or clean_env(), stdout=out, stderr=out)
    if result.returncode:
        raise RecoveryError('Command failed; private log: ' + str(log))


def checkout_bundle(bundle, destination, commit, log):
    if not re.fullmatch('[a-f0-9]{40}', commit): raise RecoveryError('Invalid source revision.')
    destination = absolute_path(destination)
    if destination.exists(): raise RecoveryError('Checkout refuses an existing destination.')
    regular_file(bundle)
    destination.mkdir(mode=0o700)
    git = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.file.allow=always']
    commands = [git + ['init', '--quiet', str(destination)],
                git + ['bundle', 'verify', str(bundle)],
                git + ['fetch', '--no-tags', str(bundle), 'refs/heads/*:refs/remotes/recovery/*'],
                git + ['checkout', '--detach', commit],
                git + ['fsck', '--full']]
    with open(log, 'xb') as out:
        os.chmod(log, 0o600)
        for command in commands:
            result = subprocess.run(command, cwd=destination, env=clean_env(), stdout=out, stderr=out)
            if result.returncode: raise RecoveryError('Source checkout failed; see private log: ' + str(log))
    if (destination / '.git/objects/info/alternates').exists():
        raise RecoveryError('Checkout unexpectedly depends on another repository.')
    subprocess.run(git + ['config', 'core.hooksPath', '/dev/null'], cwd=destination, env=clean_env(), check=True)


def catalog():
    p = HERE / 'snapshot.json'
    return json.loads(p.read_text()), digest(p)


def check_inputs(directory, doc):
    directory = absolute_path(directory)
    for item in doc['archives']:
        print('Checking ' + item['id'] + ' archive...', flush=True)
        verify_archive(directory / item['filename'], item)
        print('PASS: ' + item['id'] + ' encrypted checksum', flush=True)


def remaining_space(root, doc, state):
    missing = [item for item in doc['archives'] if not (root / 'archives' / item['id']).exists()]
    if not missing and state.get('checkout'):
        return 16 * 2**20  # receipts/state only; verification itself is read-only
    payload = sum(item['bytes'] + item['expanded_bytes'] + MAX_MANIFEST for item in missing)
    return payload + 2 * 2**30 + (2**30 if not state.get('checkout') else 0)


def recover(inputs, destination, key, resume=False):
    doc, catalog_hash = catalog()
    inputs = absolute_path(inputs); destination = absolute_path(destination); key = regular_file(key)
    if destination in key.parents or destination in inputs.parents or destination == inputs:
        raise RecoveryError('Keep input archives and key outside the recovery destination.')
    # Initial gate precedes creation; resumptions size only the remaining writes.
    if resume: private_directory(destination)
    else:
        require_space(destination.parent, doc['minimum_free_bytes'])
        new_workspace(destination, catalog_hash)
    with workspace_lock(destination):
        state = read_state(destination, catalog_hash)
        if resume: require_space(destination, remaining_space(destination, doc, state))
        check_inputs(inputs, doc)
        for item in doc['archives']:
            target = destination / 'archives' / item['id']
            if target.exists():
                print('Rechecking recovered ' + item['id'] + '...', flush=True)
                verify_payload(target, item)
            else:
                attempt = destination / 'attempts' / (item['id'] + '-' + uuid.uuid4().hex)
                attempt.mkdir(mode=0o700)
                state['attempts'].append(str(attempt.relative_to(destination))); save_state(destination, state)
                decrypted = attempt / 'authenticated.tar.gz'
                print('Decrypting and verifying ' + item['id'] + '...', flush=True)
                decrypt_archive(inputs / item['filename'], key, decrypted)
                extracted = attempt / 'payload'
                extract_verified(decrypted, extracted, item)
                extracted.rename(target)
                # Retain decrypted transport and failed attempts. Never automatic cleanup.
            if item['id'] not in state['recovered']: state['recovered'].append(item['id'])
            save_state(destination, state)
        if state['checkout'] is None:
            attempt = destination / 'attempts' / ('source-' + uuid.uuid4().hex)
            attempt.mkdir(mode=0o700)
            fresh = attempt / 'application'
            checkout_bundle(destination / 'archives/base' / doc['source_bundle'], fresh, doc['source_commit'], attempt / 'checkout.log')
            if (destination / 'application').exists(): raise RecoveryError('Unrecorded application directory exists; stop for review.')
            fresh.rename(destination / 'application')
            state['checkout'] = doc['source_commit']; save_state(destination, state)
        validate_checkout(destination / 'application', doc['source_commit'], state.get('quarantined_environments', []))
        print('Verified files and source recovered. Database, application and external services are NOT restored.', flush=True)
        print('Next steps: ' + str(write_handoff(destination, doc)))


def status(root):
    _, h = catalog(); root = absolute_path(root); s = read_state(root, h)
    print('Recovery workspace: ' + str(root))
    print('Recorded archive recovery: ' + (', '.join(s['recovered']) or 'NOT_RUN'))
    print('Source checkout: ' + (s['checkout'] or 'NOT_RUN'))
    print('Dependencies: ' + s['dependencies'])
    print('Database / Auth / Storage / Edge / application: NOT_RESTORED by this installer')
    print('Google / email / AI / scraping / hosted deployment: NOT_TESTED')
    print('Recorded status is not a fresh payload integrity check. Resume rechecks extracted files.')


def dependency_env(runtime):
    private_directory(runtime)
    for name in ['tool-home', 'npm-cache', 'pip-cache']:
        p = runtime / name
        if not p.exists(): p.mkdir(mode=0o700)
        private_directory(p)
    empty = runtime / 'empty.npmrc'
    global_empty = runtime / 'global-empty.npmrc'
    for config_file in [empty, global_empty]:
        if not config_file.exists(): write_new(config_file, '')
        if regular_file(config_file).read_bytes(): raise RecoveryError('The isolated npm configuration is not empty.')
    env = clean_env()
    env.update({'HOME': str(runtime / 'tool-home'), 'NPM_CONFIG_USERCONFIG': str(empty),
                'NPM_CONFIG_GLOBALCONFIG': str(global_empty), 'NPM_CONFIG_CACHE': str(runtime / 'npm-cache'),
                'PIP_CACHE_DIR': str(runtime / 'pip-cache'), 'PYTHONNOUSERSITE': '1',
                'PIP_CONFIG_FILE': '/dev/null', 'PIP_DISABLE_PIP_VERSION_CHECK': '1',
                'CI': 'true', 'PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD': '1'})
    return env


def quarantine_environments(app, store):
    paths = []
    for directory in [app, app / 'bay-area-u15']:
        if not directory.is_dir(): continue
        for p in sorted(directory.glob('.env*')):
            if p.name.endswith(('.example', '.sample', '.template')): continue
            regular_file(p)
            rel = p.relative_to(app)
            target = store / rel
            if target.exists(): raise RecoveryError('Environment quarantine collision. Nothing overwritten.')
            target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            p.rename(target); target.chmod(0o600); paths.append(rel.as_posix())
    return paths


def validate_git_metadata(app, commit):
    metadata = app / '.git'
    if not metadata.is_dir() or metadata.is_symlink():
        raise RecoveryError('Application must be a standalone checkout.')
    for folder, dirs, files in os.walk(metadata, followlinks=False):
        if any((Path(folder) / n).is_symlink() for n in dirs + files):
            raise RecoveryError('Git metadata must not contain links.')
    if regular_file(metadata / 'HEAD').read_text().strip() != commit:
        raise RecoveryError('Recovery checkout is no longer at the recorded detached revision.')
    config = configparser.RawConfigParser(strict=True)
    config.read_string(regular_file(metadata / 'config').read_text())
    permitted = {'repositoryformatversion': {'0'}, 'filemode': {'true', 'false'}, 'bare': {'false'},
                 'logallrefupdates': {'true'}, 'ignorecase': {'true', 'false'},
                 'precomposeunicode': {'true', 'false'}, 'hookspath': {'/dev/null'}}
    if config.defaults() or any(s.lower() != 'core' for s in config.sections()):
        raise RecoveryError('Unexpected Git configuration; refusing to invoke Git.')
    for key, value in config.items('core'):
        if key.lower() not in permitted or value.lower() not in permitted[key.lower()]:
            raise RecoveryError('Unexpected Git setting; refusing to invoke Git.')
    for rel in ['objects/info/alternates', 'info/attributes', 'config.worktree', 'refs/replace', 'shallow', 'grafts', 'info/grafts']:
        if (metadata / rel).exists(): raise RecoveryError('Unexpected Git object/configuration indirection.')
    packed = metadata / 'packed-refs'
    if packed.exists() and 'refs/replace/' in regular_file(packed).read_text():
        raise RecoveryError('Git replacement references are not allowed.')


def validate_checkout(app, commit, quarantined=(), pristine=False):
    private_directory(app)
    validate_git_metadata(app, commit)
    env = clean_env()
    git = ['git', '--no-replace-objects', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.attributesfile=/dev/null']
    result = subprocess.run(git + ['fsck', '--full', '--no-reflogs'], cwd=app, env=env, capture_output=True)
    if result.returncode: raise RecoveryError('Git object integrity verification failed.')
    tree = subprocess.check_output(git + ['ls-tree', '-r', '-z', commit], cwd=app, env=env)
    tracked = set()
    for record in tree.split(b'\0'):
        if not record: continue
        meta, encoded_name = record.split(b'\t', 1)
        mode, kind, oid = meta.decode().split(); name = encoded_name.decode()
        if mode == '160000' and kind == 'commit' and INERT_GITLINKS.get(name) == oid:
            nested = app / name
            if nested.is_symlink() or nested.exists() and (not nested.is_dir() or any(nested.iterdir())):
                raise RecoveryError('Historical gitlink contains local work; it must remain inert.')
            continue
        if mode not in ['100644', '100755'] or kind != 'blob':
            raise RecoveryError('Tracked symlinks/submodules require review.')
        name = child_path(name); tracked.add(name)
        p = app / name
        if not p.exists() and name in quarantined:
            p = app.parent / 'quarantined-environments' / name
        p = regular_file(p)
        h = hashlib.sha1(b'blob ' + str(p.stat().st_size).encode() + b'\0')
        with open(p, 'rb') as f:
            for block in iter(lambda: f.read(1024 * 1024), b''): h.update(block)
        if h.hexdigest() != oid:
            raise RecoveryError('Tracked source content changed: ' + name)
    for name in ['.npmrc', 'bay-area-u15/.npmrc', '.gitmodules']:
        if (app / name).exists(): raise RecoveryError('Unexpected package/Git configuration requires review.')
    if pristine:
        for name in ['node_modules', 'bay-area-u15/node_modules']:
            if os.path.lexists(app / name): raise RecoveryError('Existing dependency directory must be preserved; choose a new checkout.')
        for folder, dirs, files in os.walk(app, followlinks=False):
            if Path(folder) == app: dirs[:] = [d for d in dirs if d != '.git']
            for name in dirs:
                if (Path(folder) / name).is_symlink(): raise RecoveryError('Unexpected directory link in checkout.')
            for name in files:
                if (Path(folder) / name).relative_to(app).as_posix() not in tracked:
                    raise RecoveryError('Untracked/ignored local work exists. Preserve it; use a new checkout.')


def handoff_text(root, doc):
    base = root / 'archives/base'
    app = root / 'application'
    main = root / 'archives/lovable' / doc['preferred_main_dump']
    analytics = base / doc['analytics_dump']
    guide = HERE / 'LOCAL-RESTORE.md'
    return f'''# Recovery handoff: {doc['snapshot']}

## Current boundary

Database, Auth, Storage, Edge Functions and the running application: **NOT RESTORED** by this installer.
External service operations: **NOT TESTED**. Source/dependency checks are not operation proof.

## Exact files on this Mac

- Fresh source: `{app}`
- Source revision: `{doc['source_commit']}`
- Latest main/Auth database, use this instead of the old export: `{main}`
- Expected main database SHA-256: `{doc['preferred_main_dump_sha256']}`
- Main capture metadata: `{root / 'archives/lovable/CAPTURE.json'}`
- Main table COPY inventory: `{root / 'archives/lovable/copy-inventory.private.json'}`
- Expected main Auth: {doc['expected_main_auth_users']} users, {doc['expected_main_auth_identities']} identities.
- Analytics database: `{analytics}`
- Expected analytics SHA-256: `{doc['analytics_dump_sha256']}`
- Analytics table counts: `{base / 'stage6-captures/analytics/table-counts.json'}`
- Actual storage bytes and inventory: `{base / 'stage6-captures/storage'}`
- Preserved local work, DO NOT overlay blindly: `{root / 'archives/supplement'}`
- Historical drill procedure: `{app / 'docs/recovery/STAGE4_DRILL.md'}`
- New-machine instructions: `{guide}`

## Safe next step

Have the restore operator read the two procedure files above. Provision a fresh dedicated local
Supabase stack and a separate analytics database. Record the actual new container, volume,
cluster identifier and pre-provisioned marker before any write. Use the existing read-only
`scripts/recovery/isolated-runtime.mjs` gate, adapting old identifiers rather than inventing them.
Never execute archived machine-specific scripts unchanged. Never use production URLs or run
`supabase db push`, reset, migration replay, ingest, or publish as a recovery test.

After restore, verify counts, user/access-grant integrity, Storage bytes, Grizzlies reports,
Edge Functions and PDF layout. Record PASS / FAIL / NOT TESTED separately in a new report.
Google login, real email, paid AI/scraping and production cutover need separate owner approval.

To display recorded installer status in Mac Terminal:

```sh
python3 {shlex.quote(str(HERE / 'restore.py'))} status --destination {shlex.quote(str(root))}
```
'''


def write_handoff(root, doc):
    path = root / ('RESTORE-NEXT-STEPS-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S') + '-' + uuid.uuid4().hex[:6] + '.md')
    write_new(path, handoff_text(root, doc))
    return path


def install(root, allow_downloads=False, python_path=None):
    if not allow_downloads: raise RecoveryError('Dependency downloads require explicit --allow-downloads consent.')
    doc, catalog_hash = catalog(); root = absolute_path(root)
    private_directory(root)
    with workspace_lock(root):
        s = read_state(root, catalog_hash)
        if s.get('checkout') != doc['source_commit'] or set(s.get('recovered', [])) != {'base', 'supplement', 'lovable'}:
            raise RecoveryError('Recover all three archives and source first.')
        if s['dependencies'] == 'RUNNING':
            raise RecoveryError('Prior dependency install was interrupted. Preserve this checkout; use a new destination or have an operator inspect it.')
        if s['dependencies'] == 'FAILED':
            raise RecoveryError('Prior dependency install failed. Review its private log; no blind overwrite/retry is permitted.')
        app = root / 'application'
        validate_checkout(app, doc['source_commit'], s.get('quarantined_environments', []), pristine=s['dependencies'] != 'PREPARED')
        if s['dependencies'] == 'PREPARED':
            print('Dependencies previously prepared. Not reinstalling or claiming application verification.'); return
        require_space(root, 10 * 2**30)
        selected = {}
        for command, version in [('node', 'v25.8.0'), ('npm', '11.11.0'), ('python3.12', 'Python 3.12.14')]:
            exe = str(absolute_path(python_path)) if command == 'python3.12' and python_path else shutil.which(command, path=clean_env()['PATH'])
            if not exe: raise RecoveryError('Missing ' + command + '; see PRE-SETUP.md.')
            observed = subprocess.check_output([exe, '--version'], env=clean_env(), text=True).strip()
            if observed != version:
                raise RecoveryError(f'Tested runtime is {command} {version}; installed version differs. Stop for a compatibility review; see PRE-SETUP.md.')
            selected[command] = exe
        runtime = root / ('dependency-run-' + uuid.uuid4().hex)
        runtime.mkdir(mode=0o700)
        env = dependency_env(runtime)
        quarantine = root / 'quarantined-environments'
        if not quarantine.exists(): quarantine.mkdir(mode=0o700)
        private_directory(quarantine)
        s['dependencies'] = 'RUNNING'; s['dependency_run'] = str(runtime.relative_to(root)); save_state(root, s)
        try:
            s['quarantined_environments'] = quarantine_environments(app, quarantine)
            save_state(root, s)
            steps = [
                ('frontend-dependencies', ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], app),
                ('worker-dependencies', ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], app / 'bay-area-u15'),
                ('python-venv', [selected['python3.12'], '-m', 'venv', str(runtime / 'python-venv')], runtime),
                ('python-dependencies', [str(runtime / 'python-venv/bin/python'), '-m', 'pip', '--isolated', 'install', '-r', str(app / 'bay-area-u15/ml/requirements.lock')], runtime),
                ('migration-audit', ['node', '--import', str(app / 'scripts/recovery/local-network-only.mjs'), str(app / 'scripts/recovery/migrations.mjs')], app),
                ('typecheck', ['node', str(app / 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', str(app / 'tsconfig.app.json')], runtime),
                ('isolated-frontend-build', ['node', str(HERE / 'build-local.mjs'), str(app), str(runtime)], runtime),
            ]
            for name, args, cwd in steps:
                print('Running ' + name + ' (details in private log)...', flush=True)
                run_logged(args, cwd, runtime / (name + '.log'), env)
                s.setdefault('dependency_checks', []).append(name); save_state(root, s)
            s['dependencies'] = 'PREPARED'; save_state(root, s)
            print('Dependency preparation passed. No application/database has been started.')
            print('Next steps: ' + str(write_handoff(root, doc)))
        except BaseException:
            s['dependencies'] = 'FAILED'; save_state(root, s)
            raise


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    p = sub.add_parser('check'); p.add_argument('--inputs', required=True)
    p = sub.add_parser('recover'); p.add_argument('--inputs', required=True); p.add_argument('--destination', required=True)
    p.add_argument('--key-file', required=True); p.add_argument('--resume', action='store_true')
    p = sub.add_parser('status'); p.add_argument('--destination', required=True)
    p = sub.add_parser('install'); p.add_argument('--destination', required=True); p.add_argument('--allow-downloads', action='store_true')
    p.add_argument('--python', help='Absolute path to tested Python 3.12.14 if not on the standard PATH')
    args = parser.parse_args()
    try:
        if args.command == 'check': check_inputs(args.inputs, catalog()[0])
        elif args.command == 'recover': recover(args.inputs, validate_destination(args.destination), args.key_file, args.resume)
        elif args.command == 'status': status(args.destination)
        elif args.command == 'install': install(args.destination, args.allow_downloads, args.python)
    except (RecoveryError, OSError, ValueError, KeyError, tarfile.TarError, configparser.Error) as e:
        print('STOP: ' + str(e), file=sys.stderr); return 1
    except KeyboardInterrupt:
        print('\nStopped. Inputs and previous work preserved. Resume explicitly.', file=sys.stderr); return 130
    return 0


if __name__ == '__main__': sys.exit(main())
