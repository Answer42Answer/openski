// Exercise the same TypeScript as the client without requiring a GPU or extra test dependencies.
import {verifySnowSamplers} from './verify_snow_samplers.mjs';
import {verifyWarmup} from './verify_ride_warmup.mjs';
import {verifyRecovery} from './verify_recovery.mjs';
import {verifyButter} from './verify_butter.mjs';
import {slopeCoordinate} from './ridge_material.mjs';
import {gunzipSync, inflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { createServer as offlineServer } from 'node:http';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: { server: offlineServer() }, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});
try {
  const load = name => server.ssrLoadModule('/src/engine/' + name + '.ts');
  await verifySnowSamplers(load);
  const { prepareVertexLayout, assertVertexStrides, vertexStride } = await load('VertexLayout');
  {
    const scene = new THREE.Scene(), g = new THREE.BufferGeometry();
    const {CarveTracks} = await load('CarveTracks');
    const tracks = new CarveTracks({getHeight:()=>0,getNormal:(_x,_z,n)=>n.set(0,1,0)});
    scene.add(tracks.mesh);
    assertVertexStrides(scene);
    assert.equal(vertexStride(tracks.mesh.geometry.attributes.cutBed), 8);
    const hidden = new THREE.Mesh(g);
    hidden.visible = false;
    scene.add(hidden);
    g.setIndex([0,1,2]);
    const short = new THREE.Int16BufferAttribute([32767,0,-32767],3,true);
    g.setAttribute('compact', short);
    assert.throws(() => assertVertexStrides(scene), /compact.*6-byte/);
    prepareVertexLayout(scene);
    assert.equal(vertexStride(g.attributes.compact),8);
    assert.equal(g.attributes.compact.itemSize,3);
    assert.equal(g.attributes.compact.getZ(0),-1);
    assertVertexStrides(scene);
    g.setAttribute('cutBed',short.setUsage(THREE.DynamicDrawUsage));
    prepareVertexLayout(scene);
    assert.throws(() => assertVertexStrides(scene), /cutBed.*6-byte/);
    g.deleteAttribute('cutBed');
    const stream = new THREE.InstancedInterleavedBuffer(new Int16Array(10),5);
    g.setAttribute('pair',new THREE.InterleavedBufferAttribute(stream,2,1));
    assert.throws(() => assertVertexStrides(scene), /pair.*10-byte/);
  }
  {
    const {timberBelt} = await load('MountainRelief');
    for (const id of ['jl_songhuahu','jp_niseko','jiangjunshan']) {
      const meta=JSON.parse(readFileSync('public/data/resorts/'+id+'/terrain_meta.json','utf8'));
      const belt=timberBelt(meta);
      assert.equal(belt.w, meta.worldSize/2);
      assert.equal(belt.z>0, id!=='jiangjunshan', id+' winter forest extension');
    }
  }
  {
    const {bakeGroomerCells}=await load('Grooming');
    const {toHalfFloat,fromHalfFloat}=THREE.DataUtils;
    // A 4 m eastward step, or an unrelated lateral origin at each
    // combination of B/C/D. All eight cases share a bilinear bank mask.
    for (const bank of [false,true]) for (let bits=0;bits<8;bits++) {
      const corners=[1,0,1,0, 1,bits&1?-9:4,1,0, 1,bits&2?-9:0,1,0, bank?.5:1,bits&4?-9:4,1,0];
      const map=new Uint16Array(32);
      map.set(corners.map(toHalfFloat));
      bakeGroomerCells(map,2,8,8);
      assert.deepEqual(Array.from(map.slice(0,16),fromHalfFloat),corners);
      const cell=Array.from(map.slice(16,20),fromHalfFloat);
      assert.deepEqual(cell,bits
        ?(bank?[3,bits&1,(bits>>1)&1,bits>>2]:[8+bits,0,1,0])
        :(bank?[1,0,1,0]:[2,4,0,4]));
    }
  }
  await verifyButter(load);
  await verifyRecovery(load);
  {
    // The headless test exercises the real footprint/mesh builder, without rasterising canvas materials.
    const {JilinLandmarks}=await load('JilinLandmarks');
    const {landmarkViews}=await load('LandmarkViews');
    const {CollisionWorld}=await load('CollisionWorld');
    const {spaceStations}=await load('LiftSupports');
    const {Footprint}=await load('Footprint');
    const ctx={fillRect(){},fillText(){},getImageData:()=>({data:[]}),putImageData(){},
      createLinearGradient:()=>({addColorStop(){}})};
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    try {
      for(const [id,views] of Object.entries(landmarkViews)){
        const data=JSON.parse(readFileSync('public/data/resorts/'+id+'/resort_data.json','utf8'));
        const world=new CollisionWorld();
        const model=new JilinLandmarks({getBaseHeight:()=>0},world,id==='jl_beidahu');
        assert.equal(Object.keys(data.footprints).length,6);
        assert.equal(new Set(views.map(v=>v[0])).size,views.length);
        for(const [way,ring] of Object.entries(data.footprints)){
          const matched=ring.slice(1).filter(([x,z])=>world.structures.some(b=>b.contains(x,z,5)));
          assert.ok(matched.length>=(ring.length-1)*.5,id+' footprint '+way);
        }
        for(const t of data.trails)for(let i=1;i<t.points.length;i++){
          const [x,,z]=t.points[i-1],[u,,v]=t.points[i];
          const segment=new Footprint(t.name,(x+u)/2,(z+v)/2,Math.atan2(u-x,v-z),1.5,Math.hypot(u-x,v-z)/2,0);
          for(const box of world.structures)assert.ok(!box.overlaps(segment),id+' '+t.name+' crosses '+box.owner);
        }
        for(const l of spaceStations(data.lifts)){
          if(l.type==='magic_carpet')continue;
          const p=l.pylons;
          for(const i of [0,p.length-1]){
            const [x,,z]=p[i], [u,,v]=p[i?i-1:1];
            const yaw=Math.atan2(u-x,v-z),scale=l.type==='gondola'?1:.82;
            const platform=new Footprint(l.name,x,z,yaw,6.73*scale,10.4*scale,0);
            for(const box of world.structures)assert.ok(!box.overlaps(platform),id+' '+l.name+' intersects '+box.owner);
            model.terminal(l.name,!i,x,0,z,yaw,scale);
          }
        }
        for(const m of model.group.children){
          const a=m.geometry.attributes;
          assert.equal(a.position.count,a.uv.count);
          assert.ok(a.position.array.every(Number.isFinite));
        }
        model.prepareView(new THREE.Vector3(0,4000,0));
        assert.ok(model.near.every(m=>!m.visible));
      }
    } finally { delete globalThis.document; }
  }

  {
    const {BoardLeg}=await load('BoardLeg');
    const board=new THREE.Group(),hips=new THREE.Bone(),upper=new THREE.Bone(),lower=new THREE.Bone(),foot=new THREE.Bone();
    const ik=new BoardLeg(),offset=new THREE.Vector3(),target=new THREE.Vector3();
    board.add(hips);hips.add(upper);upper.add(lower);lower.add(foot);
    board.rotation.set(.34,1.71,-.43);hips.rotation.set(-.18,-Math.PI/2,.12);
    hips.scale.setScalar(.01);
    lower.position.y=-42;foot.position.y=-38;
    for(const forward of [-1,1])for(const duck of [-1,0,1])for(const angle of [.68,1.06,1.56,1.83])for(let i=-8;i<=8;i++){
      upper.rotation.set(-angle*.6,.042,forward*.19);
      lower.rotation.set(angle,0,-forward*.17);
      foot.rotation.set(.25,.16,-.09);
      board.updateMatrixWorld(true);
      const before=foot.getWorldQuaternion(new THREE.Quaternion());
      offset.set(.003,-.004,i*.008);
      board.worldToLocal(foot.getWorldPosition(target)).add(offset);
      ik.place(upper,lower,foot,board,offset.x,offset.y,offset.z,duck);
      const after=foot.getWorldQuaternion(new THREE.Quaternion());
      assert.ok(before.angleTo(after)<1e-6);
      assert.ok(board.worldToLocal(foot.getWorldPosition(offset)).distanceTo(target)<1e-6);
      if(duck){
        const hip=board.worldToLocal(upper.getWorldPosition(new THREE.Vector3()));
        const bend=board.worldToLocal(lower.getWorldPosition(new THREE.Vector3())).sub(hip);
        const axis=target.sub(hip).normalize();
        bend.addScaledVector(axis,-bend.dot(axis)).normalize();
        const toe=new THREE.Vector3(1,0,.36*duck);
        toe.addScaledVector(axis,-toe.dot(axis)).normalize();
        assert.ok(bend.dot(toe)>.99,'knee must follow binding direction');
      }
    }
  }
  {
    const {RiderExposure}=await load('RiderExposure');
    const exposure=new RiderExposure(),origin=new THREE.Vector3();
    const camera=new THREE.PerspectiveCamera(60,1,.05,100),hand=new THREE.Bone();
    const rig={bones:{LeftHand:hand}},frame=new THREE.Vector2(800,800);
    const p=new Float32Array(RiderExposure.count*4),v=new Float32Array(RiderExposure.count*2);
    const step=(x,shutter=.25,r=rig)=>{
      hand.matrixWorld.makeTranslation(x,1,-4);
      return exposure.project(r,origin,camera.projectionMatrix,frame,shutter,p,v);
    };
    assert.equal(step(0),false);
    assert.equal(step(0),false);
    assert.equal(step(.1),true);
    const i=p.findIndex(x=>Math.abs(x-.1)<1e-6);
    assert.ok(i>=0&&Math.abs(v[i/2]+.1*Math.sqrt(3)/8)<1e-6);
    assert.equal(step(.4,0),false);
    assert.equal(step(.6),false);
    assert.equal(step(.7,.25,{bones:{LeftHand:hand}}),false);
    assert.equal(step(-.4),false);
    assert.equal(step(.7),false);
  }
  {
    const {SnowOcclusionPass}=await load('PostFX');
    const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(52,1,.1,900);
    const ao=new SnowOcclusionPass(scene,cam,300,200);
    ao.setGBuffer(new THREE.DepthTexture(600,400,THREE.UnsignedIntType));
    for(const target of [ao.gtaoRenderTarget,ao.pdRenderTarget]){
      assert.equal(target.texture.format,THREE.RedFormat);
      assert.equal(target.texture.type,THREE.HalfFloatType);
      assert.equal(target.depthBuffer,false);
    }
    const src=new THREE.WebGLRenderTarget(600,400),dst=src.clone();
    const draws=[];
    ao.renderPass=(renderer,material,target)=>draws.push([material,target]);
    ao.render({},dst,src,0,false);
    assert.deepEqual(draws.map(([m])=>m.uuid),[ao.gtaoMaterial,ao.pdMaterial,ao.blendMaterial].map(m=>m.uuid));
    assert.equal(draws[2][1],dst);
    assert.equal(ao.blendMaterial.uniforms.tScene.value,src.texture);
    assert.equal(ao.blendMaterial.uniforms.tDiffuse.value,ao.pdRenderTarget.texture);
    assert.equal(ao.blendMaterial.blending,THREE.NoBlending);
    assert.equal(ao.output,SnowOcclusionPass.OUTPUT.Default);
    ao.output=SnowOcclusionPass.OUTPUT.Diffuse;
    ao.render({},dst,src,0,false);
    assert.equal(draws[5][0],ao.copyMaterial);
    ao.dispose();src.dispose();dst.dispose();
  }
  // These windows are separate panes in the Blender kit. Their integer
  // UV tiles must identify multiple rooms and floors on the same facade.
  for(const [asset,rooms] of [['summit_lodge',8],['base_lodge',12],['resort_chalet',4]]){
    const bytes=readFileSync('public/models/'+asset+'.glb');
    const {scene}=await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    const floors=new Map();
    scene.traverse(({geometry:g,material:m})=>{
      if(m?.name!=='AlpineGlass')return;
      const {normal,uv}=g.attributes;
      for(let k=0;k<g.index.count;k+=3){
        if(normal.getZ(g.index.getX(k))<.99)continue;
        let u=0,v=0;
        for(let j=k;j<k+3;j++){
          const i=g.index.getX(j);
          u+=uv.getX(i)/3;
          v+=(1-uv.getY(i))/3;
        }
        const level=Math.floor(v);
        if(!floors.has(level))floors.set(level,new Set());
        floors.get(level).add(Math.floor(u));
      }
    });
    assert.ok([...floors.values()].filter(keys=>keys.size>=rooms).length>=(rooms===4?1:2),asset);
  }
  const {GuestRoute,GuestSpacing}=await load('GuestSpacing');
  // Overtaking on the same fall line, crossing paths, a pair of riders
  // starting in the same queue slot, and an immobile skier at an entrance.
  for(const hz of [24,48,60,120]){
    const group=new GuestSpacing(),routes=Array.from({length:6},(_,i)=>new GuestRoute(i>=3));
    for(let i=0;i<4*hz;i++){
      const t=i/hz-2;
      group.begin(1/hz);
      const arc=[[0,t*8],[t*7,0],[0,t*5],[0,1],[0,1],[1,0]];
      routes.forEach((r,j)=>group.plan(r,...arc[j],0,0,j===5?.9:0));
      group.solve();
      for(let j=0;j<routes.length;j++){
        const a=routes[j];
        for(let k=0;k<j;k++){
          const b=routes[k];
          assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1.28,'guest spacing');
        }
      }
    }
  }
  // Hardware filtering uses four bilinear comparison lookups. Verify
  // their separable 1-D weights at both ends and the intervening phases.
  for(let i=0;i<=1024;i++){
    const f=i/1024,lo=2-f,hi=1+f;
    const left=(1-f)/lo,right=f/hi;
    const actual=[lo*left,lo*(1-left),hi*(1-right),hi*right];
    const expect=[1-f,1,1,f];
    for(let j=0;j<4;j++)assert.ok(Math.abs(actual[j]-expect[j])<1e-12);
  }
  const {patchMaterialWithTerrainLight}=await load('TerrainLighting');
  for(const depth of [undefined,new THREE.DepthTexture(1024,1024)])for(const wide of [false,true]){
    const surface=patchMaterialWithTerrainLight(new THREE.MeshStandardMaterial(),
      {receiveCity:true,snowDepth:depth,shadowFootprint:wide});
    const shader={...THREE.ShaderLib.standard,uniforms:{}};
    surface.onBeforeCompile(shader);
    assert.equal(shader.fragmentShader.includes('getSnowShadow( directionalLightShadow.shadowMapSize'),!!depth);
    assert.equal(shader.uniforms.uSnowDepth?.value,depth);
    assert.equal(shader.fragmentShader.includes('#define SNOW_FOOTPRINT'),!!depth&&wide);
    assert.ok(shader.fragmentShader.includes('throughAir(gl_FragColor.rgb'));
    assert.doesNotMatch(shader.fragmentShader,/}[^\S\r\n]*#define/);
  }
  {
    const {doorTracks,cutSlopes}=await load('PisteWear');
    const rows=new Uint8ClampedArray(2*4*4).fill(128);
    rows[1]=80;
    rows[29]=171;
    cutSlopes(rows,4);
    assert.deepEqual([...rows.filter((_,i)=>i%4===3)],[128,176,128,80,85,128,171,128]);
    const n=1024, data=new Uint8ClampedArray(n*n*4).fill(128);
    for(let slot=0;slot<2;slot++){
      doorTracks(data,n,slot);
      let impacts=0,lips=0;
      for(let j=0;j<n/2;j++)for(let i=0;i<n;i++){
        const k=4*((n-1-slot*n/2-j)*n+i),h=data[k+2];
        if(j===0||j===n/2-1||!i||i===n-1)assert.equal(h,128);
        if(h<93)impacts++;
        if(h>154)lips++;
        if(data[k]!==128||data[k+1]!==128||data[k+3]!==128)assert.fail('Cross-channel contamination');
      }
      assert.ok(impacts>10000 && lips>2000);
    }
    assert.notDeepEqual(data.subarray(0,n*n*2),data.subarray(n*n*2));
  }
  const {shadowSkin}=await load('ShadowSkin');
  {
    const skeleton=new THREE.Skeleton([new THREE.Bone(),new THREE.Bone()]);
    const parts=[0,1].map(j=>{
      const g=new THREE.BoxGeometry(1,1,1).translate(j,0,0);
      const n=g.attributes.position.count;
      g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(4*n).fill(j),4));
      g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(new Float32Array(4*n).fill(.25),4));
      g.setDrawRange(6,18);
      const m=new THREE.SkinnedMesh(g);
      m.bind(skeleton,new THREE.Matrix4());
      return m;
    });
    const original=parts[0].geometry;
    const pack=shadowSkin(parts);
    assert.ok(pack);
    const merged=pack.geometry;
    assert.equal(merged.index.count,36);
    for(let i=0;i<36;i++){
      const m=parts[Math.floor(i/18)];
      const old=m.geometry.index.getX(6+i%18),next=merged.index.getX(i);
      for(const attr of ['position','skinWeight','skinIndex'])
        for(let j=0;j<merged.attributes[attr].itemSize;j++)
          assert.equal(m.geometry.attributes[attr].getComponent(old,j),merged.attributes[attr].getComponent(next,j));
    }
    pack.begin();assert.equal(parts[0].geometry,merged);assert.ok(!parts[1].visible);
    pack.end();assert.equal(parts[0].geometry,original);assert.ok(parts[1].visible);
    parts[1].visible=false;pack.begin();pack.end();
    assert.equal(parts[0].geometry,original);assert.ok(!parts[1].visible);
  }
  const {MastDetail,mastRadius,paddedMast}=await load('PaddedMast');
  {
    const field=new THREE.Group(),cam=new THREE.PerspectiveCamera(54,1,.1,2000);
    const view=new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix);
    const bases=[-45,-275,-832].map(z=>new THREE.Matrix4().makeTranslation(0,0,z));
    const heads=bases.map(m=>m.clone().setPosition(0,14.6,m.elements[14]));
    const {geometry,material}=paddedMast();
    const poles=new MastDetail(field,bases,heads,geometry,material,new THREE.BoxGeometry(),material);
    poles.update(view,cam.position,832);
    assert.deepEqual(field.children.map(m=>m.count),[2,2,1,1]);
    poles.update(view,cam.position,2300);
    assert.deepEqual(field.children.map(m=>m.count),[1,1,2,2]);
    for(let i=0;i<4;i+=2)for(let j=0;j<field.children[i].count;j++){
      const a=new THREE.Matrix4(),b=new THREE.Matrix4();
      field.children[i].getMatrixAt(j,a);field.children[i+1].getMatrixAt(j,b);
      assert.equal(a.elements[14],b.elements[14]);
      assert.ok(!field.children[i].castShadow && !field.children[i+1].castShadow,
          'never overlay a hard cascade shadow on the soft mast projection');
    }
  }
  const standing=paddedMast().geometry;
  const pole=standing.attributes.position;
  let radius=0;
  for(let i=0;i<pole.count;i++){
    radius=Math.max(radius,Math.hypot(pole.getX(i),pole.getZ(i)));
    assert.ok(new THREE.Vector3().fromBufferAttribute(standing.attributes.normal,i).length()>.99);
  }
  assert.ok(Math.abs(radius-mastRadius)<1e-6);
  const {MastShadows}=await load('MastShadows');
  const mast=new MastShadows({getBaseHeight:(x,z)=>.1*x},[0,14.3,0]);
  mast.focus(new THREE.Vector3(),new THREE.Vector3(-1,1,0).normalize(),0);
  const projection=mast.mesh.geometry.getAttribute('position');
  assert.ok(mast.mesh.visible && mast.mesh.geometry.drawRange.count>0);
  assert.ok(Math.abs(projection.getX(54)-13.67)<.04);
  assert.equal(mast.mesh.geometry.drawRange.count,28*6);
  const beam = new MastShadows({getBaseHeight:()=>0},[0,14.3,0]);
  beam.focus(new THREE.Vector3(),new THREE.Vector3(0,.32,.947).normalize(),0);
  const strip = beam.mesh.geometry.attributes;
  assert.ok(strip.position.getX(41)-strip.position.getX(40)>1.6);
  assert.ok(strip.uv.getY(40)>0 && strip.uv.getY(40)<.08);
  assert.ok(strip.uv.getY(2)>.4);
  for(let j=56;j<60;j++)assert.ok(mast.mesh.geometry.attributes.uv.getY(j)<0);
  for(let j=0;j<60;j++)assert.ok(Math.abs(projection.getY(j)-.1*projection.getX(j)-.033)<.0001);
  mast.focus(new THREE.Vector3(),new THREE.Vector3(-1,1,0).normalize(),1);
  assert.ok(!mast.mesh.visible);
  const {fallEnvelope,fallMomentum,blendFall,guestClearance,plazaGlide}=await load('CrowdSystem');
  for(const length of [3.5,6.44,9.8,13])for(const phase of [0,.73,1.8,3.1,4.6]){
    const pos=new THREE.Vector4(),prev=new THREE.Vector4();
    for(let i=0;i<3600;i++){
      plazaGlide(i/60,length,phase,pos);
      assert.ok(pos.x>=-1e-7&&pos.x<=length+1e-7&&Math.abs(pos.w)<=2.48);
      if(i){
        const dx=pos.x-prev.x,dz=pos.w-prev.w,dist=Math.hypot(dx,dz);
        const turn=Math.abs(Math.sin(pos.y-prev.y));
        assert.ok(dist<.035&&turn<.01551);
        assert.ok(turn<dist*(length<6?.83:.45)+.00001,'stationary half-turn');
        if(dist>.0001)assert.ok((dx*Math.cos(pos.y)-dz*Math.sin(pos.y))/dist>.998);
      }
      prev.copy(pos);
    }
  }
  for(const near of [.25,.85]){
    const pose=new THREE.Matrix4();
    const lens=new THREE.Vector3(0,1.35,0);
    assert.ok(guestClearance(lens,pose.elements,near)>.72);
    pose.makeTranslation(6,0,0);
    assert.equal(guestClearance(lens,pose.elements,near),0);
    pose.makeRotationZ(1.32);
    lens.set(-1.6,.4,0);
    assert.ok(guestClearance(lens,pose.elements,near)>.4);
  }
  for(const sign of [1,-1]){
    const pose=new Float32Array(5);
    for(let i=0;i<=120;i++){
      pose.set([.3,0,.5,0,0]);
      blendFall(pose,0,i/120,sign);
      assert.ok(pose.every(x=>x>=0)&&pose.reduce((a,b)=>a+b,0)<=1.00001);
      if(i===30)assert.ok(pose[3]>.8 && pose[4]<.01);
      if(i===120)assert.ok(pose[4]>.8 && pose[3]<.01);
    }
  }
  for(const duration of [3.2,3.4]){
    let last=0;
    for(let frame=0;frame<=Math.ceil(duration*60);frame++){
      const left=Math.max(0,duration-frame/60);
      const f=fallEnvelope(left,duration),m=fallMomentum(left,duration);
      assert.ok(f>=0&&f<=1&&m>=0&&m<=1);
      assert.ok(Math.abs(f-last)*1.38<.08,'instant crowd pose change');
      if(!frame || left===0) assert.ok(!f&&m===1);
      last=f;
    }
  }
  const {ParallelTiming}=await load('ParallelTiming');
  {
    const timing=new ParallelTiming();
    for(const weight of [0,.2,.7,1])for(let a=0;a<=2.3;a+=.06)for(let b=0;b<=2.3;b+=.06){
      timing.update(a,b,weight);
      const {shoulder,elbow}=timing;
      assert.ok(Math.abs(elbow)<.13&&Math.abs(shoulder)<.42);
      const wrist=.273*shoulder+.19*elbow;
      if(a===b||weight===0)assert.ok(shoulder===0&&elbow===0);
      else assert.ok(wrist*(b-a)>0);
      timing.update(b,a,weight);
      assert.ok(Math.abs(shoulder+timing.shoulder)+Math.abs(elbow+timing.elbow)<1e-6);
    }
  }
  const {jointSpan,hingePlane}=await load('ClothBends');
  for(const side of [-1,1]){
    const q=new THREE.Quaternion(),a=q.clone(),b=q.clone(),out=new Float32Array(4);
    const shoulder=new THREE.Vector3(side,0,0);
    const index=side<0?0:2;
    for(let j=0;j<=16;j++){
      a.setFromEuler(new THREE.Euler(j*.7,.56-j*.91,j*.23));
      b.setFromAxisAngle(new THREE.Vector3(0,1,0),side*j*.091).premultiply(a);
      hingePlane(shoulder,side,a,b,out,new THREE.Vector3(),new THREE.Vector3(),q);
      assert.ok(Math.abs(out[index])<1e-6);
      if(j>1)assert.ok(Math.abs(out[index+1]+1)<1e-6);
      if(!j)assert.ok(Math.abs(out[index+1])<1e-6);
      b.setFromAxisAngle(new THREE.Vector3(1,0,0),j*.12).premultiply(a);
      hingePlane(new THREE.Vector3(0,1,0),side,a,b,out,new THREE.Vector3(),new THREE.Vector3(),q);
      assert.ok(Math.abs(out[index])<1e-6);
      if(j>1)assert.ok(Math.abs(out[index+1]-1)<1e-6);
      if(!j)assert.ok(Math.abs(out[index+1])<1e-6);
    }
  }
  const ji=new THREE.Uint16BufferAttribute([0,0,0,0],4),jw=new THREE.Float32BufferAttribute([0,0,0,0],4);
  let previous=-1,velocity=0;
  for(let k=0;k<=960;k++){
    jointSpan(k/960,[0,1,2,3,4],ji,jw,0);
    assert.ok(jw.array.every(x=>x>=0)&&Math.abs(jw.array.reduce((a,b)=>a+b,0)-1)<1e-6);
    const x=jw.array.reduce((s,w,i)=>s+w*ji.array[i],0);
    if(k===0||k===960)assert.ok(Math.abs(x-k/240)<1e-6);
    assert.ok(x>=previous-1e-6);
    if(k>1)assert.ok(Math.abs(x-previous-velocity)<.000042);
    velocity=x-previous;previous=x;
  }
  // Walk from one bone to the other along the compressed seam.
  // A negative dot with the local tangent means the garment doubles
  // back over the joint, even if the rest-pose topology is valid.
  {
    const {ClothBends,bindSection}=await load('ClothBends');
    for(const t of [0,.1,.24,.29,.71,.76,.91,1]){
      ji.setXYZW(0,0,4,99,8);
      jw.setXYZW(0,.06,.66,.28,0);
      bindSection(t,[0,1,2,3,4],ji,jw,0);
      assert.ok(Math.abs(jw.array.reduce((s,x)=>s+x,0)-1)<.000001);
      assert.ok(Math.abs(jw.array[ji.array.indexOf(99)]-.28)<.000001);
    }
    for(const arm of [false,true])for(const side of [-1,1]){
      const names=arm?['Arm','HandMiddle3','HandRing2','HandRing3','ForeArm']
        :['Leg','HandIndex2','HandIndex3','HandMiddle2','UpLeg'];
      const bones=names.map(s=>({name:(side<0?'Left':'Right')+s}));
      const rig={bones,boneInverses:names.map(()=>new THREE.Matrix4())};
      const bends=new ClothBends(rig,[]);
      const span=bends.spans[0],axis=span.axis;
      const pivot=arm?new THREE.Vector3(0,-side,0):new THREE.Vector3(1,0,0);
      const radius=arm?.093:.135;
      const plane=new Float32Array(4),matrices=new Float32Array(80);
      const M=new THREE.Matrix4(),v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3();
      const prior=v.clone(),tangent=v.clone();
      for(const angle of [0,.44,.86,1.12,1.16,1.21,1.26,1.31,1.36,1.42,1.47,1.52,1.59,1.65,1.79,1.91,2.08,2.28]){
        M.makeRotationAxis(pivot,-.5*angle).toArray(matrices,0);
        M.makeRotationAxis(pivot,.5*angle).toArray(matrices,64);
        bends.update(matrices,plane,plane);
        const first=((arm?0:2)+(side>0?1:0))*16;
        for(let k=first;k<first+16;k+=4){
          const strain=bends.strain;
          assert.ok(strain[k]<=.86&&strain[k+2]>=-.801);
          if(angle===0)assert.ok(Math.abs(strain[k])<1e-5);
          if(angle>.4&&angle<1.5)assert.ok(strain[k]>strain[k+2]+.08);
        }
        for(const r of [-radius,0,arm?.082:.123,radius]){
          let invert=0;
          for(let i=0;i<=120;i++){
            jointSpan(i/120,span.ids,ji,jw,0);
            const h=(i/60-1)*span.r;
            a.set(0,0,0);tangent.set(0,0,0);
            for(let j=0;j<4;j++){
              M.fromArray(matrices,16*ji.array[j]);
              b.copy(axis).multiplyScalar(h);b.z+=r;
              a.addScaledVector(b.applyMatrix4(M),jw.array[j]);
              tangent.addScaledVector(v.copy(axis).transformDirection(M),jw.array[j]);
            }
            if(i&&v.subVectors(a,prior).dot(tangent)<=0)invert++;
            prior.copy(a);
          }
          assert.equal(invert,0,JSON.stringify({arm,side,angle,r,invert}));
        }
      }
    }
  }
  const {ClothFolds}=await load('ClothFolds');
  for(const hz of [20,24,60,120]){
    const folds=new ClothFolds(),q=folds.offsets;
    const shaped=new ClothFolds(),strain=new Float32Array(64);
    let changed=0;
    assert.equal(folds.sleeves.value.length,96);
    assert.equal(folds.legs.value.length,96);
    for(let i=0;i<hz*6;i++){
      const t=i/hz;
      folds.step(1/hz,1+Math.sin(5*t),.67,1.3,1.23,2*Math.cos(7*t),i===hz?1:0);
      for(let j=0;j<64;j++)strain[j]=(.31+.17*Math.cos(8*t+j*.031))*[1,.26,-.47,.48][j%4];
      shaped.step(1/hz,1+Math.sin(5*t),.67,1.3,1.23,2*Math.cos(7*t),i===hz?1:0,1.3,strain);
      assert.ok(shaped.offsets.every(x=>x>=-.00801&&x<=.02101));
      for(let k=0;k<q.length;k++)changed=Math.max(changed,Math.abs(q[k]-shaped.offsets[k]));
      assert.ok(folds.tabs.value.every((x,i)=>x<.871&&x>=(i%2?0:-.681)));
      assert.ok(folds.slip.value.every(x=>x>=-.01801&&x<=.06801));
      assert.ok(q.every(x=>x>=-.00801&&x<=.02101));
      for(let k=0;k<q.length;k+=48){
        assert.ok(q.slice(k,k+4).every(x=>x===0)&&q.slice(k+44,k+48).every(x=>x===0));
      }
    }
    assert.ok(changed>.003);
    assert.ok(Math.max(...q)>.008);
    for(let k=0;k<q.length;k+=48){
      assert.ok(q.slice(k+4,k+44).some((x,i)=>i%4===0&&Math.abs(x-q[k+6+i])>.003));
    }
    assert.ok(folds.tabs.value.some(x=>Math.abs(x)>.09));
    assert.ok(folds.slip.value[2]>.021&&folds.slip.value[3]>.021);
    for(let i=0;i<hz*5;i++)folds.step(1/hz,0,0,0,0,0,0);
    assert.ok(folds.tabs.value.every(x=>Math.abs(x)<.00001));
    assert.ok(folds.slip.value.every(x=>Math.abs(x)<.00001));
    const still=q.slice();
    folds.step(1/hz,0,0,0,0,0,0);
    assert.ok(q.every((x,i)=>Math.abs(still[i]-x)<.00001&&Math.abs(x)<.005));
  }
  const {CoatHem}=await load('CoatHem');
  for(const hz of [20,30,60,120]){
    const hem=new CoatHem();
    for(let i=0;i<4*hz;i++){
      hem.step(1/hz,1.24,Math.sin(i/hz*5),.25,.33,i===hz?.98:0,true);
      assert.ok(hem.offsets.value.every(x=>Math.abs(x)<.055));
    }
    assert.ok(hem.offsets.value.some(x=>Math.abs(x)>.004));
    for(let i=0;i<hz*4;i++)hem.step(1/hz,0,0,0,0,0,true);
    assert.ok(hem.offsets.value.every(x=>Math.abs(x)<.0001));
  }
  // The roof and berm have independent vertex arrays. Use a second curved
  // station and assert that a cap never joins the walls of another station.
  const {sillSnow,eaveIce,roofLight}=await load('SummitRoof');
  for(const [w,d,bays] of [[17.4,10,7],[20.4,10.8,9]])for(const dir of [-1,1]){
    const wing=new THREE.Group();
    wing.rotation.y=.67;
    wing.position.set(11,3.9,8);
    const land=(x,z)=>3.9+.091*(x-11)-.054*(z-8);
    const g=sillSnow(w,d,bays,dir,wing,land);
    const {position:p,normal:n}=g.attributes;
    const row=p.count/6;
    let high=0;
    for(let j=0;j<p.count;j++){
      assert.ok(dir*p.getZ(j)<d*.5+.88);
      const point=new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(wing.matrix);
      const dy=point.y-land(point.x,point.z);
      if(j>=5*row)assert.ok(dy<-.098,'snow berm returns under grade');
      if(dir>0&&Math.abs(p.getX(j))<.93)assert.ok(dy<0,'doorway is clear');
      if(Math.abs(p.getX(j))>w*.5-.05)assert.ok(dy<0,'bank tapers to grade at corner');
      assert.ok(n.getY(j)>.01);
      high=Math.max(high,dy);
    }
    assert.ok(high>.24&&high<.6);
    const end=sillSnow(w,d,bays,dir,wing,land,true);
    const {position:q,normal:up}=end.attributes;
    let raised=0;
    for(let j=0;j<q.count;j++){
      const point=new THREE.Vector3().fromBufferAttribute(q,j).applyMatrix4(wing.matrix);
      const dy=point.y-land(point.x,point.z);
      assert.ok(up.getY(j)>.01);
      const outside=dir*q.getX(j)-w*.5;
      assert.ok(outside>0&&outside<.77);
      if(j>=q.count*5/6)assert.ok(dy<-.098);
      if(Math.abs(q.getZ(j))>d*.5-.05)assert.ok(dy<0);
      if(outside>.3&&dy>.14)raised++;
      assert.ok(dy<.61);
    }
    assert.ok(raised>=6,'snow is visible beyond the stone base');
    const ice=eaveIce(w,dir);
    assert.ok(ice.length>4&&ice.length<96);
    assert.deepEqual(ice,eaveIce(w,dir));
    assert.ok(ice.every(t=>Math.abs(t.x)<w*.5&&t.drop>.02&&t.drop<.78));
    for(const s of [-1,1])assert.ok(dir*roofLight(w,d*.5+1.2,dir,s).z>1.32);
    g.dispose();
  }
  {
    const {haulRope,terminalRails}=await load('HaulRope');
    const model=Uint8Array.from(readFileSync('public/models/lift_terminal.glb'));
    const asset=await new GLTFLoader().parseAsync(model.buffer,'');
    const parts=(await load('SceneDetail')).modelParts(asset.scene);
    const pose=new THREE.Matrix4().makeRotationY(.42).scale(new THREE.Vector3().setScalar(.82)).setPosition(1,12,-42);
    const rails=terminalRails(parts,[pose],[3]);
    assert.equal(rails.index.count,22*6);
    const end=new THREE.Vector3(-5.86,11.13,-9.34).applyMatrix4(pose);
    const p=rails.attributes.position;
    assert.ok(end.distanceTo(new THREE.Vector3().fromBufferAttribute(p,0))<1e-5);
    assert.ok(Math.abs(rails.attributes.railRadius.getX(0)-.056*.82)<1e-6);
    assert.equal(terminalRails([],[],[]),undefined);
    let marked=0;
    for(const {geo} of parts)if(geo.attributes.color){
      for(let i=0;i<geo.attributes.color.count;i++)if(geo.attributes.color.getX(i)<0)marked++;
    }
    assert.equal(marked,480);
    rails.dispose();
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(25,-4,2),new THREE.Vector3(50,6,1)]);
    const line=haulRope(curve,80),{position,normal,ropeSide}=line.attributes;
    assert.equal(line.index.count,80*6);
    for(let i=0;i<position.count;i++){
      assert.ok(new THREE.Vector3().fromBufferAttribute(position,i).distanceTo(curve.getPointAt((i>>1)/80))<.00001);
      assert.ok(new THREE.Vector3().fromBufferAttribute(normal,i).dot(curve.getTangentAt((i>>1)/80))>.99999);
      assert.equal(ropeSide.getX(i),i%2?1:-1);
    }
    line.dispose();
  }
  {
    const {RampBatch}=await load('RampBatch');
    const parts=[-5,0,5].map(x=>new THREE.PlaneGeometry().translate(x,0,-5));
    const {mesh}=new RampBatch(parts,new THREE.MeshBasicMaterial());
    const view=new THREE.Frustum(),sun=new THREE.Frustum();
    for(const f of [view,sun])f.planes.forEach(p=>p.constant=100);
    view.planes[1].setComponents(1,0,0,2);
    sun.planes[1].setComponents(-1,0,0,2);
    const batch=new RampBatch([parts[1],parts[2],parts[0]],mesh.material);
    batch.update(view,sun);
    const item=batch.mesh;
    assert.deepEqual(item.geometry.drawRange,{start:6,count:12});
    assert.equal(item.geometry.index.getX(0),8);
    assert.equal(item.geometry.index.getX(6),0);
    assert.equal(item.geometry.index.getX(12),4);
    item.onBeforeShadow();
    assert.deepEqual(item.geometry.drawRange,{start:0,count:12});
    item.onAfterShadow();
    assert.deepEqual(item.geometry.drawRange,{start:6,count:12});
    sun.planes[1].constant=-8;
    batch.update(view,sun);
    assert.equal(item.castShadow,false);
    view.planes[1].constant=-8;
    batch.update(view,sun);
    assert.equal(item.visible,false);
    item.geometry.dispose();mesh.geometry.dispose();mesh.material.dispose();
    parts.forEach(g=>g.dispose());
  }
  const {stationSetting}=await load('StationSetting');
  const {bedrock}=await load('Bedrock');
  const centres=[0,144,288,432,576].map((x,i)=>new THREE.Matrix4()
    .makeRotationY(i*.61).setPosition(x,12,0));
  const snowMat=new THREE.MeshStandardMaterial();
  const {LiftAprons}=await load('LiftAprons');
  const aprons=new LiftAprons();
  const [eaves,bank,tread]=stationSetting({aprons,mesh:{material:snowMat},getBaseHeight:(x,z)=>11+z*.06},centres,[3,0,1,2,3]);
  const plate=tread.geometry.attributes;
  assert.equal(plate.position.count,(23*15+4)*centres.length);
  assert.ok(plate.normal.getY(11)>.99&&plate.normal.getY(23*15)>.99);
  for(let i=0;i<23*15;i++)assert.equal(plate.normal.getY(i),bank.geometry.attributes.normal.getY(i));
  for(let i=0;i<23*15;i++)assert.equal(plate.position.getY(i),bank.geometry.attributes.position.getY(i));
  assert.ok(tread.material.map.image.data.some((x,i)=>i%4===3&&x>130));
  for(const m of centres){
    const p=new THREE.Vector3(0,0,-10.6).applyMatrix4(m);
    assert.ok(aprons.nearby(p.x,p.z));
    const y=aprons.height(p.x,p.z,11+p.z*.06);
    assert.ok(y>12.17&&y<12.42);
    for(const x of [-6.72,6.72]){
      const corner=new THREE.Vector3(x,0,-10.31).applyMatrix4(m);
      const level=aprons.height(corner.x,corner.z,11+corner.z*.06);
      assert.ok(level>=12.30 && level<12.42, 'snow bench covers the exposed deck corner');
    }
    const far=new THREE.Vector3(0,0,-32).applyMatrix4(m);
    assert.equal(aprons.height(far.x,far.z,9),9);
  }
  // Compare the physical surface to actual triangle interiors.
  const vtx=bank.geometry.attributes.position,tri=bank.geometry.index.array;
  for(let j=0;j<22*14*6;j+=3){
    const v=new THREE.Vector3();
    for(let k=0;k<3;k++)v.addScaledVector(new THREE.Vector3().fromBufferAttribute(vtx,tri[j+k]),1/3);
    const ground=11+.06*v.z;
    assert.ok(Math.abs(aprons.height(v.x,v.z,ground)-Math.max(ground,v.y))<.00001);
  }
  for(const geo of [eaves.geometry,bank.geometry,bedrock(1.1,true),bedrock(4.7,false)]){
    const p=geo.getAttribute('position'), t=geo.index.array;
    assert.ok(t.length && t.length%3===0);
    if(geo!==eaves.geometry && geo!==bank.geometry){
      const sides=p.count===54?5:13,rows=sides===5?3:9;
      assert.equal(t.length,9*(2*sides*(rows-1)+sides-2));
    }
    assert.ok(p.array.every(Number.isFinite)&&geo.getAttribute('normal').array.every(Number.isFinite));
    for(let j=0;j<t.length;j+=3){
      for(let k=0;k<3;k++){
        const a=t[j+k],b=t[j+(k+1)%3];
        assert.ok(a<p.count && Math.abs(p.getX(a)-p.getX(b))<30);
      }
    }
    if(geo===eaves.geometry){
      // Every vertex at the ends of both curved roof arches has a face.
      const used=new Set(t);
      for(let i=0;i<p.count;i++)assert.ok(used.has(i),'detached roof vertex '+i);
    }
    geo.dispose();
  }
  eaves.material.dispose();
  snowMat.dispose();
  {
    // B1 headless verification: varying PisteEdges, pure FacilityRules, PisteFurniture, NightLighting, draw-call budget <= 20, terrain-light patching & exact collision
    const { PisteEdges, samplePisteHalfWidths } = await load('PisteEdges');
    const { planResortFacilities, planNightFloodlights } = await load('FacilityRules');
    const { buildPisteFurniture } = await load('PisteFurniture');
    const { NightLightingSystem } = await load('NightLighting');
    const { CollisionWorld } = await load('CollisionWorld');

    assert.equal(PisteEdges.STEP, 8);

    // 1. Wide, gentle, tree-lined beginner run under Japan profile stays low/un-fenced; under Xinjiang profile fences both sides
    const gentleBeginnerTrail = {
      id: 'gentle_green',
      name: '新手林间道',
      en: 'Beginner Meadow',
      difficulty: 'novice',
      pisteType: 'downhill',
      grooming: 'classic',
      width: 34,
      length: 520,
      verticalDrop: 38,
      maxGrade: 9,
      points: Array.from({ length: 27 }, (_, k) => [0, 76 - k * 1.4, k * 20]),
    };
    const gentleTerrain = {
      baseElev: 500,
      getHeight: (_x, z) => 76 - z * 0.07,
      getBaseHeight: (_x, z) => 76 - z * 0.07,
      getNormal: () => new THREE.Vector3(0, 1, 0),
      sampleSplat: (x) => (Math.abs(x) > 20 ? [0, 0, 0.75, 0] : [0.85, 0, 0.02, 0]),
    };
    const gentleEdges = new PisteEdges([gentleBeginnerTrail], { terrain: gentleTerrain });
    const gentlePlan = planResortFacilities({
      edges: gentleEdges,
      trails: [gentleBeginnerTrail],
      lifts: [],
      resortId: 'jp_test',
      terrain: gentleTerrain,
      facilities: null,
    });
    assert.ok(gentlePlan.fencingStats.fencedSharePct <= 25, 'Japan gentle beginner run stays within low fencing profile');
    assert.equal(gentlePlan.floodlights.length, 0, 'default night lighting without facilities.json must be 0');
    assert.equal(gentlePlan.nightProvenance, 'inferred');

    const xjGentlePlan = planResortFacilities({
      edges: gentleEdges,
      trails: [gentleBeginnerTrail],
      lifts: [],
      resortId: 'jiangjunshan',
      terrain: gentleTerrain,
      facilities: null,
    });
    assert.ok(
      xjGentlePlan.fencingStats.fencedSharePct >= 75 && xjGentlePlan.fencingStats.fencedSharePct <= 100,
      `Xinjiang run should be fenced on both sides (${xjGentlePlan.fencingStats.fencedSharePct.toFixed(1)}%)`
    );
    assert.equal(xjGentlePlan.fencingStats.provenance, 'rider-reported');

    // 2. Real resort verification on jl_songhuahu and jp_niseko
    const mock2d = {
      fillRect() {},
      strokeRect() {},
      fillText() {},
      measureText: (s) => ({ width: String(s).length * 10 }),
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      arc() {},
      fill() {},
      stroke() {},
      save() {},
      restore() {},
      setLineDash() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
      putImageData() {},
    };
    globalThis.document = {
      createElement: () => ({
        width: 256,
        height: 256,
        getContext: () => mock2d,
      }),
    };
    try {
      for (const id of ['jl_songhuahu', 'jp_niseko', 'jiangjunshan']) {
        const rd = JSON.parse(readFileSync(`public/data/resorts/${id}/resort_data.json`, 'utf8'));
        const city = JSON.parse(readFileSync(`public/data/resorts/${id}/city_data.json`, 'utf8'));
        const fac = JSON.parse(readFileSync(`public/data/resorts/${id}/facilities.json`, 'utf8'));
        const meta = JSON.parse(readFileSync(`public/data/resorts/${id}/terrain_meta.json`, 'utf8'));
        const hmBuf = readFileSync(`public/data/resorts/${id}/heightmap.bin`);
        const u16 = new Uint16Array(hmBuf.buffer, hmBuf.byteOffset, hmBuf.byteLength / 2);
        const gs = meta.gridSize, ws = meta.worldSize, half = ws * 0.5, span = meta.maxElev - meta.minElev;
        const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
        const getH = (x, z) => {
          const u = clamp(((x + half) / ws) * (gs - 1), 0, gs - 1.001);
          const v = clamp(((z + half) / ws) * (gs - 1), 0, gs - 1.001);
          const x0 = Math.floor(u), y0 = Math.floor(v), dx = u - x0, dy = v - y0;
          const hAt = (ix, iy) => meta.minElev + (u16[iy * gs + ix] / 65535) * span - meta.baseElev;
          return (
            hAt(x0, y0) * (1 - dx) * (1 - dy) +
            hAt(x0 + 1, y0) * dx * (1 - dy) +
            hAt(x0, y0 + 1) * (1 - dx) * dy +
            hAt(x0 + 1, y0 + 1) * dx * dy
          );
        };
        const splatPath = `public/data/resorts/${id}/terrain_splat.png`;
        let splat = null;
        if (existsSync(splatPath)) {
          const buf = readFileSync(splatPath);
          let sw = 0, sh = 0, ct = 0;
          const idat = [];
          for (let off = 8; off + 8 <= buf.length;) {
            const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8), ds = off + 8;
            if (type === 'IHDR') { sw = buf.readUInt32BE(ds); sh = buf.readUInt32BE(ds + 4); ct = buf[ds + 9]; }
            else if (type === 'IDAT') idat.push(buf.subarray(ds, ds + len));
            else if (type === 'IEND') break;
            off = ds + len + 4;
          }
          const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), stride = sw * bpp, rec = new Uint8Array(sh * stride);
          const paeth = (a, b, c) => { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
          let si = 0;
          for (let y = 0; y < sh; y++) {
            const flt = raw[si++], ro = y * stride, po = (y - 1) * stride;
            for (let x = 0; x < stride; x++) {
              const by = raw[si++], a = x >= bpp ? rec[ro + x - bpp] : 0, b = y > 0 ? rec[po + x] : 0, c = x >= bpp && y > 0 ? rec[po + x - bpp] : 0;
              rec[ro + x] = flt === 1 ? (by + a) & 255 : flt === 2 ? (by + b) & 255 : flt === 3 ? (by + ((a + b) >> 1)) & 255 : flt === 4 ? (by + paeth(a, b, c)) & 255 : by;
            }
          }
          splat = { width: sw, height: sh, bpp, data: rec };
        }
        const terrain = {
          baseElev: meta.baseElev,
          valleyBuildingMaxElev: meta.valleyBuildingMaxElev,
          getHeight: getH,
          getBaseHeight: getH,
          getNormal: (x, z) => {
            const e = 2;
            const gx = getH(x - e, z) - getH(x + e, z);
            const gz = getH(x, z - e) - getH(x, z + e);
            return new THREE.Vector3(gx, 2 * e, gz).normalize();
          },
          sampleSplat: splat
            ? (x, z) => {
                const px = Math.floor(clamp(((x + half) / ws) * (splat.width - 1), 0, splat.width - 1));
                const py = Math.floor(clamp(((z + half) / ws) * (splat.height - 1), 0, splat.height - 1));
                const i = (py * splat.width + px) * splat.bpp;
                return [splat.data[i] / 255, splat.data[i + 1] / 255, splat.data[i + 2] / 255, splat.bpp === 4 ? splat.data[i + 3] / 255 : 1];
              }
            : undefined,
        };

        // Frozen 1-arg constructor must still work alongside terrain-aware constructor
        const fallbackEdges = new PisteEdges(rd.trails.slice(0, 2));
        assert.ok(fallbackEdges.samples(rd.trails[0].id).length >= 1);

        const edges = new PisteEdges(rd.trails, { terrain });
        for (const tr of rd.trails) {
          if (tr.grooming === 'backcountry' || tr.pisteType !== 'downhill' || tr.length < 700) continue;
          const samples = edges.samples(tr.id);
          let minW = Infinity, maxW = 0;
          for (const s of samples) {
            minW = Math.min(minW, s.left + s.right);
            maxW = Math.max(maxW, s.left + s.right);
            assert.ok(edges.clearance(s.x, s.z) < -3.5, 'centreline must have negative clearance');
          }
          assert.ok(maxW / minW >= 1.18, `${id} ${tr.name} must vary visibly in width`);
          const midHw = samplePisteHalfWidths(edges, tr, 0.5);
          assert.ok(midHw.left > 4 && midHw.right > 4);
        }

        // Unconfigured default must produce 0 floodlights + 'inferred'
        const unlitCheck = planNightFloodlights({ edges, trails: rd.trails, lifts: rd.lifts, terrain, facilities: null });
        assert.equal(unlitCheck.masts.length, 0);
        assert.equal(unlitCheck.provenance, 'inferred');

        const plan = planResortFacilities({
          edges,
          trails: rd.trails,
          lifts: rd.lifts,
          landmarks: rd.landmarks,
          footprints: rd.footprints,
          cityBuildings: city.buildings,
          resortId: id,
          resortName: rd.resort.name,
          resortEn: rd.resort.en,
          resortLocation: rd.resort.location,
          terrain,
          facilities: fac,
        });

        const st = plan.fencingStats;
        assert.ok(
          st.fencedSharePct >= st.targetMinPct - 5 && st.fencedSharePct <= st.targetMaxPct + 5,
          `${id} fenced share ${st.fencedSharePct.toFixed(1)}% misses ${st.targetMinPct}–${st.targetMaxPct}%`
        );
        assert.ok(st.provenance === 'rider-reported' || st.provenance === 'inferred');
        assert.ok(plan.floodlights.length > 0 && plan.nightProvenance === 'sourced');

        for (const net of plan.nets) {
          assert.ok(
            ['run-edge', 'dropoff', 'steep-side', 'outside-bend', 'tower', 'building', 'merge', 'queue', 'carpet', 'closure'].includes(
              net.reason
            )
          );
          for (let si = 0; si < net.sections.length; si++) {
            const sec = net.sections[si];
            assert.ok(sec.heightM >= 2.0, 'B-net height must be >= 2.0 m');
            assert.ok(sec.bottomGapM >= 0.02 && sec.bottomGapM <= 0.05, 'B-net bottom gap must be 2–5 cm');
            if (si > 0) {
              const overlap = net.sections[si - 1].endDist - sec.startDist;
              assert.ok(overlap >= 1.5 - 0.02, `B-net sections must overlap >= 1.5 m (got ${overlap.toFixed(2)} m)`);
            }
            for (const pt of sec.points) {
              assert.ok(edges.clearance(pt.x, pt.z) >= 0, 'net inside run');
              assert.ok(edges.clearance(pt.poleX, pt.poleZ) >= 0, 'net pole inside run');
              assert.ok((pt.poleX - pt.x) * pt.hx + (pt.poleZ - pt.z) * pt.hz > 0.04, 'pole must stand on hazard side');
            }
          }
          for (const aSec of net.secondRow) {
            assert.ok(aSec.heightM >= 2.5, 'A-net height must be >= 2.5 m');
            for (const pt of aSec.points) {
              assert.ok(edges.clearance(pt.x, pt.z) >= 0, 'A-net inside run');
            }
          }
        }
        for (const ep of plan.edgePoles) assert.ok(edges.clearance(ep.x, ep.z) >= 0);
        for (const lm of plan.floodlights) assert.ok(edges.clearance(lm.x, lm.z) >= 0);

        // Headless build of PisteFurniture + NightLightingSystem on jiangjunshan & jl_songhuahu (desktop & mobilePerf)
        if (id === 'jl_songhuahu' || id === 'jiangjunshan') {
          const cannonGroup = new THREE.Group();
          cannonGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.8), new THREE.MeshStandardMaterial({ color: 0xd97706 })));

          for (const mobilePerf of [false, true]) {
            const group = new THREE.Group();
            const nightLightsGroup = new THREE.Group();
            group.add(nightLightsGroup);
            const collisions = new CollisionWorld();
            const staticBatches = [];
            const emitters = [];
            const furnDrawCalls = buildPisteFurniture(plan, {
              group,
              terrain,
              collisions,
              staticBatches,
              snowCannonEmitters: emitters,
              cannonScene: cannonGroup,
              trails: rd.trails,
              lifts: rd.lifts,
              mobilePerf,
              litByLabel: rd.resort.litBy,
            });
            const night = new NightLightingSystem(
              group,
              nightLightsGroup,
              staticBatches,
              terrain,
              collisions,
              plan.floodlights,
              mobilePerf
            );

            let totalRenderables = 0;
            assertVertexStrides(group);
            group.traverse((obj) => {
              if (obj.isMesh || obj.isPoints) {
                totalRenderables++;
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const mat of mats) {
                  if (mat.isMeshStandardMaterial) {
                    assert.equal(mat.userData.__tlPatched, true, `unpatched lit material on ${obj.name || obj.uuid}`);
                  }
                }
              }
            });
            assert.ok(furnDrawCalls > 0 && furnDrawCalls <= 14, `furniture draw calls ${furnDrawCalls} exceeds budget 14`);
            assert.ok(totalRenderables <= 20, `total facility draw calls ${totalRenderables} exceeds budget 20`);
            assert.ok(collisions.fenceSegments.length > 50, 'B-net collision segments missing');

            // Verify collision matches drawn floodlight mast, snow gun, map board and B-net
            const m0 = plan.floodlights[0];
            assert.equal(collisions.isBlocked(m0.x, m0.z, 0.55), true);
            const np0 = plan.nets[0].sections[0].points[0];
            const testPos = new THREE.Vector3(np0.x + np0.hx * 0.05, np0.y, np0.z + np0.hz * 0.05);
            const testVel = new THREE.Vector3(-np0.hx * 4, 0, -np0.hz * 4);
            assert.equal(collisions.resolve(testPos, testVel, 0.55, 0).hitFence, true);
            if (plan.snowGuns.length > 0) {
              assert.equal(collisions.isBlocked(plan.snowGuns[0].x, plan.snowGuns[0].z, 0.55), true);
            }
            if (plan.mapBoards.length > 0) {
              assert.equal(collisions.inBuilding(plan.mapBoards[0].x, plan.mapBoards[0].z, 0.2), true);
            }

            // Verify unlit vs lit spatial illumination factor
            const unlitNight = new NightLightingSystem(
              new THREE.Group(),
              new THREE.Group(),
              [],
              terrain,
              new CollisionWorld(),
              [],
              mobilePerf
            );
            assert.equal(unlitNight.illuminationAt(m0.x, m0.z), 0.08);
            assert.ok(night.illuminationAt(m0.x, m0.z) > 0.9);
          }
        }
      }
    } finally {
      delete globalThis.document;
    }
  }
  const { ridgeMesh,stitchHorizon,ridgeLightGrid } = await load('RidgeMesh');
  const { activeResorts }=JSON.parse(readFileSync('public/data/china_atlas.json'));
  const {crowdTrail}=await load('CrowdSystem');
  const {overviewPins}=await load('OverviewPins');
  const {getLiftSpec}=await server.ssrLoadModule('/src/types.ts');
  const {coverSites,coverSize}=await load('WinterCover');
  // Exercise the physical-to-texture mapping on both sides of the
  // linear region. A half-texel shift would move a ridge by up to 64 m.
  for(let i=0;i<1280;i++){
    const x=slopeCoordinate(i),d=Math.max(0,Math.abs(x)-5120);
    const q=x+Math.sign(x)*(2*d/(1+Math.sqrt(1+d/368.64))-d);
    assert.ok(Math.abs(q/16+639.5-i)<1e-6);
  }
  for(const {id} of activeResorts){
    const local=JSON.parse(readFileSync('public/data/resorts/'+id+'/resort_data.json'));
    assert.ok(local.trails.some(crowdTrail),'missing guest route at '+id);
    assert.ok(coverSites.has(id));
    for (const lift of local.lifts) {
      if (lift.ratedSpeed) {
        assert.equal(getLiftSpec(lift).speedMs,lift.ratedSpeed);
        assert.ok(lift.equipmentSource.startsWith('https://') && lift.capacityHr>0);
      }
    }
    const featured=local.trails.find(t=>t.featured) ?? local.trails[0];
    const [x,y,z]=featured.points[Math.floor((featured.points.length-1)*.4)];
    for(const [w,h] of [[667,375],[1280,800]]) {
      const camera=new THREE.PerspectiveCamera(54,w/h,.25,30000);
      camera.position.set(x,y+2600,z+1800);
      camera.lookAt(x,y,z);
      camera.updateMatrixWorld();
      const pins=overviewPins(local,featured,camera,{getBaseHeight:()=>-1e4},w,h);
      assert.equal(pins[0]?.trail?.id,featured.id,id+' missing selected route');
      assert.equal(new Set(pins.map(p=>p.id)).size,pins.length);
      for(const [i,p] of pins.entries()){
        const cx=p.x+p.dx, cy=p.y+p.dy;
        assert.ok(cx>0 && cx<w && cy>0 && cy<h);
        for(const q of pins.slice(0,i)) assert.ok(Math.abs(cx-q.x-q.dx)>30 || Math.abs(cy-q.y-q.dy)>=34);
      }
    }
    const slope=readFileSync('public/data/resorts/'+id+'/slopes.jpg');
    const sof=slope.indexOf(Buffer.from([255,192,0,17,8]));
    assert.ok(sof>0&&slope.readUInt16BE(slope.length-2)===0xffd9, 'truncated slopes at '+id);
    assert.equal(slope.readUInt16BE(sof+5),1280);
    assert.equal(slope.readUInt16BE(sof+7),1280);
    const field=gunzipSync(readFileSync('public/data/resorts/'+id+'/winter_cover.bin'));
    assert.equal(field.length,coverSize(id)**2);
    if(id==='jiangjunshan'){
      const size=coverSize(id);
      assert.equal(size,2048);
      for(let i=0;i<size;i++){
        const x=10*(i+.5-size*.5);
        const outward=Math.max(0,Math.abs(x)-5120);
        const world=x+Math.sign(x)*outward*outward/4096;
        const d=Math.max(0,Math.abs(world)-5120);
        const back=world+Math.sign(world)*(2*d/(1+Math.sqrt(1+d/1024))-d);
        assert.ok(Math.abs(x-back)<1e-7);
      }
      // Check the signal on two snow faces seen in the station and
      // chase cameras. Quantization must retain both open and shaded ribs.
      for(const [x,z] of [[1587,-3120],[3020,-1415]]){
        const sample=[];
        for(let i=-56;i<=56;i++)for(let j=-56;j<=56;j++){
          const p=(1024+Math.floor(z/10)+j)*size+1024+Math.floor(x/10)+i;
          sample.push(field[p]);
        }
        sample.sort((a,b)=>a-b);
        assert.ok(sample[Math.floor(sample.length*.9)]-sample[Math.floor(sample.length*.1)]>=40);
        assert.ok(sample.filter(a=>a>240).length<.045*sample.length);
      }
      // Fail if the southern tile is missing or the join has an empty row.
      for(let y=0;y<size;y+=5){
        let valid=0;
        for(let x=0;x<size;x++)if(field[y*size+x])valid++;
        assert.ok(valid>size*.72,'terrain coverage at row '+y);
      }
    }
    const levels=new Set();
    for(let j=0;j<field.length;j+=241)levels.add(field[j]);
    assert.ok(levels.size>=15,'saturated or constant winter survey');
    const dir='public/data/resorts/'+id+'/';
    const bounds=JSON.parse(readFileSync(dir+'outer_vista_meta.json'));
    for(const n of [384,640]){
      const g=ridgeMesh(new Uint8Array(readFileSync(dir+'ridge_mesh.bin')).buffer,bounds);
      const fieldMesh=new THREE.PlaneGeometry(bounds.innerWorldSize,bounds.innerWorldSize,n,n);
      fieldMesh.rotateX(-Math.PI/2);
      const original=g.attributes.position.count;
      assert.ok(stitchHorizon(g,fieldMesh,bounds.outerWorldSize),id+' horizon transition');
      const p=g.attributes.position, indices=g.index.array, open=new Set();
      assert.equal(p.count-original,4*n);
      for(let i=original;i<p.count;i++){
        const a=Math.round((p.getX(i)/bounds.innerWorldSize+.5)*n);
        const b=Math.round((p.getZ(i)/bounds.innerWorldSize+.5)*n);
        const j=b*(n+1)+a;
        assert.ok(a===0||a===n||b===0||b===n);
        for(const k of ['position','normal'])for(let c=0;c<3;c++)
          assert.equal(g.attributes[k].array[i*3+c],fieldMesh.attributes[k].array[j*3+c]);
      }
      const res=n===384?513:1025;
      const raster=ridgeLightGrid(g,fieldMesh,bounds.outerWorldSize,res);
      assert.equal(raster?.length,res*res,id+' gap in mountain lighting');
      assert.ok(Math.abs(raster[(raster.length-1)/2])<.001);
      for(let k=0;k<indices.length;k+=357){
        const j=indices[k], x=(p.getX(j)/bounds.outerWorldSize+.5)*(res-1);
        const z=(p.getZ(j)/bounds.outerWorldSize+.5)*(res-1);
        if(!Number.isInteger(x)||!Number.isInteger(z)||j>=original)continue;
        assert.ok(Math.abs(p.getY(j)-raster[x+res*z])<.01,'ridge height mismatch');
      }
      fieldMesh.dispose();
      assert.ok(p.count<=bounds.gridSize**2);
      assert.ok(indices.length>3000);
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        const dx=p.getX(b)-p.getX(a),dz=p.getZ(b)-p.getZ(a);
        assert.ok(dz*(p.getX(c)-p.getX(a))-dx*(p.getZ(c)-p.getZ(a))>0,id+' winding');
        for(let j=0;j<3;j++){
          const x=indices[i+j],y=indices[i+(j+1)%3];
          if(!open.delete(y*65536+x))open.add(x*65536+y);
        }
      }
      let joined=0;
      for(const edge of open){
        const v=edge%65536;
        if(v>=original)joined++;
        const r=Math.max(Math.abs(p.getX(v)),Math.abs(p.getZ(v)));
        assert.ok(r===bounds.outerWorldSize*.5||v>=original&&r===bounds.innerWorldSize*.5,id+' unmatched edge at '+r);
      }
      assert.equal(joined,4*n);
      g.dispose();
    }
  }
  console.log('Horizon topology verified for',activeResorts.length,'resorts');
  const { tilePattern } = await load('TerrainTiles');
  const { QualityController } = await load('Quality');
  const {RouteCurve}=await load('RouteCurve');
  for(const n of [2,5,17,97]){
    const nodes=Array.from({length:n},(_,i)=>new THREE.Vector3(2100-i*36,
      240+i*5+3*Math.sin(i*1.4),-1350+i*i*.12+19*Math.cos(i*.53)));
    for(const curve of [new RouteCurve(nodes),new RouteCurve(nodes.slice().reverse())]){
      const p=new THREE.Vector3(),v=p.clone();
      for(let j=0;j<=2000;j++){
        const u=j/2000;
        curve.frameAt(u,p,v);
        assert.ok(p.distanceTo(curve.getPointAt(u))<1e-8);
        assert.ok(v.distanceTo(curve.getTangentAt(u))<1e-8);
      }
    }
  }
  const { fitSupports } = await load('LiftSupports');
  {
    const {RiderDetail}=await load('RiderDetail');
    const detail=new RiderDetail(),body=new THREE.Group();
    const fitting=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
    fitting.material.name='GoggleFoam';
    const coat=new THREE.SkinnedMesh(new THREE.BoxGeometry(),fitting.material);
    const geo=coat.geometry;
    geo.userData.chaseIndex=Uint16Array.from(geo.index.array.slice(0,24));
    geo.userData.sunIndex=Uint16Array.from(geo.index.array.slice(0,12));
    body.add(fitting,coat);
    const lens=new THREE.PerspectiveCamera(58,1.6,.1,1000);
    detail.prepare(body,body);
    const sun=new THREE.DirectionalLight().shadow;
    detail.mobileShadows(body,sun);
    const target=new THREE.Vector3();
    for(const [distance,visible] of [[120,false],[52,false],[28,true],[53,true],[100,false],[3,true]]){
      lens.position.z=distance;
      detail.update(lens,800,target);
      assert.equal(fitting.material.visible,visible);
      const original={...geo.drawRange};
      for(const [pitch,tris] of [[.18,4],[.054,Math.min(8,original.count/3)],[.025,Math.min(8,original.count/3)],[.005,original.count/3]]){
        sun.camera.right=sun.camera.left+pitch*sun.mapSize.x;
        coat.onBeforeShadow();
        assert.equal(geo.drawRange.count,3*tris);
        coat.onAfterShadow();
        assert.deepEqual(geo.drawRange,original);
      }
    }
    geo.dispose();fitting.geometry.dispose();fitting.material.dispose();
  }
  const {DeckSnow}=await load('Sidecut');
  {
    const results=[];
    for(const hz of [30,60,144]){
      const snow=new DeckSnow();
      for(let j=0;j<hz;j++)snow.step(1/hz,true,17,-.79,.22,.08,0);
      const turn=snow.value.clone();
      assert.ok(turn.x>turn.y&&turn.x<1);
      for(let j=0;j<hz;j++)snow.step(1/hz,false,17,0,0,0,0);
      assert.ok(snow.value.x<turn.x&&snow.value.y>0);
      results.push(snow.value);
    }
    assert.ok(results.every(v=>v.distanceTo(results[0])<1e-8));
  }
  const {SprayBudget,guestQuota}=await load('SnowVFX');
  for(const n of [1,2,3]){
    const rates=Array.from({length:n},(_,i)=>guestQuota(i,n));
    assert.equal(rates.reduce((a,b)=>a+b),180);
    assert.ok(rates.every((v,i)=>v>0&&(!i||v<=rates[i-1])));
  }
  for(const mobile of [true,false])for(const hz of [20,24,30,48,60,90,120,144]){
    const budget=new SprayBudget();
    for(const rate of [0,19.3,693.4,1918.7,4590]){
      let total=0;
      for(let t=0;t<hz;t++)total+=budget.take(1/hz,rate,mobile);
      assert.ok(Math.abs(total-Math.min(rate,1620)*(mobile?.38:1))<1.01);
    }
  }
  for(const wake of [0,.36,.88,1]){
    const budget=new SprayBudget(),quota=[.061,.629-.22*wake,.17+.04*wake,.14+.18*wake];
    const total=[0,0,0,0],outside=[0,0,0,0];
    for(let i=0;i<2500;i++){
      const pick=budget.grain(wake,.061),share=.157+.62*wake;
      total[pick]++;
      if(budget.choose(pick,share,.5+.5*Math.cos(i*2.317)))outside[pick]++;
      for(let j=0;j<4;j++)assert.ok(Math.abs(total[j]-(i+1)*quota[j])<1.4);
      assert.ok(Math.abs(outside[pick]-total[pick]*share)<.82);
    }
    budget.reset();
    assert.equal(budget.grain(wake,.061),1);
  }
  {
    // D2c headless verification: per-instance divisor enforcement on every InstancedBufferGeometry,
    // discrete fine grains + sparse clumps + soft-edged overlapping sheet/powder puffs (zero ribbons/fans,
    // velocity stretch <= 2x), distinct physical height/width regimes (clean carve ankle-knee, hard carve
    // knee-waist, hockey stop waist-head & 2–4 m wide, deep powder straight bow wave + trailing cloud,
    // hard powder turn hanging waist/chest wave, real RidingSurface sink-depth scaling, directional broken
    // landings scaled by impact), shadow-matched live light uniforms, zero-cost calm/forested idle,
    // NPC ring isolation, <= 6 draw calls, mobilePerf tier, and 30/60/120 Hz timestep invariance.
    const { SnowVFX } = await load('SnowVFX');
    const { BlowingSnow } = await load('BlowingSnow');
    const { PisteSpindrift } = await load('PisteSpindrift');
    const { buildSnowSpriteAtlasPixels, SNOW_ATLAS_SIZE } = await load('SnowSpriteAtlas');
    const { terrainLightUniforms } = await load('TerrainLighting');
    const { cellKey32 } = await load('ForestPlacement');
    const {
      PLAYER_SPRAY_CAP,
      PLAYER_MIST_CAP_DESKTOP,
      MAX_VELOCITY_STRETCH,
      SPRAY_KIND_CLUMP,
      SPRAY_KIND_MIST,
      SPRAY_KIND_POWDER_WAVE,
      SPRAY_KIND_SHEET_PUFF,
    } = await load('SprayVolume');
    const {
      ballisticPeakHeight,
      DRAG_CLUMP,
      DRAG_GRAIN,
      DRAG_POWDER_WAVE,
      DRAG_SHEET_PUFF,
      GRAVITY_CLUMP,
      GRAVITY_GRAIN,
      GRAVITY_POWDER_WAVE,
      GRAVITY_SHEET_PUFF,
    } = await load('SprayEmitter');

    assert.equal(BlowingSnow.PROVENANCE, 'inferred');
    assert.equal(PisteSpindrift.PROVENANCE, 'inferred');
    assert.ok(MAX_VELOCITY_STRETCH <= 2.0, `velocity stretch cap ${MAX_VELOCITY_STRETCH} exceeds 2.0x`);

    const flatTerrain = {
      meta: { worldSize: 4000, gridSize: 257, minElev: 800, maxElev: 1600, baseElev: 900, originLat: 47.8, originLon: 88.1 },
      snowDepth: new THREE.DepthTexture(1024, 1024),
      getHeight: () => 0,
      getBaseHeight: () => 0,
      getNormal: (_x, _z, out = new THREE.Vector3()) => out.set(0, 1, 0),
      samplePisteMask: () => 1,
      sampleSplat: (_x, _z, out) => {
        if (out) { out[0] = 0.9; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
        return [0.9, 0, 0, 0];
      },
    };

    // 1. Draw-call budget <= 6, per-instance divisor enforcement on ALL InstancedBufferGeometry attributes,
    //    zero ribbons/Points discs, baked terrain-light + live sun/hemi light + shadow + atlas binding, warmup hooks
    for (const mobilePerf of [false, true]) {
      const vfx = new SnowVFX(flatTerrain, mobilePerf);
      assert.equal(vfx.volume.sheetMesh, undefined, 'stretched sheetMesh ribbon must be removed');
      let renderables = 0;
      let instancedMeshesChecked = 0;
      assertVertexStrides(vfx.group);
      vfx.group.traverse((obj) => {
        if (obj.isMesh || obj.isPoints) {
          renderables++;
          assert.equal(obj.isPoints, undefined, 'no pasted-on gl_Points sprite discs');
          assert.notEqual(obj.name, 'SprayBallisticSheet', 'no stretched ballistic sheet mesh');
          if (obj.geometry?.isInstancedBufferGeometry) {
            instancedMeshesChecked++;
            let instAttrCount = 0;
            for (const [attrName, attr] of Object.entries(obj.geometry.attributes)) {
              const byteStride = attr.isInterleavedBufferAttribute
                ? attr.data.stride * attr.data.array.BYTES_PER_ELEMENT
                : attr.itemSize * attr.array.BYTES_PER_ELEMENT;
              assert.equal(
                byteStride % 4,
                0,
                `${obj.name}.${attrName} byte stride ${byteStride} must be a multiple of 4`
              );
              if (attrName === 'position' || attrName === 'normal' || attrName === 'uv') continue;
              instAttrCount++;
              const hasInstancedInterleaved = Boolean(
                attr.isInterleavedBufferAttribute &&
                attr.data?.isInstancedInterleavedBuffer &&
                (attr.data.meshPerAttribute ?? 0) >= 1
              );
              assert.ok(
                hasInstancedInterleaved,
                `${obj.name}.${attrName} must use InstancedInterleavedBuffer (per-instance divisor)`
              );
            }
            assert.ok(instAttrCount >= 1, `${obj.name} must declare per-instance attributes`);
          }
          const mat = obj.material;
          if (mat.isMeshStandardMaterial) {
            assert.equal(mat.userData.__tlPatched, true, 'CarveTracks must join baked terrain lighting');
          } else if (mat.isShaderMaterial) {
            assert.equal(mat.uniforms.uTlSunVis, terrainLightUniforms.uTlSunVis);
            assert.equal(mat.uniforms.uTlSkyVis, terrainLightUniforms.uTlSkyVis);
            assert.equal(mat.uniforms.uTlBounds, terrainLightUniforms.uTlBounds);
            assert.equal(mat.uniforms.uSnowDepth.value, flatTerrain.snowDepth);
            assert.ok(mat.uniforms.uSnowAtlas?.value?.isDataTexture, 'must bind procedural snow sprite atlas');
            assert.ok(typeof mat.uniforms.uSunIntensity?.value === 'number', 'must wire live sun intensity');
            assert.ok(mat.uniforms.uHemiSky?.value?.isColor, 'must wire live hemisphere sky color');
            assert.equal(mat.defines.USE_SNOW_SHADOW, '1');
            if (mobilePerf) assert.equal(mat.defines.SNOW_MOBILE_VFX, '1');
          }
        }
      });
      assert.ok(renderables <= 6, `SnowVFX draw calls ${renderables} exceeds 6`);
      assert.equal(instancedMeshesChecked, 4, 'all 4 instanced VFX meshes must be divisor-checked');

      // Live sun & hemisphere light syncing via expose()
      const testSun = new THREE.DirectionalLight(0xffb066, 6.2);
      const testHemi = new THREE.HemisphereLight(0x7c9bc6, 0xd0b098, 1.42);
      vfx.expose(new THREE.PerspectiveCamera(), 1080, 0, new THREE.Matrix4(), testSun, testHemi);
      assert.equal(vfx.uniforms.uSunIntensity.value, 6.2);
      assert.equal(vfx.uniforms.uHemiIntensity.value, 1.42);
      assert.ok(Math.abs(vfx.uniforms.uHemiSky.value.b - testHemi.color.b) < 1e-6);

      // Warmup pre-allocates & activates 1-instance draws for PSO compilation, then restores idle state
      vfx.beginWarmup();
      assert.equal(vfx.volume.grainMesh.visible, true);
      assert.equal(vfx.volume.mistMesh.visible, true);
      assert.equal(vfx.blowing.mesh.visible, true);
      assert.equal(vfx.canopy.mesh.visible, true);
      assert.ok(vfx.volume.grainMesh.geometry.instanceCount >= 1);
      assert.ok(vfx.volume.mistMesh.geometry.instanceCount >= 1);
      vfx.endWarmup();
      assert.equal(vfx.volume.grainMesh.visible, false);
      assert.equal(vfx.volume.mistMesh.visible, false);
      assert.equal(vfx.blowing.mesh.visible, false);
      assert.equal(vfx.canopy.mesh.visible, false);
    }

    // 2. Distinct physical signatures across glide, speed stream (>10 m/s), clean/hard carve (ski & snowboard),
    //    hockey stop, deep powder straight bow wave & focused curling turns (ski/board L/R), and landing
    const runManeuver = ({
      style = 'ski',
      edge = 0,
      slip = 0,
      load = 1,
      braking = 0,
      powder = 0,
      speed = 15,
      grinding = false,
      landing = false,
      landingPeak = 0.88,
      hz = 60,
      seconds = 0.8,
      mobile = false,
      terrainOverride = flatTerrain,
      rideY = 0,
    }) => {
      const vfx = new SnowVFX(terrainOverride, mobile);
      const cam = new THREE.Vector3(0, rideY + 1.8, 4);
      const pos = new THREE.Vector3(0, rideY, 0);
      const heading = 0;
      const track = heading + slip;
      const vel = new THREE.Vector3(-Math.sin(track) * speed, 0, -Math.cos(track) * speed);
      const steps = Math.round(seconds * hz);
      const dt = 1 / hz;
      let totalGrains = 0;
      let totalMist = 0;
      let maxLandingBurst = 0;
      for (let i = 0; i < steps; i++) {
        const tSec = i * dt;
        pos.addScaledVector(vel, dt);
        pos.y = rideY;
        cam.set(pos.x, pos.y + 1.7, pos.z + 3.5);
        const air = landing && tSec < 0.199999;
        const impact = landing && !air ? Math.max(0, landingPeak - (tSec - 0.2) * 3.8) : 0;
        vfx.setRiderDynamics(load, slip, edge * 0.72, null, 0);
        vfx.update(dt, cam, pos, vel, heading, edge, braking, air, impact, style, true, grinding, -0.15, 0.15, powder);
        totalGrains += vfx.diagnostics.lastPlayerGrains;
        totalMist += vfx.diagnostics.lastPlayerMist;
        maxLandingBurst = Math.max(maxLandingBurst, vfx.diagnostics.lastLandingBurst);
      }
      // Measure actual ballistic apex height & sprite radius bounds from emitted grain & mist buffers
      const arr = vfx.volume.particles.array;
      const nSlots = Math.min(PLAYER_SPRAY_CAP, vfx.sprayCursor || (totalGrains > 0 ? PLAYER_SPRAY_CAP : 0));
      const peaks = [];
      for (let i = 0; i < nSlots; i++) {
        const o = i * 10;
        const life = arr[o + 8];
        if (life <= 0) continue;
        const sizeKind = arr[o + 6];
        const kind = Math.floor(sizeKind / 16 + 0.0001);
        const rad = sizeKind - kind * 16;
        assert.ok(rad >= 0.0089 && rad <= 0.0601, `grain/clump radius ${rad} outside 0.9–6 cm (1.8–12 cm diameter)`);
        const vy = arr[o + 4];
        const h = kind === SPRAY_KIND_CLUMP
          ? ballisticPeakHeight(vy, GRAVITY_CLUMP, DRAG_CLUMP)
          : ballisticPeakHeight(vy, GRAVITY_GRAIN, DRAG_GRAIN);
        peaks.push(h);
      }
      const mistArr = vfx.volume.mistBuffer.array;
      const nMist = Math.min(vfx.volume.mistPlayerCursor || (totalMist > 0 ? PLAYER_MIST_CAP_DESKTOP : 0), PLAYER_MIST_CAP_DESKTOP);
      const wavePeaks = [];
      for (let i = 0; i < nMist; i++) {
        const o = i * 10;
        if (mistArr[o + 8] <= 0) continue;
        const sk = mistArr[o + 6];
        const kind = Math.floor(sk / 16 + 0.0001);
        const rad = sk - kind * 16;
        if (kind === SPRAY_KIND_SHEET_PUFF) {
          assert.ok(rad >= 0.089 && rad <= 0.251, `sheet puff base radius ${rad} outside 9–25 cm`);
        } else {
          assert.ok(rad >= 0.089 && rad <= 0.381, `powder/mist puff base radius ${rad} outside 9–38 cm`);
        }
        if (kind === SPRAY_KIND_POWDER_WAVE) {
          wavePeaks.push(ballisticPeakHeight(mistArr[o + 4], GRAVITY_POWDER_WAVE, DRAG_POWDER_WAVE));
        }
      }
      peaks.sort((a, b) => a - b);
      wavePeaks.sort((a, b) => a - b);
      const p95PeakH = peaks.length ? peaks[Math.floor(peaks.length * 0.95)] : 0;
      const p95WaveH = wavePeaks.length ? wavePeaks[Math.floor(wavePeaks.length * 0.95)] : 0;
      return { vfx, totalGrains, totalMist, totalEmitted: totalGrains + totalMist + maxLandingBurst, maxLandingBurst, p95PeakH, p95WaveH };
    };

    // Slow upright straight glide (<= 10 m/s) emits 0 carve spray and 0 speed-stream grains
    const slowGlide = runManeuver({ style: 'ski', edge: 0.02, slip: 0, load: 1.0, speed: 8.5 });
    assert.equal(slowGlide.totalGrains, 0, 'slow upright glide (<=10 m/s) should emit zero spray');
    assert.equal(slowGlide.vfx.volume.grainMesh.visible, false);
    assert.equal(slowGlide.vfx.volume.mistMesh.visible, false);

    // Fast upright straight glide (> 10 m/s) emits ONLY low skimming speed-stream chips (zero mist, zero when grinding)
    const fastGlide = runManeuver({ style: 'snowboard', edge: 0.01, slip: 0, load: 1.0, speed: 20, seconds: 1.0 });
    assert.equal(fastGlide.totalMist, 0, 'straight piste glide must emit zero mist puffs');
    assert.equal(fastGlide.vfx.volume.mistMesh.visible, false, 'straight piste glide must keep SprayMist hidden');
    assert.ok(fastGlide.vfx.diagnostics.emittedStreamChips >= 15, `fast straight glide (>10 m/s) must emit speed stream chips (got ${fastGlide.vfx.diagnostics.emittedStreamChips})`);
    assert.equal(fastGlide.vfx.diagnostics.emittedStreamChips, fastGlide.totalGrains, 'straight glide should emit stream chips only');
    {
      const arr = fastGlide.vfx.volume.particles.array;
      const nSlots = fastGlide.vfx.sprayCursor;
      for (let i = 0; i < nSlots; i++) {
        const o = i * 10;
        const sk = arr[o + 6];
        const kind = Math.floor(sk / 16 + 0.0001);
        const rad = sk - kind * 16;
        const vx = Math.abs(arr[o + 3]);
        const vy = arr[o + 4];
        const vz = arr[o + 5];
        const life = arr[o + 8];
        assert.equal(kind, 2, 'stream grain must be SPRAY_KIND_CHIP');
        assert.ok(vx >= 1.79 && vx <= 5.21, `stream outward speed ${vx} outside 1.8–5.2 m/s`);
        assert.ok(vy >= 0.54 && vy <= 1.47, `stream upward speed ${vy} outside 0.55–1.46 m/s`);
        const carryFrac = -vz / 20;
        assert.ok(carryFrac >= 0.039 && carryFrac <= 0.126, `stream forward carry ${carryFrac} outside 4–12.5%`);
        assert.ok(rad >= 0.0139 && rad <= 0.0371, `stream chip radius ${rad} outside 14–37 mm`);
        assert.ok(life >= 0.309 && life <= 0.431, `stream chip life ${life} outside 0.31–0.43 s`);
      }
    }
    const grindFast = runManeuver({ style: 'snowboard', edge: 0.01, slip: 0, load: 1.0, speed: 22, grinding: true });
    assert.equal(grindFast.totalGrains, 0, 'grinding must emit zero stream chips');

    // Fast clean carve emits stream chips scaled by smoothstep(speed,10,26)*(1-0.75*scuff)*(1-pow)
    const fastCarve = runManeuver({ style: 'snowboard', edge: 0.44, slip: 0.03, load: 1.2, speed: 24, seconds: 1.0 });
    assert.ok(fastCarve.vfx.diagnostics.emittedStreamChips >= 30, 'fast clean piste carve must emit stream chips');

    const skiClean = runManeuver({ style: 'ski', edge: 0.42, slip: 0.04, load: 1.15, speed: 14 });
    const boardClean = runManeuver({ style: 'snowboard', edge: 0.40, slip: 0.04, load: 1.15, speed: 14 });
    const skiHard = runManeuver({ style: 'ski', edge: 0.78, slip: 0.18, load: 1.60, speed: 17 });
    const boardHard = runManeuver({ style: 'snowboard', edge: 0.72, slip: 0.18, load: 1.60, speed: 17 });
    const hockeyStop = runManeuver({ style: 'snowboard', edge: 0.38, slip: 1.18, load: 1.45, braking: 0.95, speed: 13 });
    const powderStraight = runManeuver({ style: 'snowboard', edge: 0.0, slip: 0.0, load: 1.0, powder: 1.0, speed: 16.5 });
    const powderTurn = runManeuver({ style: 'snowboard', edge: 0.56, slip: 0.20, load: 1.38, powder: 0.95, speed: 14 });
    const stompLanding = runManeuver({ style: 'ski', edge: 0.02, slip: 0, load: 1.75, speed: 12, landing: true, landingPeak: 0.88 });
    const softLanding = runManeuver({ style: 'ski', edge: 0.02, slip: 0, load: 1.15, speed: 12, landing: true, landingPeak: 0.14 });

    // Snowboard carve must be rich & unmistakable; grain family must be mostly fine grains with few clumps
    assert.ok(boardClean.totalGrains > 250 && skiClean.totalGrains > 220, 'clean ski & snowboard carves must emit rich granular spray');
    assert.ok(boardHard.totalGrains > 480 && skiHard.totalGrains > 480, 'hard ski & snowboard carves must emit dense spray');
    {
      const d = boardHard.vfx.diagnostics;
      const clumpRatio = d.emittedClumps / Math.max(1, d.emittedGrains + d.emittedChips + d.emittedClumps);
      assert.ok(clumpRatio <= 0.11, `clump ratio ${clumpRatio} too high (should be many fine grains, few clumps)`);
    }

    // Exact height regimes: clean carve ankle-knee, hard carve knee-waist, hockey stop waist-head & 2–4 m wide
    assert.ok(skiClean.p95PeakH >= 0.15 && skiClean.p95PeakH <= 0.55, `clean ski carve p95 height ${skiClean.p95PeakH}m not ankle-to-knee`);
    assert.ok(boardClean.p95PeakH >= 0.15 && boardClean.p95PeakH <= 0.58, `clean board carve p95 height ${boardClean.p95PeakH}m not ankle-to-knee`);
    assert.ok(skiHard.p95PeakH >= 0.45 && skiHard.p95PeakH <= 1.15, `hard ski carve p95 height ${skiHard.p95PeakH}m not knee-to-waist`);
    assert.ok(boardHard.p95PeakH >= 0.45 && boardHard.p95PeakH <= 1.18, `hard board carve p95 height ${boardHard.p95PeakH}m not knee-to-waist`);
    assert.ok(hockeyStop.p95PeakH >= 0.95 && hockeyStop.p95PeakH <= 1.85, `hockey stop p95 height ${hockeyStop.p95PeakH}m not waist-to-head`);
    assert.ok(
      hockeyStop.vfx.diagnostics.plumeWidthM >= 2.0 && hockeyStop.vfx.diagnostics.plumeWidthM <= 4.0,
      `hockey stop plume width ${hockeyStop.vfx.diagnostics.plumeWidthM}m not 2–4 m`
    );
    // Measure actual live particle broadside span (particles emitted in last 0.35 s, evaluated at current snowTime)
    {
      const arr = hockeyStop.vfx.spray.array;
      const now = hockeyStop.vfx.uniforms.uSnowTime.value;
      let minZ = Infinity, maxZ = -Infinity;
      const nSlots = Math.min(PLAYER_SPRAY_CAP, hockeyStop.vfx.sprayCursor || PLAYER_SPRAY_CAP);
      for (let i = 0; i < nSlots; i++) {
        const o = i * 10;
        const age = now - arr[o + 7];
        const life = arr[o + 8];
        if (life <= 0 || age < 0 || age > Math.min(life, 0.35)) continue;
        const run = (1 - Math.exp(-DRAG_GRAIN * age)) / DRAG_GRAIN;
        const pz = arr[o + 2] + arr[o + 5] * run;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      const liveWidth = maxZ - minZ;
      assert.ok(liveWidth >= 2.0 && liveWidth <= 4.2, `live hockey stop particle width ${liveWidth}m not 2–4 m`);
    }

    // Deep powder straight at 56–60 km/h (15.6–16.5 m/s): symmetrical shin-to-knee bow wave on BOTH sides + soft trailing cloud
    {
      assert.ok(powderStraight.totalMist > 100 && powderStraight.totalGrains > 300, '60 km/h deep powder must push thick continuous bow wave & cloud');
      assert.ok(powderStraight.p95WaveH >= 0.35 && powderStraight.p95WaveH <= 0.78, `straight powder bow wave height ${powderStraight.p95WaveH}m should be shin to knee height`);
      assert.ok(powderStraight.vfx.diagnostics.emittedPowderWaves > 60 && powderStraight.vfx.diagnostics.emittedMist > 25, 'straight powder must emit both bow wave and soft trailing cloud');
      const mArr = powderStraight.vfx.volume.mistBuffer.array;
      const nM = Math.min(PLAYER_MIST_CAP_DESKTOP, powderStraight.vfx.volume.mistPlayerCursor || PLAYER_MIST_CAP_DESKTOP);
      let leftWave = 0, rightWave = 0;
      for (let i = 0; i < nM; i++) {
        const kind = Math.floor(mArr[i * 10 + 6] / 16 + 0.0001);
        if (kind !== SPRAY_KIND_POWDER_WAVE) continue;
        const vx = mArr[i * 10 + 3];
        if (vx < -1.0) leftWave++;
        if (vx > 1.0) rightWave++;
      }
      assert.ok(leftWave >= 25 && rightWave >= 25, `straight powder bow wave must push to both sides (L=${leftWave}, R=${rightWave})`);
    }

    // Hard powder turns at 56 km/h (ski left/right & snowboard left/right):
    //   dense curling wave focused off the loaded outside edge, rising to waist/chest, hanging 0.6–1.2 s + soft trail
    {
      assert.ok(powderTurn.p95PeakH >= 1.10, `powder turn grain p95 height ${powderTurn.p95PeakH}m must rise to waist/chest`);
      assert.ok(powderTurn.p95WaveH >= 1.00 && powderTurn.p95WaveH <= 1.80, `powder turn wave height ${powderTurn.p95WaveH}m must rise to waist/chest`);
      const mistArr = powderTurn.vfx.volume.mistBuffer.array;
      const nM = Math.min(PLAYER_MIST_CAP_DESKTOP, powderTurn.vfx.volume.mistPlayerCursor || PLAYER_MIST_CAP_DESKTOP);
      let maxWaveLife = 0;
      let maxMistLife = 0;
      let waveCount = 0;
      let paleCount = 0;
      for (let i = 0; i < nM; i++) {
        const kind = Math.floor(mistArr[i * 10 + 6] / 16 + 0.0001);
        const life = mistArr[i * 10 + 8];
        if (kind === SPRAY_KIND_POWDER_WAVE) {
          waveCount++;
          maxWaveLife = Math.max(maxWaveLife, life);
        } else if (kind === SPRAY_KIND_MIST) {
          paleCount++;
          maxMistLife = Math.max(maxMistLife, life);
        }
      }
      assert.ok(waveCount > 80 && maxWaveLife >= 1.0, `powder turn wave must hang 0.6–1.2 s (count=${waveCount}, maxLife=${maxWaveLife})`);
      assert.ok(paleCount > 25 && maxMistLife > 1.35, 'powder turn must leave lingering soft cloud > 1.35 s');

      // Verify all 4 hard-turn configurations (ski L/R, snowboard L/R at 56 km/h) focus coherently off the loaded outside edge
      for (const st of ['ski', 'snowboard']) {
        for (const edgeSign of [1, -1]) {
          const turn = runManeuver({ style: st, edge: edgeSign * 0.62, slip: -edgeSign * 0.18, load: 1.45, powder: 1.0, speed: 15.6 });
          assert.ok(turn.p95WaveH >= 1.00 && turn.p95WaveH <= 1.80, `${st} powder turn (${edgeSign}) wave height ${turn.p95WaveH}m must reach waist/chest`);
          const expectedDir = -edgeSign; // edge > 0 leans left -> outside throw is -X? Wait: outSide = -sign(edge)
          const arr = turn.vfx.volume.mistBuffer.array;
          const cnt = Math.min(PLAYER_MIST_CAP_DESKTOP, turn.vfx.volume.mistPlayerCursor || PLAYER_MIST_CAP_DESKTOP);
          let focused = 0, totalW = 0;
          for (let i = 0; i < cnt; i++) {
            const kind = Math.floor(arr[i * 10 + 6] / 16 + 0.0001);
            if (kind !== SPRAY_KIND_POWDER_WAVE) continue;
            totalW++;
            if (arr[i * 10 + 3] * expectedDir > 1.0) focused++;
          }
          assert.ok(totalW > 60 && focused >= totalW * 0.90, `${st} powder turn (${edgeSign}) wave must focus off loaded edge (${focused}/${totalW})`);
        }
      }
    }

    // Real sink-depth scaling with smooth RidingSurface below visible SnowCover:
    //   deeper real sink emits stronger powder wave & emerges near visible snow collar (never buried underground!)
    {
      const makeCoveredTerrain = (packDepthM) => ({
        ...flatTerrain,
        cover: {
          groomed: () => 0,
          banks: { clear: () => true, at: () => 0 },
          depthAtNode: () => packDepthM,
          contact: { plane: new THREE.Vector4(0, 0, 0, 0), foot: new THREE.Vector4(0, 0, 0, 0), getHeight: () => 0 },
          window: new THREE.Vector3(0, 0, -1),
        },
        getBaseHeight: () => 0,
        getHeight: () => packDepthM,
      });
      const shallowPow = runManeuver({
        style: 'snowboard', edge: 0.25, slip: 0.05, load: 1.15, powder: 1.0, speed: 15,
        terrainOverride: makeCoveredTerrain(0.10), rideY: 0.07,
      });
      const deepPow = runManeuver({
        style: 'snowboard', edge: 0.25, slip: 0.05, load: 1.15, powder: 1.0, speed: 15,
        terrainOverride: makeCoveredTerrain(0.50), rideY: 0.22,
      });
      assert.ok(deepPow.vfx.diagnostics.realSinkDepthM > shallowPow.vfx.diagnostics.realSinkDepthM + 0.15, 'realSinkDepthM must measure visible snow minus ride level');
      assert.ok(deepPow.vfx.diagnostics.powderDrive > shallowPow.vfx.diagnostics.powderDrive + 0.35, 'powderDrive must scale with real sink depth');
      assert.ok(deepPow.totalMist > shallowPow.totalMist * 1.4, 'deeper real powder sink must emit thicker wave');
      // Emerge at visible snow collar (~0.50 m), NOT buried at rideY (0.22 m)
      const firstWaveY = deepPow.vfx.volume.mistBuffer.array[1];
      assert.ok(firstWaveY >= 0.48, `powder wave Y=${firstWaveY} must emerge at visible snow surface (~0.50m), not buried at rideY=0.22m`);
    }

    // Verify ski carve emits from two laterally separated ski rails whereas snowboard carve emits from one rail
    {
      const skiX = [];
      const boardX = [];
      for (let i = 0; i < skiClean.vfx.sprayCursor; i++) skiX.push(skiClean.vfx.spray.array[i * 10]);
      for (let i = 0; i < boardClean.vfx.sprayCursor; i++) boardX.push(boardClean.vfx.spray.array[i * 10]);
      const skiSpan = Math.max(...skiX) - Math.min(...skiX);
      const boardSpan = Math.max(...boardX) - Math.min(...boardX);
      assert.ok(skiSpan > boardSpan + 0.10, `twin-ski edge lateral span (${skiSpan}) must exceed single board rail (${boardSpan})`);
    }

    // Verify landing throws snow forward & to the sides along travel (NO symmetrical doughnut ring),
    // concentrated under tail & nose, and scales steeply with impact speed (soft landing = small puff only).
    {
      assert.ok(stompLanding.maxLandingBurst >= 120, 'hard stomp landing must fire a rich directional splash');
      assert.ok(softLanding.maxLandingBurst > 0 && softLanding.maxLandingBurst <= 35, `soft landing must emit a small puff only (got ${softLanding.maxLandingBurst})`);
      assert.ok(stompLanding.maxLandingBurst >= softLanding.maxLandingBurst * 5, 'landing burst must scale steeply with impact speed');
      assert.ok(stompLanding.p95PeakH >= 0.22 && stompLanding.p95PeakH <= 0.78, `stomp landing height ${stompLanding.p95PeakH}m out of range`);
      assert.ok(softLanding.p95PeakH < stompLanding.p95PeakH * 0.55, 'soft landing puff must stay much lower than hard stomp');
      const arr = stompLanding.vfx.spray.array;
      const nBurst = stompLanding.vfx.sprayCursor;
      let fwdSide = 0, backOnly = 0, leftSide = 0, rightSide = 0;
      for (let i = 0; i < nBurst; i++) {
        const vx = arr[i * 10 + 3];
        const vz = arr[i * 10 + 5];
        // Travel is along -Z at 12 m/s: forward-and-sideways snow keeps strong -Z velocity
        if (vz < -4.0) fwdSide++;
        if (vz > 0.5) backOnly++;
        if (vx > 0.8) rightSide++;
        if (vx < -0.8) leftSide++;
      }
      assert.ok(fwdSide > nBurst * 0.75 && backOnly === 0, `landing must throw forward & sideways along travel, not a backward ring (fwd=${fwdSide}/${nBurst}, back=${backOnly})`);
      assert.ok(leftSide >= 18 && rightSide >= 18, `landing must throw irregular spray to both sides (L=${leftSide}, R=${rightSide})`);
    }

    // D2e-1: Piste carve fan at 45–60 km/h & >= 35 deg edge spans the whole loaded edge,
    //        fans fast to the outside of the turn, reaches knee-high at 60 km/h, stays subtle on
    //        clean light carves, builds & fades smoothly with edge pressure (no binary on/off jump).
    {
      const carve60Board = runManeuver({ style: 'snowboard', edge: 0.65, slip: 0.10, load: 1.38, speed: 16.7 });
      const carve60Ski = runManeuver({ style: 'ski', edge: 0.65, slip: 0.09, load: 1.39, speed: 16.7 });
      const carve45Board = runManeuver({ style: 'snowboard', edge: 0.59, slip: 0.06, load: 1.28, speed: 12.5 });
      const lightCarve = runManeuver({ style: 'snowboard', edge: 0.36, slip: 0.02, load: 1.10, speed: 12.5 });
      const smallSkidCarve = runManeuver({ style: 'snowboard', edge: 0.65, slip: 0.24, load: 1.42, speed: 16.7 });

      // Clean light carve stays subtle; 45–60 km/h 35+ deg carve clearly stronger; small skid more still
      assert.ok(carve45Board.totalMist > lightCarve.totalMist * 4, '45 km/h 36 deg carve must clearly exceed subtle light carve');
      assert.ok(carve60Board.totalMist > carve45Board.totalMist * 1.3, '60 km/h carve fan must build over 45 km/h');
      assert.ok(carve60Ski.totalMist >= 140 && carve60Board.totalMist >= 140, '60 km/h 39 deg ski & board carves must throw dense fan sheet');
      assert.ok(smallSkidCarve.totalMist > carve60Board.totalMist, 'small skid must throw clearly more than clean carve');

      // Knee-high sheet (~0.45–0.70 m) and strong outward fan speed at 60 km/h, spanning the WHOLE loaded edge
      for (const [label, res] of [['board60', carve60Board], ['ski60', carve60Ski]]) {
        const mArr = res.vfx.volume.mistBuffer.array;
        const nM = Math.min(PLAYER_MIST_CAP_DESKTOP, res.vfx.volume.mistPlayerCursor || PLAYER_MIST_CAP_DESKTOP);
        const heights = [], outs = [];
        let frontEdge = 0, rearEdge = 0;
        const now = res.vfx.uniforms.uSnowTime.value;
        const endZ = -16.7 * Math.cos(0.10) * 0.8;
        for (let i = 0; i < nM; i++) {
          const o = i * 10;
          if (mArr[o + 8] <= 0) continue;
          const kind = Math.floor(mArr[o + 6] / 16 + 0.0001);
          if (kind !== SPRAY_KIND_SHEET_PUFF) continue;
          heights.push(ballisticPeakHeight(mArr[o + 4], GRAVITY_SHEET_PUFF, DRAG_SHEET_PUFF));
          outs.push(-mArr[o + 3]); // edge > 0 -> outside is -X
          // Check spawn Z relative to rider at birth time (whole loaded edge, not tail-only!)
          const birthZ = -16.7 * Math.cos(label === 'board60' ? 0.10 : 0.09) * mArr[o + 7];
          const relZ = mArr[o + 2] - birthZ;
          if (relZ < -0.20) frontEdge++;
          if (relZ > 0.20) rearEdge++;
        }
        void now; void endZ;
        heights.sort((a, b) => a - b);
        outs.sort((a, b) => a - b);
        const p95H = heights[Math.floor(heights.length * 0.95)];
        const medOut = outs[Math.floor(outs.length * 0.5)];
        assert.ok(p95H >= 0.45 && p95H <= 0.72, `${label} sheet p95 height ${p95H.toFixed(3)}m must be knee-high`);
        assert.ok(medOut >= 4.0, `${label} outward fan speed ${medOut.toFixed(2)}m/s must clear the tail cleanly`);
        assert.ok(frontEdge >= 15 && rearEdge >= 15, `${label} must throw from whole loaded edge (front=${frontEdge}, rear=${rearEdge})`);
      }

      // Smooth continuous edge-pressure sweep: no binary switch on/off across edge 0..0.72
      const pressureSamples = [];
      for (let s = 0; s <= 18; s++) {
        const e = (s / 18) * 0.72;
        const ld = 1.0 + 0.55 * e * e;
        const r = runManeuver({ style: 'snowboard', edge: e, slip: 0.05 * e, load: ld, speed: 16.0, seconds: 0.25 });
        pressureSamples.push(r.totalMist);
      }
      let maxJump = 0;
      for (let i = 1; i < pressureSamples.length; i++) {
        assert.ok(pressureSamples[i] >= pressureSamples[i - 1] - 2, 'carve sheet must build monotonically with edge pressure');
        maxJump = Math.max(maxJump, pressureSamples[i] - pressureSamples[i - 1]);
      }
      const peakMist = pressureSamples[pressureSamples.length - 1];
      assert.ok(peakMist > 35 && maxJump < peakMist * 0.32, `carve sheet must ramp smoothly (maxJump=${maxJump}/${peakMist})`);
    }

    // D2e-2: Butter snow — pressed nose/tail scrapes a fan of grains + low scrape puffs,
    //        leaves a low puff at pop and landing, invariant across 60/120 Hz, and extensible via ButterSnowContact
    {
      const butterCounts = [];
      for (const hz of [60, 120]) {
        const bvfx = new SnowVFX(flatTerrain, false);
        const pos = new THREE.Vector3(), patch = new THREE.Vector3(), vel = new THREE.Vector3(0, 0, -7.5);
        for (let i = 0; i < hz; i++) {
          const t = i / hz;
          pos.set(0, 0, -7.5 * t);
          patch.set(0.36 * Math.sin(t * 7.2), 0.002, pos.z - 0.36 * Math.cos(t * 7.2));
          const hop = t >= 0.35 && t < 0.60;
          bvfx.update(1 / hz, pos, pos, vel, 0, 0.2, 0, hop, 0, 'snowboard', true, false, -0.15, 0.15, 0, patch);
        }
        const pd = bvfx.pressDiagnostics;
        assert.ok(pd.totalScrapeGrains >= 250, `butter scrape must emit rich grain fan (got ${pd.totalScrapeGrains})`);
        assert.ok(pd.totalScrapePuffs >= 25, `butter scrape must emit low snow-dust puffs (got ${pd.totalScrapePuffs})`);
        assert.ok(pd.totalPopPuffs >= 8, `butter pop must leave a low puff (got ${pd.totalPopPuffs})`);
        assert.ok(pd.totalLandingPuffs >= 10, `butter landing must leave a low puff (got ${pd.totalLandingPuffs})`);
        butterCounts.push({ ...pd });
      }
      assert.equal(butterCounts[0].totalPopPuffs, butterCounts[1].totalPopPuffs, 'pop puff count invariant across 60/120 Hz');
      assert.equal(butterCounts[0].totalLandingPuffs, butterCounts[1].totalLandingPuffs, 'landing puff count invariant across 60/120 Hz');
      assert.ok(Math.abs(butterCounts[0].totalScrapeGrains - butterCounts[1].totalScrapeGrains) <= 3, 'butter scrape grains invariant across 60/120 Hz');

      // Extensible ButterSnowContact interface scales smoothly with explicit pressure & slip
      const lowP = new SnowVFX(flatTerrain, false);
      const highP = new SnowVFX(flatTerrain, false);
      const pos = new THREE.Vector3(), patch = new THREE.Vector3(), vel = new THREE.Vector3(0, 0, -7);
      for (let i = 0; i < 30; i++) {
        pos.set(0, 0, -7 * (i / 60));
        patch.set(0.25, 0.002, pos.z - 0.3);
        lowP.update(1 / 60, pos, pos, vel, 0, 0, 0, false, 0, 'snowboard', true, false, -0.15, 0.15, 0, { point: patch, pressure: 0.4, slip: 0.2 });
        highP.update(1 / 60, pos, pos, vel, 0, 0, 0, false, 0, 'snowboard', true, false, -0.15, 0.15, 0, { point: patch, pressure: 1.3, slip: 1.1 });
      }
      assert.ok(highP.pressDiagnostics.totalScrapeGrains > lowP.pressDiagnostics.totalScrapeGrains * 2.5, 'ButterSnowContact pressure & slip must drive scrape rate');
    }

    // D2e-3: Straight powder running breaks up round puffs — torn non-circular Row 2/3 atlas shapes,
    //        more fine powder per puff, and shorter tighter bow-wave puff life than hanging powder turns
    {
      const straightGrainToPuff = powderStraight.totalGrains / Math.max(1, powderStraight.totalMist);
      const turnGrainToPuff = powderTurn.totalGrains / Math.max(1, powderTurn.totalMist);
      assert.ok(straightGrainToPuff > turnGrainToPuff * 1.35, `straight powder must favor fine powder over puffs (${straightGrainToPuff.toFixed(1)} vs ${turnGrainToPuff.toFixed(1)})`);
      const mArr = powderStraight.vfx.volume.mistBuffer.array;
      const nM = Math.min(PLAYER_MIST_CAP_DESKTOP, powderStraight.vfx.volume.mistPlayerCursor || PLAYER_MIST_CAP_DESKTOP);
      let maxBowWaveLife = 0;
      for (let i = 0; i < nM; i++) {
        const kind = Math.floor(mArr[i * 10 + 6] / 16 + 0.0001);
        if (kind === SPRAY_KIND_POWDER_WAVE) maxBowWaveLife = Math.max(maxBowWaveLife, mArr[i * 10 + 8]);
      }
      assert.ok(maxBowWaveLife > 0.35 && maxBowWaveLife <= 0.68, `straight powder bow-wave puff life ${maxBowWaveLife.toFixed(2)}s must stay tight (no detached floating balls)`);

      const px = buildSnowSpriteAtlasPixels(SNOW_ATLAS_SIZE);
      const tilePx = SNOW_ATLAS_SIZE / 4;
      for (const row of [2, 3]) {
        let cvSum = 0;
        for (let col = 0; col < 4; col++) {
          const radii = [];
          for (let a = 0; a < 32; a++) {
            const th = (a / 32) * Math.PI * 2;
            let maxR = 0;
            for (let step = 1; step < tilePx * 0.48; step++) {
              const ix = Math.min(tilePx - 1, Math.max(0, Math.round(tilePx * 0.5 + Math.cos(th) * step)));
              const iy = Math.min(tilePx - 1, Math.max(0, Math.round(tilePx * 0.5 + Math.sin(th) * step)));
              const alpha = px[((row * tilePx + iy) * SNOW_ATLAS_SIZE + (col * tilePx + ix)) * 4] / 255;
              if (alpha > 0.22) maxR = step;
            }
            radii.push(maxR);
          }
          const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
          const sd = Math.sqrt(radii.reduce((s, r) => s + (r - mean) * (r - mean), 0) / radii.length);
          cvSum += sd / Math.max(1, mean);
        }
        assert.ok(cvSum / 4 >= 0.20, `atlas row ${row} radial CV ${(cvSum / 4).toFixed(3)} too circular (must be torn non-round shapes)`);
      }
    }

    // 3. 30, 60, and 120 Hz timestep invariance + mobilePerf cheaper path + bounded updateRanges
    const ref60 = runManeuver({ style: 'snowboard', edge: 0.68, slip: 0.22, load: 1.5, powder: 0.35, landing: true, hz: 60, seconds: 1.0 });
    for (const hz of [30, 120]) {
      const runHz = runManeuver({ style: 'snowboard', edge: 0.68, slip: 0.22, load: 1.5, powder: 0.35, landing: true, hz, seconds: 1.0 });
      assert.equal(runHz.maxLandingBurst, ref60.maxLandingBurst, `landing burst must match at ${hz} Hz`);
      assert.ok(
        Math.abs(runHz.totalGrains - ref60.totalGrains) <= 3,
        `grain emission mismatch at ${hz} Hz: ${runHz.totalGrains} vs ${ref60.totalGrains}`
      );
      assert.ok(
        Math.abs(runHz.totalMist - ref60.totalMist) <= 3,
        `mist emission mismatch at ${hz} Hz: ${runHz.totalMist} vs ${ref60.totalMist}`
      );
      assert.ok(runHz.vfx.spray.updateRanges.length <= 4, 'pooled updateRanges must never grow unbounded');
    }
    const mobRun = runManeuver({ style: 'snowboard', edge: 0.68, slip: 0.22, load: 1.5, powder: 0.35, landing: true, hz: 60, seconds: 1.0, mobile: true });
    assert.ok(mobRun.totalEmitted < ref60.totalEmitted * 0.48, 'mobilePerf must run cheaper particle budget');

    // 4. NPC guestWake & fallSpray: zero wake for straight-gliding NPCs, isolated NPC ring when carving
    {
      const vfx = new SnowVFX(flatTerrain, false);
      const guestPose = new THREE.Matrix4().makeTranslation(4, 0, -9);
      vfx.guestWake(0, 1 / 60, guestPose, 0, -14, 0.0, false, 1);
      vfx.volume.flush(0.016);
      assert.equal(vfx.volume.grainMesh.visible, false, 'straight-gliding NPC on piste must not wake SprayGrains');
      assert.equal(vfx.volume.mistMesh.visible, false, 'straight-gliding NPC on piste must not wake SprayMist');

      // Gentle NPC carve on piste must not wake SprayMist (keeps straight-run draw budget lean!)
      vfx.guestWake(0, 1 / 60, guestPose, 0, -14, 0.28, false, 1);
      vfx.volume.flush(0.032);
      assert.equal(vfx.volume.mistMesh.visible, false, 'gentle NPC carve must not wake SprayMist');

      vfx.guestWake(0, 1 / 60, guestPose, 0, -14, 0.65, false, 1);
      vfx.fallSpray(guestPose, 0, -9, 0.8, 1 / 60, 1);
      assert.equal(vfx.sprayCursor, 0, 'NPC spray must never overwrite or advance playerCursor');
      assert.ok(vfx.spray.array[PLAYER_SPRAY_CAP * 10 + 8] > 0, 'NPC ring slot must receive guest wake particle');
    }

    // 5. Ambient BlowingSnow & CanopySnowfall: zero draw cost when calm/idle (including dense forested piste!)
    {
      const ridgeTerrain = {
        ...flatTerrain,
        getBaseHeight: (x, _z) => 16 * Math.exp(-(x * x) / (26 * 26)),
        getHeight: (x, _z) => 16 * Math.exp(-(x * x) / (26 * 26)),
        getNormal: (x, _z, out = new THREE.Vector3()) => {
          const d = (-2 * x / (26 * 26)) * 16 * Math.exp(-(x * x) / (26 * 26));
          return out.set(-d, 1, 0).normalize();
        },
        sampleSplat: (_x, _z, out) => {
          if (out) { out[0] = 0; out[1] = 0.3; out[2] = 0; out[3] = 0; return out; }
          return [0, 0.3, 0, 0];
        },
      };
      const valleyForestTerrain = {
        ...flatTerrain,
        getBaseHeight: (x, z) => 0.015 * (x * x + z * z),
        getHeight: (x, z) => 0.015 * (x * x + z * z),
        sampleSplat: (_x, _z, out) => {
          if (out) { out[0] = 0; out[1] = 0; out[2] = 0.95; out[3] = 0; return out; }
          return [0, 0, 0.95, 0];
        },
      };

      const ridgeVfx = new SnowVFX(ridgeTerrain, false);
      const valleyVfx = new SnowVFX(valleyForestTerrain, false);
      const clearColdWx = {
        source: 'model',
        condition: 'clear',
        conditionLabel: '晴空极寒',
        tempC: -16,
        feelsLikeC: -22,
        humidityPct: 42,
        pressureHpa: 890,
        snowQualityLabel: '香槟粉雪',
        windKmh: 28,
        windDirDeg: 270,
        snowfallCmHr: 0,
        snowDepthCm: 80,
        visibilityKm: 25,
        cloudCoverPct: 8,
        updatedLabel: 'test',
      };

      const clearWarmCalmWx = {
        ...clearColdWx,
        tempC: 0,
        feelsLikeC: -2,
        windKmh: 6,
      };

      // Warm & calm noon must disable spindrift & crystals completely (0 probes, 0 draws, 0 instances)
      ridgeVfx.setTint(0xffffff, new THREE.Vector3(0, 0.62, 0.78).normalize(), new THREE.Color(0xfff6e7), 0, 'noon');
      ridgeVfx.setWeather(clearWarmCalmWx);
      assert.equal(ridgeVfx.blowing.spindriftStrength, 0, 'warm calm wind must keep ridge spindrift idle');
      assert.equal(ridgeVfx.blowing.pisteSpindriftStrength, 0, 'warm calm wind must keep piste spindrift idle');
      assert.equal(ridgeVfx.blowing.diamondDustStrength, 0, 'warm calm weather must keep drifting crystals idle');
      ridgeVfx.update(1 / 60, new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), 0, 0, 0, false, 0, 'ski', false);
      assert.equal(ridgeVfx.blowing.mesh.visible, false, 'warm calm BlowingSnow must cost 0 draw calls');
      assert.equal(ridgeVfx.blowing.mesh.geometry.instanceCount, 0, 'warm calm BlowingSnow must have 0 instances');

      // Cold piste day (e.g. Jiangjunshan default: -11 C, 12 km/h, noon) brings subtle life:
      // low piste spindrift snakes + a few near-camera drifting crystals in <= 64 compact instances
      const pisteVfx = new SnowVFX(flatTerrain, false);
      pisteVfx.setTint(0xffffff, new THREE.Vector3(0, 0.62, 0.78).normalize(), new THREE.Color(0xfff6e7), 0, 'noon');
      pisteVfx.setWeather({ ...clearColdWx, tempC: -11, windKmh: 12 });
      const zero = new THREE.Vector3();
      for (let f = 0; f < 10; f++) {
        pisteVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
      }
      assert.ok(pisteVfx.blowing.pisteSpindriftStrength > 0.15, 'cold piste day must enable subtle piste spindrift');
      assert.ok(pisteVfx.blowing.activePisteSnakeCount > 0, 'open piste must spawn ground-hugging spindrift snakes');
      assert.ok(pisteVfx.blowing.diamondDustStrength > 0.25, 'cold noon must keep a few subtle drifting crystals');
      assert.ok(
        pisteVfx.blowing.mesh.visible && pisteVfx.blowing.mesh.geometry.instanceCount <= 64,
        `clear cold piste BlowingSnow instanceCount ${pisteVfx.blowing.mesh.geometry.instanceCount} must stay compact (<=64)`
      );

      // Brisk wind (28 km/h) on exposed ridge enables stronger ridge spindrift; cold morning strengthens crystals
      ridgeVfx.setTint(0xffffff, new THREE.Vector3(0.75, 0.21, 0.62).normalize(), new THREE.Color(0xffdeb8), 0, 'morning');
      ridgeVfx.setWeather(clearColdWx);
      valleyVfx.setTint(0xffffff, new THREE.Vector3(0, 0.62, 0.78).normalize(), new THREE.Color(0xfff6e7), 0, 'noon');
      valleyVfx.setWeather(clearColdWx);
      assert.ok(ridgeVfx.uniforms.uWindVec.value.x > 7.0, 'live westerly wind must drive +X wind vector');
      const morningCrystal = ridgeVfx.blowing.diamondDustStrength;
      assert.ok(morningCrystal > 0.75, 'cold clear morning must enable sparkling drifting crystals');
      assert.equal(ridgeVfx.blowing.flurryStrength, 0, 'clear sky must have zero constant snowfall discs');
      assert.ok(
        ridgeVfx.blowing.spindriftStrength > ridgeVfx.blowing.pisteSpindriftStrength,
        'ridge spindrift must be stronger than piste spindrift'
      );

      ridgeVfx.setTint(0xffffff, new THREE.Vector3(0, 0.62, 0.78).normalize(), new THREE.Color(0xfff6e7), 0, 'noon');
      assert.ok(
        ridgeVfx.blowing.diamondDustStrength > 0.25 && ridgeVfx.blowing.diamondDustStrength < morningCrystal,
        'cold noon crystals must stay subtler than crisp morning light'
      );

      for (let f = 0; f < 45; f++) {
        ridgeVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
        valleyVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
      }
      assert.ok(ridgeVfx.blowing.activeRidgeCount > 0, 'exposed DEM ridge must spawn spindrift anchors');
      assert.equal(valleyVfx.blowing.activeRidgeCount, 0, 'sheltered forested hollow must not spawn ridge spindrift');
      assert.equal(valleyVfx.blowing.activePisteSnakeCount, 0, 'sheltered dense forest must not spawn open-piste spindrift snakes');

      // Warm calm sheltered hollow costs 0 draw calls
      valleyVfx.setWeather(clearWarmCalmWx);
      valleyVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
      assert.equal(valleyVfx.blowing.mesh.visible, false, 'idle warm calm BlowingSnow must cost 0 draw calls');
      assert.equal(valleyVfx.blowing.mesh.geometry.instanceCount, 0, 'idle warm calm BlowingSnow must have 0 instances');

      // Moving far away from ridge must evict anchors; warm calm hides completely
      const farAway = new THREE.Vector3(500, 0, 500);
      ridgeVfx.update(1 / 60, farAway, farAway, zero, 0, 0, 0, false, 0, 'ski', false);
      assert.equal(ridgeVfx.blowing.activeRidgeCount, 0, 'far ridge anchors must be evicted');
      ridgeVfx.setWeather(clearWarmCalmWx);
      ridgeVfx.update(1 / 60, farAway, farAway, zero, 0, 0, 0, false, 0, 'ski', false);
      assert.equal(ridgeVfx.blowing.mesh.visible, false, 'warm calm far BlowingSnow must hide completely');

      // Light snow (Songhua Lake default!) stays compact (<= 164 instances across crystals + piste snakes + flurries)
      ridgeVfx.setWeather({ ...clearColdWx, condition: 'light_snow', windKmh: 10, snowfallCmHr: 0.6 });
      ridgeVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
      assert.equal(ridgeVfx.blowing.mesh.visible, true);
      assert.ok(
        ridgeVfx.blowing.mesh.geometry.instanceCount > 0 && ridgeVfx.blowing.mesh.geometry.instanceCount <= 164,
        `light_snow BlowingSnow instanceCount ${ridgeVfx.blowing.mesh.geometry.instanceCount} must stay compact (<=164)`
      );

      // Heavy snow enables flurries and disables near-camera crystals
      ridgeVfx.setWeather({ ...clearColdWx, condition: 'heavy_snow', snowfallCmHr: 2.4 });
      assert.ok(ridgeVfx.blowing.flurryStrength > 0.75 && ridgeVfx.blowing.diamondDustStrength === 0);

      // ForestPlacement spatial-cell lookup in CanopySnowfall: straight calm piste run lined by trees
      // at 14 m lateral offset must keep CanopySnowfall completely idle (0 bursts, 0 draws), and
      // BlowingSnow compact on cold days / hidden on warm calm days
      {
        const mockScene = new THREE.Scene();
        const forestGrp = new THREE.Group();
        forestGrp.name = 'WinterForestSystem';
        const cells = new Map();
        const tx = new Float32Array([14, -14, 15, -15]);
        const ty = new Float32Array([0, 0, 0, 0]);
        const tz = new Float32Array([-5, -5, -15, -15]);
        const scaleXZ = new Float32Array([1, 1, 1, 1]);
        const scaleY = new Float32Array([1, 1, 1, 1]);
        const snowLoad = new Uint8Array([220, 220, 220, 220]);
        cells.set(cellKey32(0, -1), { cx: 0, cz: -1, start: 0, count: 4, minY: 0, maxY: 12 });
        forestGrp.userData.forestPlacement = { count: 4, cellSize: 32, cells, tx, ty, tz, scaleXZ, scaleY, snowLoad };
        const forestVfx = new SnowVFX(flatTerrain, false);
        mockScene.add(forestGrp, forestVfx.group);
        assertVertexStrides(mockScene);
        forestVfx.setTint(0xffffff, new THREE.Vector3(0, 0.62, 0.78).normalize(), new THREE.Color(0xfff6e7), 0, 'noon');
        forestVfx.setWeather(clearWarmCalmWx);
        const rPos = new THREE.Vector3(0, 0, 0);
        const rVel = new THREE.Vector3(0, 0, -15);
        for (let s = 0; s < 60; s++) {
          rPos.addScaledVector(rVel, 1 / 60);
          forestVfx.update(1 / 60, rPos, rPos, rVel, 0, 0, 0, false, 0, 'ski', true);
        }
        assert.equal(forestVfx.canopy.totalRiderBursts, 0, 'mid-piste straight ride must not trigger treeline canopy shed');
        assert.equal(forestVfx.canopy.totalGustBursts, 0, 'calm wind must not trigger canopy gust bursts');
        assert.equal(forestVfx.canopy.mesh.visible, false, 'calm forested straight run must keep CanopySnowfall hidden');
        assert.equal(forestVfx.canopy.mesh.geometry.instanceCount, 0);
        assert.equal(forestVfx.blowing.mesh.visible, false, 'warm calm forested straight run must keep BlowingSnow hidden');
      }

      // CanopySnowfall: rider pass at 30, 60, and 120 Hz must trigger the same single tree burst,
      // stay compact in instanceCount, and return to 0 draw calls after settling
      const treeTable = new Float32Array([1.6, 0, -6.0, 2.1, 12.0, 0.85]);
      for (const hz of [30, 60, 120]) {
        const canopyVfx = new SnowVFX(flatTerrain, false);
        canopyVfx.setWeather({ ...clearColdWx, windKmh: 4 });
        canopyVfx.canopy.setExplicitTrees(treeTable);
        const rPos = new THREE.Vector3(0, 0, 0);
        const rVel = new THREE.Vector3(0, 0, -14);
        for (let s = 0; s < Math.round(1.0 * hz); s++) {
          rPos.addScaledVector(rVel, 1 / hz);
          canopyVfx.update(1 / hz, rPos, rPos, rVel, 0, 0, 0, false, 0, 'ski', true);
        }
        assert.equal(canopyVfx.canopy.totalRiderBursts, 1, `rider tree pass burst count at ${hz} Hz`);
        assert.ok(canopyVfx.canopy.mesh.visible && canopyVfx.canopy.totalParticlesSpawned >= 10);
        assert.ok(canopyVfx.canopy.mesh.geometry.instanceCount < 64, 'canopy instanceCount must stay compact for a single tree burst');
        // After particles expire far from tree, CanopySnowfall returns to 0 draw calls
        for (let s = 0; s < 180; s++) {
          canopyVfx.update(1 / 30, farAway, farAway, zero, 0, 0, 0, false, 0, 'ski', false);
        }
        assert.equal(canopyVfx.canopy.mesh.visible, false, 'expired canopy snow must hide completely');
        assert.equal(canopyVfx.canopy.mesh.geometry.instanceCount, 0, 'expired canopy snow must have 0 instances');
      }

      const gustVfx = new SnowVFX(flatTerrain, false);
      gustVfx.setWeather({ ...clearColdWx, condition: 'windy', windKmh: 46 });
      gustVfx.canopy.setExplicitTrees(
        new Float32Array([
          6, 0, -8, 2.2, 12, 0.9,
          -9, 0, -14, 2.4, 13, 0.85,
          12, 0, 5, 2.0, 11, 0.88,
        ])
      );
      for (let s = 0; s < 240; s++) {
        gustVfx.update(1 / 60, zero, zero, zero, 0, 0, 0, false, 0, 'ski', false);
      }
      assert.ok(gustVfx.canopy.totalGustBursts > 0, 'strong wind gusts must shake loose snow from nearby snow-laden trees');
    }
  }
  const {SnowImprint,looseSnow}=await load('SnowImprint');
  const snowSamples=Array.from({length:1440},(_,i)=>looseSnow(4+i*.02,-5+.01*i));
  assert.ok(Math.max(...snowSamples)>.86&&Math.min(...snowSamples)<.16);
  assert.ok(snowSamples.every((x,i)=>x>=0&&x<=1&&(!i||Math.abs(x-snowSamples[i-1])<.06)));
  for(const mobile of [false,true]){
    const stamp=new SnowImprint(mobile);
    const pixel=(x,z)=>{
      const n=stamp.field.image.width,pitch=1/(n*stamp.origin.z);
      return stamp.field.image.data[4*((Math.floor(x/pitch)&(n-1))+n*(Math.floor(z/pitch)&(n-1)))];
    };
    const run=(x,z,join)=>stamp.stamp(x,z,1,0,true,-.14,.14,0,0,1,join);
    run(0,1,false);
    for(let j=1;j<20;j++)run(0,1-.21*j,true);
    assert.ok(pixel(.14,-1)<80&&pixel(-.14,-1)<80);
    assert.ok(pixel(0,-1)>=128); // untouched snow or a displaced lip
    run(0,-20,false);
    assert.equal(pixel(.14,-1),128);
    assert.ok(stamp.field.image.data.every((v,i)=>i%4!==3||v===0));
    run(0,-21,true);
    assert.ok(pixel(.14,-20.4)<80);
    assert.ok(stamp.field.image.data.some((v,i)=>i%4===3&&v>34));
    stamp.clear();
    for(let j=0;j<13;j++)stamp.stamp(0,-j*.3,1,0,false,0,0,0,0,1,j!==0);
    assert.ok(pixel(0,-2)>41&&pixel(0,-2)<125);
    const n=stamp.field.image.width,pitch=1/(n*stamp.origin.z);
    const lip=x=>stamp.field.image.data[4*((Math.floor(x/pitch)&(n-1))+n*(Math.floor(-2/pitch)&(n-1)))+3];
    assert.ok(Math.max(lip(.073),lip(-.073))>lip(0));
    stamp.clear();
    assert.ok(stamp.field.image.data.every((x,i)=>x===(i%4===3?0:128)));
  }
  const { CarveTracks } = await load('CarveTracks');
  const { InstanceDetail } = await load('SceneDetail');

  // Every interior edge must have two opposite incidences. Every perimeter
  // edge must be a single DEM cell even when the neighbouring LOD differs.
  for (const stride of [385,641]) for (const step of [1,2,4]) {
    const idx = tilePattern(stride,step);
    const edges = new Map();
    let twiceArea = 0;
    for (let i=0; i<idx.length; i+=3) {
      const [a,b,c] = idx.subarray(i,i+3);
      const z = j => Math.floor(j / stride);
      const x = j => j % stride;
      const area = (z(b)-z(a))*(x(c)-x(a)) - (x(b)-x(a))*(z(c)-z(a));
      assert.ok(area>0, 'flipped or degenerate triangle');
      twiceArea += area;
      for (const [p,q] of [[a,b],[b,c],[c,a]]) {
        assert.ok(x(p)<=32 && z(p)<=32);
        if (!edges.delete(q+','+p)) {
          assert.ok(!edges.has(p+','+q));
          edges.set(p+','+q, Math.abs(p-q));
        }
      }
    }
    assert.equal(twiceArea,2*32*32);
    assert.equal(edges.size,4*32);
    for (const length of edges.values()) assert.ok(length===1 || length===stride);
  }

  Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null } });
  const quality = new QualityController(true,8,8);
  const run = (n,dt) => { for (let i=0;i<n;i++) quality.sample(dt); };
  assert.equal(quality.tier,'high');
  run(12,1);
  run(180,1/30);
  assert.equal(quality.tier,'medium');
  run(900,1/60);
  assert.equal(quality.tier,'high');
  quality.select('ultra');
  run(600,1/24);
  assert.equal(quality.tier,'ultra');
  assert.ok(quality.pixelRatio(2048,1536,3)**2*2048*1536 <= 2100001);
  assert.equal(new QualityController(true,4,4).tier,'medium');

  const ridge = {getBaseHeight: (x,z) => 8*Math.exp(-(((x-247)/40)**2))+.12*z};
  const lift = {pylons:[[0,30,0],[494,11,0]]};
  const towers = fitSupports(lift,ridge,3.3,14);
  assert.ok(towers.some(t => t[0]===247 && t[1]===8));
  assert.equal(towers[0][0],0);
  assert.equal(towers.at(-1)[0],494);
  for (let i=1;i<towers.length;i++) assert.ok(towers[i][0]-towers[i-1][0]<=160);
  assert.equal(lift.pylons.length,2);

  const tracks = new CarveTracks({getHeight:()=>0,getNormal:(_x,_z,n)=>n.set(0,1,0)});
  const stamp = (z,style='ski') => tracks.stamp(new THREE.Vector3(0,0,z),0,style,.3);
  assertVertexStrides(tracks.mesh);
  const geo = tracks.mesh.geometry;
  stamp(0); stamp(.1);
  assert.equal(geo.drawRange.count,0);
  stamp(1);
  const step = geo.drawRange.count;
  assert.ok(step>0);
  tracks.break(); stamp(2); stamp(30); stamp(31,'snowboard');
  assert.equal(geo.drawRange.count,step);
  stamp(32,'snowboard');
  assert.equal(geo.drawRange.count,2*step);
  for (let i=33;i<500;i++) stamp(i,'snowboard');
  assert.equal(geo.drawRange.count,geo.index.count);
  const vertices=geo.getAttribute('position'),pigment=geo.getAttribute('color');
  for(const direction of [1,-1]){
    tracks.clear();
    for(let z=0;z<=40;z++)
      tracks.stamp(new THREE.Vector3(0,0,z*.42),0,'snowboard',1,direction*.65);
    let high=0,count=0,outside=0;
    const bins=new Set();
    for(let i=0;i<40*vertices.count*step/geo.index.count;i++){
      assert.ok(Number.isFinite(vertices.getY(i)));
      if(pigment.getW(i)<1.99)continue;
      const height=vertices.getY(i);
      bins.add(Math.round(height*1000));
      high=Math.max(high,height);
      // A board cuts with its edge, 11 cm away from the boot centre.
      if(direction*vertices.getX(i)<.113*Math.tanh(.65*4.2))outside++;
      count++;
    }
    assert.ok(count>=40&&outside/count>.95,'snow must land outside the cut');
    assert.ok(high>.026&&high<.1&&bins.size>15,'irregular displaced snow');
  }
  tracks.clear();
  assert.equal(geo.drawRange.count,0);

  const { EdgeContact,supportNormal,surfaceLoad,legTravel }=await load('EdgeContact');
  {
    for(const sign of [-1,0,1]){
      const ground={getHeight:(x,z)=>243.4-.19*x+.27*z+sign*(.013*x*x+.007*z*z)};
      for(const v of [0,2,10,16,25,31]){
        const a=surfaceLoad(ground,3,-7,ground.getHeight(3,-7),.6*v,-.8*v);
        const expected=sign*(.026*.36+.014*.64)*v*v;
        assert.ok(Math.abs(a-expected)<1e-9);
      }
    }
    for(const stance of [.1,.24,.49,.79]){
      assert.equal(legTravel(0,stance),0);
      for(const a of [-1e5,-10,-.8,0,.4,7,60,1e5]){
        const d=legTravel(a,stance);
        assert.ok(stance+d>.048&&d<=.54);
        assert.equal(Math.sign(d),Math.sign(a));
      }
    }
  }
  const plane={getHeight:(x,z)=>.37*x-.24*z};
  for(const yaw of [0,.27,1.32,Math.PI,4.01]){
    const normal=supportNormal(plane,41,-37,yaw,new THREE.Vector3());
    assert.ok(normal.distanceTo(new THREE.Vector3(-.37,1,.24).normalize())<1e-10);
  }
  const shoe=new THREE.Mesh(new THREE.BoxGeometry(.3,.018,1.54));
  const runner=new EdgeContact();
  runner.add(shoe);
  shoe.rotation.set(.042,1.58,.21);
  const gap=runner.clearance(plane);
  assert.ok(gap<-.1);
  shoe.position.y=.002-gap;
  assert.ok(Math.abs(runner.clearance(plane)-.002)<.00001);

  const { fitCity,cityMasses,altayWings,snowRoof }=await load('CityBlocks');
  const campus=JSON.parse(readFileSync('public/data/resorts/jiangjunshan/city_data.json')).buildings
    .filter(b=>Math.hypot(b[0]-1080,b[2]+1420)<210);
  const hillside=(x,z)=>x*.24+z*.04;
  const wings=fitCity(altayWings(campus,hillside));
  assert.equal(wings.length,8);
  // Every section stays within the surveyed collision volume. The first
  // wall fills the plinth. Return wings meet without a gap in plan.
  for(const wing of wings){
    const [x,y,z,w,h,d,a]=wing;
    const {walls,roofs}=cityMasses([wing],hillside);
    const c=Math.cos(a),s=Math.sin(a);
    let coverage=0;
    for(const [px,py,pz,l,m,b] of walls){
      assert.ok(Math.abs((px-x)*c+(pz-z)*s)+l/2<=w/2+1e-6);
      assert.ok(Math.abs((pz-z)*c-(px-x)*s)+b/2<=d/2+1e-6);
      if(Math.abs(py-y-3.42)<.01)coverage+=l;
      assert.ok(m>0);
    }
    assert.ok(Math.abs(coverage-w)<.0001);
    assert.ok(roofs.every(([x,base,z,w,rise])=>base+rise<=y+h+2.1));
  }
  for(const [x,y,z,w,h,d,yaw] of wings){
    assert.equal(y,hillside(x,z));
    assert.ok(d<=31&&w<=86);
    const foot=cityMasses([[x,y,z,w,h,d,yaw]],hillside).walls[0];
    for(const u of [-w/2,w/2])for(const v of [-d/2,d/2]){
      const c=Math.cos(yaw),s=Math.sin(yaw);
      assert.ok(foot[1]<hillside(x+c*u-s*v,z+s*u+c*v));
    }
  }
  const city=fitCity([[0,0,0,24,20,16,.4],[0,0,0,22,10,12,.4],[100,0,0,78,20,43,.1]]);
  assert.equal(city.length,2);
  assert.ok(cityMasses(city).walls.length>city.length);
  const roof=snowRoof();
  roof.computeBoundingBox();
  assert.deepEqual(roof.boundingBox.min.toArray(),[-.5,0,-.5]);
  assert.deepEqual(roof.boundingBox.max.toArray(),[.5,1,.5]);
  const roofline=cityMasses(Array.from({length:45},(_,i)=>[i*51,5,0,35,5,10,.04]));
  assert.ok(roofline.pitch.some(x=>x>0)&&roofline.pitch.some(x=>!x));
  assert.ok(roofline.roofs.every(([x,y,z,w,h])=>y+h<=12.1));
  // Evaluate every omitted rest vertex against the corresponding local
  // triangles. A folded cuff cannot pass by landing near the other leg.
  function cutError(geo){
    const p=geo.attributes.position,ix=geo.userData.chaseIndex;
    const kept=new Set(ix),near=Array.from({length:p.count},()=>new Set());
    for(let i=0;i<geo.index.count;i+=3)for(let j=0;j<3;j++){
      const n=geo.index.array[i+j];
      for(let k=0;k<3;k++)near[n].add(geo.index.array[i+k]);
    }
    const faces=near.map(()=>[]);
    for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++)faces[ix[i+k]].push(i);
    const tri=new THREE.Triangle(),pt=new THREE.Vector3(),closest=pt.clone();
    let error=0;
    for(let i=0;i<p.count;i++)if(!kept.has(i)){
      let d=Infinity;
      pt.fromBufferAttribute(p,i);
      for(const j of near[i])for(const k of faces[j]){
        tri.a.fromBufferAttribute(p,ix[k]);
        tri.b.fromBufferAttribute(p,ix[k+1]);
        tri.c.fromBufferAttribute(p,ix[k+2]);
        d=Math.min(d,tri.closestPointToPoint(pt,closest).distanceToSquared(pt));
      }
      error=Math.max(error,d);
    }
    return Math.sqrt(error);
  }
  const {parka,webbingOcclusion}=await load('Parka');
  {
    const shell=new THREE.BufferGeometry(),web=new THREE.BufferGeometry();
    shell.setAttribute('position',new THREE.Float32BufferAttribute([0,1.32,0, .1,1.32,0, 0,1.32,.022],3));
    web.setAttribute('position',new THREE.Float32BufferAttribute([-.049,1.30,0, .049,1.30,0, 0,1.36,0],3));
    webbingOcclusion(shell,web);
    const shade=shell.attributes.webbingShade;
    assert.equal(shade.getX(0),1);
    assert.equal(shade.getX(1),0);
    assert.ok(shade.getX(2)>.21&&shade.getX(2)<.56);
    web.setAttribute('_tail',new THREE.Float32BufferAttribute([0,1,0],1));
    webbingOcclusion(shell,web);
    assert.ok(shell.attributes.webbingShade.array.every(v=>!v));
  }
  const {tailor,bootFrame}=await load('Tailor');
  for(const board of [false,true]){
    const rig={bones:['Hips','LeftLeg','LeftUpLeg','RightLeg','RightUpLeg','LeftFoot','RightFoot','LeftHandPinky2','RightHandPinky2'].map(name=>({name}))};
    const g=tailor(rig,board);
    for(const suffix of ['Spine','Spine1','Spine2','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand'])
      rig.bones.push({name:suffix});
    const shell=parka(rig,board).Mat_JacketPrimary;
    const {seamSlopes}=await load('ClothBends');
    for(const geo of [g,shell]){
      seamSlopes(geo);
      const slope=geo.attributes.seamSlope;
      assert.ok(slope.normalized&&slope.count===geo.attributes.position.count);
      assert.ok(slope.array.some(x=>x>8000)&&slope.array.some(x=>x< -8000));
      assert.ok(slope.array.every(x=>Math.abs(x)<32767));
      const err=cutError(geo);
      assert.ok(err<.0036,'garment rest deviation '+err);
      assert.ok(geo.userData.chaseIndex.length<.36*geo.index.count);
      assert.ok(geo.userData.chaseIndex.every(i=>i<geo.attributes.position.count));
    }
    const p=g.attributes.position,w=g.attributes.skinWeight;
    for(let i=0;i<w.count;i++){
      assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6);
      assert.ok(Math.hypot(p.getX(i),p.getZ(i))<.32);
      if(p.getY(i)<.75)assert.equal(g.attributes.patternSide.getX(i),g.attributes.skinIndex.getX(i)===1?-1:1);
      if(!board&&p.getY(i)<.268){
        assert.equal(w.getW(i),1);
        const sign=g.attributes.skinIndex.getW(i)===7?-1:1;
        const q=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(bootFrame(sign));
        const d=Math.hypot(q.x-sign*.0612,q.z+.067+.33*(q.y-.246));
        assert.ok(d>.078&&d<.14);
      }
    }
    for(const [ix,n] of [[g.index.array,48],[g.userData.chaseIndex,24]]){
    const edges=new Map();
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const a=ix[i+j],b=ix[i+(j+1)%3];
      assert.notEqual(a,b);
      const key=Math.min(a,b)*p.count+Math.max(a,b);
      edges.set(key,(edges.get(key)??0)+1);
    }
    let open=0;
    for(const [key,n] of edges){
      assert.ok(n<=2);
      if(n===2)continue;
      const a=Math.floor(key/p.count),b=key%p.count;
      assert.ok(Math.max(p.getY(a),p.getY(b))<.235||Math.min(p.getY(a),p.getY(b))>1.03);
      open++;
    }
    if(n===48)assert.equal(open,168);
    else assert.ok(open>=84&&open<=168);
    }
  }
  const {GuestTracks}=await load('GuestTracks');
  const guest=new GuestTracks();
  for(const x of [0,.1,.24,.8,12,13]){
    guest.tick(.05);
    guest.sample(0,new THREE.Matrix4().makeTranslation(x,0,0),false);
    guest.flush();
  }
  assert.equal(guest.mesh.geometry.drawRange.count,12);
  const lying=new THREE.Matrix4().makeRotationZ(1.36);
  for(const x of [5,5.5,6]){
    guest.tick(.05);
    lying.setPosition(x,.23,0);
    guest.sample(1,lying,false,{getHeight:()=>0},1);
    guest.flush();
  }
  const plaza=new GuestTracks();
  for(const x of [0,.28,.57,.92]){
    plaza.tick(1/15);
    plaza.sample(239,lying.setPosition(x,0,0),false,undefined,0,true);
    plaza.flush();
  }
  assert.equal(plaza.mesh.geometry.drawRange.count,18);
  const pressure=plaza.mesh.geometry.attributes.pressure;
  assert.equal(pressure.getX(2),pressure.getX(4));
  assert.equal(pressure.getX(6),pressure.getX(8));
  assert.ok(Math.abs(pressure.getX(2)-pressure.getX(10))>.02);
  const parallel=new GuestTracks();
  for(const [i,load] of [1,1,-1,-1].entries()){
    parallel.tick(.1);
    parallel.sample(1,new THREE.Matrix4().makeTranslation(0,0,i*.74),false,undefined,0,false,load);
    parallel.flush();
  }
  const tracksByFoot=parallel.mesh.geometry.attributes.pressure;
  assert.ok(tracksByFoot.getY(2)>0&&tracksByFoot.getY(6)<0);
  for(const i of [2,6])assert.equal(tracksByFoot.getY(i),tracksByFoot.getY(i+2));
  const fallen=guest.mesh.geometry;
  assert.equal(fallen.drawRange.count,24);
  for(let i=8;i<16;i++)assert.ok(Math.abs(fallen.attributes.position.getY(i)-.026)<.001);
  assert.ok(fallen.attributes.position.getX(9)-fallen.attributes.position.getX(8)>.9);

  const group = new THREE.Group();
  const part = {geo:new THREE.BoxGeometry(),mat:new THREE.MeshBasicMaterial()};
  const poses = [-50,-3,50].map(z=>new THREE.Matrix4().makeTranslation(0,0,z));
  const colors = [0xff0000,0x00ff00,0x0000ff].map(c=>new THREE.Color(c));
  const batch = new InstanceDetail(group,[part],part,poses,10,1,true,colors);
  const camera = new THREE.PerspectiveCamera(60,1,.1,100);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  batch.update(camera.position,frustum,1);
  const [near,far] = group.children;
  assert.deepEqual([near.count,far.count],[1,1]);
  const tint = new THREE.Color();
  near.getColorAt(0,tint); assert.ok(tint.equals(colors[1]));
  far.getColorAt(0,tint); assert.ok(tint.equals(colors[0]));
  // Near object behind the viewer. Keep it when the light sees it.
  poses[1].makeTranslation(0,0,3);
  batch.update(camera.position,frustum,1,frustum);
  assert.equal(near.count,0);
  const lightView=new THREE.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  batch.update(camera.position,frustum,1,lightView);
  assert.equal(near.count,1);
  near.getColorAt(0,tint); assert.ok(tint.equals(colors[1]));
  batch.count = 0;
  batch.update(camera.position,frustum,1);
  assert.ok(!near.visible && !far.visible);
  const {sidecut}=await load('Sidecut');
  for(const board of [false,true]){
    const g=sidecut(board);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y)<1e-8);
    assert.ok(Math.abs(g.boundingBox.max.z-g.boundingBox.min.z-(board?1.66:1.88))<1e-6);
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
    for(let i=0;i<67;i++){
      assert.ok(g.attributes.normal.getY(i*16+8)>.62);
      assert.ok(g.attributes.normal.getY(i*16)<-.62);
    }
  }
  const {TerrainField}=await load('TerrainField');
  const patch=Object.create(TerrainField.prototype);
  patch.meta={worldSize:34};
  patch.meshSegs=17;
  patch.meshVertexHeights=Float32Array.from({length:18*18},(_,i)=>.4*Math.sin(.83*i)-.016*i);
  // The maximum of a clipped ridge may be between two corners of
  // the search square. The derivative on its far side changes sign.
  const {ceiling:cellCeiling}=await load('PisteSurface');
  const ridgeSamples=Float32Array.of(0,10,9,0);
  assert.ok(Math.abs(cellCeiling(ridgeSamples,0,2,.46,.42,.18,0,0)-9.64)<1e-6);
  const flatSamples=Float32Array.of(-17,-12,-19,-14);
  assert.ok(Math.abs(cellCeiling(flatSamples,0,2,.61,.18,.25,5,-2)+14.31)<1e-6);
  const ceiling=new THREE.Vector3();
  for(let i=0;i<77;i++){
    const x=10*Math.cos(.79*i),z=12*Math.sin(i);
    assert.ok(patch.upperPlane(x,z,2.24,ceiling));
    for(let j=0;j<73;j++){
      const dx=2.24*Math.cos(j),dz=2.24*Math.sin(j);
      assert.ok(patch.getHeight(x+dx,z+dz)<ceiling.y+dx*ceiling.x+dz*ceiling.z);
    }
  }
  // A single notch in the skyline must keep the entire object visible.
  for(const axis of ['x','z'])for(const sign of [-1,1]){
    const {TerrainTiles}=await load('TerrainTiles');
    const g=new THREE.PlaneGeometry(384,384,64,64).rotateX(-Math.PI/2);
    const p=g.attributes.position;
    const point=(a,h,b)=>axis==='x'?new THREE.Vector3(sign*a,h,b):new THREE.Vector3(b,h,sign*a);
    const eye=point(-72,4,0);
    const box=new THREE.Box3().setFromPoints([point(39,0,-22),point(68,12,22)]);
    for(let k=0;k<p.count;k++)p.setY(k, (axis==='x'?p.getX(k):p.getZ(k))===0?19:0);
    const t=new TerrainTiles(new THREE.Mesh(g));
    assert.equal(t.hiddenBySlope(eye,box),false);
    const f=new THREE.Frustum();
    f.planes.forEach(plane=>plane.constant=1e4);
    t.update(eye,f,1);
    assert.equal(t.hiddenBySlope(eye,box),true);
    assert.equal(t.hiddenBySlope(point(-72,45,0),box),false);
    assert.equal(t.hiddenBySlope(point(18,4,0),box),false);
    p.setY(32+32*65,1);
    assert.equal(t.hiddenBySlope(eye,box),false);
    t.mesh.geometry.dispose();
    g.dispose();
  }
  // A slope break used to nearly halve the width of a rider's shadow
  // in one frame. Verify the height under every fine triangle, including
  // the boundary between the two neighbouring tiles at x = 0.
  for(const split of [4,5]){
    const {PisteSurface}=await load('PisteSurface');
    const {TerrainTiles}=await load('TerrainTiles');
    const n=64,cols=n+1,step=13.125;
    const g=new THREE.PlaneGeometry(n*step,n*step,n,n).rotateX(-Math.PI/2);
    const src=g.attributes.position,raw=new Float32Array(src.count),mask=new Uint8Array(src.count);
    const field=Object.create(TerrainField.prototype);
    field.meta={worldSize:n*step};
    field.meshSegs=n;
    for(let k=0;k<src.count;k++){
      const x=src.getX(k)-step*4,z=src.getZ(k);
      raw[k]=380-x*(x>0?.246:.125)-.013*z+.23*Math.cos(z*.14+x*.05);
      src.setY(k,raw[k]);
      mask[k]=+(Math.abs(x)<114&&Math.abs(z)<70);
    }
    g.computeVertexNormals();
    field.meshVertexHeights=raw;
    field.pisteSurface=new PisteSurface(cols,split,raw,mask);
    const terrain=new TerrainTiles(new THREE.Mesh(g),field.pisteSurface);
    const pos=g.attributes.position,idx=g.index.array;
    let area=0;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const twice=(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a))-
        (pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));
      assert.ok(twice>0);
      area+=twice*.5;
      const x=(pos.getX(a)+pos.getX(b)+pos.getX(c))/3,z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
      const y=(pos.getY(a)+pos.getY(b)+pos.getY(c))/3;
      assert.ok(Math.abs(y-field.getBaseHeight(x,z))<.0001);
      if(a>=raw.length){
        assert.ok(field.upperPlane(x,z,2.35,ceiling));
        for(let j=0;j<13;j++){
          const dx=2.35*Math.sin(j),dz=2.35*Math.cos(j);
          assert.ok(field.getBaseHeight(x+dx,z+dz)<=ceiling.y+dx*ceiling.x+dz*ceiling.z);
        }
      }
    }
    assert.ok(Math.abs(area-(n*step)**2)<1e-4);
    for(let i=0;i<raw.length;i++){
      assert.ok(Math.abs(field.getBaseHeight(pos.getX(i),pos.getZ(i))-raw[i])<.00001);
    }
    const x=step*4,z=step*1.7,h=dx=>field.getBaseHeight(x+dx,z);
    assert.ok(Math.abs(h(.5)+h(-.5)-h(0)*2)*2<.063);
    for(let j=0;j<100;j++){
      const z=j*.58;
      assert.ok(Math.abs(field.getBaseHeight(-.0001,z)-field.getBaseHeight(.0001,z))<.0001);
    }
    terrain.mesh.geometry.dispose();
    g.dispose();
  }
  // The palm stays attached to the pole. Every released finger moves
  // away from the handle, never through it at an intermediate weight.
  {
    const bytes=readFileSync('public/models/rider_kit.glb');
    const kit=await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    const strap=kit.scene.getObjectByName('ShoulderHarness').geometry.attributes;
    assert.equal(strap._tail.count,strap.position.count);
    assert.ok(strap._tail.array.every(v=>v>=0&&v<=1));
    assert.ok(strap._tail.array.filter(v=>v===1).length>=8);
    for(const name of ['GloveL','GloveR']){
      const {position,_digit}=kit.scene.getObjectByName(name).geometry.attributes;
      assert.equal(_digit.count,position.count);
      const groups=[0,0,0,0,0];
      for(let i=0;i<_digit.count;i++){
        const id=_digit.getX(i);
        assert.ok(Number.isInteger(id)&&id>=0&&id<=4);
        if(id)assert.ok(Math.abs(position.getX(i))>.73);
        groups[id]++;
      }
      assert.ok(groups.every(n=>n>=100));
    }
    for(const name of ['GripLeft','GripRight']){
      const grip=kit.scene.getObjectByName(name),geo=grip.geometry;
      assert.equal(grip.morphTargetDictionary.Release,0);
      const delta=geo.morphAttributes.position[0], pos=geo.attributes.position;
      const digits=[0,0,0,0];
      for(let i=0;i<delta.count;i++){
        const d=new THREE.Vector3().fromBufferAttribute(delta,i);
        const p=new THREE.Vector3().fromBufferAttribute(pos,i);
        // Test the closest point over the whole release, including
        // immobile vertices and the base of the thumb.
        const f=THREE.MathUtils.clamp(-(p.x*d.x+p.z*d.z)/Math.max(1e-16,d.x*d.x+d.z*d.z),0,1);
        const radius=Math.hypot(p.x+f*d.x,p.z+f*d.z);
        assert.ok(radius>=.0172, name+' lining inside the pole at '+i+' ('+radius+')');
        if(d.lengthSq()<.000004)continue;
        assert.ok(d.length()<.06);
        if(d.length()>.011)digits[THREE.MathUtils.clamp(Math.round((.034-p.y)/.023),0,3)]++;
        for(const factor of [.25,.5,.75,1]){
          const r=Math.hypot(p.x+d.x*factor,p.z+d.z*factor);
          assert.ok(r>=Math.hypot(p.x,p.z)-.0015);
        }
      }
      assert.ok(digits.every(count=>count>10));
    }
    // Exercise the imported node hierarchy as in the game. Textures are
    // not needed to verify which mesh receives a displacement shader.
    const loader=new GLTFLoader().register(parser=>({
      name:'GeometryOnly',
      beforeRoot(){
        parser.json.materials=parser.json.materials.map(({name})=>({name}));
      }
    }));
    const [skier,boarder]=await Promise.all(['skier','snowboarder'].map(async name=>
      (await loader.parseAsync(Uint8Array.from(readFileSync('public/models/'+name+'_pro.glb')).buffer,'')).scene));
    const {fitRiderKit,surfaceKind}=await load('RiderKit');
    fitRiderKit(kit.scene,skier,boarder);
    const boots=boarder.getObjectByName('ChunkySnowBoots');
    assert.ok(boots.children.some(o=>o.material.name==='BootLacing'));
    for(const part of boots.children)assert.equal(surfaceKind(part.material.name),'');
    for(const rider of [boarder,skier]){
      const trim=rider.getObjectByName('LooseSnowParka').children.find(o=>o.material.name==='Mat_JacketAccent');
      assert.equal(surfaceKind(trim.material.name),'trim');
    }
  }
  const {GuestSupport}=await load('GuestSupport');
  const {roundGuest,guestDetail}=await load('GuestCloseup');
  const {modelParts}=await load('SceneDetail');
  for(const style of ['ski','snowboard']){
    const bytes=readFileSync('public/models/npc_'+style+'.glb');
    const gltf=await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    const parts=modelParts(gltf.scene);
    const sidecar=Uint8Array.from(readFileSync('public/models/guest_lod.bin')).buffer;
    const reduced=guestDetail(parts,sidecar);
    assert.equal(reduced.length,parts.length);
    for(const [i,{geo}] of reduced.entries()){
      assert.ok(geo.index.count<parts[i].geo.index.count);
      const cast=geo.userData.sunIndices;
      assert.ok(cast>0&&cast<=geo.index.count&&cast%3===0);
      if(parts[i].mat.name.includes('DarkGear'))assert.ok(cast<.7*geo.index.count);
      if(parts[i].mat.name.includes('Jacket')){
        assert.ok(geo.index.count<=parts[i].geo.index.count*.25);
        const old=parts[i].geo.index.array,now=geo.index.array;
        // All hems, cuffs and paint splits have to survive the collapse
        // with exactly the same directed boundary. Count unpaired edges.
        function boundary(ix){
          const edges=new Map();
          for(let k=0;k<ix.length;k+=3)for(let j=0;j<3;j++){
            const v=ix[k+j],u=ix[k+(j+1)%3];
            assert.notEqual(v,u);
            const key=Math.min(v,u)*65536+Math.max(v,u);
            edges.set(key,(edges.get(key)??0)+(v<u?1:-1));
          }
          return [...edges.entries()].filter(([,n])=>n).sort((a,b)=>a[0]-b[0]);
        }
        assert.deepEqual(boundary(now),boundary(old));
      }
      assert.equal(geo.morphAttributes.position,parts[i].geo.morphAttributes.position);
      assert.equal(geo.morphTargetsRelative,true);
    }
    assert.equal(guestDetail(parts,sidecar.slice(0,-2)),undefined);
    const gear=parts.find(p=>p.mat.name.includes('DarkGear')).geo;
    const {helmetLandmark,PassingGuest,GuestExposure}=await load('GuestExposure');
    const marker=helmetLandmark(gear);
    assert.equal(marker.length,8);
    assert.ok(marker[0].y>1.5);
    const guest=new PassingGuest(),blur=new GuestExposure();
    const pose=new THREE.Matrix4().makeTranslation(0,0,-4),w=new Float32Array(5),r=new Float32Array(2);
    const vp=new THREE.PerspectiveCamera(60,1,.05,100).projectionMatrix;
    const inv=vp.clone().invert(),local=new THREE.Matrix4(),from=new THREE.Matrix4(),flex=new THREE.Vector3();
    const step=()=>{
      guest.set(pose,marker,w,r,0);
      return blur.project(guest,inv,vp,local,from,flex);
    };
    assert.equal(step(),false);
    const before=guest.crown.clone().applyMatrix4(pose).applyMatrix4(vp);
    w[2]=.36;r[1]=.2;
    pose.makeRotationY(.083).setPosition(.15,.09,-3.86);
    assert.equal(step(),true);
    const previous=guest.crown.clone().applyMatrix4(pose).applyMatrix4(vp).applyMatrix4(local).add(flex).applyMatrix4(from);
    assert.ok(previous.distanceTo(before)<1e-8);
    pose.setPosition(4,3,-9);
    assert.equal(step(),false);
    assert.equal(blur.project(undefined,inv,vp,local,from,flex),false);
    const tint=gear.attributes.color,orig=gear.attributes.position;
    const shell=new THREE.Vector3(.323,.429,.503);
    let crowns=0,frame=0,visor=0;
    for(let j=0;j<orig.count;j++)if(orig.getY(j)>1.26){
      const c=new THREE.Vector3().fromBufferAttribute(tint,j);
      if(c.distanceToSquared(shell)<.0016)crowns++;
      else if(c.x>.87&&c.y>.31&&c.z<.16)visor++;
      else if(c.length()<.12)frame++;
    }
    assert.ok(crowns>=140&&frame>=80&&visor>=96,style+' helmet tags '+[crowns,frame,visor]);
    function checkBag(g){
      const tags=g.attributes._touring;
      assert.equal(tags.count,g.attributes.position.count);
      let count=0;
      for(let i=0;i<g.index.count;i+=3){
        const k=tags.getX(g.index.getX(i));
        assert.ok(k===0||k===1);
        assert.equal(tags.getX(g.index.getX(i+1)),k);
        assert.equal(tags.getX(g.index.getX(i+2)),k);
        count+=k;
      }
      return count;
    }
    assert.ok(checkBag(gear)>140);
    assert.ok(reduced.some(part=>checkBag(part.geo)>50));
    const high=parts.map(({geo,mat})=>{
      assert.equal(geo.morphTargetsRelative,true);
      const smooth=roundGuest(geo);
      assert.equal(checkBag(smooth),4*checkBag(geo));
      const src=geo.attributes.color,dst=smooth.attributes.color;
      assert.equal(dst.itemSize,src.itemSize);
      for(let i=0;i<src.count;i+=5){
        for(let k=0;k<src.itemSize;k++)assert.ok(Math.abs(src.getComponent(i,k)-dst.getComponent(i,k))<.00001);
      }
      // Shape interpolation is bounded by the absolute poses. A finite
      // coordinate can still make a 1.8 m guest cover the entire piste.
      for(const shape of [geo,smooth]){
        const p=shape.attributes.position;
        const v=new THREE.Vector3(),d=new THREE.Vector3();
        for(const target of [null,...shape.morphAttributes.position]){
          for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i);
            if(target)v.add(d.fromBufferAttribute(target,i));
            assert.ok(Math.abs(v.x)<1.02 && Math.abs(v.z)<1.02 && v.y>-.03 && v.y<1.98,
              style+' pose outside expected dimensions '+v.toArray());
          }
        }
      }
      assert.equal(smooth.index.count,geo.index.count*4);
      for(const a of ['position','normal']){
        assert.equal(smooth.morphAttributes[a].length,7);
        for(const [k,attr] of smooth.morphAttributes[a].entries()){
          assert.ok(attr.array.every(Number.isFinite));
          const original=geo.morphAttributes[a][k];
          for(let i=0;i<original.count;i+=11){
            const u=new THREE.Vector3().fromBufferAttribute(attr,i);
            const v=new THREE.Vector3().fromBufferAttribute(original,i);
            assert.ok(u.distanceTo(v)<.0001);
          }
        }
      }
      return {geo:smooth,mat};
    });
    const origin=new THREE.Group();
    const support=new GuestSupport(high);
    // Check the *other* end of the support line too. A valid hand
    // contact on its own used to leave the whole board hanging in air.
    for(const phase of [.3,1.7,2.56])for(const sign of [-1,1])for(const fall of [.92,.99,1]){
      const w=new Float32Array([.28,0,.51,0,0]);
      blendFall(w,0,fall,sign);
      const angle=support.tip(w,0,sign,phase);
      const load=Math.sin(phase*6.13);
      const m=new THREE.Matrix4().makeRotationZ(sign*angle).scale(new THREE.Vector3(
        .99+.088*Math.cos(phase*13.81),.965+.091*Math.sin(phase*21.37),
        load>.56?1.005+(load-.56)*.103:.972+.031*load));
      support.settle(m,w,0,{getHeight:()=>0});
      let feet=Infinity,body=Infinity;
      const pt=new THREE.Vector3(),off=new THREE.Vector3();
      for(const {geo} of high)for(let i=0;i<geo.attributes.position.count;i++){
        if(load<=.56&&geo.attributes._touring.getX(i))continue;
        pt.fromBufferAttribute(geo.attributes.position,i);
        const lower=pt.y<.32;
        for(let j=0;j<5;j++)pt.addScaledVector(off.fromBufferAttribute(geo.morphAttributes.position[j],i),w[j]);
        const h=pt.applyMatrix4(m).y;
        if(lower)feet=Math.min(feet,h);
        else body=Math.min(body,h);
      }
      assert.ok(Math.abs(Math.min(feet,body)-.002)<.0001);
      assert.ok(Math.abs(feet-body)<.003,[style,phase,sign,angle,feet,body].join(' '));
    }
    // Full and culled contact must agree when the winning probe moves
    // from the outside leg to the opposite hand or to a backpack.
    let full=0,culled=0;
    const bed=(x,z)=>.13*x-.24*z;
    for(let j=1;j<=36;j++){
      const m=new THREE.Matrix4().makeRotationY(.6*j)
        .multiply(new THREE.Matrix4().makeRotationZ(1.57*Math.sin(.74*j)))
        .scale(new THREE.Vector3(.98+.09*Math.sin(j),1,.99+.047*Math.cos(j)));
      const w=new Float32Array([.38,.24,.16,0,0]);
      blendFall(w,0,.5+.49*Math.cos(j*.24),j%2?1:-1);
      support.settle(m,w,0,{getHeight:(x,z)=>{full++;return bed(x,z);}});
      const target=m.elements[13];
      support.settle(m,w,0,{getHeight:(x,z)=>{culled++;return bed(x,z);},
        upperPlane:(x,z,r,p)=>{p.set(.13,.0001,-.24);return true;}});
      assert.ok(Math.abs(m.elements[13]-target)<1e-6);
    }
    assert.ok(culled<full*.04);
    const floor={getHeight:(x,z)=>.17*x-.23*z+.12*Math.abs(x+.36)};
    for(const width of [.99,1.037])for(const sign of [-1,1])for(const amount of [.02,.25,.48,.82,.98,1]){
      const matrix=new THREE.Matrix4().makeRotationY(.51)
        .multiply(new THREE.Matrix4().makeRotationZ(sign*amount*1.38))
        .scale(new THREE.Vector3(1.06,.945,width));
      const weights=new Float32Array([0,.64,.21,0,0]);
      blendFall(weights,0,amount,sign);
      support.settle(matrix,weights,0,floor);
      const ref=matrix.elements[13];
      support.settle(matrix,weights,0,{...floor,upperPlane:(x,z,r,p)=>{
        p.set(.17,.12*(r+.36),-.23);return true;
      }});
      assert.ok(Math.abs(ref-matrix.elements[13])<1e-6);
      support.settle(matrix,weights,0,{getHeight:patch.getHeight.bind(patch)});
      const exact=matrix.elements[13];
      support.settle(matrix,weights,0,patch);
      assert.ok(Math.abs(exact-matrix.elements[13])<1e-6);
      matrix.elements[13]=ref;
      const v=new THREE.Vector3(),t=v.clone();
      let gap=Infinity;
      for(const {geo} of high)for(let i=0;i<geo.attributes.position.count;i++){
        if(width<1&&geo.attributes._touring.getX(i))continue;
        v.fromBufferAttribute(geo.attributes.position,i);
        for(let k=0;k<5;k++)v.addScaledVector(t.fromBufferAttribute(geo.morphAttributes.position[k],i),weights[k]);
        v.applyMatrix4(matrix);
        gap=Math.min(gap,v.y-floor.getHeight(v.x,v.z));
      }
      assert.ok(Math.abs(gap-.002)<1e-5);
    }
    const moving=[-4,-21,-104].map(z=>new THREE.Matrix4().makeTranslation(0,0,z));
    const weights=new Float32Array(15);
    weights[2]=.57;
    weights[5]=.83;
    const tiers=new THREE.Group();
    const reach=new Float32Array([.73,0,0,.61,0,0]);
    const three=new InstanceDetail(tiers,reduced,part,moving,42,1,true,colors,weights,high,10,parts,30,reach);
    three.update(camera.position,frustum,1,frustum);
    assert.deepEqual(tiers.children.map(o=>o.count),[0,0,0,1,1,1,1]);
    three.guestPass('shadow');
    assert.equal(tiers.children[0].count,2);
    assert.equal(tiers.children[5].visible,false);
    three.guestPass('colour');
    assert.equal(tiers.children[5].visible,true);
    assert.equal(tiers.children[5].morphTexture.image.data[1],weights[5]);
    assert.equal(tiers.children[3].morphTexture.image.data[6],reach[0]);
    assert.equal(tiers.children[5].morphTexture.image.data[7],reach[3]);
    const slab=new THREE.OrthographicCamera(-4,4,4,-4,.1,8);
    const light=new THREE.Frustum().setFromProjectionMatrix(slab.projectionMatrix);
    await verifyWarmup(load,style,tiers,three);
    three.guestPass('shadow',light);
    assert.deepEqual(tiers.children.filter(o=>o.visible).map(o=>o.count),[1,1]);
    assert.equal(tiers.children[7].geometry,parts[0].geo);
    assert.equal(tiers.children[7].morphTexture.image.data[6],reach[0]);
    three.guestPass('colour');
    assert.equal(tiers.children[7].visible,false);
    assert.equal(tiers.children[3].visible,true);
    const item=tiers.children[1];
    moving[1].makeTranslation(0,0,-38);
    three.update(camera.position,frustum,1,frustum,370);
    assert.equal(item.count,1);
    assert.equal(item.geometry.drawRange.count,item.geometry.userData.sunIndices);
    item.onBeforeShadow(null,null,camera,slab);
    assert.equal(item.geometry.drawRange.count,Infinity);
    item.onAfterShadow();
    assert.equal(item.geometry.drawRange.count,item.geometry.userData.sunIndices);
    three.update(camera.position,frustum,1,frustum,1060);
    assert.equal(item.geometry.drawRange.count,Infinity);
    moving[1].makeTranslation(0,0,-21);
    const pool=new InstanceDetail(origin,parts,part,moving,42,1,true,colors,weights,high,10);
    pool.update(camera.position,frustum,1,frustum);
    const [middle,,distant,close]=origin.children;
    assert.equal(distant.visible,false);
    assert.equal(middle.count,1);
    assert.equal(close.count,1);
    assert.equal(close.morphTexture.image.data[3],weights[2]);
    assert.equal(middle.morphTexture.image.data[1],weights[5]);
    pool.guestPass('shadow');
    assert.equal(middle.count,2);
    assert.equal(close.visible,false);
    assert.equal(middle.morphTexture.image.data[11],weights[2]);
    pool.guestPass('colour');
    assert.equal(middle.count,1);
    assert.equal(close.visible,true);
    assert.equal(close.castShadow,false);
    middle.onBeforeShadow();
    assert.equal(middle.count,2);
    middle.onAfterShadow();
    assert.equal(middle.count,1);
    moving[0].makeTranslation(0,0,-11);
    pool.update(camera.position,frustum,1,frustum);
    assert.equal(close.count,1);
    moving[0].makeTranslation(0,0,-12);
    pool.update(camera.position,frustum,1,frustum);
    assert.equal(close.count,0);
    assert.equal(middle.count,2);
    assert.equal(middle.morphTexture.image.data[3],weights[2]);
    assert.equal(middle.morphTexture.image.data[9],weights[5]);
  }
  const {WindowNeighbours}=await load('Architecture');
  const {Footprint}=await load('Footprint');
  const surfaces=new WindowNeighbours();
  const halls=Array.from({length:16},(_,i)=>new Footprint('hall',i*13,0,i*.115,5,8,10+i));
  surfaces.set(halls,(x,z)=>x/13);
  const eyePos=new THREE.Vector3(13,5,1);
  surfaces.focus(eyePos);
  assert.equal(surfaces.count.value,8);
  assert.equal(surfaces.boxes.value[0],13);
  assert.equal(surfaces.boxes.value[6],0);
  assert.equal(surfaces.boxes.value[7],11);
  surfaces.focus(eyePos.set(500,2,500));
  assert.equal(surfaces.count.value,0);
  const {groundWear,roadsideGroves,crownShade}=await load('District');
  const cross=[{kind:'trunk',pts:[[-185,0,0],[185,0,0]]},
    {kind:'residential',pts:[[0,0,-190],[0,0,190]]}];
  const streetTrees=()=>{
    const points=[];
    roadsideGroves(cross,(x,z,s,a)=>{points.push([x,z,s,a]);return true;});
    return points;
  };
  const trees=streetTrees();
  assert.ok(trees.length>=3);
  assert.deepEqual(trees,streetTrees());
  assert.ok(trees.every(([x,z])=>Math.abs(x)>3.9&&Math.abs(z)>7.2));
  const district=groundWear(1024,true,{roads:[],buildings:[[0,0,0,14,25,24,Math.PI/2]]},[]);
  const at=(x,z,c=1)=>district.image.data[((z+512)*1024+x+512)*2+c];
  assert.equal(at(9,0),50);
  assert.equal(at(0,9),0);
  assert.equal(at(0,0,0),161);
  const treeAt=(x,z)=>new THREE.Matrix4().makeTranslation(x,0,z);
  crownShade(district,1024,[treeAt(0,0),treeAt(-51.5,9.5),treeAt(-512,73)],10,2,.8);
  assert.equal(at(0,0),50);
  assert.equal(at(0,0,0),161);
  assert.equal(at(-52,9),16);
  assert.ok(at(-51,9)>0&&at(-51,9)<16);
  assert.equal(at(511,72),0);
  district.dispose();
  const route=groundWear(1024,true,{buildings:[],roads:[
    {kind:'trunk',pts:[[-135,0,0],[0,0,0]]},
    {kind:'trunk',pts:[[0,0,0],[127,0,0]]}
  ]},[]);
  const wear=(x,z)=>route.image.data[((z+512)*1024+x+512)*2];
  assert.ok(wear(0,3)>176 && wear(0,3)>wear(0,0));
  assert.ok(wear(-133,3)<55 && wear(125,3)<55);
  assert.ok(wear(0,9)>0&&wear(0,9)<wear(0,3));
  assert.equal(wear(0,12),0);
  assert.equal(wear(0,17),0);
  route.dispose();
  const { StaticVisibility,TerrainView } = await load('StaticVisibility');
  const guard=new TerrainView();
  const initialEye=new THREE.Vector3();
  assert.ok(guard.changed(frustum,initialEye));
  assert.equal(guard.changed(frustum,initialEye),false);
  const pineMatrices=[-200,-220,-260].map(z=>new THREE.Matrix4().makeTranslation(0,0,z));
  const forest=new THREE.Group();
  const treesBatch=new InstanceDetail(forest,[part],part,pineMatrices,52,7);
  treesBatch.cachePlantings();
  const pineCamera=camera.clone();
  pineCamera.far=500;
  pineCamera.updateProjectionMatrix();
  const pineView=new THREE.Frustum().setFromProjectionMatrix(pineCamera.projectionMatrix);
  treesBatch.update(initialEye,pineView,1);
  assert.equal(forest.children[1].count,3);
  const buffer=forest.children[1].instanceMatrix;
  const generation=buffer.version;
  treesBatch.update(new THREE.Vector3(1,0,0),pineView,1);
  assert.equal(buffer.version,generation);
  const forestCam=camera.clone();
  forestCam.position.z=-183;
  forestCam.updateMatrixWorld();
  const forestFrustum=new THREE.Frustum().setFromProjectionMatrix(
    forestCam.projectionMatrix.clone().multiply(forestCam.matrixWorldInverse));
  treesBatch.update(forestCam.position,forestFrustum,1);
  assert.equal(forest.children[0].count,2);
  // Translation and yaw may occur together. Nothing entering a view inside
  // the guard can have been rejected when the index list was prepared.
  for(let frame=0;frame<=75;frame++){
    camera.position.set(frame*2,.9,Math.sin(.16*frame)*9);
    camera.rotation.y=.019*frame+(frame>=58?Math.PI:0);
    camera.fov=60+3*Math.sin(.07*frame);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const f=new THREE.Frustum().setFromProjectionMatrix(
      camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
    const refreshed=guard.changed(f,camera.position);
    if(frame===58)assert.ok(refreshed);
    for(let i=0;i<140;i++){
      const p=new THREE.Vector3(105*Math.cos(i*1.2),42*Math.sin(.55*i),106*Math.sin(i*1.2));
      const box=new THREE.Box3().setFromCenterAndSize(p,new THREE.Vector3(3,5,9));
      if(f.intersectsBox(box))assert.ok(guard.intersects(box));
    }
  }
  const fixed = new THREE.InstancedMesh(part.geo,part.mat,3);
  for (const [i,z] of [-3,20,30].entries()) {
    fixed.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,z));
    fixed.setColorAt(i,colors[i]);
  }
  const detail=()=>new THREE.Mesh(new THREE.BoxGeometry(1,1,1).translate(0,0,-135),new THREE.MeshBasicMaterial());
  {
    const group=new THREE.Group();
    const part={geo:new THREE.BoxGeometry(),mat:new THREE.MeshBasicMaterial()};
    const tr=[-41,-5,-32].map(z=>new THREE.Matrix4().makeTranslation(0,0,z));
    const pool=new InstanceDetail(group,[part],part,tr,80,1,true);
    const cam=new THREE.PerspectiveCamera(60,1,.1,70);
    const field=new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix);
    const light=new THREE.OrthographicCamera(-8,8,8,-8,.1,10);
    const lit=new THREE.Frustum().setFromProjectionMatrix(light.projectionMatrix);
    const m=group.children[0];
    pool.update(cam.position,field,1,lit);
    assert.ok(m.castShadow&&m.count===3);
    m.onBeforeShadow();assert.equal(m.count,1);
    const first=new THREE.Matrix4();m.getMatrixAt(0,first);assert.equal(first.elements[14],-5);
    m.onAfterShadow();assert.equal(m.count,3);
    tr[1].elements[14]=-38;
    pool.update(cam.position,field,1,lit);assert.ok(!m.castShadow&&m.count===3);
    tr[1].elements[14]=-6;
    pool.update(cam.position,field,1,lit);assert.ok(m.castShadow&&m.count===3);
  }
  const marker=detail(), gate=new StaticVisibility(marker,64,100);
  const wide=new THREE.PerspectiveCamera(60,1,.1,1000);
  const cone=new THREE.Frustum().setFromProjectionMatrix(wide.projectionMatrix);
  gate.update(cone,wide.position,1);
  assert.equal(marker.visible,false);
  gate.update(cone,wide.position,1.48);
  assert.equal(marker.visible,true);
  gate.update(cone,wide.position,.55);
  assert.equal(marker.visible,false);
  // A camera and light looking in opposite directions share a buffer.
  // Neither a stale colour count nor a stale cast flag may cross a pass.
  for (const instances of [false,true]) {
    const body=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshBasicMaterial();
    const object=instances?new THREE.InstancedMesh(body,material,2):new THREE.Mesh(body,material);
    if(instances){
      object.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,0,-8));
      object.setMatrixAt(1,new THREE.Matrix4().makeTranslation(0,0,8));
    }else body.translate(0,0,-8);
    object.castShadow=true;
    const batch=new StaticVisibility(object,4);
    const back=new THREE.Frustum().setFromProjectionMatrix(wide.projectionMatrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    const size=()=>instances?object.count:body.drawRange.count;
    const count=instances?1:body.index.count;
    batch.update(cone,wide.position);
    batch.refine(cone,back,wide.position);
    assert.equal(size(),count);
    assert.equal(object.castShadow,instances);
    batch.refine(back,cone,wide.position);
    assert.ok(object.castShadow&&object.visible);
    assert.equal(size(),instances?1:0);
    object.onBeforeShadow();assert.equal(size(),instances?2:count);
    object.onAfterShadow();assert.equal(size(),instances?1:0);
    batch.refine(cone,cone,wide.position,{hiddenBySlope:()=>true});
    assert.ok(object.visible&&object.castShadow);
    assert.equal(size(),0);
    object.onBeforeShadow();assert.equal(size(),count);
    object.onAfterShadow();assert.equal(size(),0);
    batch.refine(cone,cone,wide.position);
    assert.equal(size(),count);
  }
  const visibility = new StaticVisibility(fixed,6);
  visibility.update(frustum);
  assert.equal(fixed.count,1);
  const reverse = new THREE.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  visibility.update(reverse);
  assert.equal(fixed.count,2);
  fixed.getColorAt(0,tint); assert.ok(tint.equals(colors[1]));
  visibility.update(frustum); assert.equal(fixed.count,1);
  fixed.getColorAt(0,tint); assert.ok(tint.equals(colors[0]));

  const { CollisionWorld } = await load('CollisionWorld');
  const { SkiPhysics } = await load('SkiPhysics');
  const { spaceStations, stationTurn } = await load('LiftSupports');
  const world = new CollisionWorld();
  const pos = new THREE.Vector3(), v = new THREE.Vector3();
  world.addBox('station',0,0,Math.PI/4,8,3,12);
  const axis = new THREE.Vector3(0,1,0);
  pos.set(7.9,1,5).applyAxisAngle(axis,Math.PI/4);
  v.set(-4,0,-92).applyAxisAngle(axis,Math.PI/4);
  const impact=world.move(pos,v,.05,.55,0);
  assert.ok(impact.hitSolid && impact.impactSpeed>=91);
  assert.ok(!world.inBuilding(pos.x,pos.z,.92));
  v.applyAxisAngle(axis,-Math.PI/4);
  assert.ok(Math.abs(v.x+4)<.001 && v.z>0);
  const drop = world.freePoint(0,0,500);
  assert.ok(!world.isBlocked(drop.x,drop.z,1.29));
  const eye = new THREE.Vector3(0,2,-22);
  world.clipCamera(new THREE.Vector3(0,2,17),eye);
  assert.ok(eye.z>4 && eye.z<6 && !world.inBuilding(eye.x,eye.z,.3));
  eye.set(0,15,-22);
  world.clipCamera(new THREE.Vector3(0,15,17),eye);
  assert.equal(eye.z,-22);
  world.clear();
  world.addFenceSegment(-4,0,4,0);
  pos.set(0,0,2);
  v.set(0,0,-100);
  // The web can stretch past its unloaded plane. Even at 100 m/s the
  // swept body must stay on the approach side of the displaced strands.
  assert.ok(world.move(pos,v,.05,.55,0).hitFence);
  const webZ=1.12*world.net.bow.value.w;
  assert.ok(webZ>=-.6 && webZ<=-.4 && pos.z-webZ>.25);
  assert.ok(world.resolve(pos.set(0,0,0),v.set(0,0,-10)).hitFence && pos.z>0);
  assert.ok(!world.move(pos.set(0,3,2),v.set(0,0,-100),.05,.55,3).hitFence && pos.z<0);
  world.clear();
  const player = new SkiPhysics({meta:{worldSize:1000}}, {},world);
  for (const side of [-1,1]) {
    player.pos.set(482*side,0,0);
    player.vel.set(38*side,0,5);
    player.guardBoundary(.05);
    assert.ok(Math.abs(player.pos.x)<470 && player.vel.x*side<0);
    assert.equal(player.vel.z,5);
    player.pos.set(460*side,0,0);
    player.vel.set(27*side,0,5);
    player.guardBoundary(.05);
    assert.ok(player.vel.x*side>0 && player.vel.x*side<27);
    player.vel.x=-12*side;
    player.guardBoundary(.05);
    assert.equal(player.vel.x,-12*side);
  }
  const lifts = [-1,1].map(s=>({id:String(s),type:'gondola',pylons:[[0,0,0],[s*100,20,0]]}));
  const separated=spaceStations(lifts);
  assert.ok(separated[1].pylons[0][0]-separated[0].pylons[0][0]>=21);
  assert.equal(lifts[1].pylons[0][0],0);
  const from = new THREE.Vector3(-3.3,6,0),to = new THREE.Vector3(3.3,6,0);
  const approach = new THREE.Vector3(-3.3,6,-5);
  let prev = from.clone();
  for (let k=0;k<=100;k++) {
    stationTurn(from,to,approach,k/100,pos,v);
    assert.ok(pos.distanceTo(prev)<.105 && pos.z>=-1e-6);
    assert.ok(Math.abs(Math.hypot(pos.x,pos.z)-3.3)<1e-5);
    assert.equal(pos.y,6);
    assert.ok(k!==0 || v.z>.999);
    prev.copy(pos);
  }
  assert.ok(pos.distanceTo(to)<.001 && v.z<-.999);
  console.log('Passed terrain seams, edge clearance, quality, visibility, player and guest tracks, city blocks, buildings, fences, map boundaries, camera, stations and cabin turns.');
} finally {
  await server.close();
}
