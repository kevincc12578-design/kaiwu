from hashlib import sha256
from io import BytesIO
from json import loads
from pathlib import Path
from sys import argv
from zipfile import ZipFile

from PIL import Image

root = Path(argv[1])
comparison = Path("docs/v37/evidence/D01/comparison")
with ZipFile(root / "D01.zip") as z:
    doc = loads(z.read("contracts/graphic.json"))["project"]
    assert [a["id"] for a in doc["assets"]] == ["source", "base", "top"]
    for a, name in zip(doc["assets"], ["original.png", "000.png", "001.png"]):
        assert z.read("assets/" + a["sha256"]) == (comparison / name).read_bytes()

with ZipFile(root / "edited.zip") as z:
    doc = loads(z.read("contracts/graphic.json"))["project"]
    for asset in doc["assets"]:
        raw = z.read("assets/" + asset["sha256"])
        assert sha256(raw).hexdigest() == asset["sha256"]
        image = Image.open(BytesIO(raw))
        image.load()
        if asset["id"].endswith(".6.image"):
            assert image.size == (50, 50), image.size
    text = next(l for l in doc["layers"] if l["kind"] == "text")
    assert loads(z.read("payloads/" + text["payloadRef"] + ".json"))["source"]["text"] == "新品发布会"

image = Image.open(root / "output.png").convert("RGB")
assert image.size == (480, 240)
assert image.getpixel((30, 40)) == (0, 0, 255)
assert image.getpixel((370, 55)) == (255, 204, 0)
print("Independent ZIP and PNG checks passed")
