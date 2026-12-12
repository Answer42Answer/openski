#!/usr/bin/env python3
"""Build just 万峰通化 from an OSM extract and AWS Terrarium terrain tiles.

    PYTHONHASHSEED=0 python3 scripts/build_jilin_wanfeng.py    # numpy, Pillow
    python3 scripts/build_jilin_wanfeng.py --check             # offline

The seed fixes the shared compiler's hash-based forest mask. Raw inputs live in
raw_data/ (ignored). See the resort's SOURCES.md for data terms and limitations.
"""
import argparse
import hashlib
import json
import math
import tempfile
import urllib.request
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

from atlas_io import write_atlas
import build_real_vistas_and_hq_atlas as vista
import build_xinjiang_atlas_and_resorts as terrain
import calibrate_xinjiang_trails_and_lifts as calibration

RID = "jl_wanfeng"
SURVEY = Path(__file__).with_name("wanfeng_sentinel.json")
DIR = Path(terrain.RESORTS_OUT_ROOT) / RID
ATLAS = DIR.parents[1] / "china_atlas.json"
BBOX = (125.92, 41.619, 125.978, 41.669)  # W, S, E, N
OSM = Path(terrain.RAW_DIR) / f"valley_{RID}.json"
# The mapped practice run starts halfway down the snowfield. These local
# x/z samples follow the open snow north of the B belt in the five winter
# scenes. They extend the simulation only and are not surveyed waypoints.
PRACTICE_APPROACH = [(414, -1044), (452, -1056), (542, -1057), (637, -1059),
                     (711, -1053), (742, -1063)]
CFG = {
    "id": RID, "name": "万峰通化滑雪度假区", "shortName": "通化万峰",
    "en": "Wanfeng Tonghua Ski Resort", "province": "吉林省", "region": "东北冰雪带",
    "prefecture": "通化市", "mountainRange": "长白山余脉", "grade": "5S+",
    "lat": 41.644, "lon": 125.949, "worldSize": 4800,
    "osmBox": (BBOX[1], BBOX[3], BBOX[0], BBOX[2]),
    "connectorWays": (1206831864, 1206831857),  # L4 and the downhill direction of L5
    # Input defaults only. Published elevations are computed from the mapped runs.
    "officialPeakElev": 960, "officialBaseElev": 400, "officialDrop": 560,
    "treelineMin": 320, "treelineMax": 1150, "forestDensity": 1, "lakeSurfaceElev": None,
}
ROUTES = {
    "E3": "从 E 索上站沿后山山谷下行，终点回到 E 索下站附近。",
    "A1": "从 A 索上站向东北滑回山地运动服务中心。",
    "D3": "从 D 区山顶沿弯道下行，在 A 区上方衔接 A2。",
    "C3": "从 C 索上站沿东侧雪道滑回山脚。",
    "D1": "从 D 索上站滑到下站，途中可经 D5 去 C 区。",
    "E5": "从 D3 上段分出，沿天梯大道切入 E3 山谷。",
}
# Factual labels and grades from the 2026–27 season map. Preserve the old
# codes for search and links. Distances and coordinates still come from OSM.
LABELS = {
    "C1": "冠军道", "C3": "逐梦道", "D1": "万峰大道", "E5": "天梯大道",
    "D6": "野雪道", "D7": "专业追逐道", "D9": "小U池", "L3": "田埂",
    "E1": "地形公园", "E2": "波浪道", "E6": "地形公园",
    "L4": "连接道", "L5": "山顶连接道",
}
GRADES = {
    "easy": "A1 A2 A3 E1 E6 L5",
    "intermediate": "C4 C5 D3 D4 D6 D7 D8 D9 L2 L3",
    "advanced": "C1 C2 C3 D1 D2 D5 E2 E3 E4 E5 E7 L4",
}
# Illustrative fractions within each mapped run, not measured feature limits.
PARKS = {
    "E1": ("park", 0.64, 0.94), "E6": ("park", 0.15, 0.85),
    "E2": ("rollers", 0.54, 0.73), "D9": ("mini_pipe", 0.14, 0.87),
}
# Doppelmayr Yearbook 2022, pp. 64–65, 96–97. Inclined length, rise,
# speed (m/s), seats per carrier, hourly capacity, mapped interior pylons.
INSTALLATIONS = {
    "1206831875": ("A", 1053, 151, 6, 8, 2200, 6),
    "1206831881": ("C", 1174, 280, 5, 4, 2000, 0),
    "1206831874": ("D", 1466, 442, 5, 4, 2200, 8),
    "1206831858": ("E", 1747, 408, 6, 8, 2200, 10),
}
YEARBOOK = "https://www.doppelmayr.com/wp-content/uploads/2023/07/Yearbook_2022_DEU_web.pdf"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False), encoding="utf-8")


