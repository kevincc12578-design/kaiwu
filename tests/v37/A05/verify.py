import hashlib
import json
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as archive:
    assert archive.testzip() is None
    name = "kaiwu-source-manifest.json"
    manifest = json.loads(archive.read(name))
    files = manifest["files"]
    assert len(set(archive.namelist())) == len(archive.namelist()) == len(files) + 1
    assert {f["path"] for f in files} == set(archive.namelist()) - {name}
    for entry in files:
        raw = archive.read(entry["path"])
        assert len(raw) == entry["bytes"]
        assert hashlib.sha256(raw).hexdigest() == entry["sha256"]
    if len(sys.argv) > 2:
        assert "骨架" in manifest["scope"]
        assert archive.read("资料/中文🎨.txt").decode("utf8") == "开物\r\n色彩🎨"
    print(f"verified {len(files)} files")
