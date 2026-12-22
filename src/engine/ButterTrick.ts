import { MathUtils } from 'three';

const { smoothstep, clamp } = MathUtils;
const STEP = 1 / 240;
const SETUP = .20;
const IMPULSE = .26;
const HALF = Math.PI;

type Phase = 'idle' | 'setup' | 'spin' | 'release';
type Variant = 0 | 1 | 2 | 3;
type Sign = 1 | -1;
const skiNames = ['双板压板头', '双板翘板头', '双板单脚剪刀', '双板点杖弹跳'];
const skiMoves = ['NOSE BUTTER', 'TAIL WHEELIE', 'SCISSOR BUTTER', 'POLE-POP'];
const boardNames = ['单板板头压板', '单板翘头轮滑', '单板三点摸雪', '单板点板弹跳'];
const boardMoves = ['NOSE PRESS', 'TAIL WHEELIE', 'TRIPOD', 'NOLLIE POP'];
const skiLabels = ['NOSE BUTTER 压板头', 'TAIL WHEELIE 翘板头', 'SCISSOR 单脚剪刀腿', 'POLE-POP 点杖弹跳'];
const boardLabels = ['NOSE PRESS 压板头', 'TAIL WHEELIE 翘板头', 'TRIPOD 三点摸雪', 'NOLLIE POP 点板弹跳'];
const fsLabels = boardLabels.map(name => 'FS ' + name);
const bsLabels = boardLabels.map(name => 'BS ' + name);

/** Ground trick with its own snow-relative vertical degree of freedom.
 * Angles in radians. Positive rate is in the selected turn direction.
 * Keep the odometer unwrapped even as the rig transfers a half turn to stance. */
export class ButterTrick {
  phase: Phase = 'idle';
  variant: Variant = 0;
  dir: Sign = 1;
  progress = 0;
  load = 0;
  yaw = 0;
  localYaw = 0;
  rate = 0;
  hop = 0;
  shoulder = 0;
  look = 0;
  absorb = 0;
  switchBlend = 0;
  pivot = 0;
  turns = 0;
  entry = '';
  private frontside = true;
  private neutral: Sign = -1;
  private armed = true;
  private released = false;
  private elapsed = 0;
  private carry = 0;
  private impulse = 0;
  private friction = 0;
  private popSpeed = 0;
  private launch = 0;
  private approach = 2.1;
  private startYaw = 0;
  private angle = 0;
  private ski = false;
  private edge = 0;
  private grade = 0;
  private cooldown = 0;
  /** Integrated speed multiplier for just this call, including partial frames. */
  glide = 1;

  get active() { return this.phase !== 'idle'; }

  reset() {
    this.idle();
    this.armed = true;
    this.cooldown = this.yaw = this.turns = 0;
  }

  private idle() {
    this.phase = 'idle';
    this.localYaw = this.load = this.progress = this.rate = this.hop = 0;
    this.shoulder = this.look = this.absorb = this.switchBlend = this.pivot = 0;
    this.elapsed = this.carry = this.angle = this.popSpeed = 0;
  }

  start(ski: boolean, chain: number, goofy: boolean, steer: number, edge: number,
        brake: number, tuck: boolean, speed: number, grade: number, freestyle: boolean) {
    if (!this.armed || this.active || this.cooldown > 0) return;
    this.armed = false;
    this.ski = ski;
    const stance = goofy ? -1 : 1;
    if (Math.abs(steer) > .12) {
      this.dir = steer > 0 ? 1 : -1;
      this.entry = ski ? (this.dir > 0 ? '左倾切入' : '右倾切入')
        : (edge * stance > .06 || -steer * stance > .12 ? '前刃顺势切入' : '后刃顺势切入');
    } else if (Math.abs(edge) > .08) {
      this.dir = edge < 0 ? 1 : -1;
      this.entry = ski ? (this.dir > 0 ? '左弯顺势' : '右弯顺势')
        : (edge * stance > 0 ? '前刃压板切入' : '后刃压板切入');
    } else {
      const reverse = ski ? this.neutral === 1 : Boolean(chain % 2) !== goofy;
      this.dir = reverse ? -1 : 1;
      this.neutral = this.dir;
      this.entry = '直滑顺势平花';
    }
    this.frontside = this.dir * stance > 0;
    this.variant = brake > .25 ? 1 : tuck ? 0 : chain % 4 as Variant;
    this.phase = 'setup';
    this.startYaw = this.yaw;
    this.approach = 2.1;
    this.released = false;
    this.turns = speed < 3.8 ? 0 : 3;
    this.edge = Math.abs(edge);
    this.grade = clamp(grade, -.6, .6);
    const catchEdge = -edge * this.dir;
    this.impulse = clamp(7.48 + .31 * (speed - 7.2) + .73 * catchEdge
      + .74 * this.grade + (freestyle ? .23 : 0), 5.5, 8.15);
    this.friction = .38 + .35 * this.edge - .19 * this.grade;
  }

