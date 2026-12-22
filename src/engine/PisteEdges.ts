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

/**
 * Single source of truth for where a groomed run ends.
 * Fences, markers, lamps, forest clearing, grooming and snow shading must all ask this class
 * instead of deriving their own `trail.width * k` offset.
 *
 * CONTRACT STUB: constant width. The layout work package replaces the body of `build` with
 * evidence-based, varying edges. The public signatures below are frozen.
 */
export class PisteEdges {
  static readonly STEP = 8;
  private readonly runs = new Map<string, PisteSample[]>();
  private readonly cells = new Map<string, PisteSample[]>();
  private static readonly CELL = 64;

  constructor(trails: TrailData[]) {
    for (const trail of trails) {
      const run = this.build(trail);
      this.runs.set(trail.id, run);
      for (const s of run) {
        const key = `${Math.floor(s.x / PisteEdges.CELL)},${Math.floor(s.z / PisteEdges.CELL)}`;
        const cell = this.cells.get(key);
        if (cell) cell.push(s); else this.cells.set(key, [s]);
      }
    }
  }

  private build(trail: TrailData): PisteSample[] {
    const out: PisteSample[] = [];
    let dist = 0;
    for (let i = 0; i < trail.points.length - 1; i++) {
      const a = trail.points[i], b = trail.points[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const n = Math.max(1, Math.round(len / PisteEdges.STEP));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push({ trail, dist: dist + len * t, x: a[0] + dx * t, z: a[2] + dz * t,
          tx: dx / len, tz: dz / len, left: trail.width / 2, right: trail.width / 2 });
      }
      dist += len;
    }
    return out;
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
