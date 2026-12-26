"""Independent checks on the downloaded sample, input, protected regions and recordings."""
import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageChops

root = Path(sys.argv[1])
files = json.loads((root / "outputs.json").read_text("utf8"))
proof = json.loads((root / "trial.json").read_text("utf8"))
if sys.flags.optimize:
    raise RuntimeError("run with assertions enabled")
assert len(files) == 6
assert proof["jobs"] == {"records": [], "assets": []}
assert proof["denials"]["zipAccess"] == {"status": 403, "code": "DENIED"}
assert len(proof["sessions"]) == 4
assert all(not s["external"] and not s["modelRequests"] for s in proof["sessions"])


def digest(data):
    return hashlib.sha256(data).hexdigest()


images = []
original = (root / "lamp.png").read_bytes()
assert digest(original) == proof["product"]
for receipt in files:
    path = root / "delivery" / receipt["file"]
    assert digest(path.read_bytes()) == receipt["outputHash"]
    if path.suffix == ".zip":
        with zipfile.ZipFile(path) as archive:
            assert archive.testzip() is None
            entries = json.loads(archive.read("manifest.json"))["entries"]
            assert len(entries) + 1 == len(set(archive.namelist())) == len(archive.namelist())
            for item in entries:
                raw = archive.read(item["path"])
                assert len(raw) == item["bytes"] and digest(raw) == item["sha256"]
            assert archive.read("assets/" + proof["product"]) == original
            project = json.loads(archive.read("contracts/graphic.json"))["project"]
            assert project["identity"] == receipt["identity"] and not project["unresolved"]
            values = {layer["id"]: archive.read("payloads/" + layer["payloadRef"] + ".utf8").decode()
                      for layer in project["layers"]}
            assert values == {"product.hero": proof["product"], "brand.mark": "橙屿造物",
                              "event.booth": "D-18", "event.date": "03.19", "accent": "#db5428",
                              "event.title": {6: "一盏春光", 7: "一盏春光 · 加场"}[project["identity"]["revision"]]}
    else:
        assert receipt["code"] == "OK" and (receipt["width"], receipt["height"]) == (1080, 600)
        if path.suffix == ".png":
            images.append(Image.open(path).convert("RGBA"))

diff = ImageChops.difference(*images)
box = diff.getbbox(alpha_only=False)
assert box and box[0] >= 54 and box[1] >= 184 and box[2] <= 600 and box[3] <= 276
regions = {"brand.mark": (54, 48, 594, 88), "product.hero": (650, 64, 1024, 534),
           "event.booth": (54, 492, 594, 537)}
for area in regions.values():
    assert not diff.crop(area).getbbox(alpha_only=False)
    assert any(lo != hi for lo, hi in images[0].crop(area).getextrema())

videos = {}
for chapter in [s["chapter"] for s in proof["sessions"]] + ["03-stale-review"]:
    path = root / (chapter + ".webm")
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-f", "null", "-"], check=True)
    videos[path.name] = digest(path.read_bytes())
result = {"videos": videos, "unchanged": regions, "pngDiff": box}
(root / "verification.json").write_text(json.dumps(result, indent=2), "utf8")
print(result)
