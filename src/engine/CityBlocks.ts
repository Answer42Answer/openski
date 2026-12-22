import * as THREE from 'three';
import { Footprint } from './Footprint';
import type { CityData } from '../types';

type Building=CityData['buildings'][number];

type Ground=(x:number,z:number)=>number;
// Medial axes fitted to the outlines of OpenStreetMap ways 1349926610,
// 1349926611 and 1349926612 in raw_osm_city.json, in the local Altay
// survey frame. The original way vertices enclose open snow courtyards.
// Endpoints, span, estimated storeys (there are no mapped level counts).
const campus=[
  {east:1063.5,north:1434.4,wings:[
    [1006,-1459,1091,-1452,21,7],[1098,-1449,1156,-1417,16,6],
    [997,-1445,961,-1393,21,5]]},
  {east:1183.6,north:1399.5,wings:[
    [1163,-1406,1199,-1402,19,5],[1177,-1390,1206,-1387,9,3]]},
  {east:1041.8,north:1394.2,wings:[
    [1048,-1431,1041,-1361,31,7],[993,-1388,1023,-1386,14,4],
    [1063,-1380,1092,-1378,14,5]]}
];

// The eight existing axes above follow three bent buildings. Sections
// share their end walls. Coordinates are fractions of the fitted plan,
// followed by the number of storeys stepped down and roof rise in metres.
// These elevations and roof plant are architectural estimates.
type Section = [number,number,number,number,number,number];
const plans:Section[][]=[
  [[0,.22,.04,.97,2,.36],[.22,.74,.10,.94,0,.29],[.74,1,.01,.98,1,.95]],
  [[0,.61,.06,.9,0,1.32],[.61,1,.11,.98,2,.86]],
  [[0,.35,.08,.88,0,.49],[.35,1,.04,.98,1,1.56]],
  [[0,.64,.08,.92,0,1.58],[.64,1,.21,.98,2,.55]],
  [[0,1,.03,.97,0,1.08]],
  [[0,.29,.08,.88,3,.41],[.29,.82,.18,.96,0,.39],[.82,1,.04,.89,2,.32]],
  [[0,1,.09,.96,0,1.42]],
  [[0,.31,.00,.88,1,.32],[.31,1,.08,.96,0,.39]]
];
const planFor = new Map(campus.flatMap(c=>c.wings).map((axis,i)=>[axis,plans[i]]));
const surveyPlan = new WeakMap<Building,Section[]>();
export function altayWings(list:Building[],ground:Ground){
  const result:Building[]=[];
  for(const b of list){
    // Inferred low-rise building beyond Zone B. The old 27.4 m extrusion
    // showed only a row of windows above the ridge. Preserve the mapped plan.
    if(b[0]===-387.5&&b[2]===2689.2&&b[4]===27.4){
      result.push([b[0],b[1],b[2],b[3],7.2,b[5],b[6]]);
      continue;
    }
    const footprint=campus.find(p=>p.east===b[0]&&p.north===-b[2]);
    if(!footprint){result.push(b);continue;}
    for(const axis of footprint.wings){
      const [ax,az,bx,bz,depth,levels]=axis;
      const x=(ax+bx)*.5,z=(az+bz)*.5;
      const wing:Building=[x,ground(x,z),z,Math.hypot(bx-ax,bz-az),levels*3.3,depth,Math.atan2(bz-az,bx-ax)];
      surveyPlan.set(wing,planFor.get(axis)!);
      result.push(wing);
    }
  }
  return result;
}

/** OSM footprints were exported as enclosing boxes. Fit only the proxy
 * envelopes at runtime. Keep source centroids, azimuths and elevations. */
export function fitCity(buildings:Building[]) {
  const result:Building[]=[];
  const cells=new Map<number,Footprint[]>();
  for(const b of buildings.slice().sort((a,b)=>b[4]-a[4])){
    const [x,y,z,w,h,d,ang]=b;
    const r=Math.hypot(w,d)*.5+1;
    const nearby:Footprint[][]=[];
    for(let j=Math.floor((x-r)/96);j<=Math.floor((x+r)/96);j++) {
      for(let k=Math.floor((z-r)/96);k<=Math.floor((z+r)/96);k++) {
        const key=j*65536+k;
        let cell=cells.get(key);
        if(!cell){cell=[];cells.set(key,cell);}
        nearby.push(cell);
      }
    }
    for(const scale of [1,.94,.85,.74,.62,.5]) {
      if(Math.min(w,d)*scale<2.9)break;
      const box=new Footprint('city',x,z,-ang,w*scale*.5,d*scale*.5,y+h);
      if(nearby.some(cell=>cell.some(other=>box.overlaps(other,.69))))continue;
      nearby.forEach(cell=>cell.push(box));
      const fitted:Building=[x,y,z,w*scale,h,d*scale,ang];
      const plan=surveyPlan.get(b);
      if(plan)surveyPlan.set(fitted,plan);
      result.push(fitted);
      break;
    }
  }
  return result;
}

