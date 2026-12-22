import * as THREE from 'three';
import {clothCut} from './ClothCut';

const smooth=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;
const {sin,cos,PI,abs}=Math;

// The binding is 40.3 mm inboard of the shin axis in this rig's rest
// pose. The top half of the hard shell is inclined towards the toe.
export function bootFrame(side:number) {
  return new THREE.Matrix4().set(
    1,0,0,-.0403*side, 0,1,0,0,
    0,-.33,1,-.00682, 0,0,0,1);
}

/** Cut both legs from a single pattern in the rig's metre-based rest pose.
 * Two closed cuffs join at the inseam. The saddle and both ends of the
 * yoke share vertices, so left and right cannot split during a turn. */
export function tailor(skeleton:THREE.Skeleton,board:boolean){
  const bone=(suffix:string)=>{
    const i=skeleton.bones.findIndex(b=>b.name.endsWith(suffix));
    if(i<0)throw Error('Missing trouser joint '+suffix);
    return i;
  };
  const hip=bone('Hips');
  const xyz:number[]=[],uv:number[]=[],weight:number[]=[],ids:number[]=[],index:number[]=[];
  const sections=48,cut=sections/8,join=73;
  const compact:number[]=[],distant:number[]=[];
  const runs:number[][]=[];
  // Both legs meet on a narrow saddle. A chord that looks straight
  // at rest can cross the inner seam when the rear knee turns inwards.
  const quad=clothCut(xyz,compact,i=>Math.abs(xyz[3*i])<.014&&
    xyz[3*i+1]>.675&&xyz[3*i+1]<.79&&Math.abs(xyz[3*i+2])<.051);
  const shared=new Map<number,number>();
  const rise=[.175,.147,.142,.148,.16,.171,.18];
  for(let i=7;i<=join;i++)rise.push(.193+(.8-.193)*(i-7)/(join-7));
  for(let j=1;j<=16;j++)rise.push(.8+j*.015);
  for(const side of [-1,1]){
    runs.push([xyz.length/3,sections,8,join-11,1]);
    const leg=side<0?'Left':'Right',shin=bone(leg+'Leg'),thigh=bone(leg+'UpLeg');
    const foot=bone(leg+(board?'Foot':'HandPinky2'));
    const prev:number[]=[],coarse:number[]=[],sun:number[]=[];
    for(const [j,base] of rise.entries()){
      const y=base+(board?0:.052*(1-smooth(base,.19,.514)));
      const above=j>join;
      const head=above?cut:0,tail=sections-head;
      const ring:number[]=[];
      // The hard shell follows the measured sole, offset from the shin
      // axis in bind space. Its liner sits 297 mm above the ski. Set the
      // rolled edge below that lip, blending into the shin above the boot.
      const boot=board?0:1-smooth(y,.271,.505);
      const seat=smooth(y,.656,.8);
      const waist=smooth(y,.797,1.021);
      const radius=(board?.207:.195)-waist*(board?.04:.026);
      const cuff=1-smooth(y,.214,.373);
      const knee=1-smooth(abs(y-.576),.01,.14);
      const pole=Math.min(.14,Math.max(-.14,y-.576));
      const curvature=.010*knee*(1-.27*(pole/.14)**2);
      const ripples=smooth(y,.203,.263)*(1-smooth(y,.43,.561));
      const calf=smooth(y,.196,.322)*(1-smooth(y,.436,.54));
      for(let k=head;k<=tail;k++){
        const end=Math.min(k,sections-k);
        const seam=j===join?end<=cut:above&&end===cut;
        const key=j*sections+(k%sections);
        if(!above&&k===sections){ring[k]=ring[0];continue;}
        if(seam&&side>0){ring[k]=shared.get(key)!;continue;}
        const a=(k/sections-.25)*2*PI;
        const panel=THREE.MathUtils.clamp((k-cut)/(sections-2*cut),0,1)*PI;
        const outside=sin(a), taper=smooth(y,.275,.683);
        const across=.1015+.003*taper;
        const breadth=outside<0?.074+.005*taper:(board?.093:.089)+.012*taper-.008*knee-.004*calf;
        const depth=(board?.094:.091)+.009*taper+.012*cuff-.009*knee-.005*calf;
        const centre=.021-.044*taper-curvature;
        const slack=(.56+.73*cuff+.13*knee)*(1-.76*ripples);
        const t=y+.018*sin(3*a+side*1.13)+.012*cos(2*a+side*y*8);
        const tuck=(.0049*sin(t*66.+side*2.41)+.0027*cos(t*108.-a*2)
          +.0032*sin(a*6.-y*19.+side*.37))*slack;
        const gaiter=j<7?[-.024,-.019,-.012,.002,.004,-.0008,.001][j]:0;
        const flare=(board?.013:.004)*cuff;
        const seamBias=.0025*cos(7*a+side*2.9);
        // The outer thigh pocket is part of the cut. Its two lower
        // pleats open under load. Keep it clear of the inseam, the boot
        // binding and the junction between the two leg panels.
        const bellows=smooth(outside,.29,.81)*smooth(y,.595,.659)*(1-smooth(y,.74,.797));
        const lip=smooth(y,.707,.741)*(1-smooth(y,.743,.773));
        const welt=.012*lip+.0034*cos(a*9.+.34*side);
        const dart=y-.603-.044*outside+.026*cos(a);
        const panelFold=smooth(outside,.05,.84)*(
          .006*(1-smooth(abs(dart+.021),.002,.041))-
          .005*(1-smooth(abs(dart-.009),.003,.028)));
        // Boxed thigh, pre-shaped knee, separate flat face on the cargo pocket.
        const flat=.0065*sin(2*a)**2*(1-cuff);
        const r=(.69-.38*knee)*tuck+gaiter+flare+seamBias+flat+.82*panelFold+bellows*((board?.013:.011)+.72*welt);
        // From the upper thighs, taper the inner circumference into a
        // curved common seam that runs from the fly to the seat.
        const inside=1-Math.min(1,end/cut);
        const mid=seam?0:sin(panel);
        const seatDepth=.126+(board?.009:0)-.021*waist;
        const x=side*mix(mix(across+outside*(breadth+r),.1015+outside*(.103+r*.59),boot),
          mid*(radius+.46*tuck),seat);
        const z=mix(mix(centre-(depth+r)*cos(a),
          .021-(.116+r*.61)*cos(a),boot),
          -.011-.004*waist-(seatDepth+mid*tuck*.46)*cos(panel)*(1-inside),seat);
        const h=y-.031*seat*inside+.005*sin(3*a+t*11+side)*(1-seat)*smooth(y,.146,.205);
        const boneBlend=smooth(h,.475,.677);
        const belt=smooth(h,.749,.962);
        const saddle=seat*(1-smooth(abs(x),.0,.113));
        const support=mix(belt,1,saddle);
        // Follow the actual cut height. A fast change from the rigid
        // boot frame to the rotating shin can flip the inner calf.
        // Finish the blend before the middle two knee spline spans.
        const lining=board?0:1-smooth(h,.268,.504);
        ring[k]=xyz.length/3;
        if(seam)shared.set(key,ring[k]);
        xyz.push(x,h,z);
        uv.push(k/sections*.895,h+.039*side*(1-seat));
        ids.push(shin,thigh,hip,foot);
        weight.push((1-boneBlend)*(1-support)*(1-lining),boneBlend*(1-support)*(1-lining),support,lining);
      }
      // Both cuts pass through the same saddle, cuffs and waist. Keep
      // every rolled edge and the full trapezoid around the inseam.
      const stitch=(out:number[],lower:number[],stride:number)=>{
        for(let k=head;k<tail;k+=stride){
          const a=lower[k],b=ring[k],c=lower[k+stride],d=ring[k+stride];
          if(side>0)out.push(a,b,c,c,b,d);
          else out.push(a,c,b,c,d,b);
        }
      };
      if(j)stitch(index,prev,1);
      // At more than half a metre per shadow texel retain the boot
      // opening, knee, saddle and waistband on the same skeleton.
      if(j===1||j===join||j===rise.length-1||j%8===0||(j>=64&&j<join&&j%2===0)){
        if(j)stitch(distant,sun,6);
        for(let i=head;i<=tail;i++)sun[i]=ring[i];
      }
      if(j<=7||j%2===1||j>=join-2){
        if(j)for(let k=head;k<tail;k+=2){
          const a=coarse[k],b=ring[k],c=coarse[k+2],d=ring[k+2];
          if(prev[k]===a)quad(side<0,a,b,c,d,coarse[k+1],ring[k+1]);
          else quad(side<0,a,b,c,d,coarse[k+1],ring[k+1],prev[k],prev[k+1],prev[k+2]);
        }
        for(let i=head;i<=tail;i++)coarse[i]=ring[i];
      }
      for(let i=head;i<=tail;i++)prev[i]=ring[i];
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weight,4));
  g.setIndex(index);
  g.computeVertexNormals();
  // A flared cuff crosses the centre plane in the bind pose. Tag the
  // pattern pieces before skinning so these vertices keep their own leg.
  const pieces = new Float32Array(xyz.length/3).fill(-1,0,runs[1][0]).fill(1,runs[1][0]);
  g.setAttribute('patternSide',new THREE.BufferAttribute(pieces,1));
  g.userData.seamRuns=runs;
  g.userData.chaseIndex=Uint16Array.from(compact);
  g.userData.sunIndex=Uint16Array.from(distant);
  return g;
}
