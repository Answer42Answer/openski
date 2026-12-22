import {verifyCarve} from './verify_carve.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

function checkProfile(DeckFlex) {
  for (const board of [true,false]) for (const tail of [true,false]) {
    const deck = new DeckFlex(board);
    const at = z => deck.base(z,new THREE.Vector3());
    deck.set(0,tail,1);
    assert.ok(at(.5).y > .002 && at(.5).y < .01);
    for (const load of [.35,.7,1]) {
      deck.set(load,tail,0);
      const join = (board ? -.16 : .13)*(tail ? -1 : 1);
      const eps = 1e-5;
      assert.ok(Math.abs(deck.pitch(join-eps)-deck.pitch(join+eps))<.0001);
      for (let k=1;k<100;k++) {
        const z = -deck.nose+(deck.nose+deck.tail)*k/100;
        const v = at(z+eps).sub(at(z-eps));
        assert.ok(v.z>0);
        assert.ok(Math.abs(Math.atan2(v.y,v.z)+deck.pitch(z))<.0001);
      }
    }
    assert.ok(Math.abs(deck.pitch(tail ? -.54 : .54))>.15);
    assert.ok(Math.abs(deck.pitch(tail ? -.72 : .72))>Math.abs(deck.pitch(tail ? -.54 : .54)));
  }
}

function checkInput(ButterTrick) {
  const run = (speed,edge,grade,steer,tuck=false,brake=0,goofy=false) => {
    const b = new ButterTrick();
    b.start(false,2,goofy,steer,edge,brake,tuck,speed,grade,false);
    let peak=0,load=0;
    for (let i=0;i<180;i++) {
      b.step(1/60,i<7);
      peak=Math.max(peak,b.rate);
      load=Math.max(load,b.load);
    }
    assert.equal(b.active,false);
    assert.equal(load,1);
    return {peak,variant:b.variant,dir:b.dir,yaw:b.yaw};
  };
  assert.equal(run(0,0,0,0).yaw,0);
  assert.equal(run(2,0,0,0).yaw,0);
  assert.equal(run(7,0,0,0,false,1).variant,1);
  assert.equal(run(7,0,0,0,true).variant,0);
  assert.equal(run(7,0,0,0,false,0,true).dir,-1);
  assert.equal(run(7,.7,0,0).dir,-1);
  assert.equal(run(7,.7,0,1).dir,1);
  const ref=run(7,0,0,1).peak;
  assert.ok(ref>run(5,0,0,1).peak);
  assert.ok(ref<run(7,-.5,0,1).peak);
  assert.ok(ref<run(7,0,.35,1).peak);
}

function checkBoots(rider,rig,ski) {
  for (const left of [true,false]) {
    const side=left?'Left':'Right', bones=rig.bones;
    const foot=bones[side+'Foot'];
    const binding=ski ? (left?rig.skiL:rig.skiR) :
      (left?rider.press.bindings.front:rider.press.bindings.rear);
    const toPlate=new THREE.Matrix4().copy(binding.matrixWorld).invert().multiply(foot.matrixWorld);
    const sole=(left?rider.bootCenterLocalL:rider.bootCenterLocalR).clone().applyMatrix4(toPlate);
    const toe=(left?rider.bootToeLocalL:rider.bootToeLocalR).clone().applyMatrix4(toPlate);
    assert.ok(sole.distanceTo(new THREE.Vector3(0,ski?.03:.032,0))<.005,side+' sole');
    assert.ok(Math.abs(toe.y-sole.y)<.005,side+' tangent');
    const hip=bones[side+'UpLeg'].getWorldPosition(new THREE.Vector3());
    const knee=bones[side+'Leg'].getWorldPosition(new THREE.Vector3());
    const ankle=foot.getWorldPosition(new THREE.Vector3());
    assert.ok(ankle.sub(knee).angleTo(knee.sub(hip))>.08,side+' extension');
  }
}

function checkSnow(SnowVFX) {
  const origin=new THREE.Vector3(), patch=new THREE.Vector3(), velocity=new THREE.Vector3(0,0,-7);
  const terrain={getHeight:()=>0,getNormal:(x,z,out)=>out.set(0,1,0)};
  const vfx=new SnowVFX(terrain);
  for(let i=0;i<20;i++) {
    const before=vfx.sprayCursor;
    patch.set(.42+.1*Math.sin(i*.25),.002,-i*.12);
    const flying=i>=14&&i<18;
    vfx.update(1/60,origin,origin,velocity,0,.9,1,flying,0,'ski',true,false,-.12,.12,1,patch);
    if(flying)assert.equal(before,vfx.sprayCursor);
    for(let k=before;k<vfx.sprayCursor;k++) {
      const a=vfx.spray.array,j=k*10;
      assert.ok(Math.abs(a[j]-patch.x)<.03 && Math.abs(a[j+2]-patch.z)<.121);
      assert.ok(a[j+1]<.03 && a[j+4]<1.4,'low spray only');
    }
  }
  assert.ok(vfx.sprayCursor>0 && vfx.tracks.mesh.geometry.drawRange.count>0);
}

