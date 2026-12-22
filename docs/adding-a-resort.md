# Adding a Ski Resort (`scripts/add_resort.mjs`)

A contributor can onboard a playable, validated OpenSki resort in **one command** by supplying an `--id`, a `--name`, and either a geographic `--bbox` (`minLon,minLat,maxLon,maxLat`) or an `--osm-relation` (`relation/<id>` or `way/<id>`). **No TypeScript or shader edits are required.**

---

## 1. Quick Start (One Command, Zero Code Edits)

Prerequisites: **Node.js ≥ 20**, **FFmpeg** on `PATH` (used to encode `slopes.jpg`), and `npm install`. No Python virtualenv, GDAL, or Blender installation is needed.

### Option A — From a Bounding Box (`minLon,minLat,maxLon,maxLat`)

```bash
node scripts/add_resort.mjs \
  --id ch_zermatt \
  --name "采尔马特马特洪峰滑雪场" \
  --short-name "采尔马特" \
  --en "Zermatt Matterhorn" \
  --province "瓦莱州" \
  --region "瑞士阿尔卑斯" \
  --bbox 7.680,45.940,7.810,46.030 \
  --github your-handle
```

### Option B — From an OpenStreetMap Relation or Way ID

```bash
node scripts/add_resort.mjs \
  --id jp_hakuba_cortina \
  --name "白马科尔蒂纳滑雪场" \
  --en "Hakuba Cortina" \
  --osm-relation 12345678
```

### Preview & Verify

1. Start the dev server and open the deep link directly:
   ```bash
   npm run dev
   # Open http://localhost:5173/?resort=<id>
   ```
   (Pass `--featured` to `add_resort.mjs` to also pin the resort onto the curated national 3D relief map.)
2. Run the resort and facility validators:
   ```bash
   node scripts/validate_resorts.mjs <id> --fail-on-d
   node scripts/validate_facilities.mjs <id>
   ```

---

## 2. Pipeline Map: Active Steps vs. Obsolete Scripts

OpenSki's data pipeline accumulated overlapping regional batch scripts across Phase 1 (Xinjiang), Northeast China, China-100, and Japan. `scripts/add_resort.mjs` composes the canonical implementation for every layer while leaving historical scripts untouched in `scripts/`.

### Canonical 10-Layer Resort Pipeline

| Step | Output Layer(s) | Active Script / Module | Data Source & Role |
| :--- | :--- | :--- | :--- |
| **1. Raw Fetch & Cache** | Cached tiles, Overpass JSON, ERA5 JSON | `scripts/add_resort.mjs` (ports `fetch_china_100_sources.py` in pure Node) | Fetches AWS S3 Terrarium Z14 + Z11 DEM PNG tiles, Overpass OSM geometry (including `natural=wood`, `landuse=forest`, and `area=yes` pistes), and Open-Meteo ERA5 DJF climate. Reads `--raw-dir` strictly read-only. |
| **2. Inner DEM** | `heightmap.bin`, `terrain_meta.json` | `scripts/add_resort.mjs` | `1025×1025` uint16 Z14 DEM (`5.08–8.79 m/px`), 3×3 median void repair (`28 m`), Gaussian anti-banding (`σ = 1.35`), regional treeline bounds, and `winterCoverSize`. |
| **3. Outer Vista** | `outer_vista_dem.bin`, `outer_vista_meta.json`, `horizon.f32` | `scripts/add_resort.mjs` | `56 km × 56 km` Z11 surrounding mountain range (`1025×1025` float32 survey clamped `≥ 0.5 m` for coastal safety + `256×256` uint16 horizon fallback). |
| **4. Horizon RTIN Mesh** | `ridge_mesh.bin` | `scripts/build_ridge_mesh.mjs` | Right-Triangulated Irregular Network (`≤ 61,800` split budget) stitched water-tight to the inner DEM boundary (`RidgeMesh.stitchHorizon`). |
| **5. Multi-Scale Slopes** | `slopes.jpg` | `scripts/build_ridge_mesh.mjs --slopes` → `scripts/ridge_material.mjs` | `1280×1280` `yuvj444p` JPEG encoding east/south slope normals (R/G) and signed drainage/ridge openness (B) via FFmpeg. Optional Sentinel-2 snow shading deconvolution via `scripts/ridge_normals.py`. |
| **6. Trails, Lifts & City** | `resort_data.json`, `city_data.json`, `sources.json` | `scripts/add_resort.mjs` | Merges contiguous named OSM piste ways, resamples at `10 m`, enforces monotonic downhill descent via exact Pool-Adjacent-Violators isotonic regression (`≤ 3.95 m`), orients lifts uphill, deduplicates landmark IDs, and extracts 28 m piste-cleared buildings, roads, and rivers. |
| **7. Per-Point Trail Widths** | `trail.left[]`, `trail.right[]`, `widthProvenance` in `resort_data.json` | `scripts/measure_trail_widths.mjs` | Measures cleared half-widths from non-synthetic 10 m satellite land cover / OSM piste polygons when resolvable (`≥ 20 m` corridor), or infers terrain-bounded widths (`widthProvenance: "inferred"`) where imagery/DEM resolution is too coarse. Read directly by `src/engine/PisteEdges.ts`. |
| **8. Land-Cover Splat** | `terrain_splat.png` | `scripts/add_resort.mjs` | `1024×1024` RGBA PNG: `R` = variable `left`/`right` groomed piste mask, `G` = steep scree/rock (`> 28°`), `B` = OSM forest polygons + elevation treeline, `A` = buildings, roads, rivers, lakes. |
| **9. Winter Cover** | `winter_cover.bin` | `scripts/add_resort.mjs` (or optional `scripts/build_winter_cover.py` when Sentinel-2 L2A COGs are cached) | `1360×1360` gzipped uint8 (`10 m/px` over `13.6 km`) winter snow/canopy/rock bareness field (`0` reserved for invalid, `7..255` snow-to-bare ramp). Loaded dynamically by `src/engine/WinterCover.ts`. |
| **10. Registry, Facilities & Validation** | `china_atlas.json` / `japan_atlas.json`, optional `facilities.json` | `scripts/add_resort.mjs`, `scripts/validate_resorts.mjs`, `scripts/validate_facilities.mjs` | Registers the resort in atlas data without code edits, plans deterministic B-nets/poles/pads (`FacilityRules.ts`, see [resort-facilities.md](resort-facilities.md)), and grades completeness `A`–`D`. |

