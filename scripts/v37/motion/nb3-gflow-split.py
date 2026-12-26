"""Split authorized artwork via gflow image layers. --dry-run never launches gflow."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from itertools import combinations
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
from uuid import uuid4
from types import SimpleNamespace

import cv2
import numpy as np
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
qa = SimpleNamespace(**runpy.run_path(str(HERE / "sift-register-qa.py")))
VERSION = "3.7.6-nb3-pack"
LAYER_FORMATS = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP"}
EYES = ("eye_sclera", "eye_iris", "eye_highlight", "eye_upper_lash", "eye_lower_lash")
ROUNDS = {
    "p1_body": ("background", "rear_hair", "body", "head", "hair", "headwear"),
    "p2_face": ("context", "face_base", "mouth", "eyes", "brow"),
    "p3_hair": ("context", "hair_shadow_patch", "hair_side_l", "hair_side_r", "hair_front"),
    "p4_eyes": ("context", *EYES),
}
ORDER = ("background", "rear_hair", "hair_shadow_patch", "body", "face_base", "mouth",
         *EYES, "brow", "hair_side_l", "hair_side_r", "hair_front", "headwear")
ANCHORS = {"p1_body": ("body", "head"), "p2_face": ("face_base",),
           "p3_hair": (), "p4_eyes": ("eye_sclera", "eye_iris")}


class SplitError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise SplitError("INVALID_ARGUMENT", message)


def arguments():
    cli = Parser(allow_abbrev=False, description=__doc__)
    cli.add_argument("--image", required=True, type=Path)
    cli.add_argument("--out-dir", required=True)
    cli.add_argument("--project", default=os.getenv("GFLOW_PROJECT"))
    cli.add_argument("--profile", default=os.getenv("GFLOW_PROFILE"))
    cli.add_argument("--gflow-stub", type=Path)
    cli.add_argument("--concurrency", type=int, choices=(1, 2), default=1)
    cli.add_argument("--stage", choices=("all", *ROUNDS), default="all")
    for flag in ("dry-run", "json", "resume", "match-source-lighting"):
        cli.add_argument("--" + flag, action="store_true")
    hair = cli.add_mutually_exclusive_group()
    hair.add_argument("--no-rear-hair", action="store_true")
    hair.add_argument("--auto-fill-rear-hair", action="store_true")
    hair.add_argument("--strict-rear-hair", action="store_true")
    args = cli.parse_args()
    args.auto_fill_rear_hair = not (args.strict_rear_hair or args.no_rear_hair)
    if not args.out_dir.strip():
        cli.error("Empty output directory")
    for value in (args.project, args.profile):
        if value and (not value.strip() or value.lstrip().startswith("--") or "\0" in value):
            cli.error("Invalid project or profile")
    args.out_dir = Path(args.out_dir).resolve()
    return args


def decode(path, *, source=False):
    try:
        with Image.open(path) as image:
            if not source and image.format != LAYER_FORMATS.get(path.suffix.lower()):
                raise ValueError("Unsupported or mismatched layer format")
            if min(image.size) < 8 or image.width * image.height > 80_000_000:
                raise ValueError("Unsupported dimensions")
            rgba = ImageOps.exif_transpose(image).convert("RGBA")
            if source and not rgba.getbbox():
                raise ValueError("Transparent source")
            return rgba
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise SplitError("INVALID_IMAGE", f"Cannot decode {path}: {exc}") from exc


def executable(stub):
    if stub is not None:
        path = stub.resolve()
        if path.is_file() and path.suffix.lower() == ".py":
            return [sys.executable, "-B", str(path)]
    else:
        path = Path(os.getenv("GFLOW_BIN") or shutil.which("gflow") or Path.home() / ".local/bin/gflow.exe")
    if not path.is_file():
        raise SplitError("GFLOW_NOT_FOUND", f"Missing executable: {path}")
    return [str(path)]


def extract(args, stage, source, folder):
    prompt = (HERE / "prompts" / (stage + ".txt")).read_text(encoding="utf-8").strip()
    folder.mkdir()
    argv = [*executable(args.gflow_stub), "image", "layers", source, "--prompt", prompt, "--out-dir", folder, "--json"]
    for flag, value in (("--project", args.project), ("--profile", args.profile)):
        if value:
            argv.extend([flag, value])
    try:
        proc = subprocess.run(argv, capture_output=True, encoding="utf-8", errors="replace", timeout=360)
    except FileNotFoundError as exc:
        raise SplitError("GFLOW_NOT_FOUND", str(exc)) from exc
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise SplitError("GFLOW_FAILED", f"{stage}: {type(exc).__name__}") from exc
    try:
        result = json.loads(proc.stdout)
    except ValueError:
        result = {}
    if (proc.returncode or not isinstance(result, dict) or result.get("error") or
            result.get("ok") is False or result.get("status") in ("failed", "error") or not result):
        if re.search(r"auth|sign.?in|login|expired|\b40[13]\b|cookie|登录|鉴权",
                     proc.stderr + proc.stdout, re.I):
            raise SplitError("GFLOW_AUTH_EXPIRED", f"{stage}: check gflow profile authentication")
        raise SplitError("GFLOW_FAILED", f"{stage}: invalid gflow response (exit {proc.returncode})")
    return parse_layers(stage, folder, result)


def parse_layers(stage, folder, result):
    rows = result.get("layers")
    if not isinstance(rows, list) or len(rows) < 2:
        raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"{stage}: at least two layers required")
    base = local_path(folder, result.get("folder") or ".")
    paths = {}
    labels = {}
    for i, row in enumerate(rows):
        index = row.get("index", i) if isinstance(row, dict) else i
        name = row.get("path") if isinstance(row, dict) else row
        if type(index) is not int or index < 0 or index in paths:
            raise SplitError("INVALID_LAYER", f"{stage}: invalid layer index")
        path = local_path(base, name)
        if path in paths.values() or not path.is_file() or path.suffix.lower() not in LAYER_FORMATS:
            raise SplitError("INVALID_LAYER", f"{stage}: missing, unsupported or duplicate layer {index}")
        paths[index] = path
        label = row.get("name") if isinstance(row, dict) else None
        labels[index] = label if label in ROUNDS[stage] else None
    order = sorted(paths)
    raw = [decode(paths[i]) for i in order]
    if any(im.size != raw[0].size for im in raw):
        raise SplitError("INVALID_LAYER", f"{stage}: inconsistent layer dimensions")
    mapped, warnings = classify(stage, raw, [labels[i] for i in order])
    return mapped, warnings, [paths[i].relative_to(folder).as_posix() for i in order]


def recover_raw(folder, stage, identity, source):
    """Rebuild a missing/invalid registration without repeating a completed download."""
    raw = local_path(folder, "raw")
    if not raw.is_dir():
        return None
    result = local_path(folder, "stage-result.json")
    if result.is_file():
        previous = json.loads(result.read_text(encoding="utf-8"))
        if any(previous.get(k) != v for k, v in identity.items()):
            return None
    saved_input = local_path(folder, "input.png")
    if saved_input.exists() and not np.array_equal(np.asarray(decode(saved_input)), np.asarray(source)):
        return None
    for parent in (folder, raw):
        log = local_path(parent, "gflow_out.json")
        if log.is_file():
            data = json.loads(log.read_text(encoding="utf-8-sig"))
            # Exported logs contain absolute paths on the original host. Never
            # follow these or the recorded output directory outside this copy.
            rows = []
            for i, row in enumerate(data.get("layers", [])):
                item = dict(row) if isinstance(row, dict) else dict(path=row)
                name = item.get("path")
                if not isinstance(name, str):
                    raise SplitError("INVALID_LAYER", f"{stage}: missing cached path {i}")
                item["path"] = Path(name).name
                rows.append(item)
            return parse_layers(stage, raw, dict(layers=rows))
    rows = []
    for path in raw.iterdir():
        match = re.fullmatch(r"layer_(\d+)(?:_.*)?", path.stem, re.I)
        if match and path.suffix.lower() in LAYER_FORMATS:
            rows.append(dict(index=int(match[1]), path=path.name))
    if not rows:
        return None
    if sorted(r["index"] for r in rows) != list(range(len(rows))):
        raise SplitError("INVALID_LAYER", f"{stage}: incomplete cached layer sequence")
    return parse_layers(stage, raw, dict(layers=rows))


def local_path(root, name):
    if not isinstance(name, str) or not name or "\0" in name:
        raise SplitError("INVALID_LAYER", "Invalid layer path")
    candidate = Path(name)
    path = (candidate if candidate.is_absolute() else root / candidate).resolve()
    # WindowsPath.relative_to compares drive and components case-insensitively.
    if not path.is_relative_to(root.resolve()):
        raise SplitError("INVALID_LAYER", "Layer outside output directory")
    return path


def classify(stage, raw, labels):
    """Keep painter order. Fit omissions to small alpha masks in normalized crop space."""
    keys = ROUNDS[stage]
    warnings = dict(synthesizedEmptyLayers=[], mergedExtraLayers=[])
    masks = [np.asarray(im.getchannel("A").resize((96, 96), Image.Resampling.BOX)) >= 16 for im in raw]
    yy, xx = (np.indices((96, 96)) + .5) / 96
    head = ((xx-.5)/.37)**2 + ((yy-(.4 if stage == "p1_body" else .5))/.41)**2 < 1

    def iou(a, b):
        return np.count_nonzero(a & b) / max(1, np.count_nonzero(a | b))

    def features(mask):
        return (mask.mean(), xx[mask].mean(), yy[mask].mean(), iou(mask, head)) if mask.any() else (0, .5, .5, 0)

    feats = [features(mask) for mask in masks]
    # Expected coverage, centroid and head IoU. Optional highlights, lower lashes
    # and ornaments are cheaper to omit than the broad supporting layers.
    target = {
        "background": (1,.5,.5,.48), "rear_hair": (.21,.5,.4,.25),
        "body": (.22,.5,.83,.06), "head": (.3,.5,.38,.63),
        "hair": (.15,.5,.31,.23), "headwear": (.02,.5,.18,.03),
        "context": (.86,.5,.5,.42), "face_base": (.46,.5,.5,.85),
        "eyes": (.045,.5,.48,.09), "mouth": (.01,.5,.7,.02), "brow": (.01,.5,.39,.02),
        "hair_shadow_patch": (.48,.5,.5,.8), "hair_side_l": (.08,.12,.57,.04),
        "hair_side_r": (.08,.88,.57,.04), "hair_front": (.16,.5,.2,.19),
        "eye_sclera": (.25,.5,.5,.29), "eye_iris": (.13,.5,.5,.17),
        "eye_highlight": (.01,.5,.4,.01), "eye_upper_lash": (.05,.5,.31,.05),
        "eye_lower_lash": (.02,.5,.68,.02),
    }

    def cost(i, key):
        if labels[i]:
            return 0 if labels[i] == key else 100
        area, x, y, overlap = feats[i]
        a, u, v, h = target[key]
        if not area:
            return 50 if key in ANCHORS[stage] else .35
        return abs(area-a)*2 + abs(x-u) + abs(y-v)*2 + abs(overlap-h)

    keep = list(range(len(raw)))
    extras = sorted(keep, key=lambda i: (bool(labels[i]), feats[i][0], -i))[:max(0, len(raw)-len(keys))]
    keep = [i for i in keep if i not in extras]

    def score(selection):
        loss = sum(cost(i, key) for i, key in zip(keep, selection))
        for key in keys:
            if key in selection:
                continue
            if key in ANCHORS[stage]:
                loss += 1.15
            elif key not in ("headwear", "eye_highlight", "eye_lower_lash"):
                loss += .4
        if stage == "p4_eyes" and all(key in selection for key in ANCHORS[stage]):
            white, iris = (keep[selection.index(key)] for key in ANCHORS[stage])
            # A catchlight is not a replacement for a missing iris. Compare the
            # paired planes within this crop so padding does not change the test.
            if not labels[iris] and feats[iris][0] < .10 * feats[white][0]:
                loss += 2
        return loss

    selected = min(combinations(keys, len(keep)), key=score)
    mapping = dict(zip(keep, selected))
    if not set(ANCHORS[stage]).issubset(selected) or any(labels[i] and labels[i] != mapping[i] for i in keep):
        raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"{stage}: missing required anchor")
    for i in extras:
        def distance(j):
            _, x, y, _ = feats[i]
            _, u, v, _ = feats[j]
            return (x-u)**2 + (y-v)**2 - iou(masks[i], masks[j]) + .025*abs(i-j)
        neighbors = [j for j in keep if mapping[j] not in ("context", "hair") and feats[j][0]]
        key = mapping[min(neighbors or keep, key=distance)]
        mapping[i] = key
        warnings["mergedExtraLayers"].append(dict(stage=stage, index=i, into=key))
    result = []
    for key in keys:
        indices = [i for i in range(len(raw)) if mapping[i] == key]
        if not indices:
            warnings["synthesizedEmptyLayers"].append(key)
            result.append(Image.new("RGBA", raw[0].size))
        else:
            image = raw[indices[0]]
            for i in indices[1:]:
                image = Image.alpha_composite(image, raw[i])
            result.append(image)
    validate_anchors(stage, dict(zip(keys, result)))
    return result, warnings


def validate_anchors(stage, parts):
    """Reject substitutes that survive order matching, including a fringe in place of a face."""
    def missing(key):
        raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"{stage}: missing required {key}")

    boxes = {key: bounds(parts[key]) for key in ANCHORS[stage]}
    for key, (left, top, right, bottom) in boxes.items():
        if right <= left or bottom <= top:
            missing(key)
        if key in ("head", "face_base"):
            # A head/face must contain the middle of its own silhouette.
            alpha = parts[key].getchannel("A").crop(boxes[key]).resize((24, 24), Image.Resampling.BOX)
            if (np.asarray(alpha)[8:16, 8:16] >= 16).mean() < .25:
                missing(key)
    if stage == "p1_body":
        _, y, _, bottom = boxes["body"]
        _, crown, _, chin = boxes["head"]
        if (y + bottom)/2 <= crown + (chin - crown)*2/3 or bottom <= chin:
            missing("body below head")
    if stage == "p4_eyes":
        # Iris colour occupies the opening. A thin upper/lower lash or
        # catchlight cannot substitute for it even if it spans both eyes.
        white = parts["eye_sclera"].getchannel("A")
        iris = parts["eye_iris"].getchannel("A")
        # Registered cache images use the original canvas, often off-centre.
        left, top, right, bottom = boxes["eye_sclera"]
        mid = (left+right)//2
        for x0, x1 in ((left, mid), (mid, right)):
            area = (x0, top, x1, bottom)
            w = np.asarray(white.crop(area)) >= 16
            i = np.asarray(iris.crop(area)) >= 16
            if not w.any() or not i.any():
                missing("paired eye planes")
            rows = np.flatnonzero(w.any(axis=1))
            iris_rows = np.flatnonzero(i.any(axis=1))
            if len(iris_rows) <= len(rows)/2 or np.count_nonzero(w & i) < .1 * w.sum():
                missing("iris inside sclera")


def bounds(image):
    box = image.getchannel("A").point(lambda a: 255 if a >= 16 else 0).getbbox()
    return box or (0, 0, 0, 0)


def crop(source, box, *, head=False):
    """Return a padded crop and its pixel-centre transform back to the original."""
    x, y, r, b = box
    if r <= x or b <= y:
        raise SplitError("NB3_LAYER_COUNT_MISMATCH", "Missing head or eye region")
    pad = max(2, round(.1 * max(r-x, b-y)))
    if head:
        side = max(r-x, b-y) + 2*pad
        x, y = (x+r-side)//2, (y+b-side)//2
        region = source.crop((x, y, x+side, y+side)).resize((1536, 1536), Image.Resampling.LANCZOS)
        scale = side / 1536
    else:
        x, y = max(0, x-pad), max(0, y-pad)
        region = source.crop((x, y, min(source.width, r+pad), min(source.height, b+pad)))
        scale = 1.
    return region, np.array([[scale, 0, x+(scale-1)/2], [0, scale, y+(scale-1)/2], [0, 0, 1]])


def recorded_crops(cache, original):
    """Replay the exact nested crops used by an imported four-round run."""
    meta = json.loads(local_path(cache, "crop_meta.json").read_text(encoding="utf-8-sig"))
    if meta["orig_size"] != list(original.size):
        raise SplitError("INVALID_IMAGE", "Cached canvas size mismatch")

    def rectangle(key, size):
        x, y, r, b = meta[key]
        if (any(type(n) is not int for n in (x, y, r, b))
                or not (0 <= x < r <= size[0] and 0 <= y < b <= size[1])):
            raise SplitError("INVALID_IMAGE", f"Invalid cached {key}")
        return x, y, r, b

    x, y, r, b = rectangle("head_box_orig", original.size)
    if r-x != b-y or r-x != meta.get("side", r-x):
        raise SplitError("INVALID_IMAGE", "Invalid square head crop")
    head = original.crop((x, y, r, b)).resize((1536, 1536), Image.Resampling.LANCZOS)
    s = (r-x) / 1536
    back = np.array([[s, 0, x+(s-1)/2], [0, s, y+(s-1)/2], [0, 0, 1]])
    u, v, right, bottom = rectangle("eyes_box_in_head1536", head.size)
    eyes = head.crop((u, v, right, bottom))
    for name, image in (("head_crop_1536.png", head), ("eyes_crop.png", eyes)):
        path = local_path(cache, name)
        if path.exists() and not np.array_equal(np.asarray(decode(path)), np.asarray(image)):
            raise SplitError("INVALID_IMAGE", f"Cached {name} does not match source")
    return (head, back), (eyes, back @ np.array([[1, 0, u], [0, 1, v], [0, 0, 1]]))


def register(stage, source, raw, to_canvas, size):
    # gflow returns one registered canvas per round. Fit its recomposition once:
    # isolated highlights and shadow fills do not have independent landmarks.
    composite = Image.new("RGBA", raw[0].size)
    for layer in raw:
        if layer.size != composite.size:
            raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"{stage}: inconsistent layer dimensions")
        composite.alpha_composite(layer)
    transform, inliers = qa.estimate_sift(source, composite)
    matrix = (to_canvas @ np.vstack((transform, [0, 0, 1])))[:2]
    parts = {}
    for key, layer in zip(ROUNDS[stage], raw):
        if key not in ("context", "hair"):
            opaque = key == "background" and layer.getchannel("A").getextrema()[0] == 255
            parts[key] = Image.fromarray(qa.warp_rgba(layer, matrix, size, opaque_background=opaque))
    return parts, dict(stage=stage, siftInliers=inliers, toCanvas=matrix.tolist())


def center(box, size):
    x, y, r, b = box
    return [(x+r)/(2*size[0]), (y+b)/(2*size[1])]


def save_png(image, path):
    if image.getchannel("A").getextrema()[0] == 255:
        image.convert("RGB").save(path, optimize=True, compress_level=9)
        return
    pixels = np.array(image)
    pixels[pixels[:, :, 3] == 0] = 0
    Image.fromarray(pixels).save(path, optimize=True, compress_level=9)


def match_source_lighting(original, layers):
    """Recover the source's light on visible paint without baking features into skin."""
    source = np.asarray(original.convert("RGB"), dtype=np.float32)
    covered = np.zeros(source.shape[:2], np.uint8)
    for key in ("headwear", "hair_front", "hair_side_r", "hair_side_l", "brow",
                "eyes", "mouth", "face_base", "body"):
        pixels = np.array(layers[key])
        alpha = pixels[:, :, 3]
        visible = (covered < 8) & (alpha > 247)
        if key in ("face_base", "body", "mouth", "headwear") and visible.any():
            rgb = pixels[:, :, :3].astype(np.float32)
            delta = source - rgb
            median = np.median(delta[visible], axis=0)
            # Estimate the colour cast by normalized convolution. Reject large
            # local differences and keep a guard band around moving features.
            skin = key == "face_base"
            samples = visible & (np.max(np.abs(delta-median), axis=2) < (50 if skin else 130))
            if skin:
                samples &= cv2.distanceTransform((covered < 8).astype(np.uint8), cv2.DIST_L2, 5) > 10
            field = np.dstack((delta, np.ones_like(alpha))) * samples[:, :, None]
            smooth = cv2.GaussianBlur(field, (0, 0), 7)
            lit = rgb + (smooth[:, :, :3] + .01*median) / (smooth[:, :, 3:] + .01)
            if key == "body":
                # Restore sharp reflected lights only inside unoccluded fabric.
                interior = cv2.erode(visible.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
                lit[interior] = source[interior]
            pixels[:, :, :3] = np.rint(np.clip(lit, 0, 255))
            layers[key] = Image.fromarray(pixels)
        covered = cv2.max(covered, alpha)


def paired_ornaments(image, mid):
    """Reject a single accessory crossing the centre and isolated alpha noise."""
    alpha = np.asarray(image.getchannel("A")) >= 16
    if (alpha[:, mid-1] & alpha[:, mid]).any():
        return False
    left, right = (np.flatnonzero(side.any(axis=1)) for side in (alpha[:, :mid], alpha[:, mid:]))
    return bool(left.size and right.size and max(left[0], right[0]) <= min(left[-1], right[-1]))


def ccs_anchors(folder, manifest):
    w, h = manifest["canvasWidth"], manifest["canvasHeight"]

    def alpha(key):
        part = manifest["parts"][key]
        path = local_path(folder, part["path"])
        if hashlib.sha256(path.read_bytes()).hexdigest() != part["sha256"]:
            raise ValueError("Layer hash mismatch: " + key)
        with Image.open(path) as im:
            if im.size != (w, h):
                raise ValueError("Unaligned layer: " + key)
            return np.array(im.convert("RGBA").getchannel("A"))

    def centroid(a):
        m = cv2.moments(a)
        if not m["m00"]:
            return None
        return np.array([m["m10"], m["m01"]]) / m["m00"] + .5

    left, right = (centroid(alpha("eyeIris"+side)) for side in "LR")
    if left is None or right is None or right[0] <= left[0]:
        raise ValueError("REJECTED: invalid iris pair")
    mid, delta = (left + right)/2, right-left
    ipd = float(np.linalg.norm(delta))
    c, s = delta/ipd

    def ccs(p):
        x, y = (p-mid)/ipd
        return [float(c*x+s*y), float(s*x-c*y)]

    face = alpha("faceBase")
    lip = centroid(alpha("mouth"))
    mouth = ccs(lip if lip is not None else np.array(manifest["mouthCenter"])*[w, h])
    neck = centroid(np.minimum(face, alpha("body")))
    y, x = np.where(face >= 128)
    if not len(y):
        raise ValueError("REJECTED: empty face")
    u, v = (x+.5-mid[0])/ipd, (y+.5-mid[1])/ipd
    u, v = c*u+s*v, s*u-c*v
    bottom = float(v.min())
    chin = [float(np.median(u[v <= bottom+2/ipd])), bottom]

    def section(level):
        row = u[np.abs(v-level) <= 2/ipd]
        return float(np.ptp(row)/2) if len(row) else 0.

    cheek, jaw = section(.25*mouth[1]), section(mouth[1])
    def bleed(key):
        mask = alpha(key)[:3] >= 8
        return bool((mask[:, :-2] & mask[:, 1:-1] & mask[:, 2:]).any())

    status = "LIMITED"
    if not bottom < mouth[1] < 0 or not cheek or not jaw:
        status = "REJECTED"
    elif lip is not None and neck is not None and manifest["rearHair"].get("passed") is True:
        status = "VERIFIED"
    return dict(schemaVersion="3.7.7-ccs-anchors", ipdPx=ipd, eyeMidAsset=(mid/[w,h]).tolist(),
                eyeAxisRad=float(np.arctan2(s,c)), pivotHeadCcs=[0,-.15,-.82],
                pivotNeckCcs=ccs(neck)+[-.62] if neck is not None else [0,-1.18,-.62],
                noseTipCcs=[mouth[0]*.5,mouth[1]*.45], mouthCenterCcs=mouth,
                chinBottomCcs=chin, cheekHalfWidthCcs=cheek or 1.32, jawHalfWidthCcs=jaw or .92,
                isTopBleed=bleed("rearHair") or bleed("hairFront"), evidenceStatus=status,
                yawMaxSafeDeg=28, pitchUpMaxSafeDeg=22, pitchDownMaxSafeDeg=24)


def refresh_anchors(folder):
    paths = [local_path(folder, name) for name in ("manifest.json", "headrig-project.json")]
    manifest, project = docs = [json.loads(p.read_text(encoding="utf-8")) for p in paths]
    if len(manifest["layers"]) != 16 or project["layeredPack"]["parts"] != manifest["parts"]:
        raise ValueError("Inconsistent NB3 pack")
    for layer in manifest["layers"]:
        if hashlib.sha256(local_path(folder, layer["path"]).read_bytes()).hexdigest() != layer["sha256"]:
            raise ValueError("Original layer hash mismatch")
    anchors = ccs_anchors(folder, manifest)
    for path, doc in zip(paths, docs):
        doc["ccsAnchors"] = anchors
        path.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
    return anchors


def write_pack(folder, original, layers, rounds, report, args, digest, warnings):
    w, h = original.size
    face = bounds(layers["face_base"])
    mid = (face[0] + face[2]) // 2
    records, parts = [], {}
    for name in ("parts", "sides"):
        (folder / name).mkdir()

    def save(image, path, z, stage):
        box = bounds(image)
        target = folder / path
        save_png(image, target)
        return dict(path=path, zBase=z, bbox=list(box), pivot=center(box, (w, h)),
                    sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
                    stage=stage, siftInliers=rounds[stage]["siftInliers"])

    for z, key in enumerate(ORDER):
        image = layers[key]
        stage = next(s for s, keys in ROUNDS.items() if key in keys)
        entry = save(image, f"parts/{z:02}_{key}.png", z, stage)
        records.append(dict(name=key, **entry))
        tokens = key.split("_")
        role = tokens[0] + "".join(t.title() for t in tokens[1:])
        if key not in (*EYES, "brow"):
            parts[role] = entry
        if key in (*EYES, "brow") or (key == "headwear" and paired_ornaments(image, mid)):
            # HeadRig L/R are screen left/right. Keep the original canvas for both.
            for side, left, right in (("L", 0, mid), ("R", mid, w)):
                half = Image.new("RGBA", (w, h))
                half.paste(image.crop((left, 0, right, h)), (left, 0))
                if key in ("eye_iris", "eye_sclera") and not bounds(half)[2]:
                    raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"Missing {key} on side {side}")
                item = save(half, f"sides/{key}_{side}.png", z, stage)
                if key == "headwear":
                    item["pivot"][1] = item["bbox"][1] / h
                parts[role+side] = item

    mouth = bounds(layers["mouth"])
    manifest = dict(schemaVersion=VERSION, canvasWidth=w, canvasHeight=h,
                    sourceImageSha256=digest, layerWarnings=warnings,
                    faceCenter=center(face, (w, h)), mouthCenter=center(mouth, (w, h)) if mouth[2]
                    else [mid/w, (face[1]+.73*(face[3]-face[1]))/h],
                    eyeLCenter=parts["eyeIrisL"]["pivot"], eyeRCenter=parts["eyeIrisR"]["pivot"],
                    collarTopY=bounds(layers["body"])[1]/h, parts=parts, layers=records,
                    rounds=list(rounds.values()), rearHair=report, noRearHair=args.no_rear_hair,
                    sourceLighting=args.match_source_lighting, provider=args.provider)
    manifest["ccsAnchors"] = ccs_anchors(folder, manifest)
    qa.build_qa_sheets(original.convert("RGB"), [layers[k] for k in ORDER],
                       folder / "qa/compare.jpg", folder / "qa/contact.jpg",
                       eye_mask=layers["eye_sclera"].getchannel("A"))
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    rig = runpy.run_path(str(HERE / "auto-rig-headrig.py"))
    style = rig["recipe"](SimpleNamespace(preset="silver-frost", seed=0, prompt=None, hair=None), None)
    style.update(presetId="custom", earringStyle="none", hairStyle="custom-overlay")
    params = dict(angleX=0, angleY=0, angleZ=0, eyeLOpen=.85, eyeROpen=.85, eyeLSmile=0,
                  eyeRSmile=0, eyeBallX=0, eyeBallY=0, browLY=0, browRY=0, browLAngle=0,
                  browRAngle=0, mouthOpen=0, mouthForm=.15, mouthSkew=0)
    pendulum = dict(enabled=True, gravityGain=1, stiffness=38, damping=4.6, headAccelGain=1.15,
                    maxAngleRad=.68, irisJellyStiffness=150, irisJellyDamping=9.5, irisJellyGain=.12)
    skull = dict(enabled=True, turnMaxRad=.66, turnSqueeze=.717, tiltUpWeight=.154, tiltDownWeight=.906,
                 minRowWidthRatio=.35, backRimMaxWidthPx=28, earInsetRatio=.22, lashConformBend=True,
                 uniformLipStroke=True, noseProfileLine=True, jawNeckShadow=True,
                 translucentBrowAlpha=.68, translucentLashAlpha=.28, bangsShadowOpacity=.22)
    pack = {k: manifest[k] for k in ("schemaVersion", "canvasWidth", "canvasHeight", "faceCenter",
                                    "eyeLCenter", "eyeRCenter", "mouthCenter", "collarTopY", "parts")}
    pack["manifestPath"] = "manifest.json"
    provenance = dict(mode="external-image" if args.provider == "gflow-stub" else "gflow-nano3",
                      sourceImageSha256=digest)
    project = dict(schemaVersion="3.7.5-headrig", projectId="nb3-"+digest[:16], title=args.image.stem,
                   width=w, height=h, fps=60, durationSec=8, backgroundHex="#E1E3F3",
                   recipe=style, skullSurface=skull, layeredPack=pack, defaultParams=params,
                   pendulum=pendulum, sourceProvenance=provenance, ccsAnchors=manifest["ccsAnchors"])
    (folder / "headrig-project.json").write_text(json.dumps(project, indent=2) + "\n", encoding="utf-8")


