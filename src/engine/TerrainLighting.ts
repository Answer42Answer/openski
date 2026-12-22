import * as THREE from 'three';
import { alpineAir,alpineSun,alpineHorizon } from './AlpineAir';

/**
 * Shared "baked macro terrain lighting" uniforms + a composable material patch.
 *
 * Every lit material in the scene (terrain, forest, rocks, lodges, lifts, park features, the rider, NPCs)
 * samples the same two GPU-baked masks by world XZ, so a ridge shadow or a shaded couloir darkens *everything*
 * standing in it — not just the ground. This is what turns "lit objects on a painted mountain" into a
 * coherent alpine scene at golden hour.
 *
 *   direct light (sun / moon)  *= uTlSunVis
 *   indirect light (sky ambient) *= mix(1, uTlSkyVis, uTlAoStrength)
 *
 * Point lights (night floodlights) are intentionally left untouched.
 */

function makeWhiteTexture(bounce = 255): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, bounce, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** Neutral 1x1 white texture (identity mask) used before the GPU light bake has run. */
export function createNeutralLightTexture(): THREE.DataTexture {
  return makeWhiteTexture();
}

export const terrainLightUniforms = {
  /** Soft direct-sun visibility for the inner high-res DEM (R channel). */
  uTlSunVis: { value: makeWhiteTexture(0) as THREE.Texture },
  uSnowLight: { value: makeWhiteTexture(0) as THREE.Texture },
  uTlHeight: { value: null as THREE.Texture|null },
  /** Sky visibility / terrain ambient occlusion for the inner DEM (R channel). */
  uTlSkyVis: { value: makeWhiteTexture() as THREE.Texture },
  /** World-space bounds of the inner DEM: (minX, minZ, sizeX, sizeZ). */
  uTlBounds: { value: new THREE.Vector4(-4200, -4200, 8400, 8400) },
  /** 0 disables the baked sun term (useful for A/B comparison). */
  uTlSunStrength: { value: 1.0 },
  /** 0 disables the baked ambient-occlusion term. */
  uTlAoStrength: { value: 1.0 },
  /** QA visualisation: 0 = off, 1 = show sunVis mask, 2 = show skyVis mask on every patched surface. */
  uTlDebug: { value: 0.0 },
  // Metres across the sun camera and along its depth interval.
  uSnowCascade: { value: new THREE.Vector2(96,900) },
};

const VERT_DECL = /* glsl */ `
varying vec3 vTlWorldPos;
`;

const VERT_BODY = /* glsl */ `
#ifdef USE_INSTANCING
  vTlWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vTlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`;

/** Near a snowfield, the ground hemisphere also lights the cloth. The
 * scene hemi already accounts for diffuse skylight. Approximate the
 * additional sun reflected by snow, separately from direct visibility
 * in the local shadow map. A broad reflection lobe brings out creases
 * in dark shells even when the sky probe is well above the snow. */
export function snowBounce(shader:THREE.WebGLProgramParametersWithUniforms){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #if NUM_DIR_LIGHTS > 0 && defined(TERRAIN_IRRADIANCE)
      vec3 upAxis=viewMatrix[1].xyz;
      float incidence=max(0.,dot(directionalLights[0].direction,upAxis));
      // As the sun sets, the ground reflects mainly the cool sky.
      #define KIT_SNOW_RETURN
      float kitReturn=mix(1.,incidence,uAlpineSun.w);
      float lowerHemisphere=clamp(.5-.5*dot(normal,upAxis),0.,1.);
      vec3 snowFlux=directionalLights[0].color*incidence*tlSnowSun*vec3(.73,.78,.83);
      float lowAngle=1.-saturate(dot(normal,geometryViewDir));
      float mirrorY=dot(reflect(-geometryViewDir,normal),upAxis);
      float returnLobe=mix(1.-smoothstep(-.76,.76,mirrorY),lowerHemisphere,.44);
      irradiance+=snowFlux*lowerHemisphere*.77;
      reflectedLight.indirectSpecular+=snowFlux*kitReturn*returnLobe*RECIPROCAL_PI
        *(.54+.36*lowAngle*lowAngle)*material.specularColor;
      // The horizon lights the dyed fabric through its diffuse BRDF.
      // Use the surface before weave/crease perturbations to confine
      // the fibre reflection to the sunward contour, even on guests.
      float faceSun=smoothstep(.015,.76,dot(nonPerturbedNormal,directionalLights[0].direction));
      float contour=1.-smoothstep(.015,.35,abs(dot(nonPerturbedNormal,geometryViewDir)));
      float dusk=uAlpineSun.w*faceSun;
      float sunlit=saturate(directLight.color.r/max(.001,directionalLights[0].color.r));
      irradiance+=vec3(.91,.39,.13)*dusk*(.16+.84*sunlit);
      reflectedLight.indirectSpecular+=min(material.specularColor,vec3(.05))
        *vec3(2.15,.91,.32)*contour*dusk*sunlit;
    #endif
    #include <lights_fragment_end>`);
}

