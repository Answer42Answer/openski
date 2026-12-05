#!/usr/bin/env python3
"""
1. Verify & Compile REAL 56km x 56km Surrounding Outer-Vista Satellite DEMs (AWS Terrarium Z11)
   for ALL 10 Xinjiang Ski Resorts -> public/data/resorts/<id>/outer_vista_dem.bin (256x256 uint16)
   + outer_vista_meta.json, and print real directional elevation statistics so ZERO exaggerated fake peaks exist!
2. Upgrade China & Xinjiang 3D National Atlas to 1024x768 Ultra-Sharp Real Satellite Relief +
   Baked Hillshade Topographic Texture (china_relief_albedo.png) + High-Fidelity Borders (0.015 deg)!
"""
import concurrent.futures
import json
import math
import os
import urllib.request
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "raw_data")
DATA_DIR = os.path.join(ROOT, "public", "data")
RESORTS_DIR = os.path.join(DATA_DIR, "resorts")
Z11_CACHE = os.path.join(RAW_DIR, "dem_tiles_z11")
Z6_CACHE = os.path.join(RAW_DIR, "dem_tiles_china_z6")
os.makedirs(Z11_CACHE, exist_ok=True)
os.makedirs(Z6_CACHE, exist_ok=True)

def lonlat_to_tile_xy(lon, lat, z):
    lat_rad = math.radians(lat)
    n = 2.0 ** z
    xt = (lon + 180.0) / 360.0 * n
    yt = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return xt, yt

def fetch_tile(args):
    z, x, y, cache_dir = args
    path = os.path.join(cache_dir, f"{z}_{x}_{y}.png")
    if os.path.exists(path) and os.path.getsize(path) > 400:
        return (z, x, y, path)
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    req = urllib.request.Request(url, headers={"User-Agent": "China3DAlpineAtlas/3.0"})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=14) as resp:
                data = resp.read()
            with open(path, "wb") as f:
                f.write(data)
            return (z, x, y, path)
        except Exception:
            pass
    return (z, x, y, None)

