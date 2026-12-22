import type { Footprint } from './Footprint';
import type { PisteEdges } from './PisteEdges';

export interface EdgeObstacleRef {
  x: number;
  z: number;
  radius: number;
  kind: 'lamp' | 'gun' | 'hydrant' | 'tower';
}

export interface PolyPoint2D {
  x: number;
  z: number;
  hx: number;
  hz: number;
  dist: number;
  offset: number;
}

export interface ProjectedPoint {
  x: number;
  z: number;
  hx: number;
  hz: number;
  offset: number;
  ok: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function pointInAnyBox(boxes: readonly Footprint[], x: number, z: number, margin: number): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const effMargin = b.owner === 'jilin-lookout' ? Math.max(margin, 22) : margin;
    if (b.contains(x, z, effMargin)) return true;
  }
  return false;
}

function segmentClearOfRun(edges: PisteEdges, ax: number, az: number, bx: number, bz: number, minClr: number): boolean {
  for (let i = 0; i < 3; i++) {
    const f = i === 0 ? 0.25 : i === 1 ? 0.5 : 0.75;
    if (edges.clearance(ax + (bx - ax) * f, az + (bz - az) * f) < minClr) return false;
  }
  return true;
}

const PARK_CLEAR_PAD_M = 3.95;
const PARK_HARD_PAD_M = 0.25;

function segmentClearOfPark(
  isNearPark: ((x: number, z: number, pad: number) => boolean) | undefined,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  pad = PARK_HARD_PAD_M
): boolean {
  if (!isNearPark) return true;
  for (let i = 0; i < 3; i++) {
    const f = i === 0 ? 0.25 : i === 1 ? 0.5 : 0.75;
    if (isNearPark(ax + (bx - ax) * f, az + (bz - az) * f, pad)) return false;
  }
  return true;
}

/**
 * True when (x, z) lies inside a distant leg of the SAME trail (>= 24 m away along arc,
 * or >= 14 m away where the trail has turned sharply back on itself in a 180-degree hairpin),
 * i.e. a tight switchback whose upper and lower arms merge on the inside elbow.
 */
export function isSelfSwitchbackOverlap(
  samples: readonly { dist: number; x: number; z: number; tx: number; tz: number; left: number; right: number }[],
  curDist: number,
  x: number,
  z: number,
  margin = 0.45,
  curTx?: number,
  curTz?: number
): boolean {
  // Check whether the trail turns sharply (> 81 deg hairpin) across [curDist-16, curDist+16]
  let isHairpinApex = false;
  if (samples.length >= 3) {
    let bTx = 0, bTz = 0, aTx = 0, aTz = 0;
    let hasB = false, hasA = false;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (!hasB && s.dist >= curDist - 16.0 && s.dist <= curDist - 8.0) {
        bTx = s.tx; bTz = s.tz; hasB = true;
      }
      if (s.dist >= curDist + 8.0 && s.dist <= curDist + 16.0) {
        aTx = s.tx; aTz = s.tz; hasA = true;
      }
    }
    if (hasB && hasA && bTx * aTx + bTz * aTz < 0.15) isHairpinApex = true;
  }

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const dd = Math.abs(s.dist - curDist);
    if (dd < 12.0) {
      if (!isHairpinApex || dd < 5.5) continue;
    }
    let reqClr = margin;
    if (dd < 24.0) {
      if (isHairpinApex) {
        reqClr = -0.25;
      } else {
        if (curTx === undefined || curTz === undefined) continue;
        if (s.tx * curTx + s.tz * curTz > 0.25) continue;
      }
    }
    const dx = x - s.x;
    const dz = z - s.z;
    if (dx * dx + dz * dz > 45 * 45) continue;
    const along = dx * s.tx + dz * s.tz;
    const side = -dx * s.tz + dz * s.tx;
    const lateral = Math.abs(side) - (side < 0 ? s.left : s.right);
    const over = Math.max(0, Math.abs(along) - 4.0);
    const clr = over > 0 ? Math.hypot(Math.max(0, lateral), over) : lateral;
    if (clr < reqClr) return true;
  }
  return false;
}

/**
 * Spatial hash for O(1) edge-obstacle queries (lamp posts, snow guns, hydrants, lift towers).
 */
export class ObstacleGrid {
  private readonly cellSize = 16;
  private readonly cells = new Map<number, EdgeObstacleRef[]>();

  constructor(obstacles: readonly EdgeObstacleRef[]) {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const cx = Math.floor(o.x / this.cellSize);
      const cz = Math.floor(o.z / this.cellSize);
      const k = (cx + 16384) * 32768 + (cz + 16384);
      const list = this.cells.get(k);
      if (list) list.push(o);
      else this.cells.set(k, [o]);
    }
  }

  /** Collect obstacles within `searchR` metres of (x, z) into `out` (reused by caller). */
  queryNear(x: number, z: number, searchR: number, out: EdgeObstacleRef[]): void {
    out.length = 0;
    const minX = Math.floor((x - searchR) / this.cellSize);
    const maxX = Math.floor((x + searchR) / this.cellSize);
    const minZ = Math.floor((z - searchR) / this.cellSize);
    const maxZ = Math.floor((z + searchR) / this.cellSize);
    const r2 = searchR * searchR;
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const list = this.cells.get((cx + 16384) * 32768 + (cz + 16384));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          const dx = o.x - x;
          const dz = o.z - z;
          if (dx * dx + dz * dz <= r2) out.push(o);
        }
      }
    }
  }

  /** True if segment (ax, az)->(bx, bz) comes closer than `obs.radius + extraPad` to any obstacle. */
  segmentHitsObstacle(ax: number, az: number, bx: number, bz: number, extraPad: number): EdgeObstacleRef | null {
    const pad = extraPad + 1.5;
    const minX = Math.floor((Math.min(ax, bx) - pad) / this.cellSize);
    const maxX = Math.floor((Math.max(ax, bx) + pad) / this.cellSize);
    const minZ = Math.floor((Math.min(az, bz) - pad) / this.cellSize);
    const maxZ = Math.floor((Math.max(az, bz) + pad) / this.cellSize);
    const abx = bx - ax;
    const abz = bz - az;
    const ab2 = Math.max(1e-6, abx * abx + abz * abz);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const list = this.cells.get((cx + 16384) * 32768 + (cz + 16384));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          const t = clamp(((o.x - ax) * abx + (o.z - az) * abz) / ab2, 0, 1);
          const px = ax + abx * t;
          const pz = az + abz * t;
          const req = o.radius + extraPad;
          const dx = o.x - px;
          const dz = o.z - pz;
          if (dx * dx + dz * dz < req * req) return o;
        }
      }
    }
    return null;
  }

  pointHitsObstacle(x: number, z: number, extraPad: number): EdgeObstacleRef | null {
    const pad = extraPad + 1.5;
    const minX = Math.floor((x - pad) / this.cellSize);
    const maxX = Math.floor((x + pad) / this.cellSize);
    const minZ = Math.floor((z - pad) / this.cellSize);
    const maxZ = Math.floor((z + pad) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const list = this.cells.get((cx + 16384) * 32768 + (cz + 16384));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          const req = o.radius + extraPad;
          const dx = o.x - x;
          const dz = o.z - z;
          if (dx * dx + dz * dz < req * req) return o;
        }
      }
    }
    return null;
  }
}

/**
 * 2D clearance-gradient projection for exterior run edges on concave inside bends
 * and abrupt widening steps where 1D outward rays clip neighboring `PisteSample` boxes.
 */
