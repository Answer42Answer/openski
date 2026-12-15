"""Compile the Northeast atlas from measured lines; no generated fallback pistes.
Run at repository root. See docs/northeast.md for sources and commands.
"""
import json, math, re, gzip, subprocess
from pathlib import Path
from collections import Counter
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import isotonic_regression
from shapely.geometry import LineString, Polygon, box
from northeast_terrain import cfg, raw, world, dem
from northeast_bands import scenes
from northeast_specs import CAPACITY, REFERENCES, lift_details, run_details
from northeast_climate import climate
from build_xinjiang_atlas_and_resorts import normalize_diff
from calibrate_xinjiang_trails_and_lifts import finalize_trail_metrics


DATA = Path("public/data")
ATLAS = DATA / "china_atlas.json"
# key, full name, short name, English, prefecture, region, local description.
NAMES = {
    "hl_yabuli": (
        "亚布力阳光滑雪度假村",
        "亚布力阳光",
        "Yabuli Sun Mountain",
        "哈尔滨市 · 尚志市",
        "张广才岭",
        "沿阳光 A、B 索探索两片山坡，不含相邻训练区。",
    ),
    "hl_jihua": (
        "哈尔滨吉华长寿山滑雪场",
        "吉华长寿山",
        "Jihua Changshoushan",
        "哈尔滨市 · 宾县",
        "长寿山",
        "按公开地图还原历史线路，当前雪季运营情况未确认。",
    ),
    "jl_beidahu": (
        "吉林北大湖滑雪度假区",
        "北大湖",
        "Beidahu",
        "吉林市 · 永吉县",
        "长白山系 · 大顶子山",
        "南楼大道横穿山脊，青云大道由高处蜿蜒回到山谷。",
    ),
    "jl_songhuahu": (
        "中旅松花湖度假区",
        "松花湖",
        "Songhua Lake",
        "吉林市 · 丰满区",
        "大青山",
        "从大青山主脊滑向山脚，沿 A 区和 G 区切换坡面。",
    ),
    "jl_wanfeng": (
        "万峰通化滑雪度假区",
        "万峰通化",
        "Wanfeng Tonghua",
        "通化市 · 东昌区",
        "长白山系 · 金厂镇",
        "乘 A 索上山，沿 C、D、E 区的雪道体验连续的山势变化。",
    ),
    "jl_changbaishan_wanda": (
        "长白山万达国际度假区",
        "长白山万达",
        "Wanda Changbaishan",
        "白山市 · 抚松县",
        "长白山西麓",
        "从将军索到帅索，两侧林间雪道沿不同坡向展开。",
    ),
    "jl_changbaishan_luneng": (
        "长白山华美胜地滑雪场",
        "长白山华美胜地",
        "Changbaishan Huamei",
        "白山市 · 抚松县",
        "长白山西麓",
        "原鲁能胜地，C、D 两条吊椅连接林间缓坡。",
    ),
    "jl_miaoxiangshan": (
        "长春庙香山温泉滑雪度假区",
        "庙香山",
        "Miaoxiangshan",
        "长春市 · 九台区",
        "庙香山",
        "从山顶沿编号雪道下滑，穿过两条吊椅线之间的坡地。",
    ),
    "jl_lianhuashan": (
        "长春莲花山滑雪场",
        "长春莲花山",
        "Changchun Lianhuashan",
        "长春市 · 莲花山",
        "莲花山",
        "从 C 区的陡坡到 A 区的缓坡，沿山脚折返。",
    ),
    "ln_dongbeiya": (
        "沈阳东北亚国际滑雪场",
        "沈阳东北亚",
        "Shenyang Northeast Asia",
        "沈阳市 · 沈北新区",
        "长白山余脉 · 棋盘山",
        "从钻石道滑向山腰，接紫水晶道返回山脚。",
    ),
}
# Average width (metres), keyed by the operator's trail table.
BEIDAHU_WIDTH = {
    "阳光大道": 100,
    "凌云大道": 40,
    "H10追风大道": 38,
    "星光大道": 32,
    "H5": 25,
    "H6岗梁道": 30,
    "H7": 25,
    "H11": 55,
    "H12": 50,
    "H13": 45,
    "H15": 45,
    "H16慕雪道": 40,
    "H18南楼大道": 35,
    "D3": 40,
    "D4": 45,
    "D5昆仑大道": 32,
    "林海雪原": 10,
    "D8": 40,
    "D9": 40,
    "D10": 35,
    "D11": 32,
    "D12": 50,
    "D13闪电道": 12,
    "D14青云大道": 45,
    "D15逍遥大道": 12,
    "挑战者之路": 25,
    "D16": 40,
    "D17": 35,
    "D18": 35,
    "D19": 40,
    "D20": 40,
    "D21": 30,
    "D22": 40,
    "蘑菇道": 40,
}
BEIDAHU_WIDTH["H16暮雪道"] = BEIDAHU_WIDTH["H16慕雪道"]


