#!/usr/bin/env python3
"""
Build High-Resolution Real Satellite 3D Topographic Relief for China & Xinjiang
- Fetches real AWS S3 Terrarium Elevation Tiles (Zoom 6 across all of China 72.5E..136E, 17.5N..54.5N)
- Rasterizes exact China national & Xinjiang provincial polygon masks from raw_data/china_full_raw.json
- Exports:
  1. public/data/china_relief_dem.bin   (512x384 uint16 real elevation 0..8848m)
  2. public/data/china_relief_mask.png  (512x384 RGBA: R=ChinaMask, G=XinjiangMask, B=AlpineLakes/Basin, A=NormElev)
  3. public/data/china_relief_meta.json (bounds + projection metadata)
- Upgrades public/data/china_atlas.json with higher-fidelity province & Xinjiang prefecture borders!
"""
import concurrent.futures
import io
import json
import math
import os
import urllib.request
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "raw_data")
OUT_DIR = os.path.join(ROOT, "public", "data")
TILE_CACHE = os.path.join(RAW_DIR, "dem_tiles_china_z6")
os.makedirs(TILE_CACHE, exist_ok=True)

LON_MIN, LON_MAX = 72.5, 136.0
LAT_MIN, LAT_MAX = 17.5, 54.5
OUT_W, OUT_H = 512, 384
ZOOM = 6

def lonlat_to_tile_xy(lon, lat, z):
    lat_rad = math.radians(lat)
    n = 2.0 ** z
    xt = (lon + 180.0) / 360.0 * n
    yt = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return xt, yt

def fetch_tile(args):
    z, x, y = args
    path = os.path.join(TILE_CACHE, f"{z}_{x}_{y}.png")
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return (x, y, path)
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    req = urllib.request.Request(url, headers={"User-Agent": "China3DAlpineAtlas/2.0"})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = resp.read()
            with open(path, "wb") as f:
                f.write(data)
            return (x, y, path)
        except Exception:
            pass
    return (x, y, None)

