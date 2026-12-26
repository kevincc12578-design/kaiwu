"""Independent MX01 readback. No production evaluator or producer metrics."""
import json
import math
import sys
from pathlib import Path
from zipfile import ZipFile

if not __debug__:
    raise RuntimeError("Run without -O")
wave = Path("docs/v37/evidence/wave1")
run = Path(sys.argv[1])


def read(trace, mode):
    frames, events, changes = (trace[key] for key in ("frames", "events", "changes"))
    assert len(events) == (11 if mode == "rapid" else 1)
    assert len(frames) == len(trace["positions"]) > 0
    assert len(trace["peers"]) == len(trace["baseline"]) >= 17
    assert frames[-1][0] - events[-1] >= 850
    assert frames[-1][4] == 1
    if mode == "keyboard":
        assert all(f[4] == 1 for f in frames)
    for start, end in zip(events, events[1:] + [math.inf]):
        assert any(start <= change < end for change in changes)
    baseline = [v for rect in trace["baseline"] for v in rect]
    jitter = max(abs(v - ref) for row in trace["positions"]
                 for v, ref in zip(row, baseline, strict=True))
    intervals = sorted(f[1] for f in frames)
    p95 = intervals[math.ceil(len(intervals) * .95) - 1]
    stop = max((i + 1 for i, f in enumerate(frames) if f[3]), default=0)
    settle = max(changes[-1], frames[min(stop, len(frames)-1)][0]) - events[-1]
    return dict(samples=len(frames), first=changes[0] - events[0], p95=p95, jitter=jitter,
                settle=settle, stuck=frames[-1][3], longest=max(intervals))


def failed(m):
    return (m["first"] > 100 or m["p95"] > 34 or m["jitter"] > 1 or
            m["settle"] > 850 or m["stuck"] != 0)


plan = json.loads((wave / "matrix.json").read_text(encoding="utf8"))
assert len({(r["id"], r["mode"]) for r in plan}) == len(plan) == 90
old_failures = set()
new_failures = []
rows = []
with ZipFile(wave / "traces.zip") as archive:
    for item in plan:
        key, mode = item["id"], item["mode"]
        name = f"{key}-{mode}.json"
        before = read(json.loads(archive.read(name))["trace"], mode)
        after = read(json.loads((run / name).read_bytes())["trace"], mode)
        if failed(before):
            old_failures.add(key)
        if failed(after):
            new_failures.append(name)
        rows.append(dict(id=key, mode=mode, before=before, after=after))
assert old_failures == {"onboarding", "stream", "checkout", "morph_btn"}
assert not new_failures, new_failures
print("Checked 90 pairs, frames", sum(r["after"]["samples"] for r in rows))
for key in sorted(old_failures):
    group = [r for r in rows if r["id"] == key]
    print(key, {k: max(r["after"][k] for r in group) for k in ("jitter", "stuck", "settle", "first", "p95")})
(run / "readback.json").write_text(json.dumps(rows, indent=2), encoding="utf8")
