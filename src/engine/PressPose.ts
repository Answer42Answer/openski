import * as THREE from 'three';
import { VerticalTravel } from './VerticalTravel';
import { softCeiling } from './EdgeContact';
import { BoardLeg } from './BoardLeg';
import { BoardBindings, DeckFlex, type DeckSample } from './DeckFlex';
import type { AnimInput } from './SkiCharacterRig';

interface Legs {
  poleL?: THREE.Object3D;
  poleR?: THREE.Object3D;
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
  /** World-space point under load. Slip is the fraction of the patch's
   * horizontal velocity perpendicular to the runner. Both values are 0–1. */
  readonly patch = Object.assign(new THREE.Vector3(),{pressure:0, slip:0});
  readonly duckAngle = THREE.MathUtils.degToRad(12);
  private readonly ik = new BoardLeg(Math.tan(this.duckAngle));
  private readonly suspension = new VerticalTravel();
  private readonly vertical = new THREE.Vector3(0,1,0);
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly joint = new THREE.Vector3();
  private readonly knee = new THREE.Vector3();
  private readonly ankle = new THREE.Vector3();
  private readonly inverse = new THREE.Matrix4();
  private loaded = this.board;
  private contactZ = 0;
  private chatter = 0;
  private pivot = 0;
  private upperBody = 0;
  active = false;
  finished = false;
  yaw = 0;
  shoulder = 0;
  look = 0;
  switchBlend = 0;
  absorb = 0;
  follow = 0;
  hop = 0;

