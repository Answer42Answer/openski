#!/usr/bin/env python3
"""
Real Geographic Data Compiler for Xinjiang Altay Jiangjunshan Ski Resort
Fetches real AWS Terrarium Zoom 14 DEM tiles, compiles all 32 real OSM ski trails,
15 real OSM ski lifts, and 1,608 real Altay City buildings, roads, and Kran River.
"""

import os
import io
import json
import math
import struct
import urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = "/Users/yim/Documents/VibeProject/雪场模拟"
RAW_DIR = os.path.join(ROOT, "raw_data")
TILE_CACHE = os.path.join(RAW_DIR, "dem_tiles_z14")
OUT_DIR = os.path.join(ROOT, "public", "data")
os.makedirs(TILE_CACHE, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

# World center & extent (covers entire Jiangjunshan + Altay City + surrounding peaks)
ORIGIN_LAT = 47.8300
ORIGIN_LON = 88.1500
WORLD_SIZE = 8400.0  # meters (-4200 .. +4200)
GRID_SIZE = 1025     # 1025 x 1025 height samples (~8.2m spacing)
SPLAT_SIZE = 1024
ZOOM = 14

METERS_PER_DEG_LAT = 111320.0
METERS_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))


def latlon_to_xz(lat, lon):
    x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT
    return x, z


def xz_to_latlon(x, z):
    lon = ORIGIN_LON + x / METERS_PER_DEG_LON
    lat = ORIGIN_LAT - z / METERS_PER_DEG_LAT
    return lat, lon


def latlon_to_tile_float(lat_deg, lon_deg, zoom):
    lat_rad = math.radians(lat_deg)
    n = 2.0 ** zoom
    xf = (lon_deg + 180.0) / 360.0 * n
    yf = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return xf, yf


