import * as THREE from 'three';
import type {Part} from './SceneDetail';

// fitGuest leaves a gap between depth scales so rounding cannot switch
// the pack. Use the same test for both light cameras and the visible rig.
export function patchGuestPack(shader:THREE.WebGLProgramParametersWithUniforms){
  shader.vertexShader='attribute float _touring;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
    #include <project_vertex>
    #ifdef USE_INSTANCING
      if(_touring>.5&&dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)<1.)
        gl_Position=vec4(2.,2.,2.,1.);
    #endif`);
}

export function guestDepth(local=false){
  const mat=new THREE.MeshDepthMaterial(local?
    {colorWrite:false,side:THREE.DoubleSide}:{depthPacking:THREE.RGBADepthPacking});
  mat.onBeforeCompile=patchGuestPack;
  return mat;
}

/** Additional index sets address the original pose and gesture vertices. Verify the
 * model pair before allocating a new draw, including on stale caches. */
export function guestDetail(parts:Part[],bytes?:ArrayBuffer):Part[]|undefined{
  if(!bytes||bytes.byteLength<256||bytes.byteLength%2)return;
  try{
    const records:number[][]=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,0,256)));
    const map=new Map<number,{count:number;ix:Uint16Array;cast:number}>();
    let start=256;
    for(const [hash,count,length,cast=length] of records){
      if(!Number.isSafeInteger(cast)||cast<=0||cast>length||cast%3)return;
      if(!Number.isSafeInteger(length)||length<=0||length%3)return;
      const ix=new Uint16Array(bytes,start,length);
      if(ix.some(n=>n>=count))return;
      map.set(hash,{count,ix,cast});start+=2*length;
    }
    if(start!==bytes.byteLength)return;
    const compact:Part[]=[];
    for(const {geo,mat} of parts){
      let hash=2166136261;
      if(!geo.index)return;
      for(const id of geo.index.array)hash=Math.imul(hash^id,16777619);
      const reduced=map.get(hash);
      if(!reduced||reduced.count!==geo.attributes.position.count)return;
      const g=new THREE.BufferGeometry();
      for(const [k,a] of Object.entries(geo.attributes))g.setAttribute(k,a);
      g.morphAttributes=geo.morphAttributes;
      g.morphTargetsRelative=geo.morphTargetsRelative;
      g.setIndex(new THREE.BufferAttribute(reduced.ix,1));
      g.userData.sunIndices=reduced.cast;
      compact.push({geo:g,mat});
    }
    return compact;
  }catch{return;}
}

/**
 * One Hermite split for nearby moving guests. Apply the same subdivision
 * stencil to the base and to each absolute pose before converting back to
 * glTF's relative targets. Every pose therefore keeps its original contact
 * vertices. The other instances continue to draw the compact Blender mesh.
 */
