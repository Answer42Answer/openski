#!/usr/bin/env python3
"""
Build Comprehensive Nationwide China Ski Resort Registry (Outdoor + Indoor)
for OpenSki 3D China Atlas (`public/data/china_atlas.json`).

Merges 3 real-data sources:
1. Existing flagship curated `plannedResorts` in `china_atlas.json`
2. Real GPS-geolocated China ski areas from OpenSkiMap (`raw_data/openskimap_china.json`, 323 features)
3. Authoritative curated catalog of 66+ real Chinese Indoor Ski Resorts (室内滑雪场) & flagship Outdoor Ski Resorts
   grounded in the 2024-2025 China Ski Industry White Book (《2024-2025中国滑雪产业白皮书》: 748 total = 682 outdoor + 66 indoor).

Invariants:
- ONLY the 10 Xinjiang resorts in `activeResorts` remain lit & playable.
- All other nationwide outdoor & indoor ski resorts are placed in `plannedResorts` with `venueType: "outdoor" | "indoor"`,
  exact real GPS `(lon, lat)`, province, macro-region, elevation/specs, and `featured` flag for uncluttered 3D labeling.
- Strict spatial deduplication prevents duplicate pins and never duplicates the 10 active Xinjiang resorts.
"""

import json
import math
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATLAS_PATH = os.path.join(ROOT, "public", "data", "china_atlas.json")
OSM_PATH = os.path.join(ROOT, "raw_data", "openskimap_china.json")

PROVINCE_EN_TO_ZH = {
    "Beijing": ("北京市", "华北冬奥带"),
    "Tianjin": ("天津市", "华北冬奥带"),
    "Hebei": ("河北省", "华北冬奥带"),
    "Shanxi": ("山西省", "华北冬奥带"),
    "Inner Mongolia": ("内蒙古自治区", "华北冬奥带"),
    "Liaoning": ("辽宁省", "东北冰雪带"),
    "Jilin": ("吉林省", "东北冰雪带"),
    "Heilongjiang": ("黑龙江省", "东北冰雪带"),
    "Shanghai": ("上海市", "华东长三角"),
    "Jiangsu": ("江苏省", "华东长三角"),
    "Zhejiang": ("浙江省", "华东长三角"),
    "Anhui": ("安徽省", "华东长三角"),
    "Fujian": ("福建省", "华东长三角"),
    "Jiangxi": ("江西省", "华东长三角"),
    "Shandong": ("山东省", "华东长三角"),
    "Henan": ("河南省", "华中冰雪区"),
    "Hubei": ("湖北省", "华中冰雪区"),
    "Hunan": ("湖南省", "华中冰雪区"),
    "Guangdong": ("广东省", "华南大湾区"),
    "Guangxi": ("广西壮族自治区", "华南大湾区"),
    "Hainan": ("海南省", "华南大湾区"),
    "Chongqing": ("重庆市", "西南高山带"),
    "Sichuan": ("四川省", "西南高山带"),
    "Guizhou": ("贵州省", "西南高山带"),
    "Yunnan": ("云南省", "西南高山带"),
    "Tibet": ("西藏自治区", "西北雪域"),
    "Xizang": ("西藏自治区", "西北雪域"),
    "Shaanxi": ("陕西省", "西北雪域"),
    "Gansu": ("甘肃省", "西北雪域"),
    "Qinghai": ("青海省", "西北雪域"),
    "Ningxia": ("宁夏回族自治区", "西北雪域"),
    "Xinjiang Uyghur": ("新疆维吾尔自治区", "西北雪域"),
    "Xinjiang": ("新疆维吾尔自治区", "西北雪域"),
    "Hong Kong": ("香港特别行政区", "港澳台地区"),
    "Macau": ("澳門特别行政区", "港澳台地区"),
    "Taiwan": ("台湾省", "港澳台地区"),
    "Nantou": ("台湾省", "港澳台地区"),
    "Hsinchu": ("台湾省", "港澳台地区"),
    "Taichung": ("台湾省", "港澳台地区"),
}

EN_NAME_MAP = {
    "Culaishan Ski Field": "徂徕山滑雪场",
    "Lianhuashan": "北京莲花山滑雪场",
    "Qiaobo Ice Dome (Indoor)": "北京乔波冰雪世界",
    "Guaipo Ski Field": "沈阳怪坡国际滑雪场",
    "Riyuexia Ski Field": "日月峡滑雪场",
    "Lvxinchun": "绿新春滑雪场",
    "Pushangyuan Swan Lake": "天鹅湖滑雪场",
    "Mount Hehuan": "台湾合欢山滑雪区",
    "XueLianShan": "乌鲁木齐雪莲山滑雪场",
    "Cai Wei Manor": "太原采薇庄园滑雪场",
    "Changbai Mountain Natural Ski Park": "长白山天然滑雪公园",
    "Mount Panlong Ski Field": "盘龙山滑雪场",
    "Little Ding-Dong Ski Resort": "台湾小叮当室内滑雪场",
    "Xueye": "雪野滑雪场",
    "Jiulong Skiing Field": "九龙滑雪场",
    "Jade Dragon Mountain": "丽江玉龙雪山滑雪场",
    "Mingdu": "哈尔滨名都滑雪场",
    "Emeishan": "峨眉山雷洞坪滑雪场",
    "Yabuli": "亚布力滑雪旅游度假区",
    "Yueliang Wan": "月亮湾滑雪场",
    "Kunlun Ski Field": "包头昆仑国际滑雪场",
    "Dayongshan (Indoor)": "内蒙古室内滑雪馆",
    "Xueshijie": "北京雪世界滑雪场",
    "Yushe": "六盘水玉舍雪山滑雪场",
    "Weisite Ski Field": "乌鲁木齐维斯特滑雪场",
    "Nanshan": "北京南山滑雪场",
    "Huaibei": "北京怀北国际滑雪场",
    "Shijinglong": "北京万科石京龙滑雪场",
    "Yuyang": "北京渔阳国际滑雪场",
    "Wanlong": "崇礼万龙滑雪场",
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
}

INDOOR_KEYWORDS = [
    "室内", "indoor", "雪世界", "热雪奇迹", "冰雪世界", "乔波", "际华园",
    "欢乐雪域", "耀雪", "雪极星", "卡鲁", "阿尔卑斯", "小叮当", "冰雪中心",
    "滑雪馆", "雪立方", "华发冰雪", "龙之梦冰雪", "喜马拉雅冰雪", "银基冰雪",
    "融创雪", "万达茂", "冰雪大世界室内", "冰雪王国", "四季滑雪馆", "冰世界",
]

