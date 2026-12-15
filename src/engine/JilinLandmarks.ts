import * as THREE from 'three';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';
import { foundation } from './Architecture';

const snow=0xe2ecfa, slate=0x344249, fir=0x273f40, stone=0xb5997b, cedar=0x834829,
  honey=0xb66c38, trim=0x382521, brick=0x984d38, cream=0xe0cab0, charcoal=0x263137;
const unit = new THREE.BoxGeometry();
const pane = new THREE.PlaneGeometry();
const gable = new THREE.BufferGeometry();
gable.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0, .5,0,0, 0,1,0],3));
gable.setAttribute('normal',new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
gable.setIndex([0,1,2]);

// Bake each district to indexed buffers. No per-window objects or per-frame geometry uploads.
class Batch {
  positions:number[]=[]; normals:number[]=[]; colors:number[]=[]; indices:number[]=[]; uv:number[]=[];
  put(geo:THREE.BufferGeometry, m:THREE.Matrix4, rgb:number, repeat=1) {
    const start=this.positions.length/3, c=new THREE.Color(rgb);
    const v=new THREE.Vector3(), a=geo.attributes;
    const tile=[stone,0x80766f,0x796f66].includes(rgb)?1:
      [cedar,honey,brick,trim,0x975732].includes(rgb)?0:
      [slate,fir,charcoal].includes(rgb)?2:3;
    const cols=[0,1,2].map(i=>Math.min(.49,v.setFromMatrixColumn(m,i).length()*.019));
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i).applyMatrix4(m);
      this.positions.push(v.x,v.y,v.z);
      v.fromBufferAttribute(a.normal,i).transformDirection(m);
      this.normals.push(v.x,v.y,v.z);
      const ao = geo===unit && v.y < -.5 ? .64 : 1;
      this.colors.push(c.r*ao,c.g*ao,c.b*ao);
      if(geo===pane)this.uv.push(a.uv.getX(i)*repeat,a.uv.getY(i));
      else {
        const u=geo===unit?a.uv.getX(i):a.position.getX(i)+.5;
        const t=geo===unit?a.uv.getY(i):a.position.getY(i);
        this.uv.push(.005+tile%2*.5+u*cols[a.normal.getX(i)?2:0],
          .505-Math.floor(tile/2)*.5+t*cols[a.normal.getY(i)?2:1]);
      }
    }
    for(const i of geo.index!.array)this.indices.push(i+start);
  }
  mesh(material:THREE.Material, shadow:boolean) {
    const g=new THREE.BufferGeometry();
    for(const [name,a] of Object.entries({position:this.positions,normal:this.normals,color:this.colors,uv:this.uv})){
      if(a.length)g.setAttribute(name,new THREE.Float32BufferAttribute(a,name==='uv'?2:3));
    }
    g.setIndex(this.indices);
    const m=new THREE.Mesh(g,material);
    m.castShadow=shadow; m.receiveShadow=true;
    return m;
  }
}

function texture(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  draw(canvas.getContext('2d')!);
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  t.wrapS=THREE.RepeatWrapping;
  return t;
}
// One atlas for cedar boards, rubble masonry, metal roofing and plaster.
// Size the swatches to the dimensions of the wall, keeping the mortar at a consistent scale.
function finishes(){
  return texture(1024,1024,c=>{
    let seed=37;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const grey=(v:number)=>{c.fillStyle='rgb('+v+','+v+','+v+')';};
    grey(251);c.fillRect(0,0,1024,1024);
    grey(150);c.fillRect(0,0,512,512);
    for(let x=0;x<512;x+=5){
      grey(Math.floor(216+39*rand()));c.fillRect(x,0,4.6,512);
      for(let k=0;k<22;k++){
        grey(Math.floor(196+52*rand()));c.fillRect(x+rand()*4,rand()*512,.62,25+rand()*55);
      }
    }
    grey(170);c.fillRect(512,0,512,512);
    for(let y=0;y<512;){
      const dy=5+Math.floor(rand()*5);
      for(let x=512;x<1024;){
        const dx=8+Math.floor(rand()*15);
        grey(Math.floor(185+rand()*70));c.fillRect(x,y,dx-1,dy-.9);
        grey(250);c.fillRect(x,y,dx-1,.62);
        x+=dx;
      }
      y+=dy;
    }
    for(let x=0;x<512;x+=11){
      grey(190);c.fillRect(x,512,1,512);
    }
    const im=c.getImageData(0,0,1024,1024);
    for(let i=0;i<im.data.length;i+=4){
      const noise=(rand()-.5)*(i<2097152?35:11);
      for(let j=0;j<3;j++)im.data[i+j]+=noise;
    }
    c.putImageData(im,0,0);
  });
}

