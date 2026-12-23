import { dyedCloth, hang, pockets, ripstop, waistDarts, gusset } from './ShellFabric';
import { snowBounce, terrainLightUniforms } from './TerrainLighting';
import { tailor } from './Tailor';
import { winterLight, winterGLSL } from './EnvReflections';
import * as THREE from 'three';
import type { ClothFolds } from './ClothFolds';
import type { VisorView } from './VisorView';
import { getTileableNoiseLUT } from './TerrainField';
import { parka, webbingOcclusion } from './Parka';

const restPieces = ['ProSkiHelmet', 'WinterNeckGaiter', 'GoggleStrap', 'GoggleFoam', 'GoggleLens'];

/** Both existing outfits use the same bind space. Keep a single copy of each
 * accessory on the GPU and reuse the existing depth and skinning passes. */
export function fitRiderKit(kit: THREE.Group, skier: THREE.Object3D, boarder: THREE.Object3D) {
  for (const name of restPieces) {
    const part = kit.getObjectByName(name) as THREE.Mesh;
    const geo = part.geometry;
    const positions = geo.attributes.position;
    const joints = new Uint16Array(positions.count * 4);
    const weights = new Float32Array(positions.count * 4);
    const ski = skier.getObjectByName(name) as THREE.SkinnedMesh;
    const board = boarder.getObjectByName(name) as THREE.SkinnedMesh;
    const boneIndex = (suffix: string) => {
      const idx = ski.skeleton.bones.findIndex(b => b.name.endsWith(suffix));
      if (idx < 0 || !board.skeleton.bones[idx]?.name.endsWith(suffix)) throw new Error('Unexpected rider skeleton');
      return idx;
    };
    const head = boneIndex('Head'), neck = boneIndex('Neck'), chest = boneIndex('Spine2');
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i);
      if(name==='WinterNeckGaiter'){
        const tuck=1-THREE.MathUtils.smoothstep(y,1.50,1.582);
        positions.setZ(i,positions.getZ(i)*(1-.32*tuck)+.015*tuck);
      }
      const upper = name === 'WinterNeckGaiter' ? THREE.MathUtils.smoothstep(y, 1.52, 1.605) : 1;
      const lower = name === 'WinterNeckGaiter' ? 1 - THREE.MathUtils.smoothstep(y, 1.47, 1.545) : 0;
      joints[i*4] = head;
      joints[i*4+1] = neck;
      joints[i*4+2] = chest;
      weights[i*4] = upper;
      weights[i*4+1] = (1-upper)*(1-lower);
      weights[i*4+2] = (1-upper)*lower;
    }
    if(name==='WinterNeckGaiter')geo.computeVertexNormals();
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    for (const dst of [ski, board]) {
      dst.geometry = geo;
      if (name !== 'ProSkiHelmet' && name !== 'GoggleLens') {
        const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.82});
        material.name = name;
        dst.material = material;
      }
    }
  }
  for (const body of [skier,boarder]) {
    let coat: ReturnType<typeof parka> | undefined;
    const shellParts:THREE.SkinnedMesh[]=[];
    const remove: THREE.Object3D[]=[];
    body.traverse(obj=>{
      if (!(obj instanceof THREE.SkinnedMesh)) return;
      const name=(obj.material as THREE.Material).name;
      // The imported snowboard boot and parka share an accent material.
      // Separate them before deriving either the colour or depth shader:
      // the instep must only receive the foot bones, never the hem lift.
      if(name==='Mat_JacketAccent' && obj.parent?.name==='ChunkySnowBoots'){
        const lacing=(obj.material as THREE.Material).clone();
        lacing.name='BootLacing';
        obj.material=lacing;
      } else if(name==='Mat_FaceSkin'){
        const geo=(kit.getObjectByName('AlpineCheek') as THREE.Mesh).geometry;
        const head=obj.skeleton.bones.findIndex(b=>b.name.endsWith('Head'));
        if(head<0)throw Error('Missing head joint');
        const count=geo.attributes.position.count;
        const ids=new Uint16Array(count*4),w=new Float32Array(count*4);
        for(let i=0;i<count;i++){ids[i*4]=head;w[i*4]=1;}
        geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
        geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(w,4));
        obj.geometry=geo;
        obj.material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
        obj.material.name='Mat_FaceSkin';
      } else if (obj.name.includes('EarPad') || (name==='Mat_JacketAccent' &&
        (obj.parent?.name==='BaggySnowCargoPants'||obj.parent?.name.includes('SnowMitten')))) {
        remove.push(obj);
      } else if(obj.parent?.name==='LooseSnowParka' && name.startsWith('Mat_Jacket')){
        coat??=parka(obj.skeleton,body===boarder);
        obj.geometry=coat[name as 'Mat_JacketPrimary'|'Mat_JacketSecondary'|'Mat_JacketAccent'];
        shellParts.push(obj);
      } else if (name==='Mat_SnowPants') {
        obj.geometry=tailor(obj.skeleton,body===boarder);
      }
    });
    if (!coat) throw Error('Missing rider parka');
    const shell=shellParts[0],strap=kit.getObjectByName('ShoulderHarness') as THREE.Mesh;
    const harness=new THREE.SkinnedMesh(coat.fitHarness(strap.geometry),
      new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84}));
    webbingOcclusion(coat.Mat_JacketPrimary,harness.geometry);
    harness.name='ShoulderHarness';
    harness.material.name='ShoulderWebbing';
    harness.bind(shell.skeleton,shell.bindMatrix);
    shell.parent!.add(harness);
    remove.forEach(part=>part.removeFromParent());
  }
  // Replace the open fingers with closed grips fixed to each pole pivot.
  const hands = skier.getObjectByName('FaceAndGloves');
  for (const child of hands?.children.slice() ?? []) {
    if (((child as THREE.Mesh).material as THREE.Material)?.name === 'Mat_BootsGloves') child.removeFromParent();
  }
  skier.getObjectByName('ChunkySnowBoots')?.removeFromParent();
  fitGloves(kit,boarder);
  return kit.getObjectByName('pack_main')!;
}

