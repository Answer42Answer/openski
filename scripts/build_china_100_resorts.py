#!/usr/bin/env python3
"""
Stage B: Compile, calibrate, and bake ~90+ real-OSM-verified Chinese outdoor ski resorts
into full Dec-13 OpenSki format:
  - heightmap.bin + terrain_meta.json (Z14 AWS Terrarium DEM)
  - outer_vista_dem.bin + outer_vista_meta.json + ridge_mesh.bin + slopes.jpg (Z11 56 km horizon)
  - resort_data.json (measured OSM pistes & aerialways, isotonic monotonic profiles, DEM landmarks)
  - city_data.json (measured OSM buildings, surrounding villages/towns/cities, roads, rivers)
  - terrain_splat.png (RGBA pistes / scree rock / real OSM+treeline forest / urban+water)
  - winter_cover.bin (1360x1360 gzipped winter snow / forest / urban / aspect landcover mask)
  - sources.json (transparent provenance & cross-verification manifest)
  - china_atlas.json registration (promotes curated resorts from plannedResorts -> activeResorts)
"""
import gzip, json, math, os, re, subprocess, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def bilinear_sample(grid: np.ndarray, ys: np.ndarray, xs: np.ndarray) -> np.ndarray:
    """Fast vectorized pure-NumPy bilinear sampler matching scipy.ndimage.map_coordinates(order=1)."""
    h, w = grid.shape
    ys = np.clip(ys, 0.0, h - 1.00001)
    xs = np.clip(xs, 0.0, w - 1.00001)
    y0 = ys.astype(np.int32)
    x0 = xs.astype(np.int32)
    fy = ys - y0
    fx = xs - x0
    return (
        grid[y0, x0] * (1.0 - fx) * (1.0 - fy)
        + grid[y0, x0 + 1] * fx * (1.0 - fy)
        + grid[y0 + 1, x0] * (1.0 - fx) * fy
        + grid[y0 + 1, x0 + 1] * fx * fy
    )


def gaussian_blur_2d(arr: np.ndarray, sigma: float) -> np.ndarray:
    """Fast separable pure-NumPy 2D Gaussian filter."""
    if sigma <= 0.05:
        return arr.astype(np.float32)
    rad = max(1, int(math.ceil(sigma * 3.0)))
    k = np.exp(-0.5 * (np.arange(-rad, rad + 1, dtype=np.float32) / sigma) ** 2)
    k /= k.sum()
    tmp = np.pad(arr.astype(np.float32), ((0, 0), (rad, rad)), mode="edge")
    out_x = sum(k[i] * tmp[:, i : i + arr.shape[1]] for i in range(len(k)))
    tmp2 = np.pad(out_x, ((rad, rad), (0, 0)), mode="edge")
    return sum(k[i] * tmp2[i : i + arr.shape[0], :] for i in range(len(k)))


def isotonic_decreasing(y: np.ndarray) -> np.ndarray:
    """Exact O(N) Pool Adjacent Violators (PAV) monotonic non-increasing L2 regression."""
    vals = []
    weights = []
    for v in y:
        vals.append(float(v))
        weights.append(1)
        while len(vals) >= 2 and vals[-2] < vals[-1]:
            w = weights[-2] + weights[-1]
            m = (vals[-2] * weights[-2] + vals[-1] * weights[-1]) / w
            vals[-2] = m
            weights[-2] = w
            vals.pop()
            weights.pop()
    out = np.empty(len(y), dtype=np.float64)
    idx = 0
    for v, w in zip(vals, weights):
        out[idx : idx + w] = v
        idx += w
    return out


def repair_void_pixels(grid: np.ndarray, thresh: float) -> np.ndarray:
    """Fast pure-NumPy outlier/void repair using local 3x3 neighbor median."""
    pad = np.pad(grid, 1, mode="edge")
    stack = np.stack([
        pad[:-2, :-2], pad[:-2, 1:-1], pad[:-2, 2:],
        pad[1:-1, :-2], pad[1:-1, 1:-1], pad[1:-1, 2:],
        pad[2:, :-2], pad[2:, 1:-1], pad[2:, 2:],
    ], axis=0)
    med = np.median(stack, axis=0)
    bad = (grid < -30.0) | (np.abs(grid - med) > thresh)
    if bad.any():
        grid = np.where(bad, med, grid)
    return grid


def poly_oriented_box(p: np.ndarray):
    """Pure-NumPy oriented bounding box from polygon ring (returns cx, cz, w, d, ang, area)."""
    ring = p[:-1] if len(p) > 3 and np.allclose(p[0], p[-1]) else p
    if len(ring) < 3:
        return None
    # Shoelace area
    x, z = ring[:, 0], ring[:, 1]
    area = 0.5 * abs(float(np.dot(x, np.roll(z, -1)) - np.dot(z, np.roll(x, -1))))
    if area < 24.0 or area > 90000.0:
        return None
    cx, cz = float(x.mean()), float(z.mean())
    # Longest edge orientation
    edges = np.diff(np.vstack([ring, ring[0]]), axis=0)
    lens = np.hypot(edges[:, 0], edges[:, 1])
    k = int(np.argmax(lens))
    dx, dz = float(edges[k, 0]), float(edges[k, 1])
    ang = math.atan2(-dz, dx)
    ca, sa = math.cos(-math.atan2(dz, dx)), math.sin(-math.atan2(dz, dx))
    rx = (x - cx) * ca - (z - cz) * sa
    rz = (x - cx) * sa + (z - cz) * ca
    w_dim = float(np.clip(rx.max() - rx.min(), 5.0, 95.0))
    d_dim = float(np.clip(rz.max() - rz.min(), 5.0, 95.0))
    return cx, cz, w_dim, d_dim, ang, area