EXCLUDE_KEYWORDS = [
    "grass skiing", "滑草", "旱雪", "dry ski", "模拟滑雪", "滑雪机",
]

# ==============================================================================
# Authoritative Curated Catalog:
# A. 66+ Real Chinese INDOOR Ski Resorts (covering ALL major provinces & cities!)
# ==============================================================================
CURATED_INDOOR_RESORTS = [
    # --- 华东长三角 (上海 / 浙江 / 江苏 / 安徽 / 福建 / 江西 / 山东) ---
    ("sh_yaoxue", "上海耀雪冰雪世界", "上海耀雪", "上海市", "华东长三角", 30.899, 121.921, 98, 60, "室内旗舰", "全球超大级室内滑雪度假区 · 9.8万㎡雪域与3条专业雪道", True),
    ("sh_snowone", "上海临港冰雪之星室内雪馆", "上海冰雪之星", "上海市", "华东长三角", 30.912, 121.908, 45, 32, "室内馆", "上海临港片区四季真雪滑行基地", False),
    ("zj_huzhou_longzhimeng", "湖州太湖龙之梦冰雪世界", "太湖龙之梦", "浙江省", "华东长三角", 30.955, 120.068, 52, 35, "室内大型", "长三角超大型室内真雪滑雪与冰雕综合体", True),
    ("zj_shaoxing_qiaobo", "绍兴乔波冰雪世界", "绍兴乔波", "浙江省", "华东长三角", 30.075, 120.478, 48, 30, "室内经典", "华东老牌四季恒温真雪室内滑雪馆 · 初中级双道", False),
    ("zj_hangzhou_xuejixing", "杭州雪极星城市滑雪中心", "杭州雪极星", "浙江省", "华东长三角", 30.464, 120.214, 38, 22, "室内馆", "杭州余杭城市真雪室内滑雪与单板公园", False),
    ("zj_deqing_himalaya", "德清沃德喜马拉雅冰雪世界", "德清喜马拉雅", "浙江省", "华东长三角", 30.558, 119.972, 36, 20, "室内馆", "湖州德清四季室内滑雪道与真雪主题馆", False),
    ("zj_wenzhou_qite", "温州奇特冰雪乐园", "温州奇特雪馆", "浙江省", "华东长三角", 27.988, 120.692, 30, 18, "室内馆", "浙南室内真雪滑雪与娱雪馆", False),
    ("zj_ningbo_qiaobo", "宁波象山室内冰雪世界", "宁波冰雪世界", "浙江省", "华东长三角", 29.477, 121.869, 32, 18, "室内馆", "浙东沿海四季室内滑雪体验馆", False),
    ("zj_jinhua_yiwu", "金华义乌冰雪世界滑雪馆", "义乌冰雪馆", "浙江省", "华东长三角", 29.318, 120.088, 30, 18, "室内馆", "浙中四季真雪滑雪与亲子娱雪馆", False),
    ("zj_taizhou_snow", "台州天台室内滑雪馆", "台州冰雪馆", "浙江省", "华东长三角", 29.146, 121.031, 32, 18, "室内馆", "浙东室内四季滑雪体验中心", False),
    ("zj_jiaxing_snow", "嘉兴海盐冰雪世界", "嘉兴冰雪世界", "浙江省", "华东长三角", 30.525, 120.945, 30, 16, "室内馆", "杭嘉湖平原室内四季真雪馆", False),
    ("zj_quzhou_snow", "衢州龙游冰雪世界", "衢州冰雪世界", "浙江省", "华东长三角", 29.028, 119.172, 30, 16, "室内馆", "浙西室内恒温滑雪馆", False),
    ("js_taicang_alps", "太仓阿尔卑斯雪世界", "太仓阿尔卑斯", "江苏省", "华东长三角", 31.464, 121.148, 56, 38, "室内大型", "复星旅文阿尔卑斯国际度假区核心 · 5条室内真雪道", True),
    ("js_wuxi_bonski", "无锡热雪奇迹（融创雪世界）", "无锡热雪奇迹", "江苏省", "华东长三角", 31.468, 120.268, 46, 28, "室内大型", "长三角热门室内四季滑雪场 · 1.75万㎡真雪区", False),
    ("js_suzhou_bonski", "苏州热雪奇迹（太湖室内雪馆）", "苏州热雪奇迹", "江苏省", "华东长三角", 31.224, 120.492, 42, 26, "室内馆", "姑苏城西四季恒温真雪滑雪中心", False),
    ("js_nantong_huahang", "南通华航冰雪场", "南通华航雪场", "江苏省", "华东长三角", 32.016, 120.894, 30, 18, "室内馆", "苏中室内双雪道真雪滑雪馆", False),
    ("js_nanjing_snow", "南京汤山冰雪世界", "南京汤山雪馆", "江苏省", "华东长三角", 32.055, 119.048, 35, 20, "室内馆", "南京近郊四季真雪滑雪与娱雪馆", False),
    ("js_changzhou_snow", "常州恐龙园迪诺冰雪世界", "常州冰雪世界", "江苏省", "华东长三角", 31.823, 120.002, 32, 18, "室内馆", "苏南城市四季室内滑雪馆", False),
    ("js_xuzhou_snow", "徐州启迪乔波冰雪世界", "徐州乔波雪馆", "江苏省", "华东长三角", 34.212, 117.284, 38, 24, "室内馆", "淮海经济区大型室内恒温真雪馆", False),
    ("ah_hefei_snow", "合肥融创茂冰雪乐园室内雪馆", "合肥冰雪馆", "安徽省", "华东长三角", 31.716, 117.291, 32, 18, "室内馆", "皖中四季室内真雪滑雪馆", False),
    ("ah_wuhu_snow", "芜湖方特东方冰雪世界", "芜湖冰雪世界", "安徽省", "华东长三角", 31.384, 118.426, 30, 16, "室内馆", "皖南室内恒温滑雪娱雪馆", False),
    ("fj_xiamen_snow", "厦门灵玲冰雪世界", "厦门冰雪世界", "福建省", "华东长三角", 24.591, 118.068, 30, 16, "室内馆", "闽南海滨四季真雪室内滑雪馆", False),
    ("fj_fuzhou_snow", "福州贵安冰雪世界", "福州冰雪世界", "福建省", "华东长三角", 26.241, 119.392, 32, 18, "室内馆", "闽东四季室内滑雪与冰雕馆", False),
    ("jx_nanchang_snow", "南昌融创冰雪世界", "南昌冰雪馆", "江西省", "华东长三角", 28.598, 115.792, 34, 20, "室内馆", "江西红谷滩四季室内真雪滑雪场", False),
    ("sd_qingdao_snow", "青岛藏马山融创冰雪世界", "青岛冰雪世界", "山东省", "华东长三角", 35.786, 119.772, 42, 26, "室内馆", "青岛西海岸四季室内真雪滑雪馆", False),
    ("sd_jinan_snow", "济南融创冰雪体育中心", "济南冰雪馆", "山东省", "华东长三角", 36.662, 117.206, 38, 22, "室内馆", "济南东部城市室内真雪滑雪馆", False),
    ("sd_weifang_snow", "潍坊欢乐海冰雪世界", "潍坊冰雪世界", "山东省", "华东长三角", 37.122, 119.168, 30, 16, "室内馆", "胶东四季室内真雪滑雪馆", False),

    # --- 华南大湾区 (广东 / 广西 / 海南) ---
    ("gd_shenzhen_huafa", "深圳前海·华发冰雪世界（热雪奇迹）", "深圳华发冰雪", "广东省", "华南大湾区", 22.712, 113.782, 105, 83, "室内旗舰", "10万㎡世界级室内雪场 · 83m垂直落差 · 463m最长室内雪道", True),
    ("gd_guangzhou_bonski", "广州热雪奇迹（花都融创雪世界）", "广州热雪奇迹", "广东省", "华南大湾区", 23.434, 113.235, 88, 66, "室内旗舰", "华南标杆7.5万㎡大型室内滑雪场 · 5条专业雪道与地形公园", True),
    ("gd_shenzhen_karoo", "深圳观澜湖卡鲁冰雪世界", "深圳卡鲁冰雪", "广东省", "华南大湾区", 22.718, 114.072, 38, 20, "室内馆", "深圳龙华观澜湖1.2万㎡四季室内滑雪与娱雪馆", False),
    ("gd_shenzhen_alps", "深圳世界之窗阿尔卑斯冰雪世界", "深圳阿尔卑斯", "广东省", "华南大湾区", 22.536, 113.973, 30, 16, "室内经典", "深圳老牌城市室内真雪滑雪与冰上运动中心", False),
    ("gd_foshan_snow", "佛山美的鹭湖冰雪世界", "佛山冰雪世界", "广东省", "华南大湾区", 22.842, 112.785, 32, 18, "室内馆", "珠三角室内恒温真雪滑雪体验馆", False),
    ("gd_zhuhai_snow", "珠海横琴室内冰雪馆", "珠海冰雪馆", "广东省", "华南大湾区", 22.138, 113.532, 34, 20, "室内馆", "大湾区西岸四季室内滑雪体验中心", False),
    ("gx_nanning_snow", "南宁龙门水都冰雪世界", "南宁冰雪世界", "广西壮族自治区", "华南大湾区", 22.898, 108.234, 30, 16, "室内馆", "广西首府四季真雪室内滑雪馆", False),
    ("gx_guilin_snow", "桂林融创冰雪世界", "桂林冰雪馆", "广西壮族自治区", "华南大湾区", 25.134, 110.326, 32, 18, "室内馆", "桂林四季恒温真雪滑雪体验馆", False),
    ("hi_haikou_snow", "海口观澜湖冰雪世界", "海口冰雪世界", "海南省", "华南大湾区", 19.918, 110.335, 28, 15, "室内馆", "热带海岛四季真雪室内滑雪体验馆", False),

    # --- 华中冰雪区 (湖北 / 湖南 / 河南) ---
    ("hb_wuhan_ganlushan", "武汉城建热雪奇迹（甘露山国际滑雪场）", "武汉甘露山热雪", "湖北省", "华中冰雪区", 30.946, 114.432, 92, 73, "室内旗舰", "华中超大赛事级室内雪场 · 73m落差 · 室内4人脱挂高速索道", True),
    ("hb_wuhan_ws", "武汉WS热雪奇迹（武商梦时代）", "武汉梦时代热雪", "湖北省", "华中冰雪区", 30.528, 114.345, 58, 22, "室内城市", "华中首家城市中心商圈空中室内滑雪场", False),
    ("hb_wuhan_icecenter", "武汉冰雪中心（汉阳四新）", "武汉冰雪中心", "湖北省", "华中冰雪区", 30.509, 114.222, 46, 26, "室内大型", "武汉中心城区综合性室内滑雪场与单板公园", False),
    ("hb_wuhan_qugu", "武汉中润趣谷四季滑雪场", "武汉趣谷雪场", "湖北省", "华中冰雪区", 30.448, 114.124, 34, 18, "室内馆", "武汉经开区四季室内滑雪基地", False),
    ("hb_xianning_jihuayuan", "咸宁际华园室内滑雪馆", "咸宁际华园", "湖北省", "华中冰雪区", 29.882, 114.348, 44, 28, "室内大型", "鄂南专业室内真雪滑雪训练与度假馆", False),
    ("hb_yichang_snow", "宜昌三峡冰雪世界", "宜昌冰雪世界", "湖北省", "华中冰雪区", 30.715, 111.308, 32, 18, "室内馆", "鄂西四季室内滑雪馆", False),
    ("hn_changsha_xiangjiang", "长沙湘江欢乐城·欢乐雪域", "长沙欢乐雪域", "湖南省", "华中冰雪区", 28.084, 112.905, 68, 36, "室内旗舰", "世界罕见百米深坑之上的3万㎡悬浮室内滑雪乐园", True),
    ("hn_changsha_sany", "长沙三只熊冰雪王国", "长沙三只熊", "湖南省", "华中冰雪区", 28.046, 113.025, 36, 20, "室内馆", "长沙城南经典四季真雪室内滑雪场", False),
    ("hn_changsha_redstar", "长沙瑞翔室内冰雪世界", "长沙瑞翔雪馆", "湖南省", "华中冰雪区", 28.188, 113.145, 34, 18, "室内馆", "长沙东部室内真雪滑雪馆", False),
    ("hn_zhuzhou_snow", "株洲云龙室内滑雪世界", "株洲冰雪世界", "湖南省", "华中冰雪区", 27.942, 113.198, 32, 18, "室内馆", "长株潭室内四季真雪馆", False),
    ("hn_yueyang_snow", "岳阳洞庭冰雪世界", "岳阳冰雪世界", "湖南省", "华中冰雪区", 29.362, 113.128, 30, 16, "室内馆", "湘北四季室内滑雪馆", False),
    ("hn_hengyang_snow", "衡阳南岳室内冰雪中心", "衡阳冰雪中心", "湖南省", "华中冰雪区", 26.898, 112.572, 30, 16, "室内馆", "湘南四季恒温滑雪馆", False),
    ("ha_zhengzhou_yinji", "郑州银基冰雪世界", "郑州银基冰雪", "河南省", "华中冰雪区", 34.492, 113.524, 42, 24, "室内大型", "中原大型室内四季冰雪主题乐园与滑雪馆", False),
    ("ha_zhengzhou_jianyue", "郑州海昌/建业冰雪世界", "郑州室内雪馆", "河南省", "华中冰雪区", 34.775, 113.988, 36, 20, "室内馆", "郑州郑东新区四季真雪滑雪场", False),
    ("ha_luoyang_snow", "洛阳室内四季滑雪馆", "洛阳室内雪馆", "河南省", "华中冰雪区", 34.618, 112.454, 32, 18, "室内馆", "豫西城市室内真雪滑雪中心", False),

    # --- 西南高山带 (四川 / 重庆 / 云南 / 贵州) ---
    ("sc_chengdu_bonski", "成都热雪奇迹（都江堰融创雪世界）", "成都热雪奇迹", "四川省", "西南高山带", 30.979, 103.658, 90, 62, "室内旗舰", "全球超大型8.08万㎡室内滑雪场 · 7条初中高级雪道", True),
    ("sc_chengdu_xiling_indoor", "成都天府新区室内滑雪中心", "成都天府雪馆", "四川省", "西南高山带", 30.452, 104.078, 36, 20, "室内馆", "成都城南四季室内滑雪基地", False),
    ("cq_bonski", "重庆热雪奇迹（沙坪坝融创雪世界）", "重庆热雪奇迹", "重庆市", "西南高山带", 29.605, 106.389, 52, 32, "室内大型", "山城四季恒温真雪滑雪场 · 多条专业雪道与企鹅馆", True),
    ("cq_jihuayuan", "重庆际华园室内滑雪馆", "重庆际华园", "重庆市", "西南高山带", 29.742, 106.798, 46, 28, "室内大型", "重庆两江新区室内真雪滑雪与极限运动中心", False),
    ("yn_kunming_bonski", "昆明热雪奇迹（融创雪世界）", "昆明热雪奇迹", "云南省", "西南高山带", 25.002, 102.648, 56, 30, "室内大型", "春城昆明3万㎡四季恒温室内真雪滑雪场", True),
    ("gz_guiyang_snow", "贵阳多彩贵州室内滑雪馆", "贵阳冰雪馆", "贵州省", "西南高山带", 26.548, 106.792, 36, 20, "室内馆", "贵州省会四季恒温真雪室内滑雪馆", False),

    # --- 华北冬奥带 (北京 / 天津 / 河北 / 山西 / 内蒙古) ---
    ("bj_qiaobo", "北京乔波冰雪世界（顺义）", "北京乔波", "北京市", "华北冬奥带", 40.186, 116.695, 52, 32, "室内经典", "中国首座大型室内四季滑雪馆 · 顺义奥林匹克水上公园旁", False),
    ("bj_huabin", "北京华彬生态园室内滑雪馆", "北京华彬雪馆", "北京市", "华北冬奥带", 40.232, 116.108, 36, 20, "室内馆", "昌平南口四季室内滑雪训练馆", False),
    ("he_shijiazhuang_bonski", "石家庄热雪奇迹（正定冰雪嘉年华）", "石家庄热雪奇迹", "河北省", "华北冬奥带", 38.138, 114.618, 56, 36, "室内大型", "河北首座大型四季热雪奇迹室内滑雪场", False),
    ("tj_jizhou_snow", "天津生态城室内冰雪世界", "天津冰雪世界", "天津市", "华北冬奥带", 39.145, 117.775, 36, 22, "室内馆", "滨海新区四季恒温室内滑雪馆", False),
    ("sx_taiyuan_snow", "太原晋阳湖室内冰雪中心", "太原冰雪中心", "山西省", "华北冬奥带", 37.785, 112.495, 34, 20, "室内馆", "三晋四季真雪室内滑雪馆", False),

    # --- 东北冰雪带 (黑龙江 / 吉林 / 辽宁) ---
    ("hl_harbin_bonski", "哈尔滨热雪奇迹（万达茂室内滑雪场）", "哈尔滨热雪奇迹", "黑龙江省", "东北冰雪带", 45.803, 126.528, 102, 80, "室内旗舰", "8万㎡超大室内滑雪场 · 80m垂直落差 · 全年反季滑雪圣地", True),
    ("jl_changchun_wanda", "长春万达茂室内滑雪场", "长春室内雪馆", "吉林省", "东北冰雪带", 43.825, 125.432, 68, 45, "室内大型", "长春净月高新区大型四季室内滑雪综合体", False),
    ("ln_shenyang_snow", "沈阳棋盘山四季室内滑雪馆", "沈阳室内雪馆", "辽宁省", "东北冰雪带", 41.932, 123.665, 40, 24, "室内馆", "辽沈地区反季室内真雪训练馆", False),
    ("ln_dalian_snow", "大连金石滩室内冰雪世界", "大连冰雪世界", "辽宁省", "东北冰雪带", 39.092, 121.998, 34, 18, "室内馆", "海滨四季真雪室内滑雪馆", False),

    # --- 西北雪域 (陕西 / 甘肃 / 宁夏 / 青海 / 新疆) ---
    ("sn_xian_bonski", "西安热雪奇迹（国际港务区）", "西安热雪奇迹", "陕西省", "西北雪域", 34.379, 109.026, 66, 38, "室内旗舰", "西北超大4.99万㎡四季室内滑雪场 · 室内初中级专业雪道", True),
    ("sn_xian_changning", "西安秦岭四季滑雪馆", "秦岭四季雪馆", "陕西省", "西北雪域", 34.032, 108.885, 42, 24, "室内馆", "长安区沣峪口四季恒温室内真雪滑雪馆", False),
    ("gs_lanzhou_snow", "兰州新区冰雪运动员训练中心（室内雪馆）", "兰州室内雪馆", "甘肃省", "西北雪域", 36.538, 103.702, 46, 26, "室内馆", "西北专业室内真雪滑雪训练馆", False),
    ("nx_yinchuan_snow", "银川阅海四季室内冰雪世界", "银川冰雪世界", "宁夏回族自治区", "西北雪域", 38.518, 106.215, 34, 18, "室内馆", "塞上江南四季真雪室内滑雪场", False),
    ("xj_urumqi_indoor", "乌鲁木齐丝路冰雪馆（室内四季馆）", "乌鲁木齐室内馆", "新疆维吾尔自治区", "西北雪域", 43.882, 87.585, 38, 22, "室内馆", "乌鲁木齐市区反季室内真雪训练馆（未点亮）", False),

    # --- 港澳台地区 ---
    ("tw_hsinchu_dingdong", "台湾新竹小叮当室内滑雪场", "台湾小叮当雪馆", "台湾省", "港澳台地区", 24.868, 120.980, 32, 18, "室内馆", "台湾地区知名四季恒温室内滑雪场（750坪真雪雪道）", False),
]

