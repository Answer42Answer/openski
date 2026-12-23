import * as THREE from 'three';
import type { ResortData } from '../types';
import type { TerrainField } from './TerrainField';
import type { Entrance } from './EntranceGround';
import type { Footprint } from './Footprint';

type Point={x:number;z:number};
export type Terminal=Point & {yaw:number; index:number; busy:boolean};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function offset(p:Point & {yaw:number},u:number,t:number){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return {x:p.x+c*u+s*t,z:p.z+c*t-s*u};
}

// Inferred foot traffic, anchored to actual station transforms after setbacks.
// Each catchment can have several lifts. Rank distinct catchments, not chairs.
export function baseAreas(resort:ResortData,stations:THREE.Matrix4[]){
  const bases:Terminal[]=[],hubs:Terminal[]=[];
  const doors=resort.landmarks.filter(l=>l.kind==='base_lodge').map(l=>({x:l.pos[0],z:l.pos[2]}));
  const runs=resort.trails.filter(t=>t.points.length&&t.grooming!=='backcountry').map(t=>{
    const [x,,z]=t.points[t.points.length-1];
    return {x,z};
  });
  for(let index=0;index<stations.length;index+=2){
    const m=stations[index].elements;
    bases.push({x:m[12],z:m[14],yaw:Math.atan2(m[8],m[0]),index,busy:false});
  }
  // A number of beginner areas only have conveyor lifts. Keep them on
  // the same placement path without inventing aerial stations.
  if(!bases.length)for(const l of resort.lifts){
    if(l.type!=='magic_carpet'||l.pylons.length<2)continue;
    const [[x,,z],[u,,v]]=l.pylons;
    bases.push({x,z,yaw:Math.atan2(u-x,v-z),index:2*bases.length,busy:false});
  }
  const ranked=bases.map(b=>{
    let score=0;
    for(const door of doors)score+=26*Math.max(0,1-distance(b,door)/165);
    for(const q of bases)score+=3*Math.max(0,1-distance(q,b)/123);
    for(const end of runs)score+=Math.max(0,1-distance(end,b)/150);
    return {b,score};
  }).sort((a,b)=>b.score-a.score);
  for(const {b} of ranked){
    if(hubs.every(h=>distance(h,b)>172))hubs.push(b);
    if(hubs.length===2)break;
  }
  for(const b of bases)b.busy=hubs.some(h=>distance(b,h)<97);
  // Broad, shared run-outs have a second gathering area on the uphill
  // side. Require adjacent valley terminals and actual groomed arrivals.
  const arrivals=bases.filter(b=>b.busy&&bases.some(a=>a!==b&&distance(a,b)<110)
    &&runs.some(end=>distance(end,b)<65)).slice(0,3);
  return {hubs,bases,runs,arrivals};
}

/** Finalize the district after roads and forest shade are baked. Preserve RG
 * byte-for-byte. B is the continuous compression mask, A the narrower paths
 * worn by boots. Both ride support and shading read these very same bytes. */
export class BaseApron {
  private readonly pixels:Uint8Array;
  private readonly n:number;
  private readonly pitch:number;

  constructor(map:THREE.DataTexture,world:number){
    this.n=map.image.width;
    this.pitch=world/this.n;
    const src=map.image.data as Uint8Array;
    const dst=this.pixels=new Uint8Array(this.n*this.n*4);
    for(let i=0,j=0;i<src.length;i+=2,j+=4){
      dst[j]=src[i]; dst[j+1]=src[i+1];
    }
    map.image.data=dst;
    map.format=THREE.RGBAFormat;
    map.needsUpdate=true;
  }

  at(x:number,z:number){
    const n=this.n,u=x/this.pitch+n*.5-.5,v=z/this.pitch+n*.5-.5;
    if(u<0||v<0||u>=n-1||v>=n-1)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=(j*n+i)*4+2,l=k+n*4,p=this.pixels;
    return ((p[k]*(1-a)+p[k+4]*a)*(1-b)+(p[l]*(1-a)+p[l+4]*a)*b)/255;
  }

  // Rounded boxes and swept segments. Leave a wide, less abraded tiller
  // pass outside the paths. Cover even narrow lanes at mobile resolution.
  private stamp(p:Point,yaw:number,w:number,d:number,r:number,use:number){
    const c=Math.cos(yaw),s=Math.sin(yaw),n=this.n,step=this.pitch;
    const fade=Math.max(6,step*1.38);
    const radius=r+step*.57,extent=radius+fade;
    const dx=(Math.abs(c)*w+Math.abs(s)*d+extent)/step;
    const dz=(Math.abs(s)*w+Math.abs(c)*d+extent)/step;
    const a=p.x/step+n*.5-.5,b=p.z/step+n*.5-.5;
    const right=Math.min(n-1,a+dx),bottom=Math.min(n-1,b+dz);
    for(let j=Math.max(0,Math.ceil(b-dz));j<=bottom;j++){
      for(let i=Math.max(0,Math.ceil(a-dx));i<=right;i++){
        const x=(i-a)*step,z=(j-b)*step;
        const u=Math.max(0,Math.abs(x*c-z*s)-w),v=Math.max(0,Math.abs(x*s+z*c)-d);
        const dist=Math.sqrt(u*u+v*v);
        if(dist>=extent)continue;
        const k=(j*n+i)*4+2;
        const pack=1-THREE.MathUtils.smoothstep(dist,radius,extent);
        const load=use*(1-THREE.MathUtils.smoothstep(dist,r*.22,radius+1));
        this.pixels[k]=Math.max(this.pixels[k],Math.round(255*pack));
        this.pixels[k+1]=Math.max(this.pixels[k+1],Math.round(255*load));
      }
    }
  }