function fitGloves(kit:THREE.Group,boarder:THREE.Object3D){
  boarder.traverse(obj => {
    if (!(obj instanceof THREE.SkinnedMesh) || !obj.name.includes('SnowMitten')) return;
    if ((obj.material as THREE.Material).name !== 'Mat_BootsGloves') return;
    obj.geometry.computeBoundingBox();
    const left = obj.geometry.boundingBox!.max.x < 0;
    const src = kit.getObjectByName(left ? 'GloveL' : 'GloveR') as THREE.Mesh;
    const geo = src.geometry;
    const suffix=left?'LeftHand':'RightHand';
    const joint = obj.skeleton.bones.findIndex(b => b.name.endsWith(suffix));
    const fingers=['Index1','Middle1','Ring1','Pinky1'].map(name=>
      obj.skeleton.bones.findIndex(b=>b.name.endsWith(suffix+name)));
    if (joint < 0) return;
    const n = geo.attributes.position.count;
    const digit=geo.attributes._digit;
    const indices = new Uint16Array(n*4);
    const weights = new Float32Array(n*4);
    for (let i=0; i<n; i++) {
      const x=Math.abs(geo.attributes.position.getX(i));
      const z=geo.attributes.position.getZ(i);
      // The sewn seam follows its own finger even where the webbing
      // and the adjacent fingertip overlap along the glove's short axis.
      const id=digit?digit.getX(i)-1:THREE.MathUtils.clamp(Math.round((z-.014)/.025),0,3);
      // Narrow each padded finger about its own axis. Ease the gusset
      // open beyond the palm, retaining the sewn joints and finger bones.
      if(digit){
        const p=geo.attributes.position;
        const t=THREE.MathUtils.smoothstep(x,.744,.793);
        if(id>=0){
          const axis=.014+.0251*id;
          p.setXYZ(i,(left?-1:1)*(x+t*(.016-.002*id)),p.getY(i)+t*(.005-.003*id),
            z+.006*(id-1.5)*t-.215*(z-axis));
        }else if(x>.738)p.setX(i,(left?-1:1)*(.738+(x-.738)*.76));
      }
      const finger=fingers[id]??-1;
      const curl=finger<0?0:THREE.MathUtils.smoothstep(x,.746-.001*id,.779-.002*id)
        *(digit?1:THREE.MathUtils.smoothstep(z,-.002,.011));
      indices[i*4]=joint;
      indices[i*4+1]=finger<0?joint:finger;
      weights[i*4]=1-curl;
      weights[i*4+1]=curl;
    }
    geo.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    geo.computeVertexNormals();
    obj.geometry = geo;
    obj.material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68});
    obj.material.name = 'WinterMitten';
  });
}

/** The clamp, sole and shell are in one coloured primitive. Vary the BRDF
 * in the material; separate batches for the individual buckles are costly. */
export function finishEquipment(m:THREE.MeshStandardMaterial) {
  const glove=m.name.startsWith('GloveGrip');
  if(m.name==='PackPrimary'||m.name==='Webbing'){
    m.roughness=m.name==='Webbing'?.67:.57;
    m.customProgramCacheKey=()=>'woven-pack';
    m.onBeforeCompile=s=>{
      snowBounce(s);
      s.vertexShader='varying vec3 vPod;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vPod=position;');
      s.fragmentShader='varying vec3 vPod;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 fabric=vec2(vPod.x+.62*vPod.z,vPod.y)*192.;
        float aa=1.-smoothstep(.21,.75,max(fwidth(fabric.x),fwidth(fabric.y)));
        vec2 cord=smoothstep(vec2(.31),vec2(.48),abs(fract(fabric)-.5));
        float grid=aa*(max(cord.x,cord.y)-.25);
        float rim=1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.);
        float fibre=.75+.25*sin(dot(vPod,vec3(81.,142.,37.)));
        diffuseColor.rgb=diffuseColor.rgb*(1.12+.23*grid)
          +vec3(.017,.021,.028)*fibre*(.37+1.68*rim*rim);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=.19*grid+.07*fibre;
      `);
    };
    return;
  }
  if(!glove&&m.name!=='BootShell')return;
  m.roughness=glove?.78:.53;
  m.envMapIntensity=glove?.25:.53;
  m.customProgramCacheKey=()=>glove?'palm-grain':'boot-cam';
  m.onBeforeCompile=shader=>{
    snowBounce(shader);
    shader.vertexShader='varying vec3 vGear;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vGear=position;');
    shader.fragmentShader='varying vec3 vGear;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float gearFade=1.-smoothstep(.7,3.75,length(vViewPosition));
        vec3 cell=fract(floor(vGear*442.)*.1031);
        cell+=dot(cell,cell.yzx+31.32);
        float grain=fract((cell.x+cell.y)*cell.z);
        diffuseColor.rgb*=1.+(grain-.5)*gearFade*${glove?'.34':'.13'};
        float alloy=smoothstep(.084,.20,diffuseColor.g)*step(diffuseColor.r,diffuseColor.b);
        ${glove?'':`
          // Scuffed cast housing and fine machining on the wire bails.
          // Let the heel lever and the four over-centre cams catch light.
          float brushed=cos(1360.*vGear.y)*(1.-smoothstep(.0006,.0027,fwidth(vGear.y)));
          diffuseColor.rgb*=1.+alloy*gearFade*(.26*brushed+.21*(grain-.5));
          float clump=.25*sin(vGear.z*74.+sin(vGear.x*102.)*1.7)+.22*cos(vGear.x*123.-vGear.y*73.);
          float kicked=(1.-smoothstep(.018,.061,vGear.y))*
            smoothstep(.32,.84,grain*.54+clump);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.67,.79),.43*kicked*gearFade);
        `}`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=.13*(grain-.5)*gearFade-${glove?'.16':'.25'}*alloy;`)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor+=.62*alloy;`);
  };
}

export function surfaceKind(name: string) {
  if (name==='WinterMitten') return 'mitt';
  if (name==='Mat_FaceSkin') return 'skin';
  if (name==='Mat_HelmetShell') return 'helmet';
  if (name==='ShoulderWebbing') return 'webbing';
  if (name==='GoggleStrap') return 'tape';
  if (name.includes('GoggleLens')) return 'mirror';
  if (name === 'WinterNeckGaiter') return 'knit';
  if (name.includes('JacketPrimary')) return 'shell';
  if (name.includes('JacketAccent')||name.includes('JacketSecondary')) return 'trim';
  if (name.includes('SnowPants')) return 'pants';
  return '';
}

/** Fabric coordinates are anchored in bind space, so seams move with the skin.
 * The lens uses the existing environment radiance and a directional two-tone
 * coating. Only desktop close-ups need a live goggle view. */
