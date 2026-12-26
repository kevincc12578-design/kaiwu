"""Read-only preflight for local Kaiwu Spec Flow dispatch (Python 3.11+)."""
import json
import os
import subprocess
import sys
import tomllib
from pathlib import Path


def check(option):
    if option != {"id": "serviceTier", "value": "default"}:
        raise RuntimeError("Only explicit standard service is allowed")
    root = Path.cwd()
    here = Path(__file__).resolve().parent
    if here != root.joinpath("docs/specs/changes/kaiwu-v37").resolve():
        raise RuntimeError("Run at the checkout root")
    plan = json.loads((here / "plan.json").read_text(encoding="utf-8"))
    if (plan["options"] != [option] or plan["fastMode"] is not False
            or plan["model"] != "gpt-6.3-astra" or len(plan["tasks"]) != 87):
        raise RuntimeError("Plan or model settings mismatch")
    for base in (Path.home() / ".codex", Path.home() / ".codex-api", root / ".codex"):
        with (base / "config.toml").open("rb") as stream:
            config = tomllib.load(stream)
        if (config.get("service_tier") != option["value"]
                or config.get("features", {}).get("fast_mode") is not False
                or config.get("fast_mode", False) is not False):
            raise RuntimeError(f"Standard service not locked in {base}")
    if subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=no"]):
        raise RuntimeError("Commit the intended launch baseline first")
    model_list = subprocess.check_output(
        [os.environ["ORCA_CLI_COMMAND"], "agent", "models", "--environment", "local",
         "--agent", "codex", "--json"], timeout=45)
    model = next(m for m in json.loads(model_list)["result"]["models"] if m["id"] == plan["model"])
    if not {"medium", "high"}.issubset({level["value"] for level in model["efforts"]}):
        raise RuntimeError("Required reasoning effort is unavailable")
    for entry in plan["tasks"]:
        if entry["effort"] not in {"medium", "high"}:
            raise RuntimeError(entry["id"])
    print("OK local codex gpt-6.3-astra medium/high service_tier=default fast_mode=false")


if __name__ == "__main__":
    check(json.load(sys.stdin))
