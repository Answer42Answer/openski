import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * GPU-baked macro terrain lighting ("horizon mapping" on the real satellite DEM).
 *
 * Why this exists
 * ---------------
 * A ski mountain at golden hour is defined by *large-scale* light: a ridge casting a kilometre-long shadow
 * across the valley, north faces sitting in blue shade, couloirs glowing with sky light. A real-time shadow map
 * cannot cover 8.4 km x 56 km at usable resolution, and the terrain mesh does not even cast into it.
 *
 * Because the sun direction is fixed per time-of-day preset, we can ray-march the *heightfield* once on the GPU
 * and store two cheap masks that every lit material samples by world XZ:
 *
 *   sunVis  — soft direct-sun visibility with distance-widening penumbra (+ optional smeared conifer shadows)
 *   skyVis  — cosine-weighted sky visibility (terrain ambient occlusion: valleys, couloirs, cliff bases)
 *
 * Cost at runtime: 2 texture fetches per lit fragment. Cost at load: ~0.2 s on a desktop GPU, 0 bytes downloaded.
 * Re-baking sunVis when the time of day changes is cheap, so animated time-of-day stays possible later.
 */

export interface HeightFieldSource {
  /** Row-major heights in meters, relative to the resort base elevation. */
  heights: Float32Array;
  gridSize: number;
  /** World-space edge length of the square heightfield in meters. */
  worldSize: number;
  /** World-space X/Z of the heightfield's minimum corner. */
  minX: number;
  minZ: number;
}

export interface TerrainLightBakeOptions {
  /** Output mask resolution (defaults to the DEM grid size). */
  resolution?: number;
  /** Ray-march steps for the sun sweep (geometric growth). */
  sunSteps?: number;
  /** Geometric step growth for the sun sweep. */
  sunGrowth?: number;
  /** Penumbra sharpness (higher = harder shadow edge). */
  softness?: number;
  /** Height bias in meters against self-shadow acne on coarse DEMs. */
  bias?: number;
  /** Azimuth slices for the sky-visibility integral. */
  skyAzimuths?: number;
  /** Steps per azimuth for the sky sweep. */
  skySteps?: number;
  /** Geometric step growth for the sky sweep. */
  skyGrowth?: number;
  /** Horizon exaggeration for the ambient-occlusion term (1 = physically exact, 2+ = stronger valley shading). */
  aoPower?: number;
  /** Radius in meters of the near topographic-exposure ring (ridge vs hollow detection). */
  tpiNear?: number;
  /** Radius in meters of the far topographic-exposure ring. */
  tpiFar?: number;
  /** Gain applied to the normalized topographic position index. */
  tpiGain?: number;
  /** Amplitude of the topographic exposure term (0 = off). */
  tpiAmp?: number;
  /** Optional splat map (R piste, G rock, B forest, A urban) used for smeared tree shadows. */
  splat?: THREE.Texture | null;
  /** Typical conifer height in meters for the smeared forest shadow term. */
  treeHeight?: number;
  /** 0..1 strength of the smeared forest shadow term. */
  forestShadow?: number;
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG_COMMON = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uHeight;
  uniform sampler2D uSplat;
  uniform sampler2D uDistrict;
  uniform bool uHasDistrict;

  // The land-cover raster includes forest above the local treeline
  // and in cleared valleys. Only cast its diffuse shadow where the
  // placement pass actually left a crown. District G stores heights
  // in half-metres. Taller opaque buildings have a separate shadow.
  float canopyAt(vec2 uv) {
    float forest=texture2D(uSplat,uv).b;
    if(!uHasDistrict || forest<=.001)return forest;
    vec2 placed=texture2D(uDistrict,uv).rg;
    return forest*smoothstep(0.,.054,placed.g)*(1.-smoothstep(.29,.46,placed.r));
  }
  uniform float uGrid;
  uniform float uWorld;
  uniform vec2 uOrigin;
  uniform float uTexel;
  uniform float uCenter;
  uniform float uHalf;
  uniform float uMaxH;
  uniform float uBias;
  uniform vec3 uSunDir;
  uniform float uSoft;
  uniform float uForestShadow;
  uniform float uTreeH;
  uniform float uAoPower;
  uniform float uTpiNear;
  uniform float uTpiFar;
  uniform float uTpiGain;
  uniform float uTpiAmp;

