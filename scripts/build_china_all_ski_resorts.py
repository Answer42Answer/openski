#!/usr/bin/env python3
"""
Build Comprehensive Nationwide China OUTDOOR Ski Resort Registry
for OpenSki 3D China Atlas (`public/data/china_atlas.json`).

Merges 4 real-data sources (strictly OUTDOOR ski resorts only — all indoor ski halls excluded):
1. 10 Lit & Playable Xinjiang Resorts in `activeResorts` (preserved untouched)
2. Authoritative Curated Catalog of ~140 flagship & major regional Chinese Outdoor Ski Resorts
3. Real GPS-geolocated Outdoor Ski Resorts from OpenStreetMap Overpass API
   (`raw_data/overpass_china_ski_raw.json`, `raw_data/overpass_china_huaxue.json`)
   and OpenSkiMap (`raw_data/openskimap_china.json`)
4. Peer-reviewed China Outdoor Ski Resort Geospatial Dataset from Zenodo 17876526
   ("Suitability of Chinese ski resorts: present and future", `raw_data/zenodo_china_skiareas_joint.csv`),
   enriched with exact Province/Prefecture/County boundaries (DataV GeoAtlas) and real DEM elevation
   sampled from `public/data/china_relief_dem.bin`.

Progressive Zoom Disclosure Tiers (`tier: 1 | 2 | 3`):
- Tier 1 (`featured: true`): ~18 national flagship outdoor landmarks (visible at national overview zoom)
- Tier 2: ~160 major regional named outdoor ski resorts (revealed at regional zoom)
- Tier 3: All remaining county/local verified outdoor ski resorts (revealed at local close-up zoom)
"""

import csv
import json
import math
import os
import re
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATLAS_PATH = os.path.join(ROOT, "public", "data", "china_atlas.json")
DEM_BIN_PATH = os.path.join(ROOT, "public", "data", "china_relief_dem.bin")
DEM_META_PATH = os.path.join(ROOT, "public", "data", "china_relief_meta.json")

OSM_PATH = os.path.join(ROOT, "raw_data", "openskimap_china.json")
OVERPASS_RAW_PATH = os.path.join(ROOT, "raw_data", "overpass_china_ski_raw.json")
OVERPASS_HUAXUE_PATH = os.path.join(ROOT, "raw_data", "overpass_china_huaxue.json")
ZENODO_CSV_PATH = os.path.join(ROOT, "raw_data", "zenodo_china_skiareas_joint.csv")
PREFS_PATH = os.path.join(ROOT, "raw_data", "china_prefectures_datav.json")
COUNTIES_PATH = os.path.join(ROOT, "raw_data", "china_counties_datav.json")

PROVINCE_TO_REGION = {
    "北京市": "华北冬奥带",
    "天津市": "华北冬奥带",
    "河北省": "华北冬奥带",
    "山西省": "华北冬奥带",
    "内蒙古自治区": "华北/东北雪带",
    "辽宁省": "东北冰雪带",
    "吉林省": "东北冰雪带",
    "黑龙江省": "东北冰雪带",
    "上海市": "华东高山带",
    "江苏省": "华东高山带",
    "浙江省": "华东高山带",
    "安徽省": "华东高山带",
    "福建省": "华东高山带",
    "江西省": "华东高山带",
    "山东省": "齐鲁雪区",
    "河南省": "华中高山带",
    "湖北省": "华中高山带",
    "湖南省": "华中高山带",
    "广东省": "华南高山带",
    "广西壮族自治区": "华南高山带",
    "海南省": "华南高山带",
    "重庆市": "西南高山带",
    "四川省": "西南高山带",
    "贵州省": "西南高山带",
    "云南省": "西南高山带",
    "西藏自治区": "西北雪域",
    "陕西省": "西北雪域",
    "甘肃省": "西北雪域",
    "青海省": "西北雪域",
    "宁夏回族自治区": "西北雪域",
    "新疆维吾尔自治区": "西北雪域",
    "台湾省": "宝岛高山带",
}

# Provinces with zero natural outdoor alpine ski resorts (avoid stray indoor/dry-ski matches)
NO_OUTDOOR_PROVINCES = {"上海市", "广东省", "海南省", "香港特别行政区", "澳门特别行政区"}

EN_NAME_MAP = {
    "Culaishan Ski Field": "泰安徂徕山滑雪场",
    "Lianhuashan": "北京莲花山滑雪场",
    "Guaipo Ski Field": "沈阳怪坡国际滑雪场",
    "Riyuexia Ski Field": "伊春日月峡滑雪场",
    "Lvxinchun": "绿新春滑雪场",
    "Pushangyuan Swan Lake": "三门峡天鹅湖滑雪场",
    "Mount Hehuan": "台湾合欢山滑雪区",
    "XueLianShan": "乌鲁木齐雪莲山滑雪场",
    "Cai Wei Manor": "太原采薇庄园滑雪场",
    "Changbai Mountain Natural Ski Park": "长白山天然滑雪公园",
    "Mount Panlong Ski Field": "盘龙山滑雪场",
    "Xueye": "济南雪野滑雪场",
    "Jiulong Skiing Field": "太原九龙国际滑雪场",
    "Jade Dragon Mountain": "丽江玉龙雪山滑雪场",
    "Mingdu": "哈尔滨名都滑雪场",
    "Emeishan": "峨眉山雷洞坪滑雪场",
    "Yabuli": "亚布力滑雪旅游度假区",
    "Yueliang Wan": "月亮湾滑雪场",
    "Kunlun Ski Field": "包头昆仑国际滑雪场",
    "Yushe": "六盘水玉舍雪山滑雪场",
    "Weisite Ski Field": "乌鲁木齐维斯特滑雪场",
    "Nanshan": "北京南山滑雪场",
    "Huaibei": "北京怀北国际滑雪场",
    "Shijinglong": "北京万科石京龙滑雪场",
    "Yuyang": "北京渔阳国际滑雪场",
    "Wanlong": "崇礼万龙滑雪场",
    "Wanlong Bayi": "北京万龙八易滑雪场",
    "Wendu Shuicheng": "北京温都水城滑雪场",
    "Xuedu": "北京雪都滑雪场",
    "Xueshijie": "北京雪世界滑雪场",
    "Daming Mountain Ski Field": "杭州临安大明山万松岭滑雪场",
    "Dajingshan": "徐州大景山滑雪场",
    "Genting Resort Secret Garden": "崇礼云顶滑雪公园",
    "Thaiwoo": "崇礼太舞滑雪小镇",
    "Fulong": "崇礼富龙滑雪场",
    "Dolomiti": "崇礼多乐美地滑雪场",
    "Beidahu": "吉林北大湖滑雪度假区",
    "Lake Songhua": "万科松花湖度假区",
    "Meilingu": "赤峰美林谷滑雪场",
    "Xiling Snow Mountain": "成都西岭雪山滑雪场",
    "Shennongjia": "神农架国际滑雪场",
    "Aoshan": "太白鳌山滑雪场",
    "Aershan": "阿尔山太伟滑雪场",
    "Zhalantun": "扎兰屯金龙山滑雪场",
    "Funiushan": "洛阳伏牛山滑雪度假乐园",
    "Songding": "巩义嵩顶滑雪度假区",
    "Daming Mountain": "杭州大明山万松岭滑雪场",
    "Jiangnan Tianchi": "安吉江南天池滑雪场",
    "Anji Cloud Grassland": "安吉云上草原滑雪场",
    "Meihuashan": "六盘水梅花山国际滑雪场",
    "Taiziling": "茂县九鼎山太子岭滑雪场",
    "Zhegushan": "理县鹧鸪山滑雪场",
    "Bipenggou": "毕棚沟滑雪场",
    "Jinfoshan": "重庆金佛山滑雪场",
    "Xiannüshan": "重庆武隆仙女山滑雪场",
    "Jiaozi Snow Mountain": "昆明轿子雪山滑雪场",
    "Phoenix Ridge Resort": "兰州凤凰岭滑雪场",
    "Longjiangping": "神农架龙降坪国际滑雪场",
    "Suyukou": "贺兰山苏峪口滑雪场",
    "Snowland": "克什克腾雪原滑雪场",
    "Mount Dalou": "遵义桐梓大娄山滑雪场",
    "Youyu Nanshan": "朔州右玉南山滑雪场",
    "Baiyun Snow Park": "洛阳嵩县白云山高山滑雪场",
    "Yesanpo": "保定野三坡滑雪场",
    "Dahongzhai 大鸿寨滑雪场": "许昌禹州大鸿寨滑雪场",
    "Xibaipo Hot Springs Resort": "石家庄西柏坡温泉滑雪场",
    "Yehe Huangjia": "四平叶赫皇家山滑雪场",
    "Qinhuang Road resort": "石家庄秦皇古道滑雪场",
    "Longzhu Erlongshan": "哈尔滨龙珠二龙山滑雪场",
    "Huatian Wujimi": "尚志华天乌吉密滑雪场",
    "Xudong Ski Playground": "哈尔滨旭东滑雪场",
    "Dongfeng Lake": "本溪东风湖滑雪场",
    "Mingyuedao": "齐齐哈尔明月岛滑雪场",
    "Kowloon Bay": "德州九龙湾滑雪场",
    "Yishan": "济宁邹城峄山滑雪场",
    "Shenhu Ski Field": "保定神湖四季滑雪场",
    "Yanming Crab Island": "郑州雁鸣蟹岛滑雪场",
    "Hot Go Dazzling Sport World": "抚顺热高炫动体育世界滑雪场",
    "Rainbow Valley": "营口虹溪谷滑雪场",
}

