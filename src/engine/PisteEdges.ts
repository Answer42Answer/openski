import type { TrailData } from '../types';

/** -1 = skier's left, +1 = skier's right, looking down the trail (side vector = (-tan.z, tan.x)). */
export type PisteSide = -1 | 1;

export interface PisteSample {
  trail: TrailData;
  /** Horizontal distance from the trail start, metres. */
  dist: number;
  x: number;
  z: number;
  /** Unit downhill tangent in XZ. */
  tx: number;
  tz: number;
  /** Distance from the centreline to the groomed edge on each side, metres. */
  left: number;
  right: number;
}

export interface PisteEdgeTerrain {
  /** Surface elevation in metres at world (x, z). */
  getHeight(x: number, z: number): number;
  /** Optional RGBA land-use splat [piste, rock, forest, urban] in 0..1 at world (x, z). */
  sampleSplat?(x: number, z: number): [number, number, number, number];
  /**
   * Optional normalized winter cover bareness in 0..1 at world (x, z).
   * Low values (~0.05..0.35) indicate open snow clearing; higher values (>0.46) indicate canopy, rock, or buildings.
   */
  sampleWinterCover?(x: number, z: number): number | null;
}

export interface PisteEdgeOptions {
  terrain?: PisteEdgeTerrain;
}

interface RawCentreSample {
  trail: TrailData;
  idx: number;
  totalLen: number;
  dist: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  nominalHalf: number;
  isEndZone: boolean;
  dataLeft?: number;
  dataRight?: number;
}

function hashTrailId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function segmentsCross2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): boolean {
  const abx = bx - ax;
  const abz = bz - az;
  const cdx = dx - cx;
  const cdz = dz - cz;
  const denom = abx * cdz - abz * cdx;
  if (Math.abs(denom) < 1e-7) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
}

/**
 * Interpolate left/right groomed half-widths at a fractional position `frac` (0..1) or distance (m)
 * along a trail from `PisteEdges`. Falls back to `trail.width / 2` if the trail has no samples.
 */
export function samplePisteHalfWidths(
  edges: PisteEdges | undefined | null,
  trail: TrailData,
  fracOrDist: number,
  isFraction = true
): { left: number; right: number } {
  const fallback = Math.max(4, trail.width * 0.5);
  if (!edges) return { left: fallback, right: fallback };
  const samples = edges.samples(trail.id);
  if (samples.length === 0) return { left: fallback, right: fallback };
  if (samples.length === 1) return { left: samples[0].left, right: samples[0].right };
  const total = samples[samples.length - 1].dist;
  const target = clamp(isFraction ? fracOrDist * total : fracOrDist, 0, total);
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist <= target) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1e-4, b.dist - a.dist);
  const t = clamp((target - a.dist) / span, 0, 1);
  return {
    left: a.left + (b.left - a.left) * t,
    right: a.right + (b.right - a.right) * t,
  };
}

/** Zero-allocation side half-width query (returns primitive metres for `side` = -1 left or +1 right). */
export function samplePisteSide(
  edges: PisteEdges | undefined | null,
  trail: TrailData,
  frac: number,
  side: PisteSide
): number {
  const fallback = Math.max(4, trail.width * 0.5);
  if (!edges) return fallback;
  const samples = edges.samples(trail.id);
  const len = samples.length;
  if (len === 0) return fallback;
  if (len === 1) return side < 0 ? samples[0].left : samples[0].right;
  const target = clamp(frac, 0, 1) * samples[len - 1].dist;
  let lo = 0;
  let hi = len - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist <= target) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = clamp((target - a.dist) / Math.max(1e-4, b.dist - a.dist), 0, 1);
  return side < 0 ? a.left + (b.left - a.left) * t : a.right + (b.right - a.right) * t;
}

/**
 * Single source of truth for where a groomed run ends.
 * Fences, markers, lamps, forest clearing, grooming and snow shading must all ask this class
 * instead of deriving their own `trail.width * k` offset.
 */
export class PisteEdges {
  static readonly STEP = 8;
  private readonly runs = new Map<string, PisteSample[]>();
  private readonly cells = new Map<string, PisteSample[]>();
  private static readonly CELL = 64;