def osm_input():
    if not OSM.exists():
        url = "https://api.openstreetmap.org/api/0.6/map.json?bbox=" + ",".join(map(str, BBOX))
        req = urllib.request.Request(url, headers={"User-Agent": "OpenSki/1.0 (+https://github.com/Answer42Answer/openski)"})
        with urllib.request.urlopen(req, timeout=60) as response:
            write(OSM, json.load(response))
    elements = read(OSM)["elements"]
    nodes = {e["id"]: (e["lat"], e["lon"]) for e in elements if e["type"] == "node"}
    ways = [e for e in elements if e["type"] == "way"]
    pylon_ids = {e["id"] for e in elements if e["type"] == "node" and e.get("tags", {}).get("aerialway") == "pylon"}
    return ways, nodes, pylon_ids


def worldcover_forest(size):
    """Read only the two 1024² blocks covering the resort in the v200 GeoTIFF."""
    url = ("https://esa-worldcover.s3.amazonaws.com/v200/2021/map/"
           "ESA_WorldCover_10m_2021_v200_N39E123_Map.tif")
    # TIFF TileOffsets / TileByteCounts, column 34, rows 3 and 4. Fixed
    # checksums avoid reading the wrong cells if the COG is ever repacked.
    blocks = (
        (33247581, 64203, "d74de67a98e222291f9b946d847179e99368c8fea8f24fe8c00dac62e0e5e4de"),
        (34524214, 32315, "6eccf6d5a97bd0ec43712c3c9b762e3b432bb8eba5e934446c9f6258c62c879c"),
    )
    rows = []
    cache = Path(terrain.RAW_DIR) / "worldcover"
    cache.mkdir(parents=True, exist_ok=True)
    for start, length, digest in blocks:
        span = f"{start}-{start + length - 1}"
        path = cache / f"{span}.bin"
        if path.exists():
            buf = path.read_bytes()
        else:
            req = urllib.request.Request(url, headers={"Range": "bytes=" + span})
            with urllib.request.urlopen(req, timeout=60) as response:
                buf = response.read(length + 1)
        if hashlib.sha256(buf).hexdigest() != digest:
            raise ValueError(f"Invalid WorldCover v200 data for bytes {span}")
        if not path.exists():
            path.write_bytes(buf)
        rows.append(np.frombuffer(zlib.decompress(buf), np.uint8).reshape(1024, 1024))
    cover = np.vstack(rows)
    axis = ((np.arange(size) + 0.5) / size - 0.5) * CFG["worldSize"]
    lat, lon = terrain.xz_to_latlon(axis, axis, CFG["lat"], CFG["lon"])
    # EPSG:4326 pixel-is-area, upper left 123°E 42°N, 12,000 pixels/degree.
    iy = np.floor((42 - lat) * 12000).astype(int) - 3 * 1024
    ix = np.floor((lon - 123) * 12000).astype(int) - 34 * 1024
    if iy.min() < 0 or ix.min() < 0 or iy.max() >= 2048 or ix.max() >= 1024:
        raise ValueError("Resort exceeds the cached WorldCover window")
    return cover[np.ix_(iy, ix)] == 10


