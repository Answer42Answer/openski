import * as THREE from 'three';
import type { CityData } from '../types';
import type { Footprint } from './Footprint';

function roadRadius(kind:string){
  switch(kind){
    case 'service':return 1.76;
    case 'unclassified':case 'residential':return 2.51;
    case 'trunk':return 5.8;
    case 'secondary':return 4.38;
    default:return 3.3;
  }
}

/** Estimated roadside plantings on mapped streets. Cluster along one verge
 * at a time. Keep driveways, road intersections and dead ends open. */
export function roadsideGroves(roads:CityData['roads'],plant:(x:number,z:number,scale:number,yaw:number)=>boolean){
  let seed=54102;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  // A verge beside one street can lie in the middle of a crossing street.
  type Edge={x:number,z:number,c:number,s:number,d:number,r:number};
  const grid=new Map<number,Edge[]>();
  const cell=(x:number,z:number)=>Math.floor(x/48)*65536+Math.floor(z/48);
  const walk=roads.flatMap(({kind,pts})=>{
    const segments=[];
    for(let i=1;i<pts.length;i++){
      const [x,,z]=pts[i-1],[u,,v]=pts[i],d=Math.hypot(x-u,z-v);
      if(d<.01)continue;
      const r=roadRadius(kind)+1.42;
      const edge={x,z,d,c:(u-x)/d,s:(v-z)/d,r};
      for(let a=Math.floor((Math.min(x,u)-r)/48);a<=Math.floor((Math.max(x,u)+r)/48);a++){
        for(let b=Math.floor((Math.min(z,v)-r)/48);b<=Math.floor((Math.max(z,v)+r)/48);b++){
          const key=a*65536+b;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key)!.push(edge);
        }
      }
      if(d<33||Math.max(Math.abs(x),Math.abs(z))>3330)continue;
      const campus=Math.abs(x-1070)<350&&Math.abs(z+1390)<245;
      segments.push({x,z,d,c:(u-x)/d,s:(v-z)/d,r:roadRadius(kind),rank:rnd()+(campus?1:0)});
    }
    return segments;
  }).sort((a,b)=>b.rank-a.rank);
  let count=0;
  for(const {x,z,d,c,s,r} of walk){
    const gap=7.34+5.8*rnd();
    const n=Math.min(3+Math.floor(rnd()*7),Math.floor((d-19)/gap));
    const side=(rnd()>.5?-1:1)*(r+3.3+rnd()*4.4);
    const start=10+(d-20-(n-1)*gap)*rnd();
    const scale=.84+rnd()*.53;
    const managed=rnd()<.39,shift=rnd()*6.283;
    const length=n*gap;
    for(let j=0;j<n;j++){
      const phase=j*gap/length*4.1+shift;
      const along=start+gap*j+(managed?.97:3.8)*(rnd()-.5);
      const depth=managed?.45*rnd():1.67+1.41*Math.sin(phase)+2.3*rnd();
      const q=side+depth*Math.sign(side);
      if(rnd()<(managed?.08:.21))continue;
      const X=x+c*along-s*q,Z=z+s*along+c*q;
      if(grid.get(cell(X,Z))?.some(e=>{
        const dx=X-e.x,dz=Z-e.z;
        const t=Math.max(0,Math.min(e.d,dx*e.c+dz*e.s));
        return (dx-e.c*t)**2+(dz-e.s*t)**2<e.r**2;
      }))continue;
      const age=managed?.71+.51*rnd():.41+.76*rnd()+.09*Math.cos(phase);
      if(plant(X,Z,scale*age,rnd()*Math.PI*2))count++;
      if(count>=1380)return;
    }
  }
}

/** Rasterize unresolved crowns in the existing district heightfield.
 * Density compensates for daylight through the branches. This is sampled
 * by the sun bake only. Never write over a taller building or a road. */
export function crownShade(map:THREE.DataTexture,world:number,
    sites:readonly THREE.Matrix4[],height:number,width:number,density:number){
  const n=map.image.width,pitch=world/n;
  const pixels=map.image.data as Uint8Array;
  for(const tree of sites){
    const m=tree.elements;
    const x=n*.5+m[12]/pitch-.5,z=n*.5+m[14]/pitch-.5;
    const span=Math.hypot(m[0],m[2],m[8],m[10])*.7071*width;
    const r=Math.hypot(.83,span/pitch);
    const opacity=density*Math.min(1,span/(.42*pitch));
    const top=2*height*Math.abs(m[5])*opacity;
    for(let j=Math.max(0,Math.ceil(z-r));j<=Math.min(n-1,z+r);j++){
      for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(n-1,x+r);i++){
        const coverage=1-((i-x)**2+(j-z)**2)/(r*r);
        if(coverage<=0)continue;
        const k=(j*n+i)*2;
        pixels[k]=Math.max(pixels[k],Math.round(61*opacity*coverage));
        pixels[k+1]=Math.max(pixels[k+1],Math.min(255,Math.round(top*Math.sqrt(coverage))));
      }
    }
  }
  map.needsUpdate=true;
}

/** R stores worn snow and roads. G stores the height of a building above
 * the slope in half metres. Only the sun bake needs the second channel. */
