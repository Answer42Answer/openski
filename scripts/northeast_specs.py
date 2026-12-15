"""Evidence for mapped routes. The source geometry, not a catalogue length, drives physics."""

BEIDAHU = {
    "阳光大道": [969, 175, "中级道"],
    "凌云大道": [1155, 426, "高级道"],
    "H10追风大道": [3000, 708, "中级道"],
    "星光大道": [2279, 329, "初级道"],
    "H5": [531, 191, "中高级道"],
    "H6岗梁道": [2269, 584, "中级道"],
    "H7": [584, 190, "中级道"],
    "H11": [582, 212, "中级道"],
    "H12": [349, 142, "高级道"],
    "H13": [980, 358, "中高级道"],
    "H15": [623, 212, "中级道"],
    "H16暮雪道": [358, 45, "初级道"],
    "H18南楼大道": [4264, 680, "初中级道"],
    "D3": [708, 141, "中级道"],
    "D4": [2104, 606, "中高级道"],
    "D5昆仑大道": [613, 289, "高级道"],
    "林海雪原": [636, 35, "连接道"],
    "D8": [1507, 296, "初中级道"],
    "D9": [2018, 570, "中高级道"],
    "D10": [824, 198, "中级道"],
    "D11": [698, 216, "中高级道"],
    "D12": [1256, 476, "高级道"],
    "D13闪电道": [2712, 383, "初中级道"],
    "D14青云大道": [2823, 668, "初中级道"],
    "D15逍遥大道": [1654, 212, "初级道"],
    "挑战者之路": [174, 70, "高级道"],
    "D16": [1484, 360, "中级道"],
    "D17": [881, 205, "中级道"],
    "D18": [524, 109, "中级道"],
    "D19": [929, 156, "中级道"],
    "D20": [896, 226, "中级道"],
    "D21": [530, 149, "中级道"],
    "D22": [912, 178, "中级道"],
    "蘑菇道": [541, 128, "中级道"],
}
BEIDAHU_LIFTS = {
    "B索": (888, 199),
    "C索": (1024, 188),
    "D索": (1949, 618),
    "E索": (1573, 301),
    "5索": (1245, 508),
    "G索": (2100, 678),
    "H索": (1224, 361),
    "K索": (2008, 601),
    "J索": (1432, 388),
}
SLUG = {
    "hl_yabuli": "yabuli",
    "jl_beidahu": "beidahu",
    "jl_songhuahu": "lake-songhua-resort",
    "jl_wanfeng": "wanfeng-tonghua",
    "jl_changbaishan_wanda": "changbaishan-wanda",
}
# Detail ID, seats, persons/hour, rated m/s, length m. No matching by proximity alone.
LIFTS = {
    "hl_yabuli": {"A索": (94931, 8, 2800, 6, 2022), "B索": (94930, 6, 2400, 5, 1501)},
    "jl_beidahu": {
        "O索": (124676, 8, 2400, 6, 2185),
        "M索": (124675, 8, 2400, 6, 2235),
        "D索": (105958, 8, 2000, 6, 1949),
        "E索": (113252, 8, 2000, 6, 1573),
        "K索": (113253, 8, 1200, 6, 2008),
        "J索": (113254, 8, 1200, 6, 1432),
        "G索": (94418, 6, 1200, 6, 2100),
        "B索": (113251, 6, 2400, 5, 888),
        "H索": (113257, 6, 2400, 5, 1224),
        "C索": (94417, 4, 2400, 5, 1024),
        "5索": (113255, 4, 2400, 5, 1245),
        "M2": (113259, 0, 1500, 0.7, 49),
        "M3": (113260, 0, 1500, 0.7, 101),
        "M5": (113262, 0, 1500, 0.7, 209),
    },
    "jl_songhuahu": {
        "A索": (102575, 8, 2400, 5, 2506),
        "B索": (102576, 4, 2400, 5, 814),
        "C索": (102577, 4, 2400, 5, 1465),
        "D索": (102578, 4, 2400, 5, 1399),
        "F索": (102580, 4, 2400, 5, 986),
        "G索": (102581, 4, 2100, 5, 1695),
    },
    "jl_wanfeng": {
        "A索": (110874, 8, 2200, 6, 1053),
        "E索": (110877, 8, 2200, 6, 1747),
        "C索": (110875, 4, 2000, 5, 1174),
        "D索": (110876, 4, 2200, 5, 1466),
    },
    "jl_changbaishan_wanda": {
        "帅索（S）": (100890, 8, 1600, 5, 1553),
        "将军索（G）": (100889, 8, 2400, 5, 1375),
        "绅士索（F）": (99634, 6, 1800, 5, 1016),
        "白虎索（E）": (99633, 6, 1820, 5, 848),
        "龙索（L）": (99635, 6, 1600, 5, 1229),
    },
}
REFERENCES = {
    "jl_changbaishan_luneng": {
        "两条脱挂式索道共84台吊椅，按线路长度分配，单线数量及速度为模拟值": "https://www.thepaper.cn/newsDetail_forward_25520943"
    },
    "hl_yabuli": {
        "A1 幸福大道历史宽度和落差": "https://www.sohu.com/a/517938270_121124414",
        "雪道图与主脊走向": "https://66ski.com/pages/guides/yabuliguide.html",
    },
    "jl_wanfeng": {
        "A1、A2 道宽": "https://www.thepaper.cn/newsDetail_forward_29330426",
        "四条索道合计运力采用度假区公布值。分线设备表来自另一来源，不相加推算总量": "https://www.wanfengtonghuaski.com/col.jsp?id=104",
    },
    "jl_beidahu": {
        "总运力约 35000 人次/小时，UU 已改吊厢，排除旧吊椅参数": "https://www.jl.gov.cn/yaowen/202611/t20261117_3686608.html",
        "A索与新UU索载客量": "https://www.thepaper.cn/newsDetail_forward_34488092",
        "雪道表中与现有线段差异较大的长度、落差不套用": "https://www.beidahu.com/about/6.html",
    },
    "jl_songhuahu": {"原六条索道速度，未套用到新增H索": "https://www.ahtech.com.cn/cn/info_73.aspx?itemid=5302"},
    "jl_changbaishan_wanda": {
        "等级与淑女索采用官网和地图，排除第三方 M 吊厢参数": "https://www.wandaresorts.com/cn/snow/",
        "分区雪道图": "https://66ski.com/pages/guides/changbaishanguide.html",
    },
    "jl_miaoxiangshan": {"六人脱挂与双人吊椅": "https://news.cnjiwang.com/jwyc/202201/3505535.html"},
    "jl_lianhuashan": {
        "短线 OSM 标为双人、无罩。依据承建方的双人吊椅项目修正类型，保留地图长度": "https://www.ropeways.cn/about-111.html"
    },
    "ln_dongbeiya": {
        "六人索道速度与小时运力": "https://tyj.ln.gov.cn/tyj/xxgk/ywdt/2026010616091085596/index.shtml",
        "总运力采用2023年升级后公开值": "https://www.ln.gov.cn/web/spzb/2023nxwfbh/2023112915521056019/index.shtml",
    },
}
CAPACITY = {"jl_wanfeng": 14000, "jl_beidahu": 35000, "ln_dongbeiya": 5000}


