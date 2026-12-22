import {warmDraw} from './RideWarmup';
import * as THREE from 'three';
import {shadowSkin} from './ShadowSkin';
import {guestDepth} from './GuestCloseup';
import type { CrowdSystem } from './CrowdSystem';
import type { SkiCharacterRig } from './SkiCharacterRig';

/** A pole can be 14 mm across. Render a small, separate sun frustum at
 * ~6 mm per texel, only when the desktop camera is close to the skier. */
export class RiderShadow {
  private camera = new THREE.OrthographicCamera(-4.25, 4.25, 4.25, -4.25, .1, 80);
  private target = new THREE.WebGLRenderTarget(1280, 1280);
  private depth = new THREE.MeshDepthMaterial({ colorWrite:false, side:THREE.DoubleSide });
  private guestDepth=guestDepth(true);
  private focus = new THREE.Vector3();
  private frustum = new THREE.Frustum();
  private playerDepth=false;
  private coarse=false;
  private attachments:THREE.Mesh[]=[];
  private batches:NonNullable<ReturnType<typeof shadowSkin>>[]=[];
  private enabled = {value:false};
  private vp = {value:new THREE.Matrix4()};
  private original = new Set<THREE.Mesh>();
  private meshes:THREE.Mesh[]=[];
  private surfaces:(THREE.Material|THREE.Material[])[]=[];

  constructor(private rig:SkiCharacterRig, private sun:THREE.Vector3, renderer:THREE.WebGLRenderer, private crowd:CrowdSystem, private main:THREE.DirectionalLightShadow) {
    const texture = new THREE.DepthTexture(1280,1280,THREE.UnsignedIntType);
    texture.compareFunction = THREE.LessEqualCompare;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    this.target.depthTexture = texture;
    renderer.initRenderTarget(this.target);
  }