export function cityMasses(buildings:Building[],ground?:Ground) {
  // Heights and extents are bounded by the OSM proxy. Deep or broad
  // buildings get terraced wings above their shared ground floors.
  const walls:Building[]=[],roofs:Building[]=[],pitch:number[]=[];
  for(const [i,b] of buildings.entries()) {
    const [x,y,z,w,h,d,a]=b;
    const long=w>d, L=long?w:d, W=long?d:w;
    const angle=long?a:a+Math.PI/2;
    const c=Math.cos(angle),s=Math.sin(angle);
    const base=Math.min(6,h*.32);
    const wings=L>39 && W>12 && h>12 ? Math.min(3,Math.ceil(L/39)):0;
    const wall=(u:number,v:number,bottom:number,width:number,height:number,depth:number,cap?:number)=>{
      const X=x+c*u-s*v,Z=z+s*u+c*v;
      walls.push([X,bottom,Z,width,height,depth,angle]);
      const seed=Math.sin(X*1.731+Z*3.98)*4312.71;
      const choice=seed-Math.floor(seed);
      const gable=cap===undefined&&!wings && h<18.5 && W<28 && choice<.88;
      // Keep even the plant-room cap inside the city's 2.1 m roof allowance.
      const rise=Math.min(y+h+2.1-bottom-height,cap??(gable?W*(.19+choice*.13):.32));
      const overhang=gable?.92:.41;
      roofs.push([X,bottom+height-.02,Z,width+overhang,rise,depth+overhang,angle]);
      pitch.push(gable?choice+.01:cap&&cap>.85?.65+.21*choice:0);
    };
    // Sample all four corners of large buildings. Deepen the buried
    // foot on an inclined site without changing the surveyed roof level.
    let bottom=y-6;
    if(ground&&L>26)for(const u of [-L*.5,L*.5])for(const v of [-W*.5,W*.5]){
      bottom=Math.min(bottom,ground(x+c*u-s*v,z+s*u+c*v)-.75);
    }
    const plan=surveyPlan.get(b);
    if(plan){
      // Continuous plinth follows the collision hull. Recess the upper
      // floors and include shorter return wings at the courtyard ends.
      wall(0,0,bottom,L,y-bottom+3.42,W,.23);
      for(const [lo,hi,left,right,drop,rise] of plan){
        const u=L*((lo+hi-1)*.5),v=W*((left+right-1)*.5);
        const span=L*(hi-lo),depth=W*(right-left),top=y+h-3.3*drop;
        wall(u,v,y+3.42,span,top-y-3.42,depth,rise);
        if(rise>.6||span<10||depth<8)continue;
        // Recessed stair head. Cover overlaps the roof, staying below
        // the same vertical collision limit as a pitched roof.
        const dir=left+right>=1?-1:1;
        const width=Math.min(span*.38,9.8),end=span*.27-width*.25;
        wall(u+end*dir,v+depth*.14,top+.048,width,1.55,Math.min(depth*.38,5.7),.31);
        if(span>23)wall(u-span*.29*dir,v-depth*.21,top+.048,3.1,.94,2.15,.25);
      }
      continue;
    }
    wall(0,0,bottom,L,y-bottom+(wings?base:h),W);
    for(let j=0;j<wings;j++){
      const step=j===0?0:Math.min(7,(h-base)*.27)*(.4+.6*Math.sin(i*3.9+j)**2);
      const offset=.5+.5*Math.sin(1.65*x-.11*z+j*2.17);
      const width=L/wings*(.78+.18*offset);
      const u=L*((j+.5)/wings-.5);
      const v=W*.091*Math.cos(i+j*2.2);
      wall(u,v,y+base+.09,width,h-base-step-.09,W*(.61+.18*Math.cos(j+.77*i)));
      // Stair enclosures and plant rooms sit inside the survey footprint.
      // Offset the shafts rather than repeating identical centred caps.
      if(j===0||offset>.31)wall(u+width*(.245-.51*offset),v,y+h-step+.09,
        width*(.21+.18*offset),1.21+.53*offset,Math.min(7,W*.26));
    }
    if(!wings && h>17 && W>8)wall(L*.13,0,y+h+.09,Math.min(11,L*.42),1.55,Math.min(7,W*.45));
  }
  return {walls,roofs,pitch};
}

/** A short ridge, two roof planes, two hips and fascia panels. Flatten the
 * very same unit mesh over concrete apartment blocks to keep a single draw. */
export function snowRoof(){
  const points=[
    [-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],
    [-.5,.12,-.5],[.5,.12,-.5],[.5,.12,.5],[-.5,.12,.5],
    [-.435,1,0],[.435,1,0],
  ];
  const xyz:number[]=[],index:number[]=[],rgb:number[]=[];
  function face(shade:number,...corners:number[]){
    const offset=xyz.length/3;
    for(const k of corners){
      xyz.push(...points[k]);rgb.push(shade,shade,shade);
    }
    for(let i=1;i<corners.length-1;i++)index.push(offset,offset+i,offset+i+1);
  }
  face(1,4,8,9,5);
  face(.94,7,6,9,8);
  face(.91,4,7,8);
  face(.97,5,9,6);
  for(let k=0;k<4;k++){
    const q=(k+1)%4;
    face(.39,k,k+4,q+4,q);
  }
  face(.22,0,1,2,3);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
