import * as THREE from 'three';
import { BoardLeg } from './BoardLeg';
import type { AnimInput } from './SkiCharacterRig';

interface Skeleton {
  stanceGroup: THREE.Group;
  bodyYawGroup: THREE.Group;
  bones: Record<string,THREE.Bone>;
}

/** Solve in the equipment frame. The edge rolls by theta while the line
 * from pressure centre to pelvis rolls by inclination. The difference is
 * taken up at the ankles, knees and hip. */
export class BodyPose {
  private readonly inverse = new THREE.Matrix4();
  private readonly joint = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly arm = new BoardLeg();
  private readonly up = new THREE.Vector3(0,1,0);
  private readonly normalStage = new THREE.Vector3();
  private readonly bodyNormal = new THREE.Vector3();
  private readonly lastPoint = new THREE.Vector3();
  private readonly support = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly correction = new THREE.Quaternion();
  private readonly boardYaw = new THREE.Quaternion().setFromAxisAngle(this.up,-Math.PI/2);
  private readonly z = new THREE.Vector3(0,0,1);
  private readonly fingers = new THREE.Vector3();
  private readonly forearm = new THREE.Vector3();
  private readonly swing = new THREE.Quaternion();
  private readonly identity = new THREE.Quaternion();
  private pressure = 0;
  private terrainLoad = 0;
  private wristLoad = 0;
  private unloading = 0;
  extension = 0;
  private readonly undo = new THREE.Quaternion();
  bank = 0;
  inclination = 0;
  flex = 0;
  hipAngle = 0;

  update(inp: AnimInput, edge: number) {
    const frame = inp.frame;
    this.bank = frame?.edgeRad ?? edge*.78;
    this.inclination = frame?.inclination ?? this.bank;
    const pressure = (frame?.load ?? 1) - 1;
    const transfer = frame?.transfer ?? 0;
    this.pressure += (THREE.MathUtils.clamp(pressure*2.2,-1,1)-this.pressure)
      *(1-Math.exp(-11*Math.min(.045,inp.dt)));
    // The boot releases first. Keep the rise independent of the slower
    // shock absorption spring, which is still unloading at crossover.
    const release = 1-Math.exp(-24*Math.min(.045,inp.dt));
    this.unloading += (transfer-this.unloading)*release;
    this.extension += (this.unloading-this.extension)*release;
    // Correct for an uneven patch, then settle on a sustained grade.
    const blend = 1-Math.exp(-10*Math.min(.045,inp.dt));
    const load = Math.tanh(inp.slopeChangeRate*.43);
    this.terrainLoad += (load-this.terrainLoad)*blend*.45;
    this.wristLoad += (load-this.terrainLoad-this.wristLoad)*blend;
    this.flex = .34 * Math.min(1.1,pressure) - .095*transfer
      + .46*(frame?.netLoad ?? 0) + .31*inp.landingImpact + (inp.wipedOut ? .5*(inp.fall?.down ?? 0) : 0);
  }

  // The boots follow the short contact patch. Give the body a longer
  // response to changes in *world* slope, independent of steering yaw.
  terrain(root: THREE.Object3D, normal: THREE.Vector3, dt: number, reset: boolean) {
    if (reset || this.lastPoint.distanceToSquared(root.position)>16 || dt<=0) {
      this.normalStage.copy(normal);
      this.bodyNormal.copy(normal);
    } else {
      const blend=1-Math.exp(-21*dt);
      this.normalStage.lerp(normal,blend);
      this.bodyNormal.lerp(this.normalStage,blend);
    }
    this.lastPoint.copy(root.position);
    this.desired.copy(this.bodyNormal).normalize().applyQuaternion(this.undo.copy(root.quaternion).invert());
  }

  align(rig: Skeleton, board: boolean, weight: number) {
    const yaw = rig.stanceGroup.rotation.y;
    const facing = Math.cos(yaw);
    // Convert the difference between deck and body support to the banked
    // stance before solving either leg. Fade through spins and reverts.
    const support=this.support.copy(this.up).applyAxisAngle(this.z,this.bank).applyAxisAngle(this.up,-yaw);
    this.desired.applyAxisAngle(this.z,this.bank).applyAxisAngle(this.up,-yaw);
    const blend=weight*facing*facing;
    const swing=this.correction.setFromUnitVectors(support,this.desired);
    swing.slerp(this.identity,1-blend/Math.sqrt(1+support.distanceToSquared(this.desired)/.0225));
    swing.multiply(this.undo.setFromAxisAngle(this.z,(this.bank-this.inclination)*facing*weight));
    support.copy(this.up).applyQuaternion(swing);
    this.hipAngle = Math.atan2(support.x,support.y);
    // At low speed the deck can bank well past the line of support.
    // Take some of that difference in the ankles instead of moving
    // the pelvis all the way across to the unloaded edge.
    if (board) {
      const trim = this.bank*(this.bank-this.inclination);
      const cuff = this.bank*facing;
      this.hipAngle += weight*cuff*(.14-.055*cuff)*THREE.MathUtils.smoothstep(trim,0,.111);
    }
    const body=rig.bodyYawGroup.quaternion.copy(swing);
    if(board)body.multiply(this.boardYaw);
    // Counter-rotate the soles before measuring them for the leg IK.
    this.undo.copy(body).invert();
    if(board)this.undo.multiply(this.boardYaw);
  }

