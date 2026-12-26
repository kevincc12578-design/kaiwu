"""Run from repo root. --record writes the L06 review media only."""

import copy
import itertools
import json
import math
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[3]
EVIDENCE = REPO / "docs/v37/evidence/L06"
sys.path.insert(0, str(REPO / "assets/v37/character/xiaohe"))
from rig import (
    ANGLE,
    DEFAULTS,
    GAZE,
    LEAN,
    MOUTH,
    PROJECT,
    PSD,
    RANGES,
    Rig,
    index_l05,
    parameters,
    save,
    validate,
)

LEFT, RIGHT = "ParamEyeLOpen", "ParamEyeROpen"
RECORD = "--record" in sys.argv
FPS = 24
COUNT = 145


def sweep(i):
    t = math.tau * i / (COUNT - 1)
    return parameters(
        {
            ANGLE: round(25 * math.sin(t), 6),
            LEAN: round(-5 * math.sin(2 * t), 6),
            LEFT: round(1 - math.sin(2 * t) ** 6, 6),
            RIGHT: round(1 - math.sin(3 * t) ** 6, 6),
            GAZE[0]: round(math.sin(3 * t), 6),
            GAZE[1]: round(math.sin(4 * t), 6),
            MOUTH: round(math.sin(2 * t) ** 2, 6),
        }
    )


def check_frame(image, layers, pose):
    for side, eye in [("L", LEFT), ("R", RIGHT)]:
        for name in ("white", "iris", "lidBottom"):
            if bool(layers[name + side].any()) != (pose[eye] > 0):
                raise ValueError("eye visibility " + side)
        if np.any(layers["iris" + side] > layers["white" + side]):
            raise ValueError("iris leak " + side)
    for name in ("tongue", "teeth", "cavity"):
        if np.any(layers[name] > layers["cavity"]):
            raise ValueError("mouth leak " + name)
        if pose[MOUTH] == 0 and layers[name].any():
            raise ValueError("mouth closure")
        if pose[MOUTH] >= 0.25 and not layers[name].any():
            raise ValueError("missing " + name)
    for name in (
        "lidTopL",
        "lidTopR",
        "lipTop",
        "lipBottom",
        "nose",
        "blushL",
        "blushR",
    ):
        if not layers[name].any() or np.any(
            (layers[name] > 0.5) & (layers["face"] < 0.95)
        ):
            raise ValueError("face containment " + name)
    # An enclosed transparent patch would be another background component.
    if cv2.connectedComponents((image[:, :, 3] < 128).astype(np.uint8))[0] != 2:
        raise ValueError("hole")


def flatten(rgba):
    bg = Image.new("RGB", rgba.size, "#f2f4f8")
    bg.paste(rgba, mask=rgba.getchannel("A"))
    return np.asarray(bg)