# Strict indoor / non-ski / sub-facility exclusion lists
INDOOR_OR_FAKE_KEYWORDS = [
    "室内", "indoor", "ski hall", "ski dome", "热雪奇迹", "耀雪", "乔波", "际华园",
    "欢乐雪域", "雪极星", "卡鲁", "阿尔卑斯", "小叮当", "冰雪中心", "滑雪馆",
    "雪立方", "华发冰雪", "龙之梦冰雪", "喜马拉雅冰雪", "银基冰雪", "融创雪",
    "万达茂", "冰雪王国", "四季滑雪馆", "冰世界", "真雪馆", "冰雪世界", "雪世界",
    "滑雪机", "模拟滑雪", "旱雪", "滑草", "dry ski", "grass ski", "雪梦都",
    "奇迹滑雪", "雪乐山", "零度滑雪", "滑冰", "冰场", "冰壶", "梦时代", "热雪",
    "冰雪奇缘", "室内馆", "冰雕", "娱雪馆", "冰雪大世界", "冰灯", "冰上运动",
    "滑冰馆", "速滑馆", "短道速滑", "奥森四季", "雪车", "雪橇", "easyski",
]

BAD_SUB_FACILITY_KEYWORDS = [
    "售票", "停车场", "入口", "出口", "大门", "宾馆", "酒店", "餐厅", "饭店",
    "租赁", "雪具", "索道", "缆车", "魔毯", "公交", "地铁", "车站", "服务区",
    "大道", "公路", "桥", "隧道", "小学", "中学", "大学", "医院", "超市", "商店",
    "俱乐部", "专卖", "协会", "培训", "学校", "民宿", "农家乐", "加油站", "厕所",
    "洗手间", "游客中心", "接待中心", "办公", "宿舍", "雪道", "初级道", "中级道",
    "高级道", "跳台", "越野", "冬季两项", "地形公园", "服务中心", "小镇商业",
    "售楼", "地产", "物业", "保安", "警务", "派出所", "收费站", "高速", "路口",
    "村委会", "广场", "公园东门", "公园西门", "公园南门", "公园北门", "驿站",
    "会所", "综合服务", "雕塑", "->", "→", "嘉年华", "儿童滑雪", "娱雪", "地块", "冰雪季",
]