function windows(){
  const map=texture(256,256,c=>{
    c.fillStyle='#1c2228'; c.fillRect(0,0,256,256);
    const sky=c.createLinearGradient(0,0,0,256);
    for(const [i,s] of ['#243441','#435564','#748999','#435465','#263747','#516574'].entries())
      sky.addColorStop(i/5,s);
    for(let i=0;i<2;i++){
      const x=i*124+7;
      c.fillStyle=sky; c.fillRect(x,7,118,241);
      c.fillStyle='#1529369c';
      for(let j=0;j<118;j++){
        const y=147+15*Math.sin((j+x)*.04)+6*Math.cos(j*2);
        c.fillRect(x+j,y,1,248-y);
      }
      c.fillStyle='#c0a58b4f';
      for(let k=0;k<5;k++)c.fillRect(x+k*23,194+(k%3)*7,10,47);
      c.fillStyle='#ffffff40'; c.fillRect(x,7,3,241);
      c.fillStyle='#efebe633'; c.fillRect(x,7,14+i*7,241);
      c.fillStyle='#252830'; c.fillRect(x,60,118,6);
    }
  });
  return new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.27,emissive:0xffb361,emissiveMap:map,emissiveIntensity:0});
}

class District {
  solid=new Batch(); detail=new Batch(); glass=new Batch();
  frame=new THREE.Matrix4();
  constructor(readonly owner:JilinLandmarks,readonly id:string){}
  at(x:number,y:number,z:number,yaw=0,scale=1) {
    this.frame.makeRotationY(yaw).scale(new THREE.Vector3(scale,scale,scale)).setPosition(x,y,z);
    return this;
  }
  place(x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0,rx=0){
    return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ'))
      .scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z).premultiply(this.frame);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0,rx=0,small=false){
    (small?this.detail:this.solid).put(unit,this.place(x,y,z,w,h,d,0,rz,rx),c);
  }
  window(x:number,y:number,z:number,w:number,h:number,n:number,ry=0,tint=0xffffff){
    this.glass.put(pane,this.place(x,y,z,w,h,1,ry),tint,n);
  }
  sign(text:string,x:number,y:number,z:number,w:number,h:number,color='#322622'){
    const t=texture(768,96,c=>{
      c.fillStyle=color;c.fillRect(0,0,768,96);
      c.fillStyle='#fff4da';c.font='bold 64px system-ui';c.textAlign='center';
      c.fillText(text,384,70,724);
    });
    const m=new THREE.Mesh(pane,new THREE.MeshBasicMaterial({map:t}));
    m.applyMatrix4(this.place(x,y,z,w,h,1));
    this.owner.group.add(m);
    this.owner.near.push(m);
  }
  // Cross-gable facing local +Z, with soffits, contrasting verge and separate snow skin.
  roof(x:number,y:number,z:number,w:number,d:number,rise:number,finish=trim,face=cedar,over=.86){
    const a=Math.atan2(rise,w/2), span=(w/2+over)/Math.cos(a);
    for(const s of [-1,1]){
      this.solid.put(gable,this.place(x,y,z+s*d/2,w,rise,1,s<0?Math.PI:0),face);
      const cx=x+s*(w/2+over)/2, cy=y+rise-span*Math.sin(a)/2;
      this.box(cx,cy,z,span+.17,.48,d+over*2,finish,-s*a);
      this.box(cx,cy+.32,z,span+.12,.22,d+over*1.85,snow,-s*a);
      this.box(cx,cy-.07,z+d/2+over,span+.18,.55,.21,face,-s*a,0,true);
    }
  }
  rail(x:number,y:number,z:number,w:number){
    this.box(x,y+1.03,z,w,.13,.16,trim,0,0,true);
    this.box(x,y+.45,z,w,.07,.1,charcoal,0,0,true);
    const n=Math.ceil(w/1.25);
    for(let i=0;i<=n;i++)this.box(x-w/2+w*i/n,y+.52,z,.085,1.04,.1,charcoal,0,0,true);
  }
  stairs(w:number,z:number,count:number){
    for(let i=0;i<count;i++){
      const h=1.2-i*.18;
      this.box(0,h-3,z+.35*i,w+i*.17,6,.38,0x796f66,0,0,true);
    }
  }
  // Width and depth are measured on the local block axes, elevation sampled after piste grading.
  block(x:number,z:number,yaw:number,w:number,d:number,h:number,color:number,base?:number){
    const y=base??foundation(this.owner.terrain,x,z,yaw,w/2,d/2,1.1);
    this.at(x,y,z,yaw);
    this.owner.world.addBox('jilin-'+this.id,x,z,yaw,w/2,d/2,y+h+2);
    this.box(0,-5.55,0,w+.32,14,d+.32,0x80766f);
    this.box(0,h/2+.5,0,w,h-1,d,color);
    return y;
  }
  // Longitudinal ridge and repeated bays. Endpoints trace the centre of each mapped wing.
  wing(ax:number,az:number,bx:number,bz:number,d:number,levels:number,color:number,roof=slate,balconies=false){
    const length=Math.hypot(bx-ax,bz-az),yaw=Math.atan2(bx-ax,bz-az);
    const x=(ax+bx)/2,z=(az+bz)/2,h=levels*3.27+1.75;
    const y=this.block(x,z,yaw,d,length,h,color);
    this.roof(0,h,0,d,length,Math.min(4.8,d*.22),roof,color,1.13);
    const bays=Math.max(2,Math.round(length/4.3)),pitch=length/bays;
    for(const s of [-1,1]){
      this.box(s*d/2,2.5,0,.45,3.6,length,stone);
      for(let j=0;j<levels;j++){
        const floor=j*3.27+1.3;
        this.window(0,floor+1.55,s*(length/2+.13),d*.65,2.12,Math.round(d/4),s<0?Math.PI:0);
        this.box(0,floor+.26,s*(length/2+.24),d*.72,.16,.55,roof,0,0,true);
        for(let i=0;i<bays;i++){
          const p=-length/2+(i+.5)*pitch;
          this.window(s*(d/2+.25),floor+1.57,p,pitch*(j?.69:.86),j?2.05:2.6,1,s*Math.PI/2,(i*3+j*5)%7===0?0xcba782:0xffffff);
          if(j && balconies && i%4!==3){
            this.box(s*(d/2+.65),floor,p,1.58,.17,pitch-.13,trim,0,0,true);
            this.box(s*(d/2+1.3),floor+.56,p,.12,.96,pitch-.24,roof,0,0,true);
            this.box(s*(d/2+1.3),floor+1.08,p,.18,.08,pitch-.2,snow,0,0,true);
          }
        }
      }
      for(let i=0;i<=bays;i++){
        const p=-length/2+i*pitch;
        this.box(s*(d/2+.17),h/2,p,.62,h,.57,i%4===0?stone:trim);
      }
      this.box(s*d/2,4.55,0,1.7,.38,length+.5,roof);
      this.box(s*d/2,4.8,0,1.8,.12,length+.6,snow);
    }
    // Recessed gable glazing and dormers break up the stepped hotel roofline.
    if(levels>3){
      for(const s of [-1,1]){
        const rise=Math.min(4.8,d*.22);
        this.box(0,h+.02,s*(length/2+.28),d+.62,.44,.69,trim);
        for(let j=-2;j<=2;j++){
          const gh=rise*(.79-Math.abs(j)*.16);
          this.window(j*d*.13,h+gh/2+.18,s*(length/2+.13),d*.114,gh,1,s>0?0:Math.PI);
        }
        for(let i=-length/2+6;i<=length/2-3;i+=12){
          this.at(x+Math.cos(yaw)*s*d*.355+Math.sin(yaw)*i,y,z-Math.sin(yaw)*s*d*.355+Math.cos(yaw)*i,yaw+s*Math.PI/2);
          this.box(0,h+1,0,4,3.3,5,color);
          this.roof(0,h+2.65,0,4,5,1.45,roof,trim,.44);
          this.window(0,h+1.62,2.57,2.73,1.7,2);
          this.box(0,h+.66,2.6,3.26,.22,.7,roof,0,0,true);
        }
        this.at(x,y,z,yaw);
      }
      for(let i=0;i<length-9;i+=14){
        const p=i-length/2+6;
        this.box(0,h+2.4,p,2,6.1,1.7,stone);
        this.box(0,h+5.5,p,2.32,.38,2,roof);
        this.box(0,h+5.75,p,2.4,.16,2.05,snow);
      }
    }
    return y;
  }
  finish(){
    const o=this.owner;
    for(const [batch,mat] of [[this.solid,o.wall],[this.detail,o.wall],[this.glass,o.glazing]] as const){
      if(!batch.positions.length)continue;
      const m=batch.mesh(mat,batch===this.solid);
      m.name='吉林 · '+this.id;
      o.group.add(m);
      if(batch!==this.solid)o.near.push(m);
    }
  }
}

