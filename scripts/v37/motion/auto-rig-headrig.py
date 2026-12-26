"""Regenerate a HeadRig 3.7.5 skin from a portrait, prompt or reproducible preset."""
import hashlib
import random
import re
import runpy
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
from PIL import Image, ImageColor

# Both scripts are standalone entry points with hyphenated names.
rig = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name("auto-rig-scene.py"))))

# Skin, cheek, iris, lower iris, lip, hair, hairstyle, pupil, jewelry.
PALETTES = {
    "bald-studio": ("FFF4EE", "FF9DB2", "8E74D8", "DFC8FF", "B75468", "958CA6",
                    "bald", "round", "silver-drop"),
    "silver-frost": ("F2EEFA", "E6A3C7", "277AA8", "7AF5FF", "AD5D80", "C1D4EF",
                     "short-bob", "star", "ring-chain"),
    "cherry-vamp": ("FFE7DC", "FA8191", "AE194A", "FFADAC", "BC3659", "511E37",
                    "twin-side", "heart", "gem-heart")
}
COLORS = {
    "silver|银": "CBD7ED", "white|白": "F3F1EE", "black|黑": "292135",
    "gold(?:en)?|blond[e]?|金": "EDBC61", "blue|蓝": "408ADE",
    "teal|cyan|青": "2DC9C2", "green|绿|碧": "36AE82", "red|红": "C52F4C",
    "pink|粉": "FF8DAD", "violet|purple|紫": "9A6CDB", "brown|棕|褐": "784135",
    "amber|琥珀": "D98A30",
}


def mix(a, b, ratio):
    return "".join(f"{round(int(a[i:i+2],16)*(1-ratio)+int(b[i:i+2],16)*ratio):02X}"
                   for i in (0, 2, 4))


def describe(prompt, feature, fallback):
    for word, color in COLORS.items():
        if re.search(rf"(?:{word})\s*(?:色的?|色)?\s*(?:{feature})", prompt):
            return color
    return fallback


def sample(rgb, face, eyes):
    x, y, w, h = face
    yy, xx = np.indices(rgb.shape[:2], dtype=np.float32)
    u, v = (xx-x)/w, (yy-y)/h
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    sat = hsv[:,:,1]
    lum = hsv[:,:,2]

    def color(region, fallback, score=None):
        values = rgb[region]
        if not len(values):
            return fallback
        if score is not None:
            weights = score[region]
            values = values[weights >= np.percentile(weights, 82)]
        return "".join(f"{round(c):02X}" for c in np.median(values, axis=0))

    if not eyes:
        eyes = [(x+.27*w, y+.43*h), (x+.73*w, y+.43*h)]
    gap = eyes[1][0] - eyes[0][0]
    mid = ((eyes[0][1]+eyes[1][1])*.5-y)/h
    eye = np.zeros_like(u, bool)
    for i, j in eyes:
        eye |= (xx-i)**2 + (yy-j)**2 < (.137*gap)**2
    eye &= (lum > 38) & (sat > 18)
    skin = color((abs(u-.5)<.18) & (abs(v-mid-.13)<.085), "FFDCC8")
    cheek = color((abs(abs(u-.5)-.24)<.105) & (abs(v-mid-.135)<.07), skin, sat)
    iris = color(eye, "56446A", sat)
    lower = color(eye, mix(iris, "FFFFFF", .5), lum.astype(float)+.18*sat)
    lips = (abs(u-.5)<.145) & (abs(v-mid-.32)<.105)
    red = rgb[:,:,0].astype(float)-rgb[:,:,1]
    lip = color(lips, "AC5D6C", red+.17*sat)
    hair = color((abs(u-.5)<.35) & (v<.055) & (v>-.215), "564963")
    return skin, cheek, iris, lower, lip, hair


