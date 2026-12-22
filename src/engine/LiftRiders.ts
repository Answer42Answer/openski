import * as THREE from 'three';
import { chairJacket } from './ChairJacket';
import { ClothBends } from './ClothBends';
import { dress, LiftKit, type Pigment } from './LiftKit';
import { getOutfitPreset } from './WardrobeSystem';
import type { OutfitId, RideStyle, StanceMode } from '../types';

const cloth:Record<string,Pigment>={
  Mat_SnowPants:'snowPants', Mat_JacketPrimary:'jacketPrimary', Mat_JacketSecondary:'jacketSecondary',
  Mat_JacketAccent:'jacketAccent', Mat_BootsGloves:'bootsGloves', BootLacing:'jacketAccent',
  Mat_HelmetShell:'helmetShell', Mat_GoggleLens:'goggleLens',
};

// Bind space of the fitted rider kit, in metres. Seat cushion at y=0, forward -Z.
// Map each hinge to the next, preserving joint weights at knees, elbows and cuffs.
// The live skeleton, cloth simulation and shared LOD buffers are never posed here.
function seatedPose(skeleton:THREE.Skeleton,turn:number,chair=false){
  const V=THREE.Vector3;
  const joint=(suffix:string)=>new V().setFromMatrixPosition(skeleton.boneInverses[
    skeleton.bones.findIndex(b=>b.name.endsWith(suffix))].clone().invert());
  const torso=new THREE.Matrix4().makeTranslation(0,-.88,0);
  // The chair neighbour leans forward from the waist to watch the run,
  // resting the near forearm across the lap, clear of the adjacent seat.
  if(chair)torso.makeRotationX(-.156).multiply(new THREE.Matrix4().makeTranslation(0,-1.102,0))
    .premultiply(new THREE.Matrix4().makeTranslation(0,.222,0));
  const transforms=skeleton.bones.map(b=>b.name.endsWith('Head')?
    torso.clone().multiply(new THREE.Matrix4().makeRotationY(turn)):torso);
  function segment(name:string,from:THREE.Vector3,to:THREE.Vector3,end:string,children=false){
    const start=joint(name);
    const length=joint(end).distanceTo(start);
    const rotation=new THREE.Quaternion().setFromUnitVectors(joint(end).sub(start).normalize(),
      to.clone().sub(from).normalize());
    const m=new THREE.Matrix4().makeRotationFromQuaternion(rotation);
    if(name.endsWith('Leg'))m.scale(new V(1,to.distanceTo(from)/length,1));
    m.setPosition(from.clone().sub(start.applyMatrix4(m)));
    skeleton.bones.forEach((b,i)=>{
      if(children?b.name.includes(name):b.name.endsWith(name))transforms[i]=m;
    });
  }
  for(const side of [-1,1]){
    const s=side<0?'Left':'Right';
    const knee=new V(.136*side,.102,-.438);
    const ankle=new V(.134*side,-.47,-.548);
    segment(s+'UpLeg',joint(s+'UpLeg').applyMatrix4(torso),knee,s+'Leg');
    segment(s+'Leg',knee,ankle,s+'Foot');
    // Mittens rest on the thighs, clear of the lap bar.
    const tucked=chair&&side===1;
    const elbow=new V(.233*side,.361,tucked?.039:-.003);
    const wrist=tucked?new V(.071,.303,-.168):new V(.157*side,.282,-.22);
    segment(s+'Arm',joint(s+'Arm').applyMatrix4(torso),elbow,s+'ForeArm');
    segment(s+'ForeArm',elbow,wrist,s+'Hand');
    segment(s+'Hand',wrist,tucked?new V(-.054,.279,-.232):new V(side*.088,.25,-.341),s+'HandMiddle1',true);
    const boot=new THREE.Matrix4().makeTranslation(.036*side,-.54,-.575);
    skeleton.bones.forEach((b,i)=>{
      if(b.name.endsWith(s+'Foot')||b.name.includes(s+'Toe'))transforms[i]=boot;
    });
  }
  // ClothBends uses distal finger palette slots for elbow/knee spline
  // controls. Evaluate them once, without rebinding the live meshes.
  const buffer=new Float32Array(16*transforms.length);
  transforms.forEach((m,i)=>m.toArray(buffer,i*16));
  new ClothBends(skeleton,[]).update(buffer,new Float32Array(4),new Float32Array(4));
  return transforms.map((_,i)=>new THREE.Matrix4().fromArray(buffer,i*16));
}

