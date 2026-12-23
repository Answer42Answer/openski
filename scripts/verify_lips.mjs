import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';

function vertical(track,hz) {
  let sum=0,low=0,high=0;
  for(let i=1;i<track.length-1;i++){
    const a=(track[i-1]+track[i+1]-2*track[i])*hz*hz;
    sum+=a*a;
    low=Math.min(low,a);
    high=Math.max(high,a);
  }
  return [Math.sqrt(sum/(track.length-2)),low,high];
}

export async function buildPark(load,g,park,trails){
  const {getTileableNoiseLUT}=await load('TerrainField');
  g.shaderUniforms.uNoiseTex={value:getTileableNoiseLUT()};
  g.shaderUniforms.uSnowUse={value:.52};
  const original=globalThis.fetch;
  g.paintedSnow=new THREE.MeshLambertMaterial();
  try {
    globalThis.fetch=async url=>new Response(readFileSync('public/models/'+url.split('/').pop()));
    await park.build(trails);
  } finally {globalThis.fetch=original;}
}

export async function verifyLips(load,g,trail,rider,ChaseCamera,checkBoots) {
  const {TerrainParkSystem}=await load('TerrainParkSystem');
  const {SkiPhysics}=await load('SkiPhysics');
  const {CollisionWorld}=await load('CollisionWorld');
  const {planResortFacilities}=await load('FacilityRules');
  const {buildSafetyNets}=await load('NetRenderer');
  const file=name=>JSON.parse(readFileSync('public/data/resorts/jiangjunshan/'+name+'.json'));
  const data=file('resort_data'),park=new TerrainParkSystem(g),world=new CollisionWorld();
  await buildPark(load,g,park,data.trails);
  const plan=planResortFacilities({...data,resortId:'jiangjunshan',edges:g.pisteEdges,facilities:file('facilities'),
    terrain:{...g.meta,getHeight:g.getBaseHeight.bind(g),sampleSplat:g.sampleSplat,sampleWinterCover:g.sampleWinterCover},
    isNearParkFeature:park.isNearFeature.bind(park)});
  const group=new THREE.Group();
  buildSafetyNets(plan,{collisions:world,terrain:g,group,staticBatches:[]});
  g.setHeightOverride((x,z,h)=>park.getWorldHeight(x,z,h),(x,z,r)=>park.intersects(x,z,r));
  const {mastRadius}=await load('PaddedMast');
  for(const m of plan.floodlights)world.addCircle(m.x,m.z,mastRadius,'pylon');
  for(const m of plan.snowGuns){
    world.addCircle(m.x,m.z,.95,'cannon');
    world.addCircle(m.hydrantX,m.hydrantZ,.36,'cannon');
  }
  for(const lift of data.lifts)for(const pt of lift.pylons)world.addCircle(pt[0],pt[2],1.55,'pylon');
  g.cover.banks.build([],[],plan.floodlights,undefined,park);
  // Measure actual obstacles on these lines, so a replay that misses
  // the net or the padded mast cannot silently pass as a smooth ride.
  let solid=false,net=false;
  const move=world.move.bind(world);
  world.move=(...args)=>{
    const r=move(...args);
    solid ||= r.hitSolid;
    net ||= r.hitFence;
    return r;
  };
  // The continuous net now redirects the original .6 line before the
  // padded mast. Keep that line and add a parallel approach 2 m closer in.
  for(const hz of [60,30,120])for(const [progress,off,mast,fixture] of [[.3,false],[.3,false,false,true],[.45,false],[.6,true],[.6,true,true]]){
    solid=net=false;
    const obstacles=fixture?new CollisionWorld():world;
    const p=new SkiPhysics(g,park,obstacles),dt=1/hz;
    if(off){
      const i=Math.floor(trail.points.length*progress),a=trail.points[i],b=trail.points[i+1];
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
      let k=12;
      while(k<90&&g.samplePisteMask(a[0]-dz*k/len,a[2]+dx*k/len)>.05)k+=2;
      const reach=k+(mast?12:14);
      p.spawnAtWorldPoint(a[0]-dz*reach/len,a[2]+dx*reach/len);
    }else p.spawnOnTrail(trail,progress);
    const scene={physics:p,terrain:g,collisions:p.collisions,
      crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    const camera=new THREE.PerspectiveCamera(55,1.78,.25,36000),chase=new ChaseCamera();
    const head=new THREE.Vector3();
    rider.setStyle('snowboard');
    rider.stanceInitialized=false;
    const eye=[],pitch=[],skull=[],hips=[],feet=[],airborne=[];
    let air=0,rise=0,peak=0,low=10,high=0,landing=-1,brush=-1,flights=0;
    for(let j=-hz;j<6*hz;j++){
      const t=p.step(dt,{}),{pos}=p.render;
      p.render.corduroy=p.airborne ? 0 : g.corduroyAt(pos.x,pos.z);
      rider.container.position.copy(pos);
      rider.update(p.render.pose(p,g,{},t,dt,1+j*dt,0));
      chase.update(scene,camera,'third',dt,1+j*dt,0,0,0,.35);
      if(j<0)continue;
      const {x,y,z}=p.pos,q=camera.position;
      rider.container.updateMatrixWorld(true);
      checkBoots(rider,rider.exposureRig,false);
      const distance=q.distanceTo(p.pos);
      assert.ok(distance>=5 && distance<=6.1,'chase distance '+distance);
      assert.ok(!p.wipedOut);
      if(p.airborne)assert.ok(p.coastingAir && !t.liveTrickPoints && !p.grabbing);
      eye.push(q.y);
      pitch.push(THREE.MathUtils.radToDeg(Math.asin(camera.getWorldDirection(head).y)));
      const clearance=q.y-g.getHeight(q.x,q.z);
      low=Math.min(low,clearance);
      high=Math.max(high,clearance);
      skull.push(rider.exposureRig.bones.Head.getWorldPosition(head).y);
      hips.push(rider.exposureRig.bones.Hips.getWorldPosition(head).y);
      if(p.airborne && !airborne.at(-1))flights++;
      if(!p.airborne && airborne.at(-1)){
        landing=j;
        if(fixture){
          // Isolate this replay from the resort layout. Put a glancing
          // net across the run-out, a metre clear of the collision skin.
          const v=p.vel.clone().setY(0).normalize();
          const nx=.3*v.x-.954*v.z,nz=.3*v.z+.954*v.x;
          const cx=x+1.55*nx,cz=z+1.55*nz;
          obstacles.addFenceSegment(cx-30*nz,cz+30*nx,cx+30*nz,cz-30*nx);
        }
      }
      if((fixture?obstacles.net.engaged:net) && brush<0)brush=j;
      feet.push(y);airborne.push(p.airborne);
      const dy=park.getKickerDelta(x,z);
      rise=Math.max(rise,dy);
      air+=p.airborne*dt;
      peak=Math.max(peak,p.airHeight);
    }
    let lowest=0;
    for(let j=1;j<airborne.length-1;j++)if(!airborne[j])
      lowest=Math.min(lowest,(skull[j-1]+skull[j+1]-2*skull[j])*hz*hz,
        (hips[j-1]+hips[j+1]-2*hips[j])*hz*hz);
    const [cam,body,ride]=[eye,skull,feet].map(y=>vertical(y,hz));
    const name='金光大道 '+progress+(fixture?' landing-net ':mast?' mast ':' ')+hz+' Hz';
    console.log(name,'camera RMS / peak, head RMS, body contact min, base min, air s/m, clearance',
      ...[cam[0],Math.max(-cam[1],cam[2]),body[0],lowest,ride[1],air,peak,low,high].map(v=>v.toFixed(3)));
    assert.ok(Math.max(-cam[1],cam[2])<=40,name+' camera peak');
    // Ordinary slopes have their own 1.2–1.7 m test. Allow for the
    // ballistic crest and for the extra clearance when passing a net.
    assert.ok(low>=1.0 && high<=2.4,name+' clearance');
    assert.ok(lowest>=-15,name+' body contact');
    const [,down,up]=vertical(pitch,hz);
    assert.ok(Math.max(-down,up)<400,name+' horizon kick');
    if(progress===.3){
      // Whether and when this line meets a net depends on the planned
      // layout. The comfort limits above apply with or without contact.
      assert.ok(flights===1 && landing>0 && (brush<0 || brush>landing),name+' landing before net');
      if(fixture)assert.ok(brush>landing && brush-landing<.5*hz,name+' contact after landing');
      assert.ok(rise>1.45 && air>.15 && peak>.1 && !p.airborne,name+' roller release and catch');
      assert.ok(ride[1]>=-15,name+' unilateral contact');
      assert.equal(p.getTotalScore(),0,'passive release must not award tricks');
    }else{
      assert.ok(net && (!mast || solid),name+' real obstacles');
      assert.ok(cam[0]<=5 && body[0]<=(off?7:6),name+' comfort');
    }
  }
  checkWebbing(trail,world,new SkiPhysics(g,park,world),group);
  for(const root of [group,park.group,g.mesh])root.traverse(o=>{
    o.geometry?.dispose();
    o.material?.dispose();
    o.customDepthMaterial?.dispose();
  });
  g.shaderUniforms.uTrailFlowMap.value.dispose();
}

// Approach the first long bay alongside the run at 15 m/s. Measure
// the shader envelope on actual chest-band vertices, including sag
// and pole spacing. A large uniform alone doesn't ensure a visible bow.
function checkWebbing(trail,world,p,group) {
  const pts=trail.points;
  for(let i=Math.floor(pts.length*.2);i<pts.length*.7;i++)for(const s of world.fenceSegments){
    const a=pts[i],b=pts[i+1],x=(s.ax+s.bx)/2,z=(s.az+s.bz)/2;
    const d=Math.hypot(x-a[0],z-a[2]),len=Math.hypot(s.bx-s.ax,s.bz-s.az);
    if(d<=8 || d>=30 || len<=4)continue;
    let tx=(s.bx-s.ax)/len,tz=(s.bz-s.az)/len;
    if(tx*(b[0]-a[0])+tz*(b[2]-a[2])<0){tx=-tx;tz=-tz;}
    const sign=Math.sign((z-a[2])*tx-(x-a[0])*tz);
    const nx=-tz*sign,nz=tx*sign;
    const vx=tx*Math.cos(1.2)+nx*Math.sin(1.2),vz=tz*Math.cos(1.2)+nz*Math.sin(1.2);
    p.spawnAtWorldPoint(x-7*vx,z-7*vz);
    p.vel.set(vx*15,0,vz*15);
    p.headingRad=Math.atan2(-vx,-vz);
    const peak=new THREE.Vector4(0,0,0,0);
    let closest=Infinity;
    for(let f=0;f<90;f++){
      p.step(1/60,{});
      const bow=world.net.bow.value;
      if(Math.hypot(bow.z,bow.w)>Math.hypot(peak.z,peak.w))peak.copy(bow);
      closest=Math.min(closest,(x-p.pos.x)*nx+(z-p.pos.z)*nz);
    }
    let extent=0;
    group.traverse(o=>{
      if(!o.geometry?.attributes.aNetSpec)return;
      const {position,uv}=o.geometry.attributes;
      for(let j=0;j<position.count;j++){
        if(uv.getY(j)<=.01 || uv.getY(j)>=.99)continue;
        const r2=(position.getX(j)-peak.x)**2+(position.getZ(j)-peak.y)**2;
        extent=Math.max(extent,1.12*Math.hypot(peak.z,peak.w)*(1-THREE.MathUtils.smoothstep(r2,.42,5.76)));
      }
    });
    console.log('Net at speed, unloaded gap / web displacement (m)',closest.toFixed(3),extent.toFixed(3));
    assert.ok(closest<.15 && extent>=.4 && extent<=.6);
    return;
  }
  assert.fail('missing long net segment');
}
