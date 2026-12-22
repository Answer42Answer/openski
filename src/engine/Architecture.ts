import { assetUrl } from '../utils/assetUrl';
import { terrainLightUniforms } from './TerrainLighting';
import type { Footprint } from './Footprint';
import { winterLight, winterGLSL } from './EnvReflections';
import * as THREE from 'three';
import { getTileableNoiseLUT } from './TerrainField';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Four-metre repeat. Relief, pigment and roughness are generated from the same joints. */
function cladding(stone: boolean) {
  const size = 384;
  const height = new Float32Array(size * size);
  const pigment = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(pigment.length);
  const hash = (n: number) => {
    const h = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / (stone ? 32 : 16));
    const offset = Math.floor(hash(row * 31 + 48) * size);
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + offset) % (stone ? 64 : size);
      const v = y % (stone ? 32 : 16);
      const joint = Math.min(u, (stone ? 64 : size) - u, v, (stone ? 32 : 16) - v);
      const grain = hash(i * 13 + 324) - .5;
      const phase = Math.sin(u * .049 + row) * 1.4 + Math.cos(u * .098 + v * .31);
      const t = stone ? grain * .22 + Math.sin(x * .27 + y * .11) * .06 :
        grain * .052 + Math.sin(phase + v * 2.8) * .055 + Math.cos(phase * .6 + v) * .044;
      const variation = hash(row * 863 + (stone ? Math.floor((x + offset) % size / 64) : 0) + 53);
      const light = (.68 + variation * .25 + t) * (joint < 1 ? .41 : joint < 2 ? .86 : 1);
      height[i] = t * .38 + Math.min(joint / 2, 1) * (.27 + variation * .22);
      const c = Math.min(255, light * 255);
      pigment[i*4] = c;
      pigment[i*4+1] = c * (.94 + variation * .06);
      pigment[i*4+2] = c * (stone ? 1 : .89 + variation * .11);
      pigment[i*4+3] = 255;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const nx = height[y*size+(x+size-1)%size] - height[y*size+(x+1)%size];
      const ny = height[((y+size-1)%size)*size+x] - height[((y+1)%size)*size+x];
      const s = 127 / Math.sqrt(1 + nx*nx + ny*ny);
      normal[i*4] = 128 + nx*s;
      normal[i*4+1] = 128 + ny*s;
      normal[i*4+2] = 128 + s;
      normal[i*4+3] = 255;
    }
  }
  const make = (data: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.repeat.set(.25, .25);
    t.needsUpdate = true;
    return t;
  };
  const map = make(pigment);
  return { map, normalMap: make(normal), roughnessMap: map };
}

// Reflect the oriented envelopes of nearby buildings on the correct side
// of each pane. No recursive scene renders or cubemaps per window. Eight
// envelopes use 16 fragment uniform vectors and no extra texture samples.
export class WindowNeighbours {
  // Desktop only. Read the last *resolved* view, never the scene target
  // currently being drawn. Mobile keeps the box and panorama path.
  useHistory=false;
  readonly previous={value:null as THREE.Texture|null};
  readonly viewProjection={value:new THREE.Matrix4()};
  readonly valid={value:0};
  readonly boxes={value:new Float32Array(8*8)};
  readonly count={value:0};
  private last=new THREE.Vector3(1e6,1e6,1e6);
  private candidates:{box:Footprint,base:number,dist:number}[]=[];
  set(list:Footprint[],height:(x:number,z:number)=>number){
    this.candidates=list.map(box=>({box,base:height(box.x,box.z)-1,dist:Infinity}));
    this.last.setScalar(1e6);
  }
  focus(eye:THREE.Vector3){
    if(this.last.distanceToSquared(eye)<25)return;
    this.last.copy(eye);
    let best=Infinity;
    for(const entry of this.candidates){
      const b=entry.box;
      entry.dist=(eye.x-b.x)**2+(eye.z-b.z)**2+(eye.y-b.top)**2;
      best=Math.min(best,entry.dist);
    }
    this.count.value=0;
    if(best>205**2)return;
    this.candidates.sort((a,b)=>a.dist-b.dist);
    const out=this.boxes.value;
    for(const {box:b,base,dist} of this.candidates){
      if(dist>235**2||this.count.value>=8)break;
      const k=8*this.count.value++;
      out[k]=b.x; out[k+1]=b.z; out[k+2]=b.w; out[k+3]=b.d;
      out[k+4]=b.c; out[k+5]=b.s; out[k+6]=base; out[k+7]=b.top;
    }
  }
}

