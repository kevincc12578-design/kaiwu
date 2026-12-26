"""Run in the temporary output directory with independently specified job dimensions."""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "apps/workbench/src/v37/studio/print"))
from preflight import digest, inspect

report = {}
paper = Path("paper.pdf").read_bytes()
profile = digest(Path("source.icc").read_bytes())
job = dict(width=210, height=297, dpi=127, bleed=[3, 4, 3, 4], srgb=profile)
report["paper"] = inspect(paper, **job)
assert all(report["paper"]["checks"].values()), report
assert report["paper"]["pixels"] == [1090, 1515]
assert {"NO_TRAILER_ID", "NO_OUTPUT_INTENT", "PDFX_VERSION"} <= set(report["paper"]["blockers"])
with pymupdf.open(stream=paper, filetype="pdf") as doc:
    page = doc[0]
    page.get_pixmap(dpi=72).save("paper-proof.png")
    pix = page.get_pixmap(dpi=127, clip=page.bleedbox)
    rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
    for row in (2, -3):
        for col in (2, -3):
            assert np.max(abs(rgb[row, col].astype(int) - [226, 196, 137])) <= 2
    assert np.sum((rgb[:, :, 0] > 240) & (rgb[:, :, 2] < 30)) > 50  # orange focal point
    assert np.sum(rgb[790:1150, :, 0] < 170) > 4000  # gradient title
    doc.xref_set_key(page.xref, "BleedBox", "null")
    missing = doc.tobytes()
report["noBleed"] = inspect(missing, **job)
assert not report["noBleed"]["checks"]["BleedBox"]
with pymupdf.open(stream=paper, filetype="pdf") as doc:
    # Replace the profile with a different, parseable sRGB profile (creation year).
    raw = bytearray(doc.xref_stream(7))
    raw[24:26] = (2001 if raw[24:26] != b'\x07\xd1' else 2002).to_bytes(2, 'big')
    doc.update_stream(7, bytes(raw))
    mismatch = doc.tobytes()
report["wrongProfile"] = inspect(mismatch, **job)
assert not report["wrongProfile"]["checks"]["sourceProfile"]
try:
    inspect(mismatch, output_hash=digest(paper), **job)
    raise AssertionError("substitution accepted")
except ValueError as error:
    assert str(error) == "RECHECK_REQUIRED"
assert Path("paper.pdf").read_bytes() == paper
for name in ["normal", "blur", "wrong"]:
    report[name] = inspect(Path(name + ".pdf").read_bytes(), width=100, height=60,
                           bleed=[3, 4, 5, 6], dpi=254, target="KW37-F01")
    checks = report[name]["checks"]
    assert checks["qrExact"] == (name == "normal") and not checks["sourceProfile"]
    assert all(v for k, v in checks.items() if k not in ["qrExact", "sourceProfile"])
assert report["wrong"]["decoded"] == ["KW37-F02"]
assert report["blur"]["decoded"] in ([], [""])
assert all(not r["productionAllowed"] and not r["pdfX"]["certified"] for r in report.values())
cli = subprocess.run([sys.executable, "-B", str(Path(sys.path[0]) / "preflight.py"), "paper.pdf",
                      "--trim", "210", "297", "--bleed", "3", "4", "3", "4", "--dpi", "127",
                      "--srgb", profile, "--output-hash", digest(paper)], capture_output=True)
assert cli.returncode == 2 and json.loads(cli.stdout) == report["paper"]
Path("readback.json").write_text(json.dumps(report, indent=2)+"\n", encoding="utf8")
print("6 independent readbacks, substitution rejected, preflight CLI exit 2 (blocked)")
