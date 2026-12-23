import * as THREE from 'three';
import { LiftKit, zinc, dark } from './LiftKit';
import { entrance, Threshold, flight, grade, type Entrance } from './EntranceGround';
import { liftQueue } from './LiftQueue';
import { apronGuests, type Guests } from './ApronGuests';
import { streetFacades } from './StreetFacade';
import { baseLife, rack, signFace } from './BaseLife';
import { StaticVisibility } from './StaticVisibility';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import { Footprint } from './Footprint';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BaseApron, baseAreas } from './BaseApron';
import type { CityData, LandmarkData, ResortData } from '../types';
import { finish } from './Architecture';

const oak=0x966039;
/** Inferred shared entrance detailing. Site records come from mapped halls,
 * existing visitor centre plans and the actual door sockets of the lodge GLBs. */
export class Forecourts {
  readonly sites:Entrance[]=[];
  stations:THREE.Matrix4[]=[];

  constructor(private terrain:TerrainField,private world:CollisionWorld,private mobile:boolean,
    private group:THREE.Group,private visibility:StaticVisibility[]){}

  // Door, tread and balcony offsets are the sockets of the shared alpine
  // lodge kit. On a steep site prefer its uphill entrance if it fits.
  lodge(template:THREE.Group,x:number,z:number,yaw:number,width:number,depth:number,label?:string){
    const g=template.clone(true);
    const door=depth*.5+2.67;
    const half=Math.min(width*.2,5.2);
    const slope=grade(this.terrain,x,z,yaw,width+.3,depth+.3);
    const approach=(angle:number)=>{
      const s=Math.sin(angle),c=Math.cos(angle);
      const front=grade(this.terrain,x+s*door,z+c*door,angle,2*half+.8,.54);
      const floor=Math.max(slope.high-.12,front.high+.02);
      const exit=this.terrain.getBaseHeight(x+s*(door+7),z+c*(door+7));
      return {floor,drop:floor-exit};
    };
    let fitted=approach(yaw);
    if(fitted.drop>3.05){
      const reverse=approach(yaw+Math.PI),t=door+3;
      const plot=new Footprint('stairs',x-Math.sin(yaw)*t,z-Math.cos(yaw)*t,yaw,half+.58,4.5,Infinity);
      if(Math.abs(reverse.drop)<fitted.drop&&!this.world.structures.some(b=>b.overlaps(plot,.6))){
        yaw+=Math.PI;
        fitted=reverse;
      }
    }
    const y=fitted.floor;
    g.position.set(x,y,z);
    g.rotation.y=yaw;
    // Extend only deep retaining walls that exceed the GLB's buried foot.
    if(y-slope.low>12){
      // Keep exposed balcony piers and the bottom of the stair below grade
      // even when the opposite corner sits more than one floor uphill.
      const stone=new THREE.MeshStandardMaterial({color:0x645e57,roughness:.84});
      const pieces:THREE.BufferGeometry[]=[];
      const support=(u:number,t:number,w:number,d:number)=>{
        const {low}=grade(this.terrain,x+Math.cos(yaw)*u+Math.sin(yaw)*t,
          z-Math.sin(yaw)*u+Math.cos(yaw)*t,yaw,w,d);
        const height=y-low-10;
        if(height>0)pieces.push(new THREE.BoxGeometry(w,height,d).translate(u,-9-height/2,t));
      };
      support(0,0,width,depth);
      support(0,door+3.5,2*half+.62,7.11);
      const bays=width===43?12:8;
      for(const side of [-1,1])for(let i=0;i<=bays;i++)
        support(width*(i/bays-.5),side*(depth*.5+2.06),.4,.4);
      const foot=new THREE.Mesh(mergeGeometries(pieces),stone);
      g.add(foot);
    }
    g.traverse(c=>{if(c instanceof THREE.Mesh)c.castShadow=c.receiveShadow=true;});
    this.group.add(g);
    this.world.addLodge(g,width,depth);
    this.sites.push({...entrance(g,width,depth,door,door+.17,.56,'lodge'),label});
  }

