import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { deposit, powderSupport, snowTop } from './SnowCover';
import { bootPocket } from './PowderContact';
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
  // Concentric world-aligned rings. The outer 2 m grid buys range
  // without quadrupling the terrain draw. Each transition has a fan
  // on the coarse side with exactly the same vertices as the finer side.
  function ring(radius:number,inner:number,step:number,parts:number){
    const s=step*split;
    for(let j=-radius;j<radius;j+=step)for(let i=-radius;i<radius;i+=step){
      if(i>=-inner&&i<inner&&j>=-inner&&j<inner)continue;
      const x=i*split,z=j*split;
      const left=i===inner&&j>=-inner&&j<inner,right=i===-inner-step&&j>=-inner&&j<inner;
      const top=j===inner&&i>=-inner&&i<inner,bottom=j===-inner-step&&i>=-inner&&i<inner;
      if(!(left||right||top||bottom)){quad(x,z,s);continue;}
      const mid=point(x+s/2,z+s/2);
      const fan=(a:number,b:number,u:number,v:number,fine:boolean)=>{
        const delta=fine?s/parts:s;
        for(let k=0;k<s;k+=delta)
          indices.push(point(a+u*k,b+v*k),point(a+u*(k+delta),b+v*(k+delta)),mid);
      };
      fan(x,z,0,1,left);
      fan(x,z+s,1,0,bottom);
      fan(x+s,z+s,0,-1,right);
      fan(x+s,z,-1,0,top);
    }
  }
  const mobile=split===2;
  const mid=mobile?36:72,near=mobile?16:36;
  ring(radius,mid,4,2);
  ring(mid,near,2,2);
  ring(near,core,1,split);
  const outer=indices.length;
  for(let j=-core*split;j<core*split;j++)for(let i=-core*split;i<core*split;i++)quad(i,j,1);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setIndex(indices);
  return {geometry,outer};
}

// Keep the live cut and the old track ribbon on complementary fades.
const windowGLSL=/* glsl */`
  uniform vec3 uCutOrigin,uPackWindow;
  float packFade(vec2 xz){
    vec2 delta=xz-uPackWindow.xy;
    float rim=dot(delta,delta)*uPackWindow.z;
    return uPackWindow.z<0.?1.:smoothstep(.76,.966,rim);
  }
`;

const vertex=/* glsl */`
  ${windowGLSL}
  ${bootPocket}
  uniform sampler2D uCutMap;
  float snowOffset(vec2 xz,float depth){
    vec2 rel=xz-uCutOrigin.xy;
    float edge=max(abs(rel.x),abs(rel.y))*uCutOrigin.z;
    if(edge>=.49 || depth<=0.)return 0.;
    vec4 field=textureLod(uCutMap,xz*uCutOrigin.z,0.);
    float cut=128.-255.*field.r;
    float lag=smoothstep(.38,1.42,dot(rel,rel))*(1.-smoothstep(.35,.49,edge));
    // Floor is stored premultiplied. Let drifted snow fill a hollow
    // as well as pressing down high spots without cutting below grade.
    float floorWeight=clamp(cut/112.,0.,1.);
    return lag*(cut>0. ? depth*floorWeight-min(field.a,floorWeight)
                       : min(.206,.83*depth)*cut*(2./255.));
  }
  uniform sampler2D uPackGrid;
  uniform vec2 uPackCentre;
  varying vec3 vDeposit;
  vec4 packedNode(ivec2 id,out float shape){
    vec4 bed=texelFetch(uPackGrid,id & (textureSize(uPackGrid,0)-1),0);
    shape=fract(bed.b)*2.-1.;
    bed.b=floor(bed.b)*(1./2048.);
    return bed;
  }
  vec4 snowNode(vec2 relative,out float shape){
    vec2 uv=relative*2.;
    ivec2 id=ivec2(floor(uv))+ivec2(uPackCentre.xy);
    vec2 f=fract(uv);
    if(f.x+f.y<.00001)return packedNode(id,shape);
    bool flip=f.x+f.y>1.;
    vec2 w=flip?1.-f.yx:f;
    float h0,h1,h2;
    vec4 a=packedNode(flip?id+ivec2(1):id,h0);
    vec4 b=packedNode(id+ivec2(1,0),h1);
    vec4 c=packedNode(id+ivec2(0,1),h2);
    shape=h0*(1.-w.x-w.y)+h1*w.x+h2*w.y;
    return a*(1.-w.x-w.y)+b*w.x+c*w.y;
  }
`;

