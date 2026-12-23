import * as THREE from 'three';
import {LiftKit,dark,steel,zinc} from './LiftKit';
import type {Guests} from './ApronGuests';
import type {TerrainField} from './TerrainField';

// Inferred short marshalling lanes on the public side of a shared plaza.
// The equipment and waiting guests all use the same checked landing plane.
// +Z faces incoming skiers, who queue downhill towards the terminals.
export function arrivalLanes(k:LiftKit,m:THREE.Matrix4,people:Guests,seed:number,terrain:TerrainField){
  for(let row=-1;row<=1;row++){
    const x=row*1.67;
    for(const z of [-3.7,0,3.7]){
      k.box(steel,x,.43,z,.069,1.22,.069);
      k.box(dark,x,.055,z,.23,.26,.21);
      k.box(zinc,x,1.04,z,.084,.056,.084);
    }
    k.box(0xcb3824,x,.86,0,.029,.155,7.44);
    k.box(0xe6e9df,x,.895,0,.033,.023,7.44);
    k.box(0x306688,x,.48,0,.028,.103,7.44);
    k.box(dark,x,.59,-3.57,.29,1.47,.65);
    k.box(0xb9321c,x,1.28,-3.57,.32,.27,.69);
    k.box(0x71dba2,x,1.31,-3.22,.19,.061,.035);
    if(!row)continue;
    k.rod(zinc,x,1,-3.61,x,3.98,-3.61,.05,.028);
    k.box(row>0?0xd34821:0x236085,x-row*.348,2.87,-3.61,.697,2.28,.042);
    for(const s of [-1,1]){
      k.box(0xe7e5d8,x-row*.348+s*.124,3.18,-3.61,.35,.085,.05,0,0,-s*.62);
    }
    const count=k.mobile?1:row>0?3:2;
    for(let i=0;i<count;i++){
      const phase=seed+row+i*3.26,scale=.959+.086*Math.sin(phase);
      const q=new THREE.Matrix4().makeRotationY(.13*Math.sin(phase));
      q.scale(new THREE.Vector3(scale,scale,scale));
      q.setPosition(row*.84+.122*Math.cos(phase),0,-1.87+i*2.25+row*.17);
      q.premultiply(m);
      // The barrier spans the landing plane. The two pairs of skis can
      // stand a few centimetres above or below it on a cross slope.
      const a=q.elements;
      a[13]=terrain.getHeight(a[12],a[14]);
      people.stand.push(q);
    }
  }
}
