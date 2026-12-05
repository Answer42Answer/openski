#!/usr/bin/env python3
"""
Builds a high-resolution (2048x1536) REAL Deep-Winter China Satellite Relief Albedo Texture:
1. Fetches real cloud-free NASA Blue Marble Next Generation — JANUARY (Deep Winter, 2004-01-01)
   500m satellite imagery (EPSG:4326 WMTS z=5) across China (lon 72.5..136.0, lat 17.5..54.5).
2. Fetches real Natural Earth 1:10M Rivers (ne_10m_rivers_lake_centerlines.geojson) and
   Lakes (ne_10m_lakes.geojson) into raw_data/ and renders every real Chinese river & lake
   (Yangtze, Yellow, Pearl, Songhua, Amur, Tarim, Yarlung Tsangpo, Qinghai Lake, Poyang,
   Dongting, Taihu, Namtso, Sayram, Bosten, Hulun, etc.).
3. Blends crisp directional NW sunlight hillshade from our real AWS Terrarium satellite DEM
   (public/data/china_relief_dem.bin) and saves public/data/china_relief_albedo.png.
"""

import concurrent.futures
import io
import json
import math
import os
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
RAW_DIR = ROOT / "raw_data" / "winter_china"
RAW_DIR.mkdir(parents=True, exist_ok=True)

OUT_W = 2048
OUT_H = 1536

