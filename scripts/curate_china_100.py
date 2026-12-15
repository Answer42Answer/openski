#!/usr/bin/env python3
"""
Curate & cross-verify ~95 major Chinese outdoor ski resorts from OpenSkiMap,
SkiResort.info, Zenodo China Ski Areas, and china_atlas.json plannedResorts
to expand OpenSki from 21 to 105+ fully modeled, real-data-verified 3D resorts.
"""
import json, math, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ATLAS_PATH = ROOT / "public/data/china_atlas.json"
OSM_SKI_PATH = ROOT / "raw_data/openskimap_china.json"
SRI_PATH = ROOT / "raw_data/skiresort_info_china.json"
OUT_DIR = ROOT / "raw_data/china100"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def centroid(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "Point":
        return c[1], c[0]
    pts = c[0] if t == "Polygon" else [p for poly in c for p in poly[0]]
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)


def bbox_span_m(geom, lat):
    t, c = geom["type"], geom["coordinates"]
    if t == "Point":
        return 1000.0
    pts = c[0] if t == "Polygon" else [p for poly in c for p in poly[0]]
    lons = [p[0] for p in pts]
    lats = [p[1] for p in pts]
    dx = (max(lons) - min(lons)) * 111320 * math.cos(math.radians(lat))
    dy = (max(lats) - min(lats)) * 111320
    return max(dx, dy)


PROVINCE_MAP = {
    "Beijing": "北京市",
    "Tianjin": "天津市",
    "Hebei": "河北省",
    "Shanxi": "山西省",
    "Inner Mongolia": "内蒙古自治区",
    "Liaoning": "辽宁省",
    "Jilin": "吉林省",
    "Heilongjiang": "黑龙江省",
    "Jiangsu": "江苏省",
    "Zhejiang": "浙江省",
    "Anhui": "安徽省",
    "Shandong": "山东省",
    "Henan": "河南省",
    "Hubei": "湖北省",
    "Hunan": "湖南省",
    "Chongqing": "重庆市",
    "Sichuan": "四川省",
    "Guizhou": "贵州省",
    "Yunnan": "云南省",
    "Shaanxi": "陕西省",
    "Gansu": "甘肃省",
    "Qinghai": "青海省",
    "Ningxia": "宁夏回族自治区",
    "Xinjiang Uyghur Autonomous Region": "新疆维吾尔自治区",
    "Xinjiang": "新疆维吾尔自治区",
}

REGION_BY_PROVINCE = {
    "北京市": "华北冬奥带",
    "天津市": "华北冬奥带",
    "河北省": "华北冬奥带",
    "山西省": "华北冬奥带",
    "内蒙古自治区": "内蒙古草原雪带",
    "辽宁省": "东北冰雪带",
    "吉林省": "东北冰雪带",
    "黑龙江省": "东北冰雪带",
    "江苏省": "华东高山带",
    "浙江省": "华东高山带",
    "安徽省": "华东高山带",
    "山东省": "齐鲁雪区",
    "河南省": "华中高山带",
    "湖北省": "华中高山带",
    "湖南省": "华中高山带",
    "重庆市": "西南高山带",
    "四川省": "西南高山带",
    "贵州省": "西南高山带",
    "Yunnan": "西南高山带",
    "云南省": "西南高山带",
    "陕西省": "西北雪域",
    "甘肃省": "西北雪域",
    "青海省": "西北雪域",
    "宁夏回族自治区": "西北雪域",
    "新疆维吾尔自治区": "新疆粉雪带",
}

