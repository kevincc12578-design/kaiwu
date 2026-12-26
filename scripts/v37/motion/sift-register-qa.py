"""OpenCV registration and visual checks for straight-alpha RGBA8 layers."""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw


class RegistrationError(ValueError):
    code = "SIFT_LOW_INLIERS"


def estimate_sift(source_rgba, layer_rgba, min_inliers=12):
    """Fit the layer-to-source similarity, excluding invisible RGB from matches."""
    sift = cv2.SIFT_create(nfeatures=6000)

    def features(rgba):
        rgba = np.asarray(rgba)
        gray = cv2.cvtColor(rgba, cv2.COLOR_RGBA2GRAY)
        mask = cv2.threshold(rgba[:, :, 3], 32, 255, cv2.THRESH_BINARY)[1]
        gray[mask == 0] = 0
        return sift.detectAndCompute(gray, mask)

    src, sd = features(source_rgba)
    layer, ld = features(layer_rgba)
    matches = []
    if sd is not None and len(sd) >= 2 and ld is not None:
        pairs = cv2.BFMatcher(cv2.NORM_L2).knnMatch(ld, sd, k=2)
        matches = [m for m, n in pairs if m.distance < 0.75 * n.distance]
    matrix, mask = None, None
    if len(matches) >= 2:
        matrix, mask = cv2.estimateAffinePartial2D(
            np.float32([layer[m.queryIdx].pt for m in matches]),
            np.float32([src[m.trainIdx].pt for m in matches]),
            method=cv2.RANSAC, ransacReprojThreshold=3.0)
    count = int(np.count_nonzero(mask)) if mask is not None else 0
    if matrix is None or count < min_inliers or not np.isfinite(matrix).all():
        raise RegistrationError(f"SIFT_LOW_INLIERS: {count} inliers, need {min_inliers}")
    return matrix, count


def warp_rgba(layer_rgba, matrix, size, *, opaque_background=False):
    premul = np.asarray(layer_rgba, dtype=np.float32) / 255
    premul[:, :, :3] *= premul[:, :, 3:]
    border = cv2.BORDER_REPLICATE if opaque_background else cv2.BORDER_CONSTANT
    result = cv2.warpAffine(premul, matrix, size, flags=cv2.INTER_LINEAR, borderMode=border)
    alpha = result[:, :, 3:]
    rgb = result[:, :, :3]
    np.divide(rgb, alpha, out=rgb, where=alpha > 1e-4)
    rgb[alpha[:, :, 0] <= 1e-4] = 0
    return np.rint(np.clip(result, 0, 1) * 255).astype(np.uint8)


def register_layer_sift(source_rgba, layer_rgba, min_inliers=12):
    """Return registered RGBA, inlier count and the fitted 2x3 matrix."""
    matrix, count = estimate_sift(source_rgba, layer_rgba, min_inliers)
    h, w = np.asarray(source_rgba).shape[:2]
    return warp_rgba(layer_rgba, matrix, (w, h)), count, matrix


def fill_rear_hair(mask, rear, patch):
    """Composite a four-pixel inward feather beneath the existing shadow."""
    samples = []
    for part in (patch, rear):
        pixels = np.asarray(part)
        visible = pixels[pixels[:, :, 3] >= 128, :3]
        if visible.size:
            luma = visible @ np.float32([.299, .587, .114])
            samples.append(visible[luma <= np.median(luma)])
    if not samples:
        return patch  # No real hair colour to sample. Leave the gap for the gate.
    color = np.rint(.9 * np.median(np.concatenate(samples), axis=0)).astype(np.uint8)
    distance = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    t = np.minimum(distance / 4, 1)
    alpha = t*t*(3-2*t)
    # Keep the original patch and already covered rear hair visible.
    alpha *= 1 - np.asarray(rear.getchannel("A"), dtype=np.float32) / 255
    fill = np.zeros((*mask.shape, 4), np.uint8)
    fill[:, :, :3] = color
    fill[:, :, 3] = np.rint(alpha * 255).astype(np.uint8)
    return Image.alpha_composite(Image.fromarray(fill), patch)


