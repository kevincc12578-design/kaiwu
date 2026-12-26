"""P7A layered wallpaper. Stages run through the selected step, reusing earlier
steps. 'audit' is cache-only. --resume also reuses the requested online step.
"""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
import time
from uuid import uuid4

try:
    import cv2
    import numpy as np
    from PIL import Image, ImageDraw, ImageOps
except ImportError as exc:
    print(json.dumps(dict(ok=False, code="MISSING_DEPENDENCY", message=str(exc))), file=sys.stderr)
    sys.exit(1)

HERE = Path(__file__).resolve().parent
SCHEMA = "3.7.7-layered-wallpaper-v1"
BG, BODY = "background_clean", "subject_body"
HAIR = ("hair_left", "hair_right")
PENDANTS = ("pendant_left", "pendant_right")
DECO = "foreground_deco"
ORDER = (BG, BODY, *HAIR, *PENDANTS, DECO)
STAGES = ("preflight", "generate", "decompose", "inpaint", "audit", "all")
LIMIT = .18
FORMATS = {".jpg", ".jpeg", ".webp", ".png"}


def media_id(value):
    return value if isinstance(value, str) and re.fullmatch(
        r"[\da-fA-F]{8}-(?:[\da-fA-F]{4}-){3}[\da-fA-F]{12}", value) else None


class PipelineError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise PipelineError("INVALID_ARGUMENT", message)


def template(name):
    return (HERE / "prompts" / f"p7a_{name}.txt").read_text(encoding="utf-8").strip()


def arguments():
    cli = Parser(description=__doc__, allow_abbrev=False)
    source = cli.add_mutually_exclusive_group(required=True)
    source.add_argument("--prompt")
    source.add_argument("--preset-benchmark", action="store_true")
    source.add_argument("--image", type=Path)
    cli.add_argument("--out-dir", required=True)
    cli.add_argument("--project", default=os.getenv("GFLOW_PROJECT"))
    cli.add_argument("--source-media-id", help="Existing Flow media UUID matching --image in --project")
    cli.add_argument("--profile", default=os.getenv("GFLOW_PROFILE"))
    cli.add_argument("--gflow-stub", type=Path)
    cli.add_argument("--auto-editor", action="store_true",
                     help="Temporarily select gflow's image editor, then restore the prior UI")
    cli.add_argument("--end-to-end", action="store_true",
                     help="Enable auto-editor and run the offline HTML, Chrome checks and movie")
    cli.add_argument("--verify-i2i", action="store_true",
                     help="If all backings are clean, exercise I2I once without replacing them")
    cli.add_argument("--stage", choices=STAGES, default="all")
    paint = cli.add_mutually_exclusive_group()
    paint.add_argument("--force-inpaint", action="store_true")
    paint.add_argument("--skip-inpaint", action="store_true")
    for flag in ("resume", "dry-run", "json"):
        cli.add_argument("--" + flag, action="store_true")
    a = cli.parse_args()
    if a.end_to_end and a.stage not in ("all", "audit"):
        cli.error("--end-to-end requires --stage all or audit")
    if a.verify_i2i and a.skip_inpaint:
        cli.error("--verify-i2i conflicts with --skip-inpaint")
    a.auto_editor |= a.end_to_end
    if a.auto_editor and not a.gflow_stub and a.stage != "audit":
        if not media_id(a.project) or not a.profile or not re.fullmatch(r"[\w.-]+", a.profile):
            cli.error("Automatic editor selection requires --profile and --project UUID")
    if a.preset_benchmark:
        a.prompt = template("t2i_benchmark")
    if not a.out_dir.strip() or (a.prompt is not None and not a.prompt.strip()):
        cli.error("Empty output directory or prompt")
    if any(s and (not s.strip() or s.startswith("-")) for s in (a.profile, a.project)):
        cli.error("Invalid project or profile")
    a.out_dir = Path(a.out_dir).resolve()
    if a.out_dir.exists() and not a.out_dir.is_dir():
        cli.error("Output must be a directory")
    if a.image and not a.image.is_file():
        cli.error("Missing source image")
    if a.source_media_id is not None and not (a.image and a.project and media_id(a.source_media_id)):
        cli.error("--source-media-id requires a UUID, --image and --project")
    if a.gflow_stub:
        if not a.gflow_stub.is_file() or a.gflow_stub.suffix.lower() != ".py":
            cli.error("Expected a local Python stub")
        a.command = [sys.executable, "-B", str(a.gflow_stub.resolve())]
    else:
        exe = Path(os.getenv("GFLOW_BIN") or shutil.which("gflow") or Path.home()/".local/bin/gflow.exe")
        if not exe.is_file() and a.stage != "audit":
            raise PipelineError("GFLOW_NOT_FOUND", str(exe))
        a.command = [str(exe)]
    return a


