import * as THREE from 'three';
import type { LiftData } from '../types';
import type { TerrainField } from './TerrainField';
import { terminalFloor } from './Architecture';
import { fitSupports } from './LiftSupports';
import { RouteCurve } from './RouteCurve';

/** Inferred supports. Fit both lanes including the *level* terminal guides
 * and sag. Sampling the straight chord misses the uphill lip of the station
 * cut and the outer edge of a carrier on a traverse. */
export function liftProfile(lift:LiftData,terrain:TerrainField,gondola:boolean){
  const width=gondola?3.3:2.7,scale=gondola?1:.82;
  const pylons=fitSupports(lift,terrain,width,gondola?14:12.2);
  const n=pylons.length,last=n-1;
  const yaw=pylons.map((_,i)=>{
    const a=pylons[Math.max(0,i-1)],b=pylons[Math.min(last,i+1)];
    return Math.atan2(b[0]-a[0],b[2]-a[2]);
  });
  const ends=[0,last].map(i=>{
    const [x,,z]=pylons[i],angle=i?yaw[i]+Math.PI:yaw[i];
    return {pt:pylons[i],yaw:angle,floor:terminalFloor(terrain,x,z,angle,scale)};
  });
  const grip=pylons.map((p,i)=>i===0||i===last?ends[i?1:0].floor+6.2*scale:p[1]+(gondola?14:12.2));
  const knots:number[]=[],sag:number[]=[];
  const up:THREE.Vector3[]=[],down:THREE.Vector3[]=[],towers:THREE.Vector3[]=[];
  // Each knot belongs to one support, or halfway between two. Keep both
  // sheave trains at equal elevation when a lane needs extra clearance.
  function add(i:number,t:number,owner:number,dip=0){
    const a=pylons[i],b=pylons[Math.min(i+1,last)];
    const x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;
    const dx=width*Math.cos(yaw[i]),dz=-width*Math.sin(yaw[i]);
    up.push(new THREE.Vector3(x-dx,0,z-dz));
    down.push(new THREE.Vector3(x+dx,0,z+dz));
    knots.push(owner);
    sag.push(dip);
  }
  for(let i=0;i<n;i++){
    add(i,0,i);
    if(i===last)break;
    if(i)towers.push(up[up.length-1]);
    const a=pylons[i],b=pylons[i+1];
    const span=Math.hypot(b[0]-a[0],b[2]-a[2]);
    const exit=10.4*scale+2.95;
    if(!i&&span*.5>exit+1.5){
      add(i,(exit-1.04)/span,i);
      add(i,exit/span,i);
    }
    const bed=terrain.getBaseHeight((a[0]+b[0])*.5,(a[2]+b[2])*.5);
    // Shorten the sag above a crest, but never bend the rope upwards
    // between towers. Resolve remaining clearance at the supports.
    add(i,.5,i+.5,THREE.MathUtils.clamp((grip[i]+grip[i+1])*.5-bed-10.2,0,Math.min(3.4,span*.018)));
    if(i+1===last&&span*.5>exit+1.5){
      add(i,1-exit/span,last);
      add(i,1-(exit-1.04)/span,last);
    }
  }
  const setHeight=()=>{
    for(let j=0;j<knots.length;j++){
      const k=knots[j];
      up[j].y=down[j].y=(grip[Math.floor(k)]+grip[Math.ceil(k)])*.5-sag[j];
    }
  };
  const raise=new Float64Array(n),v=new THREE.Vector3();
  const depth=gondola?(lift.fleet?.chairs?5.86:5.63):4.81;
  const half=Math.max(1.64,(lift.fleet?.chairSeats??0)*.28);
  setHeight();
  for(let pass=0;pass<3;pass++){
    raise.fill(0);
    let blocked=false;
    for(const line of [up,down]){
      const curve=new THREE.CatmullRomCurve3(line);
      for(let i=0;i<line.length-1;i++){
        const a=line[i],b=line[i+1],length=Math.hypot(a.x-b.x,a.z-b.z);
        if(length<.001)continue;
        const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length;
        const count=Math.ceil(length/1.8);
        for(let j=0;j<=count;j++){
          const f=j/count;
          curve.getPoint((i+f)/(line.length-1),v);
          const station=Math.min(Math.hypot(v.x-up[0].x,v.z-up[0].z),
            Math.hypot(v.x-up.at(-1)!.x,v.z-up.at(-1)!.z));
          const margin=.22+1.63*THREE.MathUtils.smoothstep(station,16,31);
          let bed=terrain.getBaseHeight(v.x,v.z);
          for(let side=-1;side<=1;side+=2)for(let end=-1;end<=1;end+=2){
            bed=Math.max(bed,terrain.getBaseHeight(v.x+side*half*dz+end*1.73*dx,
              v.z-side*half*dx+end*1.73*dz));
          }
          const shortfall=bed+depth+margin-v.y;
          if(shortfall<=.001)continue;
          const k=knots[i]+(knots[i+1]-knots[i])*f;
          // Raise both real supports for a midspan obstruction. A poorly
          // cleared level guide raises only its station, including the deck.
          const l=Math.floor(k),r=Math.ceil(k);
          if(k-l<.86)raise[l]=Math.max(raise[l],shortfall+.07);
          if(r-k<.86)raise[r]=Math.max(raise[r],shortfall+.07);
          blocked=true;
        }
      }
    }
    if(!blocked)break;
    for(let i=0;i<n;i++)grip[i]+=raise[i];
    setHeight();
  }
  ends[0].floor=grip[0]-6.2*scale;
  ends[1].floor=grip[last]-6.2*scale;
  return {pylons,yaw,ends,grip,towers,curveUp:new RouteCurve(up),curveDown:new RouteCurve(down.reverse())};
}
