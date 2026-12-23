import * as THREE from 'three';
import type { ResortData } from '../types';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import { arrivalLanes } from './ArrivalLanes';
import { Footprint } from './Footprint';
import { type Terminal, offset, type baseAreas } from './BaseApron';
import { LiftKit, dark, steel, zinc } from './LiftKit';
import { rackBoard, type Guests } from './ApronGuests';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const oak=0x966039;
const paint=[0xbe442b,0x2b637b,0xebb329,0x2f353d,0xddd9cf];
export function rack(k:LiftKit,x:number,y:number,z:number,seed:number){
  for(const s of [-1,1]){
    k.box(steel,x+s*1.14,y+.49,z,.085,1.02,.093);
    k.box(dark,x+s*1.14,y+.04,z,.18,.076,.86);
  }
  k.box(oak,x,y+.91,z,2.56,.16,.16);
  k.box(0xdbe3ea,x,y+1.011,z,2.58,.055,.18);
  k.box(steel,x,y+.156,z,2.34,.076,.167);
  for(let j=-3;j<=3;j++){
    const u=x+j*.301,h=1.58+.23*Math.cos(j*43+seed);
    const c=paint[Math.abs(j+seed)%paint.length];
    if(j===(seed%2?2:-2)){
      rackBoard(k,u,y,z+.185,c);
      continue;
    }
    if((seed+j)%5===0)continue;
    for(const s of [-1,1]){
      const a=u+.058*s;
      k.box(c,a,y+.1+h/2,z+.178,.101,h,.038,.055);
      k.box(dark,a,y+.81,z+.187,.094,.293,.132,.055);
      k.box(0xe9e3d6,a,y+h-.167,z+.222,.106,.087,.044,.055);
      if(!k.mobile)k.rod(c,a,y+h+.076,z+.22,a,y+h+.158,z+.263,.054,.033);
    }
  }
}

function bench(k:LiftKit){
  for(const s of [-1,1]){
    k.box(steel,s*.83,.25,0,.089,.62,.53);
    k.box(steel,s*.83,.61,-.22,.078,.79,.074);
  }
  for(let i=0;i<4;i++)k.box(oak,0,.54,.158*i-.22,2.31,.074,.142);
  k.box(oak,0,.87,-.17,2.31,.21,.087);
  k.box(0xe7eef4,0,.992,-.17,2.31,.039,.093);
}

function banner(k:LiftKit,colour:number){
  k.rod(zinc,0,-.15,0,0,4.85,0,.056,.024);
  k.box(dark,0,.18,0,.28,.53,.28);
  k.box(colour,.398,3.13,0,.78,3.27,.037);
  for(let i=0;i<3;i++){
    k.box(0xf3eadb,.399,2.35+.34*i,.001,.79,.114,.046,0,0,.41);
  }
  k.box(zinc,.392,4.77,0,.84,.054,.056);
}

// Inferred resort wayfinding. Draw the actual local trail and lift network,
// including the individual bends. No external map tiles or invented names.
function wayfinding(resort:ResortData,faces:THREE.BufferGeometry[],mobile:boolean){
  const tile=document.createElement('canvas');
  tile.width=mobile?512:1024;
  tile.height=tile.width;
  const ctx=tile.getContext('2d')!;
  ctx.scale(tile.width/1024,tile.width/1024);
  ctx.fillStyle='#192834';ctx.fillRect(0,0,1024,1024);
  ctx.textAlign='center';ctx.fillStyle='#fff5dd';
  ctx.font='bold 61px system-ui';ctx.fillText(resort.resort.name+'   /   TRAIL MAP',512,85,948);
  ctx.fillStyle='#dcdfdb';ctx.fillRect(22,112,980,558);
  const bounds=new THREE.Box2(),v=new THREE.Vector2();
  const lines=[...resort.trails.map(t=>t.points),...resort.lifts.map(l=>l.pylons)];
  for(const line of lines)for(const p of line)bounds.expandByPoint(v.set(p[0],p[2]));
  const centre=bounds.getCenter(v),size=bounds.getSize(new THREE.Vector2());
  const scale=Math.min(910/Math.max(1,size.x),492/Math.max(1,size.y));
  for(const [i,line] of lines.entries()){
    const lift=i>=resort.trails.length;
    ctx.strokeStyle=lift?'#bd422b':resort.trails[i].difficulty==='easy'?'#338474':'#306293';
    ctx.lineWidth=lift?7:4;
    ctx.beginPath();
    for(const p of line)ctx.lineTo(512+(p[0]-centre.x)*scale,392+(p[2]-centre.y)*scale);
    ctx.stroke();
  }
  ctx.fillStyle='#ba3923';ctx.fillRect(0,710,1024,24);
  ctx.fillStyle='#fff0c9';ctx.font='bold 153px system-ui';ctx.fillText('入口   ENTRANCE',512,924,934);
  const map=new THREE.CanvasTexture(tile);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(mergeGeometries(faces),new THREE.MeshStandardMaterial({
    name:'Wayfinding',map,emissiveMap:map,emissive:0xffda9d,emissiveIntensity:.54,roughness:.78
  }));
}