export class JilinLandmarks {
  readonly group=new THREE.Group();
  readonly near:THREE.Mesh[]=[];
  readonly wall=new THREE.MeshStandardMaterial({map:finishes(),vertexColors:true,roughness:.82});
  readonly glazing=windows();
  constructor(readonly terrain:TerrainField,readonly world:CollisionWorld,readonly beidahu:boolean){
    if(beidahu)this.northLake();
    else this.songhua();
  }

  private entrance(b:District,beidahu:boolean){
    const w=beidahu?20:15, top=10.3;
    b.box(0,5.55,-.8,w,9.5,1.55,cedar);
    b.roof(0,top,-7,w,14,w*.257,trim,honey);
    b.window(0,3.26,.08,w-.65,3.92,6);
    for(let j=-2;j<=2;j++){
      b.box(j*w*.166,3.05,.18,.15,3.8,.25,charcoal);
      for(const s of [-1,1])b.box(j*w*.166+s*.23,2.6,.34,.06,.78,.08,cream,0,0,true);
    }
    b.window(0,8.1,.08,w-.65,4.48,6);
    for(let i=-4;i<=4;i++){
      const h=(5-Math.abs(i))*w*.048;
      b.window(i*w/10,top+h/2,.095,w/10-.065,h,1);
    }
    for(const s of [-1,1]){
      b.box(s*w*.48,6,.18,.65,10.1,.56,honey);
      b.box(s*w*.155,10,.19,.43,7,.45,honey);
      b.box(s*w*.48,3,.2,.92,4.4,.88,stone);
      b.box(s*w*.25,top+w*.128,.46,w*.575,.45,1.1,cedar,-s*.475);
    }
    b.box(0,5.45,.32,w+.8,1.72,1.52,trim);
    b.sign(beidahu?'北大湖     BDH   HEY! BEIDAHU':'松花湖    SONGHUA LAKE',0,5.45,1.1,w+.5,1.59);
    if(beidahu){
      for(let i=0;i<6;i++)b.box(0,12.87,.33,1.98,1.98,.27,0xc95628,i*Math.PI/12);
      for(let i=0;i<12;i++)b.box(.85*Math.sin(i*Math.PI/6),12.87+.85*Math.cos(i*Math.PI/6),.48,.1,.14,.08,cream,i*Math.PI/6);
      b.box(0,13.19,.54,.12,.73,.12,trim);
      b.box(.28,12.87,.54,.62,.12,.12,trim);
    }
    const position=new THREE.Vector3(0,1.3,1.74).applyMatrix4(b.frame);
    this.world.addBox('jilin-'+b.id+'入口',position.x,position.z,beidahu?0:-.21,w/2+.5,2,position.y+12);
    b.box(0,-1.79,1.74,w+1,6,3.7,0x655c55);
    b.stairs(w,3.76,14);
    for(const s of [-1,1]){
      b.rail(s*(w*.5+3.5),1.22,1.9,6);
      for(let i=0;i<3;i++){
        const x=s*(w*.5+2.5+i*3.6);
        b.box(x,-.5,5,3.32,1.32,1.23,cedar);
        b.box(x,.22,5,3.4,.19,1.3,snow);
        b.box(x,.65,6.75,3,.12,.14,trim);
        for(let j=-4;j<=4;j++){
          b.box(x+j*.27,.37,6.6,.132,1.86,.11,[0xff5311,slate,0xc52035,0xfabc31][(j+4)%4],.14*Math.sin(i+j),-.18,true);
        }
      }
    }
  }