export function roundGuest(g:THREE.BufferGeometry){
  const {position,normal,color}=g.attributes;
  const faces=g.index!;
  const edges=new Map<number,number>();
  const ends:number[]=[];
  const nv=position.count;
  function split(i:number,j:number){
    if(i>j){const k=i;i=j;j=k;}
    const k=i*nv+j;
    let mid=edges.get(k);
    if(mid!==undefined)return mid;
    mid=nv+ends.length/2;
    ends.push(i,j);
    edges.set(k,mid);
    return mid;
  }
  const index=new Uint32Array(faces.count*4);
  for(let i=0;i<faces.count;i+=3){
    const a=faces.getX(i),b=faces.getX(i+1),c=faces.getX(i+2);
    const x=split(a,b),y=split(b,c),z=split(c,a);
    index.set([a,x,z,x,b,y,z,y,c,x,y,z],i*4);
  }
  const count=nv+ends.length/2;
  const out=new THREE.BufferGeometry();
  out.setIndex(new THREE.BufferAttribute(count>65535?index:Uint16Array.from(index),1));
  const flags=g.attributes._touring;
  if(flags){
    const bag=new Float32Array(count);
    for(let i=0;i<nv;i++)bag[i]=flags.getX(i);
    for(let j=0;j<ends.length;j+=2)bag[nv+j/2]=bag[ends[j]];
    out.setAttribute('_touring',new THREE.BufferAttribute(bag,1));
  }
  // Preserve the glTF colour arity. Repacking opaque RGBA into RGB
  // selected a different Three.js program on the first close pass.
  // Keep four shorts or three floats so every stride is word aligned.
  const channels=color.itemSize;
  const tint=new Uint16Array(count*channels);
  for(let i=0;i<nv;i++){
    const k=i*channels;
    tint[k]=Math.round(color.getX(i)*65535);
    tint[k+1]=Math.round(color.getY(i)*65535);
    tint[k+2]=Math.round(color.getZ(i)*65535);
    if(channels===4)tint[k+3]=Math.round(color.getW(i)*65535);
  }
  for(let i=nv;i<count;i++){
    const a=ends[(i-nv)*2],b=ends[(i-nv)*2+1];
    for(let k=0;k<channels;k++)
      tint[channels*i+k]=(tint[channels*a+k]+tint[channels*b+k]+1)>>1;
  }
  out.setAttribute('color',channels===4?new THREE.BufferAttribute(tint,4,true):
    new THREE.BufferAttribute(Float32Array.from(tint,x=>x/65535),3));
  const curve=new Float32Array(count);
  // Fade the Hermite bulge back to the coarse chord before the index
  // switch. Project along the split normal so the correction follows turns.
  g.setAttribute('guestCurve',new THREE.BufferAttribute(new Float32Array(nv),1));
  out.setAttribute('guestCurve',new THREE.BufferAttribute(curve,1));
  const pa=new THREE.Vector3(),pb=pa.clone(),na=pa.clone(),nb=pa.clone(),d=pa.clone(),temp=pa.clone();
  const pos:THREE.BufferAttribute[]=[],normals:THREE.BufferAttribute[]=[];
  for(let layer=-1;layer<(g.morphAttributes.position?.length??0);layer++){
    const p=new Float32Array(count*3),n=new Float32Array(count*3);
    for(let i=0;i<nv;i++){
      pa.fromBufferAttribute(position,i);
      na.fromBufferAttribute(normal,i);
      if(layer!==-1){
        pa.add(temp.fromBufferAttribute(g.morphAttributes.position[layer],i));
        na.add(temp.fromBufferAttribute(g.morphAttributes.normal[layer],i));
      }
      pa.toArray(p,i*3);
      na.normalize().toArray(n,i*3);
    }
    for(let k=0;k<ends.length;k+=2){
      const a=ends[k]*3,b=ends[k+1]*3,j=(nv+k/2)*3;
      pa.fromArray(p,a);pb.fromArray(p,b);
      na.fromArray(n,a);nb.fromArray(n,b);
      d.subVectors(pb,pa);
      const u=.124*THREE.MathUtils.smoothstep(na.dot(nb),.28,.92)*
        (1-THREE.MathUtils.smoothstep(d.lengthSq(),.0121,.038));
      temp.copy(na).multiplyScalar(-u*na.dot(d)).addScaledVector(nb,u*nb.dot(d));
      pa.lerp(pb,.5).add(temp).toArray(p,j);
      if(na.dot(nb)>-.996)na.add(nb).normalize();
      if(layer===-1)curve[j/3]=temp.dot(na);
      na.toArray(n,j);
    }
    if(layer!==-1)for(let k=0;k<p.length;k++){
      p[k]-=pos[0].array[k];
      n[k]-=normals[0].array[k];
    }
    pos.push(new THREE.BufferAttribute(p,3));
    normals.push(new THREE.BufferAttribute(n,3));
  }
  out.setAttribute('position',pos.shift()!);
  out.setAttribute('normal',normals.shift()!);
  out.morphTargetsRelative=true;
  out.morphAttributes.position=pos;
  out.morphAttributes.normal=normals;
  return out;
}