export function groundWear(world:number, mobile:boolean, city:CityData, buildings:Footprint[]) {
  const res=mobile?1024:2048;
  const pixels=new Uint8Array(res*res*2);
  const pitch=world/res, half=world*.5;
  const start=(x:number)=>Math.max(0,Math.floor((x+half)/pitch));
  const end=(x:number)=>Math.min(res,Math.ceil((x+half)/pitch));
  function stamp(x:number,z:number,w:number,d:number,c:number,s:number,fade:number,opacity:number,height=0){
    const a=Math.abs(c)*w+Math.abs(s)*d+fade,b=Math.abs(s)*w+Math.abs(c)*d+fade;
    const right=end(x+a),bottom=end(z+b),left=start(x-a);
    for(let j=start(z-b);j<bottom;j++){
      const dz=(j+.5)*pitch-half-z;
      for(let i=left;i<right;i++){
        const dx=(i+.5)*pitch-half-x;
        const du=Math.max(Math.abs(dx*c-dz*s)-w,0),dv=Math.max(Math.abs(dx*s+dz*c)-d,0);
        const mask=Math.max(0,1-(du*du+dv*dv)/(fade*fade));
        const idx=(j*res+i)*2;
        pixels[idx]=Math.max(pixels[idx],opacity*mask*mask);
        if(height&&du*du+dv*dv<pitch*pitch*.14)
          pixels[idx+1]=Math.max(pixels[idx+1],Math.min(255,Math.round(height*2)));
      }
    }
  }
  // Some map ways were clipped before export. Leave shared junctions
  // intact and let snow cover the last metres at an open end. Short pieces
  // also avoid rasterising the entire AABB of a valley-spanning diagonal.
  const links=new Map<string,number>();
  const key=([x,,z]:number[])=>Math.round(x/3)+'/'+Math.round(z/3);
  for(const {pts} of city.roads)for(const p of pts)links.set(key(p),(links.get(key(p))??0)+1);
  for(const {kind,pts} of city.roads){
    if(pts.length<2) continue;
    const local=kind==='service'||kind==='residential'||kind==='unclassified';
    const w=roadRadius(kind);
    const freeStart=links.get(key(pts[0]))===1,freeEnd=links.get(key(pts[pts.length-1]))===1;
    const dist=[0];
    for(let i=1;i<pts.length;i++){
      dist.push(dist[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]));
    }
    const total=dist[dist.length-1], feather=Math.min(total*.39,74);
    for(let i=1;i<pts.length;i++){
      const [x,,z]=pts[i-1],[u,,v]=pts[i];
      const length=dist[i]-dist[i-1];
      if(length<.1) continue;
      const c=(u-x)/length,s=(z-v)/length;
      const n=Math.ceil(length/13),step=length/n;
      for(let j=0;j<n;j++){
        const t=(j+.5)*step,span=dist[i-1]+t;
        const fade=Math.min(1,freeStart?span/feather:1,freeEnd?(total-span)/feather:1);
        const a=x+t*c,b=z-t*s;
        const drift=.13*Math.sin(a*.025+b*.013)+.074*Math.sin(a*.041-b*.043);
        const tire=.86-.061*Math.sin(span*.086+z)+drift;
        const mask=(.09+.91*fade*fade*(3-2*fade))*tire*(local?.81:1);
        // Wheel tracks disappear in the first mip. Add the wider, less
        // opaque bed of worn snow left by the plough and roadside activity.
        const shoulder=local?1.64:2.65;
        stamp(a,b,step*.5,w+shoulder,c,s,2.7+pitch*.53,(local?62:77)*mask);
        stamp(a,b,step*.5,w+.42+drift*1.27,c,s,pitch*.83,166*mask);
        for(const dir of [-1,1]){
          stamp(a+dir*s*w*.46,b+dir*c*w*.46,step*.5,w*.31,c,s,pitch*.54,Math.min(249,239*mask));
        }
      }
    }
  }
  for(const [x,,z,w,h,d,yaw] of city.buildings){
    const c=Math.cos(yaw),s=-Math.sin(yaw);
    const activity=.68+.29*Math.sin(.087*x+.047*z);
    // Preserve the height field for the light bake. Keep weathering
    // close to the plinth instead of darkening the surrounding block.
    stamp(x,z,w*.5,d*.5,c,s,Math.min(6.5,2.8+.18*h),161,h);
    // A more heavily travelled apron runs along one long wall. Kept in
    // the albedo layer only. These are estimates, not new mapped roads.
    const dir=Math.sin(.69*x+1.1*z)>0?1:-1;
    const sign=dir*(Math.min(w,d)*.5+6);
    const a=x+sign*(w>d?s:c),b=z+sign*(w>d?c:-s);
    const half=Math.max(w,d)*.5+5;
    stamp(a,b,w>d?half:3.7,w>d?3.7:half,c,s,7,156*activity);
  }
  for(const b of buildings){
    const traffic=.68+.29*Math.cos(.11*b.x+.19*b.z);
    const apron=b.owner.startsWith('station-');
    const side=apron?-1:1;
    // A worn entrance and a narrow plinth allow the building's real
    // sun shadow to define the rest of the footprint.
    stamp(b.x,b.z,b.w,b.d,b.c,b.s,2.46,83);
    const z=side*(b.d+1.24);
    stamp(b.x+z*b.s,b.z+z*b.c,b.w*(apron?.78:.48),1.8,b.c,b.s,
      3.3+traffic*2.4,(apron?111:87)*traffic);
  }
  const map=new THREE.DataTexture(pixels,res,res,THREE.RGFormat);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipMapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=mobile?1:2;
  map.needsUpdate=true;
  return map;
}
