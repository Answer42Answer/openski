import assert from 'node:assert/strict';
import * as T from 'three';

// Reproduce an edge change on flat snow. Holding the track speed constant
// isolates the work of the legs from the grade and the camera.
export async function ridePoses(load,rider,capture,includeTail=false) {
  const {SkiPhysics}=await load('SkiPhysics'),{CollisionWorld}=await load('CollisionWorld');
  const ground={meta:{worldSize:2000,baseElev:1000},getHeight:()=>0,getNormal:(x,z,v)=>v.set(0,1,0),samplePisteMask:()=>1};
  const park={queryHalfpipeWall:()=>null,queryLipLaunch:()=>({onLip:false})};
  const poses=includeTail?['left','right','butter','tail-butter']:['left','right','butter'];
  for(const style of ['snowboard','ski'])for(const pose of poses){
    const edge=pose==='left'?-1:pose==='right'?1:0;
    const tail=pose==='tail-butter';
    const p=new SkiPhysics(ground,park,new CollisionWorld());
    p.style=style;
    rider.setStyle(style);
    rider.stanceInitialized=false;
    const name=style+'-'+(style==='snowboard'&&edge?(edge<0?'heel':'toe'):pose);
    const frames=edge?[31,57,76]:tail?[27,49,80]:[32,74,104];
    for(let i=-90;i<=frames[2];i++){
      const keys=edge?{analogSteer:i<0?edge:i<60?-edge:edge}:{trick:i>=0&&i<8,brake:tail&&i>=0&&i<8};
      const v=edge?15:7.22,h=p.headingRad+p.carve.slip;
      p.vel.set(-v*Math.sin(h),0,-v*Math.cos(h));
      const tel=p.step(1/60,keys);
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,ground,keys,tel,1/60,i/60,0));
      if(i>=0)capture(name,i,frames.indexOf(i));
    }
  }
}

export async function verifyPosture(load,rider) {
  let rise,entry,exitWidth=0;
  await ridePoses(load,rider,(name,i,column)=>{
    const rig=rider.exposureRig;
    const at=(n,parent=rider.container)=>parent.worldToLocal(rig.bones[n].getWorldPosition(new T.Vector3()));
    const deck=n=>at(n,rig.stanceGroup);
    if(name.endsWith('butter')){
      if(name==='snowboard-butter' && i>=71){
        exitWidth=Math.max(exitWidth,Math.abs(deck('LeftLeg').z-deck('RightLeg').z));
        assert.ok(exitWidth<.49,'knee spread on release');
        if(column===2)assert.ok(deck('Hips').y>.87,'settle after 360');
      }
      return;
    }
    if(i===27)rise=at('Hips').y;
    if(column===0)entry=deck('LeftHand');
    if(column!==1)return;
    const hip=at('Hips');
    const shoulders=at('RightArm').lerp(at('LeftArm'),.5).sub(hip);
    const angle=T.MathUtils.radToDeg(Math.atan2(shoulders.x,shoulders.y));
    const extension=rise-hip.y;
    assert.ok(extension>.17 && entry.distanceTo(deck('LeftHand'))>.075,name+' transfer');
    const head=new T.Matrix4().copy(rider.container.matrixWorld).invert().multiply(rig.bones.Head.matrixWorld);
    const gaze=new T.Vector3(0,0,1).transformDirection(head);
    assert.ok(gaze.y<.04 && gaze.y>-.29 && gaze.z<-.45,name+' looking down the track');
    if(name.startsWith('ski')){
      assert.ok(Math.abs(angle)<19 && Math.abs(at('RightArm').y-at('LeftArm').y)<.055,'hip angulation');
      for(const side of ['Left','Right'])assert.ok(deck('Hips').z-deck(side+'Hand').z>.22,'both hands forward');
    }else if(name.endsWith('heel')){
      assert.ok(deck('Hips').x>-.135 && deck('Hips').y>.90,'stand over heel edge');
      assert.ok(deck('RightHand').z>.5 && deck('RightHand').x-deck('Hips').x>.18,'trailing hand clear of hip');
      assert.ok(deck('LeftHand').z<-.60 && deck('LeftHand').y-deck('RightHand').y>.19,'reach down the board');
    }else{
      assert.ok(deck('Hips').x>.13 && deck('LeftLeg').x>deck('Hips').x+.05 && angle<27,'toe cuff drive');
    }
    console.log(name,'torso deg / pelvis rise cm',Math.round(angle),Math.round(100*extension));
  });
  console.log('Butter exit max knee spacing cm',Math.round(100*exitWidth));
  // Compact and desktop use the same deposition mask. Only desktop
  // needs per-pixel granularity and its distance fade.
  const {fitGearFrost}=await load('GearFrost');
  const boot=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({name:'BootShell'}));
  fitGearFrost(boot,rider.deckSnow.frost,true);
  const mobile={...T.ShaderLib.standard,uniforms:{}};
  boot.material.onBeforeCompile(mobile,{});
  assert.ok(mobile.fragmentShader.includes('uGearFrost*vCrust.w')&&!mobile.fragmentShader.includes('iceCell'));
  boot.material.dispose();
  boot.geometry.dispose();
  const {DeckSnow}=await load('Sidecut');
  const amounts=[];
  for(const hz of [30,60,120]){
    const snow=new DeckSnow();
    for(let i=0;i<hz;i++)snow.step(1/hz,true,15,.3,0,0,0,1);
    const powder=snow.frost.value;
    for(let i=0;i<hz;i++)snow.step(1/hz,true,15,0,0,0,0);
    const groomer=snow.frost.value;
    for(let i=0;i<hz/2;i++)snow.step(1/hz,false,5,0,0,0,0,0,1);
    assert.ok(powder>.5 && groomer<powder && snow.frost.value>powder);
    amounts.push(snow.frost.value);
  }
  assert.ok(Math.max(...amounts)-Math.min(...amounts)<1e-8);
  const targets=['BootShell','BootLacing','BindingDark','BindingMetal','BoardRed','Mat_SnowPants','SkiCarbon','BoardCarbon','Mat_BootsGloves'];
  const covered=new Set();
  rider.trickGroup.traverse(m=>{
    if(!targets.includes(m.material?.name))return;
    const s={...T.ShaderLib.standard,uniforms:{}};
    m.material.onBeforeCompile(s,{});
    if(!s.uniforms.uGearFrost)return;
    assert.equal(s.uniforms.uGearFrost,rider.deckSnow.frost);
    assert.ok(m.material.userData.__tlPatched && s.fragmentShader.includes('uniform float uGearFrost;'));
    assert.ok(s.vertexShader.includes('vCrust =')||s.vertexShader.includes('vDeck='));
    covered.add(m.material.name);
  });
  for(const n of targets)
    assert.ok(covered.has(n),'frost material '+n);
}
