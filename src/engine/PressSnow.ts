import * as THREE from 'three';
import type { CarveTracks } from './CarveTracks';
import type { TerrainField } from './TerrainField';

type Emit = (p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, age: number, slope: number) => void;

/** One broad, flat scuff at the supporting foot. Use the existing track
 * material, terrain imprint and particle ring, including the mobile budget. */
export class PressSnow {
  private readonly last = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private connected = false;

  constructor(private readonly emit: Emit) {}

  end(tracks: CarveTracks) {
    if (this.connected) tracks.break();
    this.connected = false;
  }

  stamp(terrain: TerrainField, tracks: CarveTracks, patch: THREE.Vector3, count: number, dt: number) {
    if (!this.connected || this.last.distanceToSquared(patch)>4) {
      tracks.break();
      this.last.copy(patch);
      this.connected = true;
    }
    const dx = patch.x-this.last.x, dz = patch.z-this.last.z;
    const distance = Math.hypot(dx,dz);
    if (distance > .0001) {
      // 'snowboard' gives us a single wide channel even in a one-ski scissor.
      tracks.stamp(patch,Math.atan2(-dx,-dz),'snowboard',.76);
      const n = terrain.getNormal(patch.x,patch.z,this.normal,.28);
      for (let i=0;i<count;i++) {
        const f = (i+.5)/count;
        const out = (Math.random()-.5)*2.5/distance;
        const v = this.vel.set(-dz*out, .48+.87*Math.random(), dx*out);
        const p = this.pos.lerpVectors(patch,this.last,f);
        p.y += .016;
        const slope = -(n.x*v.x+n.z*v.z)/Math.max(.3,n.y);
        this.emit(p,v,.009+.034*Math.random(),.16+.12*Math.random(),dt*f,slope);
      }
    }
    this.last.copy(patch);
  }
}
