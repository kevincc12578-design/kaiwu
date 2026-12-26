"""Compare actual R04 decodes with the cache disabled and after undo."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from xml.etree import ElementTree

root = Path(os.environ["R05_OUTPUT"]).resolve()
reader = Path(os.environ.get("KAIWU_READBACK_BIN") or (Path("cpp/bin") / ("kaiwu-readback.exe" if os.name == "nt" else "kaiwu-readback")))
results = {}
for key in ("before", "local", "full", "unknown", "undo"):
    path = root / (key + ".svg")
    content = path.read_bytes()
    sha = hashlib.sha256(content).hexdigest()
    doc = ElementTree.fromstring(content)
    text = [n.text for n in doc.findall(".//{http://www.w3.org/2000/svg}text")]
    assert text == ["Original" if key in ("before", "undo") else "Updated", "1", "M", "B"]
    traces = json.loads((root / (key + ".json")).read_bytes())["trace"]
    assert traces[-1]["output"] == sha
    request = dict(file=path.name, mime="image/svg+xml", width=1080, height=600, outputHash=sha)
    proc = subprocess.run([reader, root], input=json.dumps(request).encode(), stdout=subprocess.PIPE, timeout=45)
    response = json.loads(proc.stdout)
    assert proc.returncode == 0 and response["code"] == "OK", response
    results[key] = response["rgbaHash"]
    print(key, "hits", sum(row["hit"] for row in traces), "svg", sha, "rgba", results[key])
assert results["before"] == results["undo"] != results["full"] == results["local"] == results["unknown"]