// A single static vertex-coloured batch per clothing layer. Use the rider's
// compact second index range on mobile, excluding its shadow-only third range.
function seated(mesh:THREE.SkinnedMesh,pose:THREE.Matrix4[],compact:boolean){
  const g=mesh.geometry, {position,skinIndex,skinWeight,color}=g.attributes;
  const out=new THREE.BufferGeometry(), p=new THREE.Float32BufferAttribute(new Float32Array(position.count*3),3);
  const v=new THREE.Vector3(),sum=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    sum.setScalar(0);
    for(let j=0;j<4;j++){
      const w=skinWeight.getComponent(i,j);
      if(w)sum.addScaledVector(v.fromBufferAttribute(position,i).applyMatrix4(pose[skinIndex.getComponent(i,j)]),w);
    }
    p.setXYZ(i,sum.x,sum.y,sum.z);
  }
  out.setAttribute('position',p);
  if(color)out.setAttribute('color',color);
  const full=g.drawRange.count;
  const end=g.userData.sunRange?.start??g.index!.count;
  out.setIndex(new THREE.BufferAttribute(compact&&full<end?
    g.index!.array.subarray(full,end):g.index!.array.subarray(0,full),1));
  out.computeVertexNormals();
  return out;
}

function garment(kit:LiftKit,m:THREE.SkinnedMesh,pose:THREE.Matrix4[],mobile:boolean,lap?:LiftKit){
  const name=(m.material as THREE.Material).name;
  // At 1–2 m the rider's chase cut preserves every silhouette and seam.
  // Keep the full-density knee nearest the desktop camera.
  const g=seated(m,pose,mobile||name!=='Mat_SnowPants');
  kit.append(g,cloth[name]??0xffffff,!cloth[name]);
  if(lap&&(name.startsWith('Mat_Jacket')||name==='WinterMitten')){
    // Preserve the player's gauntlets, zip and lap when looking down.
    // Close the neckline behind the eye. Never put a helmet over the camera.
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const h=p.getY(i),t=THREE.MathUtils.smoothstep(h,.285,.516);
      p.setXYZ(i,p.getX(i)*(1-t),h+(.385-h)*t,p.getZ(i)*(1-t)+t*.056);
    }
    g.computeVertexNormals();
    lap.append(g,cloth[name]??0xffffff,!cloth[name]);
  }
}

function paintDeck(kit:LiftKit,src:THREE.BufferGeometry,x:number,y:number,z:number,board:boolean){
  const g=src.clone().translate(x,y,z);
  // Keep the same rolled tips, steel edges and mounting plate as the playable kit.
  const stripes:number[][]=[[],[],[]];
  const p=g.attributes.position,uv=g.attributes.uv,index=g.index!;
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const t=Math.abs((p.getZ(a)+p.getZ(b)+p.getZ(c))/3-z)/(board?.83:1);
    const strip=uv.getY(a);
    const ink=strip===4?(t>.91||t>.66&&t<.74?2:t>.42&&t<.83?1:0):strip===0?0:1;
    stripes[ink].push(a,b,c);
  }
  const colors: Pigment[]=['gearBase','gearSecondary','gearAccent'];
  for(let i=0;i<3;i++)kit.append(g.setIndex(stripes[i]),colors[i]);
}

function outfitCopy(m:THREE.Mesh,preset:OutfitId){
  const copy=m.clone();
  // Only dye varies. Reuse the same cuts, indices and normals on the GPU.
  const g=copy.geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(m.geometry.attributes))
    g.setAttribute(name,name==='color'?attribute.clone():attribute);
  g.setIndex(m.geometry.index);
  dress(copy,getOutfitPreset(preset));
  return copy;
}

/** Baked once from the same jacket pattern, mitten, cargo trousers, boot
 * buckles, bindings and decks as the playable rider, before shader warm-up. */
export class LiftRiders {
  private readonly torso:THREE.Mesh;
  private readonly lap:THREE.Mesh;
  private readonly boots:THREE.Mesh;
  private readonly skis:THREE.Mesh;
  private readonly board:THREE.Mesh;
  private readonly suit:THREE.Mesh[];
  private outfit?:OutfitId;

