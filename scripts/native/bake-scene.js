import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
async function save(name,buffer){
 const raw=new Uint8Array(buffer);
 for(let i=0;i<raw.length;i+=262144){
  let part='';
  for(let k=i;k<Math.min(i+262144,raw.length);k+=16384)part+=String.fromCharCode(...raw.subarray(k,k+16384));
  await window.savePart(name,btoa(part),!i);
 }
}
export async function bakeTerrain(e,site){
 const t=e.terrain, n=t.meshSegs, sub=t.pisteSurface?.split||4, size=t.meta.worldSize;
 if(n<128||n>640||sub>5)throw Error('Unexpected terrain resolution');
 const base=(n+1)**2, patches=[];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const key=j*(n+1)+i;
   if(t.pisteSurface && t.pisteSurface.offset[key]>=0)patches.push(key);
 }
 const total=base+patches.length*(sub+1)**2;
 const data=new ArrayBuffer(16+patches.length*4+total*6);
 new Uint32Array(data,0,4).set([n,sub,patches.length,total]);
 new Uint32Array(data,16,patches.length).set(patches);
 const height=new Float32Array(data,16+patches.length*4,total);
 const cover=new Uint8Array(data,16+patches.length*4+total*4);
 let index=0;
 function sample(u,v){
   const x=size*(u/n-.5),z=size*(v/n-.5);
   height[index]=t.getHeight(x,z);
   if(!Number.isFinite(height[index]))throw Error('Bad terrain sample');
   cover[index*2]=Math.min(255,Math.round(255*t.samplePisteMask(x,z)));
   cover[index*2+1]=Math.min(255,Math.round(255*t.sampleSplat(x,z)[2]));
   index++;
 }
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)sample(i,j);
 for(const key of patches){
   const i=key%(n+1),j=Math.floor(key/(n+1));
   for(let y=0;y<=sub;y++)for(let x=0;x<=sub;x++)sample(i+x/sub,j+y/sub);
 }
 console.log(site,size,n,sub,total,data.byteLength);
 await save(site+'_surface.bin',data);
 const buildings=e.collisions.structures.map(b=>[b.x,b.z,b.c,b.s,b.w,b.d,b.top,b.owner]);
 await save(site+'_footprints.json',new TextEncoder().encode(JSON.stringify({buildings})).buffer);
}
export async function bake(e,site){
 const c=e.character;
 const rb=e.resortBuilder;
 const exporter=new GLTFExporter();
 async function write(name,node){
   const bytes=await exporter.parseAsync(node,{binary:true,onlyVisible:false,maxTextureSize:1024});
   if(bytes.byteLength>32*1024*1024)throw Error('Asset too large '+name);
   console.log(name,bytes.byteLength);
   await save(name+'.glb',bytes);
 }
 if(site==='jiangjunshan')for(const style of ['ski','snowboard']){
   e.setRideStyle(style);c.setVisible(true);c.setFirstPersonMode(false);
   c.container.position.set(0,0,0);
   const rig=style==='ski'?c.skierRig:c.boarderRig;
   const parts=[];
   c.trickGroup.traverseVisible(o=>{if(o.isMesh)parts.push(o)});
   function pose(edge,tuck,brake,air){
     for(let frame=0;frame<52;frame++)c.update({
        dt:1/40, elapsed:10+frame/40, speedMs:16,verticalVel:0,slopeChangeRate:0,
        edgeAngle:edge,steerInput:edge,tucking:tuck,braking:brake,ollieCharge:0,
        technique:'carve',airborne:air,airHeight:air?1:0,airTime:.4,airFlipPitch:0,airSpinYaw:0,
        grabbing:false,grabVariant:0,grinding:false,buttering:0,butterSpinYaw:0,wipedOut:false,
        wipeoutTime:0,landingImpact:0,slopeNormal:new T.Vector3(0,1,0),headingRad:0,preferredStance:'regular'
     });
     const bones=rig.sharedSkeleton.bones.map((_,i)=>new T.Matrix4().fromArray(rig.boneUniformData,16*i));
     const local=c.container.matrixWorld.clone().invert();
     const geometries=parts.map(o=>{
        const g=o.geometry, a=g.attributes, p=a.position, mat=o.material;
        const dst=new T.BufferGeometry(), coords=new Float32Array(p.count*3), colors=new Float32Array(p.count*3);
        const model=local.clone().multiply(o.matrixWorld);
        const point=new T.Vector3(), temp=new T.Vector3(), result=new T.Vector3();
        const tint=new T.Color();
        for(let i=0;i<p.count;i++){
          point.fromBufferAttribute(p,i);
          if(o.isSkinnedMesh){
            result.set(0,0,0);
            for(let k=0;k<4;k++){
              const w=a.skinWeight.getComponent(i,k);
              if(w)result.addScaledVector(temp.copy(point).applyMatrix4(bones[a.skinIndex.getComponent(i,k)]),w);
            }
            point.copy(result);
          }
          point.applyMatrix4(model).toArray(coords,3*i);
          tint.copy(mat.color);
          if(mat.vertexColors && a.color)tint.multiply(new T.Color().fromBufferAttribute(a.color,i));
          tint.toArray(colors,3*i);
        }
        dst.setAttribute('position',new T.BufferAttribute(coords,3));
        dst.setAttribute('color',new T.BufferAttribute(colors,3));
        // Full topology for every pose. Ignore auxiliary LOD index blocks.
        const start=g.drawRange.start;
        const end=Math.min(start+g.drawRange.count,g.index?.count??p.count);
        dst.setIndex(g.index?Array.from(g.index.array.subarray(start,end)):Array.from({length:end-start},(_,i)=>i+start));
        dst.computeVertexNormals();
        return dst;
     });
     return mergeGeometries(geometries);
   }
   const rest=pose(0,false,0,false);
   rest.computeBoundingBox();
   console.log(style,rest.attributes.position.count,JSON.stringify(rest.boundingBox));
   const poses=[pose(.52,false,0,false),pose(-.52,false,0,false),pose(0,true,0,false),pose(0,false,1,false),pose(0,false,0,true)];
   for(const name of ['position','normal'])rest.morphAttributes[name]=poses.map((p,i)=>{
     if(p.attributes.position.count!==rest.attributes.position.count)throw Error('Topology changed');
     const attr=p.attributes[name];
     attr.name=['right','left','tuck','brake','air'][i];return attr;
   });
   const rider=new T.Mesh(rest,new T.MeshStandardMaterial({vertexColors:true,roughness:.61,side:T.DoubleSide}));
   rider.name=style;
   await write('athlete_'+style,rider);
 }
 const district=rb.jjLandmarks?.group || rb.jilin?.group;
 if(!district)throw Error('Landmarks unavailable: '+site);
 district.updateMatrixWorld(true);
 const result=new T.Group(), materials=new Map(), converted=new Map();
 // The cedar and stone generator uses raw linear RGBA rather than an HTML image.
 function finishMap(map) {
   if(!map?.image)return null;
   if(map.image instanceof HTMLCanvasElement || map.image instanceof HTMLImageElement || map.image instanceof ImageBitmap)return map;
   if(!map.isDataTexture || map.format!==T.RGBAFormat || map.type!==T.UnsignedByteType)return null;
   if(converted.has(map))return converted.get(map);
   const {width,height,data}=map.image;
   const canvas=document.createElement('canvas');
   canvas.width=width;canvas.height=height;
   const rgba=new Uint8ClampedArray(data);
   for(let i=0;i<rgba.length;i++)if(i%4!==3){
     const v=rgba[i]/255;
     rgba[i]=255*(v<.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);
   }
   canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
   const tex=new T.CanvasTexture(canvas);
   tex.wrapS=map.wrapS;tex.wrapT=map.wrapT;tex.flipY=map.flipY;
   tex.colorSpace=T.SRGBColorSpace;
   converted.set(map,tex);
   return tex;
 }
 district.traverse(o=>{
   if(!o.isMesh || o.isInstancedMesh || o.material.opacity<.5 || o.material.isShaderMaterial)return;
   let mat=materials.get(o.material);
   if(!mat){
     const m=o.material;
     const glass=/glass/i.test(m.name);
     const map=finishMap(m.map);
     mat=new T.MeshStandardMaterial({color:glass?0x456581:m.color,vertexColors:m.vertexColors,roughness:m.roughness??.8,metalness:m.metalness??0,
       map,side:T.DoubleSide,transparent:false,alphaTest:m.transparent?.4:0});
     materials.set(m,mat);
   }
   const geometry=o.geometry.clone();
   if(o.material.map?.isDataTexture && geometry.attributes.uv){
     const uv=geometry.attributes.uv;
     const {x,y}=o.material.map.repeat;
     for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*x,uv.getY(i)*y);
   }
   for(const label of Object.keys(geometry.attributes))if(!['position','normal','uv','color'].includes(label))geometry.deleteAttribute(label);
   const mesh=new T.Mesh(geometry,mat);
   mesh.applyMatrix4(o.matrixWorld);
   result.add(mesh);
 });
 await write(site+'_landmarks',result);
 const {landmarkViews}=await import('/src/engine/LandmarkViews.ts');
 const views=landmarkViews[site]??[
    ['base','A 区雪具大厅',545.55,-1118.77,6,-5,8,54],
    ['summit','光明顶夕阳观景大厅',1224.38,128.85,6,33,37,48],
    ['south','B 区雪具大厅',-556.5,2259.6,7,-56,19,42]
 ];
 // Additional clearance on the native triangulation.
 if(site==='jl_songhuahu')views.find(row=>row[0]==='stage').splice(5,3,30,7,-15);
 const terrain=new Float32Array(views.length*81*81);
 for(const [index,view] of views.entries()){
   const [,,x,z]=view;
   for(let row=0;row<=80;row++)for(let col=0;col<=80;col++)
     terrain[index*81*81+row*81+col]=e.terrain.getHeight(x+3*(col-40),z+3*(row-40));
 }
 await save(site+'_aprons.bin',terrain.buffer);
 await save(site+'_views.json',new TextEncoder().encode(JSON.stringify({views})).buffer);
}