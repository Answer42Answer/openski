import * as THREE from 'three';
import {bootFrame} from './Tailor';

/** Four nonnegative weights evaluate a cubic B-spline over the five
 * joint sections. Clamp the end sections to their adjacent rigid bones.
 * No per-frame reskinning of the CPU mesh. */
export function jointSpan(t:number,ids:number[],b:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,
    w:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,i:number){
  const u=Math.max(0,Math.min(6,t*6)),j=Math.min(5,Math.floor(u)),s=u-j,f=1-s;
  b.setXYZW(i,ids[Math.max(0,j-2)],ids[Math.max(0,j-1)],ids[Math.min(4,j)],ids[Math.min(4,j+1)]);
  w.setXYZW(i,f*f*f/6,(4-6*s*s+3*s*s*s)/6,(4-6*f*f+3*f*f*f)/6,s*s*s/6);
}

/** The wider knee spline can reach both a gaiter and the inside leg
 * joining the seat. Preserve their original weights. The two clamped
 * spline indices at either end are identical, leaving a spare slot. */
export function bindSection(t:number,ids:number[],b:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,
  w:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,i:number){
  let support=-1,amount=0;
  for(let k=0;k<4;k++){
    const a=w.getComponent(i,k);
    if(!a)continue;
    const id=b.getComponent(i,k);
    if(id===ids[0]||id===ids[4])continue;
    if(support!==-1&&support!==id)return;
    support=id;amount+=a;
  }
  if(amount>.999999||amount>0&&(t>=1/3&&t<2/3))return;
  jointSpan(t,ids,b,w,i);
  if(!amount)return;
  const slot=t<.5?0:3,near=t<.5?1:2;
  w.setComponent(i,near,w.getComponent(i,near)+w.getComponent(i,slot));
  for(let k=0;k<4;k++)w.setComponent(i,k,w.getComponent(i,k)*(1-amount));
  b.setComponent(i,slot,support);
  w.setComponent(i,slot,amount);
}

/** Direction of the inside seam at the centre of a bent joint. Subtract
 * the two tangents before bringing the result back to the mid-pose.
 * Global rotation and lift sway must not move wrinkles around the limb. */
export function hingePlane(axis:THREE.Vector3,side:number,a:THREE.Quaternion,b:THREE.Quaternion,
    out:Float32Array,d:THREE.Vector3,t:THREE.Vector3,q:THREE.Quaternion){
  d.copy(axis).applyQuaternion(b).sub(t.copy(axis).applyQuaternion(a))
    .applyQuaternion(q.slerpQuaternions(a,b,.5).invert());
  const offset=side<0?0:2;
  const x=axis.x?d.y:d.x;
  // A near-straight limb has no stable crease direction. Release it.
  const scale=1/Math.max(.14,Math.hypot(x,d.z));
  out[offset]=x*scale;
  out[offset+1]=d.z*scale;
}

/** Recover the longitudinal derivative of each influence on the cut
 * before rendering. Joint indices change at spline boundaries and a
 * clamped endpoint can occupy several slots. Store the first three
 * derivatives as signed shorts, padded to an 8-byte Metal stride. The fourth is minus their sum. */
export function seamSlopes(g:THREE.BufferGeometry){
  const {position:p,skinIndex:b,skinWeight:w}=g.attributes;
  const packed=new Int16Array(4*p.count);
  const weight=(i:number,id:number)=>{
    let v=0;
    for(let k=0;k<4;k++)if(b.getComponent(i,k)===id)v+=w.getComponent(i,k);
    return v;
  };
  for(const [base,stride,start,end,axis] of g.userData.seamRuns??[]){
    for(let i=base+start*stride;i<base+end*stride;i++){
      const length=p.getComponent(i+stride,axis)-p.getComponent(i-stride,axis);
      if(Math.abs(length)<.001)continue;
      for(let k=0;k<3;k++){
        const id=b.getComponent(i,k);
        if(k>0&&id===b.getX(i)||k>1&&id===b.getY(i))continue;
        const change=(weight(i+stride,id)-weight(i-stride,id))/length;
        packed[i*4+k]=Math.round(32767*THREE.MathUtils.clamp(change/16,-1,1));
      }
    }
  }
  g.setAttribute('seamSlope',new THREE.Int16BufferAttribute(packed,4,true));
}

