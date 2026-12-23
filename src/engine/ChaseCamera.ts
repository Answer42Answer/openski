import { VerticalTravel } from './VerticalTravel';
import * as THREE from 'three';
import { chaseBoom, constrainBoom } from './ChaseBoom';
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

  pan(track: number, dt: number, snap: boolean, chase: boolean) {
    const rate=chase ? 7.5 : 19;
    const d=track-this.value;
    let error=Math.atan2(Math.sin(d),Math.cos(d));
    if(chase && !snap) {
      // A net or stall can change travel direction faster than a turn.
      // For the three-pole filter a' = 3k(k²*error/3 - k*v - a).
      // Limit the speed and acceleration it requests, preserving its
      // usual soft response and continuity of the actual camera motion.
      const speed=clamp(rate*error/3,-1.12,1.12);
      const accel=clamp(rate*(speed-this.speed),-2.38,2.38);
      error=3*(this.speed+accel/rate)/rate;
    }
    return this.step(this.value+error,rate,dt,snap);
  }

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

  step(target: THREE.Vector3, velocity: THREE.Vector3, rate: number, dt: number, snap: boolean) {
    // Compensate the three poles' group delay for constant velocity travel.
    const lead = snap ? 0 : 3/rate - dt*.5;
    return this.value.set(
      this.x.step(target.x+velocity.x*lead,rate,dt,snap,velocity.x),
      this.y.step(target.y+velocity.y*lead,rate,dt,snap,velocity.y),
      this.z.step(target.z+velocity.z*lead,rate,dt,snap,velocity.z));
  }
}

export class ChaseCamera {
  private readonly eye = new FollowPoint();
  private readonly focus = new FollowPoint();
  private readonly fov = new Damper();
  private readonly suspension = new VerticalTravel();
  private readonly sightline = new VerticalTravel();
  private readonly yaw = new Damper();
  private readonly grade = new Damper();
  private readonly netRise = new Damper();
  private readonly anchor = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly previous = new THREE.Vector3();
  private clearance = 0;
  private snap = true;
  readonly roll = 0;

  reset() {
    this.snap = true;
    this.clearance = 0;
  }