  // Manual bilinear height lookup (R32F textures cannot be linearly filtered everywhere).
  float sampleH(vec2 xz) {
    vec2 g = clamp((xz - uOrigin) / uTexel, vec2(0.0), vec2(uGrid - 1.001));
    vec2 g0 = floor(g);
    vec2 f = g - g0;
    vec2 uv0 = (g0 + 0.5) / uGrid;
    vec2 uv1 = (g0 + 1.5) / uGrid;
    float h00 = texture2D(uHeight, uv0).r;
    float h10 = texture2D(uHeight, vec2(uv1.x, uv0.y)).r;
    float h01 = texture2D(uHeight, vec2(uv0.x, uv1.y)).r;
    float h11 = texture2D(uHeight, uv1).r;
    return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
  }

  bool outside(vec2 p) {
    return abs(p.x - uCenter) > uHalf || abs(p.y - uCenter) > uHalf;
  }
`;

const FRAG_SUN = /* glsl */ `
  ${FRAG_COMMON}

  // Walk from a ground receiver towards the sun. No camera shadow cascade
  // is available at city distances. Use the green channel of the existing
  // shadow target so neither the lit building nor a skier self-occludes.
  float cityLight(vec2 xz,float h0) {
    if(!uHasDistrict||uSunDir.y<.015)return 1.;
    vec2 dir=normalize(uSunDir.xz+vec2(.000001));
    float rise=uSunDir.y/max(.001,length(uSunDir.xz));
    float shadow=0.;
    for(int i=0;i<23;i++){
      float d=3.+float(i)*(5.+.36*float(i));
      vec2 p=xz+dir*d;
      vec2 uv=(p-uOrigin)/uWorld;
      // Tree height shares G with buildings. A tree writes at most
      // 74/255 into R and already contributes soft forest visibility.
      // Do not project those texels again as opaque building parcels.
      vec2 parcel=texture2D(uDistrict,uv).rg;
      float h=parcel.g*127.5;
      if(parcel.r>74.5/255. && h>1.5 && !outside(p)){
        float gap=h+sampleH(p)-h0-d*rise;
        float covered=smoothstep(-2.-d*.035,1.,gap);
        shadow=max(shadow,covered*(1.-smoothstep(115.,310.,d)));
        if(shadow>.96)break;
      }
    }
    return 1.-shadow*.83;
  }

  // Soft heightfield shadow: min over the ray of k * (rayHeight - terrainHeight) / distance,
  // which widens the penumbra with blocker distance (cheap approximation of the sun's angular size).
  float sunVisibility(vec2 xz, float h0) {
    float horiz = length(uSunDir.xz);
    if (horiz < 1e-4) return 1.0;
    vec2 dir = uSunDir.xz / horiz;
    float tanS = uSunDir.y / horiz;
    if (tanS <= 0.0) return 0.0;

    float res = 1.0;
    float d = uTexel * 1.25;
    for (int i = 0; i < SUN_STEPS; i++) {
      vec2 p = xz + dir * d;
      if (outside(p)) break;
      float h = sampleH(p);
      float rayH = h0 + tanS * d;
      // Lift the receiver. Subtracting the bias would put a flat
      // snowfield into its own shadow at low solar elevations.
      res = min(res, .5 + uSoft * (rayH + uBias - h) / d);
      if (res <= 0.0) { res = 0.0; break; }
      if (rayH > uMaxH) break;
      d *= SUN_GROWTH;
    }
    return clamp(res, 0.0, 1.0);
  }

  // Long, soft conifer shadows smeared along the sun azimuth using the forest splat mask.
  float forestVisibility(vec2 xz) {
    if (uForestShadow <= 0.001) return 1.0;
    float horiz = max(length(uSunDir.xz), 1e-4);
    vec2 dir = uSunDir.xz / horiz;
    float tanS = max(uSunDir.y / horiz, 0.05);
    float len = clamp(uTreeH / tanS, 0.0, 260.0);
    float occ = 0.0;
    for (int i = 0; i < 10; i++) {
      float t = (float(i) + 0.5) / 10.0;
      vec2 p = xz + dir * len * t;
      vec2 suv = clamp((p - uOrigin) / uWorld, 0.001, 0.999);
      float f = canopyAt(suv);
      // Trees close to the shaded point occlude more than the far end of the shadow streak.
      occ = max(occ, f * (1.0 - 0.55 * t));
    }
    return 1.0 - occ * uForestShadow;
  }