  private batch(mesh:THREE.Mesh,range:number,shadows=false){
    mesh.userData.provenance='inferred';
    mesh.receiveShadow=true;
    mesh.castShadow=shadows&&!this.mobile;
    this.group.add(mesh);
    this.visibility.push(new StaticVisibility(mesh,44,range));
  }

  street(walls:CityData['buildings'],roofs:THREE.InstancedMesh,landmarks:LandmarkData[],glass:THREE.Material){
    for(const mesh of streetFacades(walls,roofs,landmarks,glass,this.terrain,this.world,this.sites,this.mobile))
      this.batch(mesh,this.mobile?98:184);
  }

  private mappedEntries(){
    for(const b of this.world.structures){
      if(b.owner.startsWith('jilin-')&&b.owner.endsWith('入口')){
        this.sites.push({x:b.x-1.74*b.s,y:b.top-13.3,z:b.z-1.74*b.c,
          yaw:Math.atan2(b.s,b.c),width:b.w*2,depth:0,door:0,landing:3.59,sill:1.21,type:'village'});
      }else if(b.owner==='jilin-吉林 ONE'&&b.w===20.85){
        this.sites.push({x:b.x,y:b.top-15,z:b.z,yaw:Math.atan2(b.s,b.c),width:41.7,depth:37.6,
          door:14,landing:18.8,sill:2.08,type:'restaurant'});
      }
    }
  }

  private areas?:ReturnType<typeof baseAreas>;

  private layout?:{resort:ResortData;cat:THREE.Group;clock:THREE.IUniform<number>};
  pack(resort:ResortData,cat:THREE.Group,clock:THREE.IUniform<number>){
    this.layout={resort,cat,clock};
    this.mappedEntries();
    this.areas=baseAreas(resort,this.stations);
    const {cover,district,meta}=this.terrain;
    if(!cover||!district)return;
    const apron=new BaseApron(district,meta.worldSize);
    apron.build(this.terrain,resort,this.stations,this.sites,this.world.structures,this.areas);
    cover.apron=apron;
  }

