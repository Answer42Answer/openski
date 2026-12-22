import * as THREE from 'three';
import type { OutfitPreset } from './WardrobeSystem';

export type Pigment = number | 'snowPants' | 'bootsGloves' | 'gearBase' | 'gearSecondary' |
  'gearAccent' | 'jacketAccent' | 'jacketSecondary' | 'jacketPrimary' | 'helmetShell' | 'goggleLens';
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

  append(g:THREE.BufferGeometry, paint:Pigment, preserveColor=false) {
    const {position:p,normal:n}=g.attributes, start=this.xyz.length/3;
    this.tint.set(typeof paint==='number'?paint:0xffffff);
    for(let i=0;i<p.count;i++){
      this.xyz.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normals.push(n.getX(i),n.getY(i),n.getZ(i));
      const c=preserveColor&&g.attributes.color;
      if(c)this.rgb.push(c.getX(i),c.getY(i),c.getZ(i));
      else this.rgb.push(this.tint.r,this.tint.g,this.tint.b);
    }
    if(typeof paint!=='number')this.tints.push({start,end:start+p.count,key:paint});
    if(g.index)for(let i=0;i<Math.min(g.index.count,g.drawRange.count);i++)this.indices.push(start+g.index.getX(i));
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
  const tints=mesh.userData.tints;
  for(let n=0;n<tints.length;n++) {
    const run=tints[n];
    dye.set(preset[run.key as Exclude<Pigment,number>]);
    for(let i=run.start;i<run.end;i++)colors.setXYZ(i,dye.r,dye.g,dye.b);
  }
  colors.needsUpdate=true;
}
