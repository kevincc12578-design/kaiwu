"""Negative checks use private copies of the pinned static fixture only."""
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reopen import PINS, device, sha, verify
from test_preflight import sample


class Readback(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.root = self.base / 'runtime'
        self.root.mkdir()
        with zipfile.ZipFile('docs/v37/evidence/L11/local-demo.zip') as archive:
            for entry in archive.namelist():
                if entry.startswith('runtime/'):
                    (self.root / Path(entry).name).write_bytes(archive.read(entry))
        self.read = lambda: verify(self.root, PINS['runtime'], 'static')
        self.read()

    def test_missing_and_extra(self):
        (self.root / 'private.txt').write_bytes(b'x')
        with self.assertRaisesRegex(ValueError, 'DENIED extra'):
            self.read()
        (self.root / 'guide.vtt').unlink()
        with self.assertRaisesRegex(ValueError, 'NEED_EVIDENCE'):
            self.read()

    def test_index_and_file_tamper(self):
        for name in ('index.html', 'guide.wav', 'manifest.json'):
            path = self.root / name
            data = path.read_bytes()
            path.write_bytes(bytes([data[0] ^ 1]) + data[1:])
            with self.assertRaisesRegex(ValueError, 'RECHECK_REQUIRED'):
                self.read()
            path.write_bytes(data)
        self.read()

    def test_device_rejects_static_revoked_and_relabelled(self):
        catalog, rights = sample('fixed', 'offline-delivery')
        assets, ledger = self.base / 'assets.json', self.base / 'ledger.json'
        assets.write_text(json.dumps(catalog))
        ledger.write_text(json.dumps(rights))
        args = (None, self.root, self.base, assets, ledger)
        with self.assertRaisesRegex(ValueError, 'DENIED route'):
            device(*args, *PINS['runtime'])
        manifest = self.root / 'manifest.json'
        obj = json.loads(manifest.read_bytes())
        obj.update(route='cubism', channel='offline-delivery', entry='cast/test.model3.json')
        manifest.write_text(json.dumps(obj))
        pins = (sha(manifest.read_bytes()), PINS['runtime'][1])
        with self.assertRaisesRegex(ValueError, 'DENIED item'):
            device(*args, *pins)
        rights['grants'][0]['status'] = 'REVOKED'
        ledger.write_text(json.dumps(rights))
        with self.assertRaisesRegex(ValueError, 'DENIED L01'):
            device(*args, *pins)


if __name__ == '__main__':
    unittest.main()
