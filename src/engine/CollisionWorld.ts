import * as THREE from 'three';
import { Footprint } from './Footprint';

export interface CircleObstacle {
  x: number;
  z: number;
  r: number;
  kind: 'tree' | 'pylon' | 'cannon' | 'rock';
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
  private readonly cellSize = 24;
  private readonly buildingCells = new Map<number, Footprint[]>();
  public readonly structures: Footprint[] = [];
  private readonly delta = new THREE.Vector3();

  public addBox(owner: string, x: number, z: number, yaw: number, halfWidth: number,
    halfDepth: number, top: number, offsetZ = 0, offsetX = 0) {
    const box = new Footprint(owner, x+Math.sin(yaw)*offsetZ+Math.cos(yaw)*offsetX,
      z+Math.cos(yaw)*offsetZ-Math.sin(yaw)*offsetX, yaw, halfWidth, halfDepth, top);
    if (!owner.startsWith('city-')) this.structures.push(box);
    // Padding covers spawn clearance and any push within one integration step.
    const w = box.extentX+5, d = box.extentZ+5;
    for (let i=Math.floor((box.x-w)/this.cellSize); i<=Math.floor((box.x+w)/this.cellSize); i++) {
      for (let j=Math.floor((box.z-d)/this.cellSize); j<=Math.floor((box.z+d)/this.cellSize); j++) {
        const key = this.key(i,j);
        const list = this.buildingCells.get(key);
        if (list) list.push(box);
        else this.buildingCells.set(key,[box]);
      }
    }
  }

  public addLodge(root: THREE.Group, width: number, depth: number) {
    const {x,y,z}=root.position;
    const yaw=root.rotation.y;
    const name='lodge-'+this.structures.length;
    const balcony = width > 12 ? 2.25 : .48;
    this.addBox(name,x,z,yaw,width*.5+.27,depth*.5+balcony,y+(width>12 ? 13.2 : 8.8));
    // The centre gable, landing and stairs project well beyond the side bays.
    const end = depth*.5+10;
    this.addBox(name,x,z,yaw,Math.min(5.2,width*.2)+.42,2.1,y+14.7,depth*.5+1.95);
    this.addBox(name,x,z,yaw,Math.min(5.2,width*.2)+.42,3.2,y+1.7,end-3.2);
  }

  private nearBuildings(x: number,z: number) {
    return this.buildingCells.get(this.key(Math.floor(x/this.cellSize),Math.floor(z/this.cellSize)));
  }

  public inBuilding(x: number,z: number,margin=.8) {
    const cells = this.nearBuildings(x,z);
    if (cells) for (const box of cells) if (box.contains(x,z,margin)) return true;
    return false;
  }

  public clipCamera(anchor: THREE.Vector3, camera: THREE.Vector3) {
    // Chase, orbit and filmer cameras may cross a cell boundary even if the rider does not.
    this.delta.subVectors(camera,anchor);
    const n = Math.max(1,Math.ceil(this.delta.length()/4));
    let limit = 1;
    for (let i=0;i<=n;i++) {
      const list = this.nearBuildings(anchor.x+this.delta.x*i/n,anchor.z+this.delta.z*i/n);
      if (list) for (const box of list) limit=Math.min(limit,box.cameraFraction(anchor,camera,.32));
    }
    if (limit<1) camera.copy(anchor).addScaledVector(this.delta,limit);
  }

  /** Find the nearest unobstructed drop, including at the centre of a large building. */
  public freePoint(x: number, z: number, bound: number, radius=1.3) {
    x=THREE.MathUtils.clamp(x,-bound,bound);
    z=THREE.MathUtils.clamp(z,-bound,bound);
    if (!this.isBlocked(x,z,radius)) return {x,z};
    for (let r=1; r<=120; r+=1.5) {
      for (let i=0;i<32;i++) {
        const px=x+r*Math.cos(i*Math.PI/16), pz=z+r*Math.sin(i*Math.PI/16);
        if (Math.max(Math.abs(px),Math.abs(pz))<=bound && !this.isBlocked(px,pz,radius)) return {x:px,z:pz};
      }
    }
    return {x,z};
  }

