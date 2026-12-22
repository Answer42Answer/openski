import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {buildPark} from './verify_lips.mjs';
import {gradeRun} from './verify_carve.mjs';

async function resort(load,id){
  const {TerrainField}=await load('TerrainField');
  const {CollisionWorld}=await load('CollisionWorld');
  const {TerrainParkSystem}=await load('TerrainParkSystem');
  const {buildSafetyNets}=await load('NetRenderer');
  const {configureLifts}=await load('LiftFleet');
  const {liftProfile}=await load('LiftProfile');
  const {spaceStations}=await load('LiftSupports');
  const {planResortFacilities}=await load('FacilityRules');
  const file=name=>readFileSync('public/data/resorts/'+id+'/'+name);
  const meta=JSON.parse(file('terrain_meta.json'));
  const data=JSON.parse(file('resort_data.json'));
  configureLifts(data.lifts,id==='jiangjunshan');
  data.lifts=spaceStations(data.lifts.map(l=>l.type==='mixed'?{...l,type:'gondola'}:l));
  const heights=Float32Array.from(new Uint16Array(Uint8Array.from(file('heightmap.bin')).buffer),
    n=>meta.minElev-meta.baseElev+n*(meta.maxElev-meta.minElev)/65535);
  const g=gradeRun(TerrainField,{meta,heights},data.trails);
  const world=new CollisionWorld(),park=new TerrainParkSystem(g);
  await buildPark(load,g,park,data.trails);
  g.setHeightOverride((x,z,h)=>park.getWorldHeight(x,z,h),(x,z,r)=>park.intersects(x,z,r));
  const towers=[];
  for(const lift of data.lifts){
    if(lift.type==='magic_carpet'||lift.pylons.length<2)continue;
    const gondola=lift.type==='gondola',scale=gondola?1:.82;
    const {pylons,ends}=liftProfile(lift,g,gondola);
    for(const [x,y,z] of pylons.slice(1,-1)){
      world.addCircle(x,z,1.55,'pylon');
      towers.push(new T.Matrix4().makeTranslation(x,y,z));
    }
    for(const {pt,yaw} of ends)world.addBox(lift.id,pt[0],pt[2],yaw,6.73*scale,10.4*scale,Infinity);
  }
  const plan=planResortFacilities({...data,resortId:id,resortName:data.resort.name,
    resortEn:data.resort.en,resortLocation:data.resort.location,liftsAlreadySpaced:true,
    existingStructures:world.structures,isNearParkFeature:park.isNearFeature.bind(park),
    edges:g.pisteEdges,facilities:JSON.parse(file('facilities.json')),
    terrain:{...meta,getHeight:g.getBaseHeight.bind(g),sampleSplat:g.sampleSplat,sampleWinterCover:g.sampleWinterCover}});
  buildSafetyNets(plan,{collisions:world,terrain:g,group:new T.Group(),staticBatches:[]});
  const {mastRadius}=await load('PaddedMast');
  for(const m of plan.floodlights)world.addCircle(m.x,m.z,mastRadius,'pylon');
  for(const m of plan.snowGuns){
    world.addCircle(m.x,m.z,.95,'cannon');
    world.addCircle(m.hydrantX,m.hydrantZ,.36,'cannon');
  }
  for(const m of plan.mapBoards)world.addBox(m.id,m.x,m.z,m.yaw,1.25,.4,m.y+2.38);
  for(const m of plan.startArch?.pillars??[])world.addCircle(m.x,m.z,.35,'pylon');
  g.cover.banks.build(world.structures,towers,plan.floodlights,undefined,park);
  return {g,world,park,plan,data};
}

function* stations(plan){
  for(const run of [...plan.nets,...plan.cNets]){
    for(const sec of run.sections){
      let next=0;
      const pts=sec.points;
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
        if(d<.001)continue;
        while(next<d){
          const sign=dz*a.hx-dx*a.hz>0?1:-1;
          const x=a.x+next*dx/d,z=a.z+next*dz/d;
          yield [x,z,sign*dz/d,-sign*dx/d,run.side??run.kind];
          if(run.kind)yield [x,z,-sign*dz/d,sign*dx/d,run.kind];
          next+=run.kind==='queue'?3:25;
        }
        next-=d;
      }
    }
  }
}