// Use the shared terrain-light world position. A shallow virtual room is cheaper
// than transparent panes, extra internal geometry and per-window lights.
const groundReflection = /* glsl */ `
  uniform sampler2D uPaneScene;
  uniform sampler2D uPaneDEM;
  uniform mat4 uPaneVP;
  uniform vec4 uPaneBounds;
  uniform float uPaneReady;
  float paneGround(vec2 xz){
    ivec2 end=textureSize(uPaneDEM,0)-1;
    vec2 uv=clamp((xz-uPaneBounds.xy)/uPaneBounds.zw,0.,.99999)*vec2(end);
    ivec2 p=ivec2(uv);
    vec2 f=fract(uv);
    return mix(mix(texelFetch(uPaneDEM,p,0).r,texelFetch(uPaneDEM,p+ivec2(1,0),0).r,f.x),
               mix(texelFetch(uPaneDEM,p+ivec2(0,1),0).r,texelFetch(uPaneDEM,p+ivec2(1),0).r,f.x),f.y);
  }
  vec4 reflectedSnow(vec3 origin,vec3 dir){
    if(uPaneReady<.5||dir.y>-.09)return vec4(0.);
    float height=origin.y-paneGround(origin.xz);
    float t=height/-dir.y;
    if(t<.5||t>95.)return vec4(0.);
    // Secant correction for sloping forecourts. Reject uphill backfaces
    // and hits leaving the viewport. Offscreen rays retain the sky probe.
    float gap=origin.y+t*dir.y-paneGround(origin.xz+t*dir.xz);
    float distanceToSnow=height/max(.03,(height-gap)/t);
    vec4 clip=uPaneVP*vec4(origin+dir*distanceToSnow,1.);
    if(clip.w<.3)return vec4(0.);
    vec2 xy=clip.xy/clip.w;
    float edge=max(abs(xy.x),abs(xy.y));
    float weight=(1.-smoothstep(.79,.995,edge))*smoothstep(.09,.27,-dir.y)
      *smoothstep(1.35,3.8,distanceToSnow)*(1.-smoothstep(39.,76.,distanceToSnow));
    if(weight<=0.)return vec4(0.);
    vec3 rgb=textureLod(uPaneScene,xy*.5+.5,0.).rgb;
    if(!all(greaterThanEqual(rgb,vec3(0.))))return vec4(0.);
    return vec4(min(rgb,vec3(3.5)),weight);
  }
`;

// Three Cycles renders share the same 18 m x 4.5 m projection. The
// image is uploaded bottom-up. The bar and the tables carry alpha.
// Correct for perspective by intersecting each layer in facade space.
const coffeeRoom=/* glsl */`
  vec4 cafeLayer(vec2 uv,float row){
    vec2 p=uv/vec2(18.,4.5)+.5;
    vec2 dx=dFdx(p)*vec2(1.,1./3.),dy=dFdy(p)*vec2(1.,1./3.);
    vec2 margin=abs(p-.5);
    float mask=1.-smoothstep(.463,.493,max(margin.x,margin.y));
    p=clamp(p,.012,.988);
    vec4 layer=textureGrad(map,vec2(p.x,(row+p.y)/3.),dx,dy);
    return vec4(layer.rgb,layer.a*mask);
  }
  vec3 cafeRoom(vec2 point,vec2 slope){
    vec4 shelves=cafeLayer(point-4.33*slope,2.);
    vec4 bar=cafeLayer(point-2.54*slope,1.);
    vec4 seats=cafeLayer(point-1.05*slope,0.);
    float floorShade=smoothstep(-2.25,-.35,point.y-slope.y*2.35);
    vec3 room=mix(vec3(.088,.048,.031),vec3(.046,.029,.018),floorShade);
    room=mix(room,shelves.rgb,shelves.a);
    room=mix(room,bar.rgb,bar.a);
    return mix(room,seats.rgb,seats.a);
  }`;