  /** Sweep long steps in short increments. On contact remove the blocked part
   * of the remaining displacement so a fast frame cannot tunnel through a net. */
  public move(pos: THREE.Vector3, vel: THREE.Vector3, dt: number, radius: number, air: number) {
    const count=Math.max(1,Math.ceil(Math.hypot(vel.x,vel.z)*dt/.46));
    const step=dt/count;
    let hitSolid=false, hitFence=false, impactSpeed=0;
    for (let i=0;i<count;i++) {
      pos.addScaledVector(vel,step);
      const hit=this.resolve(pos,vel,radius,air);
      hitSolid ||= hit.hitSolid;
      hitFence ||= hit.hitFence;
      impactSpeed=Math.max(impactSpeed,hit.impactSpeed);
    }
    return {hitSolid,hitFence,impactSpeed};
  }

  private obstacleCells = new Map<number, CircleObstacle[]>();
  public readonly fenceSegments:FenceSegment[]=[];
  private fenceCells = new Map<number, FenceSegment[]>();

  private key(cx: number, cz: number): number {
    return cx*65536+cz;
  }

  public clear(): void {
    this.obstacleCells.clear();
    this.fenceCells.clear();
    this.fenceSegments.length=0;
    this.buildingCells.clear();
    this.structures.length=0;
  }

  /** Fast clearance test used by SkiPhysics.spawnOnTrail() so NO trail ever spawns inside a building, terminal, or pylon! */
  public isBlocked(x: number, z: number, extraRadius = 2.5): boolean {
    if (this.inBuilding(x,z,extraRadius)) return true;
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

  public nearFence(x:number,z:number,radius:number){
    const s=this.cellSize;
    for(let i=Math.floor((x-radius)/s);i<=Math.floor((x+radius)/s);i++){
      for(let j=Math.floor((z-radius)/s);j<=Math.floor((z+radius)/s);j++){
        const runs=this.fenceCells.get(this.key(i,j));
        if(!runs)continue;
        for(const seg of runs){
          const dx=seg.bx-seg.ax,dz=seg.bz-seg.az;
          const u=x-seg.ax,v=z-seg.az;
          const t=THREE.MathUtils.clamp((u*dx+v*dz)/Math.max(.0001,dx*dx+dz*dz),0,1);
          if((u-t*dx)**2+(v-t*dz)**2<radius*radius)return true;
        }
      }
    }
    return false;
  }

  public addFenceSegment(ax: number, az: number, bx: number, bz: number): void {
    const minX = Math.floor(Math.min(ax, bx) / this.cellSize);
    const maxX = Math.floor(Math.max(ax, bx) / this.cellSize);
    const minZ = Math.floor(Math.min(az, bz) / this.cellSize);
    const maxZ = Math.floor(Math.max(az, bz) / this.cellSize);
    const seg: FenceSegment = { ax, az, bx, bz };
    this.fenceSegments.push(seg);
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
          if ((ob.kind === 'cannon' || ob.kind === 'rock') && airborneHeightAboveGround > 3.6) continue;
          const ox = pos.x - ob.x;
          const oz = pos.z - ob.z;
          const minD = ob.r + playerRadius;
          const d2 = ox * ox + oz * oz;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2);
            const nx = d>1e-6 ? ox / d : 1;
            const nz = d>1e-6 ? oz / d : 0;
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
            if (d2 < minD * minD) {
              const d = Math.sqrt(d2);
              const direction = (vel.x*abz-vel.z*abx)>0 ? -1 : 1;
              const nx = d>1e-6 ? ox/d : direction*abz/Math.sqrt(abLen2);
              const nz = d>1e-6 ? oz/d : -direction*abx/Math.sqrt(abLen2);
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

    const buildings = this.nearBuildings(pos.x,pos.z);
    if (buildings) for (const box of buildings) {
      const impact=box.push(pos,vel,playerRadius+.38);
      if (impact>0) {
        hitSolid=true;
        impactSpeed=Math.max(impactSpeed,impact);
      }
    }
    return { hitSolid, hitFence, impactSpeed };
  }
}
