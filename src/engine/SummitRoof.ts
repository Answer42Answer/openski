import * as THREE from 'three';

/** Stable wind deposition along a roof line. Different cell lengths
 * keep the broad drifts independent of the bays and meltwater notches. */
export function windPocket(x:number,length:number,key:number){
  const p=x/length,cell=Math.floor(p),t=p-cell;
  const sample=(i:number)=>{
    let h=Math.imul(i+Math.round(key*3251),0x85ebca6b);
    h=Math.imul(h^(h>>>16),0xc2b2ae35);
    return ((h^(h>>>13))>>>0)/4294967296;
  };
  const a=sample(cell);
  return a+(sample(cell+1)-a)*t*t*(3-2*t);
}

/** Position in metres along a roof face. Shared by the frames, the
 * windward snow accumulation and its occlusion on the roof blanket. */
export function roofLight(w:number,run:number,dir:number,k:number){
  const x=dir>0?w*.185:w*.052;
  return {x:x+1.37*k,z:dir*run*(.436+.087*k*dir+.041*Math.sin(k+w))};
}

/** Snow brushed off the sill and kicked away from the entrance. Keep
 * all raised vertices within the building's existing clearance. */
export function sillSnow(w:number,d:number,bays:number,dir:number,front:THREE.Group,
    height:(x:number,z:number)=>number,gable=false){
  // At the gable the tangent runs down -Z, keeping the same winding
  // as on the front. The stone base projects 30 cm past the timber.
  const span=gable?d:w;
  const n=Math.ceil(span*4.3),g=new THREE.PlaneGeometry(1,1,n,5);
  const p=g.attributes.position;
  const coverage=new Float32Array(p.count);
  const point=new THREE.Vector3();
  const rows=[[.046,-.31],[.21,.78],[.337,1],[.474,.72],[.605,.17],[.695,-.25]];
  front.updateMatrix();
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*dir*span;
    const pocket=windPocket(x,3.24,span*dir);
    const drift=.57*pocket+.31*windPocket(x,.87,d-.54*dir)+.12*windPocket(x,.37,3*d);
    const scoured=THREE.MathUtils.smoothstep(drift,.11,.46);
    const door=!gable&&dir>0?THREE.MathUtils.smoothstep(Math.abs(x),.54*w/bays,1.1*w/bays):1;
    const edge=THREE.MathUtils.smoothstep(.5*span-Math.abs(x),.06,.51);
    const pack=edge*door*scoured;
    const bank=pack*(.104+.45*drift);
    const melt=.35*windPocket(x,1.49,dir*d)+.65*windPocket(x,.64,w+.7);
    for(let row=0;row<rows.length;row++){
      const [run,t]=rows[row],k=i+(n+1)*row;
      const z=dir*((gable?w:d)*.5+run+Math.max(0,run-.31)*(.31*drift-.14)*pack);
      const px=gable?z:x,pz=gable?-x:z;
      point.set(px,0,pz).applyMatrix4(front.matrix);
      const floor=height(point.x,point.z)-front.position.y;
      const relief=.043*Math.cos(6*x+row*2+d)+.016*Math.sin(x*2.1+row);
      const scour=THREE.MathUtils.smoothstep(run,.36,.64)*(.029+.132*melt);
      const y=floor+(row===5?-.104:t*bank+pack*relief-scour-(1.-pack)*.11);
      p.setXYZ(k,px,y,pz);
      coverage[k]=THREE.MathUtils.smoothstep(y-floor,.016,.203);
    }
  }
  g.computeVertexNormals();
  // Let shallow, broken edges meet the same light as the snow beneath
  // them. Leave the footpath itself uncovered all the way to the door.
  const normal=g.attributes.normal;
  const ground=new THREE.Vector3(),inverse=front.quaternion.clone().invert();
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(front.matrix);
    const {x,z}=point;
    ground.set(height(x-1,z)-height(x+1,z),2,height(x,z-1)-height(x,z+1))
      .normalize().applyQuaternion(inverse);
    point.fromBufferAttribute(normal,i).lerp(ground,1-.71*coverage[i]).normalize();
    normal.setXYZ(i,point.x,point.y,point.z);
  }
  return g;
}

/** Each runoff site feeds a different number of tapers. The upstream
 * end sits in the fascia so oblique views cannot reveal detached ice. */
export function eaveIce(width:number,dir:number){
  const sites:{x:number;drop:number;r:number;lean:number}[]=[];
  let seed=(Math.round(width*3267)+61*dir)>>>0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  let x=-width*.48+rand();
  while(x<width*.48){
    const length=.12+.46*rand()**1.7;
    const group=1+Math.floor(7*rand()**1.48);
    const lean=(rand()-.5)*.13;
    for(let j=0;j<group&&x<width*.48;j++){
      const t=(j+.35)/group-.5;
      const drop=length*(1.04-2.01*t*t)*(.58+.6*rand());
      const r=.009+drop*.056+.009*rand();
      sites.push({x,drop,r,lean:lean+(rand()-.5)*.15});
      x+=.054+rand()*.105;
    }
    x+=.38+rand()**1.43*2.64;
  }
  return sites;
}
