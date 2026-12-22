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
    crownRadius: 3.35,
    trunkRadius: 0.25,
    canopyOpacity: 0.86,
    barkStrip: 0,
    cardA: [0, 1],
    cardB: [1, 1],
    snowAffinity: 0.92,
  },
  korean_pine: {
    id: 'korean_pine',
    commonName: 'Korean Pine',
    scientificName: 'Pinus koraiensis',
    evergreen: true,
    baseHeight: 14.2,
    crownRadius: 3.85,
    trunkRadius: 0.32,
    canopyOpacity: 0.84,
    barkStrip: 1,
    cardA: [2, 1],
    cardB: [3, 1],
    snowAffinity: 0.90,
  },
  fir: {
    id: 'fir',
    commonName: 'Sakhalin / Maries Fir',
    scientificName: 'Abies sachalinensis / mariesii',
    evergreen: true,
    baseHeight: 13.2,
    crownRadius: 3.45,
    trunkRadius: 0.27,
    canopyOpacity: 0.90,
    barkStrip: 2,
    cardA: [0, 2],
    cardB: [1, 2],
    snowAffinity: 1.00,
  },
  larch: {
    id: 'larch',
    commonName: 'Siberian / Changbai Larch (Bare Winter)',
    scientificName: 'Larix sibirica / olgensis',
    evergreen: false,
    baseHeight: 14.0,
    crownRadius: 3.00,
    trunkRadius: 0.24,
    canopyOpacity: 0.44,
    barkStrip: 3,
    cardA: [2, 2],
    cardB: [3, 2],
    snowAffinity: 0.22,
  },
  birch: {
    id: 'birch',
    commonName: 'Asian White / Erman Birch (Bare Winter)',
    scientificName: 'Betula platyphylla / ermanii',
    evergreen: false,
    baseHeight: 12.2,
    crownRadius: 3.35,
    trunkRadius: 0.21,
    canopyOpacity: 0.38,
    barkStrip: 4,
    cardA: [0, 3],
    cardB: [1, 3],
    snowAffinity: 0.18,
  },
  oak: {
    id: 'oak',
    commonName: 'Mongolian Oak (Bare Winter)',
    scientificName: 'Quercus mongolica',
    evergreen: false,
    baseHeight: 11.4,
    crownRadius: 4.00,
    trunkRadius: 0.31,
    canopyOpacity: 0.46,
    barkStrip: 6,
    cardA: [2, 3],
    cardB: [3, 3],
    snowAffinity: 0.20,
  },
};

/**
 * Exact maximum horizontal branch/foliage reach (m at scaleXZ = 1.0) per species and silhouette variant S0..S3,
 * measured directly from the 3D Near geometry in `buildSpeciesGeometrySet` so forest clearance keeps actual
 * rendered boughs strictly off safety-net lines.
 */
export const SPECIES_VARIANT_CROWN_RADIUS: Record<SpeciesId, readonly [number, number, number, number]> = {
  spruce:      [4.05, 3.85, 4.62, 3.65],
  korean_pine: [5.25, 5.80, 6.35, 6.72],
  fir:         [4.10, 4.22, 4.66, 3.68],
  larch:       [4.60, 4.54, 5.34, 4.28],
  birch:       [5.18, 5.90, 5.82, 6.86],
  oak:         [6.44, 7.48, 7.22, 7.96],
};