### Obsolete / Superseded Resort Scripts (Retained in `scripts/`, Do Not Delete)

| Script | Original Scope | Why Obsolete for New Resort Onboarding |
| :--- | :--- | :--- |
| `scripts/build_geo_data.py` | Phase 0 single-resort Jiangjunshan compiler | Hard-codes absolute local path `/Users/yim/Documents/VibeProject/雪场模拟` and Jiangjunshan-only parameters. Superseded by `add_resort.mjs`. |
| `scripts/build_xinjiang_atlas_and_resorts.py` | Phase 1 10-resort Xinjiang + initial `china_atlas.json` compiler | Hard-coded to 10 Xinjiang resorts without isotonic downhill regression or `ridge_mesh.bin`/`slopes.jpg`/`winter_cover.bin`. (`normalize_diff` logic ported into `add_resort.mjs`). |
| `scripts/build_hubei_shennongjia.py` | One-off Shennongjia builder | Single-resort wrapper around `build_xinjiang_atlas_and_resorts.py`; omitted outer horizon RTIN mesh and winter cover. |
| `scripts/build_real_vistas_and_hq_atlas.py` | Phase 1 Z11 `outer_vista_dem.bin` retrofitter for 10 Xinjiang resorts | Superseded by integrated Z11 `outer_vista_dem.bin` + `horizon.f32` + `build_ridge_mesh.mjs` step in `add_resort.mjs`. |
| `scripts/fix_qinggeli_resort.py` | One-off `qinggeli` B-zone bounding-box unclipping patch | Resort-specific historical data fix. |
| `scripts/verify_and_upgrade_11_resorts.py` | One-off migration adding `city_data.json` and sunset azimuths to first 11 resorts | Historical migration script; `add_resort.mjs` compiles `city_data.json` and spherical-astronomy sunset azimuths natively. |
| `scripts/calibrate_xinjiang_trails_and_lifts.py` | Forensic trail/lift re-tracing for the 10 Xinjiang resorts | Resort-specific overrides; its reusable `finalize_trail_metrics` helper is ported into `add_resort.mjs`. |
| `scripts/calibrate_china_flagships.py` | One-off Chongli ridge separation & lodge landmark patch | Historical batch patch; `add_resort.mjs` natively creates deduplicated `summit_lodge` and `base_lodge` landmarks. |
| `scripts/build_northeast.py` & `scripts/northeast_*.py` | 10-resort Northeast China batch builder (`cfg` dict, SciPy/Shapely/Rasterio) | Hard-coded to 10 Northeast resort IDs and manual `EXCLUDED`/`CORRECTIONS` way tables. |
| `scripts/fetch_china_100_sources.py` & `scripts/build_china_100_resorts.py` | 95-resort China batch fetcher & compiler (`raw_data/china100/manifest.json`) | Requires Python `numpy`/`Pillow`/`requests` and reads a fixed batch manifest (also assigned identical `landmark.id` to summit & base lodges). Superseded by pure-Node `add_resort.mjs`. |
| `scripts/build_japan_resorts.py` | 12-resort Japan batch fetcher & compiler (`JAPAN_RESORTS` list) | Hard-coded 12-resort batch script duplicating `build_china_100_resorts.py`. `add_resort.mjs` targets `japan_atlas.json` automatically for Japanese resorts. |
| `scripts/curate_china_100.py` & `scripts/build_china_all_ski_resorts.py` | One-off nationwide `plannedResorts` catalog builders (Zenodo/OpenSkiMap) | Catalog curation scripts, not per-resort builders. |
| `scripts/build_valley_streets.mjs` & `scripts/altay_light.py` | Jiangjunshan-specific extra valley streets & WorldDEM-30 horizon normal grid | One-off Altay flagship enhancements. |
| `scripts/verify_china_100.py` & `scripts/verify_northeast.py` | Regional Python sanity checkers | Superseded by `scripts/validate_resorts.mjs`, which audits all 128+ China & Japan resorts plus engine `fitSupports`, `PisteEdges`, `FacilityRules`, and `RidgeMesh.stitchHorizon`. |

