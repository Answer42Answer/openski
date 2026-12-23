import * as THREE from 'three';
import { softCeiling } from './EdgeContact';
import { BoardLeg } from './BoardLeg';

interface Legs {
  stanceGroup: THREE.Group;
  bodyYawGroup: THREE.Group;
  bones: Record<string,THREE.Bone>;
}

class SkiLeg {
  readonly hip = new THREE.Vector3();
  readonly ankle = new THREE.Vector3();
  readonly knee = new THREE.Vector3();
  readonly delta = new THREE.Vector3();
  thigh = 0;

  measure(inverse: THREE.Matrix4, upper: THREE.Bone, lower: THREE.Bone, foot: THREE.Bone,
          sole: THREE.Vector3, side: number, roll: number, y: number, shin: THREE.Vector3) {
    this.hip.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(inverse);
    this.ankle.setFromMatrixPosition(foot.matrixWorld).applyMatrix4(inverse);
    this.knee.setFromMatrixPosition(lower.matrixWorld).applyMatrix4(inverse);
    this.thigh = this.hip.distanceTo(this.knee);
    const length = this.knee.distanceTo(this.ankle);
    // A slightly narrower transition stance projected into the banked equipment frame.
    const track=side*(.138+.012*THREE.MathUtils.smoothstep(Math.abs(roll),.06,.52));
    this.delta.set(track*Math.cos(roll)-sole.x, y+track*Math.sin(roll)-sole.y, 0);
    this.knee.copy(this.ankle).add(this.delta).addScaledVector(shin,length);
  }

  // Keep some knee flexion in reserve even on the extended outside leg.
  ceiling(x: number) {
    const dx = this.hip.x+x-this.knee.x;
    return this.knee.y-this.hip.y+Math.sqrt(Math.max(0,this.thigh**2-dx*dx-.14**2));
  }

  target(move: THREE.Vector3, weight: number) {
    const dx = this.hip.x+move.x-this.knee.x;
    const dy = this.hip.y+move.y-this.knee.y;
    // The thigh fixes the remaining degree of freedom. Sliding the inside
    // boot a little forward lets that leg retract without splaying the knee.
    this.delta.z = this.hip.z-this.knee.z-Math.sqrt(Math.max(0,this.thigh**2-dx*dx-dy*dy));
    this.delta.sub(move).multiplyScalar(weight);
    return this.delta;
  }
}

/** Grounded parallel stance. Both cuffs pitch forward together while
 * the pelvis travels across the skis along the direction of support. */
export class SkiStance {
  private readonly inverse = new THREE.Matrix4();
  private readonly shin = new THREE.Vector3();
  private readonly left = new SkiLeg();
  private readonly right = new SkiLeg();
  private readonly ik = new BoardLeg();

  private readonly turn = new THREE.Quaternion();
  private readonly angles = new THREE.Euler();

  angulate(rig: Legs, edge: number) {
    // Tip the inside hip down and lead with it. Cancel the pelvic turn
    // before the lumbar chain so the shoulders can face down the hill.
    this.turn.setFromEuler(this.angles.set(0,-1.22*edge,.64*edge));
    rig.bones.Hips.quaternion.multiply(this.turn);
    rig.bones.Spine.quaternion.premultiply(this.turn.invert());
  }

  place(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, roll: number, angle: number,
        flex: number, weight: number) {
    const {bones:b,stanceGroup:stance} = rig;
    const move = rig.bodyYawGroup.position;
    const mid = (l.y+r.y)*.5;
    // As the outside leg lengthens, open both cuffs together. Keeping
    // the neutral forward pitch at high bank forces excessive tip lead.
    const apex = THREE.MathUtils.smoothstep(Math.abs(roll),.06,.67);
    const pitch = .46+.075*flex-.075*apex;
    this.shin.set(0,Math.cos(pitch),-Math.sin(pitch));
    this.inverse.copy(stance.matrixWorld).invert();
    this.left.measure(this.inverse,b.LeftUpLeg,b.LeftLeg,b.LeftFoot,l,-1,roll,mid,this.shin);
    this.right.measure(this.inverse,b.RightUpLeg,b.RightLeg,b.RightFoot,r,1,roll,mid,this.shin);
    move.setFromMatrixPosition(b.Hips.matrixWorld).applyMatrix4(this.inverse);
    const height = .895 - .159*flex + .104*(Math.hypot(Math.sin(roll),.08)-.08);
    const x = height*Math.tan(angle)-move.x;
    // Ease off the last 3 cm of extension. A hard stop changes the
    // pelvis velocity in one frame as the outside knee reaches its limit.
    const limit=Math.min(this.left.ceiling(x),this.right.ceiling(x));
    const y=softCeiling(mid+height-move.y,limit,.03);
    move.set(x,y,0);
    const a = this.left.target(move,weight), c = this.right.target(move,weight);
    const lead = l.z+a.z-r.z-c.z;
    const excess = lead-THREE.MathUtils.clamp(lead,-.106,.106);
    a.z -= .5*excess*weight;
    c.z += .5*excess*weight;
    move.multiplyScalar(weight);
    this.ik.place(b.LeftUpLeg,b.LeftLeg,b.LeftFoot,stance,a.x,a.y,a.z,0,this.shin,weight);
    this.ik.place(b.RightUpLeg,b.RightLeg,b.RightFoot,stance,c.x,c.y,c.z,0,this.shin,weight);
  }
}
