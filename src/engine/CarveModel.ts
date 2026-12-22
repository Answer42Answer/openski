import { MathUtils, type Vector3 } from 'three';

export const G = 9.81;
export type SnowSurface = 'groomed' | 'powder' | 'scraped' | 'ice';
// Effective lateral support in multiples of the normal load. A cut edge
// can support much more force than a base sliding sideways.
const support = { groomed: 2.60, powder: 1.12, scraped: 1.45, ice: .62 };
const wax = { groomed: .026, powder: .078, scraped: .022, ice: .016 };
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
  private request = 0;
  private lastSide = 0;
  private brake = 0;
  private stopSide = 1;

  reset() {
    this.stopSide = 1;
    this.brake = this.request = this.lastSide = this.edgeRad = this.inclination = this.slip = 0;
    this.curvature = this.transfer = 0;
    this.load = 1;
    this.locked = this.skidding = false;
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
    const oldRequest = this.request;
    this.request += clamp(target - this.request, -dt*rate, dt*rate);
    if (pressing) this.request = 0;
    const amount = Math.abs(this.request);
    const side = Math.sign(this.request);
    if (amount > .12) this.lastSide = side;
    if (brake < .02) this.stopSide = this.lastSide || (switched ? -1 : 1);
    this.transfer = Math.max(0, this.transfer - dt * 4.5);
    if (oldRequest*target < 0 && this.request*target >= 0) this.transfer = 1;

    // Feathering the edge progressively engages the running length. Once
    // engaged, sidecut sets curvature, independent of a yaw-rate control.
    const bite = smoothstep(amount, 0, .45) * (1 - .68*this.transfer)
      * smoothstep(speed, .2, 3) * (1 - .86*brake);
    const gravityN = G * ny;
    // tan(slope) * cos(track), measured from the inward normal to fall line.
    const bank = side * cross / ny;
    const penetration = snow === 'powder' ? .066 : snow === 'ice' ? .004 : .027;
    const grip = support[snow] * (freestyle ? .87 : 1);
    const angulation = (ski ? 25 : 15) * radians;
    const request = amount * (ski ? 60 : 61) * radians;
    // Limit roll rates as well as stick travel. A sharp steering reversal
    // cannot instantaneously transfer the rider to the opposite edge.
    const edgeRate = dt * 4.1;
    const rollRate = dt * 4.9;
    const leanLimit = Math.abs(this.inclination)+rollRate;
    const edge = Math.min(Math.max(request,Math.abs(this.edgeRad)),leanLimit+angulation);
    const radius = this.sidecut*Math.cos(edge)*(1-penetration*Math.sin(edge));
    const demand = speed*speed*bite / (gravityN*radius);
    const lateral = Math.min(demand, Math.max(.1,grip + bank*bite));
    const excess = Math.max(0, demand-lateral);
    // Ask for a skid when the requested arc is tighter than the edge
    // can cut. Freestyle permits a deliberate pivot at full steering.
    const requestedRadius = this.sidecut * Math.cos(request);
    const pivot = bite*Math.max(0, 1-requestedRadius/radius)
      + (freestyle ? .45*smoothstep(amount,.75,1) : 0);
    const skid = Math.min(1, excess / grip + pivot);
    const slipGoal = brake > .01 ? this.stopSide * brake * 1.28 : side * skid * .62;
    this.slip += clamp((slipGoal-this.slip)*(1-Math.exp(-dt*9)), -dt*4.7, dt*4.7);
    const sideways = Math.abs(Math.sin(this.slip));
    const wanted = lateral * (1 - .46*sideways) * (1 + .18*pivot);
    const goal = side * Math.atan(wanted - bank*bite);
    this.inclination += clamp(goal-this.inclination,-rollRate,rollRate);
    const edgeGoal = clamp(side*request,this.inclination-angulation,this.inclination+angulation);
    const roll = edgeGoal*(1-brake)+this.stopSide*.38*brake;
    this.edgeRad += clamp(roll-this.edgeRad,-edgeRate,edgeRate);
    const force = Math.tan(this.inclination);
    const turn = force + cross/ny*bite;
    this.curvature = turn * gravityN / Math.max(1, speed*speed);
    this.load = (1 - .67*this.transfer) * Math.hypot(1,force);
    this.skidding = excess > .001 || pivot > 0 || Math.abs(this.slip) > .045 || brake > .01;
    this.locked = bite > .995 && !this.skidding && Math.abs(this.inclination-goal)<.001
      && Math.abs(Math.abs(this.edgeRad)-edge)<.01;

    const drag = (tuck ? .00385 : .0105) * (ski ? 1 : 1.12);
    const cut = .034 * bite * (1 + .4*powder);
    const scrape = sideways * sideways * (snow === 'ice' ? .38 : .94) + .13*sideways;
    const resistance = gravityN * (wax[snow] + cut + scrape) + drag*speed*speed;
    const push = tuck && !pressing ? (switched ? 1.8 : ski ? 3.7 : 2.9) * (1-smoothstep(speed, 2, 10)) : 0;
    const next = Math.max(0, speed + (gravityN*down + push - resistance)*dt);
    const shuffle = this.request*(1-smoothstep(speed,.3,3))*1.26;
    const yaw = track - (this.curvature * (speed+next)*.5 + shuffle)*dt;
    v.x = -Math.sin(yaw) * next;
    v.z = -Math.cos(yaw) * next;
    return yaw - this.slip;
  }
}