*(Note: `scripts/build_aaa_*.py`, `scripts/build_v*.py`, `scripts/build_crowd.py`, `scripts/build_rider_kit.py`, `scripts/build_alpine_architecture.py`, `scripts/build_transport.py`, `scripts/build_coffee_shop.py`, and `scripts/generate_forest_atlas.mjs` are shared 3D asset/texture generators rather than per-resort scripts.)*

---

## 3. Data-Driven `WinterCover` (Zero Hard-Coded Resort Lists)

`src/engine/WinterCover.ts` previously kept a hard-coded 21-resort `coverSites` set and `site === 'jiangjunshan' ? 2048 : 1360`, omitting 95 China resorts and 12 Japan resorts that ship `winter_cover.bin` and causing `npm run test:render` to fail at `assert.ok(coverSites.has(id))`.

- Every resort's `terrain_meta.json` and registry entry in `public/data/china_atlas.json` / `public/data/japan_atlas.json` now carries `winterCoverSize` (`2048` for `jiangjunshan`'s wide nonlinear survey, `1360` for standard `13.6 km` `10 m/px` surveys).
- At runtime, `WinterCover.load(dir)` inspects the fetched `winter_cover.bin` payload directly (detecting RFC 1952 gzip magic bytes `0x1f 0x8b`, decompressing when needed, validating square dimension `N × N` with `N ≥ 64`, and registering `(site, N)` dynamically). If a resort omits `winter_cover.bin`, `WinterCover` retains the `1×1` neutral texture so terrain shading falls back cleanly to slope-based snow deposition.
- Under Vite SSR (`npm run test:render`), `WinterCover.ts` populates `coverSites` and `coverSize(id)` directly from `public/data/*_atlas.json` and `public/data/resorts/*/winter_cover.bin` without bundling atlas polygons into the browser build.

---

## 4. Per-Point Trail Widths (`left` / `right`), Provenance & Resolution Limits

`scripts/measure_trail_widths.mjs` (also invoked automatically by `scripts/add_resort.mjs`) writes per-vertex cleared half-widths and explicit provenance onto every trail in `resort_data.json`:

- `left: number[]` — half-width in metres to skier's left for each vertex in `trail.points` (`0.1 m` precision).
- `right: number[]` — half-width in metres to skier's right for each vertex in `trail.points` (`0.1 m` precision).
- `widthProvenance: "surveyed" | "sourced" | "inferred"` — never marks inferred profiles as surveyed (`"surveyed"` is reserved strictly for sub-metre ground/aerial engineering surveys, of which 0 exist in the current public dataset).
- `widthMethod: string` & `widthMeasuredRatio: number` (`0..1`) — records the exact measurement source or why available data was too coarse.

`src/engine/PisteEdges.ts` reads `trail.left` and `trail.right` directly when present, interpolating onto its `8 m` spatial grid while preserving hard DEM cliff/rock/building caps, inside-bend curvature bounds, and `enforceNonSelfCrossing`.

### Where Available Resolution Is Too Coarse to Measure Cleared Width

Across the **1,714 runs in all 128 resorts**, free global satellite and DEM layers have strict physical resolution limits that must be stated plainly rather than hidden:

1. **10 m / 20 m Optical & Land-Cover Rasters (`sentinel2_10m` on 11 resorts; `worldcover_10m` on 10 Northeast resorts — 453 runs total)**:
   - **Nyquist two-pixel floor (`20 m` full width / `10 m` half-width)**: Sentinel-2 L2A `B03`/`B08` and ESA WorldCover 2021 have **10 m/px** ground sampling (smoothed with `σ ≈ 1.0–1.2 px` → `±6–10 m` edge uncertainty), while Sentinel-2 `B11` (SWIR snow index) and `SCL` (scene classification) have **20 m/px** sampling (`σ ≈ 1.35 px` → `~27 m`). Any forest-cut trail narrower than **20 m** (`< 10 m` half-width, e.g. glade connectors or narrow traverses like Beidahu `D13` at `12 m`) spans fewer than two 10 m pixels and suffers mixed-pixel canopy bleed.
   - **Conifer shadow saturation in 20 m `SCL`**: On shaded north-facing conifer runs narrower than `~30–35 m` (for example several runs at `jl_songhuahu` and `jl_beidahu`), tree shadows prevent 20 m `SCL` from classifying snow (`SCL == 11`), leaving `winter_cover.bin` uniformly dark (`~0.75`) across both piste and forest.
   - **Open treeless alpine snowfields (`inferred_open_snow`)**: On high-alpine or steppe mountains above/outside dense forest (`jiangjunshan`, `kunlun`, upper bowls of `jikepulin` and `qinggeli`), both the groomed piste and the surrounding ungroomed hillside are continuous bright winter snow (`bare ≈ 0.03–0.25` over `100+ m`). Without `< 0.5 m` aerial orthophotography capable of resolving snowcat corduroy tracks, `10 m` spectral reflectance cannot see where grooming ends.
   - **Result on the 21 satellite resorts**: Only **16 wide forest/scree-bounded runs** resolve a clean `≥ 20 m` non-synthetic clearing jump along `≥ 35%` of their length (`widthProvenance: "sourced"`, `sentinel2_10m_clearing` or `worldcover_10m_clearing`), plus **35 runs** carry published operator/historic scalar mean widths (`widthSource: "operator" | "provincial report" | "historic report"`). All remaining runs are marked `widthProvenance: "inferred"` (`inferred_coarse_raster` or `inferred_open_snow`).

