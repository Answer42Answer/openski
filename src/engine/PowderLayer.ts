import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { deposit, powderSupport, snowTop } from './SnowCover';
import { terrainMaterial } from './TerrainMaterial';

// The high-density core spans the live 10.5 m imprint. Its boundary
// vertices are shared with the fans in the surrounding half-metre grid.
// No moving cracks or coincident surfaces between detail levels.
function lattice(radius:number,core:number,split:number){
  const xyz:number[]=[],indices:number[]=[];
  const ids=new Map<number,number>();
  const point=(i:number,j:number)=>{
    const key=j*4096+i;
    let id=ids.get(key);
    if(id===undefined){
      id=xyz.length/3;
      ids.set(key,id);
      xyz.push(i*.5/split,0,j*.5/split);
    }
    return id;
  };
  const quad=(x:number,z:number,s:number)=>{
    const a=point(x,z),b=point(x,z+s),c=point(x+s,z+s),d=point(x+s,z);
    indices.push(a,b,d,b,c,d);
  };
  for(let j=-radius;j<radius;j++)for(let i=-radius;i<radius;i++){
    if(i>=-core&&i<core&&j>=-core&&j<core)continue;
    const x=i*split,z=j*split;
    const left=i===core&&j>=-core&&j<core,right=i===-core-1&&j>=-core&&j<core;
    const top=j===core&&i>=-core&&i<core,bottom=j===-core-1&&i>=-core&&i<core;
    if(!(left||right||top||bottom)){quad(x,z,split);continue;}
    const mid=point(x+split/2,z+split/2);
    const fan=(a:number,b:number,u:number,v:number,fine:boolean)=>{
      const step=fine?1:split;
      for(let k=0;k<split;k+=step)
        indices.push(point(a+u*k,b+v*k),point(a+u*(k+step),b+v*(k+step)),mid);
    };
    fan(x,z,0,1,left);
    fan(x,z+split,1,0,bottom);
    fan(x+split,z+split,0,-1,right);
    fan(x+split,z,-1,0,top);
  }
  const outer=indices.length;
  for(let j=-core*split;j<core*split;j++)for(let i=-core*split;i<core*split;i++)quad(i,j,1);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setIndex(indices);
  return {geometry,outer};
}

// Same cut and perimeter taper on the powder and on long-lived track
// strips. Beyond the local mesh the strips settle back onto the DEM.
const snowOffset=/* glsl */`
  uniform sampler2D uCutMap;
  uniform vec3 uCutOrigin,uPackWindow;
  float snowOffset(vec2 xz,float depth,out float fade){
    vec2 delta=xz-uPackWindow.xy;
    float rim=dot(delta,delta)*uPackWindow.z;
    fade=uPackWindow.z<0.?1.:smoothstep(.42,.93,rim);
    vec2 rel=xz-uCutOrigin.xy;
    float edge=max(abs(rel.x),abs(rel.y))*uCutOrigin.z;
    if(edge>=.49 || depth<=0.)return 0.;
    float cut=(128./255.-textureLod(uCutMap,xz*uCutOrigin.z,0.).r)*2.;
    float lag=smoothstep(.38,1.42,dot(rel,rel))*(1.-smoothstep(.35,.49,edge));
    return min(.206,.83*depth)*cut*lag;
  }
`;

const vertex=/* glsl */`
  ${snowOffset}
  uniform sampler2D uPackGrid;
  uniform vec2 uPackCentre;
  varying float vLoose;
  vec4 packedNode(ivec2 id){
    return texelFetch(uPackGrid,id & (textureSize(uPackGrid,0)-1),0);
  }
  vec4 snowNode(vec2 relative){
    vec2 uv=relative*2.;
    ivec2 id=ivec2(floor(uv))+ivec2(uPackCentre.xy);
    vec2 f=fract(uv);
    if(f.x+f.y<.00001)return packedNode(id);
    bool flip=f.x+f.y>1.;
    vec2 w=flip?1.-f.yx:f;
    return packedNode(flip?id+ivec2(1):id)*(1.-w.x-w.y)
         + packedNode(id+ivec2(1,0))*w.x + packedNode(id+ivec2(0,1))*w.y;
  }
`;

const displace=/* glsl */`
  vec4 bed=snowNode(position.xz);
  vec2 xz=position.xz+uPackCentre.xy*.5;
  float fade;
  float compression=snowOffset(xz,bed.g,fade);
  bed.r-=compression+(bed.g+.14)*fade;
  vLoose=1.-smoothstep(0.,.52,fade);
  vec3 objectNormal=normalize(vec3(bed.b,1.,bed.a));
`;

/** One camera-local powder draw with a world-locked rolling height grid.
 * Refill only the rows and columns entering the cache. The GPU performs
 * sub-cell displacement against the existing pressure imprint. */
export class PowderLayer {
  readonly mesh:THREE.Mesh;
  private readonly centre=new THREE.Vector2();
  private readonly data:Float32Array;
  private readonly texture:THREE.DataTexture;
  private readonly outer:number;
  private readonly n:number;
  private readonly core:number;
  private cx=Infinity;
  private cz=Infinity;
  private count=0;

