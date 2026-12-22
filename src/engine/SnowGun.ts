import * as THREE from 'three';
import {LiftKit, zinc, steel, dark, rubber} from './LiftKit';
import type {ResortFacilityPlan} from './FacilityRules';
import type {TerrainField} from './TerrainField';
import {patchMaterialWithTerrainLight} from './TerrainLighting';

const enamel=0xd18b22, shell=0xd3d7d3, hose=0x203441;

// Inferred fan gun. The site plan supplies yaw towards the piste (+Z),
// grade, companion tap and safety padding. Keep the emitter at 3.8 m.
export function snowGun(mobile:boolean){
  const k=new LiftKit(mobile);
  k.rod(steel,0,-.49,0,0,2.68,0,.198,.136);
  k.rod(dark,0,2.55,0,0,2.77,0,.285);
  k.box(steel,0,2.81,0,1.22,.17,.24);
  for(const s of [-1,1]){
    const x=s*.602;
    k.box(dark,x,3.27,0,.098,1.04,.206);
    k.rod(steel,x*.84,3.76,0,x*1.19,3.76,0,.146);
    k.rod(zinc,x*1.18,3.76,0,x*1.22,3.76,0,.072);
  }
  const pitch=Math.PI*.5-.285,n=mobile?10:18;
  // Lathe profile runs around the lip and back down the dark inner
  // bore. Leave the intake open with a recessed hub and angled vanes.
  const drum=new LiftKit(mobile);
  function band(c:number,r:number,y:number,t:number,z:number){
    const g=new THREE.CylinderGeometry(t,r,z-y,n,1,true).translate(0,(z+y)*.5,0);
    // Negative height reverses the winding, but CylinderGeometry still
    // gives the bore the exterior's radial normals.
    if(z<y){
      const normals=g.attributes.normal;
      for(let i=0;i<normals.count;i++)normals.setXYZ(i,-normals.getX(i),-normals.getY(i),-normals.getZ(i));
    }
    drum.append(g,c);
  }
  band(dark,.485,-.89,.561,-.754);
  band(enamel,.561,-.754,.565,-.49);
  band(shell,.565,-.49,.49,.47);
  band(enamel,.49,.47,.544,.674);
  band(steel,.554,.67,.554,.756);
  band(zinc,.554,.756,.413,.76);
  band(dark,.414,.761,.437,-.84);
  band(steel,.438,-.84,.485,-.89);
  drum.rod(steel,0,-.89,0,0,-.32,0,.191,.108);
  for(let i=0;i<8;i++){
    const a=i*Math.PI*.25;
    drum.append(new THREE.BoxGeometry(.158,.046,.338).rotateZ(.601).translate(0,-.62,.285).rotateY(a),dark);
    if(!mobile)drum.box(zinc,Math.sin(a)*.481,.779,Math.cos(a)*.481,.074,.06,.048,0,a);
  }
  if(!mobile)for(let i=-2;i<=2;i++){
    const z=i*.155;
    drum.box(steel,0,-.874,z,2*Math.sqrt(.218-z*z),.031,.026);
  }
  k.append(drum.mesh('Barrel').geometry.rotateX(pitch).translate(0,3.76,0),0xffffff,true);
  // Rear control cabinet, pressure dial, stop button, feed and return.
  k.box(dark,0,2.479,-.314,.63,.59,.379);
  k.box(shell,0,2.48,-.526,.568,.529,.064);
  k.box(steel,-.065,2.54,-.569,.283,.118,.048);
  k.rod(0xb52816,.149,2.377,-.54,.149,2.377,-.611,.057);
  for(const s of [-1,1]){
    const u=s*.211;
    const points=[new THREE.Vector3(u,2.39,-.34),new THREE.Vector3(u*1.93,2.24,-.39),
      new THREE.Vector3(s*.44,2.85,-.39),new THREE.Vector3(s*.44,3.39,-.234)];
    k.append(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),mobile?4:9,s>0?.042:.03,5),hose);
  }
  const group=new THREE.Group(),mesh=k.mesh('Fan gun',.78,.14);
  mesh.userData.provenance='inferred';
  group.add(mesh);
  return group;
}

// One distance-limited, cell-culled batch for the ground connections.
// Sample *after* packing the plaza so hoses follow the same snow surface.
export function gunConnections(plan:ResortFacilityPlan,terrain:TerrainField,mobile:boolean){
  if(!plan.snowGuns.length)return;
  const k=new LiftKit(mobile),n=mobile?8:13,depth=mobile?3:5;
  for(const gun of plan.snowGuns){
    const {x,y,z,yaw,hydrantX:hx,hydrantY:hy,hydrantZ:hz}=gun;
    const points:THREE.Vector3[]=[],sx=Math.sin(yaw),sz=Math.cos(yaw);
    const length=Math.hypot(hx-x,hz-z);
    // Stay in the service strip between the two pads. A loose loop
    // enters the tap below its shutoff handle, never across the track.
    const tap=hy+(plan.fencingProfile.pads.hydrant?1.38:1.11);
    const lineY=(u:number,v:number)=>{
      const r=Math.hypot(u-x,v-z);
      return terrain.getHeight(u,v)+.38*(1-THREE.MathUtils.smoothstep(r,.13,1.54));
    };
    if(length>.75&&length<6){
      points.push(new THREE.Vector3(x-.35*sx,y+2.29,z-.35*sz),
        new THREE.Vector3(x-.55*sx,y+2.05,z-.55*sz));
      const count=mobile?3:6;
      for(let j=0;j<=count;j++){
        const t=.31+.53*j/count,bow=.37*Math.sin(Math.PI*t);
        const u=x+(hx-x)*t-bow*sx,v=z+(hz-z)*t-bow*sz;
        points.push(new THREE.Vector3(u,lineY(u,v)+.024+(j===0?.169:0),v));
      }
      const u=hx-.27*sx,v=hz-.27*sz;
      points.push(new THREE.Vector3(u,tap-.16,v),new THREE.Vector3(u,tap,v),new THREE.Vector3(hx,tap,hz));
      k.append(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),mobile?10:19,.047,mobile?4:6),hose);
      k.rod(zinc,hx,tap,hz,hx-.179*sx,tap,hz-.179*sz,.078);
    }
    const g=new THREE.PlaneGeometry(1,1,n,depth),p=g.attributes.position;
    for(let j=0;j<=depth;j++)for(let i=0;i<=n;i++){
      const a=i*2*Math.PI/n,r=.063+j/depth*(1.606+.165*Math.sin(a*3+x)+.106*Math.cos(a*5+z));
      const u=x+r*Math.sin(a),v=z+r*Math.cos(a);
      p.setXYZ(j*(n+1)+i,u,lineY(u,v)+(j===depth?-.207:.032*Math.sin(a*2+z)),v);
    }
    g.computeVertexNormals();
    k.append(g,0xe6eff8);
  }
  const mesh=k.mesh('Hoses and windrows',.93,0);
  mesh.userData.provenance='inferred';
  mesh.castShadow=false;
  patchMaterialWithTerrainLight(mesh.material);
  return mesh;
}
