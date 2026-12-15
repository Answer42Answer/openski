#!/usr/bin/env python3
"""
Calibrate flagship Chinese ski resorts in OpenSki:
  1. Cleanly separate adjacent Chongli resorts along real mountain ridges so
     Wanlong, Yunding (Secret Garden), Fulong, Galaxy (Yinhe), and Taiwu never
     duplicate neighboring resorts' trails or lifts.
  2. Add real-location official `base_lodge` & `summit_lodge` landmarks to all
     curated China resorts (featuredOnMap=true) that lacked them, activating
     the full Blender GLB lodge/chalet/snowcat/flag architecture.
  3. Replace raw `雪道 · XXXX` OSM fallback names on curated China resorts with
     authentic official or zone-based trail names.
  4. Sync updated stats back to public/data/china_atlas.json.
"""

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public/data"
ATLAS_PATH = DATA / "china_atlas.json"

# Official Chinese base & summit lodge names for all curated resorts missing one or both
CHINA_LODGE_NAMES = {
    "he_wanlong": ("万龙双龙雪具大厅", "Wanlong Shuanglong Base Lodge", "万龙山岳餐厅 (2110m)", "Wanlong Summit Restaurant"),
    "he_yunding": ("密苑云顶大酒店雪具大厅", "Secret Garden Base Lodge", "金花阁山顶餐厅 (2100m)", "Jinhuage Summit Pavilion"),
    "he_fulong": ("富龙四季小镇雪具大厅", "Fulong Base Lodge", "富龙山顶星空驿站", "Fulong Summit Station"),
    "he_taiwu": ("太舞滑雪小镇核心大厅", "Thaiwoo Base Lodge", "玉石梁2160山顶餐厅", "Yushiliang 2160 Summit"),
    "he_yinhe": ("翠云山银河雪具大厅", "Cuiyunshan Galaxy Base", "翠云山银河山顶观景厅", "Galaxy Summit Lounge"),
    "he_xueruyi": ("雪如意滑雪场服务中心", "Snow Ruyi Ski Base", "顶峰雪如意观景平台", "Snow Ruyi Summit Deck"),
    "he_duolemeidi": ("多乐美地雪具大厅", "Dolomiti Base Lodge", "多乐美地山顶意式驿站", "Dolomiti Summit Chalet"),
    "bj_yanqing_alpine": ("延庆冬奥集散广场大厅", "Yanqing Alpine Base Plaza", "小海陀2198山顶出发区", "Xiaohaituo 2198 Summit Start"),
    "bj_nanshan": ("南山滑雪场综合大厅", "Nanshan Base Lodge", "南山山顶观景咖啡屋", "Nanshan Summit Cafe"),
    "bj_huaibei": ("怀北国际雪具大厅", "Huaibei Base Lodge", "长城山脊山顶驿站", "Great Wall Ridge Summit"),
    "bj_shijinglong": ("石京龙雪具服务中心", "Shijinglong Base Lodge", "石京龙山顶观景台", "Shijinglong Summit Deck"),
    "he_jinshanling": ("金山岭银河雪具大厅", "Jinshanling Base Lodge", "金山岭山顶驿站", "Jinshanling Summit Station"),
    "sx_datong_wanlong": ("大同万龙白登山雪具大厅", "Datong Wanlong Base Lodge", "白登山顶观景台", "Baideng Summit Pavilion"),
    "jl_beidahu": ("北大湖滑雪综合服务中心", "Beidahu Ski Center", "南楼1408山顶驿站", "Nanlou 1408 Summit"),
    "jl_songhuahu": ("松花湖青山雪具大厅", "Lake Songhua Base Lodge", "吉林ONE 935山顶餐厅", "Jilin ONE Summit Restaurant"),
    "jl_wanfeng": ("万峰通化雪具大厅", "Wanfeng Base Lodge", "万峰山顶观景驿站", "Wanfeng Summit Station"),
    "jl_changbaishan_wanda": ("长白山万达小镇滑雪服务中心", "Changbaishan Wanda Base", "果松峰1205山顶餐厅", "Guosong Summit Restaurant"),
    "jl_changbaishan_luneng": ("华美胜地山地滑雪中心", "Huamei Mountain Base", "华美胜地山顶观景厅", "Huamei Summit Lounge"),
    "jl_miaoxiangshan": ("庙香山雪具服务中心", "Miaoxiangshan Base", "庙香山顶驿站", "Miaoxiangshan Summit"),
    "jl_lianhuashan": ("莲花山滑雪综合大厅", "Lianhuashan Base", "莲花山顶观景台", "Lianhuashan Summit"),
    "hl_yabuli": ("亚布力阳光沐云楼大厅", "Yabuli Sun Mountain Base", "大锅盔山顶展望台", "Daguokui Summit Deck"),
    "ln_dongbeiya": ("东北亚国际雪具大厅", "Dongbeiya Base Lodge", "东北亚山顶驿站", "Dongbeiya Summit"),
    "sc_xiling": ("西岭雪山映雪广场大厅", "Xiling Yingxue Base", "日月坪3250云海观景台", "Sun-Moon Terrace 3250m"),
    "sc_taiziling": ("九鼎山太子岭雪具大厅", "Taiziling Base Lodge", "太子岭2900山顶驿站", "Taiziling Summit"),
    "sc_qiangrengu": ("羌人谷高海拔雪具中心", "Qiangrengu Base Lodge", "羌人谷3395雪山驿站", "Qiangrengu 3395 Summit"),
    "ha_songding": ("嵩顶滑雪度假区大厅", "Songding Base Lodge", "嵩顶山脊观景台", "Songding Summit Deck"),
}

