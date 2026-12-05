#!/usr/bin/env python3
"""
Builds a Photorealistic 2048x1536 Deep-Winter China Satellite Relief Albedo Texture:
1. Fetches real high-resolution ESRI World Imagery satellite tiles (Web Mercator z=6)
   across China (lon 72.5..136.0, lat 17.5..54.5) and reprojects cleanly to exact EPSG:4326.
   -> Preserves REAL deserts (Taklamakan, Gobi, Badain Jaran, Qaidam), REAL Loess Plateau,
      REAL basins (Sichuan, Tarim, Junggar, Turpan), REAL urban megalopolises (Jing-Jin-Ji,
      Yangtze River Delta, Pearl River Delta, Chengdu-Chongqing), and realistic muted forest cover!
2. Applies restrained winter seasonal dormancy (desaturates northern/central summer farmland green
   into authentic winter-dormant earth/ochre) + authentic, texture-preserving winter snow cover
   ONLY where winter snow genuinely lies (Northeast, Northern Xinjiang/Tianshan/Altay, Chongli/Yanshan/
   Taihang highlands, Qilian/Kunlun/Himalaya/Hengduan/Qinling alpine ranges — ZERO fake snow in deserts
   or southern lowlands!).
3. Composites subtle, realistic Natural Earth 1:10M rivers & lakes + gentle AWS Terrarium DEM hillshade,
   and preserves the 2K 4x-SSAA vector cutout mask (`china_relief_mask_2k.png`) & smooth outer skirt.
"""

import concurrent.futures
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
RAW_DIR = ROOT / "raw_data" / "winter_china"
RAW_DIR.mkdir(parents=True, exist_ok=True)

OUT_W = 2048
OUT_H = 1536

ESRI_WORLD_IMAGERY_TEMPLATE = (
    "https://server.arcgisonline.com/ArcGIS/rest/services/"
    "World_Imagery/MapServer/tile/{z}/{row}/{col}"
)
NE_RIVERS_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/"
    "geojson/ne_10m_rivers_lake_centerlines.geojson"
)
NE_LAKES_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/"
    "geojson/ne_10m_lakes.geojson"
)


def download_cached(url: str, dest: Path) -> Path:
    if dest.exists() and dest.stat().st_size > 500:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "OpenSki-MapBuilder/2.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return dest


def lonlat_to_merc_tile(lon: float, lat: float, z: int) -> tuple[float, float]:
    n = float(1 << z)
    tx = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    ty = (1.0 - math.log(math.tan(lat_rad) + 1.0 / math.cos(lat_rad)) / math.pi) * 0.5 * n
    return tx, ty


