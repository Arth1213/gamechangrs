import hashlib
from contextlib import contextmanager
import importlib.util
import io
import json
import os
import pty
from pathlib import Path
import shutil
import select
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest

MODULE = Path(__file__).resolve().parents[1] / 'restore.py'
spec = importlib.util.spec_from_file_location('restore', MODULE)
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name).resolve()

    def tearDown(self):
        self.temp.cleanup()

    def fixture(self, extra=None, content=b'private fixture', declared=None):
        entries = [{'path': '.', 'type': 'directory', 'mode': 448},
                   {'path': 'data.txt', 'type': 'file', 'mode': 384,
                    'size': len(content), 'sha256': hashlib.sha256(declared or content).hexdigest()}]
        manifest = json.dumps({'entries': entries, 'bytes': len(content), 'fileCount': 1}).encode()
        archive = self.root / ('fixture-' + str(len(list(self.root.iterdir()))) + '.tar.gz')
        with tarfile.open(archive, 'w:gz') as tf:
            for name, data in [('data.txt', content), ('CONTENTS-SHA256.private.json', manifest)]:
                info = tarfile.TarInfo('./' + name); info.size = len(data)
                tf.addfile(info, io.BytesIO(data))
            if extra:
                tf.addfile(extra, io.BytesIO(b'x') if extra.isfile() else None)
        item = {'id': 'base', 'bytes': archive.stat().st_size, 'expanded_bytes': len(content),
                'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
                'manifest_sha256': hashlib.sha256(manifest).hexdigest()}
        return archive, item

    def test_hash_mismatch_stops_before_extraction(self):
        p, item = self.fixture(); p.write_bytes(p.read_bytes() + b'bad')
        with self.assertRaises(r.RecoveryError): r.verify_archive(p, item)
        self.assertFalse((self.root / 'out').exists())

    def test_archive_links_and_traversal_and_case_collisions_are_rejected(self):
        for name, kind in [('../escape', tarfile.REGTYPE), ('/escape', tarfile.REGTYPE),
                           ('./Data.txt', tarfile.REGTYPE), ('./link', tarfile.SYMTYPE),
                           ('./hard', tarfile.LNKTYPE), ('./device', tarfile.CHRTYPE),
                           ('./a/../../escape', tarfile.REGTYPE), ('./a\\b', tarfile.REGTYPE)]:
            with self.subTest(name=name):
                extra = tarfile.TarInfo(name); extra.type = kind; extra.linkname = '/etc/passwd'
                extra.size = 1 if kind == tarfile.REGTYPE else 0
                p, item = self.fixture(extra=extra)
                out = self.root / ('out-' + str(len(list(self.root.iterdir()))))
                with self.assertRaises(r.RecoveryError): r.extract_verified(p, out, item)
                self.assertFalse(out.exists())

    def test_correct_archive_recovers_private_files_and_detects_later_tampering(self):
        p, item = self.fixture(); out = self.root / 'out'
        r.extract_verified(p, out, item)
        self.assertEqual((out / 'data.txt').read_bytes(), b'private fixture')
        self.assertEqual(out.stat().st_mode & 0o777, 0o700)
        self.assertEqual((out / 'data.txt').stat().st_mode & 0o777, 0o600)
        r.verify_payload(out, item)
        (out / 'data.txt').write_bytes(b'tampered')
        with self.assertRaises(r.RecoveryError): r.verify_payload(out, item)

    def test_wrong_inner_manifest_and_wrong_content_do_not_certify_payload(self):
        p, item = self.fixture(); item['manifest_sha256'] = '0' * 64
        with self.assertRaises(r.RecoveryError): r.extract_verified(p, self.root / 'out', item)
        p, item = self.fixture(declared=b'something else')
        with self.assertRaises(r.RecoveryError): r.extract_verified(p, self.root / 'out2', item)

    def test_fresh_target_never_overwrites_and_symlinks_are_rejected(self):
        target = self.root / 'restore'; target.mkdir(); (target / 'mine').write_text('keep')
        with self.assertRaises(r.RecoveryError): r.new_workspace(target, 'test-catalog')
        self.assertEqual((target / 'mine').read_text(), 'keep')
        alias = self.root / 'alias'; alias.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(r.RecoveryError): r.new_workspace(alias / 'fresh', 'test-catalog')

    def test_workspace_cannot_be_created_inside_a_checkout_or_cloud_sync(self):
        (self.root / '.git').mkdir()
        with self.assertRaises(r.RecoveryError): r.new_workspace(self.root / 'fresh', 'test')
        (self.root / '.git').rmdir()
        cloud = self.root / 'OneDrive-Personal'; cloud.mkdir()
        with self.assertRaises(r.RecoveryError): r.new_workspace(cloud / 'fresh', 'test')

    def test_state_cannot_resume_in_copied_or_wrong_catalog_workspace(self):
        target = self.root / 'restore'; r.new_workspace(target, 'catalog-a')
        with self.assertRaises(r.RecoveryError): r.read_state(target, 'catalog-b')
        copied = self.root / 'copy'; shutil.copytree(target, copied)
        with self.assertRaises(r.RecoveryError): r.read_state(copied, 'catalog-a')

    def test_insufficient_space_is_hard_stop(self):
        with self.assertRaises(r.RecoveryError): r.require_space(self.root, 100, free_bytes=99)
        r.require_space(self.root, 100, free_bytes=100)

    @unittest.skipUnless(shutil.which('age') and shutil.which('age-keygen'), 'age tools required')
    def test_real_age_roundtrip_and_wrong_key_never_extracts(self):
        plain, item = self.fixture()
        key = self.root / 'key.txt'
        subprocess.run(['age-keygen', '-o', str(key)], check=True, capture_output=True)
        key.chmod(0o600)
        recipient = subprocess.check_output(['age-keygen', '-y', str(key)], text=True).strip()
        encrypted = self.root / 'fixture.age'
        subprocess.run(['age', '-r', recipient, '-o', str(encrypted), str(plain)], check=True)
        decrypted = self.root / 'decrypted.tar.gz'
        r.decrypt_archive(encrypted, key, decrypted)
        r.extract_verified(decrypted, self.root / 'success', item)
        wrong = self.root / 'wrong.txt'
        subprocess.run(['age-keygen', '-o', str(wrong)], check=True, capture_output=True)
        wrong.chmod(0o600)
        with self.assertRaises(r.RecoveryError):
            r.decrypt_archive(encrypted, wrong, self.root / 'failed.tar.gz')
        self.assertFalse((self.root / 'failed-output').exists())

    def test_checkout_uses_fixed_bundle_commit_not_latest_main(self):
        source = self.root / 'source'; source.mkdir()
        env = dict(os.environ, GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null')
        def git(*args):
            return subprocess.check_output(['git', '-c', 'user.name=Fixture', '-c',
                                           'user.email=fixture@example.invalid', *args], cwd=source, env=env, text=True).strip()
        git('init', '-q'); (source / 'hello.txt').write_text('first'); git('add', '.'); git('commit', '-qm', 'first')
        first = git('rev-parse', 'HEAD')
        (source / 'hello.txt').write_text('second'); git('commit', '-qam', 'second')
        bundle = self.root / 'source.bundle'; git('bundle', 'create', str(bundle), '--all')
        dest = self.root / 'checkout'
        r.checkout_bundle(bundle, dest, first, self.root / 'git.log')
        self.assertEqual((dest / 'hello.txt').read_text(), 'first')
        self.assertFalse((dest / '.git/objects/info/alternates').exists())
        with self.assertRaises(r.RecoveryError): r.checkout_bundle(bundle, dest, first, self.root / 'again.log')

    def test_install_cannot_start_network_without_explicit_consent(self):
        with self.assertRaises(r.RecoveryError): r.install(self.root / 'unused', False)
        self.assertFalse((self.root / 'unused').exists())

    def test_dependency_process_does_not_inherit_production_secrets_or_global_config(self):
        old = dict(os.environ)
        try:
            os.environ.update({'DATABASE_URL': 'postgres://production', 'NODE_OPTIONS': '--require=evil',
                               'NPM_CONFIG_USERCONFIG': '/private/secrets', 'PYTHONPATH': '/wrong',
                               'RESEND_API_KEY': 'should-not-leak', 'HTTP_PROXY': 'https://wrong'})
            env = r.dependency_env(self.root)
            for name in ['DATABASE_URL', 'NODE_OPTIONS', 'PYTHONPATH', 'RESEND_API_KEY', 'HTTP_PROXY']:
                self.assertNotIn(name, env)
            self.assertEqual(env['NPM_CONFIG_USERCONFIG'], str(self.root / 'empty.npmrc'))
            self.assertEqual(env['HOME'], str(self.root / 'tool-home'))
            self.assertEqual((self.root / 'empty.npmrc').read_bytes(), b'')
        finally:
            os.environ.clear(); os.environ.update(old)

    @unittest.skipUnless(shutil.which('npm'), 'npm required')
    def test_isolated_npm_config_actually_loads_without_double_loading(self):
        env = r.dependency_env(self.root)
        result = subprocess.run(['npm', 'config', 'get', 'registry'], cwd=self.root, env=env,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), 'https://registry.npmjs.org/')

    def test_environment_files_are_preserved_outside_checkout_not_loaded(self):
        app = self.root / 'application'; app.mkdir()
        (app / 'bay-area-u15').mkdir()
        (app / '.env').write_text('DATABASE_URL=do-not-load')
        (app / 'bay-area-u15/.env.example').write_text('example')
        store = self.root / 'quarantine'; store.mkdir(mode=0o700)
        paths = r.quarantine_environments(app, store)
        self.assertEqual(paths, ['.env'])
        self.assertFalse((app / '.env').exists())
        self.assertEqual((store / '.env').read_text(), 'DATABASE_URL=do-not-load')
        self.assertTrue((app / 'bay-area-u15/.env.example').exists())
        self.assertEqual(r.quarantine_environments(app, store), [])

    def test_handoff_uses_refreshed_lovable_dump_and_never_calls_app_ready(self):
        doc, _ = r.catalog()
        text = r.handoff_text(self.root, doc)
        self.assertIn('archives/lovable/gamechangrs_261128.backup', text)
        self.assertIn('archives/base/stage6-captures/analytics/database.backup', text)
        self.assertIn('NOT RESTORED', text)
        self.assertIn('14', text)

    def test_failed_subprocess_is_not_a_success_and_logs_are_private(self):
        log = self.root / 'failure.log'
        with self.assertRaises(r.RecoveryError):
            r.run_logged([sys.executable, '-c', 'raise SystemExit(4)'], self.root, log)
        self.assertEqual(log.stat().st_mode & 0o777, 0o600)

    @unittest.skipUnless(shutil.which('age') and shutil.which('age-keygen'), 'age tools required')
    def test_complete_three_archive_flow_resumes_failed_decryption_and_rechecks_tampering(self):
        inputs = self.root / 'inputs'; inputs.mkdir()
        source = self.root / 'source'; source.mkdir()
        def git(*args):
            return subprocess.check_output(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                                            *args], cwd=source, env=r.clean_env(), text=True).strip()
        git('init', '-q'); (source / 'app.txt').write_text('restored'); git('add', '.'); git('commit', '-qm', 'snapshot')
        commit = git('rev-parse', 'HEAD'); bundle = self.root / 'source.bundle'; git('bundle', 'create', str(bundle), '--all')
        key = self.root / 'key'; wrong = self.root / 'wrong'
        for p in [key, wrong]:
            subprocess.run(['age-keygen', '-o', str(p)], check=True, capture_output=True); p.chmod(0o600)
        recipient = subprocess.check_output(['age-keygen', '-y', str(key)], text=True).strip()
        doc = dict(r.catalog()[0], source_commit=commit, source_bundle='source.bundle', minimum_free_bytes=1, archives=[])
        for name in ['base', 'supplement', 'lovable']:
            data = bundle.read_bytes() if name == 'base' else b'private fixture'
            filename = 'source.bundle' if name == 'base' else 'data.txt'
            manifest = json.dumps({'entries': [{'path': '.', 'type': 'directory', 'mode': 448},
                {'path': filename, 'type': 'file', 'mode': 384, 'size': len(data), 'sha256': hashlib.sha256(data).hexdigest()}],
                'bytes': len(data), 'fileCount': 1}).encode()
            plain = inputs / (name + '.tar.gz')
            with tarfile.open(plain, 'w:gz') as tf:
                for n, content in [(filename, data), (r.MANIFEST, manifest)]:
                    info = tarfile.TarInfo('./' + n); info.size = len(content); tf.addfile(info, io.BytesIO(content))
            encrypted = inputs / (name + '.age')
            subprocess.run(['age', '-r', recipient, '-o', str(encrypted), str(plain)], check=True)
            doc['archives'].append({'id': name, 'filename': encrypted.name, 'bytes': encrypted.stat().st_size,
                'expanded_bytes': len(data), 'sha256': hashlib.sha256(encrypted.read_bytes()).hexdigest(),
                'manifest_sha256': hashlib.sha256(manifest).hexdigest()})
        original = r.catalog; r.catalog = lambda: (doc, 'fixture-catalog')
        destination = self.root / 'recovered'
        try:
            with self.assertRaises(r.RecoveryError): r.recover(inputs, destination, wrong)
            self.assertEqual(r.read_state(destination, 'fixture-catalog')['recovered'], [])
            r.recover(inputs, destination, key, resume=True)
            self.assertEqual((destination / 'application/app.txt').read_text(), 'restored')
            self.assertEqual(r.read_state(destination, 'fixture-catalog')['recovered'], ['base', 'supplement', 'lovable'])
            r.recover(inputs, destination, key, resume=True)
            (destination / 'application/app.txt').write_text('user changed source')
            with self.assertRaises(r.RecoveryError): r.recover(inputs, destination, key, resume=True)
            (destination / 'application/app.txt').write_text('restored')
            (destination / 'archives/lovable/data.txt').write_text('changed')
            with self.assertRaises(r.RecoveryError): r.recover(inputs, destination, key, resume=True)
        finally: r.catalog = original

    def tracked_fixture(self):
        app = self.root / 'application'; app.mkdir(mode=0o700)
        def git(*args):
            return subprocess.check_output(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                                            *args], cwd=app, env=r.clean_env(), text=True).strip()
        git('init', '-q'); (app / 'app.txt').write_text('original'); (app / '.gitignore').write_text('node_modules/\n')
        git('add', '.'); git('commit', '-qm', 'snapshot'); commit = git('rev-parse', 'HEAD'); git('checkout', '--detach', '-q', commit)
        return app, commit, git

    def test_first_install_refuses_existing_ignored_dependency_directories_and_links(self):
        app, commit, _ = self.tracked_fixture()
        modules = app / 'node_modules'; modules.mkdir(); (modules / 'user-work.txt').write_text('preserve')
        with self.assertRaises(r.RecoveryError): r.validate_checkout(app, commit, pristine=True)
        self.assertEqual((modules / 'user-work.txt').read_text(), 'preserve')

    def test_git_skip_worktree_cannot_conceal_changed_source(self):
        app, commit, git = self.tracked_fixture()
        git('update-index', '--skip-worktree', 'app.txt'); (app / 'app.txt').write_text('concealed edit')
        with self.assertRaises(r.RecoveryError): r.validate_checkout(app, commit)

    def test_preserved_legacy_gitlink_stays_inert_and_cannot_hide_executable_content(self):
        app, _, git = self.tracked_fixture()
        git('update-index', '--add', '--cacheinfo', '160000,2b3cfd957e3c2410c9fc44d4db383bf24d531afd,gamechangrs')
        git('commit', '-qm', 'legacy gitlink'); commit = git('rev-parse', 'HEAD')
        nested = app / 'gamechangrs'; nested.mkdir()
        r.validate_checkout(app, commit, pristine=True)
        (nested / 'package.json').write_text('{}')
        with self.assertRaises(r.RecoveryError): r.validate_checkout(app, commit, pristine=True)

    def test_git_filesystem_monitor_cannot_execute_during_validation(self):
        app, commit, git = self.tracked_fixture(); marker = self.root / 'executed'
        helper = self.root / 'helper.sh'; helper.write_text('#!/bin/sh\ntouch "' + str(marker) + '"\n'); helper.chmod(0o700)
        git('config', 'core.fsmonitor', str(helper))
        with self.assertRaises(r.RecoveryError): r.validate_checkout(app, commit)
        self.assertFalse(marker.exists())

    def test_public_restore_destination_is_only_direct_local_downloads_child(self):
        (self.root / 'Downloads').mkdir(); (self.root / 'Desktop').mkdir()
        r.validate_destination(self.root / 'Downloads/Fresh', account_home=self.root)
        for target in [self.root / 'Desktop/Fresh', self.root / 'Downloads/nested/Fresh', self.root / 'Fresh']:
            with self.assertRaises(r.RecoveryError): r.validate_destination(target, account_home=self.root)

    def test_resume_space_depends_on_remaining_work_not_original_requirement(self):
        root = self.root / 'recovery'; (root / 'archives/base').mkdir(parents=True)
        doc = {'minimum_free_bytes': 40 * 2**30, 'archives': [
            {'id': 'base', 'bytes': 8_000_000_000, 'expanded_bytes': 9_000_000_000},
            {'id': 'supplement', 'bytes': 500_000, 'expanded_bytes': 3_000_000}]}
        state = {'checkout': None}
        needed = r.remaining_space(root, doc, state)
        r.require_space(root, needed, free_bytes=4 * 2**30)
        (root / 'archives/supplement').mkdir(); state['checkout'] = 'a' * 40
        r.require_space(root, r.remaining_space(root, doc, state), free_bytes=100 * 2**20)

    def test_tar_file_reads_follow_archive_offsets_not_sorted_paths(self):
        files = [('z/deep.bin', b'z'), ('a.txt', b'a'), ('z/last.bin', b'b')]
        entries = [{'path': '.', 'type': 'directory', 'mode': 448}, {'path': 'z', 'type': 'directory', 'mode': 448}]
        entries += [{'path': n, 'type': 'file', 'mode': 384, 'size': len(data), 'sha256': hashlib.sha256(data).hexdigest()} for n, data in files]
        manifest = json.dumps({'entries': entries, 'bytes': 3, 'fileCount': 3}).encode()
        archive = self.root / 'ordered.tar.gz'
        with tarfile.open(archive, 'w:gz') as tf:
            d = tarfile.TarInfo('z'); d.type = tarfile.DIRTYPE; tf.addfile(d)
            for name, data in [*files, (r.MANIFEST, manifest)]:
                m = tarfile.TarInfo(name); m.size = len(data); tf.addfile(m, io.BytesIO(data))
        item = {'expanded_bytes': 3, 'manifest_sha256': hashlib.sha256(manifest).hexdigest()}
        original = tarfile.TarFile.extractfile; offsets = []
        def traced(tf, member):
            if member.name != r.MANIFEST: offsets.append(member.offset_data)
            return original(tf, member)
        tarfile.TarFile.extractfile = traced
        try: r.extract_verified(archive, self.root / 'out', item)
        finally: tarfile.TarFile.extractfile = original
        self.assertEqual(offsets, sorted(offsets))
        self.assertEqual(len(offsets), 3)

    def test_launcher_does_not_execute_inherited_python_startup_code(self):
        marker = self.root / 'startup-ran'
        (self.root / 'sitecustomize.py').write_text('from pathlib import Path\nPath(' + repr(str(marker)) + ').touch()\n')
        master, slave = pty.openpty()
        env = dict(os.environ, PYTHONPATH=str(self.root))
        proc = subprocess.Popen(['/bin/bash', str(MODULE.parent / 'Start-Restore.command')], stdin=slave, stdout=slave, stderr=slave, env=env)
        os.close(slave)
        try:
            end = time.monotonic() + 10; output = b''
            while time.monotonic() < end and b'Choose 0-6:' not in output:
                if select.select([master], [], [], 0.1)[0]: output += os.read(master, 4096)
            self.assertIn(b'Choose 0-6:', output)
            os.write(master, b'0\n'); proc.wait(timeout=5)
            self.assertFalse(marker.exists())
        finally:
            if proc.poll() is None: proc.kill(); proc.wait()
            os.close(master)

    def test_install_reads_state_after_acquiring_lock_not_before(self):
        app, commit, _ = self.tracked_fixture()
        destination = self.root / 'restore'; r.new_workspace(destination, 'fixture-catalog')
        app.rename(destination / 'application')
        doc = dict(r.catalog()[0], source_commit=commit)
        old_catalog, old_lock = r.catalog, r.workspace_lock
        @contextmanager
        def another_operation_finished_before_lock(root):
            state = r.read_state(root, 'fixture-catalog')
            state.update(checkout=commit, recovered=['base', 'supplement', 'lovable'], dependencies='PREPARED')
            r.save_state(root, state)
            yield
        r.catalog = lambda: (doc, 'fixture-catalog'); r.workspace_lock = another_operation_finished_before_lock
        try:
            r.install(destination, True)
            self.assertEqual(r.read_state(destination, 'fixture-catalog')['dependencies'], 'PREPARED')
        finally: r.catalog, r.workspace_lock = old_catalog, old_lock


if __name__ == '__main__': unittest.main()
