import * as THREE from 'three';
import type { OutfitPreset } from './WardrobeSystem';

export type Pigment = number | 'snowPants' | 'bootsGloves' | 'gearBase' | 'gearSecondary' |
  'gearAccent' | 'jacketSecondary' | 'jacketPrimary' | 'helmetShell' | 'goggleLens';
export const dark=0x17202a, rubber=0x11161d, zinc=0xabb8c2, steel=0x515e67, amber=0xed9d24;

/** Bake rigid parts in grip space once. Only outfit changes touch vertex colours. */
export class LiftKit {
  private xyz:number[]=[];
  private normals:number[]=[];
  private rgb:number[]=[];
  private indices:number[]=[];
  private tints:{start:number;end:number;key:Exclude<Pigment,number>}[]=[];
  private tint=new THREE.Color();
  private up=new THREE.Vector3(0,1,0);
  private direction=new THREE.Vector3();
  private rotation=new THREE.Quaternion();
  constructor(readonly mobile=false) {}

  append(g:THREE.BufferGeometry, paint:Pigment) {
    const {position:p,normal:n}=g.attributes, start=this.xyz.length/3;
    this.tint.set(typeof paint==='number'?paint:0xffffff);
    for(let i=0;i<p.count;i++){
      this.xyz.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normals.push(n.getX(i),n.getY(i),n.getZ(i));
      this.rgb.push(this.tint.r,this.tint.g,this.tint.b);
    }
    if(typeof paint!=='number')this.tints.push({start,end:start+p.count,key:paint});
    if(g.index)for(let i=0;i<g.index.count;i++)this.indices.push(start+g.index.getX(i));
    else for(let i=0;i<p.count;i++)this.indices.push(start+i);
  }
  box(p:Pigment,x:number,y:number,z:number,w:number,h:number,d:number,pitch=0,yaw=0,roll=0){
    this.append(new THREE.BoxGeometry(w,h,d).rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(x,y,z),p);
  }
  oval(p:Pigment,x:number,y:number,z:number,w:number,h:number,d:number,pitch=0){
    this.append(new THREE.SphereGeometry(1,this.mobile?8:14,this.mobile?6:10)
      .scale(w,h,d).rotateX(pitch).translate(x,y,z),p);
  }
  rod(p:Pigment,x:number,y:number,z:number,u:number,v:number,w:number,r:number,end=r){
    const t=this.direction.set(u-x,v-y,w-z);
    const g=new THREE.CylinderGeometry(end,r,t.length(),this.mobile?6:10);
    this.append(g.applyQuaternion(this.rotation.setFromUnitVectors(this.up,t.normalize()))
      .translate((x+u)/2,(y+v)/2,(z+w)/2),p);
  }
  mesh(name:string, roughness=.56, metalness=.12) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(this.normals,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    geo.setIndex(this.indices);
    const mat=new THREE.MeshStandardMaterial({name,vertexColors:true,roughness,metalness});
    const mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=!this.mobile;
    mesh.receiveShadow=true;
    mesh.userData.tints=this.tints;
    return mesh;
  }
}

const dye=new THREE.Color();
export function dress(mesh:THREE.Mesh,preset:OutfitPreset) {
  const colors=mesh.geometry.attributes.color;
  for(const run of mesh.userData.tints) {
    dye.set(preset[run.key as Exclude<Pigment,number>]);
    for(let i=run.start;i<run.end;i++)colors.setXYZ(i,dye.r,dye.g,dye.b);
  }
  colors.needsUpdate=true;
}