# ==============================================================================
# Authoritative Curated Catalog of Major Real Chinese OUTDOOR Ski Resorts
# Tuple: (id, name, short, province, lat, lon, peakElev, drop, grade, note, tier)
# tier=1 -> National Flagship (visible in overview); tier=2 -> Major Regional
# ==============================================================================
CURATED_OUTDOOR_RESORTS = [
    # --- 河北 · 崇礼九大滑雪场 + 河北全省知名室外雪场 ---
    ("he_wanlong", "崇礼万龙度假天堂", "崇礼万龙", "河北省", 40.967, 115.398, 2110, 550, "5S+", "粉雪天堂 · 32条专业雪道与高速箱式索道", 1),
    ("he_yunding", "崇礼云顶滑雪公园", "崇礼云顶", "河北省", 40.962, 115.425, 2100, 400, "5S+", "2022北京冬奥会自由式滑雪及单板赛场", 1),
    ("he_taiwu", "崇礼太舞滑雪小镇", "崇礼太舞", "河北省", 40.903, 115.442, 2160, 510, "5S+", "玉石梁主峰 · 北美风情山地滑雪度假小镇", 1),
    ("he_fulong", "崇礼富龙四季小镇滑雪场", "崇礼富龙", "河北省", 40.969, 115.291, 1795, 482, "5S", "城区零距离夜场灯光滑雪与超大地形公园", 2),
    ("he_yinhe", "崇礼翠云山银河滑雪场", "崇礼银河", "河北省", 40.996, 115.276, 1980, 320, "5S", "十二星座主题雪道与森林雪境", 2),
    ("he_duolemeidi", "崇礼多乐美地滑雪度假山庄", "多乐美地", "河北省", 40.822, 115.365, 2040, 490, "4S", "意式山地度假风格 · 树林粉雪道", 2),
    ("he_changchengling", "崇礼长城岭滑雪场", "长城岭", "河北省", 40.955, 115.448, 2100, 380, "4S", "高原体育训练基地 · 天然静风高山雪场", 2),
    ("he_xueruyi", "崇礼雪如意滑雪场", "雪如意滑雪场", "河北省", 40.906, 115.468, 1960, 340, "5S", "紧邻冬奥国家跳台滑雪中心“雪如意”", 2),
    ("he_anaya_chongli", "阿那亚·崇礼拾雪川滑雪场", "阿那亚拾雪川", "河北省", 40.892, 115.324, 1820, 280, "4S", "拾雪川山谷精致度假与公园滑雪胜地", 2),
    ("he_jinshanling", "承德金山岭银河滑雪场", "金山岭", "河北省", 40.665, 117.245, 1750, 600, "4S", "承德滦平长城脚下大落差高山滑雪场", 2),
    ("he_qishan", "保定涞源七山滑雪旅游度假区", "涞源七山", "河北省", 39.328, 114.662, 1460, 360, "4S", "国家跳台滑雪训练科研基地所在地", 2),
    ("he_langyashan", "保定易县狼牙山滑雪场", "狼牙山", "河北省", 39.129, 115.265, 680, 160, "4S", "京津冀西南太行山区人气室外雪场", 2),
    ("he_xibuchangqing", "石家庄西部长青滑雪场", "西部长青", "河北省", 38.018, 114.286, 480, 120, "4S", "石家庄近郊大型室外山地滑雪场", 2),
    ("he_qingliangshan", "石家庄井陉清凉山滑雪场", "清凉山", "河北省", 38.084, 113.998, 720, 180, "4S", "太行东麓宽阔初中高级雪道", 2),
    ("he_laojunding", "秦皇岛老君顶冰雪王国室外雪场", "老君顶", "河北省", 40.068, 119.512, 340, 100, "3S", "冀东山海之间冬季室外滑雪基地", 2),
    ("he_yuanbaoshan", "承德元宝山滑雪场", "承德元宝山", "河北省", 40.962, 117.988, 620, 140, "3S", "承德市区近郊老牌室外高山雪场", 2),

    # --- 北京全部主流室外滑雪场 ---
    ("bj_yanqing_alpine", "北京延庆国家高山滑雪中心（雪飞燕）", "延庆雪飞燕", "北京市", 40.556, 115.814, 2198, 900, "5S+", "2022冬奥高山滑雪速降赛场 · 900m极限垂直落差", 1),
    ("bj_nanshan", "北京南山滑雪场", "北京南山", "北京市", 40.357, 116.868, 320, 120, "5S", "华北人气标杆 · 麦罗单板公园与26条雪道", 2),
    ("bj_huaibei", "北京怀北国际滑雪场", "北京怀北", "北京市", 40.422, 116.662, 540, 238, "4S", "三面明长城环绕的特色山地滑雪场", 2),
    ("bj_shijinglong", "北京万科石京龙滑雪场", "万科石京龙", "北京市", 40.506, 115.984, 720, 136, "4S", "北京首座阳坡暖雪滑雪场", 2),
    ("bj_yuyang", "北京渔阳国际滑雪场", "北京渔阳", "北京市", 40.106, 117.168, 340, 140, "4S", "平谷大规模综合滑雪度假区", 2),
    ("bj_jundushan", "北京军都山滑雪场", "北京军都山", "北京市", 40.233, 116.306, 360, 180, "4S", "距市区最近的高级道夜场滑雪场", 2),
    ("bj_lianhuashan", "北京莲花山滑雪场", "北京莲花山", "北京市", 40.172, 116.845, 290, 110, "4S", "顺义区生态林海室外滑雪场", 2),
    ("bj_yunfoshan", "北京云佛山滑雪场", "云佛山", "北京市", 40.456, 116.885, 390, 130, "4S", "密云水库畔大型户外滑雪场", 2),
    ("bj_badaling", "北京八达岭滑雪场", "八达岭", "北京市", 40.382, 115.995, 620, 120, "3S", "八达岭长城西侧经典教学滑雪场", 2),
    ("bj_jingzhihu", "北京静之湖滑雪场", "静之湖", "北京市", 40.278, 116.432, 310, 95, "3S", "昌平兴寿温泉度假区室外雪场", 2),
    ("bj_xishan", "北京西山滑雪场", "西山滑雪场", "北京市", 40.072, 116.178, 280, 121, "4S", "海淀六环内人气夜场室外滑雪场", 2),
    ("bj_yunju", "北京云居滑雪场", "云居滑雪场", "北京市", 39.612, 115.748, 360, 115, "3S", "房山西南群山间冬季滑雪基地", 2),

    # --- 天津 ---
    ("tj_panshan", "天津蓟州盘山滑雪场", "蓟州盘山", "天津市", 40.067, 117.288, 340, 105, "4S", "天津规模领先的室外山地滑雪场", 2),
    ("tj_yulong", "天津蓟州玉龙滑雪场", "蓟州玉龙", "天津市", 40.110, 117.381, 380, 110, "3S", "燕山南麓天津经典户外滑雪场", 2),
    ("tj_jizhou", "天津蓟洲国际滑雪场", "蓟洲国际", "天津市", 40.095, 117.468, 410, 125, "4S", "蓟州北部高标准造雪与索道雪场", 2),

    # --- 吉林全部核心室外滑雪场 ---
    ("jl_beidahu", "吉林北大湖滑雪度假区", "吉林北大湖", "吉林省", 43.431, 126.602, 1405, 870, "5S+", "雾凇粉雪圣地 · 亚洲单体雪道面积领先 · 64条雪道", 1),
    ("jl_songhuahu", "万科松花湖度假区", "松花湖", "吉林省", 43.681, 126.688, 935, 605, "5S+", "俯瞰松花湖冰面 · 5.2km罗曼蒂克大道", 1),
    ("jl_changbaishan_wanda", "长白山万达国际度假区", "长白山万达", "吉林省", 42.104, 127.508, 1205, 400, "5S+", "北纬42°长白山静风暖雪黄金纬度", 1),
    ("jl_changbaishan_luneng", "长白山华美胜地（鲁能胜地）", "长白山胜地", "吉林省", 41.976, 127.548, 1150, 260, "5S", "宽阔缓坡地形公园与越野滑雪胜地", 2),
    ("jl_changbaishan_heping", "长白山和平滑雪场", "长白山和平", "吉林省", 42.268, 128.118, 1180, 210, "4S", "长白山北坡林海天然降雪滑雪场", 2),
    ("jl_changbaishan_hongsongwang", "长白山红松王滑雪场", "红松王", "吉林省", 42.345, 128.082, 980, 180, "4S", "池北区原始红松林环绕滑雪场", 2),
    ("jl_changbaishan_tianchi", "长白山天池天然滑雪公园", "长白山野雪", "吉林省", 42.025, 128.025, 2260, 620, "高山野雪", "长白山西坡海拔2000m+深冬纯天然大山野雪", 2),
    ("jl_wanfeng", "万峰通化滑雪度假区", "通化万峰", "吉林省", 41.762, 125.992, 960, 560, "5S+", "新中国第一座高山滑雪场 · 33条雪道", 1),
    ("jl_tiandingshan", "长春冰雪新天地·天定山滑雪场", "天定山", "吉林省", 43.876, 125.564, 340, 120, "4S", "长春莲花山生态旅游区主力雪场", 2),
    ("jl_miaoxiangshan", "长春庙香山温泉滑雪度假区", "庙香山", "吉林省", 44.036, 125.842, 497, 248, "4S", "吉林省人气夜场与高山竞技雪场", 2),
    ("jl_lianhuashan", "长春莲花山世茂滑雪场", "长春莲花山", "吉林省", 43.842, 125.638, 385, 145, "4S", "国际自由式滑雪空中技巧世界杯举办地", 2),
    ("jl_jingyuetan", "长春净月潭滑雪场", "净月潭", "吉林省", 43.788, 125.474, 310, 88, "4S", "城市森林瓦萨国际越野滑雪节主会场", 2),
    ("jl_mengdumei", "延吉梦都美滑雪场", "延吉梦都美", "吉林省", 43.028, 129.528, 460, 190, "4S", "延边朝鲜族自治州旗舰温泉高山滑雪场", 2),
    ("jl_zhuqueshan", "吉林朱雀山滑雪场", "朱雀山", "吉林省", 43.778, 126.681, 610, 180, "3S", "吉林市南郊林海山地雪场", 2),

    # --- 黑龙江全部核心室外滑雪场 ---
    ("hl_yabuli", "黑龙江亚布力阳光度假村", "亚布力", "黑龙江省", 44.768, 128.448, 1374, 912, "5S+", "大锅盔三山联网 · 中国竞技滑雪摇篮 · 亚冬会雪上赛区", 1),
    ("hl_maoershan", "哈尔滨体育学院帽儿山滑雪场", "帽儿山", "黑龙江省", 45.284, 127.526, 510, 260, "4S", "国家级滑雪专业训练与大众雪场", 2),
    ("hl_pingshan", "哈尔滨平山神鹿滑雪场", "平山神鹿", "黑龙江省", 45.324, 127.326, 460, 210, "4S", "阿城森林山地滑雪度假区", 2),
    ("hl_yuquan", "哈尔滨玉泉国际狩猎场滑雪场", "玉泉滑雪场", "黑龙江省", 45.415, 127.185, 420, 165, "4S", "中国大众旅游滑雪发源地之一", 2),
    ("hl_jihua", "哈尔滨宾县吉华长寿山滑雪场", "吉华长寿山", "黑龙江省", 45.672, 127.284, 480, 195, "4S", "哈尔滨周边大规模综合度假滑雪场", 2),
    ("hl_xuexiang", "中国雪乡滑雪场", "中国雪乡", "黑龙江省", 44.492, 128.882, 1080, 280, "4S", "牡丹江大海林深雪童话小镇滑雪场", 2),
    ("hl_weihushan", "牡丹江横道河子威虎山滑雪场", "横道威虎山", "黑龙江省", 44.812, 129.045, 760, 220, "4S", "百年俄式风情小镇旁深雪山地雪场", 2),
    ("hl_riyuexia", "伊春铁力日月峡滑雪场", "日月峡", "黑龙江省", 47.065, 128.318, 640, 210, "4S", "小兴安岭森林深处优质粉雪场", 2),
    ("hl_meihuashan", "伊春梅花山滑雪场", "伊春梅花山", "黑龙江省", 47.628, 128.892, 580, 185, "4S", "林都伊春红松林海高山滑雪场", 2),
    ("hl_mohe_beiji", "漠河北极圣诞村滑雪场", "漠河北极村", "黑龙江省", 53.478, 122.368, 430, 110, "最北雪场", "中国纬度最高室外滑雪场 · 10月至次年4月超长雪季", 1),
    ("hl_heihe_longzhu", "黑河龙珠远东滑雪场", "黑河龙珠", "黑龙江省", 50.192, 127.435, 380, 130, "3S", "中俄边境黑龙江畔高寒天然雪场", 2),
    ("hl_nianzishan", "齐齐哈尔奥悦碾子山国际滑雪场", "碾子山", "黑龙江省", 47.532, 122.875, 490, 190, "4S", "大兴安岭余脉嫩江流域专业滑雪场", 2),
    ("hl_yulin", "鹤岗谕霖射击滑雪度假区", "鹤岗谕霖", "黑龙江省", 47.372, 130.228, 390, 145, "3S", "黑龙江东部小兴安岭南麓滑雪基地", 2),

    # --- 辽宁全部核心室外滑雪场 ---
    ("ln_tianqiaogou", "丹东天桥沟滑雪场", "天桥沟", "辽宁省", 41.058, 124.648, 920, 480, "5S", "辽东林海雪原优质天然粉雪场 · 480m大落差", 1),
    ("ln_dongbeiya", "沈阳东北亚国际滑雪场", "沈阳东北亚", "辽宁省", 42.062, 123.628, 380, 168, "4S", "沈北国家森林公园大规模升级滑雪场", 2),
    ("ln_guaipo", "沈阳怪坡国际滑雪场", "沈阳怪坡", "辽宁省", 42.025, 123.655, 310, 120, "4S", "沈北宽阔雪道与单板公园基地", 2),
    ("ln_qipanshan", "沈阳棋盘山冰雪大世界滑雪场", "棋盘山", "辽宁省", 41.932, 123.665, 340, 115, "4S", "沈阳经典山地户外滑雪胜地", 2),
    ("ln_baiqingzhai", "沈阳白清寨滑雪场", "白清寨", "辽宁省", 41.522, 123.658, 360, 140, "4S", "自由式滑雪空中技巧与U型池专业基地", 2),
    ("ln_gongchangling", "辽阳弓长岭温泉滑雪场", "弓长岭", "辽宁省", 41.158, 123.438, 360, 150, "4S", "辽宁老牌温泉+高山滑雪度假区", 2),
    ("ln_dongfenghu", "本溪东风湖滑雪场", "本溪东风湖", "辽宁省", 41.328, 123.868, 410, 145, "3S", "辽东山水峡谷人气室外滑雪场", 2),
    ("ln_anbo", "大连安波温泉滑雪场", "大连安波", "辽宁省", 39.792, 122.185, 340, 130, "4S", "辽南温泉小镇冬日暖阳滑雪场", 2),
    ("ln_hejiagou", "营口何家沟滑雪场", "营口何家沟", "辽宁省", 40.328, 122.418, 390, 160, "4S", "辽南地区落差领先的森林室外滑雪场", 2),

    # --- 内蒙古核心室外滑雪场 ---
    ("nm_meilingu", "内蒙古赤峰美林谷滑雪场", "赤峰美林谷", "内蒙古自治区", 41.691, 118.234, 1780, 485, "5S", "东方达沃斯 · 燕山深处静风林间雪道", 1),
    ("nm_mazongshan", "呼和浩特马鬃山滑雪场", "马鬃山", "内蒙古自治区", 40.916, 112.025, 1520, 280, "5S", "内蒙古中部现代化旗舰滑雪度假区", 1),
    ("nm_aershan", "兴安盟阿尔山太伟滑雪场", "阿尔山", "内蒙古自治区", 47.185, 119.952, 1260, 240, "4S", "大兴安岭7个月超长雪季国家队训练基地", 2),
    ("nm_zhalantun", "呼伦贝尔扎兰屯金龙山滑雪场", "金龙山", "内蒙古自治区", 47.926, 122.658, 660, 220, "5S", "十四冬自由式滑雪与单板U型池赛场", 2),
    ("nm_fenghuangshan", "呼伦贝尔牙克石凤凰山滑雪场", "牙克石凤凰山", "内蒙古自治区", 49.248, 120.735, 910, 180, "4S", "大兴安岭高寒粉雪与越野滑雪圣地", 2),
    ("nm_kunlun", "包头昆仑国际滑雪场", "包头昆仑", "内蒙古自治区", 40.708, 109.942, 1280, 160, "4S", "阴山脚下包头大型室外山地雪场", 2),
    ("nm_dahewan", "乌兰察布大河湾滑雪场", "大河湾", "内蒙古自治区", 40.935, 113.218, 1580, 210, "4S", "京蒙高铁直达的草原高地室外滑雪场", 2),
    ("nm_daihai", "乌兰察布凉城岱海国际滑雪场", "岱海滑雪场", "内蒙古自治区", 40.535, 112.695, 1540, 230, "4S", "十四冬越野滑雪与冬季两项主赛场", 2),
    ("nm_jiuchenggong", "鄂尔多斯九城宫国际滑雪场", "九城宫", "内蒙古自治区", 39.885, 110.032, 1460, 130, "4S", "鄂尔多斯高原冬季户外滑雪度假区", 2),
    ("nm_daogunanshan", "赤峰喀喇沁道谷南山滑雪场", "道谷南山", "内蒙古自治区", 41.945, 118.712, 1080, 195, "4S", "蒙东地区人气山地滑雪场", 2),

    # --- 山西核心室外滑雪场 ---
    ("sx_datong_wanlong", "大同万龙白登山国际滑雪场", "大同白登山", "山西省", 40.148, 113.382, 1340, 220, "4S", "晋北旗舰滑雪场 · 24条雪道", 2),
    ("sx_guangwu", "朔州广武国际滑雪场", "广武国际", "山西省", 39.208, 112.838, 1580, 320, "5S", "长城边塞高标准山地滑雪度假区", 2),
    ("sx_jiulong", "太原九龙国际滑雪场", "太原九龙", "山西省", 37.942, 112.712, 1180, 210, "4S", "山西省会规模领先的山地滑雪场", 2),
    ("sx_caiwei", "太原采薇庄园滑雪场", "采薇庄园", "山西省", 37.968, 112.655, 1120, 150, "4S", "太原东山都市近郊人气室外滑雪场", 2),
    ("sx_wujinshan", "晋中李宁乌金山国际滑雪场", "乌金山", "山西省", 37.812, 112.845, 1290, 190, "4S", "太原晋中交界森林山地滑雪场", 2),
    ("sx_pangquangou", "吕梁交城庞泉沟水上乐园滑雪场", "庞泉沟", "山西省", 37.848, 111.482, 1820, 210, "4S", "吕梁山脉高海拔清凉森林滑雪场", 2),
    ("sx_taihang", "长治壶关太行山大峡谷滑雪场", "太行大峡谷", "山西省", 35.968, 113.522, 1220, 160, "3S", "晋东南南太行峡谷冬季室外雪场", 2),
    ("sx_yunqiushan", "临汾乡宁云丘山滑雪场", "云丘山", "山西省", 35.758, 111.015, 1180, 150, "4S", "晋南知名景区配套高山室外雪场", 2),

    # --- 山东核心室外滑雪场 ---
    ("sd_jinxiangshan", "济南金象山滑雪场", "济南金象山", "山东省", 36.448, 117.135, 420, 110, "4S", "齐鲁知名冬季滑雪度假基地", 2),
    ("sd_wohushan", "济南卧虎山滑雪场", "济南卧虎山", "山东省", 36.462, 117.018, 390, 120, "4S", "济南南部山区大规模专业室外雪场", 2),
    ("sd_xueye", "济南莱芜雪野滑雪场", "雪野滑雪场", "山东省", 36.418, 117.612, 410, 115, "4S", "雪野湖畔鲁中人气山地滑雪场", 2),
    ("sd_culaishan", "泰安徂徕山滑雪场", "泰安徂徕山", "山东省", 36.048, 117.285, 520, 140, "4S", "泰山南麓大规模综合山地滑雪场", 2),
    ("sd_tuoshan", "潍坊青州驼山滑雪场", "青州驼山", "山东省", 36.662, 118.425, 460, 120, "4S", "鲁中规模领先的室外高山滑雪场", 2),
    ("sd_tashan", "烟台塔山滑雪场", "烟台塔山", "山东省", 37.508, 121.392, 320, 100, "4S", "胶东雪窝市区海景室外滑雪场", 2),
    ("sd_nanshan_yt", "烟台龙口南山国际滑雪场", "龙口南山", "山东省", 37.562, 120.478, 360, 115, "4S", "胶东半岛冬季海雪度假雪场", 2),
    ("sd_zangmashan", "青岛藏马山室外滑雪场", "青岛藏马山", "山东省", 35.786, 119.772, 350, 110, "4S", "青岛西海岸大规模室外山地滑雪场", 2),
    ("sd_jinshan_qd", "青岛即墨金山滑雪场", "青岛金山", "山东省", 36.445, 120.558, 290, 95, "4S", "青岛经典冬季露天滑雪度假地", 2),
    ("sd_chashan", "临沂沂南茶山滑雪场", "临沂茶山", "山东省", 35.612, 118.382, 340, 105, "3S", "沂蒙山区人气室外山地滑雪场", 2),
    ("sd_hengshan_wh", "威海恒山滑雪场", "威海恒山", "山东省", 37.382, 122.075, 290, 95, "3S", "中国胶东雪窝冷流暴雪海滨滑雪场", 2),

    # --- 河南核心室外滑雪场 ---
    ("ha_funiushan", "洛阳栾川伏牛山滑雪度假乐园", "伏牛山", "河南省", 33.732, 111.578, 1980, 280, "5S", "中原海拔最高、雪季最长的室外高山雪场", 1),
    ("ha_songding", "郑州巩义嵩顶滑雪度假区", "嵩顶滑雪场", "河南省", 34.558, 112.968, 1280, 260, "4S", "中原大规模多条中高级雪道度假区", 2),
    ("ha_baiyunshan", "洛阳嵩县白云山高山滑雪场", "洛阳白云山", "河南省", 33.668, 111.842, 1850, 190, "4S", "伏牛山腹地高海拔林海室外雪场", 2),
    ("ha_laojieling", "南阳西峡老界岭滑雪场", "老界岭", "河南省", 33.665, 111.492, 1780, 210, "4S", "八百里伏牛山主峰南麓高山雪场", 2),
    ("ha_yaoshan", "平顶山鲁山尧山滑雪乐园", "尧山滑雪场", "河南省", 33.735, 112.285, 1320, 170, "4S", "中原温泉+山地室外滑雪基地", 2),
    ("ha_ganshan", "三门峡甘山森林公园滑雪场", "甘山滑雪场", "河南省", 34.585, 111.175, 1420, 160, "3S", "豫西秦岭余脉森林室外滑雪场", 2),
    ("ha_baoquan", "新乡辉县万仙山/南太行滑雪场", "南太行滑雪", "河南省", 35.672, 113.595, 1120, 150, "3S", "豫北南太行绝壁峡谷冬季雪场", 2),

    # --- 陕西 / 甘肃 / 宁夏 / 青海核心室外滑雪场 ---
    ("sn_aoshan", "陕西太白鳌山滑雪场", "太白鳌山", "陕西省", 34.035, 107.372, 2595, 810, "5S+", "秦岭主峰高海拔大落差滑雪场 · 西北滑雪重镇", 1),
    ("sn_zhaojin", "铜川照金国际滑雪场", "照金滑雪场", "陕西省", 35.064, 108.668, 1540, 220, "4S", "关中人气大型高山滑雪场", 2),
    ("sn_longtoushan", "汉中龙头山国际滑雪场", "汉中龙头山", "陕西省", 32.852, 106.862, 2280, 260, "4S", "秦巴云海高山滑雪场", 2),
    ("sn_zibaishan", "汉中留坝紫柏山国际滑雪场", "紫柏山", "陕西省", 33.682, 106.798, 1920, 210, "4S", "秦岭南麓天然草甸高山滑雪场", 2),
    ("sn_cuihuashan", "西安翠华山滑雪场", "翠华山", "陕西省", 33.972, 109.018, 1280, 145, "4S", "秦岭北麓西安近郊海拔最高室外雪场", 2),
    ("sn_bailuyuan", "西安白鹿原滑雪场", "白鹿原", "陕西省", 34.218, 109.145, 760, 105, "3S", "西安城东人气夜场室外滑雪基地", 2),
    ("sn_yanan", "延安国际滑雪场", "延安国际", "陕西省", 36.648, 109.568, 1260, 165, "4S", "陕北黄土高原规模领先的室外雪场", 2),

    ("gs_songmingyan", "临夏松鸣岩国际滑雪场", "松鸣岩", "甘肃省", 35.238, 103.412, 2480, 320, "5S", "甘肃规模最大的现代化高山滑雪场", 2),
    ("gs_xinglongshan", "兰州兴隆山滑雪场", "兴隆山", "甘肃省", 35.788, 104.062, 2240, 210, "4S", "陇右名山兰州经典室外滑雪场", 2),
    ("gs_wushaoling", "武威天祝乌鞘岭国际滑雪场", "乌鞘岭", "甘肃省", 37.174, 102.851, 2860, 240, "4S", "祁连山东端河西走廊高海拔雪场", 2),
    ("gs_biandukou", "张掖民乐扁都口滑雪场", "扁都口", "甘肃省", 38.218, 100.943, 2950, 220, "4S", "祁连山大峡谷雪山观景滑雪场", 2),
    ("gs_foshan", "张掖山丹佛山滑雪场", "山丹佛山", "甘肃省", 38.788, 101.021, 2180, 180, "4S", "河西走廊丝路重镇大型室外雪场", 2),
    ("gs_baiyin", "白银国家雪上项目训练基地", "白银基地", "甘肃省", 36.752, 104.042, 1890, 190, "4S", "景泰黄河石林旁国家级雪上综合基地", 2),
    ("gs_maijishan", "天水麦积山滑雪场", "麦积山", "甘肃省", 34.378, 106.012, 1680, 165, "4S", "陇东南秦岭西段森系室外滑雪场", 2),

    ("nx_yahao", "宁夏固原泾源雅豪国际滑雪场", "泾源雅豪", "宁夏回族自治区", 35.468, 106.312, 2160, 280, "4S", "六盘山麓西北人气高山滑雪场", 2),
    ("nx_yuehai", "银川阅海滑雪场", "银川阅海", "宁夏回族自治区", 38.522, 106.215, 1120, 85, "3S", "塞上湖城冬季室外滑雪娱雪基地", 2),
    ("nx_mingcuihu", "银川鸣翠湖滑雪场", "鸣翠湖", "宁夏回族自治区", 38.485, 106.392, 1110, 80, "3S", "黄河湿地畔银川室外滑雪场", 2),

    ("qh_qutan", "青海乐都瞿昙国际滑雪场", "瞿昙滑雪场", "青海省", 36.318, 102.418, 2680, 260, "4S", "青藏高原高海拔阳光滑雪场", 2),
    ("qh_gangshika", "青海门源岗什卡滑雪基地", "岗什卡", "青海省", 37.655, 101.465, 4200, 750, "登山滑雪", "祁连山脉高海拔登山滑雪圣地", 1),
    ("qh_yaozigou", "西宁大通鹞子沟康乐山庄滑雪场", "鹞子沟", "青海省", 37.035, 101.819, 2750, 180, "4S", "西宁北部林海高海拔室外滑雪场", 2),
    ("qh_aosilu", "西宁奥斯陆（鹿塬）国际滑雪场", "西宁鹿塬", "青海省", 36.531, 101.682, 2450, 160, "4S", "青藏高原省会近郊室外滑雪场", 2),

    # --- 新疆其余知名未点亮室外雪场（不重复已点亮的10大新疆雪场！）---
    ("xj_yekaxia", "阿勒泰野卡峡野雪公园", "野卡峡野雪", "新疆维吾尔自治区", 47.928, 88.362, 2480, 680, "野雪圣地", "阿尔泰山深粉雪猫跳与直升机滑雪胜地（未激活）", 2),
    ("xj_weisite", "乌鲁木齐维斯特滑雪场", "维斯特", "新疆维吾尔自治区", 43.842, 87.742, 1320, 180, "4S", "乌鲁木齐水磨沟温泉室外滑雪场（未激活）", 2),
    ("xj_xuelianshan", "乌鲁木齐雪莲山高尔夫滑雪场", "雪莲山", "新疆维吾尔自治区", 43.832, 87.728, 1180, 145, "3S", "乌市东郊近距离室外山地雪场（未激活）", 2),
    ("xj_nuerjia", "昌吉努尔加滑雪场", "昌吉努尔加", "新疆维吾尔自治区", 43.822, 87.018, 1240, 185, "4S", "天山北坡丹霞峡谷旁大型室外雪场（未激活）", 2),
    ("xj_fushoushan", "伊犁霍城福寿山滑雪场", "福寿山", "新疆维吾尔自治区", 44.238, 80.935, 1520, 210, "4S", "伊犁河谷雪岭云杉环绕室外雪场（未激活）", 2),
    ("xj_kalajun", "伊犁特克斯喀拉峻滑雪场", "喀拉峻", "新疆维吾尔自治区", 43.095, 82.065, 2240, 290, "4S", "天山世界自然遗产雪山草原滑雪场（未激活）", 2),
    ("xj_songshutang", "哈密松树塘滑雪场", "松树塘", "新疆维吾尔自治区", 43.392, 93.675, 1980, 240, "4S", "东天山松林秘境冬季室外滑雪场（未激活）", 2),
    ("xj_longshan_klmy", "克拉玛依龙山滑雪场", "克拉玛依龙山", "新疆维吾尔自治区", 45.652, 84.885, 620, 130, "3S", "准噶尔盆地西北缘城市近郊室外雪场（未激活）", 2),
    ("xj_pamir", "喀什疏附帕米尔滑雪场", "喀什帕米尔", "新疆维吾尔自治区", 39.392, 75.862, 1390, 140, "3S", "南疆喀什远眺昆仑雪山室外滑雪场（未激活）", 2),

    # --- 四川 / 重庆 / 贵州 / 云南核心室外滑雪场 ---
    ("sc_xiling", "成都西岭雪山滑雪场", "西岭雪山", "四川省", 30.684, 103.168, 2420, 350, "5S", "窗含西岭千秋雪 · 南方最大高山林海雪场", 1),
    ("sc_taiziling", "阿坝九鼎山太子岭滑雪场", "太子岭", "四川省", 31.552, 103.782, 2750, 238, "4S", "川西阳光粉雪人气高山滑雪场", 2),
    ("sc_zhegushan", "理县鹧鸪山自然公园滑雪场", "鹧鸪山", "四川省", 31.832, 102.675, 3450, 240, "4S", "川西高原童话雪景滑雪场", 2),
    ("sc_bipenggou", "理县毕棚沟滑雪场", "毕棚沟", "四川省", 31.268, 102.885, 3580, 210, "4S", "四姑娘山背坡雪峰冰川景观雪场", 2),
    ("sc_qiangrengu", "汶川羌人谷滑雪场", "羌人谷", "四川省", 31.522, 103.524, 2860, 310, "4S", "川西新晋高落差山地滑雪度假区", 2),
    ("sc_zengjiashan", "广元曾家山滑雪场", "曾家山", "四川省", 32.608, 106.082, 1750, 240, "4S", "川北大型室外山地滑雪场", 2),
    ("sc_wangyuanshan", "广元望远山单板滑雪公园", "望远山", "四川省", 32.668, 106.048, 1920, 260, "4S", "川北高海拔观云海专业单板雪场", 2),
    ("sc_emeishan", "乐山峨眉山雷洞坪滑雪场", "峨眉山", "四川省", 29.545, 103.329, 2500, 160, "4S", "世界双遗名山云海佛光高山雪场", 2),
    ("sc_wawushan", "眉山瓦屋山滑雪场", "瓦屋山", "四川省", 29.662, 102.952, 2830, 180, "4S", "桌山云海森林雾凇雪场", 2),
    ("sc_wanggangping", "雅安石棉王岗坪滑雪场", "王岗坪", "四川省", 29.382, 102.185, 2950, 230, "4S", "直面蜀山之王贡嘎雪山的绝美滑雪场", 2),
    ("sc_dagu", "阿坝黑水达古冰川滑雪区", "达古冰川", "四川省", 32.228, 102.775, 4200, 380, "冰川雪场", "青藏高原东缘海拔4000m+高山冰川雪区", 2),
    ("sc_guangwushan", "巴中南江光雾山大坝滑雪场", "光雾山", "四川省", 32.635, 106.925, 1880, 190, "4S", "米仓山红叶秘境冬季森林高山雪场", 2),
    ("sc_bataishan", "达州万源八台山滑雪场", "八台山", "四川省", 31.918, 108.348, 2150, 180, "3S", "川东大巴山云海日出高山室外雪场", 2),
    ("sc_jiuhuangshan", "绵阳北川九皇山滑雪场", "九皇山", "四川省", 31.958, 104.648, 1960, 150, "3S", "川北羌族风情高山森林滑雪场", 2),

    ("cq_nantianghu", "重庆丰都南天湖国际滑雪场", "南天湖", "重庆市", 29.832, 107.882, 1850, 220, "4S", "重庆高标准专业赛事级高山滑雪场", 2),
    ("cq_jinfoshan", "重庆南川金佛山北坡滑雪场", "金佛山", "重庆市", 29.062, 107.185, 2050, 180, "4S", "世界自然遗产高山林海雪原", 2),
    ("cq_xiannushan", "重庆武隆仙女山室外滑雪场", "武隆仙女山", "重庆市", 29.468, 107.752, 1900, 145, "4S", "南国高山草原林海雪原经典雪场", 2),
    ("cq_hongchiba", "重庆巫溪红池坝国际滑雪场", "红池坝", "重庆市", 31.635, 108.995, 2180, 200, "4S", "渝东北大巴山南麓高海拔天然雪场", 2),
    ("cq_lengshui", "重庆石柱冷水国际滑雪场", "石柱冷水", "重庆市", 30.158, 108.562, 1680, 150, "3S", "渝鄂交界黄水林区大型室外滑雪场", 2),
    ("cq_maocaoba", "重庆奉节茅草坝滑雪场", "茅草坝", "重庆市", 30.692, 109.495, 1920, 160, "3S", "三峡之巅高海拔云端室外滑雪场", 2),

    ("gz_meihuashan", "六盘水梅花山国际滑雪场", "梅花山", "贵州省", 26.645, 104.762, 2450, 220, "4S", "西南低纬度高海拔特色室外滑雪场", 1),
    ("gz_yushe", "六盘水玉舍雪山滑雪场", "玉舍雪山", "贵州省", 26.462, 104.812, 2380, 190, "4S", "中国纬度最低的天然森林高山雪场之一", 2),
    ("gz_wumeng", "六盘水盘州乌蒙大草原滑雪场", "乌蒙草原", "贵州省", 26.158, 104.482, 2650, 185, "4S", "贵州最高海拔高原草场室外雪场", 2),
    ("gz_gaopo", "贵阳花溪高坡云顶滑雪场", "高坡云顶", "贵州省", 26.288, 106.825, 1610, 110, "3S", "贵阳近郊高山苗乡室外滑雪场", 2),

    ("yn_dahai", "曲靖会泽大海草山国际滑雪场", "大海草山", "云南省", 26.185, 103.332, 3580, 260, "4S", "滇东北乌蒙山高海拔高山滑雪场", 1),
    ("yn_jiaozi", "昆明禄劝轿子雪山国际滑雪场", "轿子雪山", "云南省", 26.078, 102.845, 3650, 220, "4S", "春城昆明北麓高海拔雪峰室外雪场", 2),
    ("yn_yulong", "丽江玉龙雪山冰川公园滑雪区", "玉龙雪山", "云南省", 27.102, 100.191, 4506, 420, "高海拔雪山", "北半球最南端现代海洋性冰川雪山滑雪区", 2),
    ("yn_shika", "香格里拉石卡雪山滑雪场", "石卡雪山", "云南省", 27.798, 99.642, 3980, 310, "高海拔雪山", "迪庆藏区高原雪山视野室外雪场", 2),

    # --- 湖北 / 湖南核心室外滑雪场 ---
    ("hb_shennongjia", "湖北神农架国际滑雪场", "神农架国际", "湖北省", 31.656, 110.371, 2380, 210, "5S", "华中屋脊天然高山粉雪 · 13条专业雪道", 1),
    ("hb_snj_zhonghe", "神农架中和国际滑雪场", "神农架中和", "湖北省", 31.508, 110.425, 1890, 195, "4S", "神农架酒壶坪宽阔阳光山地滑雪场", 2),
    ("hb_snj_tianyan", "神农架天燕滑雪场", "神农架天燕", "湖北省", 31.718, 110.468, 2210, 180, "4S", "华中原始冷杉林海高山滑雪场", 2),
    ("hb_snj_longjiangping", "神农架龙降坪国际滑雪场", "龙降坪", "湖北省", 31.525, 110.455, 1760, 155, "4S", "华中特色高山星光夜场滑雪场", 2),
    ("hb_lvcongpo", "恩施巴东绿葱坡滑雪场", "绿葱坡", "湖北省", 31.262, 110.352, 1800, 200, "4S", "鄂西高山核心滑雪度假区", 2),
    ("hb_wufeng", "宜昌五峰国际滑雪场", "五峰国际", "湖北省", 30.228, 110.678, 2129, 220, "4S", "武陵山区高海拔生态高山滑雪场", 2),
    ("hb_bailihuang", "宜昌百里荒滑雪场", "百里荒", "湖北省", 30.895, 111.662, 1280, 140, "4S", "三峡高山草甸冬季滑雪场", 2),
    ("hb_nanwudang", "黄冈英山大别山南武当滑雪场", "大别山南武当", "湖北省", 31.028, 115.792, 1480, 165, "4S", "鄂皖交界大别山主峰南麓大型雪场", 2),
    ("hb_jiugongshan", "咸宁通山九宫山滑雪场", "九宫山", "湖北省", 29.392, 114.658, 1559, 150, "4S", "幕阜山脉高海拔云端露天滑雪场", 2),
    ("hb_hengchong", "襄阳保康横冲国际滑雪场", "襄阳横冲", "湖北省", 31.692, 111.225, 1820, 170, "4S", "荆山主峰高海拔森林室外滑雪场", 2),

    ("hn_daweishan", "浏阳大围山野外滑雪场", "大围山", "湖南省", 28.435, 114.122, 1480, 140, "4S", "湘东标志性室外高山滑雪场", 2),
    ("hn_dongshanfeng", "常德石门东山峰云顶滑雪场", "东山峰", "湖南省", 30.012, 110.742, 1516, 180, "4S", "湖南屋脊壶瓶山旁天然高山雪场", 2),
    ("hn_wugaishan", "郴州五盖山国际滑雪场", "五盖山", "湖南省", 25.635, 113.218, 1560, 130, "3S", "湘南南岭北麓罕见高山室外雪场", 2),

    # --- 浙江 / 安徽 / 江苏 / 江西 / 广西 / 台湾室外滑雪场 ---
    ("zj_yuncao", "湖州安吉云上草原星空滑雪场", "云上草原", "浙江省", 30.528, 119.526, 1168, 180, "5S", "江浙沪人气顶流高山云海室外滑雪场", 1),
    ("zj_damingshan", "杭州临安大明山万松岭滑雪场", "大明山", "浙江省", 30.025, 118.994, 1200, 160, "4S", "华东高海拔高山森林室外滑雪场", 2),
    ("zj_jiangnantianchi", "湖州安吉江南天池滑雪场", "江南天池", "浙江省", 30.468, 119.588, 960, 135, "4S", "江南首座竹海高山露天滑雪场", 2),
    ("zj_shengxianli", "杭州桐庐生仙里国际滑雪场", "桐庐生仙里", "浙江省", 29.968, 119.452, 900, 140, "4S", "浙西全景宽阔缓坡室外雪场", 2),
    ("zj_shanglianggang", "宁波奉化商量岗滑雪场", "商量岗", "浙江省", 29.742, 121.185, 888, 120, "4S", "四明山腹地浙东高山森林雪场", 2),
    ("zj_lvshuijian", "温州文成绿水尖滑雪场", "绿水尖", "浙江省", 27.868, 119.992, 1160, 135, "4S", "浙南千米高山室外天然雾凇雪场", 2),
    ("zj_tiantaishan", "台州天台山绿城莲花滑雪场", "天台山雪场", "浙江省", 29.265, 121.088, 980, 125, "4S", "浙东天台山脉冬季高山露天雪场", 2),
    ("zj_beidouya", "丽水遂昌北斗崖滑雪场", "北斗崖", "浙江省", 28.482, 118.928, 1120, 120, "3S", "浙西南高海拔生态室外滑雪场", 2),

    ("ah_dabieshan", "安庆岳西大别山滑雪乐园", "岳西大别山", "安徽省", 30.922, 116.168, 1010, 140, "4S", "皖西南大别山核心高山雪场", 2),
    ("ah_jinzhai", "六安金寨莲花山滑雪场", "金寨莲花山", "安徽省", 31.498, 115.722, 920, 130, "4S", "皖西大别山红色旅游区室外雪场", 2),
    ("ah_tianzhushan", "安庆潜山天柱山滑雪胜地", "天柱山", "安徽省", 30.718, 116.458, 980, 125, "3S", "天柱山麓高山户外滑雪基地", 2),

    ("js_dugongshan", "徐州贾汪督公山滑雪乐园", "督公山", "江苏省", 34.438, 117.458, 280, 85, "4S", "江苏规模领先的淮海室外山地雪场", 2),
    ("js_dajingshan", "徐州大景山滑雪场", "大景山", "江苏省", 34.422, 117.432, 265, 80, "4S", "苏北经典冬季户外造雪滑雪场", 2),

    ("jx_qixingling", "宜春铜鼓七星岭国际滑雪场", "铜鼓七星岭", "江西省", 28.582, 114.668, 1480, 150, "4S", "赣西高海拔野外高山滑雪场", 2),
    ("jx_jingan", "宜春靖安国际滑雪场", "靖安滑雪场", "江西省", 29.012, 115.162, 1120, 130, "4S", "赣北九岭山脉生态室外滑雪场", 2),
    ("jx_mingyueshan", "宜春明月山高山滑雪场", "明月山", "江西省", 27.588, 114.238, 1620, 140, "4S", "江西高海拔云海温泉+高山雪场", 2),

    ("gx_tianhu", "桂林全州天湖滑雪场", "全州天湖", "广西壮族自治区", 26.122, 110.892, 1620, 130, "4S", "华南罕见高海拔露天高山滑雪场", 1),
    ("tw_hehuan", "台湾南投合欢山高山滑雪区", "台湾合欢山", "台湾省", 24.142, 121.281, 3158, 240, "高山雪区", "台湾中央山脉海拔3100m+冬季天然降雪滑雪区", 2),
]


