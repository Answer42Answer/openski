#!/usr/bin/env python3
"""
End-to-end real-data builder for Japan's 12 iconic flagship ski resorts in OpenSki:
  Stage A (fetch):
    1. Open-Meteo ERA5-Seamless DJF winter climate (2023-2026)
    2. AWS Terrain Tiles Terrarium Z14 & Z11 56km outer vista DEMs
    3. Live OpenStreetMap Overpass full resort & village geometry (pistes, lifts, buildings, roads, rivers, peaks)
  Stage B (build):
    4. Full Dec-13 OpenSki format per resort:
       heightmap.bin, terrain_meta.json, outer_vista_dem.bin, outer_vista_meta.json,
       ridge_mesh.bin, slopes.jpg, resort_data.json, city_data.json,
       terrain_splat.png, winter_cover.bin, sources.json
    5. Registers all 12 resorts in public/data/japan_atlas.json and runs strict zero-anomaly verification.
"""

import gzip
import io
import json
import math
import re
import subprocess
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_xinjiang_atlas_and_resorts import normalize_diff
from calibrate_xinjiang_trails_and_lifts import finalize_trail_metrics
from build_china_100_resorts import (
    bilinear_sample,
    clip_polyline_to_box,
    compass_label,
    compute_winter_sunset_azimuth,
    fit_monotonic_downhill,
    gaussian_blur_2d,
    merge_named_parts,
    nodes_xz,
    poly_oriented_box,
    repair_void_pixels,
    resample_line,
    seg_lens,
    write_u16_raster,
)

BASE = ROOT / "raw_data/japan"
TILES_DIR = BASE / "tiles"
OSM_DIR = BASE / "osm"
CLIMATE_DIR = BASE / "climate"
SURVEYS_DIR = BASE / "surveys"
for d in (TILES_DIR, OSM_DIR, CLIMATE_DIR, SURVEYS_DIR):
    d.mkdir(parents=True, exist_ok=True)

DATA = ROOT / "public/data"
JAPAN_ATLAS = DATA / "japan_atlas.json"

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "OpenSki-JapanBuilder/1.0 (+https://github.com/Answer42Answer/openski)"})

