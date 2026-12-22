import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const {degToRad,radToDeg} = THREE.MathUtils;

export async function verifyCarve(load,rider,checkBoots) {
  const {SkiPhysics} = await load('SkiPhysics');
  const {CollisionWorld} = await load('CollisionWorld');
  const {TerrainParkSystem} = await load('TerrainParkSystem');
  const {ChaseCamera} = await load('ChaseCamera');

  function field(degrees=0,style='ski') {
    const angle=degToRad(degrees);
    const g={
      meta:{baseElev:1500,worldSize:10000},
      getNormal:(x,z,out)=>out.set(0,Math.cos(angle),-Math.sin(angle)),
      getHeight:(x,z)=>z*Math.tan(angle),
      samplePisteMask:()=>1
    };
    const p=new SkiPhysics(g,new TerrainParkSystem(g),new CollisionWorld());
    p.style=style;
    p.vel.z=-6;
    return p;
  }

  // Use the same input sample at common 30 Hz boundaries and measure the
  // actual rendered camera, including the intermediate 120 Hz states.
  function run(style,hz,motion) {
    const p=field(18,style);
    const scene={physics:p,terrain:p.terrain,collisions:p.collisions,
      crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    const chase=new ChaseCamera(), camera=new THREE.PerspectiveCamera(55,1.78,.03,1000);
    let peak=0,wide=0,unweighted=false;
    for(let i=0;i<20*hz;i++) {
      const time=Math.floor(i*30/hz)/30;
      const keys={tuck:time<5,analogSteer:time<5?0:.8*Math.cos(time*2.5),brake:time>=12&&time<12.4};
      p.step(1/hz,keys);
      chase.update(scene,camera,'third',1/hz,time,0,0,0,motion);
      camera.updateMatrixWorld();
      const feet=p.render.pos.clone().project(camera);
      const head=p.render.pos.clone().add(new THREE.Vector3(0,1.7,0)).project(camera);
      assert.ok(Math.max(Math.abs(head.y),Math.abs(feet.y),Math.abs(feet.x))<.94);
      peak=Math.max(peak,Math.abs(radToDeg(chase.roll)));
      wide=Math.max(wide,camera.fov);
      unweighted ||= p.carve.load<.65;
    }
    assert.ok(unweighted);
    if(motion)assert.ok(peak>=3 && peak<=6 && wide>60);
    else assert.ok(peak===0 && wide===55);
    return p.pos.clone();
  }

  for(const style of ['ski','snowboard']){
    const ref=run(style,120,.7);
    for(const hz of [30,60])assert.ok(run(style,hz,.7).distanceTo(ref)<.0001);
    assert.ok(run(style,60,0).distanceTo(ref)<.0001);
    for(const tuck of [true,false]){
      const p=field(18,style);
      let sum=0;
      for(let i=0;i<1200;i++){
        const t=p.step(1/30,{tuck,analogSteer:tuck?0:.6*Math.cos(i/30*Math.PI/1.2)});
        if(i>=900)sum+=t.speedKmh;
      }
      const kmh=sum/300;
      assert.ok(tuck ? kmh>=85&&kmh<=105 : kmh>=35&&kmh<=60,style+' speed '+kmh);
    }
  }

  // Constant-speed dynamometer. Measure radius from travelled chord and
  // yaw change. At high speed the board exceeds available grip.
  for(const style of ['ski','snowboard']){
    const ski=style==='ski';
    rider.setStyle(style);
    rider.stanceInitialized=false;
    for(const kmh of [30,45,60]) for(const side of [1,-1]){
      const p=field(0,style);
      const keys={analogSteer:-side*.55};
      const dt=1/60, speed=kmh/3.6;
      let before,yaw;
      for(let i=0;i<90;i++){
        const track=p.headingRad+p.carve.slip;
        p.vel.set(-Math.sin(track)*speed,0,-Math.cos(track)*speed);
        if(i===89){before=p.pos.clone();yaw=track;}
        const t=p.step(dt,keys);
        rider.container.position.copy(p.render.pos);
        rider.update(p.render.pose(p,p.terrain,keys,t,dt,i*dt,0));
        checkBoots(rider,rider.exposureRig,ski);
        assert.equal(t.edgeAngleDeg,Math.round(radToDeg(Math.abs(p.carve.edgeRad))));
      }
      const c=p.carve;
      const radius=p.pos.distanceTo(before)/(2*Math.abs(Math.sin((p.headingRad+c.slip-yaw)*.5)));
      if(ski || kmh===30){
        assert.ok(c.locked && !c.skidding,style+' locked at '+kmh);
        assert.ok(Math.abs(radius/((ski?15.5:8.5)*Math.cos(c.edgeRad))-1)<.12);
        assert.ok(Math.abs(c.edgeRad-c.inclination)<degToRad(ski?25.1:15.1));
      }else assert.ok(c.skidding && Math.abs(c.slip)>.05);
      const expected=side*Math.atan(speed*speed/(9.81*radius));
      const rig=rider.exposureRig;
      const at=name=>rider.container.worldToLocal(rig.bones[name].getWorldPosition(new THREE.Vector3()));
      const com=at('Hips').lerp(at('Spine2'),.31);
      assert.ok(Math.abs(Math.atan2(com.x,com.y)-expected)<degToRad(6),style+' balance '+kmh);
      if(ski){
        const leg=s=>at(s+'UpLeg').distanceTo(at(s+'Foot'));
        assert.ok(side*(leg('Left')-leg('Right'))>.08);
        assert.ok(Math.abs(at('LeftArm').y-at('RightArm').y)<.055);
      }
    }
  }

  // Gravity acting across the track changes the force direction.
  const slope=field(18);
  const v=30/3.6, grade=degToRad(18);
  for(let i=0;i<75;i++){
    const yaw=slope.headingRad;
    slope.vel.set(-Math.sin(yaw)*v,0,-Math.cos(yaw)*v);
    slope.step(1/120,{analogSteer:-.6});
    if(i===74){
      const turn=(yaw-slope.headingRad)*120;
      const balance=v*turn/(9.81*Math.cos(grade))-Math.tan(grade)*Math.sin(yaw);
      assert.ok(slope.carve.locked && Math.abs(balance-Math.tan(slope.carve.inclination))<.005);
    }
  }

  const grip=[];
  for(const surface of ['groomed','scraped','powder','ice']){
    const p=field();
    p.carve.surfaceOverride=surface;
    for(let i=0;i<120;i++){
      p.vel.set(0,0,-16);
      p.step(1/120,{analogSteer:.55});
    }
    grip.push(Math.abs(p.carve.curvature));
  }
  assert.ok(grip.every((k,i)=>!i || k<grip[i-1]));
  const stop=field();
  stop.vel.z=-15;
  for(let i=0;i<45;i++)stop.step(1/60,{brake:true});
  assert.ok(Math.abs(stop.carve.slip)>1 && stop.vel.length()<10);
  assert.ok(Math.abs(stop.vel.x)<.01,'stop slides along original track');

  const tap=field();
  tap.vel.z=-10;
  for(let i=0;i<40;i++)tap.step(1/60,{left:i<6});
  assert.ok(tap.headingRad>.03 && tap.headingRad<.25);
  const interp=field();
  interp.step(1/120,{});
  interp.step(1/240,{});
  assert.ok(Math.abs(interp.render.pos.z-interp.pos.z*.5)<1e-6);

  function land(speed){
    const p=field();
    p.pos.y=.01;
    p.airborne=true;
    p.vel.y=-speed;
    p.step(1/120,{});
    assert.ok(!p.airborne);
    return p.landingImpact;
  }
  assert.ok(land(6)>land(2)+.4);
  const crash=field();
  crash.vel.z=-24;
  crash.collisions.addCircle(0,-3,.5,'tree');
  let slide=0,roll=0;
  for(let i=0;i<360;i++){
    const z=crash.pos.z;
    crash.step(1/120,{});
    if(crash.wipedOut)slide+=Math.abs(crash.pos.z-z);
    roll=Math.max(roll,Math.abs(crash.fall.roll));
  }
  assert.ok(slide>1 && roll>1 && !crash.wipedOut && crash.vel.length()<1);
  const rail=field();
  rail.park.rails.push({name:'Test',ax:0,az:-1,ay:1,bx:0,bz:-8,by:1,width:.4,dirX:0,dirZ:-1});
  rail.airborne=true;
  rail.pos.y=1.5;
  rail.vel.z=-12;
  let grinding=false;
  for(let i=0;i<240;i++){
    rail.step(1/120,{});
    grinding ||= rail.grinding;
  }
  assert.ok(grinding && !rail.grinding && !rail.airborne && rail.getTotalScore()>0);

  const {TerrainField}=await load('TerrainField');
  const {SkiJumpSystem}=await load('SkiJumpSystem');
  // Use the local Jiangjunshan DEM and the real feature evaluators. This
  // omits the renderer's grading and mesh resampling.
  const file=name=>readFileSync('public/data/resorts/jiangjunshan/'+name);
  const {trails}=JSON.parse(file('resort_data.json'));
  const g=Object.create(TerrainField.prototype);
  g.samplePisteMask=()=>1;
  const m=g.meta=JSON.parse(file('terrain_meta.json'));
  g.heights=Float32Array.from(new Uint16Array(Uint8Array.from(file('heightmap.bin')).buffer),
    n=>m.minElev-m.baseElev+n*(m.maxElev-m.minElev)/65535);
  const park=new TerrainParkSystem(g), jump=new SkiJumpSystem(g);
  jump.build(trails);
  const p=new SkiPhysics(g,park,new CollisionWorld());
  p.style='ski';
  p.setSkiJumpSystem(jump);
  const hills=trails.filter(t=>t.pisteType==='ski_jump');
  assert.equal(hills.length,4);
  for(const tr of hills)for(const push of [true,false]){
    p.spawnOnTrail(tr);
    const h=jump.getHillForTrail(tr.id);
    let d=0;
    for(let i=0;i<1600 && !d;i++){
      p.step(1/120,{tuck:push,jump:push});
      d=p.consumeLastJumpDistance();
    }
    assert.ok(d>=Math.round(.65*h.kPoint) && d<=h.hillSize+1,h.name+' landing '+d);
  }
  const trail=trails.find(t=>t.name==='银光大道');
  p.spawnOnTrail(trail);
  p.autoCruise=true;
  for(let i=0;i<600;i++)p.step(1/30,{});
  assert.ok(p.cruiseIndex>12 && p.autoCruise && !p.wipedOut);
  g.heightOverride=(x,z,h)=>park.getWorldHeight(x,z,h);
  for(const tr of trails.filter(t=>t.name.includes('PARK')||t.name.includes('公园'))){
    const curve=new THREE.CatmullRomCurve3(tr.points.map(v=>new THREE.Vector3(...v)));
    for(const u of [.2,.54]){
      const pt=curve.getPointAt(u), tan=curve.getTangentAt(u);
      tan.y=0;
      tan.normalize();
      const k={cx:pt.x,cz:pt.z,fx:tan.x,fz:tan.z,rx:-tan.z,rz:tan.x,peakHeight:u===.2?3.5:3.9,
        approachLen:15.5,tableLen:9,landingLen:16,width:11,skirtW:5.5,lipAngleRad:.42,kind:'park_kicker'};
      park.kickers=[k];
      for(const speed of [14,17,20]){
        p.spawnAtWorldPoint(pt.x-17*k.fx,pt.z-17*k.fz);
        p.headingRad=Math.atan2(-k.fx,-k.fz);
        p.vel.copy(tan).multiplyScalar(speed);
        let air=false;
        for(let i=0;i<600;i++){
          p.step(1/120,{tuck:speed>=20});
          if(air&&!p.airborne)break;
          air ||= p.airborne;
        }
        const run=(p.pos.x-k.cx)*k.fx+(p.pos.z-k.cz)*k.fz;
        assert.ok(air && !p.airborne && run>=k.tableLen && run<k.tableLen+k.landingLen,tr.name+' landing '+run);
      }
    }
  }
  // The same analytic cross-section used by TerrainParkSystem. Enter
  // the right transition, clear the coping and come down on the wall.
  park.kickers=[];
  g.getBaseHeight=(x,z)=>.16*z;
  park.halfpipes=[{name:'pipe',isNatural:false,totalLen:200,flatHalfW:3.4,wallRadius:6.4,
    wallHeight:5.6,deckW:3.8,outerBermW:20,minX:-50,maxX:50,minZ:-230,maxZ:40,
    spine:[{x:0,y:0,z:0,s:0,fx:0,fz:-1},{x:0,y:-32,z:-200,s:200,fx:0,fz:-1}]}];
  p.spawnAtWorldPoint(0,-45);
  p.vel.set(15,0,-9);
  p.headingRad=Math.atan2(-15,9);
  let launched=false;
  for(let i=0;i<480;i++){
    p.step(1/120,{tuck:true});
    if(launched&&!p.airborne)break;
    launched ||= p.halfpipeAir;
  }
  assert.ok(launched && !p.airborne && p.pos.x>3.4 && p.pos.x<9.8 && p.vel.x<0);
  console.log('Carve radius, balance, skids, 20 s replay, camera, recovery, rails, cruise, pipe and landings passed');
}