export async function verifyRecovery(load){
  const {SkiPhysics}=await load('SkiPhysics');
  const {ChaseCamera}=await load('ChaseCamera');
  const {CollisionWorld}=await load('CollisionWorld');
  const {TerrainParkSystem}=await load('TerrainParkSystem');
  obstacles(SkiPhysics,CollisionWorld,TerrainParkSystem);
  let failed=0;
  for(const id of ['jiangjunshan','koktokay','jl_songhuahu']){
    const field=await resort(load,id);
    if(id==='jiangjunshan')crashReplay(SkiPhysics,ChaseCamera,field);
    const {g,world,park,plan}=field;
    const pts=[...stations(plan)];
    console.log(id,'stations',pts.length,world.fenceSegments.length);
    const p=new SkiPhysics(g,park,world),n=new T.Vector3();
    let count=0,flat=0,bad=0,latest=0,escapes=0;
    const none={},tuck={tuck:true};
    for(const [x,z,nx,nz,label] of pts){
      const a=x-.81*nx,b=z-.81*nz;
      p.surface.getNormal(a,b,n);
      const steep=n.y<Math.cos(4*Math.PI/180);
      for(const yaw of [Math.atan2(-nx,-nz),Math.atan2(n.x,n.z),Math.atan2(-n.x,-n.z)]){
        count++;
        if(!steep)flat++;
        p.style=count%2?'snowboard':'ski';
        p.spawnAtWorldPoint(a,b);
        p.pos.set(a,p.surface.getHeight(a,b),b);
        p.headingRad=yaw;
        p.vel.setScalar(0);
        let peak=0,exited=false;
        for(let j=0;j<120;j++){
          p.step(1/30,steep?none:tuck);
          peak=Math.max(peak,Math.hypot(p.vel.x,p.vel.z)*3.6);
          if(p.recovery.stepping)exited=true;
          if(Math.hypot(p.vel.x,p.vel.z)*3.6>10 && Math.hypot(p.pos.x-a,p.pos.z-b)>2){
            latest=Math.max(latest,(j+1)/30);
            break;
          }
        }
        if(exited)escapes++;
        if(!(Math.hypot(p.vel.x,p.vel.z)*3.6>10 && Math.hypot(p.pos.x-a,p.pos.z-b)>2)){
          if(++bad<=6)console.log('stuck',label,...[a,b,yaw,nx,nz,n.y,peak,p.pos.x,p.pos.z].map(v=>+v.toFixed(4)));
        }
      }
    }
    console.log(id,count,'drops',flat,'tuck',bad,'failed',escapes,'assisted steps, latest',latest.toFixed(2));
    failed+=bad;
  }
  assert.equal(failed,0);
}

