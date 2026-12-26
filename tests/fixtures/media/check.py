"""A06 offline integrity gate. No model calls or automatic human sign-off."""

import argparse
import base64
import copy
import hashlib
import itertools
import json
import math
import re
import sys
import tempfile
from collections import Counter
from fractions import Fraction
from pathlib import Path

import av
import numpy as np

HERE = Path(__file__).resolve().parent
PLAN = {
    "case.webm": (
        "video/webm",
        "de91a9a269fa8dea1ccaf22ccd8889df21450837868c0096d27d844c2b51925f",
    ),
    "note.mp3": (
        "audio/mpeg",
        "bfcc4a60a306918ae6f80f10fa1bc88aaf916e7c504024baef91bd422cba33b3",
    ),
}
GROUPS = {"screen": (12, 4), "voice": (8, 3), "silent": (6, 2), "conflict": (4, 1)}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def decode(path, tracks):
    pts, samples, peak, rotations = [], 0, 0, set()
    ends = {}
    with av.open(str(path)) as src:
        require(sorted(s.type for s in src.streams) == sorted(tracks), "tracks")
        for f in src.decode():
            t = int(f.pts * f.time_base * 1000000)
            if isinstance(f, av.VideoFrame):
                require(not pts or t > pts[-1], "pts")
                pts.append(t)
                rotations.add(f.rotation)
                ends["video"] = t + round(f.duration * f.time_base * 1000000)
            else:
                samples += f.samples
                peak = max(peak, float(np.abs(f.to_ndarray().astype(float)).max()))
                ends["audio"] = int(
                    (f.pts * f.time_base + Fraction(f.samples, f.sample_rate)) * 1000000
                )
    require(
        set(ends) == set(tracks) and ("audio" not in tracks or peak > 0), "empty track"
    )
    require(len(rotations) <= 1, "rotation change")
    steps = {b - a for a, b in itertools.pairwise(pts)}
    return {
        "endUs": ends,
        "frames": len(pts),
        "samples": samples,
        "rotation": next(iter(rotations), 0),
        "vfr": len(steps) > 1 and max(steps) - min(steps) > 1000,
    }


def originals(folder):
    ext = json.loads(
        next(HERE.parents[2].glob("*.spec.json")).read_text(encoding="utf-8-sig")
    )["planExtension"]
    for name, (mime, digest) in PLAN.items():
        raw = re.search(
            "data:" + mime + ";base64,([A-Za-z0-9+/=]+)", ext["beforeBodyEnd"]
        )[1]
        data = base64.b64decode(raw, validate=True)
        require(sha(data) == ext["mediaSha256"][name] == digest, "plan digest")
        path = folder / name
        path.write_bytes(data)
        print(
            name,
            decode(path, ["video", "audio"] if name.endswith("webm") else ["audio"]),
        )


def validate(case, answer, media):
    require(
        set(answer) == {"target", "observations", "decision"}
        and answer["target"] in ("event.date", "event.booth")
        and answer["decision"] == "needs_confirmation",
        "target",
    )
    obs = answer["observations"]
    group = case["group"]
    expected = {
        "screen": ["audio", "video"],
        "silent": ["video"],
        "voice": ["audio", "audio"],
        "conflict": ["audio", "audio", "video"],
    }[group]
    require([o["track"] for o in obs] == expected, "observations")
    key = case["id"]
    for i, o in enumerate(obs):
        visual = o["track"] == "video"
        require(
            set(o)
            == {"track", "file", "spanUs", "value", "region" if visual else "quote"},
            "observation fields",
        )
        name = key + (
            ".wav" if group == "voice" or group == "conflict" and i == 1 else ".mp4"
        )
        require(o["file"] == name, "source")
        start, end = o["spanUs"]
        require(
            type(start) == type(end) == int
            and 0 <= start < end <= media[name]["endUs"][o["track"]],
            "time",
        )
        if visual:
            x, y, w, h = o["region"]
            require(
                all(type(n) in (float, int) and math.isfinite(n) for n in o["region"])
                and x >= 0
                and y >= 0
                and w > 0
                and h > 0
                and x + w <= 1
                and y + h <= 1,
                "region",
            )
        else:
            require(isinstance(o["quote"], str) and o["quote"].strip(), "quote")
        if group == "conflict" and i == 0:
            require(o["value"] is None, "tentative")
        else:
            pattern = (
                r"(?:0[1-9]|1[012])\.(?:0[1-9]|[12][0-9]|3[01])"
                if answer["target"] == "event.date"
                else r"B-[0-9]{2}"
            )
            require(
                isinstance(o["value"], str) and re.fullmatch(pattern, o["value"]),
                "value",
            )
    if group == "voice":
        require(obs[0]["spanUs"][1] <= obs[1]["spanUs"][0], "order")
    if group != "silent":
        require(
            (obs[-2]["value"] == obs[-1]["value"]) == (group == "screen"), "relation"
        )