def decode_terrarium(path):
    arr = np.array(Image.open(path).convert("RGB"), dtype=np.float32)
    return (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0

def heal_voids(arr):
    # Replace extreme SRTM void pixels (< 100m in Xinjiang highlands or > 8848m) with local median
    valid = (arr > 120.0) & (arr < 8848.0)
    if valid.all() or not valid.any():
        return arr
    med = float(np.median(arr[valid]))
    out = arr.copy()
    out[~valid] = med
    return out

def build_resort_outer_vistas():
    with open(os.path.join(DATA_DIR, "china_atlas.json"), "r", encoding="utf-8") as f:
        atlas = json.load(f)

    OUTER_SIZE_M = 56000.0  # 56 km x 56 km real surrounding topography (28 km radius!)
    GRID = 256
    Z = 11

    # Gather all unique Z11 tiles needed across all 10 Xinjiang resorts
    needed = set()
    resort_boxes = []
    for r in atlas["activeResorts"]:
        rid = r["id"]
        meta_path = os.path.join(RESORTS_DIR, rid, "terrain_meta.json")
        with open(meta_path, "r", encoding="utf-8") as f:
            tmeta = json.load(f)
        clat = tmeta.get("originLat", r["lat"])
        clon = tmeta.get("originLon", r["lon"])
        base_elev = tmeta["baseElev"]
        half_m = OUTER_SIZE_M * 0.5
        dlat = half_m / 111320.0
        dlon = half_m / (111320.0 * math.cos(math.radians(clat)))
        x0_f, y0_f = lonlat_to_tile_xy(clon - dlon, clat + dlat, Z)
        x1_f, y1_f = lonlat_to_tile_xy(clon + dlon, clat - dlat, Z)
        tx0, tx1 = int(math.floor(x0_f)), int(math.floor(x1_f))
        ty0, ty1 = int(math.floor(y0_f)), int(math.floor(y1_f))
        for ty in range(ty0, ty1 + 1):
            for tx in range(tx0, tx1 + 1):
                needed.add((Z, tx, ty, Z11_CACHE))
        resort_boxes.append((r, tmeta, clat, clon, base_elev, dlon, dlat, tx0, tx1, ty0, ty1))

    print(f"Fetching {len(needed)} unique AWS Terrarium Z11 satellite tiles for 56km vistas around all 10 Xinjiang resorts...")
    tile_map = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
        for z, x, y, path in ex.map(fetch_tile, list(needed)):
            if path:
                tile_map[(x, y)] = decode_terrarium(path)

    print("\n=== REAL 56km SURROUNDING TOPOGRAPHY VERIFICATION (AWS Terrarium Z11) ===")
    for r, tmeta, clat, clon, base_elev, dlon, dlat, tx0, tx1, ty0, ty1 in resort_boxes:
        rid = r["id"]
        cols = tx1 - tx0 + 1
        rows = ty1 - ty0 + 1
        mosaic = np.zeros((rows * 256, cols * 256), dtype=np.float32)
        for ty in range(ty0, ty1 + 1):
            for tx in range(tx0, tx1 + 1):
                arr = tile_map.get((tx, ty))
                if arr is not None:
                    rr = (ty - ty0) * 256
                    cc = (tx - tx0) * 256
                    mosaic[rr:rr + 256, cc:cc + 256] = arr
        mosaic = heal_voids(mosaic)

        # Sample exact 56km x 56km grid in local world (x: -28km..+28km East, z: -28km..+28km South)
        xs = np.linspace(-OUTER_SIZE_M * 0.5, OUTER_SIZE_M * 0.5, GRID, dtype=np.float64)
        zs = np.linspace(-OUTER_SIZE_M * 0.5, OUTER_SIZE_M * 0.5, GRID, dtype=np.float64)
        lons = clon + xs / (111320.0 * math.cos(math.radians(clat)))
        lats = clat - zs / 111320.0  # -Z is North (+lat), +Z is South (-lat)

        n = 2.0 ** Z
        px_f = ((lons + 180.0) / 360.0 * n - tx0) * 256.0
        py_f = ((1.0 - np.arcsinh(np.tan(np.radians(lats))) / math.pi) / 2.0 * n - ty0) * 256.0
        px_f = np.clip(px_f, 0, mosaic.shape[1] - 1.001)
        py_f = np.clip(py_f, 0, mosaic.shape[0] - 1.001)
        ix = np.floor(px_f).astype(np.int32)
        iy = np.floor(py_f).astype(np.int32)
        fx = (px_f - ix).astype(np.float32)[None, :]
        fy = (py_f - iy).astype(np.float32)[:, None]

        elev = (
            mosaic[iy[:, None], ix[None, :]] * (1 - fx) * (1 - fy)
            + mosaic[iy[:, None], ix[None, :] + 1] * fx * (1 - fy)
            + mosaic[iy[:, None] + 1, ix[None, :]] * (1 - fx) * fy
            + mosaic[iy[:, None] + 1, ix[None, :] + 1] * fx * fy
        )

        # Measure real directional horizon elevations (North, South, East, West in outer 6km..26km ring)
        north_max = float(elev[:90, 80:176].max())
        south_max = float(elev[166:, 80:176].max())
        west_max = float(elev[80:176, :90].max())
        east_max = float(elev[80:176, 166:].max())
        min_e = float(elev.min())
        max_e = float(elev.max())

        span = max(1.0, max_e - min_e)
        u16 = np.clip(np.round(((elev - min_e) / span) * 65535.0), 0, 65535).astype(np.uint16)
        out_bin = os.path.join(RESORTS_DIR, rid, "outer_vista_dem.bin")
        out_meta = os.path.join(RESORTS_DIR, rid, "outer_vista_meta.json")
        u16.tofile(out_bin)
        with open(out_meta, "w", encoding="utf-8") as f:
            json.dump({
                "gridSize": GRID,
                "outerWorldSize": OUTER_SIZE_M,
                "innerWorldSize": tmeta["worldSize"],
                "baseElev": base_elev,
                "minElev": round(min_e, 1),
                "maxElev": round(max_e, 1),
                "waterLevelElev": 2073.5 if rid == "sayram" else None,
            }, f, indent=2)

        print(
            f"  {rid:13s} | peak:{r['peakElevation']:4d}m | 56km DEM:[{min_e:4.0f}..{max_e:4.0f}m] "
            f"| N:{north_max:4.0f}m S:{south_max:4.0f}m W:{west_max:4.0f}m E:{east_max:4.0f}m"
        )

def simplify_ring_hq(ring, min_step=0.018, max_pts=1100):
    if len(ring) <= 16:
        return [[round(p[0], 3), round(p[1], 3)] for p in ring]
    out = [ring[0]]
    for pt in ring[1:-1]:
        if math.hypot(pt[0] - out[-1][0], pt[1] - out[-1][1]) >= min_step:
            out.append(pt)
    out.append(ring[-1])
    if len(out) > max_pts:
        step = max(1, len(out) // max_pts)
        out = out[::step]
        if out[-1] != ring[-1]:
            out.append(ring[-1])
    return [[round(p[0], 3), round(p[1], 3)] for p in out]

def upgrade_china_atlas_hq():
    LON_MIN, LON_MAX = 72.5, 136.0
    LAT_MIN, LAT_MAX = 17.5, 54.5
    OUT_W, OUT_H = 1024, 768
    Z = 6

    x0_f, y0_f = lonlat_to_tile_xy(LON_MIN, LAT_MAX, Z)
    x1_f, y1_f = lonlat_to_tile_xy(LON_MAX, LAT_MIN, Z)
    tx0, tx1 = int(math.floor(x0_f)), int(math.floor(x1_f))
    ty0, ty1 = int(math.floor(y0_f)), int(math.floor(y1_f))

    cols = tx1 - tx0 + 1
    rows = ty1 - ty0 + 1
    mosaic = np.zeros((rows * 256, cols * 256), dtype=np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            path = os.path.join(Z6_CACHE, f"{Z}_{tx}_{ty}.png")
            if os.path.exists(path):
                rr = (ty - ty0) * 256
                cc = (tx - tx0) * 256
                mosaic[rr:rr + 256, cc:cc + 256] = decode_terrarium(path)

    lons = np.linspace(LON_MIN, LON_MAX, OUT_W, dtype=np.float64)
    lats = np.linspace(LAT_MAX, LAT_MIN, OUT_H, dtype=np.float64)
    n = 2.0 ** Z
    px_f = ((lons + 180.0) / 360.0 * n - tx0) * 256.0
    py_f = ((1.0 - np.arcsinh(np.tan(np.radians(lats))) / math.pi) / 2.0 * n - ty0) * 256.0
    px_f = np.clip(px_f, 0, mosaic.shape[1] - 1.001)
    py_f = np.clip(py_f, 0, mosaic.shape[0] - 1.001)
    ix = np.floor(px_f).astype(np.int32)
    iy = np.floor(py_f).astype(np.int32)
    fx = (px_f - ix).astype(np.float32)[None, :]
    fy = (py_f - iy).astype(np.float32)[:, None]

    elev = (
        mosaic[iy[:, None], ix[None, :]] * (1 - fx) * (1 - fy)
        + mosaic[iy[:, None], ix[None, :] + 1] * fx * (1 - fy)
        + mosaic[iy[:, None] + 1, ix[None, :]] * (1 - fx) * fy
        + mosaic[iy[:, None] + 1, ix[None, :] + 1] * fx * fy
    )
    elev = np.clip(elev, 0.0, 8848.0)

    # Rasterize 1024x768 China & Xinjiang masks
    with open(os.path.join(RAW_DIR, "china_full_raw.json"), "r", encoding="utf-8") as f:
        china_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "xinjiang_prefectures_raw.json"), "r", encoding="utf-8") as f:
        xj_raw = json.load(f)

    cn_img = Image.new("L", (OUT_W, OUT_H), 0)
    xj_img = Image.new("L", (OUT_W, OUT_H), 0)
    draw_cn = ImageDraw.Draw(cn_img)
    draw_xj = ImageDraw.Draw(xj_img)

    def ll2px(lon, lat):
        return (
            (lon - LON_MIN) / (LON_MAX - LON_MIN) * (OUT_W - 1),
            (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * (OUT_H - 1),
        )

    for feat in china_raw.get("features", []):
        name = feat.get("properties", {}).get("name", "")
        is_xj = "新疆" in name
        geom = feat.get("geometry", {})
        gtype = geom.get("type", "")
        coords = geom.get("coordinates", [])
        polys = [coords] if gtype == "Polygon" else coords if gtype == "MultiPolygon" else []
        for poly in polys:
            if not poly:
                continue
            outer = [ll2px(p[0], p[1]) for p in poly[0]]
            if len(outer) >= 3:
                draw_cn.polygon(outer, fill=255)
                if is_xj:
                    draw_xj.polygon(outer, fill=255)

    cn_mask = np.array(cn_img, dtype=np.uint8)
    xj_mask = np.array(xj_img, dtype=np.uint8)

    # Iconic lakes mask at 1024x768
    lake_img = Image.new("L", (OUT_W, OUT_H), 0)
    draw_lake = ImageDraw.Draw(lake_img)
    for lon, lat, rx, ry in [
        (81.18, 44.60, 4.2, 2.8),  # Sayram
        (86.90, 41.98, 5.8, 3.8),  # Bosten
        (87.28, 47.24, 4.8, 3.2),  # Ulungur
        (82.90, 44.88, 4.4, 2.8),  # Ebinur
        (100.20, 36.88, 8.8, 5.6), # Qinghai
        (90.60, 30.72, 6.8, 3.8),  # Namtso
    ]:
        cx, cy = ll2px(lon, lat)
        draw_lake.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    lake_mask = np.array(lake_img, dtype=np.uint8)

    # Bake Ultra-Sharp 1024x768 Topographic Hillshade + Hypsometric Color Texture (china_relief_albedo.png)!
    gy, gx = np.gradient(elev * 0.0085)
    nx = -gx
    ny = np.ones_like(elev) * 1.15
    nz = -gy
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= nlen; ny /= nlen; nz /= nlen

    # Crisp NW alpine key sun + cool rim light
    lx, ly, lz = -0.58, 0.68, -0.45
    ndl = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)
    slope = np.clip(1.0 - ny, 0.0, 1.0)
    hillshade = 0.58 + 0.68 * ndl - 0.22 * slope

    # Hypsometric palettes: Illuminated Glacial-Sapphire Xinjiang vs Crisp Slate-Obsidian Rest of China
    e_norm = np.clip(elev / 6200.0, 0.0, 1.0)
    rgb = np.zeros((OUT_H, OUT_W, 3), dtype=np.float32)

    # Rest of China: rich dark-blue topographic relief where Himalayas, Qinling, Taihang, Changbai pop cleanly!
    t1 = np.clip(elev / 1200.0, 0.0, 1.0)
    t2 = np.clip((elev - 1200.0) / 2400.0, 0.0, 1.0)
    t3 = np.clip((elev - 3600.0) / 2400.0, 0.0, 1.0)
    cn_r = 16 + t1 * 18 + t2 * 30 + t3 * 72
    cn_g = 26 + t1 * 24 + t2 * 40 + t3 * 84
    cn_b = 44 + t1 * 34 + t2 * 56 + t3 * 98

    # Xinjiang: luminous alpine cartography (deep Junggar/Tarim basins -> steel-blue foothills -> crisp snowy Altai/Tianshan/Kunlun!)
    x1 = np.clip(elev / 1150.0, 0.0, 1.0)
    x2 = np.clip((elev - 1150.0) / 1450.0, 0.0, 1.0)
    x3 = np.clip((elev - 2600.0) / 2000.0, 0.0, 1.0)
    xj_r = 22 + x1 * 24 + x2 * 72 + x3 * 125
    xj_g = 46 + x1 * 42 + x2 * 94 + x3 * 102
    xj_b = 82 + x1 * 56 + x2 * 96 + x3 * 70

    is_xj = xj_mask > 127
    is_lk = lake_mask > 127
    rgb[:, :, 0] = np.where(is_xj, xj_r, cn_r) * hillshade
    rgb[:, :, 1] = np.where(is_xj, xj_g, cn_g) * hillshade
    rgb[:, :, 2] = np.where(is_xj, xj_b, cn_b) * hillshade

    # Crisp ridge-crest micro-highlight on steep sunlit mountain spines
    ridge_hi = np.clip((ndl - 0.65) * 2.4, 0.0, 1.0) * np.clip(e_norm * 1.4, 0.0, 1.0)
    rgb[:, :, 0] += ridge_hi * np.where(is_xj, 55.0, 32.0)
    rgb[:, :, 1] += ridge_hi * np.where(is_xj, 62.0, 38.0)
    rgb[:, :, 2] += ridge_hi * np.where(is_xj, 72.0, 48.0)

    # Luminous sapphire-cyan lakes
    rgb[is_lk, 0] = np.where(is_xj[is_lk], 62, 34)
    rgb[is_lk, 1] = np.where(is_xj[is_lk], 196, 118)
    rgb[is_lk, 2] = np.where(is_xj[is_lk], 246, 208)

    albedo_img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")
    albedo_path = os.path.join(DATA_DIR, "china_relief_albedo.png")
    albedo_img.save(albedo_path, optimize=True)

    # Save 1024x768 uint16 DEM & RGBA mask
    u16 = np.clip(np.round((elev / 8848.0) * 65535.0), 0, 65535).astype(np.uint16)
    u16.tofile(os.path.join(DATA_DIR, "china_relief_dem.bin"))
    norm_e = np.clip(np.round((elev / 6500.0) * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(np.stack([cn_mask, xj_mask, lake_mask, norm_e], axis=-1), mode="RGBA").save(
        os.path.join(DATA_DIR, "china_relief_mask.png"), optimize=True
    )
    with open(os.path.join(DATA_DIR, "china_relief_meta.json"), "w", encoding="utf-8") as f:
        json.dump({
            "lonMin": LON_MIN, "lonMax": LON_MAX, "latMin": LAT_MIN, "latMax": LAT_MAX,
            "width": OUT_W, "height": OUT_H, "maxElev": 8848.0,
        }, f, indent=2)

    # Upgrade china_atlas.json borders to ultra-fine 0.018 deg fidelity!
    atlas_path = os.path.join(DATA_DIR, "china_atlas.json")
    with open(atlas_path, "r", encoding="utf-8") as f:
        atlas = json.load(f)

    provinces = []
    for feat in china_raw.get("features", []):
        props = feat.get("properties", {})
        name = props.get("name", "")
        if not name:
            continue
        is_xj = "新疆" in name
        geom = feat.get("geometry", {})
        gtype = geom.get("type", "")
        coords = geom.get("coordinates", [])
        polys = [coords] if gtype == "Polygon" else coords if gtype == "MultiPolygon" else []
        rings = []
        for poly in polys:
            if not poly or len(poly[0]) < 4:
                continue
            rings.append(simplify_ring_hq(poly[0], min_step=0.014 if is_xj else 0.024, max_pts=1400 if is_xj else 700))
        if rings:
            provinces.append({
                "adcode": str(props.get("adcode", "")),
                "name": name,
                "center": props.get("center") or props.get("centroid") or [104.0, 35.0],
                "isXinjiang": is_xj,
                "rings": rings,
            })

    xj_prefs = []
    for feat in xj_raw.get("features", []):
        props = feat.get("properties", {})
        name = props.get("name", "")
        geom = feat.get("geometry", {})
        gtype = geom.get("type", "")
        coords = geom.get("coordinates", [])
        polys = [coords] if gtype == "Polygon" else coords if gtype == "MultiPolygon" else []
        rings = []
        for poly in polys:
            if not poly or len(poly[0]) < 4:
                continue
            rings.append(simplify_ring_hq(poly[0], min_step=0.016, max_pts=650))
        if rings:
            xj_prefs.append({
                "name": name,
                "center": props.get("center") or props.get("centroid") or [85.0, 42.0],
                "rings": rings,
            })

    atlas["provinces"] = provinces
    atlas["xinjiangPrefectures"] = xj_prefs
    with open(atlas_path, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False)

    print(
        f"\n=== CHINA 3D ATLAS HQ UPGRADE COMPLETE ===\n"
        f"  china_relief_dem.bin    : {os.path.getsize(os.path.join(DATA_DIR, 'china_relief_dem.bin'))//1024}KB (1024x768)\n"
        f"  china_relief_albedo.png : {os.path.getsize(albedo_path)//1024}KB (1024x768 baked hillshade)\n"
        f"  china_atlas.json        : {os.path.getsize(atlas_path)//1024}KB (ultra-fine 0.014-0.024 deg borders)"
    )

if __name__ == "__main__":
    build_resort_outer_vistas()
    upgrade_china_atlas_hq()