def cached_stage(folder, stage, identity, size):
    try:
        data = json.loads((folder / "stage-result.json").read_text(encoding="utf-8"))
        if any(data[k] != v for k, v in identity.items()) or len(data["raw"]) < 2:
            return None
        if list(decode(local_path(folder, "input.png")).size) != identity["inputSize"]:
            return None
        if data["registration"]["stage"] != stage or data["registration"]["siftInliers"] < 12:
            return None
        for key in ("mergedExtraLayers", "synthesizedEmptyLayers"):
            if not isinstance(data["layerWarnings"][key], list):
                return None
        raw = local_path(folder, "raw")
        for name in data["raw"]:
            decode(local_path(raw, name))
        result = {}
        for key in ROUNDS[stage]:
            if key in ("context", "hair"):
                continue
            image = decode(local_path(folder, "registered/" + key + ".png"))
            if image.size != size or (key in ANCHORS[stage] and not bounds(image)[2]):
                return None
            result[key] = image
        validate_anchors(stage, result)
        return result, data["registration"], data["layerWarnings"]
    except (OSError, KeyError, TypeError, ValueError, SplitError):
        return None


def run(args):
    original = decode(args.image, source=True)
    if max(original.size) > 16384:
        raise SplitError("INVALID_IMAGE", "HeadRig canvas exceeds 16384 px")
    digest = hashlib.sha256(args.image.read_bytes()).hexdigest()
    out = args.out_dir
    cache = out / ".nb3-cache"
    args.provider = "gflow-stub" if args.gflow_stub else "gflow-nano3"
    stages = list(ROUNDS)
    warnings = dict(synthesizedEmptyLayers=[], mergedExtraLayers=[])
    reply = dict(ok=True, dryRun=args.dry_run, schemaVersion=VERSION, stage=args.stage,
                 manifestPath=str(out / "manifest.json"), projectJsonPath=str(out / "headrig-project.json"),
                 noRearHair=args.no_rear_hair, cacheDir=str(cache), concurrency=args.concurrency,
                 layerWarnings=warnings, resume=args.resume, reusedStages=[])
    if args.dry_run:
        groups = (1, 2, 2, 3) if args.concurrency == 2 else (1, 2, 3, 4)
        plan = [dict(stage=stage, layers=list(keys), parallelGroup=group)
                for (stage, keys), group in zip(ROUNDS.items(), groups) if args.stage in ("all", stage)]
        return dict(reply, plan=plan, veoCredits=0, project=args.project, profile=args.profile)

    if out.exists() and not out.is_dir():
        raise SplitError("OUTPUT_CONFLICT", "Use a pack directory")
    if any(os.path.lexists(out / name) for name in ("parts", "sides", "manifest.json", "headrig-project.json")):
        if args.resume and args.stage == "all" and (out / "headrig-project.json").is_file():
            previous = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
            if (previous["sourceImageSha256"] == digest and previous["noRearHair"] == args.no_rear_hair
                    and previous["provider"] == args.provider and "mouth" in previous["parts"]
                    and previous.get("sourceLighting", False) == args.match_source_lighting):
                if args.strict_rear_hair and previous["rearHair"].get("autoFilledPixels"):
                    raise SplitError("REAR_HAIR_GAP_BLOCKED", "Published pack required rear hair fill")
                for part in [*previous["layers"], *previous["parts"].values()]:
                    path = local_path(out, part["path"])
                    if hashlib.sha256(path.read_bytes()).hexdigest() != part["sha256"]:
                        raise SplitError("OUTPUT_CONFLICT", "Published pack changed")
                return dict(reply, layerCount=len(ORDER), rearHair=previous["rearHair"],
                            layerWarnings=previous["layerWarnings"], alreadyPublished=True)
        raise SplitError("OUTPUT_CONFLICT", "Use an unused pack directory")
    if os.path.lexists(out / "qa") and not (args.resume and (cache / "gap-blocked").is_file()):
        raise SplitError("OUTPUT_CONFLICT", "Use an unused pack directory")
    if not cache.exists():
        executable(args.gflow_stub)  # Fail before creating any output on a fresh install.
    cache.mkdir(parents=True, exist_ok=True)
    if cache.resolve() != cache:
        raise SplitError("OUTPUT_CONFLICT", "Cache outside pack")
    crops = recorded_crops(cache, original) if args.resume and (cache / "crop_meta.json").is_file() else None
    layers, rounds = {}, {}

    def perform(stage, source, transform):
        folder = cache / stage
        if folder.resolve() != folder:
            raise SplitError("OUTPUT_CONFLICT", "Stage outside cache")
        identity = dict(stage=stage, sourceImageSha256=digest, cropTransform=transform.tolist(),
                        inputSize=list(source.size), stub=bool(args.gflow_stub))
        requested = args.stage in ("all", stage)
        recovered = None
        if args.resume or not requested:
            saved = cached_stage(folder, stage, identity, original.size)
            if saved:
                return (*saved, True)
            if args.resume:
                recovered = recover_raw(folder, stage, identity, source)
            if not requested and not recovered:
                raise SplitError("NB3_STAGE_REQUIRED", f"Run --stage {stage} first")
        if recovered:
            raw, notes, paths = recovered
            if not (folder / "input.png").exists():
                source.save(local_path(folder, "input.png"), compress_level=1)
        else:
            if folder.exists():
                folder.rename(cache / (stage + ".previous-" + uuid4().hex))
            folder.mkdir()
            source.save(folder / "input.png", compress_level=1)
            raw, notes, paths = extract(args, stage, folder / "input.png", folder / "raw")
        parts, reg = register(stage, source, raw, transform, original.size)
        registered = local_path(folder, "registered")
        registered.mkdir(exist_ok=True)
        for key, image in parts.items():
            if key in ANCHORS[stage] and not bounds(image)[2]:
                raise SplitError("NB3_LAYER_COUNT_MISMATCH", f"{stage}: missing {key}")
            image.save(local_path(registered, key + ".png"), compress_level=1)
        data = dict(identity, raw=paths, registration=reg, layerWarnings=notes)
        pending = local_path(folder, "stage-result.tmp")
        pending.write_text(json.dumps(data, indent=2), encoding="utf-8")
        pending.replace(folder / "stage-result.json")
        return parts, reg, notes, bool(recovered)

    def accept(stage, result):
        parts, rounds[stage], notes, reused = result
        layers.update(parts)
        for key in warnings:
            warnings[key].extend(notes[key])
        if reused:
            reply["reusedStages"].append(stage)

    def completed():
        next_index = stages.index(args.stage) + 1
        return dict(reply, stageCompleted=args.stage, nextStage=stages[next_index] if next_index < 4 else None,
                    manifestPath=None, projectJsonPath=None)

    accept("p1_body", perform("p1_body", original, np.eye(3)))
    if args.stage == "p1_body":
        return completed()
    head_box = bounds(layers.pop("head"))
    head, back = crops[0] if crops else crop(original, head_box, head=True)
    middle = ("p2_face", "p3_hair")
    if args.stage == "all" and args.concurrency == 2:
        with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
            jobs = {s: pool.submit(perform, s, head, back) for s in middle}
            for stage, job in jobs.items():
                accept(stage, job.result())
    else:
        for stage in middle:
            if args.stage == "p3_hair" and stage == "p2_face":
                continue
            accept(stage, perform(stage, head, back))
            if args.stage == stage:
                return completed()

    if args.match_source_lighting:
        match_source_lighting(original, layers)
    qa_dir = Path(tempfile.mkdtemp(prefix="qa-", dir=cache))
    report = qa.check_rear_hair(layers["face_base"], layers["rear_hair"], layers["hair_shadow_patch"],
                                qa_dir / "rear_hair.png", qa_dir / "rear_hair.json",
                                auto_fill=args.auto_fill_rear_hair)
    if not report["passed"] and not args.no_rear_hair:
        (cache / "gap-blocked").write_text(digest, encoding="ascii")
        if (out / "qa").exists():
            (out / "qa").rename(cache / ("blocked-qa-" + uuid4().hex))
        qa_dir.rename(out / "qa")
        raise SplitError("REAR_HAIR_GAP_BLOCKED",
                         f"{report['missingPixels']} exposed pixels, inspect {out / 'qa/rear_hair.png'}")
    eye_box = bounds(layers.pop("eyes"))
    if not eye_box[2]:
        x, y, r, b = bounds(layers["face_base"])
        eye_box = (x, y + (b-y)//3, r, y + (b-y)*2//3)
    eyes, back = crops[1] if crops else crop(original, eye_box)
    try:
        accept("p4_eyes", perform("p4_eyes", eyes, back))
    finally:
        # Only the transient successful QA card is disposable. Registered
        # stages and the blocked diagnostic above are retained for resume.
        if args.stage == "p4_eyes" or "p4_eyes" not in rounds:
            shutil.rmtree(qa_dir)
    if args.stage == "p4_eyes":
        return completed()

    pack = Path(tempfile.mkdtemp(prefix="publish-", dir=cache))
    qa_dir.rename(pack / "qa")
    write_pack(pack, original, layers, rounds, report, args, digest, warnings)
    if (cache / "gap-blocked").is_file() and (out / "qa").exists():
        (out / "qa").rename(cache / ("blocked-qa-" + uuid4().hex))
    for name in ("qa", "parts", "sides", "headrig-project.json", "manifest.json"):
        (pack / name).rename(out / name)
    pack.rmdir()
    return dict(reply, layerCount=len(ORDER), rearHair=report)


if __name__ == "__main__":
    try:
        if sys.argv[1:2] == ["--refresh-ccs-anchors"]:
            if len(sys.argv) != 3:
                raise ValueError("Expected one existing pack directory")
            print(json.dumps(refresh_anchors(Path(sys.argv[2]))))
        else:
            print(json.dumps(run(arguments())))
    except (SplitError, OSError, ValueError, KeyError, TypeError, cv2.error) as exc:
        print(json.dumps(dict(ok=False, error=dict(code=getattr(exc, "code", "NB3_FAILED"),
                                                   message=str(exc)))), file=sys.stderr)
        sys.exit(1)
