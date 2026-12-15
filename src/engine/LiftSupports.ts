import type * as THREE from 'three';
import { Footprint } from './Footprint';
import type { LiftData } from '../types';
import type { TerrainField } from './TerrainField';

/**
 * Infill sparse spans along the surveyed centreline. Only the source XY plan
 * is authoritative. Towers sit on the graded DEM used for riding and collision.
 * Measure both lanes, since a cambered slope can intersect only one of them.
 */
export function fitSupports(lift: LiftData, terrain: TerrainField, halfWidth: number, cableHeight: number) {
  type Point = LiftData['pylons'][number];
  const points: Point[] = [];
  const at = (x: number, z: number): Point => [x, terrain.getBaseHeight(x, z), z];
  const visit = (a: Point, b: Point) => {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    let subdivide = length > 160;
    if (!subdivide && length > 55) {
      const rx = -dz * halfWidth / length, rz = dx * halfWidth / length;
      const sag = length * .018;
      for (let i = 1; i < 16; i++) {
        const t = i / 16;
        const x = a[0] + dx*t, z = a[2] + dz*t;
        const surface = Math.max(terrain.getBaseHeight(x + rx,z + rz), terrain.getBaseHeight(x - rx,z - rz));
        const wire = a[1] + (b[1] - a[1])*t + cableHeight - sag*4*t*(1-t);
        if (wire - surface < 9.5) {
          subdivide = true;
          break;
        }
      }
    }
    if (subdivide) {
      const mid = at(a[0] + dx*.5, a[2] + dz*.5);
      visit(a, mid);
      visit(mid, b);
    } else {
      points.push(b);
    }
  };
  for (const [x,,z] of lift.pylons) {
    const p = at(x,z);
    if (!points.length) points.push(p);
    else visit(points[points.length-1], p);
  }
  return points;
}


/** Shared transfer nodes can denote the ends of two different lifts. Place
 * their physical station envelopes along the first/last surveyed segments.
 * The map and source pylons remain unchanged. */
export function spaceStations(lifts: LiftData[]): LiftData[] {
  const models = lifts.map(lift => ({...lift, pylons:lift.pylons.slice()}));
  const ends = models.flatMap(lift => {
    if (lift.type === 'magic_carpet' || lift.pylons.length < 2) return [];
    return [0,lift.pylons.length-1].map(i => {
      const p = lift.pylons[i], q = lift.pylons[i ? i-1 : 1];
      const yaw = Math.atan2(q[0]-p[0], q[2]-p[2]);
      const scale = lift.type === 'gondola' ? 1 : .82;
      const shape = (shift: number) => new Footprint(lift.id,
        p[0]+shift*Math.sin(yaw), p[2]+shift*Math.cos(yaw), yaw, 6.73*scale, 10.5*scale, Infinity);
      return { lift, i, shape, shift:0, max:Math.min(36,Math.hypot(q[0]-p[0],q[2]-p[2])*.46) };
    });
  });
  for (let i=1;i<ends.length;i++) for (let j=0;j<i;j++) {
    const a=ends[i], b=ends[j];
    if (a.lift===b.lift || !a.shape(a.shift).overlaps(b.shape(b.shift),.45)) continue;
    // Minimise the largest setback. Avoid adding a bend to either cable.
    search: for (let step=1; step<=Math.max(a.max,b.max); step++) {
      for (let delta=0;delta<=step;delta++) for (const sign of [-1,1]) {
        const u=step-(sign<0 ? delta : 0), v=step-(sign>0 ? delta : 0);
        if (u<a.shift || u>a.max || v<b.shift || v>b.max) continue;
        const left=a.shape(u), right=b.shape(v);
        if (left.overlaps(right,.45)) continue;
        if (ends.some(e=>e!==a && e!==b &&
          (left.overlaps(e.shape(e.shift),.45) || right.overlaps(e.shape(e.shift),.45)))) continue;
        a.shift=u;
        b.shift=v;
        break search;
      }
    }
  }
  for (const e of ends) if (e.shift) {
    const box=e.shape(e.shift);
    e.lift.pylons[e.i]=[box.x,e.lift.pylons[e.i][1],box.z];
  }
  return models;
}

/** After the last grip, travel around the bullwheel towards the other lane.
 * The chord endpoints belong to adjacent curves and have equal elevation. */
export function stationTurn(from: THREE.Vector3, to: THREE.Vector3, approach: THREE.Vector3,
  phase: number, position: THREE.Vector3, tangent: THREE.Vector3) {
  const x = (from.x-to.x)*.5, z = (from.z-to.z)*.5;
  const sign = (approach.x-from.x)*z-(approach.z-from.z)*x >= 0 ? 1 : -1;
  const c = Math.cos(phase*Math.PI), s = Math.sin(phase*Math.PI)*sign;
  const dx = c*x-s*z, dz = c*z+s*x;
  position.set(from.x-x+dx, from.y+(to.y-from.y)*phase, from.z-z+dz);
  tangent.set(-dz*sign,0,dx*sign).normalize();
}
