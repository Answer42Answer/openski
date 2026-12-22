import * as THREE from 'three';
import type { CityData, LandmarkData, LiftData, TerrainMeta, TrailData } from '../types';
import { PisteEdges } from './PisteEdges';
import { roadsideGroves } from './District';
import type { CollisionWorld } from './CollisionWorld';
import {
  getTreeCrownRadius,
  pickSpeciesForSite,
  selectRegionalBiome,
  SPECIES_META,
  type RegionalBiome,
  type SpeciesId,
} from './TreeSpecies';

/**
 * Deterministic, real-data-driven clustered forest placement engine.
 *
 * Zero DOM/WebGL dependencies so the exact same placement code runs both in-browser
 * and in offline verification across all resorts.
 *
 * Placement guarantees:
 * - Reads run edges exclusively through PisteEdges (`samples`, `clearance`)
 * - Never places a tree inside any run (`PisteEdges.clearance >= 1.1 m`)
 * - Never places a tree inside any lift corridor (`>= 7.5 m` each side of pylon spans)
 * - Never places a tree inside any building, lodge plaza, or terrain park feature
 * - Forms a continuous, irregular forest wall starting 1–4 m outside `clearance = 0` where data says forest
 * - Places zero forest where real data says open terrain (e.g. upper Jiangjunshan)
 * - Registers trunk-radius-only circles into CollisionWorld spatial grid
 */

export interface ForestTerrainQuery {
  readonly meta: TerrainMeta;
  getBaseHeight(x: number, z: number): number;
  getNormal(x: number, z: number, out?: THREE.Vector3, eps?: number): THREE.Vector3;
  sampleSplat(x: number, z: number): [number, number, number, number];
  /** Optional CPU winter_cover.bin image (Uint8Array, width x height). */
  winterCover?: { data: Uint8Array; width: number; height: number } | null;
}

export interface ForestParkQuery {
  isNearFeature(x: number, z: number, extraPad?: number): boolean;
}

export interface ForestNetPlanQuery {
  readonly nets: readonly {
    readonly sections: readonly { readonly points: readonly { x: number; z: number }[] }[];
    readonly secondRow: readonly { readonly points: readonly { x: number; z: number }[] }[];
  }[];
  readonly cNets?: readonly {
    readonly sections: readonly { readonly points: readonly { x: number; z: number }[] }[];
  }[];
}

export interface ForestPlacementInput {
  terrain: ForestTerrainQuery;
  pisteEdges: PisteEdges;
  trails: readonly TrailData[];
  lifts: readonly LiftData[];
  landmarks: readonly LandmarkData[];
  chaletZones: readonly [number, number][];
  city: CityData;
  collisions: CollisionWorld;
  park: ForestParkQuery;
  /** Optional safety-net plan (B-net, A-net, C-net) so tree crowns never reach a net line. */
  netPlan?: ForestNetPlanQuery | null;
  hasJilinLandmarks?: boolean;
  mobilePerf?: boolean;
}

export interface ForestCell {
  cx: number;
  cz: number;
  start: number;
  count: number;
  minY: number;
  maxY: number;
}

/** Sunlit edge-wall tree record for cheap projected canopy shadows beyond the directional shadow map. */
export interface EdgeShadowTree {
  x: number;
  y: number;
  z: number;
  height: number;
  crownRadius: number;
  opacity: number;
}

export interface ForestPlacementResult {
  biome: RegionalBiome;
  activeSpecies: readonly SpeciesId[];
  count: number;
  /** Spatially sorted Structure-of-Arrays (sorted by 32 m cell for O(local) Near/Mid streaming). */
  tx: Float32Array;
  ty: Float32Array;
  tz: Float32Array;
  scaleXZ: Float32Array;
  scaleY: Float32Array;
  yaw: Float32Array;
  leanX: Float32Array;
  leanZ: Float32Array;
  speciesIdx: Uint8Array;
  variantIdx: Uint8Array;
  snowLoad: Uint8Array;
  tintHash: Uint8Array;
  /** 32 m x 32 m spatial cell map keyed by `cellKey32(cx, cz)`. */
  cellSize: number;
  cells: Map<number, ForestCell>;
  /** Edge trees flanking ski runs for beyond-shadow-map projected canopy shadows. */
  edgeShadowTrees: EdgeShadowTree[];
  /** Per-species total counts (aligned with `activeSpecies`). */
  speciesCounts: number[];
}

export const FOREST_CELL_SIZE = 32;
export const MIN_PISTE_CLEARANCE = 1.1;
export const LIFT_CORRIDOR_HALF_WIDTH = 7.5;

export function cellKey32(cx: number, cz: number): number {
  return (cx + 16384) * 32768 + (cz + 16384);
}