def decode_terrarium(path):
    arr = np.array(Image.open(path).convert("RGB"), dtype=np.float32)
    return (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0

def simplify_ring(ring, min_step=0.045, max_pts=420):
    if len(ring) <= 12:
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

def main():
    x0_f, y0_f = lonlat_to_tile_xy(LON_MIN, LAT_MAX, ZOOM)
    x1_f, y1_f = lonlat_to_tile_xy(LON_MAX, LAT_MIN, ZOOM)
    tx0, tx1 = int(math.floor(x0_f)), int(math.floor(x1_f))
    ty0, ty1 = int(math.floor(y0_f)), int(math.floor(y1_f))

    tile_coords = [(ZOOM, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    print(f"Fetching {len(tile_coords)} real AWS Terrarium Z{ZOOM} satellite DEM tiles for China...")

    tile_imgs = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        for x, y, path in ex.map(fetch_tile, tile_coords):
            if path:
                tile_imgs[(x, y)] = decode_terrarium(path)

    cols = tx1 - tx0 + 1
    rows = ty1 - ty0 + 1
    mosaic = np.zeros((rows * 256, cols * 256), dtype=np.float32)
    for (x, y), arr in tile_imgs.items():
        r = (y - ty0) * 256
        c = (x - tx0) * 256
        mosaic[r:r + 256, c:c + 256] = arr

    print(f"Mosaic built: {mosaic.shape}, raw elev range [{mosaic.min():.0f}m .. {mosaic.max():.0f}m]")

    # Sample mosaic at exact (LON_MIN..LON_MAX, LAT_MAX..LAT_MIN) grid using bilinear Mercator projection
    lons = np.linspace(LON_MIN, LON_MAX, OUT_W, dtype=np.float64)
    lats = np.linspace(LAT_MAX, LAT_MIN, OUT_H, dtype=np.float64)
    n = 2.0 ** ZOOM
    px_f = ((lons + 180.0) / 360.0 * n - tx0) * 256.0
    lat_rads = np.radians(lats)
    py_f = ((1.0 - np.arcsinh(np.tan(lat_rads)) / math.pi) / 2.0 * n - ty0) * 256.0

    px_f = np.clip(px_f, 0, mosaic.shape[1] - 1.001)
    py_f = np.clip(py_f, 0, mosaic.shape[0] - 1.001)
    ix = np.floor(px_f).astype(np.int32)
    iy = np.floor(py_f).astype(np.int32)
    fx = (px_f - ix).astype(np.float32)[None, :]
    fy = (py_f - iy).astype(np.float32)[:, None]

    h00 = mosaic[iy[:, None], ix[None, :]]
    h10 = mosaic[iy[:, None], ix[None, :] + 1]
    h01 = mosaic[iy[:, None] + 1, ix[None, :]]
    h11 = mosaic[iy[:, None] + 1, ix[None, :] + 1]
    elev = (
        h00 * (1.0 - fx) * (1.0 - fy)
        + h10 * fx * (1.0 - fy)
        + h01 * (1.0 - fx) * fy
        + h11 * fx * fy
    )
    elev = np.clip(elev, 0.0, 8848.0)

    # Rasterize China & Xinjiang masks from real GeoJSON
    with open(os.path.join(RAW_DIR, "china_full_raw.json"), "r", encoding="utf-8") as f:
        china_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "xinjiang_prefectures_raw.json"), "r", encoding="utf-8") as f:
        xj_raw = json.load(f)

    china_mask_img = Image.new("L", (OUT_W, OUT_H), 0)
    xj_mask_img = Image.new("L", (OUT_W, OUT_H), 0)
    draw_cn = ImageDraw.Draw(china_mask_img)
    draw_xj = ImageDraw.Draw(xj_mask_img)

    def lonlat_to_px(lon, lat):
        u = (lon - LON_MIN) / (LON_MAX - LON_MIN) * (OUT_W - 1)
        v = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * (OUT_H - 1)
        return (u, v)

    for feat in china_raw.get("features", []):
        props = feat.get("properties", {})
        name = props.get("name", "")
        is_xj = "新疆" in name
        geom = feat.get("geometry", {})
        gtype = geom.get("type", "")
        coords = geom.get("coordinates", [])
        polys = [coords] if gtype == "Polygon" else coords if gtype == "MultiPolygon" else []
        for poly in polys:
            if not poly:
                continue
            outer = [lonlat_to_px(p[0], p[1]) for p in poly[0]]
            if len(outer) >= 3:
                draw_cn.polygon(outer, fill=255)
                if is_xj:
                    draw_xj.polygon(outer, fill=255)

    cn_mask = np.array(china_mask_img, dtype=np.uint8)
    xj_mask = np.array(xj_mask_img, dtype=np.uint8)

    # Paint major iconic alpine lakes (Sayram, Bosten, Ulungur, Ebinur, Qinghai, Namtso) in B channel for sapphire glacier-lake sheen!
    lake_img = Image.new("L", (OUT_W, OUT_H), 0)
    draw_lake = ImageDraw.Draw(lake_img)
    iconic_lakes = [
        (81.18, 44.60, 2.2, 1.5),  # Sayram Lake (赛里木湖)
        (86.90, 41.98, 3.0, 2.0),  # Bosten Lake (博斯腾湖)
        (87.28, 47.24, 2.6, 1.8),  # Ulungur Lake (乌伦古湖)
        (82.90, 44.88, 2.4, 1.6),  # Ebinur Lake (艾比湖)
        (100.20, 36.88, 4.5, 2.8), # Qinghai Lake (青海湖)
        (90.60, 30.72, 3.6, 2.0),  # Namtso (纳木错)
    ]
    for lon, lat, rx, ry in iconic_lakes:
        cx, cy = lonlat_to_px(lon, lat)
        draw_lake.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    lake_mask = np.array(lake_img, dtype=np.uint8)

    # Save binary uint16 DEM (0..8848m -> 0..65535)
    max_elev = 8848.0
    u16 = np.clip(np.round((elev / max_elev) * 65535.0), 0, 65535).astype(np.uint16)
    dem_path = os.path.join(OUT_DIR, "china_relief_dem.bin")
    u16.tofile(dem_path)

    # Save RGBA mask + normalized elevation (A channel)
    norm_elev = np.clip(np.round((elev / 6500.0) * 255.0), 0, 255).astype(np.uint8)
    rgba = np.stack([cn_mask, xj_mask, lake_mask, norm_elev], axis=-1)
    mask_path = os.path.join(OUT_DIR, "china_relief_mask.png")
    Image.fromarray(rgba, mode="RGBA").save(mask_path)

    meta = {
        "lonMin": LON_MIN,
        "lonMax": LON_MAX,
        "latMin": LAT_MIN,
        "latMax": LAT_MAX,
        "width": OUT_W,
        "height": OUT_H,
        "maxElev": max_elev,
    }
    meta_path = os.path.join(OUT_DIR, "china_relief_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    # Upgrade china_atlas.json with higher-resolution province & Xinjiang prefecture borders!
    atlas_path = os.path.join(OUT_DIR, "china_atlas.json")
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
            if not poly:
                continue
            outer = poly[0]
            if len(outer) < 4:
                continue
            # Extra-high precision for Xinjiang (0.03 deg), high precision for all other provinces (0.055 deg)
            rings.append(simplify_ring(outer, min_step=0.03 if is_xj else 0.055, max_pts=680 if is_xj else 320))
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
            rings.append(simplify_ring(poly[0], min_step=0.035, max_pts=300))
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
        f"DONE! Saved {dem_path} ({os.path.getsize(dem_path)//1024}KB), "
        f"{mask_path} ({os.path.getsize(mask_path)//1024}KB), "
        f"upgraded china_atlas.json ({os.path.getsize(atlas_path)//1024}KB: {len(provinces)} provinces, {len(xj_prefs)} XJ prefectures)"
    )

if __name__ == "__main__":
    main()
