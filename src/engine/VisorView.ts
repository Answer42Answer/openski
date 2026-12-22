import {warmDraw} from './RideWarmup';
import * as THREE from 'three';
import type { SkiCharacterRig } from './SkiCharacterRig';
import type { CrowdSystem } from './CrowdSystem';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';

/** Render nearby silhouettes over the DEM and sky in the lens shader.
 * Keep probe geometry independent from the main view's visibility buffers. */
export class VisorView {
  private readonly camera=new THREE.PerspectiveCamera(108,1.75,.18,170);
  private readonly target=new THREE.WebGLRenderTarget(336,192);
  readonly uniforms={
    uVisorView:{value:this.target.texture},
    uVisorTracks:{value:null as THREE.Texture|null},
    uVisorPowder:{value:null as THREE.Texture|null},
    uVisorRay:{value:new THREE.Matrix4()},
    uVisorWeight:{value:0}
  };
  private readonly scene=new THREE.Scene();
  private readonly head=new THREE.Vector3();
  private readonly forward=new THREE.Vector3();
  private readonly view=new THREE.Vector3();
  private readonly aim=new THREE.Vector3();
  private readonly clear=new THREE.Color();
  private readonly guests=new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.24,.14,1.64,6,3).translate(0,.83,0),
    new THREE.MeshBasicMaterial({vertexColors:true}),128);
  private readonly objects=new THREE.InstancedMesh(
    new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({vertexColors:true}),768);
  private readonly pose=new THREE.Matrix4();
  private readonly color=new THREE.Color();
  private time=-1;

  constructor(private terrain:TerrainField,private world:CollisionWorld,private crowd:CrowdSystem){
    this.uniforms.uVisorTracks.value=terrain.traffic;
    this.uniforms.uVisorPowder.value=terrain.ruttedSnow;
    // Perforated orange netting transmits most of the light behind
    // it. Storing coverage in alpha lets the reflected slope show through.
    const net=this.objects.material;
    net.transparent=true;
    net.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(vColor.r>vColor.g*2.7)diffuseColor.a*=.27;
      `);
    };
    for(const mesh of [this.objects,this.guests]){
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const geo=mesh.geometry,p=geo.attributes.position;
      const shade=new Float32Array(p.count*3);
      for(let j=0;j<p.count;j++){
        const y=p.getY(j);
        const v=mesh===this.objects?(geo.attributes.normal.getY(j)>.8?2.8:y>0?1:.37)
          :(y<.72?.06:y>1.52?.14:.86);
        shade.fill(v,j*3,j*3+3);
      }
      geo.setAttribute('color',new THREE.BufferAttribute(shade,3));
      this.scene.add(mesh);
    }
  }

  warm(renderer:THREE.WebGLRenderer){
    // setColorAt normally creates the attribute (and a new program
    // variant) only when the first guest or fence enters the reflection.
    for(const mesh of [this.objects,this.guests])mesh.setColorAt(0,this.color);
    const pass=new THREE.Scene();
    pass.children.push(this.objects,this.guests);
    warmDraw(renderer,pass,this.camera,this.target);
  }

  private localObjects(){
    let n=0;
    const eye=this.head,out=this.objects;
    for(const b of this.world.structures){
      if(n>=out.instanceMatrix.count)break;
      if((eye.x-b.x)**2+(eye.z-b.z)**2>160*160)continue;
      const y=this.terrain.getHeight(b.x,b.z)-1;
      const h=Math.max(1,b.top-y);
      this.pose.set(2*b.c*b.w,0,2*b.s*b.d,b.x, 0,h,0,y+h*.5, -2*b.s*b.w,0,2*b.c*b.d,b.z, 0,0,0,1);
      out.setMatrixAt(n,this.pose);
      out.setColorAt(n++,this.color.setRGB(.12,.10,.086));
    }
    this.color.setRGB(.83,.157,.048);
    for(const {ax,az,bx,bz} of this.world.fenceSegments){
      if(n>=out.instanceMatrix.count)break;
      const x=(ax+bx)*.5,z=(az+bz)*.5;
      if((x-eye.x)**2+(z-eye.z)**2>96*96)continue;
      const ay=this.terrain.getHeight(ax,az),by=this.terrain.getHeight(bx,bz);
      const dx=bx-ax,dz=bz-az,depth=.044/Math.max(.01,Math.hypot(dx,dz));
      this.pose.set(dx,0,-dz*depth,x, by-ay,1.4,0,(ay+by)*.5+.72, dz,0,dx*depth,z, 0,0,0,1);
      out.setMatrixAt(n,this.pose);
      out.setColorAt(n++,this.color);
    }
    out.count=n;
    if(n){
      out.instanceMatrix.needsUpdate=true;
      out.instanceColor!.needsUpdate=true;
    }
    this.crowd.writeReflections(this.guests,this.head);
  }

  capture(renderer:THREE.WebGLRenderer,viewer:THREE.Camera,rig:SkiCharacterRig,elapsed:number,enabled:boolean) {
    const u=this.uniforms;
    u.uVisorWeight.value=0;
    if(!enabled||!rig.container.visible||rig.container.position.distanceToSquared(viewer.position)>64)return;
    rig.getHeadWorldPosition(this.head);
    this.view.subVectors(viewer.position,this.head);
    const distance=this.view.length();
    if(distance<.42||distance>7.4)return;
    this.forward.set(0,0,-1).applyQuaternion(rig.container.quaternion);
    const facing=this.view.dot(this.forward)/distance;
    if(facing<.12)return;
    u.uVisorWeight.value=THREE.MathUtils.smoothstep(facing,.12,.58)*
      (1-THREE.MathUtils.smoothstep(distance,5.1,7.4));
    if(elapsed-this.time<1/15 && this.camera.position.distanceToSquared(this.head)<2.25)return;
    this.time=elapsed;
    this.camera.position.copy(this.head);
    this.forward.y=THREE.MathUtils.clamp(this.forward.y*.54,-.54,.28);
    this.camera.lookAt(this.aim.copy(this.head).add(this.forward));
    this.camera.updateMatrixWorld();
    u.uVisorRay.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    this.localObjects();
    const target=renderer.getRenderTarget(),pending=renderer.shadowMap.needsUpdate;
    renderer.getClearColor(this.clear);
    const alpha=renderer.getClearAlpha();
    try {
      renderer.shadowMap.needsUpdate=false;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene,this.camera);
    } finally {
      renderer.setClearColor(this.clear,alpha);
      renderer.setRenderTarget(target);
      renderer.shadowMap.needsUpdate=pending;
    }
  }

  dispose(){
    this.target.dispose();
    for(const mesh of [this.objects,this.guests]){
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
