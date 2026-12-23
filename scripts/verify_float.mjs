import assert from 'node:assert/strict';
import * as THREE from 'three';

function acceleration(y,hz){
  let sum=0,max=0;
  for(let i=1;i<y.length-1;i++){
    const a=(y[i-1]+y[i+1]-2*y[i])*hz*hz;
    sum+=a*a;
    max=Math.max(max,Math.abs(a));
  }
  return {rms:Math.sqrt(sum/(y.length-2)),max};
}

// Match the supervisor's straight drop on 金光大道, including the
// adjacent fall line, the one-second run-in and the rendered GLB head.
export async function verifyFloat(load,spawn,trail,rider,ChaseCamera){
  const {SnowImprint}=await load('SnowImprint');
  const {CarveTracks}=await load('CarveTracks');
  const i=Math.floor(trail.points.length*.3),a=trail.points[i],b=trail.points[i+1];
  const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);

  for(const [hz,mobile] of [[60,false],[30,false],[120,false],[30,true]])for(const off of [false,true]){
    const p=spawn('snowboard'),g=p.terrain,dt=1/hz;
    assert.ok(g.cover?.wind,'need the real wind deposit');
    const saved=g.imprint;
    g.imprint=new SnowImprint(mobile);
    const tracks=new CarveTracks(g);
    const compact=rider.compact;
    rider.compact=mobile;
    if(off){
      let k=12;
      while(k<90&&g.samplePisteMask(a[0]-dz*k/length,a[2]+dx*k/length)>.05)k+=2;
      p.spawnAtWorldPoint(a[0]-dz*(k+14)/length,a[2]+dx*(k+14)/length);
    }else p.spawnOnTrail(trail,.3);
    const scene={physics:p,terrain:g,collisions:p.collisions,
      crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
    const camera=new THREE.PerspectiveCamera(55,1.78,mobile?.85:.25,36000), chase=new ChaseCamera();
    const head=new THREE.Vector3();
    rider.setStyle('snowboard');
    rider.stanceInitialized=false;
    const eye=[],skull=[],feet=[],visible=[],base=[];
    let piste=false,deep=false,low=Infinity,high=-Infinity;
    let cut=0,fill=0,gap=0,trackError=0,checks=0,peakFlex=0,leastFlex=Infinity;
    let reference;
    const start=performance.now();
    for(let j=-hz;j<6*hz;j++){
      const t=p.step(dt,{}),{pos,heading}=p.render;
      rider.container.position.copy(pos);
      rider.update(p.render.pose(p,g,{},t,dt,1+j*dt,0));
      chase.update(scene,camera,'third',dt,1+j*dt,0,0,0,.35,undefined,mobile);
      tracks.stamp(pos,heading,'snowboard',.8,rider.contact.edge,-.12,.12,p.powderDepth);
      if(j<0)continue;
      const {x,y,z}=p.pos,q=camera.position;
      eye.push(q.y);
      skull.push(rider.exposureRig.bones.Head.getWorldPosition(head).y);
      feet.push(y);
      visible.push(g.getHeight(x,z));
      base.push(g.getBaseHeight(x,z));
      const h=q.y-g.getHeight(q.x,q.z);
      low=Math.min(low,h);
      high=Math.max(high,h);
      piste ||= g.samplePisteMask(x,z)>.9;
      deep ||= visible.at(-1)-base.at(-1)>.25;
      const d=q.distanceTo(p.pos);
      assert.ok(d>=5&&d<=6.1,'boom distance '+d);
      const pocket=g.cover.contact;
      peakFlex=Math.max(peakFlex,rider.kneeSpring.value);
      leastFlex=Math.min(leastFlex,rider.kneeSpring.value);
      if(j%5===0 && pocket.getHeight){
        const samples=rider.sampleDeck();
        const mid=samples[Math.floor(samples.length/2)];
        gap=Math.max(gap,Math.abs(mid.y-pocket.getHeight(mid.x,mid.z)));
        const delta=g.getHeight(mid.x,mid.z)-pocket.getHeight(mid.x,mid.z);
        cut=Math.max(cut,delta);
        fill=Math.max(fill,-delta);
      }
      // A fresh metre of loaded track should remain close to the
      // former rail after the board has passed. Sample both high and low snow.
      if(off&&p.powderDepth>.95){
        reference??=pos.clone();
        if(reference.distanceTo(pos)>1.75){
          trackError=Math.max(trackError,Math.abs(g.getHeight(reference.x,reference.z)-reference.y));
          checks++;
          reference.copy(pos);
        }
      }
      assert.ok(!p.airborne&&!p.wipedOut,'straight ride must stay grounded');
    }
    const ms=(performance.now()-start)/(7*hz);
    const [cam,body,ride,snow,bed]=[eye,skull,feet,visible,base].map(y=>acceleration(y,hz));
    const name=(off?'powder':'piste through edge')+' '+hz+' Hz'+(mobile?' compact':'');
    console.log(name,'camera / peak / head / ride / visible / base',...[cam.rms,cam.max,body.rms,ride.rms,snow.rms,bed.rms].map(v=>v.toFixed(2)),
      'eye',low.toFixed(2),high.toFixed(2),'ms',ms.toFixed(3));
    assert.ok(deep&&(off||piste),'exercise real relief and piste transition');
    assert.ok(cam.rms<=(off?2:5)&&cam.max<=40&&body.rms<=(off?7:6),name+' vertical acceleration');
    assert.ok(low>=1.18&&high<=2.0,name+' camera clearance');
    assert.ok(peakFlex-leastFlex>.15,'terrain must still exercise leg suspension');
    assert.ok(cut>.2&&fill>.02&&gap<=.005,'check the running surface in hollows and pillows');
    if(off)assert.ok(checks>5&&trackError<.035,'fresh trench floor error '+trackError);
    if(off){
      const {x,z}=p.pos;
      const visibleY=g.getHeight(x,z);
      p.surface.update(1,0);
      const slow=p.surface.getHeight(x,z);
      p.surface.update(21,0);
      assert.ok(p.surface.getHeight(x,z)>slow+.08,'speed-dependent planing');
      assert.equal(g.getHeight(x,z),visibleY,'other terrain users stay on visible snow');
    }
    tracks.clear();
    tracks.mesh.geometry.dispose();
    tracks.mesh.material.dispose();
    g.imprint.field.dispose();
    g.imprint=saved;
    rider.compact=compact;
  }
}