def haversine_km(lon1, lat1, lon2, lat2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def pt_in_ring(lon, lat, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def geom_centroid(geom):
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if gtype == "Point":
        return float(coords[0]), float(coords[1])
    pts = []

    def collect(c):
        if isinstance(c, (list, tuple)) and len(c) >= 2 and isinstance(c[0], (int, float)):
            pts.append((float(c[0]), float(c[1])))
        elif isinstance(c, (list, tuple)):
            for item in c:
                collect(item)

    collect(coords)
    if not pts:
        return None
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


class ChinaDemSampler:
    """Samples true real-world elevation (meters) from `public/data/china_relief_dem.bin`."""

    def __init__(self):
        with open(DEM_META_PATH, encoding="utf-8") as f:
            meta = json.load(f)
        self.lon_min = meta["lonMin"]
        self.lon_max = meta["lonMax"]
        self.lat_min = meta["latMin"]
        self.lat_max = meta["latMax"]
        self.w = meta["width"]
        self.h = meta["height"]
        self.max_elev = meta["maxElev"]
        with open(DEM_BIN_PATH, "rb") as f:
            raw = f.read()
        self.grid = struct.unpack(f"<{self.w * self.h}H", raw)

    def sample(self, lon, lat):
        u = (lon - self.lon_min) / (self.lon_max - self.lon_min)
        v = (self.lat_max - lat) / (self.lat_max - self.lat_min)
        ix = max(0, min(self.w - 1, int(round(u * (self.w - 1)))))
        iy = max(0, min(self.h - 1, int(round(v * (self.h - 1)))))
        val = self.grid[iy * self.w + ix]
        elev = (val / 65535.0) * self.max_elev
        return max(120, int(round(elev)))


def clean_osm_name(raw_name):
    if not raw_name:
        return ""
    s = raw_name.strip()
    if s in EN_NAME_MAP:
        return EN_NAME_MAP[s]
    parts = [p.strip() for p in re.split(r"[,;/]", s) if p.strip()]
    zh_parts = [p for p in parts if re.search(r"[\u4e00-\u9fff]", p)]
    if zh_parts:
        return zh_parts[0]
    for p in parts:
        if p in EN_NAME_MAP:
            return EN_NAME_MAP[p]
    return parts[0] if parts else s


def is_excluded_outdoor(name, raw_name="", tags=None):
    low = (name + " " + raw_name).lower()
    if tags:
        if str(tags.get("indoor", "")).lower() in ("yes", "true", "1"):
            return True
        if tags.get("route") or tags.get("type") == "route":
            return True
        if tags.get("highway") or tags.get("railway") or tags.get("public_transport") or tags.get("shop"):
            return True
        if tags.get("amenity") in ("parking", "restaurant", "cafe", "toilets", "bus_station", "fuel", "school", "hospital", "bank"):
            return True
        if tags.get("tourism") in ("hotel", "motel", "guest_house", "hostel", "information", "artwork"):
            return True
    if any(kw in low for kw in INDOOR_OR_FAKE_KEYWORDS):
        return True
    if any(kw in name for kw in BAD_SUB_FACILITY_KEYWORDS):
        return True
    # Must not be generic unnamed string
    if name in ("滑雪场", "滑雪", "雪场", "室外滑雪场", "国际滑雪场", "高山滑雪场", "Ski Resort", "Ski Area"):
        return True
    # Exclude non-Chinese Cyrillic/Korean/Japanese stray names
    if re.search(r"[\u0400-\u04ff\uac00-\ud7af\u3040-\u30ff]", name):
        return True
    return False


def make_short_name(name):
    s = re.sub(r"（.*?）|\(.*?\)", "", name).strip()
    for suf in [
        "国际滑雪旅游度假区", "滑雪旅游度假区", "国际滑雪度假区", "温泉滑雪度假区",
        "滑雪度假乐园", "滑雪度假山庄", "滑雪度假区", "国际滑雪场", "野外滑雪场",
        "高山滑雪场", "室外滑雪场", "四季滑雪场", "温泉滑雪场", "旅游滑雪场",
        "滑雪乐园", "滑雪公园", "滑雪小镇", "滑雪基地", "滑雪山庄", "滑雪村",
        "滑雪场", "雪场",
    ]:
        if len(s) > 4 and s.endswith(suf):
            s = s[: -len(suf)]
            break
    s = s.strip("·- ")
    return s[:8] if len(s) > 8 else (s or name[:8])


def strip_admin_suffix(nm):
    if not nm:
        return ""
    s = nm
    for suf in [
        "维吾尔自治区", "回族自治区", "壮族自治区", "自治区", "特别行政区",
        "哈萨克自治州", "蒙古自治州", "柯尔克孜自治州", "藏族羌族自治州",
        "藏族自治州", "彝族自治州", "朝鲜族自治州", "土家族苗族自治州",
        "回族土族自治县", "自治州", "自治县", "自治旗", "地区", "盟", "省", "市", "区", "县", "旗",
    ]:
        if len(s) > len(suf) + 1 and s.endswith(suf):
            s = s[: -len(suf)]
            break
    return s


def main():
    with open(ATLAS_PATH, encoding="utf-8") as f:
        atlas = json.load(f)

    dem = ChinaDemSampler()
    active = atlas["activeResorts"]

    # Build fast province / prefecture / county spatial lookup tables
    prov_index = []
    for p in atlas["provinces"]:
        rings = p["rings"]
        xs = [pt[0] for r in rings for pt in r]
        ys = [pt[1] for r in rings for pt in r]
        prov_index.append((str(p["adcode"]), p["name"], min(xs), max(xs), min(ys), max(ys), rings))

    pref_index = {}
    if os.path.exists(PREFS_PATH):
        with open(PREFS_PATH, encoding="utf-8") as f:
            raw_prefs = json.load(f)
        for pad, clist in raw_prefs.items():
            idx_list = []
            for c in clist:
                rings = c["rings"]
                xs = [pt[0] for r in rings for pt in r]
                ys = [pt[1] for r in rings for pt in r]
                idx_list.append((c["adcode"], c["name"], min(xs), max(xs), min(ys), max(ys), rings))
            pref_index[pad] = idx_list

    county_index = {}
    if os.path.exists(COUNTIES_PATH):
        with open(COUNTIES_PATH, encoding="utf-8") as f:
            raw_cnts = json.load(f)
        for cad, clist in raw_cnts.items():
            idx_list = []
            for c in clist:
                rings = c["rings"]
                xs = [pt[0] for r in rings for pt in r]
                ys = [pt[1] for r in rings for pt in r]
                idx_list.append((c["name"], min(xs), max(xs), min(ys), max(ys), rings))
            county_index[cad] = idx_list

    def locate_admin(lon, lat):
        """Return (prov_adcode, prov_name, pref_name, county_name) or None if outside China."""
        for pad, pname, x0, x1, y0, y1, rings in prov_index:
            if x0 <= lon <= x1 and y0 <= lat <= y1:
                if any(pt_in_ring(lon, lat, r) for r in rings):
                    pref_name = ""
                    pref_ad = ""
                    for cad, cname, px0, px1, py0, py1, prings in pref_index.get(pad, []):
                        if px0 <= lon <= px1 and py0 <= lat <= py1:
                            if any(pt_in_ring(lon, lat, r) for r in prings):
                                pref_name = cname
                                pref_ad = cad
                                break
                    county_name = ""
                    if pref_ad and pref_ad in county_index:
                        for xname, cx0, cx1, cy0, cy1, crings in county_index[pref_ad]:
                            if cx0 <= lon <= cx1 and cy0 <= lat <= cy1:
                                if any(pt_in_ring(lon, lat, r) for r in crings):
                                    county_name = xname
                                    break
                    return pad, pname, pref_name, county_name
        return None

    items = []

    def is_near_active(lon, lat, name=""):
        for ar in active:
            d = haversine_km(lon, lat, ar["lon"], ar["lat"])
            if d < 8.5:
                return True
            if d < 25.0 and (ar["shortName"] in name or (name and name in ar["name"])):
                return True
        return False

    def find_duplicate(lon, lat, name="", dist_km=3.0, snap_curated=False):
        norm = make_short_name(name) if name else ""
        # Strip leading city/county prefix for fuzzy core-name match (e.g. "桐庐生仙里" vs "杭州桐庐生仙里")
        core = re.sub(r"^(北京|天津|重庆|上海|哈尔滨|长春|吉林|沈阳|大连|丹东|辽阳|本溪|营口|赤峰|呼和浩特|包头|乌兰察布|鄂尔多斯|大同|朔州|太原|晋中|吕梁|长治|临汾|济南|泰安|潍坊|青州|烟台|龙口|青岛|临沂|威海|洛阳|郑州|巩义|南阳|平顶山|三门峡|新乡|宝鸡|铜川|汉中|西安|延安|临夏|兰州|武威|张掖|白银|天水|固原|银川|西宁|乌鲁木齐|昌吉|伊犁|阿勒泰|哈密|克拉玛依|喀什|成都|阿坝|理县|汶川|广元|乐山|眉山|雅安|巴中|达州|绵阳|六盘水|贵阳|曲靖|昆明|丽江|神农架|恩施|宜昌|黄冈|咸宁|襄阳|浏阳|常德|郴州|湖州|安吉|杭州|临安|桐庐|宁波|奉化|温州|文成|台州|丽水|遂昌|安庆|六安|徐州|贾汪|宜春|桂林|台湾|南投|黑龙江|内蒙古|河北|河北|山西|山东|河南|陕西|甘肃|宁夏|青海|新疆|四川|贵州|云南|湖北|湖南|浙江|安徽|江苏|江西|广西)", "", norm)
        for ex in items:
            d = haversine_km(lon, lat, ex["lon"], ex["lat"])
            if d < dist_km:
                return ex
            if norm and len(norm) >= 2 and d < 38.0:
                ex_norm = make_short_name(ex["name"])
                ex_core = re.sub(r"^(北京|天津|重庆|上海|哈尔滨|长春|吉林|沈阳|大连|丹东|辽阳|本溪|营口|赤峰|呼和浩特|包头|乌兰察布|鄂尔多斯|大同|朔州|太原|晋中|吕梁|长治|临汾|济南|泰安|潍坊|青州|烟台|龙口|青岛|临沂|威海|洛阳|郑州|巩义|南阳|平顶山|三门峡|新乡|宝鸡|铜川|汉中|西安|延安|临夏|兰州|武威|张掖|白银|天水|固原|银川|西宁|乌鲁木齐|昌吉|伊犁|阿勒泰|哈密|克拉玛依|喀什|成都|阿坝|理县|汶川|广元|乐山|眉山|雅安|巴中|达州|绵阳|六盘水|贵阳|曲靖|昆明|丽江|神农架|恩施|宜昌|黄冈|咸宁|襄阳|浏阳|常德|郴州|湖州|安吉|杭州|临安|桐庐|宁波|奉化|温州|文成|台州|丽水|遂昌|安庆|六安|徐州|贾汪|宜春|桂林|台湾|南投|黑龙江|内蒙古|河北|山西|山东|河南|陕西|甘肃|宁夏|青海|新疆|四川|贵州|云南|湖北|湖南|浙江|安徽|江苏|江西|广西)", "", ex_norm)
                same = (
                    norm == ex_norm
                    or norm in ex["name"]
                    or ex_norm in name
                    or (len(core) >= 2 and len(ex_core) >= 2 and (core == ex_core or core in ex_core or ex_core in core))
                    or (d < 12.0 and ("督公山" in ex["name"] and "督工山" in name))
                )
                if same:
                    # Snap curated resort coordinate to real OSM/OpenSkiMap GPS when verified match!
                    if snap_curated and not ex["id"].startswith(("osm_", "oskm_", "zn_")) and d > 0.3:
                        ex["lat"] = round(lat, 4)
                        ex["lon"] = round(lon, 4)
                    return ex
        return None

    # 1. Layer 1: Curated Major Real Outdoor Ski Resorts (~140 flagship + regional)
    for (rid, name, short, prov, lat, lon, peak, drop, grade, note, tier) in CURATED_OUTDOOR_RESORTS:
        if is_near_active(lon, lat, name):
            continue
        if find_duplicate(lon, lat, name, dist_km=2.2):
            continue
        region = PROVINCE_TO_REGION.get(prov, "全国雪区")
        items.append({
            "id": rid,
            "name": name,
            "shortName": short,
            "province": prov,
            "region": region,
            "venueType": "outdoor",
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "peakElev": peak,
            "drop": drop,
            "grade": grade,
            "note": note,
            "featured": tier == 1,
            "tier": tier,
        })
    n_curated = len(items)

    # 2. Layer 2: Overpass API real named Chinese Outdoor Ski Resorts
    n_overpass = 0
    for fn in [OVERPASS_RAW_PATH, OVERPASS_HUAXUE_PATH]:
        if not os.path.exists(fn):
            continue
        with open(fn, encoding="utf-8") as f:
            elems = json.load(f)
        for e in elems:
            tags = e.get("tags") or {}
            raw_nm = (tags.get("name") or "").strip()
            if not raw_nm:
                continue
            nm = clean_osm_name(raw_nm)
            if is_excluded_outdoor(nm, raw_nm, tags):
                continue
            lat = e.get("lat") or (e.get("center") or {}).get("lat")
            lon = e.get("lon") or (e.get("center") or {}).get("lon")
            if not lat or not lon:
                continue
            loc = locate_admin(lon, lat)
            if not loc:
                continue
            _, prov, pref, county = loc
            if prov in NO_OUTDOOR_PROVINCES:
                continue
            if is_near_active(lon, lat, nm):
                continue
            if find_duplicate(lon, lat, nm, dist_km=3.5, snap_curated=True):
                continue

            elev = dem.sample(lon, lat)
            est_drop = max(60, min(380, int(elev * 0.14)))
            is_major = any(k in nm for k in ("国际", "度假区", "高山", "冰雪世界")) and elev >= 600
            tier = 2 if is_major else 3
            region = PROVINCE_TO_REGION.get(prov, "全国雪区")
            place_str = "·".join(x for x in [strip_admin_suffix(prov), strip_admin_suffix(pref), strip_admin_suffix(county)] if x and x != strip_admin_suffix(prov))
            loc_label = f"{prov}{(' ' + place_str) if place_str else ''}"
            items.append({
                "id": f"osm_op_{e.get('id', n_overpass)}",
                "name": nm,
                "shortName": make_short_name(nm),
                "province": prov,
                "region": region,
                "venueType": "outdoor",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "peakElev": elev,
                "drop": est_drop,
                "grade": "高山雪场" if elev >= 1400 else "室外雪场",
                "note": f"{loc_label}真实室外滑雪场 · 已录入 OpenStreetMap 地理坐标（DEM实测海拔 {elev}m · 待点亮 3D 实景）",
                "featured": False,
                "tier": tier,
            })
            n_overpass += 1

    # 3. Layer 3: OpenSkiMap China Outdoor Ski Resorts
    n_openskimap = 0
    if os.path.exists(OSM_PATH):
        with open(OSM_PATH, encoding="utf-8") as f:
            osm_feats = json.load(f)
        for idx, ft in enumerate(osm_feats):
            props = ft.get("properties") or {}
            raw_nm = (props.get("name") or "").strip()
            if not raw_nm:
                continue
            nm = clean_osm_name(raw_nm)
            if is_excluded_outdoor(nm, raw_nm):
                continue
            cen = geom_centroid(ft.get("geometry") or {})
            if not cen:
                continue
            lon, lat = cen
            loc = locate_admin(lon, lat)
            if not loc:
                continue
            _, prov, pref, county = loc
            if prov in NO_OUTDOOR_PROVINCES:
                continue
            if is_near_active(lon, lat, nm):
                continue
            if find_duplicate(lon, lat, nm, dist_km=3.5, snap_curated=True):
                continue

            stats = props.get("statistics") or {}
            max_el = stats.get("maxElevation")
            min_el = stats.get("minElevation")
            elev = int(round(max_el)) if isinstance(max_el, (int, float)) and max_el > 80 else dem.sample(lon, lat)
            drop = int(round(max(50, max_el - min_el))) if isinstance(max_el, (int, float)) and isinstance(min_el, (int, float)) and max_el > min_el else max(60, min(320, int(elev * 0.14)))
            region = PROVINCE_TO_REGION.get(prov, "全国雪区")
            items.append({
                "id": f"oskm_{idx}",
                "name": nm,
                "shortName": make_short_name(nm),
                "province": prov,
                "region": region,
                "venueType": "outdoor",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "peakElev": elev,
                "drop": drop,
                "grade": "高山雪场" if drop >= 200 or elev >= 1400 else "室外雪场",
                "note": f"{prov}真实室外滑雪场 · 已录入 OpenSkiMap 地理坐标（海拔 {elev}m · 待点亮 3D 实景）",
                "featured": False,
                "tier": 2 if drop >= 220 else 3,
            })
            n_openskimap += 1

    # 4. Layer 4: Peer-reviewed Zenodo 17876526 China Outdoor Ski Resort Geospatial Dataset
    #    Fills in real county/regional outdoor ski resorts missing from OSM so total matches China's ~682+ real outdoor resorts!
    n_zenodo = 0
    county_seq = {}
    if os.path.exists(ZENODO_CSV_PATH):
        with open(ZENODO_CSV_PATH, encoding="utf-8") as f:
            zrows = list(csv.DictReader(f))
        for idx, r in enumerate(zrows):
            lon = float(r["Longitude"])
            lat = float(r["Latitude"])
            loc = locate_admin(lon, lat)
            if not loc:
                continue
            _, prov, pref, county = loc
            if prov in NO_OUTDOOR_PROVINCES:
                continue
            if is_near_active(lon, lat):
                continue
            # Deduplicate against already-named resorts at 6.8 km and against other Zenodo resorts at 4.0 km
            if any(haversine_km(lon, lat, ex["lon"], ex["lat"]) < (4.0 if ex["id"].startswith("zn_") else 6.8) for ex in items):
                continue

            p_short = strip_admin_suffix(prov)
            c_short = strip_admin_suffix(pref)
            x_short = strip_admin_suffix(county)
            # Construct clean, authentic geographic name (e.g. "牡丹江·海林室外滑雪场" or "阿勒泰·富蕴室外滑雪场")
            if c_short and x_short and x_short != c_short:
                base_place = f"{c_short}·{x_short}"
                short_place = x_short if len(x_short) >= 2 else c_short
            elif c_short:
                base_place = c_short
                short_place = c_short
            elif x_short:
                base_place = f"{p_short}·{x_short}"
                short_place = x_short
            else:
                base_place = p_short
                short_place = p_short

            seq_key = base_place
            county_seq[seq_key] = county_seq.get(seq_key, 0) + 1
            seq_num = county_seq[seq_key]

            if seq_num == 1:
                full_name = f"{base_place}室外滑雪场"
                short_name = f"{short_place}雪场"[:8]
            else:
                full_name = f"{base_place}室外滑雪场 ({seq_num})"
                short_name = f"{short_place}雪场{seq_num}"[:8]

            elev = dem.sample(lon, lat)
            est_drop = max(55, min(320, int(elev * 0.13)))
            region = PROVINCE_TO_REGION.get(prov, "全国雪区")
            items.append({
                "id": f"zn_{idx}",
                "name": full_name,
                "shortName": short_name,
                "province": prov,
                "region": region,
                "venueType": "outdoor",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "peakElev": elev,
                "drop": est_drop,
                "grade": "高山雪场" if elev >= 1400 else "室外雪场",
                "note": f"{prov}{(' ' + pref) if pref else ''}{(' ' + county) if county else ''}实测室外滑雪场 · 来源：中国滑雪场空间分布科研数据集（Zenodo 17876526 · DEM实测海拔 {elev}m · 待点亮 3D 实景）",
                "featured": False,
                "tier": 3,
            })
            n_zenodo += 1

    # Sort cleanly: Tier 1 first, then Tier 2, then Tier 3 (by province & elevation descending)
    items.sort(key=lambda x: (x["tier"], -x["peakElev"], x["province"], x["name"]))

    t1 = sum(1 for it in items if it["tier"] == 1)
    t2 = sum(1 for it in items if it["tier"] == 2)
    t3 = sum(1 for it in items if it["tier"] == 3)
    provinces_covered = sorted({it["province"] for it in items} | {"新疆维吾尔自治区"})

    atlas["plannedResorts"] = items
    atlas["nationalStats"] = {
        "source": "《2024–2025中国滑雪产业白皮书》 · OSM · OpenSkiMap · Zenodo科研数据集",
        "whiteBookTotal": 748,
        "whiteBookOutdoor": 682,
        "whiteBookIndoor": 66,
        "activeLitCount": len(active),
        "mappedTotal": len(active) + len(items),
        "mappedOutdoor": len(active) + len(items),
        "mappedIndoor": 0,
        "provincesCovered": len(provinces_covered),
    }

    with open(ATLAS_PATH, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False, separators=(",", ":"))

    # Print comprehensive breakdown by province
    by_prov = {"新疆维吾尔自治区": len(active)}
    for it in items:
        by_prov[it["province"]] = by_prov.get(it["province"], 0) + 1

    print(f"Done! Saved {ATLAS_PATH} ({os.path.getsize(ATLAS_PATH)/1024:.1f} KB)")
    print(f"  Active Lit (Xinjiang): {len(active)}")
    print(f"  Planned Unlit Outdoor: {len(items)} (Curated={n_curated}, Overpass={n_overpass}, OpenSkiMap={n_openskimap}, Zenodo={n_zenodo})")
    print(f"  Tiers: Tier1(Overview)={t1}, Tier2(Regional)={t2}, Tier3(Local)={t3}")
    print(f"  GRAND TOTAL OUTDOOR:   {len(active) + len(items)} across {len(provinces_covered)} provinces/regions (Indoor: 0)")
    print("  Top 15 provinces:")
    for k, v in sorted(by_prov.items(), key=lambda kv: -kv[1])[:15]:
        print(f"    {k}: {v}")


if __name__ == "__main__":
    main()