function glazing(mat: THREE.MeshStandardMaterial, night: THREE.IUniform<number>, neighbours:WindowNeighbours, mapped=false) {
  const cafe=mat.name==='CoffeeRoom';
  if(cafe){
    const map=new THREE.TextureLoader().load(assetUrl('/textures/coffee.webp'));
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=2;
    mat.map=map;
  }
  mat.name = 'AlpineGlass';
  mat.roughness = .234;
  mat.metalness = .085;
  mat.envMapIntensity = .15;
  mat.emissive.setScalar(0);
  mat.customProgramCacheKey=()=>(cafe?'window-cafe':mapped?'window-bays':'window-grid')+(neighbours.useHistory?'-reproject':'');
  mat.onBeforeCompile = shader => {
    if(cafe){
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <map_fragment>','')
        .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+coffeeRoom+'\n');
    }
    if(mapped){
      const identity='varying vec2 vBay;\nflat varying float vPaneGroup;\n';
      shader.vertexShader=identity+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vBay=vec2(uv.x,1.-uv.y);
        #ifdef USE_INSTANCING
          vec3 pivot=(modelMatrix*instanceMatrix[3]).xyz;
        #else
          vec3 pivot=modelMatrix[3].xyz;
        #endif
        // A common glass type for the whole building. Stable under
        // frustum compaction, even when the instance index changes.
        vPaneGroup=fract(dot(pivot.xz,vec2(.773,.59)));
      `);
      shader.fragmentShader=identity+shader.fragmentShader;
    }
    shader.uniforms.uWinter = {value:winterLight()};
    shader.uniforms.uWindowNight = night;
    shader.uniforms.uSunlitWalls=neighbours.boxes;
    shader.uniforms.uWallCount=neighbours.count;
    if(neighbours.useHistory){
      shader.uniforms.uPaneScene=neighbours.previous;
      shader.uniforms.uPaneVP=neighbours.viewProjection;
      shader.uniforms.uPaneReady=neighbours.valid;
      shader.uniforms.uPaneDEM=terrainLightUniforms.uTlHeight;
      shader.uniforms.uPaneBounds=terrainLightUniforms.uTlBounds;
    }
    shader.fragmentShader = winterGLSL + (neighbours.useHistory?groundReflection:'') + `
      uniform float uWindowNight;
      uniform vec4 uSunlitWalls[16];
      uniform int uWallCount;
      vec4 reflectedFacade(vec3 origin, vec3 dir){
        float nearest=107.;
        vec4 reflected=vec4(0.);
        for(int i=0;i<8;i++){
          if(i>=uWallCount)break;
          vec4 box=uSunlitWalls[i*2];
          vec4 axis=uSunlitWalls[i*2+1];
          mat2 basis=mat2(axis.x,axis.y,-axis.y,axis.x);
          vec2 p=basis*(origin.xz-box.xy);
          vec2 ray=basis*dir.xz;
          vec2 inv=mix(vec2(-1.),vec2(1.),step(vec2(0.),ray))/max(abs(ray),vec2(.00001));
          vec2 nearWall=-p*inv-box.zw*abs(inv);
          vec2 farWall=-p*inv+box.zw*abs(inv);
          float front=max(nearWall.x,nearWall.y);
          float stop=min(farWall.x,farWall.y);
          if(front<1.37||front>nearest||front>stop)continue;
          float h=origin.y+dir.y*front;
          if(h<axis.z||h>axis.w)continue;
          vec2 local=p+front*ray;
          float u=nearWall.x>nearWall.y?local.y:local.x;
          float window=step(.18,fract(u*.317))*step(.27,fract((h-axis.z)*.257));
          float roof=smoothstep(axis.w-.68,axis.w-.16,h);
          vec3 frame=mix(vec3(.12,.092,.068),vec3(.024,.044,.069),window);
          vec3 colour=mix(frame,vec3(.57,.65,.73),roof);
          nearest=front;
          reflected=vec4(colour,(1.-smoothstep(66.,107.,front))*smoothstep(.0,.42,stop-front));
        }
        return reflected;
      }
    ` + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 paneN = inverseTransformDirection(normal, viewMatrix);
      vec3 viewW = normalize(cameraPosition - vTlWorldPos);
      vec3 tangentW = vec3(paneN.z,0.,-paneN.x);
      // A pane's installation angle and tint are stable across its height.
      float facadeX=dot(tangentW,vTlWorldPos);
      vec2 coord = vec2(facadeX,vTlWorldPos.y) / vec2(3.2,3.8);
      ${mapped?'coord=vBay;':cafe?'coord=vec2(vMapUv.x/2.365714+3.5,vMapUv.y/3.6+.5);':''}
      float facade=floor(dot(paneN,vTlWorldPos)+.37);
      float batch=${mapped?'vPaneGroup':'fract(facade*.61803)'};
      vec2 room=floor(coord)+mod(facade,71.)*vec2(.27,1.41)+batch*vec2(31.,47.);
      float tintSeed=fract(sin(dot(room,vec2(9.17,17.87)))*1658.37);
      float orientation=smoothstep(.29,.73,batch);
      float lit = fract(sin(dot(room,vec2(13.43,41.27))) * 4375.31);
      float bay = fract(sin(dot(room, vec2(46.33,78.87))) * 9816.49);
      float blinds = fract(sin(dot(room,vec2(11.83,37.7))) * 18245.73);
      vec2 pane = fract(coord);
      vec2 back = pane - vec2(dot(viewW,tangentW),viewW.y) * .54 / max(.16,dot(viewW,paneN));
      vec2 edge = abs(back - .5);
      float recess = 1.0 - smoothstep(.44,.51,max(edge.x,edge.y));
      float drape = smoothstep(.31,.45,abs(pane.x-.5)) * (.46+.3*cos(88.*pane.x))*step(.48,blinds);
      float lamp = smoothstep(.76,.8,back.y) * (1.-smoothstep(.83,.87,back.y)) * recess*step(.68,lit);
      float detail = 1.-smoothstep(110.,310.,length(cameraPosition-vTlWorldPos));
      float interior = mix(.34, (.23+.42*recess+.9*lamp)*(1.-.73*drape), detail);
      float mullion = min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
      float openPane = mix(1.,smoothstep(.004,.022,mullion),detail);
      // Dark frame recesses and reflected snow under the sky horizon.
      float paneShade = mix(.48,1.,smoothstep(.0,.11,mullion));
      float grazing = pow(1.-clamp(dot(viewW,paneN),.0,1.),3.);
      vec3 ray = reflect(-viewW,paneN);
      // Slight bowing and independent mounting offsets in the glazing.
      ray.y = ray.y*.88+.097*(tintSeed-.53)+.028*(pane.y-.5);
      ray+=tangentW*(.071*(bay-.5)+.024*sin(pane.x*6.28));
      vec3 landscape = winterRadiance(ray);
      ${neighbours.useHistory?`
      if(detail>.14&&uWindowNight<.96){
        vec4 ground=reflectedSnow(vTlWorldPos,ray);
        landscape=mix(landscape,ground.rgb,ground.a*detail*.91);
      }`:''}
      if(detail>.08 && uWallCount>0){
        vec4 hit=reflectedFacade(vTlWorldPos,ray);
        landscape=mix(landscape,hit.rgb,hit.a*detail*.91);
      }
      // Roll-down shades at individual heights, storage lockers and overhead
      // fittings on the rear wall. Evaluate from the same projected room ray.
      float blind = smoothstep(1.028-.81*blinds,1.063-.81*blinds,pane.y)*step(.39,lit);
      float slat = smoothstep(.07,.17,fract(pane.y*23.))*(1.-smoothstep(.44,.6,fwidth(pane.y)*23.));
      float bars=1.+floor(bay*4.);
      float oblique=back.x*bars+tintSeed-.13*back.y;
      float stack = smoothstep(.36,.41,abs(fract(oblique)-.5))*
        (1.-smoothstep(.13+.38*bay,.19+.38*bay,back.y));
      float transom=1.-smoothstep(.011,.035,abs(back.y-.54));
      float jamb=smoothstep(.78,.84,fract(back.x*(1.+floor(2.3*bay))+blinds));
      interior *= (1.-.8*stack)*(1.-.56*max(transom,jamb)*detail);
      float sill=(1.-smoothstep(.01,.064,pane.y+.009*sin(pane.x*11.+bay*9.)))*lit;
      totalEmissiveRadiance+=vec3(.045,.06,.076)*sill*detail*(1.-uWindowNight);
      float condensation=(.35+.63*blinds)*(1.-smoothstep(.015,.13,mullion));
      diffuseColor.rgb+=vec3(.083,.092,.117)*condensation*detail;
      float tinting = mix(.36,.98,smoothstep(.11,.91,tintSeed));
      // View-dependent occlusion by shelving, timber dividers and the
      // sides of recessed rooms. Their coverage shifts with parallax.
      float divider=smoothstep(.36,.48,abs(fract(back.x*(1.+blinds)+bay)-.5));
      float rack=step(.17,fract(oblique*1.3))*step(back.y,.22+.24*tintSeed)*step(.46,blinds);
      interior*=(1.-detail*(.59*divider+.28*rack));
      // Different classes of low-emissivity coating shift the tint of
      // the whole elevation. Individual screens occlude the alpine light.
      landscape*=mix(vec3(.46,.65,.91),vec3(.87,.94,.87),bay);
      landscape*=mix(vec3(1.83,1.28,.82),vec3(.37,.83,1.18),orientation);
      landscape*=mix(.66,1.32,batch);
      totalEmissiveRadiance += openPane*detail*
        (mix(vec3(.23,.26,.29),vec3(.34,.25,.16),blinds)*blind*(.08+.13*slat)+vec3(.015,.013,.009)*recess);
      landscape *= mix(1.,tinting*(1.-.72*blind),detail);
      float snow = 1.-smoothstep(-.18,.08,ray.y);
      diffuseColor.rgb *= mix(1.,paneShade,detail) * (.58+.46*recess-.32*drape)*openPane;
      totalEmissiveRadiance += vec3(.06,.12,.17) * (.24*snow+.37*grazing) *
        (1.-uWindowNight) * openPane * mix(.53,1.,lit);
      totalEmissiveRadiance += (1.-uWindowNight)*openPane*landscape*vec3(.58,.72,.84)*
         (.41+lit*.52+.6*grazing);
      totalEmissiveRadiance += vec3(1.,.55,.23) * interior * openPane *
        mix(.164+.153*bay, 1.45, uWindowNight) * mix(.07,1.,smoothstep(.31,.67,lit))*(1.62-1.19*orientation);
      `).replace('#include <opaque_fragment>',`
        // The field view already supplies the reflected snow. Attenuate
        // the global IBL here instead of adding the same horizon twice.
        vec3 transmitted=totalEmissiveRadiance+
          mix(vec3(.012,.019,.031),vec3(.049,.052,.059),lit)*openPane;
        outgoingLight=mix(outgoingLight,transmitted,detail*(.82-.26*grazing));
        ${cafe?`
          vec2 insideDir=vec2(dot(viewW,tangentW),viewW.y)/max(.115,dot(viewW,paneN));
          vec3 roomLight=cafeRoom(vMapUv,insideDir);
          float interiorLight=mix(.53,1.36,uWindowNight);
          // The shallow-angle pane reflects more of the plaza. Light
          // from the bar still reaches a viewer looking straight in.
          vec3 glint=landscape*(.27+.57*grazing)*(1.-uWindowNight);
          vec3 roomImage=roomLight*interiorLight*(1.-.83*grazing);
          float frost=1.-smoothstep(.012,.088,mullion);
          vec3 view=glint+roomImage*vec3(.93,.89,.86)+.064*frost;
          float ready=step(128.,float(textureSize(map,0).x));
          outgoingLight=mix(outgoingLight,view,detail*.91*ready);
        `:''}
        #include <opaque_fragment>`);
  };
}

