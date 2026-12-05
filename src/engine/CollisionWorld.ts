import * as THREE from 'three';

export interface CircleObstacle {
  x: number;
  z: number;
  r: number;
  kind: 'tree' | 'pylon' | 'cannon';
}

export interface FenceSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

/**
 * Spatial Hash Grid Collision World (zero-clipping solver!)
 * Prevents the skier/snowboarder from ghosting through pine trees, lift pylons,
 * snow cannons, or alpine B-net safety guardrails.
 */
export class CollisionWorld {
  private cellSize = 24;
  private obstacleCells = new Map<string, CircleObstacle[]>();
  private fenceCells = new Map<string, FenceSegment[]>();

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public clear(): void {
    this.obstacleCells.clear();
    this.fenceCells.clear();
  }

  /** Fast clearance test used by SkiPhysics.spawnOnTrail() so NO trail ever spawns inside a building, terminal, or pylon! */
  public isBlocked(x: number, z: number, extraRadius = 2.5): boolean {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.obstacleCells.get(this.key(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const ob = list[i];
          const minD = ob.r + extraRadius;
          const ox = x - ob.x;
          const oz = z - ob.z;
          if (ox * ox + oz * oz < minD * minD) return true;
        }
      }
    }
    return false;
  }

  public addCircle(x: number, z: number, r: number, kind: CircleObstacle['kind']): void {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const k = this.key(cx, cz);
    let list = this.obstacleCells.get(k);
    if (!list) {
      list = [];
      this.obstacleCells.set(k, list);
    }
    list.push({ x, z, r, kind });
  }

  public addFenceSegment(ax: number, az: number, bx: number, bz: number): void {
    const minX = Math.floor(Math.min(ax, bx) / this.cellSize);
    const maxX = Math.floor(Math.max(ax, bx) / this.cellSize);
    const minZ = Math.floor(Math.min(az, bz) / this.cellSize);
    const maxZ = Math.floor(Math.max(az, bz) / this.cellSize);
    const seg: FenceSegment = { ax, az, bx, bz };
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const k = this.key(cx, cz);
        let list = this.fenceCells.get(k);
        if (!list) {
          list = [];
          this.fenceCells.set(k, list);
        }
        list.push(seg);
      }
    }
  }

  /**
   * Resolve horizontal circle & fence collisions.
   * Returns { hitSolid, hitFence, impactSpeed } so SkiPhysics can deflect cleanly or trigger wipeout!
   */
  public resolve(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    playerRadius = 0.55,
    airborneHeightAboveGround = 0
  ): { hitSolid: boolean; hitFence: boolean; impactSpeed: number } {
    const cx = Math.floor(pos.x / this.cellSize);
    const cz = Math.floor(pos.z / this.cellSize);
    let hitSolid = false;
    let hitFence = false;
    let impactSpeed = 0;

    // 1. Solid Trees / Lift Pylons / Snow Cannons
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.obstacleCells.get(this.key(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const ob = list[i];
          if (ob.kind === 'cannon' && airborneHeightAboveGround > 3.6) continue;
          const ox = pos.x - ob.x;
          const oz = pos.z - ob.z;
          const minD = ob.r + playerRadius;
          const d2 = ox * ox + oz * oz;
          if (d2 < minD * minD && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const nx = ox / d;
            const nz = oz / d;
            // Push cleanly outside obstacle
            pos.x = ob.x + nx * (minD + 0.04);
            pos.z = ob.z + nz * (minD + 0.04);

            const vn = vel.x * nx + vel.z * nz;
            if (vn < 0) {
              impactSpeed = Math.max(impactSpeed, -vn);
              // Elastic grazing deflection along obstacle tangent
              vel.x -= nx * vn * 1.35;
              vel.z -= nz * vn * 1.35;
              vel.x *= 0.72;
              vel.z *= 0.72;
              hitSolid = true;
            }
          }
        }
      }
    }

    // 2. Soft Elastic Alpine B-Net Guardrails (skip if soaring high over a fence!)
    if (airborneHeightAboveGround < 1.9) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = this.fenceCells.get(this.key(cx + dx, cz + dz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const seg = list[i];
            const abx = seg.bx - seg.ax;
            const abz = seg.bz - seg.az;
            const abLen2 = abx * abx + abz * abz;
            if (abLen2 < 1e-4) continue;
            const t = THREE.MathUtils.clamp(((pos.x - seg.ax) * abx + (pos.z - seg.az) * abz) / abLen2, 0, 1);
            const closeX = seg.ax + abx * t;
            const closeZ = seg.az + abz * t;
            const ox = pos.x - closeX;
            const oz = pos.z - closeZ;
            const minD = playerRadius + 0.35;
            const d2 = ox * ox + oz * oz;
            if (d2 < minD * minD && d2 > 1e-6) {
              const d = Math.sqrt(d2);
              const nx = ox / d;
              const nz = oz / d;
              pos.x = closeX + nx * (minD + 0.05);
              pos.z = closeZ + nz * (minD + 0.05);

              const vn = vel.x * nx + vel.z * nz;
              if (vn < 0) {
                // B-net catches and guides rider smoothly back onto the piste!
                vel.x -= nx * vn * 1.45;
                vel.z -= nz * vn * 1.45;
                vel.x *= 0.85;
                vel.z *= 0.85;
                hitFence = true;
              }
            }
          }
        }
      }
    }

    return { hitSolid, hitFence, impactSpeed };
  }
}