  void main() {
    vec2 xz = uOrigin + vUv * uWorld;
    float h0 = sampleH(xz);
    float vis = sunVisibility(xz, h0) * forestVisibility(xz);
    // Direct energy available for one diffuse bounce. Include local
    // grade and canopy. A shadowed neighbour cannot return sunlight.
    vec2 x = vec2(uTexel,0.);
    vec2 z = x.yx;
    vec3 n = normalize(vec3(sampleH(xz-x)-sampleH(xz+x),2.*uTexel,
                            sampleH(xz-z)-sampleH(xz+z)));
    float canopy = uForestShadow>0. ? canopyAt(vUv) : 0.;
    float ground = vis*cityLight(xz,h0);
    float flux = ground*max(0.,dot(n,uSunDir))*(1.-.76*canopy);
    gl_FragColor = vec4(vis,ground,flux,1.);
  }
`;

// Gather on a separate target once per solar change. The blue channel
// travels with visibility so no extra samples are needed at run time.
const FRAG_BOUNCE = /* glsl */ `
  uniform sampler2D uIncident;
  varying vec2 vUv;
  void main() {
    vec2 r = 3.5/vec2(textureSize(uIncident,0));
    vec2 x = vec2(r.x,0.), y = vec2(0.,r.y);
    vec2 a = 2.*r, b = vec2(a.x,-a.y);
    vec2 sun = texture2D(uIncident,vUv).rg;
    float nearFlux = texture2D(uIncident,vUv+x).b + texture2D(uIncident,vUv-x).b
                   + texture2D(uIncident,vUv+y).b + texture2D(uIncident,vUv-y).b;
    float farFlux = texture2D(uIncident,vUv+a).b + texture2D(uIncident,vUv-a).b
                  + texture2D(uIncident,vUv+b).b + texture2D(uIncident,vUv-b).b;
    gl_FragColor = vec4(sun,.16*nearFlux+.09*farFlux,1.);
  }
`;

const FRAG_SKY = /* glsl */ `
  ${FRAG_COMMON}

  // Largest tangent of the elevation angle from (xz, h0) toward the horizon along one azimuth.
  float horizonTan(vec2 xz, float h0, vec2 dir) {
    float maxTan = 0.0;
    float d = uTexel * 1.5;
    for (int i = 0; i < SKY_STEPS; i++) {
      vec2 p = xz + dir * d;
      if (outside(p)) break;
      float h = sampleH(p);
      maxTan = max(maxTan, (h - h0 - uBias) / d);
      d *= SKY_GROWTH;
    }
    return maxTan;
  }

  void main() {
    vec2 xz = uOrigin + vUv * uWorld;
    float h0 = sampleH(xz);

    // 1) Sky visibility with an exaggerated horizon (valleys, couloirs and cliff bases read clearly on snow,
    //    where the physically exact term is almost flat because snow albedo is so high).
    float acc = 0.0;
    for (int a = 0; a < SKY_AZ; a++) {
      float ang = (float(a) + 0.5) / float(SKY_AZ) * 6.28318530718;
      vec2 dir = vec2(cos(ang), sin(ang));
      float hAng = atan(horizonTan(xz, h0, dir));
      acc += 1.0 - sin(min(hAng * uAoPower, 1.5707963));
    }
    float sky = acc / float(SKY_AZ);

    // 2) Multi-scale topographic position index: ridges (+) catch more sky and bounce light,
    //    hollows (-) sit in shade. This is what gives a featureless snowfield readable macro shape.
    float sumNear = 0.0;
    float sumFar = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec2 d = vec2(cos(a), sin(a));
      sumNear += sampleH(xz + d * uTpiNear);
      sumFar += sampleH(xz + d * uTpiFar);
    }
    float tpi = (h0 - sumNear / 8.0) / uTpiNear * 0.6 + (h0 - sumFar / 8.0) / uTpiFar * 0.4;
    float expo = clamp(0.5 + tpi * uTpiGain, 0.0, 1.0);
    // Preserve horizon visibility in B. Add local canopy occlusion
    // only to the ambient channel, retaining open groomer corridors.
    float canopy = uForestShadow>0. ? .24*canopyAt(vUv)*(1.-texture2D(uSplat,vUv).r) : 0.;
    float ambient = sky * mix(1.0 - uTpiAmp, 1.0 + uTpiAmp, expo) * (1.-canopy);

    // R = combined ambient factor (0..1.5 range stored as 0..1), G = exposure, B = raw sky visibility
    gl_FragColor = vec4(clamp(ambient / 1.5, 0.0, 1.0), expo, sky, 1.0);
  }
