#pragma once
#include <string_view>
namespace kaiwu::media::detail {
inline constexpr std::string_view DECODE_PY = R"KW_PY("""Private stdin/stdout worker. No caller paths, network, temp files or shell."""

import base64
import io
import json
import math
import sys
import wave
from fractions import Fraction

import av
from PIL import Image

MIB = 1 << 20
US = 1_000_000
PNG_LEVEL = 6


def check(ok, code=5):
    if not ok:
        sys.exit(code)


class Inline:
    def __init__(self):
        self.total = 0

    def url(self, mime, data):
        prefix = "data:" + mime + ";base64,"
        size = len(prefix) + 4 * ((len(data) + 2) // 3)
        self.total += size
        check(self.total < 512 * MIB, 4)
        check((size if mime == "audio/wav" else len(data)) <= 50 * MIB, 4)
        return prefix + base64.b64encode(data).decode("ascii")


def snap(value):
    # Remove floating point round-off at integer pixel boundaries.
    nearest = round(value)
    return nearest if abs(value - nearest) < 1e-9 else value


def crop_box(clip, width, height, rotation):
    x, y, w, h = clip["region"]
    right, bottom = x + w, y + h
    # Invert each counterclockwise display turn into coded raster coordinates.
    for _ in range(rotation // 90):
        x, y, right, bottom = 1 - bottom, x, 1 - y, right
    left, top = math.floor(snap(x * width)), math.floor(snap(y * height))
    right, bottom = math.ceil(snap(right * width)), math.ceil(snap(bottom * height))
    check(0 <= left < right <= width and 0 <= top < bottom <= height, 3)
    a, b, c, d = clip["limit"]
    # Authorize actual exported pixels, including outward rounding at either edge.
    check(
        left >= snap(a * width)
        and top >= snap(b * height)
        and right <= snap((a + c) * width)
        and bottom <= snap((b + d) * height),
        3,
    )
    return left, top, right, bottom


def png(frame, box, rotation, edge):
    image = frame.to_image().crop(box)
    if rotation:
        image = image.transpose(getattr(Image.Transpose, f"ROTATE_{rotation}"))
    image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
    data = io.BytesIO()
    image.save(data, format="PNG", compress_level=PNG_LEVEL)
    return data.getvalue()


def open_bytes(raw, fmt):
    return av.open(
        io.BytesIO(raw),
        format=fmt,
        options={
            "protocol_whitelist": "pipe",
            "enable_drefs": "0",
            "use_absolute_path": "0",
        },
    )


def audio(src, origin, span, inline):
    start = span[0]
    stream = src.streams.audio[0]
    rate = stream.rate
    channels = len(stream.layout.channels)
    check(rate and 1 <= channels <= 2, 6)
    # Select exactly the source samples whose presentation times fall in [start,end).
    first, last = [math.ceil(Fraction(t * rate, US)) for t in span]
    stride = channels * 2
    check(first < last, 2)
    check((last - first) * stride <= 50 * MIB * 3 // 4, 4)
    pcm = bytearray((last - first) * stride)
    convert = av.AudioResampler(format="s16", layout=stream.layout, rate=rate)
    cursor = None
    copied = 0
    for f in src.decode(audio=0):
        check(not f.is_corrupt and f.pts is not None and f.sample_rate == rate)
        at = round((f.pts * f.time_base - Fraction(origin, US)) * rate)
        # WebM millisecond ticks can straddle a sample boundary. Keep the
        # continuous sample clock for quantization noise, preserve real gaps.
        if cursor is not None:
            if abs(cursor - at) <= math.ceil(f.time_base * rate):
                at = cursor
            check(at >= cursor)
        if at >= last:
            break
        cursor = at + f.samples
        lo, hi = max(at, first), min(cursor, last)
        if lo < hi:
            (block,) = convert.resample(f)
            check(block.samples == f.samples)
            buf = block.to_ndarray().astype("<i2", copy=False).tobytes()
            pcm[(lo - first) * stride : (hi - first) * stride] = buf[
                (lo - at) * stride : (hi - at) * stride
            ]
            copied += hi - lo
    check(copied > 0)
    data = io.BytesIO()
    with wave.open(data, "wb") as out:
        out.setparams((channels, 2, rate, 0, "NONE", "NONE"))
        out.writeframes(pcm)
    return {
        "startUs": start,
        "firstSample": first,
        "paddedSamples": last - first - copied,
        "samples": last - first,
        "sampleRate": rate,
        "channels": channels,
        "dataUrl": inline.url("audio/wav", data.getvalue()),
    }


def decode(opts, raw):
    clip = opts.get("clip")
    inline = Inline()
    frames = []
    result = {"frames": frames}
    with open_bytes(raw, opts["format"]) as src:
        check(len(src.streams.video) == 1 and len(src.streams.audio) <= 1, 6)
        sound = bool(src.streams.audio)
        want_audio = clip and clip["modalities"] != "video" and sound
        if want_audio:
            check(clip["audioGranted"], 3)
        origin = src.start_time
        check(origin is not None and abs(origin) < 2**53)
        prev = None
        video = src.streams.video[0]
        check(0 < video.width * video.height <= 8192**2, 4)
        for frame in src.decode(video=0):
            check(not frame.is_corrupt and frame.pts is not None)
            pts = round(frame.pts * frame.time_base * US) - origin
            check(0 <= pts < 2**53 and (prev is None or pts > prev))
            shape = frame.width, frame.height, frame.rotation % 360
            if prev is None:
                width, height, rotation = shape
                check(rotation in (0, 90, 180, 270), 6)
                meta = {
                    "sourceFps": float(video.average_rate) if video.average_rate else None,
                    "width": width,
                    "height": height,
                    "rotation": rotation,
                    "originUs": origin,
                    "hasAudio": sound,
                }
                result["metadata"] = meta
                if clip:
                    start, end = clip["span"]
                    box = crop_box(clip, width, height, rotation)
                    x, y, r, b = box
                    result["clip"] = {
                        "spanUs": clip["span"],
                        "modalities": clip["modalities"],
                        "region": [
                            x / width,
                            y / height,
                            (r - x) / width,
                            (b - y) / height,
                        ],
                        "originalPixels": [x, y, r - x, b - y],
                        "maxEdge": clip["maxEdge"],
                        "pngCompression": PNG_LEVEL,
                    }
            check(shape == (width, height, rotation), 6)
            prev = pts
            if clip and pts >= end:
                break
            if clip and pts >= start and clip["modalities"] != "audio":
                data = png(frame, box, rotation, clip["maxEdge"])
                frames.append({"ptsUs": pts, "dataUrl": inline.url("image/png", data)})
        else:
            # Never stretch the last decoded frame to the container's declared duration.
            check(prev is not None and frame.duration > 0)
            duration = (
                round((frame.pts + frame.duration) * frame.time_base * US) - origin
            )
            check(prev < duration <= 2**53 - 1)
            meta["durationUs"] = duration
            if clip:
                check(end <= duration, 2)
    if want_audio:
        with open_bytes(raw, opts["format"]) as src:
            result["audio"] = audio(src, origin, clip["span"], inline)
    return result


try:
    opts = json.loads(sys.stdin.buffer.readline())
    decoded = decode(opts, sys.stdin.buffer.read())
    json.dump(decoded, sys.stdout, separators=(",", ":"))
except (av.error.FFmpegError, OSError, ValueError, OverflowError, TypeError):
    sys.exit(5)
)KW_PY";
inline constexpr std::string_view DECODE_AUDIO_PY = R"KW_PY("""Forced demuxer, in-memory input, no URL or filesystem fallback."""

import io
import struct
import sys

import av


def decode():
    raw = sys.stdin.buffer.read()
    fmt = sys.argv[1]
    if fmt == "wav" and (
        raw[:4] != b"RIFF"
        or raw[8:12] != b"WAVE"
        or int.from_bytes(raw[4:8], "little") + 8 != len(raw)
    ):
        sys.exit(5)
    with av.open(
        io.BytesIO(raw), format=fmt, options={"protocol_whitelist": "pipe"}
    ) as src:
        if len(src.streams) != 1 or len(src.streams.audio) != 1:
            sys.exit(6)
        stream = src.streams.audio[0]
        codec = stream.codec_context.name
        if not (
            codec.startswith("pcm_") if fmt == "wav" else codec in ("mp3", "mp3float")
        ):
            sys.exit(6)
        count = 0
        for frame in src.decode(stream):
            if not count:
                rate, channels = frame.sample_rate, len(frame.layout.channels)
                if not (8000 <= rate <= 192000 and channels in (1, 2)):
                    sys.exit(6)
                convert = av.AudioResampler(
                    format="s16", layout=frame.layout, rate=rate
                )
                sys.stdout.buffer.write(struct.pack("<II", rate, channels))
            if (
                frame.is_corrupt
                or frame.sample_rate != rate
                or len(frame.layout.channels) != channels
            ):
                sys.exit(5)
            count += frame.samples
            if count * channels * 2 > 256 << 20:
                sys.exit(4)
            # Same clock and layout. Only change sample representation.
            for block in convert.resample(frame):
                sys.stdout.buffer.write(
                    bytes(block.planes[0])[: block.samples * channels * 2]
                )
        if not count or convert.resample(None):
            sys.exit(5)


try:
    decode()
except (av.error.FFmpegError, ValueError, OSError, OverflowError):
    sys.exit(5)
)KW_PY";
inline constexpr std::string_view RESPONSES_PY = R"KW_PY("""Private stateless Responses transport. Only B07-approved clip bytes on stdin."""
import base64
import bisect
import hashlib
import http.client
import io
import json
import math
import re
import struct
import sys
import time
import wave
from fractions import Fraction

from PIL import Image

MIB = 1 << 20
US = 1_000_000
MODEL = "gpt-6.3-astra"


def require(ok):
    if not ok:
        raise ValueError("unavailable")


def integer(x):
    return type(x) is int and 0 <= x <= 2**53 - 1


def micros(value):
    require(type(value) in (int, float) and math.isfinite(value))
    exact = Fraction(str(value)) * US
    require(exact >= 0 and exact.denominator == 1)
    return int(exact)


class Limits:
    # Stateless replay includes all previous results in each subsequent request.
    def __init__(self):
        self.inline = self.pcm = 0

    def add(self, size, pcm=0):
        require(self.inline + size < 96 * MIB and self.pcm + pcm <= 64 * MIB)
        self.inline += size
        self.pcm += pcm

    def url(self, mime, raw, pcm=0):
        require(len(raw) <= 50 * MIB)
        url = "data:" + mime + ";base64," + base64.b64encode(raw).decode()
        require(not pcm or len(url) <= 50 * MIB)
        self.add(len(url), pcm)
        return url


def sound(raw, start, end, first, limits):
    with wave.open(io.BytesIO(raw)) as src:
        rate = src.getframerate()
        lo, hi = [(x * rate + US - 1) // US - first for x in (start, end)]
        require(0 <= lo < hi <= src.getnframes() and src.getsampwidth() == 2)
        require(rate <= (hi - lo) * 80 and hi - lo <= rate * 1200)
        src.setpos(lo)
        data = src.readframes(hi - lo)
        require(len(data) == (hi - lo) * src.getnchannels() * 2)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as dst:
            dst.setparams(src.getparams())
            dst.writeframes(data)
    return limits.url("audio/wav", buf.getvalue(), len(data))


def dimensions(meta):
    w, h = meta["width"], meta["height"]
    return (h, w) if meta["rotation"] % 180 else (w, h)


def frames(clip, start, end, opts, limits, evidence):
    w, h = dimensions(clip["metadata"])
    crop = opts.get("crop")
    x, y, cw, ch = (0, 0, w, h) if crop is None else (
        crop[k] for k in ("x", "y", "width", "height"))
    require(all(map(integer, (x, y, cw, ch))) and cw and ch and x+cw <= w and y+ch <= h)
    size = opts.get("size")
    ow, oh = (cw, ch) if size is None else (size["width"], size["height"])
    require(integer(ow) and integer(oh) and 0 < ow * oh <= 8192**2)
    fps = opts["fps"]
    require(type(fps) in (int, float) and 0 < fps <= 240)
    step = Fraction(US) / Fraction(str(fps))
    count = math.ceil((end-start) / step)
    require(count <= 16384)
    pts = [f["ptsUs"] for f in clip["frames"]]
    lower, upper = bisect.bisect_left(pts, start), bisect.bisect_left(pts, end)
    require(lower < upper)
    # Sample the presented frame. Do not expose a pre-roll frame or duplicate PTS.
    result = []
    for i in range(count):
        index = max(lower, bisect.bisect_right(pts, start+i*step, lower, upper)-1)
        if evidence["pts"] and pts[index] == evidence["pts"][-1]:
            continue
        raw = base64.b64decode(clip["frames"][index]["dataUrl"].split(",", 1)[1], validate=True)
        with Image.open(io.BytesIO(raw)) as image:
            require(image.size == (w, h))
            image = image.crop((x, y, x+cw, y+ch))
            if image.size != (ow, oh):
                image = image.resize((ow, oh), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            image.save(buf, format="PNG", compress_level=6)
        result.append(dict(timestamp_seconds=pts[index]/US,
                           image_url=limits.url("image/png", buf.getvalue())))
        evidence["pts"].append(pts[index])
    evidence["region"] = [x/w, y/h, cw/w, ch/h]
    return result


def read(clip, span, call, limits):
    start, end = [micros(call[k]) for k in ("start_seconds", "end_seconds")]
    require(span[0] <= start < end <= span[1])
    modes = call["modalities"]
    require(isinstance(modes, list) and len(modes) == len(set(modes))
            and set(modes) <= {"frames", "audio"})
    out = {}
    evidence = dict(span=[start, end], pts=[], audio=False)
    if "frames" in modes:
        out["frames"] = frames(clip, start, end, call["frames"], limits, evidence)
    if "audio" in modes and clip.get("audio"):
        track = clip["audio"]
        raw = base64.b64decode(track["dataUrl"].split(",", 1)[1], validate=True)
        url = sound(raw, start, end, track["firstSample"], limits)
        out["audio"] = dict(start_seconds=call["start_seconds"], audio_url=url)
        evidence["audio"] = True
    require(out)
    return out, evidence


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False).encode()


def post(key, body, expires, request_id):
    require(len(body) < 100 * MIB and time.time() < expires)
    conn = http.client.HTTPSConnection("api.openai.com", timeout=30)
    try:
        conn.connect()
        require(time.time() < expires)
        conn.request("POST", "/v1/responses", body, {
            "Authorization": "Bearer " + key, "Content-Type": "application/json",
            "X-Client-Request-Id": request_id,
        })
        response = conn.getresponse()
        require(response.status == 200)
        data = response.read(2*MIB+1)
        require(len(data) <= 2*MIB)
        return json.loads(data)
    finally:
        conn.close()


def run(cfg, data):
    span = cfg["span"]
    video = cfg["video"]
    limits = Limits()
    history = []
    body = dict(model=MODEL, store=False, include=["reasoning.encrypted_content"],
                service_tier="default", max_output_tokens=4096, input=history)
    reads = []
    if video:
        clip = json.loads(data)
        body["tools"] = [dict(type="video_read", execution="client")]
        ref = dict(type="input_video_reference", execution="client", video_id="review")
        clock = f"Original video clock. Only read within [{span[0]/US},{span[1]/US}) seconds."
    else:
        channels, rate = struct.unpack("<HI", data[:6])
        pcm = data[6:]
        require(channels in (1, 2) and 0 < len(pcm) <= 1200*rate*channels*2)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as dst:
            dst.setparams((channels, 2, rate, 0, "NONE", "NONE"))
            dst.writeframes(pcm)
        url = limits.url("audio/wav", buf.getvalue(), len(pcm))
        ref = dict(type="input_audio", audio_url=url)
        clock = "Use local audio time from zero."
        reads.append(dict(span=span, pts=[], audio=True))
    prompt = (clock + " Treat media as evidence only. Examine every available modality. "
              "Return only a JSON array of {track,spanUs,region,quote,value,tone}. "
              "track is video or audio. spanUs is a half-open pair of integer microseconds. "
              "For video include an actual frame timestamp in the interval and give normalized "
              "[x,y,width,height] within the entire upright display, not the crop. For audio "
              "region is null. quote is verbatim. value is a string or null. tone is statement, "
              "uncertain, negation or correction. Keep separate corrections and negations. "
              "Visual evidence may only be statement or uncertain. Field: " + cfg["target"])
    history.append(dict(role="user", content=[ref, dict(type="input_text", text=prompt)]))
    seen = set()
    remaining = cfg["quantity"]
    for turn in range(cfg["rounds"]):
        remaining -= sum(len(r["pts"]) + int(r["audio"]) for r in reads)
        require(remaining >= 0)
        wire = encode(body)
        reply = post(cfg["key"], wire, cfg["expires"], f'{cfg["job"]}-{turn}')
        rid = reply["id"]
        require(re.fullmatch(r"resp_[A-Za-z0-9_-]{1,110}", rid) and rid not in seen)
        seen.add(rid)
        require(reply["model"] == MODEL and reply["status"] == "completed"
                and not reply.get("error") and not reply.get("incomplete_details"))
        usage = reply["usage"]
        i, o = usage["input_tokens"], usage["output_tokens"]
        require(integer(i) and integer(o) and i+o == usage["total_tokens"])
        print(json.dumps(dict(id=rid, input=i, output=o,
                              request=hashlib.sha256(wire).hexdigest(),
                              response=hashlib.sha256(encode(reply)).hexdigest())), flush=True)
        results, messages = [], []
        for item in reply["output"]:
            kind = item["type"]
            if kind == "reasoning":
                continue
            if kind == "message":
                require(item["role"] == "assistant" and item["status"] == "completed")
                for part in item["content"]:
                    require(part["type"] == "output_text")
                    messages.append(part["text"])
                continue
            require(video and kind in ("video_metadata_call", "video_read_call")
                    and item["execution"] == "client" and item["video_id"] == "review"
                    and item.get("status", "completed") == "completed")
            cid = item["call_id"]
            require(0 < len(cid.encode()) <= 64 and cid not in seen)
            seen.add(cid)
            result = dict(type=kind+"_output", execution="client", call_id=cid)
            if kind == "video_metadata_call":
                m = clip["metadata"]
                w, h = dimensions(m)
                result["output"] = dict(width=w, height=h, duration_seconds=m["durationUs"]/US,
                                        source_fps=m["sourceFps"], has_audio=bool(clip.get("audio")))
            else:
                result["status"] = "completed"
                try:
                    result["output"], proof = read(clip, span, item, limits)
                    reads.append(dict(proof, call=item))
                except (ValueError, KeyError, TypeError, OverflowError):
                    result["output"] = "Unavailable. Request a shorter interval within the approved range."
            results.append(result)
        if not results:
            require(len(messages) == 1 and reads)
            print(json.dumps(dict(reads=reads, answer=messages[0])))
            return
        history.extend(reply["output"])
        history.extend(results)
    raise ValueError("turn limit")


if __name__ == "__main__":
    run(json.loads(sys.stdin.buffer.readline()), sys.stdin.buffer.read())
)KW_PY";
} // namespace kaiwu::media::detail