  /** Reuse the same moving map on the riders, after terrain lighting has
   * registered their materials. It also carries the silhouette of a guest
   * crossing between the player and the sun. */
  attachReceivers(){
    // In a 3.2 km sun frustum an entire helmet is smaller than one
    // comparison texel. The jacket, trousers, poles and skis still cast.
    // Classify once in bind space, with margin for wrist articulation.
    this.attachments.length=0;
    this.rig.trickGroup.updateWorldMatrix(true,true);
    this.rig.trickGroup.traverse(node=>{
      if(!(node instanceof THREE.Mesh)||!node.castShadow)return;
      const g=node.geometry;
      const sun=g.userData.sunRange;
      if(sun){
        let start=0,count=0;
        node.onBeforeShadow=()=>{
          if(!this.coarse)return;
          start=g.drawRange.start;
          count=g.drawRange.count;
          g.setDrawRange(sun.start,sun.count);
        };
        node.onAfterShadow=()=>{if(this.coarse)g.setDrawRange(start,count);};
        return;
      }
      if(node.customDepthMaterial?.name)return;
      if(!g.boundingSphere)g.computeBoundingSphere();
      const scale=node instanceof THREE.SkinnedMesh?1:node.matrixWorld.getMaxScaleOnAxis();
      if(g.boundingSphere!.radius*2*scale<.51)
        this.attachments.push(node);
    });
    for(const batch of this.batches)batch.geometry.dispose();
    this.batches.length=0;
    const groups=new Map<THREE.Skeleton,THREE.SkinnedMesh[]>();
    this.rig.trickGroup.traverse(node=>{
      if(!(node instanceof THREE.SkinnedMesh)||node.customDepthMaterial?.name||
         node.children.length||node.geometry.morphAttributes.position?.length||!node.visible)return;
      if(!groups.has(node.skeleton))groups.set(node.skeleton,[]);
      groups.get(node.skeleton)!.push(node);
    });
    this.rig.detail.shadowMode(true);
    try{
      for(const group of groups.values()){
        const batch=shadowSkin(group);
        if(batch)this.batches.push(batch);
      }
    }finally{this.rig.detail.shadowMode(false);}
    const seen=new Set<THREE.Material>();
    for(const root of [this.rig.trickGroup,this.crowd.riders]) root.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      for(const mat of Array.isArray(node.material)?node.material:[node.material]){
        if(seen.has(mat)||!mat.userData.__tlPatched)continue;
        seen.add(mat);
        this.patch(mat,true);
      }
    });
  }

  patch(material:THREE.Material, actor=false) {
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+(actor?'-rider-self':'-rider-sun');
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      shader.uniforms.uNearSun={value:this.target.depthTexture};
      shader.uniforms.uNearVP=this.vp;
      shader.uniforms.uNearOn=this.enabled;
      shader.fragmentShader=`
        uniform highp sampler2DShadow uNearSun;
        uniform mat4 uNearVP;
        uniform bool uNearOn;
      ` + shader.fragmentShader.replace('vec4 tlSkySample =',`
        if(uNearOn){
          vec3 p = (uNearVP*vec4(vTlWorldPos,1.)).xyz*.5+.5;
          if(all(greaterThan(p,vec3(0.))) && all(lessThan(p,vec3(1.)))){
            p.z-=${actor?'.000165':'.000035'};
            // Translate a 1:2:1 tent continuously over texel centres.
            // Combine adjacent weights with the comparison sampler.
            // Four lookups cover all sixteen texels with no rotation
            // of the filter as a thin edge moves across the snow.
            vec2 uv=p.xy*1280.;
            vec2 f=fract(uv-.5), centre=uv-f;
            vec2 a=3.-2.*f, b=1.+2.*f;
            vec2 lo=(centre-(1.-f)/a)/1280.;
            vec2 hi=(centre+1.+f/b)/1280.;
            float left=texture(uNearSun,vec3(lo,p.z))*a.x+
                       texture(uNearSun,vec3(hi.x,lo.y,p.z))*b.x;
            float right=texture(uNearSun,vec3(lo.x,hi.y,p.z))*a.x+
                        texture(uNearSun,vec3(hi,p.z))*b.x;
            float lit=(left*a.y+right*b.y)*.0625;
            tlSunVis *= ${actor?'.13+.87*lit':'lit'};
          }
        }
        vec4 tlSkySample =`);
    };
  }

  private moveCaster=(node:THREE.Object3D)=>{
    if(!(node instanceof THREE.Mesh))return;
    if(node.castShadow){
      this.original.add(node);
      node.castShadow=false;
    }
    this.meshes.push(node);
    this.surfaces.push(node.material);
    const depth=node.customDepthMaterial;
    node.material=depth?.name ? depth : this.depth;
  };

  warmGuests(renderer:THREE.WebGLRenderer){
    const pass=new THREE.Scene();
    this.crowd.prepareShadow(pass);
    pass.overrideMaterial=this.guestDepth;
    if(pass.children.length)warmDraw(renderer,pass,this.camera,this.target);
  }

  render(renderer:THREE.WebGLRenderer, viewer:THREE.Camera, detail:boolean) {
    const rider=this.rig.container, model=this.rig.trickGroup;
    const lit=detail&&this.sun.y>.05;
    const guest=this.crowd.guestFocus;
    const distance=viewer.position.distanceToSquared(rider.position);
    const player=lit&&rider.visible&&distance<32*32&&(!guest||distance<14*14);
    const active=player||(lit&&!!guest);
    const useGuests=player?this.crowd.nearGuest:!!guest;
    if(active!==this.enabled.value||this.playerDepth!==player){
      this.enabled.value=active;
      renderer.shadowMap.needsUpdate=true;
      if(!player) this.restoreCasters();
      this.playerDepth=player;
    }
    const pitch=(this.main.camera.right-this.main.camera.left)/this.main.mapSize.x;
    const coarse=!player&&distance>42*42&&pitch>(this.coarse?.51:.56);
    if(coarse!==this.coarse){
      for(const part of this.attachments)part.castShadow=!coarse;
      this.coarse=coarse;
      renderer.shadowMap.needsUpdate=true;
    }
    if(!active) return;
    this.focus.copy(player?rider.position:guest!);
    this.focus.y+=.89;
    this.camera.position.copy(this.focus).addScaledVector(this.sun,12);
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
    this.vp.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    const target=renderer.getRenderTarget(), update=renderer.shadowMap.needsUpdate;
    const guests=this.crowd.riders;
    const override=model.overrideMaterial, guestOverride=guests.overrideMaterial, clear=renderer.autoClear;
    try {
      // Keep the main camera's shadow request pending during the depth-only draw.
      renderer.shadowMap.needsUpdate=false;
      // An override material drops per-mesh vertex shaders. Keep a
      // generic depth pass for rigid gear and the deformed cut for cloth.
      model.overrideMaterial=null;
      renderer.setRenderTarget(this.target);
      if(player){
        model.traverseVisible(this.moveCaster);
        this.rig.detail.shadowMode(true);
        for(const batch of this.batches)batch.begin();
        renderer.render(model,this.camera);
      }else renderer.clear();
      // Guests in arm's reach use the same local projection and PCF kernel.
      // Draw only the rigged silhouettes, leaving contact decals in the main scene.
      if(useGuests) {
        renderer.autoClear=false;
        this.crowd.guestPass('shadow',this.frustum.setFromProjectionMatrix(this.vp.value));
        guests.overrideMaterial=this.guestDepth;
        renderer.render(guests,this.camera);
      }
    } finally {
      if(player){
        for(let i=0;i<this.meshes.length;i++)this.meshes[i].material=this.surfaces[i];
        this.meshes.length=this.surfaces.length=0;
        for(const batch of this.batches)batch.end();
        this.rig.detail.shadowMode(false);
      }
      renderer.autoClear=clear;
      if(useGuests)this.crowd.guestPass('colour');
      guests.overrideMaterial=guestOverride;
      renderer.setRenderTarget(target);
      model.overrideMaterial=override;
      renderer.shadowMap.needsUpdate=update;
    }
  }

  private restoreCasters(){
    for(const mesh of this.original) mesh.castShadow=true;
    this.original.clear();
  }

  dispose(){
    this.restoreCasters();
    if(this.coarse)for(const part of this.attachments)part.castShadow=true;
    this.attachments.length=0;
    for(const batch of this.batches)batch.geometry.dispose();
    this.batches.length=0;
    this.target.dispose();
    this.depth.dispose();
    this.guestDepth.dispose();
  }
}
