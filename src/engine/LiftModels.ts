import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { liftProxy, type Part } from './SceneDetail';
import { LiftRiders } from './LiftRiders';
import { getOutfitPreset } from './WardrobeSystem';
import type { OutfitId, RideStyle, StanceMode } from '../types';
import { amber, dark, dress, LiftKit, rubber, steel, zinc } from './LiftKit';

export function detailTower():Part {
  const k=new LiftKit(true);
  for(const s of [-1,1]){
    // Bearing caps, equaliser linkages and inspection platform under the sheave train.
    const x=s*3.25;
    for(const d of [-1,1]){
      for(const z of [.341,1.019,1.715]){
        k.rod(zinc,x+s*.09,13.98,z*d,x+s*.17,13.98,z*d,.094);
      }
      k.rod(steel,x-s*.19,13.94,d*1.72,x-s*.19,13.61,d*.65,.083);
      k.rod(zinc,s*.46,12.12,0,s*2.31,13.49,d*1.54,.078);
      k.rod(steel,s*2.15,13.45,d*1.94,s*2.15,14.91,d*1.94,.035);
    }
    k.rod(amber,s*2.15,14.91,-1.94,s*2.15,14.91,1.94,.036);
    k.box(steel,s*2.13,13.51,0,.5,.086,4.04);
    for(let i=-4;i<=4;i++)k.box(zinc,s*2.13,13.56,i*.46,.49,.04,.08);
  }
  const m=k.mesh('Sheave steel',.39,.53);
  return {geo:m.geometry,mat:m.material};
}

// The same seat height at a chair-only platform and a taller mixed terminal.
// Extend the bail only. Scaling the complete model would stretch the passengers.
export function chairParts(source:Part[],drop:number,hasBubble:boolean) {
  const k=new LiftKit(true);
  const parts:Part[]=[];
  const lower=(g:THREE.BufferGeometry)=>{
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      p.setY(i,y-drop*THREE.MathUtils.smoothstep(-y,.2,2.18));
    }
    g.computeBoundingSphere();
    return g;
  };
  for(const {geo,mat} of source){
    const paint=mat as THREE.MeshStandardMaterial;
    if(paint.name==='OrangeBubble'){
      if(hasBubble)parts.push({geo:lower(geo.clone()),mat:carrierWindow(true)});
    }else k.append(geo,paint.color.getHex());
  }
  const solid=k.mesh('Carrier steel',.47,.23);
  parts.push({geo:lower(solid.geometry),mat:solid.material});
  const proxy=liftProxy('chair');
  lower(proxy.geo);
  return {parts,proxy};
}

export function carrierWindow(bubble:boolean) {
  return new THREE.MeshStandardMaterial({name:'LiftWindowGlass',color:bubble?0xe18e31:0x35586c,
    roughness:.17,metalness:.32,transparent:true,opacity:bubble ? .54:.76,depthWrite:false});
}

// A single baked alpha texture per resort, no transmission or extra scene pass.
function weathering(mobile:boolean) {
  const c=document.createElement('canvas'), size=mobile?256:768;
  c.width=c.height=size;
  const ctx=c.getContext('2d')!;
  ctx.scale(size,size);
  ctx.fillStyle='#0a0a0a';
  ctx.fillRect(0,0,1,1);
  let seed=48;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  for(let j=0;j<4;j++){
    ctx.translate(1,0); ctx.rotate(Math.PI/2);
    const g=ctx.createLinearGradient(0,0,0,.09);
    g.addColorStop(0,'#ececec7b');g.addColorStop(.32,'#f1f1f12a');g.addColorStop(1,'#ffffff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,1,.09);
    ctx.fillStyle='#ffffff40';
    for(let i=0;i<(mobile?460:2150);i++){
      const x=rand(),y=rand()**3*(.036+.025*Math.sin(29*x)+.054*x**9);
      ctx.fillRect(x,y,.001+rand()*.004,.001+rand()*.009);
    }
  }
  ctx.strokeStyle='#ffffff32';
  ctx.lineWidth=mobile ? .002:.00085;
  for(let i=0;i<85;i++){
    const x=rand(),y=rand(),d=.004+.087*rand()**3;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+d*.32,y+d*.33,x+d,y+d*.52);ctx.stroke();
  }
  const texture=new THREE.CanvasTexture(c);
  texture.anisotropy=mobile?1:4;
  return texture;
}

// A pane bounded by two parametric axes. Adjacent panes share the gasket centreline.
function pane(g:THREE.Group,mat:THREE.Material,n:number,m:number,
    sample:(u:number,v:number)=>THREE.Vector3) {
  const geo=new THREE.PlaneGeometry(1,1,n,m),{position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++){
    const v=sample(uv.getX(i),uv.getY(i));
    p.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,mat);
  mesh.userData.noAO=true;
  mesh.renderOrder=4;
  g.add(mesh);
}

