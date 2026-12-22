import * as THREE from 'three';
import type {TerrainField} from './TerrainField';

const nx=22,nz=14,columns=nx+1;
// Keep a full-depth bench under both outer corners of the 13.4 m
// deck. The former taper crossed the downhill plinth at x=5.05.
const half=9.46;
interface Ramp {
  x:number;z:number;c:number;s:number;length:number;h:Float32Array;
}

/** Packed snow between the public end of a terminal and the piste.
 * The visual triangles and the edge-contact queries use the same diagonal.
 * Stations remain solid. No changes to the DEM or the cable guides. */
export class LiftAprons {
  private cells=new Map<number,Ramp[]>();
  private key(x:number,z:number){return Math.floor(x/32)*65536+Math.floor(z/32);}

  add(m:THREE.Matrix4,terrain:Pick<TerrainField,'getBaseHeight'>,vertices:number[],faces:number[],
      clearance?:(x:number,z:number)=>number){
    const e=m.elements,scale=Math.hypot(e[0],e[2]);
    const floor=e[13]+.376*scale;
    const centre=new THREE.Vector3(0,0,-10.16).applyMatrix4(m);
    const height=floor-terrain.getBaseHeight(centre.x,centre.z);
    const length=THREE.MathUtils.clamp(4.5+height*1.84/scale,5.8,13.1);
    const h=new Float32Array(columns*(nz+1));
    const ramp={x:centre.x,z:centre.z,c:e[0]/(scale*scale),s:e[8]/(scale*scale),length,h};
    const origin=vertices.length/3;
    const p=new THREE.Vector3();
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const f=j/nz,u=(2*i/nx-1)*half,v=f*length;
      p.set(u,0,-10.16-v).applyMatrix4(m);
      const ground=terrain.getBaseHeight(p.x,p.z);
      // Snowcats fan out beyond the gates. Extend the packed bed under
      // both queues, ease the shoulders into the local grade and bury
      // only the perimeter. The same surface supports boards and boots.
      const queue=Math.exp(-((Math.abs(u)-3.25)**2)*.48);
      const drift=.43*Math.sin(p.x*.82+p.z*.31)+.27*Math.sin(2.15*u-.41*v);
      const join=THREE.MathUtils.smoothstep(f,.034,.34);
      const shoulder=Math.abs(u)+join*(.43*drift+.35*f);
      const side=1-THREE.MathUtils.smootherstep(shoulder,4.63+2.37*(1-f*f),half);
      const taper=1-THREE.MathUtils.smootherstep(f,.023,.891+.102*queue+.081*drift);
      const depress=.028*Math.exp(-((Math.abs(u)-3.25)**2))+.009*Math.sin(p.x*.83+p.z*1.48);
      const target=floor-scale*(depress+.058*v);
      const id=j*columns+i,k=origin+id;
      const blend=side*taper*(clearance?clearance(p.x,p.z):1);
      const margin=Math.max(shoulder/half,f);
      const under=.007+.076*THREE.MathUtils.smoothstep(margin,.88,1);
      h[id]=ground+blend*Math.max(.064,target-ground)-(1-blend)*under;
      vertices.push(p.x,h[id],p.z);
      if(i<nx&&j<nz)faces.push(k,k+1,k+columns,k+1,k+columns+1,k+columns);
    }
    // Include the whole footprint plus the radius of a fallen guest.
    const r=Math.hypot(length,half)*scale+3;
    for(let i=Math.floor((ramp.x-r)/32);i<=Math.floor((ramp.x+r)/32);i++)
      for(let j=Math.floor((ramp.z-r)/32);j<=Math.floor((ramp.z+r)/32);j++){
        const id=i*65536+j;
        let cell=this.cells.get(id);
        if(!cell)this.cells.set(id,cell=[]);
        cell.push(ramp);
      }
  }
  nearby(x:number,z:number){
    const ramps=this.cells.get(this.key(x,z));
    if(!ramps)return false;
    for(const r of ramps){
      const dx=x-r.x,dz=z-r.z;
      if(Math.abs(dx*r.c-dz*r.s)>half+4)continue;
      const v=-(dx*r.s+dz*r.c);
      if(v>-4&&v<r.length+4)return true;
    }
    return false;
  }
  height(x:number,z:number,ground:number){
    const ramps=this.cells.get(this.key(x,z));
    if(!ramps)return ground;
    for(const r of ramps){
      const dx=x-r.x,dz=z-r.z;
      const u=((dx*r.c-dz*r.s)/half+1)*nx*.5,v=-(dx*r.s+dz*r.c)*nz/r.length;
      if(u<0||u>=nx||v<0||v>=nz)continue;
      const i=Math.floor(u),j=Math.floor(v),k=j*columns+i,h=r.h;
      const a=u-i,b=v-j;
      const y=a+b<=1?h[k]+a*(h[k+1]-h[k])+b*(h[k+columns]-h[k]):
        h[k+columns+1]*(a+b-1)+h[k+columns]*(1-a)+h[k+1]*(1-b);
      ground=Math.max(ground,y);
    }
    return ground;
  }
}
