"""Refresh the portable scaffold dependency set from the pinned workspace (PyYAML 6)."""
import json
from pathlib import Path
import yaml

lock = list(yaml.safe_load_all(Path("pnpm-lock.yaml").read_text("utf8")))[-1]
names = set("react react-dom lucide-react motion three @react-three/fiber @types/react @types/react-dom @types/three @vitejs/plugin-react typescript vite".split())
direct = {}
packages = {}
snapshots = {}


def collect(name, version):
    key = f"{name}@{version}"
    if key in snapshots:
        return
    package = key.split("(")[0]
    packages[package] = lock["packages"][package]
    snapshot = snapshots[key] = lock["snapshots"][key]
    for group in ["dependencies", "optionalDependencies"]:
        for dep, resolved in snapshot.get(group, {}).items():
            collect(dep, resolved)


for importer in lock["importers"].values():
    for group in ["dependencies", "devDependencies"]:
        for name, item in importer.get(group, {}).items():
            if name in names and item["specifier"].startswith("^"):
                assert direct.setdefault(name, item) == item
                collect(name, item["version"])
assert set(direct) == names
Path("apps/workbench/src/lib/source-archive-lock.json").write_text(
    json.dumps(dict(direct=direct, packages=packages, snapshots=snapshots),
               sort_keys=True, indent=2) + "\n", encoding="utf8")
