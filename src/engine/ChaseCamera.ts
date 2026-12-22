import * as THREE from 'three';
import type { SkiEngine } from './SkiEngine';
import type { CameraMode } from '../types';

type Scene = Pick<SkiEngine,'physics'|'terrain'|'skiJumps'|'character'|'collisions'|'crowd'>;
const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Exact critically damped third-order response to a held target.
 * A step changes jerk, preserving position, velocity and acceleration. */
class Damper {
  value = 0;
  private speed = 0;
  private acceleration = 0;

  step(goal: number, rate: number, dt: number, snap: boolean, velocity=0) {
    if (snap) {
      this.speed = velocity;
      this.acceleration = 0;
      return this.value = goal;
    }
    const a = this.value - goal;
    const b = this.speed + rate*a;
    const c = .5*(this.acceleration + rate*(this.speed + b));
    const e = Math.exp(-rate*dt);
    const x = a + (b+c*dt)*dt;
    const v = b+2*c*dt-rate*x;
    this.speed = v*e;
    this.acceleration = (2*c-rate*(v+b+2*c*dt))*e;
    return this.value = goal+x*e;
  }
}

class FollowPoint {
  private readonly x = new Damper();
  private readonly y = new Damper();
  private readonly z = new Damper();
  readonly value = new THREE.Vector3();

  step(target: THREE.Vector3, velocity: THREE.Vector3, rate: number, dt: number, snap: boolean, vertical = rate) {
    // Compensate the three poles' group delay for constant velocity travel.
    const lead = snap ? 0 : 3/rate - dt*.5;
    return this.value.set(
      this.x.step(target.x+velocity.x*lead,rate,dt,snap,velocity.x),
      this.y.step(target.y+velocity.y*lead,vertical,dt,snap,velocity.y),
      this.z.step(target.z+velocity.z*lead,rate,dt,snap,velocity.z));
  }
}

export class ChaseCamera {
  private readonly eye = new FollowPoint();
  private readonly focus = new FollowPoint();
  private readonly fov = new Damper();
  private readonly bank = new Damper();
  private readonly yaw = new Damper();
  private readonly grade = new Damper();
  private readonly anchor = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly previous = new THREE.Vector3();
  private clearance = 0;
  private snap = true;
  get roll() { return this.bank.value; }

  reset() {
    this.snap = true;
    this.clearance = 0;
  }

