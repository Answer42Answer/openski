#!/usr/bin/env python3
"""
Curate China's ski resorts in public/data/china_atlas.json for the Global -> Country -> Region -> Resort Atlas.

Marks the 42 iconic, genuinely famous, multi-trail destination resorts with `featuredOnMap: true`
and assigns a clean `mapRegion` id (`xinjiang`, `chongli`, `northeast`, `west`, `central`),
while keeping all 116 active resorts intact for URL deep-links and zero regression.
Also syncs China's curated count into public/data/earth/world_atlas.json.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHINA_ATLAS_PATH = ROOT / "public" / "data" / "china_atlas.json"
WORLD_ATLAS_PATH = ROOT / "public" / "data" / "earth" / "world_atlas.json"

CURATED_BY_REGION = {
    "xinjiang": [
        "jikepulin",
        "koktokay",
        "jiangjunshan",
        "qinggeli",
        "silkroad",
        "sayram",
        "baiyun",
        "tianchi",
        "nalati",
        "kunlun",
    ],
    "chongli": [
        "he_wanlong",
        "he_yunding",
        "he_fulong",
        "he_taiwu",
        "he_yinhe",
        "he_xueruyi",
        "he_duolemeidi",
        "bj_yanqing_alpine",
        "bj_nanshan",
        "he_jinshanling",
        "bj_huaibei",
        "bj_shijinglong",
        "nm_meilingu",
        "nm_zhalantun",
        "nm_mazongshan",
        "sx_datong_wanlong",
    ],
    "northeast": [
        "jl_beidahu",
        "jl_songhuahu",
        "jl_wanfeng",
        "jl_changbaishan_wanda",
        "hl_yabuli",
        "jl_changbaishan_luneng",
        "jl_miaoxiangshan",
        "jl_lianhuashan",
        "ln_dongbeiya",
    ],
    "west": [
        "sn_aoshan",
        "sc_xiling",
        "sc_taiziling",
        "sc_qiangrengu",
    ],
    "central": [
        "shennongjia",
        "ha_songding",
        "ha_funiushan",
    ],
}

PROVINCE_TO_REGION = {
    "新疆维吾尔自治区": "xinjiang",
    "吉林省": "northeast",
    "黑龙江省": "northeast",
    "辽宁省": "northeast",
    "北京市": "chongli",
    "天津市": "chongli",
    "河北省": "chongli",
    "山西省": "chongli",
    "内蒙古自治区": "chongli",
    "四川省": "west",
    "重庆市": "west",
    "贵州省": "west",
    "云南省": "west",
    "陕西省": "west",
    "甘肃省": "west",
    "青海省": "west",
    "宁夏回族自治区": "west",
    "湖北省": "central",
    "河南省": "central",
    "湖南省": "central",
    "山东省": "central",
    "浙江省": "central",
    "江苏省": "central",
    "安徽省": "central",
}


def main():
    with open(CHINA_ATLAS_PATH, "r", encoding="utf-8") as f:
        atlas = json.load(f)

    curated_region_map = {}
    curated_rank = {}
    rank = 1
    for reg_id, ids in CURATED_BY_REGION.items():
        for rid in ids:
            curated_region_map[rid] = reg_id
            curated_rank[rid] = rank
            rank += 1

    found = set()
    counts = {k: 0 for k in CURATED_BY_REGION}
    for r in atlas.get("activeResorts", []):
        rid = r["id"]
        if rid in curated_region_map:
            r["featuredOnMap"] = True
            r["mapRegion"] = curated_region_map[rid]
            r["curatedRank"] = curated_rank[rid]
            found.add(rid)
            counts[curated_region_map[rid]] += 1
        else:
            r["featuredOnMap"] = False
            r["mapRegion"] = PROVINCE_TO_REGION.get(r.get("province", ""), "chongli")
            r.pop("curatedRank", None)

    missing = set(curated_region_map.keys()) - found
    if missing:
        raise SystemExit(f"ERROR: Curated IDs not found in china_atlas.json: {sorted(missing)}")

    # Sort activeResorts so curated flagships appear cleanly ordered first while preserving all 116
    atlas["activeResorts"].sort(
        key=lambda r: (
            0 if r.get("featuredOnMap") else 1,
            r.get("curatedRank", 9999),
            -(r.get("totalTrails", 0)),
        )
    )

    with open(CHINA_ATLAS_PATH, "w", encoding="utf-8") as f:
        json.dump(atlas, f, separators=(",", ":"), ensure_ascii=False)

    print(f"Curated {len(found)} / {len(atlas['activeResorts'])} China resorts for map display:")
    for reg_id, cnt in counts.items():
        print(f"  - {reg_id:10s}: {cnt} resorts")

    # Sync curated count into world_atlas.json
    if WORLD_ATLAS_PATH.exists():
        with open(WORLD_ATLAS_PATH, "r", encoding="utf-8") as f:
            wa = json.load(f)
        for c in wa.get("countries", []):
            if c.get("id") == "china":
                c["activeResortCount"] = len(found)
                c["regionCount"] = len(CURATED_BY_REGION)
        with open(WORLD_ATLAS_PATH, "w", encoding="utf-8") as f:
            json.dump(wa, f, indent=2, ensure_ascii=False)
        print(f"Synced China activeResortCount={len(found)} into world_atlas.json")


if __name__ == "__main__":
    main()
