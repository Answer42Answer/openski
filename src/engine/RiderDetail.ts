import * as THREE from 'three';

/** Both index sets share the original vertices, normals, colours and skin
 * weights. Only the draw range changes. No per-frame GPU buffer upload. */
export class RiderDetail {
  private parts:{geo:THREE.BufferGeometry;full:number;compact:number}[]=[];
  private reduced=false;
  private wide=false;
  private fittings=new Set<THREE.Material>();

  prepare(kit:THREE.Object3D,body:THREE.Object3D,bytes?:ArrayBuffer) {
    // In the wide aerial shot the full rider is only a few pixels
    // high. Keep the shell, contrasting sleeves, boots, head and poles.
    // These layers are attached to an opaque backing and can be dropped
    // without exposing a hollow head or changing first-person visibility.
    body.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh)||Array.isArray(obj.material))return;
      if(['GoggleStrap','GoggleFoam','ShoulderWebbing'].includes(obj.material.name))
        this.fittings.add(obj.material);
    });
    // The tailored shell and trousers are generated at load time. They
    // also have two index sets, independent of the optional glTF sidecar.
    const attach=(geo:THREE.BufferGeometry,full:number,compact:Uint16Array)=>{
      const sun:Uint16Array|undefined=geo.userData.sunIndex;
      const indices=new Uint16Array(full+compact.length+(sun?.length??0));
      indices.set(geo.index!.array);
      indices.set(compact,full);
      if(sun){
        indices.set(sun,full+compact.length);
        geo.userData.sunRange={start:full+compact.length,count:sun.length};
        delete geo.userData.sunIndex;
      }
      geo.setIndex(new THREE.BufferAttribute(indices,1));
      geo.setDrawRange(0,full);
      this.parts.push({geo,full,compact:compact.length});
    };
    body.traverse(node=>{
      if(!(node instanceof THREE.SkinnedMesh))return;
      const geo=node.geometry as THREE.BufferGeometry;
      if(geo.index&&geo.userData.chaseIndex){
        attach(geo,geo.index.count,geo.userData.chaseIndex);
        delete geo.userData.chaseIndex;
      }
    });
    if(!bytes||bytes.byteLength<1024||bytes.byteLength%2)return;
    try{
      const info:Record<string,number[]>=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,0,1024)));
      let start=1024;
      const ranges=new Map<THREE.BufferGeometry,{full:number;compact:Uint16Array}>();
      for(const [name,[check,count,length]] of Object.entries(info)){
        const geo=(kit.getObjectByName(name) as THREE.Mesh|undefined)?.geometry;
        if(!geo?.index||geo.attributes.position.count!==count||!length||length%3)return;
        let hash=2166136261;
        for(const i of geo.index.array)hash=Math.imul(hash^i,16777619);
        if(hash!==check)return;
        const compact=new Uint16Array(bytes,start,length);
        if(compact.some(i=>i>=count))return;
        start+=length*2;
        ranges.set(geo,{full:geo.index.count,compact});
      }
      if(start!==bytes.byteLength)return;
      body.traverse(node=>{
        if(!(node instanceof THREE.Mesh))return;
        const geo=node.geometry as THREE.BufferGeometry;
        const entry=ranges.get(geo);
        if(!entry||!geo.index)return;
        ranges.delete(geo);
        attach(geo,entry.full,entry.compact);
      });
    }catch{
      // The sidecar is optional. Keep the complete mesh on version skew.
    }
  }

  // Mobile shares one sun map between the rider and the piste. Depending
  // on quality this covers at least 96 m. Select indices in the shadow
  // pass itself so first-person and photo cameras keep their own LOD.
  mobileShadows(body:THREE.Object3D,light:THREE.DirectionalLightShadow){
    const lookup=new Map(this.parts.map(p=>[p.geo,p]));
    body.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      const part=lookup.get(node.geometry);
      if(!part)return;
      const {geo,full,compact}=part;
      const sun=geo.userData.sunRange;
      let start=0,count=0;
      node.onBeforeShadow=()=>{
        start=geo.drawRange.start;
        count=geo.drawRange.count;
        const pitch=(light.camera.right-light.camera.left)/light.mapSize.x;
        if(sun&&pitch>=.16)geo.setDrawRange(sun.start,sun.count);
        else if(start===0&&pitch>=.0074)geo.setDrawRange(full,compact);
      };
      node.onAfterShadow=()=>geo.setDrawRange(start,count);
    });
  }

  update(lens:THREE.PerspectiveCamera,pixels:number,centre:THREE.Vector3){
    // Convert the simplifier's 3.7 mm tolerance to pixels. Reserve room
    // for the closest arm or ski. Hysteresis avoids toggling through turns.
    const distance=Math.max(.01,centre.distanceTo(lens.position)-1.15);
    const error=.0037*.5*pixels*lens.projectionMatrix.elements[5]/distance;
    const reduced=error<(this.reduced?.96:.78);
    const wide=error<(this.wide?.066:.046);
    if(wide===this.wide&&reduced===this.reduced)return;
    if(wide!==this.wide){
      for(const mat of this.fittings)mat.visible=!wide;
      this.wide=wide;
    }
    this.reduced=reduced;
    this.draw(reduced);
  }

  // At 6.64 mm per texel the 3.7 mm mesh tolerance is subpixel even
  // when the colour pass is showing every stitch at arm's length.
  shadowMode(active:boolean){
    if(!this.reduced)this.draw(active);
  }

  private draw(reduced:boolean){
    for(const {geo,full,compact} of this.parts){
      const distant=geo.userData.sunRange;
      if(this.wide&&distant)geo.setDrawRange(distant.start,distant.count);
      else geo.setDrawRange(reduced?full:0,reduced?compact:full);
    }
  }
}