  constructor(private readonly t:TerrainField,mobile:boolean){
    const n=this.n=mobile?64:128;
    const core=this.core=mobile?8:12;
    const {geometry,outer}=lattice(n/2-3,core,mobile?2:6);
    this.outer=outer;
    this.data=new Float32Array(n*n*4);
    const texture=this.texture=new THREE.DataTexture(this.data,n,n,THREE.RGBAFormat,THREE.FloatType);
    geometry.addEventListener('dispose',()=>texture.dispose());
    const mat=terrainMaterial(t,mobile,'bank');
    const compile=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>mobile?'loose-mobile':'loose-desktop';
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      shader.uniforms.uPackGrid={value:texture};
      shader.uniforms.uPackCentre={value:this.centre};
      shader.uniforms.uPackWindow={value:t.cover!.window};
      shader.vertexShader=vertex+shader.vertexShader
        .replace('#include <beginnormal_vertex>',displace)
        .replace('#include <begin_vertex>','vec3 transformed=vec3(xz.x,bed.r,xz.y);');
    };
    this.mesh=new THREE.Mesh(geometry,mat);
    this.mesh.name='Powder';
    this.mesh.frustumCulled=false;
    this.mesh.receiveShadow=true;
    this.mesh.userData.inferred=true;
    this.mesh.visible=false;
  }

  private slot(i:number,j:number){
    const m=this.n-1;
    return 4*((i&m)+(j&m)*this.n);
  }

  private fill(x:number,z:number,w:number,h:number){
    const a=this.data,t=this.t;
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
      const k=this.slot(i,j);
      if(a[k+1]>0)this.count--;
      const depth=deposit(t,i,j);
      if(depth>0)this.count++;
      a[k]=snowTop(t,i,j,depth);
      a[k+1]=depth;
    }
  }

  private slopes(x:number,z:number,w:number,h:number){
    const a=this.data;
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
      const k=this.slot(i,j);
      a[k+2]=a[this.slot(i-1,j)]-a[this.slot(i+1,j)];
      a[k+3]=a[this.slot(i,j-1)]-a[this.slot(i,j+1)];
    }
  }

  update(eye:THREE.Vector3,enabled:boolean){
    const t=this.t,n=this.n,mesh=this.mesh;
    if(!enabled||!t.cover||eye.y-t.getBaseHeight(eye.x,eye.z)>n*.28){
      if(t.cover)t.cover.window.z=-1;
      mesh.visible=false;
      return;
    }
    const o=t.imprint.origin;
    const follow=(eye.x-o.x)**2+(eye.z-o.y)**2<(n*.095)**2;
    const focus=t.cover.window;
    focus.set(follow?o.x:eye.x,follow?o.y:eye.z,1/(n*.25-1.5)**2);
    const x=Math.round(focus.x)*2,z=Math.round(focus.y)*2;
    if(x!==this.cx||z!==this.cz){
      const dx=x-this.cx,dz=z-this.cz;
      const l=x-n/2,b=z-n/2;
      if(Math.abs(dx)>=n||Math.abs(dz)>=n){
        this.fill(l,b,n,n);
        this.slopes(l+1,b+1,n-2,n-2);
      }else{
        const i=dx>0?l+n-dx:l,j=dz>0?b+n-dz:b;
        if(dx)this.fill(i,b,Math.abs(dx),n);
        if(dz)this.fill(l,j,n,Math.abs(dz));
        if(dx)this.slopes(i-1,b+1,Math.abs(dx)+2,n-2);
        if(dz)this.slopes(l+1,j-1,n-2,Math.abs(dz)+2);
      }
      this.cx=x;this.cz=z;
      this.centre.set(x,z);
      this.texture.needsUpdate=true;
      let near=false;
      for(let j=z-this.core;j<=z+this.core&&!near;j++)for(let i=x-this.core;i<=x+this.core;i++){
        if(this.data[this.slot(i,j)+1]>0){near=true;break;}
      }
      mesh.geometry.setDrawRange(0,near?mesh.geometry.index!.count:this.outer);
      // With a dry centre the piste rejects the distant skirt in early Z.
      // When buried in powder draw that surface first to hide the DEM.
      mesh.renderOrder=this.data[this.slot(x,z)+1]>.15?-1:1;
    }
    mesh.visible=this.count>0;
  }
}

/** Attach to the existing ring buffer. Store the loose layer under each
 * new vertex once, so old segments keep their relief as the view moves. */
export class PowderTracks {
  private readonly depth:THREE.BufferAttribute;
  constructor(private t:TerrainField,geo:THREE.BufferGeometry){
    this.depth=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count),1);
    geo.setAttribute('looseDepth',this.depth.setUsage(THREE.DynamicDrawUsage));
  }

  patch(shader:THREE.WebGLProgramParametersWithUniforms){
    const t=this.t;
    if(!t.cover)return;
    shader.uniforms.uPackWindow={value:t.cover.window};
    shader.uniforms.uCutMap={value:t.imprint.field};
    shader.uniforms.uCutOrigin={value:t.imprint.origin};
    shader.vertexShader=snowOffset+'attribute float looseDepth;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if(looseDepth>0.){
          float fade;
          float compression=snowOffset(position.xz,looseDepth,fade);
          transformed.y-=min(looseDepth,compression+(looseDepth+.14)*fade);
        }`);
  }

  sync(p:THREE.BufferAttribute,start:number,count:number){
    const t=this.t;
    if(!t.cover)return;
    let dirty=false;
    for(let k=start;k<start+count;k++){
      const x=p.getX(k),z=p.getZ(k);
      let h=0;
      if(t.cover.groomed(x,z)<=.94 || !t.cover.banks.clear(x,z,0)){
        const base=t.getBaseHeight(x,z);
        h=powderSupport(t,x,z,base)-base;
      }
      if(h===0&&this.depth.getX(k)===0)continue;
      this.depth.setX(k,h);
      dirty=true;
    }
    if(dirty)this.depth.needsUpdate=true;
  }
}
