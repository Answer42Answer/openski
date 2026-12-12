import json
import tempfile
import unittest
from pathlib import Path

from atlas_io import write_atlas


class AtlasFormatTest(unittest.TestCase):
    def test_round_trip_and_local_diff(self):
        atlas = {
            "provinces": [{"name": "吉林", "rings": [[[125.9, 41.6], [126, 42]]]}],
            "activeResorts": [{"name": '雪场 "A"\n上站'}, {"name": "雪场 B"}],
            "plannedResorts": [],
            "nationalStats": {"activeLitCount": 2},
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "china_atlas.json"
            write_atlas(path, atlas)
            original = path.read_text(encoding="utf-8")
            self.assertEqual(json.loads(original), atlas)
            self.assertIn('[[[125.9, 41.6], [126, 42]]]', original)
            self.assertIn('雪场 B', original)
            write_atlas(path, json.loads(original))
            self.assertEqual(path.read_text(encoding="utf-8"), original)
            atlas["activeResorts"][1]["name"] = "雪场 C"
            write_atlas(path, atlas)
            updated = path.read_text(encoding="utf-8").splitlines()
            lines = original.splitlines()
            self.assertEqual(len(lines), len(updated))
            self.assertEqual(sum(a != b for a, b in zip(lines, updated)), 1)
