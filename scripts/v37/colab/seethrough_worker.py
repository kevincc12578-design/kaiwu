"""See-through on Colab. Local --probe and --verify-pack never load GPU code."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

REPO = "shitagaki-lab/see-through"
REVISION = "fc4440db7c076518e313f378e28b1504e9886a95"
PSD = "decomposed.psd"
ARCHIVE = "live2d-parts.tar.gz"
# V3's 23 tags, in drawing order. Preserve the original depth order within each group.
GROUPS = {
    "hair_back": ("back hair",),
    "body_torso": ("neck", "bottomwear", "legwear", "footwear", "tail", "wings"),
    "collar_clothes": ("neckwear", "topwear"),
    "face_base": ("face", "ears", "nose"),
    "eyes_state_b": ("irides", "eyebrow", "eyewhite", "eyelash"),
    "mouth_closed": ("mouth",),
    "hair_left": (),
    "hair_right": (),
    "hair_front": ("front hair",),
    "accessory": ("headwear", "eyewear", "earwear", "objects"),
    "hands_gesture": ("handwear",),
}


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def probe(path):
    from PIL import Image
    require(path.is_file(), "Missing image")
    with Image.open(path, formats=("PNG", "JPEG", "WEBP")) as image:
        require(max(image.size) <= 30000 and image.width * image.height <= 80_000_000,
                "Image exceeds PSD or memory limits")
        image.verify()
    with Image.open(path) as image:
        image.load()
        return image.size


def restore_layer(layer, side, size):
    """Undo the official center_square_pad_resize, including odd padding."""
    from PIL import Image
    w, h = size
    full = max(size)
    x, y = (full - w) // 2, (full - h) // 2
    box = tuple(v * side / full for v in (x, y, x + w, y + h))
    canvas = Image.new("RGBA", (side, side))
    canvas.alpha_composite(layer.topil().convert("RGBA"), (layer.left, layer.top))
    restored = canvas.resize(size, Image.Resampling.BICUBIC, box=box)
    # Remove near-invisible noise around the generated masks.
    restored.putalpha(restored.getchannel("A").point(lambda a: a if a > 4 else 0))
    return restored


def group_layers(psd, size, target):
    from PIL import Image
    from psd_tools import PSDImage
    require(psd.width == psd.height, "Unexpected inference canvas")
    document = PSDImage.new("RGBA", size, depth=8)
    roles = {tag: role for role, tags in GROUPS.items() for tag in tags}
    groups = {}
    for layer in psd:
        tag = layer.name
        require(tag in roles, f"Unknown See-through tag {tag}")
        image = restore_layer(layer, psd.width, size)
        box = image.getbbox()
        if not box:
            continue
        document.create_pixel_layer(image.crop(box), name=tag, left=box[0], top=box[1])
        role = roles[tag]
        if role in groups:
            groups[role].alpha_composite(image)
        else:
            groups[role] = image
    document.save(target)
    # Split only real outer hair pixels. Keep the bangs over the face.
    front = groups.get("hair_front")
    face = groups.get("face_base")
    if front and face and len(groups) <= 8:
        left, _, right, _ = face.getbbox()
        w, h = size
        for role, box in (("hair_left", (0, 0, left, h)), ("hair_right", (right, 0, w, h))):
            section = front.crop(box)
            if section.getbbox():
                groups[role] = Image.new("RGBA", size)
                groups[role].paste(section, box)
                front.paste((0, 0, 0, 0), box)
    return groups


def export_pack(source, out, gpu, psd_path):
    from psd_tools import PSDImage
    size = probe(source)
    out.mkdir(parents=True, exist_ok=True)
    groups = group_layers(PSDImage.open(psd_path), size, out / PSD)
    parts = []
    for z, role in enumerate(GROUPS):
        if role not in groups or not (box := groups[role].getbbox()):
            continue
        image = groups[role].crop(box)
        path = out / f"{role}.png"
        image.save(path)
        parts.append(dict(id=role, name=role, role=role, file=path.name, width=image.width,
                          height=image.height, sha256=sha(path), zIndex=z,
                          bounds=dict(x=box[0], y=box[1], width=image.width, height=image.height)))
    require(8 <= len(parts) <= 10, f"INSUFFICIENT_PARTS: {len(parts)} nonempty parts")
    source_name = bytes.fromhex(os.environ["KW_NAME_HEX"]).decode() if "KW_NAME_HEX" in os.environ else source.name
    manifest = dict(schemaVersion="3.7.3", generator=REPO, sourceAsset=source_name,
                    sourceSha256=sha(source), colabGpuUsed=gpu, width=size[0], height=size[1],
                    psdFile=PSD, parts=parts)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    with tarfile.open(out / ARCHIVE, "w:gz", compresslevel=2) as archive:
        for name in ["manifest.json", PSD, *(p["file"] for p in parts)]:
            archive.add(out / name, arcname=name)
    print("KW_PACK_SHA256=" + sha(out / ARCHIVE), flush=True)


def verify_pack(source, out):
    """Extract only regular, bounded members into the caller's private staging directory."""
    from PIL import Image
    size = probe(source)
    allowed = {"manifest.json", PSD, *(role + ".png" for role in GROUPS)}
    seen = set()
    total = 0
    with tarfile.open(out / ARCHIVE, "r|gz") as archive:
        for item in archive:
            total += item.size
            require(item.isfile() and item.name in allowed - seen and 0 < item.size
                    and not item.sparse and total <= 2_000_000_000, "Invalid archive member")
            if item.name == "manifest.json":
                require(item.size <= 65536, "Oversized manifest")
            seen.add(item.name)
            with archive.extractfile(item) as src, (out / item.name).open("xb") as dst:
                shutil.copyfileobj(src, dst)
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    parts = manifest["parts"]
    require(manifest["schemaVersion"] == "3.7.3" and manifest["generator"] == REPO
            and manifest["sourceSha256"] == sha(source) and manifest["sourceAsset"] == source.name
            and (manifest["width"], manifest["height"]) == size and manifest["psdFile"] == PSD
            and isinstance(manifest["colabGpuUsed"], str) and manifest["colabGpuUsed"]
            and isinstance(parts, list) and 8 <= len(parts) <= 10, "Invalid manifest")
    require(seen == {"manifest.json", PSD, *(p["file"] for p in parts)}, "Unexpected file list")
    # Pillow skips some RGBA layers in n_frames. Read the PSD layer-info count directly.
    with (out / PSD).open("rb") as stream:
        header = stream.read(26)
        require(header[:6] == b"8BPS\x00\x01" and header[22:] == b"\x00\x08\x00\x03", "Invalid PSD")
        for _ in range(2):
            stream.seek(int.from_bytes(stream.read(4), "big"), 1)
        section = int.from_bytes(stream.read(4), "big")
        info = int.from_bytes(stream.read(4), "big")
        count = abs(int.from_bytes(stream.read(2), "big", signed=True))
        require(4 <= count <= 23 and 20 * count <= info < section <= (out / PSD).stat().st_size,
                "Invalid layered PSD")
    with Image.open(out / PSD, formats=("PSD",)) as psd:
        require(psd.size == size, "Invalid PSD dimensions")
        psd.load()
    previous = -1
    for part in parts:
        role = part["role"]
        require(role in GROUPS and part["id"] == part["name"] == role
                and part["file"] == role + ".png"
                and previous < part["zIndex"] == list(GROUPS).index(role), "Invalid role")
        previous = part["zIndex"]
        path = out / part["file"]
        require(sha(path) == part["sha256"], "Part SHA-256 mismatch")
        b = part["bounds"]
        require(all(type(b[k]) is int for k in ("x", "y", "width", "height"))
                and b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size[0]
                and b["y"] + b["height"] <= size[1], "Invalid bounds")
        with Image.open(path, formats=("PNG",)) as image:
            require(image.mode == "RGBA" and image.size == (part["width"], part["height"])
                    == (b["width"], b["height"])
                    and image.getbbox() == (0, 0, image.width, image.height), "Invalid part")