  private northLake(){
    // 1363031691. The two turns of the long right wing follow the parking court.
    const b=new District(this,'北大湖雪具大厅');
    b.wing(-338,-777,-341,-742,18,2,cedar);
    b.wing(-349,-748,-300,-721,20,2,cedar);
    b.wing(-261,-732,-225,-766,22,2,cedar);
    b.wing(-227,-762,-219,-810,21,2,cedar);
    b.wing(-219,-806,-227,-831,22,2,cedar);
    const y=b.block(-282,-735,0,53,42,10.2,cedar);
    b.at(-282,y,-714);
    b.box(0,2.45,0,53,4,.6,stone);
    for(const s of [-1,1]){
      b.window(16*s,3,.36,10,3.4,4);
      b.window(16*s,7.26,.13,10,3.12,4);
      b.box(16*s,4.85,.3,10,.25,.91,trim);
      b.box(13.56*s,1.04,1.35,6.82,.53,4.44,stone);
      b.box(13.56*s,-.95,1.35,6.82,3.93,4.44,stone);
      b.box(s*12,13,-8,2,7,1.8,stone);
      b.box(s*12,16.62,-8,2.27,.26,2.1,snow);
      b.box(s*21,6.1,.45,8.6,13,6,stone);
      b.box(s*21,12.45,.46,8.64,4.5,6.06,0x975732);
      b.roof(s*21,14.65,-4,8.7,15.2,2.9,trim,cedar);
      b.window(s*21,3,3.52,6.72,3.78,3);
      b.window(s*21,8.06,3.52,5.16,3.15,2);
      b.box(s*21,5.69,3.93,6.16,.45,2,trim);
      b.rail(s*21,5.87,4.87,6);
      for(let j=-2;j<=2;j++)b.box(s*21+1.48*j,12.54,3.53,.115,3.86,.1,trim,0,0,true);
    }
    b.at(-282,y,-735,Math.PI/2);
    b.roof(0,10.2,0,42,53,5.38,trim,cedar);
    b.at(-282,y,-712);
    this.entrance(b,true);
    b.finish();

    const club=new District(this,'Club Med');
    club.wing(-301,-933,-258,-926,23,6,cream,slate,true);
    club.wing(-261,-929,-242,-897,22,5,stone,slate,true);
    club.wing(-251,-902,-205,-898,22,6,cream,slate,true);
    club.wing(-211,-904,-189,-876,22,5,stone,slate,true);
    club.wing(-358,-995,-358,-959,26,6,cream,slate,true);
    club.wing(-360,-966,-339,-935,25,5,stone,slate,true);
    club.wing(-344,-939,-313,-939,23,6,cream,slate,true);
    club.block(-240,-890,0,15,15,9,cedar);
    club.roof(0,9,0,15,15,4.5);
    club.window(0,4.2,7.56,12,5,4);
    club.sign('Club Med   ·   北大湖',0,7.7,7.65,12,1.55);
    club.finish();

    const inn=new District(this,'假日酒店');
    inn.wing(-696,-803,-696,-752,18,9,cream,slate,true);
    inn.wing(-696,-759,-680,-737,19,8,honey,slate,true);
    inn.wing(-681,-744,-701,-696,18,7,cream,slate,true);
    inn.block(-671,-741,1.57,16,13,6.2,stone);
    inn.roof(0,6.2,0,16,13,3);
    inn.window(0,3,6.6,14,4,5);
    inn.sign('Holiday Inn   假日酒店',0,5.8,6.66,13,1.32,'#345535');
    inn.finish();

    const hotel=new District(this,'北美时光');
    hotel.wing(-749,-893,-673,-852,21,8,cream,slate,true);
    hotel.wing(-678,-858,-678,-806,20,9,0x985d43,slate,true);
    hotel.block(-701,-855,-.49,14,16,30,cedar);
    hotel.box(0,30.2,0,16,1,18,slate);
    hotel.box(0,30.79,0,16,.21,18,snow);
    for(let i=0;i<8;i++)hotel.window(0,3+i*3.39,8.1,10,2.68,4);
    hotel.sign('北美时光   BEIDAHU',0,28.35,8.3,13,1.45);
    hotel.finish();

    // 391540121. Keep the service wing short of the G return loop and the D13 corridor.
    const cafe=new District(this,'G 索站侧咖啡区');
    cafe.block(-1076,1325,2.867,16,11,5.3,cedar);
    cafe.roof(0,5.3,0,16,11,2.06,slate);
    for(const s of [-1,1]){
      cafe.window(0,2.94,s*5.6,14,3.1,6,s<0?Math.PI:0);
      cafe.window(s*8.1,2.94,0,8,3.1,3,s*Math.PI/2);
    }
    cafe.sign('G    ·    COFFEE',0,4.92,5.64,10,1.01);
    cafe.rail(0,1.05,6.8,15);
    cafe.box(0,-2,5.9,16,6,2.4,stone);
    cafe.finish();
  }