`;

export class TerrainLightBaker {
  private quad: FullScreenQuad;
  private heightTex: THREE.DataTexture | null = null;
  private incident: THREE.WebGLRenderTarget;
  private bounceMat: THREE.ShaderMaterial;
  private sunMat: THREE.ShaderMaterial;
  private skyMat: THREE.ShaderMaterial;
  private sunRT: THREE.WebGLRenderTarget;
  private skyRT: THREE.WebGLRenderTarget;
  private snowAtlas?: THREE.FramebufferTexture;
  private src: HeightFieldSource | null = null;
  private maxH = 0;
  private minH = 0;
  private opts: Required<Omit<TerrainLightBakeOptions, 'splat'>> & { splat: THREE.Texture | null };

  constructor(private renderer: THREE.WebGLRenderer, options: TerrainLightBakeOptions = {}) {
    this.opts = {
      resolution: options.resolution ?? 1024,
      sunSteps: options.sunSteps ?? 160,
      sunGrowth: options.sunGrowth ?? 1.04,
      softness: options.softness ?? 12,
      bias: options.bias ?? 1.2,
      skyAzimuths: options.skyAzimuths ?? 12,
      skySteps: options.skySteps ?? 44,
      skyGrowth: options.skyGrowth ?? 1.1,
      aoPower: options.aoPower ?? 2.2,
      tpiNear: options.tpiNear ?? 40,
      tpiFar: options.tpiFar ?? 180,
      tpiGain: options.tpiGain ?? 2.4,
      tpiAmp: options.tpiAmp ?? 0.22,
      splat: options.splat ?? null,
      treeHeight: options.treeHeight ?? 13,
      forestShadow: options.forestShadow ?? 0,
    };

    const makeRT = (size: number) =>
      new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: false,
      });

    this.incident = makeRT(this.opts.resolution);
    this.bounceMat = new THREE.ShaderMaterial({
      uniforms: {uIncident:{value:this.incident.texture}},
      vertexShader: VERT, fragmentShader: FRAG_BOUNCE,
      depthTest:false, depthWrite:false, toneMapped:false,
    });
    this.sunRT = makeRT(this.opts.resolution);
    this.skyRT = makeRT(Math.min(this.opts.resolution, 512));

    const sharedUniforms = () => ({
      uHeight: { value: null as THREE.Texture | null },
      uSplat: { value: null as THREE.Texture | null },
      uDistrict: {value:null as THREE.Texture|null},
      uHasDistrict: {value:false},
      uGrid: { value: 1025 },
      uWorld: { value: 8400 },
      uOrigin: { value: new THREE.Vector2(-4200, -4200) },
      uTexel: { value: 8.2 },
      uCenter: { value: 0 },
      uHalf: { value: 4200 },
      uMaxH: { value: 1000 },
      uBias: { value: this.opts.bias },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSoft: { value: this.opts.softness },
      uForestShadow: { value: this.opts.forestShadow },
      uTreeH: { value: this.opts.treeHeight },
      uAoPower: { value: this.opts.aoPower },
      uTpiNear: { value: this.opts.tpiNear },
      uTpiFar: { value: this.opts.tpiFar },
      uTpiGain: { value: this.opts.tpiGain },
      uTpiAmp: { value: this.opts.tpiAmp },
    });

    this.sunMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms(),
      vertexShader: VERT,
      fragmentShader: FRAG_SUN,
      defines: { SUN_STEPS: this.opts.sunSteps, SUN_GROWTH: this.opts.sunGrowth.toFixed(4) },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.skyMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms(),
      vertexShader: VERT,
      fragmentShader: FRAG_SKY,
      defines: {
        SKY_AZ: this.opts.skyAzimuths,
        SKY_STEPS: this.opts.skySteps,
        SKY_GROWTH: this.opts.skyGrowth.toFixed(4),
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.quad = new FullScreenQuad(this.sunMat);
  }

  /** Read-only DEM for the small visor reflection shader. No extra upload. */
  public get heightTexture() { return this.heightTex; }

  public get sunTexture(): THREE.Texture {
    return this.sunRT.texture;
  }

  public get skyTexture(): THREE.Texture {
    return this.skyRT.texture;
  }

  /** Upload the DEM as an R32F texture and remember its bounds. */
  public setHeightField(src: HeightFieldSource): void {
    this.src = src;
    this.heightTex?.dispose();
    const tex = new THREE.DataTexture(src.heights, src.gridSize, src.gridSize, THREE.RedFormat, THREE.FloatType);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.heightTex = tex;

    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < src.heights.length; i++) {
      const h = src.heights[i];
      if (h < min) min = h;
      if (h > max) max = h;
    }
    this.minH = min;
    this.maxH = max;

    for (const mat of [this.sunMat, this.skyMat]) {
      const u = mat.uniforms;
      u.uHeight.value = tex;
      u.uSplat.value = this.opts.splat;
      u.uGrid.value = src.gridSize;
      u.uWorld.value = src.worldSize;
      u.uOrigin.value.set(src.minX, src.minZ);
      u.uTexel.value = src.worldSize / (src.gridSize - 1);
      u.uCenter.value = src.minX + src.worldSize * 0.5;
      u.uHalf.value = src.worldSize * 0.5;
      u.uMaxH.value = max + 1;
      u.uBias.value = this.opts.bias;
      u.uSoft.value = this.opts.softness;
      u.uForestShadow.value = this.opts.forestShadow;
      u.uTreeH.value = this.opts.treeHeight;
      u.uAoPower.value = this.opts.aoPower;
      u.uTpiNear.value = this.opts.tpiNear;
      u.uTpiFar.value = this.opts.tpiFar;
      u.uTpiGain.value = this.opts.tpiGain;
      u.uTpiAmp.value = this.opts.tpiAmp;
    }
  }

  public setSplat(splat: THREE.Texture | null): void {
    this.opts.splat = splat;
    this.sunMat.uniforms.uSplat.value = this.skyMat.uniforms.uSplat.value = splat;
    this.skyMat.uniforms.uSplat.value = splat;
  }

  public setDistrict(map?:THREE.Texture){
    this.sunMat.uniforms.uDistrict.value=this.skyMat.uniforms.uDistrict.value=map??null;
    this.sunMat.uniforms.uHasDistrict.value=this.skyMat.uniforms.uHasDistrict.value=!!map;
  }

  public setForestShadow(strength: number): void {
    this.opts.forestShadow = strength;
    this.sunMat.uniforms.uForestShadow.value = this.skyMat.uniforms.uForestShadow.value = strength;
  }

  // Only the inner snow materials need the two bakes on one unit.
  // Keep native RGBA8 texels and linear filtering. Copy on the GPU
  // at bake time, never read back or repack during a ride.
  public get snowTexture(): THREE.Texture {
    if (!this.snowAtlas) {
      const atlas = new THREE.FramebufferTexture(this.sunRT.width + this.skyRT.width, this.sunRT.height);
      atlas.minFilter = atlas.magFilter = THREE.LinearFilter;
      atlas.flipY = false;
      this.renderer.copyTextureToTexture(this.sunRT.texture, atlas);
      this.renderer.copyTextureToTexture(this.skyRT.texture, atlas, null, new THREE.Vector2(this.sunRT.width, 0));
      this.snowAtlas = atlas;
    }
    return this.snowAtlas;
  }

  /** Bake (or re-bake) the soft direct-sun visibility mask for the given sun direction. */
  public bakeSun(sunDir: THREE.Vector3): THREE.Texture {
    if (!this.src || !this.heightTex) return this.sunRT.texture;
    this.sunMat.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.renderTo(this.incident, this.sunMat);
    this.renderTo(this.sunRT, this.bounceMat);
    if (this.snowAtlas) this.renderer.copyTextureToTexture(this.sunRT.texture, this.snowAtlas);
    return this.sunRT.texture;
  }

  /** Bake the time-independent sky visibility (terrain ambient occlusion) mask. */
  public bakeSky(): THREE.Texture {
    if (!this.src || !this.heightTex) return this.skyRT.texture;
    this.renderTo(this.skyRT, this.skyMat);
    if (this.snowAtlas) this.renderer.copyTextureToTexture(this.skyRT.texture, this.snowAtlas, null, new THREE.Vector2(this.sunRT.width, 0));
    return this.skyRT.texture;
  }

  private renderTo(target: THREE.WebGLRenderTarget, mat: THREE.ShaderMaterial): void {
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = false;
    this.quad.material = mat;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
  }

  public dispose(): void {
    this.heightTex?.dispose();
    this.incident.dispose();
    this.bounceMat.dispose();
    this.sunRT.dispose();
    this.skyRT.dispose();
    this.snowAtlas?.dispose();
    this.sunMat.dispose();
    this.skyMat.dispose();
    this.quad.dispose();
  }
}