NASA_BMNG_JAN_TEMPLATE = (
    "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/"
    "BlueMarble_NextGeneration/default/2004-01-01/500m/{z}/{row}/{col}.jpeg"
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
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "OpenSki-MapBuilder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return dest


def fetch_nasa_january_mosaic(meta: dict) -> Image.Image:
    """Fetches NASA GIBS BlueMarble_NextGeneration January z=5 (9 deg per 512px tile) and crops to meta bounds."""
    z = 5
    span = 9.0
    tile_px = 512

    lon_min, lon_max = meta["lonMin"], meta["lonMax"]
    lat_min, lat_max = meta["latMin"], meta["latMax"]

    col_min = int(math.floor((lon_min + 180.0) / span))
    col_max = int(math.floor((lon_max + 180.0) / span))
    row_min = int(math.floor((90.0 - lat_max) / span))
    row_max = int(math.floor((90.0 - lat_min) / span))

    tiles_dir = RAW_DIR / "bmng_jan_z5"
    tiles_dir.mkdir(parents=True, exist_ok=True)

    tasks = [(r, c) for r in range(row_min, row_max + 1) for c in range(col_min, col_max + 1)]
    print(f"Fetching {len(tasks)} NASA Blue Marble January (Deep Winter) satellite tiles...")

    def get_tile(rc):
        r, c = rc
        p = tiles_dir / f"{z}_{r}_{c}.jpg"
        if not p.exists() or p.stat().st_size < 500:
            url = NASA_BMNG_JAN_TEMPLATE.format(z=z, row=r, col=c)
            download_cached(url, p)
        return r, c, Image.open(p).convert("RGB")

    mosaic_w = (col_max - col_min + 1) * tile_px
    mosaic_h = (row_max - row_min + 1) * tile_px
    mosaic = Image.new("RGB", (mosaic_w, mosaic_h))

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for r, c, im in pool.map(get_tile, tasks):
            mosaic.paste(im, ((c - col_min) * tile_px, (r - row_min) * tile_px))

    # Exact sub-pixel crop to meta bounds
    mos_lon_min = -180.0 + col_min * span
    mos_lat_max = 90.0 - row_min * span
    px_per_deg = tile_px / span

    x0 = (lon_min - mos_lon_min) * px_per_deg
    x1 = (lon_max - mos_lon_min) * px_per_deg
    y0 = (mos_lat_max - lat_max) * px_per_deg
    y1 = (mos_lat_max - lat_min) * px_per_deg

    cropped = mosaic.crop((x0, y0, x1, y1))
    return cropped.resize((OUT_W, OUT_H), Image.LANCZOS)


def lonlat_to_px(lon: float, lat: float, meta: dict) -> tuple[float, float]:
    x = (lon - meta["lonMin"]) / (meta["lonMax"] - meta["lonMin"]) * (OUT_W - 1)
    y = (meta["latMax"] - lat) / (meta["latMax"] - meta["latMin"]) * (OUT_H - 1)
    return x, y


def render_real_hydrology(meta: dict) -> tuple[np.ndarray, np.ndarray]:
    """Rasterizes real Natural Earth 10m rivers and lakes into crisp anti-aliased alpha masks (2048x1536)."""
    rivers_path = download_cached(NE_RIVERS_URL, RAW_DIR / "ne_10m_rivers.geojson")
    lakes_path = download_cached(NE_LAKES_URL, RAW_DIR / "ne_10m_lakes.geojson")

    rivers_gj = json.loads(rivers_path.read_text(encoding="utf-8"))
    lakes_gj = json.loads(lakes_path.read_text(encoding="utf-8"))

    # Render at 2x supersampling for silky anti-aliased rivers & lakes!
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

    # 1. Real Rivers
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

        # Major Chinese rivers (Yangtze, Yellow, Pearl, Songhua, Amur, Tarim, Yarlung Tsangpo) get slightly wider strokes
        if rank <= 2:
            width = 5
            val = 235
        elif rank <= 4:
            width = 4
            val = 215
        elif rank <= 6:
            width = 3
            val = 190
        elif rank <= 8:
            width = 2
            val = 165
        else:
            width = 2
            val = 140

        gtype = geom.get("type")
        lines = []
        if gtype == "LineString":
            lines = [geom["coordinates"]]
        elif gtype == "MultiLineString":
            lines = geom["coordinates"]

        for coords in lines:
            if len(coords) < 2:
                continue
            # Fast bbox reject
            lons = [c[0] for c in coords]
            lats = [c[1] for c in coords]
            if max(lons) < lon_min or min(lons) > lon_max or max(lats) < lat_min or min(lats) > lat_max:
                continue
            pts = [pt_ss(c[0], c[1]) for c in coords]
            r_draw.line(pts, fill=val, width=width, joint="curve")
            river_count += 1

    # 2. Real Lakes
    lake_count = 0
    for feat in lakes_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom.get("type")
        polys = []
        if gtype == "Polygon":
            polys = [geom["coordinates"]]
        elif gtype == "MultiPolygon":
            polys = geom["coordinates"]

        for poly in polys:
            if not poly or len(poly[0]) < 3:
                continue
            outer = poly[0]
            lons = [c[0] for c in outer]
            lats = [c[1] for c in outer]
            if max(lons) < lon_min or min(lons) > lon_max or max(lats) < lat_min or min(lats) > lat_max:
                continue
            pts = [pt_ss(c[0], c[1]) for c in outer]
            l_draw.polygon(pts, fill=255)
            # Punch lake islands/holes if any
            for hole in poly[1:]:
                if len(hole) >= 3:
                    l_draw.polygon([pt_ss(c[0], c[1]) for c in hole], fill=0)
            lake_count += 1

    print(f"Rasterized {river_count} real river segments and {lake_count} real lake polygons from Natural Earth 10m.")

    river_mask = np.array(river_img.resize((OUT_W, OUT_H), Image.LANCZOS), dtype=np.float32) / 255.0
    lake_mask = np.array(lake_img.resize((OUT_W, OUT_H), Image.LANCZOS), dtype=np.float32) / 255.0
    return river_mask, lake_mask


def main():
    meta = json.loads((DATA_DIR / "china_relief_meta.json").read_text(encoding="utf-8"))
    dem_w, dem_h = meta["width"], meta["height"]

    # 1. Fetch & stitch real NASA Blue Marble January (Deep Winter) satellite imagery
    sat_im = fetch_nasa_january_mosaic(meta)
    sat = np.array(sat_im, dtype=np.float32) / 255.0

    # 2. Load real satellite DEM & China mask, upsample smoothly to 2048x1536
    dem_u16 = np.fromfile(DATA_DIR / "china_relief_dem.bin", dtype=np.uint16).reshape((dem_h, dem_w))
    dem_m = (dem_u16.astype(np.float32) / 65535.0) * float(meta["maxElev"])
    dem_im = Image.fromarray(dem_m, mode="F").resize((OUT_W, OUT_H), Image.BICUBIC)
    elev = np.array(dem_im, dtype=np.float32)

    mask_im = Image.open(DATA_DIR / "china_relief_mask.png").convert("RGB").resize(
        (OUT_W, OUT_H), Image.BILINEAR
    )
    mask_arr = np.array(mask_im, dtype=np.float32) / 255.0
    in_china = mask_arr[:, :, 0]
    in_xj = mask_arr[:, :, 1]
    in_lake_orig = mask_arr[:, :, 2]

    # 3. Real Natural Earth 10m Rivers & Lakes
    river_mask, lake_mask_ne = render_real_hydrology(meta)
    lake_mask = np.clip(np.maximum(lake_mask_ne, in_lake_orig), 0.0, 1.0)

    # 4. Real Satellite DEM Directional Hillshade (crisp sunlit mountain relief!)
    gy, gx = np.gradient(elev)
    gx *= 0.00145
    gy *= 0.00145
    inv_len = 1.0 / np.sqrt(gx * gx + gy * gy + 1.0)
    nx = -gx * inv_len
    ny = -gy * inv_len
    nz = inv_len
    # Warm NW-W winter sun
    shade = np.clip(nx * -0.58 + ny * -0.44 + nz * 0.68, 0.0, 1.0)
    hillshade = 0.78 + shade * 0.40

    # 5. Perceptual Daylight Lift on Real NASA January Satellite RGB
    # Raw NASA Blue Marble is dark for WebGL; lift midtones cleanly while preserving true winter hues:
    # - Real January snow in NE China, Inner Mongolia, Northern Xinjiang, North China & high peaks -> crisp bright white!
    # - Real Taklamakan / Gobi / Qaidam deserts -> warm golden sand!
    # - Real South China / Hainan / Taiwan evergreen forests -> natural winter emerald-jade!
    lifted = np.power(np.clip(sat, 1e-4, 1.0), 0.57) * 1.08 + 0.045
    lifted = np.clip(lifted, 0.0, 1.0)

    # Gentle natural saturation boost so forests, golden deserts & winter snow have crisp separation
    luma = lifted[:, :, 0] * 0.299 + lifted[:, :, 1] * 0.587 + lifted[:, :, 2] * 0.114
    lifted = np.clip(luma[:, :, None] + (lifted - luma[:, :, None]) * 1.18, 0.0, 1.0)

    # Coordinate grids for realistic deep-winter enhancement on northern/high-altitude winter zones
    lat_grid = np.linspace(meta["latMax"], meta["latMin"], OUT_H, dtype=np.float32)[:, None]
    lon_grid = np.linspace(meta["lonMin"], meta["lonMax"], OUT_W, dtype=np.float32)[None, :]

    def smoothstep(e0, e1, x):
        t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    # Deep-winter snow enhancement (respects NASA real snow + reinforces January snow across North/NE/Xinjiang/high peaks,
    # while keeping Tarim Desert golden sand & South China / Hainan / Taiwan lush evergreen!)
    # Detect natural NASA snow pixels (already bright & low-saturation in January satellite)
    sat_chroma = np.max(sat, axis=2) - np.min(sat, axis=2)
    nasa_snow = smoothstep(0.32, 0.62, np.mean(sat, axis=2)) * (1.0 - smoothstep(0.10, 0.24, sat_chroma))

    # Realistic deep-January snowline by latitude (North China, Chongli, Qinling, Changbai, Xinjiang, Tibet ridges)
    # South of 31°N (<3400m) stays 100% snow-free evergreen green!
    # Tarim Basin desert core stays authentic golden winter sand (dry rain-shadow)!
    tarim_dry = np.exp(-0.5 * (((lon_grid - 83.4) / 5.4) ** 2 + ((lat_grid - 39.2) / 2.2) ** 2)) * (
        1.0 - smoothstep(1450.0, 2100.0, elev)
    )
    qaidam_dry = np.exp(-0.5 * (((lon_grid - 94.8) / 3.0) ** 2 + ((lat_grid - 37.3) / 1.3) ** 2)) * (
        1.0 - smoothstep(3250.0, 3900.0, elev)
    )
    desert_shield = np.clip(np.maximum(tarim_dry * 1.2, qaidam_dry), 0.0, 1.0)

    # Latitude snowline in deep January:
    # - lat >= 43°N (Heilongjiang, Jilin, Northern Inner Mongolia, Northern Xinjiang): widespread deep-winter snow (>220m)!
    # - lat 36..43°N (Liaoning, Chongli/Beijing mountains, Shanxi, Northern Shaanxi, Hexi, Tianshan): winter snow (>750m..1700m)
    # - lat 31..36°N (Qinling, Dabie, Western Sichuan, Qinghai-Tibet): winter snow (>1800m..3800m)
    # - lat < 31°N (Yangtze south, Guangdong, Guangxi, Fujian, Hainan, Taiwan): ZERO lowland snow (>3900m only)!
    snow_line = np.where(
        lat_grid >= 43.0,
        220.0 + (48.0 - np.clip(lat_grid, 43.0, 48.0)) * 55.0,
        np.where(
            lat_grid >= 35.5,
            520.0 + (43.0 - lat_grid) * 195.0,
            np.where(
                lat_grid >= 30.0,
                1980.0 + (35.5 - lat_grid) * 350.0,
                4200.0,
            ),
        ),
    )
    # Northeast & Northern Xinjiang plains get real deep-winter snow blanket
    ne_snow_belt = smoothstep(40.2, 43.5, lat_grid) * smoothstep(115.5, 121.0, lon_grid) * 0.85
    north_xj_snow = in_xj * smoothstep(42.5, 45.5, lat_grid) * 0.72
    topo_snow = smoothstep(snow_line, snow_line + 750.0, elev)

    deep_winter_snow = np.clip(
        np.maximum.reduce([nasa_snow, topo_snow * 0.92, ne_snow_belt, north_xj_snow]) * (1.0 - desert_shield * 0.85),
        0.0,
        1.0,
    )
    # Keep South China (< 30.5°N & elev < 3600m) completely snow-free evergreen!
    south_green_zone = (1.0 - smoothstep(29.0, 32.0, lat_grid)) * (1.0 - smoothstep(3300.0, 4100.0, elev))
    deep_winter_snow *= 1.0 - south_green_zone

    # Crisp clean winter snow tint (bright alpine snow white with subtle cool glacier shadow)
    snow_rgb = np.stack(
        [
            np.full((OUT_H, OUT_W), 0.91, dtype=np.float32),
            np.full((OUT_H, OUT_W), 0.94, dtype=np.float32),
            np.full((OUT_H, OUT_W), 0.98, dtype=np.float32),
        ],
        axis=2,
    )
    # Blend snow gracefully so forest texture & terrain relief still read underneath!
    color = lifted * (1.0 - deep_winter_snow[:, :, None] * 0.78) + snow_rgb * (deep_winter_snow[:, :, None] * 0.78)

    # Apply crisp 3D DEM hillshade to land
    color = np.clip(color * hillshade[:, :, None], 0.0, 1.0)

    # 6. Composite Real Rivers & Lakes (frozen ice-blue in deep-winter north, rich sapphire blue in central/south!)
    north_freeze = smoothstep(37.5, 44.5, lat_grid) + smoothstep(3800.0, 4600.0, elev) * 0.75
    north_freeze = np.clip(north_freeze, 0.0, 1.0)

    # River color: deep river sapphire in south -> crisp glacial ice-blue in frozen north
    river_r = 0.14 * (1.0 - north_freeze) + 0.42 * north_freeze
    river_g = 0.44 * (1.0 - north_freeze) + 0.68 * north_freeze
    river_b = 0.74 * (1.0 - north_freeze) + 0.88 * north_freeze
    river_rgb = np.stack([river_r, river_g, river_b], axis=2)

    # Lake color: vivid sapphire in temperate/south -> shimmering frozen alpine azure in north/Tibet
    lake_r = 0.11 * (1.0 - north_freeze) + 0.36 * north_freeze
    lake_g = 0.42 * (1.0 - north_freeze) + 0.66 * north_freeze
    lake_b = 0.76 * (1.0 - north_freeze) + 0.90 * north_freeze
    lake_rgb = np.stack([lake_r, lake_g, lake_b], axis=2)

    china_clip = smoothstep(0.15, 0.45, in_china)
    r_alpha = (river_mask * 0.88 * china_clip)[:, :, None]
    color = color * (1.0 - r_alpha) + river_rgb * r_alpha

    l_alpha = (lake_mask * 0.94 * china_clip)[:, :, None]
    color = color * (1.0 - l_alpha) + lake_rgb * l_alpha

    # 6b. Build ultra-smooth 4x supersampled (8192x6144 -> 2048x1536) anti-aliased China vector cutout mask
    # directly from china_atlas.json (34 provinces incl. Hainan, Taiwan, HK, Macau, Diaoyu) + extract exact
    # outward-oriented outer boundary segments for a zero-jaggie 3D architectural pedestal skirt!
    atlas = json.loads((DATA_DIR / "china_atlas.json").read_text(encoding="utf-8"))
    ss_mask = 4
    mw_hi, mh_hi = OUT_W * ss_mask, OUT_H * ss_mask
    vec_mask_hi = Image.new("L", (mw_hi, mh_hi), 0)
    vm_draw = ImageDraw.Draw(vec_mask_hi)

    lon_min, lon_max = meta["lonMin"], meta["lonMax"]
    lat_min, lat_max = meta["latMin"], meta["latMax"]

    for prov in atlas.get("provinces", []):
        for ring in prov.get("rings", []):
            if len(ring) < 3:
                continue
            pts = [
                (
                    (pt[0] - lon_min) / (lon_max - lon_min) * (mw_hi - 1),
                    (lat_max - pt[1]) / (lat_max - lat_min) * (mh_hi - 1),
                )
                for pt in ring
            ]
            vm_draw.polygon(pts, fill=255)

    # Anti-aliased 2K cutout mask
    mask_2k_im = vec_mask_hi.resize((OUT_W, OUT_H), Image.LANCZOS)
    mask_2k_path = DATA_DIR / "china_relief_mask_2k.png"
    mask_2k_im.save(mask_2k_path, format="PNG", optimize=True)
    mask_2k = np.array(mask_2k_im, dtype=np.float32) / 255.0
    print(f"Saved {mask_2k_path} ({OUT_W}x{OUT_H}, {mask_2k_path.stat().st_size / 1024:.1f} KB)")

    # Extract exact outer national border & coastline segments (excluding internal province-to-province borders!)
    # Check both perpendicular sides of each segment on the 2K mask (slightly faster than 8K and exact to 0.03 deg)
    mask_2k_bin = mask_2k > 0.45
    outer_segments = []
    probe_deg = 0.045

    def is_inside_china(lo: float, la: float) -> bool:
        if lo < lon_min or lo > lon_max or la < lat_min or la > lat_max:
            return False
        ix = int(round((lo - lon_min) / (lon_max - lon_min) * (OUT_W - 1)))
        iy = int(round((lat_max - la) / (lat_max - lat_min) * (OUT_H - 1)))
        return bool(mask_2k_bin[iy, ix])

    for prov in atlas.get("provinces", []):
        for ring in prov.get("rings", []):
            if len(ring) < 3:
                continue
            for i in range(len(ring) - 1):
                lo0, la0 = ring[i]
                lo1, la1 = ring[i + 1]
                # Skip South China Sea micro-islands below relief DEM latMin (handled separately by 3D SCS archipelagos)
                if la0 < lat_min + 0.02 and la1 < lat_min + 0.02:
                    continue
                dlo = lo1 - lo0
                dla = la1 - la0
                seg_len = math.hypot(dlo, dla)
                if seg_len < 1e-5:
                    continue
                # Unit normal to segment in (lon, lat)
                nlo = -dla / seg_len
                nla = dlo / seg_len
                mlo = 0.5 * (lo0 + lo1)
                mla = 0.5 * (la0 + la1)
                side_a = is_inside_china(mlo + nlo * probe_deg, mla + nla * probe_deg)
                side_b = is_inside_china(mlo - nlo * probe_deg, mla - nla * probe_deg)
                if side_a != side_b:
                    # Orient segment so (lo0->lo1) always has OUTSIDE on the right-hand side for consistent outward 3D skirt normals
                    if side_a:
                        outer_segments.append([round(lo0, 4), round(la0, 4), round(lo1, 4), round(la1, 4)])
                    else:
                        outer_segments.append([round(lo1, 4), round(la1, 4), round(lo0, 4), round(la0, 4)])

    outer_path = DATA_DIR / "china_outer_border.json"
    outer_path.write_text(json.dumps({"segments": outer_segments}, separators=(",", ":")), encoding="utf-8")
    print(f"Saved {outer_path} ({len(outer_segments)} outer border segments, {outer_path.stat().st_size / 1024:.1f} KB)")

    # Bleed land colors 10px outward across the vector border so GPU bilinear filtering along
    # the anti-aliased 2K alpha cutout NEVER pulls in dark ocean pixels (zero dark coastline halo!)
    valid = mask_2k > 0.55
    bled = color.copy()
    for _ in range(10):
        # 4-neighbor average dilation into invalid pixels
        v_f = valid.astype(np.float32)
        acc = np.zeros_like(bled)
        cnt = np.zeros((OUT_H, OUT_W), dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            shifted_v = np.roll(np.roll(v_f, dy, axis=0), dx, axis=1)
            shifted_c = np.roll(np.roll(bled, dy, axis=0), dx, axis=1)
            acc += shifted_c * shifted_v[:, :, None]
            cnt += shifted_v
        fill_mask = (~valid) & (cnt > 0.5)
        if not np.any(fill_mask):
            break
        bled[fill_mask] = acc[fill_mask] / cnt[fill_mask, None]
        valid = valid | fill_mask

    # Keep bled land colors cleanly across border margin; ocean outside margin is clean blue
    ocean_rgb = np.array([22 / 255.0, 50 / 255.0, 82 / 255.0], dtype=np.float32)
    final = np.where(valid[:, :, None], bled, ocean_rgb[None, None, :])

    out_u8 = np.clip(final * 255.0, 0, 255).astype(np.uint8)
    out_im = Image.fromarray(out_u8, mode="RGB")
    out_path = DATA_DIR / "china_relief_albedo.png"
    out_im.save(out_path, format="PNG", optimize=True)
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Saved {out_path} ({OUT_W}x{OUT_H}, {size_mb:.2f} MB)")

    # Print sanity RGB averages for key regions
    for name, lo, la in [
        ("Heilongjiang (Harbin)", 126.6, 45.8),
        ("Altay (Jiangjunshan)", 88.15, 47.83),
        ("Taklamakan Desert", 83.0, 39.2),
        ("Chongli / North China", 115.4, 40.9),
        ("Qinghai Lake", 100.2, 36.9),
        ("Guangdong (South)", 113.3, 23.5),
        ("Taiwan (Center)", 121.0, 23.7),
    ]:
        px, py = lonlat_to_px(lo, la, meta)
        rgb = out_u8[int(py), int(px)]
        print(f"  {name:24s}: RGB={rgb.tolist()}")


if __name__ == "__main__":
    main()