export function signFace(faces:THREE.BufferGeometry[],matrix:THREE.Matrix4,x:number,y:number,z:number,
  width:number,height:number,map=false){
  const plane=new THREE.PlaneGeometry(width,height),uv=plane.attributes.uv;
  for(let i=0;i<4;i++)uv.setY(i,map?.326+.67*uv.getY(i):.005+.297*uv.getY(i));
  faces.push(plane.translate(x,y,z).applyMatrix4(matrix));
}

type Place={x:number;z:number;yaw:number};
const up=new THREE.Vector3(0,1,0);

/** All inferred layout is load-time only. Keep an open aisle between
 * terminals and avoid survey structures, queue ramps and run furniture. */
export function baseLife(areas:ReturnType<typeof baseAreas>,resort:ResortData,terrain:TerrainField,
  world:CollisionWorld,cat:THREE.Group,kit:LiftKit,people:Guests,faces:THREE.BufferGeometry[],taken:Footprint[]){
  for(const m of people.stand){
    const a=m.elements;
    taken.push(new Footprint('visitor',a[12],a[14],Math.atan2(a[8],a[0]),.78,1.14,Infinity));
  }
  const slope=new THREE.Vector3();
  const template=new LiftKit(kit.mobile);
  cat.updateMatrixWorld(true);
  cat.traverse(m=>{
    if(m instanceof THREE.Mesh&&!Array.isArray(m.material)){
      template.append(m.geometry.clone().applyMatrix4(m.matrixWorld),m.material.color.getHex());
    }
  });
  const groomer=template.mesh('Parked groomer').geometry;
  const add=(m:THREE.Matrix4,k:LiftKit)=>kit.append(k.mesh('Court').geometry.applyMatrix4(m),0xffffff,true);
  const ground=({x,z,yaw}:Place)=>new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(up,terrain.getNormal(x,z,slope,.73)))
    .multiply(new THREE.Matrix4().makeRotationY(yaw)).setPosition(x,terrain.getHeight(x,z),z);
  const conveyors=resort.lifts.filter(l=>l.type==='magic_carpet');
  for(const lift of conveyors){
    for(let i=1;i<lift.pylons.length;i++){
      const [x,,z]=lift.pylons[i-1],[u,,v]=lift.pylons[i];
      taken.push(new Footprint('belt',(x+u)/2,(z+v)/2,Math.atan2(u-x,v-z),1.74,Math.hypot(x-u,z-v)/2,Infinity));
    }
  }
  function reserve(p:Place,r:number,d=r,solid=false){
    const b=new Footprint('court',p.x,p.z,p.yaw,r,d,Infinity);
    if(taken.some(other=>b.overlaps(other,.22)))return;
    const m=ground(p),a=m.elements;
    if(a[5]<(d>2?.987:.955))return;
    const steps=Math.ceil(d);
    for(let j=-steps;j<=steps;j++){
      const v=d*j/steps;
      const centre=offset(p,0,v);
      if(world.isBlocked(centre.x,centre.z,r)||world.nearFence(centre.x,centre.z,r+.26)||
        terrain.aprons.nearby(centre.x,centre.z))return;
      if(solid&&terrain.pisteEdges&&terrain.pisteEdges.clearance(centre.x,centre.z)<r+.75)return;
      for(let i=-1;i<=1;i++){
        const u=r*i,x=a[12]+u*a[0]+v*a[8],z=a[14]+u*a[2]+v*a[10];
        if((terrain.cover?.apron?.at(x,z)??0)<.79)return;
        if(Math.abs(terrain.getHeight(x,z)-a[13]-a[1]*u-a[9]*v)>(d>3.6?.16:.085))return;
      }
    }
    taken.push(b);
    return m;
  }

  function place(base:Terminal,kind:'map'|'cat'|'bench'|'rack'|'flag'|'guest'|'walk'|'lanes',seed:number,arrival=false){
    const lanes=kind==='lanes',vehicle=kind==='cat',walk=kind==='walk',person=kind==='guest'||walk;
    const r=lanes?1.88:vehicle?2.51:person?.64:kind==='map'?2.12:kind==='flag'?.84:1.42;
    const d=lanes?4.1:vehicle?3.88:walk?4.42:person?.95:.63;
    const tries=lanes?112:vehicle?80:person?25:42;
    for(let j=0;j<tries;j++){
      const angle=seed*2.39996+j*1.348;
      const radius=vehicle?29+j%8:kind==='flag'?10+j%9:14+(seed*7+j*3)%19;
      const u=arrival?(j%2?1:-1)*(9+(seed*3+j*7)%18):Math.cos(angle)*radius;
      const t=arrival?(j<10?52+(seed*11+j*13)%12:35+(seed*11+j*13)%29):Math.sin(angle)*radius;
      if(!person&&Math.abs(u)<8)continue;
      const target=offset(base,u,t);
      const yaw=base.yaw+(arrival&&!person?-.012*u:walk?angle:Math.atan2(-u,-t));
      const p={...target,yaw};
      const m=reserve(p,r,d,!person);
      if(!m)continue;
      if(person){
        const activity=walk?seed%2?'board':'skis':seed%4===0?'fasten':'stand';
        const size=.91+.105*(.5+.5*Math.sin(seed*42.7));
        people[activity].push(m.scale(new THREE.Vector3(size,size,size)));
        if(!walk&&seed%3!==0){
          const q=offset(p,1.61,-.35);
          const mate=reserve({...q,yaw:yaw+1.32},.6,.92);
          if(mate)people.stand.push(mate);
        }
      }else if(lanes){
        const k=new LiftKit(kit.mobile);
        arrivalLanes(k,m,people,seed,terrain);
        add(m,k);
        for(const side of [-1,0,1]){
          const edge=offset(p,side*1.67,0);
          world.addBox('court-lane',edge.x,edge.z,yaw,.14,3.88,m.elements[13]+1.36);
        }
      }else if(vehicle){
        kit.append(groomer.clone().applyMatrix4(m),0xffffff,true);
        world.addBox('snowcat-court',p.x,p.z,yaw,r,d,m.elements[13]+3.85);
      }else{
        const k=new LiftKit(kit.mobile);
        if(kind==='map'){
          for(const s of [-1,1])k.box(steel,s*1.53,1.56,0,.16,3.39,.19);
          k.box(dark,0,2.01,0,4.12,2.73,.24);
          k.box(oak,0,3.43,0,4.36,.145,.74);
          k.box(0xe0e9ef,0,3.56,0,4.41,.14,.8);
          signFace(faces,m,0,2,.131,3.95,2.59,true);
        }else if(kind==='bench')bench(k);
        else if(kind==='flag')banner(k,seed%2?0xc64227:0x206281);
        else rack(k,0,0,0,seed);
        add(m,k);
        if(kind!=='flag')world.addBox('court-'+kind,p.x,p.z,yaw,r,d,m.elements[13]+(kind==='map'?3.6:kind==='rack'?2.1:1.05));
        if(kind==='rack'||kind==='map'){
          const q=offset(p,.14,1.82);
          const reader=reserve({...q,yaw},.62,.9);
          if(reader)people.stand.push(reader);
        }
      }
      return;
    }
  }

  // Place stragglers, pairs and equipment on both sides of the incoming
  // stream. The centre stays open. Only rigid props need full piste clearance.
  for(const base of areas.arrivals){
    const seed=base.index*31+127;
    place(base,'lanes',seed,true);
    place(base,'rack',seed+3,true);
    place(base,'map',seed+6,true);
    for(let i=0;i<(kit.mobile?1:2);i++)place(base,'flag',seed+14+i,true);
    for(let i=0;i<(kit.mobile?1:3);i++)place(base,'walk',seed+20+i,true);
    for(let i=0;i<(kit.mobile?2:6);i++)place(base,'guest',seed+28+i,true);
  }
  for(const base of areas.hubs){
    const seed=base.index*11;
    if(conveyors.length===resort.lifts.length){
      for(let j=0;j<(kit.mobile?2:5);j++){
        const p=offset(base,0,-2.51-2*j);
        const spot=reserve({...p,yaw:base.yaw+Math.PI},.58,.91);
        if(spot)people.stand.push(spot);
      }
      for(const s of [-1,1]){
        const p=offset(base,s*1.23,-1.38);
        const gate=reserve({...p,yaw:base.yaw},.32,.4,true);
        if(!gate)continue;
        const k=new LiftKit(kit.mobile);
        k.box(dark,0,.58,0,.35,1.31,.56);
        k.box(0xc54323,0,1.18,0,.4,.31,.64);
        k.box(0x80df9d,0,1.18,-.34,.22,.084,.06);
        add(gate,k);
      }
    }
    if(!world.structures.some(b=>b.owner.startsWith('snowcat')&&Math.hypot(b.x-base.x,b.z-base.z)<87))
      place(base,'cat',seed);
    place(base,'map',seed+2);
    for(let i=0;i<(kit.mobile?1:2);i++){
      place(base,'bench',seed+8+i);
      place(base,'rack',seed+12+i);
    }
    for(let i=0;i<(kit.mobile?2:4);i++)place(base,'flag',seed+18+i);
    const shared=areas.arrivals.includes(base);
    for(let i=0;i<(kit.mobile?2:shared?4:6);i++)place(base,'walk',seed+24+i);
    for(let i=0;i<(kit.mobile?4:shared?9:14);i++)place(base,'guest',seed+36+i);
  }
  for(const b of areas.bases)if(!b.busy&&!kit.mobile){
    for(let i=0;i<3;i++)place(b,'guest',b.index*15+i);
  }
  if(faces.length)return wayfinding(resort,faces,kit.mobile);
}
