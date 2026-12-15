import type * as THREE from 'three';

/** Oriented, vertical collision prism. Axes match Three.js rotation.y. */
export class Footprint {
  readonly c: number;
  readonly s: number;
  readonly extentX: number;
  readonly extentZ: number;

  constructor(
    readonly owner: string,
    readonly x: number, readonly z: number, yaw: number,
    readonly w: number, readonly d: number, readonly top: number
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.extentX = Math.abs(this.c)*w + Math.abs(this.s)*d;
    this.extentZ = Math.abs(this.s)*w + Math.abs(this.c)*d;
  }

  /** Separating axes of the two horizontal rectangles, with a service gap in metres. */
  overlaps(b: Footprint, gap = 0) {
    const x = b.x-this.x, z = b.z-this.z;
    const cos = Math.abs(this.c*b.c + this.s*b.s);
    const sin = Math.abs(this.c*b.s - this.s*b.c);
    return Math.abs(x*this.c - z*this.s) < this.w + b.w*cos + b.d*sin + gap &&
      Math.abs(x*this.s + z*this.c) < this.d + b.d*cos + b.w*sin + gap &&
      Math.abs(x*b.c - z*b.s) < b.w + this.w*cos + this.d*sin + gap &&
      Math.abs(x*b.s + z*b.c) < b.d + this.d*cos + this.w*sin + gap;
  }

  contains(x: number, z: number, margin: number) {
    const dx = x-this.x, dz = z-this.z;
    return Math.abs(dx*this.c - dz*this.s) < this.w+margin &&
      Math.abs(dx*this.s + dz*this.c) < this.d+margin;
  }

  /** Slab intersection for the segment between a rider and a chase camera. */
  cameraFraction(a: THREE.Vector3, b: THREE.Vector3, pad: number) {
    const ax = a.x-this.x, az = a.z-this.z;
    const u = ax*this.c - az*this.s, v = ax*this.s + az*this.c;
    const dx = b.x-a.x, dz = b.z-a.z;
    const du = dx*this.c - dz*this.s, dv = dx*this.s + dz*this.c;
    const w = this.w+pad, d = this.d+pad;
    if ((Math.abs(du)<1e-8 && Math.abs(u)>w) || (Math.abs(dv)<1e-8 && Math.abs(v)>d)) return 1;
    const s = Math.abs(du)<1e-8 ? 0 : ((du>0 ? -w : w)-u)/du;
    const t = Math.abs(dv)<1e-8 ? 0 : ((dv>0 ? -d : d)-v)/dv;
    const exitU = Math.abs(du)<1e-8 ? 1 : ((du>0 ? w : -w)-u)/du;
    const exitV = Math.abs(dv)<1e-8 ? 1 : ((dv>0 ? d : -d)-v)/dv;
    const entryY = a.y > this.top+pad ? (b.y >= a.y ? 1 : (this.top+pad-a.y)/(b.y-a.y)) : 0;
    const enter = Math.max(0,s,t,entryY);
    if (enter > Math.min(1,exitU,exitV) || a.y+(b.y-a.y)*enter > this.top+pad+.001) return 1;
    return enter;
  }

  /** Project out of the nearest face, retaining tangential motion along the wall. */
  push(pos: THREE.Vector3, vel: THREE.Vector3, margin: number) {
    if (pos.y > this.top+.08) return 0;
    const x = pos.x-this.x, z = pos.z-this.z;
    const u = x*this.c - z*this.s, v = x*this.s + z*this.c;
    const pu = this.w+margin-Math.abs(u), pv = this.d+margin-Math.abs(v);
    if (pu <= 0 || pv <= 0) return 0;
    const face = pu < pv;
    const sign = (face ? u : v) < 0 ? -1 : 1;
    const nx = sign * (face ? this.c : this.s);
    const nz = sign * (face ? -this.s : this.c);
    const depth = Math.min(pu,pv)+.015;
    pos.x += nx*depth;
    pos.z += nz*depth;
    const impact = Math.max(0,-vel.x*nx-vel.z*nz);
    vel.x += nx*impact*1.12;
    vel.z += nz*impact*1.12;
    return impact;
  }
}