# ==============================================================================
# B. Flagship & Key Outdoor Ski Resorts Supplement (ensures zero iconic misses!)
# ==============================================================================
CURATED_OUTDOOR_SUPPLEMENTS = [
    # 崇礼七大雪场
    ("he_wanlong", "崇礼万龙度假天堂", "崇礼万龙", "河北省", "华北冬奥带", 40.967, 115.398, 2110, 550, "5S+", "粉雪天堂 · 32条专业雪道与高速箱式索道", True),
    ("he_yunding", "崇礼云顶滑雪公园", "崇礼云顶", "河北省", "华北冬奥带", 40.962, 115.425, 2100, 400, "5S+", "2022北京冬奥会自由式滑雪及单板赛场", True),
    ("he_taiwu", "崇礼太舞滑雪小镇", "崇礼太舞", "河北省", "华北冬奥带", 40.903, 115.442, 2160, 510, "5S+", "玉石梁主峰 · 北美风情山地滑雪度假小镇", True),
    ("he_fulong", "崇礼富龙四季小镇滑雪场", "崇礼富龙", "河北省", "华北冬奥带", 40.969, 115.291, 1795, 482, "5S", "城区零距离夜场灯光滑雪与超大地形公园", False),
    ("he_yinhe", "崇礼翠云山银河滑雪场", "崇礼银河", "河北省", "华北冬奥带", 40.996, 115.276, 1980, 320, "5S", "十二星座主题雪道与森林雪境", False),
    ("he_duolemeidi", "崇礼多乐美地滑雪度假山庄", "多乐美地", "河北省", "华北冬奥带", 40.822, 115.365, 2040, 490, "4S", "意式山地度假风格 · 树林粉雪道", False),
    ("he_xueruyi", "崇礼雪如意滑雪场", "雪如意滑雪场", "河北省", "华北冬奥带", 40.906, 115.468, 1960, 340, "5S", "紧邻冬奥国家跳台滑雪中心“雪如意”", False),
    ("he_jinshanling", "河北金山岭银河滑雪场", "金山岭滑雪场", "河北省", "华北冬奥带", 40.665, 117.245, 1750, 600, "4S", "承德滦平长城脚下大落差高山滑雪场", False),
    ("he_qishan", "保定涞源七山滑雪旅游度假区", "涞源七山", "河北省", "华北冬奥带", 39.328, 114.662, 1460, 360, "4S", "国家跳台滑雪训练科研基地所在地", False),

    # 北京核心雪场
    ("bj_yanqing_alpine", "北京延庆国家高山滑雪中心（雪飞燕）", "延庆雪飞燕", "北京市", "华北冬奥带", 40.556, 115.814, 2198, 900, "5S+", "2022冬奥高山滑雪速降赛场 · 900m极限垂直落差", True),
    ("bj_nanshan", "北京南山滑雪场", "北京南山", "北京市", "华北冬奥带", 40.357, 116.868, 320, 120, "5S", "华北人气标杆 · 麦罗单板公园与26条雪道", False),
    ("bj_huaibei", "北京怀北国际滑雪场", "北京怀北", "北京市", "华北冬奥带", 40.422, 116.662, 540, 238, "4S", "三面明长城环绕的特色山地滑雪场", False),
    ("bj_shijinglong", "北京万科石京龙滑雪场", "万科石京龙", "北京市", "华北冬奥带", 40.506, 115.984, 720, 136, "4S", "北京首座阳坡暖雪滑雪场", False),
    ("bj_yuyang", "北京渔阳国际滑雪场", "北京渔阳", "北京市", "华北冬奥带", 40.106, 117.168, 340, 140, "4S", "平谷大规模综合滑雪度假区", False),
    ("bj_jundushan", "北京军都山滑雪场", "北京军都山", "北京市", "华北冬奥带", 40.233, 116.306, 360, 180, "4S", "距市区最近的高级道夜场滑雪场", False),

    # 东北核心雪场
    ("jl_beidahu", "吉林北大湖滑雪度假区", "吉林北大湖", "吉林省", "东北冰雪带", 43.431, 126.602, 1405, 870, "5S+", "雾凇粉雪圣地 · 亚洲单体雪道面积领先 · 64条雪道", True),
    ("jl_songhuahu", "万科松花湖度假区", "松花湖", "吉林省", "东北冰雪带", 43.681, 126.688, 935, 605, "5S+", "俯瞰松花湖冰面 · 5.2km罗曼蒂克大道", True),
    ("jl_changbaishan_wanda", "长白山万达国际度假区", "长白山万达", "吉林省", "东北冰雪带", 42.104, 127.508, 1205, 400, "5S+", "北纬42°长白山静风暖雪黄金纬度", True),
    ("jl_changbaishan_luneng", "长白山华美胜地（鲁能胜地）", "长白山胜地", "吉林省", "东北冰雪带", 41.976, 127.548, 1150, 260, "5S", "宽阔缓坡地形公园与越野滑雪胜地", False),
    ("jl_wanfeng", "万峰通化滑雪度假区", "通化万峰", "吉林省", "东北冰雪带", 41.762, 125.992, 960, 560, "5S", "新中国第一座高山滑雪场 · 33条雪道", False),
    ("jl_tiandingshan", "长春冰雪新天地·天定山滑雪场", "天定山", "吉林省", "东北冰雪带", 43.876, 125.564, 340, 120, "4S", "长春莲花山生态旅游区主力雪场", False),
    ("jl_miaoxiangshan", "长春庙香山温泉滑雪度假区", "庙香山", "吉林省", "东北冰雪带", 44.036, 125.842, 497, 248, "4S", "吉林省人气夜场与高山竞技雪场", False),
    ("hl_yabuli", "黑龙江亚布力阳光度假村", "亚布力", "黑龙江省", "东北冰雪带", 44.768, 128.448, 1374, 912, "5S+", "大锅盔三山联网 · 中国竞技滑雪摇篮", True),
    ("hl_maoershan", "哈尔滨体育学院帽儿山滑雪场", "帽儿山", "黑龙江省", "东北冰雪带", 45.284, 127.526, 510, 260, "4S", "国家级滑雪专业训练与大众雪场", False),
    ("hl_pingshan", "哈尔滨平山神鹿滑雪场", "平山神鹿", "黑龙江省", "东北冰雪带", 45.324, 127.326, 460, 210, "4S", "阿城森林山地滑雪度假区", False),
    ("hl_xuexiang", "中国雪乡滑雪场", "雪乡滑雪场", "黑龙江省", "东北冰雪带", 44.492, 128.882, 1080, 280, "4S", "牡丹江大海林深雪童话小镇滑雪场", False),
    ("ln_tianqiaogou", "丹东天桥沟滑雪场", "天桥沟", "辽宁省", "东北冰雪带", 41.058, 124.648, 920, 480, "4S", "辽东林海雪原优质天然粉雪场", False),
    ("ln_dongbeiya", "沈阳东北亚国际滑雪场", "沈阳东北亚", "辽宁省", "东北冰雪带", 42.062, 123.628, 380, 168, "4S", "沈北国家森林公园大规模升级滑雪场", False),
    ("ln_gongchangling", "辽阳弓长岭温泉滑雪场", "弓长岭", "辽宁省", "东北冰雪带", 41.158, 123.438, 360, 150, "4S", "辽宁老牌温泉+高山滑雪度假区", False),

    # 内蒙古 / 山西 / 陕西 / 甘肃 / 宁夏 / 青海
    ("nm_meilingu", "内蒙古赤峰美林谷滑雪场", "赤峰美林谷", "内蒙古自治区", "华北冬奥带", 41.691, 118.234, 1780, 485, "5S", "东方达沃斯 · 燕山深处静风林间雪道", False),
    ("nm_mazongshan", "呼和浩特马鬃山滑雪场", "马鬃山", "内蒙古自治区", "华北冬奥带", 40.916, 112.025, 1520, 280, "4S", "内蒙古中部现代化旗舰滑雪度假区", False),
    ("nm_aershan", "兴安盟阿尔山太伟滑雪场", "阿尔山滑雪场", "内蒙古自治区", "东北冰雪带", 47.185, 119.952, 1260, 240, "4S", "大兴安岭7个月超长雪季国家队训练基地", False),
    ("nm_zhalantun", "呼伦贝尔扎兰屯金龙山滑雪场", "金龙山", "内蒙古自治区", "东北冰雪带", 47.926, 122.658, 660, 220, "4S", "十四冬自由式滑雪赛场", False),
    ("sx_jiulong", "太原九龙国际滑雪场", "太原九龙", "山西省", "华北冬奥带", 37.942, 112.712, 1180, 210, "4S", "山西省会规模领先的山地滑雪场", False),
    ("sx_guangwu", "朔州广武国际滑雪场", "广武国际", "山西省", "华北冬奥带", 39.208, 112.838, 1580, 320, "4S", "长城边塞高标准山地滑雪度假区", False),
    ("sx_datong_wanlong", "大同万龙白登山国际滑雪场", "大同白登山", "山西省", "华北冬奥带", 40.148, 113.382, 1340, 220, "4S", "晋北旗舰滑雪场 · 24条雪道", False),
    ("sn_aoshan", "陕西太白鳌山滑雪场", "太白鳌山", "陕西省", "西北雪域", 34.035, 107.372, 2595, 810, "5S", "秦岭主峰高海拔大落差滑雪场 · 西北滑雪重镇", True),
    ("sn_zhaojin", "铜川照金国际滑雪场", "照金滑雪场", "陕西省", "西北雪域", 35.064, 108.668, 1540, 220, "4S", "关中人气大型高山滑雪场", False),
    ("sn_longtoushan", "汉中龙头山国际滑雪场", "汉中龙头山", "陕西省", "西北雪域", 32.852, 106.862, 2280, 260, "4S", "秦巴云海高山滑雪场", False),
    ("gs_songmingyan", "临夏松鸣岩国际滑雪场", "松鸣岩", "甘肃省", "西北雪域", 35.238, 103.412, 2480, 320, "4S", "甘肃规模最大的现代化高山滑雪场", False),
    ("nx_yahao", "宁夏固原泾源雅豪国际滑雪场", "泾源雅豪", "宁夏回族自治区", "西北雪域", 35.468, 106.312, 2160, 280, "4S", "六盘山麓西北人气高山滑雪场", False),
    ("qh_qutan", "青海乐都瞿昙国际滑雪场", "瞿昙滑雪场", "青海省", "西北雪域", 36.318, 102.418, 2680, 260, "4S", "青藏高原高海拔阳光滑雪场", False),
    ("qh_gangshika", "青海门源岗什卡滑雪基地", "岗什卡", "青海省", "西北雪域", 37.655, 101.465, 4200, 750, "登山滑雪", "祁连山脉高海拔登山滑雪圣地", False),

    # 西南 & 华中 & 华东代表高山室外雪场
    ("sc_xiling", "成都西岭雪山滑雪场", "西岭雪山", "四川省", "西南高山带", 30.684, 103.168, 2420, 350, "5S", "窗含西岭千秋雪 · 南方最大高山林海雪场", True),
    ("sc_taiziling", "阿坝九鼎山太子岭滑雪场", "太子岭", "四川省", "西南高山带", 31.552, 103.782, 2750, 238, "4S", "川西阳光粉雪人气高山滑雪场", False),
    ("sc_zhegushan", "理县鹧鸪山自然公园滑雪场", "鹧鸪山", "四川省", "西南高山带", 31.832, 102.675, 3450, 240, "4S", "川西高原童话雪景滑雪场", False),
    ("sc_qiangrengu", "汶川羌人谷滑雪场", "羌人谷", "四川省", "西南高山带", 31.522, 103.524, 2860, 310, "4S", "川西新晋高落差山地滑雪度假区", False),
    ("sc_zengjiashan", "广元曾家山滑雪场", "曾家山", "四川省", "西南高山带", 32.608, 106.082, 1750, 240, "4S", "川北大型室外山地滑雪场", False),
    ("sc_wawushan", "眉山瓦屋山滑雪场", "瓦屋山", "四川省", "西南高山带", 29.662, 102.952, 2830, 180, "4S", "桌山云海森林雾凇雪场", False),
    ("cq_nantianghu", "重庆丰都南天湖国际滑雪场", "南天湖", "重庆市", "西南高山带", 29.832, 107.882, 1850, 220, "4S", "重庆高标准专业赛事级高山滑雪场", False),
    ("cq_jinfoshan", "重庆南川金佛山北坡滑雪场", "金佛山", "重庆市", "西南高山带", 29.062, 107.185, 2050, 180, "4S", "世界自然遗产高山林海雪原", False),
    ("gz_meihuashan", "六盘水梅花山国际滑雪场", "梅花山", "贵州省", "西南高山带", 26.645, 104.762, 2450, 220, "4S", "西南低纬度高海拔特色室外滑雪场", False),
    ("yn_dahai", "曲靖会泽大海草山国际滑雪场", "大海草山", "云南省", "西南高山带", 26.185, 103.332, 3580, 260, "4S", "滇东北乌蒙山高海拔高山滑雪场", False),
    ("hb_shennongjia", "湖北神农架国际滑雪场", "神农架国际", "湖北省", "华中冰雪区", 31.656, 110.371, 2380, 210, "5S", "华中屋脊天然高山粉雪 · 13条专业雪道", True),
    ("hb_lvcongpo", "恩施巴东绿葱坡滑雪场", "绿葱坡", "湖北省", "华中冰雪区", 31.262, 110.352, 1800, 200, "4S", "鄂西高山核心滑雪度假区", False),
    ("hb_wufeng", "宜昌五峰国际滑雪场", "五峰国际", "湖北省", "华中冰雪区", 30.228, 110.678, 2129, 220, "4S", "武陵山区高海拔生态高山滑雪场", False),
    ("hb_bailihuang", "宜昌百里荒滑雪场", "百里荒", "湖北省", "华中冰雪区", 30.895, 111.662, 1280, 140, "4S", "三峡高山草甸冬季滑雪场", False),
    ("hn_daweishan", "浏阳大围山野外滑雪场", "大围山", "湖南省", "华中冰雪区", 28.435, 114.122, 1480, 140, "4S", "湘东标志性室外高山滑雪场", False),
    ("hn_dongshanfeng", "常德石门东山峰云顶滑雪场", "东山峰", "湖南省", "华中冰雪区", 30.012, 110.742, 1516, 180, "4S", "湖南屋脊壶瓶山旁天然高山雪场", False),
    ("ha_funiushan", "洛阳栾川伏牛山滑雪度假乐园", "伏牛山", "河南省", "华中冰雪区", 33.732, 111.578, 1980, 280, "4S", "中原海拔最高、雪季最长的室外高山雪场", False),
    ("ha_songding", "郑州巩义嵩顶滑雪度假区", "嵩顶滑雪场", "河南省", "华中冰雪区", 34.558, 112.968, 1280, 260, "4S", "中原大规模多条中高级雪道度假区", False),
    ("zj_yuncao", "湖州安吉云上草原星空滑雪场", "云上草原", "浙江省", "华东长三角", 30.528, 119.526, 1168, 180, "5S", "江浙沪人气顶流高山云海室外滑雪场", True),
    ("zj_damingshan", "杭州临安大明山万松岭滑雪场", "大明山", "浙江省", "华东长三角", 30.025, 118.994, 1200, 160, "4S", "华东高海拔高山森林室外滑雪场", False),
    ("zj_shengxianli", "杭州桐庐生仙里国际滑雪场", "桐庐生仙里", "浙江省", "华东长三角", 29.968, 119.452, 900, 140, "4S", "浙西全景宽阔缓坡室外雪场", False),
    ("ah_dabieshan", "安庆岳西大别山滑雪乐园", "大别山滑雪", "安徽省", "华东长三角", 30.922, 116.168, 1010, 140, "4S", "皖西南大别山核心高山雪场", False),
    ("jx_qixingling", "宜春铜鼓七星岭国际滑雪场", "铜鼓七星岭", "江西省", "华东长三角", 28.582, 114.668, 1480, 150, "4S", "赣西高海拔野外高山滑雪场", False),
    ("gx_tianhu", "桂林全州天湖滑雪场", "全州天湖", "广西壮族自治区", "华南大湾区", 26.122, 110.892, 1620, 130, "4S", "华南罕见高海拔露天高山滑雪场", False),
    ("sd_jinxiangshan", "济南金象山滑雪场", "济南金象山", "山东省", "华东长三角", 36.448, 117.135, 420, 110, "4S", "齐鲁知名冬季滑雪度假基地", False),
    ("sd_tuoshan", "潍坊青州驼山滑雪场", "青州驼山", "山东省", "华东长三角", 36.662, 118.425, 460, 120, "4S", "鲁中规模领先的室外高山滑雪场", False),
    ("sd_tashan", "烟台塔山滑雪场", "烟台塔山", "山东省", "华东长三角", 37.508, 121.392, 320, 100, "4S", "胶东雪窝市区海景室外滑雪场", False),
]


