import * as THREE from 'three';
import {TerrainView} from './StaticVisibility';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Part = { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] };

/** Bake the GLB node transforms before instancing (in particular, tree and cannon origins). */
export function modelParts(root: THREE.Group): Part[] {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
      parts.push({ geo: obj.geometry.clone().applyMatrix4(obj.matrixWorld), mat: obj.material });
    }
  });
  return parts;
}

/** All material slots in a model share one matrix buffer and one visible prefix. */
function createBatch(parent: THREE.Object3D, parts: Part[], capacity: number, shadows: boolean,
    colors?:THREE.Color[],poses?:Float32Array,reach?:Float32Array) {
  const buffer = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const meshes = parts.map(({ geo, mat }) => {
    const mesh = new THREE.InstancedMesh(geo, mat, capacity);
    mesh.instanceMatrix = buffer;
    mesh.count = 0;
    mesh.frustumCulled = false; // Culled individually before packing.
    mesh.castShadow = mesh.receiveShadow = shadows;
    mesh.userData.noAO = !shadows;
    parent.add(mesh);
    return mesh;
  });
  const base=poses&&capacity?poses.length/capacity:0;
  const keys=base?(parts[0].geo.morphAttributes.position?.length??0):0;
  let morph:THREE.DataTexture|undefined;
  if(keys>=base&&base&&parts.every(p=>p.geo.morphAttributes.position?.length===keys)){
    morph=new THREE.DataTexture(new Float32Array(capacity*(keys+1)),keys+1,capacity,THREE.RedFormat,THREE.FloatType);
    for(const m of meshes)m.morphTexture=morph;
  }
  if(colors)meshes[0].instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  return {
    buffer, meshes,
    pack(src:number,dst:number,matrix:THREE.Matrix4){
      if(morph&&poses){
        // glTF positions are relative to the base, so the first coefficient stays one.
        const data=morph.image.data as Float32Array;
        const offset=dst*(keys+1);
        data[offset]=1;
        for(let j=0;j<base;j++)data[offset+j+1]=poses[src*base+j];
        if(reach&&keys===base+2){
          data[offset+base+1]=reach[src*2];
          data[offset+base+2]=reach[src*2+1];
        }
      }
      if(colors)meshes[0].setColorAt(dst,colors[src]);
      matrix.toArray(buffer.array,dst*16);
    },
    finish(count: number) {
      if(morph&&count)morph.needsUpdate=true;
      if(colors&&count){
        const c=meshes[0].instanceColor!;
        c.clearUpdateRanges();
        c.addUpdateRange(0,count*3);
        c.needsUpdate=true;
      }
      for (const m of meshes) {
        m.count = count;
        m.visible = count > 0;
      }
      if (count > 0) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, count * 16);
        buffer.needsUpdate = true;
      }
    },
  };
}

export class InstanceDetail {
  private readonly near;
  private readonly far;
  private readonly sphere = new THREE.Sphere();
  private readonly detailed: Uint8Array;
  private readonly close?:ReturnType<typeof createBatch>;
  private readonly intermediate?:ReturnType<typeof createBatch>;
  private second?:Uint16Array;
  private local?:ReturnType<typeof createBatch>;
  private makeLocal?:()=>ReturnType<typeof createBatch>;
  private colourOnly?:Uint32Array;
  private castRequested:boolean;
  private visibleCount=0;
  private shadowCount=0;
  private omitTrim=false;
  private fixed?:{guard:TerrainView, range:number, candidates:number[], cards:number};

