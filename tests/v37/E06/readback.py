"""Run at the repo root after building kaiwu-readback. No network or service."""
from hashlib import sha256
from pathlib import Path
import io
import json
import os
import shutil
import subprocess
import tempfile
import zipfile

import cv2
import numpy as np
from PIL import Image, ImageFilter

root = Path(tempfile.mkdtemp(prefix="E06-"))
reader = Path(os.environ.get("KAIWU_READBACK_BIN") or (Path("cpp/bin") / ("kaiwu-readback.exe" if os.name == "nt" else "kaiwu-readback")))
src = Path("docs/v37/evidence/C07")
pins = json.loads((src / "result.json").read_bytes())
print(root, flush=True)


def digest(data):
    return sha256(data).hexdigest()


def read(name, mime, code, expected=None):
    path = root / name
    before = path.read_bytes()
    request = dict(file=name, mime=mime, width=640, height=320, outputHash=expected or digest(before))
    result = subprocess.run([reader, root], input=json.dumps(request).encode(),
                            capture_output=True, timeout=60)
    reply = json.loads(result.stdout)
    assert path.read_bytes() == before
    assert result.returncode == (0 if code == "OK" else 1) and reply["code"] == code, reply
    print(name, result.returncode, reply, flush=True)
    return dict(exit=result.returncode, reply=reply)


def decode(path):
    with Image.open(path) as im:
        assert im.size == (640, 320)
        return cv2.QRCodeDetector().detectAndDecode(np.array(im.convert("RGB")))[0]


archive = shutil.copyfile(src / "moved/source.zip", root / "source.zip")
assert digest(archive.read_bytes()) == pins["moved/source.zip"]["sha256"]
with zipfile.ZipFile(archive) as z:
    entries = json.loads(z.read("manifest.json"))["entries"]
    assert len(z.namelist()) == len(entries) + 1
    for e in entries:
        data = z.read(e["path"])
        assert len(data) == e["bytes"] and digest(data) == e["sha256"]
    project = json.loads(z.read("contracts/graphic.json"))["project"]
    original = project["assets"][0]["sha256"]
    image = z.read("assets/" + original)
    assert digest(image) == original
    with Image.open(io.BytesIO(image)) as im:
        im.load()
        size = im.size

out = dict(reader=digest(reader.read_bytes()), original=original, pixels=size,
           archive=digest(archive.read_bytes()))
for ext, mime in [("png","image/png"), ("jpg","image/jpeg"), ("svg","image/svg+xml")]:
    name = "normal-out." + ext
    shutil.copyfile(src / name, root / name)
    out[ext] = read(name, mime, "OK", pins[name]["sha256"])

png = root / "normal-out.png"
with Image.open(png) as im:
    assert digest(im.convert("RGBA").tobytes()) == out["png"]["reply"]["rgbaHash"]
    im.filter(ImageFilter.GaussianBlur(12)).save(root / "blur.png")
out["target"] = decode(png)
out["blurTarget"] = decode(root / "blur.png")
assert out["target"] == "KW37-C07" and not out["blurTarget"]
out["blur"] = read("blur.png", "image/png", "OK")
out["swap"] = read("blur.png", "image/png", "RECHECK_REQUIRED", pins[png.name]["sha256"])
(root / "link.svg").write_bytes(b'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><image href="lost.png"/></svg>')
out["link"] = read("link.svg", "image/svg+xml", "DENIED")
(root / "readback.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf8")