def reopen_region(path, region):
    # Match the generated blue field panel in encoded (pre-rotation) coordinates.
    with av.open(str(path)) as src:
        frame = next(src.decode(video=0))
        rgb = frame.to_ndarray(format="rgb24").astype(int)
    mask = np.max(np.abs(rgb - [220, 237, 255]), axis=2) <= 9
    x, y, w, h = region
    left, right = round(x * frame.width), round((x + w) * frame.width)
    top, bottom = round(y * frame.height), round((y + h) * frame.height)
    overlap = mask[top:bottom, left:right].sum()
    require(
        overlap > 0.8 * max(mask.sum(), (right - left) * (bottom - top)),
        "panel mismatch",
    )


def inspect(data, root):
    require(
        set(data) == {"schemaVersion", "permissionRef", "cases"}
        and data["schemaVersion"] == "3.7.0"
        and data["permissionRef"] == "A06-local-synthetic",
        "permission",
    )
    cases = data["cases"]
    expected = {
        f"{g}-{i + 1:02}": (g, "holdout" if i >= n - h else "development")
        for g, (n, h) in GROUPS.items()
        for i in range(n)
    }
    require(
        len(cases) == 30
        and {c["id"]: (c["group"], c["split"]) for c in cases} == expected,
        "split",
    )
    media, seen = {}, set()
    for c in cases:
        g, key = c["group"], c["id"]
        public = c["split"] == "development"
        require(
            set(c)
            == {"id", "group", "split", "files"} | ({"draft"} if public else set()),
            "answer leak",
        )
        suffixes = {"voice": [".wav"], "conflict": [".wav", ".mp4"]}.get(g, [".mp4"])
        require([f["file"] for f in c["files"]] == [key + s for s in suffixes], "files")
        for f in c["files"]:
            name = f["file"]
            raw = (root / name).read_bytes()
            digest = sha(raw)
            require(
                f == {"file": name, "sha256": digest, "bytes": len(raw)}
                and digest not in seen,
                "digest",
            )
            seen.add(digest)
            tracks = (
                ["audio"]
                if name.endswith(".wav")
                else ["video"]
                if g == "silent"
                else ["video", "audio"]
            )
            info = media[name] = decode(root / name, tracks)
            if "video" in tracks:
                n = int(key[-2:])
                require(info["rotation"] == (90 if n % 3 == 2 else 0), "rotation")
                require(info["vfr"] == (n % 3 == 1), "vfr")
        if public:
            validate(c, c["draft"], media)
            for o in c["draft"]["observations"]:
                if o["track"] == "video":
                    reopen_region(root / o["file"], o["region"])
    require({p.name for p in root.iterdir()} == set(media), "extra files")
    return media


def review(case, record, media):
    require(record["hashes"] == [f["sha256"] for f in case["files"]], "review binding")
    votes = record["votes"]
    require(len(votes) in (2, 3), "review count")
    ids = [v["reviewer"].strip().casefold() for v in votes]
    require(all(ids) and len(set(ids)) == len(ids), "reviewer")
    for vote in votes:
        validate(case, vote["answer"], media)
    if votes[0]["answer"] != votes[1]["answer"]:
        require(len(votes) == 3, "adjudication")
    else:
        require(len(votes) == 2, "unexpected override")


