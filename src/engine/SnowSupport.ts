import type { Vector3 } from 'three';
import type { RidingSurface } from './RidingSurface';
import type { KickerFeature } from './TerrainParkSystem';
import { G } from './CarveModel';

/** Fixed-step contact history. A jump, rail, fall or other early exit
 * must not carry a stale launch velocity into the next grounded step. */
export class SnowSupport {
  private supported=false;
  private continuous=false;
  private vy=0;
  absorption=0;
  terrainContact=false;
  braced=false;

  reset() {
    this.supported=this.continuous=this.terrainContact=this.braced=false;
    this.absorption=0;
  }

  begin() {
    this.continuous=this.supported;
    this.supported=false;
  }

  // Contact is unilateral, including on a downhill approach. Test both
  // the very next tick and about one boot-to-tip length ahead. Shorter
  // ripples are taken up by the legs without an air or landing event.
  release(ground:RidingSurface, p:Vector3, v:Vector3, nextY:number, dt:number, features:KickerFeature[]) {
    const freeVy=this.vy-G*dt;
    if(!this.continuous || p.y+freeVy*dt<=nextY+1e-6)return false;
    const t=.09;
    const snow=ground.getHeight(p.x+v.x*t,p.z+v.z*t);
    if(p.y+(this.vy-.5*G*(t+dt))*t<=snow+.027)return false;
    // Preserve the authored launch through the approach lane. A seam
    // underneath a kicker must not spend its pop before the lip.
    for(let i=0;i<features.length;i++){
      const k=features[i];
      if(k.kind==='roller')continue;
      const x=k.cx-p.x,z=k.cz-p.z,along=x*k.fx+z*k.fz;
      if(along>=0 && along<=k.approachLen+3 && Math.abs(x*k.rx+z*k.rz)<=k.width*.5 &&
         v.x*k.fx+v.z*k.fz>6)return false;
    }
    v.y=freeVy;
    return true;
  }

  // Keep the landing trajectory for the boom. Once the rider hits
  // webbing the legs and torso must also give to the lateral impulse.
  absorb(bump:boolean,hit:boolean,dt:number) {
    if(bump || hit) {
      if(!this.absorption){
        this.terrainContact=bump;
        this.braced=false;
      }
      this.braced ||= hit;
      this.absorption=.75;
    } else this.absorption=Math.max(0,this.absorption-dt);
  }

  // Even below the release threshold, don't let a prepared shoulder
  // draw the board down faster than free fall. Return the residual gap.
  settle(v:Vector3, before:number, floor:number, dt:number, stable:boolean, hop:number) {
    this.supported=stable;
    if(this.continuous && stable && this.absorption && this.terrainContact) {
      const slope=(floor-before)/dt;
      v.y=this.vy=Math.max(slope,this.vy-G*dt);
      return (this.vy-slope)*dt;
    }
    this.vy=v.y;
    return hop;
  }
}
