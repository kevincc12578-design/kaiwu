"""Independent V07/GD05 readback. Run on a fresh E05_OUTPUT directory."""
import base64
import hashlib
import io
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image


def compare(board, line, size):
    n = line - 1
    expected = dict(name=f"样品 & {n}", model=f"KW-{n:03}", date="2026-12-13",
                    parameter=f"{n} mm", sku=f"P{n:02}")
    texts = board.findall(".//{*}text")
    actual = {t.attrib["id"]: t.text for t in texts}
    assert len(texts) == len(actual) == len(expected)
    return [(line, size, k, v, actual.get(k)) for k, v in expected.items() if actual.get(k) != v]


def verify(root):
    first, last = [json.loads((root / f"{k}.json").read_bytes()) for k in ("first", "last")]
    assert len(first) == len(last) == len(list(root.glob("*.svg"))) == 60
    assert len({i["requestId"] for i in last}) == 60
    assert len({i["output"]["sha256"] for i in last}) == 60
    sizes = {"wide": (1280, 720), "portrait": (720, 1280), "square": (960, 960)}
    assert {(i["line"], i["size"]["id"]) for i in last} == {
        (line, size) for line in range(2, 22) for size in sizes}
    report = ["line,size,first,firstSha256,final,finalSha256,retries"]
    differences = []
    for a, b in zip(first, last, strict=True):
        line, size = b["line"], b["size"]["id"]
        sha = b["output"]["sha256"]
        assert a["requestId"] == b["requestId"] and b["state"] == "DONE"
        assert a["retries"] == 0 and b["retries"] == int(line == 8)
        if line == 8:
            assert a["state"] == "MISSING_PARAMETER" and "output" not in a
        else:
            assert a == b
        old = a.get("output", {}).get("sha256", "")
        report.append(f"{line},{size},{a['state']},{old},DONE,{sha},{b['retries']}")
        data = (root / f"{line}-{size}.svg").read_bytes()
        assert hashlib.sha256(data).hexdigest() == sha
        board = ET.fromstring(data)
        assert board.tag == "{http://www.w3.org/2000/svg}svg"
        assert board.get("data-line") == str(line) and board.get("data-size") == size
        assert tuple(int(board.attrib[k]) for k in ("width", "height")) == sizes[size]
        assert compare(board, line, size) == []
        images = board.findall("{*}image")
        assert [im.get("id") for im in images] == ["logo", "photo", "qr"]
        for im, pixel in zip(images, (15, 130, 80), strict=True):
            raw = base64.b64decode(im.attrib["href"].split(",")[1], validate=True)
            with Image.open(io.BytesIO(raw)) as png:
                assert png.format == "PNG" and png.getpixel((0, 0)) == pixel
        # Negative controls in memory only, never edit a source board.
        if line == 2 and size in ("wide", "portrait"):
            field, wrong = ("model", "KW-009") if size == "wide" else ("date", "2026-12-12")
            board.find(f".//*[@id='{field}']").text = wrong
            differences.extend(compare(board, line, size))
    assert differences == [(2, "wide", "model", "KW-001", "KW-009"),
                           (2, "portrait", "date", "2026-12-13", "2026-12-12")]
    (root / "manifest.csv").write_text("\n".join(report) + "\n", encoding="utf-8")
    print("60 SVG, 180 PNG, 57 unchanged, 3 retried", differences)


if __name__ == "__main__":
    verify(Path(sys.argv[1]))