  /** The matrices of planted trees are immutable. Repack the distant
   * part of the buffer only after leaving a conservative view volume.
   * Keep the perimeter of the detailed LOD in the live part of the list. */
  cachePlantings(){
    this.fixed={guard:new TerrainView(),range:0,candidates:[],cards:0};
  }
  public count: number;
  constructor(
    group: THREE.Object3D, parts: Part[], proxy: Part, private readonly matrices: THREE.Matrix4[],
    private readonly distance: number, radius: number, shadows = true,
    colors?: THREE.Color[], poses?: Float32Array,
    closeParts?:Part[],private readonly closeDistance=0,
    midParts?:Part[],private readonly midDistance=0,reach?:Float32Array
  ) {
    this.castRequested=shadows;
    this.near = createBatch(group, parts, matrices.length, shadows,colors,poses,reach);
    this.far = createBatch(group, [proxy], matrices.length, false,colors);
    this.sphere.radius = radius;
    this.count = matrices.length;
    this.detailed = new Uint8Array(matrices.length);
    if(!closeParts){
      // An instance in the view cone may still be hundreds of metres
      // outside the active light frustum. Draw it only in colour.
      this.colourOnly=new Uint32Array(matrices.length);
      for(const mesh of this.near.meshes){
        mesh.onBeforeShadow=()=>{mesh.count=this.shadowCount;};
        mesh.onAfterShadow=()=>{mesh.count=this.visibleCount;};
      }
    }
    if(closeParts){
      this.close=createBatch(group,closeParts,matrices.length,false,colors,poses,reach);
      if(midParts)this.intermediate=createBatch(group,midParts,matrices.length,false,colors,poses,reach);
      this.second=new Uint16Array(matrices.length);
      this.makeLocal=()=>createBatch(group,midParts??parts,matrices.length,false,undefined,poses,reach);
      for(const mesh of this.near.meshes){
        // Share a prefix without narrow hardware between distant riders
        // and the wide light. The local light has its own full meshes.
        const g=mesh.geometry,cast=g.userData.sunIndices;
        mesh.onBeforeShadow=(_r,_s,_c,light)=>{
          mesh.count=this.shadowCount;
          if(cast)g.setDrawRange(0,light instanceof THREE.OrthographicCamera&&light.right-light.left>=140?
            cast:Infinity);
        };
        mesh.onAfterShadow=()=>{
          mesh.count=this.visibleCount;
          if(cast)g.setDrawRange(0,this.omitTrim?cast:Infinity);
        };
      }
    }
  }

  public setShadows(cast: boolean) {
    this.castRequested=cast;
    for (const mesh of this.near.meshes) mesh.castShadow = cast;
  }

  /** The compact pose buffer contains ordinary visible guests, then
   * higher-detail guests, then off-screen shadow casters. Switch the visible
   * prefix for depth passes without repacking or uploading any vertices. */
  guestPass(mode:'colour'|'shadow',light?:THREE.Frustum){
    if(!this.close)return;
    // The 8.5 m depth map needs full-width poles, ski edges and straps.
    // Pack just the bodies inside that light volume, including those with
    // their backs to the view. No extra pass on mobile or at a distance.
    if(mode==='shadow'&&light&&this.makeLocal){
      let n=0;
      for(let i=0;i<this.count;i++){
        const m=this.matrices[i];
        this.sphere.center.setFromMatrixPosition(m);
        if(!light.intersectsSphere(this.sphere))continue;
        (this.local??=this.makeLocal()).pack(i,n++,m);
      }
      this.local?.finish(n);
      for(const b of [this.near,this.close,this.intermediate,this.far])
        if(b)for(const mesh of b.meshes)mesh.visible=false;
      return;
    }
    if(this.local)for(const mesh of this.local.meshes)mesh.visible=false;
    for(const mesh of this.far.meshes)mesh.visible=mode==='colour'&&mesh.count>0;
    if(this.intermediate)for(const mesh of this.intermediate.meshes)mesh.visible=mode==='colour'&&mesh.count>0;
    for(const mesh of this.close.meshes)mesh.visible=mode==='colour'&&mesh.count>0;
    for(const mesh of this.near.meshes){
      mesh.count=mode==='shadow'?this.shadowCount:this.visibleCount;
      mesh.visible=mode==='colour'?this.shadowCount>0:mesh.count>0;
    }
  }