function cabinWindows(k:LiftKit,mat:THREE.Material) {
  const windows=new THREE.Group();
  const n=k.mobile?10:22;
  for(let side=0;side<4;side++){
    const yaw=side*Math.PI/2;
    const point=(u:number,v:number)=>{
      const t=(u-.5)*Math.PI/2;
      const bulge=1+.027*Math.sin(v*3.4)-.078*v**5;
      const coord=(a:number)=>Math.sign(a)*Math.abs(a)**.39*bulge;
      return new THREE.Vector3(1.36*coord(Math.sin(t+yaw)), -4.41+v*1.48, -1.59*coord(Math.cos(t+yaw)));
    };
    pane(windows,mat,n,6,point);
    for(const t of side%2?[0,.47,.5,.53]:[0,.24,.76]){
      // The end glass bows sharply near its corners. Put broad mullions well outside the sightline.
      for(let i=0;i<5;i++){
        const a=point(t,i/5),b=point(t,(i+1)/5);
        k.rod(t===0?steel:rubber,a.x,a.y,a.z,b.x,b.y,b.z,t===0 ? .059:.031);
      }
    }
    for(const v of [0,1]){
      for(let i=0;i<n;i++){
        const a=point(i/n,v),b=point((i+1)/n,v);
        k.rod(rubber,a.x,a.y,a.z,b.x,b.y,b.z,.052);
        if(v===0)k.rod(zinc,a.x*.968,a.y+.054,a.z*.968,b.x*.968,b.y+.054,b.z*.968,.021);
      }
    }
  }
  const panes=windows.children as THREE.Mesh[];
  const glass=new THREE.Mesh(mergeGeometries(panes.map(p=>p.geometry)),mat);
  glass.userData.noAO=true;
  glass.renderOrder=4;
  return glass;
}

function saloon(k:LiftKit) {
  // Floor, headliner and eight opposing bucket cushions inside the existing Omega shell.
  k.box(0x737c81,0,-5.485,0,2.37,.06,2.82);
  for(const s of [-1,1]){
    k.box(zinc,s*1.107,-5.44,0,.139,.032,1.53);
    k.box(amber,s*1.052,-5.421,0,.032,.006,1.51);
    k.box(steel,0,-5.354,s*.83,2.22,.207,.104);
    k.rod(zinc,-1.09,-5.131,s*.829,1.09,-5.131,s*.829,.022);
  }
  k.box(0xb7c1c4,0,-2.94,0,2.38,.083,2.77);
  for(let i=-7;i<=7;i++)k.box(0x3b4245,i*.143,-5.451,0,.031,.014,1.54);
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      k.box(0x273440,s*1.163,-4.935,side*1.274,.46,1.018,.086,0,s*side*.74);
      k.box(steel,s*1.119,-3.013,side*1.272,.425,.153,.229,0,s*side*.74);
    }
    k.box(0x364554,0,-4.94,s*1.421,2.28,.96,.14);
    k.box(steel,0,-5.209,s*1.088,2.25,.302,.53);
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.556;
      k.box(0x344350,x,-4.988,s*1.073,.542,.15,.545);
      k.rod(dark,x-.27,-4.997,s*.815,x+.27,-4.997,s*.815,.071);
      k.box(0x45566a,x,-4.702,s*1.312,.54,.42,.155,s*.08);
      k.rod(0x983726,x-.266,-4.511,s*1.317,x+.266,-4.511,s*1.317,.046);
    }
    // A second basket sits outside the forward door jamb. The aft pair belongs to the GLB.
    k.box(steel,s*1.42,-5.194,-.932,.246,.358,.39);
    k.box(rubber,s*1.426,-5.022,-.932,.232,.044,.351);
    for(const j of [-1,1]){
      const u=s*1.45,t=-.92+j*.087;
      k.box(j===1?'gearBase':'gearSecondary',u,-4.151,t,.033,1.763,.117,.024);
      k.box('gearAccent',u,-3.479,t,.041,.086,.128);
      k.box(rubber,u,-4.363,t,.119,.212,.139);
      k.oval('gearAccent',u,-3.267,t,.027,.056,.058);
    }
    k.box(steel,s*1.225,-4.909,0,.077,1.014,2.27);
    for(const j of [-1,1]){
      k.box(0x273642,s*1.176,-4.948,j*.379,.069,.708,.692);
      k.box(0xb64529,s*1.134,-4.689,j*.379,.027,.054,.653);
      k.rod(zinc,s*1.146,-4.148,j*.717,s*1.146,-4.148,j*.045,.025);
      k.rod(steel,s*1.147,-4.148,j*.09,s*1.34,-4.148,j*.09,.022);
      k.rod(steel,s*1.142,-4.149,j*.718,s*1.351,-4.149,j*.718,.025);
      k.rod(dark,s*1.35,-4.39,j*.722,s*1.236,-2.956,j*.661,.047);
    }
    k.rod(amber,s*1.129,-4.148,-.045,s*1.129,-4.148,.045,.035);
    k.box(dark,0,-3.049,s*1.35,1.47,.163,.09);
    for(let j=-1;j<=1;j++)k.box(steel,0,-3.049+j*.035,s*1.3,1.36,.012,.024);
    k.box(0xe4e8df,s*.748,-2.992,0,.091,.031,1.956);
    k.rod(steel,s*1.015,-3.098,-.93,s*1.015,-3.098,.93,.024);
    for(const j of [-1,1]){
      k.rod(steel,s*1.015,-3.098,j*.93,s*1.015,-2.931,j*.93,.026);
      k.rod(dark,s*1.015,-3.098,j*.603,s*1.015,-3.266,j*.657,.022);
      k.rod(dark,s*1.015,-3.098,j*.603,s*1.015,-3.266,j*.549,.022);
      k.rod(amber,s*1.015,-3.266,j*.535,s*1.015,-3.266,j*.674,.022);
    }
  }

}