def recipe(args, image):
    text = (args.prompt or "").lower()
    base = args.preset or ("silver-frost" if re.search("silver|ice|frost|银|冰|雪", text)
                           else "cherry-vamp" if re.search("cherry|vamp|樱|血族", text) else "bald-studio")
    skin, blush, iris, lower, lip, hair, cut, pupil, jewelry = PALETTES[base]
    rng = random.Random(f"{text}/{args.seed}/{base}")
    fangs = args.preset == "bald-studio" or base == "cherry-vamp" or bool(re.search("虎牙|fang", text))
    if not args.preset:
        if image:
            image.thumbnail((1280, 720), Image.Resampling.LANCZOS)
            rgb = np.asarray(image)
            skin, blush, iris, lower, lip, hair = sample(rgb, *rig.detect(rgb, "portrait"))
        else:
            hair = describe(text, "hair|locks|bob|发|髮|长发|短发", hair)
            iris = describe(text, "eye|iris|pupil|瞳|眸|眼", iris)
            lower = mix(iris, "FFFFFF", .52)
            lip = describe(text, "lips?|唇", lip)
            if re.search("tan|deep skin|dark skin|小麦|黑皮|深肤", text):
                skin = "AC7053"
            for pattern, style in [("star|星瞳", "star"), ("heart|心瞳", "heart"), ("cat|竖瞳", "cat")]:
                if re.search(pattern, text):
                    pupil = style
        cut = "bald" if re.search("bald|光头", text) else (
            "twin-side" if re.search("twin|双马尾|双辫", text) or cut == "twin-side" else "short-bob")
    if not image and (args.seed or args.prompt):
        tint = rng.choice(["FFB57D", "8BCBFF", "FF89AF", "C4ABFF"])
        iris = mix(iris, tint, rng.uniform(.055, .19))
        lower = mix(lower, tint, rng.uniform(.08, .24))
        hair = mix(hair, tint, rng.uniform(.04, .15))
    return dict(seed=args.seed, presetId=args.preset or "custom", skinBaseHex="#"+skin,
                skinShadowHex="#"+mix(skin, "8F465B", .32), blushHex="#"+blush,
                blushOpacity=round(rng.uniform(.22,.48), 3), irisPrimaryHex="#"+iris,
                irisSecondaryHex="#"+lower, pupilStyle=pupil, lashHex="#"+mix(hair, "211B33", .7),
                browHex="#"+mix(hair, "42384F", .45), browThickness=round(rng.uniform(.7,1.38), 3),
                lipHex="#"+lip, mouthInnerHex="#"+mix(lip, "631931", .65), fangsEnabled=fangs,
                earringStyle=jewelry, earringHex="#8E93B4", earringSide=rng.choice(["both","left","right"]),
                hairStyle=args.hair or cut, hairHex="#"+hair, chinSharpness=round(rng.uniform(.3,.8), 3),
                eyeScale=round(rng.uniform(.89,1.16), 3))