/** Five control sections per joint, in rig-local coordinates. Both the
 * colour and shadow passes use these matrices.
 * The glove only uses each digit's first bone. Reuse vacant distal slots
 * to stay within the existing 49-matrix mobile palette. */
export class ClothBends {
  /** Longitudinal compression over four intervals and four radial
   * directions per limb, measured in its moving crease frame. */
  readonly strain=new Float32Array(4*4*4);
  private station=new Float64Array(12);
  private boots:{from:number,to:number,offset:THREE.Matrix4}[]=[];
  private spans:{ids:number[],centre:THREE.Vector3,axis:THREE.Vector3,r:number,sign:number}[]=[];
  private A=new THREE.Matrix4();
  private B=new THREE.Matrix4();
  private mid=new THREE.Matrix4();
  private qa=new THREE.Quaternion();
  private qb=new THREE.Quaternion();
  private q=new THREE.Quaternion();
  private p=new THREE.Vector3();
  private d=new THREE.Vector3();
  private target=new THREE.Vector3();
  private incoming=new THREE.Vector3();
  private outgoing=new THREE.Vector3();
  private seam=new THREE.Vector3();
  private sa=new THREE.Vector3();
  private sb=new THREE.Vector3();

  constructor(skeleton:THREE.Skeleton,meshes:THREE.SkinnedMesh[]){
    const joint=(name:string)=>skeleton.bones.findIndex(b=>b.name.endsWith(name));
    const occupied=new Set<number>();
    for(const {geometry:g} of meshes){
      const b=g.attributes.skinIndex.array,w=g.attributes.skinWeight.array;
      for(let i=0;i<b.length;i++)if(w[i]>0)occupied.add(b[i]);
    }
    // The cuff has its own foot-relative bind transform. Only the cuff
    // uses this slot. Avoid shifting the shin as the boot leans forward.
    for(const side of [-1,1]){
      const prefix=side<0?'Left':'Right',to=joint(prefix+'HandPinky2');
      if(occupied.has(to))this.boots.push({from:joint(prefix+'Foot'),to,offset:bootFrame(side)});
    }
    for(const sign of [-1,1])for(const arm of [false,true]){
      const prefix=sign<0?'Left':'Right';
      const free=(arm?['Middle3','Ring2','Ring3']:['Index2','Index3','Middle2'])
        .map(s=>joint(prefix+'Hand'+s));
      if(free.some(i=>i<0||occupied.has(i)))continue;
      const lower=joint(prefix+(arm?'Arm':'Leg')),upper=joint(prefix+(arm?'ForeArm':'UpLeg'));
      if(lower<0||upper<0)continue;
      const ref=skeleton.boneInverses[arm?upper:lower].clone().invert();
      const centre=new THREE.Vector3().setFromMatrixPosition(ref);
      const axis=arm?new THREE.Vector3(sign,0,0):new THREE.Vector3(0,1,0);
      const r=arm?.171:.196;
      const ids=[lower,...free,upper];
      for(const {geometry:g,material} of meshes){
        if(Array.isArray(material)||material.name!==(arm?'Mat_JacketPrimary':'Mat_SnowPants'))continue;
        const {position:p,skinIndex:b,skinWeight:w}=g.attributes;
        for(let i=0;i<p.count;i++){
          if((arm?p.getX(i):g.attributes.patternSide.getX(i))*sign<=0)continue;
          const h=arm?(p.getX(i)-centre.x)*sign:p.getY(i)-centre.y;
          if(Math.abs(h)>=r)continue;
          // Smooth the slope across the four former straight intervals.
          bindSection((h/r+1)*.5,ids,b,w,i);
        }
      }
      this.spans.push({ids,centre,axis,r,sign});
    }
    for(const {geometry:g} of meshes)if(g.userData.seamRuns)seamSlopes(g);
  }

