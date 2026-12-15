#!/usr/bin/env python3
"""
Build real-data 3D Global Earth runtime assets for OpenSki:
  - public/data/earth/earth_albedo.webp    (Real NASA Blue Marble satellite imagery, alpine-calibrated)
  - public/data/earth/earth_relief.webp    (Packed R=real global DEM relief, G=real ocean water mask, B=winter snow/mountain mask)
  - public/data/earth/earth_countries.json (Real Natural Earth 50m country borders + official China boundary from china_outer_border.json)
  - public/data/earth/world_atlas.json     (Global ski countries registry: China lit + 11 iconic global ski nations)

Raw source files are cached under raw_data/earth/ (gitignored).
"""

import json
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_data" / "earth"
OUT_DIR = ROOT / "public" / "data" / "earth"
RAW_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

SOURCES = {
    "ne_50m_countries.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "earth_blue_marble.jpg": "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg",
    "earth_topology.png": "https://unpkg.com/three-globe/example/img/earth-topology.png",
    "earth_water.png": "https://unpkg.com/three-globe/example/img/earth-water.png",
}


def download_cached(filename: str, url: str) -> Path:
    dest = RAW_DIR / filename
    if dest.exists() and dest.stat().st_size > 10_000:
        print(f"  [cache] {filename} ({dest.stat().st_size:,} bytes)")
        return dest
    print(f"  [fetch] {filename} <- {url}")
    r = requests.get(url, timeout=60, headers={"User-Agent": "OpenSki-EarthBuilder/1.0"})
    r.raise_for_status()
    dest.write_bytes(r.content)
    print(f"  [saved] {filename} ({dest.stat().st_size:,} bytes)")
    return dest


def rdp_simplify(pts, eps: float):
    """Iterative Ramer-Douglas-Peucker simplification for lon/lat polyline."""
    if len(pts) <= 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    eps2 = eps * eps
    while stack:
        s, e = stack.pop()
        if e - s <= 1:
            continue
        x1, y1 = pts[s]
        x2, y2 = pts[e]
        dx = x2 - x1
        dy = y2 - y1
        denom = dx * dx + dy * dy
        max_d2 = -1.0
        idx = -1
        for i in range(s + 1, e):
            px, py = pts[i]
            if denom < 1e-12:
                d2 = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / denom))
                cx = x1 + t * dx
                cy = y1 + t * dy
                d2 = (px - cx) ** 2 + (py - cy) ** 2
            if d2 > max_d2:
                max_d2 = d2
                idx = i
        if max_d2 > eps2 and idx != -1:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [pts[i] for i in range(len(pts)) if keep[i]]


def ring_area_bbox(ring):
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return (max(xs) - min(xs)) * (max(ys) - min(ys))


