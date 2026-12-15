#!/usr/bin/env python3
"""
Stage A: Resumable parallel fetcher for 95 Chinese outdoor ski resorts:
  1. Open-Meteo ERA5-Seamless DJF winter climate (2023-2026)
  2. AWS Terrain Tiles (Terrarium Z14 & Z11 DEMs, reusing local caches)
  3. Live OpenStreetMap Overpass full-environment data (pistes, aerialways,
     buildings, roads, rivers, lakes, forests, and named POIs)
"""
import io, json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "raw_data/china100"
MANIFEST = json.loads((BASE / "manifest.json").read_text(encoding="utf-8"))
TILES_DIR = BASE / "tiles"
OSM_DIR = BASE / "osm"
CLIMATE_DIR = BASE / "climate"
TILES_DIR.mkdir(parents=True, exist_ok=True)
OSM_DIR.mkdir(parents=True, exist_ok=True)
CLIMATE_DIR.mkdir(parents=True, exist_ok=True)

# Existing tile caches we can reuse directly without re-downloading!
EXISTING_TILE_DIRS = [
    TILES_DIR,
    ROOT / "raw_data/dem_tiles_z14",
    ROOT / "raw_data/dem_tiles_z11",
    ROOT / "raw_data/northeast",
]

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "OpenSki-China100/1.0 (+https://github.com/Answer42Answer/openski)"})


def tile_exists(z, i, j):
    name = f"{z}_{i}_{j}.png"
    for d in EXISTING_TILE_DIRS:
        p = d / name
        if p.exists() and p.stat().st_size > 100:
            return p
    return None


def axis_xy(lon, lat, z, size_m):
    d = np.array([-size_m / 2, size_m / 2]) / 111320.0
    xs = (lon + 180.0 + d / math.cos(math.radians(lat))) / 360.0 * (2 ** z) * 256.0
    ys = (1.0 - np.arcsinh(np.tan(np.deg2rad(lat - d))) / np.pi) * (2 ** (z - 1)) * 256.0
    return xs, ys


