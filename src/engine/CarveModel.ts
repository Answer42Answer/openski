import { MathUtils, type Vector3 } from 'three';

export const G = 9.81;
export type SnowSurface = 'groomed' | 'powder' | 'scraped' | 'ice';
// Effective lateral support in multiples of the normal load. A cut edge
// can support much more force than a base sliding sideways.
const support = { groomed: 1.43, powder: .64, scraped: .82, ice: .38 };
const wax = { groomed: .014, powder: .045, scraped: .012, ice: .010 };
const penetrationDepth = { groomed: .027, powder: .066, scraped: .027, ice: .004 };
const radians = Math.PI / 180;
const {clamp, smoothstep} = MathUtils;

/** Sample smooth stick travel on the same clock at every display rate.
 * The four physics ticks interpolate the latest 30 Hz sample. Sudden
 * flicks go straight to the steering response so even short taps register. */
export class SteeringSamples {
  private phase = 0;
  private from = 0;
  private to = 0;

  reset() {
    this.phase = this.from = this.to = 0;
  }

  tick(stick: number) {
    if (Math.abs(stick-this.to) > .11) this.from = this.to = stick;
    if (this.phase === 0) {
      this.from = this.to;
      this.to = stick;
    }
    const value = MathUtils.lerp(this.from,this.to,(this.phase+1)*.25);
    this.phase = (this.phase+1)%4;
    return value;
  }
}

/** Critically damped near the target. At larger offsets the spring
 * torque saturates smoothly. No clamping of velocity or displacement. */
class Response {
  velocity = 0;

  step(dt: number, current: number, target: number, frequency: number, limit: number) {
    const linear = .5*frequency*(target-current);
    const speed = linear/Math.sqrt(1+(linear/limit)**2);
    this.velocity += (speed-this.velocity)*(1-Math.exp(-2*frequency*dt));
    return current+this.velocity*dt;
  }
}

/** Ground dynamics in the horizontal track frame. Positive bank is right.
 * Heading is the equipment yaw. Heading + slip is the direction of motion. */
export class CarveModel {
  surface: SnowSurface = 'groomed';
  surfaceOverride?: SnowSurface;
  sidecut = 8.5;
  edgeRad = 0;
  inclination = 0;
  slip = 0;
  load = 1;
  transfer = 0;
  curvature = 0;
  skidding = false;
  locked = false;
  // A controlled brushed turn can still link into the next turn even
  // when a fully locked edge would exceed the lateral force budget.
  linking = false;
  private request = 0;
  private readonly input = new Response();
  private readonly body = new Response();
  private readonly blade = new Response();
  private readonly drift = new Response();
  private readonly stop = new Response();
  private brake = 0;
  private stopSide = 1;

  reset() {
    this.stopSide = 1;
    this.input.velocity = this.body.velocity = this.blade.velocity = this.drift.velocity = this.stop.velocity = 0;
    this.brake = this.request = this.edgeRad = this.inclination = this.slip = 0;
    this.curvature = this.transfer = 0;
    this.load = 1;
    this.linking = this.locked = this.skidding = false;
  }