def lift_details(k, lift, tags):
    name = lift["name"]
    for source, field in [("aerialway:occupancy", "seats"), ("aerialway:capacity", "capacityHr")]:
        if tags.get(source, "").isdigit():
            lift[field] = int(tags[source])
    if name in LIFTS.get(k, {}):
        code, seats, cap, speed, length = LIFTS[k][name]
        assert abs(lift["length"] / length - 1) < 0.13
        if seats:
            assert lift.get("seats", seats) == seats
            lift.update(seats=seats, detachable=True)
        lift.update(
            capacityHr=cap,
            ratedSpeed=speed,
            publishedLength=length,
            equipmentSource=f"https://www.skiresort.info/ski-resort/{SLUG[k]}/ski-lifts/l{code}/",
        )
        if k == "jl_beidahu" and name in BEIDAHU_LIFTS:
            lift["publishedLength"], lift["publishedDrop"] = BEIDAHU_LIFTS[name]
    if k == "jl_beidahu" and name in ("A索", "UU索"):
        lift["seats"] = 8
    if k == "ln_dongbeiya" and name == "6人缆车":
        lift.update(
            ratedSpeed=5,
            capacityHr=3200,
            seats=6,
            detachable=True,
            equipmentSource=next(iter(REFERENCES[k].values())),
        )
    if k == "jl_changbaishan_wanda" and name == "M索":
        lift["name"] = "淑女索（M）"
    if k == "jl_miaoxiangshan" and name == "B索":
        lift.update(detachable=True)
    if k == "jl_lianhuashan" and lift["id"] == "1333161769":
        lift.update(type="chair_lift", name="双人吊椅 · 1769")


def run_details(k, t):
    name = t["name"]
    if k == "jl_beidahu" and name in BEIDAHU:
        length, drop, grade = BEIDAHU[name]
        t["publishedGrade"] = grade
        if abs(t["length"] / length - 1) < 0.20 and abs(t["verticalDrop"] / drop - 1) < 0.22:
            t.update(publishedLength=length, publishedDrop=drop)
        if grade in ("初级道", "中级道", "高级道"):
            t["difficulty"] = {"初级道": "easy", "中级道": "intermediate", "高级道": "advanced"}[grade]
    if k == "jl_wanfeng" and name in ("A1", "A2"):
        t.update(width=80, widthSource="public report", difficulty="easy", publishedGrade="初级道")
    if k == "hl_yabuli" and name == "Happy Ave":
        t.update(name="A1 幸福大道", width=25, widthSource="historic report")
    if k == "jl_songhuahu":
        t["name"] = {"A-F connect": "A–F 连接道", "C/A zone connecting trail": "C–A 区连接道"}.get(
            name, name
        )
    if k == "jl_changbaishan_wanda":
        for diff, grade, names in [
            ("easy", "初级道", "小绅士 统帅道"),
            ("intermediate", "中级道", "四将军 小将军 小帅 将帅 小白虎 隧道 绅士 淑女"),
            ("advanced", "高级道", "大将军 二将军 三将军 大帅 次帅 三帅 四帅 黑龙 青龙 白龙 小龙 白虎"),
        ]:
            if name.split("（")[0] in names.split():
                t.update(difficulty=diff, publishedGrade=grade)
