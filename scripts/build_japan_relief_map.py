#!/usr/bin/env python3
"""
Build ULTRA-HD real-data 3D Japan Winter Satellite Relief Map assets for OpenSki:
  - public/data/japan_relief_meta.json
  - public/data/japan_relief_dem_512.bin    (1024x896 uint16 AWS Terrarium Z8 real elevation DEM -> 4x sharper!)
  - public/data/japan_relief_albedo.webp    (2560x2240 Esri World Imagery Z8 + NASA MODIS Jan 2024 winter snow -> 16x sharper!)
  - public/data/japan_relief_mask_2k.png    (2048x1792 supersampled Natural Earth 10m Japan archipelago cutout mask)
  - public/data/japan_outer_border.json     (Natural Earth 10m coastline skirt segments + 47 Japanese prefecture borders!)
"""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_data/japan/relief_tiles_hd"
NE10_DIR = ROOT / "raw_data/earth"
RAW_DIR.mkdir(parents=True, exist_ok=True)
NE10_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR = ROOT / "public/data"

LON_MIN, LON_MAX = 128.0, 146.5
LAT_MIN, LAT_MAX = 30.0, 46.0
DEM_W, DEM_H = 1024, 896
ALB_W, ALB_H = 2560, 2240
MASK_W, MASK_H = 2048, 1792

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "OpenSki-JapanReliefHD/2.0"})


def lonlat_to_merc_px(lon, lat, z):
    n = 2 ** z * 256.0
    x = (lon + 180.0) / 360.0 * n
    y = (1.0 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) * 0.5 * n
    return x, y


def download_tile(kind: str, z: int, x: int, y: int) -> Path:
    ext = "png" if kind == "dem" else "jpg"
    p = RAW_DIR / f"{kind}_{z}_{x}_{y}.{ext}"
    if p.exists() and p.stat().st_size > 200:
        return p
    if kind == "dem":
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    else:
        url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
    for attempt in range(3):
        try:
            r = SESSION.get(url, timeout=30)
            r.raise_for_status()
            p.write_bytes(r.content)
            return p
        except Exception:
            if attempt == 2:
                raise
    return p


def download_ne10(filename: str, url: str) -> Path:
    p = NE10_DIR / filename
    if p.exists() and p.stat().st_size > 50_000:
        print(f"  [cache] {filename} ({p.stat().st_size:,}B)")
        return p
    print(f"  [fetch] {filename} <- {url}")
    r = SESSION.get(url, timeout=90)
    r.raise_for_status()
    p.write_bytes(r.content)
    print(f"  [saved] {filename} ({p.stat().st_size:,}B)")
    return p


