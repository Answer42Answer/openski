import * as THREE from 'three';
import { LiftKit } from './LiftKit';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import { Footprint } from './Footprint';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Short C-net dividers entirely within the boarding approach. These are
 * separate from run protection. Leave both approaches to the lift open. */
export function liftQueue(stations:THREE.Matrix4[],terrain:TerrainField,world:CollisionWorld,
    kit:LiftKit,guests:THREE.Matrix4[],bases:readonly {busy:boolean}[],reserved:Footprint[]){
  const panels:THREE.BufferGeometry[]=[];
  const red=0xdd3920;
  for(let i=0;i<stations.length;i+=2){
    const frame=stations[i],m=frame.elements;
    const scale=Math.hypot(m[0],m[2]);
    const yaw=Math.atan2(m[8],m[0]);
    let setback=0;
    const foot=(x:number,t:number)=>{
      const p=new THREE.Vector3(x,0,-10.51-setback-t).applyMatrix4(frame);
      p.y=terrain.getHeight(p.x,p.z);
      return p;
    };
    // The return lane and central emergency passage remain unobstructed.
    const lines=[-5.84,-3.38,-.92];
    const busy=bases[i/2]?.busy;
    const length=busy?11.8/scale:7.9;
    // Some approaches have a fixed route board next to the mat. Slide both
    // lanes back together within the packed approach, leaving room to turn.
    for(;setback<=8;setback+=2){
      const centre=foot(-3.38,length/2);
      const check=new Footprint('boarding',centre.x,centre.z,yaw,2.61*scale,length*scale/2,centre.y+1);
      if(world.structures.some(b=>b.overlaps(check))||reserved.some(b=>b.overlaps(check,.34)))continue;
      reserved.push(check);
      break;
    }
    if(setback>8)continue;
    // Two readers on the central divider. Each lane keeps an unobstructed
    // exit to the loading mat. Fit each pedestal to the ramp independently.
    for(const side of [-1,1]){
      const p=foot(-3.38+side*.24,.81);
      kit.box(0x2e3844,p.x,p.y+.55,p.z,.32,1.28,.61,0,yaw);
      kit.box(0xd2482a,p.x,p.y+1.18,p.z,.37,.36,.64,0,yaw);
      kit.box(0xe9e4dc,p.x,p.y+1.39,p.z,.39,.076,.67,0,yaw);
      const q=foot(-3.38+side*.24,.81+.34/scale);
      kit.box(0x141a21,q.x,p.y+1.17,q.z,.31,.25,.06,0,yaw);
      kit.box(0x83e4b2,q.x,p.y+1.23,q.z,.18,.061,.077,0,yaw);
      const end=foot(-3.38+side*1.06,.79);
      kit.rod(0xb6c4ce,p.x,p.y+.84,p.z,end.x,p.y+.84,end.z,.034);
    }
    for(const x of lines){
      const n=kit.mobile?3:busy?7:5;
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
    for(let j=0;j<(busy?(kit.mobile?5:10):kit.mobile?1:4);j++){
      const p=foot((j%2?-2.14:-4.61)+.15*Math.sin(i*73+j*12),2.25+Math.floor(j/2)*1.97/scale+.33*(j%2));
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