  // The gaze already leads in azimuth. Pitch it towards the snow ahead
  // using the filtered slope, even when looking across a banked shoulder.
  sightLine(head: THREE.Bone, riding: number) {
    if (!head || riding<=0) return;
    head.updateWorldMatrix(true,false);
    const up=this.joint.copy(this.bodyNormal).transformDirection(this.inverse.copy(head.matrixWorld).invert());
    const axis=this.hand.set(up.y,-up.x,0);
    const pitch=.49*Math.tanh((up.z+.13)*2.2);
    head.quaternion.multiply(this.swing.setFromAxisAngle(axis.normalize(),pitch*riding));
  }

  sole(q: THREE.Quaternion) {
    q.premultiply(this.undo);
  }

  fall(group: THREE.Object3D, inp: AnimInput) {
    const roll = inp.fall?.roll ?? 0;
    const down = inp.fall?.down ?? 0;
    const lift = .24*down + Math.max(0,-Math.cos(roll))*1.16;
    group.position.set(0,lift,0);
    group.rotation.set(-.35*down,.52*down*Math.sign(roll),roll,'YXZ');
  }

  /** Targets relative to each shoulder keep the elbow bent during a
   * wind-up. The low hand reaches down towards the supporting knee. */
  hands(rig: Skeleton, board: boolean, weight: number, tail: boolean, unwind: number, plant: number,
        riding=0, facing=1, momentum=0, pole=0) {
    const ride = riding*(1-weight);
    if (weight<=0 && ride<=0) return;
    const turn = THREE.MathUtils.clamp(this.inclination*facing*1.32,-1,1);
    const reach = Math.hypot(turn,.05)-.05;
    this.inverse.copy(rig.stanceGroup.matrixWorld).invert();
    for (let i=0;i<2;i++) {
      if (!i && plant) continue;
      const {bones:b,stanceGroup:stance} = rig;
      const arm = i ? b.RightArm : b.LeftArm;
      const elbow = i ? b.RightForeArm : b.LeftForeArm;
      const wrist = i ? b.RightHand : b.LeftHand;
      if (!arm || !elbow || !wrist) continue;
      wrist.updateWorldMatrix(true,false);
      const side = i ? 1 : -1;
      const low = !!i === tail;
      const hand = this.hand;
      // Keep elbow travel in reserve even when the shoulders unwind.
      const end = this.joint.set(
        board ? .23 - .19*side*unwind : side*(low ? .22 : .36),
        low ? -.36 : .025 - .07*side*unwind,
        board ? side*(low ? .16 : .42) : -.32 - .11*side*unwind
      ).clampLength(0,board ? .423 : .41);
      if (ride>0 && board) {
        // Lead hand follows the next arc, trailing arm counters the
        // shoulders and stays clear of the thigh.
        const front = (1-side*facing)*.5;
        const lag = THREE.MathUtils.clamp(momentum,-1,1);
        const open = .74*reach+.26*this.pressure;
        const lift = this.wristLoad*(.09+.05*front);
        // Reach along the board early. Keep separation from the hips
        // through the heel-side sit and let the rear wrist trail lower.
        const balance=.66*open+.34*reach;
        hand.set(.14+.032*front+(.04+.025*front)*turn-.065*side*lag+.03*side*this.wristLoad,
          -.408+.021*front+balance*(.126+.283*front)-.04*front*turn+.071*side*lag+lift,
          side*(.201+.048*front+balance*(.226+.066*front))+.035*lag).clampLength(0,.46);
        end.lerp(hand,ride/(ride+weight));
      } else if (ride>0) {
        // Keep both grips ahead of the elbows through the edge change.
        hand.set(side*(.115+.035*this.pressure)+.064*turn,
          -.294-.064*this.extension+.058*reach-.062*side*turn+.053*side*momentum+.069*this.wristLoad,
          -.304-.08*reach+.087*side*pole+.014*side+.074*side*turn).clampLength(0,.42);
        end.lerp(hand,ride/(ride+weight));
      }
      end.add(hand.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(this.inverse));
      end.sub(hand.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(this.inverse)).multiplyScalar(weight+ride);
      this.arm.place(arm,elbow,wrist,stance,end.x,end.y,end.z);
      // Arm IK holds the old wrist orientation. Re-align the glove
      // with the new forearm, leaving a soft break at the wrist.
      const middle=i ? b.RightHandMiddle1 : b.LeftHandMiddle1;
      if (board && ride>0 && middle) {
        const axis=this.fingers.copy(middle.position).applyQuaternion(wrist.quaternion).normalize();
        const line=this.forearm.copy(wrist.position).normalize();
        const correction=this.swing.setFromUnitVectors(axis,line);
        wrist.quaternion.premultiply(correction.slerp(this.identity,1-.76*ride));
      }
    }
  }
}

export function hipFlex(thigh: number, knee: number, coil: number, pelvis: number, support: number) {
  const lean=.37+.104*THREE.MathUtils.smoothstep(knee,.47,1.53)+.07*coil;
  return thigh+support*Math.max(0,pelvis+knee-thigh+.043-lean)*.94;
}
