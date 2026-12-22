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
 * Yaw stays unwrapped. Only a release, a requested reversal or running
 * out of glide selects a stopping angle. */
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
  // Half-turns already linked count toward the score in either direction.
  support: Sign = 1;
  private linked = 0;
  private signed = 0;
  private reverse = false;
  private minimum = 2;
  private target = 0;
  private spinStart = SETUP;
  private transfer = 0;
  get contactEnd() {
    return this.transfer ? smoothstep(Math.abs(this.transfer-.26),0,.26) : 1;
  }
  private nextEnd: Variant = 0;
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
    this.support = this.dir;
    this.linked = this.signed = this.turns = this.transfer = 0;
    this.minimum = brake > .25 ? 1 : 2;
    this.target = speed < 3.8 ? 0 : Infinity;
    this.spinStart = SETUP;
    this.reverse = false;
    this.edge = Math.abs(edge);
    this.grade = clamp(grade, -.6, .6);
    const catchEdge = -edge * this.dir;
    this.impulse = clamp(7.48 + .31 * (speed - 7.2) + .73 * catchEdge
      + .74 * this.grade + (freestyle ? .23 : 0), 5.5, 8.15);
    this.friction = .38 + .35 * this.edge - .19 * this.grade;
  }

  /** Returns true only on the landing tick. */
  step(dt: number, held: boolean, speed = Infinity, steer = 0, brake = 0, tuck = false) {
    this.glide = 1;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.active) {
      if (!held) this.armed = true;
      return false;
    }
    this.armed = !held;
    if (this.target && this.phase !== 'release') {
      const opposite = held && steer*this.dir < -.4 && this.elapsed > SETUP;
      if (this.target === Infinity && (!held || speed<3.1 || opposite)) {
        this.catchEdge(opposite && speed>=3.8);
      } else if (opposite && speed>=3.8) {
        this.reverse = true;
      }
      if (held && this.variant<2 && this.elapsed>.30 && !this.transfer) {
        const end = brake>.25 ? 1 : tuck ? 0 : this.variant;
        if (end!==this.variant) {
          this.nextEnd = end;
          this.transfer = STEP;
        }
      }
    }
    this.carry += Math.min(dt, .05);
    while (this.carry + 1e-10 >= STEP) {
      this.carry -= STEP;
      if (this.tick()) {
        this.yaw = this.startYaw + (this.signed+this.dir*(this.turns-this.linked))*HALF;
        this.idle();
        this.cooldown = .10;
        return true;
      }
    }
    return false;
  }

  private catchEdge(reverse: boolean) {
    this.reverse = reverse;
    // The next half turn must leave enough arc to dissipate the live spin.
    const reachable = Math.ceil((this.angle + .16*this.rate)/HALF);
    const halves = Math.max(reverse ? 1 : this.minimum,reachable);
    this.target = halves*HALF;
    this.turns = this.linked+halves;
    this.approach = Math.min(2.1,this.target-this.angle);
  }

  private link() {
    this.signed += this.dir*(this.turns-this.linked);
    this.linked = this.turns;
    this.minimum = 1;
    this.dir = this.dir===1 ? -1 : 1;
    this.frontside = !this.frontside;
    this.target = Infinity;
    this.reverse = false;
    this.angle = this.rate = 0;
    this.spinStart = this.elapsed;
  }

  private tick() {
    this.elapsed += STEP;
    const t = this.elapsed;
    const spin = t - this.spinStart;
    if (spin >= 0 && this.phase === 'setup') this.phase = 'spin';
    if (spin > 0 && this.target) {
      const remaining = this.target - this.angle;
      const v = this.rate;
      const pulse = smoothstep(spin, 0, IMPULSE) - smoothstep(spin - STEP, 0, IMPULSE);
      // Replace the energy lost to snow friction with body torque through
      // the press. No half-turn boundary enters the running dynamics.
      const drag = this.hop > 0 ? .04 : this.friction + .025 * v;
      const drive = smoothstep(spin,.16,.35)*(drag+2*(this.impulse-.12-v));
      const catchLoad = 1 - smoothstep(remaining, .094*v, .132*v);
      const brake = (.5 + .12*(1-smoothstep(remaining,0,.13)))*v*v/Math.max(remaining,.00001);
      this.rate = Math.max(0,v+pulse*this.impulse+STEP*((drive-drag)*(1-catchLoad)-catchLoad*brake));
      this.angle = Math.min(this.target,this.angle+STEP*(v+this.rate)*.5);
      this.localYaw = this.signed*HALF+this.dir*this.angle;
      this.yaw = this.startYaw+this.localYaw;
    }
    const left = this.target-this.angle;
    const release = this.reverse ? 0 : this.target ? 1-smoothstep(left,0,Math.min(1.38,this.approach))
      : smoothstep(t,.54,.86);
    if (release > 0) this.phase = 'release';
    const wind = smoothstep(t, 0, .095);
    const unwind = smoothstep(t, .095, .315);
    const press = smoothstep(t, .02, .26) * (1 - release);
    const travelled = this.linked*HALF+this.angle;
    const progress = this.target ? travelled/(2*HALF+travelled) : smoothstep(t,SETUP,.54);
    this.progress = MathUtils.lerp(.19*smoothstep(t,0,SETUP)+.66*progress,1,release);
    this.switchBlend = !this.reverse && this.turns%2 ? 1-smoothstep(left,.12,this.approach) : 0;
    const lead = this.reverse ? smoothstep(left,0,1.55) : this.linked ? smoothstep(spin,0,.21) : 1;
    // Recoil and spot as the free end sweeps across the fall line.
    const coil = smoothstep(travelled,HALF,2*HALF)*Math.sin(this.angle);
    this.shoulder = this.dir * (-.34*wind+.79*unwind-.15*coil)*(1-release)*lead;
    this.look = this.dir * smoothstep(t, .055, .23) * (1 - smoothstep(release, .05, .9))*lead;
    this.pivot = smoothstep(t,.06,.28)*(this.target && !this.reverse ? smoothstep(left,.02,this.approach) : 1-release);
    this.absorb = 4 * release * (1 - release);
    this.load = press;
    if (this.transfer) {
      // Roll the pressure through centre without interrupting the rotation.
      const weight = this.contactEnd;
      this.load *= weight;
      this.pivot *= weight;
      if (this.transfer>=.26) this.variant = this.nextEnd;
      this.transfer = this.transfer>=.52 ? 0 : this.transfer+STEP;
    }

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
      this.glide *= Math.exp(-STEP * press * (.039 + .18 * skid + .06 * this.edge + coil));
    }
    if (!this.target) return t>=.86;
    if (left>=.00001) return false;
    if (!this.reverse) return true;
    this.link();
    return false;
  }

  get label() {
    return (this.ski ? skiLabels : this.frontside ? fsLabels : bsLabels)[this.variant];
  }

  title() {
    const i = this.variant;
    const move = this.ski ? `${skiNames[i]} ${this.dir > 0 ? '左转' : '右转'} ${skiMoves[i]}`
      : `${boardNames[i]} ${this.frontside ? 'FS' : 'BS'} ${boardMoves[i]}`;
    const link = this.linked ? ' LINK' : '';
    return this.turns ? `${move}${link} ${180 * this.turns}°` : move;
  }

  points() {
    const premium = this.ski ? 3 : 2;
    const base = this.variant < 2 ? 680 : this.variant === premium ? 780 : 760;
    return Math.round(base * (.3 + .35 * this.turns));
  }
}