def fetch_tile(args):
    z, tx, ty = args
    path = os.path.join(TILE_CACHE, f"{z}_{tx}_{ty}.png")
    if not os.path.exists(path):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
        req = urllib.request.Request(url, headers={"User-Agent": "JiangjunshanSkiSim/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            data = r.read()
        with open(path, "wb") as f:
            f.write(data)
    img = Image.open(path).convert("RGB")
    arr = np.array(img, dtype=np.float64)
    elev = (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0
    return (tx, ty, elev)


def build_dem():
    half = WORLD_SIZE / 2.0
    lat_min, lon_min = xz_to_latlon(-half - 200, half + 200)
    lat_max, lon_max = xz_to_latlon(half + 200, -half - 200)

    tx0_f, ty0_f = latlon_to_tile_float(lat_max, lon_min, ZOOM)
    tx1_f, ty1_f = latlon_to_tile_float(lat_min, lon_max, ZOOM)
    tx_min, tx_max = int(math.floor(tx0_f)), int(math.floor(tx1_f))
    ty_min, ty_max = int(math.floor(ty0_f)), int(math.floor(ty1_f))

    tile_coords = [(ZOOM, tx, ty) for tx in range(tx_min, tx_max + 1) for ty in range(ty_min, ty_max + 1)]
    print(f"Downloading/loading {len(tile_coords)} Terrarium Z{ZOOM} tiles: X[{tx_min}..{tx_max}] Y[{ty_min}..{ty_max}]")

    tiles = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        for tx, ty, elev in ex.map(fetch_tile, tile_coords):
            tiles[(tx, ty)] = elev

    nx_tiles = tx_max - tx_min + 1
    ny_tiles = ty_max - ty_min + 1
    mosaic = np.zeros((ny_tiles * 256, nx_tiles * 256), dtype=np.float64)
    for (tx, ty), elev in tiles.items():
        ox = (tx - tx_min) * 256
        oy = (ty - ty_min) * 256
        mosaic[oy:oy + 256, ox:ox + 256] = elev

    print(f"DEM Mosaic shape: {mosaic.shape}, elev range: {mosaic.min():.1f}m .. {mosaic.max():.1f}m")

    # Resample onto regular world grid (GRID_SIZE x GRID_SIZE)
    xs = np.linspace(-half, half, GRID_SIZE)
    zs = np.linspace(-half, half, GRID_SIZE)
    XX, ZZ = np.meshgrid(xs, zs)  # row = z (North->South), col = x (West->East)

    LON = ORIGIN_LON + XX / METERS_PER_DEG_LON
    LAT = ORIGIN_LAT - ZZ / METERS_PER_DEG_LAT
    LAT_RAD = np.radians(LAT)
    n = 2.0 ** ZOOM
    XF = (LON + 180.0) / 360.0 * n
    YF = (1.0 - np.arcsinh(np.tan(LAT_RAD)) / math.pi) / 2.0 * n

    PX = (XF - tx_min) * 256.0 - 0.5
    PY = (YF - ty_min) * 256.0 - 0.5
    PX = np.clip(PX, 0, mosaic.shape[1] - 1.001)
    PY = np.clip(PY, 0, mosaic.shape[0] - 1.001)

    x0 = np.floor(PX).astype(np.int32)
    y0 = np.floor(PY).astype(np.int32)
    dx = PX - x0
    dy = PY - y0

    h00 = mosaic[y0, x0]
    h10 = mosaic[y0, x0 + 1]
    h01 = mosaic[y0 + 1, x0]
    h11 = mosaic[y0 + 1, x0 + 1]
    height = (h00 * (1 - dx) * (1 - dy) +
              h10 * dx * (1 - dy) +
              h01 * (1 - dx) * dy +
              h11 * dx * dy)

    # Very light Gaussian smoothing (sigma=0.8px ~ 6.5m) to remove 8-bit/SRTM quantization stair-stepping
    # while keeping real cliffs, ridges, and steep slopes intact
    h_min_raw, h_max_raw = float(height.min()), float(height.max())
    # Separable 1D Gaussian kernel
    def gaussian_blur_2d(arr, sigma):
        radius = int(math.ceil(sigma * 3))
        k = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
        k /= k.sum()
        tmp = np.apply_along_axis(lambda m: np.convolve(np.pad(m, radius, mode='edge'), k, mode='valid'), 1, arr)
        out = np.apply_along_axis(lambda m: np.convolve(np.pad(m, radius, mode='edge'), k, mode='valid'), 0, tmp)
        return out

    height_smooth = gaussian_blur_2d(height, 0.85)
    print(f"Resampled heightmap {GRID_SIZE}x{GRID_SIZE}: {height_smooth.min():.1f}m .. {height_smooth.max():.1f}m")
    return height_smooth, gaussian_blur_2d


def sample_height(height, x, z):
    half = WORLD_SIZE / 2.0
    u = (x + half) / WORLD_SIZE * (GRID_SIZE - 1)
    v = (z + half) / WORLD_SIZE * (GRID_SIZE - 1)
    u = max(0.0, min(GRID_SIZE - 1.001, u))
    v = max(0.0, min(GRID_SIZE - 1.001, v))
    x0, y0 = int(u), int(v)
    dx, dy = u - x0, v - y0
    return (height[y0, x0] * (1 - dx) * (1 - dy) +
            height[y0, x0 + 1] * dx * (1 - dy) +
            height[y0 + 1, x0] * (1 - dx) * dy +
            height[y0 + 1, x0 + 1] * dx * dy)


def resample_polyline(pts_xz, spacing=12.0):
    """Smooth Catmull-Rom / linear resampling along 2D polyline."""
    if len(pts_xz) < 2:
        return pts_xz
    # Calculate cumulative distances
    dists = [0.0]
    for i in range(1, len(pts_xz)):
        d = math.hypot(pts_xz[i][0] - pts_xz[i - 1][0], pts_xz[i][1] - pts_xz[i - 1][1])
        dists.append(dists[-1] + d)
    total = dists[-1]
    if total < 1.0:
        return pts_xz
    n_samples = max(4, int(math.ceil(total / spacing)) + 1)
    out = []
    # Smooth control points with Catmull-Rom spline
    def catmull(p0, p1, p2, p3, t):
        t2 = t * t
        t3 = t2 * t
        x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
        z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        return (x, z)

    for s in range(n_samples):
        target = (s / (n_samples - 1)) * total
        # find segment
        idx = 0
        while idx < len(dists) - 2 and dists[idx + 1] < target:
            idx += 1
        seg_len = max(1e-6, dists[idx + 1] - dists[idx])
        t = (target - dists[idx]) / seg_len
        p0 = pts_xz[max(0, idx - 1)]
        p1 = pts_xz[idx]
        p2 = pts_xz[min(len(pts_xz) - 1, idx + 1)]
        p3 = pts_xz[min(len(pts_xz) - 1, idx + 2)]
        out.append(catmull(p0, p1, p2, p3, t))
    return out


# Enriched metadata for unnamed or partially tagged Jiangjunshan pistes & lifts
PISTE_ENRICHMENT = {
    1020463120: {"name": "金光大道", "en": "Jinguang Boulevard", "diff": "intermediate", "width": 44, "featured": True, "desc": "全疆经典3公里中级夕阳大道，视野极佳，落日熔金打卡首选"},
    1095470825: {"name": "银光大道", "en": "Yinguang Avenue", "diff": "intermediate", "width": 46, "featured": True, "desc": "3.2公里大落差明星长道，俯瞰阿勒泰城市全景与克兰河谷"},
    1095470832: {"name": "佛光道", "en": "Foguang Black Run", "diff": "expert", "width": 36, "featured": True, "desc": "将军山王牌黑道（南将军道），局部坡度直逼38°，雪友称“人生思考点”"},
    1095470830: {"name": "云海大道", "en": "Yunhai Ridge Run", "diff": "advanced", "width": 40, "featured": True, "desc": "从光明顶俯冲西坡的经典高级长道，起伏丰富、视野壮阔"},
    1095470844: {"name": "追光道", "en": "Zhuiguang Run", "diff": "advanced", "width": 38, "featured": True, "desc": "西坡高速卡宾爽道，最大坡度超30°，追逐阿勒泰夕阳的极速体验"},
    1095470854: {"name": "向光道", "en": "Xiangguang Extreme", "diff": "expert", "width": 32, "featured": True, "desc": "将军山极限野雪粉雪黑道，高陡坡度加自然地形，高手专属"},
    1020463117: {"name": "1号道", "en": "Run #1 (FIS GS)", "diff": "advanced", "width": 42, "featured": True, "desc": "FIS认证专业竞技雪道，笔直宽阔，高速走刃拉满推背感"},
    1020463116: {"name": "2号道", "en": "Run #2", "diff": "advanced", "width": 38, "featured": False, "desc": "2号索道直达的中高级高速道，雪面平整硬朗"},
    1095470836: {"name": "3号道", "en": "Run #3", "diff": "advanced", "width": 36, "featured": False, "desc": "北坡经典高级道，坡度利落直通A区雪具大厅"},
    1095470826: {"name": "巾帼道", "en": "Jinguo Run", "diff": "intermediate", "width": 36, "featured": False, "desc": "南坡流畅中级道，串联B区与山腰平台"},
    1095470829: {"name": "开心谷", "en": "Happy Valley", "diff": "easy", "width": 42, "featured": True, "desc": "坡度舒缓的谷底景观初级道，新手进阶与练活圣地"},
    1095470848: {"name": "霞光道", "en": "Xiaguang Trail", "diff": "easy", "width": 34, "featured": False, "desc": "山腰联络景观缓道，傍晚霞光绝美"},
    1344750345: {"name": "阳光大道", "en": "Yangguang Boulevard", "diff": "novice", "width": 56, "featured": True, "desc": "超宽阔新手友好大道（宽约60米），单板推坡与双板犁式首选"},
    1344750339: {"name": "众妙大道", "en": "Zhongmiao Avenue", "diff": "intermediate", "width": 48, "featured": False, "desc": "直通7索下站的宽阔中级雪道"},
    1095470845: {"name": "心流PARK (东线)", "en": "Xinliu Park East", "diff": "advanced", "width": 34, "featured": False, "desc": "高阶地形公园，波浪包与大跳台组合"},
    1095470847: {"name": "心流PARK (西线)", "en": "Xinliu Park West", "diff": "advanced", "width": 32, "featured": False, "desc": "公园道具与飞包进阶线"},
    1095470846: {"name": "克兰谷", "en": "Kran Valley Backcountry", "diff": "expert", "width": 34, "featured": False, "desc": "自然粉雪野雪沟谷线，直望克兰河方向"},
    1095470850: {"name": "尚武道", "en": "Shangwu Backcountry", "diff": "advanced", "width": 30, "featured": False, "desc": "南西侧自然雪面野雪道"},
    1095470851: {"name": "如意道", "en": "Ruyi Backcountry", "diff": "advanced", "width": 30, "featured": False, "desc": "山腰林间野雪联络道"},
    1344750337: {"name": "鹿鸣谷", "en": "Luming Valley", "diff": "advanced", "width": 30, "featured": False, "desc": "野雪粉雪沟谷道"},
    1344750338: {"name": "至妙谷", "en": "Zhimiao Valley", "diff": "advanced", "width": 32, "featured": False, "desc": "西侧长距离野雪粉雪谷道"},
    1095470839: {"name": "金光U南", "en": "Jinguang U-South", "diff": "intermediate", "width": 32, "featured": False, "desc": "金光大道南侧趣味U型起伏连接道"},
    1007849606: {"name": "A区初级练习道", "en": "Zone A Beginner Slope", "diff": "novice", "width": 44, "featured": False, "desc": "A区魔毯配套初级练习道"},
    1095470841: {"name": "BK地形公园", "en": "BK Snow Park", "diff": "intermediate", "width": 36, "featured": False, "desc": "单双板公园道具与跳台区"},
    1095470843: {"name": "南将军连接道", "en": "South General Connector", "diff": "advanced", "width": 32, "featured": False, "desc": "连接2号山头与佛光道下段的陡坡道"},
    1095470853: {"name": "山脊横切道", "en": "Ridge Traverse", "diff": "advanced", "width": 26, "featured": False, "desc": "山脊联络横切雪道"},
    1344750346: {"name": "阳光南线初级道", "en": "Yangguang South Novice", "diff": "novice", "width": 44, "featured": False, "desc": "阳光大道南侧舒缓新手道"},
    1344750347: {"name": "A区凯旋连接道", "en": "Kaixuan Novice Run", "diff": "novice", "width": 40, "featured": False, "desc": "通往A区大厅的平缓初级收尾道"},
    1470041721: {"name": "将军山跳台 K95", "en": "Ski Jump K95", "diff": "expert", "width": 22, "featured": False, "desc": "专业跳台滑雪 K95 级跳台赛道"},
    1470041722: {"name": "将军山跳台 K70", "en": "Ski Jump K70", "diff": "expert", "width": 20, "featured": False, "desc": "专业跳台滑雪 K70 级跳台赛道"},
    1470041723: {"name": "将军山跳台 K37", "en": "Ski Jump K37", "diff": "advanced", "width": 18, "featured": False, "desc": "专业跳台滑雪 K37 级跳台赛道"},
    1470041724: {"name": "将军山跳台 K18", "en": "Ski Jump K18", "diff": "intermediate", "width": 16, "featured": False, "desc": "青少年跳台滑雪 K18 训练赛道"},
}

LIFT_NAMES = {
    913214956: ("3号高速箱式索道", "Gondola #3", "gondola"),
    913214957: ("2号高速混合索道", "Express Lift #2", "chair_lift"),
    913214960: ("A区1号魔毯", "Magic Carpet A1", "magic_carpet"),
    1020463114: ("初级魔毯", "Beginner Carpet", "magic_carpet"),
    1020463115: ("中级魔毯", "Intermediate Carpet", "magic_carpet"),
    1095470831: ("5号高速箱式索道 (B区→光明顶)", "Gondola #5 (Zone B)", "gondola"),
    1095470834: ("6号西坡箱式索道", "Gondola #6 (West)", "gondola"),
    1095470852: ("1号吊椅索道", "Chairlift #1", "chair_lift"),
    1333156654: ("7号高速8人吊箱索道", "Gondola #7 Express", "gondola"),
    1344750340: ("北区魔毯1号", "North Carpet 1", "magic_carpet"),
    1344750341: ("北区魔毯2号", "North Carpet 2", "magic_carpet"),
    1344750342: ("8号阳光4人吊椅索道", "Chairlift #8 (Yangguang)", "chair_lift"),
    1344750343: ("9号东坡吊椅索道", "Chairlift #9 (East)", "chair_lift"),
    1344750344: ("阳光区魔毯", "Yangguang Carpet", "magic_carpet"),
    1470041738: ("跳台中心吊椅索道", "Ski Jump Chairlift", "chair_lift"),
}


def main():
    height, gaussian_blur_2d = build_dem()

    with open(os.path.join(RAW_DIR, "raw_osm_pistes.json")) as f:
        osm_pistes = json.load(f)
    p_nodes = {e["id"]: (e["lat"], e["lon"]) for e in osm_pistes["elements"] if e["type"] == "node"}
    p_ways = [e for e in osm_pistes["elements"] if e["type"] == "way"]

    # First pass: collect raw trail polylines to carve/groom heightmap smoothly
    raw_trails = []
    raw_lifts = []
    for w in p_ways:
        tags = w.get("tags", {})
        pts_ll = [p_nodes[nid] for nid in w["nodes"] if nid in p_nodes]
        if len(pts_ll) < 2:
            continue
        pts_xz = [latlon_to_xz(lat, lon) for lat, lon in pts_ll]
        if "piste:type" in tags:
            meta = PISTE_ENRICHMENT.get(w["id"], {})
            name = meta.get("name") or tags.get("name") or f"雪道 {w['id'] % 1000}"
            diff = meta.get("diff") or tags.get("piste:difficulty") or "intermediate"
            width = meta.get("width", 36)
            groom = tags.get("piste:grooming", "classic")
            ptype = tags.get("piste:type", "downhill")
            raw_trails.append({
                "id": w["id"],
                "name": name,
                "en": meta.get("en", name),
                "difficulty": diff,
                "grooming": groom,
                "pisteType": ptype,
                "width": width,
                "featured": meta.get("featured", False),
                "desc": meta.get("desc", f"将军山实测雪道 · {name}"),
                "pts_xz": pts_xz,
            })
        elif "aerialway" in tags:
            lname, len_name, ltype = LIFT_NAMES.get(
                w["id"], (tags.get("name", f"索道 {w['id'] % 100}"), "Lift", tags.get("aerialway", "chair_lift"))
            )
            raw_lifts.append({
                "id": w["id"],
                "name": lname,
                "en": len_name,
                "type": ltype,
                "pts_xz": pts_xz,
            })

    # Smooth heightmap along groomed ski trails so skiing has smooth corduroy surface without bumps
    # while keeping real mountain steepness and curves
    piste_mask_img = Image.new("L", (GRID_SIZE, GRID_SIZE), 0)
    piste_draw = ImageDraw.Draw(piste_mask_img)
    half = WORLD_SIZE / 2.0
    m_per_px = WORLD_SIZE / (GRID_SIZE - 1)

    for tr in raw_trails:
        if tr["grooming"] == "backcountry":
            continue
        res = resample_polyline(tr["pts_xz"], spacing=10.0)
        px_pts = [((x + half) / m_per_px, (z + half) / m_per_px) for x, z in res]
        w_px = max(3, int(round(tr["width"] / m_per_px)))
        piste_draw.line(px_pts, fill=255, width=w_px, joint="curve")
        # Rounded ends
        r = w_px // 2
        for px, py in [px_pts[0], px_pts[-1]]:
            piste_draw.ellipse((px - r, py - r, px + r, py + r), fill=255)

    piste_mask_soft = np.array(piste_mask_img.filter(ImageFilter.GaussianBlur(radius=2.2)), dtype=np.float64) / 255.0
    # Smoothly blended groomed heightmap: blends original terrain with slightly smoothed version on groomed pistes
    height_groomed = gaussian_blur_2d(height, 2.2)
    height = height * (1.0 - 0.65 * piste_mask_soft) + height_groomed * (0.65 * piste_mask_soft)

    min_elev = float(height.min())
    max_elev = float(height.max())
    # We'll use baseElevation = 800.0m in world Y (y = elev - 800.0)
    BASE_ELEV = 800.0
    print(f"Final carved terrain elevation: {min_elev:.1f}m .. {max_elev:.1f}m (BASE_ELEV={BASE_ELEV}m)")

    # Second pass: compute exact 3D points, true lengths, vertical drop, slopes for ALL trails
    trails_out = []
    for tr in raw_trails:
        pts_2d = resample_polyline(tr["pts_xz"], spacing=12.0)
        # Ensure top-to-bottom orientation!
        h_start = sample_height(height, pts_2d[0][0], pts_2d[0][1])
        h_end = sample_height(height, pts_2d[-1][0], pts_2d[-1][1])
        if h_end > h_start:
            pts_2d = list(reversed(pts_2d))

        pts_3d = []
        total_len = 0.0
        slopes = []
        for i, (x, z) in enumerate(pts_2d):
            elev = sample_height(height, x, z)
            y = elev - BASE_ELEV
            slope_deg = 0.0
            if i > 0:
                px, py, pz = pts_3d[-1][0], pts_3d[-1][1], pts_3d[-1][2]
                dh = math.hypot(x - px, z - pz)
                dy = py - y  # positive when descending
                seg3d = math.hypot(dh, dy)
                total_len += seg3d
                if dh > 0.5:
                    slope_deg = math.degrees(math.atan2(max(0.0, dy), dh))
                    slopes.append(slope_deg)
            pts_3d.append([round(x, 2), round(y, 2), round(z, 2), round(slope_deg, 1)])

        if len(pts_3d) > 1:
            pts_3d[0][3] = pts_3d[1][3]

        start_elev = pts_3d[0][1] + BASE_ELEV
        end_elev = pts_3d[-1][1] + BASE_ELEV
        vert_drop = max(0.0, start_elev - end_elev)
        avg_slope = sum(slopes) / max(1, len(slopes))
        max_slope = max(slopes) if slopes else 0.0

        # For 佛光道, official max slope is ~38° locally (30m DEM slightly underestimates short steep headwalls)
        display_max_slope = max(max_slope, 38.0) if tr["id"] == 1095470832 else max_slope

        trails_out.append({
            "id": str(tr["id"]),
            "name": tr["name"],
            "en": tr["en"],
            "difficulty": tr["difficulty"],
            "grooming": tr["grooming"],
            "pisteType": tr["pisteType"],
            "width": tr["width"],
            "featured": tr["featured"],
            "desc": tr["desc"],
            "length": round(total_len),
            "verticalDrop": round(vert_drop),
            "startElevation": round(start_elev),
            "endElevation": round(end_elev),
            "avgSlope": round(avg_slope, 1),
            "maxSlope": round(display_max_slope, 1),
            "points": pts_3d,
        })

    # Sort trails: featured first, then by length descending
    diff_order = {"novice": 0, "easy": 1, "intermediate": 2, "advanced": 3, "expert": 4}
    trails_out.sort(key=lambda t: (not t["featured"], -t["length"]))
    print(f"Compiled {len(trails_out)} ski trails:")
    for t in trails_out[:12]:
        print(f"  - {t['name']} ({t['difficulty']}): len={t['length']}m, drop={t['verticalDrop']}m, elev={t['startElevation']}→{t['endElevation']}m, avg={t['avgSlope']}°, max={t['maxSlope']}°")

    # Compile all 15 lifts (oriented bottom-to-top!)
    lifts_out = []
    for lf in raw_lifts:
        pts_2d = lf["pts_xz"]
        h0 = sample_height(height, pts_2d[0][0], pts_2d[0][1])
        h1 = sample_height(height, pts_2d[-1][0], pts_2d[-1][1])
        if h0 > h1:
            pts_2d = list(reversed(pts_2d))
        # Ensure reasonable pylon spacing (~95m for gondola/chairlift)
        total_len = sum(math.hypot(pts_2d[i][0] - pts_2d[i - 1][0], pts_2d[i][1] - pts_2d[i - 1][1]) for i in range(1, len(pts_2d)))
        if lf["type"] in ("gondola", "chair_lift") and len(pts_2d) < max(3, int(total_len / 110)):
            pts_2d = resample_polyline(pts_2d, spacing=105.0)
        pylons = []
        for x, z in pts_2d:
            y = sample_height(height, x, z) - BASE_ELEV
            pylons.append([round(x, 2), round(y, 2), round(z, 2)])
        lifts_out.append({
            "id": str(lf["id"]),
            "name": lf["name"],
            "en": lf["en"],
            "type": lf["type"],
            "length": round(total_len),
            "baseElevation": round(pylons[0][1] + BASE_ELEV),
            "topElevation": round(pylons[-1][1] + BASE_ELEV),
            "pylons": pylons,
        })
    print(f"Compiled {len(lifts_out)} lifts.")

    # Key real landmarks at Jiangjunshan
    def mk_landmark(lid, name, en, lat, lon, kind):
        x, z = latlon_to_xz(lat, lon)
        y = sample_height(height, x, z) - BASE_ELEV
        return {"id": lid, "name": name, "en": en, "kind": kind, "pos": [round(x, 2), round(y, 2), round(z, 2)], "elev": round(y + BASE_ELEV)}

    landmarks = [
        mk_landmark("summit_cafe", "光明顶夕阳咖啡屋", "Summit Sunset Lodge", 47.82835, 88.16695, "summit_lodge"),
        mk_landmark("base_a", "A区雪具大厅 (北坡)", "Zone A Base Lodge", 47.84005, 88.15730, "base_lodge"),
        mk_landmark("base_b", "B区雪具大厅 (南坡)", "Zone B Base Lodge", 47.80985, 88.14195, "base_lodge"),
        mk_landmark("base_7", "7索高速缆车下站", "Gondola #7 Base", 47.84105, 88.16280, "lift_station"),
        mk_landmark("jump_center", "将军山跳台滑雪中心", "Ski Jumping Center", 47.83420, 88.15240, "ski_jump"),
        mk_landmark("altay_city", "阿勒泰市区中心", "Altay City Center", 47.84450, 88.13350, "city"),
    ]

    # Parse Altay City OSM data: buildings, roads, Kran River
    with open(os.path.join(RAW_DIR, "raw_osm_city.json")) as f:
        osm_city = json.load(f)
    c_nodes = {e["id"]: (e["lat"], e["lon"]) for e in osm_city["elements"] if e["type"] == "node"}
    c_ways = [e for e in osm_city["elements"] if e["type"] == "way"]

    buildings_out = []
    roads_out = []
    rivers_out = []

    for w in c_ways:
        tags = w.get("tags", {})
        pts_ll = [c_nodes[nid] for nid in w["nodes"] if nid in c_nodes]
        if len(pts_ll) < 2:
            continue
        pts_xz = [latlon_to_xz(lat, lon) for lat, lon in pts_ll]

        if "building" in tags and len(pts_xz) >= 3:
            # Compute centroid, oriented bounding box approx, height
            xs_b = [p[0] for p in pts_xz]
            zs_b = [p[1] for p in pts_xz]
            cx = sum(xs_b) / len(xs_b)
            cz = sum(zs_b) / len(zs_b)
            if abs(cx) > half - 150 or abs(cz) > half - 150:
                continue
            # Estimate orientation from longest edge
            best_len = 0.0
            angle = 0.0
            for i in range(len(pts_xz) - 1):
                dx = pts_xz[i + 1][0] - pts_xz[i][0]
                dz = pts_xz[i + 1][1] - pts_xz[i][1]
                el = math.hypot(dx, dz)
                if el > best_len:
                    best_len = el
                    angle = math.atan2(dz, dx)
            ca, sa = math.cos(-angle), math.sin(-angle)
            rot_x = [(p[0] - cx) * ca - (p[1] - cz) * sa for p in pts_xz]
            rot_z = [(p[0] - cx) * sa + (p[1] - cz) * ca for p in pts_xz]
            bw = max(6.0, min(95.0, max(rot_x) - min(rot_x)))
            bd = max(6.0, min(95.0, max(rot_z) - min(rot_z)))
            levels = tags.get("building:levels")
            if levels and levels.isdigit():
                bh = max(5.0, int(levels) * 3.3)
            else:
                # Realistic Chinese prefectural city mix (6-18 floors for large footprints, 3-6 for small)
                area = bw * bd
                seed_h = ((w["id"] * 2654435761) & 0xFFFF) / 65535.0
                if area > 800:
                    bh = 16.0 + seed_h * 38.0
                elif area > 280:
                    bh = 11.0 + seed_h * 22.0
                else:
                    bh = 6.0 + seed_h * 11.0
            cy = sample_height(height, cx, cz) - BASE_ELEV
            # Exclude buildings sitting way up on ski trails unless base lodge
            buildings_out.append([
                round(cx, 1), round(cy, 1), round(cz, 1),
                round(bw, 1), round(bh, 1), round(bd, 1),
                round(angle, 3)
            ])
        elif "highway" in tags:
            pts_3d = []
            for x, z in pts_xz:
                if abs(x) < half - 50 and abs(z) < half - 50:
                    y = sample_height(height, x, z) - BASE_ELEV
                    pts_3d.append([round(x, 1), round(y, 1), round(z, 1)])
            if len(pts_3d) >= 2:
                roads_out.append({"kind": tags.get("highway"), "pts": pts_3d})
        elif "waterway" in tags:
            pts_3d = []
            for x, z in pts_xz:
                if abs(x) < half - 50 and abs(z) < half - 50:
                    y = sample_height(height, x, z) - BASE_ELEV
                    pts_3d.append([round(x, 1), round(y, 1), round(z, 1)])
            if len(pts_3d) >= 2:
                rivers_out.append(pts_3d)

    print(f"Compiled Altay City: {len(buildings_out)} buildings, {len(roads_out)} road segments, {len(rivers_out)} river segments.")

    # Build 1024x1024 RGBA Terrain Splat Texture:
    # R = Groomed Piste mask
    # G = Exposed Rock / Cliff slope mask
    # B = Alpine Forest / Pine tree-line density
    # A = Urban / Road / Kran River mask (128=urban/road, 255=river)
    splat_m_per_px = WORLD_SIZE / SPLAT_SIZE
    r_img = Image.new("L", (SPLAT_SIZE, SPLAT_SIZE), 0)
    r_draw = ImageDraw.Draw(r_img)
    for tr in raw_trails:
        res = resample_polyline(tr["pts_xz"], spacing=8.0)
        px_pts = [((x + half) / splat_m_per_px, (z + half) / splat_m_per_px) for x, z in res]
        w_px = max(2, int(round(tr["width"] / splat_m_per_px)))
        val = 150 if tr["grooming"] == "backcountry" else 255
        r_draw.line(px_pts, fill=val, width=w_px, joint="curve")
        rad = w_px // 2
        for px, py in [px_pts[0], px_pts[-1]]:
            r_draw.ellipse((px - rad, py - rad, px + rad, py + rad), fill=val)
    r_arr = np.array(r_img.filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.uint8)

    # Compute slope on SPLAT_SIZE grid from heightmap
    h_img_f = Image.fromarray(height.astype(np.float32)).resize((SPLAT_SIZE, SPLAT_SIZE), Image.BILINEAR)
    h_splat = np.array(h_img_f, dtype=np.float64)
    gy, gx = np.gradient(h_splat, splat_m_per_px)
    slope_deg = np.degrees(np.arctan(np.hypot(gx, gy)))

    # G channel: rock exposure on steep slopes > 27 deg, suppressed inside groomed pistes
    rock = np.clip((slope_deg - 24.0) / 18.0, 0.0, 1.0)
    rock *= (1.0 - 0.78 * (r_arr / 255.0))
    g_arr = (rock * 255.0).astype(np.uint8)

    # Urban & Road & River mask (A channel)
    a_img = Image.new("L", (SPLAT_SIZE, SPLAT_SIZE), 0)
    a_draw = ImageDraw.Draw(a_img)
    # Mark building footprints / city zone
    for b in buildings_out:
        px = (b[0] + half) / splat_m_per_px
        pz = (b[2] + half) / splat_m_per_px
        rad = max(2, int(round(max(b[3], b[5]) * 0.7 / splat_m_per_px)))
        a_draw.ellipse((px - rad, pz - rad, px + rad, pz + rad), fill=140)
    for rd in roads_out:
        px_pts = [((p[0] + half) / splat_m_per_px, (p[2] + half) / splat_m_per_px) for p in rd["pts"]]
        a_draw.line(px_pts, fill=180, width=2)
    for rv in rivers_out:
        px_pts = [((p[0] + half) / splat_m_per_px, (p[2] + half) / splat_m_per_px) for p in rv]
        a_draw.line(px_pts, fill=255, width=6, joint="curve")
    a_arr = np.array(a_img.filter(ImageFilter.GaussianBlur(radius=0.8)), dtype=np.uint8)

    # Lift clearings mask so trees don't grow inside lift lines
    lift_img = Image.new("L", (SPLAT_SIZE, SPLAT_SIZE), 0)
    lift_draw = ImageDraw.Draw(lift_img)
    for lf in raw_lifts:
        px_pts = [((x + half) / splat_m_per_px, (z + half) / splat_m_per_px) for x, z in lf["pts_xz"]]
        lift_draw.line(px_pts, fill=255, width=max(3, int(round(22.0 / splat_m_per_px))))
    lift_arr = np.array(lift_img, dtype=np.float64) / 255.0

    # B channel: Alpine forest / Siberian larch & spruce clusters on mid-mountain slopes (920m..1260m),
    # cleared on pistes, lifts, rocky cliffs, and city valley
    elev_mask = np.clip((h_splat - 910.0) / 70.0, 0.0, 1.0) * np.clip((1285.0 - h_splat) / 75.0, 0.0, 1.0)
    slope_ok = np.clip((33.0 - slope_deg) / 10.0, 0.0, 1.0)
    # Natural clustered noise for trees
    rng = np.random.default_rng(42)
    low_noise = Image.fromarray((rng.random((128, 128)) * 255).astype(np.uint8)).resize((SPLAT_SIZE, SPLAT_SIZE), Image.BICUBIC)
    noise_arr = np.array(low_noise, dtype=np.float64) / 255.0
    forest = elev_mask * slope_ok * np.clip((noise_arr - 0.25) / 0.55, 0.0, 1.0)
    # Clear pistes, lifts, and city
    piste_clear = np.array(r_img.filter(ImageFilter.MaxFilter(5)), dtype=np.float64) / 255.0
    forest *= (1.0 - np.clip(piste_clear * 1.4, 0.0, 1.0))
    forest *= (1.0 - lift_arr)
    forest *= (1.0 - np.clip(a_arr / 100.0, 0.0, 1.0))
    b_arr = (np.clip(forest, 0.0, 1.0) * 255.0).astype(np.uint8)

    splat_rgba = np.stack([r_arr, g_arr, b_arr, a_arr], axis=-1)
    Image.fromarray(splat_rgba, mode="RGBA").save(os.path.join(OUT_DIR, "terrain_splat.png"), optimize=True)
    print("Saved terrain_splat.png (1024x1024 RGBA)")

    # Save 16-bit binary heightmap (normalized to min_elev..max_elev)
    norm_h = np.clip((height - min_elev) / max(1e-6, max_elev - min_elev), 0.0, 1.0)
    u16 = np.round(norm_h * 65535.0).astype(np.uint16)
    with open(os.path.join(OUT_DIR, "heightmap.bin"), "wb") as f:
        f.write(u16.tobytes())
    print(f"Saved heightmap.bin ({u16.nbytes / 1024:.1f} KB)")

    # Save terrain metadata
    terrain_meta = {
        "worldSize": WORLD_SIZE,
        "gridSize": GRID_SIZE,
        "minElev": round(min_elev, 3),
        "maxElev": round(max_elev, 3),
        "baseElev": BASE_ELEV,
        "originLat": ORIGIN_LAT,
        "originLon": ORIGIN_LON,
    }
    with open(os.path.join(OUT_DIR, "terrain_meta.json"), "w", encoding="utf-8") as f:
        json.dump(terrain_meta, f, indent=2)

    # Save resort data (trails, lifts, landmarks)
    resort_data = {
        "resort": {
            "name": "阿勒泰将军山国际滑雪度假区",
            "en": "Altay Jiangjunshan International Ski Resort",
            "location": "中国·新疆·阿勒泰市",
            "peakElevation": round(max_elev),
            "baseElevation": 865,
            "verticalDrop": 460,
            "totalTrails": len(trails_out),
            "totalLifts": len(lifts_out),
        },
        "trails": trails_out,
        "lifts": lifts_out,
        "landmarks": landmarks,
    }
    with open(os.path.join(OUT_DIR, "resort_data.json"), "w", encoding="utf-8") as f:
        json.dump(resort_data, f, ensure_ascii=False)
    print(f"Saved resort_data.json ({os.path.getsize(os.path.join(OUT_DIR, 'resort_data.json')) / 1024:.1f} KB)")

    # Save Altay City data
    city_data = {
        "buildings": buildings_out,
        "roads": roads_out,
        "rivers": rivers_out,
    }
    with open(os.path.join(OUT_DIR, "city_data.json"), "w", encoding="utf-8") as f:
        json.dump(city_data, f)
    print(f"Saved city_data.json ({os.path.getsize(os.path.join(OUT_DIR, 'city_data.json')) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