// Match the supervisor's 54 km/h direct hit. Keep riding for nine seconds
// with each control held so a second catch cannot silently deadlock.
function crashReplay(SkiPhysics,ChaseCamera,{world,g,park,data}){
  const {points}=data.trails.find(t=>t.name==='金光大道');
  let x,z,nx,nz;
  search:for(let i=Math.floor(points.length*.2);i<points.length*.7;i++){
    const [a,,b]=points[i];
    for(const s of world.fenceSegments){
      x=(s.ax+s.bx)*.5;
      z=(s.az+s.bz)*.5;
      const d=Math.hypot(x-a,z-b);
      if(d>8 && d<30 && Math.hypot(s.bx-s.ax,s.bz-s.az)>4){
        nx=(x-a)/d;
        nz=(z-b)/d;
        break search;
      }
    }
  }
  assert.ok(Number.isFinite(nx));
  for(const controls of [{},{left:true},{right:true},{tuck:true}]){
    const p=new SkiPhysics(g,park,world),dt=1/60;
    p.style='snowboard';
    p.spawnAtWorldPoint(x-7*nx,z-7*nz);
    p.vel.set(nx*15,0,nz*15);
    p.headingRad=Math.atan2(-nx,-nz);
    p.render.sample(p);
    const camera=new T.PerspectiveCamera(55,1.78,.25,36000);
    const chase=new ChaseCamera(),dir=new T.Vector3();
    const scene={physics:p,terrain:g,collisions:world,crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    let yaw=0,rate=0,acc=0,down=-1,up=-1,duration=0,stop=0,longest=0,step=0,launch=0;
    for(let i=0;i<630;i++){
      p.step(dt,i<90?{}:controls);
      chase.update(scene,camera,'third',dt,i*dt,0,0,0,.35);
      camera.getWorldDirection(dir);
      const angle=Math.atan2(-dir.x,-dir.z),delta=angle-yaw;
      const r=T.MathUtils.radToDeg(Math.atan2(Math.sin(delta),Math.cos(delta)))/dt;
      if(i>1)acc=Math.max(acc,Math.abs(r-rate)/dt);
      rate=r;
      yaw=angle;
      const speed=Math.hypot(p.vel.x,p.vel.z);
      if(p.wipedOut && down<0)down=i;
      if(!p.wipedOut && down>=0){
        duration=Math.max(duration,(i-down)*dt);
        down=-1;
        if(up<0){
          up=i;
          step=nx*(x-p.pos.x)+nz*(z-p.pos.z);
          const normal=p.surface.getNormal(p.pos.x,p.pos.z,new T.Vector3());
          assert.ok(p.vel.x*normal.x+p.vel.z*normal.z>0 && p.vel.x*nx+p.vel.z*nz<0,'glide downhill away from the net');
          assert.ok(!world.nearFence(p.pos.x,p.pos.z,1),'stand clear of webbing');
        }
      }
      if(i===up+30 && up>=0)launch=speed*3.6;
      stop=speed<.5?stop+dt:0;
      longest=Math.max(stop,longest);
    }
    assert.ok(duration>0 && duration<=1.8 && step>1 && launch>5 && acc<=150 && longest<3);
    assert.ok(p.vel.length()*3.6>10,'still moving nine seconds after controls resume');
    console.log('Crash',Object.keys(controls)[0]??'none','duration, clearance, +0.5s km/h, max yaw accel, stopped, end km/h',
      [duration,step,launch,acc,longest,p.vel.length()*3.6].map(v=>+v.toFixed(2)));
  }
}

function obstacles(SkiPhysics,CollisionWorld,TerrainParkSystem){
  const g={meta:{worldSize:1000,baseElev:0},getHeight:()=>0,samplePisteMask:()=>1,
    getNormal:(_x,_z,out)=>out.set(0,1,0)};
  for(const hz of [30,60,120])for(const shape of ['rack','lodge','corner','edge','enclosed','lane']){
    const w=new CollisionWorld(),p=new SkiPhysics(g,new TerrainParkSystem(g),w);
    const bound=g.meta.worldSize*.47-.6;
    if(shape==='edge')p.pos.set(bound,0,bound);
    else if(shape==='rack')w.addBox('court-rack',0,-1.58,0,1.42,.63,10);
    else if(shape==='lodge')w.addBox('lodge',0,-6,0,9,5,10);
    else if(shape==='lane'){
      w.addFenceSegment(.65,-9,.65,9);
      w.addFenceSegment(-.65,-9,-.65,9);
      p.vel.z=-1.4;
    }else{
      w.addFenceSegment(-.95,-.95,.95,-.95);
      w.addFenceSegment(-.95,-.95,-.95,.95);
      if(shape==='enclosed'){
        w.addFenceSegment(.95,-.95,.95,.95);
        w.addFenceSegment(.95,.95,-.95,.95);
      }
    }
    const start=p.pos.clone();
    if(shape!=='lane'){
      for(let i=0;i<4*hz;i++)p.step(1/hz,{brake:true});
      assert.ok(start.distanceTo(p.pos)<.02,'respect brake at '+shape);
    }
    let distance=0,step=false;
    for(let i=0;i<5*hz;i++){
      p.step(1/hz,{tuck:true});
      step ||= p.recovery.stepping;
      distance=Math.max(distance,start.distanceTo(p.pos));
      if(shape==='lane')assert.ok(p.vel.length()>1,'slide along narrow lane');
      assert.ok(Math.abs(p.pos.x)<=bound && Math.abs(p.pos.z)<=bound);
    }
    assert.ok(distance>4 && (shape==='enclosed')===step,'push off at '+shape+' '+hz+' '+distance);
  }
}