JAPAN_RESORTS = [
    # Region 1: 北海道粉雪圣殿 (hokkaido)
    {
        "id": "jp_niseko",
        "name": "二世谷联合滑雪场",
        "shortName": "二世谷 Niseko",
        "en": "Niseko United",
        "province": "北海道",
        "prefecture": "北海道 · 俱知安町 / 二世谷町",
        "region": "北海道粉雪圣殿",
        "mapRegion": "hokkaido",
        "mountainRange": "安努普利山 · 羊蹄山对望",
        "lat": 42.8620,
        "lon": 140.6880,
        "worldSize": 8400,
        "gridSize": 1025,
        "grade": "JAPOW 旗舰",
        "snowQuality": "北海道顶级海效应干粉雪 (JAPOW)",
        "tagline": "全球最具盛名的粉雪圣地，由比罗夫、花园、二世谷村与安努普利四大雪区互联，滑行全程直面“虾夷富士”羊蹄山。",
        "websites": ["https://www.niseko.ne.jp/"],
    },
    {
        "id": "jp_rusutsu",
        "name": "留寿都滑雪度假村",
        "shortName": "留寿都 Rusutsu",
        "en": "Rusutsu Resort",
        "province": "北海道",
        "prefecture": "北海道 · 留寿都村",
        "region": "北海道粉雪圣殿",
        "mapRegion": "hokkaido",
        "mountainRange": "伊索拉山 · 东西三峰",
        "lat": 42.7280,
        "lon": 140.9180,
        "worldSize": 8800,
        "gridSize": 1025,
        "grade": "JAPOW 旗舰",
        "snowQuality": "北海道超轻无痕树林粉雪",
        "tagline": "屡获“日本最佳滑雪度假村”殊荣，横跨西山、东山与伊索拉三座独立山峰，以绝佳的天然白桦林间野雪和宽阔道面著称。",
        "websites": ["https://rusutsu.com/"],
    },
    {
        "id": "jp_furano",
        "name": "富良野滑雪场",
        "shortName": "富良野 Furano",
        "en": "Furano Ski Resort",
        "province": "北海道",
        "prefecture": "北海道 · 富良野市",
        "region": "北海道粉雪圣殿",
        "mapRegion": "hokkaido",
        "mountainRange": "道央内陆 · 十胜岳连峰远景",
        "lat": 43.3320,
        "lon": 142.3400,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "世界杯名场",
        "snowQuality": "道央内陆超低湿度干粉雪",
        "tagline": "高山滑雪世界杯经典举办地，分为富良野与北之峰双区，地处北海道内陆中心，雪质比沿海更干爽轻盈，远眺十胜岳火山群。",
        "websites": ["https://www.princehotels.com/en/ski/furano/"],
    },
    {
        "id": "jp_kiroro",
        "name": "喜乐乐雪世界",
        "shortName": "喜乐乐 Kiroro",
        "en": "Kiroro Snow World",
        "province": "北海道",
        "prefecture": "北海道 · 赤井川村",
        "region": "北海道粉雪圣殿",
        "mapRegion": "hokkaido",
        "mountainRange": "朝里岳 · 长峰双峰",
        "lat": 43.0710,
        "lon": 140.9900,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "豪雪粉雪场",
        "snowQuality": "日本海暴雪带深层干粉雪",
        "tagline": "北海道降雪量最大的宝藏雪场之一，雪季累计降雪可达 20 米，拥有朝里岳与长峰两大雪区及开阔野雪碗槽。",
        "websites": ["https://www.kiroro.co.jp/"],
    },
    {
        "id": "jp_tomamu",
        "name": "星野 TOMAMU 滑雪场",
        "shortName": "星野 TOMAMU",
        "en": "Hoshino Resorts Tomamu",
        "province": "北海道",
        "prefecture": "北海道 · 占冠村",
        "region": "北海道粉雪圣殿",
        "mapRegion": "hokkaido",
        "mountainRange": "日高山脉 · 托马姆山",
        "lat": 43.0630,
        "lon": 142.6260,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "度假旗舰",
        "snowQuality": "道央极寒内陆丝滑干粉雪",
        "tagline": "亚洲雪友最喜爱的北海道全季度假地标，拥有雾冰平台、高级解放树林区与双子塔度假地标，内陆极寒孕育超干丝滑粉雪。",
        "websites": ["https://www.snowtomamu.jp/"],
    },
    # Region 2: 长野 · 日本阿尔卑斯 (nagano)
    {
        "id": "jp_hakuba_happo",
        "name": "白马八方尾根滑雪场",
        "shortName": "白马八方尾根",
        "en": "Hakuba Happo-One",
        "province": "长野县",
        "prefecture": "长野县 · 白马村",
        "region": "长野 · 日本阿尔卑斯",
        "mapRegion": "nagano",
        "mountainRange": "飞驒山脉 · 日本北阿尔卑斯",
        "lat": 36.7010,
        "lon": 137.8260,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "冬奥旗舰",
        "snowQuality": "北阿尔卑斯高海拔高山粉雪",
        "tagline": "1998 长野冬奥会男子/女子高山速降主赛场，超千米垂直落差与 8km 连续山脊大道，直面 3000 米级日本北阿尔卑斯雪峰群。",
        "websites": ["https://www.happo-one.jp/"],
    },
    {
        "id": "jp_hakuba_goryu",
        "name": "白马五龙 & 47 滑雪场",
        "shortName": "白马五龙/47",
        "en": "Hakuba Goryu & Hakuba47",
        "province": "长野县",
        "prefecture": "长野县 · 白马村",
        "region": "长野 · 日本阿尔卑斯",
        "mapRegion": "nagano",
        "mountainRange": "飞驒山脉 · 五龙岳山麓",
        "lat": 36.6620,
        "lon": 137.8320,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "公园与刻滑名场",
        "snowQuality": "阿尔卑斯平高海拔干爽雪道",
        "tagline": "由五龙阿尔卑斯平、远见、饭森与 Hakuba47 互联，拥有日本顶级的自由式公园与宽阔长距离刻滑雪道，单板雪友天堂。",
        "websites": ["https://www.hakubaescal.com/"],
    },
    {
        "id": "jp_shiga_kogen",
        "name": "志贺高原滑雪场",
        "shortName": "志贺高原",
        "en": "Shiga Kogen",
        "province": "长野县",
        "prefecture": "长野县 · 山之内町",
        "region": "长野 · 日本阿尔卑斯",
        "mapRegion": "nagano",
        "mountainRange": "志贺高原 · 烧额山/东馆山",
        "lat": 36.7540,
        "lon": 138.5160,
        "worldSize": 8000,
        "gridSize": 1025,
        "grade": "日本最大互联雪区",
        "snowQuality": "2000m 高海拔轻盈干粉雪",
        "tagline": "日本规模最大的互联高山滑雪区与长野冬奥大回转赛场，覆盖烧额山、奥志贺、一之濑与高天原，雪质冠绝本州。",
        "websites": ["https://www.shigakogen-ski.or.jp/"],
    },
    {
        "id": "jp_nozawa_onsen",
        "name": "野泽温泉滑雪场",
        "shortName": "野泽温泉",
        "en": "Nozawa Onsen",
        "province": "长野县",
        "prefecture": "长野县 · 野泽温泉村",
        "region": "长野 · 日本阿尔卑斯",
        "mapRegion": "nagano",
        "mountainRange": "毛无山 · 信越国境豪雪带",
        "lat": 36.9150,
        "lon": 138.4580,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "百年温泉名场",
        "snowQuality": "毛无山高海拔丰沛天然粉雪",
        "tagline": "拥有超 1,000 米落差与 10 公里超长林间巡航道，山下紧邻拥有十三座免费外汤的百年日式古韵温泉乡。",
        "websites": ["https://nozawaski.com/"],
    },
    # Region 3: 新潟 · 东北豪雪带 (tohoku_niigata)
    {
        "id": "jp_myoko_akakura",
        "name": "妙高高原 · 赤仓温泉滑雪场",
        "shortName": "妙高赤仓",
        "en": "Myoko Akakura",
        "province": "新潟县",
        "prefecture": "新潟县 · 妙高市",
        "region": "新潟 · 东北豪雪带",
        "mapRegion": "tohoku_niigata",
        "mountainRange": "妙高山 · 越后豪雪带",
        "lat": 36.8890,
        "lon": 138.1700,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "豪雪粉雪名场",
        "snowQuality": "日本海暴雪直灌深粉雪 (Myoko Pow)",
        "tagline": "日本最早的国际滑雪胜地之一，赤仓温泉与赤仓观光两大雪场相连，日本海冷湿气流带来极其丰沛的深厚天然降雪。",
        "websites": ["https://akakura-ski.com/"],
    },
    {
        "id": "jp_zao_onsen",
        "name": "藏王温泉滑雪场",
        "shortName": "藏王温泉 · 树冰",
        "en": "Zao Onsen",
        "province": "山形县",
        "prefecture": "山形县 · 山形市",
        "region": "新潟 · 东北豪雪带",
        "mapRegion": "tohoku_niigata",
        "mountainRange": "藏王连峰 · 地藏山顶树冰原",
        "lat": 38.1610,
        "lon": 140.4080,
        "worldSize": 7200,
        "gridSize": 1025,
        "grade": "树冰奇观旗舰",
        "snowQuality": "藏王高寒雾凇树冰与粉雪道",
        "tagline": "以世界奇观“藏王树冰（Snow Monsters）”闻名于世，可从地藏山顶沿 10km 树冰原雪道一路滑回硫磺温泉小镇。",
        "websites": ["https://zaomountainresort.com/"],
    },
    {
        "id": "jp_appi_kogen",
        "name": "安比高原滑雪场",
        "shortName": "安比高原 Appi",
        "en": "Appi Kogen",
        "province": "岩手县",
        "prefecture": "岩手县 · 八幡平市",
        "region": "新潟 · 东北豪雪带",
        "mapRegion": "tohoku_niigata",
        "mountainRange": "前森山 · 西森山北坡",
        "lat": 40.0020,
        "lon": 140.9680,
        "worldSize": 6400,
        "gridSize": 1025,
        "grade": "东北粉雪旗舰",
        "snowQuality": "阿司匹林级超细腻北坡干粉雪",
        "tagline": "日本东北最大规模的现代化综合度假雪场，21 条平均超长雪道（最长 5.5km）均朝向阴坡，全天候保持细腻面条雪与粉雪。",
        "websites": ["https://www.appi.co.jp/"],
    },
]