def calibrate_lift(lift, way, nodes, pylon_ids, meta, dem):
    if lift["id"] == "1206831880":
        # 2026–27 map uses the moving-walkway symbol for B.
        lift.update(type="magic_carpet", name="B索 · 魔毯", pylons=[lift["pylons"][0], lift["pylons"][-1]])
    elif lift["type"] == "magic_carpet":
        lift["name"] += " 魔毯"
    if lift["type"] == "magic_carpet":
        lift["followTerrain"] = True
        lift["length"] = round(math.dist(lift["pylons"][0], lift["pylons"][-1]))
    if lift["id"] not in INSTALLATIONS:
        return
    code, length, rise, speed, seats, capacity, count = INSTALLATIONS[lift["id"]]
    lift.update(name=f"{code}索", en=f"Lift {code}", length=length,
                type="gondola" if seats == 8 else "chair_lift",
                detachable=dict(speedMs=speed, seats=seats, capacityPph=capacity, riseM=rise))
    if not count:
        return  # C has stations only. Keep the compiler's interpolated supports.
    ids = way["nodes"]
    if len(ids) != count + 2 or not set(ids[1:-1]).issubset(pylon_ids):
        raise ValueError(f"Review updated OSM towers on {code}")
    points = []
    for nid in ids:
        x, z = terrain.latlon_to_xz(*nodes[nid], CFG["lat"], CFG["lon"])
        y = calibration.sample_elev(meta, dem, x, z) - meta["baseElev"]
        points.append([round(x, 2), round(y, 2), round(z, 2)])
    if points[0][1] > points[-1][1]:
        points.reverse()
    lift["pylons"] = points


def station_landmarks(lifts):
    """Use the same two endpoints and elevations as the boarding UI."""
    for lift in lifts:
        code = lift["name"].split("索")[0].split()[0]
        carpet = code.startswith("M")
        name = f"{code} 魔毯" if carpet else f"{code} 索"
        for suffix, label, index, elevation in (("top", "上站", -1, "topElevation"),
                                                ("base", "下站", 0, "baseElevation")):
            yield dict(id=f"{code.lower()}_{suffix}", name=name + label, en=f"{code} {suffix}",
                       kind="carpet_station" if carpet else "station", liftId=lift["id"],
                       pos=lift["pylons"][index], elev=lift[elevation])


def calibrate(trail, meta, dem):
    code = trail["name"]
    trail["code"] = code
    trail["gradeScale"] = "green-blue-navy"
    if code in LABELS:
        trail["name"] = f"{code} {LABELS[code]}"
    for grade, codes in GRADES.items():
        if code in codes.split():
            trail["difficulty"] = grade
    if code in PARKS:
        kind, start, end = PARKS[code]
        trail["park"] = dict(kind=kind, start=start, end=end)
    calibration.sync_trail_to_dem(meta, dem, trail)
    points = trail["points"]
    # Bound the correction to small DEM ripples on traverses. Halfway between
    # the upper/lower monotone envelopes minimizes worst-case vertical error.
    # Leave the satellite surface and horizontal centerline unchanged.
    h = np.array([p[1] for p in points])
    grade = np.arange(len(h)) * 0.03
    low = np.minimum.accumulate(h + grade)
    high = np.maximum.accumulate((h + grade)[::-1])[::-1]
    for point, y in zip(points, (low + high) / 2 - grade):
        point[1] = round(float(y), 2)
    _, length, top, base, drop, max_slope = calibration.finalize_trail_metrics(points, meta["baseElev"])
    trail.update(length=length, startElevation=top, endElevation=base, verticalDrop=drop,
                 avgSlope=round(math.degrees(math.atan2(drop, length)), 1),
                 maxSlope=max_slope, featured=code in ROUTES,
                 desc=ROUTES.get(code, f"通化万峰 · {trail['name']} · 高程模型估算落差 {drop} 米"))
    if code == "魔毯区":
        trail["desc"] = "从 B 索上站沿练习区滑回山脚。上段根据冬季卫星影像估算。"