export async function verifyButter(load) {
  checkProfile((await load('DeckFlex')).DeckFlex);
  checkInput((await load('ButterTrick')).ButterTrick);
  const {SkiPhysics}=await load('SkiPhysics');
  const {SnowVFX}=await load('SnowVFX');
  const {SkiCharacterRig}=await load('SkiCharacterRig');
  const {CollisionWorld}=await load('CollisionWorld');
  const {alpineSkis}=await load('Sidecut');
  const {applyTerrainLightingToObject}=await load('TerrainLighting');
  const {fitRiderKit}=await load('RiderKit');
  // Strip textures only. Use the game skeletons, bindings, plates and real boot offsets.
  const loader=new GLTFLoader().register(parser=>({
    name:'GeometryOnly',
    beforeRoot(){parser.json.materials=parser.json.materials.map(({name})=>({name}));}
  }));
  const [skier,boarder,board,kit]=await Promise.all(
    ['skier_pro','snowboarder_pro','snowboard_pro','rider_kit'].map(async name=>
      (await loader.parseAsync(Uint8Array.from(readFileSync('public/models/'+name+'.glb')).buffer,'')).scene));
  const pack=fitRiderKit(kit,skier,boarder);
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  let rider;
  try {
    rider=new SkiCharacterRig();
    checkSnow(SnowVFX);
  } finally { delete globalThis.document; }
  rider.skierRig=rider.setupMixamoRig(skier,'ski',alpineSkis(),null,kit.getObjectByName('TourPole'),pack.clone(true),kit);
  rider.boarderRig=rider.setupMixamoRig(boarder,'snowboard',null,board,null,pack.clone(true),kit);
  rider.trickGroup.add(rider.skierRig.root,rider.boarderRig.root);
  applyTerrainLightingToObject(rider.trickGroup);
  const uniforms=new Set();
  rider.trickGroup.traverse(m=>{
    if (!m.geometry?.hasAttribute('aRocker')) return;
    assert.ok(m.customDepthMaterial.name && m.material.userData.__tlPatched);
    for (const [mat,shader] of [[m.material,THREE.ShaderLib.standard],[m.customDepthMaterial,THREE.ShaderLib.depth]]) {
      const cut={...shader,uniforms:{}};
      mat.onBeforeCompile(cut,{});
      assert.ok(cut.vertexShader.includes('transformed.yz += deckWarp(position.z).xy'));
      uniforms.add(cut.uniforms.uFlex);
    }
  });
  assert.equal(uniforms.size,3,'each runner shares its uniforms with its depth pass only');

  const ground={meta:{worldSize:2000,baseElev:1000},getHeight:()=>0,
    getNormal:(x,z,out)=>out.set(0,1,0),samplePisteMask:()=>1};
  const park={queryHalfpipeWall:()=>null,queryLipLaunch:()=>({onLip:false})};
  const simulate=(style,variant,hz,hold,turns)=>{
    const ski=style==='ski',dt=1/hz;
    const p=new SkiPhysics(ground,park,new CollisionWorld());
    p.style=style;
    p.butterChainCount=variant;
    p.preferredStance=variant%2?'goofy':'regular';
    rider.stanceInitialized=false;
    rider.setStyle(style);
    rider.compact=hz===30;
    let peak=0,hop=0,previous=0,prevRate=0,maxRate=0,finish=0;
    let neutral,prevAxis,prevHeight,exitHand,exitHip,follow=0,rebound=0;
    const rig=rider.exposureRig;
    const at=name=>rig.stanceGroup.worldToLocal(rig.bones[name].getWorldPosition(new THREE.Vector3()));
    for (let i=-hz;i<2*hz;i++) {
      if(i===0)p.vel.set(0,0,-26/3.6);
      const keys={trick:i>=0&&i<hold*hz,jump:false,tuck:false,brake:false,left:false,right:false};
      const tel=p.step(dt,keys);
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,ground,keys,tel,dt,i*dt,0));
      if(i < -1)continue;
      checkBoots(rider,rider.exposureRig,ski);
      const points=rider.sampleDeck();
      if(i===-1)neutral=points;
      const axis=new THREE.Vector3().subVectors(points[48],points[0]);
      axis.y=0;
      if(prevAxis)assert.ok(axis.angleTo(prevAxis)*hz<THREE.MathUtils.degToRad(480),'stance handoff');
      prevAxis=axis;
      const rate=(p.butterSpinYaw-previous)*hz;
      maxRate=Math.max(maxRate,Math.abs(rate)*180/Math.PI);
      assert.ok(Math.abs(rate-prevRate)*hz<51,'angular impulse spike');
      previous=p.butterSpinYaw;
      prevRate=rate;
      hop=Math.max(hop,p.airHeight);
      if (i>=0&&!p.butter.active&&!finish)finish=(i+1)*dt;
      for(let j=0;j<points.length;j++){
        const q=points[j],u=variant===1?1-q.s:q.s;
        if (u===1)peak=Math.max(peak,q.y);
        if (p.buttering>=.5&&!tel.airborne&&u<=1/3)assert.ok(Math.abs(q.y)<.03,'loaded third');
        if (finish)assert.ok(Math.abs(q.y-neutral[j].y)<.02,'release');
      }
      const height=at('Hips').y;
      // Frame zero explicitly teleports the speed from rest to 26 km/h.
      if(i>0 && (finish || i<.08*hz)){
        assert.ok(Math.abs(height-prevHeight)*hz<2.8,'continuous pelvis height '+[style,variant,i,hz,prevHeight,height]);
      }
      prevHeight=height;
      if(finish && turns===1 && (i+1)*dt-finish<.25){
        exitHand??=at('RightHand');
        exitHip??=at('Hips');
        follow=Math.max(follow,at('RightHand').distanceTo(exitHand));
        rebound=Math.max(rebound,Math.abs(at('Hips').y-exitHip.y));
      }
      if(!ski && variant!==2 && (i===-1||p.butter.pivot>.99)) {
        const drop=side=>at(side+'Arm').y-at(side+'Hand').y;
        if(i===-1)assert.ok(Math.min(drop('Left'),drop('Right'))>.34,'relaxed hands');
        else {
          const direction=variant===1?1:-1;
          assert.ok(direction*at('Hips').z>.26 && direction*at('Spine2').z>.23,'loaded binding');
          assert.ok(Math.abs(drop('Left')-drop('Right'))>.14,'asymmetric press');
          for(const side of ['Left','Right']){
            const elbow=at(side+'ForeArm');
            assert.ok(elbow.clone().sub(at(side+'Arm')).angleTo(at(side+'Hand').sub(elbow))>.48,'bent elbow');
          }
        }
      }
      if (p.buttering===1 && variant!==3) {
        const distance=side=>rig.bones[side+'UpLeg'].getWorldPosition(new THREE.Vector3())
          .distanceTo(rig.bones[side+'Foot'].getWorldPosition(new THREE.Vector3()));
        const left=ski ? p.butterDir>0 : variant!==1;
        const difference=(left?1:-1)*(distance('Right')-distance('Left'));
        assert.ok(difference>(variant<2 ? .07 : .005),'support knee under load');
        if(variant<2){
          const shift=(variant===1?1:-1)*at('Hips').z;
          assert.ok(shift>=.20 && shift<=.35,'pelvis over loaded end');
        }
      }
      if (p.buttering>.99&&!tel.airborne) {
        assert.ok(Math.abs(rider.press.patch.y)<.03);
        for(let k=0;k<(ski?2:1);k++){
          const contact=points.filter(q=>q.ski===k&&Math.abs(q.y)<.01);
          assert.ok(contact.length>=8);
          assert.ok(new THREE.Vector3().subVectors(contact.at(-1),contact[0]).length()>.25);
        }
      }
    }
    assert.ok(finish>0);
    if(turns===1)assert.ok(follow>.02&&rebound>.01,'moving out of a 180 '+[style,variant,hz,follow,rebound]);
    assert.equal(p.butterChainCount,variant+1);
    assert.equal(p.ridingSwitch,Boolean(turns%2));
    assert.equal(Math.abs(p.butterSpinYaw),Math.PI*turns);
    assert.ok(maxRate>=300&&maxRate<=480);
    assert.ok(variant<2 ? peak>=.45&&peak<=.65 : peak>.18&&peak<.45,style+' '+variant+' lift '+peak);
    assert.ok(variant===3 ? hop>.15&&hop<.35 : hop===0);
    // Compare against coasting over the same two seconds. The flying
    // portion of a pop does not scrub speed on the snow.
    const coast=new SkiPhysics(ground,park,new CollisionWorld());
    coast.style=style;
    coast.vel.set(0,0,-26/3.6);
    for(let i=0;i<2*hz;i++)coast.step(dt,{trick:false});
    assert.ok(p.vel.length()<coast.vel.length()*(variant===3?.98:.94) && p.vel.length()>3.9);
    if(turns===2){
      assert.ok(finish>=1&&finish<=1.4);
      assert.equal(p.getTotalScore(),(ski?[680,680,760,780]:[680,680,780,760])[variant]);
    }
    return [peak,hop,maxRate,p.vel.length(),p.pos.z,finish];
  };
  for(const style of ['ski','snowboard']) for(let variant=0;variant<4;variant++){
    for(const [hold,turns] of [[.1,1],[.8,2],[2,3]]) {
      const ref=simulate(style,variant,60,hold,turns);
      for(const hz of [30,120]){
        const sample=simulate(style,variant,hz,hold,turns);
        ref.forEach((v,i)=>assert.ok(Math.abs(v-sample[i])<=Math.abs(v)*.02,style+' '+variant+' at '+hz+' Hz'));
      }
    }
    simulate(style,variant,60,.6,1);
  }
  await verifyCarve(load,rider,checkBoots);
  rider.dispose();
  console.log("Deck flex, bindings and flatland tricks passed at 30, 60 and 120 Hz");
}
