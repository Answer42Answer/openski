import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part } from './SceneDetail';

/** The first four winter views use the same branch skeleton as the
 * nearby tree. Four more supply a mix of narrow and open crowns. */
export function winterGrove(coverage=false):{close:Part,far:Part}{
  let seed=18527;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=384;
  const c=canvas.getContext('2d')!;
  c.lineCap='round';
  // Eight 128 x 384 profiles share the original texture budget.
  c.scale(.5,1);
  const P:number[]=[],C:number[]=[],indices:number[]=[];
  const n=new THREE.Vector3(),u=n.clone(),v=n.clone(),p=n.clone();
  const bark=new THREE.Color(0x493e3a),ice=new THREE.Color(0xb9c5d0);
  function limb(from:THREE.Vector3,to:THREE.Vector3,r:number,R:number){
    n.subVectors(to,from).normalize();
    u.set(1,0,0).cross(n).normalize();v.crossVectors(n,u);
    const start=P.length/3,segments=r>.086?7:4;
    for(let j=0;j<segments;j++){
      const a=j*2*Math.PI/segments;
      const co=Math.cos(a),si=Math.sin(a);
      const h=THREE.MathUtils.smoothstep(co*u.y+si*v.y,.28,.76)*(.41+random()*.52);
      const tint=bark.clone().lerp(ice,h).multiplyScalar(.79+random()*.47);
      for(const [origin,w] of [[from,r],[to,R]] as const){
        p.copy(origin).addScaledVector(u,w*co).addScaledVector(v,w*si);
        P.push(p.x,p.y,p.z);C.push(tint.r,tint.g,tint.b);
      }
      const l=start+2*j,k=start+2*((j+1)%segments);
      indices.push(l,k,l+1,k,k+1,l+1);
    }
    for(let i=0;i<4;i++){
      const angle=i*.85+.26,x=32*Math.cos(angle),z=32*Math.sin(angle);
      const X=i*256+128+from.x*x+from.z*z,Y=383-from.y*32;
      const U=i*256+128+to.x*x+to.z*z,V=383-to.y*32;
      c.strokeStyle=r>.055?'#4a413c':'#72655b';
      c.lineWidth=1.28+33*(r+R);
      c.beginPath();c.moveTo(X,Y);c.lineTo(U,V);c.stroke();
      if(r<.026){
        c.lineWidth=.94;
        for(let j=0;j<4;j++){
          c.beginPath();c.moveTo(U,V);c.lineTo(U+(random()-.5)*17,V-random()*13);c.stroke();
        }
      }
    }
  }
  const trunk=new THREE.Vector3();
  for(let i=0;i<11;i++){
    const k=i/11;
    const tip=trunk.clone().add(new THREE.Vector3(.088*Math.sin(i*.79),.941,(random()-.5)*.21));
    limb(trunk,tip,.202-.169*k,.188-.169*k);
    if(i>1)for(let j=0;j<2;j++){
      const a=i*2.36+3.25*j+random()*.53,h=.87+.87*random();
      const l=(1.56+random()*.87)*(1-.76*k);
      const fork=trunk.clone().lerp(tip,j*.51);
      const branch=fork.clone().add(new THREE.Vector3(l*Math.cos(a),h,l*Math.sin(a)));
      limb(fork,branch,.095-.067*k,.042-.026*k);
      for(let q=0;q<6;q++){
        const angle=a+(q%2?1:-1)*(.46+random()*.92);
        const r0=.29+random()*.68;
        const A=fork.clone().lerp(branch,.33+q*.134);
        const B=A.clone().add(new THREE.Vector3(r0*Math.cos(angle),(.28+.91*random())*(1-.5*k),r0*Math.sin(angle)));
        limb(A,B,.033,.011);
        for(let m=0;m<3;m++){
          const D=A.clone().lerp(B,.43+.28*m);
          const E=D.clone().add(new THREE.Vector3(.43*(random()-.5),.13+.37*random(),.53*(random()-.5)));
          limb(D,E,.014,.004);
        }
      }
    }
    trunk.copy(tip);
  }
  // Smaller stems on the leeward side of the two broader crown
  // profiles. Fine forks share the existing atlas at a distance.
  for(const i of [1,3]){
    c.save();
    c.translate(128+256*i,383);
    c.beginPath();c.rect(-126,-380,252,380);c.clip();
    function fork(x:number,y:number,angle:number,len:number,r:number,depth:number){
      const a=x+Math.sin(angle)*len,b=y-Math.cos(angle)*len;
      c.beginPath();c.strokeStyle=depth>3?'#645144':'#836e63';
      c.moveTo(x,y);c.lineTo(a,b);c.lineWidth=r;c.stroke();
      if(!depth)return;
      const k=(random()-.5)*.53;
      fork(a,b,.82*angle+k,len*(.65+random()*.29),Math.max(.93,r*.77),depth-1);
      fork(a,b,.71*angle+k+(k<0?.58:-.58),len*(.49+random()*.33),Math.max(.97,r*.62),depth-1);
    }
    for(const s of [-1,1])for(let j=0;j<=i;j++)
      fork(0,-21-j*26,s*(.17+random()*.49),36+random()*28,3.32,6);
    c.restore();
  }
  // In the valley only a few pixels describe each crown. Vary the
  // attachment height, fork angles and gaps between the main stems, so
  // their profiles survive filtering. Keep the same trunk centre and
  // height range as the near mesh at the transition.
  for(let i=0;i<4;i++){
    c.save();
    c.translate(128+(i+4)*256,383);
    c.beginPath();c.rect(-121,-382,242,382);c.clip();
    const lean=[-.031,.067,-.054,.038][i];
    const split=[.27,.53,.34,.21][i],spread=[.42,.98,.62,.89][i];
    function bough(x:number,y:number,angle:number,size:number,r:number,depth:number){
      const next=x+Math.sin(angle)*size,top=y-Math.cos(angle)*size;
      c.strokeStyle=depth>=3?'#51443e':depth>1?'#685447':'#796552';
      c.lineWidth=r;
      c.beginPath();c.moveTo(x,y);c.lineTo(next,top);c.stroke();
      if(depth>=3&&Math.abs(angle)>.63){
        c.lineWidth=r*.38;
        c.strokeStyle='#b0b6bb';
        c.beginPath();c.moveTo(x,y-r*.37);c.lineTo(next,top-r*.37);c.stroke();
      }
      if(!depth)return;
      const bend=(random()-.5)*.52;
      const bias=next*.005;
      bough(next,top,angle*.79+bend-bias*.37,
        size*(.69+random()*.21),Math.max(.98,r*.76),depth-1);
      const turn=(random()<.5?-1:1)*(.32+random()*.61);
      bough(next,top,.68*angle+turn-bias,
        size*(.48+.37*random()),Math.max(.94,r*.58),depth-1);
    }
    const h=[343,303,355,281][i];
    let x=0;
    for(let j=0;j<12;j++){
      const y=-j*h/12;
      const next=x+lean*h/12+(random()-.5)*4;
      c.lineWidth=2+10*(1-j/12);
      c.strokeStyle='#493f39';
      c.beginPath();c.moveTo(x,y);c.lineTo(next,y-h/12);c.stroke();
      const t=j/12;
      if(t>=split&&j<11){
        const side=(j%2?1:-1);
        const reach=Math.min(52,(1-t)*h*.28);
        bough(x,y,side*spread*(.45+.76*random())+lean,reach,4.8-t*2,6);
        if(j%3===1)bough(x,y,-side*spread*.59,reach*.89,3.7,5);
      }
      x=next;
    }
    if(i!==1)for(const s of [-1,1])
      bough(0,-26-random()*33,lean+s*spread*(.23+.35*random()),58+random()*12,6.4,6);
    c.restore();
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  geo.computeVertexNormals();
  const close={geo,mat:new THREE.MeshLambertMaterial({vertexColors:true})};
  const card=new THREE.PlaneGeometry(8,12,1,2).translate(0,6,0);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshLambertMaterial({map,alphaTest:.108,alphaToCoverage:coverage,side:THREE.DoubleSide});
  mat.onBeforeCompile=shader=>{
    const profile='varying vec2 vBark;\n';
    shader.fragmentShader=profile+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #ifdef ALPHA_TO_COVERAGE
        // Use the filtered twig footprint as a fraction of MSAA samples.
        // Discard the empty margins between atlas cells.
        float density=diffuseColor.a;
        if(density<.049)discard;
        diffuseColor.a=min(1.,(density-.033)*(1.79+.38*vBark.x));
      #else
        #include <alphatest_fragment>
        float density=diffuseColor.a;
      #endif
      // Thin, unresolved branches show snow and skylight between the twigs.
      float cover=smoothstep(.038,.61,density);
      vec3 frost=vec3(.31,.335,.38)*(.73+.38*vBark.y);
      diffuseColor.rgb=mix(frost,diffuseColor.rgb,cover)*(.71+.54*vBark.x);
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // A crown scatters light around its trunk. A vertical card normal
      // used to turn white or black as the road changed direction.
      normal=normalize(mix(normal,viewMatrix[1].xyz,.58+.13*vBark.y));
    `);
    shader.vertexShader=profile+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float shape=fract(instanceMatrix[3].x*.17+instanceMatrix[3].z*.293);
      float variant=fract(instanceMatrix[3].x*.0581-instanceMatrix[3].z*.041);
      vBark=vec2(shape,variant);
      float branch=smoothstep(1.9,8.4,position.y);
      float wind=fract(dot(instanceMatrix[3].xz,vec2(.3477,-.4518)));
      transformed.xz*=.79+branch*(variant-.18)*.91;
      transformed.xz+=branch*vec2(wind-.5,variant-.5)*1.54;
      transformed.y*=.87+.26*wind;
      // Crossed views of the same growth form. Separate width, height
      // and profile hashes avoid coupling the tallest trees to one cut.
      float face=step(.7,abs(normal.x));
      float profile=floor(8.*shape);
      if(profile<4.)profile=mod(profile+face*(1.+2.*step(.6,variant)),4.);
      vMapUv.x=(clamp(vMapUv.x,.024,.976)+profile)*.125;
    `);
  };
  return {close,far:{geo:mergeGeometries([card,card.clone().rotateY(Math.PI/2)]),mat}};
}