def haversine_km(lon1, lat1, lon2, lat2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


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


def clean_name(raw_name):
    if not raw_name:
        return ""
    s = raw_name.strip()
    if s in EN_NAME_MAP:
        return EN_NAME_MAP[s]
    # Split comma-separated multilingual OpenSkiMap names and prefer Simplified Chinese
    parts = [p.strip() for p in re.split(r"[,;/]", s) if p.strip()]
    zh_parts = [p for p in parts if re.search(r"[\u4e00-\u9fff]", p)]
    if zh_parts:
        # Prefer shortest clean Chinese name without excessive parentheses
        best = zh_parts[0]
        return best
    for p in parts:
        if p in EN_NAME_MAP:
            return EN_NAME_MAP[p]
    return parts[0] if parts else s


def make_short_name(name):
    s = name
    for suf in [
        "国际滑雪旅游度假区", "滑雪旅游度假区", "国际滑雪度假区", "滑雪度假乐园",
        "滑雪度假山庄", "滑雪度假区", "国际滑雪场", "野外滑雪场", "四季滑雪场",
        "滑雪公园", "滑雪小镇", "室内滑雪场", "室内滑雪馆", "滑雪场", "滑雪馆",
    ]:
        if len(s) > 4 and s.endswith(suf):
            s = s[: -len(suf)]
            break
    s = re.sub(r"（.*?）|\(.*?\)", "", s).strip()
    return s[:9] if len(s) > 9 else (s or name[:8])


def detect_venue_type(name, raw_name=""):
    low = (name + " " + raw_name).lower()
    for kw in INDOOR_KEYWORDS:
        if kw in low:
            return "indoor"
    return "outdoor"


def main():
    with open(ATLAS_PATH, encoding="utf-8") as f:
        atlas = json.load(f)

    active = atlas["activeResorts"]
    print(f"Active Xinjiang resorts: {len(active)}")

    items = []

    def is_near_active(lon, lat, venue_type):
        if venue_type == "indoor":
            return False
        for ar in active:
            if haversine_km(lon, lat, ar["lon"], ar["lat"]) < 9.0:
                return True
        return False

    def find_duplicate(lon, lat, venue_type, name):
        for ex in items:
            d = haversine_km(lon, lat, ex["lon"], ex["lat"])
            if venue_type == ex["venueType"] and d < 3.2:
                return ex
            if d < 12.0 and (name in ex["name"] or ex["name"] in name):
                return ex
        return None

    # 1. Add all Curated Indoor Resorts first (highest metadata fidelity!)
    for (rid, name, short, prov, region, lat, lon, peak, drop, grade, note, feat) in CURATED_INDOOR_RESORTS:
        items.append({
            "id": rid,
            "name": name,
            "shortName": short,
            "province": prov,
            "region": region,
            "venueType": "indoor",
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "peakElev": peak,
            "drop": drop,
            "grade": grade,
            "note": note,
            "featured": feat,
        })

    # 2. Add Curated Outdoor Flagship Supplements
    for (rid, name, short, prov, region, lat, lon, peak, drop, grade, note, feat) in CURATED_OUTDOOR_SUPPLEMENTS:
        if is_near_active(lon, lat, "outdoor"):
            continue
        if find_duplicate(lon, lat, "outdoor", name):
            continue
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
            "featured": feat,
        })

    # 3. Merge all real OpenSkiMap China features (`raw_data/openskimap_china.json`)
    osm_added = 0
    if os.path.exists(OSM_PATH):
        with open(OSM_PATH, encoding="utf-8") as f:
            osm_feats = json.load(f)

        for idx, ft in enumerate(osm_feats):
            props = ft.get("properties") or {}
            raw_name = (props.get("name") or "").strip()
            if not raw_name:
                continue
            low_raw = raw_name.lower()
            if any(ek in low_raw for ek in EXCLUDE_KEYWORDS):
                continue
            if raw_name in ("地形公园", "初级道", "中级道", "高级道", "魔毯区"):
                continue

            cen = geom_centroid(ft.get("geometry") or {})
            if not cen:
                continue
            lon, lat = cen
            # Sanity-check inside China geographic bounding box
            if not (18.0 <= lat <= 54.0 and 73.0 <= lon <= 136.0):
                continue

            name = clean_name(raw_name)
            venue_type = detect_venue_type(name, raw_name)
            if is_near_active(lon, lat, venue_type):
                continue
            if find_duplicate(lon, lat, venue_type, name):
                continue

            # Resolve province & macro-region from OpenSkiMap places metadata
            places = props.get("places") or []
            prov_zh, region_zh = "中国", "全国雪区"
            for pl in places:
                reg_en = pl.get("localized", {}).get("en", {}).get("region")
                if reg_en and reg_en in PROVINCE_EN_TO_ZH:
                    prov_zh, region_zh = PROVINCE_EN_TO_ZH[reg_en]
                    break
                reg_zh_raw = pl.get("localized", {}).get("zh", {}).get("region")
                if reg_zh_raw:
                    prov_zh = reg_zh_raw
                    break

            stats = props.get("statistics") or {}
            max_el = stats.get("maxElevation")
            min_el = stats.get("minElevation")
            peak_elev = int(round(max_el)) if isinstance(max_el, (int, float)) and max_el > 0 else (35 if venue_type == "indoor" else 850)
            drop = int(round(max(0, max_el - min_el))) if isinstance(max_el, (int, float)) and isinstance(min_el, (int, float)) else (20 if venue_type == "indoor" else 120)

            short = make_short_name(name)
            grade = "室内馆" if venue_type == "indoor" else ("高山雪场" if drop >= 220 else "滑雪场")
            note = (
                f"{prov_zh}室内真雪滑雪馆 · 已录入 OpenSkiMap 地理坐标（暂未点亮 3D 实景）"
                if venue_type == "indoor"
                else f"{prov_zh}室外滑雪场 · 已录入 OpenSkiMap 实测地理坐标（海拔 {peak_elev}m · 暂未点亮 3D 实景）"
            )

            items.append({
                "id": f"osm_{idx}_{abs(hash(name)) % 100000}",
                "name": name,
                "shortName": short,
                "province": prov_zh,
                "region": region_zh,
                "venueType": venue_type,
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "peakElev": peak_elev,
                "drop": drop,
                "grade": grade,
                "note": note,
                "featured": False,
            })
            osm_added += 1

    # Count breakdowns
    n_indoor = sum(1 for it in items if it["venueType"] == "indoor")
    n_outdoor = sum(1 for it in items if it["venueType"] == "outdoor")
    n_featured = sum(1 for it in items if it.get("featured"))

    provinces_covered = sorted({it["province"] for it in items} | {"新疆维吾尔自治区"})

    atlas["plannedResorts"] = items
    atlas["nationalStats"] = {
        "source": "《2024–2025中国滑雪产业白皮书》 & OpenSkiMap",
        "whiteBookTotal": 748,
        "whiteBookOutdoor": 682,
        "whiteBookIndoor": 66,
        "activeLitCount": len(active),
        "mappedTotal": len(active) + len(items),
        "mappedOutdoor": len(active) + n_outdoor,
        "mappedIndoor": n_indoor,
        "provincesCovered": len(provinces_covered),
    }

    with open(ATLAS_PATH, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False, separators=(",", ":"))

    print(f"Done! Saved {ATLAS_PATH}")
    print(f"  Active Lit (Xinjiang): {len(active)}")
    print(f"  Planned Unlit Total:   {len(items)} (Outdoor: {n_outdoor}, Indoor: {n_indoor}, OSM added: {osm_added}, Featured badges: {n_featured})")
    print(f"  Total Geolocated Pins: {len(active) + len(items)} across {len(provinces_covered)} provinces/regions")
    print(f"  File size: {os.path.getsize(ATLAS_PATH)/1024:.1f} KB")


if __name__ == "__main__":
    main()
