#!/usr/bin/env python3
"""
Build real-data 3D Japan Winter Satellite Relief Map assets for OpenSki:
  - public/data/japan_relief_meta.json
  - public/data/japan_relief_dem_512.bin    (512x448 uint16 AWS Terrarium Z6 real elevation DEM)
  - public/data/japan_relief_albedo.webp    (1536x1344 bright NASA/Esri winter satellite + MODIS Jan 2024 snow)
  - public/data/japan_relief_mask_2k.png    (2048x1792 antialiased Natural Earth 50m Japan archipelago cutout mask)
  - public/data/japan_outer_border.json     (Vector coastline segments for architectural 3D pedestal skirt)
"""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_data/japan/relief_tiles"
RAW_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR = ROOT / "public/data"

LON_MIN, LON_MAX = 128.0, 146.5
LAT_MIN, LAT_MAX = 30.0, 46.0
DEM_W, DEM_H = 512, 448
ALB_W, ALB_H = 1536, 1344
MASK_W, MASK_H = 2048, 1792

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "OpenSki-JapanRelief/1.0"})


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
    r = SESSION.get(url, timeout=30)
    r.raise_for_status()
    p.write_bytes(r.content)
    return p


def sample_mercator_mosaic(kind: str, z: int, out_w: int, out_h: int):
    x0, y1 = lonlat_to_merc_px(LON_MIN, LAT_MAX, z)
    x1, y0 = lonlat_to_merc_px(LON_MAX, LAT_MIN, z)
    tx0, tx1 = int(x0 // 256), int(x1 // 256)
    ty0, ty1 = int(y1 // 256), int(y0 // 256)
    tasks = [(kind, z, tx, ty) for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    with ThreadPoolExecutor(max_workers=10) as ex:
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


def build_japan_relief():
    print("1. Sampling real AWS Terrarium Z6 DEM for Japan archipelago...")
    dem = sample_mercator_mosaic("dem", 6, DEM_W, DEM_H)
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
    print(f"  Wrote japan_relief_dem_512.bin (maxElev={dem.max():.1f}m, size={(OUT_DIR/'japan_relief_dem_512.bin').stat().st_size:,}B)")

    print("2. Sampling Esri World Imagery Z6 + real NASA MODIS Jan 2024 winter snow for Japan albedo...")
    sat = sample_mercator_mosaic("sat", 6, ALB_W, ALB_H)

    # Blend real NASA MODIS Jan 2024 snowpack from our cached earth_relief.webp B-channel!
    earth_rel = np.asarray(Image.open(OUT_DIR / "earth/earth_relief.webp").convert("RGB"), dtype=np.float32) / 255.0
    eh, ew = earth_rel.shape[:2]
    lons = np.linspace(LON_MIN, LON_MAX, ALB_W)
    lats = np.linspace(LAT_MAX, LAT_MIN, ALB_H)
    ex = np.clip((lons + 180.0) / 360.0 * (ew - 1), 0, ew - 1.001)
    ey = np.clip((90.0 - lats) / 180.0 * (eh - 1), 0, eh - 1.001)
    eyg, exg = np.meshgrid(ey, ex, indexing="ij")
    snow_modis = earth_rel[eyg.astype(np.int32), exg.astype(np.int32), 2]

    # Upsample DEM to ALB size for crisp alpine snowline & topographic hillshade
    RESAMPLE_BIL = getattr(Image, "Resampling", Image).BILINEAR
    dem_alb = np.asarray(Image.fromarray(dem).resize((ALB_W, ALB_H), RESAMPLE_BIL), dtype=np.float32)
    gy, gx = np.gradient(dem_alb, 1100.0)
    hillshade = np.clip(0.94 + (-gx * 0.55 - gy * 0.45), 0.72, 1.12)[..., None]

    # Realistic deep winter snow cover across Hokkaido, Japanese Alps (Nagano/Niigata), and Tohoku mountain spine!
    lat_grid = lats[:, None]
    north_winter = np.clip((lat_grid - 35.2) / 6.5, 0.0, 1.0)
    elev_snow = np.clip((dem_alb - 550.0 + north_winter * 520.0) / 620.0, 0.0, 1.0)
    snow_blend = np.clip(np.maximum(snow_modis * 0.92, elev_snow * 0.88), 0.0, 0.94)

    sat_bright = np.power(np.clip(sat, 0.0, 1.0), 0.78) * 1.10
    snow_col = np.array([0.94, 0.97, 1.00], dtype=np.float32) * hillshade
    winter_sat = sat_bright * (1.0 - snow_blend[..., None]) + np.clip(snow_col, 0.0, 1.0) * snow_blend[..., None]
    albedo_img = Image.fromarray(np.clip(winter_sat * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    albedo_img = ImageEnhance.Contrast(albedo_img).enhance(1.06)
    albedo_img.save(OUT_DIR / "japan_relief_albedo.webp", format="WEBP", quality=86, method=5)
    print(f"  Wrote japan_relief_albedo.webp ({(OUT_DIR/'japan_relief_albedo.webp').stat().st_size:,}B)")

    print("3. Building 2K antialiased vector coastline mask & outer pedestal skirt from Natural Earth 50m JPN...")
    ne_path = ROOT / "raw_data/earth/ne_50m_countries.geojson"
    ne = json.loads(ne_path.read_text(encoding="utf-8"))
    jpn_rings = []
    for feat in ne.get("features", []):
        props = feat.get("properties", {})
        iso = props.get("ISO_A3") or props.get("ADM0_A3") or ""
        if iso != "JPN":
            continue
        geom = feat["geometry"]
        polys = [geom["coordinates"][0]] if geom["type"] == "Polygon" else [p[0] for p in geom["coordinates"]]
        for ring in polys:
            # Keep islands inside our bounding box
            if any(LON_MIN <= pt[0] <= LON_MAX and LAT_MIN <= pt[1] <= LAT_MAX for pt in ring):
                jpn_rings.append(ring)

    # Supersampled 2x mask for silky-smooth fwidth() GPU cutout
    mask_ss = Image.new("L", (MASK_W * 2, MASK_H * 2), 0)
    mdraw = ImageDraw.Draw(mask_ss)
    segments = []
    for ring in jpn_rings:
        pts_px = [
            ((pt[0] - LON_MIN) / (LON_MAX - LON_MIN) * (MASK_W * 2 - 1),
             (LAT_MAX - pt[1]) / (LAT_MAX - LAT_MIN) * (MASK_H * 2 - 1))
            for pt in ring
        ]
        if len(pts_px) >= 3:
            mdraw.polygon(pts_px, fill=255)
        for i in range(len(ring) - 1):
            lo0, la0 = ring[i]
            lo1, la1 = ring[i + 1]
            if (LON_MIN <= lo0 <= LON_MAX and LAT_MIN <= la0 <= LAT_MAX) or (LON_MIN <= lo1 <= LON_MAX and LAT_MIN <= la1 <= LAT_MAX):
                segments.append([round(lo0, 3), round(la0, 3), round(lo1, 3), round(la1, 3)])

    RESAMPLE_LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
    mask_2k = mask_ss.resize((MASK_W, MASK_H), RESAMPLE_LANCZOS)
    mask_2k.save(OUT_DIR / "japan_relief_mask_2k.png", optimize=True)
    (OUT_DIR / "japan_outer_border.json").write_text(
        json.dumps({"segments": segments, "rings": [[[round(p[0], 3), round(p[1], 3)] for p in r] for r in jpn_rings]}, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"  Wrote japan_relief_mask_2k.png ({(OUT_DIR/'japan_relief_mask_2k.png').stat().st_size:,}B), {len(segments)} border segments across {len(jpn_rings)} islands")


if __name__ == "__main__":
    build_japan_relief()
    print("Done! Real-data 3D Japan relief map assets ready.")
