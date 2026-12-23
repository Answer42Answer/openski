import {checkLinks,checkReleases} from './verify_butter_flow.mjs';
import {verifyPosture} from './verify_posture.mjs';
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
      const join = (board ? -.45 : -.48)*(tail ? -1 : 1);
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
    const sign=tail?-1:1;
    const end=tail ? deck.nose : deck.tail;
    // Bending can continue between the feet. From the inner edge of
    // the free binding onward the unloaded beam must stay straight.
    const start=board ? .136 : 0;
    const theta=deck.pitch(sign*start);
    // The press should build over the beam without a hinge at the plate.
    for(let i=-65;i<20;i++){
      const slope=deck.pitch(sign*i*.01), next=deck.pitch(sign*(i+1)*.01);
      assert.ok(Math.abs(next-slope)<.015,'smooth bend through the binding');
    }
    for(let j=1;j<=48;j++)
      assert.ok(Math.abs(deck.pitch(sign*(start+(end-start)*j/48))-theta)<THREE.MathUtils.degToRad(6),'straight free section');
    for(const load of [0,.2,.7,1]){
      deck.set(load,tail,.8);
      for(const center of board?[-.25,.25]:[0]){
        const extent=board ? .1135 : .17;
        const tangent=deck.pitch(center);
        for(let i=-10;i<=10;i++){
          const z=center+i*extent/10;
          assert.ok(Math.abs(deck.pitch(z)-tangent)<1e-7,'rigid binding plate');
        }
      }
    }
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
  for(const hz of [30,60,120]){
    const b=new ButterTrick();
    b.start(false,0,false,1,0,0,false,12,.15,false);
    let low=Infinity,high=0;
    for(let i=0;i<10*hz;i++){
      b.step(1/hz,true,12);
      if(i>hz){
        low=Math.min(low,b.rate);
        high=Math.max(high,b.rate);
      }
    }
    assert.ok(low>7.5 && high<THREE.MathUtils.degToRad(480) && high-low>.5,'pump without a pause');
    assert.ok(b.active && b.yaw>24*Math.PI);
    // Continued input cannot keep the trick alive once glide runs out.
    for(let i=0;i<hz;i++)b.step(1/hz,true,2);
    assert.ok(!b.active && b.turns>=25);
  }
}

function checkBoots(rider,rig,ski) {
  for (const left of [true,false]) {
    const side=left?'Left':'Right', bones=rig.bones;
    const foot=bones[side+'Foot'];
    const binding=ski ? (left?rider.press.left.mount:rider.press.right.mount) :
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
  // Measure the actual mesh across the second row of each stamp.
  const tracks=vfx.tracks, pos=tracks.mesh.geometry.attributes.position;
  // A press scuffs sideways even when the stamp heading exactly follows
  // the moving contact. Resolve curvature on a step shorter than 20 cm.
  function scuff(slip){
    tracks.clear();
    for(let j=0;j<2;j++)tracks.stamp(patch.set(0,0,-.1*j),0,'snowboard',1,0,0,0,0,slip);
    return pos.getX(23)-pos.getX(16);
  }
  assert.ok(scuff(.95)>1.5*scuff(.05),'press scuff follows slip');
  for(const style of ['snowboard','ski']){
    const ski=style==='ski';
    function stroke(edge,dx=0){
      tracks.clear();
      tracks.stamp(origin,0,style,.8,edge,-.15,.15);
      tracks.stamp(new THREE.Vector3(dx,0,-.48),0,style,.8,edge,-.15,.15);
      if(!dx){
        const steel=(ski?.059:.131)*Math.cos(edge*1.06)*Math.sign(edge);
        for(const row of ski?[16,24]:[16]){
          const centre=(pos.getX(row+3)+pos.getX(row+4))*.5;
          const binding=ski?(row===16?-.15:.15):0;
          assert.ok(Math.abs(centre-binding-steel)<.005,'groove follows engaged edge');
        }
        if(!ski)assert.equal(pos.getX(24),pos.getX(31),'one cut per board');
      }
      return pos.getX(23)-pos.getX(16);
    }
    for(const dir of [1,-1]){
      const width=stroke(dir*.75);
      assert.ok(width<.08 && width<.7*stroke(dir*.3),'thin edge track');
      assert.ok(stroke(dir*.75,.5)>.45,'wide skid');
    }
  }
}

export async function offlineRider(load,test=false) {
  const {SnowVFX}=await load('SnowVFX');
  const {SkiCharacterRig}=await load('SkiCharacterRig');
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
    if(test)checkSnow(SnowVFX);
  } finally { delete globalThis.document; }
  rider.skierRig=rider.setupMixamoRig(skier,'ski',alpineSkis(),null,kit.getObjectByName('TourPole'),pack.clone(true),kit);
  rider.boarderRig=rider.setupMixamoRig(boarder,'snowboard',null,board,null,pack.clone(true),kit);
  rider.trickGroup.add(rider.skierRig.root,rider.boarderRig.root);
  applyTerrainLightingToObject(rider.trickGroup);
  return rider;
}