export function projectOutsideRun(
  edges: PisteEdges,
  trailId: string,
  ex: number,
  ez: number,
  hx: number,
  hz: number,
  targetOff: number,
  minOff: number,
  maxNormalOff: number,
  minClr: number,
  boxes: readonly Footprint[],
  isNearPark?: (x: number, z: number, pad: number) => boolean
): ProjectedPoint {
  const validAt = (x: number, z: number, nhx: number, nhz: number): boolean => {
    const px = x + nhx * 0.055;
    const pz = z + nhz * 0.055;
    if (edges.clearance(x, z) < minClr || edges.clearance(px, pz) < minClr) return false;
    if (pointInAnyBox(boxes, x, z, 0.58) || pointInAnyBox(boxes, px, pz, 0.58)) return false;
    if (isNearPark?.(x, z, PARK_HARD_PAD_M)) return false;
    return true;
  };

  // 1. Fast 1D normal nudges within standard wavy offset band (+ slight park-skirt clearance)
  for (const nudge of [0, 0.22, 0.48, 0.78, 1.15, -0.15, 1.55, 2.05]) {
    const tryOff = clamp(targetOff + nudge, minOff, Math.max(maxNormalOff, 3.0));
    const tx = ex + hx * tryOff;
    const tz = ez + hz * tryOff;
    if (validAt(tx, tz, hx, hz)) {
      return { x: tx, z: tz, hx, hz, offset: tryOff, ok: true };
    }
  }

  // 2. 2D clearance-gradient ascent out of concave inside-bend elbows or rapid-widening corners.
  // Follows grad(edges.clearance) uphill until clearance >= desiredClr without crossing into another trail.
  let cx = ex + hx * targetOff;
  let cz = ez + hz * targetOff;
  const desiredClr = Math.max(minClr + 0.28, 0.68);
  const eps = 0.40;
  const maxTravel = 16.0;

  for (let iter = 0; iter < 22; iter++) {
    const curClr = edges.clearance(cx, cz);
    const inParkNow = Boolean(isNearPark?.(cx, cz, PARK_HARD_PAD_M));
    if (curClr >= desiredClr && !inParkNow) break;

    const gx = (edges.clearance(cx + eps, cz) - edges.clearance(cx - eps, cz)) / (2 * eps);
    const gz = (edges.clearance(cx, cz + eps) - edges.clearance(cx, cz - eps)) / (2 * eps);
    const gLen = Math.hypot(gx, gz);
    let dx: number;
    let dz: number;
    if (gLen > 0.08) {
      dx = gx / gLen;
      dz = gz / gLen;
    } else {
      dx = hx;
      dz = hz;
    }

    const deficit = inParkNow ? 0.65 : Math.max(0.28, desiredClr - curClr);
    const step = clamp(deficit * 1.15, 0.28, 1.15);
    const nx = cx + dx * step;
    const nz = cz + dz * step;
    if (Math.hypot(nx - ex, nz - ez) > maxTravel) break;
    // Do not drift into another trail's interior
    if (edges.clearance(nx, nz, trailId) < 0.25) break;
    cx = nx;
    cz = nz;
  }

  // Compute refined outward normal from local clearance gradient so poles stay strictly on the hazard side
  const gx = edges.clearance(cx + 0.4, cz) - edges.clearance(cx - 0.4, cz);
  const gz = edges.clearance(cx, cz + 0.4) - edges.clearance(cx, cz - 0.4);
  const gLen = Math.hypot(gx, gz);
  let ohx = hx;
  let ohz = hz;
  if (gLen > 0.06) {
    const ux = gx / gLen;
    const uz = gz / gLen;
    if (ux * hx + uz * hz > 0.45) {
      ohx = ux;
      ohz = uz;
    }
  }

  if (validAt(cx, cz, ohx, ohz)) {
    const effOff = Math.hypot(cx - ex, cz - ez);
    return { x: cx, z: cz, hx: ohx, hz: ohz, offset: effOff, ok: true };
  }

  // 3. Multi-angle escape rays around (hx, hz) for sharp 90–140° inside-bend saddles where
  //    the two overlapping arms cancel grad(clearance). Picks the closest valid outer point.
  let bestX = 0;
  let bestZ = 0;
  let bestOff = Infinity;
  let bestHx = hx;
  let bestHz = hz;
  for (const deg of [0, 30, -30, 60, -60, 95, -95, 130, -130, 165, -165]) {
    const rad = (deg * Math.PI) / 180;
    const rx = hx * Math.cos(rad) - hz * Math.sin(rad);
    const rz = hx * Math.sin(rad) + hz * Math.cos(rad);
    for (let dist = 1.6; dist <= 16.0; dist += 1.0) {
      if (dist >= bestOff) break;
      const nx = ex + rx * dist;
      const nz = ez + rz * dist;
      if (edges.clearance(nx, nz, trailId) < 0.25) break;
      if (edges.clearance(nx, nz) < minClr) continue;
      const rgx = edges.clearance(nx + 0.4, nz) - edges.clearance(nx - 0.4, nz);
      const rgz = edges.clearance(nx, nz + 0.4) - edges.clearance(nx, nz - 0.4);
      const rgl = Math.hypot(rgx, rgz);
      const nhx = rgl > 0.06 ? rgx / rgl : rx;
      const nhz = rgl > 0.06 ? rgz / rgl : rz;
      if (validAt(nx, nz, nhx, nhz)) {
        bestX = nx;
        bestZ = nz;
        bestOff = dist;
        bestHx = nhx;
        bestHz = nhz;
        break;
      }
    }
  }
  if (bestOff < Infinity) {
    return { x: bestX, z: bestZ, hx: bestHx, hz: bestHz, offset: bestOff, ok: true };
  }

  return { x: ex + hx * targetOff, z: ez + hz * targetOff, hx, hz, offset: targetOff, ok: false };
}

/**
 * Smooth out abrupt run-edge width steps BEFORE offsetting so B-nets follow long,
 * smooth lines instead of staircase S-bends around sudden PisteEdges width jumps.
 *
 * Keeps the run surface strictly free by building an outward slope-limited upper
 * envelope (`>= boxMinW`, capped at `maxSafeWidths`) followed by Gaussian corner rounding.
 */
export function smoothRunEdgeWidths(
  rawWidths: ArrayLike<number>,
  dists: ArrayLike<number>,
  isExterior: readonly boolean[],
  maxSafeWidths: ArrayLike<number>,
  maxRate = 0.14,
  boxCoverHalfM = 4.3
): Float64Array {
  const n = rawWidths.length;
  const minW = new Float64Array(n);
  const env = new Float64Array(n);
  if (n === 0) return env;

  // 1. Cover the ±4 m rectangular PisteSample box corners ONLY at genuine abrupt width steps
  //    (where |dW/ds| exceeds maxRate), without artificially inflating smooth gentle tapers.
  for (let i = 0; i < n; i++) {
    const rw = rawWidths[i];
    if (!isExterior[i]) {
      minW[i] = rw;
      env[i] = rw;
      continue;
    }
    let cover = rw;
    const d0 = dists[i];
    for (let j = i - 1; j >= 0 && isExterior[j] && d0 - dists[j] <= boxCoverHalfM; j--) {
      const ds = d0 - dists[j];
      if (rawWidths[j] > cover && rawWidths[j] - rw > maxRate * ds + 0.35) cover = rawWidths[j];
    }
    for (let j = i + 1; j < n && isExterior[j] && dists[j] - d0 <= boxCoverHalfM; j++) {
      const ds = dists[j] - d0;
      if (rawWidths[j] > cover && rawWidths[j] - rw > maxRate * ds + 0.35) cover = rawWidths[j];
    }
    const safeCap = Math.max(rw, maxSafeWidths[i]);
    minW[i] = Math.min(cover, safeCap);
    env[i] = minW[i];
  }

  // 2. Bidirectional outward slope-limited envelope (max lateral rate <= maxRate, e.g. 0.14 m/m)
  const applySlopeEnvelope = () => {
    for (let i = 1; i < n; i++) {
      if (!isExterior[i] || !isExterior[i - 1]) continue;
      const ds = Math.max(0.01, dists[i] - dists[i - 1]);
      const cand = env[i - 1] - maxRate * ds;
      if (cand > env[i]) {
        env[i] = Math.min(Math.max(minW[i], maxSafeWidths[i]), cand);
      }
    }
    for (let i = n - 2; i >= 0; i--) {
      if (!isExterior[i] || !isExterior[i + 1]) continue;
      const ds = Math.max(0.01, dists[i + 1] - dists[i]);
      const cand = env[i + 1] - maxRate * ds;
      if (cand > env[i]) {
        env[i] = Math.min(Math.max(minW[i], maxSafeWidths[i]), cand);
      }
    }
  };
  applySlopeEnvelope();

  // 3. Round ramp transitions with 6 Gaussian passes [1,4,6,4,1]/16 while staying >= minW
  const tmp = new Float64Array(n);
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < n; i++) {
      if (!isExterior[i]) {
        tmp[i] = env[i];
        continue;
      }
      const prev1 = i > 0 && isExterior[i - 1] ? env[i - 1] : env[i];
      const prev2 = i > 1 && isExterior[i - 2] && isExterior[i - 1] ? env[i - 2] : prev1;
      const next1 = i + 1 < n && isExterior[i + 1] ? env[i + 1] : env[i];
      const next2 = i + 2 < n && isExterior[i + 2] && isExterior[i + 1] ? env[i + 2] : next1;
      const sm = (prev2 + 4 * prev1 + 6 * env[i] + 4 * next1 + next2) * 0.0625;
      tmp[i] = clamp(sm, minW[i], Math.max(minW[i], maxSafeWidths[i]));
    }
    env.set(tmp);
  }
  applySlopeEnvelope();

  return env;
}

function segmentsCrossStrict2D(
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
  if (Math.abs(denom) < 1e-8) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t >= 0.0 && t <= 1.0 && u >= 0.0 && u <= 1.0;
}

function bridgeClear(
  a: PolyPoint2D,
  b: PolyPoint2D,
  edges: PisteEdges,
  boxes: readonly Footprint[],
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  obstacles?: ObstacleGrid,
  minClr = 0.24,
  obsPad = 0.42,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): boolean {
  const ch = Math.hypot(b.x - a.x, b.z - a.z);
  if (ch < 0.05) return true;
  if (crossesAnyTrail(a.x, a.z, b.x, b.z)) return false;
  if (obstacles && obstacles.segmentHitsObstacle(a.x, a.z, b.x, b.z, obsPad) !== null) return false;
  const steps = Math.max(3, Math.ceil(ch / 1.2));
  for (let s = 1; s < steps; s++) {
    const f = s / steps;
    const x = a.x + (b.x - a.x) * f;
    const z = a.z + (b.z - a.z) * f;
    if (edges.clearance(x, z) < minClr) return false;
    if (pointInAnyBox(boxes, x, z, 0.54)) return false;
    if (isNearPark?.(x, z, PARK_CLEAR_PAD_M)) return false;
  }
  return true;
}

/**
 * Remove sharp 2D Z-loop / backtracking cusps and self-intersections produced on tight inside
 * corners when the nominal edge folds back on itself, replacing folded loops with clean bridges
 * strictly outside runs, boxes, and edge obstacles.
 */
