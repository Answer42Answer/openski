import * as THREE from 'three';
import {clothCut} from './ClothCut';

type Point = [number,number,number];
type Influence = [number,number,number];
const smooth=(x:number,a:number,b:number)=>THREE.MathUtils.smoothstep(x,a,b);
const tau=Math.PI*2;

// Estimate the diffuse sky blocked by the real shoulder and chest webbing
// at each torso vertex. The pack and the shell share a bind frame and spine
// weights here. Free tabs are excluded because they swing away in motion.
export function webbingOcclusion(coat:THREE.BufferGeometry,harness:THREE.BufferGeometry){
  const p=coat.attributes.position,h=harness.attributes.position,t=harness.attributes._tail;
  const field=new Float32Array(p.count);
  const point=new THREE.Vector3(),q=new THREE.Vector3(),face=new THREE.Triangle();
  const cells=new Map<number,number[]>();
  const scale=1/.054;
  const hash=(x:number,y:number,z:number)=>x+64*(y+64*z);
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<1.027||Math.abs(p.getX(i))>.264)continue;
    const k=hash(Math.floor(p.getX(i)*scale),Math.floor(p.getY(i)*scale),Math.floor(p.getZ(i)*scale));
    let ids=cells.get(k);
    if(!ids)cells.set(k,ids=[]);
    ids.push(i);
  }
  const idx=harness.index,min=new THREE.Vector3(),max=new THREE.Vector3();
  for(let i=0;i<(idx?.count??h.count);i+=3){
    const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
    if(t&&(t.getX(a)+t.getX(b)+t.getX(c))>0)continue;
    face.setFromAttributeAndIndices(h,a,b,c);
    min.copy(face.a).min(face.b).min(face.c).multiplyScalar(scale).floor().addScalar(-1);
    max.copy(face.a).max(face.b).max(face.c).multiplyScalar(scale).floor().addScalar(1);
    for(let z=min.z;z<=max.z;z++)for(let y=min.y;y<=max.y;y++)for(let x=min.x;x<=max.x;x++){
      const ids=cells.get(hash(x,y,z));
      if(!ids)continue;
      for(const j of ids){
        point.fromBufferAttribute(p,j);
        const d2=face.closestPointToPoint(point,q).distanceToSquared(point);
        if(d2>.054*.054)continue;
        const occ=(1-smooth(d2,.00035,.002916))/(1+2150*d2);
        field[j]=Math.max(field[j],occ);
      }
    }
  }
  coat.setAttribute('webbingShade',new THREE.BufferAttribute(field,1));
}

/** Waterproof shell in the two riders' common T-pose, in metres. A single
 * continuous front spans the zipper. The three materials reuse the presets.
 * All rings share the same rest skeleton and the same deformation weights. */