const fragDecl = (snow:boolean) => /* glsl */ `
varying vec3 vTlWorldPos;
${snow?'uniform sampler2D uSnowLight;':'uniform sampler2D uTlSunVis, uTlSkyVis;'}
uniform vec4 uTlBounds;
uniform float uTlSunStrength;
uniform float uTlAoStrength;
uniform float uTlDebug;
uniform vec3 uAlpineHorizon;
`;

// A broad, local ground reflection complements the existing visor
// capture, projected window history and sky probe. Read the sun bake at
// the reflected footprint, not at the observer. No scene colour feedback.
const SNOW_REFLECTION = /* glsl */ `
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    if (material.roughness<.58 && vViewPosition.z<72.) {
      vec3 tlRay = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
      float tlCos = saturate(dot(normal,geometryViewDir));
      float tlFresnel = .036+.36*pow(1.-tlCos,5.);
      float tlGroundLobe = 1.-smoothstep(-.27,.11,tlRay.y);
      vec2 tlHit = tlUv + tlRay.xz*(3.5/max(.08,-tlRay.y))/uTlBounds.zw;
      vec3 tlBed = textureLod(uTlSunVis,tlHit,0.).rgb;
      float tlReturn = mix(.16,tlBed.g*.21+.62*tlBed.b,uTlSunStrength);
      #ifdef KIT_SNOW_RETURN
        tlReturn*=kitReturn;
      #endif
      vec3 tlRadiance = directionalLights[0].color*tlReturn*RECIPROCAL_PI
                      + vec3(.16,.19,.23)*tlSkyVis;
      float tlFocus = (1.-smoothstep(.32,.58,material.roughness))
                    * (1.-smoothstep(39.,72.,vViewPosition.z));
      outgoingLight += tlRadiance*(tlFocus*tlFresnel*tlGroundLobe);
    }
  #endif
`;

const FRAG_DEBUG = /* glsl */ `
  if (uTlDebug > 0.5) {
    if (uTlDebug < 1.5) {
      gl_FragColor.rgb = vec3(tlSunVis);
    } else if (uTlDebug < 2.5) {
      gl_FragColor.rgb = vec3(tlSkySample.r * 1.5);
    } else if (uTlDebug < 3.5) {
      gl_FragColor.rgb = vec3(tlExposure);
    } else {
      gl_FragColor.rgb = vec3(tlSkySample.b);
    }
  }
`;

// Two square regions, flush left and right. Clamp in texel space so a
// footprint at either map boundary cannot interpolate across the join.
const fragPre = (snow:boolean) => /* glsl */ `
  vec2 tlUv = clamp((vTlWorldPos.xz - uTlBounds.xy) / uTlBounds.zw, 0.0, 1.0);
  ${snow?`
  vec2 tlSize=vec2(textureSize(uSnowLight,0));
  float tlSide=max(1.,tlSize.x-tlSize.y);
  vec2 tlSunUv=min(tlUv*tlSize.y,vec2(tlSize.y-.5))/tlSize;
  vec2 tlSkyUv=(vec2(tlSize.x-tlSide,0.)+clamp(tlUv*tlSide,.5,tlSide-.5))/tlSize;
  vec3 tlSunSample=textureLod(uSnowLight,tlSunUv,0.).rgb;`
  :'vec3 tlSunSample = texture2D(uTlSunVis, tlUv).rgb;'}
  float tlSnowSun = mix(1.0, tlSunSample.r, uTlSunStrength);
  // A body can shadow itself while the snow beside it is still sunlit.
  #define TERRAIN_IRRADIANCE
  // RiderShadow inserts the near caster visibility here. Keep local
  // occlusion separate for the warm sky above a hidden solar disc.
  float tlSunVis=1.;
  vec4 tlSkySample = ${snow?'textureLod(uSnowLight,tlSkyUv,0.)':'texture2D(uTlSkyVis, tlUv)'};
  // R = combined ambient factor stored as 0..1 for a 0..1.5 range; keep luminous shadow floor (0.68..1.08) so shaded snow stays airy & soft
  float tlSkyVis = mix(1.0, clamp(tlSkySample.r * 1.5, 0.68, 1.08), uTlAoStrength);
  float tlExposure = mix(.5,tlSkySample.g,uTlAoStrength);
  float tlLocalSun=tlSunVis;
  tlSunVis*=tlSnowSun;
`;

