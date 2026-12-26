"""Create a fresh synthetic cohort. Never overwrite an existing cohort."""

import json
import secrets
import subprocess
import sys
import tempfile
import wave
from hashlib import sha256
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

GROUPS = {"screen": (12, 4), "voice": (8, 3), "silent": (6, 2), "conflict": (4, 1)}
FONT = "C:/Windows/Fonts/msyh.ttc"


def speak(folder, lines):
    (folder / "lines.json").write_text(json.dumps(lines), encoding="ascii")
    subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            """
        $ErrorActionPreference = 'Stop'
        Add-Type -AssemblyName System.Speech
        $speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
        $speaker.SelectVoice('Microsoft Huihui Desktop')
        $i = 0
        foreach ($line in (Get-Content -Raw lines.json | ConvertFrom-Json)) {
            $speaker.SetOutputToWaveFile((Join-Path $PWD "$i.wav"))
            $speaker.Speak($line)
            $speaker.SetOutputToNull()
            $i++
        }
        $speaker.Dispose()
    """,
        ],
        cwd=folder,
        check=True,
    )


def join_voice(folder, start, count, dest):
    spans = []
    with wave.open(str(dest), "wb") as out:
        for i in range(start, start + count):
            with wave.open(str(folder / f"{i}.wav"), "rb") as src:
                if i == start:
                    out.setparams(src.getparams())
                rate = src.getframerate()
                assert (
                    src.getparams()[:3] == (1, 2, rate) and rate == out.getframerate()
                )
                out.writeframes(bytes(rate))  # half a second between utterances
                begin = out.tell()
                out.writeframes(src.readframes(src.getnframes()))
                spans.append([n * 1000000 // rate for n in (begin, out.tell())])
    return spans


def screen(dest, sound, seconds, field, value, y, vfr, rotate):
    base = Image.new("RGB", (480, 270), "#eff3f8")
    draw = ImageDraw.Draw(base)
    draw.rectangle((0, 0, 479, 43), fill="#142a44")

    def label(x, top, text, size=18, color="#173352"):
        draw.text(
            (x, top), text, font=ImageFont.truetype(FONT, size), fill=color, anchor="lt"
        )

    label(18, 12, "会展工作台    /    活动详情", color="white")
    label(24, 64, "编辑")
    label(24, 106, "预览")
    label(24, 148, "审核")
    draw.rounded_rectangle((96, 54, 462, 251), 9, fill="white")
    label(118, 70, "春季设计展", 23)
    draw.rectangle((120, y, 431, y + 53), fill="#dcedff")
    label(134, y + 16, field)
    label(260, y + 12, value, 28)
    if rotate:
        base = base.transpose(Image.Transpose.ROTATE_270)
    tmp = dest.with_suffix(".tmp.mp4") if rotate else dest
    cmd = [
        "ffmpeg",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{base.width}x{base.height}",
        "-framerate",
        "8",
        "-i",
        "-",
    ]
    if sound:
        cmd += [
            "-i",
            str(sound),
            "-af",
            f"apad=whole_dur={seconds}",
            "-c:a",
            "aac",
            "-b:a",
            "48k",
        ]
    if vfr:
        cmd += ["-vf", "select='not(eq(mod(n,4),1))'", "-fps_mode", "vfr"]
    cmd += ["-c:v", "libx264", "-threads", "2", "-pix_fmt", "yuv420p", str(tmp)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        for n in range(seconds * 8):
            frame = base.copy()
            pen = ImageDraw.Draw(frame)
            x = 30 + min(180, n * 6)
            a, b = (269 - y - 43, x) if rotate else (x, y + 43)
            pen.ellipse((a - 5, b - 5, a + 5, b + 5), fill="#e04b19", outline="white")
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("video encoding failed")
    if rotate:
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-display_rotation:v:0",
                "90",
                "-i",
                str(tmp),
                "-c",
                "copy",
                str(dest),
            ],
            check=True,
        )
        tmp.unlink()
        return [1 - (y + 54) / 270, 0.25, 0.2, 0.65]
    return [0.25, y / 270, 0.65, 0.2]


def generate(root, folder):
    base = root
    if (base / "manifest.json").exists():
        raise FileExistsError(base)
    root = base / "cohort"
    root.mkdir(parents=True)
    lines, jobs, cases = [], [], []
    for group, (total, held) in GROUPS.items():
        used = set()
        for i in range(total):
            key = f"{group}-{i + 1:02}"
            blind = i >= total - held
            field = (
                secrets.choice(["展位", "日期"]) if blind else ["展位", "日期"][i % 2]
            )
            x, z = secrets.SystemRandom().sample(range(10, 29), 2)
            while x in used:
                x, z = secrets.SystemRandom().sample(range(10, 29), 2)
            used.add(x)
            month = secrets.randbelow(9) + 1

            def fmt(n, month=month, field=field):
                return f"{month:02}.{n}" if field == "日期" else f"B-{n}"

            def say(n, month=month, field=field):
                return f"{month}月{n}号" if field == "日期" else f"B区{n}号"

            texts = {
                "screen": [f"请核对{field}，{say(x)}。"],
                "voice": [f"{field}是{say(x)}。", f"不对，改成{say(z)}。"],
                "silent": [],
                "conflict": [
                    f"画面上的{field}先别定。",
                    f"建议把{field}改成{say(z)}。",
                ],
            }[group]
            jobs.append(
                (key, group, blind, field, fmt(x), fmt(z), len(lines), texts, i)
            )
            lines.extend(texts)
    speak(folder, lines)
    for key, group, blind, field, old, new, start, texts, i in jobs:
        files, observations = [], []

        def add(path, files=files):
            files.append(
                {
                    "file": path.name,
                    "sha256": sha256(path.read_bytes()).hexdigest(),
                    "bytes": path.stat().st_size,
                }
            )

        sound = None
        for j, text in enumerate(texts):
            if group == "voice" and j == 1:
                continue
            external = group == "voice" or j == 1
            wav = (root if external else folder) / (key + ".wav")
            spans = join_voice(folder, start + j, 2 if group == "voice" else 1, wav)
            if external:
                add(wav)
            else:
                sound = wav
            for k, span in enumerate(spans, j):
                observations.append(
                    {
                        "track": "audio",
                        "file": wav.name if external else key + ".mp4",
                        "spanUs": span,
                        "quote": texts[k],
                        "value": new if k else None if group == "conflict" else old,
                    }
                )
        if group != "voice":
            seconds = 4 if not sound else 1 + observations[0]["spanUs"][1] // 1000000
            video = root / (key + ".mp4")
            region = screen(
                video,
                sound,
                seconds,
                field,
                old,
                secrets.choice([114, 144, 174]),
                i % 3 == 0,
                i % 3 == 1,
            )
            add(video)
            observations.append(
                {
                    "track": "video",
                    "file": video.name,
                    "spanUs": [0, seconds * 1000000],
                    "region": region,
                    "value": old,
                }
            )
        case = {
            "id": key,
            "group": group,
            "split": "holdout" if blind else "development",
            "files": files,
        }
        if not blind:
            case["draft"] = {
                "target": "event.date" if field == "日期" else "event.booth",
                "observations": observations,
                "decision": "needs_confirmation",
            }
        cases.append(case)
    data = {
        "schemaVersion": "3.7.0",
        "permissionRef": "A06-local-synthetic",
        "cases": cases,
    }
    (base / "manifest.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as scratch:
        generate(Path(sys.argv[1]).resolve(), Path(scratch))
