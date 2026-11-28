#!/usr/bin/env python3
"""Deterministic allowlisted installer distribution; no private inputs bundled."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

PREFIX = 'GameChangrs-Guided-Installer-20261127'
FILES = ['README.md', 'PRE-SETUP.md', 'LOCAL-RESTORE.md', 'VERIFICATION.md', 'Start-Restore.command',
         'pre-setup.sh', 'restore.py', 'snapshot.json', 'build-local.mjs', 'package.py',
         'tests/test_restore.py', 'tests/test_package.py']


def package(source, output):
    data = {}
    for name in FILES:
        p = source / name
        if p.is_symlink() or not p.is_file() or any(parent.is_symlink() for parent in p.parents):
            raise ValueError('Package input must be an ordinary file: ' + name)
        data[name] = p.read_bytes()
    data['BUNDLE-SHA256.json'] = (json.dumps({n: hashlib.sha256(v).hexdigest() for n, v in data.items()}, indent=2) + '\n').encode()
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, content in sorted(data.items()):
            info = zipfile.ZipInfo(PREFIX + '/' + name, date_time=(2026, 11, 27, 12, 0, 0))
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith(('.sh', '.command')) else 0o100644) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, content)
    with zipfile.ZipFile(output) as z:
        if z.testzip() is not None: raise ValueError('ZIP verification failed')
        for name, content in data.items():
            if z.read(PREFIX + '/' + name) != content: raise ValueError('ZIP content verification failed')
    return hashlib.sha256(output.read_bytes()).hexdigest()


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('--output', required=True)
    args = p.parse_args()
    output = Path(args.output).expanduser().absolute()
    checksum = package(Path(__file__).resolve().parent, output)
    print(checksum + '  ' + output.name)
