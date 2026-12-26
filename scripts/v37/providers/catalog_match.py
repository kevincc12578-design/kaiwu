"""Embedded in kaiwu-cli. Compare one local gflow 0.117 output, never infer a charge."""
import json
import os
from pathlib import Path
import sqlite3
import sys


def lookup(db, profile, project, media, mode, model, aspect, prompt_hash):
    # Do not open paths recorded by the provider or select prompts, URLs or metadata.
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=2) as conn:
        conn.execute("PRAGMA query_only = ON")
        conn.execute("PRAGMA trusted_schema = OFF")
        rows = conn.execute("""
            SELECT o.command, o.mode, o.model, o.aspect_ratio, o.prompt_hash,
                   o.prompt_redacted, o.status, a.kind, a.status, a.model,
                   a.aspect_ratio, a.width, a.height, f.sha256, f.bytes,
                   (SELECT count(*) FROM operation_assets x
                    WHERE x.operation_id=o.id AND x.role='output')
            FROM operations o
            JOIN operation_assets link ON link.operation_id=o.id AND link.role='output'
            JOIN assets a ON a.id=link.asset_id AND a.profile_name=o.profile_name
                         AND a.flow_project_id=o.flow_project_id
            JOIN local_files f ON f.asset_id=a.id AND f.profile_name=a.profile_name
            WHERE o.profile_name=? AND o.flow_project_id=? AND a.flow_media_id=?
              AND f.superseded_at IS NULL
            LIMIT 2
        """, (profile, project, media)).fetchall()
        if len(rows) != 1:
            return None
        row = rows[0]
        if (row[:9] != ("image " + mode, mode, model, aspect, prompt_hash,
                        1, "succeeded", "image", "ready")
                or row[10] != aspect or row[15] != 1):
            return None
        return dict(model_observed=row[9] == model, width=row[11], height=row[12],
                    sha256=row[13], size=row[14])


if __name__ == "__main__":
    path = Path(os.environ["GFLOW_CLI_DB_PATH"])
    if not path.is_file() or path.is_symlink():
        sys.exit(1)
    print(json.dumps(lookup(path, *sys.argv[1:])))