2. **1D OpenStreetMap Ways + AWS Terrarium Z14 DEM (`synthetic_osm_dem` on 107 China & Japan resorts — 1,261 runs total)**:
   - AWS Terrarium Z14 tiles are sampled onto a `6.25–10.16 m/px` mesh, but outside select national lidar patches their underlying global elevation source is **~30 m Copernicus GLO-30 / SRTM DEM**, which cannot resolve a `1–2 m` snowcat cut bank or tree line.
   - In these 107 resorts, pistes are mapped in OSM as 1D centreline ways without `width` tags or `area=yes` piste polygons, and both `terrain_splat.png` and `winter_cover.bin` had nominal `trail.width` synthetically punched out during build (`1 - inner_piste * 0.85`). Measuring those punched-out masks would be circular fake evidence. All **1,261 runs** therefore compute terrain-, cliff-, obstacle-, and junction-constrained `left`/`right` profiles and mark `widthProvenance: "inferred"` (`widthMethod: "inferred_dem_only"`).

---

## 5. Offline Dry-Run Proof (`hl_maoershan`)

To prove offline reproducibility without network access, `hl_maoershan` (Harbin Maoershan Alpine Ski Resort — 4 runs, 2 lifts, 1 building, 10 roads, 1 river) was rebuilt from read-only cached tiles, Overpass JSON, and ERA5 climate in `/Users/yim/Documents/VibeProject/雪场模拟/raw_data` into `/tmp/openski-dryrun` and compared against `public/data/resorts/hl_maoershan`:

```bash
node scripts/add_resort.mjs \
  --id hl_maoershan \
  --name "哈尔滨帽儿山高山滑雪场" \
  --short-name "帽儿山" \
  --en "Maoershan Ski Resort" \
  --province "黑龙江省" \
  --prefecture "哈尔滨市 · 尚志市" \
  --region "东北冰雪带" \
  --bbox 127.410147,45.226717,127.476503,45.273429 \
  --grid-size 513 \
  --dry-run --offline \
  --out-dir /tmp/openski-dryrun \
  --raw-dir /Users/yim/Documents/VibeProject/雪场模拟/raw_data \
  --compare public/data/resorts/hl_maoershan
```

### Rebuilt vs. Shipped Quantitative Comparison

| Metric | Rebuilt (`/tmp/openski-dryrun/hl_maoershan`) | Shipped (`public/data/resorts/hl_maoershan`) | Delta / Agreement |
| :--- | ---: | ---: | :--- |
| `worldSize` / `gridSize` | `5200 m` / `513×513` | `5200 m` / `513×513` | Exact match (`10.16 m/px`; default for new resorts is `1025×1025` = `5.08 m/px`) |
| `minElev` / `maxElev` | `242.0771 m` / `638.9318 m` | `242.0771 m` / `638.9318 m` | `0.0000 m` bounds delta |
| `heightmap.bin` RMSE / Max Diff | — | — | **RMSE `0.0004 m` (`0.4 mm`)**, Max `0.0061 m` (`1` uint16 LSB) |
| `ridge_mesh.bin` RTIN Vertices | `61,807` | `61,807` | Exact vertex budget match; `stitchHorizon = true` |
| `winter_cover.bin` Mean Abs Diff | `1360×1360` gzip | `1360×1360` gzip | `0.0001` (`0.01%`, variable-width piste edge vs. constant stroke) |
| Calibrated Trails (IDs & Elevs) | `4` (`332..638 m`) | `4` (`332..638 m`) | `4/4` OSM way IDs matched; `0` uphill runs |
| Calibrated Lifts | `2` (`1` gondola, `1` chair) | `2` (`1` gondola, `1` chair) | `2/2` OSM way IDs matched; `0` lifts below ground |
| City Context (Bldg / Road / River) | `1` / `10` / `1` | `1` / `10` / `1` | Exact match; `0` facility placements inside runs |
| Validator Completeness Grade | **B** | **B** | Playable & validated |

---

## 6. 128-Resort Completeness Validator (`scripts/validate_resorts.mjs`)

Run the full validator across all 128 shipped resorts at any time:

```bash
node scripts/validate_resorts.mjs
```

### Completeness Grade Rubric (`A`–`D`)

- **Grade `A` (Multi-Source Flagship)**: All 10 core layers + `sources.json` valid, `DEM ≤ 9.0 m/px`, `0` uphill runs, `0` lifts below ground, `0` facility intrusions, `≥ 5` runs, `≥ 2` lifts, `≥ 10` mapped buildings/roads, and either `≥ 35%` of runs carry direct width evidence (10 m satellite clearing or published operator/OSM widths) or sourced `facilities.json` + non-synthetic satellite winter cover.
- **Grade `B` (Validated Real-Data Resort)**: All 10 core layers valid, `DEM ≤ 10.5 m/px`, `0` severe uphill runs, `0` lifts below ground, `0` facility intrusions, and either (`sources.json` + `0` uphill runs + `≥ 4` runs + `≥ 2` lifts + `≥ 100 m` vertical drop + `≥ 5` buildings/roads) or (non-synthetic 10 m satellite winter cover with `≥ 1` width-evidenced run and `≥ 4` runs).
- **Grade `C` (Playable Baseline)**: All 10 core layers valid, stitched, and playable with `0` lifts below ground and `0` severe uphill climbs, but constrained by coarse/inferred widths on a smaller local hill (`< 4` runs, `< 2` lifts, `< 100 m` drop, or `< 5` surrounding OSM features), missing `sources.json`, or legacy minor non-isotonic DEM bumps (`0.5–2.13 m`).
- **Grade `D` (Actionable Defect)**: Missing/corrupt core layer, un-registered resort ID, severe uphill trail (`> 2.5 m` or net ascent), lift station or `fitSupports` runtime haul-rope carrier dipping below DEM ground (`sc_xiling` lift `781594378` and `jp_myoko_akakura` lift `394636687`), or facility placement inside a run.