  update(scene: Scene, camera: THREE.PerspectiveCamera, mode: CameraMode, dt: number,
         time: number, orbit: number, pitch: number, showcase: number, motion: number,
         trail?: string, compact = false) {
    const { physics:p, terrain, skiJumps } = scene;
    const { pos, heading, inclination, slip } = p.render;
    const speed = Math.hypot(p.vel.x,p.vel.z);
    const fast = smoothstep(speed,2,21);
    const chute = p.isOnJumpInrun();
    const snap = this.snap || this.previous.distanceToSquared(pos)>64;
    const n = p.getJumpInrunNormal(this.normal) ?? terrain.getNormal(pos.x,pos.z,this.normal,compact ? 2 : 3);
    const steep = smoothstep(1-n.y,.01,.19);
    const flying = p.airborne || p.butter.hop>0;
    const turn = flying || chute ? 0 : Math.tanh(inclination*1.55);
    // Follow the travel direction through a skid. Three poles at 7.5/s
    // give 0.4 s of yaw follow without a step in acceleration.
    const track = heading + slip;
    const diff = track - this.yaw.value;
    const pan = this.yaw.step(this.yaw.value+Math.atan2(Math.sin(diff),Math.cos(diff)),mode==='third' ? 7.5 : 19,dt,snap);
    const show = mode==='third' ? smoothstep(showcase,0,.65) : 0;
    const fx = -Math.sin(pan), fz = -Math.cos(pan);
    const incline = flying ? clamp(p.vel.y/Math.max(6,speed),-.55,.22)*.48
      : clamp(-(n.x*fx+n.z*fz)/Math.max(.3,n.y),-.88,.6);
    // Keep a portion of the horizon level as the slope rolls away.
    // The terrain guard still wins on a sudden steep pitch behind us.
    const grade = this.grade.step(mode==='third' ? .76*incline : incline,8,dt,snap);
    const dip = p.landingImpact*.09*motion;
    const chase = mode==='third' ? (1-show)*Math.max(0,Math.cos(orbit)) : 0;
    const shake = compact || flying ? 0 : smoothstep(motion,.5,1)*.012*Math.tanh(p.lastSlopeChangeRate*.1)*fast;
    const eye = this.target, aim = this.aim;
    const first = mode==='first', cinema = mode==='cinema', filmer = mode==='filmer';
    let baseFov = 55;
    if (first) {
      if (dt===0) {
        eye.copy(pos);
        eye.y += 1.6;
      } else scene.character.getHeadWorldPosition(eye);
      eye.y += .06-dip+shake;
      aim.copy(eye);
      aim.x += fx*20-fz*turn*2.4;
      aim.z += fz*20+fx*turn*2.4;
      aim.y += grade*20-4;
      baseFov = 88;
    } else {
      const azimuth = cinema ? Math.sin(time*.28)*.72+.78 : filmer ? 2.54+orbit : lerp(orbit,2.32,show);
      const distance = cinema ? 10 : filmer ? 3.25 : lerp(5.06+.68*fast,3.35,show);
      const height = cinema ? 5.8 : filmer ? 1.28+pitch*1.8 :
        lerp(2.06+.09*fast+pitch*1.9,1.22,show);
      const behind = distance*Math.cos(azimuth), across = distance*Math.sin(azimuth);
      eye.x = pos.x-fx*behind-fz*across;
      eye.z = pos.z-fz*behind+fx*across;
      eye.y = pos.y+height-behind*grade-dip+shake-p.ollieCharge*.09;
      const look = cinema ? 2.2 : filmer ? 0 : (1.55+fast*1.55+.48*steep)*chase;
      const inside = turn*(filmer ? .28 : cinema ? .74 : 0);
      aim.x = pos.x+fx*look-fz*inside;
      aim.z = pos.z+fz*look+fx*inside;
      aim.y = pos.y + (filmer ? .88 : 1.04) + grade*look - .32*p.fall.down;
      baseFov = cinema ? 53 : filmer ? 51 : lerp(55,50,show);
      eye.y = Math.max(eye.y,this.floor(scene,eye,pos,trail,cinema));
      this.anchor.copy(pos);
      this.anchor.y += 1.12;
      scene.collisions.clipCamera(this.anchor,eye);
      this.clearance = Math.max(scene.crowd.cameraRise(eye,camera.near),this.clearance*Math.exp(-dt*5.8));
      eye.y += this.clearance;
    }
    const vel = snap || dt<=0 ? this.velocity.copy(p.vel)
      : this.velocity.subVectors(pos,this.previous).multiplyScalar(1/dt);
    this.previous.copy(pos);
    this.snap = first && dt===0;
    // Match the pursuit filters on both ends of the sight line.
    // A bump then moves the camera without pitching the horizon.
    const rate = cinema ? 13 : first ? 53 : 24;
    const vertical = mode==='third' ? 16 : rate;
    camera.position.copy(this.eye.step(eye,vel,rate,dt,snap,vertical));
    if (!first) {
      // Guard the actual damped camera against a sudden building or ridge.
      scene.collisions.clipCamera(this.anchor,camera.position);
      camera.position.y = Math.max(camera.position.y,this.floor(scene,camera.position,pos,trail,cinema)-.18);
    }
    camera.lookAt(this.focus.step(aim,vel,first ? 40 : rate,dt,snap,vertical));
    const roll = -turn*motion*THREE.MathUtils.degToRad(2.7)*(1-show)*(filmer || cinema ? .42 : 1);
    camera.rotateZ(this.bank.step(roll,10,dt,snap || motion===0));
    const widen = 7*fast*(1-show);
    camera.fov = this.fov.step(baseFov + motion*widen,9,dt,snap || motion===0);
    camera.updateProjectionMatrix();
  }

  private floor(scene: Scene, eye: THREE.Vector3, pos: THREE.Vector3, trail: string|undefined, cinema: boolean) {
    const x = (pos.x+eye.x)*.5, z = (pos.z+eye.z)*.5;
    const hills = scene.skiJumps.hills.length;
    const end = hills ? scene.skiJumps.queryInrun(eye.x,eye.z,trail) : null;
    const mid = hills ? scene.skiJumps.queryInrun(x,z,trail) : null;
    return Math.max(scene.terrain.getHeight(eye.x,eye.z)+(cinema ? 3.2 : .98),
      scene.terrain.getHeight(x,z)+.78, end ? end.deckY+1.48 : -Infinity,mid ? mid.deckY+1.18 : -Infinity);
  }
}
