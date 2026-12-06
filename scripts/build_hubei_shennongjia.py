#!/usr/bin/env python3
"""
Light up 神农架国际滑雪场 (Shennongjia International Ski Resort, Hubei) as a playable resort.

Reuses the Xinjiang pipeline (real AWS Terrarium Z14 DEM + OpenStreetMap pistes/aerialways):
  1. Discover OSM pistes & lifts around Shennongjia, cluster them, pick the International resort cluster
  2. compile_single_resort() -> heightmap.bin / terrain_splat.png / terrain_meta.json / resort_data.json / city_data.json
  3. 56 km Z11 outer vista DEM (outer_vista_dem.bin + outer_vista_meta.json)
  4. Register in public/data/china_atlas.json (planned hb_shennongjia -> active shennongjia)
  5. Sanity checks: every trail descends, lift ends sit on the DEM

Usage (needs network, numpy, pillow):
  python3 scripts/build_hubei_shennongjia.py            # full build
  python3 scripts/build_hubei_shennongjia.py --discover # only list OSM ski clusters
"""
import json
import math
import os
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_xinjiang_atlas_and_resorts as XJ  # noqa: E402

ROOT = XJ.ROOT
DATA_DIR = os.path.join(ROOT, "public", "data")
RESORTS_DIR = os.path.join(DATA_DIR, "resorts")
RAW_DIR = XJ.RAW_DIR

RID = "shennongjia"
PLANNED_ID = "hb_shennongjia"
APPROX_LAT, APPROX_LON = 31.5524, 110.3818     # from china_atlas.json planned entry
DISCOVER_BOX = (31.40, 31.72, 110.20, 110.55)   # lat0, lat1, lon0, lon1 — covers 国际 / 中和 / 龙降坪 / 天燕
WORLD_SIZE = 7000.0

CFG = {
    "id": RID,
    "name": "神农架国际滑雪场",
    "shortName": "神农架国际",
    "en": "Shennongjia International Ski Resort",
    "prefecture": "神农架林区 · 红坪镇牛场坪",
    "mountainRange": "大巴山脉东段 · 神农架",
    "grade": "5S",
    "lat": APPROX_LAT,
    "lon": APPROX_LON,
    "worldSize": WORLD_SIZE,
    # official* are overwritten by DEM-measured values after compile
    "officialPeakElev": 2380,
    "officialBaseElev": 2120,
    "officialDrop": 260,
    "treelineMin": 1400.0,
    "treelineMax": 2950.0,
    "forestDensity": 0.9,
    "lakeSurfaceElev": None,
    "typicalTempC": -5,
    "typicalHumidityPct": 75,          # estimate
    "snowQuality": "华中天然降雪 · 高山松软粉雪",
    "sunsetAzimuthNote": "WSW 242° 冬至落日",
    "dailyVisitorsTypical": 3000,      # estimate
    "liftCapacityHr": 6000,            # estimate
    "tagline": "华中屋脊天然高山雪场，冷杉林海间的南方粉雪，武汉高铁约两小时可达",
    "highlights": ["华中海拔最高天然雪场", "原始冷杉林海雪道", "南方天然降雪粉雪", "高铁直达神农架"],
    "osmBox": None,                    # filled from OSM cluster
    "copyExisting": False,
}


# ---------------------------------------------------------------------------
OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]


def overpass(query, cache_name):
    import time
    cache_p = os.path.join(RAW_DIR, cache_name)
    if os.path.exists(cache_p):
        with open(cache_p, encoding="utf-8") as f:
            return json.load(f)
    data = urllib.parse.urlencode({"data": query}).encode()
    for attempt in range(3):
        for ep in OVERPASS_MIRRORS:
            body = b""
            print(f"  trying {ep} ...", flush=True)
            try:
                req = urllib.request.Request(ep, data=data, headers={
                    "User-Agent": "OpenSki/1.0 (+https://github.com/Answer42Answer/openski)",
                    "Accept": "application/json",
                })
                with urllib.request.urlopen(req, timeout=35) as r:
                    body = r.read()
                res = json.loads(body.decode("utf-8"))
                with open(cache_p, "w", encoding="utf-8") as f:
                    json.dump(res, f, ensure_ascii=False)
                print(f"  overpass OK via {ep} ({len(res.get('elements', []))} elements)")
                return res
            except urllib.error.HTTPError as e:
                snippet = e.read()[:160].decode("utf-8", "replace").replace("\n", " ")
                print(f"  overpass {ep} -> HTTP {e.code}: {snippet}")
            except Exception as e:
                snippet = body[:160].decode("utf-8", "replace").replace("\n", " ")
                print(f"  overpass {ep} -> {type(e).__name__}: {e} | body: {snippet!r}")
        wait = 20 * (attempt + 1)
        print(f"  all mirrors failed (round {attempt + 1}/3), retrying in {wait}s...")
        time.sleep(wait)
    raise SystemExit("Overpass failed on all mirrors — paste the lines above to Claude.")