export function removePolylineBacktracks(
  pts: PolyPoint2D[],
  edges: PisteEdges,
  boxes: readonly Footprint[],
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  obstacles?: ObstacleGrid,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): void {
  if (pts.length < 4) return;

  // 1. Cut multi-vertex self-intersections and sticking-out U-loops / inside-bend fingers
  for (let pass = 0; pass < 5; pass++) {
    let changed = false;
    let i = 0;
    while (i < pts.length - 3) {
      let bestJ = -1;
      let arcAcc = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      const maxJ = Math.min(pts.length - 1, i + 36);
      let hasSharpFold = false;
      let maxCumTurn = 0;
      let cumTurn = 0;
      for (let j = i + 2; j <= maxJ; j++) {
        arcAcc += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z);
        const a0 = pts[j - 2];
        const a1 = pts[j - 1];
        const a2 = pts[j];
        const v1x = a1.x - a0.x;
        const v1z = a1.z - a0.z;
        const v2x = a2.x - a1.x;
        const v2z = a2.z - a1.z;
        const l1 = Math.hypot(v1x, v1z);
        const l2 = Math.hypot(v2x, v2z);
        if (l1 > 1e-4 && l2 > 1e-4) {
          const dot = clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1);
          if (dot < 0.55) hasSharpFold = true;
          cumTurn += (Math.acos(dot) * 180) / Math.PI;
          if (cumTurn > maxCumTurn) maxCumTurn = cumTurn;
        }
        const ch = Math.hypot(pts[j].x - pts[i].x, pts[j].z - pts[i].z);
        const selfX =
          j >= i + 3 &&
          segmentsCrossStrict2D(
            pts[i].x,
            pts[i].z,
            pts[i + 1].x,
            pts[i + 1].z,
            pts[j - 1].x,
            pts[j - 1].z,
            pts[j].x,
            pts[j].z
          );
        const foldedLoop =
          (hasSharpFold || maxCumTurn > 55) && ch <= 36.0 && arcAcc > Math.max(ch * 1.16, ch + 1.1);
        if ((selfX || foldedLoop) && ch <= 38.0) {
          if (bridgeClear(pts[i], pts[j], edges, boxes, crossesAnyTrail, obstacles, 0.26, 0.42, isNearPark)) {
            bestJ = j;
          }
        }
      }
      if (bestJ > i + 1) {
        const a = pts[i];
        const b = pts[bestJ];
        const ch = Math.hypot(b.x - a.x, b.z - a.z);
        const segs = Math.max(1, Math.round(ch / 1.9));
        const inserted: PolyPoint2D[] = [];
        for (let s = 1; s < segs; s++) {
          const f = s / segs;
          const hx = a.hx + (b.hx - a.hx) * f;
          const hz = a.hz + (b.hz - a.hz) * f;
          const hl = Math.hypot(hx, hz) || 1;
          inserted.push({
            x: a.x + (b.x - a.x) * f,
            z: a.z + (b.z - a.z) * f,
            hx: hx / hl,
            hz: hz / hl,
            dist: a.dist + (b.dist - a.dist) * f,
            offset: a.offset + (b.offset - a.offset) * f,
          });
        }
        pts.splice(i + 1, bestJ - i - 1, ...inserted);
        changed = true;
        i += inserted.length + 1;
      } else {
        i++;
      }
    }
    if (!changed) break;
  }

  // 2. Single-vertex sharp fold & micro-segment elimination
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    let i = 1;
    while (i < pts.length - 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const v1x = b.x - a.x;
      const v1z = b.z - a.z;
      const v2x = c.x - b.x;
      const v2z = c.z - b.z;
      const l1 = Math.hypot(v1x, v1z);
      const l2 = Math.hypot(v2x, v2z);
      const isFold =
        l1 < 0.45 ||
        l2 < 0.45 ||
        (l1 > 1e-4 && l2 > 1e-4 && (v1x * v2x + v1z * v2z) / (l1 * l2) < 0.65);
      if (isFold && pts.length > 3) {
        const ch = Math.hypot(c.x - a.x, c.z - a.z);
        if (ch <= 16.0 && bridgeClear(a, c, edges, boxes, crossesAnyTrail, obstacles, 0.24, 0.42, isNearPark)) {
          pts.splice(i, 1);
          changed = true;
          continue;
        }
      }
      i++;
    }
    if (!changed) break;
  }
}

/**
 * Resample a 2D polyline to near-uniform arc spacing (`targetStepM`) while preserving exact endpoints.
 */
export function resamplePolylineUniform(pts: PolyPoint2D[], targetStepM = 1.9): PolyPoint2D[] {
  const n = pts.length;
  if (n < 2) return pts.slice();
  const arc = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    arc[i] = arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  const total = arc[n - 1];
  if (total < targetStepM * 1.2) return pts.slice();
  const segs = Math.max(2, Math.round(total / targetStepM));
  const step = total / segs;
  const out: PolyPoint2D[] = new Array(segs + 1);
  let lo = 0;
  for (let k = 0; k <= segs; k++) {
    if (k === 0) {
      out[k] = { ...pts[0] };
      continue;
    }
    if (k === segs) {
      out[k] = { ...pts[n - 1] };
      continue;
    }
    const targetA = k * step;
    while (lo + 1 < n - 1 && arc[lo + 1] < targetA) lo++;
    const a = pts[lo];
    const b = pts[lo + 1];
    const f = clamp((targetA - arc[lo]) / Math.max(1e-5, arc[lo + 1] - arc[lo]), 0, 1);
    const hx = a.hx + (b.hx - a.hx) * f;
    const hz = a.hz + (b.hz - a.hz) * f;
    const hl = Math.hypot(hx, hz) || 1;
    out[k] = {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      hx: hx / hl,
      hz: hz / hl,
      dist: a.dist + (b.dist - a.dist) * f,
      offset: a.offset + (b.offset - a.offset) * f,
    };
  }
  return out;
}

/**
 * Recompute smooth outward unit normals directly from the polyline's own tangent,
 * preserving each vertex's hazard-side hemisphere.
 */
export function recomputePolylineNormals(pts: PolyPoint2D[]): void {
  const n = pts.length;
  if (n < 2) return;
  const nhx = new Float64Array(n);
  const nhz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const tl = Math.hypot(tx, tz);
    if (tl < 1e-4) {
      nhx[i] = pts[i].hx;
      nhz[i] = pts[i].hz;
      continue;
    }
    let rx = -tz / tl;
    let rz = tx / tl;
    if (rx * pts[i].hx + rz * pts[i].hz < 0) {
      rx = -rx;
      rz = -rz;
    }
    nhx[i] = rx;
    nhz[i] = rz;
  }
  for (let pass = 0; pass < 2; pass++) {
    const tx = new Float64Array(n);
    const tz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const sx = nhx[a] * 0.25 + nhx[i] * 0.5 + nhx[b] * 0.25;
      const sz = nhz[a] * 0.25 + nhz[i] * 0.5 + nhz[b] * 0.25;
      const sl = Math.hypot(sx, sz) || 1;
      tx[i] = sx / sl;
      tz[i] = sz / sl;
    }
    nhx.set(tx);
    nhz.set(tz);
  }
  for (let i = 0; i < n; i++) {
    pts[i].hx = nhx[i];
    pts[i].hz = nhz[i];
  }
}

/**
 * Curvature-clamping polyline fairer for alpine safety nets.
 *
 * Pulls concave kinks smoothly toward the chord midpoint into open snow; when a convex corner
 * or obstacle bulge prevents moving the apex inward toward the run, expands neighboring stations
 * smoothly outward (taut-cable hull) so the net rounds the corner within ~10–12 deg per bay
 * while keeping the run surface strictly free and never clipping buildings or obstacles.
 */
