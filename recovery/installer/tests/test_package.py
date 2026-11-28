import importlib.util
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

P = Path(__file__).resolve().parents[1] / 'package.py'
spec = importlib.util.spec_from_file_location('bundle', P)
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)


class PackageTests(unittest.TestCase):
    def test_zip_is_allowlisted_reproducible_and_executable(self):
        with tempfile.TemporaryDirectory() as t:
            root = Path(t).resolve(); source = root / 'source'; source.mkdir()
            for name in b.FILES:
                p = source / name; p.parent.mkdir(parents=True, exist_ok=True); p.write_text('fixture ' + name)
            (source / 'RECOVERY-KEY-KEEP-PRIVATE.txt').write_text('NEVER DISTRIBUTE')
            (source / '.env').write_text('SECRET')
            a = root / 'a.zip'; z = root / 'b.zip'
            b.package(source, a); b.package(source, z)
            self.assertEqual(a.read_bytes(), z.read_bytes())
            with zipfile.ZipFile(a) as f:
                self.assertEqual(set(f.namelist()), {b.PREFIX + '/' + n for n in b.FILES} | {b.PREFIX + '/BUNDLE-SHA256.json'})
                index = json.loads(f.read(b.PREFIX + '/BUNDLE-SHA256.json'))
                for name, digest in index.items(): self.assertEqual(hashlib.sha256(f.read(b.PREFIX + '/' + name)).hexdigest(), digest)
                self.assertEqual((f.getinfo(b.PREFIX + '/Start-Restore.command').external_attr >> 16) & 0o777, 0o755)
            with self.assertRaises(FileExistsError): b.package(source, a)

    def test_packager_refuses_links_in_allowlist(self):
        with tempfile.TemporaryDirectory() as t:
            root = Path(t).resolve()
            for name in b.FILES:
                p = root / name; p.parent.mkdir(parents=True, exist_ok=True); p.write_text('safe')
            p = root / b.FILES[0]; p.unlink(); p.symlink_to('/etc/passwd')
            with self.assertRaises(ValueError): b.package(root, root / 'out.zip')


if __name__ == '__main__': unittest.main()
