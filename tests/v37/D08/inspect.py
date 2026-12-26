"""Read-only bridge to A06. Private answers travel only over pipes."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "fixtures" / "media"
sys.path.insert(0, str(ROOT))
import check  # noqa: E402


def unique(pairs):
    obj = dict(pairs)
    check.require(len(obj) == len(pairs), "duplicate key")
    return obj


def main():
    raw = (ROOT / "manifest.json").read_text(encoding="utf-8")
    digest = check.sha(raw.encode())
    check.require(
        digest == "5564d230209d18e987eb02ada8d9dd204c9ede99f457cfdd8ad8307f031ed1de",
        "frozen manifest",
    )
    data = json.loads(raw)
    media = check.inspect(data, ROOT / "cohort")
    cases = data["cases"]
    held = [c for c in cases if c["split"] == "holdout"]
    result = dict(manifest=digest, cases=held, files=len(media),
                  ends={f["file"]: media[f["file"]]["endUs"]
                        for c in held for f in c["files"]})
    if "--reviews" in sys.argv:
        records = json.load(sys.stdin, object_pairs_hook=unique)
        check.require(set(records) == {c["id"] for c in cases}, "coverage")
        answers = {}
        for case in cases:
            key = case["id"]
            record = records[key]
            check.require(set(record) == {"votes", "hashes"}, "record")
            check.review(case, record, media)
            votes = record["votes"]
            for vote in votes:
                check.require(set(vote) == {"reviewer", "answer"}, "vote")
            if case in held:
                answers[key] = dict(answer=votes[-1]["answer"], reviewers=len(votes))
        result["reviews"] = answers
    print(json.dumps(result, allow_nan=False))


if __name__ == "__main__":
    main()