  build(crowd:THREE.Group){
    // Use each local landmark's display name. No fabricated destination,
    // capacity or altitude. The sign and cladding treatment are inferred.
    const labelled=this.sites.filter(s=>s.label);
    if(labelled.length){
      const canvas=document.createElement('canvas');
      canvas.width=this.mobile?512:1024;
      const h=canvas.width/8;
      canvas.height=h*labelled.length;
      const ctx=canvas.getContext('2d')!;
      ctx.fillStyle='#242727';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.textAlign='center';
      ctx.font='bold '+h*.55+'px system-ui';
      const names=labelled.map((s,i)=>{
        ctx.fillStyle='#cd8d58';
        ctx.fillRect(0,h*(i+.92),canvas.width,h*.038);
        ctx.fillStyle='#fff2d8';
        ctx.fillText(s.label!,canvas.width*.5,(i+.67)*h,canvas.width*.935);
        const g=new THREE.PlaneGeometry(9.8,1.22);
        const uv=g.attributes.uv;
        for(let j=0;j<4;j++)uv.setY(j,1-(i+1-uv.getY(j))/labelled.length);
        return g.translate(0,4.56,s.door+.52).rotateY(s.yaw).translate(s.x,s.y,s.z);
      });
      const map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;
      const mat=new THREE.MeshStandardMaterial({name:'Lodge lettering',map,emissive:0xffd8a4,
        emissiveMap:map,emissiveIntensity:.44,roughness:.7});
      this.batch(new THREE.Mesh(mergeGeometries(names),mat),this.mobile?176:325);
    }
    const people:Guests={stand:[],fasten:[],board:[],skis:[]};
    const details=new LiftKit(this.mobile),guests=people.stand;
    const faces:THREE.BufferGeometry[]=[];
    const reserved:Footprint[]=[];
    const net=liftQueue(this.stations,this.terrain,this.world,details,guests,this.areas?.bases??[],reserved);
    if(net)this.batch(net,this.mobile?112:211);
    for(const [i,site] of this.sites.entries()){
      const threshold=new Threshold(site,this.terrain),k=new LiftKit(this.mobile);
      const {x,y,z,yaw,width,depth,type,door,landing,sill}=site;
      const at=(u:number,t:number)=>threshold.at(u,t);
      const standing=(u:number,t:number,v:number,turn:number)=>{
        guests.push(new THREE.Matrix4().makeRotationY(turn).setPosition(u,v,t).premultiply(threshold.transform));
      };
      threshold.snow(k);
      if(site.label){
        k.box(oak,0,4.56,door+.245,10.12,1.47,.51);
        k.box(0xe3ebf0,0,5.35,door+.26,10.21,.123,.61);
      }
      const lodge=type==='lodge',hall=type==='hall',village=type==='village';
      const covered=hall||type==='terrace'||type==='restaurant'||village;
      // Side-by-side terrace and ground-floor entrance for a downhill plinth.
      // Place the door within the existing envelope, under the terrace beams.
      const toe=at(0,landing+.16);
      const lower=!lodge&&!hall&&sill-toe>3.85;
      const base=lower?Math.max(toe,at(0,depth/2))+.34:sill;
      const front=lower?depth/2+.24:door;
      const porch=lower?Math.min(landing-.2,front+1.53):landing;
      const half=Math.min(width*.21,3.28);
      const street=type==='street';
      if(lower||type==='annex'||street){
        k.box(dark,0,base+1.49,front+.19,half*2,2.99,.56);
        for(let j=-2;j<=2;j++){
          k.box(j===0?0x63462d:0x7e5733,j*half*.39,base+1.52,front+.49,
            half*.36,2.75,.051);
          k.box(0xffc074,j*half*.39,base+2.57,front+.53,half*.33,.087,.039);
        }
        for(const s of [-1,1])k.box(zinc,s*.17,base+1.23,front+.57,.046,.66,.068);
        k.box(oak,0,base+3.06,front+.69,2*half+.6,.225,1.54);
        k.box(0xe0e9f0,0,base+3.21,front+.69,2*half+.7,.119,1.59);
      }
      if(width>=24||village||street){
        // A warm transom and contrasting jambs remain visible at the
        // approach distance, even when the upper facade reflects the sky.
        const w=street?4.17:Math.min(7.35,width*.24);
        const h=hall?3.04:village?2.27:lodge?2.22:2.62;
        const t=front+(lower||type==='annex'||street ? .6 : village ? .42 : .094);
        for(const side of [-1,1]){
          k.box(oak,side*w*.51,base+h/2,t,.31,h,.42);
          k.box(0xffc074,side*w*.485,base+h/2,t+.22,.115,h-.21,.051);
          k.box(zinc,side*w*.049,base+1.17,t+.067,.078,.81,.092);
        }
        k.box(0xffc074,0,base+h-.28,t+.05,w,.32,.086);
        k.box(dark,0,base+h+.42,t+.14,w+.91,1.12,.54);
        signFace(faces,threshold.transform,0,base+h+.42,t+.424,w+.8,1.08);
      }
      if(!lodge&&!hall&&!village&&(type!=='restaurant'||lower)){
        const span=Math.min(4.4,width*.42);
        const run=THREE.MathUtils.clamp((base-toe)*1.62,1.55,5.6);
        const low=Math.min(at(0,porch+run),at(0,porch),at(0,front))-.68;
        k.box(0x747472,0,(low+base)*.5,(porch+front)*.5,span+1.85,base-low,porch-front+.12);
        flight(k,-.82,porch,base,at(-.82,porch+run)-.08,run,span);
        // An independently sampled ramp beside the steps, with two handrails.
        const u=span*.5+.081,length=Math.max(run,4.1);
        flight(k,u,porch,base,at(u,porch+length)-.065,length,1.49,true);
      }
      if(lodge){
        // The asset already contains 22 treads. Continue the final tread on
        // steep plots, and bridge the side of the flight with a ski ramp.
        const a=Math.min(5.2,width*.2);
        const tail=door+7.11;
        const extra=Math.max(0,-3.02-at(0,tail));
        const reach=extra>0?Math.max(1.2,1.72*extra):0;
        if(reach)flight(k,0,tail,-3.02,at(0,tail+reach)-.1,reach,2*a+.61);
        const u=a-.82;
        let run=6.91+reach;
        // End where the ski ramp first meets the rising snow, before
        // the handrail can run under the hill or float above the stairs.
        for(let d=1;d<run;d+=.25)if(at(u,door+.23+d)>.55-.11*d){run=d;break;}
        const to=at(u,door+.23+run)-.074;
        if(.61-to<run*.54)flight(k,u,door+.23,.61,to,run,1.51,true);
      }
      if(covered){
        const t=landing-.93;
        standing(-1.74,t,sill,-.62);
        if(!this.mobile)standing(-.63,t-.42,sill,-2.56);
        if(!village)rack(k,Math.min(width*.23,5.8),sill,t-.35,i);
      }
      const t=landing+(lodge?6.13:3.9);
      // Reserve a small level pad beside the ploughed approach, avoiding
      // other stations and occupied wings. Only place skis on a solid deck.
      if(!street)for(const side of [-1,1]){
        const u=side*Math.min(width*.348,8);
        const a=x+Math.cos(yaw)*u+Math.sin(yaw)*t,b=z-Math.sin(yaw)*u+Math.cos(yaw)*t;
        const box=new Footprint('rack',a,b,yaw,1.57,1.06,Infinity);
        if(this.world.structures.some(o=>o.overlaps(box,.27))||reserved.some(o=>o.overlaps(box,.27))||
          this.world.isBlocked(a,b,1.55)||this.world.nearFence(a,b,1.65))continue;
        const {low,high}=grade(this.terrain,a,b,yaw,3.08,2.06);
        if(high-low>1.36)continue;
        reserved.push(box);
        const h=high-y+.073;
        k.box(0x68635c,u,h-(high-low)*.5-.26,t,3.08,high-low+.52,2.06);
        k.box(oak,u,h-.042,t,3.14,.094,2.1);
        rack(k,u,h,t-.56,i+3);
        standing(u+.46,t+.34,h,.37);
        if(!this.mobile)standing(u-.74,t+.46,h,-2.23);
        break;
      }
      const part=k.mesh('Entrance').geometry.applyMatrix4(threshold.transform);
      details.append(part,0xffffff,true);
    }
    if(this.layout&&this.areas){
      const signs=baseLife(this.areas,this.layout.resort,this.terrain,this.world,this.layout.cat,details,people,faces,reserved);
      if(signs)this.batch(signs,this.mobile?102:206);
    }
    if(this.sites.length||net||this.areas?.hubs.length){
      const mesh=details.mesh('Entrance details',.72,.035);
      finish(mesh.material);
      // The narrow amber transoms and recessed LEDs remain luminous even
      // under a deep canopy. Select only this pigment in the shared batch.
      const surface=mesh.material.onBeforeCompile;
      mesh.material.onBeforeCompile=(shader,renderer)=>{
        surface.call(mesh.material,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          float lamp=step(.995,vColor.r)*step(.48,vColor.g)*(1.-step(.21,vColor.b));
          totalEmissiveRadiance+=lamp*vec3(1.64,.81,.32);
        `);
      };
      this.batch(mesh,this.mobile?176:325,true);
    }
    if(this.layout){
      const distance=this.areas?.arrivals.length?(this.mobile?75:166):(this.mobile?56:109);
      for(const mesh of apronGuests(crowd,people,this.layout.clock,this.mobile))this.batch(mesh,distance,true);
      this.layout=undefined;
    }
  }
}
