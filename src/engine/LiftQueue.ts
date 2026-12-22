import * as THREE from 'three';
import { LiftKit } from './LiftKit';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import { Footprint } from './Footprint';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Short C-net dividers entirely within the boarding approach. These are
 * separate from run protection. Leave both approaches to the lift open. */
export function liftQueue(stations:THREE.Matrix4[],terrain:TerrainField,world:CollisionWorld,
    kit:LiftKit,guests:THREE.Matrix4[]){
  const panels:THREE.BufferGeometry[]=[];
  const red=0xdd3920;
  for(let i=0;i<stations.length;i+=2){
    const frame=stations[i],m=frame.elements;
    const scale=Math.hypot(m[0],m[2]);
    const yaw=Math.atan2(m[8],m[0]);
    const foot=(x:number,t:number)=>{
      const p=new THREE.Vector3(x,0,-10.51-t).applyMatrix4(frame);
      p.y=terrain.getHeight(p.x,p.z);
      return p;
    };
    // The return lane and central emergency passage remain unobstructed.
    const lines=[-5.84,-3.38,-.92];
    const length=kit.mobile?5.7:7.9;
    const centre=foot(-3.38,length/2);
    const check=new Footprint('boarding',centre.x,centre.z,yaw,2.61*scale,length*scale/2,centre.y+1);
    if(world.structures.some(b=>b.overlaps(check)))continue;
    for(const x of lines){
      const n=kit.mobile?3:5;
      let prev=foot(x,0);
      for(let j=0;j<=n;j++){
        const p=foot(x,length*j/n);
        kit.rod(red,p.x,p.y-.18,p.z,p.x,p.y+1.16,p.z,.032);
        kit.rod(0xffde79,p.x,p.y+.96,p.z,p.x,p.y+1.07,p.z,.036);
        if(j){
          kit.rod(red,prev.x,prev.y+.94,prev.z,p.x,p.y+.94,p.z,.023);
          const g=new THREE.PlaneGeometry(1,1,4,1),{position,uv}=g.attributes;
          for(let v=0;v<position.count;v++){
            const u=uv.getX(v),h=uv.getY(v);
            const q=foot(x,length*(j-1+u)/n);
            position.setXYZ(v,q.x,q.y+.095+.845*h,q.z);
            uv.setXY(v,u*length*scale/n,h*.845);
          }
          g.computeVertexNormals();
          panels.push(g);
        }
        prev=p;
      }
    }
    for(let j=0;j<(kit.mobile?1:4);j++){
      const p=foot(j%2?-2.14:-4.61,1.16+j*1.29);
      const transform=new THREE.Matrix4().makeRotationY(yaw+Math.PI+.09*Math.cos(i+j));
      const up=terrain.getNormal(p.x,p.z,new THREE.Vector3(),.74);
      transform.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),up)));
      transform.setPosition(p);
      guests.push(transform);
    }
  }
  if(!panels.length)return;
  const tile=document.createElement('canvas');
  tile.width=tile.height=64;
  const ctx=tile.getContext('2d')!;
  ctx.fillStyle='white';ctx.fillRect(0,0,64,64);
  for(let i=0;i<8;i++)for(let j=0;j<8;j++)ctx.clearRect(i*8+1,j*8+1,7,7);
  const map=new THREE.CanvasTexture(tile);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  const mat=new THREE.MeshStandardMaterial({name:'Queue C-net',map,color:red,
    alphaTest:.1,transparent:true,depthWrite:false,forceSinglePass:true,side:THREE.DoubleSide,roughness:.85});
  return new THREE.Mesh(mergeGeometries(panels),mat);
}

// Freeze the game's compact guest in the Stand morph. Keep the NPC jacket's
// vertex shading and individual instance colours, without a second animator.
export function waitingGuests(crowd:THREE.Group,places:THREE.Matrix4[]){
  const found=new Set<string>(),result:THREE.InstancedMesh[]=[];
  if(!places.length)return result;
  const colours=[0xf3a535,0x366d84,0xad3422,0x7e9491,0xd6d6cf,0x324051];
  crowd.traverse(obj=>{
    if(!(obj instanceof THREE.InstancedMesh))return;
    const name=obj.material.name;
    if(!name.startsWith('NPC_')||found.has(name))return;
    const g=obj.geometry,stand=g.morphAttributes.position?.[2];
    if(!stand)return;
    found.add(name);
    const out=new THREE.BufferGeometry();
    for(const key of ['position','normal']){
      const v=g.attributes[key].clone(),delta=g.morphAttributes[key][2];
      for(let i=0;i<v.count;i++)v.setXYZ(i,v.getX(i)+delta.getX(i),v.getY(i)+delta.getY(i),v.getZ(i)+delta.getZ(i));
      out.setAttribute(key,v);
    }
    out.setIndex(g.index!.clone());
    out.setAttribute('color',g.attributes.color.clone());
    const mesh=new THREE.InstancedMesh(out,new THREE.MeshStandardMaterial({
      name:'Waiting '+name,vertexColors:true,roughness:.7}),places.length);
    for(const [i,m] of places.entries()){
      mesh.setMatrixAt(i,m);
      if(name.includes('Jacket'))mesh.setColorAt(i,new THREE.Color(colours[i%colours.length]));
    }
    result.push(mesh);
  });
  return result;
}
