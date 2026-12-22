import * as THREE from 'three';
import type { OutfitId, RideStyle, StanceMode } from '../types';
import type { AnimatedLiftTrack } from './ResortBuilder';
import type { LiftModels } from './LiftModels';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';
import type { AlpineAudio } from './AlpineAudio';

const {clamp,smoothstep,lerp}=THREE.MathUtils;
type View='inside'|'outside';

export function runningSpeed(track:AnimatedLiftTrack,t:number) {
  return track.fleet?.clock.speedAt(t) ?? track.speed;
}
export function timeLeft(track:AnimatedLiftTrack,t:number) {
  return track.fleet?.clock.timeAt(1-t) ?? (1-t)*track.length/track.speed;
}

/** Local -Z is uphill. Keep the horizon independent of both the slope and pendulum roll. */
export class LiftRide {
  readonly grip=new THREE.Vector3();
  private tangent=new THREE.Vector3();
  private target=new THREE.Vector3();
  private eye=new THREE.Vector3();
  private yaw=0;
  private pitch=0;
  private yawGoal=0;
  private pitchGoal=0;
  private track?:AnimatedLiftTrack;
  private impact?:AudioBuffer;
  private heading=0;
  private fresh=true;
  private stationPrefix="";

  constructor(private camera:THREE.PerspectiveCamera,private models:LiftModels,
    private terrain:TerrainField, private world:CollisionWorld,private audio:AlpineAudio,
    private lines:AnimatedLiftTrack[]) {}

  board(track:AnimatedLiftTrack) {
    this.leave();
    this.track=track;
    this.stationPrefix="station-"+track.lift.id+"-";
    track.fleet?.board();
    this.fresh=true;
    this.resetLook();
    const bus=this.audio.effectsBus;
    if(bus&&!this.impact) {
      const rate=bus.context.sampleRate;
      this.impact=bus.context.createBuffer(1,Math.floor(rate*.31),rate);
      const channel=this.impact.getChannelData(0);
      // Two damped metal-on-rubber knocks, no looping sound.
      for(let i=0;i<channel.length;i++){
        for(let j=0;j<2;j++){
          const t=i/rate-j*.119;
          if(t>=0)channel[i]+=(1-j*.31)*(.106*Math.sin(877*t)*Math.exp(-27*t)+
            .051*Math.sin(4039*t)*Math.exp(-61*t)+.026*Math.sin(9801*t)*Math.exp(-98*t));
        }
      }
    }
    return track.isMagicCarpet ? .01:Math.min(.08,5/track.length);
  }

  leave() {
    this.track?.fleet?.leave();
    this.track=undefined;
    this.models.root.visible=false;
  }

  resetLook() {
    this.yaw=this.pitch=this.yawGoal=this.pitchGoal=0;
  }
  drag(dx:number,dy:number,view:View) {
    const inside=view==='inside';
    this.yawGoal=clamp(this.yawGoal-dx*.0045,inside?-1.65:-.55,inside?1.65:2.36);
    this.pitchGoal=clamp(this.pitchGoal-dy*.0035,-1.32,.94);
  }

  advance(t:number,seconds:number) {
    const track=this.track!;
    if(!track.fleet)return t+seconds*track.speed/track.length;
    const clock=track.fleet.clock;
    const next=clock.progress(Math.min(clock.duration,clock.timeAt(t)+seconds));
    const towers=track.fleet.rollers;
    for(let i=0;i<towers.length;i++){
      if(t<towers[i]&&next>=towers[i]){
        const bus=this.audio.effectsBus;
        if(bus&&this.impact&&!this.audio.muted){
          const strike=bus.context.createBufferSource();
          strike.buffer=this.impact;
          strike.connect(bus);
          strike.start();
        }
        break;
      }
    }
    return next;
  }

