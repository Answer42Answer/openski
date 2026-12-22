import * as THREE from 'three';
import { BoardLeg } from './BoardLeg';
import { BoardBindings, DeckFlex, type DeckSample } from './DeckFlex';
import type { AnimInput } from './SkiCharacterRig';

interface Legs {
  stanceGroup: THREE.Group;
  bodyYawGroup: THREE.Group;
  bones: Record<string,THREE.Bone>;
}

/** Share the actual runner frames between pose, contact, snow and probes. */
export class PressPose {
  readonly board = new DeckFlex(true);
  readonly left = new DeckFlex(false);
  readonly right = new DeckFlex(false);
  readonly bindings = new BoardBindings();
  readonly patch = new THREE.Vector3();
  private readonly ik = new BoardLeg();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly joint = new THREE.Vector3();
  private readonly knee = new THREE.Vector3();
  private readonly ankle = new THREE.Vector3();
  private readonly inverse = new THREE.Matrix4();
  private loaded = this.board;
  private contactZ = 0;
  private pivot = 0;
  private upperBody = 0;
  active = false;
  finished = false;
  yaw = 0;
  shoulder = 0;
  look = 0;
  switchBlend = 0;
  absorb = 0;
  hop = 0;

  update(inp: AnimInput, board: boolean, edge: number) {
    const b = inp.butter;
    const weight = inp.buttering;
    const tail = inp.butterVariant === 1;
    const dir = inp.butterDir ?? 1;
    const active = b?.active ?? (weight > 0);
    this.finished = this.active && !active;
    this.active = active;
    this.yaw = b?.localYaw ?? (active ? inp.butterSpinYaw : 0);
    this.hop = (b?.hop ?? 0) / .25;
    this.pivot = b?.pivot ?? weight;
    this.shoulder = b?.shoulder ?? .38*dir*weight;
    this.look = b?.look ?? dir*weight;
    this.switchBlend = b?.switchBlend ?? 0;
    this.absorb = b?.absorb ?? 0;
    this.upperBody = Math.max(weight, this.pivot);
    const carve = inp.airborne || inp.grinding || inp.wipedOut ? 0 :
      Math.min(1, Math.abs(edge) * inp.speedMs / 12);
    if (board) {
      this.loaded = this.board;
      this.board.set(weight, tail, carve, inp.butterVariant === 2 ? 1.08 : 1);
      this.bindings.update(this.board);
    } else {
      // Transfer pressure onto the supporting ski, particularly in a scissor.
      const share = dir * (inp.butterVariant === 2 ? .19 : .055);
      this.loaded = dir > 0 ? this.left : this.right;
      this.left.set(weight, tail, carve*(1-.5*edge), 1+share);
      this.right.set(weight, tail, carve*(1+.5*edge), 1-share);
    }
    this.contactZ = (tail ? 1 : -1) * (board ? .405 : .34);
    return this.upperBody;
  }

  /** Carry the loaded point with the sliding base instead of rotating the
   * board about its midpoint. A fraction of the turn slips across the snow. */
  offset(group: THREE.Object3D, stance: THREE.Group, skiL?: THREE.Object3D, skiR?: THREE.Object3D) {
    if (!this.active) return;
    const ski = this.loaded === this.left ? skiL : this.loaded === this.right ? skiR : undefined;
    const p = this.a.set(0,0,this.contactZ);
    if (ski) p.applyQuaternion(ski.quaternion).add(ski.position);
    p.applyQuaternion(stance.quaternion);
    const slip = .82*this.pivot;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    group.position.x += slip * ((1-c)*p.x - s*p.z);
    group.position.z += slip * ((1-c)*p.z + s*p.x);
  }

  contact() {
    if (this.active) this.loaded.world(this.contactZ, this.patch);
  }

  sample(board: boolean) {
    const points: DeckSample[] = [];
    (board ? this.board : this.left).sample(points,0);
    if (!board) this.right.sample(points,1);
    return points;
  }

  placeBoard(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, slide: number,
             tail: boolean, tripod: boolean, duck: number, hipAngle = 0, balance = 0, bank = 0) {
    const {left,right} = this.bindings;
    const body = rig.bodyYawGroup.position;
    this.a.subVectors(left,l);
    this.b.subVectors(right,r);
    body.addVectors(this.a,this.b).multiplyScalar(.5);
    const w = this.upperBody;
    const hip = this.joint.setFromMatrixPosition(rig.bones.Hips.matrixWorld)
      .applyMatrix4(this.inverse.copy(rig.stanceGroup.matrixWorld).invert());
    body.z = THREE.MathUtils.lerp(body.z-slide, (tail ? .302 : -.302)-hip.z, w);
    body.y -= .099*w + .047*this.absorb;
    // The base centre rides above the supporting edge when rolled.
    body.x = THREE.MathUtils.lerp(body.x, (body.y+hip.y-.032)*Math.tan(hipAngle)-hip.x
      + .112*Math.sin(bank), balance*(1-w));
    if (tripod) {
      body.x = THREE.MathUtils.lerp(body.x, -.052-hip.x, w);
      body.y = THREE.MathUtils.lerp(body.y, .568-hip.y, w);
    }
    this.solve(rig, duck);
  }