export function parka(skeleton:THREE.Skeleton, board:boolean) {
  const bone=(key:string)=>{
    const id=skeleton.bones.findIndex(b=>b.name.endsWith(key));
    if(id<0)throw Error('Missing jacket joint '+key);
    return id;
  };
  const spine=[bone('Hips'),bone('Spine'),bone('Spine1'),bone('Spine2')];
  const torso=(y:number):Influence=>{
    if(y<1.165) return [spine[0],spine[1],smooth(y,.997,1.165)];
    if(y<1.285) return [spine[1],spine[2],smooth(y,1.165,1.285)];
    return [spine[2],spine[3],smooth(y,1.285,1.405)];
  };

  class Panel {
    xyz:number[]=[]; uv:number[]=[]; index:number[]=[];
    joints:number[]=[]; weights:number[]=[];
    compact:number[]=[];
    distant:number[]=[];
    runs:number[][]=[];
    // The hem wraps back on itself. Keep both sides and the first
    // pleat paired on the chase model, even when nearly flat at rest.
    cut=clothCut(this.xyz,this.compact,i=>i<61*5);
    seams:[number,number][]=[];
    loft(n:number,rings:number,point:(i:number,a:number)=>Point,
      influence:(i:number,p:Point)=>Influence,flip=false,sleeve=false) {
      const start=this.xyz.length/3;
      if(this===shell){
        const skip=sleeve?7:5;
        for(let j=sleeve?0:1;j<rings-1;j+=6)for(let i=0;i<n;i+=skip){
          const a=start+j*(n+1)+i,b=start+Math.min(rings-1,j+6)*(n+1)+i;
          if(flip)this.distant.push(a,a+skip,b,b,a+skip,b+skip);
          else this.distant.push(a,b,a+skip,b,b+skip,a+skip);
        }
      }
      if(sleeve)this.runs.push([start,n+1,22,rings-4,0]);
      for(let j=0;j<rings;j++)for(let i=0;i<=n;i++){
        const p=point(j,tau*(i%n)/n),[a,b,w]=influence(j,p);
        this.xyz.push(...p);
        this.uv.push(i/n,j/(rings-1));
        this.joints.push(a,b,0,0);
        this.weights.push(1-w,w,0,0);
        const stride=n+1, k=start+j*stride+i;
        if(i===n)this.seams.push([k-n,k]);
        if(j===0||i===0)continue;
        if(flip) this.index.push(k-1-stride,k-stride,k-1,k-1,k-stride,k);
        else this.index.push(k-1-stride,k-1,k-stride,k-1,k,k-stride);
        // Use the previous two columns. Their vertices already exist.
        if(i%2===0&&(!sleeve||j<=3||j%2===1)){
          const pair=sleeve&&j>3;
          const b=k-2,a=b-stride*(pair?2:1);
          if(pair)this.cut(flip,a,b,a+2,b+2,a+1,b+1,b-stride,b+1-stride,b+2-stride);
          else this.cut(flip,a,b,a+2,b+2,a+1,b+1);
        }
      }
    }
    mesh(){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
      g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.joints,4));
      g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weights,4));
      g.setIndex(this.index);
      g.computeVertexNormals();
      // Duplicate UV seam vertices share shading and motion directions.
      const normals=g.attributes.normal,v=new THREE.Vector3(),u=v.clone();
      for(const [a,b] of this.seams){
        v.fromBufferAttribute(normals,a).add(u.fromBufferAttribute(normals,b)).normalize();
        for(const k of [a,b])normals.setXYZ(k,v.x,v.y,v.z);
      }
      if(this===shell){
        // The return turns under the coat at the second ring. Averaging
        // the wide underside with the thin exterior biased the outer
        // normals downwards. Blend towards the next outer ring only at
        // that turn, preserving the actual cut and all seam duplicates.
        const stride=this.seams[1][0];
        for(let i=stride;i<2*stride;i++){
          v.fromBufferAttribute(normals,i).lerp(u.fromBufferAttribute(normals,i+stride),.34).normalize();
          normals.setXYZ(i,v.x,v.y,v.z);
        }
        g.userData.seamRuns=this.runs;
        g.userData.chaseIndex=Uint16Array.from(this.compact);
        g.userData.sunIndex=Uint16Array.from(this.distant);
      }
      return g;
    }
  }
  const shell=new Panel(), trim=new Panel(), contrast=new Panel();
  const low=board?.882:.908, volume=board?1.016:1;
  const body=(y:number,a:number,margin=0):Point=>{
    const waist=Math.exp(-(((y-1.23)/.156)**2));
    const shoulder=smooth(y,1.41,1.56), neck=smooth(y,1.498,1.584);
    const cinch=1-smooth(y,low,low+.046);
    const hem=1-smooth(y,low,.99);
    const tension=Math.pow(Math.abs(Math.sin(a)),2);
    const fold=Math.sin(y*51+Math.sin(3*a+.5)*2.7)*.007+
      Math.sin(y*81-3.1*Math.cos(a*2))*.003+Math.sin(a*11-4*y)*.0035;
    const gathered=fold*(.29+.71*waist+.54*tension)+.004*Math.cos(19*a+y*4)*cinch;
    const front=Math.max(0,Math.cos(a));
    const zip=Math.pow(front,58);
    const r=margin+gathered*(1-.94*zip)+.004*zip-.014*cinch;
    const rear=Math.max(0,-Math.cos(a));
    // Straight sides and a broad chest panel, with excess cloth drawn
    // into two short underarm darts. The harness uses this same surface.
    const pit=smooth(tension,.41,.96)*(1-smooth(Math.abs(y-1.334),.012,.108));
    const dart=y-1.328+.08*Math.cos(a)+.021*Math.sin(a);
    const tuck=pit*(.008*Math.exp(-(((dart+.03)*28)**2))-.011*Math.exp(-((dart*44)**2)));
    const w=(.218-.016*waist-.094*neck+.025*shoulder)*volume+r+tuck-.013*hem;
    const d=(.166-.014*waist-.032*shoulder+.008*neck)*volume+r+tuck-(.005+.015*rear)*hem;
    const flat=.118*(1-shoulder)*tension;
    return [w*Math.sin(a)*(1+.092*(1-tension)), y+hem*(.009*Math.sin(4*a+.32)+.016*Math.cos(a)),
      .023+.027*shoulder-d*(1+flat)*Math.cos(a)-.021*front*shoulder];
  };
  const row=[low+.005,low,low+.009,low+.021];
  for(let i=0;i<32;i++)row.push(low+.033+(1.56-low-.033)*i/31);
  row.push(1.573,1.578,1.563);
  const spinal=(_:number,p:Point)=>torso(p[1]);
  shell.loft(60,row.length,(i,a)=>body(row[i],a,i===0?-.010:i===row.length-1?-.022:0),spinal);
  // Rolled storm collar, deeper behind the neck. Sleeve caps tuck into it.
  contrast.loft(36,12,(i,a)=>{
    const t=i/11, back=.5-.5*Math.cos(a);
    // End the facing inside the shell at the zip. A circular roll
    // through the front would emerge as a dark crescent on the chest.
    const fold=smooth(back,.09,.48);
    const roll=.021*Math.sin(t*Math.PI)*fold;
    const y=1.512+.046*t+fold*(.068*t+.008*Math.sin(3*a-t));
    const lip=body(y,a,-.027);
    return [THREE.MathUtils.lerp(lip[0],(.125+roll+.019*back)*Math.sin(a),fold),y,
      THREE.MathUtils.lerp(lip[2],.047-(.14+roll+.011*back)*Math.cos(a),fold)];
  },spinal);
  for(const side of [-1,1]){
    const limb=side<0?'Left':'Right';
    const upper=bone(limb+'Arm'),arm=bone(limb+'ForeArm'),hand=bone(limb+'Hand');
    const joint=(_:number,p:Point):Influence=>{
      const x=Math.abs(p[0]);
      if(x<.32)return [spine[3],upper,smooth(x,.132,.275)];
      if(x<.56)return [upper,arm,smooth(x,.355,.522)];
      return [arm,hand,smooth(x,.638,.715)];
    };
    // Rotate the sleeve seams towards the thumb; small bias-cut folds sit
    // mostly on the inside of the elbow and above the elastic cuff.
    const sleeve=(x:number,a:number,rim=0):Point=>{
      const taper=smooth(x,.236,.655);
      const elbow=Math.exp(-(((x-.463)/.088)**2));
      const wrist=smooth(x,.517,.61);
      const close=smooth(x,.608,.665);
      const slack=(.38+elbow+.61*wrist)*(1-.84*close);
      const bend=4*Math.sin(a+.53)*elbow+side*.48;
      const inner=.5-.5*Math.sin(a);
      const dart=Math.sin(a*3+side*1.6)*.021+Math.cos(a*2+x*24)*.011;
      // Slack is taken up by a pair of oblique darts running into the seam.
      // Keep the opposite (outer) elbow rounded even under high flexion.
      const fold=(x+dart)*119+side*2+Math.sin(2*a+x*26);
      const wrinkle=(.0031*Math.sin(x*79+bend)+.0014*Math.sin(x*139+Math.cos(a*4)*2)
        +.0028*Math.cos(a*6+x*25)+.0044*inner*Math.sin(fold))*slack;
      const edge=close*.0038*(Math.sin(a*7+side*3)+.61*Math.cos(a*3));
      // At the elbow most of the slack belongs to the moving fold.
      // Preserve the permanent cuff gathers beyond it.
      const cap=1-smooth(x,.214,.336);
      const r=volume*(.083-.018*taper+.012*cap-.005*close)
        +rim+wrinkle*(.54-.33*elbow)+edge;
      const flat=1+(.083-.06*close)*Math.sin(2*a)**2;
      const gather=inner*cap*smooth(x,.166,.231);
      const pinch=x-.264+.031*Math.cos(a)+.018*Math.sin(a);
      const underarm=gather*(.006*Math.exp(-(((pinch+.024)*38)**2))-.009*Math.exp(-((pinch*55)**2)));
      return [(x+edge*.68)*side,1.478+(r+underarm)*flat*Math.cos(a)-.014*(1-close),
        .058+(r+underarm)*flat*(.923+.055*close)*Math.sin(a)];
    };
    shell.loft(56,80,(i,a)=>{
      if(i<3) return sleeve(.098+.011*i,a,[-.089,-.048,-.022][i]);
      return sleeve(.131+(i-3)*(.528/76),a);
    },joint,side>0,true);
    // Roll the facing around the shell edge and into an elastic
    // inner cuff. Its last section belongs to the animated wrist. The
    // underside should stay lined when the palm rolls around the pole.
    const cuff=[
      [.621,.006],[.631,.007],[.643,.006],[.654,.005],[.663,.004],
      [.667,.001],[.667,-.006],[.659,-.01],[.655,-.014],
      [.673,-.013],[.686,-.016],[.696,-.022],[.696,-.035],[.691,-.039]
    ];
    contrast.loft(28,cuff.length,(i,a)=>{
      const [x,d]=cuff[i];
      return sleeve(x,a,d+.001*Math.sin(9*a)*smooth(i,6,10));
    },joint,side>0);
    trim.loft(32,4,(i,a)=>sleeve(.637+i*.0027+.003*Math.sin(2*a+side),a,.0101),joint,side>0);
  }
  // Waterproof zip with a raised guard, from the hem to the chin.
  trim.loft(8,row.length-2,(i,a)=>{
    const p=body(row[i+1],0,.003);
    return [.0065*Math.sin(a),p[1],p[2]-.003*Math.cos(a)];
  },spinal);
  function fitHarness(source:THREE.BufferGeometry) {
    const geo=source.clone(),p=geo.attributes.position;
    const indices=new Uint16Array(p.count*4), weights=new Float32Array(p.count*4);
    // Project webbing in the backpack's rest frame onto the fitted shell.
    // Chest webbing receives the exact two spine weights used by the coat.
    const bind=skeleton.boneInverses[spine[3]].clone().invert()
      .multiply(new THREE.Matrix4().makeTranslation(0,-9,-13.4))
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
      .scale(new THREE.Vector3(98,98,98));
    geo.applyMatrix4(bind);
    // An older cached harness has no dangling tabs.
    if(!geo.hasAttribute('_tail'))geo.setAttribute('_tail',new THREE.BufferAttribute(new Float32Array(p.count),1));
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const [a,b,t]=torso(y);
      indices[i*4]=a;
      indices[i*4+1]=b;
      weights[i*4]=1-t;
      weights[i*4+1]=t;
      // The sternum strap must follow the chest even above the waist belt.
      // Blend out on the shoulder, where the padding bridges to the pack.
      const sternum=(1-smooth(z,-.094,-.025))*smooth(y,1.238,1.293)*(1-smooth(y,1.409,1.502));
      const lower=Math.max(1-smooth(y,1.264,1.39),sternum);
      if(!lower)continue;
      const angle=Math.atan2(x*.797,.023-z);
      const [u,,v]=body(y,angle,.010-.004*sternum);
      const radius=Math.hypot(x,z-.023);
      const desired=Math.hypot(u,v-.023);
      // Keep a minimum standoff at the small of the back. The lower
      // sling continues under the pack even when its base swings away.
      const lift=Math.max(-.002,Math.min(.018,(.22-.117*sternum)*(radius-desired)));
      const ratio=1+lower*((desired+lift)/Math.max(.001,radius)-1);
      p.setXYZ(i,x*ratio,y,.023+(z-.023)*ratio);
    }
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
  return {fitHarness,Mat_JacketPrimary:shell.mesh(),Mat_JacketSecondary:contrast.mesh(),Mat_JacketAccent:trim.mesh()};
}
