import * as THREE from 'three';
import { finish } from './Architecture';
import { LoadingMat } from './LoadingMat';
import type { TerrainField } from './TerrainField';

/** World-baked windrows are fitted against the actual ground heights. All
 * stations share one indexed draw with the weather caps and service ducts. */
export function stationSetting(terrain:TerrainField, transforms:THREE.Matrix4[],styles:number[],cylinderRails=false) {
  const xyz:number[]=[], colors:number[]=[], faces:number[]=[];
  const mantle:number[]=[], snowFaces:number[]=[];
  const tread=new LoadingMat();
  const joins:{first:number;last:number}[]=[];
  const unit=new THREE.BoxGeometry(), point=new THREE.Vector3(), col=new THREE.Color();
  const emit=(v:THREE.Vector3,c:THREE.Color)=>{
    xyz.push(v.x,v.y,v.z);
    colors.push(c.r,c.g,c.b);
  };
  for(const [i,m] of transforms.entries()) {
    const offset=m.elements[12]*.817+m.elements[14]*.32;
    const scale=Math.hypot(m.elements[0],m.elements[2]);
    const floor=m.elements[13];
    const start=mantle.length, first=snowFaces.length;
    // Where two lines meet on a slope, taper the higher apron away from
    // the lower platform. Apply this to the common render/contact vertices.
    const neighbours=transforms.filter(t=>t.elements[13]<floor&&
      Math.hypot(t.elements[12]-m.elements[12],t.elements[14]-m.elements[14])<43)
      .map(t=>t.clone().invert().elements);
    const clearance=(x:number,z:number)=>{
      let distance=Infinity;
      for(const e of neighbours){
        const dx=Math.abs(x*e[0]+z*e[8]+e[12])-6.73;
        const dz=Math.abs(x*e[2]+z*e[10]+e[14])-10.4;
        distance=Math.min(distance,Math.max(dx,dz));
      }
      return THREE.MathUtils.smootherstep(distance,1.55,4.4);
    };
    terrain.aprons.add(m,terrain,mantle,snowFaces,neighbours.length?clearance:undefined);
    tread.add(m,mantle,snowFaces,start,first,i%2===1);
    joins.push({first:start/3,last:mantle.length/3});
    // Walk a closed rectangular contour. Roll the crest inwards so that
    // solid snow remains inside the rider's collision skin.
    const edge=mantle.length/3;
    let depth=0;
    const slices=200;
    const profile=[[-.27,.83],[.01,.98],[.105,1],[.19,.88],[.32,.48],[.46,.15],[.63,.04],[.94,0]];
    for(let k=0;k<slices;k++) {
      const x=k<40?-1+k/20:k<100?1:k<140?1-(k-100)/20:-1;
      const z=k<40?-1:k<100?-1+(k-40)/30:k<140?1:1-(k-140)/30;
      const t=k*Math.PI*2/slices;
      const drift=.5+.24*Math.sin(t*5+offset)+.17*Math.sin(t*12+offset*7)+.09*Math.sin(t*29);
      point.set(x*6.72,0,z*10.24).applyMatrix4(m);
      const gap=floor+.29*scale-terrain.getBaseHeight(point.x,point.z);
      depth=Math.max(depth,gap/scale);
      const lee=.52+.48*Math.cos(3*t+offset);
      const pile=.26+.74*drift+.26*lee+.09*Math.cos(61*t);
      // Keep the downhill public threshold clear for the packed approach.
      const open=z===-1?THREE.MathUtils.smoothstep(Math.abs(x),.68,.96):1;
      const crest=open*Math.max(.025,Math.min(pile,gap*.94+.055))*
        Math.max(gap>.48?.97:.34,Math.abs(x));
      const width=.79+drift*.33+lee*.22;
      for(const [r,h] of profile) {
        const jitter=.029*Math.cos(t*37+r*12)+.016*Math.sin(t*55+r*29);
        point.set(x*(6.72+r*width+jitter),0,z*(10.25+r*width+jitter)).applyMatrix4(m);
        const ground=terrain.getBaseHeight(point.x,point.z);
        point.y=ground+h*(crest+jitter)-(h===0?.085:.003);
        mantle.push(point.x,point.y,point.z);
      }
      const a=edge+k*profile.length,b=edge+((k+1)%slices)*profile.length;
      for(let j=0;j<profile.length-1;j++) snowFaces.push(a+j,b+j,a+j+1,a+j+1,b+j,b+j+1);
    }
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number)=>{
      const start=xyz.length/3;
      if(tint===-1)col.setRGB(-1,0,0);else col.setHex(tint);
      for(let j=0;j<unit.attributes.position.count;j++) {
        point.fromBufferAttribute(unit.attributes.position,j);
        point.set(x+point.x*w,y+point.y*h,z+point.z*d).applyMatrix4(m);
        emit(point,col);
      }
      for(const idx of unit.index!.array) faces.push(start+idx);
    };
    // Extend the 12.71 m GLB plinth through the downhill apron only on
    // steep sites. The overlap is hidden inside the existing stone base.
    if(depth>12.35)box(0,-(depth+11.8)/2,0,13.37,depth-11,20.37,0x666966);
    const style=styles[i];
    const steel=0x505f65, snow=0xe4edf6, trim=0x23303b;
    const side=style%2 ? 1 : -1;
    // The machine-room walls are visible on approach from both sides.
    // Ventilate the drive end through a bank of metal louvers and leave
    // the operator's side glazed. Fit each insert between existing posts.
    const enamel=[0x8f2d1a,0x23536d,0x9f5a29,0x245966][style];
    const bank=[1,3,2,2][style],hand=(style===3||style===0)?1:-1;
    for(const sign of [-1,1]){
      const x=hand*1.49*(4-.5*bank);
      const length=bank*1.49-.12;
      box(x,7.95,sign*10.39,length,2.05,.074,trim);
      const count=[6,9,8,11][style];
      for(let j=0;j<count;j++){
        const y=7.057+1.76*j/(count-1);
        box(x,y,sign*10.449,length-.07,.99/count,.091,[0xc3b39d,0x748390,0xb49777,0x3a5559][style]);
      }
      box(x,6.958,sign*10.461,length+.13,.128,.232,steel);
      box(x,7.04,sign*10.477,length+.09,.049,.164,snow);
      // The horizontal band ends short of the side posts. Keep the
      // inspection panel readable on both the rope and platform sides.
      box(0,6.36,sign*10.371,12.91,.52,.035,enamel);
      box(hand*6.031,7.712,sign*10.45,.69,2.484,.19,enamel);
      box(-hand*6.031,7.712,sign*10.45,.69,2.484,.19,enamel);
      if(style===3||style===0){
        const w=(8-bank)*1.49;
        box(-hand*bank*.745,7.61,sign*10.405,w,.093,.14,steel);
        box(-hand*bank*.745,7.68,sign*10.432,w,.054,.124,snow);
      }
    }
    if(style!==0){
      for(const k of [-1,1]){
        box(k*6.439,6.34,0,.046,.51,20.77,enamel);
        box(k*6.504,8.89,0,.16,.38,20.64,enamel);
      }
    }
    // Windblown scraps cross the loading mat. The rubber at y=.38 is
    // inside the solid station, away from the playable approach.
    const firstRow=mantle.length/3;
    const n=64, rows=6;
    for(let k=0;k<=rows;k++)for(let j=0;j<=n;j++){
      const x=13.4*(j/n-.5), t=k/rows;
      const ridge=.53+.27*Math.cos(x*2.21+offset)+.093*Math.sin(x*9.28+offset*1.4)
        +.093*Math.cos(x*13.5)+.05*Math.sin(x*5.1);
      const quiet=THREE.MathUtils.smoothstep(Math.abs(Math.abs(x)-3.28),.44,2.37);
      const depth=.12+(.35+1.48*quiet)*ridge+.89*Math.pow(Math.abs(x)/6.7,9);
      const height=.316+(1-t)*(.092+.147*quiet*ridge)
        +.031*Math.sin(x*13.29+t*8.7)*ridge*t;
      point.set(x,height,-10.36+t*depth).applyMatrix4(m);
      mantle.push(point.x,point.y,point.z);
      if(k&&j){
        const b=firstRow+k*(n+1)+j;
        snowFaces.push(b-n-2,b-1,b,b-n-2,b,b-n-1);
      }
    }
    // Partly lowered anti-glare roller screens on the sun-facing gallery.
    // A metal hem distinguishes them from the glass directly behind.
    for(let j=0;j<8;j++){
      const phase=j*27.1+offset;
      const shade=Math.cos(phase)*.46+.37*Math.sin(j*43.93+offset*7);
      if(shade<[.08,.3,-.06,.42][style]||j===(hand===1?7:0))continue;
      const h=.19+1.72*shade;
      const x=(j-3.5)*1.49;
      box(x,8.9-h*.5,-10.285,1.32,h,.019,[0xbd9260,0x7a828d,0x937653,0x22404c][style]);
      box(x,8.9-h,-10.302,1.34,.044,.042,trim);
    }
    // Different wind screens and ticket-desk canopies on the public side.
    const paint=[0x55473c,0x30536d,0x8b502c,0x24383f][style];
    if(style===3||style===1){
      box(0,3.36,-9.43,3.34,.21,1.77,paint);
      box(0,3.49,-9.49,3.42,.081,1.77,snow);
      for(const x of [-1.41,1.41])box(x,1.82,-10.18,.083,2.96,.081,steel);
      box(0,3.08,-10.25,2.77,.42,.085,paint);
      box(0,3.24,-10.31,2.51,.036,.048,0xb69d6a);
    }else{
      for(const x of [-1.47,1.47])for(let k=0;k<5;k++)
        box(x,.69+.31*k,-9.23,.124,.24,2.12,paint);
    }
    // Frost build-up, step joints and drains break down the downhill plinth.
    // Sample each bay separately because terminal floors can bridge a slope.
    for(const sign of [-1,1]){
      for(let j=0;j<10;j++){
        const x=(j-4.5)*1.33, z=sign*10.25;
        point.set(x,0,z).applyMatrix4(m);
        const rise=(floor-terrain.getBaseHeight(point.x,point.z))/scale+.29;
        if(rise<.21)continue;
        box(x,.015-rise*.5,z,1.30,rise+.47,.118,j%3===0?0x686a68:0x747675);
        // Keep the snow itself on the continuous terrain-fitted strip.
        if(j%4===1) box(x,.245-rise*.38,z+sign*.053,.08,rise*.8,.09,0x535e65);
      }
      if(style===1||style===2){
        box(0,8.94,sign*10.31,12.7,.25,.15,style===2?0xa26435:0x30536d);
        for(let j=-3;j<=3;j++) box(j*1.49,8.13,sign*10.35,.18,1.77,.071,steel);
      }
    }
    if(style<2){
      // Enclosed service gallery at the side of a wind-exposed station.
      box(side*6.16,3,-.2,.214,5.27,18.48,steel);
      box(side*6.29,3.42,-.2,.057,2.59,17.88,0x263d4e);
      for(let j=-5;j<=5;j++)box(side*6.35,3.24,j*1.65,.142,4.82,.12,0x9ba5a8);
      box(side*6.36,4.98,-.19,.59,.21,18.51,snow);
    }
    // A curved machine enclosure sits inside the line of the roof gutters.
    // Its end panels are separate from the rolled, wind-loaded roof surface.
    if(style===3){
      const count=44;
      const arch=(i:number)=> {
        const t=i/count*2-1;
        return [6.54*t,9.51+1.72*(1-t*t)];
      };
      for(const end of [-1,1]){
        const edge=xyz.length/3;
        for(let j=0;j<=count;j++){
          const [x,y]=arch(j);
          for(const height of [9.33,y+.066]){
            point.set(x,height,end*10.41).applyMatrix4(m);
            emit(point,col.setHex(j%5===0?0x566769:0x435055));
          }
          if(j){
            const b=edge+j*2;
            if(end>0)faces.push(b-2,b,b-1,b,b+1,b-1);
            else faces.push(b-2,b-1,b,b,b-1,b+1);
          }
        }
        box(0,9.22,end*10.46,13.02,.28,.113,0x295268);
        for(let j=-4;j<=4;j++) {
          box(j*.92,9.93,end*10.44,.88,.46,.056,trim);
          for(let k=0;k<4;k++) box(j*.92,9.79+k*.1,end*10.49,.83,.046,.08,steel);
        }
      }
      const base=xyz.length/3;
      const rows=18;
      for(let k=0;k<=rows;k++)for(let j=0;j<=count;j++){
        const [x,y]=arch(j);
        const z=(k/rows-.5)*20.97;
        const drift=.5+.26*Math.sin(x*1.3+z*.24+offset)+.19*Math.sin(.65*z-x*.6)+.07*Math.sin(k*71+j*32);
        const cornice=Math.pow(Math.abs(x)*.152,7)*(.023+.17*drift);
        const pack=.095+.24*drift+cornice;
        point.set(x,y+pack,z).applyMatrix4(m);
        emit(point,col.setHex(snow).multiplyScalar(.82+.23*drift));
        if(!j||!k)continue;
        const b=base+k*(count+1)+j;
        faces.push(b-count-2,b-1,b,b-count-2,b,b-count-1);
      }
      // Carry the actual irregular roof profile over both end fascias.
      // Leave a narrow shadow line underneath the rounded snow lip.
      for(const sign of [-1,1]){
        let top=base+(sign>0?rows*(count+1):0);
        const first=top;
        for(let step=0;step<3;step++){
          const strip=xyz.length/3;
          for(let j=0;j<=count;j++){
            const [x,y]=arch(j);
            const drift=.5+.29*Math.sin(x*1.22+offset)+.14*Math.sin(x*4.51+sign);
            point.fromArray(xyz,3*(first+j));
            const lower=m.elements[13]+(y+.025)*scale;
            point.y=lower+(point.y-lower)*[.82,.34,-.24][step];
            const reach=sign*[.124,.16,-.09][step]*(.61+drift*.63);
            point.x+=m.elements[8]*reach;
            point.z+=m.elements[10]*reach;
            emit(point,col.setHex(snow).multiplyScalar((.91+.14*drift)*(1-.17*step)));
            if(!j)continue;
            const a=top+j,b=strip+j;
            if(sign>0)faces.push(a-1,b-1,a,a,b-1,b);
            else faces.push(a-1,a,b-1,a,b,b-1);
          }
          top=strip;
        }
      }
      // Folded trims along perimeter and accessible inspection walkway.
      for(const sign of [-1,1]) {
        box(sign*6.43,9.46,0,.26,.42,20.96,steel);
        box(sign*6.47,9.71,0,.31,.113,20.99,snow);
        box(sign*6.41,8.91,0,.17,.3,20.8,0x295268);
      }
      box(1.85,11.31,1.6,1.64,.43,6.65,steel);
      box(1.85,11.56,1.6,1.72,.18,6.78,snow);
      for(let j=0;j<4;j++)box(1.85,11.27+j*.071,-1.74,1.49,.044,.09,trim);
    } else {
      // Rounded lip on the lee edge and a thinner layer on the windward side.
      const base=xyz.length/3;
      const cols=20, rows=34;
      for(let k=0;k<=rows;k++)for(let j=0;j<=cols;j++){
        const x=(j/cols-.5)*13.18,z=(k/rows-.5)*21.07;
        const rim=!k||!j||k===rows||j===cols;
        const drift=.45+.22*Math.sin(.71*x+offset+.23*z)+.18*Math.cos(.85*z-.51*x)
          +.10*Math.sin(2.5*x+.39*z)+.06*Math.cos(4*z+.31*x);
        const curl=(j===1||j===cols-1||k===1||k===rows-1)?.076*drift:0;
        const y=rim?9.37+.12*drift:9.545+.19*drift+curl;
        const lip=rim?.063*(drift-.34):0;
        point.set(x+lip*Math.sign(x),y,z+lip*Math.sign(z)).applyMatrix4(m);
        emit(point,col.setHex(snow).multiplyScalar(.91+.14*drift));
        if(!j||!k)continue;
        const b=base+k*(cols+1)+j;
        faces.push(b-cols-2,b-1,b,b-cols-2,b,b-cols-1);
      }
      // Close the rolled lip against the metal coping. The lower edge
      // stays below the coping even where wind has scoured the mantle.
      for(const [start,step,count] of [[base,1,cols],[base+cols,cols+1,rows],
        [base+rows*(cols+1)+cols,-1,cols],[base+rows*(cols+1),-cols-1,rows]]){
        let prev=0;
        for(let j=0;j<=count;j++){
          const b=start+j*step;
          const k=xyz.length/3;
          point.fromArray(xyz,3*b);
          point.y=floor+(9.27+.06*Math.sin(j*2+offset))*scale;
          emit(point,col.setHex(0xaebecd));
          if(j)faces.push(b-step,b,k,b-step,k,prev);
          prev=k;
        }
      }
    // Intake/exhaust chambers have split banks and slatted louvres.
    const units=[2,1,3,2][style];
    for(let n=0;n<units;n++) {
      const x=side*(style===3 && n ? -3.6:3.6);
      const z=(n-(units-1)/2)*(style===2?4:8.1)+Math.sin(offset)*1.3;
      const h=.58+style*.18;
      box(x,9.52+h*.5,z,2.36,h,3.08,steel);
      for(const dir of [-1,1]) {
        box(x,9.5+h*.52,z+dir*1.548,2.09,h*.72,.031,trim);
        for(let j=0;j<4;j++) box(x,9.53+h*(.19+j*.17),z+dir*1.58,2.11,.041,.08,0x7a8a93);
      }
      box(x,9.54+h,z,2.57,.08,3.31,trim);
      box(x,9.62+h,z,2.53,.115,3.29,snow);
      box(x*.58,9.75,z,.86,.42,.82,steel);
    }
    box(side*1.76,9.72,0,.52,.33,13,steel);
    box(side*1.76,9.905,0,.54,.067,13.11,snow);
    for(let n=0;n<2+style;n++){
      const z=(n-(1+style)*.5)*3.24;
      const x=side*(style===3?-.45:-2.61);
      box(x,9.615,z,3.37,.21,2.53,trim);
      box(x,9.74,z,3.26,.148,2.43,style===1?0x455c69:snow);
    }
    }
    // The existing 10.38 m rail is the intermediate member. On the
    // arched canopy wind drifts sit just below it. Extend the posts into
    // the upper grip and add clamp plates at the inspection walkway.
    for(const s of [-1,1]){
      const x=s*5.86;
      const top=style===3?11.13:10.886;
      box(x,top,0,.104,.103,18.68,cylinderRails?-1:0x485960);
      for(let j=-4;j<=4;j++){
        const z=j*2.31;
        box(x,(10.38+top)*.5,z,.082,top-10.38,.082,cylinderRails?-1:steel);
        box(x,top-.067,z,.137,.138,.153,trim);
        if(style===3){
          // The posts are fixed to a runner above the downhill cornice.
          box(x,10.173,z,.221,.083,.243,steel);
        }
      }
      if(style===3)box(x,10.161,0,.149,.146,18.785,0x36464a);
    }
    // A small vestibule and low impact guards leave both return lanes clear.
    if(style===3||style===1) {
      const trimColor=style===3?0x2f5368:0x92542a;
      box(0,1,-9.673,2.65,.97,.11,trimColor);
      box(0,3.34,-9.76,3.06,.32,.41,trimColor);
      box(0,3.16,-9.81,2.83,.052,.21,0xead3ac);
      for(let j=-5;j<=5;j++)box(j*.235,1.01,-9.745,.038,.94,.07,steel);
    }
    for(const k of [-1,1]){
      box(k*1.31,1,-9.9,.137,1.24,.14,0xf1ac35);
      box(k*1.31,1.42,-9.9,.144,.137,.145,trim);
      box(k*5.8,1.21,-9.58,.8,1.67,.32,style%2?0x317588:0xa73826);
      box(k*5.8,1.86,-9.76,.71,.11,.07,0xeee0b7);
    }
    // Queue dividers and paired validators. They sit on the solid deck,
    // behind the front edge and well outside the cabin's return arc.
    for(const dir of [-1,1]){
      const side=dir*3.31;
      for(const k of [-1,1]){
        const x=side+k*.985;
        box(x,.472,-8.94,.326,.18,1.84,trim);
        box(x,.966,-8.94,.193,1.04,1.54,steel);
        box(x,1.524,-8.94,.247,.128,1.63,0x8e989e);
        box(x,1.71,-9.55,.29,.321,.233,trim);
        box(x,1.74,-9.671,.216,.15,.022,0x354a54);
        box(x,1.626,-9.677,.246,.042,.025,dir===1?0x89cca0:0xe1412b);
        box(x,.986,-9.74,.188,.83,.115,dir===1?0x1d6384:0xb73b2a);
        box(x,1.87,-9.55,.295,.04,.241,snow);
        const bar=x-k*.20;
        for(const z of [-8.19,-6.83])box(bar,.948,z,.072,1.125,.077,steel);
        box(bar,1.517,-7.5,.098,.081,1.51,0xbc9a56);
      }
      // Worn yellow stop line, side guards and slotted drain.
      box(side,.392,-9.91,1.86,.02,.133,0xd6ab5b);
      for(let i=-4;i<=4;i++)box(side+i*.197,.395,-9.79,.112,.018,.054,0x9da29c);
    }
    // Route-number coloured columns, utility piping and rear kick plate.
    for(const s of [-1,1]) {
      box(s*6.18,3.17,-7.82,.13,5.49,.13,0x8a9595);
      box(s*6.32,3.17,-7.82,.055,5.49,.081,trim);
      for(let k=0;k<6;k++)box(s*6.22,.7+k,-7.82,.32,.039,.18,trim);
      box(s*3.38,.273,-10.26,5.63,.129,.074,0xc7ad72);
    }
  }
  unit.dispose();
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89}));
  finish(mesh.material);
  mesh.castShadow=mesh.receiveShadow=true;
  // Use the ground's exact world-space lighting and snow maps. A white
  // vertex pigment was visibly brighter than the shaded ground at dawn.
  const bank=new THREE.BufferGeometry();
  bank.setAttribute('position',new THREE.Float32BufferAttribute(mantle,3));
  bank.setIndex(snowFaces);
  bank.computeVertexNormals();
  // Far below the sill the last triangles emerge only a few millimetres
  // above the DEM. Match both layers to the slope normal there. Never
  // move a position independently of its sampled collision surface.
  const mat=tread.mesh(),normals=bank.attributes.normal;
  const bed=new THREE.Vector3(),v=new THREE.Vector3();
  let index=0;
  for(const {first,last} of joins){
    for(let j=first;j<last;j++,index++){
      const x=mantle[j*3],z=mantle[j*3+2];
      const lift=mantle[j*3+1]-terrain.getBaseHeight(x,z);
      if(lift>.29)continue;
      bed.set(terrain.getBaseHeight(x-1,z)-terrain.getBaseHeight(x+1,z),2,
        terrain.getBaseHeight(x,z-1)-terrain.getBaseHeight(x,z+1)).normalize();
      const blend=1-THREE.MathUtils.smoothstep(lift,.026,.29);
      v.fromBufferAttribute(normals,j).lerp(bed,blend).normalize();
      normals.setXYZ(j,v.x,v.y,v.z);
      mat.geometry.attributes.normal.setXYZ(index,v.x,v.y,v.z);
    }
    index+=4; // rectangular mat on the deck
  }
  const banks=new THREE.Mesh(bank,terrain.mesh.material);
  banks.receiveShadow=true;
  return [mesh,banks,mat];
}