### Summary Totals (128 Resorts)

- **Grades**: **A** = 2 · **B** = 68 · **C** = 56 · **D** = 2
- **Core runtime layers missing**: 0 / 128 resorts
- **Optional layers missing**: `sources.json` missing on 11 resorts; `facilities.json` missing on 125 resorts
- **DEM grid spacing**: 6.25 – 10.16 m/px (1025×1025 or 513×513 Z14 AWS Terrarium grid; underlying global source ~30 m Copernicus/SRTM)
- **Runs going uphill**: 49 / 1714 runs (0 severe > 2.5 m; 49 legacy minor DEM bumps 0.5–2.13 m across 10 early Phase-1 resorts; 0 across all 118 isotonic-calibrated resorts)
- **Lifts below ground**: 2 / 786 lifts (`jp_myoko_akakura` lift `394636687`, `sc_xiling` lift `781594378`)
- **Runs without direct width evidence**: 1663 / 1714 runs (97.0% marked `inferred` due to 10 m/20 m satellite or ~30 m DEM resolution limits)

| ID | Name | Region | Grade | DEM (m/px) | Runs | Lifts | Missing Layers (Core / Opt) | Uphill Runs | Lifts < Ground | Runs w/o Width Evidence |
| :--- | :--- | :--- | :---: | ---: | ---: | ---: | :--- | ---: | ---: | ---: |
| `baiyun` | 白云国际 | 新疆维吾尔自治区 | **B** | 7.42 | 9 | 4 | 0 (opt: sources, facilities) | 1 (+1.2m) | 0 | 8/9 |
| `bj_badaling` | 北京八达岭 | 北京市 | **B** | 10.16 | 5 | 4 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `bj_huaibei` | 北京怀北 | 北京市 | **B** | 10.16 | 13 | 9 | 0 (opt: facilities) | 0 | 0 | 13/13 |
| `bj_jingzhihu` | 静之湖 | 北京市 | **C** | 10.16 | 2 | 3 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `bj_jundushan` | 北京军都山 | 北京市 | **B** | 10.16 | 7 | 10 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `bj_nanshan` | 北京南山 | 北京市 | **B** | 6.25 | 27 | 17 | 0 (opt: facilities) | 0 | 0 | 27/27 |
| `bj_shijinglong` | 万科石京龙 | 北京市 | **B** | 10.16 | 10 | 7 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `bj_xishan` | 北京西山 | 北京市 | **B** | 10.16 | 7 | 7 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `bj_yanqing_alpine` | 延庆雪飞燕 | 北京市 | **B** | 8.20 | 15 | 11 | 0 (opt: facilities) | 0 | 0 | 15/15 |
| `bj_yunfoshan` | 北京云佛山 | 北京市 | **B** | 10.16 | 6 | 7 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `bj_yunju` | 云居滑雪场 | 北京市 | **C** | 10.16 | 6 | 1 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `bj_yuyang` | 北京渔阳 | 北京市 | **B** | 10.16 | 9 | 11 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `cq_maocaoba` | 奉节茅草坝 | 重庆市 | **C** | 10.16 | 4 | 3 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `cq_nantianghu` | 丰都南天湖 | 重庆市 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `cq_xiannushan` | 武隆仙女山 | 重庆市 | **C** | 10.16 | 3 | 5 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `gs_songmingyan` | 松鸣岩 | 甘肃省 | **C** | 10.16 | 6 | 1 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `gs_wushaoling` | 乌鞘岭 | 甘肃省 | **B** | 10.16 | 8 | 3 | 0 (opt: facilities) | 0 | 0 | 8/8 |
| `gs_xinglongshan` | 兰州兴隆山 | 甘肃省 | **C** | 10.16 | 6 | 5 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `gz_meihuashan` | 六盘水梅花山 | 贵州省 | **C** | 10.16 | 2 | 2 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `ha_funiushan` | 洛阳伏牛山 | 河南省 | **C** | 6.25 | 5 | 1 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `ha_songding` | 郑州嵩顶 | 河南省 | **B** | 10.16 | 11 | 4 | 0 (opt: facilities) | 0 | 0 | 11/11 |
| `he_duolemeidi` | 多乐美地 | 河北省 | **B** | 6.25 | 9 | 4 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `he_fulong` | 崇礼富龙 | 河北省 | **B** | 6.25 | 45 | 13 | 0 (opt: facilities) | 0 | 0 | 45/45 |
| `he_jinshanling` | 金山岭 | 河北省 | **C** | 6.25 | 19 | 2 | 0 (opt: facilities) | 0 | 0 | 19/19 |
| `he_langyashan` | 保定狼牙山 | 河北省 | **C** | 10.16 | 7 | 5 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `he_qishan` | 涞源七山 | 河北省 | **B** | 10.16 | 9 | 2 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `he_taiwu` | 崇礼太舞 | 河北省 | **B** | 8.20 | 23 | 9 | 0 (opt: facilities) | 0 | 0 | 23/23 |
| `he_wanlong` | 崇礼万龙 | 河北省 | **B** | 6.25 | 35 | 10 | 0 (opt: facilities) | 0 | 0 | 35/35 |
| `he_xueruyi` | 雪如意滑雪场 | 河北省 | **B** | 6.25 | 30 | 7 | 0 (opt: facilities) | 0 | 0 | 30/30 |
| `he_yinhe` | 崇礼银河 | 河北省 | **B** | 6.25 | 11 | 5 | 0 (opt: facilities) | 0 | 0 | 11/11 |
| `he_yunding` | 崇礼云顶 | 河北省 | **B** | 6.25 | 35 | 7 | 0 (opt: facilities) | 0 | 0 | 35/35 |
| `hl_jihua` | 吉华长寿山 | 黑龙江省 | **B** | 6.25 | 9 | 2 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `hl_maoershan` | 帽儿山 | 黑龙江省 | **B** | 10.16 | 4 | 2 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `hl_nianzishan` | 碾子山 | 黑龙江省 | **C** | 10.16 | 8 | 1 | 0 (opt: facilities) | 0 | 0 | 8/8 |
| `hl_pingshan` | 平山神鹿 | 黑龙江省 | **C** | 10.16 | 4 | 4 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `hl_weihushan` | 横道威虎山 | 黑龙江省 | **C** | 10.16 | 1 | 1 | 0 (opt: facilities) | 0 | 0 | 1/1 |
| `hl_yabuli` | 亚布力阳光 | 黑龙江省 | **B** | 6.25 | 17 | 6 | 0 (opt: facilities) | 0 | 0 | 16/17 |
| `jiangjunshan` | 将军山 | 新疆维吾尔自治区 | **C** | 8.20 | 32 | 15 | 0 (opt: sources) | 6 (+1.5m) | 0 | 32/32 |
| `jikepulin` | 禾木吉克普林 | 新疆维吾尔自治区 | **B** | 10.16 | 84 | 10 | 0 (opt: sources, facilities) | 15 (+2.1m) | 0 | 83/84 |
| `jl_beidahu` | 北大湖 | 吉林省 | **A** | 8.79 | 69 | 18 | 0 (opt: facilities) | 0 | 0 | 36/69 |
| `jl_changbaishan_heping` | 长白山和平 | 吉林省 | **C** | 10.16 | 5 | 3 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `jl_changbaishan_luneng` | 长白山华美胜地 | 吉林省 | **B** | 6.25 | 10 | 4 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `jl_changbaishan_wanda` | 长白山万达 | 吉林省 | **B** | 6.25 | 27 | 9 | 0 (opt: facilities) | 0 | 0 | 26/27 |
| `jl_lianhuashan` | 长春莲花山 | 吉林省 | **B** | 6.25 | 13 | 7 | 0 (opt: facilities) | 0 | 0 | 12/13 |
| `jl_mengdumei` | 延吉梦都美 | 吉林省 | **B** | 10.16 | 5 | 2 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `jl_miaoxiangshan` | 庙香山 | 吉林省 | **B** | 6.25 | 13 | 4 | 0 (opt: facilities) | 0 | 0 | 13/13 |
| `jl_songhuahu` | 松花湖 | 吉林省 | **A** | 6.25 | 51 | 15 | 0 | 0 | 0 | 51/51 |
| `jl_tiandingshan` | 长春天定山 | 吉林省 | **C** | 10.16 | 13 | 5 | 0 (opt: facilities) | 0 | 0 | 13/13 |
| `jl_wanfeng` | 万峰通化 | 吉林省 | **B** | 6.25 | 29 | 9 | 0 (opt: facilities) | 0 | 0 | 29/29 |
| `jp_appi_kogen` | 安比高原 Appi | 岩手县 | **B** | 6.25 | 29 | 8 | 0 (opt: facilities) | 0 | 0 | 29/29 |
| `jp_furano` | 富良野 Furano | 北海道 | **B** | 6.25 | 39 | 10 | 0 (opt: facilities) | 0 | 0 | 39/39 |
| `jp_hakuba_goryu` | 白马五龙/47 | 长野县 | **B** | 6.25 | 32 | 17 | 0 (opt: facilities) | 0 | 0 | 32/32 |
| `jp_hakuba_happo` | 白马八方尾根 | 长野县 | **B** | 6.25 | 48 | 26 | 0 (opt: facilities) | 0 | 0 | 48/48 |
| `jp_kiroro` | 喜乐乐 Kiroro | 北海道 | **B** | 6.25 | 26 | 10 | 0 (opt: facilities) | 0 | 0 | 26/26 |
| `jp_myoko_akakura` | 妙高赤仓 | 新潟县 | **D** | 6.25 | 48 | 26 | 0 (opt: facilities) | 0 | 1 | 48/48 |
| `jp_niseko` | 二世谷 Niseko | 北海道 | **B** | 8.20 | 55 | 28 | 0 | 0 | 0 | 55/55 |
| `jp_nozawa_onsen` | 野泽温泉 | 长野县 | **B** | 6.25 | 50 | 17 | 0 (opt: facilities) | 0 | 0 | 50/50 |
| `jp_rusutsu` | 留寿都 Rusutsu | 北海道 | **B** | 8.59 | 37 | 18 | 0 (opt: facilities) | 0 | 0 | 37/37 |
| `jp_shiga_kogen` | 志贺高原 | 长野县 | **B** | 7.81 | 55 | 28 | 0 (opt: facilities) | 0 | 0 | 55/55 |
| `jp_tomamu` | 星野 TOMAMU | 北海道 | **B** | 6.25 | 33 | 9 | 0 (opt: facilities) | 0 | 0 | 33/33 |
| `jp_zao_onsen` | 藏王温泉 · 树冰 | 山形县 | **B** | 7.03 | 55 | 28 | 0 (opt: facilities) | 0 | 0 | 55/55 |
| `koktokay` | 可可托海 | 新疆维吾尔自治区 | **B** | 10.16 | 31 | 9 | 0 (opt: sources, facilities) | 10 (+2.1m) | 0 | 30/31 |
| `kunlun` | 昆仑山七星雪 | 新疆维吾尔自治区 | **C** | 7.42 | 6 | 3 | 0 (opt: sources, facilities) | 0 | 0 | 6/6 |
| `ln_anbo` | 大连安波 | 辽宁省 | **C** | 10.16 | 3 | 2 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `ln_baiqingzhai` | 沈阳白清寨 | 辽宁省 | **C** | 10.16 | 7 | 5 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `ln_dongbeiya` | 沈阳东北亚 | 辽宁省 | **B** | 6.25 | 10 | 6 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `ln_gongchangling` | 弓长岭 | 辽宁省 | **C** | 10.16 | 11 | 1 | 0 (opt: facilities) | 0 | 0 | 11/11 |
| `ln_guaipo` | 沈阳怪坡 | 辽宁省 | **C** | 10.16 | 9 | 5 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `ln_hejiagou` | 营口何家沟 | 辽宁省 | **B** | 10.16 | 6 | 6 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `ln_tianqiaogou` | 天桥沟 | 辽宁省 | **B** | 10.16 | 4 | 4 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `nalati` | 伊犁那拉提 | 新疆维吾尔自治区 | **B** | 8.20 | 6 | 5 | 0 (opt: sources, facilities) | 1 (+1.8m) | 0 | 5/6 |
| `nm_daihai` | 岱海滑雪场 | 内蒙古自治区 | **C** | 10.16 | 10 | 4 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `nm_mazongshan` | 马鬃山 | 内蒙古自治区 | **B** | 10.16 | 13 | 6 | 0 (opt: facilities) | 0 | 0 | 13/13 |
| `nm_meilingu` | 赤峰美林谷 | 内蒙古自治区 | **B** | 8.20 | 13 | 3 | 0 (opt: facilities) | 0 | 0 | 13/13 |
| `nm_zhalantun` | 扎兰屯金龙山 | 内蒙古自治区 | **B** | 6.25 | 17 | 4 | 0 (opt: facilities) | 0 | 0 | 17/17 |
| `oskm_116` | 兰州凤凰岭 | 甘肃省 | **B** | 10.16 | 10 | 7 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `oskm_289` | 万龙八易 | 北京市 | **C** | 10.16 | 5 | 2 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `osm_op_1157802711` | 大青山太伟 | 内蒙古自治区 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1291648706` | 吉雪 | 吉林省 | **B** | 10.16 | 9 | 6 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `osm_op_1291648924` | 铭山绿洲 | 吉林省 | **C** | 10.16 | 2 | 4 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `osm_op_13323622901` | 黑河红河谷 | 黑龙江省 | **C** | 10.16 | 3 | 1 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_13372378601` | 圣洁摇篮山 | 黑龙江省 | **B** | 10.16 | 9 | 4 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `osm_op_1348663609` | 鞍山千山 | 辽宁省 | **B** | 10.16 | 4 | 2 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `osm_op_1348664235` | 黄家沟 | 辽宁省 | **C** | 10.16 | 10 | 6 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `osm_op_1354190074` | 林海滑雪场 | 辽宁省 | **B** | 10.16 | 5 | 3 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `osm_op_1355944517` | 恩施绿葱坡 | 湖北省 | **B** | 10.16 | 6 | 3 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `osm_op_1355950600` | 山东林山 | 山东省 | **B** | 10.16 | 5 | 4 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `osm_op_1356118537` | 晋公山 | 陕西省 | **C** | 10.16 | 2 | 3 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `osm_op_1358324557` | 大连铭湖 | 辽宁省 | **C** | 10.16 | 4 | 4 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `osm_op_1358334968` | 济南九顶塔 | 山东省 | **C** | 10.16 | 3 | 2 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1358527462` | 突泉滑雪场 | 内蒙古自治区 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1358528280` | 霍林河 | 内蒙古自治区 | **C** | 10.16 | 2 | 1 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `osm_op_1358528642` | 集宁察汗营 | 内蒙古自治区 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1358532035` | 甘肃陇东 | 甘肃省 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1358534867` | 黄河石林 | 甘肃省 | **C** | 10.16 | 5 | 4 | 0 (opt: facilities) | 0 | 0 | 5/5 |
| `osm_op_1359436479` | 山东蓝溪 | 山东省 | **C** | 10.16 | 3 | 2 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1359795810` | 浙江磐安 | 浙江省 | **C** | 10.16 | 3 | 4 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_1359799542` | 五家山 | 吉林省 | **C** | 10.16 | 3 | 3 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `osm_op_526640325` | 京东玉龙湾 | 河北省 | **C** | 10.16 | 11 | 6 | 0 (opt: facilities) | 0 | 0 | 11/11 |
| `osm_op_536749985` | 兰州龙山 | 甘肃省 | **B** | 10.16 | 7 | 5 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `osm_op_920010506` | 崇礼长城岭 | 河北省 | **B** | 10.16 | 7 | 4 | 0 (opt: facilities) | 0 | 0 | 7/7 |
| `osm_op_9297847829` | 巴尔鲁克 | 新疆维吾尔自治区 | **C** | 10.16 | 1 | 2 | 0 (opt: facilities) | 0 | 0 | 1/1 |
| `osm_op_9411724131` | 祁连山 | 甘肃省 | **C** | 10.16 | 1 | 2 | 0 (opt: facilities) | 0 | 0 | 1/1 |
| `qh_yaozigou` | 西宁鹞子沟 | 青海省 | **C** | 10.16 | 6 | 4 | 0 (opt: facilities) | 0 | 0 | 6/6 |
| `qinggeli` | 青格里狼山 | 新疆维吾尔自治区 | **B** | 7.81 | 10 | 3 | 0 (opt: sources, facilities) | 4 (+1.5m) | 0 | 9/10 |
| `sayram` | 赛里木湖 | 新疆维吾尔自治区 | **B** | 9.38 | 7 | 5 | 0 (opt: sources, facilities) | 3 (+1.1m) | 0 | 2/7 |
| `sc_qiangrengu` | 羌人谷 | 四川省 | **B** | 10.16 | 10 | 2 | 0 (opt: facilities) | 0 | 0 | 10/10 |
| `sc_taiziling` | 太子岭 | 四川省 | **B** | 6.25 | 9 | 10 | 0 (opt: facilities) | 0 | 0 | 9/9 |
| `sc_wanggangping` | 王岗坪 | 四川省 | **C** | 10.16 | 2 | 2 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `sc_xiling` | 西岭雪山 | 四川省 | **D** | 6.25 | 11 | 4 | 0 (opt: facilities) | 0 | 1 | 11/11 |
| `sc_zhegushan` | 鹧鸪山 | 四川省 | **C** | 10.16 | 3 | 5 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `sd_culaishan` | 泰安徂徕山 | 山东省 | **C** | 10.16 | 3 | 2 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `sd_jinshan_qd` | 青岛金山 | 山东省 | **C** | 10.16 | 4 | 1 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `shennongjia` | 神农架国际 | 湖北省 | **B** | 6.84 | 5 | 3 | 0 (opt: sources, facilities) | 3 (+1.7m) | 0 | 3/5 |
| `silkroad` | 丝绸之路 | 新疆维吾尔自治区 | **B** | 8.20 | 8 | 8 | 0 (opt: sources, facilities) | 3 (+1.5m) | 0 | 6/8 |
| `sn_aoshan` | 太白鳌山 | 陕西省 | **B** | 6.25 | 19 | 6 | 0 (opt: facilities) | 0 | 0 | 19/19 |
| `sn_yanan` | 延安国际 | 陕西省 | **C** | 10.16 | 2 | 4 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `sx_datong_wanlong` | 大同万龙 | 山西省 | **B** | 10.16 | 14 | 3 | 0 (opt: facilities) | 0 | 0 | 14/14 |
| `tianchi` | 天山天池 | 新疆维吾尔自治区 | **B** | 7.42 | 7 | 6 | 0 (opt: sources, facilities) | 3 (+1.7m) | 0 | 6/7 |
| `tj_yulong` | 蓟州玉龙 | 天津市 | **C** | 10.16 | 4 | 4 | 0 (opt: facilities) | 0 | 0 | 4/4 |
| `xj_songshutang` | 松树塘 | 新疆维吾尔自治区 | **C** | 10.16 | 1 | 1 | 0 (opt: facilities) | 0 | 0 | 1/1 |
| `yn_dahai` | 大海草山 | 云南省 | **C** | 10.16 | 2 | 3 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `yn_shika` | 石卡雪山 | 云南省 | **C** | 10.16 | 2 | 2 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `zj_damingshan` | 临安大明山 | 浙江省 | **C** | 10.16 | 2 | 5 | 0 (opt: facilities) | 0 | 0 | 2/2 |
| `zj_shengxianli` | 桐庐生仙里 | 浙江省 | **C** | 10.16 | 3 | 5 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `zj_yuncao` | 安吉云上草原 | 浙江省 | **C** | 6.25 | 3 | 7 | 0 (opt: facilities) | 0 | 0 | 3/3 |
| `zn_195` | 集宁雪场 | 内蒙古自治区 | **B** | 10.16 | 8 | 6 | 0 (opt: facilities) | 0 | 0 | 8/8 |
| `zn_457` | 大连欢乐雪世界 | 辽宁省 | **C** | 10.16 | 3 | 2 | 0 (opt: facilities) | 0 | 0 | 3/3 |