export function riderSurface(shader: THREE.WebGLProgramParametersWithUniforms, kind: string, motion: THREE.IUniform<THREE.Vector4>, load:THREE.IUniform<THREE.Vector4>, hemOffsets:THREE.IUniform<Float32Array>,sleeves:THREE.IUniform<THREE.Vector4>,folds:ClothFolds,visor?:VisorView) {
  if (!kind) return;
  if(kind!=='mirror')snowBounce(shader);
  if(kind==='mitt'){
    const decl='varying vec3 vGlove;\n';
    shader.vertexShader=decl+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vGlove=position-vec3(0.,1.47,.052);');
    shader.fragmentShader=decl+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 cut=vec2(abs(vGlove.x)+.63*vGlove.y,vGlove.z-.41*vGlove.y);
      float aa=1.-smoothstep(.0012,.005,length(fwidth(cut)));
      float hide=smoothstep(.006,.065,diffuseColor.r-diffuseColor.b);
      float grain=fract(sin(dot(floor(cut*655.),vec2(74.412,54.172)))*1449.17)-.5;
      float weave=sin(1332.*cut.x)*cos(1408.*cut.y);
      diffuseColor.rgb*=1.+aa*mix(.104*weave,.51*grain,hide);
      diffuseColor.rgb+=vec3(.016,.018,.023)*(1.-hide)*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=.16-.29*hide+.18*aa*grain;`);
    return;
  }
  if(kind==='skin'||kind==='helmet'||kind==='tape'||kind==='webbing'){
    if(kind==='webbing'){
      shader.uniforms.uTabs=folds.tabs;
      shader.uniforms.uLoad=motion;
      shader.uniforms.uArmMotion=sleeves;
      shader.uniforms.uBend=load;
      shader.vertexShader=waistDarts+'attribute float _tail; uniform vec4 uLoad,uArmMotion,uTabs,uBend;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          float frontStrap=(1.-smoothstep(-.082,.016,position.z))*smoothstep(1.08,1.17,position.y)
            *(1.-smoothstep(1.46,1.55,position.y));
          transformed.xz+=normalize(position.xz+vec2(0.,-.023))*waistDart(position,uLoad,uBend);
          float chestWeb=1.-smoothstep(.025,.14,abs(position.x));
          float lift=mix(uArmMotion.z,uArmMotion.w,smoothstep(-.125,.125,position.x));
          float motion=sin(10.41*uLoad.x+position.x*5.1+uLoad.z)*.54+
            sin(7.33*uLoad.x-position.y*4.1)*.46;
          float slack=frontStrap*(.19+.62*uLoad.y+.19*abs(lift));
          transformed.y+=slack*(.022*lift+.009*motion+chestWeb*(.014*motion-.018*uLoad.w));
          transformed.z-=slack*(.002+.004*abs(lift)+.004*chestWeb*(1.+motion));
          transformed.x+=frontStrap*.0052*uLoad.z;
          if(_tail>0.){
            vec2 swing=position.x<0.?uTabs.xy:uTabs.zw;
            float reach=_tail*(position.x<0.?.0735:.101);
            float azimuth=swing.x*(.68+.32*_tail);
            float liftAngle=swing.y*(.62+.38*_tail);
            transformed+=reach*vec3(sin(azimuth)*cos(liftAngle),
              1.-cos(liftAngle)*cos(azimuth),-sin(liftAngle));
          }
        `);
    }
    // Bind-space wear follows the head. Keep the soft ear pads out of the
    // varnish lobe even though the shell and pads share a single draw.
    shader.uniforms.uFinish={value:getTileableNoiseLUT()};
    const decl='varying vec3 vRestHead;\n';
    shader.vertexShader = decl+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRestHead=position-vec3(0.,1.702,.009);');
    shader.fragmentShader = decl+'uniform sampler2D uFinish;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=vRestHead.xy+vec2(.74,-.46)*vRestHead.z;
        float fade=1.-smoothstep(1.65,5.65,length(vViewPosition));
        vec3 grain=texture2D(uFinish,p*24.1).rgb-.5;
        vec3 wear=texture2D(uFinish,p*vec2(1.88,4.21)+.28).rgb-.5;
        ${kind==='helmet'?`
          float pad=1.-smoothstep(-.035,-.016,vRestHead.y);
          float marks=smoothstep(.34,.47,wear.r+.2*grain.g)*fade;
          diffuseColor.rgb*=1.+fade*(grain.r*.23+.12*wear.r)+.28*marks;
          diffuseColor.rgb+=pad*vec3(.004,.005,.007)*(1.+grain.g*.78);
        `:kind==='skin'?`
          float flush=smoothstep(-.107,-.063,vRestHead.y);
          diffuseColor.rgb*=vec3(1.06,.984,.97)+vec3(.037,-.04,-.047)*flush;
          float blush=(1.-smoothstep(.014,.032,abs(vRestHead.x)))*smoothstep(-.099,-.083,vRestHead.y);
          diffuseColor.rgb*=1.+(.114*grain.r+.178*wear.g)*fade;
          diffuseColor.rgb+=vec3(.056,.012,.008)*blush*(.84+.42*wear.r);
        `:`
          float rib=cos(p.y*2540.)*(1.-smoothstep(.0005,.0023,fwidth(p.y)));
          diffuseColor.rgb*=1.+fade*(.33*grain.g+.16*wear.r+.14*rib);
        `}`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.19*grain.g*fade+.11*wear.g${kind==='helmet'?'+pad*.47+.14*marks':''},.29,.94);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+grain*fade*${kind==='skin'?'.044':kind==='helmet'?'(.041+.091*pad)':'.13'});`);
    if(kind==='helmet')shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-.97*pad;
      #endif`);
    return;
  }
  if (kind === 'mirror') {
    shader.uniforms.uWinter = { value:winterLight() };
    shader.uniforms.uVisorDEM=terrainLightUniforms.uTlHeight;
    shader.uniforms.uVisorBounds=terrainLightUniforms.uTlBounds;
    // One ray per lens vertex, in the local DEM's metric frame. Recover
    // slopes from the four height taps we already need for interpolation.
    const decl='varying vec4 vVisor; varying vec2 vMirror;\n';
    shader.vertexShader = decl+`
      uniform highp sampler2D uVisorDEM;
      uniform vec4 uVisorBounds;
      vec3 visorPoint(vec2 uv) {
        ivec2 end=textureSize(uVisorDEM,0)-1;
        vec2 cell=clamp(uv,0.,.99999)*vec2(end);
        ivec2 p=ivec2(cell);
        vec2 f=fract(cell);
        float a=texelFetch(uVisorDEM,p,0).r;
        float b=texelFetch(uVisorDEM,p+ivec2(1,0),0).r;
        float c=texelFetch(uVisorDEM,p+ivec2(0,1),0).r;
        float d=texelFetch(uVisorDEM,p+ivec2(1),0).r;
        vec2 rows=mix(vec2(a,c),vec2(b,d),f.x);
        return vec3(mix(rows.x,rows.y,f.y),
          vec2(mix(a-b,c-d,f.y),rows.x-rows.y)*vec2(end)/uVisorBounds.zw);
      }
    ` + shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 origin = (modelMatrix*vec4(transformed,1.)).xyz;
      vec3 ray = inverseTransformDirection(reflect(normalize(mvPosition.xyz),normalize(transformedNormal)),viewMatrix);
      float lensY=(position.y-1.683)*10.;
      ray.y=clamp(ray.y*.99+lensY*.39+.042,-.99,.99);
      vec2 dir = normalize(ray.xz+vec2(.0001));
      float slope=ray.y/max(length(ray.xz),.08);
      float summit=-.54,r=2.8,hit=0.,lastR=0.,gap=1.65;
      vec2 grade=vec2(0.);
      for (int i=0;i<17;i++) {
        vec2 uv = (origin.xz+dir*r-uVisorBounds.xy)/uVisorBounds.zw;
        if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.))))break;
        vec3 land=visorPoint(uv);
        float incline=(land.x-origin.y)/r;
        summit=max(summit,incline);
        float nextGap=(slope-incline)*r;
        if(nextGap<0. && hit==0.){
          hit=mix(lastR,r,gap/max(.001,gap-nextGap));
          grade=land.yz;
        }
        gap=nextGap;
        lastR=r;
        r*=1.59;
      }
      // Inverse distance interpolates smoothly at the horizon.
      vVisor=vec4(lensY,summit,hit>0.?1./max(.72,hit):.00028,position.x*9.);
      vMirror=grade;
    `);
    const projected=visor?`
      uniform sampler2D uVisorView;
      uniform sampler2D uVisorTracks;
      uniform sampler2D uVisorPowder;
      uniform mat4 uVisorRay;
      uniform float uVisorWeight;
    `:'';
    if(visor)Object.assign(shader.uniforms,visor.uniforms);
    shader.fragmentShader = projected + winterGLSL + decl + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 viewRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      // A second, steeper curvature in the vertical plane produces a toric reflection.
      viewRay.y = clamp(viewRay.y*.99 + vVisor.x*.39 + .042, -.99,.99);
      vec2 dir = normalize(viewRay.xz+vec2(.0001));
      float slope = viewRay.y/max(length(viewRay.xz),.08);
      float horizon = slope-vVisor.y;
      vec3 sky = winterRadiance(vec3(dir.x,winterSkyY(viewRay.y),dir.y));
      float hit=1./max(.00028,vVisor.z);
      vec2 sampleUv = (vTlWorldPos.xz+dir*hit-uTlBounds.xy)/uTlBounds.zw;
      float lit = texture2D(uTlSunVis,sampleUv).r;
      float facingSlope=dot(vMirror.xy,dir);
      float catchLight=clamp(.94+dot(vMirror.xy,vec2(.43,.76))-.23*abs(facingSlope),.45,1.13);
      float aerial=smoothstep(95.,1380.,hit);
      vec3 snow = mix(vec3(.124,.18,.282),vec3(.52,.62,.74),lit*catchLight);
      snow=mix(snow,vec3(.189,.256,.327),.48*aerial);
      // Use ambient sky above the local horizon. The field below it
      // follows this run, with haze and shadows at the first intersection.
      ${visor?`
        // The shoulder and crossing marks share the piste's coordinates.
        // Resolve the imprint in world space before the coating changes hue.
        vec2 foot=vTlWorldPos.xz+dir*hit;
        vec2 track=mat2(.882,.471,-.471,.882)*foot;
        float line=texture2D(uVisorTracks,track*.024).g-.502;
        vec3 rough=texture2D(uVisorPowder,track*.245+vec2(.046,.12)).rgb-.5;
        float grain=rough.b*.47+dot(rough.rg,vec2(.61,-.45));
        snow*=1.+(1.-smoothstep(19.,110.,hit))*clamp(line*1.45+grain,-.37,.26);
      `:''}
      vec3 land=mix(snow,snow*vec3(.29,.34,.42),smoothstep(-.17,.01,horizon));
      float feather=.005+min(.046,fwidth(horizon));
      vec3 field=mix(land,sky*1.43,smoothstep(-feather,feather,horizon));
      ${visor?`
        if(uVisorWeight>0.){
          vec4 clip=uVisorRay*vec4(viewRay,0.);
          vec2 uv=clip.xy/max(.0001,clip.w);
          float border=1.-smoothstep(.73,.992,max(abs(uv.x),abs(uv.y)));
          vec4 realView=texture2D(uVisorView,uv*.5+.5);
          field=mix(field,realView.rgb+field*(1.-realView.a),border*uVisorWeight);
        }
      `:''}
      float mu=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float rim=(1.-mu)*(1.-mu);
      // Two interfering rays of the coating, sampled at three wavelengths.
      // Keep the selected lens colour as the base absorption spectrum.
      float film=335.+33.*vVisor.x+18.*vVisor.w*vVisor.w;
      float opticalPath=2.*film*sqrt(1.46*1.46-1.+mu*mu);
      vec3 fringe=.5+.5*cos(opticalPath*vec3(.00990,.01152,.01351)+.39);
      float facing=smoothstep(-.45,.77,viewRay.y);
      vec3 tint=diffuseColor.rgb;
      vec3 coat=tint*mix(.47,1.61,facing)*(.54+.76*fringe)+vec3(.014,.008,.013);
      coat+=vec3(.03,.021,.084)*(1.-smoothstep(-.54,.09,vVisor.x));
      coat=mix(coat,vec3(.074,.099,.24),rim*.59+smoothstep(.4,.98,viewRay.y)*.46);
      float exposure=clamp(.203+dot(outgoingLight,vec3(.28,.49,.23))*.67,.084,1.84);
      outgoingLight=(coat*(.027+2.64*field.g)+(.048+rim*.24)*field)*exposure
        +min(outgoingLight,vec3(2.))*.017+rim*vec3(.074,.081,.129)*exposure;
      #include <opaque_fragment>`);
    return;
  }
  shader.uniforms.uFlex=load;
  const declaration = 'varying vec3 vTailor; uniform vec4 uFlex;\n';
  shader.vertexShader = declaration + shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vTailor = position;');
  if(kind==='shell'||kind==='pants'){
    // Blending the normal matrices alone assumes constant weights.
    // At the cuff and elbow, the change of weights along the limb is
    // comparable to the change of position. Apply the Jacobian cofactor
    // to preserve a smooth tangent plane across the join. No derivatives
    // or extra material samples in the fragment pass.
    const axis=kind==='pants'?'jy':'jx';
    shader.vertexShader='attribute vec4 seamSlope;\n'+shader.vertexShader.replace(
      '#include <skinnormal_vertex>',THREE.ShaderChunk.skinnormal_vertex.replace(
        'objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;',`
        vec3 jx=skinMatrix[0].xyz,jy=skinMatrix[1].xyz,jz=skinMatrix[2].xyz;
        vec3 rotated=mat3(skinMatrix)*objectNormal;
        if(dot(seamSlope.xyz,seamSlope.xyz)>.000001){
          vec4 v=vec4(position,1.);
          vec3 d=(boneMatW*v).xyz;
          ${axis}+=16.*(seamSlope.x*((boneMatX*v).xyz-d)
                        +seamSlope.y*((boneMatY*v).xyz-d)
                        +seamSlope.z*((boneMatZ*v).xyz-d));
          vec3 slope=cross(jy,jz)*objectNormal.x+cross(jz,jx)*objectNormal.y+cross(jx,jy)*objectNormal.z;
          float blend=smoothstep(.002,.065,length(seamSlope.xyz))*.87;
          vec3 unitSlope=slope*inversesqrt(max(.0000001,dot(slope,slope)));
          rotated=mix(rotated,unitSlope*length(rotated),blend);
        }
        objectNormal=rotated;`));
  }
  if(kind==='shell'||kind==='trim'||kind==='pants'){
    shader.uniforms.uFolds=kind==='pants'?folds.legs:folds.sleeves;
    shader.uniforms.uSlip=folds.slip;
    shader.vertexShader=`
      uniform vec4 uFolds[24];
      uniform vec4 uSlip;
      // Roots pinch towards the seam while the two outward rolls
      // separate on the flanks. Include hysteresis of the gathered panel.
      ${gusset}
      float drapeRing(float coordinate,int start,vec2 bend){
        float t=clamp(coordinate*11.,0.,11.);
        int j=min(int(t),10);
        float x=t-float(j),y=1.-x;
        // A cubic B-spline along the sleeve, then a smooth partition
        // around it. There is no preferred seam at the UV wrap.
        vec4 row=(uFolds[start+max(0,j-1)]*(y*y*y)
                 +uFolds[start+j]*(4.-6.*x*x+3.*x*x*x)
                 +uFolds[start+j+1]*(4.-6.*y*y+3.*y*y*y)
                 +uFolds[start+min(11,j+2)]*(x*x*x))/6.;
        vec4 facing=max(vec4(bend,-bend),vec4(0.));
        return dot(row,facing*facing)*smoothstep(0.,.8,min(t,11.-t));
      }
    `+shader.vertexShader;
  }
  // A pressed seam makes a narrow hollow between unequal rounded lips.
  // Resolve its finer shape across each triangle, in metres, so a fold
  // can travel through the mesh without changing the cut or the UV seams.
  if(kind==='shell'||kind==='pants'){
    shader.vertexShader='varying vec4 vGather;\n'+shader.vertexShader;
    shader.fragmentShader=`
      varying vec4 vGather;
      float fineGather(float bias){
        // The narrow pinches migrate in opposite directions as the
        // joint closes. The broader rolls already move the silhouette.
        float h=vGather.x+.016*bias;
        float drag=vGather.w;
        float s=vGather.y;
        vec2 d=vec2(h+.047-.031*s*s+drag*(.7+.48*s),
                    h-.062+.023*s-.016*s*s-drag*(.9-.63*s));
        vec4 z=vec4(d.x,d.x-.014,d.y,d.y+.019)*vec4(126.,93.,112.,81.);
        float pleat=dot(exp(-z*z),vec4(-.0052,.0041,-.0046,.0061));
        return pleat*vGather.z*(1.-smoothstep(.009,.027,fwidth(h)));
      }
    `+shader.fragmentShader;
  }
  if (kind === 'shell'||kind==='trim') {
    shader.uniforms.uParka = motion;
    shader.uniforms.uHemOffsets=hemOffsets;
    shader.uniforms.uShin=folds.knee;
    shader.uniforms.uSleeves=sleeves;
    shader.uniforms.uElbowPlane=folds.elbowPlane;
    // A woven shell uses one packed wrinkle map. The arm compresses on the
    // inside of the elbow and opens on the other side as each joint moves.
    // Carry local displacement through skinning. A sliding fold needs its
    // lighting to travel with it, including when the sun is behind the skier.
    shader.uniforms.uPack=folds.pack;
    shader.fragmentShader='varying vec3 vDrape;\n'+shader.fragmentShader;
    const maps=THREE.ShaderChunk.normal_fragment_maps.replace(
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
      `vec2 shellUv=vNormalMapUv;
       float flexZone=smoothstep(.29,.43,arm)*(1.-smoothstep(.47,.63,arm));
       shellUv+=vDrape.xy*vec2(.38,1.);
       shellUv.y+=.056*flexZone*bend*clamp((vTailor.z-.05)*10.,-1.,1.);
       shellUv.x+=.014*sin(vTailor.y*28.+vTailor.z*13.)*(.5+flexZone);
       vec3 roll=texture2D(normalMap,shellUv).rgb;
       vec2 tilt=(roll.xy*2.-1.)*(.94-.27*flexZone+.14*crease);
       vec3 mapN=vec3(tilt,sqrt(max(.12,1.-dot(tilt,tilt))));
       float fine=fineGather(dot(roll.rg,vec2(.62,-.57)));
       float height=vDrape.x+fine;
       diffuseColor.rgb*=(.46+.54*roll.b)*clamp(1.+height*(13.+10.*flexZone)+fine*55.,.49,1.22);
       vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
       vec3 tx=cross(dy,normal),ty=cross(normal,dx);
       float det=dot(dx,tx);
       vec3 shift=(tx*dFdx(height)+ty*dFdy(height))*sign(det)/max(abs(det),.00000005);
       mapN.xy-=vec2(dot(tbn[0],shift),dot(tbn[1],shift))*(.88/(1.+.87*dot(shift,shift)));`);
    if(kind==='shell') shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',maps);
    shader.vertexShader = waistDarts+(kind==='shell'?'attribute float webbingShade;':'')+
      'uniform float uPack; uniform vec4 uParka, uSleeves, uElbowPlane; uniform vec2 uHemOffsets[12], uShin; varying vec3 vDrape;\n' + shader.vertexShader.replace(
      'vTailor = position;', `vTailor = position;
      float hem = 1.-smoothstep(.925,1.113,position.y);
      float arm = smoothstep(.275,.44,abs(position.x)) * (1.-smoothstep(.55,.637,abs(position.x)));
      float fold = sin(position.y*53.+position.x*18.+uParka.x*6.)*.5+
                   sin(position.z*33.+position.x*53.-uParka.x*9.)*.37;
      float breeze = mix(.27,1.,uParka.y);
      float flex = smoothstep(.05,1.26,uFlex.x);
      float backPanel = smoothstep(-.06,.13,position.z);
      vec2 motion=vec2(0.);
      if(hem>.0){
        float sector=fract(atan(position.x*.8,.023-position.z)*.15915494+1.)*12.;
        int k=int(floor(sector))%12;
        // The continuous hem passes between the moving control points.
        // Keep both its height and tangent continuous at every strap.
        float u=fract(sector),v=1.-u;
        motion=(uHemOffsets[(k+11)%12]*(v*v*v)
               +uHemOffsets[k]*(4.-6.*u*u+3.*u*u*u)
               +uHemOffsets[(k+1)%12]*(4.-6.*v*v+3.*v*v*v)
               +uHemOffsets[(k+2)%12]*(u*u*u))/6.;
      }
      float give=hem*(.001+.002*flex+.61*motion.x*(1.-.36*backPanel));
      transformed.xz += normalize(position.xz+vec2(.001)) * give;
      transformed.y -= hem*backPanel*(.008+.021*flex+.008*uFlex.y);
      float elbow = position.x<0.?uFlex.z:uFlex.w;
      float stress = arm*smoothstep(.39,1.26,elbow);
      float opening = sin(position.y*29.+position.z*14.+position.x*72.+elbow*9.);
      transformed.x += sign(position.x)*(.0025*stress*opening+.0021*arm*fold*breeze);
      float air = sin(position.x*48.+position.y*32.-position.z*13.+uParka.x*10.);
      // Both faces of the rolled hem move together. The seam normals
      // turn through 180 degrees over the first 9 mm and cannot serve
      // as wind directions for that fold.
      vec3 clothAxis=mix(normal,normalize(vec3(position.x,.00001,position.z-.023)),hem);
      transformed += clothAxis*((hem*.006+arm*.0017)*fold*breeze+stress*.0015*opening+
        .0027*air*(arm+hem)*breeze);
      // Short travelling waves lift the skirt and loose sleeve panels
      // downstream of the slower, load-driven coat motion.
      float stream=smoothstep(.34,1.,uParka.y);
      float ripple=sin(39.*position.y+17.*position.z-35.*uParka.x)
                  +.44*sin(63.*position.x+22.*uParka.x+air);
      transformed+=clothAxis*stream*ripple*(.004*arm+.006*hem);
      transformed.x += hem*clamp(uParka.z,-2.,2.)*.007;
      transformed.y += hem*(.012*uParka.w+.006*breeze*sin(uParka.x*9.+position.x*5.));
      // Creases fan from the inside elbow, while the free hem alternately
      // stretches and bunches as weight transfers over the downhill edge.
      vec2 radial=normalize(position.yz-vec2(1.464,.058)+.00001);
      vec2 plane=position.x<0.?uElbowPlane.xy:uElbowPlane.zw;
      float inside=dot(radial,plane);
      float inner=smoothstep(-.94,1.,inside);
      float seam=dot(radial,vec2(-plane.y,plane.x));
      // The inside of a joint shortens the most. Pull the insulation
      // away from the hinge and let the folds spread out on its flanks.
      float compression=arm*stress*smoothstep(.23,.98,inside);
      float ease=.93-.68*compression;
      float sleeveLoad=stress*(1.-smoothstep(.53,.624,abs(position.x)))*(.34+.82*inner);
      float belt=hem*smoothstep(.023,.114,abs(position.x))*(1.-.56*backPanel)*smoothstep(.924,.99,position.y);
      float wave=sin(uParka.x*6.4+position.x*6.)*.7+sin(uParka.x*3.21-position.z*7.)*.3;
      float drag=clamp(uParka.z,-1.7,1.7)*sin(clamp(19.*position.x,-1.57,1.57));
      float buckle=sin(position.y*66.+position.z*21.+position.x*11.+flex*5.3+drag+wave);
      float band=abs(position.x)-.445;
      vec2 lag=position.x<0.?uSleeves.xz:uSleeves.yw;
      // An elbow of radius ~85 mm draws about 17 mm off the inner
      // panel when it closes by .2 rad. A delayed part of that length
      // is stored on the forearm and released after the pole stroke.
      float gathered=smoothstep(.66,1.345,lag.x);
      float draw=clamp(elbow-1.025,-.46,.47);
      float takeUp=dot(vec3(draw,clamp(lag.x-1.025,-.46,.47),lag.y),vec3(.053,.032,.012));
      float travel=clamp(lag.x-elbow,-.34,.34)*.052+lag.y*.022;
      float bias=.042*seam*sign(position.x)-.013*inside;
      float drift=.62*wave+.38*sin(uParka.x*8.2+seam+sign(position.x)*1.7);
      float slip=position.x<0.?uSlip.x:uSlip.y;
      float registerX=band+bias+.55*travel+.016*breeze*drift+.67*(slip-.021)
        +takeUp*(.58+.64*inner+.31*seam);
      float pleat=drapeRing((registerX+.186+.04*(elbow-1.))/.36,
        position.x<0.?0:12,vec2(inside,seam));
      // Compression shortens the inner seam. Give the compressed
      // insulation room on the two flanks of the joint. The pressed
      // outer panel pulls smooth as the forearm comes up.
      float depth=.16+1.04*gathered;
      float transfer=takeUp*(.91-.56*seam*sign(position.x));
      vec3 offsets=vec3(registerX+.069-.021*gathered,
                         registerX-.083+.019*gathered-transfer,
                         registerX+.039-.023*gathered)*vec3(58.,54.,69.);
      float puff=dot(exp(-offsets*offsets),vec3(.011,.008,-.014))*depth*(.31+.69*inner);
      float windward=sin(33.*band+1.46*seam-8.1*uParka.x+wave);
      // Limit peaks on the compressed side before they kink the
      // silhouette. The elbow pocket draws cloth up from the cuff.
      float pocket=pleat*.94+puff+.0068*windward*breeze+.006*lag.y*seam;
      float billow=belt*.008*buckle+ease*arm*pocket;
      float pleating=gusset(band+.021*seam-.014*inside+.011*breeze*drift-transfer,
        seam*sign(position.x),(.18+.93*gathered)*arm*(.29+.71*inner),slip-.015);
      // One compressed line from the armpit into the back of the arm.
      float pit=smoothstep(.186,.235,abs(position.x))*(1.-smoothstep(.26,.356,abs(position.x)));
      float biasPit=position.y-1.408+.47*(abs(position.x)-.235)+.193*position.z+.013*lag.y;
      float pitSeam=max(0.,1.-abs(biasPit)*49.);
      billow+=ease*pleating-.011*compression-.011*pit*pitSeam*(.52+gathered);
      billow*=inversesqrt(1.+1310.*billow*billow);
      transformed.x+=sign(position.x)*arm*(.63*travel+.01*(gathered-.5)+.24*takeUp)*inner*ease;
      transformed.y-=arm*(.008+.008*lag.y)*(1.-inner);
      vec3 outward=mix(clothAxis,vec3(0.,radial),arm);
      transformed+=outward*billow;
      transformed.y+=hem*.74*motion.y+belt*(.009*breeze*wave+.005*drag+.004*buckle);
      // The rear panel hangs over the hips. Under load it gathers at the
      // side vents instead of following the lower spine out like a cone.
      transformed.z+=hem*backPanel*(.006*wave-.017-.016*flex+.004*drag);
      float frontHip=hem*(1.-backPanel)*smoothstep(.009,.071,abs(position.x));
      transformed.y+=hem*(1.-backPanel)*flex*.039+frontHip*(.008+.015*flex);
      transformed.z-=frontHip*(.009+.013*flex);
      ${kind==='shell'?`
        vGather=vec4(registerX+.017*seam+.012*(gathered-.5),seam*sign(position.x),
          arm*(.62+.64*inner)*(.16+1.34*gathered),.71*transfer-.026*lag.y);
      `:''}
      float dart=waistDart(position,uParka,uFlex);
      transformed.xz+=normalize(position.xz+vec2(0.,-.023))*dart;
      if(hem>0.){
        // Fit over the thigh caps in hip space. The front gathers on
        // flexion while the rear can still drop behind the seat. Use
        // the rest angle so the two layers turn around the same edge.
        vec2 edge=vec2(position.x,position.z-.023);
        float rear=smoothstep(-.17,.71,normalize(edge*vec2(.79,1.)).y);
        float side=smoothstep(.123,.211,abs(position.x));
        transformed.xz+=normalize(edge)*hem*(.006+.008*side);
        // Tuck the turned seam under the seat. Let the panel above
        // it move in the wind without flaring out the bottom ring.
        transformed.z+=hem*rear*(.013-.013*(1.-smoothstep(.896,.979,position.y)));
        float rise=position.y-(.908-.026*uFlex.y);
        float support=.791+(.134+.023*uFlex.y)*(1.-rear)+.017*side+.46*rise
          +.31*(transformed.y-position.y+.033*rear);
        // Lift the corresponding front panel as the thigh comes up.
        // Only the alpine stance has both knees under the front zip.
        float knee=mix(uShin.x,uShin.y,smoothstep(-.081,.081,position.x));
        float thigh=(1.-uFlex.y)*(1.-rear)*smoothstep(.89,1.28,knee);
        support+=thigh*(.032+.010*smoothstep(1.44,1.93,knee));
        float gap=support-transformed.y;
        float contact=max(.030-abs(gap),0.);
        transformed.y+=max(0.,gap)+contact*contact/.120;
      }
      vDrape=vec3(dart+billow+.0015*stress*opening+.47*hem*motion.x,
        belt*(.073*flex+.048*wave+.037*drag)+sleeveLoad*(.045*elbow+.024*wave)+arm*(puff*1.54+travel),
        ${kind==='shell'?'uPack*webbingShade':'0.'});
      `);
  }
  if(kind==='shell'||kind==='trim')
    shader.vertexShader=shader.vertexShader.replace('#include <skinning_vertex>',hang);
  if(kind==='trim')return;
  if(kind==='shell'||kind==='pants')
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',dyedCloth);
  if (kind === 'pants') {
    shader.uniforms.uParka = motion;
    shader.uniforms.uShin=folds.knee;
    shader.uniforms.uKneePlane=folds.kneePlane;
    shader.fragmentShader='varying float vKneeFold;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replace(
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',`
       vec2 drift=vec2(vGather.w*.59,vKneeFold*.51+vGather.w*1.12)*vGather.z;
       vec3 cloth=texture2D(normalMap,vNormalMapUv+drift).rgb;
       vec2 tilt=cloth.xy*2.-1.;
       vec3 mapN=vec3(tilt,sqrt(max(.15,1.-dot(tilt,tilt))));
       float fine=fineGather(dot(cloth.rg,vec2(.56,-.75)));
       float height=vKneeFold+fine;
       diffuseColor.rgb*=(.57+.43*cloth.b)*clamp(1.+height*23.+fine*39.,.44,1.53);
       // The leg surface moves before skinning. Follow its deformed slope
       // in view space while retaining the much finer weave normal map.
       vec3 along=cross(dFdy(-vViewPosition),normal),across=cross(normal,dFdx(-vViewPosition));
       float det=dot(dFdx(-vViewPosition),along);
       vec3 shift=(along*dFdx(height)+across*dFdy(height))*sign(det)/max(abs(det),.00000005);
       mapN.xy-=vec2(dot(tbn[0],shift),dot(tbn[1],shift))*(1.58/(1.+.91*dot(shift,shift)));
      `));
    shader.vertexShader = 'attribute float patternSide; varying float vKneeFold; uniform vec2 uShin; uniform vec4 uParka,uKneePlane;\n'+shader.vertexShader.replace('vTailor = position;',`
      vTailor = position;
      float knee = 1.-smoothstep(.039,.181,abs(position.y-.575));
      float side=patternSide;
      float load = clamp(.37+uParka.z*side*.24+uParka.w*.7,.04,1.);
      float shin=clamp(side<0.?uShin.x:uShin.y,.0,1.86);
      float flex=smoothstep(.36,1.76,shin);
      vec2 crease=side<0.?uKneePlane.xy:uKneePlane.zw;
      // The compression fan follows the measured shin to thigh bend.
      // At the front the pant stretches over the kneecap. At the back
      // the same cloth has to fit in the space behind the bent knee.
      vec2 radial=position.xz-vec2(.103*side,-.023);
      float along=dot(crease,radial);
      float span=dot(vec2(-crease.y,crease.x),radial)*side;
      float cap=1.-smoothstep(-.094,.034,along);
      float foldSide=1.-smoothstep(.016,.12,abs(along));
      float rise=position.y-.576;
      float hinge=rise+.29*span+.009*side+.038*(load-.36)+.031*(shin-.82);
      float dart=abs(hinge+.011*flex)+.32*along-.041-.029*flex;
      float fan=.006*(1.-smoothstep(.001,.052,abs(dart-.03)))
               -.004*(1.-smoothstep(.001,.036,abs(dart+.006)));
      float drift=.57*sin(uParka.x*5.3+side)+.43*sin(uParka.x*8.4-.64*side);
      float calf=smoothstep(.17,.265,position.y)*(1.-smoothstep(.33,.482,position.y));
      float tuck=.58*smoothstep(.21,1.34,uFlex.x)+.42*flex;
      float seam=rise+.18*along+.22*span+.007*drift*uParka.y
        +.049*(shin-.79)+.012*uParka.z*side;
      vec2 sector=vec2(along,span)/max(.03,length(radial));
      float gather=drapeRing((seam+.318+.027*drift*uParka.y)/.471,side<0.?0:12,sector);
      float hollow=1.-smoothstep(.014,.073,abs(hinge));
      float slip=side<0.?uSlip.z:uSlip.w;
      // The top of the boot holds the lower edge. Release a diagonal
      // tuck as the shin extends, pulling one corner of the hem higher
      // than the other. Stop the two ends short of the inside seam.
      float flank=sector.y;
      float pull=.084*(flex-.52)+1.16*(slip-.034)+.022*uParka.z*side;
      float wind=.018*drift*uParka.y;
      float reach=position.y-.333-pull+wind+.054*flank-.021*sector.x;
      float split=position.y-.296+.57*pull-.063*flank+.019*sector.x;
      vec4 lip=vec4(reach+.019,reach-.011,split-.027,split+.014)*vec4(32.,51.,38.,43.);
      vec4 ridges=exp(-lip*lip);
      float outer=dot(ridges.xy,vec2(.016,-.010))*(.76+.58*flex-.27*sector.x);
      float inner=dot(ridges.zw,vec2(.012,-.008))*(.65-.46*flank+.15*load);
      float rush=.77*drift+.23*sin(seam*29.+1.8*side+uParka.x*5.1);
      float creaseLift=outer+inner+wind*.18;
      float volume=knee*((.42+.68*flex)*fan*(.43+.57*foldSide)
        -.011*hollow*flex*smoothstep(.015,.08,along)+.001*foldSide*flex)
        +calf*creaseLift+gather*(1.31-.98*cap);
      float loose=smoothstep(-.85,.07,sector.x)*(1.-.78*smoothstep(.42,.99,sector.x));
      float gatherHeight=rise+.22*along+.024*side*flank+.016*drift*uParka.y
        +.044*(flex-.56)*flank+.017*load;
      float wrap=gusset(gatherHeight+slip-.034,flank,
        knee*loose*(.34+.82*flex+.27*load),slip-.031);
      // The reverse of the knee is packed against the calf. Ease the
      // flanks forwards to avoid a sharp wedge behind the hinge.
      float pinch=knee*smoothstep(.08,.92,sector.x)*flex;
      // The back of a loaded joint has little longitudinal room.
      // Preserve the valley while moving displaced volume to the flanks.
      float heel=smoothstep(.38,.93,sector.x)*knee*flex;
      float backFold=1.-smoothstep(.012,.121,abs(rise));
      // Compression feeds a diagonal fold out of the hollow behind
      // the knee. Its tip moves from the calf to the side of the thigh
      // while the upper panel takes up the slack from the anchored boot.
      float release=slip-.035;
      // The transverse pocket crease is pulled up on the loaded leg
      // before the cloth caught above the boot has time to slide.
      float bias=.019*(load-.36)+.018*(shin-.91)-.51*release;
      float splay=rise+.51*span+.019*side+.097*(flex-.61)-1.34*release+bias;
      float ridge=.062-.039*flex+.027*flank;
      vec4 rolls=vec4(splay+ridge,splay+ridge-.024,
         rise-.36*span-.072+1.39*release-bias,rise-.36*span-.047+1.39*release-bias);
      rolls*=vec4(51.,75.,59.,83.);
      float pleat=dot(exp(-rolls*rolls),vec4(.012,-.013,.009,-.010));
      volume+=knee*pleat*(.37+1.04*flex)*(.18+.81*foldSide)*(.55+.66*abs(flank));
      volume=(volume+wrap)*(1.-.52*heel)-.014*pinch*backFold;
      // A hard boot resists the inside shin pressing back through
      // the cuff. The softer snowboard boot can gather more material.
      // Along the tongue the shell resists the diagonal pleat as
      // well as radial expansion. Keep the lateral fabric free.
      float shell=calf*(1.-uFlex.y)*(1.-smoothstep(.36,.455,position.y));
      float tongue=(1.-smoothstep(-.099,-.027,position.z))*(1.-uFlex.y)*
        (1.-smoothstep(.371,.471,position.y));
      volume*=(1.-.47*shell)*(1.-.86*tongue)*inversesqrt(1.+895.*volume*volume);
      vKneeFold=volume;
      vGather=vec4(gatherHeight+slip-.031+.027*flank,flank,
        knee*(.36+.89*loose)*(.24+1.33*flex+.42*load),
        .054*(flex-.47)+.024*(load-.36)-.48*release);
      transformed.x+=calf*(uParka.z*.004+uParka.y*.004*drift);
      transformed.y+=knee*((.004*rush*(1.-.85*heel)-.006*load)*(1.-cap)-loose*(slip-.026)*.58)
        +calf*(.009*rush*uParka.y+.013*tuck+.14*pull*flank)*(1.-.74*tongue)-.021*knee*(tuck-.5)*(1.-cap);
      vec3 away=vec3(radial.x,0.,radial.y)/max(.046,length(radial));
      transformed+=mix(normal,away,max(knee,calf))*volume;
      transformed.xz-=crease*cap*knee*(.002+.012*flex);
    `);
  }
  const panels = kind === 'shell' ? `
      float arm = abs(vTailor.x);
      float sleeve = smoothstep(.28,.35,arm);
      float front = 1.-smoothstep(-.068,-.035,vTailor.z);
      // A raglan seam curves from the neck around the shoulder.
      float join=vTailor.y-1.505+.68*arm+.194*vTailor.z;
      float width=max(.0018,fwidth(join));
      float topPanel = smoothstep(-width,width,join)*(1.-smoothstep(.28,.42,arm));
      float taped=(1.-smoothstep(.001,width+.002,abs(join)))*(1.-smoothstep(.25,.29,arm));
      // Snow supplies a wide, neutral fill to the shaded side of the
      // weave. Dye absorption remains strongest under direct light.
      diffuseColor.rgb *= .94;
      diffuseColor.rgb *= (1.-topPanel*.13-taped*.25)*(1.-vDrape.z*.58);
      float folds = .5*sin(uvCloth.y*128.+sin(uvCloth.x*39.)*1.8)+.5*cos(uvCloth.x*106.+uvCloth.y*57.);
      float bend = vTailor.x<0.?uFlex.z:uFlex.w;
      float wrinkle = sin(vTailor.y*29.+vTailor.z*14.+vTailor.x*72.+bend*9.);
      float crease = smoothstep(.32,.49,arm)*(1.-smoothstep(.55,.68,arm));
      diffuseColor.rgb *= 1.+.065*folds*max(fade,.31) + crease*wrinkle*.057;
      float stitching=abs(arm-.412+.16*vTailor.z+.002*sin(vTailor.y*49.));
      diffuseColor.rgb *= .98-.18*(1.-smoothstep(.001,.003,stitching));
      float underarm=abs(vTailor.z-.032+.22*(arm-.4));
      float hemStitch=1.-smoothstep(.001,.0036,abs(vTailor.y-(.928-.026*uFlex.y)));
      float seamAO=1.-smoothstep(.001,.006,underarm);
      float gap=abs(arm-.592+.078*(vTailor.y-1.43));
      diffuseColor.rgb*=1.-.24*seamAO*sleeve-.11*hemStitch*(1.-sleeve);
      diffuseColor.rgb*=1.-.39*sleeve*(1.-smoothstep(.001,.004,gap));
      float collarAO = smoothstep(1.29,1.51,vTailor.y)*(1.-smoothstep(.084,.165,arm));
      diffuseColor.rgb *= 1.-.38*collarAO;
      float band = abs(arm-.334+.038*(vTailor.y-1.48));
      float sleeveBadge = (1.-smoothstep(.045,.047,band)) * smoothstep(1.22,1.29,vTailor.y) * step(vTailor.x,0.);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.019,.029,.041),sleeveBadge*.77);
      float stripe = 1.-smoothstep(.0006,.0018,abs(band-.039));
      float zipper = (1.-smoothstep(.010,.012,arm))*front;
      float seamThread = 1.-smoothstep(.0006,.0014,abs(arm-.015));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.012,.019,.023),zipper*.84);
      diffuseColor.rgb *= 1.-front*seamThread*.26;
      diffuseColor.rgb *= 1.-.25*(1.-smoothstep(.001,.004,abs(vTailor.y-(.932-.041*uFlex.y)-.01*vTailor.z)));
      ${pockets}
      float zip = abs(arm-.145+.31*(vTailor.y-1.096));
      float pocket = front*smoothstep(1.008,1.012,vTailor.y)*(1.-smoothstep(1.181,1.185,vTailor.y));
      float puller = front*(1.-smoothstep(.009,.011,zip))*(1.-smoothstep(.014,.017,abs(vTailor.y-1.166)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.083,.076),puller*.94);
      diffuseColor.rgb *= 1.-.84*pocket*(1.-smoothstep(.005,.008,zip));
      diffuseColor.rgb += .29*(sleeveBadge*stripe + pocket*(1.-smoothstep(.0005,.0017,zip)));
    ` : kind === 'knit' ? `
      float tissue=smoothstep(.13,.38,diffuseColor.r);
      float mask = (1.-tissue)*step(abs(vTailor.x),.038)*smoothstep(1.555,1.573,vTailor.y)*(1.-smoothstep(1.595,1.601,vTailor.y));
      float hole = length(fract(uvCloth*128.)-.5);
      diffuseColor.rgb *= 1.-.8*mask*(1.-smoothstep(.185,.27,hole))*fade;
    ` : `
      diffuseColor.rgb+=vec3(.008,.011,.015)*(1.-smoothstep(.01,.078,diffuseColor.g));
      float beneath=smoothstep(.732,.916,vTailor.y);
      float gussetAO=(1.-smoothstep(.015,.113,abs(vTailor.x)))*smoothstep(.66,.767,vTailor.y);
      diffuseColor.rgb*=(1.-.54*beneath)*(1.-.34*gussetAO);
      // Articulated reinforcement turns up the side of the shin.
      // Keep the two curved seams distinct from the mobile folds.
      float knee = abs(vTailor.y-.571+.28*vTailor.z+.074*abs(vTailor.x));
      float inset = knee-.096+.23*abs(vTailor.z+.061);
      float aa=max(.0016,.73*fwidth(inset));
      float seam = 1.-smoothstep(.00055,.0014+aa,abs(inset));
      float patchFace=1.-smoothstep(.01,.063,vTailor.z);
      diffuseColor.rgb *= 1.+patchFace*(-.13*(1.-smoothstep(-aa,aa,inset))+.32*seam);
      // A welded waterproof zipper follows the underlying thigh skin.
      float side = smoothstep(.126,.166,abs(vTailor.x));
      float flap=abs(vTailor.y-.734-.091*vTailor.z);
      float stitch=max(.0013,.63*fwidth(flap));
      float welt=1.-smoothstep(.0004,stitch+.001,abs(flap-.014));
      float panel=side*(1.-smoothstep(.068,.087,abs(vTailor.z+.012)));
      diffuseColor.rgb*=1.+panel*(.29*welt-.24*(1.-smoothstep(.014,.018,flap)));
      float slit = abs(vTailor.z+.061+.25*(vTailor.y-.703));
      float lengthMask = 1.-smoothstep(.070,.075,abs(vTailor.y-.701));
      float zip = side*lengthMask*(1.-smoothstep(.006,.009,slit));
      diffuseColor.rgb *= 1.-.68*zip;
      diffuseColor.rgb += zip*(.023*(1.-smoothstep(.001,.002,slit))
                           + vec3(.12,.042,.007)*smoothstep(.747,.75,vTailor.y));
    `;
  shader.fragmentShader = declaration + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      ${kind==='knit'?'vec2 uvCloth=vTailor.xy; float fade=1.-smoothstep(.001,.004,length(fwidth(uvCloth)));':ripstop}
      ${panels}`);
}