export function fairNetPolyline(
  pts: PolyPoint2D[],
  edges: PisteEdges,
  boxes: readonly Footprint[],
  obstacles: ObstacleGrid,
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  opts?: {
    minClr?: number;
    obsPad?: number;
    targetAngleDeg?: number;
    maxPasses?: number;
    preserveEnds?: boolean;
    isNearPark?: (x: number, z: number, pad: number) => boolean;
  }
): void {
  const n = pts.length;
  if (n < 3) return;
  const minClr = opts?.minClr ?? 0.26;
  const obsPad = opts?.obsPad ?? 0.44;
  const targetDeg = opts?.targetAngleDeg ?? 9.5;
  const maxPasses = opts?.maxPasses ?? 42;
  const preserveEnds = opts?.preserveEnds ?? true;
  const isNearPark = opts?.isNearPark;

  const vertOk = (x: number, z: number, hx: number, hz: number, reqClr = minClr, parkPad = PARK_HARD_PAD_M): boolean => {
    if (edges.clearance(x, z) < reqClr) return false;
    if (edges.clearance(x + hx * 0.055, z + hz * 0.055) < reqClr) return false;
    if (pointInAnyBox(boxes, x, z, 0.54)) return false;
    if (obstacles.pointHitsObstacle(x, z, obsPad) !== null) return false;
    if (isNearPark?.(x, z, parkPad)) return false;
    return true;
  };

  const segOk = (ax: number, az: number, bx: number, bz: number, reqClr = minClr, parkPad = PARK_HARD_PAD_M): boolean => {
    const ch = Math.hypot(bx - ax, bz - az);
    if (ch > 6.5) return false;
    if (!segmentClearOfRun(edges, ax, az, bx, bz, Math.max(0.14, reqClr - 0.04))) return false;
    if (!segmentClearOfPark(isNearPark, ax, az, bx, bz, parkPad)) return false;
    if (crossesAnyTrail(ax, az, bx, bz)) return false;
    if (obstacles.segmentHitsObstacle(ax, az, bx, bz, Math.max(0.28, obsPad - 0.04)) !== null) return false;
    return true;
  };

  const canPlaceAt = (idx: number, nx: number, nz: number): boolean => {
    const p = pts[idx];
    const curClr = edges.clearance(p.x, p.z);
    const reqClr = Math.min(minClr, Math.max(0.18, curClr - 0.01));
    const parkPad = isNearPark && !isNearPark(p.x, p.z, PARK_CLEAR_PAD_M) ? PARK_CLEAR_PAD_M : PARK_HARD_PAD_M;
    if (!vertOk(nx, nz, p.hx, p.hz, reqClr, parkPad)) return false;
    if (idx > 0 && !segOk(pts[idx - 1].x, pts[idx - 1].z, nx, nz, reqClr, parkPad)) return false;
    if (idx + 1 < n && !segOk(nx, nz, pts[idx + 1].x, pts[idx + 1].z, reqClr, parkPad)) return false;
    return true;
  };

  const moveVertex = (idx: number, nx: number, nz: number) => {
    const p = pts[idx];
    const shiftOut = (nx - p.x) * p.hx + (nz - p.z) * p.hz;
    p.x = nx;
    p.z = nz;
    p.offset += shiftOut;
  };

  const lo = preserveEnds ? 1 : 0;
  const hi = preserveEnds ? n - 2 : n - 1;

  // Phase 1: 3 gentle global smoothing passes to iron out micro-ripples into long clean lines
  for (let pass = 0; pass < 3; pass++) {
    for (let i = Math.max(1, lo); i <= Math.min(n - 2, hi); i++) {
      const mx = (pts[i - 1].x + pts[i + 1].x) * 0.5;
      const mz = (pts[i - 1].z + pts[i + 1].z) * 0.5;
      const nx = pts[i].x + (mx - pts[i].x) * 0.34;
      const nz = pts[i].z + (mz - pts[i].z) * 0.34;
      if (canPlaceAt(i, nx, nz)) moveVertex(i, nx, nz);
    }
  }

  // Phase 2: Iterative curvature-clamping with outward-neighbor fallback for convex corners
  const turnAngleAt = (i: number): number => {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const v1x = b.x - a.x;
    const v1z = b.z - a.z;
    const v2x = c.x - b.x;
    const v2z = c.z - b.z;
    const l1 = Math.hypot(v1x, v1z);
    const l2 = Math.hypot(v2x, v2z);
    if (l1 < 1e-5 || l2 < 1e-5) return 0;
    const dot = clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1);
    return (Math.acos(dot) * 180) / Math.PI;
  };

  for (let pass = 0; pass < maxPasses; pass++) {
    let worstAng = 0;
    let movedAny = false;

    for (let i = Math.max(1, lo); i <= Math.min(n - 2, hi); i++) {
      const ang = turnAngleAt(i);
      if (ang > worstAng) worstAng = ang;
      if (ang <= targetDeg) continue;

      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const dx = mx - b.x;
      const dz = mz - b.z;
      const dLen = Math.hypot(dx, dz);
      if (dLen < 1e-4) continue;

      // Step A: Try pulling apex toward midpoint (handles concave inside bends, outward spikes,
      // and vertices tucked behind sharp PisteSample rectangular box corners via alpha=1.0).
      // If a neighbor is already strictly sharper than this vertex, avoid pulling back in a way
      // that sharpens that neighbor (prevents tug-of-war with Step B without deadlocking equal angles).
      const leftAng = i > 1 ? turnAngleAt(i - 1) : 0;
      const rightAng = i < n - 2 ? turnAngleAt(i + 1) : 0;
      const sharpNbIdx = leftAng >= rightAng ? i - 1 : i + 1;
      const nbMaxBefore = Math.max(leftAng, rightAng);
      // Guard a sharp pinned neighbor (> targetDeg + 1 and within 2.2 m of run edge) from being
      // sharpened further by Step A, eliminating multi-vertex Step A / Step B tug-of-war on tight convex bends.
      const guardNeighbor =
        nbMaxBefore > Math.max(targetDeg + 1.0, ang - 2.5) &&
        edges.clearance(pts[sharpNbIdx].x, pts[sharpNbIdx].z) < 2.2;
      let fixedHere = false;
      const oldBX = b.x;
      const oldBZ = b.z;
      const oldBOff = b.offset;
      for (const alpha of [0.72, 1.0, 0.45, 0.22]) {
        const nx = oldBX + dx * alpha;
        const nz = oldBZ + dz * alpha;
        if (canPlaceAt(i, nx, nz)) {
          moveVertex(i, nx, nz);
          if (!guardNeighbor) {
            fixedHere = true;
            movedAny = true;
            break;
          }
          const nbMaxAfter = Math.max(
            i > 1 ? turnAngleAt(i - 1) : 0,
            i < n - 2 ? turnAngleAt(i + 1) : 0
          );
          if (nbMaxAfter <= nbMaxBefore + 0.1) {
            fixedHere = true;
            movedAny = true;
            break;
          }
          b.x = oldBX;
          b.z = oldBZ;
          b.offset = oldBOff;
        }
      }

      // Step B: When Step A is blocked by a run edge or an edge obstacle (or pinned within 1.5 m of
      // the run edge with > 13 deg turn), unfold nearby stations smoothly away from the blocker into
      // a taut arc. Never inflate loops already far out in open snow (`clr >= 4.5`).
      const postAng = fixedHere ? turnAngleAt(i) : ang;
      const bClr = edges.clearance(b.x, b.z);
      const blockedByObs =
        !fixedHere &&
        (obstacles.pointHitsObstacle(mx, mz, obsPad + 0.35) !== null || Boolean(isNearPark?.(mx, mz, PARK_CLEAR_PAD_M)));
      // If Step A is blocked on the hazard (+h) side by an adjacent run (clearance strictly drops
      // along +h, e.g. a narrow Y-divider between two trails) or a building box, allow Step B to
      // unfold neighbors away from that hazard-side blocker (-h) into valid free snow; `canPlaceAt`
      // strictly preserves run clearance on both sides.
      const hazardClrDrops = edges.clearance(b.x + b.hx * 1.0, b.z + b.hz * 1.0) < bClr - 0.25;
      const blockedByHazardSide =
        (!fixedHere || postAng > 13.0) &&
        dx * b.hx + dz * b.hz > 0.20 * dLen &&
        ((hazardClrDrops && edges.clearance(mx, mz) < minClr + 0.35) || pointInAnyBox(boxes, mx, mz, 0.7));
      const pinnedConvex = (!fixedHere && bClr < 4.5) || (postAng > 13.0 && bClr < 1.5);
      if (blockedByObs || blockedByHazardSide || pinnedConvex) {
        const outMag = Math.min(0.42, dLen);
        const ox = (-dx / dLen) * outMag;
        const oz = (-dz / dLen) * outMag;
        const neighbors: [number, number][] =
          postAng > 14
            ? [
                [i - 1, 0.92],
                [i + 1, 0.92],
                [i - 2, 0.62],
                [i + 2, 0.62],
                [i - 3, 0.34],
                [i + 3, 0.34],
                [i - 4, 0.16],
                [i + 4, 0.16],
              ]
            : [
                [i - 1, 0.85],
                [i + 1, 0.85],
                [i - 2, 0.42],
                [i + 2, 0.42],
              ];
        for (const [ni, w] of neighbors) {
          if (ni < lo || ni > hi) continue;
          const nb = pts[ni];
          if (!blockedByObs && !blockedByHazardSide && edges.clearance(nb.x, nb.z) >= 5.5) continue;
          // When blocked by an obstacle or adjacent hazard-side trail/box, allow unfolding slightly inward
          // into free snow away from that blocker; when blocked by the own run edge, unfold outward (+h).
          if (!blockedByObs && !blockedByHazardSide && ox * nb.hx + oz * nb.hz < -0.15 * outMag) continue;
          for (const scale of [1.0, 0.55, 0.25]) {
            const nx = nb.x + ox * w * scale;
            const nz = nb.z + oz * w * scale;
            if (canPlaceAt(ni, nx, nz)) {
              moveVertex(ni, nx, nz);
              movedAny = true;
              break;
            }
          }
        }
      }
    }

    // Periodic tangential arc equalization so poles stay evenly spaced along rounded bends
    if (pass % 4 === 3) {
      for (let i = Math.max(1, lo); i <= Math.min(n - 2, hi); i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const c = pts[i + 1];
        const l1 = Math.hypot(b.x - a.x, b.z - a.z);
        const l2 = Math.hypot(c.x - b.x, c.z - b.z);
        if (Math.abs(l1 - l2) < 0.14) continue;
        const chx = c.x - a.x;
        const chz = c.z - a.z;
        const chl = Math.hypot(chx, chz);
        if (chl < 0.2) continue;
        const tx = chx / chl;
        const tz = chz / chl;
        const shift = clamp((l2 - l1) * 0.28, -0.32, 0.32);
        const nx = b.x + tx * shift;
        const nz = b.z + tz * shift;
        if (canPlaceAt(i, nx, nz)) moveVertex(i, nx, nz);
      }
    }

    if (worstAng <= targetDeg || !movedAny) break;
  }

  recomputePolylineNormals(pts);
}

/**
 * Post-sample micro-fairer on a built B-net section's interior pole vertices.
 * Strictly preserves GB/T 43701-2024 bay lengths [1.46, 2.24] m, section endpoints/overlaps,
 * run/box/obstacle clearances, and zero trail crossings while ironing out any residual
 * > 10.5 deg interior kink left by section resampling or overlap shift.
 */
