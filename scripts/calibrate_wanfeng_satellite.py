#!/usr/bin/env python3
"""Estimate piste width classes from Sentinel-2 L2A B03 (10 m).

Optional offline preparation before build_jilin_wanfeng.py. Needs NumPy,
SciPy, pyproj and rasterio. Only cropped windows are cached under raw_data/.
The checked-in report and two display rasters make this step optional.
"""
import json
import math
import warnings
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public/data/resorts/jl_wanfeng"
CACHE = ROOT / "raw_data/wanfeng_sat"
REPORT = Path(__file__).with_name("wanfeng_sentinel.json")
WINTER = ("20250124", "20250213", "20260104", "20260203", "20260213")
DISPLAY = ("20260213", "20261125")
SIDE = 3200  # meters, north up
OFFSETS = np.arange(-70, 71, 2)  # interpolation step, native resolution is 10 m
CRS = Transformer.from_crs(4326, 32652, always_xy=True)


def source(date):
    sensor = "S2B" if date.startswith("20260") else "S2C"
    return (f"sentinel-s2-l2a-cogs/52/T/BM/{date[:4]}/{int(date[4:6])}/"
            f"{sensor}_52TBM_{date}_0_L2A/B03.tif")


def read_band(date):
    path = CACHE / f"{date}_green.tif"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        # The same public S3 object is available through both endpoint styles.
        for host in ("sentinel-cogs.s3.us-west-2.amazonaws.com", "s3.us-west-2.amazonaws.com/sentinel-cogs"):
            try:
                with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="35",
                                  GDAL_HTTP_MAX_RETRY="2", GDAL_HTTP_RETRY_DELAY="2"):
                    with rasterio.open(f"https://{host}/{source(date)}") as ds:
                        i, j = ds.index(*CRS.transform(LON, LAT))
                        win = rasterio.windows.Window(j - 261, i - 261, 522, 522)
                        band, transform = ds.read(1, window=win), ds.window_transform(win)
                        if ds.crs.to_epsg() != 32652 or ds.res != (10, 10):
                            raise ValueError("Unexpected Sentinel grid")
                break
            except rasterio.errors.RasterioError:
                if host.startswith("s3."):
                    raise
        with rasterio.open(path, "w", driver="GTiff", height=522, width=522, count=1, dtype="uint16",
                           transform=transform, crs="EPSG:32652", compress="deflate") as out:
            out.write(band, 1)
    with rasterio.open(path) as ds:
        if ds.crs.to_epsg() != 32652 or ds.res != (10, 10):
            raise ValueError("Incompatible cached window")
        return ds.read(1).astype(float), ds.transform


def sample(band, x, z):
    values, transform = band
    # Invert the OpenSki tangent plane, then account for UTM grid convergence.
    e, n = CRS.transform(LON + x / (111320 * math.cos(math.radians(LAT))), LAT - z / 111320)
    col, row = ~transform * (e, n)
    return map_coordinates(values, [row - 0.5, col - 0.5], order=1)


def measure(profiles):
    # Full width at half contrast, using a separate background on each side.
    v = gaussian_filter1d(profiles, 1, axis=-1)
    mid = len(OFFSETS) // 2
    peak = v[:, mid - 6:mid + 7].max(axis=1)
    left, right = v[:, mid::-1], v[:, mid:]
    bg = [np.percentile(side[:, -16:], 20, axis=1) for side in (left, right)]
    a, b = [np.argmax(side < ((peak + base) / 2)[:, None], axis=1)
            for side, base in zip((left, right), bg)]
    width = (a + b - 1) * 2
    contrast = peak - np.maximum(*bg)
    good = ((peak > 2800) & (contrast > np.maximum(0.26 * peak, 1000))
            & (a > 0) & (b > 0) & (width >= 14) & (width <= 78))
    return np.where(good, width, np.nan), np.where(good, b - a, np.nan)


def estimate(points, others, bands):
    # Endpoints and junctions cannot establish the width of one piste.
    center = points[2:-2]
    tangent = points[4:] - points[:-4]
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    normal = np.stack([-tangent[:, 1], tangent[:, 0]], axis=1)
    xy = center[:, None, :] + normal[:, None, :] * OFFSETS[None, :, None]
    obs = np.array([measure(sample(b, xy[:, :, 0], xy[:, :, 1])) for b in bands])
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message="All-NaN slice encountered")
        widths, offsets = np.nanmedian(obs, axis=0)
        spread = np.nanmedian(abs(obs[:, 0] - widths), axis=0)
    valid = ((cKDTree(others).query(center)[0] >= 40) & (np.isfinite(obs[:, 0]).sum(axis=0) >= 3)
             & (spread <= 7) & (abs(offsets) <= 14))
    n = int(valid.sum())
    if n < max(12, 0.4 * len(center)):
        return None
    q1, median, q3 = np.percentile(widths[valid], [25, 50, 75])
    # Only narrow the default 36 m corridor when at least four dates agree.
    dates = [row[valid & np.isfinite(row)] for row in obs[:, 0]]
    narrow = sum(len(v) >= 6 and np.median(v) < 32 for v in dates)
    width = (25 if median < 27.5 else 30) if median <= 30 and narrow >= 4 else 36
    return dict(samples=n, middle50M=[float(q1), float(q3)], medianM=float(median), modelM=width)


def main():
    data = json.loads((PUBLIC / "resort_data.json").read_text())
    paths = {t["code"]: np.array(t["points"])[:, [0, 2]] for t in data["trails"]}
    bands = {d: read_band(d) for d in sorted(set(WINTER + DISPLAY))}
    results = {}
    for code, points in sorted(paths.items()):
        others = np.concatenate([p for c, p in paths.items() if c != code])
        result = estimate(points, others, [bands[d] for d in WINTER])
        if result:
            results[code] = result
            print(code, result)
    # Export small, georeferenced-by-extent display grids. The comparison
    # includes early season separately. It does not affect width estimates.
    axis = np.arange(-SIDE / 2 + 5, SIDE / 2, 10)
    grids = []
    for date in DISPLAY:
        v = sample(bands[date], *np.meshgrid(axis, axis))
        lo, hi = np.percentile(v, [2, 97])
        grid = np.uint8(np.clip((v - lo) / (hi - lo), 0, 1) * 255)
        name = f"sentinel_{date}.png"
        with rasterio.Env(GDAL_PAM_ENABLED="NO"), rasterio.open(
                PUBLIC / name, "w", driver="PNG", height=len(axis), width=len(axis),
                count=1, dtype="uint8", transform=rasterio.transform.from_origin(-SIDE/2, SIDE/2, 10, 10)) as out:
            out.write(grid, 1)
        grids.append(dict(date=f"{date[:4]}-{date[4:6]}-{date[6:]}", path=f"/data/resorts/jl_wanfeng/{name}"))
    report = dict(dates=WINTER, widths=results, satellite=dict(sideM=SIDE, layers=grids))
    REPORT.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    meta = json.loads((PUBLIC / "terrain_meta.json").read_text())
    LON, LAT = meta["originLon"], meta["originLat"]
    main()
