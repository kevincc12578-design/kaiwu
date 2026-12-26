import json
from PIL import Image

with open("channels.json", encoding="utf-8") as stream:
    snapshots = json.load(stream)
for name, case in snapshots.items():
    r, c = case["report"], case["channel"]
    if name == "tiny":
        assert r["status"] == "UNSATISFIABLE"
        continue
    img = Image.open(name + ".png").convert("RGB")
    scale = c["dpi"] / 25.4 if c["unit"] == "mm" else 1
    assert img.size == (round(c["width"] * scale), round(c["height"] * scale))
    box, crop = r["image"], r["crop"]
    def position(axis, size, point):
        return round((box[axis] + (point - crop[axis]) * box[size] / crop[size]) * scale)
    point = position("x", "width", 720), position("y", "height", 40)
    assert img.getpixel(point) == (255, 64, 0)
    assert img.getpixel((0, 0)) == (226, 196, 137)
    t = r["title"]
    area = img.crop(tuple(round(n * scale) for n in (t["x"], t["y"], t["x"]+t["width"], t["y"]+t["height"])))
    assert len(area.getcolors(1000000)) > 50
    print(name, img.size, "focus", point)
