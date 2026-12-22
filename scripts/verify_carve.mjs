import {verifyLips} from './verify_lips.mjs';
import {verifyFloat} from './verify_float.mjs';
import assert from 'node:assert/strict';
import {verifyNet} from './verify_net.mjs';
import {verifyFeel,verifyDescent} from './verify_feel.mjs';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const {degToRad,radToDeg} = THREE.MathUtils;

// TerrainField's separable DEM filter and desktop grid. Exercise the real
// grader and piste flow mask offline, without image layers or scene props.
export function gradeRun(TerrainField,raw,trails) {
  const g=Object.create(TerrainField.prototype);
  g.meta=raw.meta;
  const {gridSize:n,worldSize}=g.meta;
  g.heights=raw.heights.slice();
  for(const stride of [1,n]){
    const src=g.heights.slice();
    for(let i=0;i<src.length;i++){
      const j=Math.floor(i/stride)%n;
      g.heights[i]=(src[j?i-stride:i]+6*src[i]+src[j<n-1?i+stride:i])/8;
    }
  }
  g.meshSegs=640;
  g.mesh=new THREE.Mesh(new THREE.PlaneGeometry(worldSize,worldSize,g.meshSegs,g.meshSegs).rotateX(-Math.PI/2));
  const xyz=g.mesh.geometry.attributes.position;
  g.meshVertexHeights=Float32Array.from({length:xyz.count},(_,i)=>{
    const y=g.getRawDemHeight(xyz.getX(i),xyz.getZ(i));
    xyz.setY(i,y);
    return y;
  });
  g.flowBoundsCpu=new THREE.Vector4();
  g.shaderUniforms={uTrailFlowMap:{value:new THREE.DataTexture()},uFlowBounds:{value:new THREE.Vector4()}};
  g.sampleWinterCover=()=>0;
  g.sampleSplat=()=>[0,0,0,0];
  g.gradeTrails(trails);
  return g;
}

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

  verifyNet(field,ChaseCamera);

  for(const hz of [30,60,120]){
    const p=field(0,'snowboard');
    p.terrain.getHeight=(_x,z)=>-.12*THREE.MathUtils.smoothstep(-z,4,5);
    p.vel.z=-14;
    let lift=0,impact=0;
    for(let j=0;j<hz;j++){
      const t=p.step(1/hz,{});
      if(p.airborne)assert.ok(p.coastingAir && !t.liveTrickPoints);
      lift=Math.max(lift,p.airHeight);
      impact=Math.max(impact,p.landingImpact);
    }
    assert.ok(lift>.05 && lift<=.12 && !p.airborne && impact<.08);
    assert.equal(p.getTotalScore(),0);
  }

  // Hold the rider's framing as the lens eases open. Sample the whole
  // transition as well as the final values at rest, 60 and 90 km/h.
  {
    const p=field(),scene={physics:p,terrain:p.terrain,collisions:p.collisions,
      crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    const camera=new THREE.PerspectiveCamera(55,1.78,.25,36000),chase=new ChaseCamera();
    let scale=0,last=54;
    const fov=[];
    for(const kmh of [0,60,90]){
      p.vel.z=-kmh/3.6;
      for(let i=0;i<180;i++){
        p.pos.z+=p.vel.z/60;
        p.render.sample(p);
        chase.update(scene,camera,'third',1/60,i/60,0,0,0,.35);
        assert.ok(Math.abs(camera.fov-last)<.25 && chase.roll===0);
        last=camera.fov;
        const d=camera.position.distanceTo(p.pos);
        assert.ok(d>=5 && d<=6.1);
      }
      camera.updateMatrixWorld();
      fov.push(camera.fov.toFixed(1));
      const extent=p.pos.clone().add(new THREE.Vector3(0,1.65,0)).project(camera).y-p.pos.clone().project(camera).y;
      scale ||= extent;
      assert.ok(Math.abs(extent/scale-1)<.15,'rider scale '+extent/scale);
      if(kmh===90)console.log('Chase FOV at 0/60/90 km/h',fov,'relative rider size',(extent/scale).toFixed(3));
    }
    assert.deepEqual(fov,['54.0','62.9','66.0']);
  }

  // Project the running surface, geometric horizon and geared silhouette
  // (helmet crown to the nearest tail) through the actual chase lens.
  for(const style of ['ski','snowboard'])for(const grade of [9,12])for(const speed of [30,60,90]){
    const p=field(grade,style),chase=new ChaseCamera();
    const scene={physics:p,terrain:p.terrain,collisions:p.collisions,
      crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    const camera=new THREE.PerspectiveCamera(55,1.78,.25,36000);
    rider.setStyle(style);
    rider.stanceInitialized=false;
    for(let i=0;i<30;i++){
      p.vel.z=-speed/3.6;
      const t=p.step(1/60,{});
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,p.terrain,{},t,1/60,i/60,0));
      chase.update(scene,camera,'third',1/60,i/60,0,0,0,.35);
    }
    camera.updateMatrixWorld();
    const point=v=>.5-.5*v.project(camera).y;
    const eye=camera.position;
    const gap=eye.y-p.terrain.getHeight(eye.x,eye.z);
    const horizon=point(eye.clone().add(camera.getWorldDirection(new THREE.Vector3()).setY(0)));
    const feet=point(p.render.pos.clone());
    const crown=point(rider.exposureRig.bones.Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.23,0)));
    const size=Math.max(...rider.sampleDeck().map(q=>point(new THREE.Vector3().copy(q))))-crown;
    assert.ok(gap>=1.2 && gap<=1.7 && horizon>=.35 && horizon<=.42 && feet>=.78 && feet<=.84
      && size>=.30 && size<=.36,'chase framing '+[style,grade,speed,gap,horizon,feet,size]);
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
    assert.equal(peak,0,'level horizon through a turn');
    if(motion)assert.ok(wide>65 && wide<=66);
    else assert.equal(wide,54);
    return p.pos.clone();
  }

  for(const style of ['ski','snowboard']){
    const ref=run(style,120,.35);
    for(const hz of [30,60])assert.ok(run(style,hz,.35).distanceTo(ref)<.0001);
    assert.ok(run(style,60,0).distanceTo(ref)<.0001);
    assert.ok(run(style,60,1).distanceTo(ref)<.0001);
    for(const tuck of [true,false]){
      const p=field(18,style);
      let sum=0;
      for(let i=0;i<1200;i++){
        const t=p.step(1/30,{tuck,analogSteer:tuck?0:.6*Math.cos(i/30*Math.PI/1.2)});
        if(i>=900)sum+=t.speedKmh;
      }
      const kmh=sum/300;
      assert.ok(tuck ? kmh>=95&&kmh<=110 : kmh>=55&&kmh<=75,style+' speed '+kmh);
    }
  }

  // Check steady linked turns and straight-line glide independently.
  function slalom(p,tuck,hz,seconds){
    let peak=0,sum=0,t;
    for(let i=0;i<seconds*hz;i++){
      t=p.step(1/hz,{tuck,analogSteer:tuck?0:.8*Math.sin(1.6*i/hz)});
      const speed=Math.hypot(p.vel.x,p.vel.z)*3.6;
      if(i>=(seconds-5)*hz)sum+=speed;
      peak=Math.max(peak,speed);
    }
    return {peak,mean:sum/(5*hz),distance:t.distanceM};
  }

  for(const style of ['ski','snowboard']){
    for(const grade of [8,9,10]){
      const idle=field(grade,style);
      for(let i=0;i<25*60;i++) idle.step(1/60,{});
      const relaxed=3.6*Math.hypot(idle.vel.x,idle.vel.z);
      assert.ok(relaxed>=60 && relaxed<=80,style+' relaxed '+grade+'° '+relaxed);
      const turns=slalom(field(grade,style),false,60,40);
      const tuck=slalom(field(grade,style),true,60,25);
      assert.ok(turns.mean>=55 && turns.mean<=75,style+' linked '+grade+'° '+turns.mean);
      assert.ok(tuck.mean>=95 && tuck.peak<=110,style+' tuck '+grade+'° '+tuck.mean);
    }
    for(const grade of [0,9]){
      const coast=field(grade,style), arc=field(grade,style);
      coast.vel.z=arc.vel.z=-60/3.6;
      for(let i=0;i<78;i++){
        coast.step(1/60,{});
        arc.step(1/60,{analogSteer:.6});
      }
      const speed=Math.hypot(arc.vel.x,arc.vel.z)*3.6;
      assert.ok(speed>=(grade?55:50) && speed>3.6*Math.hypot(coast.vel.x,coast.vel.z)-2,
        style+' turn after 1.3 s '+speed);
    }
    for(const kmh of [30,45,60]){
      const p=field(0,style), v=kmh/3.6;
      let peak=0;
      for(let i=0;i<120;i++){
        const before=p.headingRad+p.carve.slip;
        p.vel.set(-v*Math.sin(before),0,-v*Math.cos(before));
        p.step(1/120,{analogSteer:1});
        peak=Math.max(peak,v*120*Math.abs(p.headingRad+p.carve.slip-before)/9.81);
      }
      assert.ok(peak>=.6&&peak<=1.101,style+' '+kmh+' lateral g '+peak);
      assert.ok(Math.abs(p.carve.edgeRad)<degToRad(55) && p.carve.skidding);
    }
  }

  // Constant-speed dynamometer. Measure radius from travelled chord and
  // yaw change. Test a fully engaged cut and a brushed medium arc separately.
  for(const style of ['ski','snowboard']){
    const ski=style==='ski';
    rider.setStyle(style);
    rider.stanceInitialized=false;
    for(const kmh of [18,30,45,60]) for(const side of [1,-1]){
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
      if(kmh===18 || (ski&&kmh===30))assert.ok(c.locked && !c.skidding,style+' locked at '+kmh);
      if(c.locked)assert.ok(Math.abs(radius/((ski?15.5:8.5)*Math.cos(c.edgeRad))-1)<.12);
      assert.ok(Math.abs(c.edgeRad-c.inclination)<degToRad(ski?25.1:15.1));
      if(!ski&&kmh>=45)assert.ok(c.skidding && Math.abs(c.slip)>.05);
      if(kmh>=30){
        const [lo,hi]={30:[8,14],45:[14,22],60:[20,35]}[kmh];
        assert.ok(radius>=lo && radius<=hi,style+' '+kmh+' radius '+radius);
      }
      const expected=side*Math.atan(speed*speed/(9.81*radius));
      const rig=rider.exposureRig;
      const at=name=>rider.container.worldToLocal(rig.bones[name].getWorldPosition(new THREE.Vector3()));
      const com=at('Hips').lerp(at('Spine2'),.31);
      assert.ok(Math.abs(Math.atan2(com.x,com.y)-expected)<degToRad(6),style+' balance '+kmh);
      if(ski){
        const leg=s=>at(s+'UpLeg').distanceTo(at(s+'Foot'));
        assert.ok(side*(leg('Left')-leg('Right'))>(kmh===18 ? .035 : .08));
        assert.ok(Math.abs(at('LeftArm').y-at('RightArm').y)<.055);
      }
    }
  }

  // Verify the actual glTF joints through the whole transition. Measurements
  // in the banked equipment frame remove camera and terrain inclination.
  for(const style of ['ski','snowboard']){
    const ski=style==='ski', p=field(9,style);
    rider.setStyle(style);
    rider.stanceInitialized=false;
    const rig=rider.exposureRig;
    const at=name=>rig.stanceGroup.worldToLocal(rig.bones[name].getWorldPosition(new THREE.Vector3()));
    let toe=0,heel=0;
    const plants=new Set();
    for(let i=-60;i<480;i++){
      const keys={analogSteer:i<0?0:.8*Math.sin(1.6*i/60)};
      const t=p.step(1/60,keys);
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,p.terrain,keys,t,1/60,i/60,0));
      checkBoots(rider,rig,ski);
      if(i===-1){
        assert.ok(at('Hips').y<.92,'low neutral stance');
        if(ski)assert.ok(at('Hips').z-at('Head').z>.12,'forward posture');
        for(const side of ['Left','Right']){
          const reach=at(side+'Hand').sub(at(side+'Arm'));
          assert.ok(reach.y<-.26 && (ski ? -reach.z>.15 : reach.x>.08),'relaxed forward grip');
        }
      }
      if(ski){
        const width=rig.skiR.position.clone().sub(rig.skiL.position);
        // Let the feet draw in 12 mm each as the skis come flat.
        const target=.276+.024*THREE.MathUtils.smoothstep(Math.abs(rider.balance.bank),.06,.52);
        assert.ok(Math.abs(Math.hypot(width.x,width.y)-target)<.003,'parallel track width');
        assert.ok(Math.abs(width.z)<.107,'inside ski lead');
        const axis=s=>new THREE.Vector3(0,0,-1).transformDirection(s.matrixWorld);
        assert.ok(axis(rig.skiL).angleTo(axis(rig.skiR))<degToRad(3),'parallel tips');
        for(const pole of [rig.poleL,rig.poleR]){
          const tip=pole.localToWorld(new THREE.Vector3(0,-1.18,0));
          assert.ok(tip.y>=p.terrain.getHeight(tip.x,tip.z),'pole below slope');
        }
        const plant=rider.polePlant;
        if(plant.remaining>.22 && plant.remaining<.286){
          const pole=plant.side>0?rig.poleR:rig.poleL;
          const tip=pole.localToWorld(new THREE.Vector3(0,-1.18,0));
          assert.ok(Math.abs(tip.y-p.terrain.getHeight(tip.x,tip.z))<.012,'pole touch');
          plants.add(plant.side);
        }
        const l=at('LeftLeg'), r=at('RightLeg');
        assert.ok(Math.abs(l.x-rig.skiL.position.x)<.04 && Math.abs(r.x-rig.skiR.position.x)<.04,'knees over boots at '+i);
        const left=l.sub(at('LeftFoot')), right=r.sub(at('RightFoot'));
        assert.ok(left.z<-.16 && right.z<-.16 && left.angleTo(right)<degToRad(2),'parallel shins');
      }else if(Math.abs(p.carve.edgeRad)>.48){
        const drive=at('LeftLeg').x+at('RightLeg').x;
        const arms=at('LeftHand').distanceTo(at('RightHand'));
        assert.ok(arms>.65,'balance reach');
        if(p.carve.edgeRad>0)toe=Math.max(toe,drive);
        else heel=Math.max(heel,drive);
      }
    }
    if(ski)assert.equal(plants.size,2,'plant on both sides');
    else assert.ok(toe>heel+.09,'knees drive into toe edge');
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
  const graded=gradeRun(TerrainField,g,trails);
  const gold=trails.find(t=>t.name==='金光大道');
  const start=.12;
  function spawn(style){
    const ride=new SkiPhysics(graded,new TerrainParkSystem(graded),new CollisionWorld());
    ride.style=style;
    ride.spawnOnTrail(gold,start);
    return ride;
  }
  await verifyLips(load,gradeRun(TerrainField,g,trails),gold,rider,ChaseCamera,checkBoots);
  await verifyFloat(load,spawn,gold,rider,ChaseCamera);
  // Follow the rotating loaded end on the graded DEM, including the point
  // where both tails pass across the slope. Only a pop may leave the snow.
  for(const hz of [30,60,120]){
    const p=spawn('ski');
    rider.setStyle('ski');
    rider.stanceInitialized=false;
    let frames=0,gap=0,clearance=Infinity;
    for(let i=-hz;i<2*hz;i++){
      const keys={trick:i>=0&&i<.1*hz};
      const t=p.step(1/hz,keys);
      rider.container.position.copy(p.render.pos);
      rider.update(p.render.pose(p,graded,keys,t,1/hz,i/hz,0));
      if(!p.buttering)continue;
      assert.equal(p.butterVariant,0);
      frames++;
      gap=Math.max(gap,rider.skiBase.clearance(graded));
      for(const pole of [rider.exposureRig.poleL,rider.exposureRig.poleR]){
        const tip=pole.localToWorld(new THREE.Vector3(0,-1.18,0));
        clearance=Math.min(clearance,tip.y-graded.getHeight(tip.x,tip.z));
      }
    }
    console.log('Ski press',hz,'Hz, rail gap / pole clearance mm',Math.round(1000*gap),Math.round(1000*clearance));
    assert.ok(frames>.7*hz && gap<.005 && clearance>=0,'press on slope '+[frames,gap,clearance]);
  }
  verifyDescent(spawn,rider,ChaseCamera,checkBoots);
  verifyFeel(field,spawn,rider,ChaseCamera);
  for(const tuck of [false,true]){
    let reference;
    for(const hz of [120,60,30]){
      const ride=spawn(tuck?'ski':'snowboard');
      const {peak,distance}=slalom(ride,tuck,hz,tuck?25:20);
      assert.ok(tuck ? peak>=95&&peak<=110 : distance>=300&&distance<=390,
        '金光大道 '+hz+' Hz '+distance+' m, '+peak+' km/h');
      reference??=ride.pos.clone();
      assert.ok(ride.pos.distanceTo(reference)<.01*distance);
    }
  }
  // Also sample the stick at frame end, one frame later at each rate.
  for(const style of ['ski','snowboard']){
    let reference;
    for(const hz of [120,60,30]){
      const p=spawn(style);
      let t;
      for(let i=1;i<=20*hz;i++) t=p.step(1/hz,{analogSteer:.8*Math.sin(1.6*i/hz)});
      reference??=p.pos.clone();
      assert.ok(p.pos.distanceTo(reference)<.01*t.distanceM);
    }
  }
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
  // Repeat the original park trajectories over the graded DEM and
  // real bank masks. A broad support filter must preserve the lip.
  graded.setHeightOverride(g.heightOverride);
  for(const tr of trails.filter(t=>t.name.includes('PARK')||t.name.includes('公园'))){
    const curve=new THREE.CatmullRomCurve3(tr.points.map(v=>new THREE.Vector3(...v)));
    for(const u of [.2,.54]){
      const pt=curve.getPointAt(u), tan=curve.getTangentAt(u);
      tan.y=0;
      tan.normalize();
      const k={cx:pt.x,cz:pt.z,fx:tan.x,fz:tan.z,rx:-tan.z,rz:tan.x,peakHeight:u===.2?3.5:3.9,
        approachLen:15.5,tableLen:9,landingLen:16,width:11,skirtW:5.5,lipAngleRad:.42,kind:'park_kicker'};
      park.kickers=[k];
      graded.cover.banks.build([],[],[],undefined,park);
      const overSnow=new SkiPhysics(graded,park,new CollisionWorld());
      overSnow.style='ski';
      for(const s of [-12,-.1,0,.1,9,18]){
        const x=k.cx+s*k.fx,z=k.cz+s*k.fz;
        assert.ok(Math.abs(overSnow.surface.getHeight(x,z)-graded.getHeight(x,z))<.001);
      }
      for(const ride of [p,overSnow])for(const speed of [14,17,20,24,28,30]){
        ride.spawnAtWorldPoint(pt.x-17*k.fx,pt.z-17*k.fz);
        ride.headingRad=Math.atan2(-k.fx,-k.fz);
        ride.vel.copy(tan).multiplyScalar(speed);
        let air=false;
        for(let i=0;i<600;i++){
          ride.step(1/120,{tuck:speed>=20});
          if(air&&!ride.airborne)break;
          air ||= ride.airborne;
        }
        const run=(ride.pos.x-k.cx)*k.fx+(ride.pos.z-k.cz)*k.fz;
        assert.ok(air && !ride.airborne && run>=k.tableLen && run<k.tableLen+k.landingLen,tr.name+' landing '+run);
      }
    }
  }
  graded.mesh.geometry.dispose();
  graded.mesh.material.dispose();
  graded.shaderUniforms.uTrailFlowMap.value.dispose();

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