// =========================================================================
// DETERMINISTIC INTEGER HASH & COHERENT 2D VALUE NOISE (ZERO Math.random!)
// =========================================================================
function hash2i(x: number, z: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = hash2i(ix, iz, seed);
  const b = hash2i(ix + 1, iz, seed);
  const c = hash2i(ix, iz + 1, seed);
  const d = hash2i(ix + 1, iz + 1, seed);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

function fbm2(x: number, z: number, seed: number): number {
  return (
    0.54 * vnoise2(x, z, seed) +
    0.30 * vnoise2(x * 2.03 + 17.1, z * 2.03 - 11.4, seed + 31) +
    0.16 * vnoise2(x * 4.11 - 7.3, z * 4.11 + 23.7, seed + 67)
  );
}

// =========================================================================
// FAST LIFT CORRIDOR + PISTE END-CAP SPATIAL INDEX
// =========================================================================
interface LiftSeg {
  ax: number;
  az: number;
  dx: number;
  dz: number;
  len2: number;
  r2: number;
}

interface CircleClear {
  x: number;
  z: number;
  r2: number;
}

function buildLiftIndex(lifts: readonly LiftData[]) {
  const cell = 48;
  const grid = new Map<number, LiftSeg[]>();
  const terminals: CircleClear[] = [];
  const key = (cx: number, cz: number) => (cx + 16384) * 32768 + (cz + 16384);

  for (const lf of lifts) {
    const pyl = lf.pylons;
    if (pyl.length < 2) continue;
    const halfW = LIFT_CORRIDOR_HALF_WIDTH;
    const r2 = halfW * halfW;

    for (let i = 0; i < pyl.length - 1; i++) {
      const ax = pyl[i][0], az = pyl[i][2];
      const bx = pyl[i + 1][0], bz = pyl[i + 1][2];
      const dx = bx - ax, dz = bz - az;
      const seg: LiftSeg = { ax, az, dx, dz, len2: dx * dx + dz * dz, r2 };
      const minX = Math.floor((Math.min(ax, bx) - halfW) / cell);
      const maxX = Math.floor((Math.max(ax, bx) + halfW) / cell);
      const minZ = Math.floor((Math.min(az, bz) - halfW) / cell);
      const maxZ = Math.floor((Math.max(az, bz) + halfW) / cell);
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const k = key(cx, cz);
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(seg);
        }
      }
    }

    if (lf.type !== 'magic_carpet') {
      const termR = lf.type === 'gondola' ? 13.0 : 11.5;
      terminals.push(
        { x: pyl[0][0], z: pyl[0][2], r2: termR * termR },
        { x: pyl[pyl.length - 1][0], z: pyl[pyl.length - 1][2], r2: termR * termR }
      );
    }
  }

  return (x: number, z: number): boolean => {
    for (let i = 0; i < terminals.length; i++) {
      const t = terminals[i];
      const dx = x - t.x, dz = z - t.z;
      if (dx * dx + dz * dz < t.r2) return true;
    }
    const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const u = s.len2 > 1e-4 ? THREE.MathUtils.clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2, 0, 1) : 0;
      const dx = x - (s.ax + s.dx * u);
      const dz = z - (s.az + s.dz * u);
      if (dx * dx + dz * dz < s.r2) return true;
    }
    return false;
  };
}

interface NetSeg2D {
  ax: number;
  az: number;
  dx: number;
  dz: number;
  len2: number;
}

/**
 * Fast O(1) spatial hash of all B-net, A-net, and C-net line segments (16 m buckets)
 * so tree planting clears every tree whose rendered crown would reach a net line.
 */
function buildNetLineIndex(netPlan: ForestNetPlanQuery | null | undefined) {
  if (!netPlan) return null;
  const cell = 16;
  const grid = new Map<number, NetSeg2D[]>();
  const key = (cx: number, cz: number) => (cx + 16384) * 32768 + (cz + 16384);
  let totalSegs = 0;

  const addSection = (pts: readonly { x: number; z: number }[]) => {
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1].x;
      const az = pts[i - 1].z;
      const bx = pts[i].x;
      const bz = pts[i].z;
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-4) continue;
      const seg: NetSeg2D = { ax, az, dx, dz, len2 };
      const minX = Math.floor(Math.min(ax, bx) / cell) - 1;
      const maxX = Math.floor(Math.max(ax, bx) / cell) + 1;
      const minZ = Math.floor(Math.min(az, bz) / cell) - 1;
      const maxZ = Math.floor(Math.max(az, bz) / cell) + 1;
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const k = key(cx, cz);
          let arr = grid.get(k);
          if (!arr) {
            arr = [];
            grid.set(k, arr);
          }
          arr.push(seg);
        }
      }
      totalSegs++;
    }
  };

  for (let i = 0; i < netPlan.nets.length; i++) {
    const net = netPlan.nets[i];
    for (let s = 0; s < net.sections.length; s++) addSection(net.sections[s].points);
    for (let s = 0; s < net.secondRow.length; s++) addSection(net.secondRow[s].points);
  }
  if (netPlan.cNets) {
    for (let i = 0; i < netPlan.cNets.length; i++) {
      const cn = netPlan.cNets[i];
      for (let s = 0; s < cn.sections.length; s++) addSection(cn.sections[s].points);
    }
  }
  if (totalSegs === 0) return null;

  return (x: number, z: number): number => {
    const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    if (!list) return Infinity;
    let bestD2 = Infinity;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const u = THREE.MathUtils.clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2, 0, 1);
      const rx = x - (s.ax + s.dx * u);
      const rz = z - (s.az + s.dz * u);
      const d2 = rx * rx + rz * rz;
      if (d2 < bestD2) bestD2 = d2;
    }
    return bestD2 < Infinity ? Math.sqrt(bestD2) : Infinity;
  };
}

/**
 * Sample winter_cover.bin reflectance darkness (0 = bright open snow, 0.3..0.8 = dark tree canopy).
 * Returns -1 when winter cover data is unavailable or outside its valid survey region.
 */
function sampleWinterCover(
  wc: { data: Uint8Array; width: number; height: number } | null | undefined,
  x: number,
  z: number
): number {
  if (!wc || wc.width <= 1 || wc.data.length < wc.width * wc.height) return -1;
  const w = wc.width;
  // Matches WinterCover.ts linear inner projection: 10 m per texel inside +-5120 m
  const u = x * (0.1 / w) + 0.5;
  const v = z * (0.1 / w) + 0.5;
  if (u <= 0.01 || u >= 0.99 || v <= 0.01 || v >= 0.99) return -1;
  const px = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
  const py = Math.min(w - 1, Math.max(0, Math.floor(v * w)));
  return wc.data[py * w + px] / 255;
}

/**
 * Build a fast 16 m Chebyshev/Euclidean chamfer distance-to-run grid from PisteEdges samples
 * and lift corridors (~3 ms total). Drives smooth zone density transitions around ski runs.
 */
