"""Create a portable SceneMotion project. Local images stay offline in auto mode."""
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[3]
FLOW = "gflow-nano3"
LEGACY = "gflow-nano-pro"
MODELS = {FLOW: "nano3", LEGACY: "nano-pro"}
RETIREMENT = "nano-pro retires on 2026-12-22; migrate to gflow-nano3"
LOCAL = "offline-local"
PRESETS = ("bald-studio", "silver-frost", "cherry-vamp")


class RigError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise RigError("INVALID_ARGUMENT", message)


def arguments(head):
    parser = Parser(allow_abbrev=False)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--image", type=Path)
    source.add_argument("--prompt")
    if head:
        source.add_argument("--preset", choices=PRESETS)
        parser.add_argument("--seed", type=int, default=0)
        parser.add_argument("--hair", choices=("bald", "short-bob", "twin-side"))
    else:
        parser.add_argument("--mode", choices=("auto", "portrait", "landscape"), default="auto")
        parser.add_argument("--skip-eye-kit", action="store_true")
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--provider", choices=("auto", FLOW, LEGACY, LOCAL), default="auto")
    for name in ("run-audit", "dry-run", "json"):
        parser.add_argument("--" + name, action="store_true")
    args = parser.parse_args()
    if not args.out_dir.strip() or (args.prompt is not None and not args.prompt.strip()):
        parser.error("Empty prompt or output directory")
    if args.provider == "auto":
        args.provider = FLOW if args.prompt else LOCAL
    args.out_dir = Path(args.out_dir).resolve()
    return args


def decode(path, code="INVALID_IMAGE"):
    try:
        with Image.open(path) as src:
            if min(src.size) < 8 or src.width * src.height > 80_000_000:
                raise ValueError("Unsupported image dimensions")
            image = ImageOps.exif_transpose(src).convert("RGBA")
            if not image.getchannel("A").getbbox():
                raise ValueError("Empty image")
            return Image.alpha_composite(Image.new("RGBA", image.size, "#EEEDF4"), image).convert("RGB")
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise RigError(code, f"Cannot decode {path}: {exc}") from exc


def run_json(command, code, timeout=60):
    try:
        process = subprocess.run(command, capture_output=True, encoding="utf-8",
                                 errors="replace", timeout=timeout, check=False)
        if process.returncode:
            raise RigError(code, process.stderr.strip()[-1200:] or f"Exit {process.returncode}")
        reply = json.loads(process.stdout)
        if not reply or (isinstance(reply, dict) and
                         (reply.get("ok") is False or reply.get("error") or reply.get("failed"))):
            raise RigError(code, "Provider reported failure")
        return reply
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        raise RigError(code, f"{command[0]}: {exc}") from exc


