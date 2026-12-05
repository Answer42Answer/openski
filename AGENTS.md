# AGENTS.md — OpenSki Engineering & Contributor Guide

This document provides the architecture map, data conventions, invariants, and verification workflow for AI coding agents and human engineers contributing to **OpenSki**.

---

## 1. Project Overview & Stack

**OpenSki** is an open-source, browser-based 3D alpine ski & snowboard simulator built on real satellite Digital Elevation Models (DEM), calibrated trail & lift networks, and live weather telemetry. While Phase 1 covers all 10 major ski resorts in Xinjiang, the architecture is intended to scale across China and globally.

- **Frontend / Runtime**: React 18, TypeScript 5.7, Vite 6, Tailwind CSS 3, Three.js 0.172 (`lucide-react` for UI icons).
- **Offline Data & 3D Asset Pipeline**: Python scripts (`scripts/`) for satellite DEM fetching/encoding, trail/lift calibration, and Blender procedural `.glb` generation.
- **Deployment**: Static SPA deployed to GitHub Pages (`gh-pages` branch, subpath `/openski/`) or any static host (Cloudflare Pages, Vercel, Netlify).

---

## 2. Repository Map

```text
openski/
├── index.html                          # SPA entry, mobile viewport & meta tags
├── vite.config.ts                      # Vite config (`base: process.env.VITE_BASE_PATH || '/'`)
├── src/
│   ├── App.tsx                         # Top-level state machine (atlas <-> resort), audio & responsive wiring
│   ├── types.ts                        # Shared TypeScript interfaces for atlas, resorts, trails, lifts, telemetry
│   ├── utils/
│   │   └── assetUrl.ts                 # CRITICAL: BASE_URL subpath resolver for all public assets
│   ├── components/
│   │   ├── China3DMapHub.tsx           # 3D real-satellite relief atlas, SVG leader callouts, resort preview
│   │   ├── LandscapeGuard.tsx          # Mobile/tablet forced-landscape overlay & screen-orientation helper
│   │   ├── MobileTouchControls.tsx     # Dual-thumb virtual joystick & action buttons (touch/small screens only)
│   │   ├── SkiHUD.tsx                  # Speedometer, elevation, telemetry, desktop keyboard hint bar
│   │   ├── TopBar.tsx                  # Resort header, time-of-day, ride style, wardrobe, camera, audio controls
│   │   ├── TrailSidebar.tsx            # Trail/lift selector & resort info drawer
│   │   ├── Minimap.tsx                 # Live 2D tactical trail/lift/player minimap
│   │   └── PreviewControls.tsx         # Resort flyover/preview controls
│   └── engine/
│       ├── SkiEngine.ts                # Core Three.js scene, game loop, input orchestration, resort loader
│       ├── TerrainField.ts             # DEM height/normal sampling & bilinear interpolation
│       ├── ResortBuilder.ts            # Builds DEM mesh, 56 km outer vista, trails, chairlifts, lodges, trees
│       ├── SkiPhysics.ts               # Ski & snowboard carving physics, edge grip, braking, jumping
│       ├── SkiCharacterRig.ts          # Skier/snowboarder GLB rig animation & lean/carve articulation
│       ├── WardrobeSystem.ts           # Outerwear, helmet, goggles, skis/snowboard customization
│       ├── AtmosphereSystem.ts         # Real solar geometry, sky dome, fog, snow lighting presets
│       ├── AlpineAudio.ts              # Ambient BGM tracks + procedural snow-carving / wind soundscape
│       ├── ResortLiveData.ts           # Live Open-Meteo weather & snow telemetry fetcher
│       ├── CrowdSystem.ts              # AI background skiers on resort trails
│       ├── TerrainParkSystem.ts        # Rails, kickers, and park features
│       ├── SkiJumpSystem.ts            # Jump ramps & airtime scoring
│       ├── CollisionWorld.ts           # Spatial obstacle/boundary collision checks
│       ├── SnowVFX.ts                  # Snowfall, carving spray, and speed-line particles
│       ├── PBRTextures.ts              # Procedural snow/rock/wood PBR maps
│       └── PostFX.ts                   # Tone mapping & post-processing pipeline
├── public/
│   ├── data/
│   │   ├── china_atlas.json            # Atlas province geometry & resort registry
│   │   ├── china_relief_dem.bin        # 1024×768 baked uint16 relief elevation grid
│   │   ├── china_relief_albedo.png     # Baked satellite hillshade relief texture
│   │   └── resorts/<resort_id>/        # Per-resort real DEM, outer vista, trails, lifts, meta
│   ├── models/                         # Exported .glb 3D assets (skier, buildings, lift cabins, props)
│   └── audio/                          # Background music tracks
└── scripts/
    ├── calibrate_xinjiang_trails_and_lifts.py  # Data validation & calibration for trails/lifts
    ├── build_real_vistas_and_hq_atlas.py       # Z11 56 km outer vista DEM + high-res atlas builder
    ├── build_xinjiang_atlas_and_resorts.py     # Resort registry & Z14 DEM generator
    ├── build_china_relief_dem.py               # National relief DEM & hillshade baker
    └── build_*.py                              # Blender 3D asset generators
```

