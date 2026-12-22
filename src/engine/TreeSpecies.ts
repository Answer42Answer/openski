import * as THREE from 'three';

/**
 * Botanical species catalog, inferred regional biogeography table, and procedural
 * 3D multi-silhouette winter tree geometry builder (Near & Mid LODs).
 *
 * Every species builds:
 * - Real 3D tapered trunk + root flare (extending -0.65 m below grade so steep slopes never expose roots)
 * - Real 3D primary & secondary branch structure mapped to species-specific bark strips
 * - Curved 3D V-folded / arched botanical needle or winter twig spray cards (NO cones, NO solid white slabs)
 * - 4 genuinely distinct architectural silhouettes (S0..S3) per species via morph deltas + branch topology bitmasks
 */

export type SpeciesId = 'spruce' | 'korean_pine' | 'fir' | 'larch' | 'birch' | 'oak';

export type BirchStyle = 'white' | 'erman';

export type BiomeId =
  | 'northeast_china'
  | 'altay'
  | 'tianshan'
  | 'hokkaido'
  | 'honshu'
  | 'north_china'
  | 'southwest_alpine'
  | 'central_temperate';

export interface SpeciesElevationWeight {
  species: SpeciesId;
  /** Base weight in the lower half of the treeline belt. */
  lowWeight: number;
  /** Base weight in the upper half of the treeline belt. */
  highWeight: number;
  /** Aspect bias: > 0 favors cool north-facing slopes; < 0 favors sunny south-facing slopes. */
  northBias: number;
  /** Minimum elevation (m) where this species appears (optional). */
  minElevM?: number;
  /** Maximum elevation (m) where this species appears (optional). */
  maxElevM?: number;
}

export interface RegionalBiome {
  id: BiomeId;
  label: string;
  /** Explicitly marked inferred: biogeographic model derived from lat/lon/elevation, not tree-by-tree survey. */
  source: 'inferred';
  reasoning: string;
  activeSpecies: readonly SpeciesId[];
  weights: readonly SpeciesElevationWeight[];
  birchStyle: BirchStyle;
  /** Regional winter branch-snow load multiplier (e.g., maritime Japow > continental Altay). */
  snowLoadBias: number;
  /** Average tree height multiplier for regional timber stature. */
  heightScale: number;
}

export interface SpeciesMeta {
  id: SpeciesId;
  commonName: string;
  scientificName: string;
  evergreen: boolean;
  /** Typical mature base height of geometry in meters (instances scale ~0.42..1.42x). */
  baseHeight: number;
  /** Typical mature crown radius in meters (for canopy shadow & spacing). */
  crownRadius: number;
  /** Base trunk collision radius at 1.0 scale in meters (trunk radius only!). */
  trunkRadius: number;
  /** Canopy optical opacity for district/aerial ground shade & baked shadows. */
  canopyOpacity: number;
  /** Bark strip index in Row 0 of forest_atlas_albedo.webp (0..7). */
  barkStrip: number;
  /** Primary & secondary foliage/twig card tiles (col, row) in 4x4 grid (row 1..3 from top). */
  cardA: readonly [number, number];
  cardB: readonly [number, number];
  /** Default snow-holding tendency on upper branches (0..1). */
  snowAffinity: number;
}

export const SPECIES_META: Record<SpeciesId, SpeciesMeta> = {
  spruce: {
    id: 'spruce',
    commonName: 'Spruce (Jezo / Siberian / Schrenk)',
    scientificName: 'Picea jezoensis / obovata / schrenkiana',
    evergreen: true,
    baseHeight: 13.8,
    crownRadius: 3.15,
    trunkRadius: 0.25,
    canopyOpacity: 0.84,
    barkStrip: 0,
    cardA: [0, 1],
    cardB: [1, 1],
    snowAffinity: 0.78,
  },
  korean_pine: {
    id: 'korean_pine',
    commonName: 'Korean Pine',
    scientificName: 'Pinus koraiensis',
    evergreen: true,
    baseHeight: 14.4,
    crownRadius: 4.15,
    trunkRadius: 0.32,
    canopyOpacity: 0.82,
    barkStrip: 1,
    cardA: [2, 1],
    cardB: [3, 1],
    snowAffinity: 0.74,
  },
  fir: {
    id: 'fir',
    commonName: 'Sakhalin / Maries Fir',
    scientificName: 'Abies sachalinensis / mariesii',
    evergreen: true,
    baseHeight: 13.2,
    crownRadius: 3.55,
    trunkRadius: 0.28,
    canopyOpacity: 0.88,
    barkStrip: 2,
    cardA: [0, 2],
    cardB: [1, 2],
    snowAffinity: 0.94,
  },
  larch: {
    id: 'larch',
    commonName: 'Siberian / Changbai Larch (Bare Winter)',
    scientificName: 'Larix sibirica / olgensis',
    evergreen: false,
    baseHeight: 14.0,
    crownRadius: 3.10,
    trunkRadius: 0.25,
    canopyOpacity: 0.44,
    barkStrip: 3,
    cardA: [2, 2],
    cardB: [3, 2],
    snowAffinity: 0.30,
  },
  birch: {
    id: 'birch',
    commonName: 'Asian White / Erman Birch (Bare Winter)',
    scientificName: 'Betula platyphylla / ermanii',
    evergreen: false,
    baseHeight: 12.2,
    crownRadius: 3.40,
    trunkRadius: 0.21,
    canopyOpacity: 0.38,
    barkStrip: 4,
    cardA: [0, 3],
    cardB: [1, 3],
    snowAffinity: 0.26,
  },
  oak: {
    id: 'oak',
    commonName: 'Mongolian Oak (Bare Winter)',
    scientificName: 'Quercus mongolica',
    evergreen: false,
    baseHeight: 11.4,
    crownRadius: 4.10,
    trunkRadius: 0.32,
    canopyOpacity: 0.48,
    barkStrip: 6,
    cardA: [2, 3],
    cardB: [3, 3],
    snowAffinity: 0.32,
  },
};

/**
 * Inferred regional biome table keyed by geographic region (latitude, longitude, elevation).
 * All species compositions are biogeographically inferred (not ground-surveyed per tree).
 */