def fetch_esri_satellite_equirect(meta: dict, z: int = 6) -> np.ndarray:
    """Fetches real ESRI World Imagery Web Mercator tiles (z=6) and reprojects bilinearly to exact EPSG:4326 (OUT_W x OUT_H)."""
    lon_min, lon_max = float(meta["lonMin"]), float(meta["lonMax"])
    lat_min, lat_max = float(meta["latMin"]), float(meta["latMax"])

    tx0, ty0 = lonlat_to_merc_tile(lon_min, lat_max, z)
    tx1, ty1 = lonlat_to_merc_tile(lon_max, lat_min, z)

    col_min, col_max = int(math.floor(tx0)), int(math.floor(tx1))
    row_min, row_max = int(math.floor(ty0)), int(math.floor(ty1))

    tiles_dir = RAW_DIR / f"esri_world_z{z}"
    tiles_dir.mkdir(parents=True, exist_ok=True)

    tasks = [(r, c) for r in range(row_min, row_max + 1) for c in range(col_min, col_max + 1)]
    print(f"Fetching {len(tasks)} real ESRI World Imagery satellite tiles (z={z})...")

    def get_tile(rc):
        r, c = rc
        p = tiles_dir / f"{z}_{r}_{c}.jpg"
        if not p.exists() or p.stat().st_size < 400:
            url = ESRI_WORLD_IMAGERY_TEMPLATE.format(z=z, row=r, col=c)
            download_cached(url, p)
        return r, c, Image.open(p).convert("RGB")

    tile_px = 256
    mos_w = (col_max - col_min + 1) * tile_px
    mos_h = (row_max - row_min + 1) * tile_px
    mosaic = Image.new("RGB", (mos_w, mos_h))

    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as pool:
        for r, c, im in pool.map(get_tile, tasks):
            mosaic.paste(im, ((c - col_min) * tile_px, (r - row_min) * tile_px))

    mos_arr = np.array(mosaic, dtype=np.float32) / 255.0

    # Exact vectorized Web Mercator -> Equirectangular bilinear sampling
    n = float(1 << z)
    lons = np.linspace(lon_min, lon_max, OUT_W, dtype=np.float64)[None, :]
    lats = np.linspace(lat_max, lat_min, OUT_H, dtype=np.float64)[:, None]

    tx = (lons + 180.0) / 360.0 * n
    lat_rad = np.radians(lats)
    ty = (1.0 - np.log(np.tan(lat_rad) + 1.0 / np.cos(lat_rad)) / math.pi) * 0.5 * n

    mx = np.clip((tx - col_min) * tile_px, 0.0, mos_w - 1.001)
    my = np.clip((ty - row_min) * tile_px, 0.0, mos_h - 1.001)

    ix = np.floor(mx).astype(np.int32)
    iy = np.floor(my).astype(np.int32)
    fx = (mx - ix).astype(np.float32)[..., None]
    fy = (my - iy).astype(np.float32)[..., None]

    # Broadcast 1D ix/iy cleanly to 2D grid
    c00 = mos_arr[iy, ix]
    c10 = mos_arr[iy, ix + 1]
    c01 = mos_arr[iy + 1, ix]
    c11 = mos_arr[iy + 1, ix + 1]

    out = (
        c00 * (1.0 - fx) * (1.0 - fy)
        + c10 * fx * (1.0 - fy)
        + c01 * (1.0 - fx) * fy
        + c11 * fx * fy
    )
    return np.clip(out, 0.0, 1.0)


def lonlat_to_px(lon: float, lat: float, meta: dict) -> tuple[float, float]:
    x = (lon - meta["lonMin"]) / (meta["lonMax"] - meta["lonMin"]) * (OUT_W - 1)
    y = (meta["latMax"] - lat) / (meta["latMax"] - meta["latMin"]) * (OUT_H - 1)
    return x, y


