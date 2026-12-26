"""Read-only by default. --record creates L08 local review media and telemetry."""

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
ART = REPO / "assets/v37/character/xiaohe"
EVIDENCE = REPO / "docs/v37/evidence/L08"
sys.path[:0] = [str(ART), str(REPO / "tests/v37/L06")]
from performance import PerformanceRig, PIVOT
from rig import ANGLE, LEAN, MOUTH, Rig, unique_fields
from check import check_frame, flatten

RECORD = "--record" in sys.argv
FPS = 24


def read(path):
    return json.loads(path.read_text("utf8"), object_pairs_hook=unique_fields)


def occlusion(layers):
    def overlap(a, b):
        return int(np.count_nonzero((layers[a] > .5) & (layers[b] > .5)))

    for accessory in ("sunPin", "headset", "drop"):
        for part in ("browL", "browR", "lidTopL", "lidTopR", "whiteL", "whiteR",
                     "lipTop", "lipBottom", "cavity"):
            if overlap(accessory, part):
                raise ValueError(f"collision {accessory}/{part}")
    support = [overlap("drop", "earL"), overlap("drop", "backHair"),
               overlap("sunPin", "fringe"), overlap("headset", "earR")]
    if min(support) < 100:
        raise ValueError(f"lost attachment {support}")
    return support


def measured_angle(frame, layers):
    # Independent observation of the rendered alpha centroid in board coordinates.
    v = frame["values"]
    x = PIVOT[0] + 8 * v[ANGLE] / 25 + 144 * math.tan(math.radians(v[LEAN]))
    y = PIVOT[1]
    m = cv2.moments(layers["drop"])
    cx, cy = ((m[k] / m["m00"] + .5) / 2 for k in ("m10", "m01"))
    return math.degrees(math.atan2(x - cx, cy - y))


class LocalPerformance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cv2.setNumThreads(2)
        root = Path(os.environ["ORCA_CHAT_SCRATCH_DIR"]) / "L08"
        root.mkdir(exist_ok=True)
        tmp = tempfile.TemporaryDirectory(dir=root)
        cls.addClassCleanup(tmp.cleanup)
        cls.work = Path(tmp.name)
        subprocess.run(["node", str(Path(__file__).with_name("sample.mjs")), tmp.name],
                       cwd=REPO, check=True)
        cls.data = read(cls.work / "frames.json")
        cls.frames = cls.data["frames"]
        cls.rig = PerformanceRig()
        if RECORD:
            EVIDENCE.mkdir(exist_ok=True)

    def test_reopen(self):
        self.assertEqual(read(self.work / "performance.json"), read(ART / "performance.json"))
        original = Rig().render({})
        for i in (0, -1):
            np.testing.assert_array_equal(self.rig.render(self.frames[i]["frame"]), original)
        self.assertFalse(np.array_equal(self.rig.render(self.data["before"]),
                                        PerformanceRig().render(self.data["after"])))
        self.assertEqual(len({self.rig.render(self.frames[i]["frame"]).tobytes()
                              for i in (0, 70, 127)}), 3)

    def test_corruption(self):
        frame = copy.deepcopy(self.frames[0]["frame"])
        for target, key, value in [(frame, "dropDeg", 10.01), (frame["shape"], "browY", -9),
                                   (frame["values"], MOUTH, -1)]:
            old, target[key] = target[key], value
            with self.assertRaises(ValueError):
                self.rig.pose(frame)
            target[key] = old
        layers = {}
        self.rig.render(frame, layers=layers)
        layers["headset"] = layers["lipBottom"] * (layers["lipTop"] <= .5)
        with self.assertRaisesRegex(ValueError, "collision headset/lipBottom"):
            occlusion(layers)

    def test_combinations(self):
        for index, turn, eyes, mouth in itertools.product((0, 70, 127), (-25, 0, 25), (0, 1), (0, 1)):
            frame = copy.deepcopy(self.frames[index]["frame"])
            frame["values"].update({ANGLE: turn, "ParamEyeLOpen": eyes, "ParamEyeROpen": eyes,
                                    MOUTH: mouth})
            layers = {}
            image = self.rig.render(frame, layers=layers)
            check_frame(image, layers, frame["values"])
            occlusion(layers)

    def test_replay(self):
        raw = self.work / "frames.rgb"
        count = len(self.frames)
        self.assertEqual(count, 253)
        rows = []
        with raw.open("wb") as stream:
            for i, item in enumerate(self.frames):
                frame = item["frame"]
                self.assertEqual(item["tUs"], round(i * 1e6 / FPS))
                layers = {}
                image = self.rig.render(frame, layers=layers)
                try:
                    check_frame(image, layers, frame["values"])
                    support = occlusion(layers)
                except ValueError as err:
                    self.fail(f"frame {i}: {err}")
                angle = measured_angle(frame, layers)
                self.assertLess(abs(angle - frame["dropDeg"]), .5, f"frame {i}")
                stream.write(flatten(Image.fromarray(image)).tobytes())
                rows.append([i, item["tUs"], round(frame["values"][ANGLE], 4),
                             round(frame["values"]["ParamEyeLOpen"], 4),
                             round(frame["values"][MOUTH], 4), round(frame["dropDeg"], 5),
                             round(angle, 5), *support])
        angles = [row[6] for row in rows]
        self.assertLess(min(angles), -2)
        self.assertGreater(max(angles), 2)
        self.assertLess(max(map(abs, angles)), 10)
        print("rendered swing range", min(angles), max(angles),
              "max delta", max(abs(r[5]-r[6]) for r in rows),
              "minimum supports", np.min(np.array(rows)[:, 7:], axis=0))
        trace = {
            "fps": FPS,
            "cues": self.data["cues"],
            "columns": ["frame", "tUs", "turn", "eye", "mouth", "dropDeg", "observedDeg",
                        "dropEarPx", "dropHairPx", "pinHairPx", "micEarPx"],
            "samples": rows,
            "freeDecay": {"startUs": 1615000, "stepUs": 5000,
                          "dropDeg": [round(v, 6) for v in self.data["tail"]]},
        }
        path = EVIDENCE / "trace.json"
        movie = EVIDENCE / "replay.mp4"
        if RECORD:
            path.write_text(json.dumps(trace, allow_nan=False) + "\n", "utf8")
            subprocess.run([
                "ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", "720x800", "-r", str(FPS), "-i", str(raw), "-c:v", "libx264",
                "-crf", "14", "-pix_fmt", "yuv420p", "-threads", "2", str(movie)
            ], check=True)
        self.assertEqual(read(path), trace)
        cap = cv2.VideoCapture(str(movie))
        self.addCleanup(cap.release)
        self.assertTrue(cap.isOpened())
        self.assertEqual(cap.get(cv2.CAP_PROP_FPS), FPS)
        errors = []
        with raw.open("rb") as stream:
            for i in range(count):
                ok, decoded = cap.read()
                self.assertTrue(ok, i)
                source = np.frombuffer(stream.read(720*800*3), np.uint8).reshape(800, 720, 3)
                errors.append(cv2.norm(decoded[:, :, ::-1], source, cv2.NORM_L1) / decoded.size)
        self.assertFalse(cap.read()[0])
        self.assertLess(max(errors), 4)
        print("decoded", count, "frames, worst RGB MAE", max(errors))


if __name__ == "__main__":
    if RECORD:
        sys.argv.remove("--record")
    unittest.main(verbosity=2)
