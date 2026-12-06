<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="OpenSki Peak Carve Logo" />
</p>

<h1 align="center">OpenSki</h1>

<p align="center">
  <strong>Open-Source 3D Real-DEM Alpine Ski &amp; Snowboard Simulator</strong><br />
  开源 3D 实景滑雪场模拟器（真实卫星 DEM 地形 · OSM 雪道与缆车 · 实时气象遥测）
</p>

<p align="center">
  <a href="https://answer42answer.github.io/openski/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-e63b2e?style=flat-square&logo=github" alt="Live Demo" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square" alt="License: MIT" /></a>
  <a href="https://threejs.org/"><img src="https://img.shields.io/badge/Three.js-0.172-000000?style=flat-square&logo=threedotjs" alt="Three.js" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react" alt="React" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square&logo=typescript" alt="TypeScript" /></a>
</p>

> **Play in Browser / 立即在线体验**: https://answer42answer.github.io/openski/

OpenSki is an open-source, browser-based 3D alpine ski & snowboard simulator grounded in **real-world geographic and meteorological data**. Every ski resort is reconstructed from real satellite Digital Elevation Models (DEM), calibrated OpenStreetMap / official trail & lift networks, and live weather telemetry.

Our mission is to build a **community-driven global 3D ski resort atlas**—starting with all 10 major ski resorts in Xinjiang, expanding across China, and growing to ski resorts around the world with open contributions for **resort data calibration**, **3D modeling**, and **engine engineering**.

---

## ✨ Features / 核心特性

- **Real Satellite DEM Terrain & 56 km Outer Vistas**: High-resolution Z14 resort DEMs seamlessly blended with Z11 surrounding mountain ranges (`outer_vista_dem.bin`) using true elevation profiles—no fake procedural mountains.
- **Interactive 3D Relief Atlas**: Fly across a baked satellite hillshade relief map with crisp SVG architectural callout pins, live weather telemetry, and one-click drop-in to any lit resort.
- **Calibrated Pistes & Lifts**: 198 verified trails and 68 chairlifts/gondolas across 10 Xinjiang resorts, validated for slope continuity, elevation alignment, and uphill chair orientation.
- **Live Weather & Realistic Sun Geometry**: Real-time temperature, wind, humidity, snow depth, and solar azimuth/elevation via Open-Meteo, plus golden-hour sunset, bluebird noon, alpenglow dusk, and night-skiing modes.
- **Alpine Physics, Flatland Buttering & Living Resort**: Dual-sport Snowboard (default) & Ski carving physics, 8 discipline-specific bidirectional flatland butter tricks (Nose Press, Tail Wheelie, Tripod, Nollie Pop / Ski Scissor & Pole-Pop), terrain parks, jumps, AI crowd skiers, customizable rider outerwear & `42` freeride pack, and clean ambient BGM paired with procedural snow-carving audio.
- **Desktop & Mobile Ready**:
  - **Desktop**: Full keyboard controls, GTAO + Bloom post-processing, and an unobtrusive bottom keyboard hint bar.
  - **Mobile / Tablet**: Pure landscape-first mask (`LandscapeGuard`), rig-local uniform skinning for stutter-free mobile rendering, and responsive dual-thumb controls (`MobileTouchControls`) with hold-to-charge Ollie Jump.

---

## 🗺️ Currently Lit Resorts & Roadmap / 已点亮雪场与路线图

### Phase 1 — Xinjiang, China (✅ 10 / 10 Lit · 198 Trails · 68 Lifts)

| Resort ID | Name | Region |
| :--- | :--- | :--- |
| `jiangjunshan` | Altay Jiangjunshan International Ski Resort (阿勒泰将军山国际滑雪度假区) | Altay, Xinjiang |
| `jikepulin` | Hemu Jikepulin International Ski Resort (禾木吉克普林国际滑雪度假区) | Altay, Xinjiang |
| `koktokay` | Koktokay International Ski Resort (可可托海国际滑雪度假区) | Altay, Xinjiang |
| `silkroad` | Silk Road Mountain Resort (丝绸之路山地度假区) | Ürümqi, Xinjiang |
| `baiyun` | Baiyun International Ski Resort (白云国际滑雪场) | Ürümqi, Xinjiang |
| `tianchi` | Tianshan Tianchi International Ski Resort (天山天池国际滑雪场) | Changji, Xinjiang |
| `sayram` | Sayram Lake International Ski Resort (赛里木湖国际滑雪度假区) | Bortala, Xinjiang |
| `qinggeli` | Qinggeli Langshan International Ski Resort (青格里狼山国际滑雪场) | Altay, Xinjiang |
| `nalati` | Nalati International Ski Resort (那拉提国际滑雪度假区) | Ili, Xinjiang |
| `kunlun` | Kunlun Mountain Ski Resort (昆仑山滑雪场) | Hotan, Xinjiang |

