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
    if (isNearPark?.(x, z, 0.0)) return false;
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
    const inParkNow = Boolean(isNearPark?.(cx, cz, 0.0));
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
 * Remove sharp 2D Z-loop / backtracking cusps produced on tight inside corners when the nominal
 * edge folds back on itself, skipping folded vertices whenever the direct shortcut stays strictly clear.
 */
export function removePolylineBacktracks(
  pts: PolyPoint2D[],
  edges: PisteEdges,
  boxes: readonly Footprint[],
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean
): void {
  if (pts.length < 4) return;
  for (let pass = 0; pass < 4; pass++) {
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
        l1 < 0.35 ||
        l2 < 0.35 ||
        (l1 > 1e-4 && l2 > 1e-4 && (v1x * v2x + v1z * v2z) / (l1 * l2) < -0.15);
      if (isFold && pts.length > 3) {
        const ch = Math.hypot(c.x - a.x, c.z - a.z);
        if (
          ch <= 14.0 &&
          segmentClearOfRun(edges, a.x, a.z, c.x, c.z, 0.22) &&
          !crossesAnyTrail(a.x, a.z, c.x, c.z) &&
          !pointInAnyBox(boxes, (a.x + c.x) * 0.5, (a.z + c.z) * 0.5, 0.52)
        ) {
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
        !isNearPark?.(nx, nz, 0.0)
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
  preserveEnds = true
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
      if (edges.clearance(sx, sz) >= minClr && !pointInAnyBox(boxes, sx, sz, 0.58)) {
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
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean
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
    const inflRadius = Math.max(4.8, reqR * 3.4);

    for (const dirSign of tryOrder) {
      // Required radial shift at closest point to clear reqR on chosen side
      const neededCenter = dirSign < 0 ? Math.max(0, reqR - lat) + 0.14 : Math.max(0, reqR + lat) + 0.14;
      if (neededCenter <= 0.02) break;
      if (neededCenter > 3.2) continue;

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
        if (edges.clearance(nx, nz) < minRunClr || edges.clearance(px, pz) < minRunClr || pointInAnyBox(boxes, nx, nz, 0.52)) {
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
        break;
      }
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
  crossesAnyTrail: (ax: number, az: number, bx: number, bz: number) => boolean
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

      for (const maxSwing of [1.80, 1.48, 1.18, 0.92, 0.72]) {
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
            obstacles.pointHitsObstacle(nx, nz, 0.36) !== null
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
              crossesAnyTrail(candX[i - 1], candZ[i - 1], candX[i], candZ[i]) ||
              obstacles.segmentHitsObstacle(candX[i - 1], candZ[i - 1], candX[i], candZ[i], 0.32) !== null
            ) {
              ok = false;
              break;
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