// Snow and painted steel share a draw. Mask by the artist-authored vertex pigment.
export function finish(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = shader => {
    // Tint the safety fascia per machinery bay.
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      // The rail has a solid depth caster and an antialiased colour
      // sweep. Collapse just the marked triangles in this colour shader.
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        if(color.r<0.)transformed=vec3(0.);
      #endif
      #if defined(USE_INSTANCING) && (defined(USE_COLOR) || defined(USE_COLOR_ALPHA))
        float bay = fract(abs(instanceMatrix[3].x*.773+instanceMatrix[3].z*.59));
        if (color.r>.43 && color.g<.084 && color.b<.092) {
          if (bay<.33) vColor.rgb = vec3(.028,.17,.26);
          else if (bay>.62) vColor.rgb = vec3(.77,.24,.027);
        }
      #endif
    `);
    shader.uniforms.uRoofGrain = {value: getTileableNoiseLUT()};
    shader.fragmentShader = 'uniform sampler2D uRoofGrain;\n' + shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float snowCover = smoothstep(.62,.76,min(diffuseColor.r, diffuseColor.b));
      vec2 drift = texture2D(uRoofGrain, vTlWorldPos.xz*vec2(.075,.046)).rg;
      float powder = texture2D(uRoofGrain, vTlWorldPos.xz*1.2).r;
      float driftLine = texture2D(uRoofGrain,vTlWorldPos.xz*vec2(.25,.047)+drift*.046).b;
      float ageing = texture2D(uRoofGrain,vTlWorldPos.xz*.13+vTlWorldPos.y*.04).r;
      diffuseColor.rgb *= mix(.79+.29*ageing,1.,snowCover);
      diffuseColor.rgb *= 1.+snowCover*(.38*(drift.y-.48)+.21*(powder-.5)+.31*(driftLine-.49));
      roughnessFactor = mix(roughnessFactor, .76+.22*drift.x, snowCover);
      `);
  };
}

