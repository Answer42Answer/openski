import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import type { LiftKit } from './LiftKit';

/** Door and landing are measured along local +Z. All dimensions are in metres.
 * Finish, plough line, entrances and uses of unmapped side doors are inferred. */
export interface Entrance {
  x:number; y:number; z:number; yaw:number;
  width:number; depth:number;
  door:number; landing:number; sill:number; label?:string;
  type:'terrace'|'rooms'|'porch'|'hall'|'lodge'|'annex'|'village'|'restaurant';
}

export function entrance(root:THREE.Group,width:number,depth:number,door:number,
    landing:number,sill:number,type:Entrance['type']):Entrance {
  root.userData.provenance='inferred';
  const {x,y,z}=root.position;
  return {x,y,z,yaw:root.rotation.y,width,depth,door,landing,sill,type};
}

// Sample the perimeter as well as the corners. A central height alone leaves
// the downhill wall floating on a cross-slope or buries an uphill doorway.
export function grade(terrain:Pick<TerrainField,'getHeight'>,x:number,z:number,yaw:number,w:number,d:number){
  let low=Infinity,high=-Infinity;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const cols=Math.max(1,Math.ceil(w/3)),rows=Math.max(1,Math.ceil(d/3));
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    if(j&&j<rows&&i&&i<cols)continue;
    const u=w*(i/cols-.5),v=d*(j/rows-.5);
    const h=terrain.getHeight(x+c*u+s*v,z+c*v-s*u);
    high=Math.max(h,high);
    low=Math.min(h,low);
  }
  return {low,high};
}

export function seatAnnex(terrain:TerrainField,root:THREE.Group,m:THREE.Material,
    x:number,z:number,yaw:number,w:number,d:number){
  const {high,low}=grade(terrain,x,z,yaw,w,d);
  const y=high+.04;
  root.position.set(x,y,z);
  root.rotation.y=yaw;
  const wall=new THREE.Mesh(new THREE.BoxGeometry(w+.21,y-low+1.12,d+.21),m);
  wall.position.y=(low-y)/2-.38;
  wall.receiveShadow=wall.castShadow=true;
  root.add(wall);
  return y;
}

export class Threshold {
  readonly transform:THREE.Matrix4;
  constructor(readonly site:Entrance,private terrain:TerrainField){
    this.transform=new THREE.Matrix4().makeRotationY(site.yaw).setPosition(site.x,site.y,site.z);
  }
  at(u:number,t:number){
    const m=this.transform.elements;
    return this.terrain.getHeight(m[12]+m[0]*u+m[8]*t,m[14]+m[2]*u+m[10]*t)-m[13];
  }

  // Uneven windrows meet the walls, with a clear gap at the actual door.
  // Outer toes sink below grade. The broad cleared path follows the DEM.
  snow(k:LiftKit){
    const {width,depth,landing,x}=this.site,half=width*.5,face=depth*.5;
    const edge=Math.min(half*.79,10.5);
    const surface=(nx:number,nz:number,sample:(u:number,t:number)=>number[],tint:number)=>{
      const g=new THREE.PlaneGeometry(1,1,nx,nz);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const [u,t,h]=sample(i%(nx+1)/nx,Math.floor(i/(nx+1))/nz);
        p.setXYZ(i,u,this.at(u,t)+h,t);
      }
      g.computeVertexNormals();
      k.append(g,tint);
    };
    const ridge=(a:number,b:number)=>{
      const lee=.58+.11*Math.sin(a*.81+x)+.071*Math.sin(a*3.6)+.043*Math.cos(7*a+b);
      return lee*(1-Math.pow(b,1.63))-.155*b-.051*Math.cos(a*2.4+b*8);
    };
    const n=k.mobile?3:6,step=k.mobile?2:1;
    for(const s of [-1,1]){
      if(depth>0||s>0)surface(Math.ceil(width/step),n,(a,b)=>{
        const u=(a-.5)*width;
        const cut=s<0?1:THREE.MathUtils.smoothstep(Math.abs(u),edge-.58,edge+.35);
        const v=s<0?1-b:b;
        return [u,s*(face-.09+v*(1.65+.34*Math.sin(u*.79))),cut*ridge(u,v)-(1-cut)*.18];
      },0xe0e8f1);
      if(depth>0)surface(n,Math.ceil(depth/step),(a,b)=>{
        const t=(b-.5)*depth,v=s<0?1-a:a;
        return [s*(half-.08+v*1.72),t,ridge(t,v)];
      },0xe7eff6);
      surface(n,14,(a,b)=>{
        const t=face+b*(landing-face+7),v=s<0?1-a:a;
        const windrow=.32+.082*Math.sin(t*2.1+x)+.048*Math.cos(t*4);
        return [s*(edge+1.63*v+.11*Math.sin(4*t)),t,windrow*Math.sin(v*Math.PI)*Math.sin(b*Math.PI)-.07];
      },0xe6edf3);
    }
    surface(Math.ceil(edge*2/step),14,(a,b)=>[(2*a-1)*edge,face+b*(landing-face+7),
      .035+.013*Math.sin(a*31)-.13*b**15-.12*(a*2-1)**16],0xbcc9d3);
  }
}

export function flight(k:LiftKit,x:number,z:number,y:number,to:number,run:number,width:number,ramp=false){
  const rise=y-to;
  if(rise<.08)return;
  const count=Math.ceil(rise/(k.mobile?.29:.168));
  const slope=Math.atan2(rise,run);
  if(ramp){
    k.box(0x70767a,x,(y+to)/2-.105,z+run/2,width,.21,Math.hypot(run,rise),slope);
  }else{
    for(let j=0;j<count;j++){
      const h=y-rise*j/count,cz=z+run*(j+.5)/count;
      k.box(j%2?0x888c8c:0x7e8386,x,(to+h)/2-.52,cz,width,h-to+1.04,run/count+.001);
      if(!k.mobile)k.box(0xc0b4a2,x,h+.009,cz+.48*run/count,width,.029,.07);
    }
  }
  for(const s of [-1,1]){
    const u=x+s*(width/2-.06);
    const posts=Math.ceil(run/1.42);
    for(let j=0;j<=posts;j++){
      const v=j/posts;
      k.box(0x424848,u,y-v*rise+.407,z+v*run,.058,1.15,.058);
    }
    for(const h of [.53,1])k.rod(h===1?0xa16a39:0x464948,u,y+h,z,u,to+h,z+run,h===1?.057:.026);
  }
}