/** Exact rendered horizontal crown reach in metres for a placed tree instance. */
export function getTreeCrownRadius(species: SpeciesId, variantIdx: number, scaleXZ: number): number {
  const table = SPECIES_VARIANT_CROWN_RADIUS[species];
  const baseR = table ? table[variantIdx & 3] : SPECIES_META[species].crownRadius;
  return baseR * scaleXZ;
}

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
    aoBase = 0.70,
    baseDarken = 0.68
  ): void {
    if (pts.length < 2) return;
    const strip = barkStripOverride ?? this.barkStrip;
    const u0 = strip * 0.125 + 0.004;
    const u1 = (strip + 1) * 0.125 - 0.004;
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
        ? Math.pow(Math.max(0, p.y / this.baseHeight), 1.8) * 0.72
        : Math.pow(Math.max(0, p.y / this.baseHeight), 1.4) * 0.62 + Math.min(0.42, radialDist * 0.12);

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
        // Upward-facing horizontal bough tops catch delicate winter snow; vertical trunks stay clean bark
        const snowCatch = isTrunk
          ? THREE.MathUtils.smoothstep(ny, 0.50, 0.90) * 0.20
          : THREE.MathUtils.smoothstep(ny, 0.24, 0.76) * (0.42 + 0.24 * hFrac);
        // Ground-contact AO & birch rough fissured dark lower trunk darkening
        const rootAo = isTrunk
          ? THREE.MathUtils.lerp(baseDarken, 1.0, THREE.MathUtils.smoothstep(p.y, -0.25, 2.35))
          : 1.0;
        const shade = THREE.MathUtils.clamp(aoBase + 0.22 * hFrac + 0.10 * ny, 0.36, 1.02) * rootAo;
        this.pushVertex(
          this.tmpP.x, this.tmpP.y, this.tmpP.z,
          nx, ny, nz,
          u0 + frac * (u1 - u0), vCoord,
          shade, shade, shade,
          snowCatch, flex, 0.0, variantMask
        );
      }
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const r0 = ringStarts[i], r1 = ringStarts[i + 1];
      for (let j = 0; j < radialSegs; j++) {
        const a = r0 + j, b = r0 + j + 1, c = r1 + j, d = r1 + j + 1;
        this.idx.push(a, b, c, b, d, c);
      }
    }
  }

  /**
   * Add a tightly-trimmed, curved 3D drooping botanical bough hood or winter twig spray.
   * - Near (`coarseMid = false`): 3x3 tapered kite hood (9 verts, 8 tris) with real 3-point curve
   *   droop, peaked snow-bearing center ridge, draped side skirts, and trimmed UV corners (~32% less
   *   empty-corner overdraw than rectangular quads!).
   * - Mid (`coarseMid = true`): 5-vertex peaked 3D drooping kite (5 verts, 4 tris) with ~50% less
   *   transparent corner overdraw while preserving the exact arched drooping silhouette & snow normal!
   * - `partTag`: 1.0 = evergreen conifer bough hood (opaque tight shadow caster in Mid depth pass),
   *              2.0 = bare deciduous twig spray (skipped in Mid opaque depth pass).
   */
  addFrondCard(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    width: number,
    cardTile: readonly [number, number],
    opts: {
      arch: number;        // 3D peaked center-spine lift & side-skirt drape
      droop: number;       // curved downward snow-weighted bend at tip (negative = drooping)
      roll: number;        // twist around branch axis (radians)
      snowCatch: number;   // 0..1 snow-holding weight on upper frond ridge
      ao: number;          // vertex color AO
      variantMask: number;
      coarseMid?: boolean;
      spireTip?: boolean;  // true = sharply tapered conical spire profile (wide base -> sharp point!)
      partTag?: number;    // 1.0 = conifer bough, 2.0 = deciduous twig
      tint?: readonly [number, number, number];
    }
  ): void {
    const [col, row] = cardTile;
    const pad = 0.006;
    const u0 = col * 0.25 + pad;
    const u1 = (col + 1) * 0.25 - pad;
    const vBottom = (3 - row) * 0.25 + pad;
    const vTop = (4 - row) * 0.25 - pad;

    const fwd = this.tmpN.copy(dir).normalize();
    const right = this.tmpU.set(0, 1, 0).cross(fwd);
    if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
    right.normalize();
    const up = this.tmpV.crossVectors(fwd, right).normalize();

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
    const partTag = opts.partTag ?? 1.0;
    const isSpire = !!opts.spireTip;

    const emitPoint = (ut: number, vt: number, widthScale: number): number => {
      const uNorm = 0.5 + (ut - 0.5) * widthScale;
      const uCoord = u0 + uNorm * (u1 - u0);
      const vCoord = vBottom + vt * (vTop - vBottom);
      const along = vt * length;
      const side = (uNorm - 0.5) * width;

      // Genuine curved snow-weighted droop (gentle arch out near trunk, steeper sag toward outer tip)
      const bendY = opts.droop * vt * vt * length;
      // 3D hooded roof cross-section: raised central ridge + gently drooping outer needle fringes
      const centerRidge = 1.0 - Math.abs(ut - 0.5) * 2.0; // 1 at spine, 0 at outer rim
      const archProfile = (centerRidge * 0.34 - (1.0 - centerRidge) * 0.20) * (1.0 - vt * 0.24);
      const archOff = opts.arch * archProfile * width;

      const px = origin.x + fwd.x * along + rx * side + ux * archOff;
      const py = origin.y + fwd.y * along + ry * side + uy * archOff + bendY;
      const pz = origin.z + fwd.z * along + rz * side + uz * archOff;

      // Sculpted botanical crown normal:
      // Center ridge tilts strongly upward (catches thick snow pillows & sunlight),
      // while draped side rims & tips tilt outward/downward (framing dark evergreen needles!)
      const radLen = Math.max(0.20, Math.hypot(px, pz));
      const sideSign = ut < 0.45 ? -1 : ut > 0.55 ? 1 : 0;
      const bnx = ux * 0.32 + (px / radLen) * 0.46 + rx * sideSign * 0.24 + fwd.x * 0.14;
      const bny = isSpire
        ? THREE.MathUtils.clamp(0.42 + centerRidge * 0.36 + vt * 0.14, 0.15, 0.94)
        : THREE.MathUtils.clamp(uy * 0.36 + 0.08 + centerRidge * 0.46 - (1.0 - centerRidge) * 0.18 - vt * 0.12, -0.22, 0.96);
      const bnz = uz * 0.32 + (pz / radLen) * 0.46 + rz * sideSign * 0.24 + fwd.z * 0.14;

      const hFrac = THREE.MathUtils.clamp(py / this.baseHeight, 0, 1);
      const flex = Math.pow(hFrac, 1.35) * 0.62 + (0.18 + 0.34 * vt) * (0.5 + 0.5 * Math.min(1, radLen / 3.0));
      // Snow sits thickest on central upper bough ridge; draped outer needle fringes show rich evergreen!
      const snow = THREE.MathUtils.clamp(
        opts.snowCatch * (0.28 + 0.72 * centerRidge) * (0.58 + 0.42 * (1.0 - Math.abs(vt - 0.44))),
        0, 1
      );
      const shade = THREE.MathUtils.clamp(opts.ao * (0.80 + 0.20 * vt + 0.12 * centerRidge), 0.40, 1.08);

      return this.pushVertex(
        px, py, pz,
        bnx, bny, bnz,
        uCoord, vCoord,
        shade * tintR, shade * tintG, shade * tintB,
        snow, flex, partTag, opts.variantMask
      );
    };

    // NOTE ON WINDING: In our basis, up = fwd x right.
    // So any triangle (P, Q, R) with (Q-P) along +fwd and (R-P) along +right has normal +up (CCW front-facing on TOP!).
    if (opts.coarseMid) {
      if (isSpire) {
        // Pointed conical spire Mid card: 6 verts, 4 tris, wide base -> sharp top point, CCW facing +up!
        const bL = emitPoint(0.0, 0.0, 0.96);
        const bM = emitPoint(0.5, 0.0, 0.96);
        const bR = emitPoint(1.0, 0.0, 0.96);
        const mL = emitPoint(0.0, 0.46, 0.68);
        const mR = emitPoint(1.0, 0.46, 0.68);
        const tip = emitPoint(0.5, 1.0, 0.0);
        this.idx.push(
          bL, mL, bM,
          bM, mL, tip,
          bM, tip, mR,
          bM, mR, bR
        );
      } else {
        // Mid bough hood: 6-vertex trimmed peaked hexagon (5 tris, unclipped feathery tip, CCW facing +up!)
        const bM = emitPoint(0.5, 0.0, 0.0);
        const mL = emitPoint(0.0, 0.42, 1.0);
        const mM = emitPoint(0.5, 0.42, 1.0);
        const mR = emitPoint(1.0, 0.42, 1.0);
        const tL = emitPoint(0.0, 1.0, 0.72);
        const tR = emitPoint(1.0, 1.0, 0.72);
        this.idx.push(
          bM, mL, mM,
          bM, mM, mR,
          mL, tL, mM,
          mM, tL, tR,
          mM, tR, mR
        );
      }
      return;
    }

    // Near LOD: 7-vertex sculpted drooping tapered hood (6 tris — genuine 3-row droop curve, peaked 3D ridge,
    // unclipped feathery needle outline, ~24% less empty-corner overdraw than a rectangle, CCW +up front-facing!)
    const r0W = isSpire ? 0.98 : 0.56;
    const r1W = isSpire ? 0.68 : 1.00;
    const r2W = isSpire ? 0.22 : 0.72;
    const r0L = emitPoint(0.0, 0.0, r0W);
    const r0R = emitPoint(1.0, 0.0, r0W);
    const r1L = emitPoint(0.0, 0.45, r1W);
    const r1M = emitPoint(0.5, 0.45, r1W);
    const r1R = emitPoint(1.0, 0.45, r1W);
    const r2L = emitPoint(0.0, 1.0, r2W);
    const r2R = emitPoint(1.0, 1.0, r2W);
    this.idx.push(
      r0L, r1L, r1M,
      r0L, r1M, r0R,
      r0R, r1M, r1R,
      r1L, r2L, r1M,
      r1M, r2L, r2R,
      r1M, r2R, r1R
    );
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
      // S1: Wind-swept asymmetric lean + subtly flagged leeward crown
      const bendX = h2 * height * 0.115 + Math.sin(h * 2.9 + seedOffset) * 0.24 * h;
      const bendZ = -h2 * height * 0.055;
      const asym = x > 0 ? 1.16 : 0.78;
      const scaleXZ = (0.94 + 0.10 * Math.sin(h * Math.PI)) * asym;
      out.set(x * scaleXZ + bendX, y * 0.92, z * 0.94 + bendZ);
    } else if (variant === 2) {
      // S2: Broad fuller-skirted twin-leader silhouette with organic twist
      const twist = h * 0.42;
      const ct = Math.cos(twist), st = Math.sin(twist);
      const rx = x * ct - z * st;
      const rz = x * st + z * ct;
      const flare = 1.14 - 0.08 * h + 0.10 * Math.sin(h * Math.PI * 1.3);
      out.set(rx * flare - h * 0.36, y * 1.02, rz * flare + h2 * 0.42);
    } else {
      // S3: Broad gnarled old-growth (oak/birch/pine) OR slender alpine veteran (spruce/fir/larch)
      const swX = Math.sin(h * 3.2 + seedOffset * 1.3) * (broadVeteran ? 0.68 : 0.36) * h;
      const swZ = Math.cos(h * 2.7 + seedOffset * 0.7) * (broadVeteran ? 0.52 : 0.28) * h;
      const spread = broadVeteran
        ? (1.10 + 0.18 * Math.sin(h * Math.PI * 1.1))
        : (0.86 + 0.12 * Math.sin(h * Math.PI * 1.3 + 0.3));
      out.set(x * spread + swX, y * (broadVeteran ? 0.96 : 1.04), z * spread + swZ);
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

  // 1. Primary Tapered Trunk with Root Flare (-0.75m below grade, ending cleanly inside dense upper spire!)
  const trunkSegs = near ? 9 : 5;
  const trunkPts: THREE.Vector3[] = [];
  const trunkRad: number[] = [];
  let cx = 0, cz = 0;
  for (let i = 0; i <= trunkSegs; i++) {
    const t = i / trunkSegs;
    const y = i === 0 ? -0.75 : t * H * (isPine ? 0.88 : 0.92);
    if (i > 1) {
      cx += (rng() - 0.5) * (isPine ? 0.26 : 0.08);
      cz += (rng() - 0.5) * (isPine ? 0.26 : 0.08);
    }
    trunkPts.push(new THREE.Vector3(cx, y, cz));
    const rootFlare = i === 0 ? 1.48 : i === 1 ? 1.12 : 1.0;
    trunkRad.push(Math.max(0.022, meta.trunkRadius * (1 - t * 0.91) * rootFlare));
  }
  b.addLimbChain(trunkPts, trunkRad, near ? 6 : 4, 15, true, meta.barkStrip, 0.64);

  const trunkAt = (t: number, out = new THREE.Vector3()) => {
    const f = THREE.MathUtils.clamp(t, 0, 1) * (trunkPts.length - 1);
    const i0 = Math.min(trunkPts.length - 2, Math.floor(f));
    return out.lerpVectors(trunkPts[i0], trunkPts[i0 + 1], f - i0);
  };

  // 2. Codominant Twin Leader strictly for Silhouette S2 (bit 2 = mask 4) -> genuine topological difference!
  {
    const splitT = isPine ? 0.44 : 0.42;
    const base = trunkAt(splitT);
    const leaderPts: THREE.Vector3[] = [base.clone()];
    const leaderRad: number[] = [meta.trunkRadius * 0.42];
    const dirAng = isPine ? 0.75 : 2.15;
    const steps = near ? 5 : 3;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const spread = (isPine ? 1.75 : 1.15) * Math.sin(f * Math.PI * 0.65);
      leaderPts.push(new THREE.Vector3(
        base.x + Math.cos(dirAng) * spread,
        base.y + f * (H * 0.44),
        base.z + Math.sin(dirAng) * spread
      ));
      leaderRad.push(Math.max(0.022, meta.trunkRadius * 0.40 * (1 - f * 0.86)));
    }
    b.addLimbChain(leaderPts, leaderRad, near ? 5 : 3, 4, true, meta.barkStrip, 0.68);
    const cardDir = new THREE.Vector3();
    for (let i = 1; i < leaderPts.length; i++) {
      const p = leaderPts[i];
      const f = i / (leaderPts.length - 1);
      const count = near ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const a = dirAng + k * 2.1 + i * 0.9;
        const slopeDown = isPine ? (-0.22 + f * 0.16) : (-0.48 + f * 0.24);
        cardDir.set(Math.cos(a), slopeDown, Math.sin(a)).normalize();
        const len = (2.10 - f * 1.15) * (isPine ? 1.12 : 0.94);
        b.addFrondCard(p, cardDir, len, len * 0.88, meta.cardB, {
          arch: 0.42, droop: isPine ? -0.14 : -0.30, roll: (rng() - 0.5) * 0.28,
          snowCatch: meta.snowAffinity * (0.76 + 0.24 * f), ao: 0.80 + 0.16 * f,
          variantMask: 4, coarseMid: !near, partTag: 1.0,
        });
      }
    }
    // Tapered spire cap on S2 codominant leader (zero blunt tip!)
    const topL = leaderPts[leaderPts.length - 1].clone();
    topL.y -= 0.45;
    for (let k = 0; k < (near ? 2 : 1); k++) {
      const a = dirAng + k * (Math.PI * 0.5);
      cardDir.set(0, 1, 0);
      b.addFrondCard(topL, cardDir, 1.65, 1.15, meta.cardB, {
        arch: 0.28, droop: 0.0, roll: a,
        snowCatch: meta.snowAffinity * 0.95, ao: 0.94,
        variantMask: 4, coarseMid: !near, spireTip: true, partTag: 1.0,
      });
    }
  }

  // 3. Dense, Conical, Snow-Weighted Drooping Whorls (reaching near the ground, jagged alpine silhouette!)
  const whorlStart = isPine ? 0.16 : isFir ? 0.04 : 0.045;
  const whorlEnd = isPine ? 0.90 : 0.915;
  const whorlCount = near ? (isPine ? 13 : 15) : 9;
  const boughOrigin = new THREE.Vector3();
  const boughDir = new THREE.Vector3();
  const cardPos = new THREE.Vector3();

  for (let w = 0; w < whorlCount; w++) {
    const wf = w / Math.max(1, whorlCount - 1);
    const t = THREE.MathUtils.lerp(whorlStart, whorlEnd, Math.pow(wf, 0.94));
    trunkAt(t, boughOrigin);

    let crownR: number;
    const rngW = 0.80 + 0.36 * rng();
    if (isPine) {
      const bell = 0.68 + 0.38 * Math.sin(Math.min(1, wf * 1.38) * Math.PI * 0.68);
      const cone = Math.pow(Math.max(0.06, 1.0 - wf * 0.72), 0.70);
      crownR = meta.crownRadius * (0.22 + 0.78 * cone) * bell * rngW;
    } else if (isFir) {
      const skirt = 0.84 + 0.22 * Math.sin(Math.min(1, wf * 3.2) * Math.PI * 0.5);
      const cone = Math.pow(Math.max(0.02, 1.0 - wf * 0.90), 0.74);
      crownR = meta.crownRadius * (0.10 + 0.90 * cone) * skirt * rngW;
    } else {
      const skirt = 0.84 + 0.22 * Math.sin(Math.min(1, wf * 3.4) * Math.PI * 0.5);
      const cone = Math.pow(Math.max(0.02, 1.0 - wf * 0.92), 0.86);
      crownR = meta.crownRadius * (0.09 + 0.91 * cone) * skirt * rngW;
    }

    const branchesInWhorl = near
      ? (wf < 0.68 ? 5 : 4)
      : 3; // Keep 3 branches all the way to the top on Mid -> zero pinched neck!
    const baseYaw = w * 2.39996 + rng() * 0.38;

    for (let k = 0; k < branchesInWhorl; k++) {
      const ang = baseYaw + (k / branchesInWhorl) * Math.PI * 2 + (rng() - 0.5) * 0.38;
      const len = crownR * (0.74 + 0.44 * rng());
      let mask = 15;
      if (wf < 0.14 && k % 2 === 0 && w === 0) mask = 13;
      else if (wf > 0.32 && wf < 0.66 && k === 2 && w % 4 === 1) mask = 7;

      const pitch = isPine
        ? (-0.28 + wf * 0.34 + (rng() - 0.5) * 0.10) // Korean pine: sweeping broad winter boughs catching snow pillows
        : isFir
          ? (-0.56 + wf * 0.34 + (rng() - 0.5) * 0.09)
          : (-0.52 + wf * 0.32 + (rng() - 0.5) * 0.10);

      const p0 = boughOrigin.clone();
      const sinP = Math.sin(pitch), cosP = Math.cos(pitch);
      const midSag = isPine ? -0.07 * len : -0.15 * len;
      const tipSag = isPine ? -0.12 * len : -0.24 * len;
      const p1 = new THREE.Vector3(
        p0.x + Math.cos(ang) * cosP * len * 0.55,
        p0.y + sinP * len * 0.55 + midSag,
        p0.z + Math.sin(ang) * cosP * len * 0.55
      );
      const p2 = new THREE.Vector3(
        p0.x + Math.cos(ang) * cosP * len,
        p0.y + sinP * len + tipSag,
        p0.z + Math.sin(ang) * cosP * len
      );

      if (near && wf < 0.58 && ((isPine && k % 2 === 0 && len > 1.1) || (!isPine && k % 2 === 0 && len > 1.35))) {
        const br0 = Math.max(0.028, meta.trunkRadius * (0.34 - wf * 0.18) * (isPine ? 1.30 : 0.92));
        b.addLimbChain([p0, p1, p2], [br0, br0 * 0.55, br0 * 0.20], 4, mask, false, meta.barkStrip, 0.58);
      }

      const primaryCard = wf > 0.62 || (w + k) % 3 === 0 ? meta.cardB : meta.cardA;
      const cardLen = len * (near ? 1.06 : 1.42) + (isPine ? 0.72 : 0.52);
      const cardW = cardLen * (near ? (isPine ? 1.00 : isFir ? 1.02 : 0.94) : (isPine ? 1.32 : 1.24));

      cardPos.lerpVectors(p0, p1, near ? 0.06 : 0.02);
      cardPos.y += near ? 0.12 : 0.18;
      boughDir.subVectors(p2, cardPos).normalize();
      boughDir.y += isPine ? 0.14 : 0.16;
      boughDir.normalize();

      const aoOuter = 0.68 + 0.28 * wf;
      const snowTop = meta.snowAffinity * (0.72 + 0.28 * wf) * (0.82 + 0.28 * rng());

      b.addFrondCard(cardPos, boughDir, cardLen, cardW, primaryCard, {
        arch: isPine ? 0.36 : 0.44,
        droop: isPine ? (-0.20 + wf * 0.12) : isFir ? (-0.36 + wf * 0.10) : (-0.34 + wf * 0.10),
        roll: (rng() - 0.5) * 0.26,
        snowCatch: Math.min(1, snowTop),
        ao: aoOuter,
        variantMask: mask,
        coarseMid: !near,
        partTag: 1.0,
      });

      // Near LOD: shadowed deep-evergreen under-bough drape (creates Steep's rich dark-pine-under-snow contrast!)
      if (near && wf < 0.72 && k % 2 === 0 && len > 0.95) {
        boughDir.subVectors(p2, p0).normalize();
        boughDir.y -= 0.16;
        boughDir.normalize();
        cardPos.lerpVectors(p0, p1, 0.18);
        cardPos.y -= 0.26;
        b.addFrondCard(cardPos, boughDir, cardLen * 0.82, cardW * 0.80, meta.cardA, {
          arch: 0.26,
          droop: -0.34,
          roll: (k % 4 === 0 ? 0.22 : -0.22),
          snowCatch: 0.03,
          ao: 0.46 + 0.16 * wf,
          variantMask: mask,
          coarseMid: false,
          partTag: 1.0,
        });
      }
    }
  }

  // 4. Natural Tapered Conical Leader Spire (Spruce/Fir) or Layered Domed Crown (Korean Pine)
  // Built with wide-base-to-sharp-point spireTip geometry + pointed cardB texture -> ZERO vertical rectangular antennas!
  if (isPine) {
    const topOrigin = trunkAt(0.84);
    const capCount = near ? 5 : 4;
    for (let i = 0; i < capCount; i++) {
      const a = (i / capCount) * Math.PI * 2 + 0.35;
      boughDir.set(Math.cos(a) * 0.58, 0.81, Math.sin(a) * 0.58).normalize();
      b.addFrondCard(topOrigin, boughDir, near ? 2.75 : 3.05, near ? 2.55 : 2.95, meta.cardB, {
        arch: 0.38, droop: -0.18, roll: (rng() - 0.5) * 0.24,
        snowCatch: meta.snowAffinity, ao: 0.94, variantMask: 15, coarseMid: !near,
        spireTip: true, partTag: 1.0,
      });
    }
    // Soft central crown tuft completing the rounded-conical pine silhouette
    const crownPeak = trunkAt(0.92);
    for (let i = 0; i < (near ? 2 : 1); i++) {
      const a = i * (Math.PI * 0.5) + 0.4;
      boughDir.set(0, 1, 0);
      b.addFrondCard(crownPeak, boughDir, 1.85, 2.05, meta.cardB, {
        arch: 0.32, droop: 0.0, roll: a,
        snowCatch: meta.snowAffinity, ao: 0.98, variantMask: 15, coarseMid: !near,
        spireTip: true, partTag: 1.0,
      });
    }
  } else {
    // Seamless conical alpine spire: starts deep inside the upper whorls (0.78 H) and tapers smoothly
    // from a full collar right up to a razor-crisp feathery snow-dusted tip at ~1.03 H (ZERO pinched neck!)
    const spireBase = trunkAt(0.78);
    const spirePanels = near ? 3 : 2;
    const spireH = H * 0.25;
    const spireW = isFir ? 2.15 : 1.95;
    for (let i = 0; i < spirePanels; i++) {
      const a = (i / spirePanels) * Math.PI + 0.22;
      boughDir.set(0, 1, 0);
      b.addFrondCard(spireBase, boughDir, spireH, spireW, meta.cardB, {
        arch: 0.24, droop: 0.0, roll: a,
        snowCatch: meta.snowAffinity * 0.96, ao: 0.94, variantMask: 15, coarseMid: !near,
        spireTip: true, partTag: 1.0,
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

  // 1. Primary Trunk (Birch gets realistic shaded grey-cream + dark rugged lower-trunk darkening!)
  const trunkSegs = near ? 8 : 5;
  const trunkPts: THREE.Vector3[] = [];
  const trunkRad: number[] = [];
  let cx = 0, cz = 0;
  const trunkTopFrac = isOak ? 0.56 : isBirch ? 0.72 : 0.92;
  for (let i = 0; i <= trunkSegs; i++) {
    const t = i / trunkSegs;
    const y = i === 0 ? -0.75 : t * H * trunkTopFrac;
    if (i > 0) {
      if (isErman) {
        cx = Math.sin(t * Math.PI * 0.85) * 0.74 + (rng() - 0.5) * 0.14;
        cz = Math.sin(t * Math.PI * 1.1) * 0.28 + (rng() - 0.5) * 0.14;
      } else if (isBirch) {
        cx += (rng() - 0.5) * 0.26;
        cz += (rng() - 0.5) * 0.26;
      } else if (isOak) {
        cx += (rng() - 0.5) * 0.34;
        cz += (rng() - 0.5) * 0.34;
      } else {
        cx += (rng() - 0.5) * 0.08;
        cz += (rng() - 0.5) * 0.08;
      }
    }
    trunkPts.push(new THREE.Vector3(cx, y, cz));
    const flare = i === 0 ? 1.52 : i === 1 ? 1.14 : 1.0;
    trunkRad.push(Math.max(0.026, meta.trunkRadius * (1 - t * (isOak ? 0.65 : 0.86)) * flare));
  }
  b.addLimbChain(
    trunkPts, trunkRad, near ? 6 : 4, 15, true, barkStrip,
    isBirch ? 0.68 : 0.64,
    isBirch ? 0.42 : 0.64
  );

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
    const twinRad: number[] = [meta.trunkRadius * 0.70];
    const ang = isBirch ? 1.15 : 2.35;
    const segs = near ? 5 : 3;
    for (let i = 1; i <= segs; i++) {
      const f = i / segs;
      const spread = (isBirch ? 2.15 : 2.60) * Math.pow(f, 0.80);
      twinPts.push(new THREE.Vector3(
        base.x + Math.cos(ang) * spread + (rng() - 0.5) * 0.22,
        base.y + f * H * (isBirch ? 0.70 : 0.48),
        base.z + Math.sin(ang) * spread + (rng() - 0.5) * 0.22
      ));
      twinRad.push(Math.max(0.024, meta.trunkRadius * 0.62 * (1 - f * 0.80)));
    }
    b.addLimbChain(twinPts, twinRad, near ? 5 : 3, 4, true, barkStrip, isBirch ? 0.70 : 0.66, isBirch ? 0.46 : 0.66);
    const dir = new THREE.Vector3();
    for (let i = Math.floor(segs * 0.38); i < twinPts.length; i++) {
      const p = twinPts[i];
      for (let k = 0; k < (near ? 2 : 1); k++) {
        const a = ang + (k - 0.5) * 1.4 + i * 0.7;
        dir.set(Math.cos(a), 0.52, Math.sin(a)).normalize();
        b.addFrondCard(p, dir, 2.40, 2.20, isErman ? meta.cardB : meta.cardA, {
          arch: 0.22, droop: 0.02, roll: (rng() - 0.5) * 0.55,
          snowCatch: meta.snowAffinity, ao: 0.84, variantMask: 4, coarseMid: !near, partTag: 2.0,
        });
      }
    }
  }

  // 3. Species-Specific 3D Bough Skeleton + Fine Winter Twig Cards (partTag = 2.0)
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();

  if (isLarch) {
    const whorls = near ? 12 : 8;
    for (let w = 0; w < whorls; w++) {
      const wf = w / Math.max(1, whorls - 1);
      const t = THREE.MathUtils.lerp(0.14, 0.91, wf);
      trunkAt(t, origin);
      const reach = meta.crownRadius * (0.14 + 0.86 * Math.pow(1 - wf * 0.88, 0.80)) * (0.86 + 0.26 * rng());
      const count = near ? (wf < 0.72 ? 4 : 3) : (wf < 0.65 ? 3 : 2);
      const yaw0 = w * 2.39996 + rng() * 0.4;

      for (let k = 0; k < count; k++) {
        const ang = yaw0 + (k / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        const len = reach * (0.78 + 0.40 * rng());
        const mask = wf < 0.26 && k === 0 ? 13 : wf > 0.4 && k === 2 && w % 3 === 0 ? 7 : 15;
        const p0 = origin.clone();
        const p1 = new THREE.Vector3(
          p0.x + Math.cos(ang) * len * 0.56,
          p0.y - len * (0.28 - wf * 0.16),
          p0.z + Math.sin(ang) * len * 0.56
        );
        const p2 = new THREE.Vector3(
          p0.x + Math.cos(ang) * len,
          p0.y - len * (0.20 - wf * 0.24),
          p0.z + Math.sin(ang) * len
        );
        const r0 = Math.max(0.022, meta.trunkRadius * (0.30 - wf * 0.18));
        if (near || w % 2 === 0) {
          b.addLimbChain([p0, p1, p2], [r0, r0 * 0.50, r0 * 0.18], 4, mask, false, barkStrip, 0.70);
        }
        dir.subVectors(p2, p0).normalize();
        const cardPos = p0.clone().lerp(p1, 0.22);
        const cLen = len * (near ? 0.96 : 1.24) + 0.50;
        b.addFrondCard(cardPos, dir, cLen, cLen * 0.84, (w + k) % 2 === 0 ? meta.cardA : meta.cardB, {
          arch: 0.24, droop: -0.20, roll: (rng() - 0.5) * 0.50,
          snowCatch: meta.snowAffinity * (0.7 + 0.3 * wf), ao: 0.80 + 0.16 * wf,
          variantMask: mask, coarseMid: !near, partTag: 2.0,
        });
      }
    }
    // Delicate tapered winter larch leader spire (wide base -> fine point, ZERO rectangular brush!)
    trunkAt(0.84, origin);
    const larchSpireN = near ? 3 : 2;
    for (let i = 0; i < larchSpireN; i++) {
      const a = (i / larchSpireN) * Math.PI + 0.2;
      dir.set(0, 1, 0);
      b.addFrondCard(origin, dir, H * 0.19, 1.50, meta.cardB, {
        arch: 0.18, droop: 0.0, roll: a, snowCatch: meta.snowAffinity, ao: 0.90,
        variantMask: 15, coarseMid: !near, spireTip: true, partTag: 2.0,
      });
    }
  } else {
    // Broadleaf Winter Architecture: Graceful Ascending Birch / Wide Gnarled Mongolian Oak!
    const mainLimbs = near ? (isOak ? 11 : 10) : 7;
    const startFrac = isOak ? 0.34 : 0.28;
    const darkTwigStrip = isBirch ? 0 : barkStrip;

    for (let m = 0; m < mainLimbs; m++) {
      const mf = m / Math.max(1, mainLimbs - 1);
      const t = THREE.MathUtils.lerp(startFrac, 0.96, mf);
      trunkAt(t, origin);
      const ang = m * 2.39996 + (rng() - 0.5) * 0.40;
      const mask = m === 0 ? 13 : m === 3 ? 7 : 15;

      const reach = meta.crownRadius * (isOak ? (0.84 + 0.38 * rng()) : (0.70 + 0.34 * rng())) * (1.08 - mf * 0.38);
      const rise = H * (isOak ? (0.18 + 0.12 * (1 - mf * 0.35)) : (0.20 + 0.13 * (1 - mf * 0.35))) * (0.85 + 0.28 * rng());
      const crook = isOak ? 0.56 : isErman ? 0.46 : 0.22;

      const p0 = origin.clone();
      const p1 = new THREE.Vector3(
        p0.x + Math.cos(ang) * reach * 0.54 + (rng() - 0.5) * crook,
        p0.y + rise * 0.54,
        p0.z + Math.sin(ang) * reach * 0.54 + (rng() - 0.5) * crook
      );
      const p2 = new THREE.Vector3(
        p0.x + Math.cos(ang) * reach + (rng() - 0.5) * crook * 1.4,
        p0.y + rise + (rng() - 0.5) * 0.32,
        p0.z + Math.sin(ang) * reach + (rng() - 0.5) * crook * 1.4
      );
      const r0 = Math.max(0.030, meta.trunkRadius * (0.46 - mf * 0.20));
      b.addLimbChain([p0, p1, p2], [r0, r0 * 0.56, r0 * 0.22], near ? 5 : 3, mask, false, barkStrip, isBirch ? 0.72 : 0.68);

      const subBranches = near ? 2 : 1;
      for (let s = 0; s < subBranches; s++) {
        const side = s === 0 ? 1 : -1;
        const forkBase = s === 0 ? p1 : p1.clone().lerp(p2, 0.45);
        const sAng = ang + side * (isOak ? 0.72 : 0.54) + (rng() - 0.5) * 0.24;
        const sLen = reach * (0.52 + 0.22 * rng());
        const sTip = new THREE.Vector3(
          forkBase.x + Math.cos(sAng) * sLen,
          forkBase.y + rise * (0.34 + 0.20 * rng()),
          forkBase.z + Math.sin(sAng) * sLen
        );
        if (near) {
          b.addLimbChain([forkBase, sTip], [r0 * 0.40, r0 * 0.14], 4, mask, false, darkTwigStrip, 0.72);
        }

        dir.subVectors(sTip, forkBase).normalize();
        const cardTile = isBirch
          ? (isErman ? meta.cardB : (s === 0 ? meta.cardA : meta.cardB))
          : (mf < 0.48 && (m + s) % 3 === 0 ? meta.cardB : meta.cardA);
        const cLen = (isOak ? 2.60 : 2.50) * (near ? 0.96 : 1.44);
        const cW = cLen * (isOak ? 1.00 : 0.98);
        b.addFrondCard(forkBase.clone().lerp(sTip, near ? 0.28 : 0.08), dir, cLen, cW, cardTile, {
          arch: 0.24, droop: isBirch ? -0.08 : 0.02, roll: side * 0.42 + (rng() - 0.5) * 0.38,
          snowCatch: meta.snowAffinity * (0.7 + 0.3 * mf), ao: 0.82 + 0.12 * mf,
          variantMask: mask, coarseMid: !near, partTag: 2.0,
        });
      }

      dir.subVectors(p2, p1).normalize();
      const termTile = isBirch ? (isErman ? meta.cardB : meta.cardA) : (m % 4 === 0 ? meta.cardB : meta.cardA);
      const tLen = (isOak ? 2.80 : 2.50) * (near ? 0.98 : 1.42);
      b.addFrondCard(p1.clone().lerp(p2, near ? 0.26 : 0.06), dir, tLen, tLen * 1.00, termTile, {
        arch: 0.22, droop: isBirch ? -0.10 : 0.04, roll: (rng() - 0.5) * 0.75,
        snowCatch: meta.snowAffinity, ao: 0.86, variantMask: mask, coarseMid: !near, partTag: 2.0,
      });
    }

    trunkAt(0.95, origin);
    const capCount = near ? 4 : 3;
    for (let i = 0; i < capCount; i++) {
      const a = (i / capCount) * Math.PI * 2 + 0.5;
      dir.set(Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62).normalize();
      b.addFrondCard(origin, dir, near ? 2.40 : 2.90, near ? 2.25 : 2.85, isBirch ? (isErman ? meta.cardB : meta.cardA) : meta.cardA, {
        arch: 0.22, droop: 0.02, roll: a * 0.4,
        snowCatch: meta.snowAffinity, ao: 0.90, variantMask: 15, coarseMid: !near, partTag: 2.0,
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