// Seated body. The near passenger keeps their face covered with a balaclava and goggles.
export function passenger(k:LiftKit,x:number,y:number,z:number,reverse=false,own=false) {
  const f=reverse?1:-1;
  const coat=own?'jacketPrimary':reverse?0xb64a2f:0x287599;
  const shoulder=own?'jacketSecondary':reverse?0x432c31:0x192e47;
  k.rod(coat,x,y+.08,z,x,y+.51,z-f*.045,.187,.22);
  k.oval(shoulder,x,y+.52,z-f*.045,.24,.118,.181);
  k.oval(coat,x,y+.575,z-f*.127,.20,.145,.15);
  k.box(dark,x,y+.32,z+f*.196,.018,.42,.02);
  k.oval(dark,x,y+.71,z,.126,.161,.14);
  k.oval(own?'helmetShell':0xe3e5de,x,y+.818,z-.018*f,.153,.147,.171);
  k.oval(rubber,x,y+.785,z+f*.05,.155,.043,.18);
  k.oval(rubber,x,y+.742,z+f*.103,.144,.074,.087);
  k.oval(own?'goggleLens':0xec8822,x,y+.748,z+f*.117,.138,.061,.084);
  k.oval(0xffdc92,x-.029,y+.771,z+f*.191,.066,.008,.007);
  for(const s of [-1,1]){
    k.oval(rubber,x+s*.134,y+.698,z,.033,.073,.065);
    k.rod(shoulder,x+s*.186,y+.518,z,x+s*.24,y+.28,z+f*.095,.091,.085);
    k.oval(coat,x+s*.24,y+.28,z+f*.095,.087,.092,.085);
    k.rod(coat,x+s*.24,y+.28,z+f*.095,x+s*.135,y+.239,z+f*.334,.085,.065);
    k.oval(rubber,x+s*.113,y+.234,z+f*.374,.072,.06,.107);
    if(!own){
      const a=x+s*.125;
      k.rod(dark,a,y+.11,z,a,y+.08,z+f*.433,.119,.094);
      k.oval(dark,a,y+.077,z+f*.433,.098,.102,.095);
      k.rod(dark,a,y+.08,z+f*.433,a,y-.393,z+f*.56,.095,.084);
      k.oval(rubber,a,y-.468,z+f*.61,.082,.096,.167);
      k.box(steel,a,y-.535,z+f*.61,.14,.026,.31);
    }
  }
}

export function legs(board:boolean,mobile:boolean) {
  const k=new LiftKit(mobile);
  for(const s of [-1,1]){
    const knee=s*.14, boot=s*.127;
    k.rod('snowPants',s*.11,.089,.01,knee,.081,-.447,.128,.105);
    k.oval('snowPants',knee,.077,-.45,.109,.116,.118);
    k.rod('snowPants',knee,.07,-.448,boot,-.337,-.576,.106,.093);
    k.rod('bootsGloves',boot,-.286,-.555,boot,-.465,-.594,.092,.077);
    k.oval('bootsGloves',boot,-.46,-.635,.084,.086,.18);
    k.box(rubber,boot,-.533,-.635,.15,.033,.332);
    k.rod(0x405165,knee+.091*s,.118,-.24,knee+.087*s,.104,-.462,.006);
    for(let j=0;j<3;j++){
      const z=-.646-.049*j;
      k.box(j===0?'gearAccent':steel,boot,-.364-j*.026,z,.135,.024,.027,.38);
    }
    if(!board) {
      k.box('gearBase',boot,-.568,-.646,.114,.03,1.62,.045);
      k.box('gearSecondary',boot,-.529,-1.208,.09,.008,.492,.045);
      k.box('gearAccent',boot,-.514,-1.32,.112,.009,.061,.045);
      k.box('gearBase',boot,-.496,-1.547,.121,.025,.206,.34);
      k.oval('gearAccent',boot,-.455,-1.643,.06,.015,.068,.51);
      k.box(steel,boot,-.531,-.831,.106,.057,.103);
      k.box(dark,boot,-.529,-.426,.096,.086,.108);
    }
  }
  return k.mesh('Rider trousers and bindings');
}

export function deck(mobile:boolean) {
  const k=new LiftKit(mobile);
  k.box('gearBase',0,0,0,.285,.03,1.338);
  for(const s of [-1,1]){
    k.box('gearSecondary',0,.017,s*.467,.242,.005,.39);
    k.box('gearAccent',0,.023,s*.58,.28,.006,.039);
    k.oval('gearBase',0,.03,s*.666,.145,.024,.155,-s*.305);
    k.oval('gearAccent',0,.047,s*.715,.102,.009,.093,-s*.305);
    k.box(dark,0,.034,s*.264,.247,.051,.155);
    k.box('gearAccent',-.109,.092,s*.264,.034,.153,.123);
    k.rod(steel,.056,.054,s*.264-.075,.056,.054,s*.264+.075,.019);
  }
  return k.mesh('Freeride deck');
}