def compile_resort():
    ways, nodes, pylon_ids = osm_input()
    # Apply season-map corrections before the shared compiler grades the DEM.
    for way in ways:
        if way["id"] == 1206875146:  # D6
            way["tags"]["piste:grooming"] = "backcountry"
        if way["id"] == 1567009029:  # practice area
            approach = {-i: terrain.xz_to_latlon(x, z, CFG["lat"], CFG["lon"])
                        for i, (x, z) in enumerate(PRACTICE_APPROACH, start=1)}
            # Keep similar spacing on both sides of the join so Catmull-Rom
            # interpolation doesn't fold back before the long straight.
            top, base = way["nodes"]
            straight = {-100-i: tuple(p) for i, p in enumerate(
                np.linspace(nodes[top], nodes[base], 7)[1:-1])}
            nodes.update(approach)
            nodes.update(straight)
            way["nodes"] = [*approach, top, *straight, base]
    forest = worldcover_forest(terrain.SPLAT_SIZE)
    survey = read(SURVEY)
    widths = {k: v["modelM"] for k, v in survey["widths"].items()}
    # Widths must enter before DEM grooming and piste-mask rasterization.
    terrain.compile_single_resort(dict(CFG, trailWidths=widths), ways, nodes)
    # All four RGBA channels carry data. Canvas readback otherwise drops the
    # forest/rock/piste channels wherever the urban mask (alpha) is zero.
    # 15/255 stays below both the tree exclusion (0.06) and road thresholds.
    splat = DIR / "terrain_splat.png"
    with Image.open(splat) as img:
        pixels = np.array(img)
    # Preserve the sampled clearings. Use the procedural density only for
    # small variations under the canopy, never to extend its footprint.
    clear = np.maximum(pixels[:, :, 0], pixels[:, :, 3]) / 255
    pixels[:, :, 2] = forest * (198 + 0.22 * pixels[:, :, 2]) * (1 - clear)
    pixels[:, :, 3] = np.maximum(pixels[:, :, 3], 15)
    Image.fromarray(pixels).save(splat, optimize=True)
    meta, dem = calibration.load_dem(DIR)
    meta["mappedForest"] = True
    meta["calibratedTrailHeights"] = True
    write(DIR / "terrain_meta.json", meta)
    data = read(DIR / "resort_data.json")
    trails, lifts = data["trails"], data["lifts"]
    for trail in trails:
        calibrate(trail, meta, dem)
        if trail["code"] in widths:
            trail["widthSamples"] = survey["widths"][trail["code"]]["samples"]
    # The first featured run and first lift drive the default camera and lift button.
    trails.sort(key=lambda t: (t["name"] != "E3", not t["featured"], -t["verticalDrop"]))
    lifts.sort(key=lambda l: (not l["name"].startswith("E索"), l["type"] == "magic_carpet", l["name"]))
    by_id = {str(w["id"]): w for w in ways}
    practice = next(t for t in trails if t["code"] == "魔毯区")
    for lift in lifts:
        calibrate_lift(lift, by_id[lift["id"]], nodes, pylon_ids, meta, dem)
        if lift["type"] == "magic_carpet":
            x, y, z = lift["pylons"][-1]
            # The belts serve different parts of the same open practice slope.
            _, index = min((math.hypot(px - x, pz - z), i)
                           for i, (px, py, pz, _) in enumerate(practice["points"][:-1])
                           if py <= y)
            lift["unload"] = dict(trailId=practice["id"], point=index)
    # Anchor the generic lodge at the mapped service building, not a piste endpoint.
    landmarks = []
    for way in ways:
        tags = way.get("tags", {})
        if tags.get("name") not in ("山地运动服务中心", "通化滑雪博物馆"):
            continue
        lat, lon = np.mean([nodes[n] for n in way["nodes"][:-1]], axis=0)
        x, z = terrain.latlon_to_xz(lat, lon, CFG["lat"], CFG["lon"])
        h = calibration.sample_elev(meta, dem, x, z)
        lodge = tags["name"] == "山地运动服务中心"
        landmarks.append(dict(id="base_a" if lodge else str(way["id"]), name=tags["name"],
                              en=tags.get("name:en", tags["name"]), kind="base_lodge" if lodge else "poi",
                              pos=[round(float(x), 2), round(h - meta["baseElev"], 2), round(float(z), 2)],
                              elev=round(h)))
    landmarks.extend(station_landmarks(lifts))
    data["landmarks"] = landmarks
    data["season"] = "2026–2027"
    data["satellite"] = survey["satellite"]
    # The two bowls face different directions. Keep both bases clear of the sidebar.
    data["overview"] = {"position": [-1430, 2180, -1760], "target": [370, 245, -350]}
    peak = max(t["startElevation"] for t in trails)
    base = min(t["endElevation"] for t in trails)
    data["resort"].update(location="中国·吉林·通化市", peakElevation=peak,
                          baseElevation=base, verticalDrop=peak - base)
    data["attribution"] = [
        {"label": "© OpenStreetMap 贡献者", "url": "https://www.openstreetmap.org/copyright"},
        {"label": "Mapzen 地形", "url": "https://github.com/tilezen/joerd/blob/master/docs/attribution.md"},
        {"label": "ESA WorldCover 2021", "url": "https://doi.org/10.5281/zenodo.7254221"},
        {"label": "多贝玛亚", "url": YEARBOOK + "#page=64"},
    ]
    write(DIR / "resort_data.json", data)
    return data["resort"]


