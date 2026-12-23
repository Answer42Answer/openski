import * as THREE from 'three';
import type { AnimInput } from './SkiCharacterRig';

const {smoothstep,clamp} = THREE.MathUtils;
const length = 1.18;

/** Start the reach on unloading. The tip sweeps past the hand at ground
 * speed during the touch, then trails the wrist into the next arc. */
export class PolePlant {
  private loaded = 0;
  private readonly down = new THREE.Vector3(0,-1,0);
  private readonly target = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly correction = new THREE.Quaternion();
  remaining = 0;
  side = 1;

  update(inp: AnimInput, edge: number, rate: number, dt: number) {
    if (inp.airborne || inp.grinding || inp.wipedOut || inp.buttering || inp.tucking || inp.speedMs<3) {
      this.remaining=this.loaded=0;
      return;
    }
    this.remaining=Math.max(0,this.remaining-dt);
    if (Math.abs(edge)>.34) this.loaded=Math.sign(edge);
    if (this.loaded && !this.remaining && edge*this.loaded<.28 && rate*this.loaded<-.18) {
      this.side = this.loaded*(inp.ridingSwitch ? 1 : -1);
      this.remaining=.48;
      this.loaded=0;
    }
  }

  touch(pole: THREE.Object3D, side: number, upX: number, upY: number,
        lift: number, inp: AnimInput) {
    if (this.remaining<=0 || side!==this.side) return;
    const t=.48-this.remaining;
    const weight=smoothstep(t,.055,.194)*(1-smoothstep(t,.26,.43));
    if (!weight) return;
    const h=pole.position.x*upX+pole.position.y*upY+lift;
    const dot=clamp((.003-h)/length,-1,0);
    const span=Math.sqrt(1-dot*dot);
    const fore=span*.75*Math.tanh((t-.227)*inp.speedMs*2);
    const out=side*Math.sqrt(Math.max(0,span*span-fore*fore));
    const v=this.target.set(upX*dot+upY*out,upY*dot-upX*out,fore);
    const shaft=this.tip.copy(this.down).applyQuaternion(pole.quaternion);
    const q=this.correction.setFromUnitVectors(shaft,v);
    q.slerp(this.identity,1-weight);
    pole.quaternion.premultiply(q);
  }

  private readonly identity=new THREE.Quaternion();
  private readonly up=new THREE.Vector3();
  private readonly shaft=new THREE.Vector3();
  private readonly inverse=new THREE.Matrix4();

  /** The plant is solved on the ski plane. At full extension the tip can
   * reach a different slope or wind deposit. After suspension and rail
   * lift, pivot around the wrist to clear the actual snow at the tip. */
  clearSnow(pole:THREE.Object3D,ground:NonNullable<AnimInput['ground']>) {
    for(let i=0;i<4;i++){
      const p=this.tip.set(0,-length,0).applyMatrix4(pole.matrixWorld);
      const penetration=ground.getHeight(p.x,p.z)+.003-p.y;
      if(penetration<=.0001)return;
      // Against a steep uphill face, simply swinging the tip upward
      // can move it farther into the hill. Solve against the tangent
      // plane at the new footprint, then recheck the curved surface.
      if(!i)this.inverse.copy(pole.parent!.matrixWorld).invert();
      ground.getNormal(p.x,p.z,this.up,.22);
      const depth=penetration*this.up.y;
      this.up.transformDirection(this.inverse);
      const shaft=this.shaft.copy(this.down).applyQuaternion(pole.quaternion);
      const y=shaft.dot(this.up);
      const raise=clamp(y+(depth*(i?1.2:1)+.001)/length,-1,1);
      const flat=this.target.copy(shaft).addScaledVector(this.up,-y);
      if(flat.lengthSq()<1e-8)flat.set(0,0,1).projectOnPlane(this.up);
      flat.setLength(Math.sqrt(1-raise*raise)).addScaledVector(this.up,raise);
      pole.quaternion.premultiply(this.correction.setFromUnitVectors(shaft,flat));
      pole.updateMatrixWorld(true);
    }
  }
}
