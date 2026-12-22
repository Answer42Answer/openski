import { MathUtils, Vector3 } from 'three';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';

const {smoothstep}=MathUtils;
const rays=32;
const dx=Float64Array.from({length:rays},(_,i)=>Math.sin(i*2*Math.PI/rays));
const dz=Float64Array.from({length:rays},(_,i)=>Math.cos(i*2*Math.PI/rays));

/** Short side-step and push-off when the ski tips have no clear path.
 * Runs on the physics clock. Sample the local collision grid only at
 * walking speed, and keep the chosen route stable across overlapping bays. */
export class RideRecovery {
  private readonly away=new Vector3();
  private readonly anchor=new Vector3();
  private stalled=0;
  private stepLength=0;
  private sideStep=0;
  private approachX=0;
  private approachZ=0;
  private x=0;
  private z=0;
  private elapsed=0;
  private yaw=0;
  private arc=0;
  active=false;

  constructor(private world:CollisionWorld,private terrain:TerrainField){}

  // Physics is constructed before the resort's terrain has loaded.
  private get bound(){
    return this.terrain.meta.worldSize*.47-.6;
  }

  reset(){
    this.stalled=this.stepLength=0;
    this.active=false;
    this.elapsed=0;
  }

  private close(x:number,z:number,r:number){
    return Math.max(Math.abs(x),Math.abs(z))+r>this.bound ||
      this.world.nearFence(x,z,r) || this.world.isBlocked(x,z,r);
  }

  private plan(p:Vector3,n:Vector3,heading:number,steer:number,momentum=0){
    const away=this.away.setScalar(0);
    this.world.nearFence(p.x,p.z,2,away);
    // A stretched web can put the contact behind the unloaded fence.
    // Look for a path from the rider's original side of the web.
    this.sideStep=this.world.net.releaseNormal(away);
    const ox=p.x+away.x*this.sideStep,oz=p.z+away.z*this.sideStep;
    const grade=Math.max(.04,Math.hypot(n.x,n.z));
    let best=-Infinity;
    // Include both exact tangents for queue lanes barely wider than the rider.
    const count=away.lengthSq()>0?rays+2:rays;
    for(let i=0;i<count;i++){
      const x=i<rays?dx[i]:i===rays?away.z:-away.z;
      const z=i<rays?dz[i]:i===rays?-away.x:away.x;
      const out=x*away.x+z*away.z;
      if(out<-.03)continue;
      // Test a connected corridor, not just its endpoint. A distant
      // free point on the other side of a wall isn't a way out.
      let run=.5,wide=0;
      for(;run<=8;run+=.5){
        const px=ox+x*run,pz=oz+z*run;
        if(Math.max(Math.abs(px),Math.abs(pz))>this.bound || this.world.isBlocked(px,pz,.94)
          || this.world.nearFence(px,pz,.44))break;
        if(!this.world.nearFence(px,pz,1.05))wide+=.5;
      }
      const down=(x*n.x+z*n.z)/grade;
      const piste=this.terrain.samplePisteMask(p.x+x*4,p.z+z*4);
      const score=3.2*Math.min(4,run)+.15*run+.32*wide+3*down+1.65*out+.85*piste
        +.5*steer*(z*n.x-x*n.z)/grade
        -momentum*(Math.sin(heading)*x+Math.cos(heading)*z);
      if(score>best){
        best=score;
        this.x=x;
        this.z=z;
      }
    }
    this.turn(heading);
    this.anchor.copy(p);
    this.stalled=0;
  }

  private turn(heading:number){
    this.yaw=heading;
    const delta=Math.atan2(-this.x,-this.z)-heading;
    this.arc=Math.atan2(Math.sin(delta),Math.cos(delta));
    this.active=true;
    this.elapsed=0;
  }

  stand(dt:number,p:Vector3,v:Vector3,n:Vector3,heading:number,time:number){
    if(!this.active && time>.37 && v.lengthSq()<10 && this.close(p.x,p.z,2.5)){
      this.plan(p,n,heading,0);
      this.sideStep+=.55;
      this.approachX=this.approachZ=0;
    }
    if(!this.active)return heading;
    this.elapsed+=dt;
    const t=Math.min(1,this.elapsed/.82);
    // Step away as the hips rise. Carry a little momentum into the glide.
    const speed=2.1*t+3*t*(1-t);
    const step=this.sideStep*6*t*(1-t)/.82;
    v.set(this.x*speed+this.away.x*step,0,this.z*speed+this.away.z*step);
    return this.yaw+this.arc*smoothstep(t,0,1);
  }

