import assert from 'node:assert/strict';
import * as THREE from 'three';

const {radToDeg}=THREE.MathUtils;
const p99=a=>a.map(Math.abs).sort((x,y)=>x-y)[Math.floor(.99*a.length)];

// Measure the rendered rig and sight line independently of the controller.
export function verifyFeel(field,spawn,rider,ChaseCamera) {
  for(const style of ['ski','snowboard']){
    const cruise=field(9,style);
    cruise.vel.z=-17;
    const edge=[];
    for(let i=0;i<312;i++){
      const p=cruise;
      p.step(1/120,{left:i<156,right:i>=156});
      edge.push(radToDeg(p.render.edgeRad));
    }
    assert.ok(edge[8]<-1 && edge[164]>edge[155]+1,'visible response within 80 ms');
    const across=edge.slice(156);
    const loaded=across.findIndex(x=>x>.95*across.at(-1))/120;
    console.log(style,'edge to edge seconds',loaded.toFixed(3));
    assert.ok(loaded>=.7 && loaded<=1,style+' edge time '+loaded);
    for(let i=1;i<across.length;i++)if(Math.abs(across[i])<5)
      assert.ok(across[i]-across[i-1]>.4,'continuous crossover');

    for(const startLeft of [true,false]){
      let ref;
      for(const hz of [120,60,30]){
        const p=spawn(style),dt=1/hz;
        const scene={physics:p,terrain:p.terrain,collisions:p.collisions,
          crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
        const camera=new THREE.PerspectiveCamera(55,1.78,.03,1000);
        const chase=new ChaseCamera(),dir=new THREE.Vector3();
        const lean=[],yaw=[],roll=[];
        rider.setStyle(style);
        rider.stanceInitialized=false;
        const at=name=>rider.container.worldToLocal(rider.exposureRig.bones[name].getWorldPosition(new THREE.Vector3()));
        for(let i=0;i<9*hz;i++){
          const left=(Math.floor(i/(hz*1.3))%2===0)===startLeft;
          const keys={left,right:!left};
          const t=p.step(dt,keys);
          const {pos}=p.render;
          rider.container.position.copy(pos);
          rider.update(p.render.pose(p,p.terrain,keys,t,dt,i*dt,0));
          const com=at('Hips').lerp(at('Spine2'),.31);
          lean.push(radToDeg(Math.atan2(com.x,com.y)));
          chase.update(scene,camera,'third',dt,i*dt,0,0,0,.35);
          camera.getWorldDirection(dir);
          const previous=yaw.at(-1)??0;
          const delta=Math.atan2(-dir.x,-dir.z)-THREE.MathUtils.degToRad(previous);
          yaw.push(previous+radToDeg(Math.atan2(Math.sin(delta),Math.cos(delta))));
          // A level horizon keeps the world Y component of the camera's
          // right vector at zero, irrespective of pitch and yaw.
          roll.push(radToDeg(Math.asin(camera.matrixWorld.elements[1])));
          const d=camera.position.distanceTo(p.pos);
          assert.ok(d>=5 && d<=6.1,'follow distance '+d);
        }
        const derivative=a=>a.slice(1).map((v,i)=>(v-a[i])*hz);
        const rate=derivative(lean);
        const speed=Math.hypot(p.vel.x,p.vel.z)*3.6;
        const yawAcceleration=p99(derivative(derivative(yaw)));
        assert.ok(speed>=55 && speed<=75,style+' linked speed '+speed);
        assert.ok(p99(rate)<=170 && p99(derivative(rate))<=2300,'body crossover '+[style,hz,p99(rate),p99(derivative(rate))]);
        assert.ok(yawAcceleration<=135,'yaw acceleration '+yawAcceleration);
        assert.ok(Math.max(...roll.map(Math.abs))<1e-5 && p99(derivative(roll))<1e-4,'level horizon');
        ref??=p.pos.clone();
        assert.ok(p.pos.distanceTo(ref)<.001);
        if(hz===60)console.log(style+' 9 s linked keys '+(startLeft?'left':'right'), {
          kmh:+speed.toFixed(1),leanRate:Math.round(p99(rate)),leanAccel:Math.round(p99(derivative(rate))),
          yawAccel:Math.round(yawAcceleration),roll:+Math.max(...roll.map(Math.abs)).toFixed(2),
          rollRate:+p99(derivative(roll)).toFixed(2)
        });
      }
    }
  }
}

// Warm up on 金光大道 before the first key. Measure each joint relative
// to the boots and direction of travel in world coordinates. Measuring
// only in the container frame hides the effect of a changing support plane.
export function verifyDescent(spawn,rider,ChaseCamera,checkBoots) {
  const names=['Hips','Spine2','Head'];
  for(const style of ['snowboard','ski']) for(const startLeft of [true,false]){
    let worst=0,percentile=0,near=Infinity,far=0,low=Infinity,high=0;
    for(const hz of [30,60,120]){
      const p=spawn(style), dt=1/hz;
      const scene={physics:p,terrain:p.terrain,collisions:p.collisions,
        crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
      const camera=new THREE.PerspectiveCamera(55,1.78,.25,36000);
      const chase=new ChaseCamera();
      rider.setStyle(style);
      rider.stanceInitialized=false;
      const at=name=>rider.exposureRig.bones[name].getWorldPosition(new THREE.Vector3());
      const series=names.map(()=>[]);
      let steep=false;
      const heights=[];
      for(let i=-2*hz;i<7.8*hz;i++){
        const left=(Math.floor(i/(1.3*hz))%2===0)===startLeft;
        const keys={left:i>=0&&left,right:i>=0&&!left};
        const t=p.step(dt,keys);
        rider.container.position.copy(p.render.pos);
        rider.update(p.render.pose(p,p.terrain,keys,t,dt,2+i*dt,0));
        chase.update(scene,camera,'third',dt,2+i*dt,0,0,0,.35);
        if(i<0)continue;
        checkBoots(rider,rider.exposureRig,style==='ski');
        if(style==='ski')for(const pole of [rider.exposureRig.poleL,rider.exposureRig.poleR]){
          const tip=pole.localToWorld(new THREE.Vector3(0,-1.18,0));
          assert.ok(tip.y>=p.terrain.getHeight(tip.x,tip.z),'pole on steep grade');
        }
        const feet=at('LeftFoot').lerp(at('RightFoot'),.5);
        const v=p.vel, speed=Math.hypot(v.x,v.z);
        steep ||= t.slopeDeg>25 && speed*3.6>70;
        names.forEach((name,k)=>{
          const h=at(name).sub(feet);
          series[k].push(radToDeg(Math.atan2((h.x*v.z-h.z*v.x)/speed,h.y)));
        });
        const eye=camera.position;
        heights.push(eye.y);
        camera.updateMatrixWorld();
        const distance=eye.distanceTo(p.pos), clearance=eye.y-p.terrain.getHeight(eye.x,eye.z);
        near=Math.min(near,distance);
        far=Math.max(far,distance);
        low=Math.min(low,clearance);
        high=Math.max(high,clearance);
        const fraction=.5-.5*p.render.pos.clone().project(camera).y;
        assert.ok(fraction>.765 && fraction<.86,'feet framing '+fraction);
      }
      const vertical=heights.slice(1,-1).map((v,j)=>Math.abs((heights[j]+heights[j+2]-2*v)*hz*hz));
      assert.ok(Math.max(...vertical)<=40,'steep camera acceleration '+Math.max(...vertical));
      if(startLeft)assert.ok(steep,'replay must reach steep section at speed');
      for(const angles of series){
        const accel=angles.slice(1,-1).map((a,i)=>Math.abs(angles[i]+angles[i+2]-2*a)*hz*hz);
        worst=Math.max(worst,...accel);
        percentile=Math.max(percentile,p99(accel));
      }
    }
    const label=style+' warmed-up '+(startLeft?'left':'right');
    assert.ok(worst<4400 && percentile<3000,label+' joint acceleration '+percentile+' / '+worst);
    assert.ok(near>=5 && far<=6.1 && low>=1.0 && high<=2.4,label+' camera '+[near,far,low,high]);
    console.log(label,'joint p99/max',Math.round(percentile),Math.round(worst),
      'distance',near.toFixed(2),far.toFixed(2),'clearance',low.toFixed(2),high.toFixed(2));
  }
}