---

## 3. Critical Invariants (Do Not Break)

### 3.1 Always Use `assetUrl()` for Static Assets
Every runtime fetch or Three.js loader (`fetch`, `GLTFLoader`, `TextureLoader`, `Audio`) that loads from `public/` **must** wrap paths with `assetUrl(...)` from `src/utils/assetUrl.ts`:
```ts
import { assetUrl } from '../utils/assetUrl';

const res = await fetch(assetUrl('/data/china_atlas.json'));
const dataDir = assetUrl(resortMeta.dataDir); // e.g. "/openski/data/resorts/jiangjunshan"
```
Never pass a raw root-relative string like `'/data/...'` or `'/models/...'`, as it will 404 on subpath deployments such as GitHub Pages (`/openski/`).

### 3.2 Real-Data-First Modeling
- Terrain elevations, outer mountain vistas, trail geometry, lift lines, and weather/solar positions must be grounded in real satellite DEMs, OpenStreetMap / official resort data, and Open-Meteo telemetry.
- Do not replace real DEMs with arbitrary noise or exaggerate mountain heights beyond physically plausible scaling.

### 3.3 Coordinate & Orientation Conventions
- Three.js right-handed Y-up coordinate system (`+Y` = altitude in meters, `X/Z` = local tangent plane meters centered on the resort DEM origin).
- **Chairlifts / Gondolas**: Uphill-bound chairs must face **forward uphill** (note the `+ Math.PI` model yaw alignment in `ResortBuilder.ts` so riders face the summit rather than riding backwards).
- **Camera & Carving Comfort**: Steering yaw rate and camera roll damping in `SkiPhysics.ts` and `SkiEngine.ts` are tuned to prevent motion sickness; avoid abrupt per-frame camera snaps.

### 3.4 Responsive Device Input Rules
- **Desktop / Large non-touch screens**: Never render virtual joysticks. Show keyboard control hints in the bottom bar (`SkiHUD.tsx`).
- **Mobile / Tablet (touch or compact viewports)**: Enforce landscape orientation via `LandscapeGuard.tsx` and render `MobileTouchControls.tsx`.

### 3.5 Clean Audio Architecture
- Do not reintroduce continuous white-noise static hiss in `AlpineAudio.ts`. Keep ambient BGM clean and retain dynamic snow-carving friction sound tied to skier speed and edge angle.

---

## 4. Data Schema: Adding or Calibrating a Resort

Each playable resort lives under `public/data/resorts/<resort_id>/` and contains:
- `meta.json` — Resort name, coordinates (`lat`, `lon`), elevation bounds (`baseElev`, `summitElev`), DEM grid dimensions (`width`, `height`, `worldWidth`, `worldHeight`), default spawn point, and climate/sun metadata.
- `dem.bin` — Binary elevation grid sampled by `TerrainField.ts`.
- `outer_vista_dem.bin` — 56 km Z11 surrounding mountain range DEM for realistic horizon vistas.
- `trails.json` — Array of trails (`id`, `name`, `difficulty`: `beginner` | `intermediate` | `advanced` | `expert`, `width`, `points`: `[x, z][]`).
- `lifts.json` — Array of lifts (`id`, `name`, `type`: `gondola` | `chairlift` | `magic_carpet`, `points`: `[x, z][]`).

And is registered in `public/data/china_atlas.json` (which will evolve into a multi-region/global atlas registry as international resorts are added).

### Data Calibration Checklist
After modifying any trail or lift coordinates:
1. Run the calibration script to verify zero topology/elevation anomalies:
   ```bash
   python3 scripts/calibrate_xinjiang_trails_and_lifts.py
   ```
2. Verify in-browser that trails descend monotonically from summit/mid-station to base without floating or clipping into terrain, and that lift towers/chairs sit cleanly above the DEM.

---

## 5. Build, Test & Deployment Commands

Always run type-checking and production build before finishing a task:
```bash
# TypeScript check + Vite production build
npm run build

# Verify subpath build (GitHub Pages)
VITE_BASE_PATH=/openski/ npm run build
```

When deploying to GitHub Pages (`gh-pages` branch):
1. Build with `VITE_BASE_PATH=/openski/ npm run build`.
2. Ensure `dist/.nojekyll` exists so GitHub Pages serves all static files cleanly.
3. Push `dist/` contents to `gh-pages` and verify `HTTP 200` on `https://answer42answer.github.io/openski/` and `/openski/data/china_atlas.json`.

---

## 6. Guidelines for AI Coding Agents

- **Inspect before editing**: Read the relevant engine/component file and `src/types.ts` before proposing changes.
- **Keep assets lightweight**: GitHub enforces a 100 MB per-file limit; keep individual `.glb`, `.bin`, `.png`, and `.mp3` files compact (ideally `< 10 MB`).
- **Keep `raw_data/` out of git**: Raw downloaded tiles and temporary GIS files belong in `raw_data/` (already in `.gitignore`); only commit processed runtime assets in `public/data/`.
- **Do not break existing resorts**: When generalizing the atlas to new Chinese provinces or international regions, keep all 10 Xinjiang resorts loading and playable without regression.
