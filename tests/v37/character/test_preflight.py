"""Synthetic L01 inputs only. No real assets or authorizations."""
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

CLI = Path(__file__).with_name("preflight.py")


def sample(mode="fixed", channel="local-demo"):
    uses = {"model": {"fixed": "display", "import": "import", "edit": "edit"}[mode],
            "texture": "render", "sdk": "run", "core": "run",
            "voice": "play", "font": "embed"}
    if mode == "edit":
        uses.update(source="edit-export", editor="author", texture="edit")
    assets = []
    grants = []
    for kind, use in uses.items():
        asset = dict(id="mock-" + kind, kind=kind, sourceRef="origin-" + kind,
                     licenseRef="license-" + kind, sha256=hashlib.sha256(kind.encode()).hexdigest())
        assets.append(asset)
        grants.append(dict(**asset, use=use, reviewRef="mock-review-" + kind,
                           status="APPROVED", validFrom="2026-01-01T00:00:00Z",
                           validTo="2099-01-01T00:00:00Z"))
    return (dict(schemaVersion="3.7.0", assets=assets),
            dict(schemaVersion="3.7.0", mode=mode, channel=channel,
                 product=dict(reviewRef="mock-product", status="APPROVED",
                              validFrom="2026-01-01T00:00:00Z", validTo="2099-01-01T00:00:00Z"),
                 grants=grants))


class CliTests(unittest.TestCase):
    def test_missing_voice_grant(self):
        manifest, ledger = sample()
        ledger["grants"] = [g for g in ledger["grants"] if g["kind"] != "voice"]
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name, data in [("manifest.json", manifest), ("ledger.json", ledger)]:
                (folder / name).write_text(json.dumps(data), encoding="utf-8")
            result = subprocess.run([sys.executable, "-X", "utf8", str(CLI),
                                     "manifest.json", "--ledger", "ledger.json",
                                     "--mode", "fixed", "--channel", "local-demo"],
                                    cwd=folder, capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("NEED_EVIDENCE mock-voice", json.loads(result.stdout)["errors"])

    def test_reopen_after_revocation(self):
        manifest, ledger = sample("edit", "offline-delivery")
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            for status, code in [("APPROVED", 0), ("REVOKED", 1), ("PENDING", 1)]:
                ledger["grants"][-1]["status"] = status
                (folder / "ledger.json").write_text(json.dumps(ledger), encoding="utf-8")
                result = subprocess.run([sys.executable, "-X", "utf8", str(CLI),
                                         "manifest.json", "--ledger", "ledger.json",
                                         "--mode", "edit", "--channel", "offline-delivery"],
                                        cwd=folder, capture_output=True, text=True, encoding="utf-8")
                self.assertEqual(result.returncode, code, result.stderr)
                report = json.loads(result.stdout)
                self.assertFalse(report["releaseAuthorized"])
                self.assertEqual(report["errors"], ["DENIED mock-editor"] if code else [])


class RightsTests(unittest.TestCase):
    def setUp(self):
        from preflight import check, timestamp
        self.now = timestamp("2026-12-12T00:00:00Z")
        self.check = check
        self.manifest, self.ledger = sample()
        self.model = self.ledger["grants"][0]

    def errors(self):
        return self.check(self.manifest, self.ledger, "fixed", "local-demo", self.now)

    def test_profiles(self):
        for mode in ("fixed", "import", "edit"):
            for channel in ("local-demo", "offline-delivery", "public-web"):
                self.assertEqual(self.check(*sample(mode, channel), mode, channel, self.now), [])

    def test_scope_escalation(self):
        for mode, channel in [("import", "local-demo"), ("edit", "local-demo"),
                              ("fixed", "public-web"), ("fixed", "offline-delivery")]:
            self.assertEqual(self.check(self.manifest, self.ledger, mode, channel, self.now),
                             ["DENIED mode/channel"])

    def test_wrong_use(self):
        self.model["use"] = "import"
        self.assertEqual(self.errors(), ["DENIED mock-model"])

    def test_asset_substitution(self):
        for key, value in [("sourceRef", "new"), ("licenseRef", "new"), ("sha256", "0"*64)]:
            with self.subTest(key=key):
                old = self.model[key]
                self.model[key] = value
                self.assertEqual(self.errors(), ["DENIED mock-model"])
                self.model[key] = old

    def test_missing_each_kind(self):
        for i in range(8):
            manifest, ledger = sample("edit")
            kind = manifest["assets"].pop(i)["kind"]
            ledger["grants"].pop(i)
            self.assertEqual(self.check(manifest, ledger, "edit", "local-demo", self.now),
                             ["NEED_EVIDENCE kind=" + kind])

    def test_duplicate_id(self):
        self.ledger["grants"].append(self.model)
        self.assertIn("DENIED duplicate mock-model", self.errors())

    def test_duplicate_key(self):
        from preflight import read_json
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "duplicate.json"
            path.write_text('{"status":"REVOKED","status":"APPROVED"}', encoding="utf-8")
            with self.assertRaises(ValueError):
                read_json(path)

    def test_expiry_exclusive(self):
        self.model["validTo"] = "2026-12-12T00:00:00Z"
        self.assertEqual(self.errors(), ["RECHECK_REQUIRED mock-model"])

    def test_start_inclusive(self):
        self.model["validFrom"] = "2026-12-12T00:00:00Z"
        self.assertEqual(self.errors(), [])
        self.model["validFrom"] = "2026-12-12T00:00:00.000001Z"
        self.assertEqual(self.errors(), ["RECHECK_REQUIRED mock-model"])

    def test_unknown_expiry(self):
        for value in (None, "forever", "2026-02-30T12:00:00Z", "2099-01-01"):
            self.model["validTo"] = value
            self.assertEqual(self.errors(), ["NEED_EVIDENCE mock-model"])

    def test_product_review(self):
        self.ledger["product"]["status"] = "PENDING"
        self.assertEqual(self.errors(), ["DENIED product"])
        self.ledger["product"]["reviewRef"] = ""
        self.assertEqual(self.errors(), ["NEED_EVIDENCE product"])

    def test_incomplete_grant(self):
        for key in tuple(self.model):
            value = self.model.pop(key)
            self.assertIn("NEED_EVIDENCE mock-model", self.errors())
            self.model[key] = value

    def test_unlisted_asset(self):
        self.manifest["assets"].pop()
        self.assertIn("DENIED unlisted mock-font", self.errors())

    def test_no_source_in_runtime(self):
        manifest, ledger = sample("edit")
        self.manifest["assets"].append(manifest["assets"][-2])
        self.ledger["grants"].append(ledger["grants"][-2])
        self.assertEqual(self.errors(), ["DENIED mock-source"])

    def test_malformed_inputs(self):
        for value in (None, [], 3, {}, " ", "a/b", "a\\b", "x"*129):
            self.manifest["assets"][0]["sourceRef"] = value
            self.assertIn("NEED_EVIDENCE assets[0]", self.errors())
        self.ledger["override"] = True
        self.assertEqual(self.errors(), ["NEED_EVIDENCE ledger"])


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(CLI.resolve().parent))
    unittest.main(verbosity=2)