function frame(k:LiftKit,seats:number) {
  k.rod(steel,-1.644,-2.241,.299,1.644,-2.241,.299,.073);
  k.box(dark,0,-3.79,0,3.232,.12,.56);
  k.rod(zinc,-1.656,-3.706,.412,1.656,-3.706,.412,.039);
  k.rod(steel,-1.656,-3.122,.432,1.656,-3.122,.432,.042);
  k.rod(steel,-1.635,-3.309,-.702,1.635,-3.309,-.702,.034);
  k.rod(rubber,-1.565,-3.309,-.702,1.565,-3.309,-.702,.048);
  const bay=3.24/seats;
  for(let i=0;i<seats;i++){
    const x=(i+.5)*bay-1.62;
    k.box(0x243448,x,-3.708,0,bay-.008,.107,.55);
    k.box(0x233246,x,-3.36,.319,bay-.02,.69,.122,.08);
    k.box(steel,x,-3.417,.393,.055,.596,.037);
    k.box(amber,x,-3.587,.414,.25,.061,.022);
    k.rod(amber,x-bay*.42,-3.309,-.702,x-bay*.31,-3.309,-.702,.05);
    if(i%2===0) {
      k.rod(steel,x-bay*.46,-3.309,-.702,x-bay*.46,-4.264,-.61,.025);
      k.rod(dark,x-bay*.46,-4.264,-.61,x+bay*1.39,-4.264,-.61,.029);
    }
  }
  for(const s of [-1,1]){
    const x=s*1.635;
    k.rod(steel,x,-2.241,.299,x,-3.821,.19,.057);
    k.rod(zinc,x,-3.286,.224,x,-3.309,-.702,.038);
    k.rod(steel,x,-3.309,-.702,x,-3.762,-.205,.036);
    k.rod(amber,x-.047,-3.286,.224,x+.047,-3.286,.224,.087);
    k.rod(zinc,s*.617,-2.24,.299,0,-1.756,.276,.046);
  }
}

function shield(k:LiftKit,mat:THREE.Material) {
  const g=new THREE.Group();
  pane(g,mat,10,14,(u,v)=>{
    const t=-.37+2.78*v, w=u*2-1;
    return new THREE.Vector3(w*1.648,-3.134+.873*Math.sin(t),-.105+.774*Math.cos(t)+.066*w*w);
  });
  k.rod(0xea802b,-1.644,-2.55,-.625,1.644,-2.55,-.625,.031);
  for(const s of [-1,1]){
    k.rod(steel,s*1.636,-2.55,-.625,s*1.636,-3.286,.224,.031);
    k.rod(steel,s*1.636,-3.286,.224,s*1.636,-3.442,.68,.031);
  }
  g.add(k.mesh('Hood trim'));
  return g;
}

/** One shared player carrier per resort. The camera and the mesh use the same grip transform.
 * Everything (including both sports) enters the initial lighting and precompile traversals. */
export class LiftModels {
  readonly root=new THREE.Group();
  private cabin=new THREE.Group();
  private chair=new THREE.Group();
  private own=new THREE.Group();
  private frames:THREE.Mesh[]=[];
  private hanger!:THREE.Mesh;
  private bubble!:THREE.Group;
  private trim!:THREE.Mesh;
  private riders?:LiftRiders;
  private outfit?:OutfitId;
  private frost?:THREE.Texture;

