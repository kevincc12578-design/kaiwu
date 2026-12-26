"""Restore visible RGB from a local master. Parts are ordered back to front.

A shared subpixel translation is estimated only for matching, nontrivial
silhouettes. Registered layers retain their alpha and hidden RGB. Overlap
ratios use the smaller of the two visible contour pixel counts as denominator.
"""
import argparse
import json
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageFilter

try:
    import numpy as np
except ImportError:
    np = None


def decode(path, size=None):
    try:
        with Image.open(path, formats=("PNG",) if size else None) as image:
            image.load()
            rgba = image.convert("RGBA")
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError(f"INVALID_IMAGE: {path}") from exc
    if size and rgba.size != size:
        raise ValueError(f"SIZE_MISMATCH: {path} ({rgba.size} vs {size})")
    return rgba


def mask(alpha, minimum=128):
    return alpha.point([0] * minimum + [255] * (256 - minimum))


def count(binary):
    return binary.histogram()[255]


def coverage(layers):
    alpha = Image.new("L", layers[0].size)
    for layer in layers:
        alpha = ImageChops.screen(alpha, layer.getchannel("A"))
    return alpha


def translate(image, dx, dy):
    return image.transform(image.size, Image.Transform.AFFINE, (1, 0, -dx, 0, 1, -dy),
                           resample=Image.Resampling.BILINEAR)


def register(alpha, composite):
    # A solid canvas, poor match or identical masks provide no reliable offset.
    if alpha.getextrema() == (255, 255) or not alpha.getbbox():
        return (0, 0)
    def error(candidate):
        hist = ImageChops.difference(alpha, candidate).histogram()
        return sum(i * n for i, n in enumerate(hist))
    baseline = error(composite)
    if baseline == 0 or baseline > 0.25 * 255 * count(mask(alpha)):
        return (0, 0)
    best, offset = baseline, (0, 0)
    for step in (1, .5, .25):
        x, y = offset
        for i in (-step, 0, step):
            for j in (-step, 0, step):
                if i or j:
                    trial = error(translate(composite, x + i, y + j))
                    if trial < best:
                        best, offset = trial, (x + i, y + j)
    return offset if best < .5 * baseline else (0, 0)


def contours(layer, inside):
    # Local 3x3 range in alpha and premultiplied luma catches both cut
    # outlines and duplicated fine strokes, ignoring RGB in transparent pixels.
    alpha = layer.getchannel("A")
    luma = ImageChops.multiply(layer.convert("L"), alpha)
    if np is not None:
        edge = np.zeros((layer.height, layer.width), dtype=bool)
        for channel in (alpha, luma):
            a = np.pad(np.asarray(channel), 1, mode="edge")
            windows = np.lib.stride_tricks.sliding_window_view(a, (3, 3))
            edge |= np.ptp(windows, axis=(-2, -1)) >= 24
        hits = Image.fromarray(edge.astype("uint8") * 255)
    else:
        def gradient(channel):
            return ImageChops.subtract(channel.filter(ImageFilter.MaxFilter(3)),
                                       channel.filter(ImageFilter.MinFilter(3)))
        hits = mask(ImageChops.lighter(gradient(alpha), gradient(luma)), 24)
    return ImageChops.darker(inside, ImageChops.darker(mask(alpha), hits))


def restore(master, layers):
    free = mask(master.getchannel("A"), 1)
    counts = [0] * len(layers)
    rgb = master.convert("RGB")
    for i in reversed(range(len(layers))):
        layer = layers[i]
        alpha = layer.getchannel("A")
        owner = ImageChops.darker(free, mask(alpha, 220))
        free = ImageChops.subtract(free, owner)
        counts[i] = count(owner)
        # Copy straight RGB exactly. Keeping the original fractional alpha
        # preserves antialiasing without creating a second hard silhouette.
        layer.paste(rgb, mask=owner)
        layer.putalpha(alpha)
    return counts


def run(args):
    paths = [Path(s.strip()) for group in args.parts for s in group.split(",") if s.strip()]
    if not paths:
        raise ValueError("INVALID_IMAGE: no layers")
    master = decode(args.source)
    layers = [decode(path, master.size) for path in paths]
    outputs = [args.out_dir / path.name for path in paths]
    targets = [p.resolve() for p in [*outputs, args.overlap_png, args.overlap_report] if p]
    originals = {p.resolve() for p in [args.source, *paths]}
    if len(set(targets)) != len(targets) or originals.intersection(targets):
        raise ValueError("OUTPUT_CONFLICT: use unique file names outside the original files")

    alpha = master.getchannel("A")
    composite = coverage(layers)
    offset = register(alpha, composite)
    if any(offset):
        layers = [translate(layer, *offset) for layer in layers]
        composite = coverage(layers)
    inside, combined = mask(alpha), mask(composite)
    union = count(ImageChops.lighter(inside, combined))
    iou = count(ImageChops.darker(inside, combined)) / union if union else 1.0

    pairs = []
    highlight = Image.new("L", master.size)
    previous = None
    for i, layer in enumerate(layers):
        current = contours(layer, inside)
        if previous is not None:
            shared = ImageChops.darker(previous, current)
            hits = count(shared)
            pairs.append(dict(back=paths[i-1].name, front=paths[i].name, overlapPixels=hits,
                              overlapRatio=hits / max(1, min(count(previous), count(current)))))
            highlight = ImageChops.lighter(highlight, shared)
        previous = current

    report = dict(ok=True, compositeIoU=iou, registrationOffset=offset,
                  restoredPixelCounts=restore(master, layers), overlapPairs=pairs,
                  reportPng=str(args.overlap_png) if args.overlap_png and not args.dry_run else None)
    if not args.dry_run:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        for path, layer in zip(outputs, layers):
            layer.save(path, "PNG")
        if args.overlap_png:
            args.overlap_png.parent.mkdir(parents=True, exist_ok=True)
            master.paste((255, 0, 255, 255), mask=highlight)
            master.save(args.overlap_png, "PNG")
        if args.overlap_report:
            args.overlap_report.parent.mkdir(parents=True, exist_ok=True)
            args.overlap_report.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--source", type=Path, required=True)
    cli.add_argument("--parts", nargs="+", required=True, help="Back to front, comma or space separated")
    cli.add_argument("--out-dir", type=Path, required=True)
    cli.add_argument("--overlap-report", type=Path)
    cli.add_argument("--overlap-png", type=Path)
    cli.add_argument("--dry-run", action="store_true")
    try:
        print(json.dumps(run(cli.parse_args())))
    except (ValueError, OSError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)
