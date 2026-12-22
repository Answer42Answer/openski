import { MathUtils, type Vector3 } from 'three';
import { G } from './CarveModel';

/** Integrate a sliding rider and damp the roll as shoulders and hips
 * contact snow. Start standing only once translational and roll energy fall. */
export class FallMotion {
  roll = 0;
  down = 0;
  private spin = 0;
  private recovery = 0;
  private elapsed = 0;
  private direction = 1;

  start(impact: number, side: number) {
    this.direction = Math.sign(side) || 1;
    this.spin = Math.min(13, 4 + impact*.4)*this.direction;
    this.elapsed = this.recovery = this.down = this.roll = 0;
  }

  step(dt: number, n: Vector3, v: Vector3) {
    this.elapsed += dt;
    v.y = 0;
    v.x += G*n.y*n.x*dt;
    v.z += G*n.y*n.z*dt;
    const speed = Math.hypot(v.x,v.z);
    // The rider digs heels and elbows in once the tumble subsides.
    const brace = 1-MathUtils.smoothstep(Math.abs(this.spin),1,4);
    const friction = G*n.y*(.54+.42*brace) + .065*speed*speed
      + MathUtils.smoothstep(this.elapsed,.48,.93)*(6+speed*3);
    v.multiplyScalar(Math.max(0,1-friction*dt/Math.max(.001,speed)));
    if (this.elapsed>=.88 || (speed < 3.2 && Math.abs(this.spin) < 2.4)) this.recovery += dt*2.25;
    const stand = MathUtils.smoothstep(this.recovery,0,1);
    const side = this.direction * 1.36*(1-stand);
    const error = Math.atan2(Math.sin(side-this.roll),Math.cos(side-this.roll));
    const damping = 2.5 + 4*Math.cos(this.roll)**2 + 9*stand;
    this.spin += (error*(9+110*stand)-damping*this.spin)*dt;
    this.roll += this.spin*dt;
    this.down = Math.min(1-stand,this.down+dt*(4+Math.abs(this.spin)));
    return this.recovery >= 1 && Math.abs(error)<.04;
  }
}