def required_tiles(m, z):
    size_m = m["worldSize"] if z == 14 else 56000
    x, y = axis_xy(m["lon"], m["lat"], z, size_m)
    return [
        (z, i, j)
        for i in range(int((x[0] - 2) // 256), int((x[1] + 2) // 256) + 1)
        for j in range(int((y[0] - 2) // 256), int((y[1] + 2) // 256) + 1)
    ]


def download_tile(t):
    z, i, j = t
    if tile_exists(z, i, j):
        return "cached"
    dst = TILES_DIR / f"{z}_{i}_{j}.png"
    for attempt in range(4):
        try:
            host = [
                "https://s3.amazonaws.com/elevation-tiles-prod",
                "https://elevation-tiles-prod.s3.amazonaws.com",
            ][attempt % 2]
            r = SESSION.get(f"{host}/terrarium/{z}/{i}/{j}.png", timeout=25)
            r.raise_for_status()
            im = Image.open(io.BytesIO(r.content))
            if im.size != (256, 256):
                raise ValueError(f"bad tile size {im.size}")
            dst.write_bytes(r.content)
            return "ok"
        except Exception as e:
            if attempt == 3:
                return f"ERR:{t}:{e}"
            time.sleep(0.8 * (attempt + 1))


def fetch_climate():
    url = "https://archive-api.open-meteo.com/v1/archive"
    batch_size = 25
    for year in (2023, 2024, 2025):
        out_path = CLIMATE_DIR / f"winter-seamless-{year}.json"
        existing = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
        missing = [m for m in MANIFEST if m["id"] not in existing]
        if not missing:
            print(f"[climate] {year} already cached ({len(existing)} sites)", flush=True)
            continue
        for b0 in range(0, len(missing), batch_size):
            batch = missing[b0 : b0 + batch_size]
            for attempt in range(4):
                try:
                    r = SESSION.get(
                        url,
                        params={
                            "latitude": ",".join(str(m["lat"]) for m in batch),
                            "longitude": ",".join(str(m["lon"]) for m in batch),
                            "start_date": f"{year}-12-01",
                            "end_date": f"{year+1}-02-28",
                            "timezone": "Asia/Shanghai",
                            "models": "era5_seamless",
                            "daily": "temperature_2m_mean,relative_humidity_2m_mean,wind_speed_10m_mean,apparent_temperature_mean,surface_pressure_mean,wind_direction_10m_dominant",
                        },
                        timeout=60,
                    )
                    r.raise_for_status()
                    data = r.json()
                    recs = data if isinstance(data, list) else [data]
                    for m, rec in zip(batch, recs):
                        existing[m["id"]] = rec["daily"]
                    out_path.write_text(json.dumps(existing), encoding="utf-8")
                    print(f"[climate] {year} batch {b0}..{b0+len(batch)} ok ({len(existing)}/{len(MANIFEST)})", flush=True)
                    break
                except Exception as e:
                    print(f"[climate] {year} batch {b0} retry {attempt+1}: {e}", flush=True)
                    time.sleep(2.0 * (attempt + 1))
            time.sleep(0.6)


def fetch_all_tiles():
    all_tiles = sorted({t for m in MANIFEST for z in (14, 11) for t in required_tiles(m, z)})
    todo = [t for t in all_tiles if not tile_exists(*t)]
    print(f"[dem] total unique tiles={len(all_tiles)}, already cached={len(all_tiles)-len(todo)}, downloading={len(todo)}", flush=True)
    if not todo:
        return
    ok, err = 0, 0
    with ThreadPoolExecutor(max_workers=14) as ex:
        for i, res in enumerate(ex.map(download_tile, todo), 1):
            if res in ("ok", "cached"):
                ok += 1
            else:
                err += 1
                print(f"  [dem] {res}", flush=True)
            if i % 100 == 0 or i == len(todo):
                print(f"[dem] progress {i}/{len(todo)} (ok={ok}, err={err})", flush=True)


OVERPASS_URLS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]


def fetch_one_osm(m):
    rid = m["id"]
    out_p = OSM_DIR / f"{rid}.json"
    if out_p.exists() and out_p.stat().st_size > 200:
        return rid, "cached"
    lat, lon = m["lat"], m["lon"]
    half_m = m["worldSize"] * 0.50
    dy = half_m / 111320.0
    dx = half_m / (111320.0 * math.cos(math.radians(lat)))
    bbox = f"{lat-dy:.5f},{lon-dx:.5f},{lat+dy:.5f},{lon+dx:.5f}"
    q = (
        f"[out:json][timeout:35][bbox:{bbox}];("
        'way["piste:type"];'
        'way["aerialway"];'
        'node["aerialway"];'
        'way["building"];'
        'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)$"];'
        'way["waterway"~"^(river|stream)$"];'
        'way["natural"="water"];'
        'node["natural"="peak"]["name"];'
        'node["tourism"~"^(hotel|viewpoint)$"]["name"];'
        'node["place"~"^(town|village|hamlet)$"]["name"];'
        ");out geom;"
    )
    for attempt in range(4):
        ep = OVERPASS_URLS[attempt % len(OVERPASS_URLS)]
        try:
            r = SESSION.post(ep, data={"data": q}, timeout=60)
            r.raise_for_status()
            if not r.content.strip().startswith(b"{"):
                raise ValueError(f"non-json response ({len(r.content)}B)")
            data = r.json()
            if "elements" not in data:
                raise ValueError(str(data)[:120])
            out_p.write_bytes(r.content)
            return rid, f"ok({len(data['elements'])}el,{len(r.content)//1024}KB)"
        except Exception as e:
            if attempt == 3:
                return rid, f"ERR:{str(e)[:90]}"
            time.sleep(2.5 * (attempt + 1))


def fetch_all_osm():
    todo = [m for m in MANIFEST if not ((OSM_DIR / f"{m['id']}.json").exists() and (OSM_DIR / f"{m['id']}.json").stat().st_size > 200)]
    print(f"[osm] total={len(MANIFEST)}, cached={len(MANIFEST)-len(todo)}, fetching={len(todo)}", flush=True)
    if not todo:
        return
    ok, err = 0, 0
    for i, m in enumerate(todo, 1):
        rid, status = fetch_one_osm(m)
        if status.startswith("ok") or status == "cached":
            ok += 1
        else:
            err += 1
        print(f"[osm] {i}/{len(todo)} {rid:<22} -> {status} (ok={ok}, err={err})", flush=True)
        time.sleep(1.1)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["climate", "dem", "osm"]
    if "climate" in steps:
        fetch_climate()
    if "dem" in steps:
        fetch_all_tiles()
    if "osm" in steps:
        fetch_all_osm()
    print("=== STAGE A COMPLETE ===", flush=True)
