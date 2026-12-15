// Run after build_crowd.py. Keep the same vertex IDs for all seven morphs.
// Accept a reduction only if every posed point remains close to its surface.
import {readFileSync,writeFileSync} from 'node:fs';
import {MeshoptSimplifier as M} from 'meshoptimizer';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Triangle,Vector3} from 'three';
await M.ready;
const header=[],payload=[];
const base=process.argv[2]??'public/models';
function poseError(g,indices,ids){
  const p=g.attributes.position;
  const keep=new Set(indices),closest=new Vector3(),tri=new Triangle(),delta=new Vector3();
  let max=0;
  for(const key of [null,...g.morphAttributes.position]){
    const points=Array.from({length:p.count},(_,i)=>{
      const q=new Vector3().fromBufferAttribute(p,i);
      return key?q.add(delta.fromBufferAttribute(key,i)):q;
    });
    for(const i of ids)if(!keep.has(i)){
      const q=points[i];
      let min=Infinity;
      for(let k=0;k<indices.length;k+=3){
        tri.set(points[indices[k]],points[indices[k+1]],points[indices[k+2]]);
        const d=tri.closestPointToPoint(q,closest).distanceToSquared(q);
        min=Math.min(min,d);
        if(min<=max)break;
      }
      max=Math.max(min,max);
    }
  }
  return Math.sqrt(max);
}
// Meshoptimizer fits the neutral geometry. A single bad elbow in a
// different morph then rejects the simplification of the whole parka.
// For these continuous shells, perform local collapses on the original
// vertices. Keep the link, winding and open colour borders in every pose.
function trimShell(g,chunk,limit){
  const xyz=g.attributes.position;
  const poses=[null,...g.morphAttributes.position].map(key=>{
    const points=[];
    for(const i of new Set(chunk)){
      const p=new Vector3().fromBufferAttribute(xyz,i);
      points[i]=key?p.add(new Vector3().fromBufferAttribute(key,i)):p;
    }
    return points;
  });
  const nf=new Vector3(),nt=new Vector3(),a=new Vector3(),b=new Vector3();
  const groups=new Map(),tri=new Triangle(),hit=new Vector3();
  for(let i of chunk)groups.set(i,[i]);
  let ix=chunk;
  for(let pass=0;pass<26;pass++){
    const links=new Map(),edges=new Map(),fan=new Map();
    for(const i of groups.keys()){links.set(i,new Set());fan.set(i,[]);}
    const key=(i,j)=>Math.min(i,j)*65536+Math.max(i,j);
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const v=ix[i+j],u=ix[i+(j+1)%3],w=ix[i+(j+2)%3];
      links.get(v).add(u);links.get(u).add(v);
      fan.get(v).push([u,w]);
      const k=key(v,u);
      edges.set(k,(edges.get(k)??0)+1);
    }
    const todo=[];
    for(const [v,adj] of links){
      if(adj.size!==fan.get(v).length||[...adj].some(u=>edges.get(key(u,v))!==2))continue;
      next:for(const u of adj){
        if([...adj].filter(w=>links.get(u).has(w)).length!==2)continue;
        let worst=0;
        const stay=fan.get(v).filter(f=>!f.includes(u));
        for(const p of poses){
          const span=p[v].distanceToSquared(p[u]);
          if(span>.125**2)continue next;
          let error=0;
          for(const [l,r] of stay){
            nf.crossVectors(a.subVectors(p[l],p[v]),b.subVectors(p[r],p[v]));
            nt.crossVectors(a.subVectors(p[l],p[u]),b.subVectors(p[r],p[u]));
            if(nt.dot(nf)<=.11*Math.sqrt(nt.lengthSq()*nf.lengthSq()))continue next;
          }
          for(const id of groups.get(v)){
            let min=Infinity;
            for(const [l,r] of stay){
              tri.set(p[u],p[l],p[r]);
              min=Math.min(min,tri.closestPointToPoint(p[id],hit).distanceToSquared(p[id]));
            }
            error=Math.max(error,min);
          }
          if(error>limit**2)continue next;
          worst=Math.max(worst,error+span*.018);
        }
        todo.push({v,u,worst});
      }
    }
    todo.sort((a,b)=>a.worst-b.worst);
    const skip=new Set(),merge=new Map();
    for(const {v,u} of todo){
      if(skip.has(v)||skip.has(u))continue;
      groups.get(u).push(...groups.get(v));
      groups.delete(v);
      merge.set(v,u);
      for(const id of [v,u]){
        skip.add(id);
        links.get(id).forEach(i=>skip.add(i));
      }
    }
    if(!merge.size)break;
    const result=[];
    for(let j=0;j<ix.length;j+=3){
      const [a,b,c]=ix.slice(j,j+3).map(i=>merge.get(i)??i);
      if(a!==b&&b!==c&&a!==c)result.push(a,b,c);
    }
    ix=result;
    if(ix.length<=.164*chunk.length)break;
  }
  return ix;
}
for(const style of ['ski','snowboard']){
  const file=readFileSync(base+'/npc_'+style+'.glb');
  const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  scene.traverse(({geometry:g,material:m})=>{
    if(!g)return;
    const xyz=g.attributes.position.array,ix=Uint32Array.from(g.index.array);
    if(xyz.length/3>=65536||g.morphAttributes.position.length!==7)throw Error(style);
    const scale=M.getScale(xyz,3);
    let hash=2166136261;
    for(const id of ix)hash=Math.imul(hash^id,16777619);
    // Components include very thin ski edges, straps and poles. Reduce
    // each independently, so a lost tip cannot collapse an entire pole.
    const group=Array.from({length:xyz.length/3},(_,i)=>i);
    function root(i){while(group[i]!==i)i=group[i];return i;}
    for(let k=0;k<ix.length;k+=3){
      const r=root(ix[k]);
      group[root(ix[k+1])]=r;group[root(ix[k+2])]=r;
    }
    const chunks=new Map();
    for(const i of ix){
      const r=root(i);
      if(!chunks.has(r))chunks.set(r,[]);
      chunks.get(r).push(i);
    }
    const result=[],trim=[];
    let max=0;
    for(const chunk of chunks.values()){
      const ids=new Set(chunk);
      // A shadow-map texel spans about 6 mm in the local cascade.
      // The general clothing tolerance could erase a 14 mm pole shaft.
      const ys=Array.from(ids,i=>xyz[3*i+1]);
      const shaft=ids.size<32&&Math.max(...ys)-Math.min(...ys)>.56;
      if(ids.size>260&&m.name.includes('Jacket')){
        let smaller;
        for(const budget of [.023,.017,.013]){
          const trimmed=trimShell(g,chunk,budget);
          const error=poseError(g,trimmed,ids);
          if(error<.038){
            smaller=trimmed;
            max=Math.max(error,max);
            break;
          }
        }
        if(smaller){
          result.push(...smaller);
          continue;
        }
      }
      for(const tol of shaft?[0]:[.035,.034,.033,.032,.031,.030,.029,.028,.026,.024,.022,.021,.018,.015,.012,0]){
        const indices=tol&&ids.size>10?M.simplify(Uint32Array.from(chunk),xyz,3,
          Math.max(12,Math.floor(chunk.length/21)*3),tol/scale)[0]:chunk;
        if(!indices.length||indices.length%3)continue;
        const error=poseError(g,indices,ids);
        if(!(error<.038))continue;
        // Separate hardware, finger segments and visor trim from the
        // silhouette. The local light uses the complete uncut pose.
        const span=[0,1,2].map(axis=>{
          const row=Array.from(ids,i=>xyz[i*3+axis]);
          return Math.max(...row)-Math.min(...row);
        }).sort((a,b)=>b-a);
        const small=span[0]<.158 || (span[1]<.045 && span[0]<.42);
        (small?trim:result).push(...indices);
        max=Math.max(max,error);
        break;
      }
    }
    const cast=result.length;
    result.push(...trim);
    console.log(style,m.name,ix.length/3,'->',result.length/3,'caster',cast/3,'max',Math.round(max*1000),'mm');
    header.push([hash,xyz.length/3,result.length,cast]);
    payload.push(Buffer.from(Uint16Array.from(result).buffer));
  });
}
const data=Buffer.from(JSON.stringify(header));
if(data.length>=256||header.length!==4)throw Error('Unexpected guest geometry');
writeFileSync(base+'/guest_lod.bin',Buffer.concat([data,Buffer.alloc(256-data.length,32),...payload]));