  warm(renderer:THREE.WebGLRenderer,outfit:OutfitId){
    if(this.frost)renderer.initTexture(this.frost);
    // compileAsync covers hidden shaders, but uploads geometry on first draw.
    // Stage the fixed buffers with a one-pixel, unlit pass before the clock starts.
    this.show(true,8,false,true,'ski','regular',outfit);
    this.root.visible=false;
    const previous=renderer.getRenderTarget();
    const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
    const stage=new THREE.Scene(),camera=new THREE.OrthographicCamera(-6,6,6,-6,.1,25);
    const upload=new THREE.MeshBasicMaterial({colorWrite:false,depthTest:false,depthWrite:false});
    camera.position.z=10;
    this.root.traverse(node=>{
      if(node instanceof THREE.Mesh)stage.add(new THREE.Mesh(node.geometry,upload));
    });
    try{
      renderer.setRenderTarget(target);
      renderer.render(stage,camera);
    }finally{
      renderer.setRenderTarget(previous);
      target.dispose();
      upload.dispose();
    }
  }

  build(parts:Part[],mobile:boolean) {
    this.root.visible=false;
    this.root.add(this.cabin,this.chair,this.own);
    for(const part of parts) {
      if((part.mat as THREE.Material).name==='LiftWindowGlass')continue;
      // TransitEnamel is a closed display model. Its lower shell is capped
      // across the entire cabin at the window sill. Open only this copy.
      const g=part.geo.clone(),p=g.attributes.position,index=g.index!;
      const keep:number[]=[];
      const sill=(i:number)=>Math.abs(p.getY(i)+4.392)<.001;
      for(let i=0;i<index.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
        if(!sill(a)||!sill(b)||!sill(c))keep.push(a,b,c);
      }
      const shell=new THREE.Mesh(g.setIndex(keep),part.mat);
      shell.castShadow=shell.receiveShadow=true;
      this.cabin.add(shell);
    }
    const window=new THREE.MeshStandardMaterial({name:'LiftWindowGlass',color:0xb9d5df,
      roughness:.18,metalness:.22,transparent:true,depthWrite:false,side:THREE.DoubleSide,
      forceSinglePass:true,alphaMap:weathering(mobile)});
    this.frost=window.alphaMap!;
    const interior=new LiftKit(mobile);
    saloon(interior);
    const panes=cabinWindows(interior,window);
    this.trim=interior.mesh('Cabin trim');
    this.cabin.add(this.trim,panes);
    const hanger=new LiftKit(mobile);
    hanger.box(dark,0,0,0,.29,.237,.876);
    hanger.rod(zinc,0,0,.19,0,-2.242,.299,.089);
    this.hanger=hanger.mesh('Hanger steel',.34,.49);
    this.root.add(this.hanger);
    for(const seats of [4,6,8]){
      const supports=new LiftKit(mobile);
      frame(supports,seats);
      const bench=supports.mesh('Chair steel');
      bench.scale.x=Math.min(1.25,seats/6);
      this.frames.push(bench);
      this.chair.add(bench);
    }
    const hood=window.clone();
    hood.color.set(0xfca450);
    hood.opacity=.78;
    this.bubble=shield(new LiftKit(mobile),hood);
    this.chair.add(this.bubble);
  }

  populate(rider:THREE.Object3D,mobile:boolean,fabric?:THREE.Texture){
    this.riders=new LiftRiders(rider,mobile,this.cabin,this.chair,this.own,fabric);
  }

  show(cabin:boolean,seats:number,bubble:boolean,inside:boolean,style:RideStyle,stance:StanceMode,outfit:OutfitId,drop=0) {
    if(this.outfit!==outfit){
      const p=getOutfitPreset(outfit);
      dress(this.trim,p);
      this.outfit=outfit;
    }
    this.root.visible=true;
    this.cabin.visible=cabin;
    this.chair.visible=this.hanger.visible=!cabin;
    this.chair.position.y=-drop;
    this.hanger.scale.y=1+drop/2.242;
    this.riders?.show(cabin,inside,style,stance,outfit);
    this.bubble.visible=bubble;
    const bench=seats<=4?0:seats<=6?1:2;
    for(let i=0;i<this.frames.length;i++)this.frames[i].visible=i===bench;
    this.bubble.scale.x=this.frames[bench].scale.x;
    this.own.position.set(cabin ? .278:.27,cabin?-4.913:-3.65-drop,cabin?1.075:.048);
  }
}