class Check(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cv2.setNumThreads(2)
        cls.rig = Rig()
        root = Path(os.environ["ORCA_CHAT_SCRATCH_DIR"]) / "L06"
        root.mkdir(exist_ok=True)
        work = tempfile.TemporaryDirectory(dir=root)
        cls.addClassCleanup(work.cleanup)
        cls.work = Path(work.name)
        if RECORD:
            EVIDENCE.mkdir(exist_ok=True)

    def test_psd_registration(self):
        with Image.open(PSD) as original:
            ref = np.asarray(original, float)
        actual = self.rig.render({MOUTH: 1}, 4).astype(float)
        self.assertLessEqual(np.abs(ref[:, :, 3] - actual[:, :, 3]).max(), 1)
        for img in (ref, actual):
            img[:, :, :3] *= img[:, :, 3:] / 255
        delta = np.abs(ref - actual).max(axis=2)
        print("rest premultiplied MAE", delta.mean(), "above 16", (delta > 16).sum())
        self.assertLess(delta.mean(), 0.5)
        self.assertLess((delta > 16).sum(), 2000)

    def test_twelve(self):
        with Image.open(EVIDENCE.parent / "L05/board.png") as board:
            ref = board.convert("RGBA")
        neutral = self.rig.render({})
        unique = set()
        results = {}
        for row, col in itertools.product(range(4), range(3)):
            name = f"p{row}{col}"
            pose = parameters(
                {
                    ANGLE: (col - 1) * 25,
                    LEFT: 1 - row // 2,
                    RIGHT: 1 - row // 2,
                    MOUTH: row % 2,
                }
            )
            layers = {}
            frame = self.rig.render(pose, layers=layers)
            check_frame(frame, layers, pose)
            unique.add(frame.tobytes())
            img = Image.fromarray(frame)
            crop = ref.crop((360 * col, 400 * row, 360 * (col + 1), 400 * (row + 1)))
            reduced = img.resize(crop.size, Image.Resampling.LANCZOS)
            mae = np.abs(flatten(crop).astype(float) - flatten(reduced)).mean()
            inside = (
                cv2.erode(np.asarray(crop)[:, :, 3], np.ones((17, 17), np.uint8)) == 255
            )
            self.assertFalse(np.any(np.asarray(reduced)[:, :, 3][inside] < 128))
            self.assertLess(mae, 10 if col != 1 else 2)
            results[name] = {"values": pose, "rgbMAE": round(float(mae), 4)}
            output = EVIDENCE / (name + ".png")
            if RECORD:
                img.save(output)
            with Image.open(output) as saved:
                np.testing.assert_array_equal(saved, frame)
            np.testing.assert_array_equal(self.rig.render({}), neutral)
        self.assertEqual(len(unique), 12)
        print("L05 board RGB MAE", [v["rgbMAE"] for v in results.values()])
        path = EVIDENCE / "poses.json"
        if RECORD:
            path.write_text(json.dumps(results, indent=2) + "\n", "utf8")
        self.assertEqual(json.loads(path.read_text("utf8")), results)

    def test_bounds_and_linkage(self):
        for args in itertools.product(*[set(x) for x in RANGES.values()]):
            self.rig.pose(dict(zip(RANGES, args)))
        rest = self.rig.pose({})
        full = self.rig.pose({ANGLE: 25})
        half = self.rig.pose({ANGLE: 12.5})
        for name in (
            "face",
            "nose",
            "torso",
            "neck",
            "collar",
            "drop",
            "sunPin",
            "headset",
        ):
            self.assertGreater(np.max(np.abs(rest[name][0] - full[name][0])), 0.5)
            np.testing.assert_allclose(
                half[name][0], (rest[name][0] + full[name][0]) / 2
            )
        wink = self.rig.pose({LEFT: 0})
        self.assertEqual(wink["irisL"][1], 0)
        self.assertEqual(wink["irisR"][1], 1)
        for key in RANGES:
            for bad in [
                True,
                "0",
                None,
                math.inf,
                math.nan,
                RANGES[key][0] - 0.001,
                RANGES[key][2] + 0.001,
            ]:
                with self.assertRaises(ValueError):
                    parameters({key: bad})
        with self.assertRaises(ValueError):
            parameters({"ParamFake": 0})

    def test_edit_and_reopen(self):
        edit = copy.deepcopy(self.rig.data)
        lid = next(m for m in edit["meshes"] if m["id"] == "lidTopR")
        for d in lid["tracks"][RIGHT][0]["delta"]:
            d[1] += 2
        path = self.work / "revision.json"
        save(edit, path)
        reopened = Rig(path)
        np.testing.assert_array_equal(self.rig.render({}), reopened.render({}))
        self.assertFalse(
            np.array_equal(self.rig.render({RIGHT: 0}), reopened.render({RIGHT: 0}))
        )
        a = reopened.pose({RIGHT: 0.5})["lidTopR"][0]
        b = self.rig.pose({RIGHT: 0.5})["lidTopR"][0]
        np.testing.assert_allclose((a - b)[:, 1], 1)

    def test_cli(self):
        def run(arg):
            return subprocess.run(
                [sys.executable, "-B", str(PROJECT.with_suffix(".py")), "--pose", arg],
                text=True,
                capture_output=True,
                check=False,
            )

        ok = run('{"ParamAngleX":-12.5}')
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(json.loads(ok.stdout)["values"], parameters({ANGLE: -12.5}))
        for arg, error in [
            ('{"ParamAngleX":26}', "out of range"),
            ('{"ParamAngleX":26,"ParamAngleX":0}', "duplicate field"),
        ]:
            bad = run(arg)
            self.assertEqual(bad.returncode, 2)
            self.assertIn(error, bad.stderr)

    def test_corruption(self):
        for field, bad in [
            ("mask", "whiteR"),
            ("triangles", [[1, 2, 9999]]),
            ("uv", [[-1, 0]]),
            ("tracks", {}),
        ]:
            broken = copy.deepcopy(self.rig.data)
            next(m for m in broken["meshes"] if m["id"] == "irisL")[field] = bad
            with self.assertRaises(ValueError):
                validate(broken, index_l05())
        for name, shift, error in [
            ("face", 65, "folded"),
            ("backHair", -70, "off canvas"),
        ]:
            broken = copy.deepcopy(self.rig.data)
            m = next(m for m in broken["meshes"] if m["id"] == name)
            m["tracks"][ANGLE][0]["delta"][0][0] = shift
            path = self.work / "broken.json"
            save(broken, path)
            with self.assertRaisesRegex(ValueError, error):
                Rig(path)
        for name in ("irisR", "teeth", "tongue"):
            layers = {}
            frame = self.rig.render({}, layers=layers)
            layers[name][0, 0] = 1
            with self.assertRaisesRegex(ValueError, "leak"):
                check_frame(frame, layers, DEFAULTS)

    def test_sweep(self):
        raw = self.work / "frames.rgb"
        with raw.open("wb") as stream:
            for i in range(COUNT):
                layers = {}
                pose = sweep(i)
                frame = self.rig.render(pose, layers=layers)
                try:
                    check_frame(frame, layers, pose)
                except ValueError as error:
                    self.fail(f"frame {i} {pose} {error}")
                stream.write(flatten(Image.fromarray(frame)).tobytes())
        movie = EVIDENCE / "sweep.mp4"
        if RECORD:
            subprocess.run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-y",
                    "-f",
                    "rawvideo",
                    "-pix_fmt",
                    "rgb24",
                    "-s",
                    "720x800",
                    "-r",
                    str(FPS),
                    "-i",
                    str(raw),
                    "-c:v",
                    "libx264",
                    "-crf",
                    "14",
                    "-pix_fmt",
                    "yuv420p",
                    "-threads",
                    "2",
                    str(movie),
                ],
                check=True,
            )
        cap = cv2.VideoCapture(str(movie))
        self.addCleanup(cap.release)
        self.assertTrue(cap.isOpened())
        self.assertEqual(cap.get(cv2.CAP_PROP_FPS), FPS)
        expected = np.memmap(raw, np.uint8, "r", shape=(COUNT, 800, 720, 3))
        try:
            np.testing.assert_array_equal(expected[0], expected[-1])
            errors = []
            for i in range(COUNT):
                ok, decoded = cap.read()
                self.assertTrue(ok)
                errors.append(
                    cv2.norm(decoded[:, :, ::-1], expected[i], cv2.NORM_L1)
                    / decoded.size
                )
            self.assertFalse(cap.read()[0])
            print("sweep frames", COUNT, "worst decoded RGB MAE", max(errors))
            self.assertLess(max(errors), 4)
        finally:
            del expected


if __name__ == "__main__":
    if RECORD:
        sys.argv.remove("--record")
    unittest.main(verbosity=2)