MOUNTAIN_BY_PROVINCE = {
    "北京市": "燕山 · 军都山脉",
    "天津市": "燕山南麓 · 盘山余脉",
    "河北省": "燕山 · 坝上崇礼山脉",
    "山西省": "吕梁 · 太行山脉",
    "内蒙古自治区": "大兴安岭 · 阴山山脉",
    "辽宁省": "长白山余脉 · 千山山脉",
    "吉林省": "长白山脉",
    "黑龙江省": "张广才岭 · 小兴安岭",
    "江苏省": "苏北丘陵雪区",
    "浙江省": "天目山脉 · 浙北高山",
    "安徽省": "大别山脉",
    "山东省": "泰山 · 鲁中丘陵",
    "河南省": "伏牛山 · 嵩山山脉",
    "湖北省": "武陵山 · 大别山脉",
    "重庆市": "武陵山 · 大巴山脉",
    "四川省": "岷山 · 邛崃山脉",
    "贵州省": "乌蒙山脉",
    "云南省": "横断山脉 · 乌蒙山",
    "陕西省": "秦岭山脉",
    "甘肃省": "祁连山 · 秦岭西段",
    "青海省": "祁连山脉",
    "新疆维吾尔自治区": "天山 · 阿尔泰山系",
}

# Explicit high-profile overrides for clean canonical Chinese names, IDs, & mountain ranges
CANONICAL_OVERRIDES = {
    "bj_yanqing_alpine": ("国家高山滑雪中心（延庆雪飞燕）", "延庆雪飞燕", "National Alpine Skiing Centre", "延庆区 · 小海陀山", "燕山 · 小海陀山"),
    "he_wanlong": ("崇礼万龙滑雪场", "崇礼万龙", "Wanlong Paradise Resort", "张家口市 · 崇礼区", "坝上 · 红花梁"),
    "he_yunding": ("密苑云顶乐园滑雪场", "崇礼云顶", "Secret Garden Yunding", "张家口市 · 崇礼区", "燕山 · 崇礼冬奥核心区"),
    "he_taiwu": ("太舞滑雪小镇", "崇礼太舞", "Thaiwoo Ski Resort", "张家口市 · 崇礼区", "燕山 · 玉石梁"),
    "he_fulong": ("崇礼富龙滑雪场", "崇礼富龙", "Fulong Ski Resort", "张家口市 · 崇礼区", "崇礼城区南麓"),
    "he_xueruyi": ("张家口崇礼雪如意滑雪场", "雪如意滑雪场", "Snow Ruyi Ski Resort", "张家口市 · 崇礼区", "冬奥古杨树场馆群"),
    "he_yinhe": ("翠云山银河滑雪场", "崇礼银河", "Cuiyunshan Galaxy Ski Resort", "张家口市 · 崇礼区", "崇礼 · 翠云山"),
    "he_duolemeidi": ("多乐美地滑雪场", "多乐美地", "Dolomiti Mountain Resort", "张家口市 · 崇礼区", "崇礼 · 喜鹊梁"),
    "he_jinshanling": ("承德金山岭银河滑雪场", "金山岭", "Jinshanling Ski Resort", "承德市 · 滦平县", "燕山 · 金山岭"),
    "bj_nanshan": ("北京密云南山滑雪场", "北京南山", "Beijing Nanshan Ski Resort", "北京市 · 密云区", "燕山南麓"),
    "bj_huaibei": ("北京怀北国际滑雪场", "北京怀北", "Beijing Huaibei Ski Resort", "北京市 · 怀柔区", "长城脚下 · 燕山"),
    "bj_jundushan": ("北京军都山滑雪场", "北京军都山", "Beijing Jundushan Ski Resort", "北京市 · 昌平区", "军都山"),
    "bj_yuyang": ("北京渔阳国际滑雪场", "北京渔阳", "Beijing Yuyang Ski Resort", "北京市 · 平谷区", "京东青龙山"),
    "bj_shijinglong": ("北京万科石京龙滑雪场", "万科石京龙", "Vanke Shijinglong Ski Resort", "北京市 · 延庆区", "延庆龙庆峡南麓"),
    "bj_xishan": ("北京西山滑雪场", "北京西山", "Beijing Xishan Ski Resort", "北京市 · 海淀区", "京西西山"),
    "bj_yunfoshan": ("北京云佛山滑雪场", "北京云佛山", "Beijing Yunfoshan Ski Resort", "北京市 · 密云区", "密云水库南麓"),
    "bj_badaling": ("北京八达岭滑雪场", "北京八达岭", "Beijing Badaling Ski Resort", "北京市 · 延庆区", "八达岭长城西侧"),
    "oskm_289": ("北京万龙八易滑雪场", "万龙八易", "Beijing Wanlong Bayi Ski Resort", "北京市 · 丰台区", "京西长辛店"),
    "sn_aoshan": ("陕西太白鳌山滑雪场", "太白鳌山", "Aoshan Ski Resort", "宝鸡市 · 太白县", "秦岭主峰太白山西麓"),
    "nm_meilingu": ("内蒙古赤峰美林谷滑雪场", "赤峰美林谷", "Meilingu Ski Resort", "赤峰市 · 喀喇沁旗", "燕山余脉 · 美林谷"),
    "nm_mazongshan": ("呼和浩特马鬃山滑雪场", "马鬃山", "Mazongshan Ski Resort", "呼和浩特市 · 赛罕区", "大青山 · 蛮汉山系"),
    "nm_zhalantun": ("扎兰屯金龙山滑雪场", "扎兰屯金龙山", "Zhalantun Jinlongshan Ski Resort", "呼伦贝尔市 · 扎兰屯市", "大兴安岭东麓"),
    "nm_daihai": ("乌兰察布岱海国际滑雪场", "岱海滑雪场", "Daihai International Ski Resort", "乌兰察布市 · 凉城县", "蛮汉山 · 岱海南岸"),
    "sc_xiling": ("成都西岭雪山滑雪场", "西岭雪山", "Xiling Snow Mountain Ski Resort", "成都市 · 大邑县", "邛崃山脉 · 大雪塘"),
    "sc_taiziling": ("四川九鼎山太子岭滑雪场", "太子岭", "Taiziling Ski Resort", "阿坝州 · 茂县", "岷山 · 九鼎山"),
    "sc_zhegushan": ("四川鹧鸪山自然公园滑雪场", "鹧鸪山", "Zhegushan Ski Resort", "阿坝州 · 理县", "邛崃山脉 · 鹧鸪山"),
    "sc_qiangrengu": ("四川茂县羌人谷滑雪场", "羌人谷", "Qiangrengu Ski Resort", "阿坝州 · 茂县", "岷山山脉"),
    "sc_wanggangping": ("四川雅安王岗坪滑雪场", "王岗坪", "Wanggangping Ski Resort", "雅安市 · 石棉县", "贡嘎山东南观景台"),
    "sc_zengjiashan": ("四川广元曾家山滑雪场", "曾家山", "Zengjiashan Ski Resort", "广元市 · 朝天区", "米仓山脉"),
    "sc_bipenggou": ("四川理县毕棚沟滑雪场", "毕棚沟", "Bipenggou Ski Resort", "阿坝州 · 理县", "四姑娘山北麓"),
    "yn_shika": ("云南香格里拉石卡雪山滑雪场", "石卡雪山", "Shika Snow Mountain Ski Resort", "迪庆州 · 香格里拉市", "横断山脉 · 蓝月山谷"),
    "yn_dahai": ("云南会泽大海草山国际滑雪场", "大海草山", "Dahai Grass Mountain Ski Resort", "曲靖市 · 会泽县", "乌蒙山脉 · 牯牛寨"),
    "gz_meihuashan": ("贵州六盘水梅花山国际滑雪场", "六盘水梅花山", "Meihuashan Ski Resort", "六盘水市 · 钟山区", "乌蒙山 · 梅花山"),
    "cq_xiannushan": ("重庆武隆仙女山室外滑雪场", "武隆仙女山", "Fairy Mountain Ski Resort", "重庆市 · 武隆区", "武陵山 · 仙女山高原"),
    "cq_nantianghu": ("重庆丰都南天湖国际滑雪场", "丰都南天湖", "Nantianhu Ski Resort", "重庆市 · 丰都县", "武陵山 · 南天湖"),
    "cq_maocaoba": ("重庆奉节茅草坝滑雪场", "奉节茅草坝", "Maocaoba Ski Resort", "重庆市 · 奉节县", "三峡高山草甸"),
    "zj_yuncao": ("浙江安吉云上草原滑雪场", "安吉云上草原", "Anji Yunshang Caoyuan Ski Resort", "湖州市 · 安吉县", "天目山北麓 · 赤豆洋"),
    "zj_damingshan": ("浙江临安大明山万松岭滑雪场", "临安大明山", "Damingshan Ski Resort", "杭州市 · 临安区", "天目山 · 大明山"),
    "zj_shengxianli": ("浙江桐庐生仙里国际滑雪场", "桐庐生仙里", "Shengxianli Ski Resort", "杭州市 · 桐庐县", "天目山余脉"),
    "ha_funiushan": ("河南洛阳伏牛山滑雪度假乐园", "洛阳伏牛山", "Funiushan Ski Resort", "洛阳市 · 栾川县", "伏牛山主峰老界岭北麓"),
    "ha_songding": ("河南郑州巩义嵩顶滑雪度假区", "郑州嵩顶", "Songding Ski Resort", "郑州市 · 巩义市", "嵩山北麓 · 探路者中岳嵩顶"),
    "sx_datong_wanlong": ("山西大同万龙白登山国际滑雪场", "大同万龙", "Datong Wanlong Ski Resort", "大同市 · 平城区", "采凉山余脉 · 白登山"),
    "oskm_116": ("甘肃兰州凤凰岭滑雪场", "兰州凤凰岭", "Lanzhou Phoenix Ridge Ski Resort", "兰州市 · 永登县", "祁连山余脉 · 吐鲁沟东"),
    "gs_wushaoling": ("甘肃天祝乌鞘岭国际滑雪场", "乌鞘岭", "Wushaoling Ski Resort", "武威市 · 天祝县", "祁连山东端 · 乌鞘岭"),
    "gs_songmingyan": ("甘肃临夏松鸣岩国际滑雪场", "松鸣岩", "Songmingyan Ski Resort", "临夏州 · 和政县", "太子山北麓"),
    "gs_xinglongshan": ("甘肃兰州兴隆山滑雪场", "兰州兴隆山", "Xinglongshan Ski Resort", "兰州市 · 榆中县", "马衔山 · 兴隆山"),
    "ln_tianqiaogou": ("辽宁丹东天桥沟滑雪场", "天桥沟", "Tianqiaogou Ski Resort", "丹东市 · 宽甸县", "长白山余脉 · 枫叶岭"),
    "ln_guaipo": ("沈阳怪坡国际滑雪场", "沈阳怪坡", "Shenyang Guaipo Ski Resort", "沈阳市 · 沈北新区", "帽山风景区"),
    "ln_baiqingzhai": ("沈阳白清寨滑雪场", "沈阳白清寨", "Shenyang Baiqingzhai Ski Resort", "沈阳市 · 苏家屯区", "长白山余脉"),
    "ln_hejiagou": ("辽宁营口何家沟滑雪场", "营口何家沟", "Hejiagou Ski Resort", "营口市 · 盖州市", "辽南山地"),
    "ln_gongchangling": ("辽宁辽阳弓长岭温泉滑雪场", "弓长岭", "Gongchangling Ski Resort", "辽阳市 · 弓长岭区", "千山余脉"),
    "ln_anbo": ("大连安波温泉滑雪场", "大连安波", "Dalian Anbo Ski Resort", "大连市 · 普兰店区", "辽南丘陵"),
    "hl_maoershan": ("哈尔滨帽儿山高山滑雪场", "帽儿山", "Maoershan Ski Resort", "哈尔滨市 · 尚志市", "张广才岭西麓"),
    "hl_weihushan": ("牡丹江横道河子威虎山滑雪场", "横道威虎山", "Weihushan Ski Resort", "牡丹江市 · 海林市", "张广才岭"),
    "hl_pingshan": ("哈尔滨平山神鹿滑雪场", "平山神鹿", "Pingshan Shenlu Ski Resort", "哈尔滨市 · 阿城区", "张广才岭西坡"),
    "hl_nianzishan": ("齐齐哈尔碾子山奥悦滑雪场", "碾子山", "Nianzishan Ski Resort", "齐齐哈尔市 · 碾子山区", "大兴安岭东南麓"),
    "jl_tiandingshan": ("长春冰雪新天地·天定山滑雪场", "长春天定山", "Tiandingshan Ski Resort", "长春市 · 莲花山生态区", "长白山余脉"),
    "jl_changbaishan_heping": ("长白山和平滑雪场", "长白山和平", "Changbaishan Heping Ski Resort", "延边州 · 安图县", "长白山北麓"),
    "jl_mengdumei": ("延吉梦都美民俗旅游滑雪场", "延吉梦都美", "Yanji Mengdumei Ski Resort", "延边州 · 延吉市", "长白山东麓"),
    "osm_op_1355944517": ("湖北恩施巴东绿葱坡滑雪场", "恩施绿葱坡", "Lvcongpo Ski Resort", "恩施州 · 巴东县", "鄂西屋脊 · 绿葱坡"),
    "hb_nanwudang": ("湖北黄冈大别山南武当滑雪场", "大别山南武当", "Dabieshan Nanwudang Ski Resort", "黄冈市 · 英山县", "大别山主峰南麓"),
    "sd_culaishan": ("山东泰安徂徕山滑雪场", "泰安徂徕山", "Culaishan Ski Resort", "泰安市 · 岱岳区", "徂徕山脉"),
    "sd_jinshan_qd": ("青岛即墨金山滑雪场", "青岛金山", "Qingdao Jinshan Ski Resort", "青岛市 · 即墨区", "胶东丘陵"),
    "sd_zangmashan": ("青岛西海岸藏马山滑雪场", "青岛藏马山", "Cangmashan Ski Resort", "青岛市 · 黄岛区", "藏马山"),
    "sd_jinxiangshan": ("济南南部山区金象山滑雪场", "济南金象山", "Jinxiangshan Ski Resort", "济南市 · 历城区", "泰山北麓"),
    "tj_yulong": ("天津蓟州玉龙滑雪场", "蓟州玉龙", "Jizhou Yulong Ski Resort", "天津市 · 蓟州区", "燕山南麓"),
    "he_qishan": ("河北保定涞源七山滑雪度假区", "涞源七山", "Laiyuan Qishan Ski Resort", "保定市 · 涞源县", "太行山北端"),
    "he_langyashan": ("河北保定狼牙山滑雪场", "保定狼牙山", "Langyashan Ski Resort", "保定市 · 易县", "太行山 · 狼牙山"),
    "osm_op_920010506": ("河北崇礼长城岭滑雪场", "崇礼长城岭", "Changchengling Ski Resort", "张家口市 · 崇礼区", "坝上草原边缘 · 和平林场"),
    "qh_yaozigou": ("青海西宁大通鹞子沟滑雪场", "西宁鹞子沟", "Yaozigou Ski Resort", "西宁市 · 大通县", "达坂山南麓"),
    "sn_yanan": ("陕西延安国际滑雪场", "延安国际", "Yan'an International Ski Resort", "延安市 · 宝塔区", "陕北黄土高原"),
    "js_dugongshan": ("江苏徐州督公山滑雪乐园", "徐州督公山", "Dugongshan Ski Resort", "徐州市 · 贾汪区", "督公山"),
}