export const REGIONAL_BIOMES: Record<BiomeId, RegionalBiome> = {
  northeast_china: {
    id: 'northeast_china',
    label: 'Northeast China Mixed Broadleaf-Conifer (Changbai / Songhua Lake / Yabuli)',
    source: 'inferred',
    reasoning:
      'Lat 38.5–54°N, Lon 120.5–136°E: classic Changbai / Lesser Khingan winter mixed forest — bare Mongolian oak, Asian white birch, and Changbai/Dahurian larch mixed with evergreen Korean pine and Jezo spruce.',
    activeSpecies: ['birch', 'oak', 'larch', 'korean_pine', 'spruce'],
    weights: [
      { species: 'oak',         lowWeight: 0.27, highWeight: 0.08, northBias: -0.38 },
      { species: 'birch',       lowWeight: 0.24, highWeight: 0.20, northBias: -0.15 },
      { species: 'larch',       lowWeight: 0.14, highWeight: 0.22, northBias: -0.05 },
      { species: 'korean_pine', lowWeight: 0.22, highWeight: 0.20, northBias: 0.24 },
      { species: 'spruce',      lowWeight: 0.13, highWeight: 0.30, northBias: 0.36 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.86,
    heightScale: 1.02,
  },
  altay: {
    id: 'altay',
    label: 'Altay Continental Taiga (Jiangjunshan / Jikepulin / Koktokay)',
    source: 'inferred',
    reasoning:
      'Lat ≥ 45.5°N, Lon < 100°E: dry continental Siberian montane taiga — winter-bare Siberian larch on warmer/mid slopes and narrow Siberian spruce in cooler north draws, with trace white birch only in sheltered valley bottoms.',
    activeSpecies: ['larch', 'spruce', 'birch'],
    weights: [
      { species: 'larch',  lowWeight: 0.50, highWeight: 0.56, northBias: -0.22 },
      { species: 'spruce', lowWeight: 0.38, highWeight: 0.44, northBias: 0.34 },
      { species: 'birch',  lowWeight: 0.12, highWeight: 0.00, northBias: -0.10, maxElevM: 1220 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.78,
    heightScale: 0.98,
  },
  tianshan: {
    id: 'tianshan',
    label: 'Tianshan Subalpine Conifer Belt (Silk Road / Tianchi / Nalati)',
    source: 'inferred',
    reasoning:
      'Lat < 45.5°N, Lon < 100°E: Tianshan montane belt dominated by tall narrow Schrenk spruce on north slopes with minor Siberian larch on drier sunlit aspects.',
    activeSpecies: ['spruce', 'larch'],
    weights: [
      { species: 'spruce', lowWeight: 0.78, highWeight: 0.86, northBias: 0.30 },
      { species: 'larch',  lowWeight: 0.22, highWeight: 0.14, northBias: -0.25 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.80,
    heightScale: 1.05,
  },
  hokkaido: {
    id: 'hokkaido',
    label: 'Hokkaido Maritime Snow Forest (Niseko / Furano / Rusutsu / Kiroro)',
    source: 'inferred',
    reasoning:
      'Lat ≥ 41.2°N, Lon ≥ 138°E: heavy Sea-of-Japan powder belt — iconic Erman birch glades mixed with snow-laden Sakhalin fir and minor Jezo spruce.',
    activeSpecies: ['birch', 'fir', 'spruce'],
    weights: [
      { species: 'birch',  lowWeight: 0.48, highWeight: 0.56, northBias: -0.18 },
      { species: 'fir',    lowWeight: 0.38, highWeight: 0.34, northBias: 0.24 },
      { species: 'spruce', lowWeight: 0.14, highWeight: 0.10, northBias: 0.18 },
    ],
    birchStyle: 'erman',
    snowLoadBias: 1.18,
    heightScale: 0.96,
  },
  honshu: {
    id: 'honshu',
    label: 'Honshu Subalpine Snow Belt (Zao / Shiga Kogen / Hakuba / Appi)',
    source: 'inferred',
    reasoning:
      'Lat < 41.2°N, Lon ≥ 134°E: Tohoku & Japanese Alps subalpine forest — Maries fir (forming Juhyo snow monsters on exposed ridges at Zao/Shiga) and Erman birch, with deciduous oak at lower valley elevations.',
    activeSpecies: ['fir', 'birch', 'oak'],
    weights: [
      { species: 'fir',   lowWeight: 0.40, highWeight: 0.62, northBias: 0.26 },
      { species: 'birch', lowWeight: 0.38, highWeight: 0.36, northBias: -0.10 },
      { species: 'oak',   lowWeight: 0.22, highWeight: 0.02, northBias: -0.32, maxElevM: 1200 },
    ],
    birchStyle: 'erman',
    snowLoadBias: 1.12,
    heightScale: 0.94,
  },
  north_china: {
    id: 'north_china',
    label: 'North China Montane Forest (Chongli / Beijing / Inner Mongolia)',
    source: 'inferred',
    reasoning:
      'Lat 36–44°N, Lon 100–120.5°E: Yanshan / Yinshan / Taihang winter hills — bare North China larch and white birch groves mixed with spruce and lower-slope oak.',
    activeSpecies: ['larch', 'birch', 'spruce', 'oak'],
    weights: [
      { species: 'larch',  lowWeight: 0.32, highWeight: 0.42, northBias: -0.05 },
      { species: 'birch',  lowWeight: 0.30, highWeight: 0.32, northBias: -0.16 },
      { species: 'spruce', lowWeight: 0.16, highWeight: 0.24, northBias: 0.32 },
      { species: 'oak',    lowWeight: 0.22, highWeight: 0.02, northBias: -0.34, maxElevM: 1700 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.72,
    heightScale: 0.90,
  },
  southwest_alpine: {
    id: 'southwest_alpine',
    label: 'Southwest China High-Altitude Subalpine (Sichuan / Yunnan / Qinghai)',
    source: 'inferred',
    reasoning:
      'Lat < 36°N, Lon < 106°E: Hengduan & Tibetan margin subalpine belt — dense alpine spruce and fir mixed with high-elevation larch and birch.',
    activeSpecies: ['spruce', 'fir', 'larch', 'birch'],
    weights: [
      { species: 'spruce', lowWeight: 0.40, highWeight: 0.44, northBias: 0.24 },
      { species: 'fir',    lowWeight: 0.26, highWeight: 0.34, northBias: 0.26 },
      { species: 'larch',  lowWeight: 0.16, highWeight: 0.18, northBias: -0.18 },
      { species: 'birch',  lowWeight: 0.18, highWeight: 0.04, northBias: -0.22 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.84,
    heightScale: 1.00,
  },
  central_temperate: {
    id: 'central_temperate',
    label: 'Central & East China Montane Winter Forest',
    source: 'inferred',
    reasoning:
      'Lat < 36°N, Lon 106–134°E: Qinling / Dabie / Tianmu montane winter woodland — deciduous oak and birch mixed with evergreen pine and subalpine spruce.',
    activeSpecies: ['oak', 'birch', 'korean_pine', 'spruce'],
    weights: [
      { species: 'oak',         lowWeight: 0.34, highWeight: 0.16, northBias: -0.30 },
      { species: 'birch',       lowWeight: 0.24, highWeight: 0.24, northBias: -0.10 },
      { species: 'korean_pine', lowWeight: 0.28, highWeight: 0.30, northBias: 0.20 },
      { species: 'spruce',      lowWeight: 0.14, highWeight: 0.30, northBias: 0.30 },
    ],
    birchStyle: 'white',
    snowLoadBias: 0.76,
    heightScale: 0.94,
  },
};

/** Select inferred regional forest biome from resort latitude and longitude. */
export function selectRegionalBiome(lat: number, lon: number): RegionalBiome {
  if (lon >= 138.0 && lat >= 41.2) return REGIONAL_BIOMES.hokkaido;
  if (lon >= 134.0) return REGIONAL_BIOMES.honshu;
  if (lon >= 120.5 && lat >= 38.5) return REGIONAL_BIOMES.northeast_china;
  if (lon < 100.0 && lat >= 45.5) return REGIONAL_BIOMES.altay;
  if (lon < 100.0) return REGIONAL_BIOMES.tianshan;
  if (lat >= 36.0) return REGIONAL_BIOMES.north_china;
  if (lon < 106.0) return REGIONAL_BIOMES.southwest_alpine;
  return REGIONAL_BIOMES.central_temperate;
}

/**
 * Deterministic species selection for a tree site using regional table, elevation fraction,
 * north-facing aspect, coherent stand-cluster noise (0..1), and per-tree hash (0..1).
 */
export function pickSpeciesForSite(
  biome: RegionalBiome,
  elevM: number,
  treelineMin: number,
  treelineMax: number,
  aspectNorth: number,
  standNoise: number,
  treeHash: number
): number {
  const span = Math.max(100, treelineMax - treelineMin);
  const elevFrac = THREE.MathUtils.clamp((elevM - treelineMin) / span, 0, 1);
  const n = biome.activeSpecies.length;
  let total = 0;
  // Stack-local scratch (<= 6 species, zero heap allocation via fixed module buffer)
  for (let i = 0; i < n; i++) {
    const sp = biome.activeSpecies[i];
    const entry = biome.weights.find((w) => w.species === sp);
    if (!entry) {
      _speciesScratch[i] = 0;
      continue;
    }
    if (entry.minElevM !== undefined && elevM < entry.minElevM) {
      _speciesScratch[i] = 0;
      continue;
    }
    if (entry.maxElevM !== undefined && elevM > entry.maxElevM) {
      const fade = THREE.MathUtils.clamp(1 - (elevM - entry.maxElevM) / 140, 0, 1);
      if (fade <= 0.01) {
        _speciesScratch[i] = 0;
        continue;
      }
      _speciesScratch[i] = fade;
    } else {
      _speciesScratch[i] = 1;
    }
    let w = THREE.MathUtils.lerp(entry.lowWeight, entry.highWeight, elevFrac);
    w *= Math.max(0.15, 1 + aspectNorth * entry.northBias);
    // Coherent grove/stand affinity: softly cluster same species in 25-60 m natural groves
    const phase = (i + 0.5) / n;
    const dStand = Math.min(Math.abs(standNoise - phase), 1 - Math.abs(standNoise - phase));
    w *= 0.45 + 1.35 * Math.exp(-dStand * dStand * 18.0);
    _speciesScratch[i] *= Math.max(0.001, w);
    total += _speciesScratch[i];
  }
  if (total <= 1e-6) return 0;
  const pick = treeHash * total;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += _speciesScratch[i];
    if (pick <= acc) return i;
  }
  return n - 1;
}
const _speciesScratch = new Float32Array(8);

// =========================================================================
// PROCEDURAL 3D BOTANICAL TREE GEOMETRY BUILDER (NEAR & MID, 4 SILHOUETTES)
// =========================================================================

export interface SpeciesGeometrySet {
  species: SpeciesId;
  near: THREE.BufferGeometry;
  mid: THREE.BufferGeometry;
  /** Exact bounding sphere (centerY, radius) per silhouette variant 0..3 for impostor baking & culling. */
  bounds: readonly { centerY: number; radius: number }[];
}

function makeSeededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Helper mesh builder accumulating bark tubes and curved 3D foliage/twig cards
 * with exact per-silhouette morph deltas (S1, S2, S3) and variant topology bitmasks.
 */
class TreeMeshBuilder {
  readonly pos: number[] = [];
  readonly norm: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];
  readonly data: number[] = []; // (snowCatch, windFlex, partTag, variantMask)
  readonly m1: number[] = [];
  readonly m2: number[] = [];
  readonly m3: number[] = [];
  readonly idx: number[] = [];

  private readonly tmpN = new THREE.Vector3();
  private readonly tmpU = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpP = new THREE.Vector3();
  private readonly tmpM = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  constructor(
    private readonly baseHeight: number,
    private readonly barkStrip: number,
    private readonly morphFn: (x: number, y: number, z: number, variant: number, out: THREE.Vector3) => void
  ) {}

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  private pushVertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    cr: number, cg: number, cb: number,
    snowCatch: number, windFlex: number, partTag: number, variantMask: number
  ): number {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    const inv = 1 / Math.max(1e-5, Math.hypot(nx, ny, nz));
    this.norm.push(nx * inv, ny * inv, nz * inv);
    this.uv.push(u, v);
    this.col.push(cr, cg, cb);
    this.data.push(snowCatch, windFlex, partTag, variantMask);
    for (let k = 0; k < 3; k++) {
      this.morphFn(x, y, z, k + 1, this.tmpM[k]);
      const arr = k === 0 ? this.m1 : k === 1 ? this.m2 : this.m3;
      arr.push(this.tmpM[k].x - x, this.tmpM[k].y - y, this.tmpM[k].z - z);
    }
    return id;
  }

  /** Add a tapered multi-segment 3D bark tube along a chain of spine points. */
  addLimbChain(
    pts: readonly THREE.Vector3[],
    radii: readonly number[],
    radialSegs: number,
    variantMask: number,
    isTrunk: boolean,
    barkStripOverride?: number,
    aoBase = 0.72
  ): void {
    if (pts.length < 2) return;
    const strip = barkStripOverride ?? this.barkStrip;
    const u0 = strip * 0.125 + 0.004;
    const u1 = (strip + 1) * 0.125 - 0.004;
    // Row 0 in Three.js flipY=true UVs sits at v ∈ [0.754, 0.996]
    const vMin = 0.755;
    const vMax = 0.995;

    const ringStarts: number[] = [];
    let cumLen = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) cumLen += p.distanceTo(pts[i - 1]);

      if (i === 0) this.tmpN.subVectors(pts[1], pts[0]);
      else if (i === pts.length - 1) this.tmpN.subVectors(pts[i], pts[i - 1]);
      else this.tmpN.subVectors(pts[i + 1], pts[i - 1]);
      if (this.tmpN.lengthSq() < 1e-8) this.tmpN.set(0, 1, 0);
      this.tmpN.normalize();

      if (Math.abs(this.tmpN.y) < 0.92) this.tmpU.set(0, 1, 0).cross(this.tmpN).normalize();
      else this.tmpU.set(1, 0, 0).cross(this.tmpN).normalize();
      this.tmpV.crossVectors(this.tmpN, this.tmpU).normalize();

      const r = radii[i];
      const hFrac = THREE.MathUtils.clamp(p.y / this.baseHeight, 0, 1);
      const radialDist = Math.hypot(p.x, p.z);
      const flex = isTrunk
        ? Math.pow(Math.max(0, p.y / this.baseHeight), 1.8) * 0.75
        : Math.pow(Math.max(0, p.y / this.baseHeight), 1.4) * 0.65 + Math.min(0.45, radialDist * 0.12);

      // Triangle-wave V ping-pong keeps UV strictly inside bark row 0 without seam bleed
      const rawT = (cumLen * (isTrunk ? 0.24 : 0.42)) % 2.0;
      const ping = rawT <= 1.0 ? rawT : 2.0 - rawT;
      const vCoord = vMin + ping * (vMax - vMin);

      const start = this.vertexCount;
      ringStarts.push(start);

      for (let j = 0; j <= radialSegs; j++) {
        const frac = j / radialSegs;
        const ang = frac * Math.PI * 2;
        const c = Math.cos(ang), s = Math.sin(ang);
        const nx = this.tmpU.x * c + this.tmpV.x * s;
        const ny = this.tmpU.y * c + this.tmpV.y * s;
        const nz = this.tmpU.z * c + this.tmpV.z * s;

        this.tmpP.copy(p).addScaledVector(this.tmpU, r * c).addScaledVector(this.tmpV, r * s);
        // Upward-facing horizontal bough surfaces catch soft snow naturally; vertical trunks catch minimal snow
        const snowCatch = isTrunk
          ? THREE.MathUtils.smoothstep(ny, 0.45, 0.88) * 0.35
          : THREE.MathUtils.smoothstep(ny, 0.18, 0.72) * (0.65 + 0.30 * hFrac);
        // Subtle ambient occlusion darkening near trunk base & branch undersides
        const rootAo = isTrunk ? THREE.MathUtils.lerp(0.68, 1.0, THREE.MathUtils.smoothstep(p.y, -0.3, 2.2)) : 1.0;
        const shade = THREE.MathUtils.clamp(aoBase + 0.26 * hFrac + 0.12 * ny, 0.48, 1.08) * rootAo;
        this.pushVertex(
          this.tmpP.x, this.tmpP.y, this.tmpP.z,
          nx, ny, nz,
          u0 + frac * (u1 - u0), vCoord,
          shade, shade, shade,
          snowCatch, flex, 0.0, variantMask
        );
      }
    }

    const stride = radialSegs + 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const r0 = ringStarts[i], r1 = ringStarts[i + 1];
      for (let j = 0; j < radialSegs; j++) {
        const a = r0 + j, b = r0 + j + 1, c = r1 + j, d = r1 + j + 1;
        this.idx.push(a, b, c, b, d, c);
      }
    }
  }

  /**
   * Add a 3D arched / V-folded botanical foliage or winter twig spray card.
   * Built as a 3x2 curved grid (4 triangles) with a natural midrib arch & tip droop
   * so cards have genuine 3D thickness from EVERY camera angle (never flat paper cutouts!).
   */
  addFrondCard(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    width: number,
    cardTile: readonly [number, number],
    opts: {
      arch: number;        // vertical V-fold lift along center spine
      droop: number;       // vertical bend at tip (negative = drooping, positive = upturned)
      roll: number;        // twist around branch axis (radians)
      snowCatch: number;   // 0..1 snow-holding weight on upper frond ridge
      ao: number;          // vertex color AO (darker near trunk, brighter at outer tips)
      variantMask: number;
      coarseMid?: boolean; // true = 2-triangle bent quad for Mid LOD
      tint?: readonly [number, number, number];
    }
  ): void {
    // Convert PNG top-down tile (col 0..3, row 1..3) into Three.js flipY=true UV bounds
    const [col, row] = cardTile;
    const pad = 0.006;
    const u0 = col * 0.25 + pad;
    const u1 = (col + 1) * 0.25 - pad;
    // PNG row 1 -> y=512..1024 -> Three.js v=0.50..0.75 (v=0.50 is bottom stem, v=0.75 is tip!)
    const vBottom = (3 - row) * 0.25 + pad;
    const vTop = (4 - row) * 0.25 - pad;

    const fwd = this.tmpN.copy(dir).normalize();
    const right = this.tmpU.set(0, 1, 0).cross(fwd);
    if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
    right.normalize();
    const up = this.tmpV.crossVectors(fwd, right).normalize();

    // Apply natural roll rotation around branch axis
    const cr = Math.cos(opts.roll), sr = Math.sin(opts.roll);
    const rx = right.x * cr + up.x * sr;
    const ry = right.y * cr + up.y * sr;
    const rz = right.z * cr + up.z * sr;
    const ux = -right.x * sr + up.x * cr;
    const uy = -right.y * sr + up.y * cr;
    const uz = -right.z * sr + up.z * cr;

    const tintR = opts.tint ? opts.tint[0] : 1.0;
    const tintG = opts.tint ? opts.tint[1] : 1.0;
    const tintB = opts.tint ? opts.tint[2] : 1.0;

    const cols = opts.coarseMid ? 2 : 3;
    const rows = 2; // 3x2 = 4-tri V-folded ridge for Near; 2x2 = 2-tri quad for Mid
    const baseIdx = this.vertexCount;

    for (let j = 0; j < rows; j++) {
      const vt = j / (rows - 1); // 0 = base near bough, 1 = outer tip
      const vCoord = vBottom + vt * (vTop - vBottom);
      const along = vt * length;
      const bendY = opts.droop * vt * vt * length;

      for (let i = 0; i < cols; i++) {
        const ut = i / (cols - 1); // 0..1 across width
        const side = (ut - 0.5) * width;
        const uCoord = u0 + ut * (u1 - u0);
        // Gentle V-fold / convex arch across midrib (highest at center ut=0.5, drooping gently at outer edges)
        const centerRidge = 1.0 - Math.abs(ut - 0.5) * 2.0;
        const archOff = opts.arch * centerRidge * width * 0.35;

        const px = origin.x + fwd.x * along + rx * side + ux * archOff;
        const py = origin.y + fwd.y * along + ry * side + uy * archOff + bendY;
        const pz = origin.z + fwd.z * along + rz * side + uz * archOff;

        // Soft botanical crown normal: keep radial outward tilt strong on frond rims
        // so snow perches cleanly on the upper central ridge while dark evergreen sides/undersides shine!
        const radLen = Math.max(0.25, Math.hypot(px, pz));
        const bnx = ux * 0.36 + (px / radLen) * 0.50 + fwd.x * 0.14;
        const bny = THREE.MathUtils.clamp(uy * 0.44 + 0.16 + centerRidge * 0.32 + (vt - 0.5) * 0.14, -0.15, 0.96);
        const bnz = uz * 0.36 + (pz / radLen) * 0.50 + fwd.z * 0.14;

        const hFrac = THREE.MathUtils.clamp(py / this.baseHeight, 0, 1);
        const flex = Math.pow(hFrac, 1.35) * 0.65 + (0.20 + 0.35 * vt) * (0.5 + 0.5 * Math.min(1, radLen / 3.0));
        // Snow settles thickest on central upper ridge & upper boughs, leaving dark evergreen undersides & outer needle tips!
        const snow = THREE.MathUtils.clamp(
          opts.snowCatch * (0.35 + 0.65 * centerRidge) * (0.50 + 0.50 * vt),
          0, 1
        );
        const shade = THREE.MathUtils.clamp(opts.ao * (0.84 + 0.22 * vt + 0.08 * centerRidge), 0.45, 1.12);

        this.pushVertex(
          px, py, pz,
          bnx, bny, bnz,
          uCoord, vCoord,
          shade * tintR, shade * tintG, shade * tintB,
          snow, flex, 1.0, opts.variantMask
        );
      }
    }

    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = baseIdx + j * cols + i;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        this.idx.push(a, b, c, b, d, c);
      }
    }
  }

  build(): { geo: THREE.BufferGeometry; bounds: { centerY: number; radius: number }[] } {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(this.idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('aTreeData', new THREE.Float32BufferAttribute(this.data, 4));
    geo.setAttribute('aMorph1', new THREE.Float32BufferAttribute(this.m1, 3));
    geo.setAttribute('aMorph2', new THREE.Float32BufferAttribute(this.m2, 3));
    geo.setAttribute('aMorph3', new THREE.Float32BufferAttribute(this.m3, 3));

    // Compute exact tight bounding sphere per silhouette 0..3 for crisp impostor framing
    const bounds: { centerY: number; radius: number }[] = [];
    const nVerts = this.pos.length / 3;
    for (let v = 0; v < 4; v++) {
      const bit = 1 << v;
      const morph = v === 1 ? this.m1 : v === 2 ? this.m2 : v === 3 ? this.m3 : null;
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < nVerts; i++) {
        if ((this.data[i * 4 + 3] & bit) === 0) continue;
        const py = this.pos[i * 3 + 1] + (morph ? morph[i * 3 + 1] : 0);
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      // Keep bottom of impostor sphere anchored cleanly near grade (0..maxY)
      const clampedMinY = Math.max(-0.25, minY);
      const centerY = (clampedMinY + maxY) * 0.5;
      let maxR2 = 0.25;
      for (let i = 0; i < nVerts; i++) {
        if ((this.data[i * 4 + 3] & bit) === 0) continue;
        const px = this.pos[i * 3] + (morph ? morph[i * 3] : 0);
        const py = this.pos[i * 3 + 1] + (morph ? morph[i * 3 + 1] : 0);
        const pz = this.pos[i * 3 + 2] + (morph ? morph[i * 3 + 2] : 0);
        const r2 = px * px + (py - centerY) * (py - centerY) + pz * pz;
        if (r2 > maxR2) maxR2 = r2;
      }
      bounds.push({ centerY, radius: Math.sqrt(maxR2) * 1.03 });
    }
    geo.computeBoundingSphere();
    return { geo, bounds };
  }
}

/**
 * Create distinct organic silhouette morph field for S1 (wind-swept lean & asymmetric crown),
 * S2 (broad twin-fork / flared crown), and S3 (tall slender / gnarled crooked mature profile).
 */
function makeSilhouetteMorph(height: number, seedOffset: number, broadVeteran = false) {
  return (x: number, y: number, z: number, variant: number, out: THREE.Vector3) => {
    const h = THREE.MathUtils.clamp(y / height, 0, 1.2);
    const h2 = h * h;
    if (variant === 1) {
      // S1: Wind-swept asymmetric lean + clearly flagged leeward crown
      const bendX = h2 * height * 0.145 + Math.sin(h * 3.1 + seedOffset) * 0.32 * h;
      const bendZ = -h2 * height * 0.065;
      const asym = x > 0 ? 1.24 : 0.68;
      const scaleXZ = (0.94 + 0.12 * Math.sin(h * Math.PI)) * asym;
      out.set(x * scaleXZ + bendX, y * 0.90, z * 0.92 + bendZ);
    } else if (variant === 2) {
      // S2: Broad twin-leader / wide-skirted fuller silhouette with organic twist
      const twist = h * 0.46;
      const ct = Math.cos(twist), st = Math.sin(twist);
      const rx = x * ct - z * st;
      const rz = x * st + z * ct;
      const flare = 1.18 - 0.10 * h + 0.12 * Math.sin(h * Math.PI * 1.3);
      out.set(rx * flare - h * 0.48, y * 1.03, rz * flare + h2 * 0.58);
    } else {
      // S3: Broad gnarled old-growth (oak/birch/pine) OR tall slender sinuous veteran (spruce/fir/larch)
      const swX = Math.sin(h * 3.6 + seedOffset * 1.3) * (broadVeteran ? 0.85 : 0.52) * h;
      const swZ = Math.cos(h * 2.9 + seedOffset * 0.7) * (broadVeteran ? 0.65 : 0.42) * h;
      const spread = broadVeteran
        ? (1.14 + 0.22 * Math.sin(h * Math.PI * 1.1))
        : (0.86 + 0.18 * Math.sin(h * Math.PI * 1.4 + 0.4));
      out.set(x * spread + swX, y * (broadVeteran ? 0.95 : 1.08), z * spread + swZ);
    }
  };
}

function buildConiferGeometry(
  species: 'spruce' | 'korean_pine' | 'fir',
  near: boolean
): { geo: THREE.BufferGeometry; bounds: { centerY: number; radius: number }[] } {
  const meta = SPECIES_META[species];
  const isPine = species === 'korean_pine';
  const isFir = species === 'fir';
  const H = meta.baseHeight;
  const rng = makeSeededRng(species === 'spruce' ? 4011 : isPine ? 5023 : 6037);
  const b = new TreeMeshBuilder(H, meta.barkStrip, makeSilhouetteMorph(H, isPine ? 1.7 : isFir ? 3.1 : 0.5, isPine));

  // 1. Primary Tapered Trunk with Root Flare (-0.65m below grade to top spire)
  const trunkSegs = near ? 10 : 6;
  const trunkPts: THREE.Vector3[] = [];
  const trunkRad: number[] = [];
  let cx = 0, cz = 0;
  for (let i = 0; i <= trunkSegs; i++) {
    const t = i / trunkSegs;
    const y = i === 0 ? -0.65 : t * H * (isPine ? 0.90 : 0.96);
    if (i > 1) {
      cx += (rng() - 0.5) * (isPine ? 0.34 : 0.10);
      cz += (rng() - 0.5) * (isPine ? 0.34 : 0.10);
    }
    trunkPts.push(new THREE.Vector3(cx, y, cz));
    const rootFlare = i === 0 ? 1.48 : i === 1 ? 1.12 : 1.0;
    trunkRad.push(Math.max(0.025, meta.trunkRadius * (1 - t * 0.90) * rootFlare));
  }
  b.addLimbChain(trunkPts, trunkRad, near ? 7 : 5, 15, true, meta.barkStrip, 0.68);

  const trunkAt = (t: number, out = new THREE.Vector3()) => {
    const f = THREE.MathUtils.clamp(t, 0, 1) * (trunkPts.length - 1);
    const i0 = Math.min(trunkPts.length - 2, Math.floor(f));
    return out.lerpVectors(trunkPts[i0], trunkPts[i0 + 1], f - i0);
  };

  // 2. Codominant Twin Leader strictly for Silhouette S2 (bit 2 = mask 4) -> genuine topological difference!
  {
    const splitT = isPine ? 0.52 : 0.46;
    const base = trunkAt(splitT);
    const leaderPts: THREE.Vector3[] = [base.clone()];
    const leaderRad: number[] = [meta.trunkRadius * 0.44];
    const dirAng = isPine ? 0.75 : 2.15;
    const steps = near ? 5 : 3;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const spread = (isPine ? 2.15 : 1.35) * Math.sin(f * Math.PI * 0.65);
      leaderPts.push(new THREE.Vector3(
        base.x + Math.cos(dirAng) * spread,
        base.y + f * (H * 0.44),
        base.z + Math.sin(dirAng) * spread
      ));
      leaderRad.push(Math.max(0.025, meta.trunkRadius * 0.42 * (1 - f * 0.85)));
    }
    b.addLimbChain(leaderPts, leaderRad, near ? 5 : 4, 4, true, meta.barkStrip, 0.74);
    const cardDir = new THREE.Vector3();
    for (let i = 1; i < leaderPts.length; i++) {
      const p = leaderPts[i];
      const f = i / (leaderPts.length - 1);
      const count = near ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const a = dirAng + k * 2.1 + i * 0.9;
        cardDir.set(Math.cos(a), isPine ? 0.06 : -0.22, Math.sin(a)).normalize();
        const len = (2.15 - f * 1.15) * (isPine ? 1.18 : 0.96);
        b.addFrondCard(p, cardDir, len, len * 0.72, meta.cardB, {
          arch: 0.34, droop: isPine ? -0.02 : -0.22, roll: (rng() - 0.5) * 0.35,
          snowCatch: meta.snowAffinity * (0.72 + 0.24 * f), ao: 0.86 + 0.14 * f,
          variantMask: 4, coarseMid: !near,
        });
      }
    }
  }

  // 3. Whorled Primary Boughs & Curved 3D Layered Needle Fronds
  const whorlStart = isPine ? 0.28 : isFir ? 0.08 : 0.10;
  const whorlCount = near ? (isPine ? 9 : isFir ? 14 : 15) : (isPine ? 6 : 9);
  const boughOrigin = new THREE.Vector3();
  const boughDir = new THREE.Vector3();
  const cardPos = new THREE.Vector3();

  for (let w = 0; w < whorlCount; w++) {
    const wf = w / Math.max(1, whorlCount - 1); // 0 = bottom whorl, 1 = top whorl
    const t = THREE.MathUtils.lerp(whorlStart, isPine ? 0.95 : 0.965, wf);
    trunkAt(t, boughOrigin);

    // Botanically accurate crown envelope:
    // - Spruce: continuous tapering alpine spire right up to tip (no bare upper pole!)
    // - Fir: lush broad-shouldered columnar-conical snow-bearing silhouette
    // - Korean Pine: bold wide horizontal-to-sweeping layered umbrella pads!
    let crownR: number;
    if (isPine) {
      crownR = meta.crownRadius * (0.72 + 0.36 * Math.sin(wf * Math.PI * 0.85)) * (1.02 - wf * 0.40);
    } else if (isFir) {
      crownR = meta.crownRadius * (0.16 + 0.84 * Math.pow(1 - wf * 0.88, 0.62)) * (0.94 + 0.12 * Math.sin(w * 2.1));
    } else {
      crownR = meta.crownRadius * (0.14 + 0.86 * Math.pow(1 - wf * 0.90, 0.76)) * (0.92 + 0.14 * Math.sin(w * 1.9));
    }

    const branchesInWhorl = near
      ? (isPine ? (wf < 0.75 ? 5 : 4) : (wf < 0.72 ? 5 : 4))
      : (wf < 0.72 ? 3 : 2);

    const baseYaw = w * 2.39996 + rng() * 0.45;

    for (let k = 0; k < branchesInWhorl; k++) {
      const ang = baseYaw + (k / branchesInWhorl) * Math.PI * 2 + (rng() - 0.5) * 0.36;
      const len = crownR * (0.78 + 0.40 * rng());
      let mask = 15;
      if (wf < 0.22 && k === 0 && w % 2 === 0) mask = 13; // Omit on S1 (higher wind-scoured skirt)
      else if (wf > 0.30 && wf < 0.68 && k === 2 && w % 3 === 1) mask = 7; // Omit on S3 (old-growth gap)

      const pitch = isPine
        ? (-0.06 + wf * 0.24 + (rng() - 0.5) * 0.16) // Korean pine reaches broadly horizontal & gently upturned at upper canopy
        : isFir
          ? (-0.16 + wf * 0.24 + (rng() - 0.5) * 0.10) // Fir carries horizontal-to-gently-drooping snow shelves
          : (-0.30 + wf * 0.34 + (rng() - 0.5) * 0.12); // Spruce droops gracefully at base, tighter upward at spire

      const p0 = boughOrigin.clone();
      const midDrop = isPine ? -0.06 * len : isFir ? -0.14 * len : -0.22 * len;
      const tipLift = isPine ? 0.12 * len : isFir ? 0.02 * len : 0.01 * len;
      const p1 = new THREE.Vector3(
        p0.x + Math.cos(ang) * len * 0.55,
        p0.y + Math.sin(pitch) * len * 0.45 + midDrop,
        p0.z + Math.sin(ang) * len * 0.55
      );
      const p2 = new THREE.Vector3(
        p0.x + Math.cos(ang) * len * 0.96,
        p0.y + Math.sin(pitch) * len * 0.75 + tipLift,
        p0.z + Math.sin(ang) * len * 0.96
      );

      if (near && (len > 0.75 || isPine)) {
        const br0 = Math.max(0.028, meta.trunkRadius * (0.36 - wf * 0.20) * (isPine ? 1.40 : 0.95));
        b.addLimbChain([p0, p1, p2], [br0, br0 * 0.56, br0 * 0.22], 4, mask, false, meta.barkStrip, 0.64);
      }

      const primaryCard = (w + k) % 3 === 0 ? meta.cardB : meta.cardA;
      const cardLen = len * (near ? 0.92 : 1.22) + (isPine ? 0.72 : 0.52);
      const cardW = cardLen * (isPine ? 0.90 : isFir ? 0.88 : 0.78);

      boughDir.subVectors(p2, p0).normalize();
      cardPos.lerpVectors(p0, p1, near ? 0.24 : 0.10);
      const aoOuter = 0.76 + 0.24 * wf;
      const snowTop = meta.snowAffinity * (0.64 + 0.34 * wf) * (0.80 + 0.32 * rng());

      b.addFrondCard(cardPos, boughDir, cardLen, cardW, primaryCard, {
        arch: isPine ? 0.24 : 0.38,
        droop: isPine ? 0.02 : isFir ? -0.18 : -0.26,
        roll: (rng() - 0.5) * 0.38,
        snowCatch: Math.min(1, snowTop),
        ao: aoOuter,
        variantMask: mask,
        coarseMid: !near,
      });

      if (near && len > 0.65) {
        for (const side of [-1, 1]) {
          if (wf > 0.80 && side < 0) continue;
          const wingAng = ang + side * (isPine ? 0.55 : 0.44);
          boughDir.set(Math.cos(wingAng), Math.sin(pitch) + (isPine ? 0.05 : -0.10), Math.sin(wingAng)).normalize();
          cardPos.lerpVectors(p0, p1, 0.50);
          cardPos.y += 0.06;
          const wLen = cardLen * (0.64 + 0.16 * rng());
          b.addFrondCard(cardPos, boughDir, wLen, wLen * 0.78, meta.cardB, {
            arch: 0.30,
            droop: isPine ? 0.02 : -0.18,
            roll: side * (0.34 + 0.24 * rng()),
            snowCatch: Math.min(1, snowTop * 0.86),
            ao: aoOuter * 0.92,
            variantMask: mask,
            coarseMid: false,
          });
        }
        // Dark evergreen under-bough needles showing clearly below snow-topped upper boughs!
        if (wf < 0.65 && k % 2 === 0) {
          boughDir.subVectors(p2, p0).normalize();
          boughDir.y -= 0.18;
          boughDir.normalize();
          cardPos.lerpVectors(p0, p1, 0.24);
          cardPos.y -= 0.26;
          b.addFrondCard(cardPos, boughDir, cardLen * 0.80, cardW * 0.74, meta.cardA, {
            arch: -0.22,
            droop: -0.28,
            roll: (rng() - 0.5) * 0.4,
            snowCatch: 0.04,
            ao: 0.55 + 0.15 * wf,
            variantMask: mask,
            coarseMid: false,
          });
        }
      }
    }
  }

  // 4. Tapered Alpine Spire Tip (Spruce/Fir) or Broad Umbrella Crown Deck (Korean Pine) — ZERO lollipop bulb!
  const topOrigin = trunkAt(isPine ? 0.92 : 0.955);
  const topCards = near ? (isPine ? 5 : 4) : 3;
  for (let i = 0; i < topCards; i++) {
    const a = (i / topCards) * Math.PI * 2 + 0.3;
    if (isPine) {
      boughDir.set(Math.cos(a) * 0.88, 0.46, Math.sin(a) * 0.88).normalize();
      b.addFrondCard(topOrigin, boughDir, 2.75, 2.45, meta.cardB, {
        arch: 0.26, droop: 0.02, roll: (rng() - 0.5) * 0.3,
        snowCatch: meta.snowAffinity, ao: 0.98, variantMask: 15, coarseMid: !near,
      });
    } else {
      // Narrow pointed needle spire seamlessly continuing the upper whorls
      boughDir.set(Math.cos(a) * 0.18, 0.98, Math.sin(a) * 0.18).normalize();
      b.addFrondCard(topOrigin, boughDir, 1.35, 0.62, meta.cardB, {
        arch: 0.25, droop: -0.04, roll: a * 0.5,
        snowCatch: meta.snowAffinity * 0.92, ao: 1.0, variantMask: 15, coarseMid: !near,
      });
    }
  }

  return b.build();
}

function buildDeciduousGeometry(
  species: 'larch' | 'birch' | 'oak',
  near: boolean,
  birchStyle: BirchStyle
): { geo: THREE.BufferGeometry; bounds: { centerY: number; radius: number }[] } {
  const meta = SPECIES_META[species];
  const isLarch = species === 'larch';
  const isBirch = species === 'birch';
  const isOak = species === 'oak';
  const isErman = isBirch && birchStyle === 'erman';
  const barkStrip = isErman ? 5 : meta.barkStrip;
  const H = meta.baseHeight;
  const rng = makeSeededRng(isLarch ? 7019 : isErman ? 8111 : isBirch ? 8027 : 9043);
  const b = new TreeMeshBuilder(H, barkStrip, makeSilhouetteMorph(H, isOak ? 2.4 : isBirch ? 4.2 : 0.9, !isLarch));

  // 1. Primary Trunk (Larch = straight tapering spire; Birch = sinuous pale stem; Erman's = curved snow-creep sweep; Oak = stout rugged dark bole)
  const trunkSegs = near ? 9 : 5;
  const trunkPts: THREE.Vector3[] = [];
  const trunkRad: number[] = [];
  let cx = 0, cz = 0;
  const trunkTopFrac = isOak ? 0.58 : isBirch ? 0.74 : 0.95;
  for (let i = 0; i <= trunkSegs; i++) {
    const t = i / trunkSegs;
    const y = i === 0 ? -0.65 : t * H * trunkTopFrac;
    if (i > 0) {
      if (isErman) {
        cx = Math.sin(t * Math.PI * 0.85) * 0.78 + (rng() - 0.5) * 0.14;
        cz = Math.sin(t * Math.PI * 1.1) * 0.30 + (rng() - 0.5) * 0.14;
      } else if (isBirch) {
        cx += (rng() - 0.5) * 0.28;
        cz += (rng() - 0.5) * 0.28;
      } else if (isOak) {
        cx += (rng() - 0.5) * 0.36;
        cz += (rng() - 0.5) * 0.36;
      } else {
        cx += (rng() - 0.5) * 0.09;
        cz += (rng() - 0.5) * 0.09;
      }
    }
    trunkPts.push(new THREE.Vector3(cx, y, cz));
    const flare = i === 0 ? 1.52 : i === 1 ? 1.14 : 1.0;
    trunkRad.push(Math.max(0.028, meta.trunkRadius * (1 - t * (isOak ? 0.65 : 0.86)) * flare));
  }
  b.addLimbChain(trunkPts, trunkRad, near ? 7 : 5, 15, true, barkStrip, isBirch ? 0.84 : 0.68);

  const trunkAt = (t: number, out = new THREE.Vector3()) => {
    const f = THREE.MathUtils.clamp(t, 0, 1) * (trunkPts.length - 1);
    const i0 = Math.min(trunkPts.length - 2, Math.floor(f));
    return out.lerpVectors(trunkPts[i0], trunkPts[i0 + 1], f - i0);
  };

  // 2. Twin Stem / Multi-Trunk Fork for Silhouette S2 (mask 4) — iconic multi-stem birch & forked oak!
  if (isBirch || isOak) {
    const startT = isBirch ? 0.06 : 0.30;
    const base = trunkAt(startT);
    const twinPts: THREE.Vector3[] = [base.clone()];
    const twinRad: number[] = [meta.trunkRadius * 0.72];
    const ang = isBirch ? 1.15 : 2.35;
    const segs = near ? 6 : 4;
    for (let i = 1; i <= segs; i++) {
      const f = i / segs;
      const spread = (isBirch ? 2.25 : 2.75) * Math.pow(f, 0.80);
      twinPts.push(new THREE.Vector3(
        base.x + Math.cos(ang) * spread + (rng() - 0.5) * 0.25,
        base.y + f * H * (isBirch ? 0.72 : 0.50),
        base.z + Math.sin(ang) * spread + (rng() - 0.5) * 0.25
      ));
      twinRad.push(Math.max(0.025, meta.trunkRadius * 0.64 * (1 - f * 0.80)));
    }
    b.addLimbChain(twinPts, twinRad, near ? 5 : 4, 4, true, barkStrip, isBirch ? 0.86 : 0.70);
    const dir = new THREE.Vector3();
    for (let i = Math.floor(segs * 0.35); i < twinPts.length; i++) {
      const p = twinPts[i];
      for (let k = 0; k < (near ? 2 : 1); k++) {
        const a = ang + (k - 0.5) * 1.4 + i * 0.7;
        dir.set(Math.cos(a), 0.52, Math.sin(a)).normalize();
        b.addFrondCard(p, dir, 2.55, 2.30, isErman ? meta.cardB : meta.cardA, {
          arch: 0.24, droop: 0.04, roll: (rng() - 0.5) * 0.6,
          snowCatch: meta.snowAffinity, ao: 0.90, variantMask: 4, coarseMid: !near,
        });
      }
    }
  }

  // 3. Species-Specific 3D Bough Skeleton + Fine Winter Twig Cards
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();

  if (isLarch) {
    const whorls = near ? 13 : 8;
    for (let w = 0; w < whorls; w++) {
      const wf = w / Math.max(1, whorls - 1);
      const t = THREE.MathUtils.lerp(0.16, 0.955, wf);
      trunkAt(t, origin);
      const reach = meta.crownRadius * (0.16 + 0.84 * Math.pow(1 - wf * 0.86, 0.76)) * (0.85 + 0.28 * rng());
      const count = near ? (wf < 0.72 ? 4 : 3) : (wf < 0.65 ? 3 : 2);
      const yaw0 = w * 2.39996 + rng() * 0.4;

      for (let k = 0; k < count; k++) {
        const ang = yaw0 + (k / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        const len = reach * (0.78 + 0.42 * rng());
        const mask = wf < 0.28 && k === 0 ? 13 : wf > 0.4 && k === 2 && w % 3 === 0 ? 7 : 15;
        const p0 = origin.clone();
        const p1 = new THREE.Vector3(
          p0.x + Math.cos(ang) * len * 0.56,
          p0.y - len * (0.20 - wf * 0.14),
          p0.z + Math.sin(ang) * len * 0.56
        );
        const p2 = new THREE.Vector3(
          p0.x + Math.cos(ang) * len,
          p0.y - len * (0.12 - wf * 0.22),
          p0.z + Math.sin(ang) * len
        );
        const r0 = Math.max(0.022, meta.trunkRadius * (0.30 - wf * 0.18));
        if (near || w % 2 === 0) {
          b.addLimbChain([p0, p1, p2], [r0, r0 * 0.52, r0 * 0.20], 4, mask, false, barkStrip, 0.74);
        }
        dir.subVectors(p2, p0).normalize();
        const cardPos = p0.clone().lerp(p1, 0.34);
        const cLen = len * (near ? 0.94 : 1.22) + 0.55;
        b.addFrondCard(cardPos, dir, cLen, cLen * 0.80, (w + k) % 2 === 0 ? meta.cardA : meta.cardB, {
          arch: 0.22, droop: -0.14, roll: (rng() - 0.5) * 0.55,
          snowCatch: meta.snowAffinity * (0.7 + 0.3 * wf), ao: 0.84 + 0.16 * wf,
          variantMask: mask, coarseMid: !near,
        });
        if (near && len > 1.0) {
          const wingA = ang + (k % 2 === 0 ? 0.52 : -0.52);
          dir.set(Math.cos(wingA), -0.05 + wf * 0.2, Math.sin(wingA)).normalize();
          b.addFrondCard(p1, dir, cLen * 0.68, cLen * 0.60, meta.cardB, {
            arch: 0.18, droop: -0.12, roll: 0.65,
            snowCatch: meta.snowAffinity, ao: 0.88, variantMask: mask, coarseMid: false,
          });
        }
      }
    }
    // Delicate narrow winter larch spire tip (no bulb!)
    trunkAt(0.95, origin);
    for (let i = 0; i < (near ? 3 : 2); i++) {
      const a = i * 2.1;
      dir.set(Math.cos(a) * 0.18, 0.98, Math.sin(a) * 0.18).normalize();
      b.addFrondCard(origin, dir, 1.45, 0.78, meta.cardB, {
        arch: 0.18, droop: 0, roll: a, snowCatch: meta.snowAffinity, ao: 0.96, variantMask: 15, coarseMid: !near,
      });
    }
  } else {
    // Broadleaf Winter Architecture: Graceful Ascending Birch / Wide Gnarled Mongolian Oak!
    const mainLimbs = near ? (isOak ? 12 : 11) : 6;
    const startFrac = isOak ? 0.34 : 0.28;
    const darkTwigStrip = isBirch ? 0 : barkStrip;

    for (let m = 0; m < mainLimbs; m++) {
      const mf = m / Math.max(1, mainLimbs - 1);
      const t = THREE.MathUtils.lerp(startFrac, 0.96, mf);
      trunkAt(t, origin);
      const ang = m * 2.39996 + (rng() - 0.5) * 0.42;
      const mask = m === 0 ? 13 : m === 3 ? 7 : 15;

      const reach = meta.crownRadius * (isOak ? (0.86 + 0.40 * rng()) : (0.72 + 0.36 * rng())) * (1.10 - mf * 0.38);
      const rise = H * (isOak ? (0.18 + 0.12 * (1 - mf * 0.35)) : (0.20 + 0.13 * (1 - mf * 0.35))) * (0.85 + 0.30 * rng());
      const crook = isOak ? 0.58 : isErman ? 0.48 : 0.22;

      const p0 = origin.clone();
      const p1 = new THREE.Vector3(
        p0.x + Math.cos(ang) * reach * 0.54 + (rng() - 0.5) * crook,
        p0.y + rise * 0.54,
        p0.z + Math.sin(ang) * reach * 0.54 + (rng() - 0.5) * crook
      );
      const p2 = new THREE.Vector3(
        p0.x + Math.cos(ang) * reach + (rng() - 0.5) * crook * 1.4,
        p0.y + rise + (rng() - 0.5) * 0.35,
        p0.z + Math.sin(ang) * reach + (rng() - 0.5) * crook * 1.4
      );
      const r0 = Math.max(0.032, meta.trunkRadius * (0.48 - mf * 0.22));
      b.addLimbChain([p0, p1, p2], [r0, r0 * 0.58, r0 * 0.24], near ? 5 : 4, mask, false, barkStrip, isBirch ? 0.86 : 0.72);

      const subBranches = near ? 2 : 1;
      for (let s = 0; s < subBranches; s++) {
        const side = s === 0 ? 1 : -1;
        const forkBase = s === 0 ? p1 : p1.clone().lerp(p2, 0.45);
        const sAng = ang + side * (isOak ? 0.74 : 0.56) + (rng() - 0.5) * 0.25;
        const sLen = reach * (0.54 + 0.24 * rng());
        const sTip = new THREE.Vector3(
          forkBase.x + Math.cos(sAng) * sLen,
          forkBase.y + rise * (0.34 + 0.22 * rng()),
          forkBase.z + Math.sin(sAng) * sLen
        );
        if (near) {
          b.addLimbChain([forkBase, sTip], [r0 * 0.42, r0 * 0.14], 4, mask, false, darkTwigStrip, 0.78);
        }

        dir.subVectors(sTip, forkBase).normalize();
        const cardTile = isBirch
          ? (isErman ? meta.cardB : (s === 0 ? meta.cardA : meta.cardB))
          : (mf < 0.55 && (m + s) % 2 === 0 ? meta.cardB : meta.cardA);
        const cLen = (isOak ? 2.65 : 2.55) * (near ? 0.94 : 1.26);
        const cW = cLen * (isOak ? 0.96 : 0.92);
        b.addFrondCard(forkBase.clone().lerp(sTip, 0.30), dir, cLen, cW, cardTile, {
          arch: 0.26, droop: isBirch ? -0.06 : 0.04, roll: side * 0.45 + (rng() - 0.5) * 0.4,
          snowCatch: meta.snowAffinity * (0.7 + 0.3 * mf), ao: 0.86 + 0.12 * mf,
          variantMask: mask, coarseMid: !near,
        });
      }

      dir.subVectors(p2, p1).normalize();
      const termTile = isBirch ? (isErman ? meta.cardB : meta.cardA) : (m % 3 === 0 ? meta.cardB : meta.cardA);
      const tLen = (isOak ? 2.85 : 2.55) * (near ? 0.96 : 1.24);
      b.addFrondCard(p1.clone().lerp(p2, 0.28), dir, tLen, tLen * 0.94, termTile, {
        arch: 0.24, droop: isBirch ? -0.08 : 0.06, roll: (rng() - 0.5) * 0.8,
        snowCatch: meta.snowAffinity, ao: 0.92, variantMask: mask, coarseMid: !near,
      });
    }

    trunkAt(0.95, origin);
    const capCount = near ? 4 : 2;
    for (let i = 0; i < capCount; i++) {
      const a = (i / capCount) * Math.PI * 2 + 0.5;
      dir.set(Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62).normalize();
      b.addFrondCard(origin, dir, 2.50, 2.35, isBirch ? (isErman ? meta.cardB : meta.cardA) : meta.cardA, {
        arch: 0.25, droop: 0.04, roll: a * 0.4,
        snowCatch: meta.snowAffinity, ao: 0.96, variantMask: 15, coarseMid: !near,
      });
    }
  }

  return b.build();
}

/** Build Near & Mid geometries + per-variant bounding spheres for a given species and regional birch style. */
export function buildSpeciesGeometrySet(species: SpeciesId, birchStyle: BirchStyle): SpeciesGeometrySet {
  const nearRes =
    species === 'spruce' || species === 'korean_pine' || species === 'fir'
      ? buildConiferGeometry(species, true)
      : buildDeciduousGeometry(species, true, birchStyle);
  const midRes =
    species === 'spruce' || species === 'korean_pine' || species === 'fir'
      ? buildConiferGeometry(species, false)
      : buildDeciduousGeometry(species, false, birchStyle);

  return {
    species,
    near: nearRes.geo,
    mid: midRes.geo,
    bounds: nearRes.bounds,
  };
}