def negatives(data, media, root):
    cases = data["cases"]
    c = cases[0]

    def reject(reason, fn, *args):
        try:
            fn(*args)
        except ValueError as exc:
            if str(exc) == reason:
                return
            raise
        raise RuntimeError("accepted " + reason)

    for reason, index, field, value in [
        ("time", 0, "spanUs", [0, 999999999]),
        ("region", 1, "region", [0.9, 0, 0.2, 0.1]),
        ("source", 0, "file", "voice-01.wav"),
        ("value", 1, "value", ""),
    ]:
        a = copy.deepcopy(c["draft"])
        a["observations"][index][field] = value
        reject(reason, validate, c, a, media)
    for reason, index, patch in [
        ("answer leak", 8, {"draft": {}}),
        ("split", 0, {"split": "holdout"}),
        ("digest", 0, {"files": [dict(c["files"][0], sha256="0" * 64)]}),
    ]:
        d = copy.deepcopy(data)
        d["cases"][index].update(patch)
        if reason == "answer leak":
            d["cases"].insert(0, d["cases"].pop(index))
        reject(reason, inspect, d, root)
    reject("panel mismatch", reopen_region, root / "screen-01.mp4", [0, 0, 0.1, 0.1])
    voice = next(case for case in cases if case["group"] == "voice")
    swapped = copy.deepcopy(voice["draft"])
    swapped["observations"].reverse()
    reject("order", validate, voice, swapped, media)
    conflict = next(case for case in cases if case["group"] == "conflict")
    collapsed = copy.deepcopy(conflict["draft"])
    obs = collapsed["observations"]
    obs[1]["value"] = obs[2]["value"]
    reject("relation", validate, conflict, collapsed, media)
    record = {"hashes": [c["files"][0]["sha256"]], "votes": []}
    reject("review count", review, c, record, media)
    record["votes"] = [
        {"reviewer": "test", "answer": copy.deepcopy(c["draft"])} for _ in range(2)
    ]
    reject("reviewer", review, c, record, media)
    record["votes"][1]["reviewer"] = "other"
    record["votes"][1]["answer"]["observations"][0]["spanUs"][0] += 1
    reject("adjudication", review, c, record, media)
    record["votes"].append({"reviewer": "arbiter", "answer": c["draft"]})
    review(c, record, media)
    record["hashes"] = []
    reject("review binding", review, c, record, media)
    print("negative=14 adjudicationBranch=1 (test doubles only)")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=HERE)
    parser.add_argument(
        "--reviews", action="store_true", help="read private review JSON on stdin"
    )
    args = parser.parse_args()
    data = json.loads((args.root / "manifest.json").read_text(encoding="utf8"))
    with tempfile.TemporaryDirectory() as tmp:
        originals(Path(tmp))
    root = args.root / "cohort"
    media = inspect(data, root)
    if args.root.resolve() == HERE:
        require(
            sha((HERE / "manifest.json").read_text(encoding="utf8").encode())
            == "5564d230209d18e987eb02ada8d9dd204c9ede99f457cfdd8ad8307f031ed1de",
            "frozen manifest",
        )
    negatives(data, media, root)
    print(
        "synthetic cases=30 localOnly=30 files=",
        len(media),
        "vfr=",
        sum(v["vfr"] for v in media.values()),
        "rotated=",
        sum(bool(v["rotation"]) for v in media.values()),
    )
    print(Counter((c["group"], c["split"]) for c in data["cases"]))
    if args.reviews:
        try:
            records = json.load(sys.stdin)
            require(set(records) == {c["id"] for c in data["cases"]}, "coverage")
            for c in data["cases"]:
                review(c, records[c["id"]], media)
        except (
            KeyError,
            TypeError,
            ValueError,
            AttributeError,
            IndexError,
            OverflowError,
        ):
            sys.exit("Private review incomplete or invalid")
        print(
            "review structure=30 (identity and independence require manual verification)"
        )
    else:
        print(
            "drafts=20 suppliedReviewers=0 privateHoldout=10 dualReview=PENDING V02=PENDING"
        )


if __name__ == "__main__":
    main()