def clip_polyline_to_box(p: np.ndarray, lim: float):
    """Split polyline into contiguous in-bounds segments inside [-lim, lim]^2."""
    segs = []
    cur = []
    for pt in p:
        if abs(pt[0]) <= lim and abs(pt[1]) <= lim:
            cur.append(pt)
        else:
            if len(cur) >= 2:
                segs.append(np.array(cur, dtype=float))
            cur = []
    if len(cur) >= 2:
        segs.append(np.array(cur, dtype=float))
    return segs

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_xinjiang_atlas_and_resorts import normalize_diff
from calibrate_xinjiang_trails_and_lifts import finalize_trail_metrics

BASE = ROOT / "raw_data/china100"
MANIFEST = json.loads((BASE / "manifest.json").read_text(encoding="utf-8"))
TILES_DIR = BASE / "tiles"
OSM_DIR = BASE / "osm"
CLIMATE_DIR = BASE / "climate"
SURVEYS_DIR = BASE / "surveys"
SURVEYS_DIR.mkdir(parents=True, exist_ok=True)

DATA = ROOT / "public/data"
ATLAS = DATA / "china_atlas.json"

EXISTING_TILE_DIRS = [
    TILES_DIR,
    ROOT / "raw_data/dem_tiles_z14",
    ROOT / "raw_data/dem_tiles_z11",
    ROOT / "raw_data/northeast",
]


