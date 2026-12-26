import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location("probe", ROOT / "scripts/v37/providers/probe.py")
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


class Offline(unittest.TestCase):
    def test_reopen_receipt(self):
        file = ROOT / "docs/v37/evidence/A07/probe.json"
        report = json.loads(file.read_bytes())
        self.assertEqual(report["capabilities"], p.matrix(report["pathTool"]))
        self.assertEqual(report["pathTool"]["status"], "VERSION_OLD")
        self.assertEqual(report["pathTool"]["checks"]["nano3"]["status"], "MODEL_UNKNOWN")
        self.assertEqual(report["trial"]["install"]["status"], "PACKAGE_UNAVAILABLE")
        self.assertEqual(len(report["capabilities"]), 4)
        self.assertNotIn("Users", str(report))

    def test_malformed(self):
        for raw in (b"{}", b"non-json", b"null", b"[]", b"false", b"\xff"):
            for key in p.CHECKS:
                self.assertEqual(p.parse(key, 0, raw)["status"], "INVALID_RESPONSE")

    def test_mismatched_model(self):
        self.assertEqual(p.parse("nano3", 0, b'{"name":"nano2"}')["status"], "INVALID_RESPONSE")

    def test_denied_redacted(self):
        raw = b'{"error":{"class":"Forbidden","detail":"secret"}}'
        self.assertEqual(p.parse("nano3", 1, raw), {"status": "DENIED"})

    def test_missing(self):
        self.assertEqual(p.inventory(None, ".")["status"], "TOOL_MISSING")

    @patch.object(subprocess, "run", side_effect=subprocess.TimeoutExpired("gflow", 15))
    def test_timeout_no_retry(self, invoke):
        self.assertEqual(p.inventory("gflow", ".")["status"], "TIMEOUT")
        invoke.assert_called_once()

    @patch.object(subprocess, "run")
    def test_pin_mismatch(self, invoke):
        invoke.return_value = subprocess.CompletedProcess([], 0, b"gflow, version 0.114.0")
        self.assertEqual(p.inventory("gflow", ".", p.PIN)["status"], "PIN_MISMATCH")
        invoke.assert_called_once()

    @patch.object(subprocess, "run")
    def test_advertisement_cannot_grant_access(self, invoke):
        invoke.side_effect = [subprocess.CompletedProcess([], 0, data) for data in (
            b"gflow, version 0.117.0",
            b"Commands:\n  gen  Generate\n  layers  Split\n  svg  Vector",
            b'{"schema":1,"capabilities":{"generate.image":"yes","reconcile":"yes","idempotent_submit":"yes"}}')]
        with patch.dict(p.os.environ, {"OPENAI_API_KEY": "secret"}):
            tool = p.inventory("gflow", ".", p.PIN)
        self.assertEqual([c.args[0][1:] for c in invoke.call_args_list],
                         [["--version"], ["image", "--help"], ["capabilities", "--json"]])
        self.assertNotIn("OPENAI_API_KEY", invoke.call_args.kwargs["env"])
        self.assertEqual(tool["checks"]["catalog"]["status"], "OK")
        rows = p.matrix(tool)
        self.assertEqual(rows[2]["toolSupport"], "LISTED_ONLY")
        for row in rows:
            self.assertEqual(row["release"], "NEED_EVIDENCE")
            self.assertEqual(row["execution"], "NOT_RUN")
            self.assertEqual(row["plan"], "UNVERIFIED")
            self.assertFalse(row["autoRetry"])