  private songhua(){
    const b=new District(this,'松花湖雪具大厅');
    b.wing(452,-1226,452,-1164,26,3,brick,fir);
    b.wing(450,-1175,476,-1168,17,2,stone,fir);
    const y=b.block(457,-1168,-.21,30,27,10.4,0x815545);
    b.roof(0,10.4,0,30,27,5.1,fir,cedar);
    b.at(454.1,y,-1154,-.21);
    for(const s of [-1,1]){
      b.box(11.5*s,5.4,0,6,10.8,6,stone);
      b.roof(11.5*s,10.8,0,6.4,6.2,2.4,fir,brick);
      b.window(11.5*s,5.4,3.12,4,7.7,2);
      b.box(11.5*s,5.4,3.12,4.2,.48,.4,trim);
    }
    b.at(453.68,y,-1151.8,-.21);
    this.entrance(b,false);
    b.finish();

    const prince=new District(this,'西武王子大饭店');
    prince.wing(514,-1152,543,-1181,19,6,brick,fir,true);
    prince.wing(541,-1176,530,-1235,19,5,brick,fir,true);
    prince.wing(589,-1194,657,-1196,19,6,brick,fir,true);
    prince.wing(652,-1201,652,-1142,21,5,0xab6951,fir,true);
    prince.wing(617,-1237,618,-1200,19,5,stone,fir,true);
    prince.wing(641,-1225,641,-1197,19,5,brick,fir,true);
    prince.wing(651,-1216,651,-1198,20,5,brick,fir,true);
    prince.wing(601,-1186,639,-1148,23,5,stone,fir,true);
    prince.wing(540,-1197,599,-1197,29,4,0x854a34,fir,true);
    for(const [x,z,yaw] of [[571,-1182,0],[565,-1215,Math.PI]]){
      const floor=prince.block(x,z,yaw,27,20,12,stone);
      prince.roof(0,12,0,27,20,6.8,fir,cedar,1.64);
      prince.window(0,7.33,10.15,23,8.91,9);
      for(let j=-4;j<=4;j++){
        const h=5.85-Math.abs(j)*1.21;
        prince.window(j*2.38,12+h/2,10.18,2.15,h,1);
      }
      prince.box(0,12,10.3,26,.55,1.25,trim);
      for(const s of [-1,1])prince.box(s*6.5,15.45,10.44,15,.53,1.55,trim,-s*.46);
      for(let i=-3;i<=3;i++)prince.box(i*3.71,6.43,10.3,.5,11.6,.82,trim);
      prince.at(x+Math.sin(yaw)*14,floor,z+Math.cos(yaw)*14,yaw);
      prince.box(0,5,0,18,.73,10,cedar);
      prince.roof(0,5.36,0,18,10,3.66,fir);
      for(const s of [-1,1]){
        prince.box(s*7.5,2,4,1.32,6,1.4,stone);
        prince.box(s*6.6,4,4,.47,3,.63,trim,-s*.88);
      }
      prince.sign('西武王子大饭店   PRINCE HOTEL',0,5.45,5.14,15,1.36);
    }
    prince.finish();

    const one=new District(this,'吉林 ONE');
    // The uphill restaurant and its lower dining room share a stone terrace.
    const floor=foundation(this.terrain,402,1286,Math.PI,19,16,.7);
    one.block(402,1286,Math.PI,41,37,1.9,stone,floor);
    one.box(0,1.96,0,42,.23,38,snow);
    one.box(0,-7,0,41.7,17.68,37.6,0x80766f);
    this.world.addBox('jilin-吉林 ONE',402,1286,Math.PI,20.85,18.8,floor+15);
    for(const s of [-1,1]){
      for(let i=-18;i<=18;i+=6){
        one.box(i,-5.8,s*18.9,.85,15.3,.65,stone);
        if(i<18)one.window(i+3,-1.21,s*18.88,4.9,3.33,2,s>0?0:Math.PI);
      }
      for(let i=-15;i<=15;i+=5)one.box(s*20.93,-5.8,i,.78,15.3,.96,stone);
      one.box(0,.82,s*18.9,42,.52,.58,cedar);
    }
    one.rail(0,2.1,18.8,41);
    for(const s of [-1,1]){
      one.box(s*20.6,3.1,0,.18,.16,37,trim);
      for(let j=-18;j<=18;j+=2)one.box(s*20.6,2.53,j,.12,1,.12,trim,0,0,true);
    }
    for(const [u,v,w,d,h,c] of [[0,-4,18,26,10,cedar],[-12,-4,10,20,7.6,stone],[12,-6,10,19,6,trim],[4,9,14,10,5.35,cedar]]){
      one.at(402-u,floor+2,1286-v,Math.PI);
      one.box(0,h/2,0,w,h,d,c);
      one.roof(0,h,0,w,d,w*.274,slate,c);
      for(const s of [-1,1]){
        one.window(0,h*.52,s*(d/2+.06),w*.82,h*.69,Math.ceil(w/3),s<0?Math.PI:0);
        one.window(s*(w/2+.07),h*.52,0,d*.87,h*.67,Math.ceil(d/3),s*Math.PI/2);
      }
      one.box(0,h-.08,d/2+.16,w,.26,.32,honey);
      one.box(0,h+w*.137,d/2+.12,.32,w*.274,.35,trim);
      for(const s of [-1,1]){
        one.box(s*w*.43,h/2,d/2+.17,.45,h,.48,honey);
        one.box(s*w*.20,h+w*.065,d/2+.14,.32,w*.16,.37,honey);
      }
      if(h>6)one.box(0,h*.57,0,w+.55,.42,d+.55,trim);
      if(u===4)one.sign('吉林   ONE',0,4.82,5.15,10,1.1);
    }
    one.at(402,floor,1286,Math.PI);
    for(let i=0;i<4;i++){
      const x=-15+i*3.5;
      one.box(x,2.8,13,2.32,.16,1.15,cedar,0,0,true);
      for(const s of [-1,1]){
        one.box(x+s*.81,2.4,13,.12,.83,.82,charcoal,0,0,true);
        one.box(x,2.48,13+s,2.16,.65,.42,honey,0,0,true);
      }
    }
    one.finish();

    const lookout=new District(this,'森之舞台');
    // 1561697273, open viewing aperture along the long edge. Taper in plan.
    const a=[718,1295], c=[724,1319], tip=[710,1310];
    const base= Math.max(...[a,c,tip].map(([x,z])=>this.terrain.getBaseHeight(x,z)))+.4;
    const half=Math.hypot(a[0]-c[0],a[1]-c[1])/2;
    const yaw=-Math.atan2(c[1]-a[1],c[0]-a[0]);
    this.world.addBox('jilin-lookout',718,1308,yaw,11,3.5,base+5);
    this.world.addBox('jilin-lookout',713,1309,yaw,5,3.5,base+5);
    for(const [p,q] of [[a,tip],[tip,c]]){
      const theta=-Math.atan2(q[1]-p[1],q[0]-p[0]);
      lookout.at((p[0]+q[0])/2,base,(p[1]+q[1])/2,theta);
      const length=Math.hypot(q[0]-p[0],q[1]-p[1]);
      lookout.box(0,2.46,0,length,5.15,.39,slate);
      lookout.box(0,2.3,-.24,length,4.5,.16,honey);
      for(let i=0;i<length;i+=.41)lookout.box(i-length/2,2.3,.21,.07,4.6,.1,charcoal,0,0,true);
    }
    lookout.at(721,base,1307,yaw);
    for(const [y,col] of [[.26,honey],[4.55,cedar],[5.18,snow]]){
      // Reuse the triangular face horizontally. The ceiling faces down towards the deck.
      lookout.solid.put(gable,lookout.place(0,y,0,half*2,11.41,1,0,0,Math.PI/2),col);
      lookout.solid.put(gable,lookout.place(0,y,0,half*2,11.41,1,Math.PI,0,-Math.PI/2),col);
    }
    lookout.box(0,4.83,0,half*2,.59,.35,trim);
    lookout.box(0,5.11,0,half*2,.14,.46,snow);
    lookout.box(0,.01,0,half*2,.5,.38,cedar);
    for(const s of [-1,1])lookout.box(s*5,-5,2,.33,10,.33,charcoal);
    lookout.rail(0,.25,0,half*2);
    lookout.finish();
  }

