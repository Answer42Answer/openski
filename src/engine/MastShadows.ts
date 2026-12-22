import * as THREE from 'three';
import type {TerrainField} from './TerrainField';
import { terrainLightUniforms } from './TerrainLighting';

// The moving sun cascade covers 96 m in chase mode. Beyond its fading
// border the terrain still needs the silhouettes of the 14 m light poles.
// One terrain-conforming strip batch, rebuilt only near a new part of the run.
const active=96, bars=28, stride=bars*2+4;
const headSample=[-.37,-.26,.35,.67];
export class MastShadows {
  readonly mesh:THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
  private last=new THREE.Vector3(1e8,0,0);
  private dir=new THREE.Vector3();
  private readonly pos=new THREE.BufferAttribute(new Float32Array(3*active*stride),3);
  private readonly uv=new THREE.BufferAttribute(new Float32Array(2*active*stride),2);

  constructor(private readonly terrain:Pick<TerrainField,'getBaseHeight'>,private readonly poles:number[]){
    const g=new THREE.BufferGeometry(),indices=[];
    for(let i=0;i<active;i++){
      for(let j=0;j<bars-1;j++){
        const k=i*stride+j*2;
        indices.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      const k=i*stride+2*bars;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    g.setAttribute('position',this.pos.setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv',this.uv.setUsage(THREE.DynamicDrawUsage));
    g.setIndex(indices);
    const m=new THREE.ShaderMaterial({
      transparent:true,side:THREE.DoubleSide,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      uniforms:{uMap:{value:new THREE.Matrix4()},uBounds:terrainLightUniforms.uTlBounds,
        uSun:terrainLightUniforms.uTlSunVis,uFade:{value:0}},
      vertexShader:`
        uniform mat4 uMap;
        uniform vec4 uBounds;
        varying vec2 vLight, vMast, vLand;
        varying float vDistance;
        void main(){
          vLight=(uMap*vec4(position,1.)).xy*2.-1.;
          vLand=(position.xz-uBounds.xy)/uBounds.zw;
          vMast=uv;
          vDistance=distance(position,cameraPosition);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D uSun;
        uniform float uFade;
        varying vec2 vLight, vMast, vLand;
        varying float vDistance;
        void main(){
          vec2 border=abs(vLight);
          float outside=smoothstep(.78,.99,max(border.x,border.y));
          float rim=1.-smoothstep(.04,1.,abs(vMast.x));
          float distanceFade=1.-smoothstep(126.,225.,vDistance);
          float mask=rim*outside*distanceFade*texture2D(uSun,vLand).r;
          // Short-range sky occlusion remains even behind a convex
          // shoulder, where the long projected shadow is out of view.
          float contact=1.-smoothstep(.33,.92,length(vMast+vec2(0.,2.)));
          float alpha=vMast.y<0.?contact*.36*distanceFade:mask*vMast.y;
          gl_FragColor=vec4(.066,.103,.17,alpha*uFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    m.forceSinglePass=true;
    this.mesh=new THREE.Mesh(g,m);
    this.mesh.frustumCulled=false;
    this.mesh.userData.noAO=true;
    this.mesh.visible=false;
  }
  focus(eye:THREE.Vector3,sun:THREE.Vector3,matrix:THREE.Matrix4,night:number){
    const {mesh}=this;
    if(night>.83||sun.y<.053){mesh.visible=false;return;}
    mesh.material.uniforms.uMap.value=matrix;
    mesh.material.uniforms.uFade.value=1-night;
    mesh.visible=true;
    if(this.last.distanceToSquared(eye)<36**2 && this.dir.distanceToSquared(sun)<1e-7)return;
    this.dir.copy(sun); this.last.copy(eye);
    const inv=1/Math.max(.001,Math.hypot(sun.x,sun.z));
    const ux=-sun.x*inv,uz=-sun.z*inv,drop=sun.y*inv;
    const ground=this.terrain;
    let n=0;
    for(let i=0;i<this.poles.length&&n<active;i+=3){
      const x=this.poles[i],y=this.poles[i+1],z=this.poles[i+2];
      if((x-eye.x)**2+(z-eye.z)**2>335**2)continue;
      // Intersect the lamp head's ray with the first slope it meets.
      let end=0;
      while(end<74 && y-end*drop>ground.getBaseHeight(x+ux*end,z+uz*end))end+=2;
      let lo=Math.max(0,end-2),hi=end;
      for(let q=0;q<7;q++){
        const mid=(lo+hi)*.5;
        if(y-mid*drop>ground.getBaseHeight(x+ux*mid,z+uz*mid))lo=mid;
        else hi=mid;
      }
      const hit=end<74;
      for(let j=0;j<bars;j++){
        const head=j>=bars-4;
        const dist=head?hi+headSample[j-bars+4]:(hi-.55)*j/(bars-5);
        // Project the receiver back onto the mast. On a descending
        // shoulder the ray can run below the foot for the entire strip.
        const level=ground.getBaseHeight(x+ux*dist,z+uz*dist)+dist*drop-y+14.3;
        const post=1-THREE.MathUtils.smoothstep(level,1.18,2.14);
        const blur=.0052*dist*inv;
        const width=head&&hit?1.02+blur:.215+blur+.39*post;
        const weight=head&&hit?.41:.58*(.215+.39*post)/width;
        const alpha=weight*THREE.MathUtils.smoothstep(level,-.18,.18)*
          (1-THREE.MathUtils.smoothstep(dist,54,74))*(j===bars-1?0:1);
        const k=n*stride+2*j;
        for(let t=0;t<2;t++){
          const sign=t*2-1,px=x+ux*dist-sign*uz*width,pz=z+uz*dist+sign*ux*width;
          this.pos.setXYZ(k+t,px,ground.getBaseHeight(px,pz)+.033,pz);
          this.uv.setXY(k+t,sign,alpha);
        }
      }
      for(let j=0;j<4;j++){
        const u=j&1?1:-1,v=j&2?1:-1;
        const k=n*stride+2*bars+j,px=x+u*.97,pz=z+v*.97;
        this.pos.setXYZ(k,px,ground.getBaseHeight(px,pz)+.033,pz);
        this.uv.setXY(k,u,v-2);
      }
      n++;
    }
    mesh.geometry.setDrawRange(0,n*bars*6);
    this.pos.needsUpdate=this.uv.needsUpdate=true;
  }
}