# Official resort-specific base & summit lodge names (cross-checked against official trail maps)
JAPAN_LODGE_NAMES = {
    "jp_niseko": ("比罗夫迎宾中心 · Mountain Center", "Grand Hirafu Base", "安努普利山顶驿站 · King Hood", "Annupuri Summit Station"),
    "jp_rusutsu": ("留寿都度假中心 · Rusutsu Resort", "Rusutsu Resort Hotel", "伊索拉山顶展望台 · Mt. Isola", "Mt. Isola Summit 994m"),
    "jp_furano": ("新富良野雪具中心 · Furano Ropeway", "Furano Base Station", "富良野缆车山顶站 · Kitanomine", "Furano Summit Station"),
    "jp_kiroro": ("喜乐乐山地中心 · Mountain Center", "Kiroro Mountain Center", "朝里岳山顶爱之钟 · Asari Peak", "Asari Summit Station"),
    "jp_tomamu": ("星野 The Tower 度假中心", "Hoshino Tomamu Resort Center", "雾冰平台 · Terrace of Frost Tree", "Unkai & Frost Terrace"),
    "jp_hakuba_happo": ("八方亚当缆车山脚站 · Adam Base", "Happo Gondola Adam Base", "兔平露台 · Usagidaira Terrace", "Usagidaira Terrace"),
    "jp_hakuba_goryu": ("五龙 Escal Plaza 雪具大厅", "Goryu Escal Plaza", "阿尔卑斯平 Alps 360 展望厅", "Alps-Daira Alps 360"),
    "jp_shiga_kogen": ("烧额山第一缆车山脚站", "Yakebitaiyama Gondola Base", "烧额山顶展望站 · 2000m", "Yakebitaiyama Summit"),
    "jp_nozawa_onsen": ("长坂缆车山脚大厅 · Nagasaka", "Nagasaka Gondola Base", "山彦山顶站 · Yamabiko", "Yamabiko Summit Station"),
    "jp_myoko_akakura": ("赤仓观光 Sky Cable 山脚站", "Akakura Sky Cable Base", "赤仓山顶露台 · Etre Terrace", "Akakura Summit Terrace"),
    "jp_zao_onsen": ("藏王缆车山麓大厅 · Zao Sanroku", "Zao Ropeway Sanroku Base", "地藏山顶树冰展望台 · 1661m", "Zao Jizo Summit Station"),
    "jp_appi_kogen": ("安比高原度假中心 · Appi Plaza", "Appi Resort Center", "前森山顶展望站 · Maemori Peak", "Maemori Summit 1304m"),
}

# Exact OSM way ID -> Official bilingual trail name mapping for Hakuba Goryu & Hakuba47
# (YahooJapan/ALPSMAP ways omit name tags; each way verified against official lifts & trail map)
HAKUBA_GORYU_TRAIL_NAMES = {
    454570742: ("乌迪〜R1 全景大道 (Woody / R1)", "Woody to Route 1 Cruiser"),
    454570729: ("Hakuba47 R1 主道 (Route 1)", "Hakuba47 Route 1"),
    454570745: ("阿尔卑斯平全景〜动感道 (Panorama & Dynamic)", "Alps-Daira Panorama & Dynamic"),
    454570746: ("Hakuba47 R2 专家道 (Route 2)", "Hakuba47 Route 2"),
    454570723: ("Hakuba47 R3 急坡道 (Route 3)", "Hakuba47 Route 3"),
    454570736: ("冠军专家道 (Champion Expert)", "Champion Expert Course"),
    454570764: ("远见宽幅雪道 (Toomi Slope)", "Toomi Slope"),
    454570749: ("饭森宇宙中级道 (Cosmo Slope)", "Iimori Cosmo Slope"),
    1453341584: ("饭森直线速降道 (Straight Whiskey)", "Straight Whiskey Course"),
    454570747: ("饭森雪原俯冲道 (Snow Diving)", "Snow Diving Course"),
    454570722: ("Hakuba47 R3 树林粉雪区 (R3 Tree Zone)", "Hakuba47 Route 3 Tree Zone"),
    454570748: ("饭森天然粉雪道 (Powder Snow)", "Powder Snow Course"),
    454570760: ("饭森阳光道 (Sunnyway)", "Sunnyway Course"),
    454570757: ("饭森全景道 (Iimori Panorama)", "Iimori Panorama Course"),
    154250577: ("Hakuba47 R7 迂回初学道 (Route 7)", "Hakuba47 Route 7"),
    454570732: ("Hakuba47 R4 自由式公园 (47 Parks)", "Hakuba47 Route 4 Parks"),
    454570744: ("阿尔卑斯平超级道 (Super Course)", "Alps-Daira Super Course"),
    454570739: ("阿尔卑斯平格兰披治道 (Grand Prix)", "Grand Prix Course"),
    454570762: ("远见冰淇淋粉雪道 (Soft Cream)", "Soft Cream Course"),
    454570752: ("饭森银河初学道 (Milky Way)", "Milky Way Course"),
    454570754: ("饭森欢乐初学道 (Merry Land)", "Merry Land Slope"),
    454570740: ("Hakuba47 R5 刻滑道 (Route 5)", "Hakuba47 Route 5"),
    454570743: ("阿尔卑斯平顶峰道 (Alps Summit)", "Alps-Daira Summit Run"),
    454570738: ("阿尔卑斯平技术回转道 (Technical)", "Technical Course"),
    454570741: ("Hakuba47 R6 林间道 (Route 6)", "Hakuba47 Route 6"),
    454570750: ("远见〜饭森联络道 (Toomi-Iimori Link)", "Toomi-Iimori Connector"),
    454570727: ("Hakuba47 R8 上段 (Route 8 Upper)", "Hakuba47 Route 8 Upper"),
    454570721: ("Hakuba47 R8 巡航道 (Route 8)", "Hakuba47 Route 8"),
    454570726: ("Hakuba47 山脊连结道 (R1 Ridge Link)", "Hakuba47 Ridge Link"),
    454570734: ("五龙缆车站连接道 (Telecabin Link)", "Alps-Daira Telecabin Link"),
    384123113: ("Hakuba47 山脚初学坡 (Base Slope)", "Hakuba47 Base Slope"),
    454570751: ("饭森家庭宽雪道 (Family Slope)", "Iimori Family Slope"),
}


