import { MathUtils, type Vector3 } from 'three';

export const G = 9.81;
export type SnowSurface = 'groomed' | 'powder' | 'scraped' | 'ice';
// Effective lateral support in multiples of the normal load. A cut edge
// can support much more force than a base sliding sideways.
const support = { groomed: 1.43, powder: .64, scraped: .82, ice: .38 };
const wax = { groomed: .014, powder: .045, scraped: .012, ice: .010 };
const radians = Math.PI / 180;
const {clamp, smoothstep} = MathUtils;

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
  private lastSide = 0;
  private brake = 0;
  private stopSide = 1;

  reset() {
    this.stopSide = 1;
    this.brake = this.request = this.lastSide = this.edgeRad = this.inclination = this.slip = 0;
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
    const snow = this.surface = this.surfaceOverride ?? (powder > .48 ? 'powder'
      : ny < .77 ? 'ice' : ny < .85 ? 'scraped' : 'groomed');
    this.sidecut = ski ? 15.5 : 8.5;

    this.brake += clamp(brake-this.brake,-dt*5,dt*5);
    brake = this.brake;
    const target = pressing ? 0 : -steer;
    const rate = (ski ? 3.4 : 3.05) * (1 - .18 * powder);
    this.request += clamp(target - this.request, -dt*rate, dt*rate);
    if (pressing) this.request = 0;
    const amount = Math.abs(this.request);
    const side = Math.sign(this.request);
    this.transfer = Math.max(0, this.transfer - dt * 4.5);
    if (amount > .025 && side !== this.lastSide) {
      if (this.lastSide) this.transfer = 1;
      this.lastSide = 0;
    }
    // Arm another transfer only after loading the new edge.
    if (amount > .18) this.lastSide = side;
    if (brake < .02) this.stopSide = this.lastSide || (switched ? -1 : 1);

    // Full sidecut at speed would require several g even on a flat board.
    // Limit how much running length engages, then feather the edge. Demand
    // and available side force are both in g, in the horizontal track frame.
    const bite = (1 - .68*this.transfer)*smoothstep(speed,.2,3)*(1 - .86*brake);
    const steep = smoothstep(1-ny,.02,.14);
    const commit = smoothstep(amount,.82,1);
    const envelope = (1.04 + .18*steep + (tuck ? .14 : 0) + .06*commit)*(.60+.40*amount);
    const fast = smoothstep(speed, ski ? 9 : 6, 18);
    const request = amount*((ski ? 52 : 48) - fast*18 + 5*steep)*radians;
    const angulation = (ski ? 25 : 15)*radians;
    const penetration = snow === 'powder' ? .066 : snow === 'ice' ? .004 : .027;
    const edge = Math.abs(this.edgeRad);
    const radius = this.sidecut*Math.cos(edge)*(1-penetration*Math.sin(edge));
    const cut = speed*speed / (G*radius);
    const demand = Math.min(envelope, amount*speed/8);
    const engagement = bite*Math.min(1,demand/Math.max(.001,cut));
    const pivot = commit*(freestyle ? .32 : .11)*Math.max(0,demand-cut);
    const wanted = Math.min(envelope, cut*engagement + pivot*bite);
    // When unweighted, gravity can pull the bases back toward the fall line.
    const hold = smoothstep(amount,.08,.5);
    const drift = (1-hold)*smoothstep(speed,1,5)*(1-brake);
    const gravity = cross*(hold+drift);
    const grip = support[snow]*ny*(freestyle ? .87 : 1);
    const force = side*wanted - cross*hold;
    const excess = Math.max(0,Math.abs(force)-grip);
    const goal = Math.atan(clamp(force,-grip,grip)/ny);
    this.inclination += clamp(goal-this.inclination,-4.9*dt,4.9*dt);
    // Keep the supporting edge under the shins even when only a
    // fraction of the sidecut is engaged.
    const available = Math.min(angulation,.05+.17*wanted);
    const trim = clamp(request-side*this.inclination,-.07,available);
    const edgeGoal = this.inclination + side*trim;
    const roll = edgeGoal*(1-brake)+this.stopSide*.38*brake;
    this.edgeRad += clamp(roll-this.edgeRad,-4.1*dt,4.1*dt);
    const lean = Math.tan(this.inclination);
    this.curvature = (lean*ny+gravity)*G / Math.max(1,speed*speed);
    this.load = (1 - .67*this.transfer)*Math.hypot(1,lean);

    // A light brushed turn needs only a few degrees of drift. Large skid
    // angles require an intentional pivot, lost grip or a hockey stop.
    const skid = Math.min(.72, (1-engagement)*.14*hold + .55*excess/grip + pivot + .11*commit*bite);
    const slipGoal = brake > .01 ? this.stopSide*brake*1.28 : side*skid;
    this.slip += clamp((slipGoal-this.slip)*(1-Math.exp(-dt*9)), -dt*4.7, dt*4.7);
    const sideways = Math.abs(Math.sin(this.slip));
    this.skidding = excess > .001 || pivot > 0 || sideways > .045 || brake > .01;
    this.locked = engagement > .995 && !this.skidding && Math.abs(this.inclination-goal)<.001
      && Math.abs(Math.abs(this.edgeRad)-edge)<.01 && hold===1;

    this.linking = this.locked || (hold===1 && sideways<.115 && excess===0 && commit===0
      && brake<.01 && !pressing && this.transfer===0);

    // Drag per unit mass. An exposed stance on steep runs sheds speed,
    // while a fast glide reduces frontal area. The tuck has a lower floor.
    const steepAir = smoothstep(1-ny,.015,.045);
    const drag = tuck ? .00235 + .00155*smoothstep(speed,21,27)
      : (.00895 - .003*smoothstep(speed,12.6,17))*(1-steepAir) + .011*steepAir;
    const scrape = sideways*sideways*(snow === 'ice' ? .38 : .99) + .055*sideways;
    const resistance = G*ny*(wax[snow] + .005*engagement + scrape) + drag*speed*speed;
    const push = tuck && !pressing ? (switched ? 1.8 : ski ? 3.7 : 2.9)*(1-smoothstep(speed, 4, 19)) : 0;
    // Return work from leg extension as the new edge loads on a
    // slow traverse. At cruising speed wind and snow dominate again.
    const pump = 2.1*this.transfer*(1-smoothstep(speed,6,10))*(1-brake)*smoothstep(speed,1,4);
    const next = Math.max(0, speed + (G*ny*down + push + pump - resistance)*dt);
    const shuffle = this.request*(1-smoothstep(speed,.3,3))*1.26;
    const yaw = track - (this.curvature * (speed+next)*.5 + shuffle)*dt;
    v.x = -Math.sin(yaw) * next;
    v.z = -Math.cos(yaw) * next;
    return yaw - this.slip;
  }
}
