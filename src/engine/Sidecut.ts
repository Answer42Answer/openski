import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Metres in binding space. Waist, rocker, contact length and tip rise come
 * from the original decks. The rolled perimeter has its own hard normals. */
export function sidecut(board:boolean){
  const xyz:number[]=[],index:number[]=[],uv:number[]=[];
  const nose=board?.83:.9964,tail=board?.83:.8836;
  const strips=8;
  const add=(z:number)=>{
    const front=z<0,L=front?nose:tail;
    const t=Math.abs(z)/L;
    const noseLength=board?.164:front?.188:.137;
    const round=Math.max(0,1-(L-Math.abs(z))/noseLength);
    const rise=board?.098:front?.125:.062;
    const contact=board?.601:front?.627:.694;
    const y=rise*Math.pow(Math.max(0,(Math.abs(z)-contact)/(L-contact)),2.13);
    const r=(board?.131+.03*t*t:.059+.021*(z+.056)**2)*Math.sqrt(Math.max(.001,1-round**2));
    const thickness=board?.016-.004*t:.018-.0054*t;
    const cut=Math.min(r*.3,.0036);
    const cross=[
      [-r,0],[r,0],[r,.0021],[r-.0007,thickness-.0028],
      [r-cut,thickness],[cut-r,thickness],[.0007-r,thickness-.0028],[-r,.0021],
    ];
    for(let j=0;j<strips;j++){
      const a=xyz.length/3,k=a-strips*2;
      for(const [x,h] of [cross[j],cross[(j+1)%strips]]){
        xyz.push(x,y+h,z);
        uv.push(x/r,j);
      }
      if(k>=0)index.push(k,k+1,a,k+1,a+1,a);
    }
  };
  for(let i=24;i>0;i--)add(-nose+.37*(1-Math.sin(Math.PI*i/48)));
  for(let i=0;i<=18;i++)add(-nose+.37+(nose+tail-.68)*i/18);
  for(let i=1;i<=24;i++)add(tail-.31+.31*Math.sin(Math.PI*i/48));
  const last=xyz.length/3-strips*2;
  for(const offset of [0,last]){
    const base=xyz.length/3;
    for(let i=0;i<strips;i++){
      const k=(offset+i*2)*3;
      xyz.push(xyz[k],xyz[k+1],xyz[k+2]);
      uv.push(0,8);
    }
    for(let i=1;i<strips-1;i++){
      if(offset)index.push(base,base+i,base+i+1);
      else index.push(base,base+i+1,base+i);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if(board)return geo;
  const plate=new THREE.BoxGeometry(.097,.014,.32).translate(0,.023,0);
  const surface=plate.attributes.uv;
  for(let i=0;i<surface.count;i++)surface.setXY(i,0,8);
  const merged=mergeGeometries([geo,plate]);
  plate.dispose();geo.dispose();
  return merged;
}

export function alpineSkis(){
  const pair=new THREE.Group(),geo=sidecut(false);
  const core=new THREE.MeshStandardMaterial({name:'SkiCarbon'});
  for(const sign of [-1,1]){
    const ski=new THREE.Group();
    ski.name=sign<0?'ski_L':'ski_R';
    ski.position.x=sign*.13;
    ski.add(new THREE.Mesh(geo,core));
    pair.add(ski);
  }
  return pair;
}

/** Crust remains in deck coordinates. The exposed surface sheds snow on
 * edge changes and impact, while a skidding inside edge catches spray from
 * the loaded outside ski. Integrate supply and shedding per second. */
export class DeckSnow {
  readonly value=new THREE.Vector2(.33,.28);
  readonly frost={value:.065};
  step(dt:number,supported:boolean,speed:number,edge:number,edgeRate:number,braking:number,impact:number,
       powder=0,fall=0){
    const flow=THREE.MathUtils.smoothstep(speed,1,14);
    // Retained frost has a longer lifetime than loose snow. Integrate
    // pickup and erosion together so the coat survives a landing.
    const pickup=(supported ? powder*(.12+.88*flow) : 0)+3.6*fall;
    const shed=.018+.063*flow;
    const ice=this.frost;
    ice.value+=((pickup+.065*shed)/(pickup+shed)-ice.value)*-Math.expm1(-dt*(pickup+shed));
    const amount=supported?flow*(.14+1.47*Math.abs(edge)+1.86*braking):0;
    const roll=THREE.MathUtils.clamp(edge,-1,1);
    const loss=flow*(.29+.58*Math.abs(edgeRate)+.81*roll*roll)+impact*8;
    for(let i=0;i<2;i++){
      const gain=amount*(1+(i===0?-1:1)*.74*roll);
      const k=gain+loss;
      if(k<=0)continue;
      const old=this.value.getComponent(i);
      this.value.setComponent(i,old+(gain/k-old)*-Math.expm1(-dt*k));
    }
  }
}

/** Printed graphic, ground steel edges, wear and flecks share one coating.
 * The artwork stays flush with the tips throughout the whole rocker. */
export function laminate(m:THREE.MeshStandardMaterial,side:number,snow:DeckSnow){
  const board=m.name==='BoardCarbon';
  const ink=m.userData.ink=[new THREE.Color(0xe33b22),new THREE.Color(0xfffafa)];
  m.roughness=.48;m.metalness=.072;m.envMapIntensity=.32;
  m.customProgramCacheKey=()=>board?'board-core':'ski-core';
  m.onBeforeCompile=s=>{
    s.uniforms.uInk={value:ink};s.uniforms.uHanded={value:side};s.uniforms.uDeckSnow=snow;s.uniforms.uGearFrost=snow.frost;
    s.vertexShader='varying vec4 vDeck;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vDeck=vec4(position.xz,uv);');
    s.fragmentShader='varying vec4 vDeck; uniform vec3 uInk[2]; uniform float uHanded; uniform vec2 uDeckSnow; uniform float uGearFrost;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        float edge=1.-step(.1,min(abs(vDeck.w-1.),abs(vDeck.w-7.)));
        float top=1.-step(.1,abs(vDeck.w-4.));
        float x=vDeck.z*uHanded,z=vDeck.y;
        float head=smoothstep(.38,.69,abs(z));
        float line=abs(x+.34*sin(z*3.71)-.15*uHanded);
        float core=1.-smoothstep(.26,.315,line);
        float mark=1.-smoothstep(.022,.055,abs(line-.4));
        float ribbon=z+x*.053+.082*uHanded;
        float lineAA=clamp(.63*fwidth(ribbon),.0008,.032);
        float band=1.-smoothstep(.042-lineAA,.042+lineAA,abs(ribbon-.545));
        float pin=1.-smoothstep(.006-lineAA,.006+lineAA,abs(ribbon-.481));
        float accent=mix(band*.64,pin,.5+.5*uHanded)*smoothstep(-.52,.25,x);
        vec2 lattice=vDeck.xy*vec2(103.,94.)+uHanded*vec2(144.,86.);
        vec2 cell=floor(lattice),f=fract(lattice);
        vec4 seed=dot(cell,vec2(41.,73.))+uHanded*17.+vec4(0.,41.,73.,114.);
        vec4 noise=fract(seed*.1031);
        noise*=noise*(noise+33.33);
        noise=fract(noise*5.73);
        f=f*f*(3.-2.*f);
        float footprint=length(fwidth(lattice));
        float grain=mix(mix(mix(noise.x,noise.y,f.x),mix(noise.z,noise.w,f.x),f.y),
          .5,smoothstep(.53,1.43,footprint));
        float scratch=smoothstep(.886,.98,fract(x*73.3+z*.43))*smoothstep(.55,.85,grain)*(1.-smoothstep(.18,.8,fwidth(x)*73.3));
        float chip=smoothstep(.46,.72,grain*.42+.31*sin(z*(63.+uHanded*7.3)+uHanded*1.59+3.8*sin(x*6.-uHanded*2.))+.32*abs(x));
        // Snow shed from the boot breaks on the raised binding and slides
        // toward one edge. Each foot has its own clump and scuff pattern.
        vec2 scatter=vec2(1.85*x+uHanded*5.3,z*14.9+uHanded*3.1);
        float slush=.38*sin(scatter.y+1.52*sin(scatter.x))+.35*cos(scatter.x*2.47+scatter.y*3.3)
          +.25*sin(scatter.x*4.3-scatter.y*2.5);
        float load=mix(uDeckSnow.x,uDeckSnow.y,.5+.5*uHanded);
        float residue=slush*.83+.53*grain+.11*abs(x)+.51*(load-.36);
        float packedSnow=smoothstep(.54,.93,residue)*
          smoothstep(.19,.32,abs(z))*(1.-smoothstep(.56,.85,abs(z)));
        // UV band 8 is the moulded ski plate (also the two end caps).
        float plate=step(7.5,vDeck.w)*(1.-step(.17,abs(z)));
        float ice=uGearFrost*(.086+.31*smoothstep(.46,.95,grain))*(top+plate);
        vec3 base=diffuseColor.rgb;
        vec3 art=mix(base,uInk[0],max(core*(1.-head*.77),band*.87));
        art=mix(art,uInk[1],max(mark*(1.-head),accent));
        diffuseColor.rgb=mix(base,art,top);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.387,.411),edge);
        diffuseColor.rgb+=vec3(.47,.52,.6)*top*(.13*scratch+.143*chip);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.87),max(ice,packedSnow*.86*top));
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(mix(roughnessFactor,.27,edge)+.09*grain+.13*chip,.86,max(ice,top*packedSnow));
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.76,edge);`);
  };
}