def build_earth_textures():
    print("\n1. Building real NASA Blue Marble albedo & packed relief/water textures...")
    albedo_path = download_cached("earth_blue_marble.jpg", SOURCES["earth_blue_marble.jpg"])
    topo_path = download_cached("earth_topology.png", SOURCES["earth_topology.png"])
    water_path = download_cached("earth_water.png", SOURCES["earth_water.png"])

    albedo = Image.open(albedo_path).convert("RGB")
    topo = Image.open(topo_path).convert("L")
    water = Image.open(water_path).convert("L")
    print(f"  Raw sizes: albedo={albedo.size}, topo={topo.size}, water={water.size}")

    RESAMPLE_LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
    RESAMPLE_BILINEAR = getattr(Image, "Resampling", Image).BILINEAR

    # Target ultra-crisp 4096x2048 albedo
    target_w = min(4096, max(2048, albedo.size[0]))
    target_h = target_w // 2
    if albedo.size != (target_w, target_h):
        albedo = albedo.resize((target_w, target_h), RESAMPLE_LANCZOS)

    relief_w, relief_h = 2048, 1024
    topo_r = topo.resize((relief_w, relief_h), RESAMPLE_LANCZOS)
    water_r = water.resize((relief_w, relief_h), RESAMPLE_LANCZOS)

    # Subtle alpine clarity grade on albedo: deep crisp sapphire oceans + slightly higher land contrast
    alb_arr = np.asarray(albedo, dtype=np.float32) / 255.0
    topo_for_alb = np.asarray(topo.resize((target_w, target_h), RESAMPLE_BILINEAR), dtype=np.float32) / 255.0
    water_for_alb = np.asarray(water.resize((target_w, target_h), RESAMPLE_BILINEAR), dtype=np.float32) / 255.0

    # water_mask: in three-globe earth-water.png, oceans are white (~255), land is black (~0)
    ocean_mean_check = water_for_alb.mean()
    print(f"  Water mask mean={ocean_mean_check:.3f} (expect ~0.68 for ocean=1)")
    is_ocean = np.clip(water_for_alb, 0.0, 1.0)
    is_land = 1.0 - is_ocean

    # Enhance land contrast gently & give high alpine peaks subtle snow-cap crispness
    # Latitude grid for realistic winter alpine snow emphasis (northern ski belts & high peaks)
    lat_deg = np.linspace(90.0, -90.0, target_h, dtype=np.float32)[:, None]
    abs_lat = np.abs(lat_deg)
    # High-elevation peaks (topo > 0.35) get subtle crisp alpine highlight, preserving real Blue Marble colors
    alpine_snow = np.clip((topo_for_alb - 0.32) * 1.45, 0.0, 0.42) * is_land * np.clip((abs_lat - 18.0) / 22.0, 0.25, 1.0)

    # Deepen ocean slightly toward refined nocturnal-alpine sapphire so glowing borders & ski markers pop cleanly
    ocean_tint = np.stack([
        alb_arr[..., 0] * 0.78 + 0.015,
        alb_arr[..., 1] * 0.88 + 0.045,
        alb_arr[..., 2] * 1.04 + 0.095,
    ], axis=-1)

    land_bright = np.clip(alb_arr * 1.10 + 0.02, 0.0, 1.0)
    snow_col = np.array([0.92, 0.96, 1.0], dtype=np.float32)
    land_alpine = land_bright * (1.0 - alpine_snow[..., None]) + snow_col * alpine_snow[..., None]

    blended = ocean_tint * is_ocean[..., None] + land_alpine * is_land[..., None]
    blended = np.clip(blended * 255.0, 0, 255).astype(np.uint8)
    out_albedo = Image.fromarray(blended, mode="RGB")
    out_albedo = ImageEnhance.Contrast(out_albedo).enhance(1.06)
    albedo_out_path = OUT_DIR / "earth_albedo.webp"
    out_albedo.save(albedo_out_path, format="WEBP", quality=86, method=5)
    print(f"  Wrote {albedo_out_path.name}: {out_albedo.size}, {albedo_out_path.stat().st_size:,} bytes")

    # Pack earth_relief.webp:
    #   R = real global elevation topography (0..255)
    #   G = real ocean water mask (255 = ocean, 0 = land)
    #   B = alpine snow/mountain prominence mask (0..255)
    topo_np = np.asarray(topo_r, dtype=np.float32)
    water_np = np.asarray(water_r, dtype=np.float32)
    lat_r = np.linspace(90.0, -90.0, relief_h, dtype=np.float32)[:, None]
    snow_mask = np.clip((topo_np / 255.0 - 0.22) * 1.8, 0.0, 1.0) * (1.0 - water_np / 255.0) * np.clip((np.abs(lat_r) - 15.0) / 30.0, 0.2, 1.0)
    packed = np.stack([
        np.clip(topo_np, 0, 255).astype(np.uint8),
        np.clip(water_np, 0, 255).astype(np.uint8),
        np.clip(snow_mask * 255.0, 0, 255).astype(np.uint8),
    ], axis=-1)
    relief_img = Image.fromarray(packed, mode="RGB")
    relief_out_path = OUT_DIR / "earth_relief.webp"
    relief_img.save(relief_out_path, format="WEBP", quality=84, method=5)
    print(f"  Wrote {relief_out_path.name}: {relief_img.size}, {relief_out_path.stat().st_size:,} bytes")