  public update(camera: THREE.Vector3, frustum: THREE.Frustum, range: number, lightView?:THREE.Frustum, focalPixels=0) {
    let closest=Infinity;
    let nearCount = 0, farCount = 0, closeCount=0, midCount=0, casterStart=this.count, colourCount=0;
    const cache=this.fixed;
    const refresh=cache?.guard.changed(frustum,camera,cache.range!==range);
    if(cache){
      if(refresh){
        cache.candidates.length=0;
        cache.range=range;
        const boundary=(this.distance*range*1.10+22)**2;
        for(let i=0;i<this.count;i++){
          const m=this.matrices[i];
          const p=this.sphere.center.setFromMatrixPosition(m);
          if(p.distanceToSquared(camera)<boundary)cache.candidates.push(i);
          else{
            this.detailed[i]=0;
            if(cache.guard.intersectsSphere(this.sphere))this.far.pack(i,farCount++,m);
          }
        }
        cache.cards=farCount;
      }else farCount=cache.cards;
      if(!refresh&&!cache.candidates.length)return;
    }
    const count=cache?cache.candidates.length:this.count;
    for (let j = 0; j < count; j++) {
      const i=cache?cache.candidates[j]:j;
      const m = this.matrices[i];
      const p = this.sphere.center.setFromMatrixPosition(m);
      const dist2 = p.distanceToSquared(camera);
      // Retain nearby offscreen occluders. Hysteresis avoids rapid toggling at the threshold.
      const threshold = this.distance * range * (this.detailed[i] ? 1.10 : 1);
      const closeRadius=this.closeDistance*(this.detailed[i]===2?1.18:1);
      const midRadius=this.midDistance*(this.detailed[i]>=2?1.12:1);
      if (dist2 < threshold * threshold) {
        this.detailed[i] = 1;
        // A culled instance can still be visible via its shadow. Only omit it
        // if the camera and the current directional-light frustum both miss it.
        const visible=!lightView||frustum.intersectsSphere(this.sphere);
        const lit=this.castRequested&&(!lightView||lightView.intersectsSphere(this.sphere));
        if(!visible){
          if(!lit)continue;
          if(this.second){
            this.second[--casterStart]=i;
            continue;
          }
        }
        if(this.colourOnly&&!lit){
          this.colourOnly[colourCount++]=i;
          continue;
        }
        if(this.close&&dist2<closeRadius*closeRadius&&visible){
          this.detailed[i]=2;
          this.second![midCount+closeCount]=i;
          this.close.pack(i,closeCount++,m);
        }else if(this.intermediate&&dist2<midRadius*midRadius&&visible){
          this.detailed[i]=3;
          this.second![midCount+closeCount]=i;
          this.intermediate.pack(i,midCount++,m);
        }else{
          if(this.second)closest=Math.min(closest,frustum.planes[5].distanceToPoint(p));
          this.near.pack(i,nearCount++,m);
        }
      } else {
        this.detailed[i] = 0;
        if (frustum.intersectsSphere(this.sphere)) {
          this.far.pack(i,farCount++,m);
        }
      }
    }
    if(this.second){
      // Component bounds are measured at build time. Only skip fingers,
      // buckles and trim when even the closest compact pose projects
      // a 45 mm strip to under a pixel. All nearer tiers remain intact.
      this.omitTrim=focalPixels>0&&closest-this.sphere.radius>focalPixels*(this.omitTrim?.069:.082);
      for(const mesh of this.near.meshes){
        const g=mesh.geometry,cast=g.userData.sunIndices;
        if(cast)g.setDrawRange(0,this.omitTrim?cast:Infinity);
      }
      this.visibleCount=nearCount;
      for(let j=0;j<closeCount+midCount;j++){
        const id=this.second[j];
        this.near.pack(id,nearCount++,this.matrices[id]);
      }
      for(let j=casterStart;j<this.count;j++){
        const id=this.second[j];
        this.near.pack(id,nearCount++,this.matrices[id]);
      }
      this.shadowCount=nearCount;
    }
    if(this.colourOnly){
      this.shadowCount=nearCount;
      for(let j=0;j<colourCount;j++){
        const i=this.colourOnly[j];
        this.near.pack(i,nearCount++,this.matrices[i]);
      }
      this.visibleCount=nearCount;
      for(const mesh of this.near.meshes)mesh.castShadow=this.castRequested&&this.shadowCount>0;
    }
    this.close?.finish(closeCount);
    this.intermediate?.finish(midCount);
    this.near.finish(nearCount);
    if(this.second)this.guestPass('colour');
    this.far.finish(farCount);
  }
}

