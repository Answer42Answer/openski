import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Keep individual kicker bounds but submit one snow surface per pass.
 * Pack shadow-only, shared, then camera-only indices. The two draws can
 * overlap in the same buffer, even for a jump behind the viewer. */
export class RampBatch {
  readonly mesh:THREE.Mesh;
  private readonly sections:{box:THREE.Box3,indices:Uint16Array|Uint32Array,mask:number}[]=[];
  private start=0;
  private end=0;
  private length=0;
  private readonly index:THREE.BufferAttribute;

  constructor(parts:THREE.BufferGeometry[],material:THREE.Material){
    const geo=mergeGeometries(parts);
    const index=this.index=geo.getIndex()!;
    index.setUsage(THREE.DynamicDrawUsage);
    let i=0;
    for(const g of parts){
      g.computeBoundingBox();
      const count=g.getIndex()!.count;
      const indices=index.array.slice(i,i+count) as Uint16Array|Uint32Array;
      this.sections.push({box:g.boundingBox!.clone().expandByScalar(.05),indices,mask:-1});
      i+=count;
    }
    const mesh=this.mesh=new THREE.Mesh(geo,material);
    mesh.name='ParkSnow';
    mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.onBeforeShadow=()=>geo.setDrawRange(0,this.end);
    mesh.onAfterShadow=()=>geo.setDrawRange(this.start,this.length-this.start);
  }

  update(view:THREE.Frustum,sun:THREE.Frustum){
    let changed=false;
    for(const s of this.sections){
      const mask=(view.intersectsBox(s.box)?2:0)|(sun.intersectsBox(s.box)?1:0);
      if(s.mask!==mask){changed=true;s.mask=mask;}
    }
    if(!changed)return;
    let p=0;
    for(const mask of [1,3,2]){
      for(const s of this.sections)if(s.mask===mask){
        this.index.array.set(s.indices,p);
        p+=s.indices.length;
      }
      if(mask===1)this.start=p;
      if(mask===3)this.end=p;
    }
    this.length=p;
    this.mesh.castShadow=this.end>0;
    this.mesh.visible=p>0;
    this.mesh.geometry.setDrawRange(this.start,p-this.start);
    if(p){
      this.index.clearUpdateRanges();
      this.index.addUpdateRange(0,p);
      this.index.needsUpdate=true;
    }
  }
}