def haversine_m(a, b):
    la1, lo1 = map(math.radians, a)
    la2, lo2 = map(math.radians, b)
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def fetch_osm():
    la0, la1, lo0, lo1 = DISCOVER_BOX
    q = f"""
    [out:json][timeout:80];
    (
      way["piste:type"]({la0},{lo0},{la1},{lo1});
      way["aerialway"]({la0},{lo0},{la1},{lo1});
    );
    (._;>;);
    out body;
    """
    print("Downloading OSM ski pistes & lifts (each mirror waits up to 35s)...", flush=True)
    osm = overpass(q, "shennongjia_pistes_ways.json")
    q2 = f"""
    [out:json][timeout:60];
    nwr["landuse"="winter_sports"]({la0},{lo0},{la1},{lo1});
    out tags center;
    """
    areas = overpass(q2, "shennongjia_winter_sports_areas.json")
    return osm, areas


def cluster_ways(ways, nodes, link_m=1500.0):
    items = []
    for w in ways:
        pts = [nodes[n] for n in w["nodes"] if n in nodes]
        if len(pts) < 2:
            continue
        c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        items.append({"way": w, "pts": pts, "c": c})
    parent = list(range(len(items)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i in range(len(items)):
        for j in range(i + 1, len(items)):
            if haversine_m(items[i]["c"], items[j]["c"]) < link_m:
                parent[find(i)] = find(j)
    groups = {}
    for i, it in enumerate(items):
        groups.setdefault(find(i), []).append(it)
    clusters = []
    for g in groups.values():
        lats = [p[0] for it in g for p in it["pts"]]
        lons = [p[1] for it in g for p in it["pts"]]
        clusters.append({
            "items": g,
            "bbox": (min(lats), max(lats), min(lons), max(lons)),
            "center": ((min(lats) + max(lats)) / 2, (min(lons) + max(lons)) / 2),
        })
    return clusters


def describe_clusters(clusters, areas):
    print("\n=== OSM ski clusters in Shennongjia ===")
    for k, c in enumerate(clusters):
        n_p = sum(1 for it in c["items"] if "piste:type" in it["way"].get("tags", {}))
        n_l = sum(1 for it in c["items"] if "aerialway" in it["way"].get("tags", {}))
        d = haversine_m(c["center"], (APPROX_LAT, APPROX_LON))
        names = sorted({it["way"].get("tags", {}).get("name", "") for it in c["items"]} - {""})
        print(f"[{k}] center=({c['center'][0]:.4f}, {c['center'][1]:.4f}) dist_to_approx={d:.0f}m "
              f"pistes={n_p} lifts={n_l} names={names[:12]}")
    print("=== landuse=winter_sports areas ===")
    for e in areas.get("elements", []):
        t = e.get("tags", {})
        c = e.get("center") or {"lat": e.get("lat"), "lon": e.get("lon")}
        print(f"  {e['type']}/{e['id']} name={t.get('name', '')!r} name:en={t.get('name:en', '')!r} "
              f"center=({c['lat']}, {c['lon']})")


def pick_cluster(clusters):
    if not clusters:
        raise SystemExit("No OSM pistes/lifts found around Shennongjia — need manual tracing.")
    best = min(clusters, key=lambda c: haversine_m(c["center"], (APPROX_LAT, APPROX_LON)))
    d = haversine_m(best["center"], (APPROX_LAT, APPROX_LON))
    if d > 3500:
        raise SystemExit(f"Nearest OSM cluster is {d:.0f}m from the expected location — check the --discover output.")
    return best


# ---------------------------------------------------------------------------
def build_vistas():
    import build_real_vistas_and_hq_atlas as V
    with open(os.path.join(DATA_DIR, "china_atlas.json"), encoding="utf-8") as f:
        atlas = json.load(f)
    only = [r for r in atlas["activeResorts"] if r["id"] == RID]
    with tempfile.TemporaryDirectory() as td:
        with open(os.path.join(td, "china_atlas.json"), "w", encoding="utf-8") as f:
            json.dump({"activeResorts": only}, f, ensure_ascii=False)
        V.DATA_DIR = td               # only read atlas from temp dir; RESORTS_DIR stays real
        V.build_resort_outer_vistas()


def register_in_atlas(summary):
    p = os.path.join(DATA_DIR, "china_atlas.json")
    with open(p, encoding="utf-8") as f:
        atlas = json.load(f)
    atlas["plannedResorts"] = [r for r in atlas["plannedResorts"] if r["id"] != PLANNED_ID]
    atlas["activeResorts"] = [r for r in atlas["activeResorts"] if r["id"] != RID]
    atlas["activeResorts"].append({
        "id": RID,
        "status": "lit",
        "province": "湖北省",
        "region": "华中高山带",
        "name": CFG["name"],
        "shortName": CFG["shortName"],
        "en": CFG["en"],
        "prefecture": CFG["prefecture"],
        "mountainRange": CFG["mountainRange"],
        "grade": CFG["grade"],
        "lat": CFG["lat"],
        "lon": CFG["lon"],
        "peakElevation": summary["peakElevation"],
        "baseElevation": summary["baseElevation"],
        "verticalDrop": summary["verticalDrop"],
        "totalTrails": summary["totalTrails"],
        "totalLifts": summary["totalLifts"],
        "typicalTempC": CFG["typicalTempC"],
        "typicalHumidityPct": CFG["typicalHumidityPct"],
        "snowQuality": CFG["snowQuality"],
        "sunsetAzimuthNote": CFG["sunsetAzimuthNote"],
        "dailyVisitorsTypical": CFG["dailyVisitorsTypical"],
        "liftCapacityHr": CFG["liftCapacityHr"],
        "tagline": CFG["tagline"],
        "highlights": CFG["highlights"],
        "dataDir": f"/data/resorts/{RID}",
    })
    if "nationalStats" in atlas:
        atlas["nationalStats"]["activeLitCount"] = len(atlas["activeResorts"])
    with open(p, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False)
    print(f"Registered {RID} in china_atlas.json ({len(atlas['activeResorts'])} lit resorts)")


def measured_summary():
    rdir = os.path.join(RESORTS_DIR, RID)
    with open(os.path.join(rdir, "resort_data.json"), encoding="utf-8") as f:
        rd = json.load(f)
    trails = rd["trails"]
    if trails:
        peak = max(t["startElevation"] for t in trails)
        base = min(t["endElevation"] for t in trails)
        rd["resort"]["peakElevation"] = int(round(peak))
        rd["resort"]["baseElevation"] = int(round(base))
        rd["resort"]["verticalDrop"] = int(round(peak - base))
    rd["resort"]["location"] = f"中国·湖北·{CFG['prefecture']}"
    with open(os.path.join(rdir, "resort_data.json"), "w", encoding="utf-8") as f:
        json.dump(rd, f, ensure_ascii=False)
    return rd["resort"]


def sanity_check():
    rdir = os.path.join(RESORTS_DIR, RID)
    with open(os.path.join(rdir, "terrain_meta.json"), encoding="utf-8") as f:
        meta = json.load(f)
    gs, ws = meta["gridSize"], meta["worldSize"]
    u16 = np.fromfile(os.path.join(rdir, "heightmap.bin"), dtype=np.uint16).reshape(gs, gs)
    elev = meta["minElev"] + u16.astype(np.float64) / 65535.0 * (meta["maxElev"] - meta["minElev"])

    def y_at(x, z):
        return XJ.sample_height(elev, x, z, ws) - meta["baseElev"]

    with open(os.path.join(rdir, "resort_data.json"), encoding="utf-8") as f:
        rd = json.load(f)
    problems = 0
    print("\n=== Sanity check ===")
    for t in rd["trails"]:
        pts = t["points"]
        climbs = sum(1 for a, b in zip(pts, pts[1:]) if b[1] - a[1] > 3.0)
        off = max(abs(p[1] - y_at(p[0], p[2])) for p in pts)
        flag = "OK " if climbs == 0 and off < 2.5 else "CHK"
        if flag == "CHK":
            problems += 1
        print(f"  {flag} trail {t['name'] or t['id']:<20} {t['difficulty']:<12} len={t['length']:>5}m "
              f"drop={t['verticalDrop']:>4}m avg={t['avgSlope']:>4}° max={t['maxSlope']:>4}° uphill_steps={climbs} max_off_dem={off:.1f}m")
    for l in rd["lifts"]:
        py = l.get("pylons") or []
        below = sum(1 for p in py if p[1] < y_at(p[0], p[2]) - 1.0)
        flag = "OK " if below == 0 else "CHK"
        if flag == "CHK":
            problems += 1
        print(f"  {flag} lift  {l['name'] or l['id']:<20} {l['type']:<12} len={l.get('length')}m "
              f"{l.get('baseElevation')}→{l.get('topElevation')}m pylons_below_dem={below}")
    print(f"=== {problems} item(s) to check ===")


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    osm, areas = fetch_osm()
    ways = [e for e in osm["elements"] if e["type"] == "way"]
    nodes = {e["id"]: (e["lat"], e["lon"]) for e in osm["elements"] if e["type"] == "node"}
    clusters = cluster_ways(ways, nodes)
    describe_clusters(clusters, areas)
    if "--discover" in sys.argv:
        return

    c = pick_cluster(clusters)
    la0, la1, lo0, lo1 = c["bbox"]
    pad = 0.004
    CFG["osmBox"] = (la0 - pad, la1 + pad, lo0 - pad, lo1 + pad)
    CFG["lat"] = round(c["center"][0], 5)
    CFG["lon"] = round(c["center"][1], 5)
    print(f"\nUsing cluster at ({CFG['lat']}, {CFG['lon']}), osmBox={tuple(round(v, 4) for v in CFG['osmBox'])}")

    XJ.compile_single_resort(CFG, ways, nodes)
    summary = measured_summary()
    register_in_atlas(summary)
    build_vistas()
    sanity_check()
    print("\nDone. Next: npm run dev  ->  open the 神农架国际 card and ski it.")


if __name__ == "__main__":
    main()
