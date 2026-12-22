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
}