  update(scene: Scene, camera: THREE.PerspectiveCamera, mode: CameraMode, dt: number,
         time: number, orbit: number, pitch: number, showcase: number, motion: number,
         trail?: string, compact = false) {
    const { physics:p, terrain } = scene;
    const { pos, heading, inclination, slip } = p.render;
    const speed = Math.hypot(p.vel.x,p.vel.z);
    const fast = smoothstep(speed,2,21);
    const chute = p.isOnJumpInrun();
    const snap = this.snap || this.previous.distanceToSquared(pos)>64;
    const n = p.getJumpInrunNormal(this.normal) ?? p.surface.getNormal(pos.x,pos.z,this.normal,compact ? 2 : 3);
    const flying = (p.airborne && !p.coastingAir) || p.butter.hop>0;
    const turn = flying || chute ? 0 : Math.tanh(inclination*1.55);
    // Follow the travel direction through a skid. Three poles at 7.5/s
    // give 0.4 s of yaw follow without a step in acceleration.
    const pan = this.yaw.pan(heading+slip,dt,snap,mode==='third');
    const show = mode==='third' ? smoothstep(showcase,0,.65) : 0;
    const fx = -Math.sin(pan), fz = -Math.cos(pan);
    const incline = flying ? clamp(p.vel.y/Math.max(6,speed),-.55,.22)*.48
      : clamp(-(n.x*fx+n.z*fz)/Math.max(.3,n.y),-.88,.6);
    // Keep a portion of the horizon level as the slope rolls away.
    // The terrain guard still wins on a sudden steep pitch behind us.
    const grade = this.grade.step(mode==='third' ? .76*incline : incline,8,dt,snap);
    const dip = p.landingImpact*.09*motion;
    const eye = this.target, aim = this.aim;
    const first = mode==='first', cinema = mode==='cinema', filmer = mode==='filmer';
    const drive = smoothstep(speed,0,25)*Math.min(1,motion/.35)*(1-show);
    const width = this.fov.step(drive,5.5,dt,snap || motion===0);
    let baseFov = 54;
    if (first) {
      if (dt===0) {
        eye.copy(pos);
        eye.y += 1.6;
      } else scene.character.getHeadWorldPosition(eye);
      eye.y += .06-dip;
      aim.copy(eye);
      aim.x += fx*20-fz*turn*2.4;
      aim.z += fz*20+fx*turn*2.4;
      aim.y += grade*20-4;
      baseFov = 88;
    } else {
      if (mode==='third') {
        const azimuth = pan+lerp(orbit,2.32,show);
        // The rendered feet trail the fixed state by one tick. Leave
        // room for that travel, including its vertical part on steeps.
        const radius = lerp(5.42-.43*width,3.56,show);
        // The rider reaches a fence before the trailing eye does. Start
        // clearing the web early and hold the reserve until the boom passes.
        const web = scene.collisions.nearFence(pos.x,pos.z,3.5)
          || scene.collisions.nearFence(pos.x-4*fx,pos.z-4*fz,3);
        const lift = this.netRise.step(web ? .4 : 0,9,dt,snap);
        const height = lerp(1.51+.07*fast+lift+pitch*1.9,1.22,show)-dip-p.ollieCharge*.09;
        chaseBoom(p.surface.camera,pos,eye,aim,azimuth,radius,height,grade,show,p.fall.down,flying || chute,width);
        baseFov = lerp(54,50,show);
      } else {
        const azimuth = cinema ? Math.sin(time*.28)*.72+.78 : 2.54+orbit;
        const distance = cinema ? 10 : 3.25;
        const height = cinema ? 5.8 : 1.28+pitch*1.8;
        const behind = distance*Math.cos(azimuth), across = distance*Math.sin(azimuth);
        eye.x = pos.x-fx*behind-fz*across;
        eye.z = pos.z-fz*behind+fx*across;
        eye.y = pos.y+height-behind*grade-dip-p.ollieCharge*.09;
        const look = cinema ? 2.2 : 0;
        const inside = turn*(filmer ? .28 : .74);
        aim.x = pos.x+fx*look-fz*inside;
        aim.z = pos.z+fz*look+fx*inside;
        aim.y = pos.y + (filmer ? .88 : 1.04) + grade*look - .32*p.fall.down;
        baseFov = cinema ? 53 : 51;
      }
      eye.y = Math.max(eye.y,this.floor(scene,eye,pos,trail,cinema));
      this.anchor.copy(pos);
      this.anchor.y += 1.12;
      scene.collisions.clipCamera(this.anchor,eye);
      this.clearance = Math.max(scene.crowd.cameraRise(eye,camera.near),this.clearance*Math.exp(-dt*5.8));
      eye.y += this.clearance;
    }
    const vel = snap || dt<=0 ? this.velocity.copy(p.vel)
      : this.velocity.subVectors(pos,this.previous).multiplyScalar(1/dt);
    // A fresh spawn has no measured vertical velocity yet.
    if (snap && !flying && mode==='third') vel.y=-(n.x*vel.x+n.z*vel.z)/Math.max(.3,n.y);
    this.previous.copy(pos);
    this.snap = (first || snap) && dt===0;
    // Match the pursuit filters on both ends of the sight line.
    // A bump then moves the camera without pitching the horizon.
    const rate = cinema ? 13 : first ? 53 : 24;
    camera.position.copy(this.eye.step(eye,vel,rate,dt,snap));
    const look = this.focus.step(aim,vel,first ? 40 : rate,dt,snap);
    if(mode==='third' && !show && !flying && !chute && Math.abs(pitch)<.001 && !p.coastingAir) {
      constrainBoom(p.surface.camera,p.pos,camera.position,look);
    }
    const follow = mode==='third' && !show && !chute && !flying;
    const blend=smoothstep(p.absorption,0,.42);
    // Reserve clearance while forward travel is arrested by a collision.
    // Track less of the ballistic lift than the rider. On a fast descent
    // start rounding out the camera path before the boots make contact.
    const approach=p.coastingAir ? smoothstep(-p.vel.y,8,12) : 0;
    const reserve=blend*(p.terrainContact ? .075-.14*p.airHeight+.21*approach : .155);
    const height = this.suspension.follow(camera.position.y+reserve,dt,p.terrainContact?7:5.6,blend,snap || !follow);
    if (follow) {
      // Keep the eye's inertia through the change of support at a landing.
      // Correct boom length horizontally, without putting the kick back in Y.
      const dy = height-camera.position.y;
      camera.position.y=height;
      look.y-=.28*dy;
      const offset=this.target.subVectors(camera.position,p.pos);
      const radius=clamp(offset.length(),5.01,6.09);
      const run=Math.hypot(offset.x,offset.z);
      if(run>.01){
        offset.y=0;
        offset.multiplyScalar(Math.sqrt(Math.max(.01,radius*radius-(height-p.pos.y)**2))/run-1);
        camera.position.add(offset);
        look.add(offset);
      }
    }
    if (!first) {
      // Guard the actual damped camera against a sudden building or ridge.
      scene.collisions.clipCamera(this.anchor,camera.position);
      camera.position.y = Math.max(camera.position.y,this.floor(scene,camera.position,pos,trail,cinema)-.18);
    }
    // Only the final near-plane safety guard sees individual pillows.
    const safety=terrain.getHeight(camera.position.x,camera.position.z)+Math.min(camera.near,.85)+.12;
    camera.position.y = Math.max(camera.position.y,safety);
    // Re-engaging the grounded boom must not kick the horizon either.
    // Filter the elevation of the ray, leaving yaw and clearance alone.
    const span=Math.hypot(look.x-camera.position.x,look.z-camera.position.z);
    const slope=Math.atan2(look.y-camera.position.y,span);
    const elevation=this.sightline.follow(slope,dt,10,blend,snap || !follow);
    if(follow && blend>0 && span>.01)look.y=camera.position.y+span*Math.tan(elevation);
    camera.lookAt(look);
    camera.fov = baseFov + (mode==='third' ? 12 : 7*motion)*width;
    camera.updateProjectionMatrix();
  }

  private floor(scene: Scene, eye: THREE.Vector3, pos: THREE.Vector3, trail: string|undefined, cinema: boolean) {
    const x = (pos.x+eye.x)*.5, z = (pos.z+eye.z)*.5;
    const hills = scene.skiJumps.hills.length;
    const end = hills ? scene.skiJumps.queryInrun(eye.x,eye.z,trail) : null;
    const mid = hills ? scene.skiJumps.queryInrun(x,z,trail) : null;
    return Math.max(scene.physics.surface.camera.getHeight(eye.x,eye.z)+(cinema ? 3.2 : .98),
      scene.physics.surface.camera.getHeight(x,z)+.78, end ? end.deckY+1.48 : -Infinity,mid ? mid.deckY+1.18 : -Infinity);
  }
}