const displace=/* glsl */`
  float shape;
  vec4 bed=snowNode(position.xz,shape);
  vec2 xz=position.xz+uPackCentre.xy*.5;
  float fade=packFade(xz);
  float compression=snowOffset(xz,bed.g);
  // Suppress sub-grid wind detail as the ring spacing doubles.
  float range2=dot(position.xz,position.xz);
  float coarse=smoothstep(196.,484.,range2)+smoothstep(900.,1444.,range2);
  bed.r-=compression+(bed.g+.14)*fade+shape*.081*coarse*smoothstep(.08,.25,bed.g);
  settleBoots(xz,bed,shape);
  shape*=1.-.29*coarse;
  vDeposit=vec3(1.-smoothstep(0.,.55,fade),shape,bed.g);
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
    const n=this.n=256;
    const core=this.core=mobile?8:12;
    const {geometry,outer}=lattice(n/2-4,core,mobile?2:6);
    this.outer=outer;
    this.data=new Float32Array(n*n*4);
    const texture=this.texture=new THREE.DataTexture(this.data,n,n,THREE.RGBAFormat,THREE.FloatType);
    texture.needsUpdate=true; // Reserve storage before the first ground-level view.
    geometry.addEventListener('dispose',()=>texture.dispose());
    const mat=terrainMaterial(t,mobile,'bank');
    const compile=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>mobile?'loose-mobile':'loose-desktop';
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      shader.uniforms.uFoot={value:t.cover!.contact.foot};
      shader.uniforms.uRidePlane={value:t.cover!.contact.plane};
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
      const slope=a[this.slot(i-1,j)]-a[this.slot(i+1,j)];
      // The 1.5 m neighbourhood measures relative openness, including
      // on steep slopes. Pack it into the fractional part of slope X
      // to avoid a second texture, sampler and full-grid upload.
      const mean=.125*(a[this.slot(i-3,j)+1]+a[this.slot(i+3,j)+1]
                      +a[this.slot(i,j-3)+1]+a[this.slot(i,j+3)+1]
                      +a[this.slot(i-2,j-2)+1]+a[this.slot(i+2,j-2)+1]
                      +a[this.slot(i-2,j+2)+1]+a[this.slot(i+2,j+2)+1]);
      const contrast=Math.max(-.94,Math.min(.94,3.6*(a[k+1]-mean)));
      a[k+2]=Math.round(slope*2048)+.5+.5*contrast;
      a[k+3]=a[this.slot(i,j-1)]-a[this.slot(i,j+1)];
    }
  }

  update(eye:THREE.Vector3,enabled:boolean){
    const t=this.t,n=this.n,mesh=this.mesh;
    if(!enabled||!t.cover||eye.y-t.getBaseHeight(eye.x,eye.z)>42){
      if(t.cover)t.cover.window.z=-1;
      mesh.visible=false;
      return;
    }
    const o=t.imprint.origin;
    const follow=(eye.x-o.x)**2+(eye.z-o.y)**2<144;
    const focus=t.cover.window;
    focus.set(follow?o.x:eye.x,follow?o.y:eye.z,1/(n*.25-2)**2);
    const x=Math.round(focus.x*.5)*4,z=Math.round(focus.y*.5)*4;
    if(x!==this.cx||z!==this.cz){
      const dx=x-this.cx,dz=z-this.cz;
      const l=x-n/2,b=z-n/2;
      if(Math.abs(dx)>=n||Math.abs(dz)>=n){
        this.fill(l,b,n,n);
        this.slopes(l+3,b+3,n-6,n-6);
      }else{
        const i=dx>0?l+n-dx:l,j=dz>0?b+n-dz:b;
        if(dx)this.fill(i,b,Math.abs(dx),n);
        if(dz)this.fill(l,j,n,Math.abs(dz));
        if(dx)this.slopes(i-3,b+3,Math.abs(dx)+6,n-6);
        if(dz)this.slopes(l+3,j-3,n-6,Math.abs(dz)+6);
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
    shader.uniforms.uCutOrigin={value:t.imprint.origin};
    const weight='varying float vTrackWeight;\n';
    shader.vertexShader=windowGLSL+weight+'attribute float looseDepth;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vTrackWeight=1.;
        if(looseDepth>0.){
          // Only the displaced surface draws the live trench. Applying
          // another cut to the narrow edge and chip triangles made fins.
          vec2 d=abs(position.xz-uCutOrigin.xy)*uCutOrigin.z;
          float old=smoothstep(.35,.49,max(d.x,d.y));
          vTrackWeight=mix(1.,old,smoothstep(.012,.104,looseDepth));
          transformed.y-=min(looseDepth,(looseDepth+.14)*packFade(position.xz));
        }`);
    shader.fragmentShader=weight+shader.fragmentShader.replace('#include <alphatest_fragment>',
      'diffuseColor.a*=vTrackWeight;\n#include <alphatest_fragment>');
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
