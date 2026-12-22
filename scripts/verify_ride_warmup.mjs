import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WebGLMorphtargets} from 'three/src/renderers/webgl/WebGLMorphtargets.js';

// Use the renderer's actual array packer. Only the GL boundary is replaced.
export async function verifyWarmup(load,style,tiers,batch) {
  const {warmRide,warmDraw}=await load('RideWarmup');
  const {RideAudit}=await load('RideAudit');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const pole=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),4);
  pole.visible=false;
  pole.geometry.setDrawRange(6,12);
  pole.customDepthMaterial=new THREE.MeshDepthMaterial();
  pole.onBeforeShadow=()=>{pole.count=3;};
  scene.add(tiers,pole);
  const pack=WebGLMorphtargets({},{maxTextureSize:16384},{});
  const arrays=new Set(),seen=new Set();
  const uniforms={setValue(_,name,texture){
    if(name==='morphTargetsTexture')arrays.add(texture);
  }};
  const program={getUniforms:()=>uniforms};
  const gl={createTexture:()=>({}),createBuffer:()=>({}),createProgram:()=>({}),bufferData(){},texStorage3D(){}};
  const renderer={
    getContext:()=>gl,info:{programs:[]},shadowMap:{needsUpdate:true},sortObjects:true,
    getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
    render(pass){
      for(const o of pass.children){
        assert.ok(o.visible && !o.frustumCulled && o.count===1);
        assert.equal(o.geometry.drawRange.count,3);
        if(o===pole){
          o.onBeforeShadow();
          assert.ok(o.castShadow && o.count===1 && this.shadowMap.needsUpdate);
        }
        if(o.morphTexture){
          assert.ok(o.morphTexture.version>0,'pose texture ready to upload');
          pack.update(o,o.geometry,program);
        }
        seen.add(o);
      }
    }
  };
  const snapshot=()=>tiers.children.map(o=>[o.visible,o.count,o.castShadow,{...o.geometry.drawRange}]);
  const before=snapshot();
  warmRide(renderer,scene,camera,null);
  assert.deepEqual(snapshot(),before);
  assert.ok(seen.has(pole) && !pole.castShadow && !pole.visible);
  assert.equal(pole.count,4);
  assert.equal(pole.geometry.drawRange.start,6);
  assert.equal(pole.geometry.drawRange.count,12);
  pole.onBeforeShadow();
  assert.equal(pole.count,3);
  assert.ok(renderer.sortObjects && renderer.shadowMap.needsUpdate);
  const local=new THREE.Scene();
  local.overrideMaterial=new THREE.MeshDepthMaterial();
  local.children.push(...batch.prepareShadow());
  warmDraw(renderer,local,camera,null);
  const textures=arrays.size,bytes=[...arrays].reduce((n,t)=>n+t.image.data.byteLength,0);
  assert.ok(bytes>8e6 && textures===6);
  for(const o of tiers.children){
    assert.ok(seen.has(o));
    if(o.morphTexture)pack.update(o,o.geometry,program);
  }
  assert.equal(arrays.size,textures,'no first-use guest pose packing left');
  console.log(style,'guest morph bytes packed before riding',bytes,'late packs',arrays.size-textures);

  const original=gl.createBuffer;
  const audit=new RideAudit(renderer);
  audit.beginFrame();
  renderer.info.programs.push({program:gl.createProgram(),cacheKey:'pole-depth'});
  gl.createTexture();
  gl.texStorage3D(0,1,0,32,16,7);
  gl.createBuffer();
  gl.bufferData(0,new Float32Array(4),0);
  audit.endFrame();
  assert.deepEqual(audit.report().resources.map(e=>[e.kind,e.frame,e.detail]),
    [['program',1,'pole-depth'],['texture',1,'32x16x7'],['buffer',1,'16 bytes']]);
  audit.dispose();
  assert.equal(gl.createBuffer,original);
}
