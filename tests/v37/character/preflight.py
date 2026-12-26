"""L01 offline manifest check. No trust decisions, file loading or release rights."""
import argparse
import json
import re
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

MODES = {"fixed": "display", "import": "import", "edit": "edit"}
CHANNELS = ("local-demo", "offline-delivery", "public-web")
IDENTITY = {"id", "kind", "sourceRef", "licenseRef", "sha256"}
APPROVAL = {"status", "reviewRef", "validFrom", "validTo"}


def unique_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate JSON key")
    return obj


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)


def identifier(value):
    return (isinstance(value, str) and 0 < len(value) <= 128 and value.strip() == value
            and value.isprintable() and value not in {".", ".."}
            and not any(c in value for c in "/\\:"))


def timestamp(value):
    # Reject precision beyond datetime resolution rather than rounding a boundary.
    if not isinstance(value, str) or not re.fullmatch(
            r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z", value):
        raise ValueError("UTC time required")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def approval_error(row, now):
    if not isinstance(row, dict) or not APPROVAL <= row.keys() or not identifier(row["reviewRef"]):
        return "NEED_EVIDENCE"
    if row["status"] != "APPROVED":
        return "DENIED"
    try:
        start, end = timestamp(row["validFrom"]), timestamp(row["validTo"])
    except ValueError:
        return "NEED_EVIDENCE"
    if not start <= now < end:
        return "RECHECK_REQUIRED"
    return None


def index(rows, fields, label, errors):
    result = {}
    if not isinstance(rows, list):
        errors.append("NEED_EVIDENCE " + label)
        return result
    for n, row in enumerate(rows):
        if (not isinstance(row, dict) or row.keys() != fields
                or not all(identifier(row[key]) for key in IDENTITY)
                or not re.fullmatch("[0-9a-f]{64}", row["sha256"])):
            errors.append(f"NEED_EVIDENCE {label}[{n}]")
        elif row["id"] in result:
            errors.append("DENIED duplicate " + row["id"])
        else:
            result[row["id"]] = row
    return result


def check(manifest, ledger, mode, channel, now):
    if (not isinstance(manifest, dict) or manifest.keys() != {"schemaVersion", "assets"}
            or manifest["schemaVersion"] != "3.7.0"):
        return ["NEED_EVIDENCE manifest"]
    if (not isinstance(ledger, dict)
            or ledger.keys() != {"schemaVersion", "mode", "channel", "product", "grants"}
            or ledger["schemaVersion"] != "3.7.0"):
        return ["NEED_EVIDENCE ledger"]
    if (mode not in MODES or channel not in CHANNELS
            or (mode, channel) != (ledger["mode"], ledger["channel"])):
        return ["DENIED mode/channel"]

    errors = []
    product = ledger["product"]
    problem = approval_error(product, now)
    if problem or product.keys() != APPROVAL:
        errors.append((problem or "DENIED") + " product")

    uses = dict(model=MODES[mode], texture="render", sdk="run", core="run",
                voice="play", font="embed")
    if mode == "edit":
        uses.update(source="edit-export", editor="author", texture="edit")
    assets = index(manifest["assets"], IDENTITY, "assets", errors)
    grants = index(ledger["grants"], IDENTITY | APPROVAL | {"use"}, "grants", errors)
    for kind in sorted(uses.keys() - {a["kind"] for a in assets.values()}):
        errors.append("NEED_EVIDENCE kind=" + kind)
    # Additional declared art, motion, expression or fallback assets.
    uses["material"] = "edit" if mode == "edit" else "display"
    for key, asset in assets.items():
        grant = grants.get(key)
        if grant is None:
            errors.append("NEED_EVIDENCE " + key)
        elif (asset["kind"] not in uses or grant["use"] != uses[asset["kind"]]
              or any(grant[field] != asset[field] for field in IDENTITY)):
            errors.append("DENIED " + key)
        else:
            problem = approval_error(grant, now)
            if problem:
                errors.append(problem + " " + key)
    for key in sorted(grants.keys() - assets.keys()):
        errors.append("DENIED unlisted " + key)
    return errors


def main():
    if sys.argv[1:] == ["--self-test"]:
        sys.dont_write_bytecode = True
        suite = unittest.defaultTestLoader.discover(str(Path(__file__).resolve().parent), "test_preflight.py")
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        return int(not result.testsRun or not result.wasSuccessful())

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--ledger", required=True, type=Path)
    parser.add_argument("--mode", choices=MODES, required=True)
    parser.add_argument("--channel", choices=CHANNELS, required=True)
    args = parser.parse_args()
    try:
        errors = check(read_json(args.manifest), read_json(args.ledger),
                       args.mode, args.channel, datetime.now(timezone.utc))
    except (OSError, ValueError, RecursionError):
        errors = ["NEED_EVIDENCE unreadable or invalid JSON"]
    print(json.dumps(dict(mode=args.mode, channel=args.channel, errors=errors,
                          manifestCheck="BLOCKED" if errors else "CONSISTENT",
                          releaseAuthorized=False)))
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