### Roadmap / 后续规划
- [x] **Phase 1**: Xinjiang full coverage (10 resorts, real DEM + outer vistas + calibrated trails/lifts + mobile landscape controls)
- [ ] **Phase 2**: Major China ski belts — Chongli (崇礼冬奥带), Northeast (吉林/黑龙江), Qinling & Southwest (秦岭/川西/云南)
- [ ] **Phase 3**: Global Atlas Architecture — Multi-region 3D globe/continental selector (Japan, European Alps, North America, Southern Hemisphere)
- [ ] **Phase 4**: Community resort data schema & automated CI validation for PR-submitted resorts and trail/lift corrections

---

## 🎮 Controls / 操作说明

### Desktop (Keyboard)
| Key | Action |
| :--- | :--- |
| `W` / `↑` | Tuck / Accelerate (加速冲刺) |
| `S` / `↓` | Brake / Hockey Stop (刹车减速) |
| `A` / `D` or `←` / `→` | Carve Left / Right / Air Spin (左右换刃 / 空中转体) |
| `Space` (Hold & Release) | Charge & Pop Ollie Jump (长按蓄力起跳) |
| `Q` | Flatland Butter 360° (Ground) / Pro Grabs (Air) (雪面双向平花 / 空中抓板) |
| `Z` / `X` | Frontflip / Backflip in Air (空中前空翻 / 后空翻) |
| `B` / `T` | Switch Snowboard ↔ Ski / Toggle Regular-Goofy-Switch (单双板切换 / 换脚倒滑) |
| `F` | Toggle Carve ↔ Freestyle Mode (刻滑 / 平花模式) |
| `V` | Switch Camera View (切换视角：追随 / 跟拍 / 第一人称 / 航拍) |
| `E` / `R` | Auto-Cruise / Reset to Trail Start (自动巡航 / 重置起点) |
| `O` / `N` | Cycle Outfit / Switch BGM Track (换装 / 切歌) |

### Mobile & Tablet (Touch)
- Rotate your device to **landscape** to enter the game.
- **Left thumb**: Fixed analog virtual joystick for smooth carving, sprint tuck, and braking.
- **Right thumb**: Hold-to-charge Ollie Jump ring, Flatland Butter / Air Grab, and Frontflip / Backflip buttons.

---

## 🚀 Quick Start / 本地运行

### Prerequisites
- Node.js `>= 18`
- npm `>= 9`
- *(Optional, for data/3D asset pipeline)* Python `>= 3.10` and Blender `>= 4.0`

### Development
```bash
git clone https://github.com/Answer42Answer/openski.git
cd openski
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### Production Build & Subpath Deployment
```bash
# Root deployment (e.g. Cloudflare Pages, Vercel, Netlify)
npm run build

# Subpath deployment (e.g. GitHub Pages at /openski/)
VITE_BASE_PATH=/openski/ npm run build
```

---

## 🤝 Contributing / 参与贡献

OpenSki welcomes contributions of all kinds—whether you are a skier who knows a local trail better than OSM, a GIS/DEM enthusiast, a 3D artist, or a Three.js/React engineer:

1. **Data Calibration & New Resorts**: Fix trail grades, lift alignments, elevations, or submit a brand-new ski resort anywhere in the world.
2. **3D Assets & Models**: Improve skier rigs, outerwear, gondolas/chairlifts, lodges, snow cannons, or terrain park features.
3. **Engine & UI Code**: Physics tuning, shaders, audio, performance optimization, internationalization (i18n), and global atlas UX.

- Read **[CONTRIBUTING.md](CONTRIBUTING.md)** for the contributor workflow and PR checklist.
- Read **[AGENTS.md](AGENTS.md)** for the full technical architecture, data schemas, coordinate conventions, and AI coding-agent guidelines.

---

## 📄 License

Released under the [MIT License](LICENSE).