type BoxSpec = [number, number, number, number, number, number, number];
/** Projected silhouettes retain the two cable lanes, cabin paint, glass and snow line. */
export function liftProxy(kind: 'chair' | 'gondola' | 'pylon' | 'station'): Part {
  const steel = 0x39404a, glass = 0x42596a, red = 0xc93624;
  const shapes: Record<typeof kind, BoxSpec[]> = {
    chair: [[0,-1.35,0,.12,2.7,.12,steel],[0,-3.42,0,3.22,.9,.85,steel],[0,-2.85,0,3.22,.36,1.12,0xf89938]],
    gondola: [[0,-1.4,0,.16,2.8,.25,steel],[0,-3.59,0,2.72,1.68,3.18,glass],
      [0,-4.94,0,2.82,1.12,3.3,red],[0,-2.8,0,2.78,.2,3.25,0xd6dfe1]],
    pylon: [[0,6.9,0,.94,14,.94,0x89909a],[0,13.88,0,7,.66,1.5,steel],[0,1.46,0,1.5,2.42,1.5,0xe6ac12]],
    station: [[0,-6.21,0,13.4,13,20.4,0x797d80],[0,7.73,0,12.6,2.9,20.5,glass],
      [0,6.34,0,12.85,.46,20.7,red],[0,9.4,0,13,.3,20.9,0xeaf2fc],
      ...[-1,1].flatMap(x => [-1,1].map(z => [x*5.9,3.3,z*7.4,.55,6.1,.65,steel] as BoxSpec))],
  };
  const boxes = shapes[kind].map(([x,y,z,w,h,d,color]) => {
    const geo = new THREE.BoxGeometry(w,h,d).translate(x,y,z);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  });
  return { geo: mergeGeometries(boxes), mat: new THREE.MeshLambertMaterial({vertexColors:true}) };
}