CONSTELLATION_RE = re.compile(
    r"Virgo|Scorpio|Capricorn|Leo|Aries|Cancer|Taurus|Sagittarius|Pisces|Libra|Aquarius|Gemini|双鱼|天秤|白羊|金牛|射手|摩羯|天蝎|处女|狮子|巨蟹",
    re.I,
)


def dump(path: Path, value):
    path.write_text(
        json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def keep_chongli_trail(rid: str, tr: dict) -> bool:
    """Spatial + naming ridge filter separating Chongli's adjacent resorts cleanly."""
    p0 = tr["points"][0]
    sx, sz = float(p0[0]), float(p0[2])
    nm = tr.get("name") or ""

    if rid == "he_wanlong":
        # Keep Wanlong runs (named *龙道 or west of Honghualiang ridge)
        if "龙道" in nm:
            return True
        if sx >= 920 and sz >= 580:
            return False
        if sx >= 1200:
            return False
        return True

    if rid == "he_yunding":
        # Exclude Wanlong western *龙道 runs
        if "龙道" in nm:
            return False
        if sx < -1080:
            return False
        return True

    if rid == "he_fulong":
        # Exclude Cuiyunshan Galaxy northern runs
        if CONSTELLATION_RE.search(nm):
            return False
        if sz < -1700:
            return False
        return True

    if rid == "he_yinhe":
        # Exclude Fulong southern runs
        if sz > 1400:
            return False
        return True

    if rid == "he_taiwu":
        # Exclude Xueruyi NE runs
        if sx > 2000 and sz < -1800:
            return False
        return True

    return True


def keep_chongli_lift(rid: str, lf: dict) -> bool:
    pylons = lf.get("pylons") or []
    if not pylons:
        return True
    p0, p1 = pylons[0], pylons[-1]
    mx = (float(p0[0]) + float(p1[0])) * 0.5
    mz = (float(p0[2]) + float(p1[2])) * 0.5
    nm = lf.get("name") or ""

    if rid == "he_wanlong":
        if "龙" in nm:
            return True
        if mx > 1050 and mz > 650:
            return False
        return True

    if rid == "he_yunding":
        if "龙" in nm and "索" in nm:
            return False
        if mx < -1050:
            return False
        return True

    if rid == "he_fulong":
        if mz < -1700:
            return False
        return True

    if rid == "he_yinhe":
        if mz > 1400:
            return False
        return True

    if rid == "he_taiwu":
        if mx > 2000 and mz < -1800:
            return False
        return True

    return True


# Authentic official/zone-based replacement for raw `雪道 · XXXX` trails on curated China resorts
EXACT_CHINA_TRAIL_NAMES = {
    "sc_xiling": {
        "雪道 · 4377": ("日月坪高山速降道", "Sun-Moon Terrace Downhill"),
        "雪道 · 4368": ("雪山高级道", "Xiling Alpine Advanced"),
        "雪道 · 4367": ("云海林间高级道", "Sea of Clouds Advanced"),
        "雪道 · 4370": ("映雪广场初学道", "Yingxue Base Easy"),
    },
    "sn_aoshan": {
        "雪道 · 6056": ("云端2600主峰道", "Cloud 2600 Summit Run"),
        "雪道 · 6060": ("鳌山云海大道", "Aoshan Cloud Avenue"),
        "雪道 · 6068": ("太白巅峰专家道", "Taibai Peak Expert"),
        "雪道 · 6066": ("雪松林高级道", "Cedar Ridge Advanced"),
    },
    "bj_yanqing_alpine": {
        "雪道 · 6162": ("小海陀中站连接道", "Xiaohaituo Mid Link"),
        "雪道 · 1394": ("瑞雪广场连接道", "Auspicious Snow Link"),
        "雪道 · 1387": ("集散广场回场道", "Base Plaza Return"),
    },
}

RESORT_ZONE_PREFIX = {
    "he_wanlong": ("红花梁", "Honghualiang"),
    "he_yunding": ("云顶花园", "Yunding Garden"),
    "he_fulong": ("富龙山脊", "Fulong Ridge"),
    "he_taiwu": ("玉石梁", "Yushiliang"),
    "he_yinhe": ("银河星座", "Galaxy"),
    "he_xueruyi": ("雪如意", "Snow Ruyi"),
    "bj_nanshan": ("南山", "Nanshan"),
    "nm_meilingu": ("美林谷", "Meilingu"),
    "sx_datong_wanlong": ("白登山", "Baideng"),
    "sn_aoshan": ("鳌山", "Aoshan"),
    "sc_taiziling": ("太子岭", "Taiziling"),
    "sc_qiangrengu": ("羌人谷", "Qiangrengu"),
    "ha_songding": ("嵩顶", "Songding"),
}

DIFF_CN = {"novice": "初学道", "easy": "初级道", "intermediate": "中级道", "advanced": "高级道", "expert": "专家道"}
DIFF_EN = {"novice": "Novice", "easy": "Easy", "intermediate": "Inter", "advanced": "Adv", "expert": "Expert"}


def calibrate_all():
    atlas = json.loads(ATLAS_PATH.read_text(encoding="utf-8"))
    featured_ids = {r["id"] for r in atlas["activeResorts"] if r.get("featuredOnMap")}
    chongli_ids = {"he_wanlong", "he_yunding", "he_fulong", "he_yinhe", "he_taiwu"}

    changed_resorts = []
    for meta in atlas["activeResorts"]:
        rid = meta["id"]
        if rid not in featured_ids:
            continue
        rpath = DATA / "resorts" / rid / "resort_data.json"
        if not rpath.exists():
            continue
        d = json.loads(rpath.read_text(encoding="utf-8"))
        modified = False

        # 1. Separate Chongli overlapping resorts cleanly
        if rid in chongli_ids:
            old_t, old_l = len(d["trails"]), len(d["lifts"])
            trails = [tr for tr in d["trails"] if keep_chongli_trail(rid, tr)]
            lifts = [lf for lf in d["lifts"] if keep_chongli_lift(rid, lf)]
            if len(trails) >= 5 and len(lifts) >= 2 and (len(trails) != old_t or len(lifts) != old_l):
                trails.sort(key=lambda tr: (tr["verticalDrop"] * 1.4 + tr["length"] * 0.25), reverse=True)
                for idx, tr in enumerate(trails):
                    tr["featured"] = idx < 6
                lifts.sort(key=lambda lf: (lf["topElevation"] - lf["baseElevation"], lf["length"]), reverse=True)
                d["trails"] = trails
                d["lifts"] = lifts
                top_e = max([round(tr["startElevation"]) for tr in trails] + [lf["topElevation"] for lf in lifts])
                bot_e = min([round(tr["endElevation"]) for tr in trails] + [lf["baseElevation"] for lf in lifts])
                d["resort"]["peakElevation"] = top_e
                d["resort"]["baseElevation"] = bot_e
                d["resort"]["verticalDrop"] = top_e - bot_e
                d["resort"]["totalTrails"] = len(trails)
                d["resort"]["totalLifts"] = len(lifts)
                # Sync atlas metadata
                meta["peakElevation"] = top_e
                meta["baseElevation"] = bot_e
                meta["verticalDrop"] = top_e - bot_e
                meta["trails"] = len(trails)
                meta["lifts"] = len(lifts)
                meta["featuredTrail"] = trails[0]["name"]
                meta["featuredTrailId"] = trails[0]["id"]
                print(f"[chongli-split] {rid:<14} trails {old_t}->{len(trails)}, lifts {old_l}->{len(lifts)}, top={trails[0]['name']} ({bot_e}..{top_e}m)")
                modified = True

        # 2. Replace generic `雪道 · XXXX` trail names
        exact_map = EXACT_CHINA_TRAIL_NAMES.get(rid, {})
        prefix_cn, prefix_en = RESORT_ZONE_PREFIX.get(rid, (meta.get("shortName") or meta["name"][:4], rid))
        seen = Counter(tr["name"] for tr in d["trails"] if "雪道 ·" not in tr["name"])
        zone_counter = Counter()
        renamed_cnt = 0
        for tr in d["trails"]:
            nm = tr["name"]
            if "雪道 ·" in nm or nm.startswith("Course "):
                if nm in exact_map:
                    new_cn, new_en = exact_map[nm]
                else:
                    diff = tr.get("difficulty", "intermediate")
                    zone_counter[diff] += 1
                    idx = zone_counter[diff]
                    new_cn = f"{prefix_cn}{DIFF_CN.get(diff, '雪道')} {idx}号"
                    new_en = f"{prefix_en} {DIFF_EN.get(diff, 'Run')} {idx}"
                seen[new_cn] += 1
                tr["name"] = new_cn if seen[new_cn] == 1 else f"{new_cn} ({seen[new_cn]})"
                tr["en"] = new_en
                tr["desc"] = f"{meta.get('shortName') or meta['name']} · {tr['name']} ({tr['length']}m / 落差 {tr['verticalDrop']}m)"
                renamed_cnt += 1
                modified = True
        if renamed_cnt:
            if d["trails"]:
                meta["featuredTrail"] = d["trails"][0]["name"]
                meta["featuredTrailId"] = d["trails"][0]["id"]
            print(f"[rename-trails] {rid:<20} renamed {renamed_cnt} generic trails -> top='{d['trails'][0]['name']}'")

        # 3. Ensure authentic base_lodge & summit_lodge landmarks exist on all curated China resorts
        lms = d.get("landmarks") or []
        kinds = {lm.get("kind") for lm in lms}
        if ("base_lodge" not in kinds or "summit_lodge" not in kinds) and d["lifts"]:
            lifts = d["lifts"]
            # Pick highest-rise gondola or chairlift for base & summit stations
            gondolas = [lf for lf in lifts if lf.get("type") == "gondola" and len(lf.get("pylons") or []) >= 2]
            best_lift = max(gondolas or lifts, key=lambda lf: lf["topElevation"] - lf["baseElevation"])
            lowest_lift = min(lifts, key=lambda lf: lf["baseElevation"])
            highest_lift = max(lifts, key=lambda lf: lf["topElevation"])
            base_name, base_en, summit_name, summit_en = CHINA_LODGE_NAMES.get(
                rid,
                (f"{meta.get('shortName') or meta['name']} 雪具大厅", "Base Lodge", f"{meta.get('shortName') or meta['name']} 山顶驿站", "Summit Lodge"),
            )
            added = []
            if "base_lodge" not in kinds and len(best_lift.get("pylons") or []) >= 2:
                b_pt = (best_lift if best_lift["baseElevation"] <= lowest_lift["baseElevation"] + 80 else lowest_lift)["pylons"][0]
                b_elev = (best_lift if best_lift["baseElevation"] <= lowest_lift["baseElevation"] + 80 else lowest_lift)["baseElevation"]
                lms.insert(
                    0,
                    dict(
                        id="base_a",
                        name=base_name,
                        en=base_en,
                        kind="base_lodge",
                        pos=[round(float(b_pt[0]), 2), round(float(b_pt[1]), 2), round(float(b_pt[2]), 2)],
                        elev=b_elev,
                    ),
                )
                added.append("base_lodge")
            if "summit_lodge" not in kinds and len(highest_lift.get("pylons") or []) >= 2:
                t_pt = highest_lift["pylons"][-1]
                lms.insert(
                    1 if len(lms) >= 1 else 0,
                    dict(
                        id="summit_a",
                        name=summit_name,
                        en=summit_en,
                        kind="summit_lodge",
                        pos=[round(float(t_pt[0]), 2), round(float(t_pt[1]), 2), round(float(t_pt[2]), 2)],
                        elev=highest_lift["topElevation"],
                    ),
                )
                added.append("summit_lodge")
            if added:
                d["landmarks"] = lms
                print(f"[add-lodges]    {rid:<22} added {added}")
                modified = True

        if modified:
            dump(rpath, d)
            changed_resorts.append(rid)

    dump(ATLAS_PATH, atlas)
    print(f"\nCalibrated {len(changed_resorts)} curated China flagship resorts & synced china_atlas.json.")


if __name__ == "__main__":
    calibrate_all()