  plantHand(rig: Legs, weight: number) {
    const {LeftArm, LeftForeArm, LeftHand} = rig.bones;
    LeftHand.updateWorldMatrix(true,false);
    const hand = this.joint.setFromMatrixPosition(LeftHand.matrixWorld)
      .applyMatrix4(this.inverse.copy(rig.stanceGroup.matrixWorld).invert());
    // Reach past the nose-side knee as the pelvis drops into the tripod.
    const delta = this.a.set(.214,.122,-.59).sub(hand).multiplyScalar(weight);
    this.ik.place(LeftArm,LeftForeArm,LeftHand,rig.stanceGroup,delta.x,delta.y,delta.z);
  }

  // Share the press reach limits and boot lock with an edged pair of skis.
  carveSkis(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, roll: number, angle: number, weight: number) {
    const hip = this.joint.setFromMatrixPosition(rig.bones.Hips.matrixWorld)
      .applyMatrix4(this.inverse.copy(rig.stanceGroup.matrixWorld).invert());
    const midY = (l.y+r.y)*.5;
    const spread = .163 + .032*Math.abs(Math.sin(roll));
    const x = spread*Math.cos(roll), y = spread*Math.sin(roll);
    this.a.set(-x-l.x,midY-y-l.y,0).multiplyScalar(weight);
    this.b.set(x-r.x,midY+y-r.y,0).multiplyScalar(weight);
    rig.bodyYawGroup.position.x = ((hip.y-midY)*Math.tan(angle)-hip.x-.046*Math.sin(roll))*weight;
    this.solve(rig,0);
  }

  placeSkis(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, tail: boolean, scissor: boolean, dir: number) {
    const w = this.upperBody;
    const midZ = (l.z + r.z)*.5;
    const midY = (l.y + r.y)*.5;
    const stagger = (scissor ? -.182 : tail ? .105 : -.092)*dir;
    const level = THREE.MathUtils.smoothstep(w,0,.45);
    this.a.set(0, (midY-l.y)*level, (midZ-l.z+stagger)*w);
    this.b.set(0, (midY-r.y)*level, (midZ-r.z-stagger)*w);
    const shift = rig.bodyYawGroup.position;
    shift.x = (scissor ? -.138 : -.124)*w*dir;
    shift.y = -.071*w - .047*this.absorb;
    shift.z = (scissor ? -.25 : tail ? .114 : -.152)*w;
    this.solve(rig,0);
  }

  private solve(rig: Legs, duck: number) {
    const bones = rig.bones, shift = rig.bodyYawGroup.position, stance = rig.stanceGroup;
    this.a.sub(shift);
    this.b.sub(shift);
    // Leave knee travel in reserve even at maximum stance width. Lower the
    // pelvis before solving either leg so a reach clamp cannot unseat a boot.
    this.inverse.copy(stance.matrixWorld).invert();
    const lower = Math.max(0,
      this.drop(bones.LeftUpLeg,bones.LeftLeg,bones.LeftFoot,this.a),
      this.drop(bones.RightUpLeg,bones.RightLeg,bones.RightFoot,this.b));
    shift.y -= lower;
    this.a.y += lower;
    this.b.y += lower;
    this.ik.place(bones.LeftUpLeg,bones.LeftLeg,bones.LeftFoot,stance,this.a.x,this.a.y,this.a.z,-duck);
    this.ik.place(bones.RightUpLeg,bones.RightLeg,bones.RightFoot,stance,this.b.x,this.b.y,this.b.z,duck);
  }

  private drop(upper: THREE.Bone, lower: THREE.Bone, foot: THREE.Bone, delta: THREE.Vector3) {
    const hip = this.joint.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(this.inverse);
    const knee = this.knee.setFromMatrixPosition(lower.matrixWorld).applyMatrix4(this.inverse);
    const ankle = this.ankle.setFromMatrixPosition(foot.matrixWorld).applyMatrix4(this.inverse);
    const reach = .995*(knee.distanceTo(hip)+ankle.distanceTo(knee));
    ankle.sub(hip).add(delta);
    return -ankle.y - Math.sqrt(Math.max(0, reach*reach-ankle.x*ankle.x-ankle.z*ankle.z));
  }
}
