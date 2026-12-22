import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityData, LandmarkData } from '../types';
import type { Entrance } from './EntranceGround';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import { LiftKit, dark } from './LiftKit';
import { offset } from './BaseApron';
import { finish } from './Architecture';

const snow=0xe3eaf0;
const finishes=[0x9b5539,0x9e8971,0x813f30,0xb49c80,0x6c7375];

/** Inferred infill on the existing city masses. Keep the distant wall and
 * hip roof instances, wrap the near walls with masonry, window reveals,
 * glazing and parapet caps. Only the lowest wing needs a public door. */
export function streetFacades(walls:CityData['buildings'],roofs:THREE.InstancedMesh,landmarks:LandmarkData[],
  glass:THREE.Material,terrain:TerrainField,world:CollisionWorld,sites:Entrance[],mobile:boolean){
  const bases=landmarks.filter(l=>l.kind==='base_lodge');
  const shell=new LiftKit(mobile),windows:THREE.BufferGeometry[]=[];
  for(const [i,[x,bottom,z,w,h,d,angle]] of walls.entries()){
    const base=bases.find(l=>Math.hypot(x-l.pos[0],z-l.pos[2])<310+Math.hypot(w,d)/2);
    if(!base)continue;
    roofs.setColorAt(i,new THREE.Color(.95,.98,1));
    const top=bottom+h;
    const grade=terrain.getBaseHeight(x,z);
    const street=grade>bottom+1.65;
    const start=street?grade:bottom;
    const levels=Math.max(0,Math.round((top-start)/3.31));
    const floor=(top-start)/Math.max(1,levels);
    const paint=finishes[Math.floor(Math.abs(x*3.7+z))%finishes.length];
    const trim=paint===finishes[0]?0x334a45:0x313743;
    let entry:Entrance|undefined,best=Infinity;
    for(let face=0;face<4;face++){
      const yaw=-angle+face*Math.PI/2,span=face%2?d:w,reach=(face%2?w:d)*.5;
      const origin={x,z,yaw},k=new LiftKit(mobile);
      const frame=new THREE.Matrix4().makeRotationY(yaw).setPosition(x,0,z);
      k.box(paint,0,bottom+h/2,reach+.034,span+.09,h,.068);
      k.box(trim,0,top-.152,reach+.11,span+.3,.32,.22);
      k.box(snow,0,top+.016,reach+.135,span+.39,.076,.27);
      if(street){
        k.box(0x625b55,0,(start+bottom)/2+.31,reach+.093,span+.18,start-bottom+.62,.07);
        // Choose a landing with headroom and a free approach, favour the
        // side facing the snow hall. Do not span a glazed upper wing.
        if(span>9)for(const side of [0,-.28,.28]){
          const door=offset(origin,side*span,reach);
          const aim={...door,yaw};
          let low=Infinity,high=-Infinity,blocked=false;
          for(const u of [-3,0,3])for(const t of [.55,2,5.8]){
            const q=offset(aim,u,t);
            const y=terrain.getBaseHeight(q.x,q.z);
            low=Math.min(low,y);
            high=Math.max(high,y);
            if(world.inBuilding(q.x,q.z,.22))blocked=true;
          }
          if(blocked||top-high<3.62||high-low>1.94)continue;
          const score=Math.hypot(door.x-base.pos[0],door.z-base.pos[2])+22*(high-low);
          if(score<best){
            best=score;
            entry={...aim,y:high+.04,width:9.8,depth:0,door:.16,landing:1.84,sill:.39,type:'street'};
          }
        }
      }
      const bays=Math.max(1,Math.floor(span/3.44));
      const pitch=(span-.58)/bays;
      for(let j=0;j<levels&&floor>=2.48;j++){
        const y=start+floor*(j+.54),height=Math.min(2.15,floor*.61);
        const sill=y-height*.5;
        const panel=new THREE.PlaneGeometry(span-.58,height);
        const uv=panel.attributes.uv;
        for(let a=0;a<4;a++)uv.setXY(a,uv.getX(a)*bays+i,uv.getY(a)-j);
        windows.push(panel.translate(0,y,reach+.116).applyMatrix4(frame));
        k.box(trim,0,sill-.084,reach+.151,span,.17,.31);
        k.box(snow,0,sill+.017,reach+.224,span,.055,.19);
        k.box(dark,0,sill+height+.046,reach+.146,span-.41,.116,.14);
        if(!mobile)k.box(trim,0,y+height*.16,reach+.138,span-.43,.061,.064);
        for(let a=0;a<=bays;a++){
          const u=(a-bays*.5)*pitch;
          k.box(trim,u,y,reach+.181,.194,height,.182);
          k.box(a%3===0?0x623f31:paint,u,y,reach+.218,Math.min(.79,pitch*.23),height,.087);
          if(!mobile&&a<bays)k.box(dark,u+pitch*.45,y,reach+.149,.071,height,.07);
        }
      }
      shell.append(k.mesh('Street wall').geometry.applyMatrix4(frame),0xffffff,true);
    }
    if(entry)sites.push(entry);
  }
  if(!windows.length)return [];
  const masonry=shell.mesh('Inferred street elevations',.8,.03);
  finish(masonry.material);
  return [masonry,new THREE.Mesh(mergeGeometries(windows),glass)];
}
