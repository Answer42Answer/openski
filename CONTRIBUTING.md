# Contributing to OpenSki ⛷️

Thank you for your interest in contributing to **OpenSki**!  
Whether you are a skier familiar with a local mountain, a GIS/data contributor, a 3D artist, or a web/graphics developer, we would love your help turning OpenSki into the best open-source 3D global ski resort simulator.

感谢你关注并参与 **OpenSki** 开源项目！无论你是熟悉某座雪场的雪友、地理数据爱好者、3D 建模师，还是前端/图形学开发者，都非常欢迎一起完善全球实景滑雪场数据与引擎。

---

## Ways to Contribute / 参与方式

### 1. Calibrate & Correct Resort Data / 订正雪场数据
Have you skied a resort in OpenSki and noticed a trail name, difficulty grade, lift alignment, or base/summit elevation that can be more accurate?
- Resort data lives in `public/data/resorts/<resort_id>/` (`meta.json`, `trails.json`, `lifts.json`).
- Open an Issue with the resort name, trail/lift name, and a reference (official piste map, satellite view, or OpenStreetMap link), **or** submit a Pull Request directly!

### 2. Add a New Ski Resort (China or Global!) / 新增雪场（全国及全球）
We are actively expanding beyond Xinjiang to cover:
- **China**: Chongli (崇礼), Jilin/Heilongjiang (东北), Sichuan/Yunnan/Shaanxi (西南/秦岭)
- **Global**: Japan (Hokkaido, Nagano), European Alps (France, Switzerland, Austria, Italy), North America (Rockies, Whistler, Tahoe), and Southern Hemisphere.

To add a resort:
1. Prepare real satellite DEM data (`heightmap.bin` + 56 km `outer_vista_dem.bin`), `terrain_meta.json`, `outer_vista_meta.json`, `terrain_splat.png`, `resort_data.json`, and `city_data.json` under `public/data/resorts/<resort_id>/` (see `scripts/build_hubei_shennongjia.py`, `scripts/build_xinjiang_atlas_and_resorts.py`, and `AGENTS.md` for the exact pipeline).
2. Register the resort in `public/data/china_atlas.json` (moving it from `plannedResorts` into `activeResorts` if already cataloged).
3. Verify trails and lifts with zero anomalies (`uphill_steps=0`, `max_off_dem<2.5m`, `pylons_below_dem=0`) and test skiing down the main runs in `npm run dev`.

> **★ First-Lighter Contributor Easter Egg / 首亮贡献者荣誉彩蛋**  
> Whoever is the **first contributor to light up a new ski resort** — and passes strict maintainer review (real satellite DEM, accurate OSM/official trails & lifts, clean topology, zero terrain clipping, and smooth playability) — gets their **GitHub ID permanently engraved** inside that ski resort across:
> - The **3D Summit Start Arch signboard** right in front of every skier dropping in (`★ LIT BY @YourGitHubID`)
> - The **3D National Atlas resort showcase card** & **Loading screen**
> - The **In-Resort TopBar badge** linking directly to your GitHub profile!
>
> *(Note: Low-effort, synthetic-terrain, or uncalibrated submissions will not be merged — quality comes first so every lit mountain feels authentic!)*

### 3. 3D Models & Visual Assets / 3D 模型与视觉资产
- Blender generator scripts live in `scripts/` and export `.glb` assets to `public/models/`.
- Contributions welcome for: chairlift/gondola variants, alpine lodges, snowcats, snow cannons, trees/rocks for different biomes, and skier/snowboarder outfits.
- Please keep individual `.glb` files lightweight and web-optimized (ideally `< 5 MB`).

### 4. Engine, Physics & UI Engineering / 代码与引擎贡献
- Core 3D engine: `src/engine/` (Three.js, physics, audio, VFX, atmosphere, AI crowd).
- UI & responsive controls: `src/components/` (React + Tailwind CSS).
- Please read [AGENTS.md](AGENTS.md) before making architectural changes.

---

## Pull Request Checklist / 提交 PR 前检查清单

- [ ] **Asset paths**: All runtime loads from `public/` use `assetUrl(...)` from `src/utils/assetUrl.ts` (no hardcoded root-relative `/data/...` paths).
- [ ] **Type-check & Build**: `npm run build` passes with zero TypeScript or Vite errors.
- [ ] **Subpath compatibility**: `VITE_BASE_PATH=/openski/ npm run build` builds cleanly.
- [ ] **Data sanity**: If you edited trail/lift data, calibration checks report zero anomalies and trails/lifts align with the DEM in-browser.
- [ ] **Visual proof**: Include a brief description (and a screenshot or short clip if changing visuals, UI, or resort data) in your PR.

---

## Code of Conduct

Be kind, constructive, and respectful to fellow skiers and contributors. Happy carving! ❄️