def registry(summary):
    entry = {k: CFG[k] for k in ("id", "name", "shortName", "en", "province", "region",
                                 "prefecture", "mountainRange", "grade", "lat", "lon")}
    for k in ("peakElevation", "baseElevation", "verticalDrop", "totalTrails", "totalLifts"):
        entry[k] = summary[k]
    # Climate and visitor counts below are simulation defaults.
    entry.update(status="lit", dataDir=f"/data/resorts/{RID}", typicalTempC=-10,
                 typicalHumidityPct=65, dailyVisitorsTypical=4000, liftCapacityHr=14000,
                 snowQuality="长白山余脉 · 机压雪道", sunsetAzimuthNote="冬至日落方位约 238°",
                 tagline="从通化山城出发，坐 E 索穿过林海，沿西坡滑回谷底。",
                 highlights=["E 索吊厢", "E3 西坡滑降", "D3 长距离弯道", "通化滑雪博物馆"])
    return entry


def build_vista(entry):
    # The shared builder can silently fill missing tiles. Verify the cache first.
    lat, lon = entry["lat"], entry["lon"]
    dy = 28000 / 111320
    dx = dy / math.cos(math.radians(lat))
    x0, y0 = vista.lonlat_to_tile_xy(lon - dx, lat + dy, 11)
    x1, y1 = vista.lonlat_to_tile_xy(lon + dx, lat - dy, 11)
    for x in range(int(x0), int(x1) + 1):
        for y in range(int(y0), int(y1) + 1):
            if not vista.fetch_tile((11, x, y, vista.Z11_CACHE))[-1]:
                raise RuntimeError(f"Missing terrain tile 11/{x}/{y}")
    original = vista.DATA_DIR
    with tempfile.TemporaryDirectory() as tmp:
        write_atlas(Path(tmp) / ATLAS.name, {"activeResorts": [entry]})
        try:
            vista.DATA_DIR = tmp
            vista.build_resort_outer_vistas()
        finally:
            vista.DATA_DIR = original