/**
 * three's `lights_fragment_begin` with the baked sun visibility injected into the directional-light loop.
 * Rebuilt from the live ShaderChunk so it stays in sync with the installed three version.
 */
let patchedLightsBegin: string | null = null;

function getPatchedLightsBegin(): string {
  if (patchedLightsBegin) return patchedLightsBegin;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const needle = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!src.includes(needle)) {
    console.warn('[TerrainLighting] directional light hook not found; baked sun visibility disabled.');
    patchedLightsBegin = src;
    return patchedLightsBegin;
  }
  patchedLightsBegin = src.replace(
    needle,
    `${needle}\n\t\tdirectLight.color *= tlSunVis;`
  );
  return patchedLightsBegin;
}

// The orthographic sun map follows the view. Taper receivers over the
// outer sixth instead of cutting whole silhouettes at one shadow texel.
const sunMapShader = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'return mix( 1.0, shadow, shadowIntensity );',
  `vec2 margin = abs(shadowCoord.xy*2.-1.);
   float penumbra = 1.-smoothstep(.81,.995,max(margin.x,margin.y));
   return mix(1.,shadow,shadowIntensity*penumbra);`
);

// The r172 soft PCF kernel is separable. Along one axis the four
// weights are (1-f,1,1,f)/3. Collapse each pair into one linear lookup
// on a depth comparison sampler, preserving all 16 blocker tests.
const groundShadow=/* glsl */`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform highp sampler2DShadow uSnowDepth;
    uniform vec2 uSnowCascade;
    float getSnowShadow(vec2 size,float intensity,float bias,float radius,vec4 clip,float sun) {
      vec3 p=clip.xyz/clip.w;
      p.z+=bias;
      vec2 margin=abs(p.xy*2.-1.);
      // XY alone describes an infinite shaft. On slopes parallel to
      // the sun, unrelated ridges hundreds of metres apart share XY.
      // End local occlusion along the light axis too. The DEM, sky
      // and district bakes continue uninterrupted beyond this volume.
      float along=abs(p.z-.5)*uSnowCascade.y;
      float limit=uSnowCascade.x<=500.?110.:uSnowCascade.x;
      float edge=max(max(margin.x,margin.y),along/limit);
      #ifdef SNOW_FOOTPRINT
        // A pixel on the far side of a roll can span several metres
        // downhill but only a few centimetres across it. Integrate over
        // that interval, following receiver depth as well as map XY.
        vec3 dx=dFdx(p),dy=dFdy(p);
        vec3 axis=dot(dx.xy,dx.xy)>dot(dy.xy,dy.xy)?dx:dy;
        vec2 span=axis.xy*size;
        float width2=dot(span,span);
      #endif
      // Take derivatives before the nonuniform early-out.
      if(sun<=0. || edge>=.995 || p.z>1. || p.z<=0.)return 1.;
      float strength=intensity*(1.-smoothstep(.74,.995,edge));
      float shadow;
      #ifdef SNOW_FOOTPRINT
        if(width2>16.){
          // Fade in just beyond the width of the 3x3 PCF kernel.
          // Stop a grazing projection crossing the entire shadow map.
          axis*=min(1.,180.*inversesqrt(width2))*smoothstep(16.,49.,width2);
          float integral=0.;
          for(int j=0;j<8;j++){
            float u=(float(j)+.5)*.125-.5;
            vec2 lateral=vec2((j%2==0?-.41:.41),(j%4<2?.39:-.39))/size;
            integral+=texture(uSnowDepth,p+axis*u+vec3(lateral,0.));
          }
          shadow=integral*.125;
        }else
      #endif
      {
        vec2 uv=p.xy*size;
        vec2 f=fract(uv+.5);
        vec2 centre=uv-f;
        vec2 a=2.-f, b=1.+f;
        vec2 first=(centre-(1.-f)/a)/size;
        vec2 last=(centre+1.+f/b)/size;
        float lo=texture(uSnowDepth,vec3(first,p.z))*a.x+
                 texture(uSnowDepth,vec3(last.x,first.y,p.z))*b.x;
        float hi=texture(uSnowDepth,vec3(first.x,last.y,p.z))*a.x+
                 texture(uSnowDepth,vec3(last,p.z))*b.x;
        shadow=(lo*a.y+hi*b.y)*(1./9.);
      }
      // Keep the pack grid in place of the extra blocker sampler on powder.
      #if defined(SNOW_FOOTPRINT) && !defined(SNOW_BANK)
        if(shadow<.999){
          // The packed colour and hardware depth are the two attachments
          // of the same map. Read blocker distance only inside a shadow.
          float blocker=unpackRGBAToDepth(textureLod(directionalShadowMap[0],p.xy,0.));
          float metres=max(0.,(p.z-blocker)*uSnowCascade.y);
          // Beyond the local caster range use just the heightfield
          // bake, including in wide photo/overview shadow frusta.
          strength*=1.-smoothstep(52.,108.,metres);
          float blur=metres*.0052/uSnowCascade.x;
          float spread=blur*size.x;
          if(spread>1. && strength>.001 && width2<=16.){
            // Integrate the solar disc in light space. Stable offsets,
            // with the original tent keeping contact edges continuous.
            vec2 d=vec2(blur*.81,blur*.32);
            vec2 e=vec2(-d.y,d.x);
            float pen=texture(uSnowDepth,p+vec3(d,0.))+texture(uSnowDepth,p-vec3(d,0.))
                     +texture(uSnowDepth,p+vec3(e,0.))+texture(uSnowDepth,p-vec3(e,0.));
            shadow=mix(shadow,pen*.25,.72*smoothstep(1.,4.,spread));
          }
        }
      #endif
      return mix(1.,shadow,strength);
    }
  #endif
`;

