// Run after build_rider_kit.py. meshoptimizer is installed with @types/three.
// The GLB stays standard and complete. This small optional sidecar contains
// only index subsets. A missing or stale file leaves the full asset intact.
import {readFileSync,writeFileSync} from 'node:fs';
import {MeshoptSimplifier as M} from 'meshoptimizer';
await M.ready;
const b=readFileSync('public/models/rider_kit.glb'), end=b.readUInt32LE(12)+20;
const {meshes,accessors,bufferViews}=JSON.parse(b.subarray(20,end));
function attr(index){
  const a=accessors[index],v=bufferViews[a.bufferView];
  if(v.byteStride||![5123,5126].includes(a.componentType))throw Error('Unexpected rider attribute');
  const T=a.componentType===5123?Uint16Array:Float32Array;
  return new T(b.buffer,b.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
}
const metadata={},parts=[];
for(const m of meshes){
  if(m.primitives.length!==1||['GoggleLens','Enamel'].includes(m.name))continue;
  const p=m.primitives[0],xyz=attr(p.attributes.POSITION),ix=Uint32Array.from(attr(p.indices));
  const scale=M.getScale(xyz,3);
  let fingerprint=2166136261;
  for(const id of ix)fingerprint=Math.imul(fingerprint^id,16777619);
  const lengths=[];
  for(const tolerance of [.0037]){
    const [indices,error]=M.simplify(ix,xyz,3,Math.floor(ix.length/21)*3,tolerance/scale);
    if(error*scale>tolerance||!indices.length||indices.length%3)throw Error(m.name);
    lengths.push(indices.length);
    parts.push(Buffer.from(Uint16Array.from(indices).buffer));
  }
  metadata[m.name]=[fingerprint,xyz.length/3,...lengths];
  console.log(m.name,ix.length/3,'->',lengths.map(x=>x/3).join(' / '));
}
const header=Buffer.from(JSON.stringify(metadata));
if(header.length>=1024)throw Error('Index header overflow');
writeFileSync('public/models/rider_lod.bin',Buffer.concat([header,Buffer.alloc(1024-header.length,32),...parts]));