def generate(prompt, path, ref=None, aspect="16:9", *, provider):
    cli = os.getenv("GFLOW_BIN") or shutil.which("gflow") or Path.home() / ".local/bin/gflow.exe"
    command = [cli, "image", "gen", "--model", MODELS[provider], "--aspect", aspect,
               "--out-file", path, "--json"]
    for option, variable in (("--profile", "GFLOW_PROFILE"), ("--project", "GFLOW_PROJECT")):
        value = os.getenv(variable, "").strip()
        if value:
            command.extend([option, value])
    if ref:
        command.extend(["--ref", ref])
    run_json([*command, "--", prompt], "GFLOW_FAILED", timeout=300)
    return decode(path, "GFLOW_FAILED")


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def png_uri(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()


def restore(source, parts, dest):
    command = [sys.executable, "-B", ROOT / "scripts/v37/assets/restore-part-pixels.py",
               "--source", source, "--parts", *parts, "--out-dir", dest,
               "--overlap-report", dest / "overlap-report.json"]
    report = run_json(command, "RESTORE_FAILED")
    if report.get("ok") is not True or not all(report["restoredPixelCounts"]):
        raise RigError("RESTORE_FAILED", "An extracted layer has no visible pixels")
    return report


def audit(project, head):
    candidates = [Path(os.getenv("KAIWU_MOTION_BIN", "")),
                  ROOT / "native/kaiwu-motion-engine/bin/kaiwu_motion.exe",
                  ROOT.parent / "build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe"]
    binary = next((p for p in candidates if p.is_file()), None)
    if not binary:
        raise RigError("CPP_ENGINE_NOT_FOUND", "Set KAIWU_MOTION_BIN")
    target = project.with_name("headrig-audit-sheet.png" if head else "audit-sheet.png")
    reply = run_json([binary, target.stem, "--project", project, "--out", target], "CPP_ENGINE_FAILED")
    if reply.get("ok") is not True or decode(target, "CPP_ENGINE_FAILED").size != (1600, 900):
        raise RigError("CPP_ENGINE_FAILED", "Invalid audit sheet")
    return target.name


def main(builder, head=False):
    metadata = {}
    try:
        args = arguments(head)
        if args.provider in MODELS:
            metadata["model"] = MODELS[args.provider]
        if args.provider == LEGACY:
            metadata["deprecationWarning"] = RETIREMENT
        image = decode(args.image) if args.image else None
        path = "headrig-project.json" if head else "project.json"
        out = args.out_dir
        if args.dry_run:
            print(json.dumps(dict(ok=True, dryRun=True, provider=args.provider,
                                  projectPath=str(out / path), runAudit=args.run_audit, **metadata)))
            return
        if (out / path).exists() or (out / "manifest.json").exists() or (out.exists() and not out.is_dir()):
            raise RigError("OUTPUT_CONFLICT", f"Project already exists in {out}")
        with tempfile.TemporaryDirectory(prefix="kw37-rig-") as temp:
            work = Path(temp)
            dest = work / "export"
            dest.mkdir()
            report = builder(args, image, work, dest)
            sheet = audit(dest / path, head) if args.run_audit else None
            report.update(ok=True, provider=args.provider, projectPath=str(out / path),
                          auditSheetPath=str(out / sheet) if sheet else None, **metadata)
            report["manifestPath"] = str(out / "manifest.json")
            write_json(dest / "manifest.json", report)
            out.mkdir(parents=True, exist_ok=True)
            files = sorted(dest.iterdir(), key=lambda f: f.name == path)
            if any(os.path.lexists(out / f.name) for f in files):
                raise RigError("OUTPUT_CONFLICT", f"Choose an unused output directory: {out}")
            for file in files:
                with file.open("rb") as src, (out / file.name).open("xb") as dst:
                    shutil.copyfileobj(src, dst)
            print(json.dumps(report))
    except (RigError, OSError, ValueError, cv2.error) as exc:
        print(json.dumps(dict(ok=False, error=dict(code=exc.code if isinstance(exc, RigError) else "RIG_FAILED",
                                                  message=str(exc)), **metadata)), file=sys.stderr)
        sys.exit(1)


def fixture(prompt, mode):
    """Offline prompt fixtures only. Detection receives just the resulting pixels."""
    digest = hashlib.sha256(prompt.encode()).digest()
    ink = tuple(int(c) // 3 for c in digest[:3])
    canvas = Image.new("RGB", (960, 540), "#86CDE4")
    pen = ImageDraw.Draw(canvas)
    if mode == "landscape" or (mode == "auto" and any(
            token in prompt.lower() for token in ("landscape", "mountain", "shrine", "风景", "山水", "海景"))):
        pen.ellipse((630, 65, 750, 185), fill="#FFF5C3")
        for i in range(8):
            x = i * 136
            pen.polygon([(x - 150, 370), (x, 110 + digest[i] % 165), (x + 170, 370)], fill=ink)
        pen.rectangle((0, 370, 960, 540), fill="#27829F")
        for i in range(18):
            x = 540 + digest[i]
            pen.line((x, 385 + 8*i, x + 68, 385 + 8*i), fill="#FDFCCC", width=3)
    else:
        cx = 360 + digest[5]
        pen.ellipse((cx-200, 10, cx+200, 515), fill=ink)
        pen.ellipse((cx-245, 385, cx+245, 760), fill="#315C93")
        pen.ellipse((cx-157, 66, cx+157, 402), fill="#FFD3B6")
        for x in (cx-67, cx+67):
            pen.ellipse((x-42, 187, x+42, 239), fill="white", outline=ink, width=5)
            pen.ellipse((x-20, 192, x+20, 234), fill="#1C8191")
            pen.ellipse((x-10, 200, x+10, 224), fill=ink)
            pen.ellipse((x-8, 199, x, 207), fill="white")
        pen.arc((cx-40, 280, cx+40, 331), 5, 175, fill="#A12C49", width=6)
    return canvas


def smooth(x):
    t = np.clip(x, 0., 1.)
    return t*t*(3-2*t)


def bounds(rect, w, h):
    x, y, a, b = rect
    return dict(x=x/w, y=y/h, width=a/w, height=b/h)


def clip_rect(x, y, width, height, w, h):
    l, t = max(0, int(x)), max(0, int(y))
    return l, t, min(w, math.ceil(x+width))-l, min(h, math.ceil(y+height))-t


def eye_pair(gray, rect):
    """Match dark local peaks on opposite sides of a candidate face."""
    x, y, w, h = rect
    patch = cv2.resize(gray[y:y+h, x:x+w], (160, 160)).astype(np.float32)
    shadow = np.maximum(0, cv2.GaussianBlur(patch, (0, 0), 11) - patch)
    contrast = cv2.GaussianBlur(shadow, (0, 0), 4)
    peaks = (contrast == cv2.dilate(contrast, np.ones((11, 11), np.uint8))) & (contrast > 10)
    rows, cols = np.where(peaks)
    points = [(int(i), int(j)) for i, j in zip(cols, rows) if 35 <= j <= 97 and 16 <= i <= 144]
    best, eyes = 0, None
    for i, j in points:
        for k, l in points:
            gap = k-i
            if not (44 <= gap <= 108 and abs(j-l) < 15 and abs(i+k-160) < 33):
                continue
            geom = math.exp(-((j-l)/13)**2 - ((i+k-160)/32)**2
                            - ((gap-73)/48)**2 - ((j+l-138)/66)**2)
            score = min(contrast[j, i], contrast[l, k]) * geom
            if score > best:
                best = score
                eyes = [(round(x+u*w/160), round(y+v*h/160)) for u, v in ((i,j),(k,l))]
    return float(best), eyes


def detect(rgb, mode="auto"):
    if mode == "landscape":
        return None, None
    h, w = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    ycc = cv2.cvtColor(rgb, cv2.COLOR_RGB2YCrCb)
    warm = cv2.inRange(ycc, (35, 132, 68), (255, 183, 130))
    cool = cv2.inRange(ycc, (87, 126, 129), (252, 156, 150))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    candidates = []
    # In warm scenes the hair and background can join the skin component.
    # Re-segment the brighter skin only when the original candidates fail.
    bright_warm = cv2.inRange(ycc, (125, 135, 65), (255, 195, 140))
    for mask in (warm, cool, bright_warm):
        fallback = mask is bright_warm
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=3)
        stats = cv2.connectedComponentsWithStats(mask)[2][1:]
        for x, y, a, b, area in sorted(stats.tolist(), key=lambda s: -s[4])[:12]:
            if (a >= 32 and b >= 32 and area > w*h*.006 and .52 < a/b < 1.55
                    and .32 < area/(a*b) < .98):
                candidates.append(((x, y, a, b), False, fallback))
    data = getattr(cv2, "data", None)
    if data and min(h, w) >= 36:
        xml = Path(data.haarcascades) / "haarcascade_frontalface_default.xml"
        if xml.is_file():
            scale = min(1., 520/max(h,w))
            faces = cv2.CascadeClassifier(str(xml)).detectMultiScale(
                cv2.resize(gray, None, fx=scale, fy=scale), 1.12, 6, minSize=(32, 32))
            candidates += [(clip_rect(*(n/scale for n in row), w, h), True, False) for row in faces]
    best, face, eyes = 0, None, None
    for rect, haar, fallback in candidates:
        x, y, a, b = rect
        score, pair = eye_pair(gray, rect)
        if fallback and (face is not None or score < 14):
            continue
        if score < 6:
            pair = None
            if not haar and mode != "portrait":
                continue
        rank = (score + 6*haar + 1) * math.sqrt(a*b)
        if rank > best:
            best, face, eyes = rank, rect, pair
    if face is None and mode == "portrait":
        side = min(w*.76, h*.72)
        face = clip_rect((w-side)/2, h*.12, side, side, w, h)
        score, eyes = eye_pair(gray, face)
        if score < 6:
            eyes = None
    if eyes:
        x, y, a, b = face
        # A strong lash peak may be at an outer corner. Refine both eyes
        # against the shared skin baseline using sclera and iris evidence.
        skin = np.median(ycc[y:y+b, x:x+a].reshape(-1, 3), axis=0)
        for index, (px, py) in enumerate(eyes):
            center = .35*px + .65*(x+a*(.265+.47*index))
            u, v, rw, rh = clip_rect(center-.15*a, py-.09*a, .3*a, .22*a, w, h)
            patch = ycc[v:v+rh, u:u+rw].astype(float) - skin
            weight = np.maximum(patch[:,:,0]-12, 0) + np.maximum(
                np.linalg.norm(patch[:,:,1:], axis=2)-22, 0)
            weight[patch[:,:,0] < -60] = 0
            if weight.mean() > 3:
                cy, cx = np.indices(weight.shape)
                eyes[index] = (u+round(np.average(cx, weights=weight)),
                               v+round(np.average(cy, weights=weight)))
    return face, eyes


def depth_map(rgb, face, xx, yy, provider, work, dest):
    h, w = rgb.shape[:2]
    alignment = None
    if provider in MODELS:
        raw = work / "depth-ref.png"
        aspect = min(((16, 9), (9, 16), (1, 1), (4, 3), (3, 4), (2, 3), (3, 2), (21, 9)),
                     key=lambda p: abs(math.log(w*p[1]/(h*p[0]))))
        depth = generate("Pixel-locked grayscale depth map. Near white, distant black. Match the "
                         "reference silhouette and contours exactly. No shading, texture, labels, "
                         "borders, crop or zoom.", raw, dest / "master.png", "%d:%d" % aspect,
                         provider=provider)
        if np.ptp(np.asarray(depth), axis=2).mean() > 8:
            raise RigError("GFLOW_FAILED", "Expected monochrome depth")
        # The local verifier also rejects shifted silhouettes, flat and corrupt maps.
        stats = run_json([sys.executable, "-B", ROOT / "scripts/v37/colab/depth_worker.py",
                          "--verify-depth", "--input", dest / "master.png", "--normalize", raw,
                          "--depth", dest / "depth.png"], "GFLOW_FAILED")
        alignment = stats["edgeAlignmentScore"]
        with Image.open(dest / "depth.png") as aligned:
            z = np.array(aligned, dtype=np.float32)
    else:
        lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
        border = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
        contrast = np.linalg.norm(lab - np.median(border, axis=0), axis=2)
        saliency = smooth(contrast / max(35, np.percentile(contrast, 93)))
        subject = cv2.GaussianBlur(saliency.astype(np.float32), (0, 0), max(1, h*.008))
        z = 22 + 117*yy + 87*subject
        z = cv2.bilateralFilter(z.astype(np.float32), 9, 34, 6)
    if face:
        # SM-ERR-02. Replace albedo-dependent detail throughout the feature
        # box, easing the transition outside it instead of cutting a cliff.
        x, y, a, b = face
        dx = (xx*w-x)/a-.5
        dy = (yy*h-y)/b-.5
        dome = 224 - 72*(dx*dx + dy*dy)
        amount = 1-smooth((np.maximum(abs(dx), abs(dy))-.5)/.16)
        z = z + amount*(dome-z)
        # For a head reaching the frame edge, continue the forehead volume
        # into the crown. Otherwise saliency can put hair behind the sky.
        if y < .55*b:
            root = (1-smooth((abs(dx)-.58)/.27)) * (1-smooth((dy+.6)/.18))
            forehead = 224 - 72*(dx*dx + np.maximum(dy,-.54)**2)
            z += root*(forehead-z)
    # SM-ERR-06. Attenuate crown detail without a seam at the cutoff.
    low = cv2.GaussianBlur(z, (0, 0), max(1, h*.018))
    z = low + smooth(yy/.12)*(z-low)
    if provider == LOCAL and z.std() < 19:
        z = 125 + (z-z.mean())*32/max(.01, z.std())
    result = np.clip(np.rint(z), 0, 255).astype(np.uint8)
    if result.std() <= 18:
        raise RigError("GFLOW_FAILED" if provider in MODELS else "INVALID_DEPTH_MAP", "Low depth variance")
    Image.fromarray(result).save(dest / "depth.png")
    return result, alignment


def motion_mask(rgb, face, xx, yy):
    h, w = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    sat = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)[:,:,1]/255.
    detail = abs(gray - cv2.GaussianBlur(gray, (0, 0), max(1, h*.009)))
    texture = cv2.GaussianBlur(smooth(detail/40), (0, 0), max(1, h*.006))
    bright = smooth((gray-187)/65)
    glow = cv2.GaussianBlur(bright, (0, 0), 2)
    ripple = (.6*smooth((sat-.38)/.6) + .4*bright)*smooth((yy-.14)/.09)
    wind = .88*texture
    breath = np.zeros_like(gray)
    cx, cy, radius = .5, .5, .14
    if face:
        x, y, a, b = face
        cx, cy = (x+a/2)/w, (y+b/2)/h
        radius = min(.42, max(.08, a*.55/w))
        sides = np.exp(-((abs(xx-cx)*w/a-.66)/.22)**2 - ((yy-cy)*h/b)**2)
        wind += .53*sides
        breath = np.exp(-((xx-cx)*w/a)**2 - ((yy-cy)*h/b-.77)**2/.12)
        # Give bilinear samplers a quiet margin beyond every side of the box.
        distance = np.maximum(abs(xx*w-(x+a/2))-a/2, abs(yy*h-(y+b/2))-b/2)
        free = smooth((distance-2)/max(3, a*.075))
    else:
        free = 1
    wind = np.minimum(wind, 1)*smooth(yy/.14)
    mask = np.stack((wind, ripple, breath, glow), axis=-1)
    mask = np.rint(mask*255*np.asarray(free)[..., None]).astype(np.uint8)

    def pin(name, u, v, r, swing=0):
        return dict(id=name, label=name, kind="sway" if swing else "fixed", x=u, y=v, radius=r,
                    ampX=swing*.009, ampY=abs(swing)*.004, phaseRad=1.57 if swing < 0 else 0,
                    cyclesPerLoop=2)

    pins = [pin("face" if face else "horizon", cx, cy, radius)]
    for sign, name in [(-1, "left"), (1, "right")]:
        # Prefer motion-rich areas just beyond the temples or in the foreground.
        u = np.clip(cx+sign*radius*1.4, .08, .92)
        weight = (mask[:,:,0].astype(float) + .45*mask[:,:,1]) * np.exp(
            -((xx-u)/.19)**2 - ((yy-min(.82, cy+.19))/.28)**2)
        weight *= (xx-cx)*sign > 0
        if weight.max() > 0:
            j, i = np.unravel_index(weight.argmax(), weight.shape)
            pins.append(pin(name, float(i/w), float(j/h), min(.18, radius), sign))
    return mask, pins


