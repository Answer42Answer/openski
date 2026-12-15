#!/usr/bin/env python3
"""
Build real-data 3D Global Earth runtime assets for OpenSki (Bright Alpine Winter Edition):
  - Base imagery : Real NASA GIBS BlueMarble_ShadedRelief_Bathymetry (Z3 5120x2560 -> 4096x2048)
  - Snow cover   : Real NASA Terra MODIS L3 Monthly Snow Cover Pct (Jan 2024 North + Jul 2024 South, cloud-free!)
  - Topography   : Real global elevation DEM + ocean water mask
  - Borders      : Natural Earth 50m + Official China Standard Border

Outputs:
  - public/data/earth/earth_albedo.webp
  - public/data/earth/earth_relief.webp  (R=topography, G=ocean mask, B=real winter snowpack)
  - public/data/earth/earth_countries.json
"""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_data" / "earth"
BM_TILES_DIR = RAW_DIR / "gibs_bm_bathy_z3"
SNOW_TILES_DIR = RAW_DIR / "gibs_modis_snow_z2"
OUT_DIR = ROOT / "public" / "data" / "earth"
for d in (RAW_DIR, BM_TILES_DIR, SNOW_TILES_DIR, OUT_DIR):
    d.mkdir(parents=True, exist_ok=True)

SOURCES = {
    "ne_50m_countries.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "earth_topology.png": "https://unpkg.com/three-globe/example/img/earth-topology.png",
    "earth_water.png": "https://unpkg.com/three-globe/example/img/earth-water.png",
}

BM_BATHY_URL = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-01-01/500m/3/{y}/{x}.jpg"
MODIS_SNOW_URL = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct/default/{date}/2km/2/{y}/{x}.png"


def download_cached(filename: str, url: str) -> Path:
    dest = RAW_DIR / filename
    if dest.exists() and dest.stat().st_size > 10_000:
        return dest
    print(f"  [fetch] {filename} <- {url}")
    r = requests.get(url, timeout=60, headers={"User-Agent": "OpenSki-EarthBuilder/3.0"})
    r.raise_for_status()
    dest.write_bytes(r.content)
    return dest


def fetch_bm_bathy_tile(x: int, y: int) -> tuple[int, int, Image.Image]:
    cache = BM_TILES_DIR / f"z3_{y}_{x}.jpg"
    if cache.exists() and cache.stat().st_size > 500:
        return x, y, Image.open(cache).convert("RGB")
    r = requests.get(BM_BATHY_URL.format(x=x, y=y), timeout=30, headers={"User-Agent": "OpenSki-EarthBuilder/3.0"})
    r.raise_for_status()
    cache.write_bytes(r.content)
    return x, y, Image.open(BytesIO(r.content)).convert("RGB")


def fetch_modis_snow_tile(date: str, x: int, y: int) -> tuple[int, int, Image.Image]:
    cache = SNOW_TILES_DIR / f"{date}_z2_{y}_{x}.png"
    if cache.exists() and cache.stat().st_size > 200:
        return x, y, Image.open(cache).convert("RGBA")
    r = requests.get(MODIS_SNOW_URL.format(date=date, x=x, y=y), timeout=30, headers={"User-Agent": "OpenSki-EarthBuilder/3.0"})
    r.raise_for_status()
    cache.write_bytes(r.content)
    return x, y, Image.open(BytesIO(r.content)).convert("RGBA")


def decode_modis_snow_pct(rgba: np.ndarray) -> np.ndarray:
    """
    Decode NASA GIBS MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct RGBA into [0..1] snow fraction:
      - A == 0 -> 0.0 (no snow / ocean / polar night handled separately)
      - R == 255, G == 0, B == 0, A == 255 -> 1.00 (100% snowpack)
      - R == 240, A == 255 -> G ramps from 240 (1%) down to 120 (99%)
    """
    r = rgba[..., 0].astype(np.float32)
    g = rgba[..., 1].astype(np.float32)
    a = rgba[..., 3].astype(np.float32)
    is_vis = a > 128.0
    full_snow = is_vis & (r > 250.0) & (g < 10.0)
    ramp_snow = is_vis & (~full_snow)
    pct = np.zeros(r.shape, dtype=np.float32)
    pct[full_snow] = 1.0
    pct[ramp_snow] = np.clip((242.0 - g[ramp_snow]) / 122.0, 0.14, 0.99)
    return pct