def main():
    atlas = json.loads(ATLAS_PATH.read_text(encoding="utf-8"))
    osm = json.loads(OSM_SKI_PATH.read_text(encoding="utf-8"))
    sri = json.loads(SRI_PATH.read_text(encoding="utf-8"))

    active = atlas["activeResorts"]
    planned = atlas["plannedResorts"]
    active_coords = [(r["id"], r["shortName"], r["lat"], r["lon"]) for r in active]
    planned_by_id = {p["id"]: p for p in planned}

    # Build SkiResort.info lookup by coordinates/name for cross-verification
    sri_list = []
    for item in sri:
        if isinstance(item, dict) and item.get("lat") and item.get("lon"):
            sri_list.append(item)

    cands = []
    for feat in osm:
        p = feat["properties"]
        if p.get("status") not in ("operating", None):
            continue
        osm_name = (p.get("name") or "").strip()
        if any(bad in osm_name for bad in ["即将开业", "未完工", "室内", "融创雪世界", "热雪奇迹", "乔波", "旱雪"]):
            continue
        stats = p.get("statistics", {})
        runs = stats.get("runs", {})
        lifts = stats.get("lifts", {})
        run_km = 0.0
        for act, d in runs.get("byActivity", {}).items():
            if act == "downhill":
                for dd in d.get("byDifficulty", {}).values():
                    run_km += dd.get("lengthInKm", 0.0)
        lift_cnt = sum(v.get("count", 0) for v in lifts.get("byType", {}).values())
        if run_km < 0.25 or lift_cnt < 1:
            continue
        lat, lon = centroid(feat["geometry"])
        if any(haversine_km(lat, lon, alat, alon) < 3.2 for _, _, alat, alon in active_coords):
            continue
        min_e = stats.get("minElevation") or 0
        max_e = stats.get("maxElevation") or 0
        drop = max(0, max_e - min_e)
        if drop < 15:
            continue

        # Special separation for 拾雪川 (distinct from Fulong 2.5km away) & 北京西山 (same hill as 温泉冰雪体育公园)
        best_p, best_d = None, 999.0
        if "拾雪川" in osm_name and "he_shixuechuan" in planned_by_id:
            best_p = planned_by_id["he_shixuechuan"]
            best_d = haversine_km(lat, lon, best_p["lat"], best_p["lon"])
        elif "温泉冰雪体育公园" in osm_name or "西山滑雪场" in osm_name:
            if "bj_xishan" in planned_by_id:
                best_p = planned_by_id["bj_xishan"]
                best_d = haversine_km(lat, lon, best_p["lat"], best_p["lon"])
        else:
            for pl in planned:
                d = haversine_km(lat, lon, pl["lat"], pl["lon"])
                if d < best_d:
                    best_d, best_p = d, pl

        span = bbox_span_m(feat["geometry"], lat)
        en_region = (p.get("places") or [{}])[0].get("localized", {}).get("en", {}).get("region", "")
        prov = best_p["province"] if (best_p and best_d < 8.0) else PROVINCE_MAP.get(en_region, en_region or "未知省区")
        if prov in PROVINCE_MAP:
            prov = PROVINCE_MAP[prov]

        rid = best_p["id"] if (best_p and best_d < 8.0) else f"oskm_new_{p['id'][:8]}"
        if rid == "he_fulong" and "拾雪川" in osm_name:
            rid = "he_shixuechuan"

        cands.append({
            "id": rid,
            "osm_id": p["id"],
            "osm_name": osm_name,
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "run_km": round(run_km, 2),
            "lift_cnt": lift_cnt,
            "min_e": round(min_e),
            "max_e": round(max_e),
            "drop": round(drop),
            "span_m": round(span),
            "province": prov,
            "planned": best_p if (best_p and best_d < 8.0) else None,
            "websites": p.get("websites") or [],
        })

    # Rank by skiing prominence (run_km, lifts, drop) and deduplicate within 1.8km & by ID
    cands.sort(key=lambda r: -(r["run_km"] * 1.5 + r["lift_cnt"] * 1.0 + r["drop"] * 0.015))
    dedup = []
    used_ids = {r["id"] for r in active}
    for c in cands:
        if any(haversine_km(c["lat"], c["lon"], d["lat"], d["lon"]) < 1.8 for d in dedup):
            continue
        if c["id"] in used_ids:
            continue
        # Skip truly unnamed hills that have neither a planned name nor an OSM name
        if not c["osm_name"] and not (c["planned"] and c["planned"].get("shortName")):
            continue
        used_ids.add(c["id"])
        dedup.append(c)

    # Select top 95 candidates -> 21 existing + up to 95 new = ~110-116 total (guaranteeing >100 even after strict OSM QA!)
    selected = dedup[:95]
    manifest = []
    for c in selected:
        rid = c["id"]
        pl = c["planned"] or {}
        if rid in CANONICAL_OVERRIDES:
            full, short, en, pref, mtn = CANONICAL_OVERRIDES[rid]
        else:
            raw_nm = pl.get("name") or c["osm_name"].split(",")[0].strip()
            short = pl.get("shortName") or re.sub(r"(国际|旅游|温泉|度假区|度假村|公园|室外|滑雪场|滑雪乐园)$", "", raw_nm).strip() or raw_nm
            full = raw_nm if ("滑雪" in raw_nm or "雪" in raw_nm) else f"{raw_nm}滑雪场"
            en = c["osm_name"].split(",")[-1].strip() if "," in c["osm_name"] else short
            pref = pl.get("province", c["province"]).replace("省", "").replace("市", "").replace("自治区", "")
            mtn = MOUNTAIN_BY_PROVINCE.get(c["province"], f"{pref}山地")

        # Determine worldSize & gridSize cleanly so all trails + surrounding towns/villages fit inside DEM
        span = c["span_m"]
        is_flagship = c["run_km"] >= 10.0 or span >= 2000 or rid in (
            "bj_yanqing_alpine", "he_wanlong", "he_yunding", "he_taiwu", "he_fulong",
            "he_xueruyi", "he_yinhe", "he_duolemeidi", "sn_aoshan", "nm_meilingu",
            "bj_nanshan", "sc_xiling", "sc_taiziling", "zj_yuncao", "ha_funiushan",
        )
        if span >= 3400:
            ws = 8400
        elif span >= 2000 or is_flagship:
            ws = 6400
        else:
            ws = 5200
        gs = 1025 if is_flagship else 513
        osm_radius_km = round(ws * 0.52 / 1000.0, 2)

        # Cross-match SkiResort.info if nearby
        sri_ref = None
        for s in sri_list:
            if haversine_km(c["lat"], c["lon"], s["lat"], s["lon"]) < 5.0:
                sri_ref = {k: s.get(k) for k in ("name", "url", "slopes_km", "lifts", "elevation_min", "elevation_max") if s.get(k) is not None}
                break

        region = pl.get("region") or REGION_BY_PROVINCE.get(c["province"], "中国滑雪带")
        manifest.append({
            "id": rid,
            "name": full,
            "shortName": short,
            "en": en,
            "province": c["province"],
            "region": region,
            "prefecture": pref,
            "mountainRange": mtn,
            "lat": c["lat"],
            "lon": c["lon"],
            "worldSize": ws,
            "gridSize": gs,
            "osmRadiusKm": osm_radius_km,
            "flagship": is_flagship,
            "osmStats": {"runKm": c["run_km"], "lifts": c["lift_cnt"], "minE": c["min_e"], "maxE": c["max_e"]},
            "sriRef": sri_ref,
            "websites": c["websites"],
            "plannedNote": pl.get("note", ""),
        })

    out_path = OUT_DIR / "manifest.json"
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    provs = {}
    for m in manifest:
        provs[m["province"]] = provs.get(m["province"], 0) + 1
    print(f"Wrote {len(manifest)} curated resorts to {out_path}")
    print(f"Flagships (gridSize=1025): {sum(1 for m in manifest if m['flagship'])} | Compact/Med (gridSize=513): {sum(1 for m in manifest if not m['flagship'])}")
    print(f"Provinces covered in new batch ({len(provs)}): {sorted(provs.items(), key=lambda x: -x[1])}")
    print(f"Cross-matched with SkiResort.info: {sum(1 for m in manifest if m['sriRef'])}")


if __name__ == "__main__":
    main()