export function microFairNetSection(
  pts: { x: number; y: number; z: number; hx: number; hz: number; poleX: number; poleY: number; poleZ: number; offsetFromEdge: number }[],
  secStartArc: number,
  secEndArc: number,
  spanStartArc: number,
  spanEndArc: number,
  edges: PisteEdges,
  boxes: readonly Footprint[],
  obstacles: ObstacleGrid,
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  getHeight: (x: number, z: number) => number,
  flareMarginM = 6.8,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): void {
  const n = pts.length;
  if (n < 4) return;
  const isOverlapStart = secStartArc > spanStartArc + 0.1;
  const isOverlapEnd = secEndArc < spanEndArc - 0.1;

  const angleAt = (i: number): number => {
    if (i <= 0 || i >= n - 1) return 0;
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const v1x = b.x - a.x;
    const v1z = b.z - a.z;
    const v2x = c.x - b.x;
    const v2z = c.z - b.z;
    const l1 = Math.hypot(v1x, v1z);
    const l2 = Math.hypot(v2x, v2z);
    if (l1 < 1e-5 || l2 < 1e-5) return 0;
    return (Math.acos(clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1)) * 180) / Math.PI;
  };

  // Quick check: skip completely if no interior vertex exceeds 10.5 deg
  let worst = 0;
  for (let i = 1; i < n - 1; i++) {
    const f = i / (n - 1);
    const aHere = secStartArc + f * (secEndArc - secStartArc);
    if (aHere - spanStartArc < flareMarginM || spanEndArc - aHere < flareMarginM) continue;
    const ang = angleAt(i);
    if (ang > worst) worst = ang;
  }
  if (worst <= 10.5) return;

  const localPeak = (i: number) => Math.max(angleAt(i - 1), angleAt(i), angleAt(i + 1));

  for (let pass = 0; pass < 18; pass++) {
    let moved = false;
    for (let i = 1; i < n - 1; i++) {
      const f = i / (n - 1);
      const aHere = secStartArc + f * (secEndArc - secStartArc);
      if (aHere - spanStartArc < flareMarginM || spanEndArc - aHere < flareMarginM) continue;
      const curAng = angleAt(i);
      if (curAng <= 10.5) continue;

      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const dx = mx - b.x;
      const dz = mz - b.z;
      const beforePeak = localPeak(i);
      const oldX = b.x;
      const oldZ = b.z;

      let fixedA = false;
      for (const alpha of [0.65, 1.0, 0.38]) {
        const nx = oldX + dx * alpha;
        const nz = oldZ + dz * alpha;
        // Preserve uphill-on-run-side overlap geometry at the end of a section that overlaps a downhill section
        if (isOverlapEnd && i >= n - 2 && (nx - oldX) * b.hx + (nz - oldZ) * b.hz > 0.005) continue;
        const d1 = Math.hypot(nx - a.x, nz - a.z);
        const d2 = Math.hypot(c.x - nx, c.z - nz);
        if (d1 < 1.46 || d1 > 2.24 || d2 < 1.46 || d2 > 2.24) continue;
        const npx = nx + b.hx * 0.055;
        const npz = nz + b.hz * 0.055;
        const bParkPad = isNearPark && !isNearPark(oldX, oldZ, PARK_CLEAR_PAD_M) ? PARK_CLEAR_PAD_M : PARK_HARD_PAD_M;
        if (
          edges.clearance(nx, nz) < 0.16 ||
          edges.clearance(npx, npz) < 0.16 ||
          !segmentClearOfRun(edges, a.x, a.z, nx, nz, 0.12) ||
          !segmentClearOfRun(edges, nx, nz, c.x, c.z, 0.12) ||
          Boolean(isNearPark?.(nx, nz, bParkPad)) ||
          !segmentClearOfPark(isNearPark, a.x, a.z, nx, nz, bParkPad) ||
          !segmentClearOfPark(isNearPark, nx, nz, c.x, c.z, bParkPad) ||
          pointInAnyBox(boxes, nx, nz, 0.48) ||
          crossesAnyTrail(a.x, a.z, nx, nz) ||
          crossesAnyTrail(nx, nz, c.x, c.z) ||
          obstacles.pointHitsObstacle(nx, nz, 0.32) !== null ||
          obstacles.segmentHitsObstacle(a.x, a.z, nx, nz, 0.28) !== null ||
          obstacles.segmentHitsObstacle(nx, nz, c.x, c.z, 0.28) !== null
        ) {
          continue;
        }
        b.x = nx;
        b.z = nz;
        if (localPeak(i) < beforePeak - 0.3) {
          b.y = getHeight(nx, nz);
          b.poleX = npx;
          b.poleZ = npz;
          b.poleY = getHeight(npx, npz);
          b.offsetFromEdge += (nx - oldX) * b.hx + (nz - oldZ) * b.hz;
          moved = true;
          fixedA = true;
          break;
        }
        b.x = oldX;
        b.z = oldZ;
      }

      // If apex was blocked by a corner or obstacle, gently unfold immediate neighbors away from (m - b).
      // On an overlap section start (`i === 1 && isOverlapStart`), `ni === 0` may only step strictly
      // outward on the hazard side (+hx, +hz) so uphill-on-run-side overlap clearance strictly increases.
      if (!fixedA && curAng > 11.5) {
        const dLen = Math.hypot(dx, dz);
        if (dLen > 1e-4) {
          const outMag = Math.min(0.32, dLen);
          const ox = (-dx / dLen) * outMag;
          const oz = (-dz / dLen) * outMag;
          const tryNbs = curAng > 16 ? [i - 1, i + 1, i - 2, i + 2] : [i - 1, i + 1];
          for (const ni of tryNbs) {
            if (ni < 0 || ni >= n - 1) continue;
            if (ni === 0 && !(isOverlapStart && i === 1)) continue;
            const nb = pts[ni];
            if (ni === 0 && ox * nb.hx + oz * nb.hz <= 0.15 * outMag) continue;
            const nbPrev = ni > 0 ? pts[ni - 1] : null;
            const nbNext = pts[ni + 1];
            const oldNbX = nb.x;
            const oldNbZ = nb.z;
            const prevPeak = Math.max(localPeak(i), ni > 0 ? localPeak(ni) : 0);
            const wt = Math.abs(ni - i) === 1 ? 1.0 : 0.55;
            for (const scale of [1.0, 0.55, 0.25]) {
              const nx = oldNbX + ox * wt * scale;
              const nz = oldNbZ + oz * wt * scale;
              if (isOverlapEnd && ni >= n - 2 && (nx - oldNbX) * nb.hx + (nz - oldNbZ) * nb.hz > 0.005) continue;
              const d1 = nbPrev ? Math.hypot(nx - nbPrev.x, nz - nbPrev.z) : 1.85;
              const d2 = Math.hypot(nbNext.x - nx, nbNext.z - nz);
              if (d1 < 1.46 || d1 > 2.24 || d2 < 1.46 || d2 > 2.24) continue;
              const npx = nx + nb.hx * 0.055;
              const npz = nz + nb.hz * 0.055;
              const nbParkPad = isNearPark && !isNearPark(oldNbX, oldNbZ, PARK_CLEAR_PAD_M) ? PARK_CLEAR_PAD_M : PARK_HARD_PAD_M;
              if (
                edges.clearance(nx, nz) < 0.16 ||
                edges.clearance(npx, npz) < 0.16 ||
                (nbPrev && !segmentClearOfRun(edges, nbPrev.x, nbPrev.z, nx, nz, 0.12)) ||
                !segmentClearOfRun(edges, nx, nz, nbNext.x, nbNext.z, 0.12) ||
                Boolean(isNearPark?.(nx, nz, nbParkPad)) ||
                (nbPrev && !segmentClearOfPark(isNearPark, nbPrev.x, nbPrev.z, nx, nz, nbParkPad)) ||
                !segmentClearOfPark(isNearPark, nx, nz, nbNext.x, nbNext.z, nbParkPad) ||
                pointInAnyBox(boxes, nx, nz, 0.48) ||
                (nbPrev && crossesAnyTrail(nbPrev.x, nbPrev.z, nx, nz)) ||
                crossesAnyTrail(nx, nz, nbNext.x, nbNext.z) ||
                obstacles.pointHitsObstacle(nx, nz, 0.32) !== null ||
                (nbPrev && obstacles.segmentHitsObstacle(nbPrev.x, nbPrev.z, nx, nz, 0.28) !== null) ||
                obstacles.segmentHitsObstacle(nx, nz, nbNext.x, nbNext.z, 0.28) !== null
              ) {
                continue;
              }
              nb.x = nx;
              nb.z = nz;
              const newPeak = Math.max(localPeak(i), ni > 0 ? localPeak(ni) : 0);
              if (newPeak < prevPeak - 0.25) {
                nb.y = getHeight(nx, nz);
                nb.poleX = npx;
                nb.poleZ = npz;
                nb.poleY = getHeight(npx, npz);
                nb.offsetFromEdge += (nx - oldNbX) * nb.hx + (nz - oldNbZ) * nb.hz;
                moved = true;
                break;
              }
              nb.x = oldNbX;
              nb.z = oldNbZ;
            }
          }
        }
      }
    }
    if (!moved) break;
  }
}

/**
 * Gently ramp neighbors outward around sharp inside-bend or width-step spikes so a projected
 * corner station (e.g. offset 4.5 m) does not form a sawtooth spike against 1.1 m neighbors.
 */