function buildRunDistanceField(
  worldSize: number,
  trails: readonly TrailData[],
  pisteEdges: PisteEdges,
  lifts: readonly LiftData[]
) {
  const step = 16;
  const dim = Math.ceil(worldSize / step) + 2;
  const half = worldSize * 0.5;
  const dist = new Float32Array(dim * dim);
  dist.fill(1e6);

  const mark = (x: number, z: number) => {
    const ix = Math.floor((x + half) / step);
    const iz = Math.floor((z + half) / step);
    if (ix >= 0 && ix < dim && iz >= 0 && iz < dim) {
      dist[iz * dim + ix] = 0;
    }
  };

  for (const tr of trails) {
    const samples = pisteEdges.samples(tr.id);
    for (let i = 0; i < samples.length; i++) {
      mark(samples[i].x, samples[i].z);
    }
  }
  for (const lf of lifts) {
    for (let i = 0; i < lf.pylons.length - 1; i++) {
      const a = lf.pylons[i], b = lf.pylons[i + 1];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const n = Math.max(1, Math.ceil(len / step));
      for (let k = 0; k <= n; k++) {
        const f = k / n;
        mark(a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f);
      }
    }
  }

  // Forward & backward chamfer passes (orthogonal = step, diagonal = step * 1.4142)
  const diag = step * 1.41421356;
  for (let z = 0; z < dim; z++) {
    const row = z * dim;
    for (let x = 0; x < dim; x++) {
      let d = dist[row + x];
      if (x > 0) d = Math.min(d, dist[row + x - 1] + step);
      if (z > 0) {
        const up = row - dim;
        d = Math.min(d, dist[up + x] + step);
        if (x > 0) d = Math.min(d, dist[up + x - 1] + diag);
        if (x < dim - 1) d = Math.min(d, dist[up + x + 1] + diag);
      }
      dist[row + x] = d;
    }
  }
  for (let z = dim - 1; z >= 0; z--) {
    const row = z * dim;
    for (let x = dim - 1; x >= 0; x--) {
      let d = dist[row + x];
      if (x < dim - 1) d = Math.min(d, dist[row + x + 1] + step);
      if (z < dim - 1) {
        const dn = row + dim;
        d = Math.min(d, dist[dn + x] + step);
        if (x > 0) d = Math.min(d, dist[dn + x - 1] + diag);
        if (x < dim - 1) d = Math.min(d, dist[dn + x + 1] + diag);
      }
      dist[row + x] = d;
    }
  }

  return {
    step,
    dim,
    half,
    sample(x: number, z: number): number {
      const ix = THREE.MathUtils.clamp(Math.floor((x + half) / step), 0, dim - 1);
      const iz = THREE.MathUtils.clamp(Math.floor((z + half) / step), 0, dim - 1);
      return dist[iz * dim + ix];
    },
  };
}

/**
 * Generate the complete deterministic, clustered, multi-species winter forest for a resort.
 */
