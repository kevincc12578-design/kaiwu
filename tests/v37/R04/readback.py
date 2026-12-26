"""Exercise the built process using standalone files, including a relocated copy."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from PIL import Image, ImageDraw

exe = Path(os.environ.get("KAIWU_READBACK_BIN") or (Path("cpp/bin") / ("kaiwu-readback.exe" if os.name == "nt" else "kaiwu-readback")))
root = Path(tempfile.mkdtemp(prefix="R04-"))
exports = root / "exports"
exports.mkdir()
print(json.dumps({"directory": str(root), "reader": hashlib.sha256(exe.read_bytes()).hexdigest()}))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(label, directory, request, code):
    before = {p.name: digest(p) for p in directory.iterdir() if p.is_file()}
    result = subprocess.run([exe, directory], input=json.dumps(request).encode(),
                            capture_output=True, timeout=50)
    print(label, result.returncode, result.stdout.decode().strip(), flush=True)
    reply = json.loads(result.stdout)
    assert result.returncode == (0 if code == "OK" else 1) and reply["code"] == code
    assert before == {p.name: digest(p) for p in directory.iterdir() if p.is_file()}
    if code == "OK":
        assert reply["outputHash"] == request["outputHash"] and len(reply["rgbaHash"]) == 64
        assert (reply["width"], reply["height"]) == (96, 64)
    return reply


image = Image.new("RGB", (96, 64), "#164884")
ImageDraw.Draw(image).rectangle((10, 12, 39, 31), fill="#ffe169")
image.save(exports / "card.png")
image.save(exports / "card.jpg", quality=95)
svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64">'
       '<rect width="96" height="64" fill="#164884"/>'
       '<rect x="10" y="12" width="30" height="20" fill="#ffe169"/></svg>')
(exports / "card.svg").write_text(svg, encoding="utf-8")
relocated = root / "reopen"
shutil.copytree(exports, relocated)
pixels = hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest()
for ext, mime in [("svg", "svg+xml"), ("jpg", "jpeg"), ("png", "png")]:
    file = exports / ("card." + ext)
    expected = dict(file=file.name, width=96, height=64, mime="image/" + mime, outputHash=digest(file))
    reply = run(ext, exports, expected, "OK")
    if ext != "jpg":
        assert reply["rgbaHash"] == pixels
    assert run(ext + "-reopen", relocated, expected, "OK") == reply

run("wrong-size", exports, dict(expected, width=95), "SIZE_MISMATCH")
run("escape", exports, dict(expected, file="../reopen/card.png"), "DENIED")
run("self-approve", exports, dict(expected, approvalRef="me"), "INVALID_WIRE")
run("missing", exports, dict(expected, file="missing.png"), "NEED_EVIDENCE")
run("mime", exports, dict(expected, mime="image/jpeg"), "INVALID_WIRE")
file.write_bytes(file.read_bytes()[:-2])
run("replaced", exports, expected, "RECHECK_REQUIRED")
run("truncated", exports, dict(expected, outputHash=digest(file)), "INVALID_IMAGE")
file.write_bytes(file.read_bytes()[:8] + b"fake" + b"\0\0\0\0IEND\xaeB\x60\x82")
run("fake-png", exports, dict(expected, outputHash=digest(file)), "INVALID_IMAGE")
file = exports / "card.svg"
png = base64.b64encode((relocated / "card.png").read_bytes()).decode()
file.write_text(svg.replace("</svg>", f'<image width="96" height="64" href="data:image/png;base64,{png}"/></svg>'), encoding="utf-8")
assert run("embedded", exports, dict(expected, file=file.name, mime="image/svg+xml", outputHash=digest(file)), "OK")["rgbaHash"] == pixels
file.write_text(svg.replace("</svg>", '<image href="file:///private.png"/></svg>'), encoding="utf-8")
run("external", exports, dict(expected, file=file.name, mime="image/svg+xml", outputHash=digest(file)), "DENIED")
file.write_text(svg.replace("</svg>", '<image width="30" height="20" href="data:image/png;base64,YQ=="/></svg>'), encoding="utf-8")
run("broken-embedded-image", exports, dict(expected, file=file.name, mime="image/svg+xml", outputHash=digest(file)), "INVALID_IMAGE")