export async function verifyButter(load) {
  checkProfile((await load('DeckFlex')).DeckFlex);
  const {ButterTrick}=await load('ButterTrick');
  checkInput(ButterTrick);
  checkReleases(ButterTrick);
  const {SkiPhysics}=await load('SkiPhysics');
  const {CollisionWorld}=await load('CollisionWorld');
  const rider=await offlineRider(load,true);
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
      const held=i>=0&&i<hold*hz;
      const keys={trick:held,jump:false,tuck:false,brake:turns===1&&held,left:false,right:false};
      const tel=p.step(dt,keys);
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,ground,keys,tel,dt,i*dt,0));
      if(i < -1)continue;
      checkBoots(rider,rider.exposureRig,ski);
      const points=rider.sampleDeck();
      if(i===-1)neutral=points;
      const axis=new THREE.Vector3().subVectors(points[48],points[0]);
      axis.y=0;
      const patch=rider.press.patch;
      if(p.buttering>.99 && !tel.airborne){
        assert.ok(patch.pressure>.95 && patch.slip>=0 && patch.slip<=1,'press pressure and slip');
        if(Math.abs(axis.x)>.85*axis.length())assert.ok(patch.slip>.45,'sliding press');
      }
      if(ski)for(const pole of [rig.poleL,rig.poleR])
        assert.ok(pole.localToWorld(new THREE.Vector3(0,-1.18,0)).y>=0,'pole in snow');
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
        assert.ok(difference>(variant<2 ? .07 : .005),'support knee under load '+[style,variant,hz,difference]);
        if(variant<2){
          const free=ski ? (left?rider.press.right:rider.press.left).mount :
            (left?rider.press.bindings.rear:rider.press.bindings.front);
          const rise=free.getWorldPosition(new THREE.Vector3()).y;
          assert.ok(rise>=.12&&rise<=.28,'free binding height '+rise);
          const centre=at('Hips').lerp(at('Spine2'),.31);
          const patch=rig.stanceGroup.worldToLocal(rider.press.patch.clone());
          assert.ok(Math.abs(centre.z-patch.z)<.12,'balanced over the press '+[style,variant,centre.z,patch.z]);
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
    const cases=[[.1,2],[.8,2],[1.12,3]];
    if(variant===1)cases.push([.1,1]);
    for(const [hold,turns] of cases) {
      const ref=simulate(style,variant,60,hold,turns);
      for(const hz of [30,120]){
        const sample=simulate(style,variant,hz,hold,turns);
        ref.forEach((v,i)=>assert.ok(Math.abs(v-sample[i])<=Math.abs(v)*.02,style+' '+variant+' at '+hz+' Hz'));
      }
    }
    simulate(style,variant,60,.6,2);
  }

  for(const style of ['ski','snowboard'])for(const hz of [30,60,120]){
    for(const action of ['720','1080','transfer','reverse']){
      const duration=action==='720'?1.6:2.7;
      const p=new SkiPhysics(ground,park,new CollisionWorld());
      p.style=style;
      p.vel.z=-26/3.6;
      rider.stanceInitialized=false;
      rider.setStyle(style);
      let last=0,travel=0,previous=0,reversed=false,tail=false;
      for(let i=0;i<5*hz;i++){
        const time=i/hz,held=time<duration;
        const reverse=action==='reverse'&&time>=.8;
        const keys={trick:held,left:held&&!reverse,right:held&&reverse,brake:action==='transfer'&&time>.8&&time<2};
        const tel=p.step(1/hz,keys);
        rider.container.position.copy(p.render.pos);
        rider.update(p.render.pose(p,ground,keys,tel,1/hz,time,0));
        checkBoots(rider,rider.exposureRig,style==='ski');
        const delta=p.butterSpinYaw-last;
        const rate=delta*hz;
        travel+=Math.abs(delta);
        assert.ok(Math.abs(rate-previous)*hz<51 && Math.abs(rate)<THREE.MathUtils.degToRad(480));
        if(time>.5 && held){
          if(action==='reverse')assert.ok(p.buttering>.98,'maintain press across reversal');
          else assert.ok(rate>6.9 && rate<7.85,'no half-turn pause');
        }
        reversed ||= rate<-6;
        tail ||= p.butterVariant===1 && p.buttering>.99;
        last=p.butterSpinYaw;
        previous=rate;
        if(!p.butter.active)break;
      }
      assert.equal(reversed,action==='reverse');
      assert.equal(tail,action==='transfer');
      assert.equal(p.butterChainCount,1);
      const turns=Math.round(travel/Math.PI);
      assert.ok(Math.abs(turns*Math.PI-travel)<.01);
      if(action!=='reverse')assert.equal(turns,action==='720'?4:6);
      assert.ok(p.butter.title().endsWith(180*turns+'°'));
      assert.equal(p.getTotalScore(),Math.round(680*(.3+.35*turns)));
      assert.equal(p.ridingSwitch,Boolean(turns%2));
    }
  }
  checkLinks(()=>new SkiPhysics(ground,park,new CollisionWorld()),ground,rider,checkBoots);
  await verifyCarve(load,rider,checkBoots);
  await verifyPosture(load,rider);
  rider.dispose();
  console.log("Deck flex, bindings and flatland tricks passed at 30, 60 and 120 Hz");
}