  private fabricLengths(ids:number[],centre:THREE.Vector3,axis:THREE.Vector3,r:number,
    sign:number,matrices:Float32Array,scale:number){
    const arm=axis.x!==0,base=((arm?0:2)+(sign>0?1:0))*16;
    const prior=this.station,p=this.d,section=this.mid,plane=this.seam;
    const radius=arm?.077:.105,rest=.5*r*Math.max(1e-6,scale);
    const nx=arm?plane.y:plane.x,nz=plane.z;
    const lateral=arm?1:sign;
    for(let k=0;k<=4;k++){
      section.fromArray(matrices,ids[k]*16);
      for(let face=0;face<4;face++){
        const u=face<2?radius:-radius;
        const x=u*(face%2?-nz*lateral:nx),z=u*(face%2?nx*lateral:nz);
        p.set(arm?0:x,arm?x:0,z).add(centre).addScaledVector(axis,(k-2)*.5*r)
          .applyMatrix4(section);
        const a=face*3;
        if(k){
          const dx=p.x-prior[a],dy=p.y-prior[a+1],dz=p.z-prior[a+2];
          this.strain[base+4*(k-1)+face]=THREE.MathUtils.clamp(
            1-Math.sqrt(dx*dx+dy*dy+dz*dz)/rest,-.8,.86);
        }
        prior[a]=p.x;prior[a+1]=p.y;prior[a+2]=p.z;
      }
    }
  }

  update(palette:Float32Array,elbows:Float32Array,knees:Float32Array){
    const {A,B,qa,qb,q,p,d,sa,sb,target,mid,incoming,outgoing,seam}=this;
    for(const {from,to,offset} of this.boots)
      mid.fromArray(palette,from*16).multiply(offset).toArray(palette,to*16);
    for(const {ids,centre,axis,r,sign} of this.spans){
      A.fromArray(palette,ids[0]*16).decompose(p,qa,sa);
      B.fromArray(palette,ids[4]*16).decompose(p,qb,sb);
      const plane=axis.x?elbows:knees;
      hingePlane(axis,sign,qa,qb,plane,d,target,q);
      const k=sign<0?0:2;
      seam.set(axis.x?0:plane[k],axis.x?plane[k]:0,plane[k+1]);
      incoming.copy(axis).applyQuaternion(qa);
      outgoing.copy(axis).applyQuaternion(qb);
      // The inside arc loses length much faster than the joint centre.
      // A full circular section can fold back over itself at deep flex.
      // Take up that slack perpendicular to the hinge, holding the outer
      // panel in place. Do not let arm or leg twist trigger compression.
      const angle=Math.acos(THREE.MathUtils.clamp(incoming.dot(outgoing),-1,1));
      const squeeze=THREE.MathUtils.clamp((angle-1.18)*.55,0,.64);
      const anchor=axis.x?.073:.101;
      incoming.multiplyScalar(axis.x?sa.x:sa.y);
      outgoing.multiplyScalar(axis.x?sb.x:sb.y);
      p.copy(centre).applyMatrix4(A);
      for(let j=1;j<4;j++){
        // Concentrate rotation around the patella and olecranon at
        // skiing angles. Spread it back out at a deep squat where the
        // inner panels run out of length before the outer surface.
        const v=(j-2)*.5;
        const tuck=THREE.MathUtils.smoothstep(angle,1.12,1.65);
        const t=.5+(.41+(axis.x?.04:.125)*(1-tuck))*v;
        const h=v*r;
        // Offset each section along the chord and its perpendicular
        // bisector. Both end tangents stay attached to the rigid bones.
        const chord=v*(1+.008*THREE.MathUtils.smoothstep(angle,0,.68));
        const inset=j===2?.38:.575;
        target.copy(p).addScaledVector(incoming,.5*r*(chord-inset))
          .addScaledVector(outgoing,.5*r*(chord+inset));
        q.slerpQuaternions(qa,qb,t);
        d.copy(sa).lerp(sb,t);
        mid.makeRotationFromQuaternion(q).scale(d);
        if(squeeze>0){
          // Rank-one update in bind space. The hinge axis and length
          // stay unchanged. All render passes use this same transform.
          const take=squeeze*(1-v**4);
          const e=mid.elements;
          d.copy(seam).applyMatrix4(mid).multiplyScalar(take);
          for(let i=0;i<3;i++){
            const f=seam.getComponent(i);
            e[4*i]-=d.x*f;e[4*i+1]-=d.y*f;e[4*i+2]-=d.z*f;
          }
          target.addScaledVector(d,-anchor);
        }
        d.copy(centre).addScaledVector(axis,h).applyMatrix4(mid);
        mid.setPosition(target.sub(d)).toArray(palette,ids[j]*16);
      }
      this.fabricLengths(ids,centre,axis,r,sign,palette,axis.x?.5*(sa.x+sb.x):.5*(sa.y+sb.y));
    }
  }
}
