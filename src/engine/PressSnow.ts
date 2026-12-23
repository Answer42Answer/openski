import * as THREE from 'three';
import type { CarveTracks } from './CarveTracks';
import type { TerrainField } from './TerrainField';
import { packSlopeXZ } from './SprayLighting';
import { SPRAY_KIND_CHIP, SPRAY_KIND_GRAIN } from './SprayVolume';

type Emit = (
  p: THREE.Vector3,
  v: THREE.Vector3,
  sizeAndKind: number,
  life: number,
  age: number,
  slopePack: number
) => void;

/**
 * Low, broad flatland butter/press scuff at the supporting nose or tail contact patch.
 * Stamps a wide channel into `CarveTracks` and ejects low 2–10 cm snow grains & chips
 * into the shared `SprayVolume` ring buffer with zero per-frame allocations.
 */
export class PressSnow {
  private readonly last = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private connected = false;
  private rng = 0x6a09e667;

  constructor(private readonly emit: Emit) {}

  private nextRand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  public end(tracks: CarveTracks): void {
    if (this.connected) tracks.break();
    this.connected = false;
  }

  public stamp(
    terrain: TerrainField,
    tracks: CarveTracks,
    patch: THREE.Vector3 & {pressure?:number; slip?:number},
    count: number,
    dt: number
  ): void {
    if (!this.connected || this.last.distanceToSquared(patch) > 4) {
      tracks.break();
      this.last.copy(patch);
      this.connected = true;
    }
    const dx = patch.x - this.last.x;
    const dz = patch.z - this.last.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.0001) {
      // 'snowboard' stamps a single wide butter scuff channel even in a one-ski press
      tracks.stamp(patch, Math.atan2(-dx, -dz), 'snowboard', .42+.58*(patch.pressure??.59),
        0,0,0,0,patch.slip);
      const n = terrain.getNormal(patch.x, patch.z, this.normal, 0.28);
      const ny = Math.max(0.32, n.y);
      const slopePack = packSlopeXZ(-n.x / ny, -n.z / ny);

      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        const r0 = this.nextRand();
        const r1 = this.nextRand();
        const r2 = this.nextRand();
        const out = ((r0 - 0.5) * 2.6) / distance;
        const v = this.vel.set(-dz * out, 0.44 + 0.88 * r1, dx * out);
        const p = this.pos.lerpVectors(patch, this.last, f);
        p.y += 0.018;

        const isGrain = r2 < 0.55;
        const kind = isGrain ? SPRAY_KIND_GRAIN : SPRAY_KIND_CHIP;
        const radius = isGrain ? 0.016 + 0.022 * r0 : 0.012 + 0.014 * r0;
        const life = 0.20 + 0.16 * r1;
        this.emit(p, v, kind * 16 + radius, life, dt * f, slopePack);
      }
    }
    this.last.copy(patch);
  }
}
