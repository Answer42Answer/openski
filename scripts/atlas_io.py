"""Stable formatting for the generated national atlas."""

import json
from pathlib import Path


def write_atlas(path, atlas):
    """Keep one record per line and nested coordinate pairs compact."""
    def encode(value):
        return json.dumps(value, ensure_ascii=False, allow_nan=False)

    sections = []
    for key, value in atlas.items():
        if isinstance(value, list) and value:
            records = ",\n".join("    " + encode(record) for record in value)
            body = "[\n" + records + "\n  ]"
        else:
            body = encode(value)
        sections.append("  " + encode(key) + ": " + body)
    Path(path).write_text("{\n" + ",\n".join(sections) + "\n}\n", encoding="utf-8")
