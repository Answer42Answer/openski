import * as THREE from 'three';
import { dark, LiftKit, zinc } from './LiftKit';
import { sidecut } from './Sidecut';

// One indexed, instanced draw per action. The original guests use separate
// material slots. Keep their fit and vertex shading, tint only the coat.
export type Activity='stand'|'fasten'|'skis'|'board';
export type Guests=Record<Activity,THREE.Matrix4[]>;
const colours=[0xe39725,0x286e94,0xc63726,0x568779,0xe8dcca,0x345373,0xb06880,0xe45e29];

// Keep the full perimeter, decimate the length of the playable deck. At
// plaza distances the original 67 sidecut samples are mostly subpixel.
function carriedDeck(board:boolean){
  const g=sidecut(board),remap:number[]=[];
  // Eight paired perimeter vertices per ring. UV strip 8 starts
  // the original end caps and (for skis) the mounting plate.
  const section=16,uv=g.attributes.uv;
  let last=0;
  while(uv.getY((last+1)*section)<8)last++;
  for(let j=0;j<last;j+=6){
    const end=Math.min(last,j+6);
    for(let k=0;k<section;k+=2){
      const a=j*section+k,b=end*section+k;
      remap.push(a,a+1,b,a+1,b+1,b);
    }
  }
  remap.push(...g.index!.array.slice(last*8*6));
  return g.setIndex(remap);
}

export function rackBoard(k:LiftKit,x:number,y:number,z:number,paint:number){
  const g=carriedDeck(true).rotateX(Math.PI/2+.09).translate(x,y+.837,z);
  k.append(g,paint);
  for(const s of [-1,1]){
    k.box(dark,x,y+.84+s*.257,z+.069+s*.023,.17,.145,.11,.09,0,s*.25);
    k.box(zinc,x,y+.84+s*.257,z+.131+s*.023,.091,.135,.025,.09,0,s*.25);
  }
}

// The centre of each path has a planar 7 m corridor checked at build time.
// Phase is tied to distance, slowing the stride before the turn. Both depth
// and colour passes get the same motion from the existing flag clock.
function walking(shader:THREE.WebGLProgramParametersWithUniforms,clock:THREE.IUniform<number>){
  shader.uniforms.uWalk=clock;
  shader.vertexShader='uniform float uWalk;\n'+shader.vertexShader
    .replace('void main() {',`void main() {
      float phase=.307*uWalk+dot(instanceMatrix[3].xz,vec2(.35,.66));
      float path=3.36*cos(phase);
      float moving=sin(phase);
      float turn=3.14159265*smoothstep(-.14,.14,-moving);
      mat2 facing=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal.xz=facing*objectNormal.xz;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float foot=sign(position.x);
      float leg=(1.-smoothstep(.18,.9,position.y))*(1.-step(.294,abs(position.x)));
      float stride=path*6.545;
      float pace=smoothstep(.12,.34,abs(moving));
      transformed.z+=foot*.22*sin(stride)*sign(moving)*leg*pace;
      transformed.y+=pace*(max(0.,foot*cos(stride))*.106*leg+.019*sin(stride*2.)*(1.-leg));
      transformed.xz=facing*transformed.xz+vec2(0.,path);
    `);
}

