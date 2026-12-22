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
  private readonly across = new THREE.Vector3(1,0,0);
  private readonly z = new THREE.Vector3(0,0,1);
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
    // Retract under a quick loaded crossover, rise on a gentle edge release.
    this.flex = .33 * Math.min(1.1,pressure) + transfer * (inp.speedMs > 12 ? .53 : -.18)
      + .31*inp.landingImpact + (inp.wipedOut ? .5*(inp.fall?.down ?? 0) : 0);
  }

  align(rig: Skeleton, board: boolean, weight: number) {
    const facing = Math.cos(rig.stanceGroup.rotation.y);
    this.hipAngle = (this.inclination-this.bank)*facing*weight;
    const roll = -this.hipAngle;
    rig.bodyYawGroup.rotation.set(0,board ? -Math.PI/2 : 0,roll,'ZXY');
    // Undo the angulation in body coordinates before locking the soles.
    this.undo.setFromAxisAngle(board ? this.across : this.z,-roll);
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
    const reach = Math.abs(turn);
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
        // shoulders. On the toe edge reach down past the front knee.
        const lead = side*facing;
        hand.set(.15-.045*lead+.09*turn-.065*lead*turn,
          -.383+.157*reach+lead*(.125*turn-.024)+.098*side*momentum,
          side*(.124+.17*reach)+.081*momentum).clampLength(0,.427);
        end.lerp(hand,ride/(ride+weight));
      } else if (ride>0) {
        // Keep both grips ahead of the elbows through the edge change.
        hand.set(side*(.117+.06*side*turn),-.325+.07*reach-.04*side*turn+.06*side*momentum,
          -.24-.07*reach+.13*side*pole).clampLength(0,.414);
        end.lerp(hand,ride/(ride+weight));
      }
      end.add(hand.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(this.inverse));
      end.sub(hand.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(this.inverse)).multiplyScalar(weight+ride);
      this.arm.place(arm,elbow,wrist,stance,end.x,end.y,end.z);
    }
  }
}

export function hipFlex(thigh: number, knee: number, coil: number, pelvis: number, support: number) {
  const lean=.37+.104*THREE.MathUtils.smoothstep(knee,.47,1.53)+.07*coil;
  return thigh+support*Math.max(0,pelvis+knee-thigh+.043-lean)*.94;
}
