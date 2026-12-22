import * as THREE from 'three';
import type { CityData, ResortData, TrailData } from '../types';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';
import { Footprint } from './Footprint';
import { entrance, grade, type Entrance } from './EntranceGround';
import { altayWings } from './CityBlocks';

type Use = 'hall'|'terrace'|'lodge'|'rooms'|'logs';
export interface Centre {
  key:string; use:Use; label:string; levels:number; height:number; area?:number;
  // Local metre coordinates identify OSM envelopes in the existing city export.
  anchor:[number,number];
}
export const altayCentres:Centre[]=[
  {key:'base_a',use:'hall',label:'A 区  ·  游客服务中心',levels:3,height:23.5,area:14500,anchor:[465.8,-1128]},
  {key:'base_b',use:'terrace',label:'B 区  ·  游客服务中心',levels:4,height:16,area:3800,anchor:[-580.7,2254.1]},
  {key:'summit_cafe',use:'lodge',label:'光明顶  ·  咖啡与客房',levels:2,height:15.4,area:3750,anchor:[1334.8,203.7]},
  {key:'athletes',use:'rooms',label:'运动员服务中心',levels:6,height:24.6,area:28000,anchor:[1063.5,-1434.4]},
];
type Mats=Record<string,THREE.Material>;
type Label=(title:string)=>THREE.Material;
type Site={x:number;z:number;yaw:number;w:number;d:number};
const pi=Math.PI;

// Preserve the mapped dimensions and azimuth. A handful of bounding boxes
// overlap the source piste or a station. Find the shortest clear setback,
// without ever pushing a route, a station or a tower out of alignment.
function fitSite(site:Site,world:CollisionWorld,resort:ResortData,front:number) {
  const {x,z,yaw,w,d}=site;
  const r=Math.hypot(w,d)*.5+front+110;
  const obstacles:Footprint[]=[];
  for(const line of [...resort.trails,...resort.lifts]){
    const points='points' in line?line.points:line.pylons;
    const half='width' in line?line.width*.5+1.8:7.4;
    for(let i=1;i<points.length;i++){
      const [ax,,az]=points[i-1],[bx,,bz]=points[i];
      if(Math.min(ax,bx)>x+r+half||Math.max(ax,bx)<x-r-half||
        Math.min(az,bz)>z+r+half||Math.max(az,bz)<z-r-half)continue;
      obstacles.push(new Footprint(line.id,(ax+bx)/2,(az+bz)/2,Math.atan2(bx-ax,bz-az),
        half,.5*Math.hypot(ax-bx,az-bz)+1,Infinity));
    }
  }
  for(const box of world.structures)if(Math.hypot(box.x-x,box.z-z)<r+box.w+box.d)obstacles.push(box);
  for(let step=0;step<=100;step+=2){
    const count=step?32:1;
    for(let j=0;j<count;j++){
      const a=yaw+pi+j*2*pi/count;
      const u=x+step*Math.sin(a),v=z+step*Math.cos(a);
      const candidate=new Footprint('site',u+Math.sin(yaw)*front/2,v+Math.cos(yaw)*front/2,
        yaw,w/2+1,d/2+1+front/2,Infinity);
      if(!obstacles.some(o=>o.overlaps(candidate,1)))return {...site,x:u,z:v};
    }
  }
}

function onTrail(trail:TrailData,metres:number,side:number) {
  for(let i=1;i<trail.points.length;i++){
    const [x,y,z]=trail.points[i-1],[u,v,t]=trail.points[i];
    const len=Math.hypot(u-x,v-y,t-z);
    if(len>0&&metres<=len){
      const yaw=Math.atan2(z-t,u-x)+(side<0?pi:0);
      const lateral=trail.width/2+15;
      return {x:x+(u-x)*metres/len-lateral*Math.sin(yaw),
        z:z+(t-z)*metres/len-lateral*Math.cos(yaw),yaw,w:12,d:10};
    }
    metres-=len;
  }
}

/** Architectural finishes, lighting, batching and tile visibility are shared with the plaza.
 * The association of a particular building with a footprint, all setbacks, elevations,
 * facades and extensions are inferred. Floor area is not a surveyed building polygon. */
export class ResortCentres {
  readonly positions=new Map<string,[number,number]>();
  constructor(private terrain:TerrainField,private world:CollisionWorld,
    private resort:ResortData,private city:CityData,private mobile:boolean,readonly sites:Entrance[]) {}