def sample_mercator_mosaic(kind: str, z: int, out_w: int, out_h: int):
    x0, y1 = lonlat_to_merc_px(LON_MIN, LAT_MAX, z)
    x1, y0 = lonlat_to_merc_px(LON_MAX, LAT_MIN, z)
    tx0, tx1 = int(x0 // 256), int(x1 // 256)
    ty0, ty1 = int(y1 // 256), int(y0 // 256)
    tasks = [(kind, z, tx, ty) for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    print(f"  [{kind}] Z{z}: {len(tasks)} tiles ({tx1-tx0+1}x{ty1-ty0+1})...", flush=True)
    with ThreadPoolExecutor(max_workers=14) as ex:
        paths = list(ex.map(lambda t: download_tile(*t), tasks))
    gw = (tx1 - tx0 + 1) * 256
    gh = (ty1 - ty0 + 1) * 256

    lons = np.linspace(LON_MIN, LON_MAX, out_w, dtype=np.float64)
    lats = np.linspace(LAT_MAX, LAT_MIN, out_h, dtype=np.float64)
    llon, llat = np.meshgrid(lons, lats)
    px, py = lonlat_to_merc_px(llon, llat, z)
    px = np.clip(px - tx0 * 256.0, 0, gw - 1.001)
    py = np.clip(py - ty0 * 256.0, 0, gh - 1.001)
    ix = px.astype(np.int32)
    iy = py.astype(np.int32)
    fx = (px - ix).astype(np.float32)
    fy = (py - iy).astype(np.float32)

    if kind == "dem":
        grid = np.zeros((gh, gw), dtype=np.float32)
        for (_, _, tx, ty), p in zip(tasks, paths):
            rgb = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
            ox, oy = (tx - tx0) * 256, (ty - ty0) * 256
            grid[oy : oy + 256, ox : ox + 256] = rgb[..., 0] * 256.0 + rgb[..., 1] + rgb[..., 2] / 256.0 - 32768.0
        h = (
            grid[iy, ix] * (1 - fx) * (1 - fy)
            + grid[iy, ix + 1] * fx * (1 - fy)
            + grid[iy + 1, ix] * (1 - fx) * fy
            + grid[iy + 1, ix + 1] * fx * fy
        )
        return np.maximum(h, 0.0)
    else:
        grid = np.zeros((gh, gw, 3), dtype=np.float32)
        for (_, _, tx, ty), p in zip(tasks, paths):
            rgb = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
            ox, oy = (tx - tx0) * 256, (ty - ty0) * 256
            grid[oy : oy + 256, ox : ox + 256] = rgb
        out = (
            grid[iy, ix] * (1 - fx)[..., None] * (1 - fy)[..., None]
            + grid[iy, ix + 1] * fx[..., None] * (1 - fy)[..., None]
            + grid[iy + 1, ix] * (1 - fx)[..., None] * fy[..., None]
            + grid[iy + 1, ix + 1] * fx[..., None] * fy[..., None]
        )
        return out / 255.0


def rdp_simplify(pts, eps: float):
    if len(pts) <= 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    eps2 = eps * eps
    while stack:
        s, e = stack.pop()
        if e - s <= 1:
            continue
        x1, y1 = pts[s]
        x2, y2 = pts[e]
        dx, dy = x2 - x1, y2 - y1
        denom = dx * dx + dy * dy
        max_d2 = -1.0
        idx = -1
        for i in range(s + 1, e):
            px, py = pts[i]
            if denom < 1e-12:
                d2 = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / denom))
                d2 = (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2
            if d2 > max_d2:
                max_d2 = d2
                idx = i
        if max_d2 > eps2 and idx != -1:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [pts[i] for i in range(len(pts)) if keep[i]]


def build_japan_relief():
    print("1. Sampling ULTRA-HD AWS Terrarium Z8 DEM (1024x896) for Japan archipelago...")
    dem = sample_mercator_mosaic("dem", 8, DEM_W, DEM_H)
    max_elev = float(max(3800.0, dem.max()))
    u16 = np.rint(np.clip(dem / max_elev * 65535.0, 0, 65535)).astype("<u2")
    u16.tofile(OUT_DIR / "japan_relief_dem_512.bin")
    meta = {
        "lonMin": LON_MIN,
        "lonMax": LON_MAX,
        "latMin": LAT_MIN,
        "latMax": LAT_MAX,
        "width": DEM_W,
        "height": DEM_H,
        "runtimeWidth": DEM_W,
        "runtimeHeight": DEM_H,
        "maxElev": round(max_elev, 1),
    }
    (OUT_DIR / "japan_relief_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"  Wrote japan_relief_dem_512.bin ({DEM_W}x{DEM_H}, maxElev={dem.max():.1f}m, {(OUT_DIR/'japan_relief_dem_512.bin').stat().st_size:,}B)")

    print("2. Sampling ULTRA-HD Esri World Imagery Z8 (2560x2240) + NASA MODIS winter snow + Z8 hillshade...")
    sat = sample_mercator_mosaic("sat", 8, ALB_W, ALB_H)

    earth_rel = np.asarray(Image.open(OUT_DIR / "earth/earth_relief.webp").convert("RGB"), dtype=np.float32) / 255.0
    eh, ew = earth_rel.shape[:2]
    lons = np.linspace(LON_MIN, LON_MAX, ALB_W)
    lats = np.linspace(LAT_MAX, LAT_MIN, ALB_H)
    ex = np.clip((lons + 180.0) / 360.0 * (ew - 1), 0, ew - 1.001)
    ey = np.clip((90.0 - lats) / 180.0 * (eh - 1), 0, eh - 1.001)
    eyg, exg = np.meshgrid(ey, ex, indexing="ij")
    snow_modis = earth_rel[eyg.astype(np.int32), exg.astype(np.int32), 2]

    RESAMPLE_BIL = getattr(Image, "Resampling", Image).BILINEAR
    dem_alb = np.asarray(Image.fromarray(dem).resize((ALB_W, ALB_H), RESAMPLE_BIL), dtype=np.float32)
    # Crisp fine-scale alpine topographic hillshade from Z8 DEM so every ridge, volcano & valley pops cleanly!
    gy, gx = np.gradient(dem_alb, 700.0)
    slope = np.hypot(gx, gy)
    hillshade = np.clip(0.92 + (-gx * 0.62 - gy * 0.50), 0.64, 1.16)[..., None]

    # Natural alpine snow distribution: preserves dark rocky steep ridges & green coastal valleys while blanketing snowfields!
    lat_grid = lats[:, None]
    north_winter = np.clip((lat_grid - 35.4) / 6.8, 0.0, 1.0)
    elev_snow = np.clip((dem_alb - 580.0 + north_winter * 560.0) / 600.0, 0.0, 1.0)
    steep_rock_breakup = np.clip(1.0 - (slope - 0.35) * 0.9, 0.55, 1.0)
    snow_blend = np.clip(np.maximum(snow_modis * 0.86, elev_snow * 0.88) * steep_rock_breakup, 0.0, 0.90)

    # Keep rich satellite texture detail visible underneath the winter snow!
    sat_bright = np.power(np.clip(sat, 0.0, 1.0), 0.78) * 1.08 * np.clip(hillshade, 0.82, 1.12)
    snow_col = np.array([0.93, 0.965, 1.00], dtype=np.float32) * hillshade
    winter_sat = sat_bright * (1.0 - snow_blend[..., None]) + np.clip(snow_col, 0.0, 1.0) * snow_blend[..., None]
    albedo_img = Image.fromarray(np.clip(winter_sat * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    albedo_img = ImageEnhance.Contrast(albedo_img).enhance(1.08)
    albedo_img = ImageEnhance.Sharpness(albedo_img).enhance(1.22)
    albedo_img.save(OUT_DIR / "japan_relief_albedo.webp", format="WEBP", quality=88, method=5)
    print(f"  Wrote japan_relief_albedo.webp ({ALB_W}x{ALB_H}, {(OUT_DIR/'japan_relief_albedo.webp').stat().st_size:,}B)")

    print("3. Fetching Natural Earth 10m Japan coastlines & 47 Prefecture borders...")
    ne10_states = download_ne10(
        "ne_10m_admin_1_states_provinces.geojson",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson",
    )
    states_data = json.loads(ne10_states.read_text(encoding="utf-8"))

    pref_rings = []
    for feat in states_data.get("features", []):
        props = feat.get("properties", {})
        if props.get("adm0_a3") != "JPN" and props.get("iso_a2") != "JP":
            continue
        geom = feat.get("geometry")
        if not geom:
            continue
        polys = [geom["coordinates"][0]] if geom["type"] == "Polygon" else [p[0] for p in geom["coordinates"]]
        for ring in polys:
            if any(LON_MIN <= pt[0] <= LON_MAX and LAT_MIN <= pt[1] <= LAT_MAX for pt in ring):
                pref_rings.append(ring)

    # Also grab ultra-crisp 10m outer coastline from the union of all JPN prefecture polygons!
    mask_ss = Image.new("L", (MASK_W * 2, MASK_H * 2), 0)
    mdraw = ImageDraw.Draw(mask_ss)
    outer_segments = []
    pref_segments = []
    for ring in pref_rings:
        pts_px = [
            ((pt[0] - LON_MIN) / (LON_MAX - LON_MIN) * (MASK_W * 2 - 1),
             (LAT_MAX - pt[1]) / (LAT_MAX - LAT_MIN) * (MASK_H * 2 - 1))
            for pt in ring
        ]
        if len(pts_px) >= 3:
            mdraw.polygon(pts_px, fill=255)
        simp = rdp_simplify(ring, 0.018)
        for i in range(len(simp) - 1):
            lo0, la0 = simp[i]
            lo1, la1 = simp[i + 1]
            if (LON_MIN <= lo0 <= LON_MAX and LAT_MIN <= la0 <= LAT_MAX) or (LON_MIN <= lo1 <= LON_MAX and LAT_MIN <= la1 <= LAT_MAX):
                pref_segments.append([round(lo0, 3), round(la0, 3), round(lo1, 3), round(la1, 3)])

    # Extract clean outer coastal skirt segments from 10m country outline (or ne_10m_admin_0_countries)
    ne10_countries = download_ne10(
        "ne_10m_admin_0_countries.geojson",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson",
    )
    countries_data = json.loads(ne10_countries.read_text(encoding="utf-8"))
    for feat in countries_data.get("features", []):
        props = feat.get("properties", {})
        iso = props.get("ISO_A3") or props.get("ADM0_A3") or ""
        if iso != "JPN":
            continue
        geom = feat["geometry"]
        polys = [geom["coordinates"][0]] if geom["type"] == "Polygon" else [p[0] for p in geom["coordinates"]]
        for ring in polys:
            if not any(LON_MIN <= pt[0] <= LON_MAX and LAT_MIN <= pt[1] <= LAT_MAX for pt in ring):
                continue
            pts_px = [
                ((pt[0] - LON_MIN) / (LON_MAX - LON_MIN) * (MASK_W * 2 - 1),
                 (LAT_MAX - pt[1]) / (LAT_MAX - LAT_MIN) * (MASK_H * 2 - 1))
                for pt in ring
            ]
            if len(pts_px) >= 3:
                mdraw.polygon(pts_px, fill=255)
            simp = rdp_simplify(ring, 0.015)
            for i in range(len(simp) - 1):
                lo0, la0 = simp[i]
                lo1, la1 = simp[i + 1]
                if (LON_MIN <= lo0 <= LON_MAX and LAT_MIN <= la0 <= LAT_MAX) or (LON_MIN <= lo1 <= LON_MAX and LAT_MIN <= la1 <= LAT_MAX):
                    outer_segments.append([round(lo0, 3), round(la0, 3), round(lo1, 3), round(la1, 3)])

    RESAMPLE_LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
    mask_2k = mask_ss.resize((MASK_W, MASK_H), RESAMPLE_LANCZOS)
    mask_2k.save(OUT_DIR / "japan_relief_mask_2k.png", optimize=True)
    (OUT_DIR / "japan_outer_border.json").write_text(
        json.dumps({"segments": outer_segments, "prefSegments": pref_segments}, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"  Wrote japan_relief_mask_2k.png ({(OUT_DIR/'japan_relief_mask_2k.png').stat().st_size:,}B), {len(outer_segments)} 10m coast segs, {len(pref_segments)} prefecture segs")


if __name__ == "__main__":
    build_japan_relief()
    print("Done! ULTRA-HD Japan 3D relief map assets ready.")