def check(atlas):
    meta, dem = calibration.load_dem(DIR)
    data = read(DIR / "resort_data.json")
    trails, lifts = data["trails"], data["lifts"]
    entries = [r for r in atlas["activeResorts"] if r["id"] == RID]
    if len(entries) != 1 or any(r["id"] == RID for r in atlas["plannedResorts"]):
        raise ValueError("Expected one active Wanfeng entry and no planned duplicate")
    for key, rows in (("totalTrails", trails), ("totalLifts", lifts)):
        if not rows or len(rows) != entries[0][key] or len(rows) != data["resort"][key]:
            raise ValueError(f"Inconsistent {key}")
    outer = read(DIR / "outer_vista_meta.json")
    if (DIR / "outer_vista_dem.bin").stat().st_size != 2 * outer["gridSize"] ** 2:
        raise ValueError("Incomplete outer DEM")

    def offset(p):
        x, y, z = p[:3]
        if not all(map(math.isfinite, (x, y, z))) or max(abs(x), abs(z)) >= meta["worldSize"] / 2:
            raise ValueError(f"Invalid world coordinates: {p}")
        return y + meta["baseElev"] - calibration.sample_elev(meta, dem, x, z)

    uphill = below = 0
    worst = 0
    for t in trails:
        pts = t["points"]
        uphill += sum(b[1] >= a[1] for a, b in zip(pts, pts[1:]))
        worst = max(worst, max(abs(offset(p)) for p in pts))
    by_code = {t["code"]: t for t in trails}
    survey = read(SURVEY)
    if data["satellite"] != survey["satellite"]:
        raise ValueError("Outdated satellite metadata")
    for layer in data["satellite"]["layers"]:
        with Image.open(DIR / Path(layer["path"]).name) as img:
            if img.size != (data["satellite"]["sideM"] // 10,) * 2:
                raise ValueError("Satellite tile extent does not match the model")
            img.verify()
    for code, stats in survey["widths"].items():
        if by_code[code]["width"] != stats["modelM"] or by_code[code]["widthSamples"] != stats["samples"]:
            raise ValueError(f"Outdated width for {code}")
    for grade, codes in GRADES.items():
        for code in codes.split():
            if by_code[code]["difficulty"] != grade or LABELS.get(code, code) not in by_code[code]["name"]:
                raise ValueError(f"Season map mismatch: {code}")
    if {t["code"] for t in trails if t["pisteType"] == "connector"} != {"L4", "L5"}:
        raise ValueError("Missing signed connectors")
    for code, (kind, start, end) in PARKS.items():
        if by_code[code].get("park") != dict(kind=kind, start=start, end=end):
            raise ValueError(f"Incorrect park zone: {code}")
    if not INSTALLATIONS.keys() <= {lift["id"] for lift in lifts}:
        raise ValueError("Missing main lift")
    if by_code["D6"]["grooming"] != "backcountry":
        raise ValueError("D6 must be ungroomed before terrain compilation")
    stations = [lm for lm in data["landmarks"] if lm.get("liftId")]
    if stations != list(station_landmarks(lifts)) or len({s["id"] for s in stations}) != 2 * len(lifts):
        raise ValueError("Missing or outdated lift station landmarks")
    for lift in lifts:
        if lift["topElevation"] <= lift["baseElevation"]:
            raise ValueError(f"Reversed lift: {lift['name']}")
        below += sum(offset(p) < -0.05 for p in lift["pylons"])
        if lift["type"] == "magic_carpet":
            target = lift["unload"]
            run = next(t for t in trails if t["id"] == target["trailId"])
            x, y, z = lift["pylons"][-1]
            px, py, pz, _ = run["points"][target["point"]]
            # Use the same 65 m carpet catchment as SkiEngine.findNearbyLift.
            if math.hypot(px - x, pz - z) >= 65 or not 0 <= y - py < 12:
                raise ValueError(f"Disconnected carpet exit: {lift['name']}")
        if lift["id"] in INSTALLATIONS:
            code, length, rise, speed, seats, capacity, count = INSTALLATIONS[lift["id"]]
            delta = lift["topElevation"] - lift["baseElevation"] - rise
            print(f"{code}: {length}m, {speed}m/s, DEM minus design rise {delta:+d}m, "
                  f"{count} mapped towers")
            if (lift["length"] != length or abs(delta) > 8 or
                    lift["detachable"] != dict(speedMs=speed, seats=seats, capacityPph=capacity, riseM=rise) or
                    (count and len(lift["pylons"]) != count + 2)):
                raise ValueError(f"Check stations / specifications of {code}")
    print(f"{len(trails)} trails, {len(lifts)} lifts, uphill_steps={uphill}, "
          f"max_off_dem={worst:.2f}m, pylons_below_dem={below}")
    if uphill or below or worst >= 2.5:
        raise ValueError("Recalibrate the Wanfeng geometry before publishing")
    # Match SkiEngine.dismountLiftAtSummit and findNearbyLift.
    def distance(a, b):
        return math.hypot(a[0] - b[0], a[2] - b[2])

    start, end = lifts[0]["pylons"][0], lifts[0]["pylons"][-1]
    run = min((t for t in trails if t["pisteType"] != "connector"), key=lambda t: distance(end, t["points"][0]))
    top_gap, base_gap = distance(end, run["points"][0]), distance(start, run["points"][-1])
    print(f"{lifts[0]['name']} -> {run['name']}: top gap {top_gap:.1f}m, base gap {base_gap:.1f}m")
    if not lifts[0]["name"].startswith("E索") or run["name"] != "E3" or top_gap >= 170 or base_gap >= 105:
        raise ValueError("E gondola / E3 loop disconnected")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="only validate the shipped assets")
    args = parser.parse_args()
    atlas = read(ATLAS)
    if not args.check:
        entry = registry(compile_resort())
        build_vista(entry)
        for key in ("plannedResorts", "activeResorts"):
            atlas[key] = [r for r in atlas[key] if r["id"] != RID]
        atlas["activeResorts"].append(entry)
        atlas["nationalStats"]["activeLitCount"] = len(atlas["activeResorts"])
    check(atlas)
    if not args.check:
        write_atlas(ATLAS, atlas)