export interface TerrainLightPatchOptions {
  /** Apply the sky-visibility (ambient occlusion) term. Default true. */
  ao?: boolean;
  snow?:boolean;
  receiveCity?:boolean;
  snowDepth?:THREE.DepthTexture;
  shadowFootprint?:boolean;
}

/**
 * Compose the baked-terrain-light patch onto any three built-in lit material (Standard / Physical / Lambert / Phong).
 * Safe to call on materials that already have their own `onBeforeCompile` — the previous hook is preserved
 * and the program cache key is extended so three never mixes up compiled variants.
 */
export function patchMaterialWithTerrainLight<T extends THREE.Material>(
  material: T,
  options: TerrainLightPatchOptions = {}
): T {
  if ((material as THREE.Material & { userData: Record<string, unknown> }).userData.__tlPatched) return material;
  material.userData.__tlPatched = true;

  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey ? material.customProgramCacheKey() : '';
  const useAo = options.ao !== false;
  const glossy = /HelmetShell|GoggleLens|AlpineGlass|WindowGlass/i.test(material.name);
  const snow=!!options.snow;
  const pre=fragPre(snow);
  const receiver=options.receiveCity?pre.replace('tlSunSample.r','tlSunSample.g'):pre;

  material.onBeforeCompile = function (shader, renderer) {
    prevCompile.call(this, shader, renderer);

    if (snow) {
      shader.uniforms.uSnowLight = terrainLightUniforms.uSnowLight;
    } else {
      shader.uniforms.uTlSunVis = terrainLightUniforms.uTlSunVis;
      shader.uniforms.uTlSkyVis = terrainLightUniforms.uTlSkyVis;
    }
    shader.uniforms.uTlBounds = terrainLightUniforms.uTlBounds;
    shader.uniforms.uTlSunStrength = terrainLightUniforms.uTlSunStrength;
    shader.uniforms.uTlAoStrength = terrainLightUniforms.uTlAoStrength;
    shader.uniforms.uTlDebug = terrainLightUniforms.uTlDebug;

    if (shader.vertexShader.includes('#include <project_vertex>')) {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${VERT_DECL}\nvoid main() {`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
    }

    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',sunMapShader);
    if (shader.fragmentShader.includes('#include <lights_fragment_begin>')) {
      let frag = shader.fragmentShader.replace('void main() {', `${fragDecl(snow)}\nvoid main() {`);
      let lights=getPatchedLightsBegin();
      if(options.snow){
        // Both point lights are stadium lamps. Bypass their distance
        // attenuation and normalization together on daylight runs.
        lights=lights.replace('PointLight pointLight;', 'if(uNightFactor>.48){ PointLight pointLight;')
          .replace('#pragma unroll_loop_end', '#pragma unroll_loop_end\n}');
      }
      const directional='getShadow( directionalShadowMap[ i ],';
      if(options.snowDepth && lights.includes(directional)){
        shader.uniforms.uSnowDepth={value:options.snowDepth};
        shader.uniforms.uSnowCascade=terrainLightUniforms.uSnowCascade;
        frag=(options.shadowFootprint?'#define SNOW_FOOTPRINT\n':'')+
          frag.replace(sunMapShader,sunMapShader+groundShadow);
        // Reuse the main cascade for directional horizon light. In a
        // shaded valley only the low-sun presets need its PCF result.
        lights=lights.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? '+directional,
          'float tlCascade = ( directLight.visible && receiveShadow ) ? getSnowShadow(')
          .replace('vDirectionalShadowCoord[ i ] ) : 1.0;',`
            vDirectionalShadowCoord[ i ], max(tlSunVis,uAlpineSun.w) ) : 1.0;
            directLight.color *= tlCascade;
            tlLocalSun *= tlCascade;`);
      }
      frag = frag.replace('#include <lights_fragment_begin>', `${receiver}\n${lights}`);
      if (useAo) {
        frag = frag.replace(
          '#include <lights_fragment_end>',
          `
  #if NUM_DIR_LIGHTS > 0 && defined(RE_IndirectDiffuse)
    // Snow returns more light to surfaces facing a bank or the ground.
    // Keep this independent of the local PCF and rider contact shadow.
    float tlGround = .5-.5*dot(geometryNormal,viewMatrix[1].xyz);
    // Most of the lower hemisphere is already in the hemi probe.
    // Keep the directional return small on an open horizontal receiver.
    float tlView = .054+.17*tlGround+.16*(1.-tlSkySample.b);
    #ifdef KIT_SNOW_RETURN
      tlView*=kitReturn;
    #endif
    irradiance += directionalLights[0].color * (tlSunSample.b*tlView*uTlSunStrength);
  #endif
  #include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= tlSkyVis;
  reflectedLight.indirectSpecular *= tlSkyVis;`
        );
      }
      // Use the same atmospheric path for snow, distant vegetation and
      // buildings so that the town never cuts through the haze layer.
      shader.uniforms.uAlpineSun=alpineSun;
      // Three converts fogColor to the output colour space. Scatter in
      // linear light even when rendering straight to a mobile canvas.
      shader.uniforms.uAlpineHorizon=alpineHorizon;
      shader.fragmentShader=alpineAir+frag
        .replace('#include <fog_fragment>',`
          #ifndef FOG_EXP2
            #include <fog_fragment>
          #endif`)
        .replace('#include <tonemapping_fragment>',`
          #if defined(USE_FOG) && defined(FOG_EXP2)
            gl_FragColor.rgb=throughAir(gl_FragColor.rgb,vTlWorldPos,uAlpineHorizon,fogDensity);
          #endif
          #include <tonemapping_fragment>`);
    }

    if(options.shadowFootprint){
      // At the silhouette of a slope a long, thin triangle may cover
      // one MSAA sample without covering the pixel centre. Extrapolating
      // normals there can turn a shaded valley into a solar highlight.
      for(const stage of ['vertexShader','fragmentShader'] as const){
        shader[stage]=shader[stage].replace(/varying vec3 (vWorldNorm|vWorldPos|vTlWorldPos|vViewPosition);/g,
          'centroid varying vec3 $1;');
      }
    }
    if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `${glossy && !snow ? SNOW_REFLECTION : ''}\n#include <opaque_fragment>\n${FRAG_DEBUG}`
      );
    }
  };

  material.customProgramCacheKey = () => `${prevKey}|terrainLight${glossy?'+reflect':''}${options.snow?'+snow':''}${useAo ? '+ao' : ''}${options.receiveCity?'+city':''}${options.snowDepth?'+depth':''}${options.shadowFootprint?'+footprint':''}`;
  material.needsUpdate = true;
  return material;
}

/** Patch every lit material under `root` (idempotent). Returns the number of materials patched. */
export function applyTerrainLightingToObject(root: THREE.Object3D): number {
  let count = 0;
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const lit =
        (m as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
        (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ||
        (m as THREE.MeshLambertMaterial).isMeshLambertMaterial ||
        (m as THREE.MeshPhongMaterial).isMeshPhongMaterial;
      if (!lit) continue;
      patchMaterialWithTerrainLight(m);
      count++;
    }
  });
  return count;
}