def build_country_borders():
    print("\n2. Building real Natural Earth 50m country borders + official China outline...")
    ne_path = download_cached("ne_50m_countries.geojson", SOURCES["ne_50m_countries.geojson"])
    with open(ne_path, "r", encoding="utf-8") as f:
        ne_data = json.load(f)

    # Load official China outer border segments from public/data/china_outer_border.json
    # and official province rings from public/data/china_atlas.json so China on the globe
    # uses 100% consistent standard Chinese cartography (including Hainan & Taiwan).
    china_border_path = ROOT / "public" / "data" / "china_outer_border.json"
    with open(china_border_path, "r", encoding="utf-8") as f:
        china_outer = json.load(f)

    # Highlighted ski nations ISO codes get slightly finer detail (0.14 deg), others 0.30 deg
    KEY_SKI_ISOS = {"JPN", "CHE", "FRA", "AUT", "ITA", "USA", "CAN", "NOR", "NZL", "KOR", "CHL"}
    # Skip Natural Earth CHN & TWN polygons because we render China using our official china_outer_border.json!
    SKIP_ISOS = {"CHN", "TWN", "HKG", "MAC", "ATA"}

    world_lines = []     # [lon1, lat1, lon2, lat2] or polyline lists [[lon,lat], ...]
    ski_country_rings = {}  # iso -> list of simplified rings [[lon,lat], ...]

    for feat in ne_data.get("features", []):
        props = feat.get("properties", {})
        iso = props.get("ISO_A3") or props.get("ADM0_A3") or ""
        if iso == "-99":
            iso = props.get("ADM0_A3") or props.get("SOV_A3") or ""
        if iso in SKIP_ISOS:
            continue

        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom.get("type")
        polys = []
        if gtype == "Polygon":
            polys = [geom["coordinates"][0]]
        elif gtype == "MultiPolygon":
            polys = [p[0] for p in geom["coordinates"] if p]

        is_key = iso in KEY_SKI_ISOS
        eps = 0.16 if is_key else 0.34
        min_bbox_area = 0.25 if is_key else 0.9

        kept_rings = []
        for ring in polys:
            if len(ring) < 4:
                continue
            if ring_area_bbox(ring) < min_bbox_area:
                continue
            simp = rdp_simplify(ring, eps)
            if len(simp) < 4:
                continue
            rounded = [[round(p[0], 2), round(p[1], 2)] for p in simp]
            kept_rings.append(rounded)
            world_lines.append(rounded)

        if is_key and kept_rings:
            ski_country_rings[iso] = kept_rings

    # Convert China official outer border segments into clean simplified polylines + keep segments
    # Stitch contiguous segments from china_outer_border.json for ultra-compact smooth lines
    raw_segs = china_outer.get("segments", [])
    print(f"  China official outer border raw segments: {len(raw_segs)}")
    # Build adjacency or chain consecutive segments
    chains = []
    cur_chain = []
    for seg in raw_segs:
        x1, y1, x2, y2 = seg
        if not cur_chain:
            cur_chain = [[x1, y1], [x2, y2]]
        else:
            lx, ly = cur_chain[-1]
            if (lx - x1) ** 2 + (ly - y1) ** 2 < 0.0025:
                cur_chain.append([x2, y2])
            else:
                chains.append(cur_chain)
                cur_chain = [[x1, y1], [x2, y2]]
    if cur_chain:
        chains.append(cur_chain)

    china_chains = []
    for ch in chains:
        simp = rdp_simplify(ch, 0.09)
        if len(simp) >= 2:
            china_chains.append([[round(p[0], 2), round(p[1], 2)] for p in simp])
    print(f"  China simplified polylines: {len(china_chains)} (total pts: {sum(len(c) for c in china_chains)})")

    out = {
        "source": "Natural Earth 50m Admin-0 Countries + Official China Standard Border",
        "worldRings": world_lines,
        "chinaLines": china_chains,
        "skiCountryRings": ski_country_rings,
    }
    countries_path = OUT_DIR / "earth_countries.json"
    with open(countries_path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print(f"  Wrote {countries_path.name}: {len(world_lines)} world rings, {len(ski_country_rings)} ski country overlays, {countries_path.stat().st_size:,} bytes")


def build_world_atlas_registry():
    print("\n3. Building public/data/earth/world_atlas.json...")
    # Load curated China counts from china_atlas.json
    china_atlas_path = ROOT / "public" / "data" / "china_atlas.json"
    with open(china_atlas_path, "r", encoding="utf-8") as f:
        ca = json.load(f)
    total_china_active = len(ca.get("activeResorts", []))

    countries = [
        {
            "id": "china",
            "iso": "CHN",
            "name": "中国",
            "en": "China",
            "continent": "亚洲",
            "status": "lit",
            "lat": 36.2,
            "lon": 103.8,
            "cameraAlt": 2.35,
            "mountainRanges": "阿尔泰山 · 天山 · 长白山 · 燕山 · 秦岭 · 岷山",
            "peakElevation": 3377,
            "season": "10月下旬 — 次年5月",
            "tagline": "覆盖新疆阿勒泰粉雪圣殿、崇礼冬奥核心雪区、东北长白山/松花湖林海雪原与西南西北高山雪场，全实景卫星 DEM 建模。",
            "flagshipPreview": ["禾木吉克普林", "阿勒泰将军山", "可可托海", "崇礼万龙", "吉林北大湖", "万峰通化"],
            "activeResortCount": total_china_active,
            "regionCount": 5,
        },
        {
            "id": "japan",
            "iso": "JPN",
            "name": "日本",
            "en": "Japan",
            "continent": "亚洲",
            "status": "planned",
            "lat": 38.5,
            "lon": 138.2,
            "cameraAlt": 2.45,
            "mountainRanges": "北海道羊蹄山 · 日本北阿尔卑斯 · 志贺高原",
            "peakElevation": 2307,
            "season": "12月 — 次年5月",
            "tagline": "世界闻名的 JAPOW 深粉雪天堂，涵盖北海道二世谷、留寿都、富良野及本州白马八方尾根与志贺高原。",
            "flagshipPreview": ["二世谷 Niseko", "白马八方尾根", "留寿都 Rusutsu", "志贺高原", "富良野"],
            "activeResortCount": 0,
            "regionCount": 3,
        },
        {
            "id": "switzerland",
            "iso": "CHE",
            "name": "瑞士",
            "en": "Switzerland",
            "continent": "欧洲",
            "status": "planned",
            "lat": 46.8,
            "lon": 8.2,
            "cameraAlt": 2.35,
            "mountainRanges": "瓦莱州阿尔卑斯 · 恩加丁 · 伯尔尼高地",
            "peakElevation": 3899,
            "season": "11月 — 次年5月（冰川全年）",
            "tagline": "欧洲现代高山滑雪发源地，坐拥马特洪峰冰川天堂、韦尔比耶四峡谷、圣莫里茨与少女峰铁道雪域。",
            "flagshipPreview": ["采尔马特 Zermatt", "韦尔比耶 Verbier", "圣莫里茨 St. Moritz", "萨斯费 Saas-Fee"],
            "activeResortCount": 0,
            "regionCount": 4,
        },
        {
            "id": "france",
            "iso": "FRA",
            "name": "法国",
            "en": "France",
            "continent": "欧洲",
            "status": "planned",
            "lat": 45.6,
            "lon": 5.8,
            "cameraAlt": 2.4,
            "mountainRanges": "萨瓦阿尔卑斯 · 勃朗峰山区",
            "peakElevation": 3842,
            "season": "11月下旬 — 次年5月",
            "tagline": "拥有全球最大互联雪区“三峡谷”（600km 雪道）及自由式登山滑雪圣地霞慕尼南针峰。",
            "flagshipPreview": ["三峡谷 Les 3 Vallées", "霞慕尼 Chamonix", "瓦勒迪泽尔 Val d'Isère", "蒂涅 Tignes"],
            "activeResortCount": 0,
            "regionCount": 3,
        },
        {
            "id": "austria",
            "iso": "AUT",
            "name": "奥地利",
            "en": "Austria",
            "continent": "欧洲",
            "status": "planned",
            "lat": 47.3,
            "lon": 13.3,
            "cameraAlt": 2.35,
            "mountainRanges": "蒂罗尔阿尔卑斯 · 阿尔贝格 · 萨尔茨堡州",
            "peakElevation": 3340,
            "season": "11月 — 次年5月",
            "tagline": "阿尔卑斯核心雪国，汇聚圣安东、基茨比厄尔哈嫩卡姆速降赛道、索尔登冰川与伊施格尔。",
            "flagshipPreview": ["圣安东 St. Anton", "基茨比厄尔 Kitzbühel", "索尔登 Sölden", "伊施格尔 Ischgl"],
            "activeResortCount": 0,
            "regionCount": 3,
        },
        {
            "id": "italy",
            "iso": "ITA",
            "name": "意大利",
            "en": "Italy",
            "continent": "欧洲",
            "status": "planned",
            "lat": 46.3,
            "lon": 11.4,
            "cameraAlt": 2.4,
            "mountainRanges": "多洛米蒂白岩山脉 · 瓦莱达奥斯塔",
            "peakElevation": 3480,
            "season": "12月 — 次年4月下旬",
            "tagline": "2026 米兰-科尔蒂纳冬奥雪域，壮丽的粉红白云岩多洛米蒂超级滑雪区与塞拉隆达环线。",
            "flagshipPreview": ["多洛米蒂 Dolomiti", "科尔蒂纳 Cortina", "切尔维尼亚 Cervinia", "利维尼奥"],
            "activeResortCount": 0,
            "regionCount": 2,
        },
        {
            "id": "usa",
            "iso": "USA",
            "name": "美国",
            "en": "United States",
            "continent": "北美洲",
            "status": "planned",
            "lat": 40.2,
            "lon": -108.8,
            "cameraAlt": 2.55,
            "mountainRanges": "落基山脉 · 瓦萨奇山脉 · 内华达山脉",
            "peakElevation": 3962,
            "season": "11月 — 次年5月",
            "tagline": "横跨科罗拉多干粉、犹他香槟粉雪与怀俄明陡峭碗槽的北美高山大场矩阵。",
            "flagshipPreview": ["阿斯本 Aspen", "范尔 Vail", "杰克逊霍尔 Jackson Hole", "帕克城 Park City"],
            "activeResortCount": 0,
            "regionCount": 4,
        },
        {
            "id": "canada",
            "iso": "CAN",
            "name": "加拿大",
            "en": "Canada",
            "continent": "北美洲",
            "status": "planned",
            "lat": 51.2,
            "lon": -118.2,
            "cameraAlt": 2.55,
            "mountainRanges": "海岸山脉 · 加拿大落基山脉 · 哥伦比亚山脉",
            "peakElevation": 2730,
            "season": "11月下旬 — 次年5月",
            "tagline": "北美规模最大的惠斯勒黑梳山、粉雪公路雷夫尔斯托克与班夫国家公园三大名场。",
            "flagshipPreview": ["惠斯勒黑梳山 Whistler", "班夫阳光村 Sunshine", "露易丝湖 Lake Louise", "雷夫尔斯托克"],
            "activeResortCount": 0,
            "regionCount": 3,
        },
        {
            "id": "norway",
            "iso": "NOR",
            "name": "挪威",
            "en": "Norway",
            "continent": "欧洲",
            "status": "planned",
            "lat": 62.2,
            "lon": 10.5,
            "cameraAlt": 2.45,
            "mountainRanges": "斯堪的纳维亚山脉 · 极圈峡湾",
            "peakElevation": 1450,
            "season": "11月 — 次年5月",
            "tagline": "现代滑雪文化发源地，北极圈峡湾雪山纳尔维克与北欧最大综合场特吕西尔。",
            "flagshipPreview": ["特吕西尔 Trysil", "海姆瑟达尔 Hemsedal", "纳尔维克 Narvikfjellet"],
            "activeResortCount": 0,
            "regionCount": 2,
        },
        {
            "id": "new_zealand",
            "iso": "NZL",
            "name": "新西兰",
            "en": "New Zealand",
            "continent": "大洋洲",
            "status": "planned",
            "lat": -44.6,
            "lon": 169.1,
            "cameraAlt": 2.45,
            "mountainRanges": "南阿尔卑斯山脉 · 皇后镇/瓦纳卡",
            "peakElevation": 2088,
            "season": "6月 — 10月（南半球反季）",
            "tagline": "北半球夏季的反季训练与公园圣地，皇后镇与瓦纳卡四大高山无树线雪场。",
            "flagshipPreview": ["卡德罗纳 Cardrona", "卓越山 Remarkables", "三锥山 Treble Cone", "皇冠峰"],
            "activeResortCount": 0,
            "regionCount": 2,
        },
        {
            "id": "south_korea",
            "iso": "KOR",
            "name": "韩国",
            "en": "South Korea",
            "continent": "亚洲",
            "status": "planned",
            "lat": 37.5,
            "lon": 128.4,
            "cameraAlt": 2.35,
            "mountainRanges": "太白山脉 · 江原道平昌",
            "peakElevation": 1458,
            "season": "12月 — 次年3月下旬",
            "tagline": "2018 平昌冬奥雪域，包含龙平度假村、凤凰平昌公园与夜场文化极佳的江原道雪场。",
            "flagshipPreview": ["龙平度假村 Yongpyong", "凤凰平昌 Phoenix", "海云 High1"],
            "activeResortCount": 0,
            "regionCount": 1,
        },
        {
            "id": "chile",
            "iso": "CHL",
            "name": "智利",
            "en": "Chile",
            "continent": "南美洲",
            "status": "planned",
            "lat": -33.4,
            "lon": -70.2,
            "cameraAlt": 2.5,
            "mountainRanges": "安第斯山脉高海拔雪域",
            "peakElevation": 3670,
            "season": "6月下旬 — 10月（南半球反季）",
            "tagline": "海拔超 3600 米的南美安第斯高山巨场，国家队夏季反季速降与大回转训练基地。",
            "flagshipPreview": ["巴列内瓦多 Valle Nevado", "波蒂略 Portillo", "埃尔科罗拉多"],
            "activeResortCount": 0,
            "regionCount": 2,
        },
    ]

    atlas = {
        "version": "2.0",
        "sources": [
            "NASA Blue Marble Next Generation",
            "ETOPO / Global Topography & Ocean Mask",
            "Natural Earth 50m Admin-0 Countries",
            "Official China Standard Cartographic Boundary",
        ],
        "countries": countries,
    }
    out_path = OUT_DIR / "world_atlas.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(atlas, f, indent=2, ensure_ascii=False)
    print(f"  Wrote {out_path.name}: {len(countries)} countries ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build_earth_textures()
    build_country_borders()
    build_world_atlas_registry()
    print("\nDone! Global Earth assets ready in public/data/earth/.")
