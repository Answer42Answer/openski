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

### 画质与性能

进入雪场后打开「设置 → 画质」，可以查看当前档位和最近约一秒的平均帧率。默认的「自动」会按设备能力和持续帧率调整渲染分辨率、阴影贴图和模型细节距离。手动选择「流畅」「均衡」「高清」「极致」后会固定档位，浏览器允许本地存储时会记住选择。手机端走直接渲染路径，桌面端保留后处理。

整备雪道附近保留原网格顶点的高度，桌面端把每格细分为 5 × 5，手机端为 4 × 4。近景绘制、雪板接触和地形拾取采用相同的三角形划分。远处按视距简化。索道的稀疏区间沿原线路根据地形补算支撑点。车厢和移动雪友按原曲线的弧长前进，预先计算每一段三次曲线的系数，避免每帧重复拟合。建筑采用原创近似模型，详见 [Blender 重建说明](public/models/CREDITS.md)。运行 `npm run test:render` 可离线检查地形接缝、档位切换、索道、雪痕与实例剔除。

主角的衣摆、两个袖肘和两条裤腿分别响应风、转弯和关节弯曲。每条袖子和裤腿各有 12 圈控制点，每圈按四个方向传递拉力，膝后和肘部的褶皱随关节的弯曲方向转动。单板手套上的缝线与皮革在 Blender 里按手指分组。前臂和小腿的控制点沿用现有骨骼，局部投影采用误差上限为 3.7 毫米的简化装备网格。桌面近景的主画面保留完整装备模型。外套和滑雪裤共用两套三角形索引，按投影误差切换。双板和单板的上衣与裤子在近景各有 38,576 个三角形，追拍时约 12,400 个。测试按静止姿势检查省略点到附近三角面的距离，限值为 3.6 毫米，运动中褶皱偏差会变化。转弯时，压刃角度、侧滑量和受力决定雪痕两侧碎雪的分布。碎雪和板痕共用一个循环缓冲区。

远山按高差分配三角面，优先保留山脊和沟壑。地形边界直接连接远山网格，沿用雪场边缘的顶点位置和法线。计算远山阴影时，桌面和手机分别从拼接后的网格取样到 1025 × 1025 和 513 × 513 的高度场。每个雪场还从简化前的两套原始高程提取坡向与沟谷凹凸，存到 1280 × 1280 的材质图中。中心 10.24 公里每 16 米取样一次，外围逐步放宽到约 127 米。在卫星判定为积雪的区域，还会结合拍摄时的太阳方位和局部明暗估计更细的坡向。单视角估计有误差，材质图只影响光照和岩面分布，滑行高度仍由地形决定。21 个雪场各有一份按本地投影对齐的冬季地表权重图。将军山的覆盖宽度为 33.28 公里，中心 10.24 公里每 10 米采样一次，外围逐渐变为每 35 米采样一次。其余 20 个雪场的覆盖宽度为 13.6 公里。它由 2025 至 2026 年的 Sentinel-2 数据离线估算，只影响材质，不能用来判断今天的雪况或积雪厚度。游戏只请求当前雪场的数据，解压失败时仍可用坡度和风向生成材质。雪道和野雪区使用不同的表面纹理。桌面近景会给人物和附近雪友单独计算阴影，视线贴近坡面时沿像素覆盖的长边采样。手机保留原有阴影核的权重，用四次硬件深度比较采样计算雪面阴影。高程、服装、雪面与岩石的来源和重建方式见 [素材说明](public/models/CREDITS.md)。

雪友分普通和密集两档测试。设置下文的 Chrome 与 puppeteer-core 路径后，运行 `node scripts/verify_guest_spacing.mjs http://127.0.0.1:4318/`，地址换成本机预览地址。每个雪场每档运行 1,200 个模拟步，记录最小水平间距、距离低于 1.2 米的帧数和建筑接触。人群测试测量雪友中心间距，无法排除不同雪友的雪杖、板尖等部件相交。将军山另测主角六组双板姿势，逐帧比较两支雪板完整轮廓在站姿坐标系下的横向间隙。

在同一环境运行 `POLES_ONLY=1 node scripts/verify_guest_spacing.mjs http://127.0.0.1:4318/ jiangjunshan`，可检查双板自动滑行及六组姿势下两根雪杖的轴线与裤腿三角面是否相交。测试使用渲染时的骨骼矩阵，并记录轴线到最近网格顶点的距离。未计算着色器增加的细小褶皱和杆身半径。

对比两版生产构建时，先在本地用不同端口启动两个根路径预览。按 `scripts/benchmark_motion.mjs` 文件开头的说明指定 Chrome 和 puppeteer-core 的位置，运行 `node scripts/benchmark_motion.mjs 4320 4318`。脚本按两种加载顺序测试追拍和近景，每批同步读取一次像素，排除预热和每次首批。所得毫秒数用于比较同机吞吐量。移动视口共享电脑的 GPU，手机发热、耗电和持续帧率仍需在真机测试。

游客在距离镜头约 14 米内会使用细分网格，手机端的切换距离约为 8.5 米。转弯、直立和摔倒姿势由同一组变形目标驱动。袖子从手腕连续延伸到肩头，手套四指沿着握姿弯曲，肩带按外套轮廓收窄。头盔通风口、雪镜和衬圈由 Blender 直接建模。桌面高画质开启环境光遮蔽后，14 个关节提供局部快门方向和位移，切换板型和镜头跳切时不沿用旧姿势。身边的游客、远处游客和等待区使用同一份模型下载数据。高画质桌面端在环境光遮蔽开启、绘制区不超过 320 万像素时保留上一帧颜色，1280×720 下额外占用约 7.03 MiB。近处窗户的向下反射光线会与高程图求交，再从上一帧取样。地面上的物体可能因高度差出现偏移。视野外的景物改用环境贴图与附近建筑轮廓近似，手机端只用这两种近似。

滑行时，双板分别在雪面留下轨迹，单板压刃会改变刻痕的宽度与位置。头盔、雪镜、背包、手套、硬壳雪靴与游客动作均可从 [建模脚本和材质来源](public/models/CREDITS.md) 重建。在支持网页振动的触屏设备上，可在设置里开启「滑行触感」，默认关闭。

建筑、台阶、索道站和城区按朝向阻挡滑行和跟随镜头。进入场地最后 24 米时，系统会提示转向，并逐渐削减朝外的速度。搭乘索道、自由拍摄和地图浏览使用独立镜头。离线检查还会覆盖高速碰撞、空中越网、出生点避障、边界和站内回转。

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

### Northeast China / 东北十场

[打开东北专区](https://answer42answer.github.io/openski/?region=northeast) · [各场海拔、线路及数据来源](docs/northeast.md)

已收录黑龙江、吉林和辽宁的 247 条滑行线路、43 条架空索道和 36 条魔毯。亚布力限阳光滑区，吉华长寿山按历史线路展示。

### Roadmap / 后续规划
- [x] **Phase 1**: Xinjiang full coverage (10 resorts, real DEM + outer vistas + calibrated trails/lifts + mobile landscape controls)
- [ ] **Phase 2**: Major China ski belts — Chongli (崇礼冬奥带), additional Northeast resorts (东北扩展), Qinling & Southwest (秦岭/川西/云南)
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
