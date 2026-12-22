import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import type { AnimInput } from './SkiCharacterRig';
import type { DeckFlex } from './DeckFlex';

type Surface = Pick<TerrainField,'getHeight'>;

/** Contact samples in the actual binding frame, including the rise at the
 * ends. Keep the lowest vertex of each rail at each longitudinal station. */
export class EdgeContact {
  private readonly rails:{part:THREE.Mesh,points:Float32Array,flex?:DeckFlex}[]=[];
  private readonly world=new THREE.Vector3();
  add(part:THREE.Mesh, flex?:DeckFlex) {
    const pos=part.geometry.attributes.position;
    const points=new Map<number,THREE.Vector3>();
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i), x=pos.getX(i), z=pos.getZ(i);
      if (flex ? Math.abs(y-part.geometry.attributes.aRocker.getX(i))>.00001 : y>.044)continue;
      const key=Math.round(z*10000)*2+(x>0?1:0);
      const last=points.get(key);
      if(!last || y<last.y || (last.y===y&&Math.abs(x)>Math.abs(last.x)))
        points.set(key,new THREE.Vector3(x,y,z));
    }
    const flat=new Float32Array(points.size*3);
    let k=0;
    for(const p of points.values()){p.toArray(flat,k);k+=3;}
    this.rails.push({part,points:flat,flex});
  }

  /** Settle the whole visual chain at once, preserving the intentional
   * lift of a hop or a press. In loose snow the loaded rail and the
   * trench shader share one plane, avoiding per-vertex terrain queries. */
  adjustment(inp:AnimInput,group:THREE.Object3D,normal:THREE.Vector3,ski:boolean,compact:boolean) {
    const {frame,ground}=inp;
    if(!ground)return 0;
    const hop=inp.butter?.hop ?? 0;
    const contact=ground.cover?.contact;
    let floor:Surface=frame?.surface ?? ground;
    if(frame?.surface && contact && !frame.surface.prepared(frame.pos.x,frame.pos.z)){
      group.updateWorldMatrix(true,false);
      contact.load(group.matrixWorld,frame.pos,normal,hop,ski,compact);
      // A dry piste has no displaced pocket. Settle rotating presses
      // on the actual groomer triangles instead of the smoothed plane.
      floor=inp.buttering>0 && ground.cover!.planeClear(frame.pos.x,frame.pos.z,1.5)
        ? ground : contact;
    }
    const gap=this.clearance(floor,compact)-hop;
    // A press pivots off-centre. The support plane can fall away under
    // either ski during the turn. Follow it down as well as up, leaving
    // the pop's intentional flight (already subtracted above) intact.
    const slack=inp.buttering>0 ? .28 : group.position.y>.05 ? 0 : .025;
    return Number.isFinite(gap) ? THREE.MathUtils.clamp(.002-gap,-slack,.28) : 0;
  }

  clearance(ground:Surface, compact=false) {
    let min=Infinity;
    const p=this.world;
    for(let j=0;j<this.rails.length;j++){
      const {part,points,flex}=this.rails[j];
      part.updateWorldMatrix(true,false);
      for(let i=0;i<points.length;i+=3){
        // Mobile samples both edges at alternate stations.
        if(compact && (i%12)>=6 && i+6<points.length)continue;
        p.fromArray(points,i);
        flex?.deform(p, p.y);
        p.applyMatrix4(part.matrixWorld);
        min=Math.min(min,p.y-ground.getHeight(p.x,p.z));
      }
    }
    return min;
  }
}

/** Vertical curvature load in m/s² along the actual path, including skids.
 * A sample on either side of the boot spans at least the running length.
 * Extend that span with speed to account for the reaction time of the legs.
 * Constant grade (even under acceleration) produces no bump impulse. */
export function surfaceLoad(ground:Surface,x:number,z:number,y:number,vx:number,vz:number) {
  const speed2=vx*vx+vz*vz;
  if(speed2<.04)return 0;
  const seconds2=.066*.066+.82*.82/speed2;
  const t=Math.sqrt(seconds2),dx=vx*t,dz=vz*t;
  const rise=ground.getHeight(x+dx,z+dz)+ground.getHeight(x-dx,z-dz)-2*y;
  return rise/seconds2;
}

/** Convert suspension load to an angular target for the leg spring.
 * The knee can absorb more travel into a trough than it can release
 * over a crest. A smooth stop avoids a sudden halt in the upper body. */
export function legTravel(load:number,stance:number) {
  const room=load>0?.54:Math.max(.015,.82*(stance-.048));
  const d=.067*load;
  return d*room/Math.sqrt(room*room+d*d);
}

// C1 upper stop for joint travel. The small undershoot keeps both
// bindings reachable even when a bump uses up all the leg travel.
export function softCeiling(value:number,limit:number,margin:number) {
  const soft=Math.max(0,margin-Math.abs(value-limit));
  return Math.min(value,limit)-soft*soft/(4*margin);
}

/** Fit a support plane over the running length rather than lagging a
 * point normal at a DEM triangle boundary. Keep all motion in world metres. */
export function supportNormal(ground:Surface,x:number,z:number,heading:number,out:THREE.Vector3) {
  const c=Math.cos(heading),s=Math.sin(heading);
  const length=.626, width=.197;
  const dx=c*width,dz=-s*width,bx=s*length,bz=c*length;
  const a=ground.getHeight(x-dx-bx,z-dz-bz), b=ground.getHeight(x+dx-bx,z+dz-bz);
  const d=ground.getHeight(x-dx+bx,z-dz+bz), e=ground.getHeight(x+dx+bx,z+dz+bz);
  const lateral=(a+d-b-e)/4/width, back=(a+b-d-e)/4/length;
  return out.set(c*lateral+s*back,1,-s*lateral+c*back).normalize();
}