def eye_rect(eyes, w, h):
    if not eyes:
        return None
    (l, y), (r, z) = eyes
    unit = min(w//16, h//9, math.ceil((r-l)*1.95/16))
    if unit < 2 or r-l < 14 or unit*16 < (r-l)*1.53:
        return None
    return (max(0, min(w-16*unit, (l+r-16*unit)//2)),
            max(0, min(h-9*unit, (y+z-9*unit)//2)), 16*unit, 9*unit)


def eye_layers(rgb, eyes, rect, provider, work, dest):
    x, y, a, b = rect
    crop = rgb[y:y+b, x:x+a]
    ref = dest / "eye-reference.png"
    Image.fromarray(crop).save(ref)
    yy, xx = np.indices((b, a))
    gap = eyes[1][0]-eyes[0][0]
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    skin = float(np.median(gray))
    sclera, iris, upper, lower = [np.zeros((b, a), bool) for _ in range(4)]
    blink_mask = np.zeros((b, a), np.uint8)
    closed = np.zeros_like(blink_mask)
    pupil = crop.copy()
    whites = crop.copy()
    chroma = np.ptp(crop, axis=2)
    cheek = np.zeros_like(crop)
    for ex, ey in eyes:
        u, v = ex-x, ey-y
        dx, dy = (xx-u)/gap, (yy-v)/gap
        window = (abs(dx) < .28) & (abs(dy) < .17)
        light = window & (gray > min(238, skin+12))
        dark = window & (gray < skin-36)
        # Fit an aperture to the highlight span. Estimate iris width from
        # central dark/chromatic pixels, independent of the other eye.
        rx = np.clip(np.percentile(abs(dx[light]), 97)+.03 if light.any() else .225, .17, .32)
        ry = np.clip(np.percentile(abs(dy[light]), 95)+.012 if light.any() else .105, .075, .185)
        disk = (abs(dx) < .17) & (abs(dy) < .12) & (chroma > max(96, np.median(chroma)+32))
        if disk.sum() < gap*gap*.003:
            disk = (abs(dx) < .16) & (abs(dy) < ry*.6) & dark
        ox = float(np.median(dx[disk])) if disk.any() else 0
        oy = float(np.median(dy[disk])) if disk.any() else 0
        radius = np.clip(np.percentile(abs(dx[disk]-ox), 97)+.016 if disk.any() else ry, .06, .155)
        aperture = (dx/rx)**2 + (dy/ry)**2
        # Follow the actual socket contour when its color separates from skin.
        inside = window & (aperture < 1.35) & (light | disk |
                 ((chroma > np.median(chroma)+22) & (gray > skin*.58)))
        shape = np.zeros_like(gray)
        # Dot eyes have no visible whites: a hull fitted to the pupil alone
        # would make the entire sclera invisible to the restoration pass.
        if (inside.sum() > .27*math.pi*rx*ry*gap*gap
                and (inside & (abs(dx) > radius+.02)).sum() >= 2):
            hull = cv2.convexHull(np.column_stack((xx[inside], yy[inside])).astype(np.int32))
            cv2.fillConvexPoly(shape, hull, 255)
        else:
            shape[aperture <= 1] = 255
        socket = shape > 0
        sclera |= socket
        disc = (dx-ox)**2 + (dy-oy+.018)**2 <= radius**2
        iris |= disc
        # Complete the hidden arc from the lower iris, never from adjacent skin.
        hidden = disc & ~socket
        pupil[hidden] = crop[np.clip(round(2*(v+oy*gap))-yy[hidden], 0, b-1), xx[hidden]]
        white = socket & ~disc & (gray > skin)
        whites[disc] = np.median(crop[white], axis=0) if white.any() else (240,242,250)
        line = dark & ~disc & (aperture < 2.1)
        line |= dark & (dy < -.6*ry) & (aperture < 2.1) & (chroma < 75)
        for side in (dy < 0, dy >= 0):
            if not (line & side).any():
                line |= side & (abs(aperture-1) < max(.12, 2.5/gap))
        upper |= line & (dy < 0)
        lower |= line & (dy >= 0)
        # Follow the tapered socket and the outer lash tips. A rectangular
        # patch cuts straight across the fringe when the eye is closed.
        outward = dx * (-1 if ex == eyes[0][0] else 1)
        span = np.where(outward > 0, .41, .302)
        center = -.03 - .13*outward
        cover = (dx/span)**2 + ((dy-center)/np.where(dy > center, .231, .199))**2 < 1
        blink_mask[cover] = 255
        # Sample a smooth strip below each eye, preserving the local light field.
        strip = crop[min(b-1, v+round(.17*gap))].copy()
        strip[:max(0,u-round(rx*gap))] = strip[max(0,u-round(rx*gap))]
        strip[u+round(rx*gap):] = strip[min(a-1,u+round(rx*gap))]
        cheek[cover] = cv2.GaussianBlur(strip[None], (0, 0), max(1, gap*.08))[0, xx[cover]]
        t = np.linspace(-1, 1, 64)
        arc = v + gap*(.055*t*t-.018)
        points = np.column_stack((u+rx*gap*np.r_[t,t[::-1]], np.r_[arc, (arc+gap*.025*(1-t*t))[::-1]]))
        cv2.fillPoly(closed, [np.int32(np.rint(points*16))], 255, cv2.LINE_AA, shift=4)

    def edit(name, instruction):
        img = generate("Pixel-locked edit of this exact eye strip. Keep both eye centers, scale, "
                       "lighting, framing and skin unchanged. " + instruction,
                       work / (name+".png"), ref, provider=provider)
        return np.array(img.resize((a, b), Image.Resampling.LANCZOS))

    if provider in MODELS:
        whites = edit("whites", "Remove both irises and pupils, fill the sockets with clean sclera.")
        pupil = edit("pupil", "Reveal the complete circular irises including hidden tops. Remove lashes.")
        blink = edit("closed", "Close both eyes completely, a sweet gentle smile with arched lashes.")
    else:
        blink = cheek
        ink = np.percentile(crop[sclera], 6, axis=0)
        amount = closed[:,:,None]/255.
        blink = np.rint(blink*(1-amount) + ink*amount).astype(np.uint8)
    distance = cv2.distanceTransform(blink_mask, cv2.DIST_L2, 5)
    fade = np.uint8(255*smooth(distance/(gap*.055)))
    Image.fromarray(np.dstack((blink, fade))).save(dest / "blink.png")
    visible = sclera | upper | lower
    master = work / "visible.png"
    Image.fromarray(np.dstack((crop, visible*255)).astype(np.uint8)).save(master)
    parts = []
    for name, color, alpha in [("sclera", whites, sclera), ("iris", pupil, iris),
                               ("upper-lash", crop, upper), ("lower-lash", crop, lower)]:
        path = work / f"eye-{name}.png"
        Image.fromarray(np.dstack((color, alpha*255)).astype(np.uint8)).save(path)
        parts.append(path)
    return restore(master, parts, dest)



def scene(args, image, work, dest):
    if image is None:
        image = (generate(args.prompt, work / "art.png", provider=args.provider) if args.provider in MODELS
                 else fixture(args.prompt, args.mode))
    image.thumbnail((1280, 720), Image.Resampling.LANCZOS)
    image.save(dest / "master.png")
    rgb = np.asarray(image)
    w, h = image.size
    face, eyes = detect(rgb, args.mode)
    rect = eye_rect(eyes, w, h)
    eye_bounds = bounds(rect, w, h) if rect else None
    yy, xx = np.indices((h, w), dtype=np.float32)
    xx /= w
    yy /= h
    depth, alignment = depth_map(rgb, face, xx, yy, args.provider, work, dest)
    mask, pins = motion_mask(rgb, face, xx, yy)
    Image.fromarray(mask).save(dest / "masks.png")
    face_max = None
    if face:
        x, y, a, b = face
        face_max = int(mask[y:y+b, x:x+a].max())
        if face_max:
            raise RigError("FACE_PROTECTION_FAILED", "SM-ERR-02")
    anchor = pins[0]
    focus = float(depth[int(anchor["y"]*h), int(anchor["x"]*w)])/255
    # 3.7.4 readers only know nano-pro by name. Keep the exact model in the manifest.
    depth_source = {LEGACY: LEGACY, FLOW: "external-upload"}.get(args.provider, "heuristic-auto")
    project = dict(
        schemaVersion="3.7.4", projectId="scene-"+hashlib.sha256(rgb).hexdigest()[:16],
        title=args.prompt or args.image.stem, width=w, height=h, durationSec=6, fps=60,
        baseImagePath="master.png", depthMapPath="depth.png", maskMapPath="masks.png",
        depthSource=depth_source, puppetPins=pins, microExpression=dict(enabled=False),
        depthParallax=dict(enabled=True, strength=.015, mouseFollow=True, cameraBreatheAmp=.018,
                           cameraSwayAmp=.008, dofEnabled=True, focusDepth=focus, aperture=.3),
        localDynamics=dict(windAmplitude=.01, windFrequency=3, windCyclesPerLoop=2, windAngleDeg=-16,
                           rippleAmplitude=.0012, rippleCyclesPerLoop=3, breathAmplitude=.015 if face else 0,
                           breathAnchorX=anchor["x"], breathAnchorY=min(.96, anchor["y"]+.34),
                           breathCyclesPerLoop=2, glowIntensity=.65, godRaysIntensity=.2,
                           godRaysOriginX=.65, godRaysOriginY=.15),
        physics=dict(enabled=True, preset="standard", stiffness=95, damping=9.5,
                     pointerInertiaGain=.85, gazeLagSec=.075, maxDisplacement=.028),
        atmosphere=dict(particlePreset="none" if face else "amber-dust", particleCount=0 if face else 32,
                        particleSpeed=1, particleColor="#FFE5BD", vignette=.16, filmGrain=.012,
                        chromaticAberration=.0008, exposure=1))
    restored = None
    if rect and not args.skip_eye_kit:
        restored = eye_layers(rgb, eyes, rect, args.provider, work, dest)
        project["eyeKit"] = dict(enabled=True, bounds=eye_bounds, depth=focus,
                                 scleraImagePath="eye-sclera.png", irisImagePath="eye-iris.png",
                                 upperLashImagePath="eye-upper-lash.png", lowerLashImagePath="eye-lower-lash.png",
                                 gazeRangeX=.026, gazeRangeY=.028, followPointer=True)
        project["microExpression"] = dict(enabled=True, blinkImagePath="blink.png",
                                          blinkBounds=eye_bounds, blinkDepth=focus)
    # Embed the exact same bytes for direct JSON import by the offline WebGL stage.
    assets = {}
    for section in [project, project.get("eyeKit", {}), project["microExpression"]]:
        for field, name in list(section.items()):
            if field.endswith("Path"):
                key = field[:-4]+"Key" if section is project else field[:-9]+"AssetKey"
                section[key] = name
                assets[name] = png_uri(dest / name)
    project["assets"] = assets
    write_json(dest / "project.json", project)
    ratios = {name: float(np.mean(mask[:,:,i] > 0))
              for i, name in enumerate(("wind", "ripple", "breath", "glow"))}
    return dict(modeDetected="portrait" if face else "landscape",
                faceBox=bounds(face,w,h) if face else None, eyeBounds=eye_bounds,
                hasEyeKit=bool(restored), depthSource=depth_source, stdDev=float(depth.std()),
                edgeAlignmentScore=alignment, maskRatios=ratios, faceProtectionMax8=face_max,
                crownRootProtection=dict(attachmentHeight=.14, lowPassHeight=.12,
                                         topMax8=int(mask[0,:,:2].max())),
                restoredReport=restored)


if __name__ == "__main__":
    main(scene)