/** A mipmapped, cutout silhouette on intersecting planes keeps distant snow-covered branches thin. */
export function firProxy(wide: boolean,coverage=false): Part {
  const canvas = document.createElement('canvas');
  canvas.width = 192*4;
  canvas.height = 384;
  const c = canvas.getContext('2d')!;
  let state = wide ? 3121 : 7703;
  const rand = () => ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for(let species=0;species<4;species++){
    c.save();
    c.translate(species*192,0);
    c.beginPath();c.rect(1,0,190,384);c.clip();
    c.lineCap='round';
    const line=(x:number,y:number,u:number,v:number,r:number,fill:string)=>{
      c.strokeStyle=fill;
      c.lineWidth=r;
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    const timber='#483b36';
    // Age, missing whorls and a second leader change the negative
    // space between limbs even at the mips used across the valley.
    const foot=[304,253,329,216][species],tip=[6,11,4,31][species];
    const snow=[.64,.41,.28,.76][species];
    line(96,384,96,tip+94,6,timber);
    line(96,tip+94,96,tip,3,timber);
    for(const sign of [-1,1]){
      const wind=1-sign*.072*species;
      const low=species===1?220:foot-23*rand();
      let level=low;
      while(level>0){
        const t=level/foot;
        const reach=(4+82*t**[.78,.52,1.2,.34][species])*(.56+.55*rand())*wind;
        const dead=rand()<.11*species*t;
        const rounded=species===3?1.-.45*t:1.;
        const length=Math.min(86,reach*rounded);
        const y=tip+level;
        const drop=length*(.16+.48*rand());
        const fork=sign*length;
        const shelf=(rand()+snow)*.65;
        line(96,y,96+fork,y+drop,1+t*2,timber);
        for(let k=0;k<3;k++){
          if(dead)break;
          const extent=fork*(1-k*.18);
          const depth=drop*(1-.22*k),base=y+k*4;
          const shade=k===0?'#173032':k===1?'#254038':'#375449';
          for(let i=0;i<=12;i++){
            const u=i/12,x=96+extent*u;
            const ridge=base+depth*u+(5+5*t)*Math.sin(3.14*u);
            const size=(5+13*rand())*(.36+.64*t);
            line(x,ridge,x+sign*size*.52,ridge+size,3.4+rand()*4,shade);
            if(k===2&&rand()<shelf){
              const crust=shelf*(.54+.56*rand());
              line(x,ridge-2,x+sign*size*.67,ridge-1,crust*(4+6*t),'#91a6b8');
              line(x,ridge-5,x+sign*size*.41,ridge-4,crust*(3+5*t),'#e1ebf3');
            }
          }
        }
        level-=(3+9*rand()+species*1.2)*(1+.62*t);
      }
    }
    if(species===1||species===3){
      const sign=species===1?-1:1;
      line(96,338,96+sign*32,98,3.6,timber);
      for(let j=0;j<24;j++){
        const y=103+6*j,x=96+sign*(338-y)/7.5;
        const length=(4+j*1.57)*(.53+.54*rand());
        line(x,y,x+sign*length,y+.72*length,5+5*rand(),'#243931');
        if(rand()<snow)line(x,y-3,x+sign*length,y+.69*length-4,6,'#cad7de');
      }
    }
    c.restore();
  }
  const w = wide ? 6.8 : 5.1, h = wide ? 9 : 10;
  // A narrowing upper crown and a bowed trunk must register even
  // when the tree spans just a handful of pixels. Keep two crossed
  // views, dividing them at the broad whorl and at the shoulder.
  const card = new THREE.PlaneGeometry(w,h,1,3).translate(0,h/2,0);
  const geo = mergeGeometries([card,card.clone().rotateY(Math.PI/2)]);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Two-sided cards represent an entire crown. Upward normals capture sky
  // irradiance on the snow load even when seen edge-on against a shaded hill.
  for(let k=0;k<geo.attributes.normal.count;k++) {
    const n=geo.attributes.normal;
    n.setXYZ(k,n.getX(k)*.5,.866,n.getZ(k)*.5);
  }
  const mat = new THREE.MeshLambertMaterial({map,alphaTest:.32,alphaToCoverage:coverage,side:THREE.DoubleSide,emissive:0x1d242b});
  mat.onBeforeCompile=shader=>{
    const profile='varying vec3 vCrown;\n';
    shader.fragmentShader=profile+shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;').replace('#include <alphatest_fragment>',`
      float scatter=smoothstep(.26,.89,diffuseColor.a);
      #ifdef ALPHA_TO_COVERAGE
        if(diffuseColor.a<.119)discard;
        diffuseColor.a=clamp((diffuseColor.a-.08)*1.26,0.,1.);
      #else
        #include <alphatest_fragment>
      #endif
      // Snow trapped in the higher forks sees the sky. Holes between
      // twigs carry a little of the background at the coarsest mips.
      vec3 spruce=mix(vec3(.69,.87,.96),vec3(1.16,1.04,.89),vCrown.y);
      diffuseColor.rgb*=spruce*(.45+.63*vCrown.x+.39*vCrown.z);
      diffuseColor.rgb=mix(vec3(.24,.28,.32),diffuseColor.rgb,.43+.57*scatter);`);
    shader.vertexShader=profile+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 site=instanceMatrix[3].xz;
      float weight=fract(dot(site,vec2(.337,.39)));
      float arch=fract(dot(site,vec2(.491,-.701)));
      float lean=fract(dot(site,vec2(-.019,.31)));
      float branch=uv.y;
      vCrown=vec3(branch,arch,weight);
      float side=step(.3,abs(normal.x));
      float index=mod(floor(4.*weight)+side*floor(lean*3.82),4.);
      vMapUv.x=(clamp(vMapUv.x,.012,.988)+index)*.25;
      float spread=mix(.76+arch*.58,.52+lean*.94,branch);
      transformed.xz*=spread;
      transformed.xz+=branch*position.y*vec2(arch-.5,weight-.48)*.249;
      transformed.y*=.91+.17*lean;
    `);
  };
  return {geo,mat};
}