  constructor(rider:THREE.Object3D,mobile:boolean,cabin:THREE.Group,chair:THREE.Group,own:THREE.Group,fabric?:THREE.Texture){
    const coat=new LiftKit(mobile),lap=new LiftKit(mobile),pants=new LiftKit(mobile),soft=new LiftKit(mobile);
    const ski=new LiftKit(mobile),deck=new LiftKit(mobile);
    // The snowboard rig has relaxed gloves, independent of the ski pole pivots.
    const body=rider.getObjectByName('ChunkySnowBoots')!.parent!;
    const skeleton=(body.getObjectByName('ProSkiHelmet') as THREE.SkinnedMesh).skeleton;
    const pose=seatedPose(skeleton,.11);
    body.traverse(m=>{
      if(!(m instanceof THREE.SkinnedMesh))return;
      const name=m.material.name;
      if(name==='ShoulderWebbing')return;
      const kit=m.parent?.name==='ChunkySnowBoots'?soft:name==='Mat_SnowPants'?pants:coat;
      garment(kit,m,pose,mobile,lap);
    });
    const boot=rider.getObjectByName('HardShell') as THREE.Mesh;
    const skiBase=(rider.getObjectByName('ski_L')!.children.find(m=>m instanceof THREE.Mesh) as THREE.Mesh).geometry;
    for(const s of [-1,1]){
      const x=.134*s;
      const shell=boot.geometry.clone().translate(x,-.586,-.58);
      const full=shell.drawRange.count;
      if(mobile&&shell.index&&full<shell.index.count){
        shell.setIndex(new THREE.BufferAttribute(shell.index.array.subarray(full),1));
        shell.setDrawRange(0,Infinity);
      }
      ski.append(shell,0xffffff,true);
      paintDeck(ski,skiBase,x,-.586,-.58,false);
    }
    rider.traverse(m=>{
      if(!(m instanceof THREE.Mesh))return;
      const n=m.material.name;
      if(n==='BoardCarbon')paintDeck(deck,m.geometry,0,0,0,true);
      if(n==='BindingMetal'||n==='BoardRed'||n==='BindingDark')
        deck.append(m.geometry,n==='BoardRed'?'gearAccent':n==='BindingMetal'?0x868c91:0x19202b);
    });
    this.torso=coat.mesh('Parka and gloves',.69,.025);
    this.lap=lap.mesh('Lap and mittens',.69,.025);
    const legs=pants.mesh('Seated cargo trousers',.73,.018);
    if(fabric&&!mobile){
      const trousers=body.getObjectByName('BaggySnowCargoPants')!.children.find(
        node=>node instanceof THREE.SkinnedMesh&&node.material.name==='Mat_SnowPants') as THREE.Mesh;
      legs.geometry.setAttribute('uv',trousers.geometry.attributes.uv);
      legs.material.normalMap=fabric;
      legs.material.normalScale.setScalar(.69);
      legs.material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
          THREE.ShaderChunk.normal_fragment_maps.replace(
            'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',`
            vec3 cloth=texture2D(normalMap,vNormalMapUv).rgb;
            vec2 tilt=cloth.xy*2.-1.;
            vec3 mapN=vec3(tilt,sqrt(max(.15,1.-dot(tilt,tilt))));
            diffuseColor.rgb*=.66+.44*cloth.b;`));
      };
    }
    this.boots=soft.mesh('Laced boots',.54,.07);
    this.skis=ski.mesh('Hard-shell boots and skis',.44,.16);
    this.board=deck.mesh('Board and bindings',.42,.16);
    this.suit=[this.torso,this.lap,legs,this.boots,this.skis,this.board];
    own.add(...this.suit);
    // Second passenger turns toward the side glass.
    const passenger=(turn:number,chair=false)=>{
      const kit=new LiftKit(mobile),look=seatedPose(skeleton,turn,chair);
      body.traverse(m=>{
        if(m instanceof THREE.SkinnedMesh&&m.parent?.name!=='ChunkySnowBoots'&&
          m.material.name!=='Mat_SnowPants'&&m.material.name!=='ShoulderWebbing')garment(kit,m,look,mobile);
      });
      return kit.mesh('Sightseer',.68,.024);
    };
    const sightseer=passenger(-.59);
    // Inner seats stay empty across the aisle to keep the uphill view clear.
    const guest=(parent:THREE.Group,x:number,z:number,yaw:number,preset:OutfitId,scale:number)=>{
      const group=new THREE.Group();
      group.position.set(x,parent===cabin?-4.913:-3.65,z);
      group.rotation.y=yaw;
      group.scale.set(scale,1,scale);
      const jacket=outfitCopy(parent===chair?passenger(-.12,true):x>0?sightseer:this.torso,preset);
      if(parent===chair){
        // Keep the skis astride the footrest support, turn shoulders outward.
        jacket.rotation.y=.218;
        const cut=body.getObjectByName('LooseSnowParka')!.children.find(
          node=>node instanceof THREE.SkinnedMesh&&node.material.name==='Mat_JacketPrimary') as THREE.Mesh;
        chairJacket(jacket,cut.geometry,mobile?undefined:fabric);
      }
      group.add(jacket,outfitCopy(legs,preset),
        outfitCopy(parent===cabin?this.boots:this.skis,preset));
      parent.add(group);
    };
    guest(cabin,-.807,-1.052,Math.PI+.15,'crimson_pro',.948);
    guest(cabin,.806,-1.049,Math.PI-.16,'glacier_aurora',.902);
    guest(chair,-.429,.058,-.145,'kran_expedition',.914);
  }

  show(cabin:boolean,inside:boolean,style:RideStyle,stance:StanceMode,outfit:OutfitId){
    if(this.outfit!==outfit){
      const p=getOutfitPreset(outfit);
      for(let i=0;i<this.suit.length;i++)dress(this.suit[i],p);
      this.outfit=outfit;
    }
    this.torso.visible=!inside;
    this.lap.visible=inside;
    this.boots.visible=cabin||style==='snowboard';
    this.skis.visible=!this.boots.visible;
    this.board.visible=style==='snowboard';
    if(cabin){
      // Stow the board in the exterior basket with the bindings facing out.
      this.board.rotation.set(Math.PI/2,Math.PI/2,0,'YXZ');
      this.board.position.set(1.445-.278,-4.174+4.913,1.038-1.075);
      return;
    }
    const side=stance==='regular'?-1:1;
    this.board.rotation.set(.105,side*.36,0);
    this.board.position.set(side*.036,-.586,-.883);
  }
}