export function smoothOutwardOffsetSpikes(
  stations: { x: number; z: number; hx: number; hz: number; offset: number; fenceable: boolean }[],
  edges: PisteEdges,
  boxes: readonly Footprint[],
  isNearPark?: (x: number, z: number, pad: number) => boolean
): void {
  const n = stations.length;
  if (n < 3) return;
  for (let pass = 0; pass < 3; pass++) {
    const target = new Float64Array(n);
    for (let i = 0; i < n; i++) target[i] = stations[i].offset;
    for (let i = 1; i < n - 1; i++) {
      if (!stations[i].fenceable) continue;
      let maxNb = stations[i].offset;
      if (stations[i - 1].fenceable) maxNb = Math.max(maxNb, stations[i - 1].offset * 0.72 + stations[i].offset * 0.28);
      if (stations[i + 1].fenceable) maxNb = Math.max(maxNb, stations[i + 1].offset * 0.72 + stations[i].offset * 0.28);
      if (maxNb > stations[i].offset + 0.22) {
        target[i] = Math.min(stations[i].offset + 1.4, maxNb);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const delta = target[i] - stations[i].offset;
      if (delta <= 0.12) continue;
      const st = stations[i];
      const nx = st.x + st.hx * delta;
      const nz = st.z + st.hz * delta;
      const px = nx + st.hx * 0.055;
      const pz = nz + st.hz * 0.055;
      if (
        edges.clearance(nx, nz) >= 0.28 &&
        edges.clearance(px, pz) >= 0.28 &&
        !pointInAnyBox(boxes, nx, nz, 0.58) &&
        !isNearPark?.(nx, nz, PARK_HARD_PAD_M)
      ) {
        st.x = nx;
        st.z = nz;
        st.offset = target[i];
      }
    }
  }
}

/**
 * Smooth a polyline and its outward normals gently while preserving strict run/box clearance.
 */
export function smoothPolylineAndNormals(
  pts: PolyPoint2D[],
  posPasses: number,
  normPasses: number,
  minClr: number,
  edges: PisteEdges,
  boxes: readonly Footprint[],
  preserveEnds = true,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): void {
  const n = pts.length;
  if (n < 3) return;

  for (let p = 0; p < posPasses; p++) {
    const nxArr = new Float64Array(n);
    const nzArr = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      nxArr[i] = pts[i].x;
      nzArr[i] = pts[i].z;
    }
    const lo = preserveEnds ? 1 : 0;
    const hi = preserveEnds ? n - 2 : n - 1;
    for (let i = lo; i <= hi; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const sx = nxArr[a] * 0.22 + nxArr[i] * 0.56 + nxArr[b] * 0.22;
      const sz = nzArr[a] * 0.22 + nzArr[i] * 0.56 + nzArr[b] * 0.22;
      const ptParkPad = isNearPark && !isNearPark(pts[i].x, pts[i].z, PARK_CLEAR_PAD_M) ? PARK_CLEAR_PAD_M : PARK_HARD_PAD_M;
      if (
        edges.clearance(sx, sz) >= minClr &&
        !pointInAnyBox(boxes, sx, sz, 0.58) &&
        !isNearPark?.(sx, sz, ptParkPad)
      ) {
        pts[i].x = sx;
        pts[i].z = sz;
      }
    }
  }

  for (let p = 0; p < normPasses; p++) {
    const hxArr = new Float64Array(n);
    const hzArr = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      hxArr[i] = pts[i].hx;
      hzArr[i] = pts[i].hz;
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const shx = hxArr[a] * 0.25 + hxArr[i] * 0.5 + hxArr[b] * 0.25;
      const shz = hzArr[a] * 0.25 + hzArr[i] * 0.5 + hzArr[b] * 0.25;
      const hl = Math.hypot(shx, shz) || 1;
      pts[i].hx = shx / hl;
      pts[i].hz = shz / hl;
    }
  }
}

/**
 * Deflect a net polyline smoothly around lamp posts, snow guns, hydrants, and lift towers
 * so the net passes cleanly in front of them on the run side (preferred for B-net) or wraps
 * smoothly around their hazard side without ever intersecting them.
 */
export function deflectPolylineAroundObstacles(
  pts: PolyPoint2D[],
  kind: 'A' | 'B',
  obstacles: ObstacleGrid,
  edges: PisteEdges,
  boxes: readonly Footprint[],
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): void {
  const n = pts.length;
  if (n < 2) return;
  const nearBuf: EdgeObstacleRef[] = [];
  const minRunClr = kind === 'A' ? 0.34 : 0.24;
  const extraPad = kind === 'A' ? 0.54 : 0.48;

  // Identify unique nearby obstacles along this polyline
  const seen = new Set<EdgeObstacleRef>();
  for (let i = 0; i < n; i++) {
    obstacles.queryNear(pts[i].x, pts[i].z, 4.5, nearBuf);
    for (let j = 0; j < nearBuf.length; j++) seen.add(nearBuf[j]);
  }
  if (seen.size === 0) return;

  // Precompute cumulative arc length
  const arc = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    arc[i] = arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }

  for (const obs of seen) {
    const reqR = obs.radius + extraPad;
    // Find closest polyline point to this obstacle
    let bestIdx = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(pts[i].x - obs.x, pts[i].z - obs.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0 || bestD >= reqR + 0.15) continue;

    // Determine signed lateral offset of obstacle relative to net's outward normal (+ = hazard side)
    const cp = pts[bestIdx];
    const lat = (obs.x - cp.x) * cp.hx + (obs.z - cp.z) * cp.hz;

    // B-net prefers passing IN FRONT (on the run side, negative shift) when obstacle is on or near hazard side.
    // A-net prefers wrapping cleanly BEHIND (hazard side, positive shift) to avoid squeezing into the B-net!
    const tryOrder: (-1 | 1)[] =
      kind === 'B'
        ? lat >= -0.35
          ? [-1, 1]
          : [1, -1]
        : [1, -1];

    const centerArc = arc[bestIdx];

    for (const dirSign of tryOrder) {
      // Required radial shift at closest point to clear reqR on chosen side
      const neededCenter = dirSign < 0 ? Math.max(0, reqR - lat) + 0.14 : Math.max(0, reqR + lat) + 0.14;
      if (neededCenter <= 0.02) break;
      if (neededCenter > 3.6) continue;

      // Step past obstacles smoothly over 15–25 m (total bell span 2 * inflRadius)
      // keeping peak lateral slope <= 0.16 (0.80 m per 5 m) and turn angle well under 12 deg/bay.
      const slopeInfl = (neededCenter * Math.PI) / (2 * 0.16);
      const primaryInfl = clamp(Math.max(8.5, slopeInfl), 8.5, 13.0);
      const tryInfls = [primaryInfl, Math.max(7.6, primaryInfl * 0.84), Math.max(7.5, primaryInfl * 0.72)];
      let applied = false;

      for (const inflRadius of tryInfls) {
        const candX = new Float64Array(n);
        const candZ = new Float64Array(n);
        let ok = true;
        for (let i = 0; i < n; i++) {
          const da = Math.abs(arc[i] - centerArc);
          if (da >= inflRadius) {
            candX[i] = pts[i].x;
            candZ[i] = pts[i].z;
            continue;
          }
          const bell = 0.5 * (1 + Math.cos((Math.PI * da) / inflRadius));
          const shift = neededCenter * bell * dirSign;
          const nx = pts[i].x + pts[i].hx * shift;
          const nz = pts[i].z + pts[i].hz * shift;
          const px = nx + pts[i].hx * 0.055;
          const pz = nz + pts[i].hz * 0.055;
          if (
            edges.clearance(nx, nz) < minRunClr ||
            edges.clearance(px, pz) < minRunClr ||
            pointInAnyBox(boxes, nx, nz, 0.52) ||
            Boolean(isNearPark?.(nx, nz, isNearPark && !isNearPark(pts[i].x, pts[i].z, PARK_CLEAR_PAD_M) ? PARK_CLEAR_PAD_M : PARK_HARD_PAD_M))
          ) {
            ok = false;
            break;
          }
          candX[i] = nx;
          candZ[i] = nz;
        }

        if (ok) {
          // Verify segment clearance ([0.25, 0.5, 0.75]) from run & obstacle & no trail crossings
          for (let i = 1; i < n; i++) {
            if (Math.abs(arc[i] - centerArc) > inflRadius + 3 && Math.abs(arc[i - 1] - centerArc) > inflRadius + 3) continue;
            if (
              !segmentClearOfRun(edges, candX[i - 1], candZ[i - 1], candX[i], candZ[i], minRunClr - 0.04) ||
              !segmentClearOfPark(isNearPark, candX[i - 1], candZ[i - 1], candX[i], candZ[i]) ||
              crossesAnyTrail(candX[i - 1], candZ[i - 1], candX[i], candZ[i])
            ) {
              ok = false;
              break;
            }
            // Check segment-to-circle distance against this obstacle
            const abx = candX[i] - candX[i - 1];
            const abz = candZ[i] - candZ[i - 1];
            const ab2 = Math.max(1e-6, abx * abx + abz * abz);
            const t = clamp(((obs.x - candX[i - 1]) * abx + (obs.z - candZ[i - 1]) * abz) / ab2, 0, 1);
            const qx = candX[i - 1] + abx * t;
            const qz = candZ[i - 1] + abz * t;
            if (Math.hypot(obs.x - qx, obs.z - qz) < reqR - 0.08) {
              ok = false;
              break;
            }
          }
        }

        if (ok) {
          for (let i = 0; i < n; i++) {
            const da = Math.abs(arc[i] - centerArc);
            if (da < inflRadius) {
              const bell = 0.5 * (1 + Math.cos((Math.PI * da) / inflRadius));
              pts[i].x = candX[i];
              pts[i].z = candZ[i];
              pts[i].offset += neededCenter * bell * dirSign;
            }
          }
          applied = true;
          break;
        }
      }
      if (applied) break;
    }
  }
}

