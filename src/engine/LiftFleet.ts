import * as THREE from 'three';
import { getLiftSpec, type LiftData } from '../types';
import type { RouteCurve } from './RouteCurve';
import { stationTurn } from './LiftSupports';

// References and limits of the observations are recorded in public/models/CREDITS.md.
// Never fit the DEM to published verticals. Only the schedule uses the published length.
const update = 'https://www.go-ski.cn/hxzs/2029.html';
const equipment: Record<string, Partial<LiftData>> = {
  '913214956': {
    type: 'mixed', name: '3号高速混合索道', en: 'No. 3 Combi', opened: 2018,
    fleet: { chairs: 60, cabins: 15, chairSeats: 6, cabinSeats: 8, provenance: 'sourced' },
    publishedLength: 1428.1, publishedDrop: 406.1, ratedSpeed: 4, detachable: true,
    equipmentSource: 'http://www.china-bnbr.com/product/47.html',
  },
  '1095470831': {
    type: 'gondola', seats: 8, opened: 2020,
    fleet: { chairs: 0, cabins: 86, chairSeats: 0, cabinSeats: 8, provenance: 'sourced' },
    publishedLength: 2741.7, publishedDrop: 476.4, ratedSpeed: 5, detachable: true,
    equipmentSource: 'http://www.china-bnbr.com/product/45.html',
  },
  '1333156654': { type: 'gondola', seats: 8, publishedLength: 1405, ratedSpeed: 6,
    detachable: true, equipmentSource: update },
  '1344750342': { type: 'chair_lift', seats: 4, publishedLength: 559, ratedSpeed: 1.8,
    detachable: false, equipmentSource: update },
};

export function configureLifts(lifts: LiftData[], jiangjunshan: boolean) {
  for (const l of lifts) {
    if (jiangjunshan && equipment[l.id]) Object.assign(l, equipment[l.id]);
    if (l.osmType === 'mixed_lift' || l.name.includes('混合') || (l.fleet?.chairs && l.fleet.cabins))
      l.type = 'mixed';
    if (l.type === 'magic_carpet' || l.fleet) continue;
    const { speedMs, detachable } = getLiftSpec(l);
    const length = l.publishedLength ?? l.length;
    const cabin = l.type === 'gondola', mixed = l.type === 'mixed';
    // Inferred headway only where a source has not supplied the fleet.
    const spacing = l.capacityHr && l.seats ? 3600 * l.seats * speedMs / l.capacityHr
      : cabin ? 62 : 46;
    const count = 2 * (l.carriersPerSide ?? Math.max(2, Math.round(length / spacing)));
    const cabins = cabin ? count : mixed ? Math.max(1, Math.round(count / 5)) : 0;
    l.fleet = { chairs: count - cabins, cabins, chairSeats: (!mixed && l.seats) || (detachable ? 6 : 4),
      cabinSeats: l.seats ?? 8, provenance: 'inferred' };
  }
}

// Constant acceleration in metres, not a fixed fraction of the resort.
// The inverse lets a paused preview seek to any distance without numerical drift.
export class LineClock {
  readonly duration: number;
  readonly slow: number;
  private readonly platform: number;
  private readonly ramp: number;
  private readonly rampTime: number;
  private readonly acceleration: number;

  constructor(readonly length: number, readonly speed: number, detachable: boolean) {
    this.slow = detachable ? Math.min(speed, Math.max(1.05, speed * .25)) : speed;
    this.platform = detachable ? Math.min(8, length * .06) : 0;
    this.ramp = detachable ? Math.min(21, length * .14) : 0;
    this.rampTime = 2 * this.ramp / (this.slow + speed);
    this.acceleration = this.rampTime ? (speed - this.slow) / this.rampTime : 0;
    this.duration = 2 * (this.platform / this.slow + this.rampTime) + (length - 2 * (this.platform + this.ramp)) / speed;
  }

  speedAt(t: number) {
    return Math.sqrt(this.slow ** 2 + 2 * this.acceleration * THREE.MathUtils.clamp(this.length * Math.min(t, 1 - t) - this.platform, 0, this.ramp));
  }
  timeAt(t: number): number {
    if (t > .5) return this.duration - this.timeAt(1 - t);
    const d = t * this.length - this.platform;
    if (d <= 0) return t * this.length / this.slow;
    return this.platform / this.slow + (d < this.ramp ? 2 * d / (this.slow + this.speedAt(t))
      : this.rampTime + (d - this.ramp) / this.speed);
  }
  progress(time: number): number {
    if (time > this.duration * .5) return 1 - this.progress(this.duration - time);
    const moving = time - this.platform / this.slow;
    if (moving <= 0) return time * this.slow / this.length;
    return (this.platform + (moving < this.rampTime ? moving * (this.slow + .5 * this.acceleration * moving)
      : this.ramp + (moving - this.rampTime) * this.speed)) / this.length;
  }
}