export function generateForestPlacement(input: ForestPlacementInput): ForestPlacementResult {
  const {
    terrain,
    pisteEdges,
    trails,
    lifts,
    landmarks,
    chaletZones,
    city,
    collisions,
    park,
    netPlan = null,
    hasJilinLandmarks = false,
    mobilePerf = false,
  } = input;

  const meta = terrain.meta;
  const biome = selectRegionalBiome(meta.originLat, meta.originLon);
  const activeSpecies = biome.activeSpecies;
  const worldSize = meta.worldSize;
  const halfWorld = worldSize * 0.485;
  const forestDensity = meta.forestDensity ?? 1.0;

  // Empty-forest early out (treeless desert/glacier resorts)
  if (forestDensity <= 0.01) {
    return {
      biome,
      activeSpecies,
      count: 0,
      tx: new Float32Array(0),
      ty: new Float32Array(0),
      tz: new Float32Array(0),
      scaleXZ: new Float32Array(0),
      scaleY: new Float32Array(0),
      yaw: new Float32Array(0),
      leanX: new Float32Array(0),
      leanZ: new Float32Array(0),
      speciesIdx: new Uint8Array(0),
      variantIdx: new Uint8Array(0),
      snowLoad: new Uint8Array(0),
      tintHash: new Uint8Array(0),
      cellSize: FOREST_CELL_SIZE,
      cells: new Map(),
      edgeShadowTrees: [],
      speciesCounts: activeSpecies.map(() => 0),
    };
  }

  const treelineMin = meta.treelineMinElev ?? 0;
  const treelineMax = meta.treelineMaxElev ?? 3000;
  const isJiangjunshan = Math.abs(meta.originLat - 47.83) < 0.02 && Math.abs(meta.originLon - 88.15) < 0.02;
  const isZao = Math.abs(meta.originLat - 38.16) < 0.08 && Math.abs(meta.originLon - 140.41) < 0.12;
  const isShiga = Math.abs(meta.originLat - 36.75) < 0.08 && Math.abs(meta.originLon - 138.52) < 0.12;

  const inLiftCorridor = buildLiftIndex(lifts);
  const minDistToNet = buildNetLineIndex(netPlan);
  const runDistField = buildRunDistanceField(worldSize, trails, pisteEdges, lifts);

  // Trail terminal end-caps derived exclusively from PisteEdges.samples() (covers final half-STEP tip cleanly)
  const endCaps: CircleClear[] = [];
  for (const tr of trails) {
    const samples = pisteEdges.samples(tr.id);
    if (samples.length === 0) continue;
    const last = samples[samples.length - 1];
    const r = Math.max(last.left, last.right) + MIN_PISTE_CLEARANCE;
    endCaps.push({
      x: last.x + last.tx * PisteEdges.STEP,
      z: last.z + last.tz * PisteEdges.STEP,
      r2: r * r,
    });
  }

  // Landmark plazas & chalets exclusion circles (buildings themselves use exact collisions.inBuilding)
  const plazaClears: CircleClear[] = [];
  for (const lm of landmarks) {
    if (lm.kind === 'summit_lodge' || lm.kind === 'base_lodge') {
      plazaClears.push({ x: lm.pos[0], z: lm.pos[2], r2: 24 * 24 });
    } else if (hasJilinLandmarks && lm.kind === 'facility') {
      plazaClears.push({ x: lm.pos[0], z: lm.pos[2], r2: 22 * 22 });
    }
  }
  for (const [cx, cz] of chaletZones) {
    plazaClears.push({ x: cx, z: cz, r2: 16.5 * 16.5 });
  }

  // Pre-allocated flat staging buffers & O(1) linked-list Poisson spatial hash (4 m buckets, zero GC!)
  const maxTrees = mobilePerf ? 38_000 : 148_000;
  const rawX = new Float32Array(maxTrees);
  const rawY = new Float32Array(maxTrees);
  const rawZ = new Float32Array(maxTrees);
  const rawSX = new Float32Array(maxTrees);
  const rawSY = new Float32Array(maxTrees);
  const rawYaw = new Float32Array(maxTrees);
  const rawLX = new Float32Array(maxTrees);
  const rawLZ = new Float32Array(maxTrees);
  const rawSp = new Uint8Array(maxTrees);
  const rawVar = new Uint8Array(maxTrees);
  const rawSnow = new Uint8Array(maxTrees);
  const rawTint = new Uint8Array(maxTrees);
  const rawEdge = new Uint8Array(maxTrees); // 1 = piste-edge tree eligible for projected canopy shadow

  const POISSON_BUCKET_MASK = 262143; // 2^18 buckets
  const POISSON_CELL = 4.0;
  const bucketHead = new Int32Array(POISSON_BUCKET_MASK + 1);
  bucketHead.fill(-1);
  const bucketNext = new Int32Array(maxTrees);
  const bucketHash = (cx: number, cz: number) =>
    ((Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) >>> 0) & POISSON_BUCKET_MASK;

  let count = 0;
  const tmpNorm = new THREE.Vector3();

  const isExcluded = (x: number, z: number, street = false, rDistHint = 0): boolean => {
    if (Math.abs(x) > halfWorld || Math.abs(z) > halfWorld) return true;
    // 1. Run exclusion exclusively through PisteEdges (safe fast-skip only far outside any 64 m PisteEdges neighborhood)
    if (rDistHint < 96) {
      if (pisteEdges.clearance(x, z) < MIN_PISTE_CLEARANCE) return true;
      for (let i = 0; i < endCaps.length; i++) {
        const c = endCaps[i];
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz < c.r2) return true;
      }
      // 2. Lift corridor exclusion (~7.5 m each side + terminals; lifts are also seeded in runDistField)
      if (inLiftCorridor(x, z)) return true;
      // 4. Terrain park features (kickers, halfpipes, rails, boxes — always on/near trails)
      if (park.isNearFeature(x, z, 8.5)) return true;
    }
    // 3. Buildings & structures exclusion (exact oriented footprints — checked everywhere including valley city!)
    if (collisions.inBuilding(x, z, street ? 2.2 : 3.2)) return true;
    // 5. Lodge plazas & chalet footprints
    if (!street) {
      for (let i = 0; i < plazaClears.length; i++) {
        const p = plazaClears[i];
        const dx = x - p.x, dz = z - p.z;
        if (dx * dx + dz * dz < p.r2) return true;
      }
    }
    return false;
  };

  const hasPoissonNeighbor = (x: number, z: number, minDist: number): boolean => {
    const r2 = minDist * minDist;
    const radCells = Math.ceil(minDist / POISSON_CELL);
    const cx0 = Math.floor(x / POISSON_CELL);
    const cz0 = Math.floor(z / POISSON_CELL);
    for (let oz = -radCells; oz <= radCells; oz++) {
      for (let ox = -radCells; ox <= radCells; ox++) {
        let idx = bucketHead[bucketHash(cx0 + ox, cz0 + oz)];
        while (idx !== -1) {
          const dx = rawX[idx] - x;
          const dz = rawZ[idx] - z;
          if (dx * dx + dz * dz < r2) return true;
          idx = bucketNext[idx];
        }
      }
    }
    return false;
  };

  const commitTree = (
    x: number,
    y: number,
    z: number,
    elevM: number,
    normal: THREE.Vector3,
    minDist: number,
    zoneScaleBoost: number,
    isEdgeWall: boolean,
    isSaplingHint: boolean,
    street = false,
    forcedScale = 0
  ): boolean => {
    if (count >= maxTrees) return false;
    if (hasPoissonNeighbor(x, z, minDist)) return false;

    const ix = Math.floor(x * 13.7), iz = Math.floor(z * 13.7);
    const h0 = hash2i(ix, iz, 101);
    const h1 = hash2i(ix, iz, 211);
    const h2 = hash2i(ix, iz, 307);
    const h3 = hash2i(ix, iz, 409);
    const h4 = hash2i(ix, iz, 521);

    // Aspect: -normal.z > 0 is north-facing in Northern Hemisphere (+Z is south in local tangent plane)
    const aspectNorth = THREE.MathUtils.clamp(-normal.z * 2.2, -1, 1);
    const standNoise = fbm2(x * 0.014, z * 0.014, 919);

    let spI: number;
    if (street) {
      // Valley street groves favor bare birch/larch
      const birchIdx = activeSpecies.indexOf('birch');
      const larchIdx = activeSpecies.indexOf('larch');
      spI = birchIdx >= 0 && h0 < 0.62 ? birchIdx : larchIdx >= 0 ? larchIdx : 0;
    } else {
      spI = pickSpeciesForSite(biome, elevM, treelineMin, treelineMax, aspectNorth, standNoise, h0);
    }

    const spId = activeSpecies[spI];
    const spMeta = SPECIES_META[spId];
    const variantIdx = Math.floor(h4 * 4) & 3;

    // Elevation treeline stature taper (shorter krummholz & saplings near upper timberline)
    const aboveMin = elevM - treelineMin;
    const belowMax = treelineMax - elevM;
    const treelineTaper = THREE.MathUtils.clamp(Math.min(aboveMin / 70, belowMax / 135), 0.38, 1.0);

    // Zao / Shiga high snow-monster ridge: keep subalpine firs compact around Juhyo monoliths
    const inJuhyoBelt = (isZao && elevM > 1320) || (isShiga && elevM > 1740);

    let scaleY: number;
    let scaleXZ: number;
    if (forcedScale > 0) {
      scaleY = forcedScale;
      scaleXZ = forcedScale * (0.86 + 0.28 * h2);
    } else {
      const sapling = isSaplingHint || h1 < (isEdgeWall ? 0.22 : 0.14);
      const baseS = sapling
        ? 0.38 + 0.30 * h2
        : 0.72 + 0.62 * Math.pow(h2, 0.85);
      scaleY = baseS * biome.heightScale * treelineTaper * (inJuhyoBelt ? 0.72 : 1.0);
      scaleXZ = scaleY * (0.78 + 0.42 * h3) * zoneScaleBoost;
    }

    // Clear trees whose rendered crown would reach a safety-net line, leaving a natural irregular
    // forest edge (scalloped 15–45 m bays & capes + occasional young edge saplings, never a ruler cut).
    if (minDistToNet) {
      const dNet = minDistToNet(x, z);
      if (dNet < 16.0) {
        const crownR = getTreeCrownRadius(spId, variantIdx, scaleXZ);
        const bayWave = fbm2(x * 0.028, z * 0.028, 4211) * 2.4 + vnoise2(x * 0.088, z * 0.088, 4273) * 0.9;
        const desiredClear = crownR + 0.38 + bayWave;
        if (dNet < desiredClear) {
          // In organic forward capes only, allow naturally smaller young trees/saplings if their
          // actual rendered crown still clears the net line with margin!
          const maxSafeCrown = dNet - 0.42;
          const unitCrown = getTreeCrownRadius(spId, variantIdx, 1.0);
          const maxScaleXZ = maxSafeCrown / Math.max(0.5, unitCrown);
          if (bayWave < 1.35 && maxScaleXZ >= 0.32 && h2 < 0.44) {
            const shrunkXZ = Math.min(scaleXZ, maxScaleXZ * (0.78 + 0.18 * h3));
            const ratio = shrunkXZ / Math.max(0.05, scaleXZ);
            scaleXZ = shrunkXZ;
            scaleY = Math.max(0.34, scaleY * Math.min(1.0, ratio * 1.12));
          } else {
            return false;
          }
        }
        // Absolute hard guarantee: no rendered branch tip touches or crosses any net line!
        if (dNet < getTreeCrownRadius(spId, variantIdx, scaleXZ) + 0.30) {
          return false;
        }
      }
    }

    // Also prevent oversized boughs from overhanging groomed runs on unfenced edges while keeping
    // lush, tight irregular glade margins.
    if (!street && isEdgeWall) {
      const runClr = pisteEdges.clearance(x, z);
      const renderedCrown = getTreeCrownRadius(spId, variantIdx, scaleXZ);
      if (runClr < renderedCrown * 0.62) {
        if (minDistToNet) {
          const maxSafeXZ = (runClr - 0.20) / Math.max(0.5, getTreeCrownRadius(spId, variantIdx, 1.0) * 0.62);
          if (maxSafeXZ >= 0.34 && h2 < 0.50) {
            const shrunkXZ = Math.min(scaleXZ, maxSafeXZ * (0.82 + 0.14 * h3));
            const ratio = shrunkXZ / Math.max(0.05, scaleXZ);
            scaleXZ = shrunkXZ;
            scaleY = Math.max(0.35, scaleY * Math.min(1.0, ratio * 1.1));
          } else {
            return false;
          }
        }
      }
    }

    // Inferred cohorts. Keep the existing exclusion tests conservative
    // and the same stem positions. Sheltered groups are taller. Exposed
    // groups have gaps and smaller, less heavily loaded crowns.
    const shelter = THREE.MathUtils.smoothstep(standNoise + .12 * aspectNorth, .25, .72);
    if (!street && !isEdgeWall) {
      scaleY *= .79 + .25 * shelter;
      scaleXZ *= .76 + .24 * shelter;
    }

    // Natural slight trunk lean (subtle downhill creep on steep slopes + random wind lean)
    const slopeLean = Math.min(0.08, Math.hypot(normal.x, normal.z) * 0.14);
    const leanX = normal.x * slopeLean + (h3 - 0.5) * 0.095;
    const leanZ = normal.z * slopeLean + (h4 - 0.5) * 0.095;

    // Snow load: heavier on north aspects, higher elevations, maritime Japan resorts, conifers
    const elevSnow = THREE.MathUtils.clamp((elevM - treelineMin) / Math.max(150, treelineMax - treelineMin), 0, 1);
    const snowF = THREE.MathUtils.clamp(
      spMeta.snowAffinity * biome.snowLoadBias * (0.72 + 0.28 * aspectNorth + 0.22 * elevSnow) * (.54 + .52 * h4 + .37 * shelter),
      0.08,
      1.0
    );

    const idx = count++;
    rawX[idx] = x;
    rawY[idx] = y;
    rawZ[idx] = z;
    rawSX[idx] = scaleXZ;
    rawSY[idx] = scaleY;
    rawYaw[idx] = h1 * Math.PI * 2;
    rawLX[idx] = leanX;
    rawLZ[idx] = leanZ;
    rawSp[idx] = spI;
    rawVar[idx] = variantIdx;
    rawSnow[idx] = Math.round(snowF * 255);
    rawTint[idx] = Math.round((.68*h3+.32*shelter)*255);
    rawEdge[idx] = isEdgeWall && scaleY > 0.62 ? 1 : 0;

    // Insert into O(1) Poisson linked-list bucket
    const bKey = bucketHash(Math.floor(x / POISSON_CELL), Math.floor(z / POISSON_CELL));
    bucketNext[idx] = bucketHead[bKey];
    bucketHead[bKey] = idx;
    return true;
  };

  /**
   * Evaluate real-data site suitability from splat forest channel, winter cover, elevation,
   * slope, aspect, and deterministic stand/clearing clustering.
   * Returns 0 (unsuitable) or local stand density in (0, 1].
   */
  const evaluateForestSuitability = (
    x: number,
    z: number,
    outwardX: number,
    outwardZ: number,
    isEdgeWall: boolean
  ): { density: number; y: number; elevM: number; normal: THREE.Vector3; isClearingRim: boolean } | null => {
    const [, rock, forestLocal, urban] = terrain.sampleSplat(x, z);
    if (urban > 0.12 || rock > 0.52) return null;

    // Near freshly-cut run edges, coarse 6.25 m splat pixels blend piste & forest over 1–2 texels.
    // Probe 8 m outward along the run side normal ONLY to recover the true forest edge signal
    // (on bare mountains like Jiangjunshan, both local and +8 m outward stay near 0 -> still rejected!).
    let forestSig = forestLocal;
    if (isEdgeWall && (outwardX !== 0 || outwardZ !== 0)) {
      const [, rockOut, forestOut, urbanOut] = terrain.sampleSplat(x + outwardX * 8.5, z + outwardZ * 8.5);
      if (urbanOut < 0.25 && rockOut < 0.60) {
        forestSig = Math.max(forestLocal, forestOut * 0.92);
      }
    }

    // Strict real-data threshold: never invent forest where data says there is none!
    const minForestSig = isJiangjunshan ? 0.24 : 0.14;
    if (forestSig < minForestSig) return null;

    const y = terrain.getBaseHeight(x, z);
    const elevM = y + meta.baseElev;
    // Quick elevation reject before finite-difference normal lookup (allows +30 m south aspect margin)
    if (elevM < treelineMin - 5 || elevM > treelineMax + 32) return null;

    // Deterministic multi-scale clustered stand & clearing pattern (cheap early-reject for glades!)
    const macroCluster = fbm2(x * 0.011, z * 0.011, 1301); // 90 m scale clearings & dense groves
    const clearingGate = isEdgeWall
      ? THREE.MathUtils.smoothstep(macroCluster, 0.14, 0.42) // Run walls stay nearly continuous with subtle bays
      : THREE.MathUtils.smoothstep(macroCluster, 0.26, 0.58); // Natural snow glades & clearings inside forest!
    if (clearingGate <= 0.02) return null;

    terrain.getNormal(x, z, tmpNorm, 3.0);

    // Aspect shifts effective treeline slightly higher on sunny south faces (~+26 m)
    const aspectNorth = THREE.MathUtils.clamp(-tmpNorm.z * 2.2, -1, 1);
    const effectiveMaxElev = treelineMax - aspectNorth * 26;
    if (elevM > effectiveMaxElev) return null;

    // Slope steepness check (cliffs > 44 deg stay bare rock/snow)
    const cosSlope = tmpNorm.y; // cos(44 deg) = 0.719, cos(32 deg) = 0.848
    if (cosSlope < 0.719) return null;
    const slopeFactor = THREE.MathUtils.smoothstep(cosSlope, 0.719, 0.88);

    // Treeline upper/lower taper
    const elevFactor = THREE.MathUtils.clamp(
      Math.min((elevM - treelineMin + 15) / 45, (effectiveMaxElev - elevM) / 95),
      0.0,
      1.0
    );
    if (elevFactor <= 0.04) return null;

    // Winter cover modulation: dark winter canopy strengthens stands; bright snow glades open clearings
    const wc = sampleWinterCover(terrain.winterCover, x, z);
    let wcFactor = 1.0;
    if (wc >= 0 && !isEdgeWall) {
      wcFactor = THREE.MathUtils.lerp(0.42, 1.18, THREE.MathUtils.smoothstep(wc, 0.05, 0.34));
    }

    const mesoCluster = fbm2(x * 0.036, z * 0.036, 1709); // 28 m scale tight clumps
    const isClearingRim = !isEdgeWall && macroCluster < 0.42;

    // Sparse regional density (e.g. Jiangjunshan forestDensity = 0.16) stays genuinely sparse & open
    const densScalar = THREE.MathUtils.clamp(forestDensity, 0.05, 1.35);
    let density =
      THREE.MathUtils.smoothstep(forestSig, minForestSig, 0.62) *
      slopeFactor *
      elevFactor *
      wcFactor *
      clearingGate *
      (0.55 + 0.55 * mesoCluster) *
      densScalar;

    // Zao high Juhyo snow-monster belt (>1320 m): thin standard trees so sculpted Juhyo monoliths dominate the ridge
    if ((isZao && elevM > 1320) || (isShiga && elevM > 1740)) {
      density *= 0.32;
    }

    if (density < 0.08) return null;
    return { density: Math.min(1.0, density), y, elevM, normal: tmpNorm, isClearingRim };
  };

  // =========================================================================
  // PASS A — PISTE-EDGE CONTINUOUS FOREST WALL (1–4 m outside clearance = 0,
  //          backed by dense 4–16 m timber wall so no bare snow leaks through!)
  // =========================================================================
  if (forestDensity > 0.20) {
    const frontPerStep = mobilePerf ? 2 : 3;
    const midPerStep = mobilePerf ? 2 : 3;
    const backPerStep = mobilePerf ? 1 : 2;
    const bands = minDistToNet
      ? ([
          { minOff: 1.5, maxOff: 5.8, perStep: frontPerStep, minGap: mobilePerf ? 3.3 : 2.55, edgeFlag: true },
          { minOff: 5.2, maxOff: 11.4, perStep: midPerStep, minGap: mobilePerf ? 3.8 : 2.75, edgeFlag: true },
          { minOff: 10.8, maxOff: 18.5, perStep: backPerStep, minGap: mobilePerf ? 4.4 : 3.10, edgeFlag: false },
        ] as const)
      : ([
          { minOff: 1.15, maxOff: 3.9, perStep: frontPerStep, minGap: mobilePerf ? 3.3 : 2.55, edgeFlag: true },
          { minOff: 3.9, maxOff: 9.2, perStep: midPerStep, minGap: mobilePerf ? 3.8 : 2.75, edgeFlag: true },
          { minOff: 9.2, maxOff: 16.5, perStep: backPerStep, minGap: mobilePerf ? 4.4 : 3.10, edgeFlag: false },
        ] as const);

    for (let ti = 0; ti < trails.length; ti++) {
      const samples = pisteEdges.samples(trails[ti].id);
      for (let si = 0; si < samples.length; si++) {
        const s = samples[si];
        // Side vector matching PisteEdges.ts: side = -1 -> (-tz, tx), side = +1 -> (tz, -tx)?
        // Check PisteEdges.ts line 3 & 79:
        // "side vector = (-tan.z, tan.x)", `side = -dx * s.tz + dz * s.tx`, `side < 0 ? s.left : s.right`.
        // So unit vector toward sideDir (-1 or +1) is (sideDir * -s.tz, sideDir * s.tx)!
        for (const sideDir of [-1, 1] as const) {
          const sx = -s.tz * sideDir;
          const sz = s.tx * sideDir;
          const edgeDist = sideDir < 0 ? s.left : s.right;

          for (let bi = 0; bi < bands.length; bi++) {
            const band = bands[bi];
            for (let k = 0; k < band.perStep; k++) {
              const seedId = ti * 7919 + si * 97 + (sideDir > 0 ? 53 : 19) + bi * 13 + k * 7;
              const jAlong = ((k + hash2i(seedId, si, 601)) / band.perStep - 0.5) * PisteEdges.STEP;
              // Natural irregular waviness along the forest wall (1.15 m .. 4.0 m)
              const wave = vnoise2((s.x + jAlong * s.tx) * 0.08, (s.z + jAlong * s.tz) * 0.08, 701);
              const offFrac = hash2i(seedId, bi, 617) * 0.72 + wave * 0.28;
              const outDist = edgeDist + THREE.MathUtils.lerp(band.minOff, band.maxOff, offFrac);

              const px = s.x + s.tx * jAlong + sx * outDist;
              const pz = s.z + s.tz * jAlong + sz * outDist;
              if (isExcluded(px, pz)) continue;

              const evalRes = evaluateForestSuitability(px, pz, sx, sz, true);
              if (!evalRes) continue;

              // Dense stand probability & tighter spacing on rich forest walls
              if (hash2i(seedId, k, 643) > Math.min(0.98, evalRes.density * 1.35)) continue;
              const localGap = THREE.MathUtils.lerp(band.minGap * 1.45, band.minGap, evalRes.density);
              const saplingHint = bi === 0 && hash2i(seedId, si, 677) < 0.24;
              commitTree(
                px, evalRes.y, pz, evalRes.elevM, evalRes.normal,
                localGap, 1.0, band.edgeFlag, saplingHint
              );
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // PASS B — BUDGET-BALANCED MACRO-BLOCK CLUSTERED POISSON LATTICE (ZONES 1, 2, 3)
  // =========================================================================
  // Pre-counts forested 16 m macro-cells per zone (~2 ms) so tree density adapts cleanly to
  // resort size (6.4 km Songhua Lake vs 8.4 km Niseko vs 10.4 km Jikepulin) with 100% uniform
  // N/S/E/W coverage — never saturating early on the north half of the mountain!
  const sparseStretch = forestDensity < 0.4 ? (1 / Math.sqrt(Math.max(0.12, forestDensity))) : 1.0;
  const minSplatQuick = isJiangjunshan ? 0.24 : 0.14;

  const macroStep = runDistField.step; // 16 m
  const macroDim = runDistField.dim;
  const macroHalf = runDistField.half;
  const z1Dist = mobilePerf ? 85 : 110;
  const z2Dist = mobilePerf ? 420 : 640;

  // Step B1: Fast 16 m macro-cell forest survey (2 ms)
  // Perturb zone boundary organically (+/- 95 m low-freq noise) so aerial views NEVER show a hard contour ring!
  const macroZone = new Uint8Array(macroDim * macroDim); // 0=skip, 1=Z1, 2=Z2, 3=Z3
  const zoneCellCount = [0, 0, 0, 0];
  for (let mz = 0; mz < macroDim; mz++) {
    const czC = (mz + 0.5) * macroStep - macroHalf;
    if (Math.abs(czC) > halfWorld) continue;
    for (let mx = 0; mx < macroDim; mx++) {
      const cxC = (mx + 0.5) * macroStep - macroHalf;
      if (Math.abs(cxC) > halfWorld) continue;
      const [, rkM, fM, uM] = terrain.sampleSplat(cxC, czC);
      if (fM < minSplatQuick * 0.5 || rkM > 0.62 || uM > 0.45) continue;
      const yM = terrain.getBaseHeight(cxC, czC);
      const elevM = yM + meta.baseElev;
      if (elevM < treelineMin - 35 || elevM > treelineMax + 50) continue;
      const jitter = (vnoise2(cxC * 0.0028, czC * 0.0028, 3307) - 0.5) * 180;
      const rDist = runDistField.sample(cxC, czC) + jitter;
      const zId = rDist < z1Dist ? 1 : rDist < z2Dist ? 2 : 3;
      macroZone[mz * macroDim + mx] = zId;
      zoneCellCount[zId]++;
    }
  }

  // Step B2: Compute balanced per-zone sampling rates from remaining budget (never boosts sparse resorts!)
  const targetTotal = mobilePerf ? 34_000 : 132_000;
  const remaining = Math.max(4_000, targetTotal - count);
  const subNByZone = mobilePerf ? [0, 2, 1, 1] : [0, sparseStretch > 1.3 ? 2 : 4, 2, 1];
  const zoneShare = [0, 0.44, 0.34, 0.22];
  const expectedAccept = [0, 0.38, 0.42, 0.48];
  const zoneSampleProb = [0, 1, 1, 1];
  for (let z = 1; z <= 3; z++) {
    const rawCands = zoneCellCount[z] * subNByZone[z] * subNByZone[z] * expectedAccept[z];
    if (rawCands > 1) {
      zoneSampleProb[z] = Math.min(1.0, (remaining * zoneShare[z]) / rawCands);
    }
  }

  // Step B3: Sweep all forested 16 m macro-cells evenly across the whole mountain with smooth radial taper
  for (let mz = 0; mz < macroDim && count < maxTrees; mz++) {
    const cz0 = mz * macroStep - macroHalf;
    for (let mx = 0; mx < macroDim && count < maxTrees; mx++) {
      const zId = macroZone[mz * macroDim + mx];
      if (zId === 0) continue;
      const cx0 = mx * macroStep - macroHalf;
      const rDist = runDistField.sample(cx0 + macroStep * 0.5, cz0 + macroStep * 0.5);

      const subN = subNByZone[zId];
      // Smooth continuous density transition across Zone 2 -> Zone 3 (eliminates visible distance rings!)
      let sampleGate = zoneSampleProb[zId];
      if (zId === 2) {
        const edgeFade = THREE.MathUtils.smoothstep(rDist, z2Dist * 0.55, z2Dist + 85);
        const z3Equiv = Math.min(sampleGate, (zoneSampleProb[3] * 0.35) / Math.max(1, subN * subN));
        sampleGate = THREE.MathUtils.lerp(sampleGate, Math.max(z3Equiv, sampleGate * 0.38), edgeFade);
      }
      const seedBase = zId === 1 ? 2101 : zId === 2 ? 2203 : 2309;
      const scaleBoost = zId === 1 ? 1.02 : zId === 2 ? 1.16 : 1.32;
      const minGapLo = (zId === 1 ? (mobilePerf ? 3.8 : 2.55) : zId === 2 ? (mobilePerf ? 7.2 : 4.8) : (mobilePerf ? 12.0 : 8.5)) * sparseStretch;
      const minGapHi = (zId === 1 ? (mobilePerf ? 5.6 : 4.05) : zId === 2 ? (mobilePerf ? 10.5 : 7.8) : (mobilePerf ? 17.0 : 13.5)) * sparseStretch;

      const subStep = macroStep / subN;
      for (let sz = 0; sz < subN && count < maxTrees; sz++) {
        const gz = mz * subN + sz;
        for (let sx = 0; sx < subN && count < maxTrees; sx++) {
          const gx = mx * subN + sx;
          // Early deterministic thinning gate BEFORE terrain/collision work (4x speedup + uniform N/S!)
          if (sampleGate < 0.999 && hash2i(gx, gz, seedBase + 79) > sampleGate) continue;

          const jx = hash2i(gx, gz, seedBase);
          const jz = hash2i(gx, gz, seedBase + 17);
          const px = cx0 + (sx + 0.08 + 0.84 * jx) * subStep;
          const pz = cz0 + (sz + 0.08 + 0.84 * jz) * subStep;

          const [, rkQuick, fQuick, uQuick] = terrain.sampleSplat(px, pz);
          if (fQuick < minSplatQuick || rkQuick > 0.52 || uQuick > 0.12) continue;
          if (isExcluded(px, pz, false, rDist)) continue;

          const evalRes = evaluateForestSuitability(px, pz, 0, 0, false);
          if (!evalRes) continue;

          if (hash2i(gx, gz, seedBase + 43) > Math.min(1.0, evalRes.density * (zId === 1 ? 1.12 : 0.98))) continue;
          const minGap = THREE.MathUtils.lerp(minGapHi, minGapLo, evalRes.density);
          commitTree(
            px, evalRes.y, pz, evalRes.elevM, evalRes.normal,
            minGap, scaleBoost, false, evalRes.isClearingRim
          );
        }
      }
    }
  }

  // =========================================================================
  // PASS C — ALTAY VALLEY ROADSIDE GROVES (Preserves Jiangjunshan valley trees)
  // =========================================================================
  if (isJiangjunshan && city.roads.length > 0) {
    const maxValleyElev = meta.valleyBuildingMaxElev ?? 985;
    roadsideGroves(city.roads, (rx, rz, scale) => {
      if (count >= maxTrees) return false;
      const y = terrain.getBaseHeight(rx, rz);
      const elevM = y + meta.baseElev;
      if (elevM > maxValleyElev) return false;
      const [piste, , , urban] = terrain.sampleSplat(rx, rz);
      if (piste > 0.04 || urban > 0.72) return false;
      if (isExcluded(rx, rz, true)) return false;
      terrain.getNormal(rx, rz, tmpNorm, 2.5);
      return commitTree(rx, y, rz, elevM, tmpNorm, 5.2, 1.0, false, false, true, scale);
    });
  }

  // =========================================================================
  // PASS D — SORT BY 32m SPATIAL CELL, REGISTER TRUNK COLLISIONS, EXTRACT EDGE SHADOWS
  // =========================================================================
  // Group indices by 32 m spatial cell so Near/Mid queries scan contiguous memory with zero GC!
  const cellGroups = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(rawX[i] / FOREST_CELL_SIZE);
    const cz = Math.floor(rawZ[i] / FOREST_CELL_SIZE);
    const k = cellKey32(cx, cz);
    let arr = cellGroups.get(k);
    if (!arr) { arr = []; cellGroups.set(k, arr); }
    arr.push(i);
  }

  const tx = new Float32Array(count);
  const ty = new Float32Array(count);
  const tz = new Float32Array(count);
  const scaleXZ = new Float32Array(count);
  const scaleY = new Float32Array(count);
  const yaw = new Float32Array(count);
  const leanX = new Float32Array(count);
  const leanZ = new Float32Array(count);
  const speciesIdx = new Uint8Array(count);
  const variantIdx = new Uint8Array(count);
  const snowLoad = new Uint8Array(count);
  const tintHash = new Uint8Array(count);
  const cells = new Map<number, ForestCell>();
  const speciesCounts = activeSpecies.map(() => 0);
  const edgeShadowTrees: EdgeShadowTree[] = [];

  // Thin edge shadow emitters slightly (every ~5.5 m) so projected canopy shadows stay clean & cheap
  const shadowGrid = new Set<number>();

  let dst = 0;
  for (const [k, list] of cellGroups) {
    const start = dst;
    let minY = Infinity;
    let maxY = -Infinity;
    const cx = Math.floor(rawX[list[0]] / FOREST_CELL_SIZE);
    const cz = Math.floor(rawZ[list[0]] / FOREST_CELL_SIZE);

    for (let j = 0; j < list.length; j++) {
      const s = list[j];
      const x = rawX[s], y = rawY[s], z = rawZ[s];
      const sxz = rawSX[s], sy = rawSY[s];
      const sp = rawSp[s];
      const spMeta = SPECIES_META[activeSpecies[sp]];

      tx[dst] = x;
      ty[dst] = y;
      tz[dst] = z;
      scaleXZ[dst] = sxz;
      scaleY[dst] = sy;
      yaw[dst] = rawYaw[s];
      leanX[dst] = rawLX[s];
      leanZ[dst] = rawLZ[s];
      speciesIdx[dst] = sp;
      variantIdx[dst] = rawVar[s];
      snowLoad[dst] = rawSnow[s];
      tintHash[dst] = rawTint[s];
      speciesCounts[sp]++;

      const topY = y + spMeta.baseHeight * sy;
      if (y - 1 < minY) minY = y - 1;
      if (topY > maxY) maxY = topY;

      // Trunk-radius-only collision registered in CollisionWorld's 24 m spatial grid!
      const trunkR = THREE.MathUtils.clamp(spMeta.trunkRadius * sxz, 0.13, 0.45);
      collisions.addCircle(x, z, trunkR, 'tree');

      // Edge-wall canopy shadow emitter for beyond-shadow-map long soft piste shadows
      if (rawEdge[s]) {
        const sgKey = (Math.floor(x / 5.5) + 16384) * 32768 + (Math.floor(z / 5.5) + 16384);
        if (!shadowGrid.has(sgKey)) {
          shadowGrid.add(sgKey);
          edgeShadowTrees.push({
            x,
            y,
            z,
            height: spMeta.baseHeight * sy,
            crownRadius: spMeta.crownRadius * sxz,
            opacity: spMeta.canopyOpacity,
          });
        }
      }
      dst++;
    }

    cells.set(k, { cx, cz, start, count: dst - start, minY, maxY });
  }

  return {
    biome,
    activeSpecies,
    count,
    tx,
    ty,
    tz,
    scaleXZ,
    scaleY,
    yaw,
    leanX,
    leanZ,
    speciesIdx,
    variantIdx,
    snowLoad,
    tintHash,
    cellSize: FOREST_CELL_SIZE,
    cells,
    edgeShadowTrees,
    speciesCounts,
  };
}