def build_modis_snow_grid(date: str) -> np.ndarray:
    """Fetch 5x3=15 Z2 2km tiles (72 deg/tile -> exact 2560x1280 equirectangular grid after bottom 256px crop)."""
    tasks = [(date, x, y) for y in range(3) for x in range(5)]
    canvas = Image.new("RGBA", (5 * 512, 3 * 512))
    with ThreadPoolExecutor(max_workers=10) as ex:
        for x, y, tile in ex.map(lambda t: fetch_modis_snow_tile(*t), tasks):
            canvas.paste(tile, (x * 512, y * 512))
    arr = np.asarray(canvas)[:1280, :2560]
    return decode_modis_snow_pct(arr)


def build_earth_textures():
    print("\n1. Fetching NASA GIBS BlueMarble_ShadedRelief_Bathymetry (Z3, 50 tiles)...")
    RESAMPLE_LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
    RESAMPLE_BILINEAR = getattr(Image, "Resampling", Image).BILINEAR

    bm_canvas = Image.new("RGB", (5120, 2560))
    bm_tasks = [(x, y) for y in range(5) for x in range(10)]
    with ThreadPoolExecutor(max_workers=12) as ex:
        for x, y, tile in ex.map(lambda t: fetch_bm_bathy_tile(*t), bm_tasks):
            bm_canvas.paste(tile, (x * 512, y * 512))

    print("2. Fetching REAL NASA Terra MODIS Monthly Snow Cover (Jan 2024 North + Jul 2024 South)...")
    snow_jan = build_modis_snow_grid("2024-01-01")
    snow_jul = build_modis_snow_grid("2024-07-01")

    # Combine Northern Hemisphere January snow + Southern Hemisphere July snow seamlessly at the equator
    lat_snow = np.linspace(90.0, -90.0, snow_jan.shape[0], dtype=np.float32)[:, None]
    north_mask = np.clip((lat_snow + 8.0) / 16.0, 0.0, 1.0)
    snow_combined = snow_jan * north_mask + snow_jul * (1.0 - north_mask)

    # Upsample & gently anti-alias MODIS 2km snowpack to 4096x2048
    target_w, target_h = 4096, 2048
    snow_img_u8 = Image.fromarray(np.clip(snow_combined * 255.0, 0, 255).astype(np.uint8), mode="L")
    # Small 1-px max filter bridges narrow coastal snow belts (like Hokkaido / Norway fjords) onto coastline cleanly
    snow_img_u8 = snow_img_u8.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(radius=1.2))
    snow_4k = np.asarray(snow_img_u8.resize((target_w, target_h), RESAMPLE_BILINEAR), dtype=np.float32) / 255.0

    # Load real topography & ocean mask
    topo = Image.open(download_cached("earth_topology.png", SOURCES["earth_topology.png"])).convert("L")
    water = Image.open(download_cached("earth_water.png", SOURCES["earth_water.png"])).convert("L")
    bm_arr = np.asarray(bm_canvas.resize((target_w, target_h), RESAMPLE_LANCZOS), dtype=np.float32) / 255.0
    topo_4k = np.asarray(topo.resize((target_w, target_h), RESAMPLE_BILINEAR), dtype=np.float32) / 255.0
    water_4k = np.asarray(water.resize((target_w, target_h), RESAMPLE_BILINEAR), dtype=np.float32) / 255.0

    is_ocean = np.clip(water_4k, 0.0, 1.0)
    is_land = 1.0 - is_ocean

    lat_4k = np.linspace(90.0, -90.0, target_h, dtype=np.float32)[:, None]
    # Arctic polar-night land (> 64N) and Antarctica (< -62S) are 100% winter snow/ice
    polar_snow = (
        np.clip((lat_4k - 63.0) / 6.0, 0.0, 1.0) * 0.96
        + np.clip((-lat_4k - 60.0) / 6.0, 0.0, 1.0) * 0.98
    )
    # High alpine mountain peaks (> 2200m) in mid/high latitudes get crisp snow-cap definition
    alpine_cap = np.clip((topo_4k - 0.24) * 2.2, 0.0, 0.85) * np.clip((np.abs(lat_4k) - 24.0) / 14.0, 0.0, 1.0)

    # Master real winter snow coverage on land (0..1)
    snow_land = np.clip(np.maximum(np.maximum(snow_4k, polar_snow), alpine_cap), 0.0, 1.0) * is_land
    # Boost visibility of partial snow cover (30-100%) so real ski zones look unmistakably wintery
    snow_vis = np.power(snow_land, 0.68)

    # Compute crisp topographic hillshade from real DEM so snowy mountain ranges look sculpted & 3D, never flat!
    gy, gx = np.gradient(topo_4k)
    hillshade = np.clip(0.92 + (-gx * 3.8 - gy * 3.2), 0.72, 1.12)[..., None]

    # BRIGHT, CRISP DAYLIGHT ALPINE EARTH GRADING:
    # 1. Land base: brighten & clean up midtones so green/tan/alpine biomes are luminous and crisp (never dark/muddy!)
    land_base = np.power(np.clip(bm_arr, 0.0, 1.0), 0.68) * 1.16
    # Subtle winter frost desaturation on cold high-latitude non-snow edges
    cold_lat = np.clip((np.abs(lat_4k) - 34.0) / 24.0, 0.0, 0.35)[..., None]
    land_luma = (land_base[..., 0:1] * 0.3 + land_base[..., 1:2] * 0.59 + land_base[..., 2:3] * 0.11)
    land_base = land_base * (1.0 - cold_lat) + (land_luma * 1.08 + 0.06) * cold_lat

    # Snow color: luminous crisp alpine powder white with delicate cool sky-blue valley tint via hillshade
    snow_tint = np.array([0.94, 0.97, 1.00], dtype=np.float32) * hillshade
    land_winter = land_base * (1.0 - snow_vis[..., None] * 0.88) + np.clip(snow_tint, 0.0, 1.0) * (snow_vis[..., None] * 0.88)
    land_winter = np.clip(land_winter, 0.0, 1.0)

    # 2. Ocean: vibrant sunlit cerulean-azure bathymetry (bright, airy, crystal clear — NEVER dark black!)
    ocean_lifted = np.power(np.clip(bm_arr, 0.0, 1.0), 0.62)
    ocean_bright = np.stack([
        ocean_lifted[..., 0] * 0.58 + 0.10,
        ocean_lifted[..., 1] * 0.86 + 0.25,
        ocean_lifted[..., 2] * 1.05 + 0.44,
    ], axis=-1)
    ocean_bright = np.clip(ocean_bright, 0.0, 1.0)

    blended = ocean_bright * is_ocean[..., None] + land_winter * is_land[..., None]
    out_albedo = Image.fromarray(np.clip(blended * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    out_albedo = ImageEnhance.Contrast(out_albedo).enhance(1.04)

    albedo_out_path = OUT_DIR / "earth_albedo.webp"
    out_albedo.save(albedo_out_path, format="WEBP", quality=86, method=5)
    print(f"  Wrote {albedo_out_path.name}: {out_albedo.size}, {albedo_out_path.stat().st_size:,} bytes")

    # Pack earth_relief.webp (2048x1024): R=topography, G=ocean mask, B=real MODIS winter snowpack
    relief_w, relief_h = 2048, 1024
    topo_r = np.asarray(topo.resize((relief_w, relief_h), RESAMPLE_LANCZOS), dtype=np.float32)
    water_r = np.asarray(water.resize((relief_w, relief_h), RESAMPLE_LANCZOS), dtype=np.float32)
    snow_r = np.asarray(
        Image.fromarray(np.clip(snow_vis * 255.0, 0, 255).astype(np.uint8), mode="L").resize((relief_w, relief_h), RESAMPLE_LANCZOS),
        dtype=np.float32,
    )
    packed = np.stack([
        np.clip(topo_r, 0, 255).astype(np.uint8),
        np.clip(water_r, 0, 255).astype(np.uint8),
        np.clip(snow_r, 0, 255).astype(np.uint8),
    ], axis=-1)
    relief_out_path = OUT_DIR / "earth_relief.webp"
    Image.fromarray(packed, mode="RGB").save(relief_out_path, format="WEBP", quality=84, method=5)
    print(f"  Wrote {relief_out_path.name}: {(relief_w, relief_h)}, {relief_out_path.stat().st_size:,} bytes")

    def check(label, lon, lat):
        x = int((lon + 180.0) / 360.0 * (target_w - 1))
        y = int((90.0 - lat) / 180.0 * (target_h - 1))
        rgb = (blended[y, x] * 255).astype(int)
        print(f"    {label:24s} ({lon:6.1f}, {lat:5.1f}) -> RGB={rgb.tolist()} snow={snow_vis[y, x]:.2f}")

    print("  Spot-check REAL NASA MODIS winter snowpack & brightness:")
    check("Xinjiang Altay", 88.2, 47.8)
    check("Chongli Hebei", 115.4, 40.9)
    check("Jilin Beidahu", 126.6, 43.4)
    check("Japan Hokkaido", 142.5, 43.4)
    check("Swiss Alps Zermatt", 7.7, 46.0)
    check("Norway Hemsedal", 8.5, 60.9)
    check("Canada Whistler", -122.9, 50.1)
    check("US Colorado Aspen", -106.8, 39.2)
    check("NZ Southern Alps", 170.1, -43.6)
    check("Chile Andes", -70.2, -33.4)
    check("Pacific Ocean", -150.0, 0.0)


if __name__ == "__main__":
    build_earth_textures()
    print("\nDone! Bright NASA MODIS Winter Earth textures ready.")
