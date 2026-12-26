"""A07 local inventory only. No job submission or account access."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import sys
from datetime import datetime, timezone

PIN = "0.117.0"
CHECKS = {
    "version": ["--version"],
    "image": ["image", "--help"],
    "catalog": ["capabilities", "--json"],
    "nano3": ["models", "show", "nano3", "--json"],
}
# Display only. Never pass previews to the subprocess runner.
PREVIEWS = {
    "nano3": ["image", "gen", "无字的晨光和浅蓝天空，左侧留白", "--model",
              "nano3", "--aspect", "16:9", "--count", "1", "--out", "job01", "--json"],
    "layers": ["image", "layers", "ref.png", "--out-dir", "job02", "--json"],
    "svg": ["image", "svg", "保留标题文字和分组", "--image", "ref.png",
            "--embed", "--out-dir", "job03", "--json"],
}


def isolated_env(root):
    env = {k: os.environ[k] for k in ("SystemRoot", "PATH", "WINDIR") if k in os.environ}
    env.update(dict.fromkeys("HOME USERPROFILE APPDATA LOCALAPPDATA TMP TEMP TMPDIR".split(), root))
    return dict(env, PYTHONUTF8="1", PYTHONDONTWRITEBYTECODE="1", NO_COLOR="1",
                GFLOW_CLI_HOME=root, GFLOW_CLI_TELEMETRY="0", GFLOW_CLI_UPDATE_CHECK="0",
                GFLOW_CLI_HISTORY_PROMPTS="redacted", GFLOW_CLI_INCIDENT_CAPTURE="0")


def parse(check, code, raw):
    if code:
        try:
            err = json.loads(raw)["error"]
            if (check == "nano3" and code == 2 and err["class"] == "UsageError"
                    and err["detail"].startswith("no model named 'nano3'")):
                return {"status": "MODEL_UNKNOWN", "charged": "no" if err.get("charged") == "no" else "unknown"}
            if err["class"] in ("PermissionError", "Forbidden"):
                return {"status": "DENIED"}
        except (ValueError, TypeError, KeyError, AttributeError):
            pass
        return {"status": "COMMAND_FAILED"}
    invalid = {"status": "INVALID_RESPONSE"}
    try:
        text = raw.decode("utf-8").strip()
        if check == "version":
            match = re.fullmatch(r"gflow(?:\.exe)?, version (\d+\.\d+\.\d+)", text, re.I)
            return {"status": "OK", "version": match[1]} if match else invalid
        if check == "image":
            commands = re.findall(r"^  ([a-z0-9-]+)\s+", text.partition("Commands:")[2], re.M)
            if "gen" not in commands:
                return invalid
            return {"status": "OK", "commands": sorted(set(commands) & {"gen", "layers", "svg"})}
        doc = json.loads(text)
        if check == "catalog" and doc["schema"] == 1:
            values = {k: doc["capabilities"][k] for k in
                      ("generate.image", "reconcile", "idempotent_submit")}
            if all(v in ("yes", "no", "partial", "unknown") for v in values.values()):
                return {"status": "OK", "advertised": values}
        if check == "nano3" and doc["name"] == "nano3":
            return {"status": "LISTED_ONLY"}
    except (ValueError, KeyError, TypeError):
        pass
    return invalid


def run(executable, args, root, check):
    record = {"argv": args, "status": "TOOL_MISSING"}
    start = time.monotonic()
    try:
        if executable:
            proc = subprocess.run([executable, *args], cwd=root, env=isolated_env(root),
                                  stdin=subprocess.DEVNULL, capture_output=True, timeout=15)
            record["exitCode"] = proc.returncode
            raw = proc.stdout or proc.stderr
            if check == "install":
                record["status"] = "OK" if not proc.returncode else (
                    "PACKAGE_UNAVAILABLE" if b"No solution found" in proc.stderr else "INSTALL_FAILED")
            else:
                record.update(parse(check, proc.returncode, raw))
    except subprocess.TimeoutExpired:
        record["status"] = "TIMEOUT"
    except PermissionError:
        record["status"] = "DENIED"
    except OSError:
        record["status"] = "LAUNCH_FAILED"
    record["elapsedMs"] = int((time.monotonic() - start) * 1000)
    return record


def inventory(exe, root, expected=None):
    checks = {"version": run(exe, CHECKS["version"], root, "version")}
    result = {"checks": checks, "status": checks["version"]["status"]}
    version = checks["version"].get("version")
    if not version:
        return result
    if expected and version != expected:
        result["status"] = "PIN_MISMATCH"
        return result
    result["status"] = "VERSION_OLD" if tuple(map(int, version.split("."))) < (0, 117, 0) else "OK"
    # In 0.114.0 nano3 is rejected before resolve_catalog (which may contact Flow).
    # Never run that lookup on versions where the alias might resolve.
    for key in ("image", "catalog", "nano3"):
        if key == "nano3" and version != "0.114.0":
            checks[key] = {"status": "SKIPPED_NETWORK_RISK"}
        else:
            checks[key] = run(exe, CHECKS[key], root, key)
    return result


def matrix(tool):
    checks = tool["checks"]
    commands = checks.get("image", {}).get("commands")
    rows = []
    for name, inputs in (("gpt-6.3-astra", ["input_video_reference", "input_audio"]),
                         ("nano3", ["prompt"]), ("layers", ["ref.png"]), ("svg", ["ref.png", "prompt"])):
        support = "UNKNOWN"
        if name == "nano3":
            support = checks.get(name, {}).get("status", "UNKNOWN")
        elif name in ("layers", "svg") and commands is not None:
            support = "LISTED_ONLY" if name in commands else "COMMAND_MISSING"
        rows.append({"id": name, "toolSupport": support, "externalInputs": inputs,
                     "account": "UNVERIFIED", "plan": "UNVERIFIED", "execution": "NOT_RUN",
                     "sampleApproval": "MISSING", "budgetApproval": "MISSING",
                     "billing": "NOT_SUBMITTED", "reconciliation": "NOT_REQUIRED",
                     "release": "NEED_EVIDENCE", "autoRetry": False})
    return rows


def probe(wheels=None):
    with tempfile.TemporaryDirectory(prefix="kw37-a07-") as root:
        current = inventory(shutil.which("gflow"), root)
        trial = {"pin": PIN}
        target = Path(root, "pin")
        source = Path(wheels).resolve() if wheels else Path(root, "wheels")
        if not wheels:
            source.mkdir()
        uv = shutil.which("uv")
        setup = ["--offline", "--no-config", "--no-cache", "venv", "--python", sys.executable, "pin"]
        trial["setup"] = run(uv, setup, root, "install")
        trial["setup"]["argv"][-2] = "<current-python>"
        interpreter = "pin/Scripts/python.exe" if os.name == "nt" else "pin/bin/python"
        args = ["--offline", "--no-config", "--no-cache", "pip", "install", "--python", interpreter,
                "--no-index", "--only-binary", ":all:", "--find-links", str(source), "gflow-cli==" + PIN]
        if trial["setup"]["status"] == "OK":
            trial["install"] = run(uv, args, root, "install")
            trial["install"]["argv"][-2] = "<local-wheelhouse>"
        if trial.get("install", {}).get("status") == "OK":
            entry = target / ("Scripts/gflow.exe" if os.name == "nt" else "bin/gflow")
            trial["tool"] = inventory(str(entry), root, PIN)
            trial["capabilities"] = matrix(trial["tool"])
        return {"schemaVersion": "3.7.0", "observedAt": datetime.now(timezone.utc).isoformat(),
                "mode": "offline", "pathTool": current, "trial": trial,
                "capabilities": matrix(current), "previewOnly": PREVIEWS,
                "release": "NEED_EVIDENCE"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", required=True)
    parser.add_argument("--wheels", help="trusted local directory with pinned gflow and dependency wheels")
    options = parser.parse_args()
    if options.wheels and (options.wheels.startswith(("//", "\\")) or not Path(options.wheels).is_dir()):
        parser.error("expected local wheel directory")
    print(json.dumps(probe(options.wheels), ensure_ascii=True, indent=2))