export class ResortArchitecture {
  readonly reflections=new WindowNeighbours();
  private readonly wood = cladding(false);
  private readonly masonry = cladding(true);
  private readonly night = { value: 0 };
  private readonly shared = new Map<string, THREE.MeshStandardMaterial>();

  get bayGlass(){return this.shared.get('AlpineGlass')!;}

  public setNightFactor(value: number) {
    this.night.value = THREE.MathUtils.smoothstep(value, .12, .85);
  }

  public prepare(...templates: THREE.Group[]) {
    for (const template of templates) template.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const mat = child.material as THREE.MeshStandardMaterial;
      if (this.shared.has(mat.name)) {
        child.material = this.shared.get(mat.name)!;
        return;
      }
      if (mat.name === 'AlpineCedar') Object.assign(mat, this.wood);
      if (mat.name === 'AlpineMasonry') Object.assign(mat, this.masonry);
      if (mat.name === 'AlpineFinish') finish(mat);
      if (mat.name === 'AlpineGlass') glazing(mat, this.night,this.reflections,true);
      this.shared.set(mat.name, mat);
    });
  }

  /** Apply metric UVs to the bespoke hand-built hotel and museum wings. */
  public decorate(root: THREE.Group, mats: Record<string, THREE.Material>) {
    finish(mats.snowCap as THREE.MeshStandardMaterial);
    const timber = [mats.timberWarm, mats.timberDark, mats.museumBrown, mats.woodDeck];
    const stone = [mats.stonePlinth, mats.brickRed];
    for (const m of timber) Object.assign(m, this.wood);
    for (const m of stone) Object.assign(m, this.masonry);
    for (const m of [mats.glassWarm, mats.glassTeal,mats.coffeeRoom]) {
      if(m)glazing(m as THREE.MeshStandardMaterial, this.night,this.reflections);
    }
    root.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      if (![...timber,...stone].includes(child.material)) return;
      const geo = child.geometry as THREE.BufferGeometry;
      const { position: p, normal: n, uv } = geo.attributes;
      for (let i = 0; i < p.count; i++) {
        uv.setXY(i, Math.abs(n.getX(i)) > .65 ? p.getZ(i) : p.getX(i),
          Math.abs(n.getY(i)) > .65 ? p.getZ(i) : p.getY(i));
      }
      child.receiveShadow = true;
    });
  }
}

