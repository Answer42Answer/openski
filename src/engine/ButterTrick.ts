import { MathUtils } from 'three';

const { smoothstep, clamp } = MathUtils;
const STEP = 1 / 240;
const SETUP = .20;
const IMPULSE = .26;
const HALF = Math.PI;
const SETTLE = .415;
const RELOAD = .47;
const CATCH = 34; // rad/s² of edge torque available to arrest a spin
function stopArc(v:number){
  // Kinetic energy / braking torque, plus one fixed input tick.
  return v*v/(2*CATCH)+v/120;
}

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
  private crossover = -1;
  private fromDir: Sign = 1;
  private startYaw = 0;
  private angle = 0;
  private ski = false;
  private edge = 0;
  private grade = 0;
  private unload = 0;
  private reengage = 0;
  private reload = 0;
  private spotting = 0;
  /** Integrated speed multiplier for just this call, including partial frames. */
  glide = 1;

  get active() { return this.phase !== 'idle'; }

  reset() {
    this.idle();
    this.armed = true;
    this.yaw = this.turns = 0;
  }

  private idle() {
    this.phase = 'idle';
    this.localYaw = this.load = this.progress = this.rate = this.hop = 0;
    this.shoulder = this.look = this.absorb = this.switchBlend = this.pivot = 0;
    this.elapsed = this.carry = this.angle = this.popSpeed = 0;
    this.unload = this.reload = this.spotting = 0;
  }

  start(ski: boolean, chain: number, goofy: boolean, steer: number, edge: number,
        brake: number, tuck: boolean, speed: number, grade: number, freestyle: boolean) {
    if (!this.armed || this.active) return;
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
    this.crossover = -1;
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
    if (!this.active) {
      if (!held) this.armed = true;
      return false;
    }
    const tapped = held && this.armed;
    this.armed = !held;
    if (this.target) {
      const opposite = held && speed>=3.8 && steer*this.dir < -.4 && this.elapsed > SETUP;
      if (this.target === Infinity && (!held || speed<3.1 || opposite)) {
        this.catchEdge(opposite ? 1 : this.minimum);
      }
      if (opposite && !this.reverse) {
        // A second key-down can arrive after pressure is already coming
        // off. Re-load from this exact pose, even across an odd catch.
        this.minimum=tapped && brake<=.25 ? 2 : 1;
        this.reverse=true;
        this.phase='spin';
        this.reengage=this.elapsed;
        this.reload=Math.min(1,this.unload/SETTLE);
        this.unload=0;
        this.spotting=this.turns%2;
      }
      if (held && this.phase!=='release' && this.variant<2 && this.elapsed>.30 && !this.transfer) {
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
        return true;
      }
    }
    return false;
  }

  private catchEdge(minimum: number) {
    // The next half turn must leave enough arc to dissipate the live spin.
    const reachable = Math.ceil((this.angle + stopArc(this.rate))/HALF);
    const halves = Math.max(minimum,reachable);
    this.target = halves*HALF;
    this.turns = this.linked+halves;
  }

  private link() {
    this.signed += this.dir*(this.turns-this.linked);
    this.linked = this.turns;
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
    if (spin > 0 && this.angle<this.target) {
      const remaining = this.target - this.angle;
      const v = this.rate;
      const drag = this.hop > 0 ? .04 : this.friction + .025 * v;
      // Push over the support, float broadside, catch as the runners
      // align. Apply torque in angle space so the rhythm follows the
      // actual rotation, including changes of speed and direction.
      const centre = Math.min(7.96,this.impulse-.12);
      const phase = 2*this.angle;
      const pump = .35*Math.sin(phase)*2*v + 9*(centre-.35*Math.cos(phase)-v);
      let torque:number;
      if (remaining<=stopArc(v)) {
        // Spend the remaining arc at constant deceleration. At a link
        // that same impulse continues straight through zero.
        torque=-.5*v*v/Math.max(remaining,1e-8);
      } else if (this.linked) {
        torque=MathUtils.lerp(CATCH,pump,smoothstep(spin,.13,.29));
      } else {
        const pulse = smoothstep(spin,0,IMPULSE)-smoothstep(spin-STEP,0,IMPULSE);
        torque=pulse*this.impulse/STEP+MathUtils.lerp(-drag,pump,smoothstep(spin,IMPULSE,.40));
      }
      this.rate = clamp(v+STEP*torque,0,8.32);
      this.angle = Math.min(this.target,this.angle+STEP*(v+this.rate)*.5);
      this.localYaw = this.signed*HALF+this.dir*this.angle;
      this.yaw = this.startYaw+this.localYaw;
    }
    const left = this.target-this.angle;
    // Let the knees work through the last few degrees and keep moving
    // as the board comes to rest. A late release gets the full stroke.
    const catching = this.target && !this.reverse && left<=.365*this.rate-stopArc(this.rate);
    if (this.reverse && left<=stopArc(this.rate) && this.crossover<t-.38) {
      this.crossover=t;
      this.fromDir=this.dir;
    }
    if (catching || (!this.target && t>.54))this.phase='release';
    if (this.phase==='release')this.unload+=STEP;
    const settle=smoothstep(this.unload,0,this.target ? SETTLE : .32);
    // Cubic return to the press with the incoming compression speed.
    // Blend out the old stance even if a very short link is caught early.
    const r=this.reload;
    const u=clamp((t-this.reengage)/RELOAD,0,1);
    const recovery=Math.min(1,(smoothstep(r,0,1)*(1+2*u)+6*r*(1-r)*u*RELOAD/SETTLE)*(1-u)*(1-u));
    const release = settle+(1-settle)*recovery;
    const wind = smoothstep(t, 0, .095);
    const unwind = smoothstep(t, .095, .315);
    const press = smoothstep(t, .02, .26) * (1 - release);
    const travelled = this.linked*HALF+this.angle;
    const progress = this.target ? travelled/(2*HALF+travelled) : smoothstep(t,SETUP,.54);
    this.progress = MathUtils.lerp(.19*smoothstep(t,0,SETUP)+.66*progress,1,release);
    this.switchBlend = settle*(this.turns%2)+(1-settle)*recovery*this.spotting;
    const crossing=t-this.crossover;
    const lead=crossing<.38 ? this.fromDir*(1-2*smoothstep(crossing,0,.38)) : this.dir;
    // Recoil and spot as the free end sweeps across the fall line.
    const coil = smoothstep(travelled,HALF,2*HALF)*Math.sin(this.angle);
    this.shoulder = (-.34*wind+.79*unwind-.15*coil)*(1-release)*lead;
    this.look = smoothstep(t, .055, .23) * (1 - smoothstep(release, .05, .9))*lead;
    this.pivot = smoothstep(t,.06,.28)*(1-release);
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
    this.rate=0;
    this.angle=this.target;
    if (!this.reverse) return release>=1;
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