  build(specs:Centre[],parent:THREE.Group,m:Mats,sign:Label,occupied:[number,number][]) {
    for(const spec of specs) {
      const row=this.city.buildings.find(b=>b[0]===spec.anchor[0]&&b[2]===spec.anchor[1]);
      if(!row)continue;
      const parts=spec.use==='rooms'?altayWings([row],(x,z)=>this.terrain.getBaseHeight(x,z)):[row];
      for(const [i,[x,,z,w,,d,angle]] of parts.entries()){
        const site={x,z,w,d,yaw:-angle};
        if(spec.use==='hall'){
          // Inferred flanking bays and rear range. Keep the mapped core centred on the old hall.
          site.d=d+20;
          site.w=spec.area!/spec.levels/site.d;
          site.x-=10*Math.sin(site.yaw);
          site.z-=10*Math.cos(site.yaw);
        }
        if(spec.use==='lodge')site.yaw+=pi;
        const front=spec.use==='hall'?16:spec.use==='rooms'?0:5;
        const fit=fitSite(site,this.world,this.resort,front);
        if(!fit)continue;
        this.buildWing(spec,fit,front,parent,m,i===0?sign:undefined,occupied);
      }
    }
    const trail=this.resort.trails.find(t=>t.name==='金光大道');
    if(!trail)return;
    for(let i=0;i<4;i++){
      const plot=onTrail(trail,500+(i-1.5)*23,1);
      const fit=plot&&fitSite(plot,this.world,this.resort,3);
      if(!fit)continue;
      this.buildWing({key:'log-'+(i+1),use:'logs',label:'木屋',levels:2,height:8.8,anchor:[fit.x,fit.z]},
        fit,3,parent,m,undefined,occupied);
    }
  }