def textures(args, style, work, dest):
    """Separate a registered texture sheet and restore visible RGB before trimming."""
    bald = style["hairStyle"] == "bald"
    colors = np.array([ImageColor.getrgb(style[key]) for key in
                       ("irisPrimaryHex", "irisSecondaryHex", "hairHex")])
    # Keep green eyes or hair out of the chroma key.
    channel = int(np.argmin((colors - colors.mean(axis=1, keepdims=True)).max(axis=0)))
    key_color = ("#FF0000", "#00FF00", "#0000FF")[channel]
    prompt = (f"Original 2D character texture atlas, seed {args.seed}. {args.prompt or ''} "
              f"Flat solid pure {key_color} key background throughout. No shadows, face, skin, text or lashes. "
              "Two identical fully round, detailed isolated anime irises, centers at 25% and 75% width, "
              f"25% height, diameter 37% of height, {style['pupilStyle']} pupils, "
              f"{style['irisPrimaryHex']} to {style['irisSecondaryHex']} highlights. ")
    if not bald:
        prompt += (f"Bottom half only: isolated front fringe for {style['hairStyle']} hair, "
                   f"color {style['hairHex']}, floating centered bangs with fine strands. ")
    atlas = rig.generate(prompt, work / "atlas.png", args.image, provider=args.provider)
    atlas.thumbnail((1536, 864), Image.Resampling.LANCZOS)
    rgb = np.asarray(atlas)
    h, w = rgb.shape[:2]
    plane, other, last = np.roll(rgb.astype(np.float32), -channel, axis=2).transpose(2,0,1)
    key = plane - np.maximum(other, last)
    if np.mean(key > 90) < .2:
        raise rig.RigError("GFLOW_FAILED", "Texture atlas lacks the required chroma key")
    alpha = np.uint8(255*(1-rig.smooth((key-32)/90)))
    regions = {"irisLeft": (0,0,w//2,h//2), "irisRight": (w//2,0,w,h//2)}
    if not bald:
        regions["hairFront"] = (0,h//2,w,h)
    source = work / "registered.png"
    Image.fromarray(np.dstack((rgb,alpha))).save(source)
    parts = []
    for name, (x,y,r,b) in regions.items():
        mask = np.zeros_like(alpha)
        mask[y:b,x:r] = alpha[y:b,x:r]
        part = work / (name+".png")
        if (mask > 220).sum() < w*h*.005:
            raise rig.RigError("GFLOW_FAILED", f"Missing atlas part: {name}")
        Image.fromarray(np.dstack((rgb, mask))).save(part)
        parts.append(part)
    report = rig.restore(source, parts, dest)
    paths = {}
    for part in parts:
        output = dest / part.name
        with Image.open(output) as texture:
            box = texture.getchannel("A").point(lambda a: 255 if a >= 96 else 0).getbbox()
            cropped = texture.crop(box)
        cropped.save(output)
        paths[part.stem+"Path"] = part.name
    return paths, report


def headrig(args, image, work, dest):
    style = recipe(args, image)
    provenance = dict(mode="external-image" if image else "procedural-regen")
    if args.prompt:
        provenance["prompt"] = args.prompt
    if image:
        with args.image.open("rb") as src:
            provenance["sourceImageSha256"] = hashlib.file_digest(src, "sha256").hexdigest()
    custom, restored = {}, None
    if args.provider in rig.MODELS:
        # Keep 3.7.5 readers compatible. The manifest carries the actual provider/model.
        provenance["mode"] = rig.LEGACY if args.provider == rig.LEGACY else "external-image"
        custom, restored = textures(args, style, work, dest)
    params = dict(angleX=0, angleY=0, angleZ=0, eyeLOpen=.85, eyeROpen=.85, eyeLSmile=0,
                  eyeRSmile=0, eyeBallX=0, eyeBallY=0, browLY=0, browRY=0, browLAngle=0,
                  browRAngle=0, mouthOpen=0, mouthForm=0, mouthSkew=0)
    pendulum = dict(enabled=True, gravityGain=1, stiffness=38, damping=4.6, headAccelGain=1.15,
                    maxAngleRad=.68, irisJellyStiffness=150, irisJellyDamping=9.5, irisJellyGain=.12)
    identity = hashlib.sha256(repr((style, provenance)).encode()).hexdigest()[:16]
    # Send just the relative paths over MCP. Embed matching bytes in the
    # project for offline WebGL imports without filesystem access.
    embedded = {key[:-4]+"DataUri": rig.png_uri(dest / path) for key, path in custom.items()}
    project = dict(schemaVersion="3.7.5-headrig", projectId="headrig-"+identity,
                   title=args.preset or args.prompt or args.image.stem, width=720, height=720,
                   fps=60, durationSec=8, backgroundHex="#E1E3F3", recipe=style, defaultParams=params,
                   pendulum=pendulum, sourceProvenance=provenance, customTextures={**custom, **embedded})
    rig.write_json(dest / "headrig-project.json", project)
    return dict(recipe=style, customTextures=custom, sourceProvenance=provenance, restoredReport=restored)


if __name__ == "__main__":
    rig.main(headrig, head=True)