def decode(path):
    try:
        with Image.open(path, formats=["PNG", "JPEG", "WEBP"]) as image:
            if min(image.size) < 8 or image.width * image.height > 80000000:
                raise ValueError("Unsupported dimensions")
            return np.array(ImageOps.exif_transpose(image).convert("RGBA"))
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise PipelineError("INVALID_IMAGE", f"{path.name}: {exc}") from exc


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def local(root, name):
    if not isinstance(name, str) or not name:
        raise PipelineError("INVALID_PATH", "Missing gflow path")
    path = (root / name).resolve()
    if not path.is_relative_to(root.resolve()):
        raise PipelineError("INVALID_PATH", "File outside stage directory")
    return path


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(uuid4().hex + ".tmp")
    try:
        if isinstance(data, (np.ndarray, Image.Image)):
            im = data if isinstance(data, Image.Image) else Image.fromarray(data)
            im.save(tmp, "PNG", compress_level=3)
        else:
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def validate_response(proc, action):
    raw = proc.stdout.strip().lstrip("\ufeff")
    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    failed = proc.returncode or (isinstance(data, dict) and (
        data.get("ok") is False or data.get("error") or data.get("status") in ("failed", "error")))
    # Auth status is plain text in gflow 0.118. Do not persist session information.
    auth = re.search(
        r"not to the Flow app|not[_ -](?:signed|logged)[_ -]in|no sign.in|unauthenticated|unauthorized|"
        r"auth[_ -]?(?:expired|required|failed)|(?:session|cookies?).{0,35}(?:expired|invalid|missing)|"
        r"(?:expired|invalid|missing).{0,20}(?:session|cookie)|accounts\.google\.com|"
        r"\b(?:login|sign.?in)(?:[ /?\"<]|$)|未登录|登录失效|重新登录|登录过期|"
        r'"(?:authenticated|loggedIn|signedIn|logged_in)"\s*:\s*false', raw + "\n" + proc.stderr, re.I)
    if proc.returncode == 23:
        raise PipelineError("GFLOW_UI_SELECTOR_DRIFT", f"{action}: Flow editor unavailable (exit 23)")
    if auth or (action == "preflight" and (failed or not raw)) or (
            failed and re.search(r"auth|cookie|login|\b40[13]\b|登录", raw + proc.stderr, re.I)):
        raise PipelineError("GFLOW_AUTH_EXPIRED", f"{action}: verify the Flow app session")
    if failed or (action != "preflight" and (not data or not isinstance(data, (dict, list)))):
        raise PipelineError("GFLOW_FAILED", f"{action}: invalid response (exit {proc.returncode})")
    return data


def receipt(data):
    """Keep durable CLI metadata, never cache expiring download links."""
    if isinstance(data, list):
        return [receipt(item) for item in data]
    if isinstance(data, dict):
        return {key: receipt(item) for key, item in data.items()
                if key.lower() not in ("fife_url", "url", "signed_url", "download_url")}
    return data


def generated_file(folder, data):
    # 0.118 uses the actual image encoding's suffix even with --out-file.
    rows = data.get("images", [data]) if isinstance(data, dict) else None
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict):
        raise PipelineError("INVALID_IMAGE", "Expected exactly one generated image")
    row = rows[0]
    path = local(folder, row.get("local_path") or row.get("path") or "image.png")
    if path.suffix.lower() not in FORMATS or not path.is_file():
        raise PipelineError("INVALID_IMAGE", "Generated image missing or unsupported")
    return path, media_id(row.get("media_name"))