/** Merge only rigid siblings. Signs, balloons, world transforms and visibility groups stay independent. */
export function batchBuildings(root: THREE.Group) {
  const runs = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of root.children) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
    const list = runs.get(child.material) ?? [];
    list.push(child);
    runs.set(child.material, list);
  }
  for (const [mat, list] of runs) {
    if (list.length < 2) continue;
    const parts = list.map(child => {
      child.updateMatrix();
      const g = child.geometry as THREE.BufferGeometry;
      return (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(child.matrix);
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = list.some(child => child.castShadow);
    mesh.receiveShadow = true;
    root.remove(...list);
    root.add(mesh);
  }
}

/** A flat floor on sloping DEMs. Sample the door and both corners of each
 * facade. Foundations absorb downhill relief without editing the ski surface. */
export function foundation(
  terrain: { getBaseHeight(x: number, z: number): number },
  x: number, z: number, yaw: number, halfWidth: number, halfDepth: number, embed = .56
) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const ground = terrain.getBaseHeight(x, z);
  let floor = ground;
  for (const dz of [halfDepth, 0, -halfDepth]) {
    for (const dx of [-halfWidth, 0, halfWidth]) {
      const h = terrain.getBaseHeight(x + dx*cos + dz*sin, z - dx*sin + dz*cos);
      floor = Math.max(floor, h - (dx === 0 && dz > 0 ? Math.min(.08, embed) : embed));
    }
  }
  return floor;
}

export function terminalFloor(
  terrain: Parameters<typeof foundation>[0], x: number, z: number, yaw: number, scale: number
) {
  // Cover the full platform, including the side galleries beyond the
  // cable guides. Rope controls and terminal trim use the same elevation.
  const c=Math.cos(yaw),s=Math.sin(yaw);
  let floor=foundation(terrain,x,z,yaw,5.2*scale,10.3*scale,-.14);
  for(let i=-4;i<=4;i++)for(let j=-6;j<=6;j++){
    const u=i*1.675*scale,t=j*1.7*scale;
    floor=Math.max(floor,terrain.getBaseHeight(x+c*u+s*t,z+c*t-s*u)-.11*scale);
  }
  return floor;
}