/**
 * Apply unmistakable outward angled flares to BOTH ends of a continuous B-net polyline
 * so no net ever stops abruptly straight in the middle of an open slope.
 *
 * Each open end angles progressively outward away from the run over the last ~4.5–6.5 m,
 * swinging +1.0 to +1.85 m outward (12°–24° funnel wing). If the very tip is pinched right
 * against a junction mouth or obstacle, trims back up to 3 stations (<= 6 m) into open snow
 * so the terminal wing flares cleanly.
 */
export function applyIntentionalEndFlares(
  pts: PolyPoint2D[],
  edges: PisteEdges,
  boxes: readonly Footprint[],
  obstacles: ObstacleGrid,
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean,
  isNearPark?: (x: number, z: number, pad: number) => boolean
): { startFlared: boolean; endFlared: boolean } {
  if (pts.length < 3) return { startFlared: false, endFlared: false };

  const applyOneEnd = (isStart: boolean): boolean => {
    for (let trim = 0; trim <= 3; trim++) {
      const n = pts.length;
      if (n < 4) return false;
      const arc = new Float64Array(n);
      for (let i = 1; i < n; i++) {
        arc[i] = arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }
      const totalArc = arc[n - 1];
      if (totalArc < 5.0) return false;

      const tipIdx = isStart ? 0 : n - 1;
      // If end is physically anchored right against a building/lift station wall, no open-slope flare is needed
      if (pointInAnyBox(boxes, pts[tipIdx].x, pts[tipIdx].z, 2.0)) return true;

      const flareSpan = clamp(totalArc * 0.28, 3.8, 6.2);

      // Compute interior reference normal ~flareSpan back from tip so outward wing stays unmistakable
      // even when the run bends convexly right at the opening!
      let refIdx = tipIdx;
      const step = isStart ? 1 : -1;
      for (let i = tipIdx + step; i >= 0 && i < n; i += step) {
        const dFromTip = isStart ? arc[i] : totalArc - arc[i];
        refIdx = i;
        if (dFromTip >= flareSpan) break;
      }
      const refHx = pts[refIdx].hx;
      const refHz = pts[refIdx].hz;

      for (const maxSwing of [1.80, 1.48, 1.18, 0.92, 0.72, 0.58]) {
        const candX = new Float64Array(n);
        const candZ = new Float64Array(n);
        const touched = new Uint8Array(n);
        let ok = true;

        for (let i = 0; i < n; i++) {
          const dFromTip = isStart ? arc[i] : totalArc - arc[i];
          if (dFromTip >= flareSpan) {
            candX[i] = pts[i].x;
            candZ[i] = pts[i].z;
            continue;
          }
          touched[i] = 1;
          const u = 1 - dFromTip / flareSpan;
          const swing = maxSwing * (0.34 * u + 0.66 * u * u);
          // Blend local outward normal with interior reference normal so wing always flares outward cleanly
          let fx = pts[i].hx * 0.55 + refHx * 0.45;
          let fz = pts[i].hz * 0.55 + refHz * 0.45;
          const fl = Math.hypot(fx, fz) || 1;
          fx /= fl;
          fz /= fl;

          const nx = pts[i].x + fx * swing;
          const nz = pts[i].z + fz * swing;
          const px = nx + pts[i].hx * 0.055;
          const pz = nz + pts[i].hz * 0.055;

          if (
            edges.clearance(nx, nz) < 0.22 ||
            edges.clearance(px, pz) < 0.22 ||
            pointInAnyBox(boxes, nx, nz, 0.50) ||
            obstacles.pointHitsObstacle(nx, nz, 0.36) !== null ||
            Boolean(isNearPark?.(nx, nz, PARK_HARD_PAD_M))
          ) {
            ok = false;
            break;
          }
          candX[i] = nx;
          candZ[i] = nz;
        }

        if (ok) {
          for (let i = 1; i < n; i++) {
            if (!touched[i] && !touched[i - 1]) continue;
            if (
              !segmentClearOfRun(edges, candX[i - 1], candZ[i - 1], candX[i], candZ[i], 0.18) ||
              !segmentClearOfPark(isNearPark, candX[i - 1], candZ[i - 1], candX[i], candZ[i]) ||
              crossesAnyTrail(candX[i - 1], candZ[i - 1], candX[i], candZ[i]) ||
              obstacles.segmentHitsObstacle(candX[i - 1], candZ[i - 1], candX[i], candZ[i], 0.32) !== null
            ) {
              ok = false;
              break;
            }
          }
        }

        if (ok) {
          // Ensure flared wing does not fold into a > 44 deg hook on tight curving mouths
          for (let i = 1; i < n - 1; i++) {
            if (!touched[i - 1] && !touched[i] && !touched[i + 1]) continue;
            const v1x = candX[i] - candX[i - 1];
            const v1z = candZ[i] - candZ[i - 1];
            const v2x = candX[i + 1] - candX[i];
            const v2z = candZ[i + 1] - candZ[i];
            const l1 = Math.hypot(v1x, v1z);
            const l2 = Math.hypot(v2x, v2z);
            if (l1 > 1e-4 && l2 > 1e-4) {
              const dot = clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1);
              if (dot < 0.719) {
                // cos(44°) ≈ 0.7193
                ok = false;
                break;
              }
            }
          }
        }

        if (ok) {
          // Verify actual measured flare angle & shift beat the validator threshold
          const testTip = { x: candX[tipIdx], z: candZ[tipIdx], offsetFromEdge: pts[tipIdx].offset + maxSwing };
          const testRef = { x: candX[refIdx], z: candZ[refIdx], hx: refHx, hz: refHz, offsetFromEdge: pts[refIdx].offset };
          const vx = testTip.x - testRef.x;
          const vz = testTip.z - testRef.z;
          const chord = Math.hypot(vx, vz);
          const outComp = vx * refHx + vz * refHz;
          const along = Math.sqrt(Math.max(0.01, chord * chord - outComp * outComp));
          const angDeg = (Math.atan2(outComp, along) * 180) / Math.PI;
          if (outComp < 0.52 || angDeg < 7.2) {
            continue;
          }

          for (let i = 0; i < n; i++) {
            if (!touched[i]) continue;
            const dFromTip = isStart ? arc[i] : totalArc - arc[i];
            const u = 1 - dFromTip / flareSpan;
            const swing = maxSwing * (0.34 * u + 0.66 * u * u);
            pts[i].x = candX[i];
            pts[i].z = candZ[i];
            pts[i].offset += swing;
          }
          return true;
        }
      }

      // Tip is pinched right next to a merging run or obstacle: trim 1 station back into open snow and retry,
      // but never pop across a collapsed hairpin/corner jump (> 4.5 m of trail distance)!
      if (trim < 3 && pts.length >= 6) {
        const distJump = isStart
          ? Math.abs(pts[1].dist - pts[0].dist)
          : Math.abs(pts[pts.length - 1].dist - pts[pts.length - 2].dist);
        if (distJump > 4.5) break;
        if (isStart) pts.shift();
        else pts.pop();
      } else {
        break;
      }
    }

    return false;
  };

  const startFlared = applyOneEnd(true);
  const endFlared = applyOneEnd(false);
  return { startFlared, endFlared };
}

/**
 * Measure the terminal outward flare of a built net span at its start or end.
 * Used by both planner diagnostics and the 128-resort validator.
 */
export function measureNetEndFlare(
  points: readonly { x: number; z: number; hx: number; hz: number; offsetFromEdge: number }[],
  isStart: boolean
): { outwardShiftM: number; flareAngleDeg: number; spanM: number } {
  const n = points.length;
  if (n < 2) return { outwardShiftM: 0, flareAngleDeg: 0, spanM: 0 };

  const tipIdx = isStart ? 0 : n - 1;
  const step = isStart ? 1 : -1;
  const tip = points[tipIdx];

  // Walk inward up to ~5.5 m (capped at the midpoint of short single-section nets so start & end wings
  // are each measured against the interior body rather than against each other!)
  const maxSteps = n <= 6 ? Math.max(1, Math.floor((n - 1) / 2)) : n - 1;
  let acc = 0;
  let refIdx = tipIdx + step;
  for (let s = 1; s <= maxSteps; s++) {
    const i = tipIdx + step * s;
    acc += Math.hypot(points[i].x - points[i - step].x, points[i].z - points[i - step].z);
    refIdx = i;
    if (acc >= 5.2) break;
  }

  const ref = points[refIdx];
  const vx = tip.x - ref.x;
  const vz = tip.z - ref.z;
  const chord = Math.hypot(vx, vz);
  if (chord < 0.5) return { outwardShiftM: 0, flareAngleDeg: 0, spanM: chord };

  // Outward component along interior normal AND offset difference
  const outwardNormalComp = vx * ref.hx + vz * ref.hz;
  const offsetDelta = tip.offsetFromEdge - ref.offsetFromEdge;
  const outwardShiftM = Math.max(outwardNormalComp, offsetDelta);
  const along = Math.sqrt(Math.max(0.01, chord * chord - outwardNormalComp * outwardNormalComp));
  const angleFromNormal = (Math.atan2(outwardNormalComp, along) * 180) / Math.PI;
  const angleFromOffset = (Math.atan2(offsetDelta, Math.max(1.0, acc)) * 180) / Math.PI;
  const flareAngleDeg = Math.max(angleFromNormal, angleFromOffset);

  return { outwardShiftM, flareAngleDeg, spanM: acc };
}