  update(inp: AnimInput, board: boolean, edge: number) {
    const b = inp.butter;
    const weight = inp.buttering;
    const tail = inp.butterVariant === 1;
    const dir = b?.support ?? inp.butterDir ?? 1;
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
    // The skis settle first. Carry the counter-rotation through the exit
    // while the knee, torso and arm springs unload at different rates.
    this.follow = Math.max(this.absorb,this.follow-2.15*Math.min(inp.dt,.045));
    if (inp.airborne || inp.wipedOut || b?.phase==='setup') this.follow = 0;
    this.upperBody = Math.max(weight, this.pivot);
    const carve = inp.airborne || inp.grinding || inp.wipedOut ? 0 :
      Math.min(1, Math.abs(edge) * inp.speedMs / 12);
    const press = (inp.butterVariant ?? 0) < 2;
    // Fold the high-frequency buzz down to the shovel's first visible
    // mode. Integrate phase so changing speed doesn't jump the tips.
    const speed=THREE.MathUtils.smoothstep(inp.speedMs,1,23);
    this.chatter=(this.chatter+inp.dt*(44+31*speed+7*Math.abs(edge)))%(2*Math.PI);
    const ripple=active ? 0 : (inp.frame?.corduroy??0)*speed*(.014+.007*Math.abs(edge));
    const buzz=ripple*Math.sin(this.chatter);
    if (board) {
      this.loaded = this.board;
      this.board.set(weight, tail, carve, inp.butterVariant === 2 ? 1.08 : 1, press,buzz);
      this.bindings.update(this.board);
    } else {
      // Transfer pressure onto the supporting ski, particularly in a scissor.
      const share = dir * (inp.butterVariant === 2 ? .19 : .021);
      this.loaded = dir > 0 ? this.left : this.right;
      this.left.set(weight, tail, carve*(1-.5*edge), 1+share, press,buzz);
      this.right.set(weight, tail, carve*(1+.5*edge), 1-share, press,ripple*Math.sin(this.chatter+1.16));
    }
    // Keep the pivot on the inner end of the pressure patch, just
    // ahead of the loaded mount. A ski also leads its partner here.
    this.contactZ = (tail ? 1 : -1)*(board ? .464 : .312)*(b?.contactEnd ?? 1);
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

  contact(inp:AnimInput) {
    const p=this.patch;
    const previous=p.pressure, x=p.x, z=p.z;
    p.pressure=p.slip=0;
    if(!this.active || inp.airborne || inp.wipedOut || this.hop>0) return;
    this.loaded.world(this.contactZ,p);
    p.pressure=this.upperBody;
    if(previous<=0)return;
    const dx=p.x-x,dz=p.z-z;
    const axis=this.loaded.world(this.contactZ+.1,this.a).sub(p);
    const length=Math.hypot(dx,dz)*Math.hypot(axis.x,axis.z);
    if(length>1e-6)p.slip=Math.min(1,Math.abs(dx*axis.z-dz*axis.x)/length);
  }

  sample(board: boolean) {
    const points: DeckSample[] = [];
    (board ? this.board : this.left).sample(points,0);
    if (!board) this.right.sample(points,1);
    return points;
  }

  placeBoard(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, slide: number,
             tail: boolean, tripod: boolean, planted: number, hipAngle: number, bank: number, flex: number, ride: number) {
    const {left,right} = this.bindings;
    const body = rig.bodyYawGroup.position;
    this.a.subVectors(left,l);
    this.b.subVectors(right,r);
    body.addVectors(this.a,this.b).multiplyScalar(.5);
    const w = this.upperBody;
    const hip = this.joint.setFromMatrixPosition(rig.bones.Hips.matrixWorld)
      .applyMatrix4(this.inverse.copy(rig.stanceGroup.matrixWorld).invert());
    body.z = THREE.MathUtils.lerp(body.z-slide, (tail ? .347 : -.347)-hip.z, w);
    // Set the pelvis before solving the two pinned legs. The heel edge
    // needs less knee travel than the toe side, where the cuffs load up.
    const toe = .5*(Math.hypot(bank,.08)+bank);
    const height = .94 - .123*flex - .017*toe + .197*(toe-bank);
    body.y = THREE.MathUtils.lerp(body.y,height-hip.y,ride);
    body.y = THREE.MathUtils.lerp(body.y,.80-hip.y,w)-.044*this.absorb;
    // The base centre rides above the supporting edge when rolled.
    body.x = THREE.MathUtils.lerp(body.x, (body.y+hip.y-.032)*Math.tan(hipAngle)-hip.x
      + .145*Math.sin(bank) + ride*(.194*Math.sin(bank)**2-.094*toe), planted*(1-w));
    if (tripod) {
      body.x = THREE.MathUtils.lerp(body.x, -.052-hip.x, w);
      body.y = THREE.MathUtils.lerp(body.y, .568-hip.y, w);
    }
    this.solve(rig, planted);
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

  runnerOrigins(l: THREE.Vector3,r: THREE.Vector3,yawL: number,yawR: number) {
    l.sub(this.a.copy(this.left.sole).applyAxisAngle(this.vertical,yawL));
    r.sub(this.b.copy(this.right.sole).applyAxisAngle(this.vertical,yawR));
  }

  placeSkis(rig: Legs, l: THREE.Vector3, r: THREE.Vector3, tail: boolean, scissor: boolean, dir: number) {
    const w = this.upperBody;
    const midZ = (l.z + r.z)*.5;
    const midY = (l.y + r.y)*.5;
    const stagger = (scissor ? -.182 : tail ? .029 : -.032)*dir;
    const level = THREE.MathUtils.smoothstep(w,0,.45);
    this.a.set((-.15-l.x)*w, (midY-l.y)*level+this.left.sole.y-.03, (midZ-l.z+stagger)*w);
    this.b.set((.15-r.x)*w, (midY-r.y)*level+this.right.sole.y-.03, (midZ-r.z-stagger)*w);
    const shift = rig.bodyYawGroup.position;
    // The parallel stance has already moved the pelvis. The measured
    // soles include that translation, so solve only the additional reach.
    this.a.add(shift);
    this.b.add(shift);
    shift.x -= (scissor ? .135 : .155)*w*dir;
    const hip = this.joint.setFromMatrixPosition(rig.bones.Hips.matrixWorld)
      .applyMatrix4(this.inverse.copy(rig.stanceGroup.matrixWorld).invert());
    const height = scissor ? .71 : .80 - .085*this.hop;
    shift.y += (midY+height-hip.y)*w - .055*this.absorb;
    shift.z += (midZ+(scissor ? -.16 : tail ? .24 : -.221)-hip.z)*w;
    this.solve(rig,0);
  }

  // Solve a small additional suspension stroke after settling the rails.
  // Both boots stay fixed, including their pitch on the loaded deck.
  cushion(rig: Legs, inp: AnimInput, dt: number, reset: boolean) {
    const {frame}=inp, b=rig.bones;
    if(!frame || !b.Head)return;
    const y=b.Head.getWorldPosition(this.joint).y;
    const release=reset || inp.grinding || inp.wipedOut || this.upperBody>0 || (inp.airborne && !frame.coastingAir);
    const rate=frame.terrainContact ? 16.8 : 9.45;
    const offset=this.suspension.follow(y,dt,rate,THREE.MathUtils.smoothstep(frame.absorption,0,.4),release)-y;
    if(Math.abs(offset)<=.0001)return;
    b.LeftFoot.updateWorldMatrix(true,false);
    b.RightFoot.updateWorldMatrix(true,false);
    const up=rig.stanceGroup.matrixWorld.elements[5];
    const dy=softCeiling(-softCeiling(-offset/Math.max(.6,up),.45,.028),.155,.026);
    const body=rig.bodyYawGroup.position;
    this.a.copy(body);
    this.b.copy(body);
    const before=body.y;
    body.y+=dy;
    this.solve(rig,0);
    const lift=body.y-before;
    if(rig.poleL)rig.poleL.position.y+=lift;
    if(rig.poleR)rig.poleR.position.y+=lift;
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