class Flow:
    """Publish an immutable raw download via one atomic commit record per call."""
    def __init__(self, args):
        self.args = a = args
        self.root = local(a.out_dir, ".p7a-cache")
        self.identity = [SCHEMA, digest(a.gflow_stub) if a.gflow_stub else "live", a.project, a.profile]
        self.profile = ["--profile", a.profile] if a.profile else []
        self.calls = dict(t2i=0, layers=0, i2i=0)
        self.timings = {}
        self.checked = False
        self.version = "stub-offline" if a.gflow_stub else "unknown"
        self.warnings = []
        self.source_id = a.source_media_id
        self.layer_ids = {}
        self.editor = []
        self.editor_ready = False
        self.marker = local(self.root, "restore-editor.json")
        self.receipts = {}
        self.real_version = None

    def select_editor(self, action):
        a = self.args
        # Use the CLI's environment only for its own client and profile lease.
        interpreter = Path(a.command[0]).resolve().with_name("python.exe" if os.name == "nt" else "python")
        if not interpreter.is_file():
            uv = shutil.which("uv")
            if not uv:
                raise PipelineError("GFLOW_RUNTIME", "Cannot locate the gflow-cli Python environment")
            root = subprocess.run([uv, "tool", "dir"], capture_output=True, text=True, timeout=15)
            if root.returncode or not root.stdout.strip():
                raise PipelineError("GFLOW_RUNTIME", "uv tool dir failed")
            interpreter = Path(root.stdout.strip()) / "gflow-cli" / (
                "Scripts/python.exe" if os.name == "nt" else "bin/python")
        if not interpreter.is_file():
            raise PipelineError("GFLOW_RUNTIME", "gflow-cli interpreter missing")
        proc = subprocess.run([str(interpreter), "-I", "-B", str(HERE/"gflow-editor-compat.py"), action,
                               "--profile", a.profile, "--project", a.project, "--marker", str(self.marker),
                               "--version", self.real_version], capture_output=True, timeout=135,
                              encoding="utf-8", errors="replace")
        status = next((s.split("=", 1)[1] for s in proc.stdout.splitlines()
                       if s.startswith("EDITOR_RESULT=")), "unknown")
        self.editor.append(dict(action=action, status=status))
        atomic(self.root/"editor.json", self.editor)
        if proc.returncode or status not in ("restored", "already-classic", "temporary-classic", "unchanged"):
            raise PipelineError("GFLOW_EDITOR_"+action.upper(), f"{action}: {status}")

    def invoke(self, argv):
        try:
            return subprocess.run(self.args.command + argv, capture_output=True, timeout=420,
                                  encoding="utf-8", errors="replace",
                                  env={**os.environ, "PYTHONUTF8": "1",
                                       **({"GFLOW_CLI_BROWSER_VISIBILITY": "headless"}
                                          if self.args.auto_editor else {})})
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise PipelineError("GFLOW_FAILED", f"{argv[0]}: {type(exc).__name__}") from exc

    def preflight(self):
        start = time.monotonic()
        validate_response(self.invoke(["auth", "status", *self.profile]), "preflight")
        if not self.args.gflow_stub:
            version = self.invoke(["--version"])
            match = re.search(r"\d+\.\d+\.\d+", version.stdout)
            if version.returncode or not match:
                raise PipelineError("GFLOW_FAILED", "Cannot verify gflow version")
            self.version = match.group()
            self.real_version = self.version
        self.checked = True
        self.timings["preflight"] = time.monotonic() - start

    def fetch(self, stage, step, prompt, ref=None, remote_id=None):
        action = {"generate": "t2i", "decompose": "layers", "inpaint": "i2i"}[stage]
        a = self.args
        key = json.dumps([self.identity, step, prompt, digest(ref) if ref else None])
        if remote_id:
            key += ":" + remote_id
        root = local(self.root, stage + "/" + step)
        index = root / (hashlib.sha256(key.encode()).hexdigest() + ".json")
        pending = index.with_suffix(".pending")
        if pending.exists() and a.resume:
            raise PipelineError("GFLOW_OUTPUT_RETAINED", f"{step}: inspect {pending} before resubmitting")
        if index.is_file() and (a.resume or a.stage not in ("all", stage)):
            record = json.loads(index.read_text(encoding="utf-8"))
            folder = local(root, record["folder"])
            for name, sha in record["hashes"].items():
                path = local(folder, name)
                if not path.is_file() or digest(path) != sha:
                    raise PipelineError("INVALID_CACHE", f"{step}: damaged {name}")
            self.version = self.real_version or record["version"]
            if action == "t2i":
                self.source_id = media_id(record.get("mediaId"))
            self.layer_ids = record.get("layerIds", {})
            self.receipts[step] = dict(cached=True, elapsedSec=record.get("elapsedSec"),
                                       file=str((folder/"response.json").relative_to(a.out_dir)))
            self.timings[step] = 0
            return [(label, decode(local(folder, name))) for label, name in record["images"]]
        if a.stage == "audit":
            raise PipelineError("CACHE_MISS", f"{step}: run {stage} before offline audit")
        if not self.checked:
            self.preflight()
        if a.auto_editor and not a.gflow_stub and action != "layers" and not self.editor_ready:
            self.select_editor("prepare")
            self.editor_ready = True
        start = time.monotonic()
        root.mkdir(parents=True, exist_ok=True)
        folder = Path(tempfile.mkdtemp(dir=root))
        try:
            argv = ["image", action]
            output = folder / "image.png"
            if action == "layers":
                argv += [remote_id or str(ref), "--prompt", prompt, "--out-dir", str(folder)]
            else:
                argv += [prompt]
                if ref:
                    argv += ["--ref", str(ref)]
                argv += ["--model", "nano3", "--aspect", "16:9", "--out-file", str(output)]
            if a.project:
                argv += ["--project", a.project]
            self.calls[action] += 1
            proc = self.invoke([*argv, *self.profile, "--json"])
            data = validate_response(proc, action)
            atomic(folder / "response.json", receipt(data))
            if isinstance(data, dict) and a.project and data.get("project_id", a.project) != a.project:
                raise PipelineError("INVALID_PROJECT", f"{step}: unexpected Flow project")
            self.layer_ids = {}
            if action == "layers":
                rows = data.get("layers") if isinstance(data, dict) else None
                if not isinstance(rows, list) or not rows:
                    raise PipelineError("INVALID_LAYER", f"{step}: missing layers")
                if remote_id and data.get("source_media_id", remote_id) != remote_id:
                    raise PipelineError("INVALID_LAYER", f"{step}: unexpected source media")
                base = local(folder, data.get("out_dir") or data.get("folder") or ".")
                files = []
                for row in rows:
                    item = row if isinstance(row, dict) else dict(path=row)
                    path = local(base, item.get("path"))
                    if path.suffix.lower() not in FORMATS:
                        raise PipelineError("INVALID_LAYER", f"{step}: unsupported image")
                    label = str(item.get("name") or path.stem)
                    files.append((label, path))
                    if a.project and media_id(item.get("media_id")):
                        self.layer_ids[label] = item["media_id"]
            else:
                output, mid = generated_file(folder, data)
                if action == "t2i" and a.project:
                    self.source_id = mid
                files = [(step, output)]
            images = [(label, decode(path)) for label, path in files]
            names = [(label, str(path.relative_to(folder))) for label, path in files]
            hashes = {name: digest(folder/name) for name in ["response.json", *(n for _, n in names)]}
            elapsed = time.monotonic() - start
            self.receipts[step] = dict(cached=False, elapsedSec=elapsed,
                                       file=str((folder/"response.json").relative_to(a.out_dir)))
            atomic(index, dict(folder=folder.name, version=self.version, images=names, hashes=hashes, elapsedSec=elapsed,
                               mediaId=self.source_id, layerIds=self.layer_ids))
            pending.unlink(missing_ok=True)
        except Exception:
            if any(f.is_file() for f in folder.rglob("*")):
                atomic(pending, dict(folder=folder.name, step=step))
            else:
                shutil.rmtree(folder)
            raise
        self.timings[step] = time.monotonic() - start
        return images


def alpha(image):
    return image[:, :, 3]


def mask(image):
    return alpha(image) > 20


def bounds(area):
    return list(cv2.boundingRect(area.astype(np.uint8)))


def composite(back, front):
    return np.array(Image.alpha_composite(Image.fromarray(back), Image.fromarray(front)))