  // Last resort for a genuinely enclosed pocket, e.g. overlapping pylons
  // either side of a fence. Search outwards for the first clear landing,
  // favouring the piste and a path that does not cross solid obstacles.
  private escape(p:Vector3,n:Vector3,heading:number){
    let best=-Infinity;
    for(let r=2.5;r<=14;r+=.5){
      for(let i=0;i<rays;i++){
        const x=dx[i],z=dz[i];
        const px=p.x+x*r,pz=p.z+z*r;
        if(this.close(px,pz,1.2) || this.close(px+x,pz+z,.95))continue;
        let score=3*this.terrain.samplePisteMask(px,pz)+x*n.x+z*n.z-r;
        for(let d=.5;d<r;d+=.5){
          if(this.world.isBlocked(p.x+x*d,p.z+z*d,.25))score-=5;
        }
        if(score<=best)continue;
        best=score;
        this.stepLength=r;
        this.x=x;
        this.z=z;
      }
      if(this.stepLength && r>=this.stepLength+2)break;
    }
    this.stalled=0;
    if(!this.stepLength)return;
    this.anchor.copy(p);
    this.turn(heading);
    this.world.net.reset();
  }

  get stepping(){return this.stepLength>0;}

  // Ease from rest into a walking glide. Keep the render interpolator
  // and the camera running normally through the entire step.
  stepOut(dt:number,p:Vector3,v:Vector3){
    this.elapsed+=dt;
    const duration=this.stepLength/2.6;
    const t=Math.min(1,this.elapsed/duration);
    const d=this.stepLength*t*t*(2-t);
    p.x=this.anchor.x+this.x*d;
    p.z=this.anchor.z+this.z*d;
    v.set(this.x,0,this.z).multiplyScalar(2.6*t*(4-3*t));
    if(t>=1)this.stepLength=0;
    return this.yaw+this.arc*smoothstep(t,0,1);
  }

  glide(dt:number,p:Vector3,v:Vector3,n:Vector3,heading:number,speed:number,
        steer:number,tuck:boolean,brake:number,slip:number){
    if(brake>.05 || speed>4.6){
      this.reset();
      return heading;
    }
    if(!this.active){
      if(speed>2.9)return heading;
      const border=Math.max(Math.abs(p.x),Math.abs(p.z))>this.bound-12;
      if(!border && !this.close(p.x,p.z,1.65))return heading;
      if(!steer && !tuck && n.y>.999 && speed<.1)return heading;
      this.plan(p,n,heading+slip,steer,Math.min(1,speed));
      this.approachX=v.x;
      this.approachZ=v.z;
    }
    if((p.x-this.anchor.x)**2+(p.z-this.anchor.z)**2>6.25){
      this.anchor.copy(p);
      this.stalled=0;
    }else if((this.stalled+=dt)>=3){
      this.escape(p,n,heading);
      if(this.stepping){
        v.setScalar(0);
        return heading;
      }
    }
    this.elapsed+=dt;
    const t=smoothstep(this.elapsed,0,.82);
    const track=this.yaw+this.arc*t;
    const gain=1-smoothstep(speed,3.1,4.6);
    const push=(tuck?2.7:1.65)*gain;
    const next=Math.max(Math.hypot(v.x,v.z),speed+push*dt);
    // Keep tangential momentum when a slow slide enters the walking
    // envelope. Ease out the previous approach, including any reversal.
    const carry=(1-smoothstep(this.elapsed,0,.32))*smoothstep(this.approachX**2+this.approachZ**2,0,.25);
    v.x=this.x*next*(1-carry)+this.approachX*carry;
    v.z=this.z*next*(1-carry)+this.approachZ*carry;
    if(this.elapsed>1.15 && speed>3.1)this.reset();
    return track-slip;
  }
}