def dump(path, value):
    path.write_text(
        json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"
    )


def raster(root, filename, h):
    lo, hi = float(h.min()), float(h.max())
    np.rint((h - lo) * 65535 / (hi - lo)).astype("<u2").tofile(root / filename)
    return dict(gridSize=len(h), minElev=round(lo, 4), maxElev=round(hi, 4))


def terrain(k):
    root = DATA / "resorts" / k
    root.mkdir(exist_ok=True)
    (raw / k).mkdir(exist_ok=True)
    lon, lat, _ = cfg[k]
    h = dem(k, 14)
    m = raster(root, "heightmap.bin", h)
    base = int(h.min() // 50 * 50)
    m.update(
        worldSize=world(k),
        baseElev=base,
        originLat=lat,
        originLon=lon,
        treelineMinElev=base,
        treelineMaxElev=math.ceil(h.max()) + 25,
        forestDensity=1.16,
        valleyBuildingMaxElev=math.ceil(h.max()),
    )
    dump(root / "terrain_meta.json", m)
    wide = dem(k, 11, 1025)
    wide.astype("<f4").tofile(raw / k / "horizon.f32")
    out = raster(
        root,
        "outer_vista_dem.bin",
        map_coordinates(
            wide, np.meshgrid(*[np.linspace(0, 1024, 256)] * 2, indexing="ij"), order=1
        ),
    )
    out.update(outerWorldSize=56000, innerWorldSize=world(k), baseElev=base, waterLevelElev=None)
    dump(root / "outer_vista_meta.json", out)
    print(k, round(h.min()), round(h.max()), flush=True)


# Crossing a bounding box is not proof of membership. Filter neighbouring
# training and jumping areas and unsupported surface tows explicitly.
EXCLUDED = {
    "hl_yabuli": {640840687, 640840689, 640840690, 747244102, 893821925, 893821928, 893821929},
    "jl_beidahu": {1291642886},
}
LIFT_TYPES = {"chair_lift": "chair_lift", "magic_carpet": "magic_carpet", "gondola": "gondola"}
# See docs/northeast.md for the two facilities where OSM's type conflicts
# with the equipment list or the operator's description of the carriers.
CORRECTIONS = {
    1206831874: "chair_lift",
    1206831881: "chair_lift",
    141730462: "chair_lift",
    1354183481: "chair_lift",
}


def nodes(e, lon, lat):
    return np.array(
        [
            [(v["lon"] - lon) * 111320 * math.cos(math.radians(lat)), (lat - v["lat"]) * 111320]
            for v in e["geometry"]
        ]
    )


def edges(p):
    return np.linalg.norm(np.diff(p, axis=0), axis=1)


def merge(parts):
    # Rejoin only matching trail names at identical OSM nodes. No bridging
    # disconnected endpoints or merging unrelated unnamed ways.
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
        parts[:] = [p for p in parts if p is not b]
    return parts


def resample(p):
    # Sample by distance along the line; keep the original end points.
    s = np.r_[0, edges(p).cumsum()]
    d = np.linspace(0, s[-1], max(5, 1 + round(s[-1] / 10)))
    return np.column_stack([np.interp(d, s, column) for column in p.T])


REFERENCE = {
    "hl_yabuli": "https://www.hlj.gov.cn/hlj/c108520/202212/c00_31464416.shtml",
    "hl_jihua": "https://www.xuenarui.com/resorts/22",
    "jl_beidahu": "https://www.beidahu.com/about/6.html",
    "jl_songhuahu": "https://www.jl.gov.cn/szfzt/jlyhyshjjxs/dxzf/202611/t20261116_3686321.html",
    "jl_wanfeng": "https://huaxue.me/zh/resorts/wanfeng-tonghua",
    "jl_changbaishan_wanda": "https://www.wandaresorts.com/cn/snow/",
    "jl_changbaishan_luneng": "https://huaxue.me/zh/resorts/changbaishan-huamei",
    "jl_miaoxiangshan": "https://www.jl.gov.cn/yaowen/202401/t20240119_3024299.html",
    "jl_lianhuashan": "https://whhlyt.jl.gov.cn/dfwhxx/202611/t20261123_9748378.html",
    "ln_dongbeiya": "https://tyj.shenyang.gov.cn/gzssqly/tyxxfb/202612/t20261207_5129330.html",
}


# Local X/Z metres. The architecture meshes simplify these survey outlines into wings.
ARCHITECTURE = {
    "jl_beidahu": [1363031691, 1363031685, 1363031686, 1123777356, 1123777407, 391540121],
    "jl_songhuahu": [906756831, 906756833, 906756834, 906756835, 1561697274, 1561697273],
}
PHOTO_REFERENCES = {
    "jl_beidahu": {
        "雪道与园区图": "https://66ski.com/pages/guides/beidahuguide.html",
        "新华社·大厅正面约第6秒": "https://www.news.cn/sports/20241211/5e070ae5c7ad4bea8f6eb7b52433c503/c.html",
        "大厅照片": "https://k.sina.cn/article_1249458720_4a793a200200115ma.html",
        "北美时光": "https://www.trip.com/hotels/yongji-hotel-detail-4846803/bdh-beimei-shiguang-apartment-hotel/",
        "Club Med": "https://cn.tripadvisor.com/Hotel_Review-g494936-d11709732-Reviews-Club_Med_Beidahu-Jilin_Jilin.html",
        "山顶餐饮游记": "https://post.smzdm.com/p/awwdk2e4/",
        "说明": "G 索上站附近有餐饮记录，咖啡区借用站侧建筑示意，具体铺位、立面未证实。"
    },
    "jl_songhuahu": {
        "雪道图": "https://www.summitskitour.com/blogs/ski-destinations/lake-songhua-resort-%E2%80%94-a-premium-family-ski-destination-in-northeast-china",
        "山顶与雪道": "https://www.princehotels.co.jp/syoukako/ski.html",
        "雪场与吊厢": "https://www.seibuprince.com/lake-songhua-ski-resort",
        "新华社·度假区航拍": "https://www.news.cn/20250731/7fe331336be042048c22809bfe75b4c0/c.html",
        "王子酒店": "https://summitskitour.com/products/松花湖王子酒店",
        "森之舞台": "https://archinect.com/news/gallery/150052120/14/meta-project-s-triangular-lookout-offers-breathtaking-views-of-the-songhua-lake-resort"
    }
}


def provenance(root, k, osm, trails, lifts):
    item = scenes[k]
    extra = {
        "ln_dongbeiya": [
            "https://finance.sina.com.cn/jjxw/2026-03-06/doc-inhpytzc2814163.shtml",
            "https://m.sy.bendibao.com/tour/ly84535.shtm",
        ],
        "jl_beidahu": ["https://www.jl.gov.cn/yaowen/202604/t20260410_3622551.html"],
        "jl_lianhuashan": ["https://snowly.ski/zh/resorts/changchunlianhuashan/"],
    }
    credit = {
        "雪场": NAMES[k][0],
        "覆盖范围": "公开地图可定位的雪道及提升线路。实际开放范围、道宽、标高和设备可能变化，不用于导航或安全判断。",
        "数据时点": osm["osm3s"]["timestamp_osm_base"],
        "地图": "© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright",
        "雪道和设施": "resort_data.json 的 osmWays 列出雪道原始 way 编号，索道 id 即 way 编号。可在 https://www.openstreetmap.org/way/ 后加编号查阅。",
        "地形": "AWS Terrain Tiles · Terrarium Z14 / Z11 · https://registry.opendata.aws/terrain-tiles/",
        "雪况底图": "Contains modified Copernicus Sentinel data ("
        + item.split("_")[2][:4]
        + ") · Sentinel-2 L2A SCL 20m",
        "影像": item,
        "地表覆盖": "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
        "地表许可": "https://esa-worldcover.org/en/data-access · CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/",
        "线路计数": dict(trails=len(trails), lifts=dict(Counter(l["type"] for l in lifts))),
        "建模方法": "高度按 DEM 采样，对局部逆坡做保序拟合。publishedLength 和 publishedDrop 为资料值，length 和 verticalDrop 为当前建模段。widthSource 为 estimate 时按难度估宽。未列 ratedSpeed 的运速、补点塔架、站房造型、缺少数据的楼高、客流和降雪状态为模拟值。",
        "离线气象": "Open-Meteo / Copernicus ERA5 + ERA5-Land，2023、2024、2025 年 12 月 1 日至次年 2 月 28 日共 270 天。气温、体感、湿度、风速、气压取日均值的平均，风向为每日主导方向的圆均值。非实时观测。https://open-meteo.com/en/docs/historical-weather-api",
        "参数参考": REFERENCES.get(k, {}),
        "索道设备资料": {l["name"]: l["equipmentSource"] for l in lifts if "equipmentSource" in l},
        "总运力来源": "参考公布数据" if k in CAPACITY else "模拟值",
        "地标定位": "按 osmWay 建筑轮廓中心、osmNode 标注点和提升线两端定位。未标海拔的地点使用地形取样。",
        "场地参考": [REFERENCE[k]] + extra.get(k, []),
    }
    if k in ARCHITECTURE:
        credit["建筑参考"] = PHOTO_REFERENCES[k]
        credit["建筑还原"] = "resort_data.json 的 footprints 按 OSM way 编号记录原始轮廓（本地米制 X/Z）。模型按分翼近似，层高、进深、材质、积雪、站房及局部位置依据影像估算，并非实测。"
    (root / "sources.json").write_text(json.dumps(credit, ensure_ascii=False, indent=2) + "\n")


def compile_site(k):
    from calibrate_xinjiang_trails_and_lifts import load_dem

    root = DATA / "resorts" / k
    meta, h = load_dem(root)
    size = world(k)
    base = meta["baseElev"]
    lon, lat, _ = cfg[k]
    full, short, en, pref, mtn, note = NAMES[k]
    src = raw / (k + ".osm.json")
    osm = json.loads(src.read_text())

    def height(p):
        return map_coordinates(h, ((p[:, ::-1] / size + 0.5) * 1024).T, order=1).astype(float)

    def xyz(p):
        return np.column_stack((p[:, 0], height(p) - base, p[:, 1])).round(2).tolist()

    landmarks = {}

    def landmark(name, kind, x, z, source, ele=None):
        if name in landmarks or max(abs(x), abs(z)) >= size / 2 - 50:
            return
        y = height(np.array([[x, z]]))[0]
        elev = float(ele) if ele and re.fullmatch(r"[0-9.]+", ele) else round(y)
        landmarks[name] = dict(
            id=str(next(iter(source.values()))),
            name=name,
            en=name,
            kind=kind,
            pos=[round(x, 2), round(y - base, 2), round(z, 2)],
            elev=elev,
            **source,
        )

    poi = raw / (k + ".poi.json")
    if poi.exists():
        for e in json.loads(poi.read_text())["elements"]:
            t = e["tags"]
            if t.get("natural") == "peak" or t.get("tourism") == "viewpoint":
                x, z = nodes({"geometry": [e]}, lon, lat)[0]
                landmark(t["name"], "peak", x, z, dict(osmNode=e["id"]), t.get("ele"))
            elif re.search("餐厅|饭店|酒店|雪具大厅|游客中心|咖啡屋|度假服务中心", t["name"]):
                x, z = nodes({"geometry": [e]}, lon, lat)[0]
                landmark(
                    t["name"],
                    "hotel" if t.get("tourism") == "hotel" else "facility",
                    x,
                    z,
                    dict(osmNode=e["id"]),
                )
            elif t.get("tourism") == "information" and k == "ln_dongbeiya":
                x, z = nodes({"geometry": [e]}, lon, lat)[0]
                landmark("东北亚滑雪场信息点", "facility", x, z, dict(osmNode=e["id"]))
    for e in osm["elements"]:
        if e["type"] == "node" and "索中站" in e["tags"].get("name", ""):
            x, z = nodes({"geometry": [e]}, lon, lat)[0]
            landmark(e["tags"]["name"], "facility", x, z, dict(osmNode=e["id"]))
    parts = []
    lifts = []
    omitted = []
    footprints = {}
    buildings = []
    roads = []
    rivers = []
    water = []
    clip = box(*([-size / 2 + 30] * 2), *([size / 2 - 30] * 2))
    for e in sorted(osm["elements"], key=lambda e: e["id"]):
        if e["type"] != "way":
            continue
        t = e["tags"]
        wid = e["id"]
        p = nodes(e, lon, lat)
        if wid in ARCHITECTURE.get(k, []):
            footprints[str(wid)] = p.round(2).tolist()
            if wid in (1561697274, 391540121):
                name = "吉林 ONE 山顶餐厅" if wid == 1561697274 else "G索山顶咖啡（示意）"
                x, z = Polygon(p).centroid.coords[0]
                landmark(name, "facility", x, z, dict(osmWay=wid))
        a = t.get("aerialway")
        if len(p) < 2:
            continue
        if t.get("piste:type") in ("downhill", "snow_park") or a in (
            "chair_lift",
            "magic_carpet",
            "gondola",
            "platter",
            "t-bar",
            "drag_lift",
        ):
            if (
                wid in EXCLUDED.get(k, set())
                or abs(p).max() > size / 2 - 50
                or t.get("access") in ("private", "no")
                or e["nodes"][0] == e["nodes"][-1]
                or t.get("area") == "yes"
                or t.get("name") == "越野滑雪道"
            ):
                omitted.append([wid, "scope/access/area"])
                continue
            y = height(p)
            rev = y[0] < y[-1]
            if a:
                typ = CORRECTIONS.get(wid, LIFT_TYPES.get(a))
                if not typ or (
                    k == "hl_yabuli" and a != "magic_carpet" and wid not in (429047362, 429047363)
                ):
                    omitted.append([wid, "adjacent/restricted/unconfirmed lift"])
                    continue
                if not rev:
                    p = p[::-1]
                    y = y[::-1]
                if y[-1] - y[0] < 1:
                    omitted.append([wid, "no confirmed lift rise"])
                    continue
                name = t.get("name") or t.get("ref") or ""
                if k == "hl_yabuli":
                    name = t.get("ref", "")
                if re.fullmatch(r"[A-Z0-9]+( route)?", name):
                    name = name.split()[0] + ("" if typ == "magic_carpet" else "索")
                if name.startswith("Lift "):
                    name = name[5:] + "索"
                if not name or name == "魔毯":
                    name = (
                        {"chair_lift": "吊椅", "gondola": "吊厢", "magic_carpet": "魔毯"}[typ]
                        + " · "
                        + str(wid)[-4:]
                    )
                lifts.append(
                    dict(
                        id=str(wid),
                        name=name,
                        en=t.get("name:en", name),
                        type=typ,
                        osmType=a,
                        length=round(float(np.hypot(edges(p), np.diff(y)).sum()), 1),
                        baseElevation=round(y[0]),
                        topElevation=round(y[-1]),
                        pylons=xyz(p),
                    )
                )
                lift_details(k, lifts[-1], t)
            else:
                keys = e["nodes"]
                if rev:
                    p = p[::-1]
                    keys = keys[::-1]
                name = (
                    t.get("piste:name") or t.get("name") or t.get("piste:ref") or t.get("ref", "")
                )
                parts.append(dict(p=p, start=keys[0], end=keys[-1], ids=[wid], name=name, t=t))
        elif "building" in t and len(p) >= 4 and abs(p).max() < size / 2 - 50:
            rect = Polygon(p).minimum_rotated_rectangle
            if rect.geom_type != "Polygon" or rect.area < 24:
                continue
            outline = np.array(rect.exterior.coords)
            x, z = rect.centroid.coords[0]
            label = t.get("name", "")
            if re.search("酒店|滑雪博物馆|大厅|餐厅|服务中心|接待中心|文化馆|森之舞台|Club ?Med|旅社", label):
                is_hotel = re.search("酒店|旅社|Club ?Med", label)
                landmark(label, "hotel" if is_hotel else "facility", x, z, dict(osmWay=wid))
            w, d = edges(outline)[:2]
            dx, dz = outline[1] - outline[0]
            measured = t.get("height", "").split(" ")[0]
            high = (
                float(measured)
                if re.fullmatch(r"[0-9]+(\.[0-9]+)?", measured)
                else 3.25 * int(t["building:levels"])
                if t.get("building:levels", "").isdigit()
                else np.clip(4 + math.sqrt(rect.area) * 0.18, 5, 18)
            )
            buildings.append(
                [
                    round(float(q), 2)
                    for q in (
                        x,
                        height(np.array([[x, z]]))[0] - base,
                        z,
                        w,
                        high,
                        d,
                        math.atan2(-dz, dx),
                    )
                ]
            )
        elif t.get("natural") == "water" and len(p) > 3:
            water.append(p.tolist())
        elif (
            t.get("highway")
            in (
                "motorway",
                "trunk",
                "primary",
                "secondary",
                "tertiary",
                "service",
                "residential",
                "unclassified",
                "track",
                "living_street",
            )
            or "waterway" in t
        ):
            geo = LineString(p).intersection(clip)
            for seg in getattr(geo, "geoms", [geo]):
                if seg.geom_type != "LineString" or seg.length < 10:
                    continue
                pts = xyz(np.array(seg.coords))
                if "waterway" in t:
                    rivers.append(pts)
                else:
                    roads.append(dict(kind=t["highway"], pts=pts))
    trails = []
    seen = Counter()
    for part in merge(parts):
        p = resample(part["p"])
        y = height(p)
        t = part["t"]
        ids = part["ids"]
        # Select the downhill portion between the crest and the lowest exit.
        hi = int(np.argmax(np.maximum.accumulate(y) - y))
        lo = int(np.argmax(y[: hi + 1]))
        if hi - lo < 5 or y[lo] - y[hi] < 5:
            omitted.append([ids, "short/flat"])
            continue
        p = p[lo : hi + 1]
        y = y[lo : hi + 1]
        adjusted = isotonic_regression(y, increasing=False).x
        error = float(np.max(abs(y - adjusted)))
        if error > 4:
            raise ValueError(("Review uphill segment", k, ids, error))
        pts, length, top, bottom, drop, mx = finalize_trail_metrics(
            np.column_stack((p[:, 0], adjusted - base, p[:, 1], np.zeros(len(p))))
            .round(2)
            .tolist(),
            base,
        )
        avg = round(math.degrees(math.atan2(drop, length)), 1)
        label = part["name"]
        name = label or "未命名道 · " + str(ids[0])[-4:]
        seen[name] += 1
        if seen[name] > 1:
            name += f"（{seen[name]}）"
        raw_diff = t.get("piste:difficulty")
        if k == "ln_dongbeiya":
            for cn, grade in [("初级", "easy"), ("中级", "intermediate"), ("高级", "advanced")]:
                if cn in name:
                    raw_diff = grade
        diff = normalize_diff(raw_diff, avg, mx)
        width = BEIDAHU_WIDTH.get(label) if k == "jl_beidahu" else None
        source = "operator" if width else "estimate"
        if k == "jl_lianhuashan" and label == "C1":
            width = 60
            source = "provincial report"
        if not width and t.get("width", "").isdigit():
            width = int(t["width"])
            source = "osm"
        if not width:
            width = {"novice": 38, "easy": 38, "intermediate": 32, "advanced": 28, "expert": 25}[
                diff
            ]
        trails.append(
            dict(
                id=str(ids[0]),
                osmWays=ids,
                name=name,
                en=t.get("name:en", name),
                difficulty=diff,
                grooming=t.get("piste:grooming", "classic"),
                pisteType=t["piste:type"],
                width=width,
                widthSource=source,
                featured=False,
                desc=f"{short} · 地形落差 {drop} 米 · " + ("公开地图标注" if label else "地图未命名，数字为线路编号"),
                length=length,
                verticalDrop=drop,
                startElevation=top,
                endElevation=bottom,
                avgSlope=avg,
                maxSlope=mx,
                points=pts,
                profileAdjustment=round(error, 2),
            )
        )
        run_details(k, trails[-1])
    assert trails and lifts, k
    if k == "jl_changbaishan_luneng":
        chairs = [l for l in lifts if l["type"] == "chair_lift"]
        assert len(chairs) == 2
        first = round(42 * chairs[0]["length"] / sum(l["length"] for l in chairs))
        for lift, count in zip(chairs, [first, 42 - first]):
            lift.update(detachable=True, carriersPerSide=count)
    trails.sort(key=lambda t: -t["length"])
    feature = max(
        trails,
        key=lambda t: t["length"]
        * (0.6 if t["difficulty"] in ("advanced", "expert") else 1)
        * (0.25 if t["profileAdjustment"] > 2.5 else 1)
        * (0.6 if t["points"][0][3] < 3 else 1),
    )
    feature["featured"] = True
    lifts.sort(key=lambda l: -l["length"])
    top = max(t["startElevation"] for t in trails)
    bottom = min(t["endElevation"] for t in trails)
    province = {"jl": "吉林省", "hl": "黑龙江省", "ln": "辽宁省"}[k[:2]]
    stats = dict(
        name=full,
        en=en,
        peakElevation=top,
        baseElevation=bottom,
        verticalDrop=top - bottom,
        totalTrails=len(trails),
        totalLifts=len(lifts),
    )
    dump(
        root / "resort_data.json",
        dict(
            resort=dict(stats, location=province + " · " + pref),
            trails=trails,
            lifts=lifts,
            landmarks=list(landmarks.values()),
            **({"footprints": footprints} if footprints else {}),
        ),
    )
    provenance(root, k, osm, trails, lifts)
    dump(root / "city_data.json", dict(buildings=buildings, roads=roads, rivers=rivers))
    dump(raw / k / "lakes.json", water)
    dump(raw / k / "omissions.json", omitted)
    print(
        k,
        len(trails),
        len(lifts),
        len(buildings),
        len(roads),
        bottom,
        top,
        feature["name"],
        flush=True,
    )
    # Fallback attendance is simulated. Do not use ticket sales as simultaneous occupancy.
    estimate = round(sum(t["length"] * t["width"] for t in trails) / 220)
    carpets = sum(l["type"] == "magic_carpet" for l in lifts)
    return dict(
        stats,
        id=k,
        status="lit",
        province=province,
        region="东北冰雪带",
        shortName=short,
        prefecture=pref,
        mountainRange=mtn,
        grade="历史线路" if k == "hl_jihua" else "实景建模",
        lat=lat,
        lon=lon,
        **climate(k),
        snowQuality="东北林间雪道",
        sunsetAzimuthNote="依雪场经纬度计算",
        dailyVisitorsTypical=max(500, estimate),
        liftCapacityHr=CAPACITY.get(k, 1600 * (len(lifts) - carpets) + 650 * carpets),
        tagline=note,
        highlights=[mtn, feature["name"], f"{len(lifts)-carpets} 条架空索道", f"{carpets} 条魔毯"],
        dataDir="/data/resorts/" + k,
    )


def register():
    path = ATLAS
    atlas = json.loads(path.read_text())
    items = [compile_site(k) for k in cfg]
    ids = {r["id"] for r in atlas["activeResorts"] + atlas["plannedResorts"]}
    assert set(cfg) <= ids
    for field in ("plannedResorts", "activeResorts"):
        atlas[field] = [r for r in atlas[field] if r["id"] not in cfg]
    atlas["activeResorts"] += items
    atlas["nationalStats"]["activeLitCount"] = len(atlas["activeResorts"])
    assert len(ids) == len(atlas["activeResorts"]) + len(atlas["plannedResorts"])
    path.write_text(json.dumps(atlas, ensure_ascii=False))


def horizon(k):
    for extra in ([], ["--slopes"]):
        subprocess.run(
            ["node", "scripts/build_ridge_mesh.mjs", k, "--survey", str(raw), *extra], check=True
        )


def surfaces(k):
    from pyproj import Transformer
    from calibrate_xinjiang_trails_and_lifts import load_dem

    root = DATA / "resorts" / k
    item = scenes[k]
    lon, lat, _ = cfg[k]

    def axes(n, w):
        q = (np.arange(n) + 0.5 - n / 2) * w / n / 111320
        return np.meshgrid(lon + q / math.cos(math.radians(lat)), lat - q)

    def sample(path, x, y):
        with np.load(path) as v:
            a, _, c, _, e, f = v["transform"][:6]
            return map_coordinates(v["data"], [(y - f) / e - 0.5, (x - c) / a - 0.5], order=0)

    x, y = axes(1360, 13600)
    land = sample(raw / k / "worldcover.npz", x, y)
    east, north = Transformer.from_crs(4326, 32600 + int(item[4:6]), always_xy=True).transform(x, y)
    scl = sample(raw / k / (item + "-scl.npz"), east, north)
    ok = ~np.isin(scl, [0, 1, 3, 8, 9, 10])
    assert ok[280:1080, 280:1080].mean() > 0.94
    # SCL is a 20 m categorical footprint, not fractional snow cover.
    # Soften category edges. Leave invalid/cloudy pixels unset.
    def blur(x, s):
        return gaussian_filter(x.astype("f"), s)

    forest = blur(land == 10, 1.05)
    built = blur(land == 50, 0.82)
    snow = blur(scl == 11, 1.35)
    bare = np.clip(
        0.025 + 0.47 * (1 - snow) + 0.26 * forest + 0.39 * built + 0.10 * blur(land == 80, 1.1),
        0,
        1,
    )
    mask = np.rint((7 + 248 * bare) * blur(ok, 0.92)).astype("u1")
    (root / "winter_cover.bin").write_bytes(gzip.compress(mask.tobytes(), compresslevel=8, mtime=0))
    size = 1024
    w = world(k)
    scale = size / w
    cover = sample(raw / k / "worldcover.npz", *axes(size, w))
    piste = Image.new("L", (size, size))
    draw = ImageDraw.Draw(piste)

    def pixels(points):
        return [(float(p[0] * scale + size / 2), float(p[-1] * scale + size / 2)) for p in points]

    rd = json.loads((root / "resort_data.json").read_text())
    for tr in rd["trails"]:
        draw.line(
            pixels([p[:3] for p in tr["points"]]),
            fill=255,
            width=max(2, round(scale * tr["width"])),
            joint="curve",
        )
    city = json.loads((root / "city_data.json").read_text())
    urban = Image.fromarray(np.where(cover == 80, 255, np.where(cover == 50, 108, 12)).astype("u1"))
    brush = ImageDraw.Draw(urban)
    for road in city["roads"]:
        brush.line(pixels(road["pts"]), fill=150, width=2)
    for stream in city["rivers"]:
        brush.line(pixels(stream), fill=255, width=2)
    for lake in json.loads((raw / k / "lakes.json").read_text()):
        brush.polygon(pixels(lake), fill=255)
    # Canvas2D decodes premultiplied PNG. A small nonzero alpha preserves
    # the CPU's piste / tree masks while remaining below the urban threshold.
    a = blur(np.array(urban), 0.74)
    r = blur(np.array(piste), 0.69)
    _, h = load_dem(root)
    slope = np.degrees(np.arctan(np.hypot(*np.gradient(h, w / 1024))))[:size, :size]
    g = 255 * np.clip((slope - 29) / 17, 0, 1) * (1 - r / 255)
    b = (
        190
        * blur(cover == 10, 1.3)
        * np.clip((42 - slope) / 12, 0, 1)
        * (1 - blur(np.array(piste) > 0, 2))
        * np.clip((100 - a) / 88, 0, 1)
    )
    rgba = np.clip(np.stack([r, g, b, a], axis=-1), 0, 255).astype("u1")
    Image.fromarray(rgba).save(root / "terrain_splat.png", optimize=True)
    print(k, item, round(float(ok.mean()), 3), float(mask.std()), flush=True)


if __name__ == "__main__":
    for k in cfg:
        terrain(k)
    register()
    for k in cfg:
        horizon(k)
        surfaces(k)