def run_gpu(source, out, resolution):
    import torch
    require(torch.cuda.is_available(), "CUDA_UNAVAILABLE")
    gpu = torch.cuda.get_device_properties(0)
    gib = gpu.total_memory / (1 << 30)
    offload = gib < 14 or "T4" in gpu.name or gpu.major < 8
    print(f"GPU {gpu.name}, {gib:.1f} GiB, group_offload={offload}", flush=True)
    repo = Path("/content/see-through")
    if not repo.exists():
        subprocess.run(["git", "clone", f"https://github.com/{REPO}.git", repo], check=True)
        subprocess.run(["git", "checkout", "--detach", REVISION], cwd=repo, check=True)
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True)
    require(head.strip() == REVISION, "Incompatible See-through checkout")
    if not (repo / "assets").exists():
        (repo / "assets").symlink_to("common/assets")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-r", "requirements.txt"],
                   cwd=repo, check=True)
    with tempfile.TemporaryDirectory(dir="/content") as tmp:
        command = [sys.executable, "inference/scripts/inference_psd.py", "--srcp", str(source),
                   "--save_dir", tmp, "--resolution", str(resolution), "--save_to_psd",
                   "--disable_progressbar"]
        if offload:
            command.append("--group_offload")
        subprocess.run(command, cwd=repo, check=True)
        export_pack(source, out, gpu.name, Path(tmp) / f"{source.stem}.psd")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=os.getenv("KW_INPUT", "/content/in.png"))
    parser.add_argument("--out-dir", type=Path, default=os.getenv("KW_OUT", "/content/out"))
    parser.add_argument("--resolution", type=int, default=os.getenv("KW_RESOLUTION", "1280"))
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--verify-pack", action="store_true")
    parser.add_argument("--archive-sha256")
    # colab exec -f runs in a notebook kernel with its own argv.
    args = parser.parse_args([] if "ipykernel" in sys.modules and "KW_INPUT" in os.environ else None)
    if args.probe:
        width, height = probe(args.input)
        print(json.dumps(dict(width=width, height=height)))
    elif args.verify_pack:
        require(sha(args.out_dir / ARCHIVE) == args.archive_sha256, "Archive SHA-256 mismatch")
        verify_pack(args.input, args.out_dir)
    else:
        run_gpu(args.input.resolve(), args.out_dir.resolve(), args.resolution)
