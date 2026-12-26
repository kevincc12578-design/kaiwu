"""Independent local readback of one F01 review sheet. Never a release receipt."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

import cv2
import numpy as np
from PIL import ImageCms
import pymupdf

MM = 25.4 / 72


def digest(data):
    return sha256(data).hexdigest()


def mm(rect):
    return [round(x * MM, 4) for x in rect]


def near(actual, expected):
    return len(actual) == len(expected) and all(abs(a-b) <= .01 for a, b in zip(actual, expected))


def crop_marks(page, trim, media):
    x0, y0, x1, y1 = trim
    width, height = media[2:]
    lines = [mm((*item[1], *item[2])) for path in page.get_drawings()
             if path.get("stroke_opacity") == 1 and path.get("width", 0) > 0
             for item in path["items"] if item[0] == "l"]
    expected = [[x, a, x, b] for x in (x0, x1) for a, b in ((2, 8), (height-2, height-8))]
    expected += [[a, y, b, y] for y in (y0, y1) for a, b in ((2, 8), (width-2, width-8))]
    return all(any(near(line, mark) for line in lines) for mark in expected)


def x4_screen(doc):
    # Necessary conditions only. Even a document with every field still needs a
    # separate, trusted PDF/X-4 validator, bound to these bytes and job settings.
    xml = doc.get_xml_metadata()
    key = "{http://www.npes.org/pdfx/ns/id/}GTS_PDFXVersion"
    versions = []
    if xml:
        if "<!DOCTYPE" in xml or len(xml) > 1_000_000:
            raise ValueError("INVALID_METADATA")
        for node in ET.fromstring(xml).iter():
            if node.tag == key:
                versions.append(node.text)
            if key in node.attrib:
                versions.append(node.attrib[key])
    kind, intents = doc.xref_get_key(doc.pdf_catalog(), "OutputIntents")
    match = re.fullmatch(r"\[\s*(\d+) 0 R\s*\]", intents) if kind == "array" else None
    profile = None
    if match:
        ref = int(match[1])
        if doc.xref_get_key(ref, "S")[1] == "/GTS_PDFX":
            typ, dest = doc.xref_get_key(ref, "DestOutputProfile")
            if typ == "xref":
                profile = digest(doc.xref_stream(int(dest.split()[0])))
    return {"target": "PDF/X-4", "pdfVersion": doc.metadata["format"],
            "xmpVersions": versions, "outputIntentSha256": profile,
            "trailerId": doc.xref_get_key(-1, "ID")[0] == "array",
            "certified": False}


def inspect(data, *, width, height, bleed, dpi, output_hash=None, srgb=None, target=None):
    if output_hash is not None and digest(data) != output_hash:
        raise ValueError("RECHECK_REQUIRED")
    if not all(math.isfinite(x) and x >= 0 for x in [width, height, *bleed, dpi]):
        raise ValueError("INVALID_SIZE")
    t, r, b, l = bleed
    w, h = width+l+r, height+t+b
    if min(width, height) < 20 or dpi < 1 or max(w, h) > 5000 or (w+20)*(h+20)*(dpi/25.4)**2 > 50e6:
        raise ValueError("INVALID_SIZE")
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        if doc.needs_pass or doc.is_repaired or len(doc) != 1:
            raise ValueError("INVALID_PDF")
        page = doc[0]
        if page.rotation or doc.xref_get_key(page.xref, "UserUnit")[1] not in ("null", "1"):
            raise ValueError("UNSUPPORTED_PAGE")
        boxes = {name: mm(getattr(page, name.lower())) for name in
                 ("MediaBox", "CropBox", "TrimBox", "BleedBox")}
        media = [0, 0, w+20, h+20]
        expected = {"MediaBox": media, "CropBox": media,
                    "TrimBox": [10+l, 10+t, 10+l+width, 10+t+height],
                    "BleedBox": [10, 10, w+10, h+10]}
        checks = {key: doc.xref_get_key(page.xref, key)[0] == "array" and near(box, expected[key])
                  for key, box in boxes.items()}
        checks["bleedAllSides"] = min(bleed) > 0 and checks["TrimBox"] and checks["BleedBox"]
        checks["cropMarks"] = crop_marks(page, expected["TrimBox"], media)
        checks["flattenedNoFonts"] = not page.get_fonts() and not page.get_text().strip()
        images = page.get_images()
        if len(images) != 2 or any(im[2]*im[3] > 32_000_000 for im in images):
            raise ValueError("UNSUPPORTED_IMAGES")
        plates = [i for i in page.get_image_info(xrefs=True)
                  if near(mm(i["bbox"]), expected["BleedBox"])]
        if len(plates) != 1 or not plates[0]["xref"]:
            raise ValueError("PLATE_POSITION")
        plate = plates[0]
        pixels = [plate["width"], plate["height"]]
        checks["resolution"] = pixels == [math.floor(n*dpi/25.4+.5) for n in (w, h)]
        checks["rgb8"] = plate["colorspace"] == 3 and plate["bpc"] == 8
        # A BleedBox alone does not prove the art extends to it. Flag blank
        # outer edges for human review, including deliberately white designs.
        if all(checks[k] for k in expected):
            proof = page.get_pixmap(dpi=dpi, clip=page.bleedbox, colorspace=pymupdf.csRGB)
            rgb = np.frombuffer(proof.samples, dtype=np.uint8).reshape(proof.height, proof.width, 3)
            checks["inkAtEdges"] = min(rgb.shape[:2]) >= 4 and all(
                bool((edge < 250).any()) for edge in (rgb[1], rgb[-2], rgb[:, 1], rgb[:, -2]))
        else:
            checks["inkAtEdges"] = False
        space = doc.xref_get_key(plate["xref"], "ColorSpace")[1]
        match = re.fullmatch(r"\[\s*/ICCBased (\d+) 0 R\s*\]", space)
        icc = None
        if match:
            raw = doc.xref_stream(int(match[1]))
            if ImageCms.ImageCmsProfile(BytesIO(raw)).profile.xcolor_space != "RGB ":
                raise ValueError("ICC_SPACE")
            icc = digest(raw)
        checks["sourceProfile"] = bool(icc and icc == srgb)
        qr = None
        if target is not None:
            if not target or not all(checks[k] for k in expected):
                raise ValueError("INVALID_QR_SCOPE")
            # Scan only the finished trim, rendered from PDF content at job dpi.
            pix = page.get_pixmap(dpi=dpi, clip=page.trimbox, colorspace=pymupdf.csGRAY)
            gray = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
            ok, values, _, _ = cv2.QRCodeDetector().detectAndDecodeMulti(gray)
            qr = list(values) if ok else []
            checks["qrExact"] = qr == [target]
        x4 = x4_screen(doc)
        gaps = ["NO_PDFX_CERTIFICATE", "PRESS_PROFILE_UNVERIFIED", "NO_SIGNED_SAMPLE",
                "PRODUCTION_LICENSE_UNVERIFIED", "SAFE_CONTENT_UNVERIFIED"]
        if x4["pdfVersion"] != "PDF 1.6":
            gaps.append("PDF_VERSION")
        if x4["xmpVersions"] != ["PDF/X-4"]:
            gaps.append("PDFX_VERSION")
        if not x4["outputIntentSha256"]:
            gaps.append("NO_OUTPUT_INTENT")
        if not x4["trailerId"]:
            gaps.append("NO_TRAILER_ID")
        if target is not None:
            gaps.append("NO_PAPER_SCAN")
        return {"outputHash": digest(data), "readerHash": digest(Path(__file__).read_bytes()),
                "boxesMmTopLeft": boxes, "pixels": pixels, "dpi": dpi,
                "sourceIcc": icc, "decoded": qr, "checks": checks,
                "pdfX": x4, "blockers": gaps + [k for k, v in checks.items() if not v],
                "productionAllowed": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--trim", type=float, nargs=2, required=True)
    parser.add_argument("--bleed", type=float, nargs=4, required=True, help="top right bottom left (mm)")
    parser.add_argument("--dpi", type=int, required=True)
    parser.add_argument("--output-hash")
    parser.add_argument("--srgb", help="expected licensed sRGB source SHA-256")
    parser.add_argument("--target", help="approved single QR value")
    args = parser.parse_args()
    try:
        if args.file.stat().st_size > 128*1024*1024:
            raise ValueError("SIZE_LIMIT")
        report = inspect(args.file.read_bytes(), width=args.trim[0], height=args.trim[1],
                         bleed=args.bleed, dpi=args.dpi, output_hash=args.output_hash,
                         srgb=args.srgb, target=args.target)
    except Exception as error:
        print(json.dumps({"productionAllowed": False, "error": str(error)}))
        raise SystemExit(1)
    print(json.dumps(report, indent=2))
    raise SystemExit(2)  # A successful readback still blocks production.