  private buildWing(spec:Centre,site:Site,front:number,parent:THREE.Group,m:Mats,
    sign:Label|undefined,occupied:[number,number][]) {
    const {x,z,w,d,yaw}=site;
    const {use,levels,height,key}=spec;
    const hall=use==='hall', rooms=use==='rooms', logs=use==='logs', chalet=logs||use==='lodge';
    const h=height-(logs?2.6:chalet?5.2:.68), floor=h/levels, face=d/2;
    const {low,high}=grade(this.terrain,x,z,yaw,w,d);
    const y=high-.12;
    const g=new THREE.Group();
    g.name=spec.label;
    g.userData={key,provenance:'inferred',sourceAnchor:spec.anchor,levels,height,complexArea:spec.area};
    g.position.set(x,y,z);
    g.rotation.y=yaw;
    parent.add(g);
    this.sites.push(entrance(g,w,d,face+.73,face+(hall?6.6:front||2.2),hall?floor:.35,
      hall?'hall':front?'terrace':'rooms'));
    this.positions.set(key,[x,z]);
    occupied.push([x,z]);
    this.world.addBox(key,x,z,yaw,w/2+.32,face+.32,y+height);
    const block=(material:string,u:number,v:number,t:number,a:number,b:number,c:number)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),m[material]);
      mesh.position.set(u,v,t);
      mesh.castShadow=mesh.receiveShadow=true;
      g.add(mesh);
      return mesh;
    };
    const surface=(u:number,t:number)=>this.terrain.getBaseHeight(x+u*Math.cos(yaw)+t*Math.sin(yaw),
      z-u*Math.sin(yaw)+t*Math.cos(yaw))-y;
    const trim=chalet?'timberDark':'steelDark';
    const glass=hall||use==='terrace'?'glassTeal':'glassWarm';
    const wall=chalet?'timberWarm':rooms?'timberDark':'stonePlinth';
    const foundationDepth=Math.max(3,y-low+1.5);
    block('stonePlinth',0,-foundationDepth/2+.25,0,w+.24,foundationDepth,d+.24);
    block(wall,0,h/2,0,w,h,d);
    if(logs&&!this.mobile) {
      for(let i=1;i<24;i++){
        for(const s of [-1,1]){
          const log=new THREE.Mesh(new THREE.CylinderGeometry(.151,.151,w+.65,8),m.timberWarm);
          log.rotation.z=pi/2;
          log.position.set(0,.258*i,s*face);
          log.castShadow=log.receiveShadow=true;
          g.add(log);
        }
      }
    }
    const bays=Math.max(3,Math.round(w/(rooms?4.3:5.1)));
    const bay=w/bays;
    for(const s of [-1,1]){
      const edge=s*(face+.19);
      for(let j=0;j<levels;j++){
        const v=floor*j;
        const room=rooms||chalet&&j>0;
        const paneH=floor*(room ? .55:.81);
        const paneY=v+floor*.51;
        block(trim,0,v+.18,edge,w+.37,.32,.46);
        if(room){
          for(let i=0;i<bays;i++){
            const a=(i+.5)*bay-w/2;
            block(glass,a,paneY,edge,bay*.69,paneH,.117);
            block(trim,a,paneY,edge+s*.09,.096,paneH,.132);
            if(!this.mobile)block('snowCap',a,paneY-paneH/2,edge+s*.123,bay*.73,.069,.32);
          }
        }else{
          block(glass,0,paneY,edge,w-.31,paneH,.127);
          block(trim,0,paneY+floor*.165,edge+s*.094,w,.116,.133);
        }
      }
      for(let i=0;i<=bays;i++){
        const a=i*bay-w/2;
        block(trim,a,h*.5,edge+s*.136,.24,h,.32);
        if(!this.mobile&&hall)block('steelWhite',a,h*.5,edge+s*.317,.087,h-.32,.072);
        if(i===bays||this.mobile||rooms||logs)continue;
        block(trim,a+bay*.5,h*.5,edge+s*.095,.086,h,.127);
      }
      for(let j=0;j<levels;j++){
        const v=floor*(j+.51);
        block(glass,s*(w*.5+.035),v,0,.121,floor*.55,d*.79);
        block(trim,s*(w*.5+.13),v-floor*.29,0,.36,.225,d*.83);
      }
      for(let i=-2;i<=2;i++)block(trim,s*(w*.5+.12),h/2,i*d*.158,.157,h,.163);
    }
    if(chalet){
      const pitch=Math.atan2(height-h-.34,face+1),run=(face+1)/Math.cos(pitch);
      for(const s of [-1,1]){
        const roofY=h+Math.tan(pitch)*(face+1)*.5;
        const roofZ=s*(face+1)*.5;
        block('roofSlate',0,roofY,roofZ,w+2,.32,run).rotation.x=s*pitch;
        block('snowCap',0,roofY+.235,roofZ,w+2.14,.217,run+.08).rotation.x=s*pitch;
        const shape=new THREE.Shape();
        shape.moveTo(-face,0);shape.lineTo(face,0);shape.lineTo(face,Math.tan(pitch));
        shape.lineTo(0,height-h-.32);shape.lineTo(-face,Math.tan(pitch));shape.closePath();
        const end=new THREE.Mesh(new THREE.ShapeGeometry(shape),m.timberDark);
        end.rotation.y=s*pi/2;end.position.set(s*w/2,h,0);end.castShadow=end.receiveShadow=true;g.add(end);
        for(let i=0;i<=bays;i++)block('timberDark',i*bay-w/2,h-.174,s*(face+.41),.184,.276,1.58).rotation.x=s*pitch;
      }
      block('timberDark',0,h-.18,0,w+.25,.49,d+.37);
      if(!logs) {
        // Recessed cafe glazing behind the trussed porch. Reuse the same interior as the annex.
        if(!m.coffeeRoom){
          m.coffeeRoom=m.glassWarm.clone();
          m.coffeeRoom.name='CoffeeRoom';
        }
        const cafe=block('coffeeRoom',-w*.302,2.62,face+.277,17.8,4.01,.055);
        const {uv,position}=cafe.geometry.attributes;
        for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i),position.getY(i));
        for(const s of [-1,1]){
          const u=s*w*.29;
          block('woodDeck',u,floor,face+1.14,w*.38,.23,2.33);
          block('timberDark',u,floor+1.13,face+2.25,w*.38,.127,.133);
          for(let j=-6;j<=6;j++){
            const offset=u+j*w*.031;
            block('timberDark',offset,floor+.54,face+2.25,.131,1.13,.14);
            if(j%3===0){
              const foot=Math.min(0,surface(offset,face+2.23)-.55);
              block('timberDark',offset,(floor+foot)/2,face+2.23,.29,floor-foot,.28);
            }
          }
          for(let j=0;j<3;j++){
            const a=s*(11+j*7.38);
            block('roofSlate',a,h+2.08,face*.61,3.05,.29,3.58).rotation.x=pitch;
            block('glassWarm',a,h+2.19,face*.61,2.81,.16,3.29).rotation.x=pitch;
          }
        }
      }
      block('stonePlinth',-w*.28,height-.92,0,.79,3.58,.86);
      block('roofSlate',-w*.28,height+.94,0,1.03,.19,1.12);
    }else{
      block(trim,0,h+.17,0,w+1.17,.42,d+1);
      block('snowCap',0,h+.493,0,w+1.31,.26,d+1.1);
      for(const s of [-1,1]){
        block('steelDark',s*w*.23,h+.38,-d*.24,4.19,.52,2.26);
        block('snowCap',s*w*.23,h+.662,-d*.24,4.33,.095,2.43);
        if(hall){
          // Steel X braces at the flanking service bays and vertical timber sun fins.
          const span=bay*1.74;
          for(let i=0;i<levels;i++)for(const dir of [-1,1]){
            block('steelWhite',s*(w*.5-bay),floor*(i+.5),face+.525,.24,
              Math.hypot(span,floor),.21).rotation.z=dir*Math.atan2(span,floor);
          }
          for(let i=0;i<9;i++)block('timberWarm',s*(11.6+i*.75),h*.658,face+.55,.24,h*.65,.98);
          block('steelDark',s*w*.356,h-.83,face+.81,w*.285,1.54,1.09);
          block('snowCap',s*w*.356,h+.025,face+.81,w*.288,.18,1.19);
        }
      }
    }
    if(front){
      const deckY=hall?floor:.35,reach=hall?6.6:front;
      const width=hall?w*.76:w*.89;
      block('woodDeck',0,deckY-.22,face+reach/2,width,.44,reach);
      this.world.addBox(key,x,z,yaw,width/2,reach/2,y+deckY+1.18,face+reach/2);
      for(const s of [-1,1]){
        const len=width/2-4;
        const u=s*(width*.25+2);
        block(trim,u,deckY+1.07,face+reach,len,.106,.113);
        for(let j=0;j<=Math.ceil(len/2);j++){
          const a=s*(4+j*len/Math.ceil(len/2));
          block(trim,a,deckY+.52,face+reach,.087,1.11,.087);
          if(j%2===0){
            const foot=surface(a,face+reach-.24)-.75;
            block(trim,a,(deckY+foot)/2,face+reach-.24,.32,deckY-foot,.32);
          }
        }
      }
      if(hall){
        const run=front-reach;
        const base=surface(0,face+front);
        const rise=Math.max(.7,floor-base);
        const steps=Math.ceil(rise/(this.mobile ? .34:.174));
        for(const s of [-1,1]){
          block(trim,s*3.93,floor+1-rise/2,face+reach+run/2,.099,.11,
            Math.hypot(rise,run)).rotation.x=Math.atan2(rise,run);
        }
        for(let i=0;i<steps;i++){
          const v=floor-rise*i/steps;
          const t=face+reach+run*(i+.5)/steps;
          block('stonePlinth',0,(v+base)/2-1,t,8,v-base+2,run/steps);
          if(i%5===0)for(const s of [-1,1])block(trim,s*3.93,v+.45,t,.093,1.11,.093);
        }
        this.world.addBox(key,x,z,yaw,4,run/2,y+floor,face+reach+run/2);
        block(trim,0,floor+4.5,face+2.4,19,.36,4.7);
        block('snowCap',0,floor+4.79,face+2.4,19.2,.23,4.8);
      }
    }
    // The central gable projects over the entrance, clear of the terrace rail.
    const portal=hall||use==='lodge';
    if(portal){
      const spring=hall?14.75:8.41,rise=hall?7.94:5.18,r=hall?10.35:7.37;
      const angle=Math.atan2(rise,r);
      const length=Math.hypot(rise,r);
      const frontZ=face+(hall?4.19:3.87);
      const triangle=new THREE.Shape();
      triangle.moveTo(-r,0);triangle.lineTo(r,0);triangle.lineTo(0,rise);triangle.closePath();
      const insert=new THREE.Mesh(new THREE.ShapeGeometry(triangle),m[glass]);
      insert.position.set(0,spring,frontZ-.21);insert.receiveShadow=true;g.add(insert);
      block(trim,0,spring,frontZ,r*2,.46,.65);
      block(trim,0,spring+rise/2,frontZ,.32,rise,.34);
      for(const s of [-1,1]){
        const a=s*r/2;
        block(trim,a,spring+rise/2,frontZ-2.24,length+.49,.41,5.14).rotation.z=-s*angle;
        block('snowCap',a,spring+rise/2+.36,frontZ-2.24,length+.66,.235,5.31).rotation.z=-s*angle;
        block('timberWarm',s*r*.254,spring+rise*.252,frontZ,length*.5,.27,.32).rotation.z=s*angle;
        block(trim,s*(r-.33),spring/2,frontZ,.49,spring,.53);
        const foot=Math.min(0,surface(s*(r-.33),frontZ)-.56);
        block('stonePlinth',s*(r-.33),1.34+foot/2,frontZ,.86,2.68-foot,.88);
      }
    }
    const entry=hall?floor:0;
    const doorWidth=Math.min(7,w*.29);
    block(trim,0,entry+1.96,face+.434,doorWidth,3.9,.45);
    for(const s of [-1,1])block(glass,s*doorWidth*.246,entry+1.95,face+.681,doorWidth*.455,3.55,.084);
    if(sign){
      const board=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w*.51,17),2.11),sign(spec.label));
      board.position.set(0,hall?13.36:portal?7.16:h-1.38,face+(hall?4.48:portal?4.17:.58));
      if(portal)block(trim,0,board.position.y,board.position.z-.164,board.geometry.parameters.width+.34,2.31,.28);
      g.add(board);
    }
  }
}