  terminal(name:string,base:boolean,x:number,y:number,z:number,yaw:number,scale:number){
    if(!(this.beidahu?['G索','大G','E索','K索']:['A索','C索','B索']).includes(name))return;
    const b=new District(this,name+(base?'下站':'上站'));
    b.at(x,y,z,yaw,scale);
    // The return machinery, boarding strip, animated carriers and lane clearance stay intact.
    const sh=!this.beidahu, steep=sh && base;
    b.roof(0,10.62,0,13.8,21.4,steep?3.88:2,sh?fir:slate,sh?cedar:trim,1);
    for(const s of [-1,1]){
      b.box(s*6.65,9.33,0,.37,2.68,21.25,sh?cedar:charcoal);
      b.window(s*6.87,9.22,0,20,1.9,9,s*Math.PI/2);
      b.box(s*6.94,7.97,0,.28,.37,21.6,sh?brick:0xc15325);
      for(const p of [-1,1]){
        b.box(s*6.23,4.81,p*10.3,.76,11.42,.72,sh?cedar:charcoal);
        b.box(s*6.23,1.38,p*10.3,1.05,3.78,1,stone);
        b.box(s*5.3,8.4,p*10.65,.37,3.35,.47,cedar,-s*.68);
      }
    }
    b.box(0,9.73,0,13.34,2.03,21.55,trim);
    b.sign(name+(base?'   下站   BASE':'   上站   SUMMIT'),0,9.86,10.82,11.45,1.66,sh?'#683927':'#183442');
    if(sh && base && name==='A索'){
      b.box(0,12,10.8,1.73,1.73,.18,cream,Math.PI/4);
      b.box(0,12.31,10.93,.11,.62,.07,trim);
      b.box(.22,12,10.93,.45,.12,.07,trim);
    }
    b.finish();
  }

  prepareView(eye:THREE.Vector3){
    for(const mesh of this.near){
      if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
      const bounds=mesh.geometry.boundingSphere!;
      const centre=mesh.geometry===pane?mesh.position:bounds.center;
      mesh.visible=eye.distanceToSquared(centre)<(600+bounds.radius)**2;
    }
  }
}