  pose(t:number,dt:number,elapsed:number,view:View,style:RideStyle,stance:StanceMode,outfit:OutfitId) {
    const track=this.track!,fleet=track.fleet,carrier=fleet?.occupied;
    const cabin=!!carrier?.cabin,carpet=track.isMagicCarpet;
    const inside=view==='inside';
    const drop=carrier?.drop??0;
    fleet?.sync(t,elapsed);
    track.curveUp.frameAt(t,this.grip,this.tangent);
    const heading=Math.atan2(-this.tangent.x,-this.tangent.z);
    const delta=heading-this.heading;
    this.heading+=Math.atan2(Math.sin(delta),Math.cos(delta))*(this.fresh?1:1-Math.exp(-dt*11));
    this.fresh=false;
    this.yaw=lerp(this.yaw,this.yawGoal,1-Math.exp(-dt*14));
    this.pitch=lerp(this.pitch,this.pitchGoal,1-Math.exp(-dt*14));
    const station=Math.min(t,1-t)*track.length;
    const swing=smoothstep(station,8,36);
    let bounce=0;
    if(fleet&&carrier){
      for(let i=0;i<fleet.rollers.length;i++){
        const d=(t-fleet.rollers[i])*track.length;
        if(Math.abs(d)<2.5)bounce=.017*Math.cos(d*6)*Math.exp(-d*d*.69);
      }
      this.models.show(cabin,carrier.seats,carrier.bubble,inside,style,stance,outfit,drop);
      const root=this.models.root;
      root.position.copy(this.grip);
      root.position.y+=bounce+swing*.009*Math.sin(1.58*elapsed);
      root.rotation.set(0,heading,swing*(cabin ? .006:.011)*Math.sin(1.12*elapsed),'YXZ');
    }
    const camera=this.camera;
    const fov=inside?(carpet?65:cabin?72:82):carpet?56:57;
    const near=inside&&!carpet ? .115:.42;
    if(camera.fov!==fov||camera.near!==near){
      camera.near=near;
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    if(inside){
      if(carpet)this.eye.copy(this.grip).y+=1.55;
      else {
        const root=this.models.root;
        this.eye.set(cabin ? .278:.27,cabin?-4.056:-2.844-drop,cabin?1.042:.161)
          .applyQuaternion(root.quaternion).add(root.position);
      }
      camera.position.copy(this.eye);
      const rest=carpet ? .04:cabin ? .045:-.387;
      camera.rotation.set(clamp(rest+this.pitch,-1.33,.79),this.heading+this.yaw+(cabin||carpet?0:.166),0,'YXZ');
      return;
    }
    this.exterior(track,station,cabin);
  }

  private exterior(track:AnimatedLiftTrack,station:number,cabin:boolean) {
    // A centred longitudinal dolly stays between the platform posts under the canopy.
    // Fan out only after the whole sight line has cleared the roof. The outboard
    // half orbit keeps both the tower and the descending lane behind the subject.
    const carpet=track.isMagicCarpet;
    const free=carpet?1:smoothstep(station,20,56);
    const angle=carpet?1.33+this.yaw:clamp(.88+this.yaw,.1,3.04)*free;
    const c=Math.cos(this.heading),s=Math.sin(this.heading);
    const distance=carpet?10:lerp(5.45,cabin?9.8:8.5,free);
    this.target.copy(this.grip);
    this.target.y+=carpet?1.08:cabin?-3.23:-2.94-.57*(track.fleet?.occupied?.drop??0);
    let best=0;
    for(let i=0;i<6;i++){
      const a=i===0?angle:i===1 ? .41*free:i===2?1.35*free:i===5?Math.PI:0;
      const r=i>=4?4.25:distance;
      const x=r*Math.sin(a),z=r*Math.cos(a);
      this.eye.set(this.target.x+c*x+s*z,this.target.y+(carpet?3:lerp(.24,1.33+clamp(this.pitch,-.51,.91)*4,free)),
        this.target.z-s*x+c*z);
      this.eye.y=Math.max(this.eye.y,this.terrain.getHeight(this.eye.x,this.eye.z)+1.28);
      const clearance=this.clearance(station);
      if(clearance*r>best){
        this.camera.position.lerpVectors(this.target,this.eye,clearance);
        best=clearance*r;
      }
      if(clearance===1)break;
      // An overlapping source envelope can contain the focus itself. In
      // that case use the clear lane, never an old camera position or a
      // point inside the body of the passenger's own carrier.
      if(i>=4&&best<3.25&&!this.world.inBuilding(this.eye.x,this.eye.z,.55)){
        this.camera.position.copy(this.eye);
        best=r;
      }
    }
    if(best<3.25){
      this.camera.position.set(this.target.x+4.3*s,this.target.y+.38,this.target.z+4.3*c);
      const p=this.camera.position;
      p.y=Math.max(p.y,this.terrain.getHeight(p.x,p.z)+1.28);
    }
    this.target.y+=carpet?0:free*.41;
    this.camera.lookAt(this.target);
  }

  private clearance(station:number) {
    const a=this.target,b=this.eye;
    let limit=1;
    for(let i=0;i<this.world.structures.length;i++){
      const box=this.world.structures[i];
      if(Math.abs(box.x-a.x)>box.extentX+13||Math.abs(box.z-a.z)>box.extentZ+13)continue;
      if(station<24 && box.owner.startsWith(this.stationPrefix))continue;
      limit=Math.min(limit,box.cameraFraction(a,b,.56));
    }
    // Intersect the sightline with the neighbouring swept volumes as well.
    // The crossarm spans both lanes, several metres beyond the shaft.
    for(let i=0;i<this.lines.length;i++){
      const line=this.lines[i],fleet=line.fleet;
      if(!fleet)continue;
      for(let j=0;j<fleet.masts.length;j++){
        const p=fleet.masts[j];
        if(Math.abs(p.x-a.x)>16||Math.abs(p.z-a.z)>16)continue;
        limit=Math.min(limit,this.obstacle(p,1.23,-16,-1.14),this.obstacle(p,4.65,-1.14,1.12));
      }
      for(let j=0;j<line.cabins.length;j++){
        const c=line.cabins[j];
        if(c===fleet.occupied||Math.abs(c.pos.x-a.x)>15||Math.abs(c.pos.z-a.z)>15)continue;
        limit=Math.min(limit,this.obstacle(c.pos,c.cabin?2.42:2.28,c.cabin?-5.98:-4.82-c.drop,-1.92),
          this.obstacle(c.pos,.65,-2.54,.58));
      }
    }
    for(let i=1;i<8;i++){
      const t=i/8;
      const ground=this.terrain.getHeight(lerp(a.x,b.x,t),lerp(a.z,b.z,t));
      if(lerp(a.y,b.y,t)<ground+.48)return Math.min(limit,t-.125);
    }
    return limit;
  }

  private obstacle(p:THREE.Vector3,radius:number,bottom:number,top:number) {
    const a=this.target,b=this.eye;
    const u=a.x-p.x,v=a.z-p.z,dx=b.x-a.x,dz=b.z-a.z;
    const l=dx*dx+dz*dz;
    const k=u*dx+v*dz;
    const d=k*k-l*(u*u+v*v-radius*radius);
    if(d<=0)return 1;
    const distance=Math.sqrt(d);
    const enter=Math.max(0,(-k-distance)/l), exit=Math.min(1,(-k+distance)/l);
    if(enter>exit)return 1;
    const y0=lerp(a.y,b.y,enter)-p.y,y1=lerp(a.y,b.y,exit)-p.y;
    if(Math.min(y0,y1)>top||Math.max(y0,y1)<bottom)return 1;
    return enter;
  }
}
