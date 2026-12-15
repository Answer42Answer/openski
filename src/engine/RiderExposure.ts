import * as THREE from 'three';

// The view follows the skis, not the individual hands or the head. Keep
// the previous projection of each joint, not the previous frame's colour.
const points=['Hips','Spine1','Spine2','Head','LeftArm','RightArm','LeftForeArm',
  'RightForeArm','LeftHand','RightHand','LeftLeg','RightLeg','LeftFoot','RightFoot'];

export interface ExposureRig {
  bones:Record<string,THREE.Bone>;
  poleL?:THREE.Object3D;
  poleR?:THREE.Object3D;
}

export class RiderExposure {
  static readonly count=points.length;
  private last?:ExposureRig;
  private valid=0;
  private projected=new Float32Array(points.length*2);
  private clip=new THREE.Vector4();

  project(rig:ExposureRig|null|undefined,origin:THREE.Vector3|undefined,
          vp:THREE.Matrix4,frame:THREE.Vector2,shutter:number,anchors:Float32Array,uv:Float32Array){
    const prior=rig===this.last?this.valid:0;
    this.valid=0;
    this.last=rig??undefined;
    if(!rig||!origin||!shutter)return false;
    let moving=false;
    for(let i=0;i<points.length;i++){
      const key=points[i],joint=rig.bones[key];
      const a=i*4,b=i*2;
      anchors[a+3]=0;
      if(!joint)continue;
      const m=joint.matrixWorld.elements;
      const p=this.clip.set(m[12],m[13]+(key==='Head'?.106:0),m[14],1);
      anchors[a]=p.x-origin.x;
      anchors[a+1]=p.y-origin.y;
      anchors[a+2]=p.z-origin.z;
      p.applyMatrix4(vp);
      if(p.w<.24||p.w>18)continue;
      this.valid|=1<<i;
      const x=p.x*.5/p.w,y=p.y*.5/p.w;
      const dx=this.projected[b]-x,dy=this.projected[b+1]-y;
      this.projected[b]=x;
      this.projected[b+1]=y;
      if(!(prior&(1<<i))||dx*dx+dy*dy>.0324)continue;
      anchors[a+3]=1;
      uv[b]=dx;
      uv[b+1]=dy;
      moving ||= shutter*shutter*((dx*frame.x)**2+(dy*frame.y)**2)>.16;
    }
    return moving;
  }
}
