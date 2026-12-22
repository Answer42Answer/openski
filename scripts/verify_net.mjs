import assert from 'node:assert/strict';
import * as THREE from 'three';

const {degToRad,radToDeg}=THREE.MathUtils;

// Cross 2 m bays and spatial hash boundaries at speed, including an
// oblique catch at low speed where the travel direction can reverse.
export function verifyNet(field,ChaseCamera) {
  let peakYaw=0, slowest=1, shortest=Infinity, longest=0;
  for(const grade of [0,30]) for(const [kmh,angle] of [[74,12],[74,-12],[74,40],[42,80],[74,90]]){
    let reference;
    for(const hz of [30,60,120]){
      const dt=1/hz, p=field(grade,'snowboard'), w=p.collisions;
      const camera=new THREE.PerspectiveCamera(55,1.78,.25,36000);
      const chase=new ChaseCamera(),dir=new THREE.Vector3();
      const scene={physics:p,terrain:p.terrain,collisions:w,crowd:{cameraRise:()=>0},skiJumps:{hills:[]}};
      const nx=Math.cos(degToRad(angle))*Math.sign(angle),nz=Math.abs(Math.sin(degToRad(angle)));
      for(let j=-30;j<30;j++){
        w.addFenceSegment(nz*j*2,-4-nx*j*2,nz*(j+1)*2,-4-nx*(j+1)*2);
      }
      const initial=kmh/3.6;
      p.vel.z=-initial;
      p.pos.z=-4+.9/nz+initial*.15;
      p.pos.y=p.terrain.getHeight(0,p.pos.z);
      p.render.sample(p);
      let start=-1,stop=-1,closest=Infinity,bulge=0,webGap=Infinity,retained=0,prevSpeed=initial,fall=false;
      let yaw=0,rate=0;
      for(let i=0;i<3*hz;i++){
        p.step(dt,{});
        chase.update(scene,camera,'third',dt,i*dt,0,0,0,.35);
        camera.getWorldDirection(dir);
        const next=Math.atan2(-dir.x,-dir.z);
        const r=radToDeg(Math.atan2(Math.sin(next-yaw),Math.cos(next-yaw)))*hz;
        peakYaw=Math.max(peakYaw,Math.abs(r-rate)*hz);
        rate=r;
        yaw=next;
        const d=camera.position.distanceTo(p.pos);
        assert.ok(d>=5 && d<=6.1,'net chase distance '+d);
        const speed=Math.hypot(p.vel.x,p.vel.z);
        const gap=nx*p.pos.x+nz*(p.pos.z+4);
        closest=Math.min(closest,gap);
        const bow=w.net.bow.value;
        bulge=Math.max(bulge,Math.hypot(bow.z,bow.w));
        webGap=Math.min(webGap,gap-bow.z*nx-bow.w*nz);
        if(start<0 && gap<.9)start=i;
        if(speed<2 && stop<0)stop=i;
        if(start>=0 && i-start===hz/2)retained=speed/initial;
        assert.ok((prevSpeed-speed)*hz<75,'instant speed loss');
        prevSpeed=speed;
        fall ||= p.wipedOut;
      }
      assert.ok(start>=0 && webGap>.15 && closest<.8,'no tunnelling through the displaced net '+webGap);
      if(Math.abs(angle)===12){
        assert.ok(!fall && retained>.88,'slide along the net');
        slowest=Math.min(slowest,retained);
      }
      if(angle===90){
        assert.ok(closest<0 && bulge>=.4 && bulge<=.6 && webGap<.4,'load the web '+[closest,bulge,webGap]);
        const duration=(stop-start)/hz;
        assert.ok(fall && !p.wipedOut && duration>=.3 && duration<=.6,'head-on catch '+duration);
        shortest=Math.min(shortest,duration);
        longest=Math.max(longest,duration);
      }
      reference??=p.pos.clone();
      assert.ok(p.pos.distanceTo(reference)<.001,'net replay');
    }
  }
  assert.ok(peakYaw<150,'net yaw acceleration '+peakYaw);
  console.log('Net brush retained',Math.round(slowest*100)+'%, direct catch',shortest.toFixed(2),
    longest.toFixed(2),'s, peak yaw acceleration',Math.round(peakYaw));
}
