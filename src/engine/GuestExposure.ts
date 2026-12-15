import * as THREE from 'three';

/** Use the crown of the helmet as a reference for crouching and turning.
 * Extract one landmark from each exported pose. Index sets may differ at
 * distance but the Blender vertex and its seven displacements are shared. */
export function helmetLandmark(gear:THREE.BufferGeometry){
  const {position}=gear.attributes;
  let top=0;
  for(let i=1;i<position.count;i++)if(position.getY(i)>position.getY(top))top=i;
  return [position,...gear.morphAttributes.position].map(attr=>
    new THREE.Vector3().fromBufferAttribute(attr,top));
}

export class PassingGuest {
  transform?:THREE.Matrix4;
  readonly crown=new THREE.Vector3();
  set(transform:THREE.Matrix4,marker:THREE.Vector3[],weights:Float32Array,reach:Float32Array,i:number){
    this.transform=transform;
    this.crown.copy(marker[0]);
    for(let k=0;k<5;k++)this.crown.addScaledVector(marker[k+1],weights[5*i+k]);
    this.crown.addScaledVector(marker[6],reach[i*2]).addScaledVector(marker[7],reach[i*2+1]);
  }
}

/** Reproject a passing guest using the two actual instance poses. Position
 * is relative to the skis. The upper body also has its own morph motion.
 * Pose objects remain stable when the visibility batches are reordered. */
export class GuestExposure {
  private previous?:THREE.Matrix4;
  private pose=new THREE.Matrix4();
  private crown=new THREE.Vector3();
  private delta=new THREE.Vector3();
  project(guest:PassingGuest|undefined,inverse:THREE.Matrix4,last:THREE.Matrix4,
          local:THREE.Matrix4,projected:THREE.Matrix4,flex:THREE.Vector3){
    const transform=guest?.transform;
    if(!transform||!guest||transform.elements[5]<.61){
      this.previous=undefined;
      return false;
    }
    const valid=transform===this.previous&&
      this.delta.setFromMatrixPosition(transform).distanceToSquared(
        flex.setFromMatrixPosition(this.pose))<5.76&&guest.crown.distanceToSquared(this.crown)<.25;
    if(valid){
      local.copy(transform).invert().multiply(inverse);
      projected.multiplyMatrices(last,this.pose);
      flex.subVectors(this.crown,guest.crown);
    }
    this.pose.copy(transform);
    this.previous=transform;
    this.crown.copy(guest.crown);
    return valid;
  }
}