class Registration:
    """Layer-to-source similarity. Fall back to local edge correlation on sparse cutouts."""
    def __init__(self, source, warnings):
        self.source = source
        self.h, self.w = source.shape[:2]
        self.size = (self.w, self.h)
        self.warp = runpy.run_path(str(HERE / "sift-register-qa.py"))["warp_rgba"]
        self.sift = cv2.SIFT_create(nfeatures=4500)
        self.gray = cv2.cvtColor(source, cv2.COLOR_RGBA2GRAY)
        self.features = self.sift.detectAndCompute(self.gray, alpha(source))
        self.edges = cv2.Canny(self.gray, 35, 95)
        self.distance = cv2.distanceTransform(255-self.edges, cv2.DIST_L2, 5)
        self.warnings = warnings
        self.records = {}

    def similarity(self, gray, area):
        src, sd = self.features
        points, descriptors = self.sift.detectAndCompute(gray, area)
        if sd is None or len(sd) < 2 or descriptors is None:
            return None
        pairs = cv2.BFMatcher().knnMatch(descriptors, sd, k=2)
        good = [m for m, n in pairs if m.distance < .73*n.distance]
        if len(good) < 5:
            return None
        p = np.float32([points[m.queryIdx].pt for m in good])
        q = np.float32([src[m.trainIdx].pt for m in good])
        matrix, keep = cv2.estimateAffinePartial2D(p, q, method=cv2.RANSAC, ransacReprojThreshold=4)
        if matrix is None or keep.sum() < max(5, .35*len(good)):
            return None
        if not (.85 < matrix[0, 0] < 1.15 and abs(matrix[0, 1]) < .12
                and np.all(np.abs(matrix[:, 2]) < np.array(self.size)*.2)):
            return None
        errors = np.linalg.norm(p @ matrix[:, :2].T + matrix[:, 2] - q, axis=1)
        return matrix, float(np.sqrt(np.mean(errors[keep.ravel() > 0]**2))), "SIFT_RANSAC"

    def fallback(self, image, gray, area):
        # Evaluate displacement in pixels against actual source edges. A textureless
        # unsupported match must not silently acquire a zero registration residual.
        identity = np.eye(2, 3, dtype=np.float32)
        x, y, w, h = cv2.boundingRect(area)
        crop = np.s_[max(0, y-24):y+h+24, max(0, x-24):x+w+24]
        edges = cv2.Canny(gray, 35, 95) | cv2.Canny(area, 30, 60)
        yy, xx = np.nonzero(edges)
        if not len(xx) or not self.edges.any():
            return identity, float(np.hypot(*self.size)), "UNVERIFIED"
        candidates = [(identity, "identity")]
        a, b = [cv2.GaussianBlur(t[crop].astype(np.float32), (5, 5), 1) for t in (edges, self.edges)]
        if min(a.shape) >= 8 and a.std() and b.std():
            shift, response = cv2.phaseCorrelate(a, b)
            seed = identity.copy()
            if response > .04 and max(map(abs, shift)) < max(24, .07*min(self.size)):
                seed[:, 2] = shift
                candidates.append((seed.copy(), "phase"))
            try:
                _, mat = cv2.findTransformECC(a, b, seed, cv2.MOTION_AFFINE,
                                             (cv2.TERM_CRITERIA_COUNT | cv2.TERM_CRITERIA_EPS, 35, 1e-5))
                offset = np.float32([max(0, x-24), max(0, y-24)])
                # Keep only uniform scaling and translation from the local affine fit.
                scale = np.trace(mat[:, :2])/2
                center = np.float32([a.shape[1], a.shape[0]])/2
                delta = mat[:, :2] @ center + mat[:, 2] - center
                if .94 <= scale <= 1.06 and np.max(np.abs(delta)) < max(24, .07*min(self.size)):
                    scaled = identity*scale
                    scaled[:, 2] = delta + (1-scale)*(center+offset)
                    candidates.append((scaled, "ECC"))
            except cv2.error:
                pass  # Non-convergence is common on short, flat earrings.
        xy = np.float32([xx, yy])[:, ::max(1, len(xx)//24000 + 1)]
        def score(candidate):
            mat, _ = candidate
            coords = mat[:, :2] @ xy + mat[:, 2:]
            distances = cv2.remap(self.distance, coords[0].reshape(-1, 1),
                                  coords[1].reshape(-1, 1), cv2.INTER_LINEAR, borderValue=50)
            return float(np.median(distances))
        exact = np.mean(np.max(cv2.absdiff(image, self.source)[:, :, :3][area > 0], axis=1) <= 2)
        mat, method = candidates[0] if exact > .96 else min(candidates, key=score)
        return mat, score((mat, method)), method + "_edge_distance"

    def align(self, name, image):
        if image.shape != self.source.shape:
            image = np.array(Image.fromarray(image).resize(self.size, Image.Resampling.LANCZOS))
        area = mask(image).astype(np.uint8)*255
        if not area.any():
            raise PipelineError("INVALID_LAYER", f"{name}: empty alpha")
        gray = cv2.cvtColor(image, cv2.COLOR_RGBA2GRAY)
        gray[area == 0] = 0
        matrix, residual, method = self.similarity(gray, area) or self.fallback(image, gray, area)
        self.records[name] = dict(method=method, matrix=matrix.tolist(), registrationResidualPx=residual)
        if residual > 1.5:
            self.warnings.append(f"{name}: registrationResidualPx={residual:.3f} ({method})")
        if not np.allclose(matrix, np.eye(2, 3), atol=1e-5):
            image = self.warp(image, matrix, self.size, opaque_background=bool(np.all(area)))
        if not mask(image).any():
            raise PipelineError("INVALID_LAYER", f"{name}: registration outside source")
        return image, residual


def classify(rows, subject, warnings):
    """Use semantic hints when present. Real image layers often returns only paths."""
    accessories = subject is not None
    features = []
    for label, image in rows:
        a = mask(image)
        if not a.any():
            warnings.append(f"Empty cutout: {label}")
            continue
        height, width = a.shape
        m = cv2.moments(a.astype(np.uint8))
        x, y = m["m10"]/m["m00"]/width, m["m01"]/m["m00"]/height
        _, _, w, h = bounds(a)
        rgb = np.median(image[::3, ::3, :3][a[::3, ::3]], axis=0) if a[::3, ::3].any() else image[a, :3][0]
        name = label.lower()
        hint = None
        for key, pattern in [(DECO, "deco|foreground|particle|前景|漂浮"), ("pendant", "pendant|earring|耳坠|耳环"),
                             ("hair", "hair|发束|头发|髮"), (BODY, "subject|body|character|人物|主体|静体"),
                             (BG, "background|^bg|背景")]:
            if re.search(pattern, name):
                hint = key
                break
        features.append(dict(name=name, image=image, hint=hint, x=x, y=y, area=a.mean(),
                             rgb=rgb.astype(float), aspect=h/w, height=h/height))
    result = {}

    def take(key, f):
        features.pop(next(i for i, item in enumerate(features) if item is f))
        result[key] = f["image"]

    if not accessories:
        choices = [f for f in features if f["hint"] in (None, BG) and f["area"] > .45]
        if not choices:
            raise PipelineError("INVALID_LAYER", "Missing background")
        take(BG, max(choices, key=lambda f: (f["hint"] == BG, f["area"])))
    # In pass two the foreground character itself is the background plate.
    # 0.118 names it layer_00_background even when it is transparent RGBA.
    body_hints = (None, BODY, BG) if accessories else (None, BODY)
    choices = [f for f in features if f["hint"] in body_hints and f["area"] > .01]
    if not choices:
        if not accessories:
            raise PipelineError("INVALID_LAYER", "Missing subject")
        warnings.append("No static cutout from accessories. Retained first-round subject.")
        result[BODY] = subject
    else:
        def body_score(f):
            if not accessories:
                return f["area"] - .4*abs(.5-f["x"])
            # The second pass may include a full-canvas context layer as well
            # as the character. Prefer the matching silhouette, not the matte.
            ref = mask(subject)
            test = cv2.resize(mask(f["image"]).astype(np.uint8), ref.shape[::-1],
                              interpolation=cv2.INTER_NEAREST).astype(bool)
            return np.count_nonzero(ref & test)/max(1, np.count_nonzero(ref | test))

        body = max(choices, key=lambda f: (f["hint"] == BODY, body_score(f)))
        take(BODY, body)
    bx, by, bw, bh = bounds(mask(subject if accessories else result[BODY]))
    hh, ww = (subject if accessories else result[BODY]).shape[:2]
    center = (bx + bw*.5)/ww
    body_color = np.median(result[BODY][mask(result[BODY]), :3][::8], axis=0)
    for f in features:
        hint, name = f["hint"], f["name"]
        side = "left" if "left" in name or "左" in name else "right" if "right" in name or "右" in name else (
            "left" if f["x"] < center else "right")
        contrast = np.linalg.norm(f["rgb"] - body_color)/441.7
        near_ear = abs(f["x"]-center) < bw/ww*.85 and by/hh < f["y"] < (by+.8*bh)/hh
        role = None
        if hint == DECO and not accessories:
            role = DECO
        elif accessories:
            if hint == "pendant" or (not hint and near_ear and f["area"] < .07
                                      and f["aspect"] + contrast > 1.1):
                role = "pendant_" + side
        elif hint == "hair" or (not hint and f["height"] > .18 and f["area"] > .004
                                and abs(f["x"]-center) + contrast*.1 > .065 and f["y"] < .85):
            role = "hair_" + side
        elif not hint and f["area"] < .12:
            role = DECO
        if role:
            result[role] = composite(result[role], f["image"]) if role in result else f["image"]
        else:
            warnings.append(f"Unassigned cutout: {name}")
    return result


def decompose(flow, source_path, registration):
    raw = flow.fetch("decompose", "scene", template("layers_scene"), source_path, flow.source_id)
    scene = classify(raw, None, flow.warnings)
    # A single original cutout can be decomposed by ID. Composites need a file.
    body_id = next((flow.layer_ids.get(name) for name, image in raw if image is scene[BODY]), None)
    layers, errors = {}, {}
    for role, im in scene.items():
        layers[role], errors[role] = registration.align("scene/" + role, im)
    ref = flow.root / "decompose" / "subject.png"
    atomic(ref, layers[BODY])
    extras = classify(flow.fetch("decompose", "accessories", template("layers_accessories"), ref, body_id),
                      layers[BODY], flow.warnings)
    for role, im in extras.items():
        aligned, error = registration.align("accessories/" + role, im)
        if role == BODY:
            # A flattened accessory backing must not paint an opaque rectangle
            # over the sky. Preserve the first-round exterior silhouette.
            if mask(aligned).mean() > .9 and mask(layers[BODY]).mean() < .85:
                aligned[:, :, 3] = alpha(layers[BODY])
                flow.warnings.append("Clipped opaque accessory backing to subject silhouette")
            error = max(errors[BODY], error)
        layers[role], errors[role] = aligned, error
    for key in ORDER:
        if key not in layers:
            flow.warnings.append(f"Missing layer: {key}")
    return layers, errors


def residual(base, part):
    area = mask(part)
    # Fraction of the footprint with very similar RGB, graded across JPEG noise.
    diff = np.abs(base[area, :3].astype(np.float32) - part[area, :3]).mean(axis=1)
    missing = alpha(base)[area] < 245
    similarity = np.clip((30-diff)/22, 0, 1)
    similarity[missing] = 1
    return float(similarity.mean()), bool(missing.any())


def feather(base, patch, area):
    # Full replacement inside the occluder, a two-pixel dilation, then a
    # compact 4px smoothstep. Never blend anything beyond that boundary.
    distance = cv2.distanceTransform((~area).astype(np.uint8), cv2.DIST_L2, 5)
    blend = distance < 6
    t = np.clip((6-distance[blend])/4, 0, 1)[:, None]
    weight = t*t*(3-2*t)
    out = base.copy()
    out[blend] = np.rint(base[blend]*(1-weight) + patch[blend]*weight).astype(np.uint8)
    return out


def inpaint(flow, layers, errors, registration, source_path):
    audits = {}
    for base_id, keys, tag in [(BG, HAIR, "clean_bg"), (BODY, PENDANTS, "clean_head")]:
        base = layers[base_id]
        parts = [key for key in keys if key in layers]
        dirty = []
        for key in parts:
            score, missing = residual(base, layers[key])
            if score > LIMIT or missing or flow.args.force_inpaint:
                dirty.append(key)
        if dirty and not flow.args.skip_inpaint:
            path = source_path if base_id == BG else flow.root/"decompose"/"subject.png"
            raw = flow.fetch("inpaint", tag, template("i2i_" + tag), path)[0][1]
            patch, error = registration.align("i2i/" + tag, raw)
            area = np.logical_or.reduce([mask(layers[k]) for k in dirty])
            layers[base_id] = feather(base, patch, area)
            errors[base_id] = max(errors[base_id], error)
        for key in parts:
            triggered = key in dirty and not flow.args.skip_inpaint
            score, missing = residual(layers[base_id], layers[key])
            limited = missing or score > LIMIT or flow.args.skip_inpaint
            status = "NEEDS_INPAINT" if limited else "INPAINTED_CLEAN" if triggered else "VERIFIED_CLEAN"
            if limited:
                flow.warnings.append(f"{key}: NEEDS_INPAINT, swing <= 0.25")
            area = mask(layers[key])
            mad = 0.
            if triggered:
                ring = cv2.dilate(area.astype(np.uint8), np.ones((17, 17), np.uint8)).astype(bool)
                ring &= ~area & (alpha(base) > 245)
                if ring.any():
                    nearby = np.median(base[ring, :3], axis=0)
                    mad = float(np.abs(layers[base_id][area, :3] - nearby).mean())
                else:
                    flow.warnings.append(f"{key}: no opaque reference ring for color delta")
            audits[key] = dict(status=status, maxAllowedSwingScale=.25 if limited else 1.,
                               occlusionCoveragePx=int(area.sum()), backingResidualScore=score,
                               inpaintTriggered=triggered, inpaintColorDeltaMad=mad)
    return audits


def clean_edges(image, background):
    a = alpha(image)
    band = (a > 0) & (a < 255) & (cv2.dilate((a <= 8).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)
    if not band.any():
        return 0.
    rgb = image[band, :3].astype(np.float32)
    bg = background[band, :3].astype(np.float32)
    spill = np.clip(1 - np.linalg.norm(rgb-bg, axis=1)/80, 0, 1)
    # Pull contaminated RGB towards adjacent opaque strand colour, never change alpha.
    core = (a > 245).astype(np.float32)
    weights = cv2.boxFilter(core, -1, (5, 5))[band]
    near = cv2.boxFilter(image[:, :, :3]*core[:, :, None], -1, (5, 5))[band]
    near /= np.maximum(weights[:, None], 1e-6)
    factor = .35*np.maximum(spill, (rgb.max(axis=1) < 30).astype(float))*(weights > 0)
    image[band, :3] = np.rint(rgb + (near-rgb)*factor[:, None]).clip(0, 255).astype(np.uint8)
    return float(spill.mean())


def topology(image, evaluate, spill):
    audit = dict(evaluated=evaluate, externalContours=0, interiorHoleCount=0, interiorHolePixels=0,
                 filledHoleRisk=False, edgeSpillScore=spill)
    if not evaluate:
        return audit, None
    a = alpha(image)
    binary = (a > 20).astype(np.uint8)
    contours, hierarchy = cv2.findContours(binary, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    outer, holes = [], np.zeros_like(binary)
    for contour, tree in zip(contours, hierarchy[0]):
        if cv2.contourArea(contour) < 24:
            continue
        if tree[3] < 0:
            outer.append(contour)
        else:
            x, y, w, h = cv2.boundingRect(contour)
            inside = np.zeros((h, w), np.uint8)
            cv2.drawContours(inside, [contour], -1, 1, cv2.FILLED, offset=(-x, -y))
            inside[a[y:y+h, x:x+w] > 8] = 0
            if inside.sum() >= 24:
                holes[y:y+h, x:x+w] |= inside
                audit["interiorHoleCount"] += 1
    hull = cv2.contourArea(cv2.convexHull(np.concatenate(outer))) if outer else 0
    solidity = sum(cv2.contourArea(c) for c in outer)/max(hull, 1)
    audit.update(externalContours=len(outer), interiorHolePixels=int(holes.sum()),
                 filledHoleRisk=bool(binary.mean() > .01 and not audit["interiorHoleCount"] and solidity > .92))
    return audit, holes.astype(bool)


def binding(key, area, body):
    x, y, w, h = bounds(area)
    cx, cy = x + w//2, y + h//2
    pivot, tip = [cx, cy], [cx, y+h-1]
    kind = {BG: "camera_bg", BODY: "head_base", DECO: "float_deco"}.get(key)
    if key in PENDANTS:
        kind = "pendulum_rigid"
        def middle(row):
            columns = np.flatnonzero(area[row])
            return [int(columns[len(columns)//2]), row]
        pivot, tip = middle(y), middle(y+h-1)
    elif key in HAIR:
        kind = "ribbon_chain"
        bx, by, bw, bh = bounds(body)
        head = body.copy()
        head[by+max(1, round(bh*.55)):] = False
        distance = cv2.distanceTransform((~head).astype(np.uint8), cv2.DIST_L2, 5)
        yy, xx = np.nonzero(area)
        root = np.argmin(distance[yy, xx] + .15*np.abs(yy-(by+.22*bh)) + .02*np.abs(xx-(bx+bw/2)))
        end = np.argmax((xx-xx[root])**2 + (yy-yy[root])**2)
        pivot, tip = [[int(xx[i]), int(yy[i])] for i in (root, end)]
    moving = key in HAIR + PENDANTS
    anchor = dict(parentLayerId=BODY if moving else None, pivotPx=pivot, tipPx=tip,
                  inheritParentMotion=1 if moving else 0)
    motion = dict(kind=kind, maxAngleDeg=12 if key in PENDANTS else 6 if key in HAIR else 0,
                  stiffness=65 if key in PENDANTS else 36, damping=.68,
                  phaseOffsetRad=1.2 if key.endswith("right") else 0,
                  segments=6 if key in HAIR else 1, cyclesPerLoop=3 if key in PENDANTS else 2)
    return anchor, motion


def isolation(key, layers, holes, warnings):
    image = layers[key]
    side = key.split("_")[1]
    visible = alpha(image) == 0
    for other in (*HAIR, *PENDANTS, DECO):
        if other != key and other in layers:
            visible &= alpha(layers[other]) == 0
    if key in HAIR:
        name, kind = "hair_hole_" + side, "hair_hole_bg"
        visible &= (alpha(layers[BODY]) == 0) & (alpha(layers[BG]) == 255)
        sample = holes & visible
        if sample.any():
            n, labels, stats, _ = cv2.connectedComponentsWithStats(sample.astype(np.uint8))
            sample = labels == 1 + np.argmax(stats[1:n, cv2.CC_STAT_AREA])
        else:
            warnings.append(f"{name}: no clear hole, sampling adjacent sky")
            dist = cv2.distanceTransform((~mask(image)).astype(np.uint8), cv2.DIST_L2, 5)
            sample = visible & (dist >= 2) & (dist <= 12)
    else:
        name, kind = "cheek_" + side, "cheek_static"
        body = layers[BODY]
        x, y, w, h = bounds(mask(image))
        yy, xx = np.ogrid[:image.shape[0], :image.shape[1]]
        dx = xx-(x+w-1) if side == "left" else x-xx
        # Interior face-side strip only. Reject non-skin, eyes, edges and clothing.
        red, green, blue = body[:, :, :3].astype(np.int16).transpose(2, 0, 1)
        skin = (red > 75) & (red >= green) & (red > blue) & (green > blue-20) & (red-green < 105)
        skin &= alpha(body) == 255
        skin = cv2.erode(skin.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        sample = visible & skin & (dx >= 18) & (dx <= 45) & (yy >= y) & (yy <= y+max(12, int(.7*h)))
    yy, xx = np.nonzero(sample)
    if not len(xx):
        warnings.append(f"{name}: no reliable isolation samples")
        return None
    indices = np.linspace(0, len(xx)-1, min(len(xx), 2500), dtype=int)
    return dict(id=name, label=name, kind=kind, targetLayerId=key, rectPx=bounds(sample),
                samplePointsPx=np.column_stack((xx[indices], yy[indices])).tolist())


def sheet(path, source, layers, holes):
    # All panels share one overview scale. Earrings use a 3x detail crop.
    width = 480
    height = max(240, min(480, round(width*source.shape[0]/source.shape[1])))
    preview = Image.new("RGB", (3*width, 3*(height+28)), "#151822")
    draw = ImageDraw.Draw(preview)
    yy, xx = np.indices((height, width))
    board = Image.fromarray(np.uint8(95 + 38*((xx//12 + yy//12) % 2))).convert("RGB")
    full = layers[BG]
    for key in ORDER[1:]:
        if key in layers:
            full = composite(full, layers[key])
    images = dict(layers, source=source, zero_motion=full)
    for i, key in enumerate(("source", BG, BODY, *HAIR, DECO, *PENDANTS, "zero_motion")):
        x, y = i%3*width, i//3*(height+28)
        detail = key in PENDANTS
        draw.text((x+10, y+7), key + ("  3x" if detail else "") + ("  MISSING" if key not in images else ""))
        if key not in images:
            continue
        im = Image.fromarray(images[key])
        if key in holes:
            im.paste((0, 240, 255, 160), mask=Image.fromarray(holes[key]))
        if detail:
            l, t, r, b = im.getbbox()
            cx, cy = (l+r)//2, (t+b)//2
            dw, dh = max(1, im.width//6), max(1, im.height//6)
            im = im.crop((cx-dw, cy-dh, cx+dw, cy+dh))
        tile = ImageOps.contain(im, (width, height), method=Image.Resampling.LANCZOS)
        panel = board.copy()
        panel.paste(tile, ((width-tile.width)//2, (height-tile.height)//2), tile)
        preview.paste(panel, (x, y+28))
    atomic(path, preview)
    return float(np.mean(cv2.absdiff(full, source)[:, :, :3]))


def publish(flow, source, layers, errors, registration, audits):
    a = flow.args
    out = a.out_dir
    start = time.monotonic()
    height, width = source.shape[:2]
    specs, rois, holes = [], [], {}
    # Match the stage's 2% visibility floor. Stray 1/255 pixels in CLI cutouts
    # otherwise extend the earring crop across the entire image.
    for key in HAIR + PENDANTS:
        if key in layers:
            image = layers[key]
            image[alpha(image) <= 5] = 0
    for z, key in enumerate(ORDER):
        if key not in layers:
            continue
        image = layers[key]
        area = mask(image)
        spill = clean_edges(image, layers[BG]) if key in HAIR + PENDANTS else 0.
        hole_audit, interior = topology(image, key in HAIR, spill)
        if key in HAIR:
            holes[key] = interior
            if hole_audit["filledHoleRisk"]:
                flow.warnings.append(f"{key}: filledHoleRisk")
        if key in HAIR + PENDANTS:
            roi = isolation(key, layers, interior, flow.warnings)
            if roi:
                rois.append(roi)
        anchor, motion = binding(key, area, mask(layers[BODY]))
        backing = audits.get(key, dict(status="VERIFIED_CLEAN", maxAllowedSwingScale=1.,
                                       occlusionCoveragePx=0, backingResidualScore=0.,
                                       inpaintTriggered=False, inpaintColorDeltaMad=0.))
        path = f"layers/{key}.png"
        atomic(local(out, path), image)
        specs.append(dict(id=key, label=key, role=key, zIndex=z, imagePath=path,
                          visibleByDefault=True, bboxPx=bounds(alpha(image) > 0),
                          alphaCoverageRatio=float((alpha(image) > 0).mean()),
                          registrationResidualPx=errors[key], anchor=anchor, motion=motion,
                          holeAudit=hole_audit, backingAudit=backing))
    sheet_path = out / "p7a_pipeline_layers_sheet.png"
    mad = sheet(sheet_path, source, layers, holes)
    flow.timings["audit"] = time.monotonic() - start
    sha = digest(out / "source.png")
    provenance = dict(mode="stub-offline" if a.gflow_stub else "live-gflow-nano3",
                      gflowVersion=flow.version, sourceMode="external-image" if a.image else "t2i-generated",
                      sourceSha256=sha, stageTimingsSec=flow.timings, gflowCallCount=flow.calls,
                      warnings=flow.warnings)
    if a.project:
        provenance["flowProjectId"] = a.project
    if flow.source_id:
        provenance["sourceMediaId"] = flow.source_id
    if a.prompt:
        provenance["sourcePrompt"] = a.prompt
    project = dict(schemaVersion=SCHEMA, projectId="p7a-" + sha[:16], title="P7A · Layered Wallpaper",
                   width=width, height=height, durationSec=6, fps=60, sourceImagePath="source.png",
                   layers=specs, isolationRois=rois, provenance=provenance)
    atomic(flow.root/"audit"/"registration.json", dict(layers=registration.records, zeroMotionMad=mad))
    target = out / "layered-wallpaper.json"
    atomic(target, project)
    return dict(projectPath=str(target), sheetPath=str(sheet_path), zeroMotionMad=mad, layerCount=len(specs))


def execute(flow):
    a = flow.args
    result = dict(ok=True, stage=a.stage, warnings=flow.warnings, gflowCallCount=flow.calls)
    if a.dry_run:
        if a.image:
            decode(a.image)
        plan = ["auth status", "import image" if a.image else "image t2i --model nano3 --aspect 16:9",
                "image layers scene", "image layers accessories", "image i2i --ref --model nano3 --aspect 16:9",
                "audit"]
        plan = plan[:[1, 2, 4, 5, 6, 6][STAGES.index(a.stage)]]
        if a.skip_inpaint:
            plan = [item for item in plan if "i2i" not in item]
        if a.stage == "audit":
            plan = ["audit from cache"]
        if a.end_to_end:
            plan.append("verify-layered-isolation.mjs")
        return dict(result, dryRun=True, plan=plan, concurrency=1,
                    inpaint="skip" if a.skip_inpaint else "force" if a.force_inpaint else "as-needed")
    if a.stage == "preflight":
        flow.preflight()
        return dict(result, gflowVersion=flow.version)
    path = a.out_dir / "source.png"
    if a.image:
        source = decode(a.image)
        flow.timings["generate"] = 0
    else:
        source = flow.fetch("generate", "source", a.prompt)[0][1]
    if not mask(source).any():
        raise PipelineError("INVALID_IMAGE", "Source has no visible pixels")
    atomic(path, source)
    if a.image:
        atomic(flow.root / "generate" / "external.png", source)
    if a.stage == "generate":
        return dict(result, sourceImagePath=str(path))
    registration = Registration(source, flow.warnings)
    layers, errors = decompose(flow, path, registration)
    if a.stage == "decompose":
        for key, image in layers.items():
            atomic(flow.root/"decompose"/"aligned"/(key+".png"), image)
        atomic(flow.root/"decompose"/"registration.json", registration.records)
        return dict(result, layers=list(layers))
    audits = inpaint(flow, layers, errors, registration, path)
    atomic(flow.root/"inpaint"/"backing.json", audits)
    if a.verify_i2i:
        if any(entry["inpaintTriggered"] for entry in audits.values()):
            result["i2iCheck"] = dict(applied=True, steps=[k for k in flow.receipts if k.startswith("clean_")])
        else:
            # Test the original full-canvas reference, without overwriting a verified plate.
            probe = flow.fetch("inpaint", "clean_bg", template("i2i_clean_bg"), path)[0][1]
            changed = not np.array_equal(source, probe)
            if not changed or not mask(probe).any() or abs(probe.shape[1]/probe.shape[0]-16/9) > .02:
                raise PipelineError("INVALID_I2I", "No valid 16:9 edited image")
            check_path = a.out_dir/"i2i-check.png"
            atomic(check_path, probe)
            result["i2iCheck"] = dict(applied=False, changed=True, sha256=digest(check_path),
                                      width=probe.shape[1], height=probe.shape[0], path=str(check_path))
    if a.stage == "inpaint":
        for key in (BG, BODY):
            atomic(flow.root/"inpaint"/(key+".png"), layers[key])
        return dict(result, backing=audits)
    return dict(result, **publish(flow, source, layers, errors, registration, audits))


@contextmanager
def output_lock(flow):
    # Serialize writes across CLI calls and video encoding. The OS releases
    # the lock on exit, including a process crash.
    if flow.args.dry_run or not flow.args.auto_editor:
        yield
        return
    flow.root.mkdir(parents=True, exist_ok=True)
    with (flow.root/"run.lock").open("a+b") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise PipelineError("GFLOW_BUSY", "This output directory is already running") from exc
        yield


def run_pipeline(flow):
    a = flow.args
    start = time.monotonic()
    manage = a.auto_editor and not (a.dry_run or a.gflow_stub or a.stage == "audit")
    if manage and flow.marker.exists():
        # Recover a hard stop even if all subsequent requests are cache hits.
        flow.preflight()
        flow.select_editor("restore")
    try:
        result = execute(flow)
    finally:
        if manage and flow.real_version and flow.marker.exists():
            flow.select_editor("restore")
    if a.dry_run:
        return result
    result.update(editor=flow.editor, receipts=flow.receipts)
    if a.end_to_end:
        out = a.out_dir
        html = out / ("p7a_stub_preview.html" if a.gflow_stub else "p7a_live_preview.html")
        check = subprocess.run(["node", str(HERE/"verify-layered-isolation.mjs"), "--project",
                                result["projectPath"], "--out-dir", str(out), "--html", str(html)],
                               capture_output=True, encoding="utf-8", errors="replace")
        report = out/"p7a-isolation-report.json"
        result.update(html=str(html), isolationReport=str(report), elapsedSec=time.monotonic()-start)
        result["ok"] = (check.returncode == 0 and report.is_file()
                        and json.loads(report.read_text(encoding="utf8")).get("pass") is True)
        atomic(out/"auto-result.json", result)
        if not result["ok"]:
            raise PipelineError("ISOLATION_FAILED", f"See {report}")
    return result


def main():
    cv2.setNumThreads(2)
    flow = Flow(arguments())
    with output_lock(flow):
        return run_pipeline(flow)


if __name__ == "__main__":
    try:
        print(json.dumps(main(), allow_nan=False))
    except (Exception, KeyboardInterrupt) as exc:
        print(json.dumps(dict(ok=False, code=exc.code if isinstance(exc, PipelineError) else "PIPELINE_FAILED",
                              message=str(exc) or type(exc).__name__)), file=sys.stderr)
        sys.exit(1)
