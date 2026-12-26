"""Colab relative depth inference and an offline, Pillow-only PNG verifier."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageChops, ImageFilter, ImageStat

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"


def load(path, depth=False):
    formats = ("PNG",) if depth else ("PNG", "JPEG", "WEBP")
    with Image.open(path, formats=formats) as image:
        if min(image.size) < 3 or image.width * image.height > 80_000_000:
            raise ValueError("Unsupported dimensions")
        image.verify()
    with Image.open(path, formats=formats) as image:
        if depth and ("A" in image.getbands() or "transparency" in image.info):
            if image.convert("RGBA").getchannel("A").getextrema()[0] != 255:
                raise ValueError("Transparent depth pixels")
        return image.convert("L" if depth else "RGB")


def sobel(image):
    # Sum opposite polarities to get absolute derivatives on Pillow's unsigned L channel.
    def derivative(weights):
        def apply(sign):
            return image.filter(ImageFilter.Kernel((3, 3), [sign * w for w in weights], scale=4))
        return ImageChops.add(apply(1), apply(-1))
    dx = derivative([-1, 0, 1, -2, 0, 2, -1, 0, 1])
    dy = derivative([-1, -2, -1, 0, 0, 0, 1, 2, 1])
    # Kernel copies rather than filters the outermost pixels.
    return ImageChops.add(dx, dy).crop((1, 1, image.width - 1, image.height - 1))


def verify(source, path):
    original = load(source).convert("L")
    depth = load(path, depth=True)
    if depth.size != original.size:
        raise ValueError("Depth size differs from source")
    deviation = ImageStat.Stat(depth).stddev[0]
    if deviation < 2:
        raise ValueError("Flat depth map")
    # Compare strong depth boundaries against nearby image edges, ignoring texture
    # visible only in the artwork. Bound the tolerance in a common analysis space.
    original.thumbnail((768, 768), Image.Resampling.LANCZOS)
    if min(original.size) < 3:
        raise ValueError("Unsupported aspect ratio")
    edges = sobel(original)
    boundaries = sobel(depth.resize(original.size, Image.Resampling.LANCZOS))
    threshold = max(1, boundaries.getextrema()[1] // 6)
    mask = boundaries.point(lambda x: 255 if x >= threshold else 0)
    # Limit alignment tolerance to one pixel. Ignore weak texture on high-contrast
    # sources, while still allowing a low-contrast drawing to supply evidence.
    edge_threshold = min(20, max(1, edges.getextrema()[1] // 8))
    nearby = edges.filter(ImageFilter.MaxFilter(3)).point(lambda x: 255 if x >= edge_threshold else 0)
    count = mask.histogram()[255]
    score = ImageChops.multiply(nearby, mask).histogram()[255] / max(count, 1)
    if score < 0.6:
        raise ValueError(f"Insufficient edge alignment ({score:.4f})")
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return dict(ok=True, width=depth.width, height=depth.height, stdDev=round(deviation, 4),
                edgeAlignmentScore=round(score, 5), sha256=digest)


def infer(source, path):
    import torch
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA_UNAVAILABLE")
    try:
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "transformers>=4.42,<5"],
                       check=True)
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation
    image = load(source)
    processor = AutoImageProcessor.from_pretrained(MODEL)
    model = AutoModelForDepthEstimation.from_pretrained(MODEL).to("cuda").eval()
    with torch.inference_mode():
        inputs = processor(images=image, return_tensors="pt").to("cuda")
        predicted = model(**inputs).predicted_depth
        data = torch.nn.functional.interpolate(predicted.unsqueeze(1), size=(image.height, image.width),
                                               mode="bicubic", align_corners=False)[0, 0]
        data = (data - data.min()) / (data.max() - data.min()).clamp_min(1e-8)
        pixels = (data * 255).round().byte().cpu().numpy()
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pixels).save(path, format="PNG")
    print("KW_DEPTH_GPU=" + torch.cuda.get_device_name(0), flush=True)
    print("KW_DEPTH_SHA256=" + hashlib.sha256(path.read_bytes()).hexdigest(), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=os.getenv("KW_INPUT", "/content/in.png"))
    parser.add_argument("--depth", type=Path, default=os.getenv("KW_DEPTH", "/content/depth.png"))
    parser.add_argument("--verify-depth", action="store_true")
    parser.add_argument("--normalize", type=Path, help="Convert a generated gflow image to aligned 8-bit PNG")
    args = parser.parse_args([] if "ipykernel" in sys.modules and "KW_INPUT" in os.environ else None)
    if not args.verify_depth:
        infer(args.input, args.depth)
        return
    try:
        if args.normalize:
            size = load(args.input).size
            generated = load(args.normalize).convert("L")
            generated.resize(size, Image.Resampling.LANCZOS).save(args.depth, format="PNG")
        print(json.dumps(verify(args.input, args.depth)))
    except Exception as error:
        print(json.dumps(dict(ok=False, error=dict(code="INVALID_DEPTH_MAP", message=str(error)))),
              file=sys.stderr)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