  /** Returns true only on the landing tick. */
  step(dt: number, held: boolean) {
    this.glide = 1;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!held) this.armed = true;
    if (!this.active) return false;
    if (!held && !this.released) {
      this.released = true;
      // Leave room for a controlled edge catch. A turn already inside
      // that stopping distance is no longer reachable without a snap.
      if (this.turns) {
        this.turns = clamp(Math.ceil((this.angle + .132*this.rate) / HALF), 1, 3);
        // A late decision must start the transfer from the current pose.
        if (this.turns < 3) this.approach = Math.min(2.1, this.turns*HALF - this.angle);
      }
    }
    this.carry += Math.min(dt, .05);
    while (this.carry + 1e-10 >= STEP) {
      this.carry -= STEP;
      if (this.tick()) {
        this.yaw = this.startYaw + this.dir * this.turns * HALF;
        this.idle();
        this.cooldown = .16;
        return true;
      }
    }
    return false;
  }

  private tick() {
    this.elapsed += STEP;
    const t = this.elapsed;
    const spin = t - SETUP;
    if (spin >= 0 && this.phase === 'setup') this.phase = 'spin';
    const target = this.turns * HALF;
    if (spin > 0 && target) {
      const remaining = target - this.angle;
      const v = this.rate;
      // The shoulder impulse integrates to the chosen angular momentum.
      // Snow drag slows the slide. Brake from the live stopping distance,
      // tapering the torque over the last few degrees.
      const pulse = smoothstep(spin, 0, IMPULSE) - smoothstep(spin - STEP, 0, IMPULSE);
      const drag = this.hop > 0 ? .04 : this.friction + .025 * v;
      const catchLoad = 1 - smoothstep(remaining, .094 * v, .132 * v);
      const brake = (.5 + .12 * (1 - smoothstep(remaining, 0, .13))) * v*v / Math.max(remaining, .00001);
      this.rate = Math.max(0, v + pulse * this.impulse - STEP * (drag + catchLoad * (brake - drag)));
      this.angle = Math.min(target, this.angle + STEP * (v + this.rate) * .5);
      this.localYaw = this.dir * this.angle;
      this.yaw = this.startYaw + this.localYaw;
    }

    const left = target - this.angle;
    const release = target ? 1 - smoothstep(left, 0, Math.min(1.38,this.approach)) : smoothstep(t, .54, .86);
    if (release > 0) this.phase = 'release';
    const wind = smoothstep(t, 0, .095);
    const unwind = smoothstep(t, .095, .315);
    const press = smoothstep(t, .02, .26) * (1 - release);
    this.progress = .19 * smoothstep(t, 0, SETUP) + .61 * (target ? this.angle / (3 * HALF)
      : smoothstep(t, SETUP, .54));
    this.progress += (1 - this.progress) * release;
    this.switchBlend = this.turns % 2 ? 1 - smoothstep(left, .12, this.approach) : 0;
    this.shoulder = this.dir * (-.34 * wind + .79 * unwind) * (1 - release);
    this.look = this.dir * smoothstep(t, .055, .23) * (1 - smoothstep(release, .05, .9));
    this.pivot = smoothstep(t, .06, .28) * (target ? smoothstep(left, .02, this.approach) : 1 - release);
    this.absorb = 4 * release * (1 - release);
    this.load = press;

    if (this.variant === 3) {
      if (!this.popSpeed && t >= .275) {
        // Elastic energy varies with deflection squared. Unload into a
        // ballistic hop relative to the running plane, then re-engage.
        this.popSpeed = press * (2.08 + .18 * this.edge + .12 * this.grade);
        this.launch = t;
      }
      if (this.popSpeed) {
        const flight = t - this.launch;
        this.hop = Math.max(0, flight * (this.popSpeed - 4.905 * flight));
        this.load *= 1 - .96 * smoothstep(flight, 0, .12) * (1 - smoothstep(flight, .34, .49));
      }
    }
    if (!this.hop) {
      const skid = Math.abs(Math.sin(this.angle));
      const coil = this.variant === 3 && !this.popSpeed ? .21 : 0;
      this.glide *= Math.exp(-STEP * press * (.047 + .23 * skid + .06 * this.edge + coil));
    }
    return target ? left < .00001 : t >= .86;
  }

  get label() {
    return (this.ski ? skiLabels : this.frontside ? fsLabels : bsLabels)[this.variant];
  }

  title() {
    const i = this.variant;
    const move = this.ski ? `${skiNames[i]} ${this.dir > 0 ? '左转' : '右转'} ${skiMoves[i]}`
      : `${boardNames[i]} ${this.frontside ? 'FS' : 'BS'} ${boardMoves[i]}`;
    return this.turns ? `${move} ${180 * this.turns}°` : move;
  }

  points() {
    const premium = this.ski ? 3 : 2;
    const base = this.variant < 2 ? 680 : this.variant === premium ? 780 : 760;
    return Math.round(base * (.3 + .35 * this.turns));
  }
}