def dump(path: Path, value):
    path.write_text(
        json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def find_tile(z, i, j):
    name = f"{z}_{i}_{j}.png"
    for d in EXISTING_TILE_DIRS:
        p = d / name
        if p.exists() and p.stat().st_size > 100:
            return p
    raise FileNotFoundError(f"Missing tile {name}")


def axis_xy(lon, lat, z, size_m, n):
    d = np.linspace(-size_m / 2, size_m / 2, n) / 111320.0
    xs = (lon + 180.0 + d / math.cos(math.radians(lat))) / 360.0 * (2 ** z) * 256.0
    ys = (1.0 - np.arcsinh(np.tan(np.deg2rad(lat - d))) / np.pi) * (2 ** (z - 1)) * 256.0
    return xs, ys


def sample_dem(lon, lat, z, size_m, n):
    x2, y2 = axis_xy(lon, lat, z, size_m, 2)
    i0, i1 = int((x2[0] - 2) // 256), int((x2[1] + 2) // 256)
    j0, j1 = int((y2[0] - 2) // 256), int((y2[1] + 2) // 256)
    grid = np.empty(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256), dtype="f")
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            p = find_tile(z, i, j)
            rgb = np.asarray(Image.open(p).convert("RGB"), dtype="f")
            ox, oy = (i - i0) * 256, (j - j0) * 256
            grid[oy : oy + 256, ox : ox + 256] = (
                rgb[:, :, 0] * 256.0 + rgb[:, :, 1] + rgb[:, :, 2] / 256.0 - 32768.0
            )
    grid = repair_void_pixels(grid, 28.0 if z == 14 else 120.0)
    x, y = axis_xy(lon, lat, z, size_m, n)
    x -= i0 * 256 + (0.5 if z == 14 else 0.0)
    y -= j0 * 256 + (0.5 if z == 14 else 0.0)
    yy, xx = np.meshgrid(y, x, indexing="ij")
    h = bilinear_sample(grid, yy, xx)
    if z == 14:
        h = gaussian_blur_2d(h, 1.35 if n >= 1000 else 0.85)
    return h


def write_u16_raster(root: Path, filename: str, h: np.ndarray):
    lo, hi = float(h.min()), float(h.max())
    if hi - lo < 1.0:
        hi = lo + 1.0
    np.rint(np.clip((h - lo) * 65535.0 / (hi - lo), 0, 65535)).astype("<u2").tofile(root / filename)
    return dict(gridSize=int(h.shape[0]), minElev=round(lo, 4), maxElev=round(hi, 4))


def compute_winter_sunset_azimuth(lat_deg: float, decl_deg: float = -21.2, alt_deg: float = 6.5) -> float:
    phi = math.radians(lat_deg)
    delta = math.radians(decl_deg)
    alpha = math.radians(alt_deg)
    cos_a = (math.sin(delta) - math.sin(phi) * math.sin(alpha)) / (math.cos(phi) * math.cos(alpha))
    cos_a = max(-1.0, min(1.0, cos_a))
    return round(360.0 - math.degrees(math.acos(cos_a)), 1)


def compass_label(az: float) -> str:
    if az < 228.5:
        return "西南 (SW)"
    if az < 236.25:
        return "西南偏西 (SW)"
    return "西偏南 (WSW)"


def regional_forest_params(prov: str, base_e: float, max_e: float):
    if prov in ("青海省", "西藏自治区") or max_e > 3700:
        return (base_e, min(max_e, 3650), 0.55)
    if prov in ("新疆维吾尔自治区", "甘肃省", "宁夏回族自治区"):
        return (max(base_e, 1100), min(max_e + 20, 3150), 0.72)
    if prov in ("内蒙古自治区",):
        return (base_e, min(max_e + 25, 2200), 0.85)
    if prov in ("黑龙江省", "吉林省", "辽宁省"):
        return (base_e, max_e + 25, 1.15)
    if prov in ("四川省", "云南省", "贵州省", "重庆市", "湖北省", "浙江省", "河南省"):
        return (base_e, min(max_e + 25, 3600), 1.18)
    # Beijing, Hebei, Shanxi, Shaanxi, Shandong, Jiangsu, Tianjin
    return (base_e, min(max_e + 25, 2350), 1.02)


def regional_snow_quality(prov: str, temp_c: float, max_e: float):
    if prov in ("新疆维吾尔自治区",):
        return "新疆高纬干粉雪"
    if prov in ("黑龙江省", "吉林省", "辽宁省"):
        return "东北林间粉雪与机压雪道"
    if prov in ("河北省", "北京市", "天津市", "山西省", "内蒙古自治区"):
        if max_e >= 1900:
            return "华北高原冬奥级干冷机压雪"
        return "华北干冷机压雪道"
    if prov in ("四川省", "云南省", "贵州省", "重庆市"):
        return "西南高山暖阳雪道"
    if prov in ("青海省", "甘肃省", "陕西省"):
        return "西北高山干爽雪道"
    if prov in ("浙江省", "湖北省", "河南省", "江苏省", "山东省"):
        return "华东/华中高山雾凇雪道" if max_e >= 900 else "山地机压造雪雪道"
    return "高山机压雪道"


def load_climate_for(rid: str, lat: float, peak_e: float):
    winters = []
    for y in (2023, 2024, 2025):
        p = CLIMATE_DIR / f"winter-seamless-{y}.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            if rid in d:
                winters.append(d[rid])
    if len(winters) >= 1:
        def mean_clean(field, fallback):
            vals = [v for w in winters for v in (w.get(field) or []) if v is not None and math.isfinite(v)]
            return round(float(np.mean(vals)), 1) if vals else fallback

        dirs = [v for w in winters for v in (w.get("wind_direction_10m_dominant") or []) if v is not None and math.isfinite(v)]
        if dirs:
            th = np.radians(dirs)
            wdir = round(math.degrees(math.atan2(float(np.sin(th).mean()), float(np.cos(th).mean())))) % 360
        else:
            wdir = 305
        return dict(
            typicalTempC=mean_clean("temperature_2m_mean", round(-2.0 - (lat - 30) * 0.45 - peak_e * 0.002, 1)),
            typicalHumidityPct=max(15.0, min(95.0, mean_clean("relative_humidity_2m_mean", 56.0))),
            winterWeather=dict(
                windKmh=mean_clean("wind_speed_10m_mean", 14.0),
                feelsLikeC=mean_clean("apparent_temperature_mean", -9.0),
                pressureHpa=mean_clean("surface_pressure_mean", round(1013.25 * (1 - 2.25577e-5 * peak_e) ** 5.25588, 1)),
                windDirDeg=wdir,
            ),
        )
    # Physical altitude/latitude fallback (only if Open-Meteo missed)
    t_est = round(2.5 - (lat - 28.0) * 0.55 - peak_e * 0.0032, 1)
    p_est = round(1013.25 * (1 - 2.25577e-5 * peak_e) ** 5.25588, 1)
    return dict(
        typicalTempC=t_est,
        typicalHumidityPct=55.0,
        winterWeather=dict(windKmh=14.0, feelsLikeC=round(t_est - 4.2, 1), pressureHpa=p_est, windDirDeg=305),
    )


def nodes_xz(geom_list, lon0, lat0):
    cos_lat = math.cos(math.radians(lat0))
    return np.array([[(v["lon"] - lon0) * 111320.0 * cos_lat, (lat0 - v["lat"]) * 111320.0] for v in geom_list], dtype=float)


def seg_lens(p):
    return np.linalg.norm(np.diff(p, axis=0), axis=1)


def merge_named_parts(parts):
    while True:
        pair = next(
            (
                (a, b)
                for a in parts
                for b in parts
                if a is not b and a["name"] and a["name"] == b["name"] and a["end"] == b["start"]
            ),
            None,
        )
        if not pair:
            break
        a, b = pair
        a["p"] = np.vstack((a["p"], b["p"][1:]))
        a["ids"] += b["ids"]
        a["end"] = b["end"]
        parts[:] = [x for x in parts if x is not b]
    return parts


def resample_line(p, step=10.0):
    s = np.r_[0.0, seg_lens(p).cumsum()]
    if s[-1] < 1e-3:
        return p
    n = max(6, 1 + round(s[-1] / step))
    d = np.linspace(0.0, s[-1], n)
    return np.column_stack([np.interp(d, s, col) for col in p.T])


def fit_monotonic_downhill(p, y, max_err=3.95):
    """Find best downhill segment and enforce monotonic descent via isotonic_regression with error <= max_err."""
    hi = int(np.argmax(np.maximum.accumulate(y) - y))
    lo = int(np.argmax(y[: hi + 1]))
    if hi - lo < 5 or y[lo] - y[hi] < 5.0:
        return None
    p_sub, y_sub = p[lo : hi + 1], y[lo : hi + 1]
    adj = isotonic_decreasing(y_sub)
    err = float(np.max(np.abs(y_sub - adj)))
    if err <= max_err:
        return p_sub, adj, err

    best = None
    n = len(y_sub)
    worst_i = int(np.argmax(np.abs(y_sub - adj)))
    for a, b in [(0, worst_i + 1), (worst_i, n)]:
        if b - a < 6:
            continue
        ps, ys = p_sub[a:b], y_sub[a:b]
        if ys[0] - ys[-1] < 8.0:
            continue
        aj = isotonic_decreasing(ys)
        er = float(np.max(np.abs(ys - aj)))
        if er <= max_err and (best is None or (ys[0] - ys[-1]) > (best[1][0] - best[1][-1])):
            best = (ps, aj, er)
    if best is not None:
        return best

    keep_idx = [0]
    for i in range(1, len(y_sub)):
        if y_sub[i] <= y_sub[keep_idx[-1]] + 3.2:
            keep_idx.append(i)
    if len(keep_idx) >= 6:
        ps = p_sub[keep_idx]
        ys = y_sub[keep_idx]
        if ys[0] - ys[-1] >= 8.0:
            aj = isotonic_decreasing(ys)
            er = float(np.max(np.abs(ys - aj)))
            if er <= max_err:
                return ps, aj, er
    return None


def compile_resort(m):
    rid = m["id"]
    osm_p = OSM_DIR / f"{rid}.json"
    if not osm_p.exists():
        print(f"  [SKIP] {rid}: missing OSM file", flush=True)
        return None
    osm = json.loads(osm_p.read_text(encoding="utf-8"))
    elements = osm.get("elements") or []
    if not elements:
        print(f"  [SKIP] {rid}: empty OSM", flush=True)
        return None

    root = DATA / "resorts" / rid
    root.mkdir(parents=True, exist_ok=True)
    sdir = SURVEYS_DIR / rid
    sdir.mkdir(parents=True, exist_ok=True)

    lon, lat = m["lon"], m["lat"]
    ws = float(m["worldSize"])
    gs = int(m["gridSize"])

    # 1. Build Z14 DEM + Z11 Outer Horizon DEM
    h = sample_dem(lon, lat, 14, ws, gs)
    hm_meta = write_u16_raster(root, "heightmap.bin", h)
    base = int(math.floor(float(h.min()) / 50.0) * 50)
    t_min, t_max, f_dens = regional_forest_params(m["province"], base, float(h.max()))
    hm_meta.update(
        worldSize=ws,
        baseElev=base,
        originLat=lat,
        originLon=lon,
        treelineMinElev=round(t_min, 1),
        treelineMaxElev=round(t_max, 1),
        forestDensity=f_dens,
        valleyBuildingMaxElev=math.ceil(float(h.max())) + 10,
    )
    dump(root / "terrain_meta.json", hm_meta)

    wide = sample_dem(lon, lat, 11, 56000.0, 1025)
    # Clamp sea/coastal pixels >= 0.5m so build_ridge_mesh.mjs (which enforces h>=0) never rejects coastal resorts!
    wide_safe = np.maximum(wide, 0.5)
    wide_safe.astype("<f4").tofile(sdir / "horizon.f32")
    ov_yy, ov_xx = np.meshgrid(*[np.linspace(0, 1024, 256)] * 2, indexing="ij")
    ov_grid = bilinear_sample(wide_safe, ov_yy, ov_xx)
    ov_meta = write_u16_raster(root, "outer_vista_dem.bin", ov_grid)
    ov_meta.update(outerWorldSize=56000, innerWorldSize=ws, baseElev=base, waterLevelElev=None)
    dump(root / "outer_vista_meta.json", ov_meta)

    def height_at(p_xz):
        xs = (p_xz[:, 0] / ws + 0.5) * (gs - 1)
        ys = (p_xz[:, 1] / ws + 0.5) * (gs - 1)
        return bilinear_sample(h, ys, xs).astype(float)

    def xyz_list(p_xz):
        return np.column_stack((p_xz[:, 0], height_at(p_xz) - base, p_xz[:, 1])).round(2).tolist()

    # 2. Parse OSM Pistes, Lifts, Buildings, Roads, Rivers, Lakes, Forests & Named POIs
    clip_lim = ws / 2 - 45.0
    parts = []
    lifts = []
    raw_buildings = []
    roads = []
    rivers = []
    lakes = []
    forests = []
    landmarks = {}

    def add_landmark(name, kind, x, z, src_dict, ele=None):
        if not name or name in landmarks or max(abs(x), abs(z)) >= ws / 2 - 55:
            return
        y = float(height_at(np.array([[x, z]]))[0])
        elev = float(ele) if ele and re.fullmatch(r"[0-9.]+", str(ele)) else round(y)
        landmarks[name] = dict(
            id=str(next(iter(src_dict.values()))),
            name=name,
            en=name,
            kind=kind,
            pos=[round(float(x), 2), round(y - base, 2), round(float(z), 2)],
            elev=elev,
            **src_dict,
        )

    for e in sorted(elements, key=lambda it: it["id"]):
        t = e.get("tags") or {}
        eid = e["id"]
        if e["type"] == "node":
            if "lat" not in e or "lon" not in e:
                continue
            x, z = nodes_xz([e], lon, lat)[0]
            if max(abs(x), abs(z)) >= ws / 2 - 60:
                continue
            nm = (t.get("name") or "").strip()
            if not nm:
                continue
            if t.get("natural") == "peak" or t.get("tourism") == "viewpoint":
                add_landmark(nm, "peak", x, z, dict(osmNode=eid), t.get("ele"))
            elif t.get("tourism") == "hotel":
                add_landmark(nm, "hotel", x, z, dict(osmNode=eid))
            elif t.get("place") in ("town", "village", "hamlet", "suburb"):
                add_landmark(nm, "city", x, z, dict(osmNode=eid))
            elif "站" in nm or "大厅" in nm or "餐厅" in nm or "酒店" in nm:
                add_landmark(nm, "facility", x, z, dict(osmNode=eid))
            continue

        if e["type"] != "way" or not e.get("geometry"):
            continue
        p = nodes_xz(e["geometry"], lon, lat)
        if len(p) < 2:
            continue

        a = t.get("aerialway")
        ptype = t.get("piste:type")

        if ptype in ("downhill", "snow_park"):
            if abs(p).max() > ws / 2 - 40 or t.get("area") == "yes" or t.get("access") in ("private", "no"):
                continue
            nds = e.get("nodes") or list(range(len(p)))
            if len(nds) >= 2 and nds[0] == nds[-1]:
                continue
            y = height_at(p)
            if y[0] < y[-1]:
                p = p[::-1]
                nds = nds[::-1]
            nm = (t.get("piste:name") or t.get("name") or t.get("piste:ref") or t.get("ref") or "").strip()
            parts.append(dict(p=p, start=nds[0], end=nds[-1], ids=[eid], name=nm, t=t))

        elif a in ("gondola", "chair_lift", "magic_carpet", "platter", "t-bar", "drag_lift", "j-bar", "cable_car", "mixed_lift"):
            if abs(p).max() > ws / 2 - 40 or t.get("access") in ("private", "no"):
                continue
            y = height_at(p)
            if y[0] > y[-1]:
                p = p[::-1]
                y = y[::-1]
            rise = float(y[-1] - y[0])
            if rise < 1.5:
                continue
            if a in ("gondola", "cable_car", "mixed_lift"):
                ltype = "gondola"
            elif a == "chair_lift" or (a in ("t-bar", "platter", "drag_lift", "j-bar") and rise >= 35.0):
                ltype = "chair_lift"
            else:
                ltype = "magic_carpet"
            nm = (t.get("name") or t.get("ref") or "").strip()
            if re.fullmatch(r"[A-Z0-9]+( route)?", nm):
                nm = nm.split()[0] + ("" if ltype == "magic_carpet" else "索")
            if not nm or nm == "魔毯":
                nm = {"chair_lift": "吊椅", "gondola": "吊厢", "magic_carpet": "魔毯"}[ltype] + " · " + str(eid)[-4:]
            lifts.append(
                dict(
                    id=str(eid),
                    name=nm,
                    en=t.get("name:en", nm),
                    type=ltype,
                    osmType=a,
                    length=round(float(np.hypot(seg_lens(p), np.diff(y)).sum()), 1),
                    baseElevation=round(float(y[0])),
                    topElevation=round(float(y[-1])),
                    pylons=xyz_list(p),
                )
            )

        elif "building" in t and len(p) >= 4 and abs(p).max() < ws / 2 - 45:
            ob = poly_oriented_box(p)
            if ob is None:
                continue
            bx, bz, w_dim, d_dim, ang, area = ob
            label = (t.get("name") or "").strip()
            if label and re.search("酒店|滑雪|大厅|餐厅|服务中心|接待中心|博物馆|游客中心|Club|旅社|度假|索道", label):
                is_hotel = bool(re.search("酒店|旅社|Club|度假村", label))
                add_landmark(label, "hotel" if is_hotel else "facility", bx, bz, dict(osmWay=eid))
            measured_h = (t.get("height") or "").split(" ")[0]
            if re.fullmatch(r"[0-9]+(\.[0-9]+)?", measured_h):
                bh = float(np.clip(float(measured_h), 4.0, 48.0))
            elif (t.get("building:levels") or "").isdigit():
                bh = float(np.clip(3.25 * int(t["building:levels"]), 4.5, 48.0))
            else:
                bh = float(np.clip(4.2 + math.sqrt(area) * 0.18, 5.0, 20.0))
            by = float(height_at(np.array([[bx, bz]]))[0]) - base
            raw_buildings.append(
                (
                    math.hypot(bx, bz),
                    [round(bx, 2), round(by, 2), round(bz, 2), round(w_dim, 2), round(bh, 2), round(d_dim, 2), round(ang, 3)],
                )
            )

        elif t.get("natural") == "water" and len(p) >= 4:
            lakes.append(p)

        elif (t.get("natural") == "wood" or t.get("landuse") == "forest") and len(p) >= 4:
            forests.append(p)

        elif "highway" in t or "waterway" in t:
            for coords_2d in clip_polyline_to_box(p, clip_lim):
                if float(seg_lens(coords_2d).sum()) < 12.0:
                    continue
                if len(coords_2d) > 35:
                    coords_2d = resample_line(coords_2d, step=22.0)
                pts3 = xyz_list(coords_2d)
                if "waterway" in t:
                    rivers.append(pts3)
                else:
                    roads.append(dict(kind=t["highway"], pts=pts3))

    # 3. Compile & Calibrate Monotonic Trails
    trails = []
    seen_names = Counter()
    for part in merge_named_parts(parts):
        p_rs = resample_line(part["p"], step=10.0)
        y_rs = height_at(p_rs)
        fitted = fit_monotonic_downhill(p_rs, y_rs, max_err=3.95)
        if fitted is None:
            continue
        p_ok, adj_y, err = fitted
        pts4, length, top_e, bot_e, drop, mx = finalize_trail_metrics(
            np.column_stack((p_ok[:, 0], adj_y - base, p_ok[:, 1], np.zeros(len(p_ok)))).round(2).tolist(),
            base,
        )
        if length < 65.0 or drop < 6.0:
            continue
        avg_s = round(math.degrees(math.atan2(drop, max(1.0, length))), 1)
        label = part["name"]
        name = label or f"雪道 · {str(part['ids'][0])[-4:]}"
        seen_names[name] += 1
        if seen_names[name] > 1:
            name += f"（{seen_names[name]}）"
        t = part["t"]
        raw_diff = t.get("piste:difficulty")
        for cn, gr in [("初级", "easy"), ("中级", "intermediate"), ("高级", "advanced"), ("黑道", "expert")]:
            if cn in name:
                raw_diff = gr
        diff = normalize_diff(raw_diff, avg_s, mx)
        if (t.get("width") or "").isdigit():
            tw = int(np.clip(int(t["width"]), 14, 90))
            wsrc = "osm"
        else:
            tw = {"novice": 38, "easy": 36, "intermediate": 32, "advanced": 28, "expert": 25}[diff]
            wsrc = "estimate"
        trails.append(
            dict(
                id=str(part["ids"][0]),
                osmWays=part["ids"],
                name=name,
                en=t.get("name:en", name),
                difficulty=diff,
                grooming=t.get("piste:grooming", "classic"),
                pisteType=t["piste:type"],
                width=tw,
                widthSource=wsrc,
                featured=False,
                desc=f"{m['shortName']} · 实测落差 {drop}m · " + ("OSM 实测雪道" if label else "OSM 实测无名雪道"),
                length=length,
                verticalDrop=drop,
                startElevation=top_e,
                endElevation=bot_e,
                avgSlope=avg_s,
                maxSlope=mx,
                points=pts4,
                profileAdjustment=round(err, 2),
            )
        )

    if not trails or not lifts:
        print(f"  [SKIP] {rid}: insufficient valid trails={len(trails)} lifts={len(lifts)}", flush=True)
        return None

    trails.sort(key=lambda x: -x["length"])
    feat_trail = max(
        trails,
        key=lambda x: x["length"]
        * (0.65 if x["difficulty"] in ("advanced", "expert") else 1.0)
        * (0.35 if x["profileAdjustment"] > 2.5 else 1.0),
    )
    feat_trail["featured"] = True
    lifts.sort(key=lambda x: -x["length"])

    top_e = max(t["startElevation"] for t in trails)
    bot_e = min(t["endElevation"] for t in trails)
    if top_e - bot_e < 12:
        print(f"  [SKIP] {rid}: total verticalDrop too small ({top_e - bot_e}m)", flush=True)
        return None

    # Ensure summit & base landmarks exist if OSM didn't label a facility/peak
    if not any(lm["kind"] in ("peak", "summit_lodge") for lm in landmarks.values()):
        sp = feat_trail["points"][0]
        add_landmark(f"{m['shortName']}山顶起滑点 ({top_e}m)", "summit_lodge", sp[0], sp[2], dict(osmWay=feat_trail["osmWays"][0]), top_e)
    if not any(lm["kind"] in ("base_lodge", "facility", "hotel") for lm in landmarks.values()):
        ep = feat_trail["points"][-1]
        add_landmark(f"{m['shortName']}雪具大厅 ({bot_e}m)", "base_lodge", ep[0], ep[2], dict(osmWay=feat_trail["osmWays"][0]), bot_e)

    # Filter buildings so ZERO buildings collide with pistes (clearance 28m), keeping up to 1600 closest buildings!
    piste_xy = np.array([[p[0], p[2]] for tr in trails for p in tr["points"][::2]], dtype=float)
    raw_buildings.sort(key=lambda item: item[0])
    buildings = []
    for _, b in raw_buildings:
        if len(buildings) >= 1600:
            break
        d2 = np.min((piste_xy[:, 0] - b[0]) ** 2 + (piste_xy[:, 1] - b[2]) ** 2)
        if d2 < 28.0 * 28.0:
            continue
        buildings.append(b)
    roads = roads[:380]
    rivers = rivers[:50]

    # 4. Bake 1024x1024 RGBA terrain_splat.png (R=piste, G=rock crags, B=forest, A=urban+roads+water)
    sp_size = 1024
    scale = sp_size / ws

    def to_px(pts_xz):
        return [(float(x * scale + sp_size / 2), float(z * scale + sp_size / 2)) for x, z in pts_xz]

    piste_img = Image.new("L", (sp_size, sp_size), 0)
    pdraw = ImageDraw.Draw(piste_img)
    for tr in trails:
        pts2 = [(p[0], p[2]) for p in tr["points"]]
        pdraw.line(to_px(pts2), fill=255, width=max(3, round(scale * tr["width"])), joint="curve")
    piste_arr = np.array(piste_img, dtype="f")
    r_ch = gaussian_blur_2d(piste_arr, 0.72)

    urban_img = Image.new("L", (sp_size, sp_size), 12)
    udraw = ImageDraw.Draw(urban_img)
    for b in buildings:
        bx, bz, bw, bd = b[0], b[2], b[3], b[5]
        cx, cz = bx * scale + sp_size / 2, bz * scale + sp_size / 2
        rad = max(1.5, max(bw, bd) * 0.5 * scale)
        udraw.rectangle([cx - rad, cz - rad, cx + rad, cz + rad], fill=118)
    for rd in roads:
        udraw.line(to_px([(p[0], p[2]) for p in rd["pts"]]), fill=152, width=2)
    for rv in rivers:
        udraw.line(to_px([(p[0], p[2]) for p in rv]), fill=245, width=2)
    for lk in lakes:
        if len(lk) >= 3:
            udraw.polygon(to_px(lk), fill=255)
    a_ch = gaussian_blur_2d(np.array(urban_img, dtype="f"), 0.74)

    # Resample DEM to 1024x1024 for slope & forest calculation
    hy, hx = np.meshgrid(*[np.linspace(0, gs - 1, sp_size)] * 2, indexing="ij")
    h1024 = bilinear_sample(h, hy, hx)
    gy, gx = np.gradient(h1024, ws / sp_size)
    slope_deg = np.degrees(np.arctan(np.hypot(gx, gy)))
    g_ch = 255.0 * np.clip((slope_deg - 28.0) / 18.0, 0.0, 1.0) * (1.0 - r_ch / 255.0)

    # Forest channel B: combine real OSM forest polygons + natural regional treeline coverage
    forest_img = Image.new("L", (sp_size, sp_size), 0)
    fdraw = ImageDraw.Draw(forest_img)
    for fp in forests:
        if len(fp) >= 3:
            fdraw.polygon(to_px(fp), fill=255)
    osm_forest = gaussian_blur_2d(np.array(forest_img, dtype="f") / 255.0, 1.4)
    in_treeline = np.clip((t_max - h1024) / 140.0, 0.0, 1.0) * np.clip((h1024 - (t_min - 40.0)) / 90.0, 0.0, 1.0)
    nat_forest = np.clip(in_treeline * 0.62 + osm_forest * 0.55, 0.0, 1.0)
    b_ch = (
        195.0
        * nat_forest
        * np.clip((41.0 - slope_deg) / 12.0, 0.0, 1.0)
        * (1.0 - gaussian_blur_2d((piste_arr > 0).astype("f"), 2.0))
        * np.clip((105.0 - a_ch) / 90.0, 0.0, 1.0)
    )
    rgba = np.clip(np.stack([r_ch, g_ch, b_ch, a_ch], axis=-1), 0, 255).astype("u1")
    Image.fromarray(rgba).save(root / "terrain_splat.png", optimize=True)

    # 5. Bake compact 1360x1360 gzipped winter_cover.bin (realistic winter snow vs forest vs urban/water/aspect!)
    wc_n = 1360
    wc_w = 13600.0
    q_m = (np.arange(wc_n) + 0.5 - wc_n / 2) * (wc_w / wc_n)
    q_h = (q_m / 56000.0 + 0.5) * 1024.0
    wcy, wcx = np.meshgrid(q_h, q_h, indexing="ij")
    wc_elev = bilinear_sample(wide_safe, wcy, wcx)
    wgy, wgx = np.gradient(wc_elev, wc_w / wc_n)
    w_slope = np.degrees(np.arctan(np.hypot(wgx, wgy)))
    south_aspect = np.clip(wgy / np.maximum(0.05, np.hypot(wgx, wgy)), -1.0, 1.0)
    splat_u = np.clip((q_m / ws + 0.5) * (sp_size - 1), 0, sp_size - 1)
    suy, sux = np.meshgrid(splat_u, splat_u, indexing="ij")
    in_inner = (np.abs(q_m)[:, None] < ws * 0.49) & (np.abs(q_m)[None, :] < ws * 0.49)
    inner_b = np.where(
        in_inner,
        bilinear_sample(b_ch / 255.0, suy, sux),
        np.clip((t_max - wc_elev) / 220.0, 0.0, 1.0) * 0.42 * np.clip((38.0 - w_slope) / 14.0, 0.0, 1.0),
    )
    inner_a = np.where(
        in_inner,
        bilinear_sample(np.clip((a_ch - 20.0) / 140.0, 0.0, 1.0), suy, sux),
        0.0,
    )
    inner_piste = np.where(
        in_inner,
        bilinear_sample(r_ch / 255.0, suy, sux),
        0.0,
    )
    snow_lat_factor = np.clip((lat - 25.0) / 20.0, 0.0, 1.0)
    bare = np.clip(
        0.04
        + (0.14 - 0.09 * snow_lat_factor) * np.clip((bot_e + 120.0 - wc_elev) / 400.0, 0.0, 1.0)
        + 0.24 * inner_b
        + 0.42 * inner_a
        + 0.16 * np.clip((w_slope - 28.0) / 22.0, 0.0, 1.0) * (0.6 + 0.4 * np.maximum(0.0, south_aspect)),
        0.02,
        0.92,
    )
    # Keep groomed ski trails crisp snow-white!
    bare = bare * (1.0 - inner_piste * 0.85)
    wc_mask = np.rint(7.0 + 245.0 * bare).astype("u1")
    (root / "winter_cover.bin").write_bytes(gzip.compress(wc_mask.tobytes(), compresslevel=8, mtime=0))

    # 6. Write resort_data.json, city_data.json & sources.json
    clim = load_climate_for(rid, lat, top_e)
    snow_q = regional_snow_quality(m["province"], clim["typicalTempC"], top_e)
    az = compute_winter_sunset_azimuth(lat)
    cdir = compass_label(az)

    stats = dict(
        name=m["name"],
        en=m["en"],
        peakElevation=top_e,
        baseElevation=bot_e,
        verticalDrop=top_e - bot_e,
        totalTrails=len(trails),
        totalLifts=len(lifts),
    )
    dump(
        root / "resort_data.json",
        dict(
            resort=dict(stats, location=f"{m['province']} · {m['prefecture']}"),
            trails=trails,
            lifts=lifts,
            landmarks=list(landmarks.values()),
        ),
    )
    dump(root / "city_data.json", dict(buildings=buildings, roads=roads, rivers=rivers))

    prov_doc = {
        "雪场": m["name"],
        "省区": f"{m['province']} · {m['prefecture']}",
        "数据时点": osm.get("osm3s", {}).get("timestamp_osm_base", "2026-12"),
        "地图": "© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright",
        "地形": f"AWS Terrain Tiles · Terrarium Z14 ({gs}x{gs}) / Z11 56km · https://registry.opendata.aws/terrain-tiles/",
        "雪道交叉核对": {
            "OpenSkiMap_km": m["osmStats"]["runKm"],
            "OpenSkiMap_lifts": m["osmStats"]["lifts"],
            "SkiResort_info": m.get("sriRef"),
            "官方或公开链接": m.get("websites", []),
        },
        "离线气象": "Open-Meteo / Copernicus ERA5-Seamless 2023-2026 冬季(12-2月)历史气候均值",
        "线路与环境计数": dict(
            trails=len(trails),
            lifts=dict(Counter(l["type"] for l in lifts)),
            buildings=len(buildings),
            roads=len(roads),
            rivers=len(rivers),
            landmarks=len(landmarks),
        ),
        "冬季落日方位": f"{cdir} {az}° ({lat:.2f}°N 球面天文模型)",
    }
    (root / "sources.json").write_text(json.dumps(prov_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    carpets = sum(1 for l in lifts if l["type"] == "magic_carpet")
    aerial_cnt = len(lifts) - carpets
    est_visitors = max(400, round(sum(t["length"] * t["width"] for t in trails) / 220))
    tagline = m.get("plannedNote") or f"{m['mountainRange']} · {len(trails)} 条实测 OSM 雪道与 {len(lifts)} 条提升设施，落差 {top_e - bot_e}m。"
    highlights = [
        m["mountainRange"].split("·")[-1].strip(),
        feat_trail["name"],
        f"{aerial_cnt} 条架空索道" if aerial_cnt > 0 else f"{carpets} 条魔毯",
        f"落差 {top_e - bot_e}m",
    ]
    if len(buildings) >= 15:
        highlights.append(f"周边 {len(buildings)} 栋实景建筑")

    entry = dict(
        stats,
        id=rid,
        status="lit",
        province=m["province"],
        region=m["region"],
        shortName=m["shortName"],
        prefecture=m["prefecture"],
        mountainRange=m["mountainRange"],
        grade="旗舰实景" if m["flagship"] else "实景建模",
        lat=lat,
        lon=lon,
        **clim,
        snowQuality=snow_q,
        sunsetAzimuthNote=f"冬季实测落日方位 {cdir} {az}°（{lat:.2f}°N 球面天文模型）",
        dailyVisitorsTypical=est_visitors,
        liftCapacityHr=1600 * aerial_cnt + 650 * carpets,
        tagline=tagline,
        highlights=highlights[:4],
        dataDir="/data/resorts/" + rid,
        litBy={"github": "Answer42Answer", "name": "Answer42"},
    )
    print(
        f"  [OK] {rid:<22} ({m['shortName']:<8}) T={len(trails):>2} L={len(lifts):>2} "
        f"B={len(buildings):>4} R={len(roads):>3} LM={len(landmarks):>2} | {bot_e}..{top_e}m ({top_e-bot_e}m)",
        flush=True,
    )
    return entry


def build_ridge_for(rid: str):
    for extra in ([], ["--slopes"]):
        subprocess.run(
            ["node", str(ROOT / "scripts/build_ridge_mesh.mjs"), rid, "--survey", str(SURVEYS_DIR), *extra],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    return rid


def main():
    only = set(sys.argv[1:])
    targets = [m for m in MANIFEST if (not only or m["id"] in only)]
    print(f"=== COMPILING {len(targets)} RESORTS ===", flush=True)
    built_entries = []
    for m in targets:
        try:
            entry = compile_resort(m)
            if entry:
                built_entries.append(entry)
        except Exception as e:
            print(f"  [FAIL] {m['id']}: {e}", flush=True)

    # Register into public/data/china_atlas.json
    atlas = json.loads(ATLAS.read_text(encoding="utf-8"))
    built_ids = {e["id"] for e in built_entries}
    # Keep all existing activeResorts NOT in built_ids, replace/append built_entries, remove from plannedResorts
    atlas["activeResorts"] = [r for r in atlas["activeResorts"] if r["id"] not in built_ids] + built_entries
    atlas["plannedResorts"] = [r for r in atlas["plannedResorts"] if r["id"] not in built_ids]
    atlas["nationalStats"]["activeLitCount"] = len(atlas["activeResorts"])
    ATLAS.write_text(json.dumps(atlas, ensure_ascii=False), encoding="utf-8")
    print(f"\n=== REGISTERED {len(built_entries)} NEW RESORTS -> TOTAL ACTIVE LIT: {len(atlas['activeResorts'])} ===", flush=True)

    # Build adaptive Z11 ridge_mesh.bin + slopes.jpg in parallel via build_ridge_mesh.mjs!
    print(f"=== BUILDING RIDGE_MESH.BIN & SLOPES.JPG FOR {len(built_entries)} RESORTS ===", flush=True)
    ok_r, err_r = 0, 0
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(build_ridge_for, e["id"]): e["id"] for e in built_entries}
        for i, fut in enumerate(futs, 1):
            rid = futs[fut]
            try:
                fut.result()
                ok_r += 1
            except Exception as ex_err:
                err_r += 1
                print(f"  [RIDGE ERR] {rid}: {ex_err}", flush=True)
            if i % 15 == 0 or i == len(built_entries):
                print(f"  [ridge] {i}/{len(built_entries)} (ok={ok_r}, err={err_r})", flush=True)
    print("=== STAGE B COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
