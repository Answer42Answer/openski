import assert from 'node:assert/strict';
import {Vector3,MathUtils} from 'three';

// Sweep the whole release window, including late releases after the
// old fixed look-ahead would already have committed another 180.
export function checkReleases(ButterTrick) {
  let cases=0,peak=0;
  for(const hz of [30,60,120])for(const dir of [1,-1]){
    for(const [halves,start,end] of [[3,1.1,1.45],[4,1.55,1.86]]){
      for(let cut=Math.ceil(start*hz);cut<=end*hz;cut++){
        const b=new ButterTrick();
        b.start(false,0,false,dir,0,0,false,26/3.6,0,false);
        let velocity=0,absorb=0,settle=0;
        for(let i=0;i<3*hz && b.active;i++){
          const before=b.yaw;
          b.step(1/hz,i<cut,26/3.6,dir);
          const next=(b.yaw-before)*hz;
          peak=Math.max(peak,Math.abs(next));
          assert.ok(Math.abs(next-velocity)*hz<51 && next*dir>=-1e-6,'continuous catch');
          velocity=next;
          absorb=Math.max(absorb,b.absorb);
          if(b.phase==='release')settle++;
        }
        assert.ok(!b.active && !b.load && absorb>.98 && settle/hz>.32);
        assert.equal(b.yaw,dir*halves*Math.PI,'release at '+cut/hz+' s');
        cases++;
      }
    }
  }
  assert.ok(MathUtils.radToDeg(peak)<=480);
  console.log('540 / 720 release windows',cases,'cases, peak deg/s',MathUtils.radToDeg(peak).toFixed(1));
}

// Use the same lateral joint angles as verifyDescent. Include pressing
// again after the catch has already begun on a switch exit.
export function checkLinks(spawn,ground,rider,checkBoots) {
  let p99=0,peak=0,slowest=0;
  for(const hz of [30,60,120])for(const style of ['ski','snowboard']){
    for(const [hold,reverse,turns,duration=.62] of [
      [1.45,0,3],[1.86,0,4],[.8,.8,3],[1.3,1.65,5],[.1,.94,4,.1]
    ]){
      const p=spawn();
      p.style=style;
      p.vel.z=-26/3.6;
      rider.stanceInitialized=false;
      rider.setStyle(style);
      rider.compact=hz===30;
      const at=name=>rider.exposureRig.bones[name].getWorldPosition(new Vector3());
      const angles=[[],[],[]];
      let last=0,yaw=0,slow=0,finished=0,reversed=false;
      for(let i=-hz;i<4*hz;i++){
        const t=i/hz;
        const right=!!reverse && t>=reverse && t<reverse+duration;
        const left=t>=0 && t<hold;
        const keys={trick:left||right,left,right};
        const tel=p.step(1/hz,keys);
        rider.container.position.copy(p.render.pos);
        rider.update(p.render.pose(p,ground,keys,tel,1/hz,t,0));
        checkBoots(rider,rider.exposureRig,style==='ski');
        const rate=(p.butterSpinYaw-yaw)*hz;
        assert.ok(Math.abs(rate-last)*hz<51 && Math.abs(rate)<MathUtils.degToRad(480));
        last=rate;
        yaw=p.butterSpinYaw;
        if(right && Math.abs(rate)<1)slow++;
        reversed ||= rate<-6;
        if(t>0&&!p.butter.active&&!finished)finished=t;
        if(finished && t>finished+.25)break;
        const feet=at('LeftFoot').lerp(at('RightFoot'),.5);
        ['Hips','Spine2','Head'].forEach((name,k)=>{
          const q=at(name).sub(feet);
          angles[k].push(MathUtils.radToDeg(Math.atan2(-q.x,q.y)));
        });
      }
      assert.ok(finished && p.butterChainCount===1 && reversed===!!reverse);
      assert.equal(p.butter.turns,turns);
      assert.equal(p.ridingSwitch,Boolean(turns%2));
      slowest=Math.max(slowest,slow/hz);
      for(const a of angles){
        const accel=a.slice(1,-1).map((x,i)=>Math.abs(a[i]+a[i+2]-2*x)*hz*hz).sort((a,b)=>a-b);
        p99=Math.max(p99,accel[Math.floor(accel.length*.99)]);
        peak=Math.max(peak,accel.at(-1));
      }
    }
  }
  console.log('Butter joint p99 / peak, reversal below 1 rad/s',Math.round(p99),Math.round(peak),slowest.toFixed(3));
  assert.ok(slowest<=.08 && p99<3000 && peak<4400);
}