  private readonly rawRuns = new Map<string, RawCentreSample[]>();
  private readonly rawCells = new Map<string, RawCentreSample[]>();
  private terrain?: PisteEdgeTerrain;

  constructor(trails: TrailData[], options?: PisteEdgeOptions) {
    this.terrain = options?.terrain;
    this.indexRawCentrelines(trails);

    for (const trail of trails) {
      const run = this.build(trail);
      this.runs.set(trail.id, run);
      for (const s of run) {
        const key = `${Math.floor(s.x / PisteEdges.CELL)},${Math.floor(s.z / PisteEdges.CELL)}`;
        const cell = this.cells.get(key);
        if (cell) cell.push(s);
        else this.cells.set(key, [s]);
      }
    }

    // Release temporary pre-pass index once final PisteSample[] runs are built
    this.rawRuns.clear();
    this.rawCells.clear();
  }

  private indexRawCentrelines(trails: TrailData[]): void {
    for (const trail of trails) {
      const pts = trail.points;
      if (pts.length < 2) continue;
      const hasDataWidths =
        Array.isArray(trail.left) &&
        Array.isArray(trail.right) &&
        trail.left.length === pts.length &&
        trail.right.length === pts.length &&
        trail.left.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0) &&
        trail.right.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
      const raw: {
        dist: number;
        x: number;
        y: number;
        z: number;
        segTx: number;
        segTz: number;
        dataLeft?: number;
        dataRight?: number;
      }[] = [];
      let dist = 0;
      let lastValidB: [number, number, number, number] | null = null;
      let lastValidIdx = -1;
      let lastSegTx = 0;
      let lastSegTz = 1;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const n = Math.max(1, Math.round(len / PisteEdges.STEP));
        const segTx = dx / len;
        const segTz = dz / len;
        for (let k = 0; k < n; k++) {
          const t = k / n;
          raw.push({
            dist: dist + len * t,
            x: a[0] + dx * t,
            y: a[1] + (b[1] - a[1]) * t,
            z: a[2] + dz * t,
            segTx,
            segTz,
            dataLeft: hasDataWidths ? trail.left![i] + (trail.left![i + 1] - trail.left![i]) * t : undefined,
            dataRight: hasDataWidths ? trail.right![i] + (trail.right![i + 1] - trail.right![i]) * t : undefined,
          });
        }
        dist += len;
        lastValidB = b;
        lastValidIdx = i + 1;
        lastSegTx = segTx;
        lastSegTz = segTz;
      }

      if (raw.length === 0) continue;
      if (lastValidB) {
        raw.push({
          dist,
          x: lastValidB[0],
          y: lastValidB[1],
          z: lastValidB[2],
          segTx: lastSegTx,
          segTz: lastSegTz,
          dataLeft: hasDataWidths && lastValidIdx >= 0 ? trail.left![lastValidIdx] : undefined,
          dataRight: hasDataWidths && lastValidIdx >= 0 ? trail.right![lastValidIdx] : undefined,
        });
      }

      const totalLen = dist;
      const nominalHalf = Math.max(4.5, trail.width * 0.5);
      const samples: RawCentreSample[] = new Array(raw.length);