function pose(mesh:THREE.InstancedMesh,activity:Activity,jacket:boolean){
  const g=mesh.geometry,out=new THREE.BufferGeometry();
  const walk=activity==='board'||activity==='skis';
  const morph=activity==='fasten'?4:2;
  const p=g.attributes.position.clone(),d=g.morphAttributes.position[morph];
  for(let i=0;i<p.count;i++){
    let x=p.getX(i)+d.getX(i),y=p.getY(i)+d.getY(i),z=p.getZ(i)+d.getZ(i);
    if(activity==='fasten'){
      // Bring the folded pose's front glove down to the ratchet. The
      // other hand braces at the knee. Leave the strapped boots planted.
      const smooth=THREE.MathUtils.smoothstep;
      const arms=smooth(y,.36,.55)*(1-smooth(y,.84,1.02));
      const reach=smooth(-z,.225,.52)*arms,brace=smooth(-x,.35,.66)*arms;
      y-=.481*reach+.242*brace;
      z+=.258*reach+.118*brace;
      x+=.132*reach+.347*brace;
    }
    if(walk)y-=.023;
    p.setXYZ(i,x,y,z);
  }
  out.setAttribute('position',p);
  out.setAttribute('color',g.attributes.color);
  const ids:number[]=[];
  const ix=g.index!;
  // The silhouette range retains helmets, goggles and equipment while
  // omitting subpixel buckles, fingers and secondary trim.
  const count=g.userData.sunIndices??ix.count;
  for(let i=0;i<count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if(g.attributes._touring?.getX(a)>.5)continue;
    if(walk&&!jacket){
      // Remove the skis, heel pieces, poles and baskets by their position
      // in the standing ski pose. Keep the soles and closed gloves.
      const y=Math.min(p.getY(a),p.getY(b),p.getY(c));
      const x=Math.abs(p.getX(a)+p.getX(b)+p.getX(c))/3;
      const tip=Math.max(Math.abs(p.getZ(a)),Math.abs(p.getZ(b)),Math.abs(p.getZ(c)));
      if(y<.71&&x>.292||y<.16&&tip>.233)continue;
    }
    ids.push(a,b,c);
  }
  out.setIndex(ids);
  out.computeVertexNormals();
  return out;
}

export function apronGuests(crowd:THREE.Group,places:Guests,clock:THREE.IUniform<number>,mobile:boolean){
  const sources:THREE.InstancedMesh[]=[];
  crowd.traverse(obj=>{
    if(obj instanceof THREE.InstancedMesh&&obj.material.name.startsWith('NPC_')&&
      obj.geometry.morphAttributes.position?.[4]&&!sources.some(o=>o.material===obj.material))sources.push(obj);
  });
  const result:THREE.InstancedMesh[]=[];
  for(const action of Object.keys(places) as Activity[]){
    const spots=places[action];
    const start=action==='fasten'?2:0;
    if(!spots.length||!sources[start+1])continue;
    const kit=new LiftKit(mobile);
    const coat=pose(sources[start],action,true);
    kit.append(coat,0xffffff,true);
    kit.append(pose(sources[start+1],action,false),0xffffff,true);
    const walk=action==='board'||action==='skis';
    if(action==='skis'){
      for(const s of [-1,1]){
        const x=.399+s*.026;
        kit.append(carriedDeck(false).rotateZ(-s*Math.PI/2).rotateX(1.32).translate(x,.968,-.066),s===1?0xd4502e:0x263456);
        kit.box(dark,x+s*.056,.85,-.038,.11,.29,.093,-.25);
      }
    }else if(action==='board'){
      kit.append(carriedDeck(true).rotateZ(Math.PI/2).rotateX(-.185).translate(-.417,.89,-.079),0x2a6b83);
      for(const s of [-1,1])kit.box(0xe99732,-.47,.9+s*.054,-.079+s*.27,.115,.19,.12,-.185);
    }
    const {geometry}=kit.mesh('Base guest');
    const mat=new THREE.MeshLambertMaterial({name:'Base '+action,vertexColors:true});
    mat.customProgramCacheKey=()=>walk?'carrying':'queue';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float jacket;\n'+shader.vertexShader.replace(
        '#include <color_vertex>',THREE.ShaderChunk.color_vertex.replace('vColor.xyz *= instanceColor.xyz;',
          'vColor.xyz *= mix(vec3(1.),instanceColor.xyz,jacket);'));
      if(walk)walking(shader,clock);
    };
    const tint=new Uint8Array(geometry.attributes.position.count);
    tint.fill(1,0,coat.attributes.position.count);
    geometry.setAttribute('jacket',new THREE.Uint8BufferAttribute(tint,1));
    const mesh=new THREE.InstancedMesh(geometry,mat,spots.length);
    if(walk){
      const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      depth.onBeforeCompile=shader=>walking(shader,clock);
      mesh.customDepthMaterial=depth;
      // StaticVisibility recomputes the local bounds before binning each
      // instance. Include the entire walk, including the deck mid-turn.
      geometry.computeBoundingBox=function(){
        THREE.BufferGeometry.prototype.computeBoundingBox.call(this);
        this.boundingBox!.expandByVector(new THREE.Vector3(1,.15,3.6));
      };
    }
    for(const [i,m] of spots.entries()){
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,new THREE.Color(colours[(i*5+start)%colours.length]));
    }
    result.push(mesh);
  }
  return result;
}