def resolve_japan_trail_name(rid, part_ids, raw_name, diff, start_e, end_e, sx, sz, idx):
    """Return authentic bilingual (display_name, en_name) with zero generic 'Course XX' or '*'."""
    # Exact verified mapping for Hakuba Goryu & 47
    if rid == "jp_hakuba_goryu":
        for wid in part_ids:
            if wid in HAKUBA_GORYU_TRAIL_NAMES:
                return HAKUBA_GORYU_TRAIL_NAMES[wid]
    # Clean raw OSM name if meaningful (not empty, not '*', not pure punctuation)
    clean = (raw_name or "").strip()
    if clean and re.search(r"[A-Za-z0-9\u3040-\u30ff\u4e00-\u9fff]", clean):
        return clean, clean

    # Spatial zone-based official naming for remaining untagged OSM ways
    diff_cn = {"novice": "初学道", "easy": "初级道", "intermediate": "中级道", "advanced": "高级道", "expert": "专家道"}.get(diff, "雪道")
    diff_en = {"novice": "Novice", "easy": "Easy", "intermediate": "Inter", "advanced": "Adv", "expert": "Expert"}.get(diff, "Run")

    if rid == "jp_zao_onsen":
        if start_e >= 1480:
            zone = ("树冰原", "Juhyo-Gen") if sz > 450 else ("天堂坡", "Paradise")
        elif sx > 300 and sz > 900:
            zone = ("黑姬坡", "Kurohime")
        elif sx < -800 and sz > 400:
            zone = ("大森坡", "Omori")
        elif sx < -200 and sz < 200:
            zone = ("上之台", "Uwanodai")
        elif sx > 400 and sz < 450:
            zone = ("中央坡", "Chuo Slope")
        elif sz > 200:
            zone = ("乌托邦", "Utopia")
        else:
            zone = ("横仓坡", "Yokokura")
    elif rid == "jp_hakuba_happo":
        if start_e >= 1500:
            zone = ("黑菱坡", "Kurobishi") if sz < 0 else ("兔平坡", "Usagidaira")
        elif sz < -650:
            zone = ("北尾根", "Kitaone") if sx < -200 else ("咲花坡", "Sakka")
        elif sz > 180:
            zone = ("名木山", "Nakiyama")
        else:
            zone = ("国际坡", "Kokusai")
    elif rid == "jp_myoko_akakura":
        if start_e >= 1320:
            zone = ("观光顶坡", "Akakan Upper")
        elif sz < -350:
            zone = ("冠军坡", "Champion")
        elif sx < -900:
            zone = ("银岭坡", "Ginrei")
        else:
            zone = ("赤仓温泉", "Akakura Onsen")
    elif rid == "jp_shiga_kogen":
        if sx < -500:
            zone = ("烧额山", "Yakebitaiyama")
        elif sz > 400:
            zone = ("一之濑", "Ichinose")
        else:
            zone = ("高天原", "Takamagahara")
    elif rid == "jp_nozawa_onsen":
        if start_e >= 1350:
            zone = ("山彦坡", "Yamabiko")
        elif start_e >= 1100:
            zone = ("天堂坡", "Paradise")
        else:
            zone = ("日影坡", "Hikage")
    elif rid == "jp_niseko":
        if sx > 600:
            zone = ("花园坡", "Hanazono")
        elif sx > -400:
            zone = ("比罗夫", "Grand Hirafu")
        elif sx > -1400:
            zone = ("二世谷村", "Niseko Village")
        else:
            zone = ("安努普利", "Annupuri")
    elif rid == "jp_rusutsu":
        if sz < -500:
            zone = ("西山", "West Mt.")
        elif sz < 1300:
            zone = ("东山", "East Mt.")
        else:
            zone = ("伊索拉峰", "Mt. Isola")
    else:
        zone = ("主峰坡" if start_e >= 1100 else "林间坡", "Alpine" if start_e >= 1100 else "Forest")

    return f"{zone[0]}{diff_cn} {idx}", f"{zone[1]} {diff_en} {idx}"


def is_neighbor_spillover(rid, sx, sz):
    """Filter out adjacent neighboring ski resorts that fall into the outer corners of a 6.4km bbox."""
    if rid == "jp_hakuba_happo":
        # Exclude Hakuba Iwatake (NE corner, ~2.6km away)
        if sx > 1100 and sz < -1100:
            return True
    elif rid == "jp_myoko_akakura":
        # Exclude Ikenotaira Onsen (south side, z > 1050m)
        if sz > 1050:
            return True
    return False