      // Compute smooth ~32 m chord tangents so edge offsets turn smoothly around polyline vertices
      for (let i = 0; i < raw.length; i++) {
        const i0 = Math.max(0, i - 2);
        const i1 = Math.min(raw.length - 1, i + 2);
        let cdx = raw[i1].x - raw[i0].x;
        let cdz = raw[i1].z - raw[i0].z;
        let clen = Math.hypot(cdx, cdz);
        if (clen < 0.01) {
          cdx = raw[i].segTx;
          cdz = raw[i].segTz;
          clen = 1;
        }
        const s: RawCentreSample = {
          trail,
          idx: i,
          totalLen,
          dist: raw[i].dist,
          x: raw[i].x,
          y: raw[i].y,
          z: raw[i].z,
          tx: cdx / clen,
          tz: cdz / clen,
          nominalHalf,
          isEndZone: raw[i].dist < 48 || totalLen - raw[i].dist < 48,
          dataLeft: raw[i].dataLeft,
          dataRight: raw[i].dataRight,
        };
        samples[i] = s;
        const key = `${Math.floor(s.x / PisteEdges.CELL)},${Math.floor(s.z / PisteEdges.CELL)}`;
        const cell = this.rawCells.get(key);
        if (cell) cell.push(s);
        else this.rawCells.set(key, [s]);
      }
      this.rawRuns.set(trail.id, samples);
    }
  }

  private build(trail: TrailData): PisteSample[] {
    const raw = this.rawRuns.get(trail.id);
    if (!raw || raw.length === 0) return [];
    const n = raw.length;
    const totalLen = raw[n - 1].dist;
    const nominal = Math.max(4.5, trail.width * 0.5);

    if (n === 1) {
      const s = raw[0];
      return [
        {
          trail,
          dist: s.dist,
          x: s.x,
          z: s.z,
          tx: s.tx,
          tz: s.tz,
          left: s.dataLeft ?? nominal,
          right: s.dataRight ?? nominal,
        },
      ];
    }

    // Ski-jump hills keep an authentic narrow in-run top flaring smoothly into the landing & out-run bowl
    if (trail.pisteType === 'ski_jump') {
      return raw.map((s) => {
        const frac = totalLen > 1 ? s.dist / totalLen : 0.5;
        const flare = 0.62 + 0.54 * clamp((frac - 0.22) / 0.58, 0, 1);
        const hw = clamp(nominal * flare, 4.2, nominal * 1.2);
        return { trail, dist: s.dist, x: s.x, z: s.z, tx: s.tx, tz: s.tz, left: hw, right: hw };
      });
    }

    // When per-point left/right widths are present in resort_data.json, use them directly while
    // retaining terrain cliff/obstacle caps, curvature inside-bend limits, and non-self-crossing.
    if (raw[0].dataLeft !== undefined && raw[0].dataRight !== undefined) {
      const minHalfData = Math.max(4.2, Math.min(18.0, nominal * 0.45));
      const maxHalfData = Math.min(64.0, Math.max(nominal * 1.65, 56.0));
      const leftData = new Float64Array(n);
      const rightData = new Float64Array(n);
      const capL = new Float64Array(n).fill(maxHalfData);
      const capR = new Float64Array(n).fill(maxHalfData);
      const terrain = this.terrain;

      for (let i = 0; i < n; i++) {
        const s = raw[i];
        leftData[i] = clamp(s.dataLeft ?? nominal, minHalfData, maxHalfData);
        rightData[i] = clamp(s.dataRight ?? nominal, minHalfData, maxHalfData);
        if (terrain) {
          const rx = -s.tz;
          const rz = s.tx;
          const hCenter = terrain.getHeight(s.x, s.z);
          for (const side of [-1, 1] as const) {
            const sx = rx * side;
            const sz = rz * side;
            let hardCap = maxHalfData;
            let prevH = hCenter;
            const scanMax = Math.min(44, Math.max(leftData[i], rightData[i]) + 6);
            for (let d = 6; d <= scanMax; d += 3) {
              const curH = terrain.getHeight(s.x + sx * d, s.z + sz * d);
              const segRise = curH - prevH;
              const segDeg = (Math.atan2(Math.abs(segRise), 3) * 180) / Math.PI;
              if ((segRise < 0 && segDeg > 29.5) || (segRise > 0 && segDeg > 31.5)) {
                hardCap = Math.min(hardCap, Math.max(minHalfData, d - 1.8) + 1.5);
                break;
              }
              prevH = curH;
            }
            if (terrain.sampleSplat) {
              for (let d = 5.5; d <= scanMax; d += 2.5) {
                const [, rock, , urban] = terrain.sampleSplat(s.x + sx * d, s.z + sz * d);
                if (rock > 0.46 || urban > 0.40) {
                  hardCap = Math.min(hardCap, Math.max(minHalfData, d - 2.0));
                  break;
                }
              }
            }
            if (side < 0) capL[i] = hardCap;
            else capR[i] = hardCap;
          }
        }
      }

      const insideCurvCapL = new Float64Array(n).fill(maxHalfData);
      const insideCurvCapR = new Float64Array(n).fill(maxHalfData);
      for (let i = 0; i < n; i++) {
        for (const span of [1, 2, 3]) {
          const i0 = Math.max(0, i - span);
          const i1 = Math.min(n - 1, i + span);
          if (i1 <= i0) continue;
          const ds = Math.max(1.0, raw[i1].dist - raw[i0].dist);
          const turnRight = raw[i0].tx * raw[i1].tz - raw[i0].tz * raw[i1].tx;
          if (turnRight > 1e-4) {
            insideCurvCapR[i] = Math.min(insideCurvCapR[i], Math.max(3.4, (ds / turnRight) * 0.68));
          } else if (turnRight < -1e-4) {
            insideCurvCapL[i] = Math.min(insideCurvCapL[i], Math.max(3.4, (ds / -turnRight) * 0.68));
          }
        }
      }

      const polishData = (arr: Float64Array, cA: Float64Array, cB: Float64Array): Float64Array => {
        const dst = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          const v = (arr[Math.max(0, i - 1)] + 2 * arr[i] + arr[Math.min(n - 1, i + 1)]) * 0.25;
          const cap = Math.min(cA[i], cB[i]);
          dst[i] = clamp(v, Math.min(minHalfData, cap), cap);
        }
        return dst;
      };
      const leftOut = polishData(leftData, capL, insideCurvCapL);
      const rightOut = polishData(rightData, capR, insideCurvCapR);
      this.enforceNonSelfCrossing(raw, leftOut, -1);
      this.enforceNonSelfCrossing(raw, rightOut, 1);

      const out: PisteSample[] = new Array(n);
      for (let i = 0; i < n; i++) {
        const s = raw[i];
        out[i] = {
          trail,
          dist: s.dist,
          x: s.x,
          z: s.z,
          tx: s.tx,
          tz: s.tz,
          left: leftOut[i],
          right: rightOut[i],
        };
      }
      return out;
    }

    const seed = hashTrailId(trail.id || trail.name);
    const phaseC1 = ((seed & 0xffff) / 65536) * Math.PI * 2;
    const phaseC2 = (((seed >>> 8) & 0xffff) / 65536) * Math.PI * 2 + 0.91;
    const phaseL = (((seed >>> 16) & 0xffff) / 65536) * Math.PI * 2 + 1.37;
    const phaseR = (((seed * 2654435761) >>> 16) / 65536) * Math.PI * 2 + 2.63;

    const leftRaw = new Float64Array(n);
    const rightRaw = new Float64Array(n);
    const leftHardCap = new Float64Array(n);
    const rightHardCap = new Float64Array(n);
    const terrain = this.terrain;

    const minHalf = Math.max(4.8, Math.min(18.0, nominal * 0.50));
    const maxHalf = Math.min(62.0, nominal * 1.45);
    // Keep compatibility with mapped-forest clearing buffer when no explicit forest mask says meadow
    const defaultForestCap = nominal * 1.18 + 4.0;

    for (let i = 0; i < n; i++) {
      const s = raw[i];
      const rx = -s.tz;
      const rz = s.tx;

      // Longitudinal slope from trail profile over ~32 m window
      const i0 = Math.max(0, i - 2);
      const i1 = Math.min(n - 1, i + 2);
      const dsLong = Math.max(1, raw[i1].dist - raw[i0].dist);
      const dhLong = Math.abs(raw[i0].y - raw[i1].y);
      const longSlopeDeg = (Math.atan2(dhLong, dsLong) * 180) / Math.PI;

      // Local centreline curvature over ~32 m chord
      const turnCross = raw[i0].tx * raw[i1].tz - raw[i0].tz * raw[i1].tx;
      const absCurv = Math.abs(turnCross) / dsLong;

      // Evidence 4 (lowest priority baseline): smooth deterministic variation + top/bottom flares
      const topFlare = totalLen > 180 ? 0.21 * Math.exp(-s.dist / 38) : 0.08 * Math.exp(-s.dist / 22);
      const remDist = Math.max(0, totalLen - s.dist);
      const botFlare = totalLen > 180 ? 0.26 * Math.exp(-remDist / 48) : 0.09 * Math.exp(-remDist / 22);

      // Terrain centreline height and winter-cover reference
      const hCenter = terrain ? terrain.getHeight(s.x, s.z) : s.y;
      const wcCenter = terrain?.sampleWinterCover ? terrain.sampleWinterCover(s.x, s.z) : null;

      for (const side of [-1, 1] as const) {
        const sx = rx * side;
        const sz = rz * side;
        const pSide = side < 0 ? phaseL : phaseR;

        // 4. Deterministic smooth corridor breathing + asymmetric shoulder variation around trail.width
        const corridorWave =
          0.145 * Math.sin(s.dist * 0.026 + phaseC1) + 0.085 * Math.cos(s.dist * 0.013 + phaseC2);
        const sideWave = 0.065 * Math.sin(s.dist * 0.038 + pSide);
        const wave = 1.0 + corridorWave + sideWave;
        let target = nominal * (wave + topFlare + botFlare);
        let hardCap = maxHalf;

        // 3. Terrain cross-slope, traverse bench tightening, and steep cliff/wall shoulder bounds
        if (terrain) {
          const hOut10 = terrain.getHeight(s.x + sx * 10, s.z + sz * 10);
          const hIn10 = terrain.getHeight(s.x - sx * 10, s.z - sz * 10);
          const crossDeg = (Math.atan2(Math.abs(hOut10 - hIn10), 20) * 180) / Math.PI;

          if (crossDeg > 8.0) {
            const traverseExcess = Math.max(0, crossDeg - longSlopeDeg - 2.5);
            const tighten = clamp(1.0 - (crossDeg - 8.0) * 0.022 - traverseExcess * 0.016, 0.56, 1.0);
            target = nominal * 0.35 + target * 0.65 * tighten;
          } else if (crossDeg < 5.0 && longSlopeDeg < 10.5) {
            target *= 1.09;
          }

          // Pull edge inside sharp cliff drop-offs (>29 deg) or steep cut banks (>31 deg)
          let prevH = hCenter;
          const scanMax = Math.min(38, nominal * 1.42);
          for (let d = 6; d <= scanMax; d += 3) {
            const curH = terrain.getHeight(s.x + sx * d, s.z + sz * d);
            const segRise = curH - prevH;
            const segDeg = (Math.atan2(Math.abs(segRise), 3) * 180) / Math.PI;
            if ((segRise < 0 && segDeg > 29.5) || (segRise > 0 && segDeg > 31.5)) {
              const cliffBound = Math.max(minHalf, d - 1.8);
              target = Math.min(target, cliffBound);
              hardCap = Math.min(hardCap, cliffBound + 1.5);
              break;
            }
            prevH = curH;
          }
        } else {
          // Pure profile fallback when DEM is omitted: tighten on steep pitches & sharp cat-track turns
          const pitchTighten = clamp(1.0 - Math.max(0, longSlopeDeg - 17) * 0.014 - absCurv * 6.5, 0.68, 1.0);
          target *= pitchTighten;
        }

        // 2. Neighbouring runs, merges/junctions, and self-switchback protection
        const cx = Math.floor(s.x / PisteEdges.CELL);
        const cz = Math.floor(s.z / PisteEdges.CELL);
        let nearestMergeSide = Infinity;
        let nearestParallelSide = Infinity;
        let nearestParallelNom = nominal;
        let nearestSelfFold = Infinity;

        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            const cell = this.rawCells.get(`${cx + ox},${cz + oz}`);
            if (!cell) continue;
            for (let k = 0; k < cell.length; k++) {
              const o = cell[k];
              const dx = o.x - s.x;
              const dz = o.z - s.z;
              const along = dx * s.tx + dz * s.tz;
              if (Math.abs(along) > 13) continue;
              const lat = dx * sx + dz * sz;
              if (lat <= 1.0) continue;

              if (o.trail.id === trail.id) {
                if (Math.abs(o.dist - s.dist) > 42 && lat < nearestSelfFold) {
                  nearestSelfFold = lat;
                }
                continue;
              }

              const sumNom = nominal + o.nominalHalf;
              if (lat > sumNom + 16) continue;
              const align = s.tx * o.tx + s.tz * o.tz;
              const isJunction =
                lat < sumNom * 0.92 ||
                o.isEndZone ||
                s.isEndZone ||
                (align > 0.15 && align < 0.94 && lat < sumNom + 6);
              if (isJunction) {
                if (lat < nearestMergeSide) nearestMergeSide = lat;
              } else if (lat < nearestParallelSide) {
                nearestParallelSide = lat;
                nearestParallelNom = o.nominalHalf;
              }
            }
          }
        }

        if (nearestMergeSide < Infinity) {
          // Flare smoothly into junctions and merges so connecting pistes form a natural bell-mouth apron
          const flareToJunction = clamp(Math.max(nominal * 1.18, nearestMergeSide * 0.64 + 3.5), nominal, maxHalf);
          target = Math.max(target, flareToJunction);
        } else if (nearestParallelSide < Infinity) {
          // Distinct parallel runs: check if forest or rock separates them before capping
          const midDist = nearestParallelSide * (nominal / (nominal + nearestParallelNom));
          let hasDivider = !terrain?.sampleSplat;
          if (terrain?.sampleSplat) {
            const [, rockM, forestM] = terrain.sampleSplat(s.x + sx * midDist, s.z + sz * midDist);
            hasDivider = forestM > 0.18 || rockM > 0.25;
          }
          if (hasDivider) {
            const divCap = Math.max(minHalf, midDist - 2.2);
            target = Math.min(target, divCap);
            hardCap = Math.min(hardCap, divCap + 1.0);
          }
        }

        if (nearestSelfFold < nominal * 2.25) {
          const foldCap = Math.max(4.5, nearestSelfFold * 0.43);
          target = Math.min(target, foldCap);
          hardCap = Math.min(hardCap, foldCap);
        }

        // 1. Forest / clearing boundary in splat or winter cover (highest priority evidence)
        if (terrain?.sampleSplat || terrain?.sampleWinterCover) {
          const scanLim = Math.min(58, nominal * 1.48);
          let clearingEdge: number | null = null;
          let openExtent = 0;

          for (let d = 5.5; d <= scanLim; d += 2.5) {
            const px = s.x + sx * d;
            const pz = s.z + sz * d;
            const sp = terrain.sampleSplat ? terrain.sampleSplat(px, pz) : null;
            const wc = terrain.sampleWinterCover ? terrain.sampleWinterCover(px, pz) : null;

            // Hard land-cover obstacles: rock crags, urban buildings/water, or outer forest wall
            if (sp) {
              const [pistePaint, rock, forest, urban] = sp;
              if (rock > 0.46 || urban > 0.40) {
                const bound = Math.max(minHalf, d - 2.0);
                hardCap = Math.min(hardCap, bound);
                clearingEdge = clearingEdge === null ? bound : Math.min(clearingEdge, bound);
                break;
              }
              if (d > nominal + 2.5 && forest > 0.26 && nearestMergeSide === Infinity) {
                const treeBound = Math.max(minHalf, d - 2.0);
                hardCap = Math.min(hardCap, treeBound);
                clearingEdge = clearingEdge === null ? treeBound : Math.min(clearingEdge, treeBound);
                break;
              }
              // Satellite winter cover clearing vs canopy jump (ignore inside synthetic piste-paint border)
              if (
                pistePaint < 0.18 &&
                wcCenter !== null &&
                wcCenter > 0.01 &&
                wcCenter < 0.43 &&
                wc !== null &&
                wc > 0.01 &&
                wc > Math.max(0.47, wcCenter + 0.145)
              ) {
                const wcBound = Math.max(minHalf, d - 1.5);
                clearingEdge = clearingEdge === null ? wcBound : Math.min(clearingEdge, wcBound);
                break;
              }
            } else if (
              wcCenter !== null &&
              wcCenter > 0.01 &&
              wcCenter < 0.43 &&
              wc !== null &&
              wc > 0.01 &&
              wc > Math.max(0.47, wcCenter + 0.145)
            ) {
              const wcBound = Math.max(minHalf, d - 1.5);
              clearingEdge = clearingEdge === null ? wcBound : Math.min(clearingEdge, wcBound);
              break;
            }

            const splatOpen = !sp || (sp[1] < 0.22 && sp[2] < 0.14 && sp[3] < 0.18);
            const wcOpen = wc === null || (wc > 0.01 && wc < 0.24);
            if (splatOpen && wcOpen) {
              openExtent = d;
            }
          }

          if (clearingEdge !== null) {
            // Evidence 1 bounds the run inside the detected forest/rock clearing without stretching narrow traverses outward
            target = Math.min(target, clearingEdge);
          } else if (openExtent > nominal * 1.14) {
            // Open treeless snow bowl / meadow clearing permits wider organic bowls while keeping natural pinches
            const bowlFactor =
              1.0 +
              Math.min(0.24, ((openExtent - nominal) / Math.max(8, nominal)) * 0.38) *
                (0.5 + 0.5 * Math.sin(s.dist * 0.022 + phaseC1));
            target = Math.min(maxHalf, target * bowlFactor);
          } else if (nearestMergeSide === Infinity && terrain.sampleSplat) {
            // Keep tree-lined runs inside the cleared corridor when forest surrounds the run
            const [, , outerForest] = terrain.sampleSplat(s.x + sx * (nominal + 9), s.z + sz * (nominal + 9));
            if (outerForest > 0.26) {
              hardCap = Math.min(hardCap, defaultForestCap);
            }
          }
        }

        target = clamp(target, minHalf, Math.min(maxHalf, hardCap));
        if (side < 0) {
          leftRaw[i] = target;
          leftHardCap[i] = hardCap;
        } else {
          rightRaw[i] = target;
          rightHardCap[i] = hardCap;
        }
      }
    }

    // Smooth over >= 30 m (4 passes of [1, 4, 6, 4, 1]/16 at STEP = 8 m => ~38 m FWHM, ~64 m span)
    const smoothPass = (arr: Float64Array): Float64Array => {
      const dst = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = arr[Math.max(0, i - 2)];
        const b = arr[Math.max(0, i - 1)];
        const c = arr[i];
        const d = arr[Math.min(n - 1, i + 1)];
        const e = arr[Math.min(n - 1, i + 2)];
        dst[i] = (a + 4 * b + 6 * c + 4 * d + e) * 0.0625;
      }
      return dst;
    };

    let left: Float64Array = leftRaw;
    let right: Float64Array = rightRaw;
    for (let pass = 0; pass < 4; pass++) {
      left = smoothPass(left);
      right = smoothPass(right);
    }

    // Re-apply hard obstacle & curvature non-self-crossing bounds
    const insideCurvCapL = new Float64Array(n).fill(maxHalf);
    const insideCurvCapR = new Float64Array(n).fill(maxHalf);
    for (let i = 0; i < n; i++) {
      for (const span of [1, 2, 3]) {
        const i0 = Math.max(0, i - span);
        const i1 = Math.min(n - 1, i + span);
        if (i1 <= i0) continue;
        const ds = Math.max(1.0, raw[i1].dist - raw[i0].dist);
        // turnRight > 0 => turning right (+1 is inside of bend); turnRight < 0 => turning left (-1 is inside)
        const turnRight = raw[i0].tx * raw[i1].tz - raw[i0].tz * raw[i1].tx;
        if (turnRight > 1e-4) {
          const rCurv = ds / turnRight;
          insideCurvCapR[i] = Math.min(insideCurvCapR[i], Math.max(3.4, rCurv * 0.68));
        } else if (turnRight < -1e-4) {
          const rCurv = ds / -turnRight;
          insideCurvCapL[i] = Math.min(insideCurvCapL[i], Math.max(3.4, rCurv * 0.68));
        }
      }
      left[i] = clamp(left[i], Math.min(minHalf, insideCurvCapL[i]), Math.min(leftHardCap[i], insideCurvCapL[i]));
      right[i] = clamp(right[i], Math.min(minHalf, insideCurvCapR[i]), Math.min(rightHardCap[i], insideCurvCapR[i]));
    }

    // One gentle [1, 2, 1]/4 polish respecting hard caps
    const polish = (arr: Float64Array, capA: Float64Array, capB: Float64Array): Float64Array => {
      const dst = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const v = (arr[Math.max(0, i - 1)] + 2 * arr[i] + arr[Math.min(n - 1, i + 1)]) * 0.25;
        const cap = Math.min(capA[i], capB[i]);
        dst[i] = Math.min(v, cap);
      }
      return dst;
    };
    left = polish(left, leftHardCap, insideCurvCapL);
    right = polish(right, rightHardCap, insideCurvCapR);

    // Guarantee strictly non-self-crossing left and right offset polylines (forward progress + local segment test)
    this.enforceNonSelfCrossing(raw, left, -1);
    this.enforceNonSelfCrossing(raw, right, 1);

    const out: PisteSample[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const s = raw[i];
      out[i] = {
        trail,
        dist: s.dist,
        x: s.x,
        z: s.z,
        tx: s.tx,
        tz: s.tz,
        left: left[i],
        right: right[i],
      };
    }
    return out;
  }

  private enforceNonSelfCrossing(raw: RawCentreSample[], offsets: Float64Array, side: PisteSide): void {
    const n = raw.length;
    const edgeX = new Float64Array(n);
    const edgeZ = new Float64Array(n);

    const computePoints = () => {
      for (let i = 0; i < n; i++) {
        const s = raw[i];
        const sx = -s.tz * side;
        const sz = s.tx * side;
        edgeX[i] = s.x + sx * offsets[i];
        edgeZ[i] = s.z + sz * offsets[i];
      }
    };

    for (let iter = 0; iter < 10; iter++) {
      computePoints();
      let adjusted = false;

      // 1. Ensure monotonic forward progression along local centreline tangent (no backward swallowtail cusps)
      for (let i = 1; i < n; i++) {
        const avgTx = raw[i - 1].tx + raw[i].tx;
        const avgTz = raw[i - 1].tz + raw[i].tz;
        const tLen = Math.hypot(avgTx, avgTz) || 1;
        const fwd = ((edgeX[i] - edgeX[i - 1]) * avgTx + (edgeZ[i] - edgeZ[i - 1]) * avgTz) / tLen;
        if (fwd < 0.35) {
          offsets[i - 1] = Math.max(3.0, offsets[i - 1] * 0.86);
          offsets[i] = Math.max(3.0, offsets[i] * 0.86);
          adjusted = true;
        }
      }

      // 2. Ensure non-adjacent edge segments within local bend window never cross
      computePoints();
      for (let i = 0; i < n - 1; i++) {
        const jMax = Math.min(n - 2, i + 14);
        for (let j = i + 2; j <= jMax; j++) {
          if (
            segmentsCross2D(
              edgeX[i],
              edgeZ[i],
              edgeX[i + 1],
              edgeZ[i + 1],
              edgeX[j],
              edgeZ[j],
              edgeX[j + 1],
              edgeZ[j + 1]
            )
          ) {
            for (let k = i; k <= j + 1; k++) {
              offsets[k] = Math.max(3.0, offsets[k] * 0.84);
            }
            adjusted = true;
          }
        }
      }

      if (!adjusted) break;
    }
  }

  /** Ordered samples from top to bottom, about every STEP metres. */
  samples(trailId: string): readonly PisteSample[] {
    return this.runs.get(trailId) ?? [];
  }

  /**
   * Signed clearance to the nearest groomed edge, metres: negative inside a run, positive outside.
   * Returns Infinity when no run lies within about 64 m.
   */
  clearance(x: number, z: number, ignoreTrailId?: string): number {
    const cx = Math.floor(x / PisteEdges.CELL), cz = Math.floor(z / PisteEdges.CELL);
    let best = Infinity;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      for (const s of this.cells.get(`${cx + ox},${cz + oz}`) ?? []) {
        if (s.trail.id === ignoreTrailId) continue;
        const dx = x - s.x, dz = z - s.z;
        const along = dx * s.tx + dz * s.tz, side = -dx * s.tz + dz * s.tx;
        const lateral = Math.abs(side) - (side < 0 ? s.left : s.right);
        const over = Math.max(0, Math.abs(along) - PisteEdges.STEP * 0.5);
        best = Math.min(best, over > 0 ? Math.hypot(Math.max(0, lateral), over) : lateral);
      }
    }
    return best;
  }
}