  step(dt: number, v: Vector3, normal: Vector3, heading: number, ski: boolean,
       steer: number, brake: number, tuck: boolean, powder: number,
       freestyle: boolean, pressing: boolean, switched: boolean) {
    const speed = Math.hypot(v.x, v.z);
    const track = heading + this.slip;
    const fx = -Math.sin(track), fz = -Math.cos(track);
    const ny = Math.max(.3, normal.y);
    const down = normal.x * fx + normal.z * fz;
    const cross = normal.z * fx - normal.x * fz;
    // Surface is inferred from piste coverage and grade. No surveyed ice map.
    const base = this.surfaceOverride ?? (ny < .77 ? 'ice' : ny < .85 ? 'scraped' : 'groomed');
    // Blend the inferred grip through grade bands. A binary surface
    // switch on a roll-over used to kick the skid angle several degrees.
    const scraped = this.surfaceOverride ? 0 : 1-smoothstep(ny,.825,.875);
    const ice = this.surfaceOverride ? 0 : 1-smoothstep(ny,.745,.795);
    const dry = this.surfaceOverride ?? 'groomed';
    const gripBase = MathUtils.lerp(MathUtils.lerp(support[dry],support.scraped,scraped),support.ice,ice);
    // Interpolate physical properties across the piste boundary.
    const deep = this.surfaceOverride ? 0 : smoothstep(powder,.12,.88);
    const snow = this.surface = deep>.5 ? 'powder' : base;
    const strength = MathUtils.lerp(gripBase,support.powder,deep);
    // When planing, less of the base ploughs through loose snow.
    const planing = deep*smoothstep(speed,6,16);
    const friction = MathUtils.lerp(wax[base],wax.powder,deep)-.016*planing;
    this.sidecut = ski ? 15.5 : 8.5;

    this.brake = this.stop.step(dt,this.brake,brake,23,6);
    brake = this.brake;
    const target = pressing ? 0 : -steer;
    this.request = this.input.step(dt,this.request,target,32,14);
    const amount = Math.abs(this.request);
    const side = Math.sign(this.request);
    if (brake < .02 && amount > .18) this.stopSide = side;
    else if (brake < .02 && amount < .01) this.stopSide = switched ? -1 : 1;

    // Full sidecut at speed would require several g even on a flat board.
    // Limit how much running length engages, then feather the edge. Demand
    // and available side force are both in g, in the horizontal track frame.
    const bite = smoothstep(speed,.2,3)*(1 - .86*brake);
    const steep = smoothstep(1-ny,.02,.14);
    const commit = smoothstep(amount,.82,1);
    const envelope = (1.04 + .18*steep + (tuck ? .14 : 0) + .06*commit)*(.60+.40*amount);
    const fast = smoothstep(speed, ski ? 9 : 6, 18);
    const request = amount*((ski ? 52 : 48) - fast*18 + 5*steep)*radians;
    const angulation = (ski ? 25 : 15)*radians;
    const penetration = MathUtils.lerp(penetrationDepth[base],penetrationDepth.powder,deep);
    const edge = Math.abs(this.edgeRad);
    const radius = this.sidecut*Math.cos(edge)*(1-penetration*Math.sin(edge));
    const cut = speed*speed / (G*radius);
    const demand = Math.min(envelope, amount*speed/8, speed*.079);
    const engagement = bite*Math.min(1,demand/Math.max(.001,cut));
    const pivot = commit*(freestyle ? .32 : .08)*Math.max(0,demand-cut);
    const wanted = Math.min(envelope, cut*engagement + pivot*bite);
    // When unweighted, gravity can pull the bases back toward the fall line.
    const hold = smoothstep(amount,.07,.46);
    const drift = (1-hold)*smoothstep(speed,1,5)*(1-brake);
    const gravity = cross*(hold+drift);
    const grip = strength*ny*(freestyle ? .87 : 1);
    // In a brushed turn the downhill component also turns the track.
    // Carry it through a transition instead of pinning the skis across
    // the hill until the rider explicitly steers downhill.
    const braced = engagement*(1-this.transfer);
    const force = side*wanted - cross*hold*braced;
    const excess = Math.max(0,Math.abs(force)-grip);
    const goal = Math.atan(clamp(force,-grip,grip)/ny);
    // Carry momentum across the bases. The legs unload as the centre of
    // mass passes through vertical, with no discrete edge-change trigger.
    this.inclination = this.body.step(dt,this.inclination,goal,17,2.49-.18*powder);
    this.transfer = smoothstep(Math.abs(this.body.velocity),.32,1.8)
      *(1-smoothstep(Math.abs(this.inclination),.04,.47));
    const available = Math.min(angulation,.05+.17*wanted);
    const trim = clamp(request-side*goal,-.07,available);
    // Lead the centre of mass slightly with the ankles. Release trim
    // on the old edge before loading the new one.
    const tracking = smoothstep(side*this.inclination,0,.32);
    const roll = (this.inclination + .084*this.body.velocity + side*trim*tracking)*(1-brake)
      + this.stopSide*.38*brake;
    this.edgeRad = this.blade.step(dt,this.edgeRad,roll,32,4.2);
    const lean = Math.tan(this.inclination);
    this.curvature = (lean*ny+gravity)*G / Math.max(1,speed*speed);
    this.load = (1 - .67*this.transfer)*Math.hypot(1,lean);

    // A light brushed turn needs only a few degrees of drift. Large skid
    // angles require an intentional pivot, lost grip or a hockey stop.
    const skid = Math.min(.72, (1-engagement)*.13*hold + (.5-.18*planing)*excess/grip + pivot + .046*commit*bite);
    const slipGoal = this.stopSide*brake*1.28 + side*skid*tracking*(1-brake);
    this.slip = this.drift.step(dt,this.slip,slipGoal,20,5.4);
    const sideways = Math.abs(Math.sin(this.slip));
    this.skidding = excess > .001 || pivot > 0 || sideways > .045 || brake > .01;
    this.locked = engagement > .995 && !this.skidding && Math.abs(this.curvature*radius-side)<.06
      && Math.abs(Math.abs(this.edgeRad)-edge)<.01 && hold===1;

    this.linking = this.locked || (hold===1 && sideways<.115 && excess===0 && commit===0
      && brake<.01 && !pressing && this.transfer===0);

    // Only a broad skid ploughs snow. A loaded edge and a few degrees
    // of controlled drift have nearly the same resistance as a glide.
    const scrape = Math.max(0,sideways-.125);
    const drag = tuck ? .00165+.0024*smoothstep(speed,26,32)
      : .00235+.0081*smoothstep(speed,17,23);
    const resistance = G*ny*(friction+.002*engagement+scrape*scrape*(snow==='ice'?.46:1.53))
      + drag*speed*speed;
    // Simulate the rider working through shallow traverses. Fade this
    // assist out on climbs, when braking and once the skis are gliding.
    const work = pressing ? 0 : (1-brake)*smoothstep(down,-.16,.01);
    const push = tuck ? work*(switched ? 2.6 : ski ? 4.5 : 4.25)*(1-smoothstep(speed,14,29))
      : work*smoothstep(speed,2,5)*(1-smoothstep(speed,11,19))*smoothstep(1-ny,0,.00008)*1.55;
    // Return energy from leg extension during linked turns.
    const pump = this.transfer*2.15*(1-smoothstep(speed,14,19))*(1-brake)*smoothstep(speed,1,4);
    const next = Math.max(0, speed + (G*ny*down + push + pump - resistance)*dt);
    const shuffle = this.request*(1-smoothstep(speed,.3,3))*1.26;
    const yaw = track - (this.curvature * (speed+next)*.5 + shuffle)*dt;
    v.x = -Math.sin(yaw) * next;
    v.z = -Math.cos(yaw) * next;
    return yaw - this.slip;
  }
}
