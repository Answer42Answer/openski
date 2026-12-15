"""Read-only calibration against the shipped Northeast DEM and, when present, OSM."""
from collections import Counter
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from northeast_sources import cfg, raw


def verify(load_dem):
    root = Path("public/data")
    atlas = json.loads((root / "china_atlas.json").read_text())
    active = {r["id"]: r for r in atlas["activeResorts"]}
    assert len(active) == atlas["nationalStats"]["activeLitCount"] == len(atlas["activeResorts"])
    assert set(cfg) <= active.keys()
    assert not set(cfg).intersection(r["id"] for r in atlas["plannedResorts"])
    totals = Counter()
    for k in cfg:
        site = active[k]
        path = root / "resorts" / k
        assert site["dataDir"] == "/data/resorts/" + k
        spec = json.loads((path / "resort_data.json").read_text())
        provenance = json.loads((path / "sources.json").read_text())
        meta, grid = load_dem(path)
        width = meta["worldSize"]
        assert (meta["originLon"], meta["originLat"]) == cfg[k][:2]

        def elevation(p):
            assert np.isfinite(p).all() and abs(p[:, [0, 2]]).max() < width / 2 - 30
            return map_coordinates(
                grid, ((p[:, [2, 0]] / width + 0.5) * (len(grid) - 1)).T, order=1
            )

        for lm in spec["landmarks"]:
            expected = elevation(np.array([lm["pos"]]))[0] - meta["baseElev"]
            assert abs(expected - lm["pos"][1]) < 0.05
            assert lm.get("osmWay") or lm.get("osmNode")
        assert np.isfinite(list(site["winterWeather"].values())).all()
        assert 0 < site["typicalHumidityPct"] <= 100
        runs = spec["trails"]
        lifts = spec["lifts"]
        assert (
            len(runs)
            == site["totalTrails"]
            == spec["resort"]["totalTrails"]
            == provenance["线路计数"]["trails"]
        )
        assert len(lifts) == site["totalLifts"] == spec["resort"]["totalLifts"]
        assert sum(t["featured"] for t in runs) == 1
        assert max(t["startElevation"] for t in runs) == site["peakElevation"]
        assert min(t["endElevation"] for t in runs) == site["baseElevation"]
        source = raw / (k + ".osm.json")
        ways = (
            {e["id"]: e for e in json.loads(source.read_text())["elements"] if e["type"] == "way"}
            if source.exists()
            else {}
        )
        splat = np.array(Image.open(path / "terrain_splat.png"))
        seen = set()
        worst = 0
        for t in runs:
            pts = np.array(t["points"])
            assert pts.shape[1] == 4 and len(pts) >= 6
            assert np.all(np.diff(pts[:, 1]) <= 0.001) and t["verticalDrop"] >= 5
            assert abs(t["verticalDrop"] - (pts[0, 1] - pts[-1, 1])) <= 1
            error = abs(elevation(pts) - meta["baseElev"] - pts[:, 1]).max()
            worst = max(worst, error)
            assert error <= 4.05 and abs(error - t["profileAdjustment"]) < 0.05, (
                k,
                t["name"],
                error,
            )
            line = ((pts[:, [2, 0]] / width + 0.5) * len(splat)).astype(int)
            assert splat[line[:, 0], line[:, 1], 0].min() > 30, (k, t["name"])
            for wid in t["osmWays"]:
                assert wid not in seen
                seen.add(wid)
                if ways:
                    assert ways[wid]["tags"]["piste:type"] in ("downhill", "snow_park")
        for l in lifts:
            p = np.array(l["pylons"])
            e = elevation(p)
            assert abs(e - meta["baseElev"] - p[:, 1]).max() < 0.04
            assert e[0] < e[-1] and l["baseElevation"] < l["topElevation"]
            assert int(l["id"]) not in seen
            seen.add(int(l["id"]))
            if ways:
                way = ways[int(l["id"])]
                assert way["tags"]["aerialway"] == l["osmType"]
                assert "训练专用" not in way["tags"].get("name", "")
            if "ratedSpeed" in l:
                assert 0 < l["ratedSpeed"] <= 7
                assert l["equipmentSource"] == provenance["索道设备资料"][l["name"]]
            totals[l["type"]] += 1
        totals["runs"] += len(runs)
        print(k, len(runs), len(lifts), f"max profile change {worst:.2f} m")
    print(dict(totals))