def check_rear_hair(face_rgba, rear_hair_rgba, shadow_patch_rgba, out_png, out_json, auto_fill=True):
    """Check the hidden core and the turn sweep. Update the caller's patch in place."""
    face, rear, patch = (Image.fromarray(np.asarray(x)) for x in
                         (face_rgba, rear_hair_rgba, shadow_patch_rgba))
    w, h = face.size
    mask = np.asarray(face.getchannel("A")) >= 128
    box = Image.fromarray(mask).getbbox()
    if not box:
        raise ValueError("Empty face base")
    dx = max(1, round((box[2] - box[0]) * .05))
    back = Image.alpha_composite(rear, patch)
    core = cv2.erode(mask.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    before = core & (np.asarray(back.getchannel("A")) < 128)
    if auto_fill and before.any():
        patch = fill_rear_hair(mask, rear, patch)
        if isinstance(shadow_patch_rgba, Image.Image):
            shadow_patch_rgba.paste(patch)
        else:
            shadow_patch_rgba[...] = np.asarray(patch)
        back = Image.alpha_composite(rear, patch)
    gaps = core & (np.asarray(back.getchannel("A")) < 128)
    filled = int((before & ~gaps).sum())
    patched = np.zeros_like(mask)
    frames = []

    def shift(part, x):
        result = Image.new("RGBA", part.size)
        result.paste(part, (x, 0))
        return result

    for turn in (-1, 0, 1):
        # The rear plane follows the cranium with a smaller, opposite parallax.
        offset = -turn * round(dx * .25)
        moved = shift(face, turn * dx)
        behind = shift(back, offset)
        # The outer two pixels contain the feather, not an opaque backing.
        exposed = (core if auto_fill else mask) & (np.asarray(moved.getchannel("A")) < 128)
        covered = np.asarray(behind.getchannel("A")) >= 128
        gaps |= exposed & ~covered
        patched |= exposed & covered & (np.asarray(shift(rear, offset).getchannel("A")) < 128)
        frames.append(Image.alpha_composite(behind, moved))
    marked = np.array(frames[1])
    marked[gaps] = (255, 0, 255, 255)
    frames.append(Image.fromarray(marked))
    # Keep all four panels at native resolution, cropped around the sweep.
    region = (max(0, box[0]-2*dx), max(0, box[1]-dx), min(w, box[2]+2*dx), min(h, box[3]+dx))
    tw, th = region[2]-region[0], region[3]-region[1]
    sheet = Image.new("RGB", (4*tw, th), "#555562")
    for i, frame in enumerate(frames):
        tile = frame.crop(region)
        sheet.paste(tile, (i*tw, 0), tile)
    Path(out_png).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_png, optimize=True, compress_level=9)
    # Measure the patch's luminance step against adjacent visible rear hair.
    fill = np.asarray(patch.getchannel("A")) >= 128
    edge = cv2.dilate(fill.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    rim = edge & ~fill & (np.asarray(rear.getchannel("A")) >= 128)
    delta = abs(float(np.asarray(back.convert("L"))[fill].mean()) -
                float(np.asarray(rear.convert("L"))[rim].mean())) if rim.any() else 0.
    missing = int(gaps.sum())
    report = dict(missingPixels=missing, autoFilledPixels=filled, patchedByP3=bool(patched.any()),
                  lumaDelta=round(delta, 3), passed=missing == 0)
    Path(out_json).parent.mkdir(parents=True, exist_ok=True)
    Path(out_json).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def build_qa_sheets(orig_rgb, parts_ordered, out_compare_jpg, out_contact_jpg, *, eye_mask=None):
    original = Image.fromarray(np.asarray(orig_rgb)).convert("RGB")
    w, h = original.size
    composed = Image.new("RGBA", (w, h), "#FF00FF")
    tw, th = max(1, round(320*w/max(w, h))), max(1, round(320*h/max(w, h)))
    contact = Image.new("RGB", (4*tw, ((len(parts_ordered)+3)//4)*(th+18)), "#FF00FF")
    labels = ImageDraw.Draw(contact)
    for i, part in enumerate(parts_ordered):
        image = Image.fromarray(np.asarray(part))
        # The rig clips the complete iris and glints to the sclera at rest.
        # Show their unmasked texture in the contact sheet.
        if eye_mask is not None and i in (7, 8):
            visible = image.copy()
            visible.putalpha(Image.fromarray(cv2.multiply(np.asarray(image.getchannel("A")),
                                                          np.asarray(eye_mask), scale=1/255)))
            composed.alpha_composite(visible)
        else:
            composed.alpha_composite(image)
        tile = image.resize((tw, th), Image.Resampling.LANCZOS)
        x, y = i % 4 * tw, i // 4 * (th+18)
        contact.paste(tile, (x, y), tile)
        labels.rectangle((x, y+th, x+tw-1, y+th+17), fill="#20202C")
        labels.text((x+4, y+th+2), f"{i:02d}", fill="white")
    compare = Image.new("RGB", (w*2, h))
    compare.paste(original)
    compare.paste(composed, (w, 0))
    for image, path in ((compare, out_compare_jpg), (contact, out_contact_jpg)):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        image.save(path, quality=94, subsampling=0, optimize=True, progressive=True)