export class LiftFleet {
  readonly carriers;
  readonly clock;
  readonly turn: number;
  readonly interval: number;
  readonly rollers: number[] = [];
  private phase = 0;
  private player = -1;
  private next = 0;
  private readonly tangent = new THREE.Vector3();
  private readonly dummy = new THREE.Object3D();

  constructor(lift: LiftData, length: number, readonly up: RouteCurve, readonly down: RouteCurve,
    towers: THREE.Vector3[], gondolas: THREE.Matrix4[], chairs: THREE.Matrix4[], readonly masts: THREE.Vector3[] = []) {
    const spec = getLiftSpec(lift);
    this.clock = new LineClock(length, spec.speedMs, spec.detachable);
    this.turn = Math.PI * .5 * up.points[up.points.length-1].distanceTo(down.points[0]) / this.clock.slow;
    const f = lift.fleet!;
    const n = f.chairs + f.cabins;
    this.interval = 2 * (this.clock.duration + this.turn) / n;
    // Inferred distribution: spread both types evenly, including across the wrap.
    this.carriers = Array.from({length: n}, (_, i) => {
      const cabin = Math.floor((i+1)*f.cabins/n) > Math.floor(i*f.cabins/n);
      const matrix = new THREE.Matrix4();
      const instanceIdx = (cabin ? gondolas : chairs).push(matrix) - 1;
      return { pos: new THREE.Vector3(), t: 0, goingUp: true, cabin, matrix, instanceIdx,
        drop: cabin ? 0 : f.cabins ? 1.40 : .35,
        seats: cabin ? f.cabinSeats : f.chairSeats, bubble: !cabin && (lift.bubble ?? spec.detachable) };
    });
    // Use the same sampled inverse arc map as RouteCurve.frameAt, even beside a station guide.
    const arc = up.getLengths(), last = arc.length - 1;
    for (const tower of towers) {
      const u = up.points.indexOf(tower) * last / (up.points.length - 1);
      const i = Math.floor(u);
      this.rollers.push(THREE.MathUtils.lerp(arc[i], arc[i+1], u-i) / arc[last]);
    }
  }

  get occupied() { return this.player >= 0 ? this.carriers[this.player] : undefined; }
  board() {
    this.player = this.next;
    const selected = this.carriers[this.player];
    // Offer the other carrier on a repeat ride of a mixed line.
    const other = this.carriers.findIndex(c => c.cabin !== selected.cabin);
    if (other >= 0) this.next = other;
    return selected;
  }
  leave() { this.player = -1; }
  sync(t: number, elapsed: number) {
    this.phase = this.clock.timeAt(t) - this.player * this.interval;
    this.place(elapsed);
  }
  advance(dt: number, elapsed: number) {
    if (this.player !== -1) return;
    this.phase = (this.phase + dt) % (this.interval * this.carriers.length);
    this.place(elapsed);
  }
  private place(elapsed: number) {
    const half = this.clock.duration + this.turn;
    for (let i=0; i<this.carriers.length; i++) {
      const c = this.carriers[i];
      let time = this.phase + this.interval*i;
      if (time < 0) time += 2*half;
      if (time >= 2*half) time -= 2*half;
      c.goingUp = time < half;
      if (!c.goingUp) time -= half;
      const curve = c.goingUp ? this.up : this.down;
      if (time <= this.clock.duration) {
        c.t = this.clock.progress(time);
        curve.frameAt(c.t, c.pos, this.tangent);
      } else {
        const end = curve.points.length-1;
        c.t = 1;
        stationTurn(curve.points[end], (c.goingUp ? this.down : this.up).points[0],
          curve.points[end-1], (time-this.clock.duration)/this.turn, c.pos, this.tangent);
      }
      // The ride model replaces precisely one instance in both camera modes.
      if (i === this.player) {
        c.matrix.makeTranslation(0,-100000,0);
        continue;
      }
      this.dummy.position.copy(c.pos);
      this.dummy.rotation.set(0, Math.atan2(this.tangent.x,this.tangent.z)+(c.cabin ? 0 : Math.PI),
        Math.sin(elapsed*1.14+i*2.4)*.009);
      this.dummy.scale.x = c.cabin ? 1 : THREE.MathUtils.clamp(c.seats / 6, .64, 1.24);
      this.dummy.updateMatrix();
      c.matrix.copy(this.dummy.matrix);
    }
  }
}