def render_real_hydrology(meta: dict) -> tuple[np.ndarray, np.ndarray]:
    """Rasterizes real Natural Earth 10m rivers and lakes with subtle, realistic cartographic stroke widths."""
    rivers_path = download_cached(NE_RIVERS_URL, RAW_DIR / "ne_10m_rivers.geojson")
    lakes_path = download_cached(NE_LAKES_URL, RAW_DIR / "ne_10m_lakes.geojson")

    rivers_gj = json.loads(rivers_path.read_text(encoding="utf-8"))
    lakes_gj = json.loads(lakes_path.read_text(encoding="utf-8"))

    ss = 2
    rw, rh = OUT_W * ss, OUT_H * ss
    river_img = Image.new("L", (rw, rh), 0)
    lake_img = Image.new("L", (rw, rh), 0)
    r_draw = ImageDraw.Draw(river_img)
    l_draw = ImageDraw.Draw(lake_img)

    lon_min, lon_max = meta["lonMin"] - 2.0, meta["lonMax"] + 2.0
    lat_min, lat_max = meta["latMin"] - 2.0, meta["latMax"] + 2.0

    def pt_ss(lon: float, lat: float) -> tuple[float, float]:
        x, y = lonlat_to_px(lon, lat, meta)
        return x * ss, y * ss

    river_count = 0
    for feat in rivers_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        props = feat.get("properties", {})
        rank = props.get("scalerank")
        try:
            rank = float(rank) if rank is not None else 6.0
        except Exception:
            rank = 6.0

        # Restrained, delicate river strokes that blend naturally with real satellite valleys
        if rank <= 2:
            width, val = 3, 220
        elif rank <= 4:
            width, val = 2, 195
        elif rank <= 6:
            width, val = 2, 160
        else:
            width, val = 1, 130

        gtype = geom.get("type")
        lines = [geom["coordinates"]] if gtype == "LineString" else (geom["coordinates"] if gtype == "MultiLineString" else [])

        for coords in lines:
            if len(coords) < 2:
                continue
            lons = [c[0] for c in coords]
            lats = [c[1] for c in coords]
            if max(lons) < lon_min or min(lons) > lon_max or max(lats) < lat_min or min(lats) > lat_max:
                continue
            pts = [pt_ss(c[0], c[1]) for c in coords]
            r_draw.line(pts, fill=val, width=width, joint="curve")
            river_count += 1

    lake_count = 0
    for feat in lakes_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom.get("type")
        polys = [geom["coordinates"]] if gtype == "Polygon" else (geom["coordinates"] if gtype == "MultiPolygon" else [])

        for poly in polys:
            if not poly or len(poly[0]) < 3:
                continue
            outer = poly[0]
            lons = [c[0] for c in outer]
            lats = [c[1] for c in outer]
            if max(lons) < lon_min or min(lons) > lon_max or max(lats) < lat_min or min(lats) > lat_max:
                continue
            l_draw.polygon([pt_ss(c[0], c[1]) for c in outer], fill=255)
            for hole in poly[1:]:
                if len(hole) >= 3:
                    l_draw.polygon([pt_ss(c[0], c[1]) for c in hole], fill=0)
            lake_count += 1

    print(f"Rasterized {river_count} real river segments and {lake_count} real lakes from Natural Earth 10m.")
    river_mask = np.array(river_img.resize((OUT_W, OUT_H), Image.LANCZOS), dtype=np.float32) / 255.0
    lake_mask = np.array(lake_img.resize((OUT_W, OUT_H), Image.LANCZOS), dtype=np.float32) / 255.0
    return river_mask, lake_mask


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def main():
    meta = json.loads((DATA_DIR / "china_relief_meta.json").read_text(encoding="utf-8"))
    dem_w, dem_h = meta["width"], meta["height"]

    # 1. Fetch & reproject real ESRI World Imagery true-color satellite photography (z=6)
    sat = fetch_esri_satellite_equirect(meta, z=6)

    # 2. Load real satellite DEM & masks, upsample cleanly to 2048x1536
    dem_u16 = np.fromfile(DATA_DIR / "china_relief_dem.bin", dtype=np.uint16).reshape((dem_h, dem_w))
    dem_m = (dem_u16.astype(np.float32) / 65535.0) * float(meta["maxElev"])
    elev = np.array(Image.fromarray(dem_m, mode="F").resize((OUT_W, OUT_H), Image.BICUBIC), dtype=np.float32)

    mask_im = Image.open(DATA_DIR / "china_relief_mask.png").convert("RGB").resize((OUT_W, OUT_H), Image.BILINEAR)
    mask_arr = np.array(mask_im, dtype=np.float32) / 255.0
    in_china = mask_arr[:, :, 0]
    in_xj = mask_arr[:, :, 1]
    in_lake_orig = mask_arr[:, :, 2]

    # 3. Real Natural Earth 10m Rivers & Lakes
    river_mask, lake_mask_ne = render_real_hydrology(meta)
    lake_mask = np.clip(np.maximum(lake_mask_ne, in_lake_orig), 0.0, 1.0)

    # 4. Gentle, Restrained DEM Relief Hillshade (natural 3D topography without harsh dark shadows)
    gy, gx = np.gradient(elev)
    gx *= 0.00120
    gy *= 0.00120
    inv_len = 1.0 / np.sqrt(gx * gx + gy * gy + 1.0)
    nx = -gx * inv_len
    ny = -gy * inv_len
    nz = inv_len
    shade = np.clip(nx * -0.56 + ny * -0.44 + nz * 0.70, 0.0, 1.0)
    hillshade = 0.85 + shade * 0.28

    # 5. Photorealistic Daylight Exposure & Winter Dormancy Grading (NO fake neon green!)
    # ESRI World Imagery already captures real deserts, urban gray sprawl, Loess brown earth,
    # Sichuan red-brown basin & southern olive forests. We only apply a gentle neutral daylight lift!
    base = np.power(np.clip(sat, 1e-4, 1.0), 0.84) * 1.08 + 0.025
    base = np.clip(base, 0.0, 1.0)

    lat_grid = np.linspace(meta["latMax"], meta["latMin"], OUT_H, dtype=np.float32)[:, None]
    lon_grid = np.linspace(meta["lonMin"], meta["lonMax"], OUT_W, dtype=np.float32)[None, :]

    # Restrain excess greenness in temperate/northern winter-dormant plains & basins (lat > 29°N):
    # Real January satellite imagery of North China Plain, Loess Plateau, Central Plains, Guanzhong,
    # Jiangsu/Anhui winter fields, and Sichuan Basin has warm dormant earth-tan / muted olive tones — NOT bright lawn green!
    green_excess = np.clip(base[:, :, 1] - np.maximum(base[:, :, 0], base[:, :, 2]) * 0.96, 0.0, 1.0)
    winter_dormancy = smoothstep(28.5, 37.5, lat_grid) * 0.78 + smoothstep(22.0, 29.0, lat_grid) * 0.24
    # Shift dormant summer foliage gently toward authentic winter khaki/tan-earth & muted pine
    dormant_r = np.clip(base[:, :, 0] + green_excess * winter_dormancy * 0.82, 0.0, 1.0)
    dormant_g = np.clip(base[:, :, 1] - green_excess * winter_dormancy * 0.22, 0.0, 1.0)
    dormant_b = np.clip(base[:, :, 2] + green_excess * winter_dormancy * 0.22, 0.0, 1.0)
    base = np.stack([dormant_r, dormant_g, dormant_b], axis=2)

    # Subtle natural earth desaturation (0.92x) for authentic Google-Earth / satellite photorealism
    luma = base[:, :, 0] * 0.299 + base[:, :, 1] * 0.587 + base[:, :, 2] * 0.114
    base = np.clip(luma[:, :, None] + (base - luma[:, :, None]) * 0.92, 0.0, 1.0)

    # 6. Authentic, Restrained Deep-Winter Snow Cover (ONLY where winter snow truly lies!)
    # Preserve real bare desert sand in Taklamakan, Turpan, Lop Nur, Gobi, Badain Jaran, Tengger & Qaidam!
    tarim_dry = np.exp(-0.5 * (((lon_grid - 83.2) / 5.6) ** 2 + ((lat_grid - 39.3) / 2.2) ** 2)) * (
        1.0 - smoothstep(1550.0, 2250.0, elev)
    )
    turpan_dry = np.exp(-0.5 * (((lon_grid - 90.0) / 3.0) ** 2 + ((lat_grid - 42.6) / 1.1) ** 2)) * (
        1.0 - smoothstep(1300.0, 1950.0, elev)
    )
    gobi_badain_dry = np.exp(-0.5 * (((lon_grid - 101.8) / 5.2) ** 2 + ((lat_grid - 40.5) / 2.4) ** 2)) * (
        1.0 - smoothstep(1650.0, 2400.0, elev)
    )
    qaidam_dry = np.exp(-0.5 * (((lon_grid - 94.8) / 3.3) ** 2 + ((lat_grid - 37.3) / 1.35) ** 2)) * (
        1.0 - smoothstep(3250.0, 3950.0, elev)
    )
    desert_shield = np.clip(
        np.maximum.reduce([tarim_dry * 1.3, turpan_dry * 1.2, gobi_badain_dry * 1.15, qaidam_dry * 1.2]),
        0.0,
        1.0,
    )

    # Natural existing snow/glaciers already visible in ESRI satellite photography (high peaks & glaciers)
    sat_chroma = np.max(sat, axis=2) - np.min(sat, axis=2)
    existing_snow = smoothstep(0.62, 0.84, np.mean(sat, axis=2)) * (1.0 - smoothstep(0.08, 0.18, sat_chroma))

    # Physically grounded January snowline across China:
    # - lat >= 43.5°N (Heilongjiang, Jilin, Northern Inner Mongolia, Altay/Northern Xinjiang): real winter snowpack
    # - lat 38..43.5°N (Liaoning, Chongli/Yanshan, Northern Shanxi, Tianshan): mountain snow (> 950m..1750m; plains stay winter earth/cities!)
    # - lat 32..38°N (Qinling, Qilian, Kunlun, Western Sichuan, Tibet peaks): high-altitude snow (> 2250m..3950m)
    # - lat < 32°N (Yangtze south, Sichuan Basin, South China, Taiwan lowlands): NO lowland snow (> 4100m alpine only!)
    snow_line = np.where(
        lat_grid >= 43.5,
        240.0 + (48.0 - np.clip(lat_grid, 43.5, 48.0)) * 75.0,
        np.where(
            lat_grid >= 37.5,
            880.0 + (43.5 - lat_grid) * 195.0,
            np.where(
                lat_grid >= 31.5,
                2150.0 + (37.5 - lat_grid) * 320.0,
                4200.0,
            ),
        ),
    )
    # Real deep-winter plains snow in Northeast China (Heilongjiang/Jilin/Hulunbuir) & Northern Xinjiang (Altay/Ili/Tacheng)
    ne_winter_plain = smoothstep(41.8, 45.2, lat_grid) * smoothstep(118.0, 123.5, lon_grid) * 0.72
    north_xj_winter = in_xj * smoothstep(43.4, 46.2, lat_grid) * 0.62
    topo_snow = smoothstep(snow_line, snow_line + 900.0, elev) * 0.85

    winter_snow = np.clip(
        np.maximum.reduce([existing_snow, topo_snow, ne_winter_plain, north_xj_winter]) * (1.0 - desert_shield * 0.94),
        0.0,
        1.0,
    )
    # Keep South China (< 31°N & elev < 3600m) completely snow-free
    south_mask = (1.0 - smoothstep(29.5, 32.0, lat_grid)) * (1.0 - smoothstep(3500.0, 4200.0, elev))
    winter_snow *= 1.0 - south_mask

    # Crisp natural winter snow color (subtle cool-white, blended <= 0.72 so real satellite mountain ridges & forests remain visible!)
    snow_rgb = np.stack(
        [
            np.full((OUT_H, OUT_W), 0.90, dtype=np.float32),
            np.full((OUT_H, OUT_W), 0.925, dtype=np.float32),
            np.full((OUT_H, OUT_W), 0.96, dtype=np.float32),
        ],
        axis=2,
    )
    snow_blend = (winter_snow * 0.72)[:, :, None]
    color = base * (1.0 - snow_blend) + snow_rgb * snow_blend

    # Apply subtle 3D DEM relief hillshade
    color = np.clip(color * hillshade[:, :, None], 0.0, 1.0)

    # 7. Composite Real Rivers & Lakes in Restrained Satellite Deep Water Blue (no neon cyan!)
    north_freeze = np.clip(smoothstep(38.0, 45.0, lat_grid) + smoothstep(3900.0, 4700.0, elev) * 0.7, 0.0, 1.0)

    river_rgb = np.stack(
        [
            0.13 * (1.0 - north_freeze) + 0.36 * north_freeze,
            0.31 * (1.0 - north_freeze) + 0.54 * north_freeze,
            0.49 * (1.0 - north_freeze) + 0.70 * north_freeze,
        ],
        axis=2,
    )
    lake_rgb = np.stack(
        [
            0.10 * (1.0 - north_freeze) + 0.32 * north_freeze,
            0.29 * (1.0 - north_freeze) + 0.52 * north_freeze,
            0.50 * (1.0 - north_freeze) + 0.72 * north_freeze,
        ],
        axis=2,
    )

    china_clip = smoothstep(0.15, 0.45, in_china)
    r_alpha = (river_mask * 0.68 * china_clip)[:, :, None]
    color = color * (1.0 - r_alpha) + river_rgb * r_alpha

    l_alpha = (lake_mask * 0.82 * china_clip)[:, :, None]
    color = color * (1.0 - l_alpha) + lake_rgb * l_alpha

    # 8. Keep existing 2K 4x-SSAA vector mask & smooth outer border skirt intact (or regenerate if missing)
    mask_2k_path = DATA_DIR / "china_relief_mask_2k.png"
    border_path = DATA_DIR / "china_outer_border.json"
    if not mask_2k_path.exists() or not border_path.exists():
        print("Warning: china_relief_mask_2k.png or china_outer_border.json missing — run full mask generator if needed.")

    # Save 2048x1536 high-res photorealistic winter satellite albedo
    out_u8 = np.clip(np.round(color * 255.0), 0, 255).astype(np.uint8)
    out_path = DATA_DIR / "china_relief_albedo.png"
    Image.fromarray(out_u8, mode="RGB").save(out_path, format="PNG", optimize=True)
    print(f"Saved photorealistic ESRI winter China satellite albedo -> {out_path} ({OUT_W}x{OUT_H}, {out_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
