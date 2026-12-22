import * as THREE from 'three';

/** Solve in the hip parent's space. Each leg can bend independently when
 * the pelvis travels down the board. Keep the measured boot orientation
 * and the bend plane, including the change of stance in a revert. */
export class BoardLeg {
  private readonly a=new THREE.Vector3();
  private readonly b=new THREE.Vector3();
  private readonly direction=new THREE.Vector3();
  private readonly pole=new THREE.Vector3();
  private readonly target=new THREE.Vector3();
  private readonly delta=new THREE.Vector3();
  private readonly toParent=new THREE.Matrix4();
  private readonly linear=new THREE.Matrix3();
  private readonly oldLower=new THREE.Quaternion();
  private readonly newLower=new THREE.Quaternion();
  private readonly change=new THREE.Quaternion();

  constructor(private readonly toeSlope = .36) {}

  place(upper:THREE.Bone,lower:THREE.Bone,foot:THREE.Bone,stance:THREE.Object3D,
      x:number,y:number,z:number,duck=0,shin?:THREE.Vector3,weight=1){
    if(!upper?.parent||lower?.parent!==upper||foot?.parent!==lower)return;
    const {a,b,direction:d,pole,target,delta,change,oldLower,newLower}=this;
    this.toParent.copy(upper.parent.matrixWorld).invert().multiply(stance.matrixWorld);
    delta.set(x,y,z).applyMatrix3(this.linear.setFromMatrix4(this.toParent));
    oldLower.multiplyQuaternions(upper.quaternion,lower.quaternion);
    a.copy(lower.position).applyQuaternion(upper.quaternion);
    b.copy(foot.position).applyQuaternion(oldLower);
    const u=a.length(),v=b.length();
    d.addVectors(a,b).add(delta);
    pole.crossVectors(a,b);
    if(u<1e-6||v<1e-6||d.lengthSq()<1e-12||pole.lengthSq()<1e-16)return;
    const reach=THREE.MathUtils.clamp(d.length(),Math.abs(u-v)+1e-7,u+v-1e-7);
    d.normalize();
    pole.crossVectors(d,pole).normalize();
    if(shin){
      // Project the desired ankle-to-knee ray onto the knee circle.
      delta.copy(shin).applyMatrix3(this.linear);
      delta.addScaledVector(d,-delta.dot(d)).normalize();
      pole.lerp(delta,weight).normalize();
    }else if(duck){
      // The duck stance faces +X across the board. Project the toe
      // direction into the knee plane instead of letting the wider
      // binding spacing drive the knees apart as the pelvis drops.
      delta.set(1,0,Math.sign(duck)*this.toeSlope).applyMatrix3(this.linear);
      delta.addScaledVector(d,-delta.dot(d)).normalize();
      pole.lerp(delta,Math.abs(duck)).normalize();
    }
    const projection=(u*u-v*v+reach*reach)/(2*reach);
    const height=Math.sqrt(Math.max(0,u*u-projection*projection));
    target.copy(d).multiplyScalar(projection).addScaledVector(pole,height);
    change.setFromUnitVectors(a.normalize(),delta.copy(target).normalize());
    upper.quaternion.premultiply(change);
    d.multiplyScalar(reach).sub(target).normalize();
    newLower.setFromUnitVectors(b.normalize(),d).multiply(oldLower);
    lower.quaternion.copy(upper.quaternion).invert().multiply(newLower);
    foot.quaternion.premultiply(change.copy(newLower).invert().multiply(oldLower));
  }
}