  build(terrain:TerrainField,resort:ResortData,stations:THREE.Matrix4[],sites:Entrance[],
    structures:Footprint[],areas:ReturnType<typeof baseAreas>){
    const nodes:Point[]=[];
    const path=(p:Point,q:Point,r:number,use:number)=>{
      this.stamp({x:(p.x+q.x)/2,z:(p.z+q.z)/2},Math.atan2(q.x-p.x,q.z-p.z),0,distance(p,q)/2,r,use);
    };
    for(let i=0;i<stations.length;i++){
      const m=stations[i].elements;
      const p={x:m[12],z:m[14],yaw:Math.atan2(m[8],m[0])};
      const busy=!(i%2)&&areas.bases[i/2].busy;
      const reach=busy?33:i%2?13:20;
      this.stamp(p,p.yaw,7,11,reach,busy?.68:.42);
      const entry=offset(p,-3,-22);
      path(offset(p,-3,-8),offset(p,-3,busy?-43:-28),busy?14:8,.98);
      nodes.push(entry);
    }
    for(const base of areas.arrivals){
      // Stop on the flat. Do not extend the plaza onto a steep flank.
      const start=offset(base,0,22);
      let last=terrain.getBaseHeight(start.x,start.z);
      for(let t=32;t<=62;t+=10){
        const p=offset(base,0,t);
        const h=terrain.getBaseHeight(p.x,p.z);
        if(Math.abs(h-last)>1.22)break;
        this.stamp(p,base.yaw,16,3,12,.51);
        last=h;
      }
    }
    // Public arrival points can sit several metres from the adjusted
    // station or the collision-free hall. Include the actual meeting area.
    for(const lm of resort.landmarks){
      if(lm.kind!=='base_lodge'&&lm.kind!=='lift_station')continue;
      const p={x:lm.pos[0],z:lm.pos[2]};
      const nearest=areas.bases.reduce<Terminal|undefined>((a,b)=>!a||distance(p,b)<distance(p,a)?b:a,undefined);
      if(!nearest||distance(p,nearest)>110)continue;
      this.stamp(p,nearest.yaw,13,16,nearest.busy?34:29,.54);
      nodes.push(p);
    }
    for(const b of structures){
      if(b.owner.startsWith('station-')||b.w<3||b.d<2)continue;
      // Keep the city's own snow and road treatment outside the resort.
      if(b.owner.startsWith('city-')&&!nodes.some(p=>b.contains(p.x,p.z,84))&&
        !sites.some(p=>b.contains(p.x,p.z,32)))continue;
      this.stamp(b,Math.atan2(b.s,b.c),b.w,b.d,3,.31);
    }
    for(const p of sites){
      const main=p.width>=28||p.type==='village';
      this.stamp(p,p.yaw,p.width*.5,p.depth*.5,main?10:4,.46);
      const foot=offset(p,0,p.landing+7);
      path(offset(p,0,p.door),offset(p,0,p.landing+(main?24:10)),main?12:5,1);
      nodes.push(foot);
    }
    for(const l of resort.lifts)if(l.type==='magic_carpet'&&l.pylons.length>=2){
      for(const [x,,z] of [l.pylons[0],l.pylons[l.pylons.length-1]]){
        nodes.push({x,z});
        const base=!stations.length&&areas.hubs.find(h=>h.x===x&&h.z===z);
        this.stamp({x,z},0,0,0,base?36:10,.64);
      }
    }
    // A minimum spanning forest joins the scattered doors to boarding
    // points, including groups of rentals. Never paint a link through a
    // ravine or across two separate valleys just to make the graph whole.
    const edges:{i:number;j:number;d:number}[]=[];
    const group=nodes.map((_,i)=>i);
    const walkable=(a:Point,b:Point,d:number)=>{
      const n=Math.ceil(d/12);
      let h=terrain.getBaseHeight(a.x,a.z);
      for(let j=1;j<=n;j++){
        const y=terrain.getBaseHeight(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n);
        if(Math.abs(h-y)>.34*d/n+.65)return false;
        h=y;
      }
      return true;
    };
    for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++){
      const d=distance(nodes[i],nodes[j]);
      if(d<142)edges.push({i,j,d});
    }
    for(const {i,j,d} of edges.sort((a,b)=>a.d-b.d)){
      const from=group[i],to=group[j];
      if(from===to||!walkable(nodes[i],nodes[j],d))continue;
      path(nodes[i],nodes[j],d<87?10:6,.92);
      for(let a=0;a<group.length;a++)if(group[a]===from)group[a]=to;
    }
    for(const end of areas.runs){
      let closest:Point|undefined,limit=109;
      for(const p of nodes){
        const d=distance(end,p);
        if(d<limit&&walkable(end,p,d)){closest=p;limit=d;}
      }
      if(closest)path(end,closest,9,.72);
    }
  }
}
