import { MathUtils, Vector3 } from 'three';
import type { SkiTelemetry } from '../types';
import type { TerrainField } from './TerrainField';
import type { AnimInput } from './SkiCharacterRig';
import type { SkiPhysics, ControlInput } from './SkiPhysics';

/** Previous fixed state, then the interpolated frame consumed by rig and camera. */
export class RideFrame {
  surface?: SkiPhysics['surface'];
  readonly pos = new Vector3();
  heading = 0;
  edgeRad = 0;
  inclination = 0;
  transfer = 0;
  load = 1;
  netLoad = 0;
  corduroy = 0;
  coastingAir = false;
  absorption = 0;
  terrainContact = false;
  slip = 0;
  private hop = 0;

  sample(p: SkiPhysics, alpha = 1, from: RideFrame = this) {
    this.pos.lerpVectors(from.pos,p.pos,alpha);
    // Keep the contact solver and the press controller on the same hop.
    this.pos.y += (p.butter.hop-from.hop)*(1-alpha);
    this.hop = p.butter.hop;
    const d = p.headingRad - from.heading;
    this.heading = alpha === 1 ? p.headingRad : from.heading + alpha*Math.atan2(Math.sin(d),Math.cos(d));
    const c = p.carve;
    this.edgeRad = MathUtils.lerp(from.edgeRad,c.edgeRad,alpha);
    this.inclination = MathUtils.lerp(from.inclination,c.inclination,alpha);
    this.transfer = MathUtils.lerp(from.transfer,c.transfer,alpha);
    this.load = MathUtils.lerp(from.load,c.load,alpha);
    this.netLoad = MathUtils.lerp(from.netLoad,p.netLoad,alpha);
    this.slip = MathUtils.lerp(from.slip,c.slip,alpha);
  }

  private readonly normal = new Vector3();
  private readonly input = {} as AnimInput;
  private direction = 0;
  private yaw = 0;
  private yawSpeed = 0;

  // A padded mast can redirect travel in one tick. Let the deck skid
  // into that direction instead of snapping the body across the slope.
  private impactYaw(dt:number) {
    if(!this.absorption || this.terrainContact || !dt) {
      this.yawSpeed=0;
      return this.yaw=this.direction=this.heading;
    }
    const turn=this.heading-this.direction;
    this.direction+=Math.atan2(Math.sin(turn),Math.cos(turn));
    const k=16,lag=this.yaw-this.direction,b=this.yawSpeed+k*lag,e=Math.exp(-k*dt);
    this.yawSpeed=(this.yawSpeed-k*b*dt)*e;
    this.yaw=this.direction+(lag+b*dt)*e;
    return MathUtils.lerp(this.direction,this.yaw,MathUtils.smoothstep(this.absorption,0,.4));
  }

  pose(p: SkiPhysics, ground: TerrainField, keys: ControlInput, t: SkiTelemetry, dt: number,
       elapsed: number, trafficYaw: number) {
    const a = this.input;
    this.surface = p.surface;
    this.coastingAir = p.coastingAir;
    this.absorption = p.absorption;
    this.terrainContact = p.terrainContact && !p.braced;
    a.frame = this;
    a.fall = p.fall;
    a.dt = dt;
    a.elapsed = elapsed;
    a.speedMs = Math.hypot(p.vel.x,p.vel.z);
    a.verticalVel = p.vel.y;
    a.slopeChangeRate = p.lastSlopeChangeRate;
    a.trafficYaw = trafficYaw;
    a.edgeAngle = MathUtils.clamp(this.edgeRad/1.06,-1,1);
    const analog = keys.analogSteer ?? 0;
    a.steerInput = Math.abs(analog) > .02 ? analog : (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    a.tucking = t.tucking;
    a.braking = t.brakingIntensity;
    a.ollieCharge = p.ollieCharge;
    a.technique = p.technique;
    a.airborne = p.airborne;
    a.airHeight = p.airHeight;
    a.airTime = p.airTime;
    a.airFlipPitch = p.airFlipPitch;
    a.airSpinYaw = p.airSpinYaw;
    a.grabbing = p.grabbing;
    a.grabVariant = p.grabVariant;
    a.grinding = p.grinding;
    a.butter = p.butter;
    a.buttering = p.buttering;
    a.butterSpinYaw = p.butterSpinYaw;
    a.butterVariant = p.butterVariant;
    a.butterProgress = p.butterProgress;
    a.butterDir = p.butterDir;
    a.wipedOut = p.wipedOut;
    a.wipeoutTime = p.wipeoutTime;
    a.landingImpact = p.landingImpact;
    a.powderDepth = p.powderDepth;
    const chute = p.getJumpInrunNormal(this.normal);
    a.slopeNormal = chute ?? p.surface.getNormal(this.pos.x,this.pos.z,this.normal,1.4);
    a.ground = chute ? undefined : ground;
    a.headingRad = this.impactYaw(dt);
    a.preferredStance = p.preferredStance;
    a.ridingSwitch = p.ridingSwitch;
    return a;
  }
}