export interface NetKinkStats {
  maxInteriorAngleDeg: number;
  maxOverallAngleDeg: number;
  maxLateralShiftPer5m: number;
  kinksOver12: number;
  kinksOver15: number;
  backtracks: number;
  worstAngleX: number;
  worstAngleZ: number;
  worstLatX: number;
  worstLatZ: number;
}

export interface ANetSpacingStats {
  pointCount: number;
  minDistM: number;
  maxDistM: number;
  tooCloseCount: number;
  tooFarCount: number;
}

/**
 * Measure pole-bay turn angles and 5 m S-bend / lateral-shift rate on a built net span,
 * separating open-slope interior bays from flared terminal wings (within `flareMarginM` of span ends).
 *
 * Lateral shift per 5 m takes the minimum of:
 *  1) Cross-track shift of the ~5 m net chord relative to the symmetric ~26 m net baseline
 *     (0 m for straight lines and smooth constant-radius arcs; catches sudden S-bends and jogs)
 *  2) Cross-track shift of the ~5 m net chord relative to the local trail downhill tangent
 *     (0 m when smoothly following a real curving run; catches width-step S-bends and obstacle jogs)
 * Thus a 5 m span registers lateral shift only when it jogs sideways relative to BOTH the run
 * heading and its own smooth line.
 */
export function measureNetKinks(
  sections: readonly {
    startDist: number;
    endDist: number;
    points: readonly { x: number; z: number }[];
  }[],
  edges: PisteEdges,
  trailId: string,
  flareMarginM = 6.8
): NetKinkStats {
  const res: NetKinkStats = {
    maxInteriorAngleDeg: 0,
    maxOverallAngleDeg: 0,
    maxLateralShiftPer5m: 0,
    kinksOver12: 0,
    kinksOver15: 0,
    backtracks: 0,
    worstAngleX: 0,
    worstAngleZ: 0,
    worstLatX: 0,
    worstLatZ: 0,
  };
  const totalSecs = sections.length;
  if (totalSecs === 0) return res;

  const samples = edges.samples(trailId);
  const minLatAgainstLocalTrail = (
    mx: number,
    mz: number,
    vx: number,
    vz: number,
    vLen: number
  ): number => {
    if (samples.length === 0) return Infinity;
    const ux = vx / vLen;
    const uz = vz / vLen;
    let bestIdx = -1;
    let bestD2 = Infinity;
    for (let k = 0; k < samples.length; k++) {
      // Only match samples traveling in the same forward hemisphere (avoid opposite arm of a switchback)
      if (ux * samples[k].tx + uz * samples[k].tz < 0.15) continue;
      const dx = samples[k].x - mx;
      const dz = samples[k].z - mz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = k;
      }
    }
    if (bestIdx < 0) return Infinity;
    // Compare against the immediate neighborhood [bestIdx-1 .. bestIdx+1] to avoid 8 m PisteEdges step discretization
    let bestLat = Infinity;
    for (let k = Math.max(0, bestIdx - 1); k <= Math.min(samples.length - 1, bestIdx + 1); k++) {
      const s = samples[k];
      const lat = Math.abs(vx * -s.tz + vz * s.tx) * (5.0 / vLen);
      if (lat < bestLat) bestLat = lat;
    }
    return bestLat;
  };

  const spanStartArc = sections[0].startDist;
  const spanEndArc = sections[totalSecs - 1].endDist;

  // 1. Per-section pole-bay turn angles
  for (let si = 0; si < totalSecs; si++) {
    const sec = sections[si];
    const pts = sec.points;
    const n = pts.length;
    if (n < 3) continue;

    const arc = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      arc[i] = arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    const secTot = arc[n - 1];

    for (let i = 1; i < n - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const v1x = b.x - a.x;
      const v1z = b.z - a.z;
      const l1 = Math.hypot(v1x, v1z);
      const v2x = c.x - b.x;
      const v2z = c.z - b.z;
      const l2 = Math.hypot(v2x, v2z);
      if (l1 < 1e-5 || l2 < 1e-5) continue;
      const dot = clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1);
      const ang = (Math.acos(dot) * 180) / Math.PI;
      if (ang > res.maxOverallAngleDeg) res.maxOverallAngleDeg = ang;

      const dFromStart = si === 0 ? arc[i] : sec.startDist - spanStartArc + arc[i];
      const dFromEnd = si === totalSecs - 1 ? secTot - arc[i] : spanEndArc - sec.startDist - arc[i];
      if (dFromStart < flareMarginM || dFromEnd < flareMarginM) continue;

      if (ang > res.maxInteriorAngleDeg) {
        res.maxInteriorAngleDeg = ang;
        res.worstAngleX = b.x;
        res.worstAngleZ = b.z;
      }
      if (ang > 12.5) res.kinksOver12++;
      if (ang > 15.0) res.kinksOver15++;
      if (ang > 45.0) res.backtracks++;
    }
  }

  // 2. Deduplicated continuous span polyline for 5 m lateral-shift check
  const spine: { x: number; z: number }[] = [];
  for (let si = 0; si < totalSecs; si++) {
    const sec = sections[si];
    const pts = sec.points;
    const prevEndArc = si > 0 ? sections[si - 1].endDist : -Infinity;
    for (let k = 0; k < pts.length; k++) {
      const fracSec = pts.length > 1 ? k / (pts.length - 1) : 0;
      const secArc = sec.startDist + fracSec * (sec.endDist - sec.startDist);
      if (si > 0 && secArc <= prevEndArc + 0.15) continue;
      spine.push({ x: pts[k].x, z: pts[k].z });
    }
  }
  const sn = spine.length;
  if (sn >= 5) {
    const sArc = new Float64Array(sn);
    for (let i = 1; i < sn; i++) {
      sArc[i] = sArc[i - 1] + Math.hypot(spine[i].x - spine[i - 1].x, spine[i].z - spine[i - 1].z);
    }
    const totArc = sArc[sn - 1];
    for (let i = 0; i < sn; i++) {
      if (sArc[i] < flareMarginM) continue;
      let j = i + 2;
      while (j < sn && sArc[j] - sArc[i] < 4.5) j++;
      if (j >= sn || totArc - sArc[j] < flareMarginM) break;

      const midArc = (sArc[i] + sArc[j]) * 0.5;
      const backTarget = Math.max(flareMarginM, midArc - 13.0);
      const fwdTarget = Math.min(totArc - flareMarginM, midArc + 13.0);
      const halfWin = Math.min(midArc - backTarget, fwdTarget - midArc);
      if (halfWin < 6.0) continue;

      let iBack = i;
      while (iBack > 0 && midArc - sArc[iBack] < halfWin) iBack--;
      let iFwd = j;
      while (iFwd < sn - 1 && sArc[iFwd] - midArc < halfWin) iFwd++;

      const bx = spine[iFwd].x - spine[iBack].x;
      const bz = spine[iFwd].z - spine[iBack].z;
      const bLen = Math.hypot(bx, bz);
      if (bLen < 4.0) continue;
      const tx = bx / bLen;
      const tz = bz / bLen;

      const vx = spine[j].x - spine[i].x;
      const vz = spine[j].z - spine[i].z;
      const vLen = Math.hypot(vx, vz);
      if (vLen < 3.0) continue;

      const latVsOwn = Math.abs(vx * -tz + vz * tx) * (5.0 / vLen);
      const midX = (spine[i].x + spine[j].x) * 0.5;
      const midZ = (spine[i].z + spine[j].z) * 0.5;
      const latVsTrail = minLatAgainstLocalTrail(midX, midZ, vx, vz, vLen);
      const latPer5m = Math.min(latVsOwn, latVsTrail);

      if (latPer5m > res.maxLateralShiftPer5m) {
        res.maxLateralShiftPer5m = latPer5m;
        res.worstLatX = spine[i].x;
        res.worstLatZ = spine[i].z;
      }
    }
  }

  return res;
}

/**
 * Measure shortest 2D separation from every A-net vertex in `secondRow` to the B-net segments in `sections`.
 */
export function measureANetSpacing(
  bSections: readonly { points: readonly { x: number; z: number }[] }[],
  aSections: readonly { points: readonly { x: number; z: number }[] }[],
  minAllowedM = 1.45,
  maxAllowedM = 2.65
): ANetSpacingStats {
  let pointCount = 0;
  let minDistM = Infinity;
  let maxDistM = 0;
  let tooCloseCount = 0;
  let tooFarCount = 0;

  for (const aSec of aSections) {
    for (const ap of aSec.points) {
      pointCount++;
      let bestD2 = Infinity;
      for (const bSec of bSections) {
        const bPts = bSec.points;
        for (let k = 1; k < bPts.length; k++) {
          const p = bPts[k - 1];
          const q = bPts[k];
          const dx = q.x - p.x;
          const dz = q.z - p.z;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 1e-6 ? clamp(((ap.x - p.x) * dx + (ap.z - p.z) * dz) / l2, 0, 1) : 0;
          const d2 = (ap.x - (p.x + dx * t)) ** 2 + (ap.z - (p.z + dz * t)) ** 2;
          if (d2 < bestD2) bestD2 = d2;
        }
      }
      const d = bestD2 < Infinity ? Math.sqrt(bestD2) : 0;
      if (d < minDistM) minDistM = d;
      if (d > maxDistM) maxDistM = d;
      if (d < minAllowedM) tooCloseCount++;
      if (d > maxAllowedM) tooFarCount++;
    }
  }

  return {
    pointCount,
    minDistM: pointCount > 0 ? minDistM : 0,
    maxDistM: pointCount > 0 ? maxDistM : 0,
    tooCloseCount,
    tooFarCount,
  };
}