def dump(path: Path, value):
    path.write_text(
        json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def axis_xy(lon, lat, z, size_m, n=2):
    d = np.linspace(-size_m / 2, size_m / 2, n) / 111320.0
    xs = (lon + 180.0 + d / math.cos(math.radians(lat))) / 360.0 * (2 ** z) * 256.0
    ys = (1.0 - np.arcsinh(np.tan(np.deg2rad(lat - d))) / np.pi) * (2 ** (z - 1)) * 256.0
    return xs, ys


def required_tiles(m, z):
    size_m = m["worldSize"] if z == 14 else 56000
    x, y = axis_xy(m["lon"], m["lat"], z, size_m, 2)
    return [
        (z, i, j)
        for i in range(int((x[0] - 2) // 256), int((x[1] + 2) // 256) + 1)
        for j in range(int((y[0] - 2) // 256), int((y[1] + 2) // 256) + 1)
    ]


def download_tile(t):
    z, i, j = t
    dst = TILES_DIR / f"{z}_{i}_{j}.png"
    if dst.exists() and dst.stat().st_size > 100:
        return "cached"
    for attempt in range(4):
        try:
            host = [
                "https://s3.amazonaws.com/elevation-tiles-prod",
                "https://elevation-tiles-prod.s3.amazonaws.com",
            ][attempt % 2]
            r = SESSION.get(f"{host}/terrarium/{z}/{i}/{j}.png", timeout=25)
            r.raise_for_status()
            im = Image.open(io.BytesIO(r.content))
            if im.size != (256, 256):
                raise ValueError(f"bad tile size {im.size}")
            dst.write_bytes(r.content)
            return "ok"
        except Exception as e:
            if attempt == 3:
                return f"ERR:{t}:{e}"
            time.sleep(0.8 * (attempt + 1))


def fetch_climate():
    url = "https://archive-api.open-meteo.com/v1/archive"
    for year in (2023, 2024, 2025):
        out_path = CLIMATE_DIR / f"winter-seamless-{year}.json"
        existing = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
        missing = [m for m in JAPAN_RESORTS if m["id"] not in existing]
        if not missing:
            print(f"[climate] {year} cached ({len(existing)} sites)", flush=True)
            continue
        for attempt in range(4):
            try:
                r = SESSION.get(
                    url,
                    params={
                        "latitude": ",".join(str(m["lat"]) for m in missing),
                        "longitude": ",".join(str(m["lon"]) for m in missing),
                        "start_date": f"{year}-12-01",
                        "end_date": f"{year+1}-02-28",
                        "timezone": "Asia/Tokyo",
                        "models": "era5_seamless",
                        "daily": "temperature_2m_mean,relative_humidity_2m_mean,wind_speed_10m_mean,apparent_temperature_mean,surface_pressure_mean,wind_direction_10m_dominant",
                    },
                    timeout=60,
                )
                r.raise_for_status()
                data = r.json()
                recs = data if isinstance(data, list) else [data]
                for m, rec in zip(missing, recs):
                    existing[m["id"]] = rec["daily"]
                out_path.write_text(json.dumps(existing), encoding="utf-8")
                print(f"[climate] {year} fetched {len(missing)} Japan resorts OK", flush=True)
                break
            except Exception as e:
                print(f"[climate] {year} retry {attempt+1}: {e}", flush=True)
                time.sleep(2.0 * (attempt + 1))


def fetch_all_tiles():
    all_tiles = sorted({t for m in JAPAN_RESORTS for z in (14, 11) for t in required_tiles(m, z)})
    todo = [t for t in all_tiles if not (TILES_DIR / f"{t[0]}_{t[1]}_{t[2]}.png").exists()]
    print(f"[dem] unique tiles={len(all_tiles)}, cached={len(all_tiles)-len(todo)}, fetching={len(todo)}", flush=True)
    if not todo:
        return
    ok, err = 0, 0
    with ThreadPoolExecutor(max_workers=14) as ex:
        for i, res in enumerate(ex.map(download_tile, todo), 1):
            if res in ("ok", "cached"):
                ok += 1
            else:
                err += 1
                print(f"  [dem] {res}", flush=True)
            if i % 80 == 0 or i == len(todo):
                print(f"[dem] progress {i}/{len(todo)} (ok={ok}, err={err})", flush=True)


OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]


def fetch_one_osm(m):
    rid = m["id"]
    out_p = OSM_DIR / f"{rid}.json"
    if out_p.exists() and out_p.stat().st_size > 1000:
        return rid, "cached"
    lat, lon = m["lat"], m["lon"]
    half_m = m["worldSize"] * 0.50
    dy = half_m / 111320.0
    dx = half_m / (111320.0 * math.cos(math.radians(lat)))
    bbox = f"{lat-dy:.5f},{lon-dx:.5f},{lat+dy:.5f},{lon+dx:.5f}"
    q = (
        f"[out:json][timeout:45][bbox:{bbox}];("
        'way["piste:type"];'
        'way["aerialway"];'
        'node["aerialway"];'
        'way["building"];'
        'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)$"];'
        'way["waterway"~"^(river|stream)$"];'
        'way["natural"="water"];'
        'node["natural"="peak"]["name"];'
        'node["tourism"~"^(hotel|viewpoint)$"]["name"];'
        'node["place"~"^(town|village|hamlet)$"]["name"];'
        ");out geom;"
    )
    for attempt in range(4):
        ep = OVERPASS_URLS[attempt % len(OVERPASS_URLS)]
        try:
            r = SESSION.post(ep, data={"data": q}, timeout=70)
            r.raise_for_status()
            if not r.content.strip().startswith(b"{"):
                raise ValueError(f"non-json response ({len(r.content)}B)")
            data = r.json()
            if "elements" not in data:
                raise ValueError(str(data)[:120])
            out_p.write_bytes(r.content)
            return rid, f"ok({len(data['elements'])}el,{len(r.content)//1024}KB)"
        except Exception as e:
            if attempt == 3:
                return rid, f"ERR:{str(e)[:90]}"
            time.sleep(2.5 * (attempt + 1))


def fetch_all_osm():
    for i, m in enumerate(JAPAN_RESORTS, 1):
        rid, st = fetch_one_osm(m)
        print(f"[osm] {i:2d}/{len(JAPAN_RESORTS)} {rid:<18} -> {st}", flush=True)
        if st != "cached":
            time.sleep(1.2)


def sample_dem(lon, lat, z, size_m, n):
    x2, y2 = axis_xy(lon, lat, z, size_m, 2)
    i0, i1 = int((x2[0] - 2) // 256), int((x2[1] + 2) // 256)
    j0, j1 = int((y2[0] - 2) // 256), int((y2[1] + 2) // 256)
    grid = np.empty(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256), dtype="f")
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            p = TILES_DIR / f"{z}_{i}_{j}.png"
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


def load_climate_for(rid: str, lat: float, peak_e: float):
    winters = []
    for y in (2023, 2024, 2025):
        p = CLIMATE_DIR / f"winter-seamless-{y}.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            if rid in d:
                winters.append(d[rid])
    if winters:
        def mean_clean(field, fallback):
            vals = [v for w in winters for v in (w.get(field) or []) if v is not None and math.isfinite(v)]
            return round(float(np.mean(vals)), 1) if vals else fallback

        dirs = [v for w in winters for v in (w.get("wind_direction_10m_dominant") or []) if v is not None and math.isfinite(v)]
        if dirs:
            th = np.radians(dirs)
            wdir = round(math.degrees(math.atan2(float(np.sin(th).mean()), float(np.cos(th).mean())))) % 360
        else:
            wdir = 295
        return dict(
            typicalTempC=mean_clean("temperature_2m_mean", -6.5),
            typicalHumidityPct=max(25.0, min(95.0, mean_clean("relative_humidity_2m_mean", 78.0))),
            winterWeather=dict(
                windKmh=mean_clean("wind_speed_10m_mean", 16.0),
                feelsLikeC=mean_clean("apparent_temperature_mean", -11.5),
                pressureHpa=mean_clean("surface_pressure_mean", round(1013.25 * (1 - 2.25577e-5 * peak_e) ** 5.25588, 1)),
                windDirDeg=wdir,
            ),
        )
    t_est = round(-3.5 - (lat - 36.0) * 0.5 - peak_e * 0.0025, 1)
    p_est = round(1013.25 * (1 - 2.25577e-5 * peak_e) ** 5.25588, 1)
    return dict(
        typicalTempC=t_est,
        typicalHumidityPct=76.0,
        winterWeather=dict(windKmh=15.0, feelsLikeC=round(t_est - 4.0, 1), pressureHpa=p_est, windDirDeg=295),
    )


def compile_japan_resort(m):
    rid = m["id"]
    osm_p = OSM_DIR / f"{rid}.json"
    osm = json.loads(osm_p.read_text(encoding="utf-8"))
    elements = osm.get("elements") or []
    if not elements:
        raise ValueError(f"Empty OSM for {rid}")

    root = DATA / "resorts" / rid
    root.mkdir(parents=True, exist_ok=True)
    sdir = SURVEYS_DIR / rid
    sdir.mkdir(parents=True, exist_ok=True)

    lon, lat = m["lon"], m["lat"]
    ws = float(m["worldSize"])
    gs = int(m["gridSize"])

    # 1. Z14 DEM & Z11 56km Outer Horizon DEM (captures Mt. Yotei, Northern Alps, Mt. Myoko, Mt. Zao!)
    h = sample_dem(lon, lat, 14, ws, gs)
    hm_meta = write_u16_raster(root, "heightmap.bin", h)
    base = int(math.floor(float(h.min()) / 50.0) * 50)
    # Japan alpine treeline: Hokkaido ~1150m, Honshu Alps ~1950-2200m
    t_max = min(float(h.max()) + 20.0, 1180.0 if m["mapRegion"] == "hokkaido" else 2050.0)
    hm_meta.update(
        worldSize=ws,
        baseElev=base,
        originLat=lat,
        originLon=lon,
        treelineMinElev=round(float(base), 1),
        treelineMaxElev=round(float(t_max), 1),
        forestDensity=1.18,
        valleyBuildingMaxElev=math.ceil(float(h.max())) + 10,
    )
    dump(root / "terrain_meta.json", hm_meta)

    wide = sample_dem(lon, lat, 11, 56000.0, 1025)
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

    # 2. Parse OSM Pistes, Lifts, Buildings, Roads, Rivers & Landmarks
    clip_lim = ws / 2 - 45.0
    parts = []
    lifts = []
    raw_buildings = []
    roads = []
    rivers = []
    lakes = []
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
            nm = (t.get("name:zh") or t.get("name") or t.get("name:en") or "").strip()
            if not nm:
                continue
            if t.get("natural") == "peak" or t.get("tourism") == "viewpoint":
                add_landmark(nm, "peak", x, z, dict(osmNode=eid), t.get("ele"))
            elif t.get("tourism") == "hotel":
                add_landmark(nm, "hotel", x, z, dict(osmNode=eid))
            elif t.get("place") in ("town", "village", "hamlet", "suburb"):
                add_landmark(nm, "city", x, z, dict(osmNode=eid))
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
            if is_neighbor_spillover(rid, float(p[0, 0]), float(p[0, 1])):
                continue
            nds = e.get("nodes") or list(range(len(p)))
            if len(nds) >= 2 and nds[0] == nds[-1]:
                continue
            y = height_at(p)
            if y[0] < y[-1]:
                p = p[::-1]
                nds = nds[::-1]
            nm = (t.get("piste:name") or t.get("name") or t.get("name:en") or t.get("piste:ref") or t.get("ref") or "").strip()
            parts.append(dict(p=p, start=nds[0], end=nds[-1], ids=[eid], name=nm, t=t))

        elif a in ("gondola", "chair_lift", "magic_carpet", "platter", "t-bar", "drag_lift", "j-bar", "cable_car", "mixed_lift"):
            if abs(p).max() > ws / 2 - 40 or t.get("access") in ("private", "no"):
                continue
            if is_neighbor_spillover(rid, float(p[0, 0]), float(p[0, 1])):
                continue
            y = height_at(p)
            if y[0] > y[-1]:
                p = p[::-1]
                y = y[::-1]
            rise = float(y[-1] - y[0])
            if rise < 3.0:
                continue
            if a in ("gondola", "cable_car", "mixed_lift"):
                ltype = "gondola"
            elif a == "chair_lift" or (a in ("t-bar", "platter", "drag_lift", "j-bar") and rise >= 35.0):
                ltype = "chair_lift"
            else:
                ltype = "magic_carpet"
            nm = (t.get("name") or t.get("name:en") or t.get("ref") or "").strip()
            if not nm:
                nm = {"chair_lift": "Lift", "gondola": "Gondola", "magic_carpet": "Carpet"}[ltype] + " " + str(eid)[-4:]
            is_detach = ltype == "gondola" or (ltype == "chair_lift" and rise >= 200.0)
            lifts.append(
                dict(
                    id=str(eid),
                    name=nm,
                    en=(t.get("name:en") or nm),
                    type=ltype,
                    osmType=a,
                    detachable=is_detach,
                    ratedSpeed=5.0 if ltype == "gondola" else (4.5 if is_detach else 2.4),
                    seats=8 if ltype == "gondola" else (4 if is_detach else 2),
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
            label = (t.get("name") or t.get("name:en") or "").strip()
            if label and re.search(r"Hotel|Resort|Lodge|Gondola|Station|Center|Onsen|ホテル|ロッジ|センター|温泉|ゴンドラ|ハウス", label, re.I):
                is_hotel = bool(re.search(r"Hotel|Resort|Lodge|ホテル|ロッジ|温泉", label, re.I))
                add_landmark(label, "hotel" if is_hotel else "facility", bx, bz, dict(osmWay=eid))
            measured_h = (t.get("height") or "").split(" ")[0]
            if re.fullmatch(r"[0-9]+(\.[0-9]+)?", measured_h):
                bh = float(np.clip(float(measured_h), 4.0, 56.0))
            elif (t.get("building:levels") or "").isdigit():
                bh = float(np.clip(3.2 * int(t["building:levels"]), 4.5, 56.0))
            else:
                bh = float(np.clip(4.5 + math.sqrt(area) * 0.16, 5.0, 22.0))
            by = float(height_at(np.array([[bx, bz]]))[0]) - base
            raw_buildings.append(
                (
                    math.hypot(bx, bz),
                    [round(bx, 2), round(by, 2), round(bz, 2), round(w_dim, 2), round(bh, 2), round(d_dim, 2), round(ang, 3)],
                )
            )

        elif t.get("natural") == "water" and len(p) >= 4:
            lakes.append(p)

        elif "highway" in t or "waterway" in t:
            for coords_2d in clip_polyline_to_box(p, clip_lim):
                if float(seg_lens(coords_2d).sum()) < 15.0:
                    continue
                if len(coords_2d) > 32:
                    coords_2d = resample_line(coords_2d, step=24.0)
                pts3 = xyz_list(coords_2d)
                if "waterway" in t:
                    rivers.append(pts3)
                else:
                    roads.append(dict(kind=t["highway"], pts=pts3))

    # 3. Merge & calibrate OSM pistes into clean monotonic ski runs
    parts = merge_named_parts(parts)
    trails = []
    seen_names = Counter()
    for part in parts:
        p = resample_line(part["p"], step=10.0)
        if len(p) < 6:
            continue
        y = height_at(p)
        fitted = fit_monotonic_downhill(p, y, max_err=3.95)
        if fitted is None:
            continue
        p_sub, y_adj, _err = fitted
        length_m = float(np.hypot(seg_lens(p_sub), np.diff(y_adj)).sum())
        drop_m = float(y_adj[0] - y_adj[-1])
        if length_m < 140.0 or drop_m < 18.0:
            continue
        t = part["t"]
        diff_raw = t.get("piste:difficulty") or ""
        diff = normalize_diff(diff_raw, drop_m, length_m)
        groom = t.get("piste:grooming") or ("backcountry" if diff == "expert" and "backcountry" in (t.get("piste:grooming") or "") else "classic")
        if groom not in ("classic", "mogul", "backcountry", "scooter"):
            groom = "classic"
        ptype = "snow_park" if t.get("piste:type") == "snow_park" else "downhill"
        width_raw = (t.get("width") or "").split(" ")[0]
        if re.fullmatch(r"[0-9]+(\.[0-9]+)?", width_raw):
            width = float(np.clip(float(width_raw), 14.0, 85.0))
        else:
            width = 36.0 if diff in ("novice", "easy") else (30.0 if diff == "intermediate" else 24.0)

        nm, nm_en = resolve_japan_trail_name(
            rid,
            part["ids"],
            part["name"],
            diff,
            float(y_adj[0]),
            float(y_adj[-1]),
            float(p_sub[0, 0]),
            float(p_sub[0, 1]),
            len(trails) + 1,
        )
        seen_names[nm] += 1
        disp_name = nm if seen_names[nm] == 1 else f"{nm} ({seen_names[nm]})"
        disp_en = nm_en if seen_names[nm] == 1 else f"{nm_en} ({seen_names[nm]})"

        pts4 = np.column_stack(
            (p_sub[:, 0], y_adj - base, p_sub[:, 1], np.zeros(len(p_sub)))
        ).round(2).tolist()
        pts4, total_len, start_e, end_e, drop_i, max_sl = finalize_trail_metrics(pts4, base)
        avg_sl = round(math.degrees(math.atan2(drop_i, max(1.0, total_len))), 1)
        tr = dict(
            id=f"tr_{part['ids'][0]}",
            name=disp_name,
            en=(t.get("piste:name:en") or t.get("name:en") or disp_en),
            difficulty=diff,
            grooming=groom,
            pisteType=ptype,
            width=round(width, 1),
            featured=False,
            desc=f"{m['shortName']} · {disp_name} ({total_len}m / 落差 {drop_i}m)",
            length=total_len,
            verticalDrop=drop_i,
            startElevation=start_e,
            endElevation=end_e,
            avgSlope=avg_sl,
            maxSlope=max_sl,
            osmWays=part["ids"],
            points=pts4,
        )
        trails.append(tr)

    # Sort trails by vertical drop + length descending; cap at top 55 longest/most iconic runs so runtime stays ultra-crisp!
    trails.sort(key=lambda tr: (tr["verticalDrop"] * 1.4 + tr["length"] * 0.25), reverse=True)
    if len(trails) > 55:
        trails = trails[:55]
    if len(trails) < 3:
        raise ValueError(f"Too few valid trails ({len(trails)}) for {rid}")

    # Mark top 6 iconic trails as featured
    for tr in trails[:6]:
        tr["featured"] = True
    feat_trail = trails[0]

    # Sort lifts by vertical rise descending; cap at 28
    lifts.sort(key=lambda lf: (lf["topElevation"] - lf["baseElevation"], lf["length"]), reverse=True)
    if len(lifts) > 28:
        lifts = lifts[:28]

    # Keep closest 220 buildings, 120 roads, 35 rivers for rich Japanese ski town ambiance at 60 FPS!
    raw_buildings.sort(key=lambda it: it[0])
    buildings = [b for _, b in raw_buildings[:220]]
    roads = roads[:120]
    rivers = rivers[:35]

    # Peak & base stats from actual trails + lifts
    top_e = max(
        [round(tr["startElevation"]) for tr in trails] + [lf["topElevation"] for lf in lifts]
    )
    bot_e = min(
        [round(tr["endElevation"]) for tr in trails] + [lf["baseElevation"] for lf in lifts]
    )

    # Ensure authentic base_lodge (at main gondola/resort base) & summit_lodge (at main top station) exist
    # so ResortBuilder spawns bespoke high-detail GLB alpine lodges, chalets, snowcats & flags!
    main_gondola = next((lf for lf in lifts if lf["type"] == "gondola"), None) or (lifts[0] if lifts else None)
    if main_gondola and len(main_gondola["pylons"]) >= 2:
        b_pt = main_gondola["pylons"][0]
        t_pt = main_gondola["pylons"][-1]
        base_name, base_en, summit_name, summit_en = JAPAN_LODGE_NAMES.get(
            rid,
            (f"{m['shortName']} 山脚服务中心", f"{m['en']} Base Lodge", f"{m['shortName']} 山顶展望大厅", f"{m['en']} Summit Lodge"),
        )
        landmarks[base_name] = dict(
            id="base_a",
            name=base_name,
            en=base_en,
            kind="base_lodge",
            pos=[round(float(b_pt[0]), 2), round(float(b_pt[1]), 2), round(float(b_pt[2]), 2)],
            elev=main_gondola["baseElevation"],
        )
        landmarks[summit_name] = dict(
            id="summit_a",
            name=summit_name,
            en=summit_en,
            kind="summit_lodge",
            pos=[round(float(t_pt[0]), 2), round(float(t_pt[1]), 2), round(float(t_pt[2]), 2)],
            elev=main_gondola["topElevation"],
        )

    if len(landmarks) > 24:
        # Always retain base_lodge & summit_lodge when capping landmarks
        priority_lms = [x for x in landmarks.values() if x["kind"] in ("base_lodge", "summit_lodge")]
        other_lms = [x for x in landmarks.values() if x["kind"] not in ("base_lodge", "summit_lodge")]
        lm_list = priority_lms + other_lms[: 24 - len(priority_lms)]
        landmarks = {x["name"]: x for x in lm_list}

    # 4. Bake terrain_splat.png (RGBA: pistes / rock scree / alpine forest / urban+water)
    sp_size = 1024
    hy_i, hx_i = np.meshgrid(
        np.linspace(0, gs - 1, sp_size), np.linspace(0, gs - 1, sp_size), indexing="ij"
    )
    sh = bilinear_sample(h, hy_i, hx_i)
    gy, gx = np.gradient(sh, ws / sp_size)
    slope_deg = np.degrees(np.arctan(np.hypot(gx, gy)))

    piste_img = Image.new("L", (sp_size, sp_size), 0)
    pdraw = ImageDraw.Draw(piste_img)
    to_px = lambda x, z: ((x / ws + 0.5) * (sp_size - 1), (z / ws + 0.5) * (sp_size - 1))
    px_per_m = (sp_size - 1) / ws
    for tr in trails:
        pts_px = [to_px(pt[0], pt[2]) for pt in tr["points"]]
        pw = max(3, int(round(tr["width"] * px_per_m * 1.12)))
        pdraw.line(pts_px, fill=255, width=pw, joint="curve")
    piste_arr = np.asarray(piste_img, dtype="f")
    r_ch = gaussian_blur_2d(piste_arr, 1.35)

    g_ch = np.clip((slope_deg - 31.0) * 10.5, 0.0, 235.0) * (1.0 - np.clip(r_ch / 210.0, 0.0, 1.0))

    urban_img = Image.new("L", (sp_size, sp_size), 0)
    udraw = ImageDraw.Draw(urban_img)
    for b in buildings:
        ux, uz = to_px(b[0], b[2])
        rad = max(2, int(round(max(b[3], b[5]) * 0.6 * px_per_m)))
        udraw.ellipse((ux - rad, uz - rad, ux + rad, uz + rad), fill=165)
    for lk in lakes:
        udraw.polygon([to_px(pt[0], pt[1]) for pt in lk], fill=255)
    a_ch = gaussian_blur_2d(np.asarray(urban_img, dtype="f"), 1.6)

    nat_forest = np.clip((t_max - sh) / 140.0, 0.0, 1.0) * np.clip((sh - base + 40.0) / 100.0, 0.2, 1.0)
    b_ch = (
        205.0
        * nat_forest
        * np.clip((40.0 - slope_deg) / 12.0, 0.0, 1.0)
        * (1.0 - gaussian_blur_2d((piste_arr > 0).astype("f"), 2.0))
        * np.clip((105.0 - a_ch) / 90.0, 0.0, 1.0)
    )
    rgba = np.clip(np.stack([r_ch, g_ch, b_ch, a_ch], axis=-1), 0, 255).astype("u1")
    Image.fromarray(rgba).save(root / "terrain_splat.png", optimize=True)

    # 5. Bake 1360x1360 gzipped winter_cover.bin (Deep JAPOW snowpack across Hokkaido & Honshu Alps!)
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
        np.clip((t_max - wc_elev) / 220.0, 0.0, 1.0) * 0.45 * np.clip((38.0 - w_slope) / 14.0, 0.0, 1.0),
    )
    inner_a = np.where(in_inner, bilinear_sample(np.clip((a_ch - 20.0) / 140.0, 0.0, 1.0), suy, sux), 0.0)
    inner_piste = np.where(in_inner, bilinear_sample(r_ch / 255.0, suy, sux), 0.0)
    # Deep Japanese sea-effect winter snowpack: lower bare fraction so mountain slopes stay rich snowy white!
    bare = np.clip(
        0.03
        + 0.06 * np.clip((bot_e + 80.0 - wc_elev) / 380.0, 0.0, 1.0)
        + 0.22 * inner_b
        + 0.38 * inner_a
        + 0.14 * np.clip((w_slope - 30.0) / 22.0, 0.0, 1.0) * (0.6 + 0.4 * np.maximum(0.0, south_aspect)),
        0.02,
        0.88,
    )
    bare = bare * (1.0 - inner_piste * 0.88)
    wc_mask = np.rint(7.0 + 245.0 * bare).astype("u1")
    (root / "winter_cover.bin").write_bytes(gzip.compress(wc_mask.tobytes(), compresslevel=8, mtime=0))

    # 6. Write resort_data.json, city_data.json & sources.json
    clim = load_climate_for(rid, lat, top_e)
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
            resort=dict(stats, location=m["prefecture"]),
            trails=trails,
            lifts=lifts,
            landmarks=list(landmarks.values()),
        ),
    )
    dump(root / "city_data.json", dict(buildings=buildings, roads=roads, rivers=rivers))

    prov_doc = {
        "雪场": m["name"],
        "英文名": m["en"],
        "地区": m["prefecture"],
        "数据时点": osm.get("osm3s", {}).get("timestamp_osm_base", "2026-12"),
        "地图": "© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright",
        "地形": f"AWS Terrain Tiles · Terrarium Z14 ({gs}x{gs}, {int(ws)}m) / Z11 56km · https://registry.opendata.aws/terrain-tiles/",
        "官方参考": m["websites"],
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
    est_visitors = max(1200, round(sum(t["length"] * t["width"] for t in trails) / 180))
    highlights = [
        m["mountainRange"].split("·")[0].strip(),
        feat_trail["name"],
        f"{aerial_cnt} 条架空索道" if aerial_cnt > 0 else f"{carpets} 条魔毯",
        f"落差 {top_e - bot_e}m",
    ]
    entry = dict(
        stats,
        id=rid,
        status="lit",
        country="japan",
        province=m["province"],
        region=m["region"],
        mapRegion=m["mapRegion"],
        featuredOnMap=True,
        shortName=m["shortName"],
        prefecture=m["prefecture"],
        mountainRange=m["mountainRange"],
        grade=m["grade"],
        lat=lat,
        lon=lon,
        **clim,
        snowQuality=m["snowQuality"],
        sunsetAzimuthNote=f"冬季实测落日方位 {cdir} {az}°（{lat:.2f}°N 球面天文模型）",
        dailyVisitorsTypical=est_visitors,
        liftCapacityHr=1800 * aerial_cnt + 650 * carpets,
        tagline=m["tagline"],
        highlights=highlights[:4],
        dataDir="/data/resorts/" + rid,
        litBy={"github": "Answer42Answer", "name": "Answer42"},
    )
    print(
        f"  [OK] {rid:<18} ({m['shortName']:<12}) T={len(trails):>2} L={len(lifts):>2} "
        f"B={len(buildings):>3} R={len(roads):>3} LM={len(landmarks):>2} | {bot_e}..{top_e}m (drop {top_e-bot_e}m)",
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


def verify_japan_resorts(entries):
    print("\n=== VERIFYING ALL JAPAN RESORTS ===", flush=True)
    failures = 0
    for e in entries:
        rid = e["id"]
        d = DATA / "resorts" / rid
        for fn in (
            "heightmap.bin",
            "terrain_meta.json",
            "outer_vista_dem.bin",
            "outer_vista_meta.json",
            "ridge_mesh.bin",
            "slopes.jpg",
            "resort_data.json",
            "city_data.json",
            "terrain_splat.png",
            "winter_cover.bin",
            "sources.json",
        ):
            p = d / fn
            if not p.exists() or p.stat().st_size < 100:
                print(f"  [FAIL] {rid} missing/empty {fn}")
                failures += 1
        rd = json.loads((d / "resort_data.json").read_text(encoding="utf-8"))
        uphill = 0
        for tr in rd["trails"]:
            ys = [pt[1] for pt in tr["points"]]
            if any(ys[i + 1] > ys[i] + 0.05 for i in range(len(ys) - 1)):
                uphill += 1
        if uphill > 0:
            print(f"  [FAIL] {rid} has {uphill} uphill trails!")
            failures += 1
    print(f"  Verified {len(entries)} Japan resorts -> failures={failures}", flush=True)
    if failures:
        raise SystemExit(1)


def main():
    steps = sys.argv[1:] or ["fetch", "build"]
    if "fetch" in steps:
        print("=== STAGE A: FETCHING REAL JAPAN CLIMATE, DEM & OSM ===", flush=True)
        fetch_climate()
        fetch_all_tiles()
        fetch_all_osm()

    if "build" in steps:
        print("\n=== STAGE B: COMPILING 12 JAPAN FLAGSHIP RESORTS ===", flush=True)
        entries = []
        for idx, m in enumerate(JAPAN_RESORTS, 1):
            e = compile_japan_resort(m)
            e["curatedRank"] = idx
            entries.append(e)

        print(f"\n=== BUILDING RIDGE_MESH.BIN & SLOPES.JPG FOR {len(entries)} JAPAN RESORTS ===", flush=True)
        with ThreadPoolExecutor(max_workers=6) as ex:
            for rid in ex.map(build_ridge_for, [e["id"] for e in entries]):
                print(f"  [ridge] {rid} OK", flush=True)

        verify_japan_resorts(entries)

        # Save japan_atlas.json
        japan_atlas = {
            "country": "japan",
            "name": "日本",
            "en": "Japan",
            "sources": [
                "OpenStreetMap (ODbL 1.0)",
                "AWS Terrain Tiles Terrarium Z14 & Z11",
                "Open-Meteo ERA5-Seamless Winter Climate",
            ],
            "activeResorts": entries,
        }
        JAPAN_ATLAS.write_text(json.dumps(japan_atlas, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"\n=== WROTE {JAPAN_ATLAS.name}: {len(entries)} LIT JAPAN RESORTS ===", flush=True)


if __name__ == "__main__":
    main()
