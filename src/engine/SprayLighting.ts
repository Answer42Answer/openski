import * as THREE from 'three';
import { alpineAir, alpineSun } from './AlpineAir';
import { terrainLightUniforms } from './TerrainLighting';
import { getSnowSpriteAtlas } from './SnowSpriteAtlas';

/**
 * Shared lighting, shadow-map, sprite-atlas, and atmospheric uniforms for all airborne snow
 * (`SprayVolume` grains/clumps & sheet/powder puffs, `BlowingSnow`, `CanopySnowfall`).
 *
 * Joins the exact baked terrain-light masks (`terrainLightUniforms.uTlSunVis` & `uTlSkyVis`),
 * directional sun shadow depth map (`terrain.snowDepth`), and live scene sun/hemisphere lights
 * so snow in shadow matches the surrounding shadowed snow rather than glowing flat grey-white,
 * while backlit sunlit spray glows via dual-lobe Mie forward scattering.
 */
export interface AirborneSnowUniforms {
  [uniform: string]: THREE.IUniform;
  uSnowTime: { value: number };
  uTlSunVis: { value: THREE.Texture };
  uTlSkyVis: { value: THREE.Texture };
  uTlBounds: { value: THREE.Vector4 };
  uTlSunStrength: { value: number };
  uTlAoStrength: { value: number };
  uTlDebug: { value: number };
  uSnowDepth: { value: THREE.DepthTexture | null };
  uSunShadowMatrix: { value: THREE.Matrix4 };
  uHasSunShadow: { value: number };
  uSnowAtlas: { value: THREE.DataTexture };
  uTintColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunIntensity: { value: number };
  uHemiSky: { value: THREE.Color };
  uHemiGround: { value: THREE.Color };
  uHemiIntensity: { value: number };
  uNightFactor: { value: number };
  uFloodIntensity: { value: number };
  uAlpineSun: { value: THREE.Vector4 };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uWindVec: { value: THREE.Vector3 };
  uBufferHeight: { value: number };
  uRiderPos: { value: THREE.Vector3 };
}

export function createAirborneSnowUniforms(snowDepth?: THREE.DepthTexture): AirborneSnowUniforms {
  return {
    uSnowTime: { value: 0 },
    uTlSunVis: terrainLightUniforms.uTlSunVis,
    uTlSkyVis: terrainLightUniforms.uTlSkyVis,
    uTlBounds: terrainLightUniforms.uTlBounds,
    uTlSunStrength: terrainLightUniforms.uTlSunStrength,
    uTlAoStrength: terrainLightUniforms.uTlAoStrength,
    uTlDebug: terrainLightUniforms.uTlDebug,
    uSnowDepth: { value: snowDepth ?? null },
    uSunShadowMatrix: { value: new THREE.Matrix4() },
    uHasSunShadow: { value: 0 },
    uSnowAtlas: { value: getSnowSpriteAtlas() },
    uTintColor: { value: new THREE.Color(0xffffff) },
    uSunDir: { value: new THREE.Vector3(-0.75, 0.28, 0.58).normalize() },
    uSunColor: { value: new THREE.Color(0xfff6e7) },
    uSunIntensity: { value: 9.6 },
    uHemiSky: { value: new THREE.Color(0x90adda) },
    uHemiGround: { value: new THREE.Color(0xd6e1ee) },
    uHemiIntensity: { value: 1.69 },
    uNightFactor: { value: 0.0 },
    uFloodIntensity: { value: 0.0 },
    uAlpineSun: alpineSun,
    uFogColor: { value: new THREE.Color(0xb8cfe8) },
    uFogDensity: { value: 0.000055 },
    uWindVec: { value: new THREE.Vector3(-2.2, 0.0, 1.1) },
    uBufferHeight: { value: 720 },
    uRiderPos: { value: new THREE.Vector3(0, -1000, 0) },
  };
}

/** 4-vertex unit quad in [-0.5, 0.5]^2 (optimal for tiny 1.6–12 cm grains & clumps: fewest VS calls). */
export function buildUnitQuad(): { positions: Float32Array; indices: Uint16Array } {
  const positions = new Float32Array([
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
     0.5,  0.5, 0,
    -0.5,  0.5, 0,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  return { positions, indices };
}

/** Trimmed 6-vertex hexagon inscribed in [-0.5, 0.5]^2 (cuts ~25% empty corner pixels on larger puffs). */
export function buildTrimmedHexQuad(): { positions: Float32Array; indices: Uint16Array } {
  const positions = new Float32Array([
    -0.50, -0.25, 0,
     0.00, -0.50, 0,
     0.50, -0.25, 0,
     0.50,  0.25, 0,
     0.00,  0.50, 0,
    -0.50,  0.25, 0,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  return { positions, indices };
}

/** Pack local terrain gradient (dY/dX, dY/dZ) into a single float for ground-bed height tracking. */
export function packSlopeXZ(slopeX: number, slopeZ: number): number {
  const qx = Math.round(THREE.MathUtils.clamp(slopeX, -1.6, 1.6) * 250 + 400);
  const qz = THREE.MathUtils.clamp(slopeZ, -1.6, 1.6) * 250 + 400;
  return qx * 1024 + qz;
}

export interface BufferUpdateRange {
  start: number;
  count: number;
}

export function createUpdateRangePool(capacity = 4): BufferUpdateRange[] {
  return Array.from({ length: capacity }, () => ({ start: 0, count: 0 }));
}

/** Zero-allocation pooled replacement for `addUpdateRange` with alias-safe bounded range count. */
export function pushPooledUpdateRange(
  attr: THREE.BufferAttribute | THREE.InterleavedBuffer,
  pool: BufferUpdateRange[],
  start: number,
  count: number
): void {
  if (count <= 0) return;
  const ranges = attr.updateRanges;
  const end = start + count;
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const rEnd = r.start + r.count;
    if (start <= rEnd + 1 && end >= r.start - 1) {
      const mergedStart = Math.min(r.start, start);
      r.count = Math.max(rEnd, end) - mergedStart;
      r.start = mergedStart;
      attr.needsUpdate = true;
      return;
    }
  }
  if (ranges.length < pool.length) {
    // Pick an unused slot from pool (safe even after Three.js in-place sort/merge!)
    let slot: BufferUpdateRange | null = null;
    for (let p = 0; p < pool.length; p++) {
      const cand = pool[p];
      let used = false;
      for (let i = 0; i < ranges.length; i++) {
        if (ranges[i] === cand) {
          used = true;
          break;
        }
      }
      if (!used) {
        slot = cand;
        break;
      }
    }
    if (slot) {
      slot.start = start;
      slot.count = count;
      ranges.push(slot);
      attr.needsUpdate = true;
      return;
    }
  }
  let minS = start;
  let maxE = end;
  for (let i = 0; i < ranges.length; i++) {
    minS = Math.min(minS, ranges[i].start);
    maxE = Math.max(maxE, ranges[i].start + ranges[i].count);
  }
  ranges.length = 1;
  const slot = pool[0];
  slot.start = minS;
  slot.count = maxE - minS;
  ranges[0] = slot;
  attr.needsUpdate = true;
}

/**
 * Vertex-stage terrain light, 1-tap shadow map, physically matched sky-shadow radiance,
 * dual-lobe Mie backlit scatter, night floodlight, and aerial perspective helpers.
 */
export const AIRBORNE_SNOW_VERT_PARS = /* glsl */ `
  uniform float uSnowTime;
  uniform sampler2D uTlSunVis;
  uniform sampler2D uTlSkyVis;
  uniform vec4 uTlBounds;
  uniform float uTlSunStrength;
  uniform float uTlAoStrength;
  uniform float uTlDebug;
  #ifdef USE_SNOW_SHADOW
    uniform highp sampler2DShadow uSnowDepth;
  #endif
  uniform mat4 uSunShadowMatrix;
  uniform float uHasSunShadow;
  uniform vec3 uTintColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uHemiSky;
  uniform vec3 uHemiGround;
  uniform float uHemiIntensity;
  uniform float uNightFactor;
  uniform float uFloodIntensity;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uWindVec;
  uniform float uBufferHeight;
  uniform vec3 uRiderPos;
  ${alpineAir}

  vec2 unpackSlopeXZ(float packedVal) {
    float qx = floor(packedVal * (1.0 / 1024.0));
    float qz = packedVal - qx * 1024.0;
    return vec2((qx - 400.0) * 0.004, (qz - 400.0) * 0.004);
  }

  vec4 sampleMacroSnowLight(vec2 worldXZ) {
    vec2 uv = clamp((worldXZ - uTlBounds.xy) / max(vec2(1.0), uTlBounds.zw), 0.0, 1.0);
    vec3 sunTex = textureLod(uTlSunVis, uv, 0.0).rgb;
    vec4 skyTex = textureLod(uTlSkyVis, uv, 0.0);
    float sunVis = mix(1.0, sunTex.r, uTlSunStrength);
    float skyVis = mix(1.0, clamp(skyTex.r * 1.5, 0.68, 1.08), uTlAoStrength);
    float bounce = sunTex.b * uTlSunStrength;
    float expo = mix(0.5, skyTex.g, uTlAoStrength);
    return vec4(sunVis, skyVis, bounce, expo);
  }

  float sampleLocalSnowShadow(vec3 worldPos, float macroSun) {
    #ifdef USE_SNOW_SHADOW
      if (uHasSunShadow > 0.5 && macroSun > 0.02) {
        vec4 sc = uSunShadowMatrix * vec4(worldPos, 1.0);
        vec3 p = sc.xyz / max(0.0001, sc.w);
        vec2 margin = abs(p.xy * 2.0 - 1.0);
        float edge = max(margin.x, margin.y);
        if (edge < 0.992 && p.z > 0.0 && p.z < 1.0) {
          float penumbra = 1.0 - smoothstep(0.81, 0.992, edge);
          float lit = texture(uSnowDepth, vec3(p.xy, p.z - 0.00022));
          return mix(1.0, lit, penumbra);
        }
      }
    #endif
    return 1.0;
  }

  /**
   * Compute lit-face color, cool self-shadowed belly color, backlit Mie rim glow, and sun visibility.
   * Joins the exact baked terrain-light masks (uTlSunVis, uTlSkyVis) and optional 1-tap shadow map.
   *
   * When powderMode > 0 (deep powder waves & breaking crests), internal self-shadowing deepens the
   * cool-blue underside belly (0.54x) while unoccluded zenith skylight lifts ONLY the top/crest
   * (~1.30x), making dense curling powder waves cleanly sculpted and readable in mountain shade
   * without any global brightness boost.
   */
  void computeSnowVertexLight(
    vec3 worldPos,
    float camDist,
    float backlitScale,
    float powderMode,
    float useLocalShadow,
    out vec3 litCol,
    out vec3 shadeCol,
    out vec3 rimGlow,
    out float outSunVis
  ) {
    vec4 macro = sampleMacroSnowLight(worldPos.xz);
    float localShadow = useLocalShadow > 0.5 ? sampleLocalSnowShadow(worldPos, macro.x) : 1.0;

    if (uTlDebug > 0.5) {
      vec3 dbg = uTlDebug < 1.5 ? vec3(macro.x * localShadow)
               : uTlDebug < 2.5 ? vec3(macro.y)
               : vec3(macro.w);
      litCol = dbg;
      shadeCol = dbg;
      rimGlow = vec3(0.0);
      outSunVis = macro.x * localShadow;
      return;
    }

    float sunVis = macro.x * localShadow;
    float skyVis = macro.y;
    float bounce = macro.z;
    outSunVis = sunVis;

    vec3 viewDir = (worldPos - cameraPosition) / max(0.001, camDist);
    float daylight = 1.0 - smoothstep(0.28, 0.94, uNightFactor);
    float sunGate = daylight * sunVis;
    float solarElev = smoothstep(0.06, 0.42, max(0.0, uSunDir.y));

    // Dual-lobe Henyey-Greenstein forward scattering (skipped cheaply when in full shadow)
    float miePhase = 0.0;
    float retro = 0.0;
    if (sunGate > 0.005) {
      float cosTheta = clamp(dot(viewDir, uSunDir), -1.0, 1.0);
      float dBroad = max(0.24, 1.3025 - 1.10 * cosTheta);
      float hgBroad = 0.174 / (dBroad * sqrt(dBroad));
      float dTight = max(0.11, 1.6084 - 1.56 * cosTheta);
      float hgTight = 0.098 / (dTight * sqrt(dTight));
      miePhase = 0.48 * hgBroad + 0.38 * hgTight;
      retro = pow(max(0.0, -cosTheta), 1.6) * 0.18;
    }

    // Exact shadow-matched indirect light (mirrors TerrainMaterial's RECIPROCAL_PI * albedo budget).
    vec3 skyIrrad = uHemiSky * (uHemiIntensity * skyVis);
    vec3 valleyFill = vec3(0.24, 0.29, 0.37) * daylight;
    float localBounceGate = 0.26 + 0.74 * localShadow;
    vec3 groundBounce = uSunColor * (uSunIntensity * bounce * 0.052 * localBounceGate * daylight);
    vec3 sunsetHorizon = vec3(1.10, 0.50, 0.16) * (uAlpineSun.w * (0.20 + 0.80 * localShadow) * skyVis * 0.34);

    vec3 shadowLitBase = (skyIrrad + valleyFill + groundBounce + sunsetHorizon) * (0.31831 * 1.15);

    // Sculptural shade contrast for deep powder waves: unoccluded zenith skylight & fresh aerated
    // multiple-scattering white on the sky-facing top/crest, balanced against a darker cool-blue
    // self-shadowed belly underneath — keeps average luminance grounded with zero global boost!
    float skyVisTop = mix(skyVis, min(1.12, skyVis + 0.20), 0.72 * powderMode);
    float skyLuma = dot(uHemiSky, vec3(0.26, 0.60, 0.14));
    vec3 aeratedSky = mix(uHemiSky, vec3(skyLuma * 1.10), 0.30 * powderMode);
    vec3 topIrrad = aeratedSky * (uHemiIntensity * skyVisTop)
                  + valleyFill * (1.0 + 0.12 * powderMode)
                  + groundBounce
                  + sunsetHorizon;
    vec3 shadowLit = mix(shadowLitBase, topIrrad * (0.31831 * 1.34), powderMode);
    vec3 shadowBelly = shadowLitBase * mix(vec3(0.76, 0.80, 0.88), vec3(0.54, 0.61, 0.74), powderMode);

    // Night skiing stadium floodlights near the rider
    vec3 nightLamp = vec3(0.0);
    if (uFloodIntensity > 0.01) {
      float dRider = length(worldPos - uRiderPos);
      float att = 1.0 / (1.0 + 0.018 * dRider * dRider);
      nightLamp = vec3(1.0, 0.94, 0.82) * (uFloodIntensity * 1.25 * att);
    }

    vec3 sunTint = mix(uSunColor, uTintColor * uSunColor, 0.35);
    vec3 sunDirect = sunTint * (uSunIntensity * (0.34 + 0.28 * solarElev) * (0.31831 * 0.96) * sunGate);

    shadeCol = shadowBelly + sunDirect * mix(0.24, 0.20, powderMode) + nightLamp * 0.42;
    litCol = shadowLit + sunDirect * (1.0 + retro) + nightLamp;
    rimGlow = sunTint * (uSunIntensity * 0.31831 * miePhase * backlitScale * 0.58 * sunGate);

    if (camDist > 82.0) {
      litCol = throughAir(litCol, worldPos, uFogColor, uFogDensity);
      shadeCol = throughAir(shadeCol, worldPos, uFogColor, uFogDensity);
      rimGlow *= exp(-uFogDensity * camDist * 0.65);
    }

    // Strict IEEE-754 finite guard so HDR bloom never sees NaN/Inf
    litCol = clamp(litCol, vec3(0.0), vec3(8.0));
    shadeCol = clamp(shadeCol, vec3(0.0), vec3(8.0));
    rimGlow = clamp(rimGlow, vec3(0.0), vec3(6.0));
  }

  /** Compute atlas tile UV in [0..1]^2 for a 4x4 grid with optional mirror flip. */
  vec2 snowAtlasUv(vec2 unitPos, float tileIndex, float flipX, float flipY) {
    float col = mod(tileIndex, 4.0);
    float row = floor(tileIndex * 0.25);
    vec2 localUv = vec2(
      unitPos.x * flipX + 0.5,
      unitPos.y * flipY + 0.5
    );
    // Slight inset stays well inside each tile's 3 px transparent guard border
    localUv = mix(vec2(0.02), vec2(0.98), clamp(localUv, 0.0, 1.0));
    return (vec2(col, row) + localUv) * 0.25;
  }
`;

/**
 * Ultra-lean shared fragment shader for grains, clumps, sheet/powder puffs, canopy snow & spindrift.
 * Executes 1 cached 256x256 atlas lookup + baked 3D normal & macro vertical self-shadowing + Mie glow.
 */
export const AIRBORNE_SNOW_FRAG_SHADER = /* glsl */ `
  uniform sampler2D uSnowAtlas;
  varying vec2 vAtlasUv;
  varying vec2 vSunInQuad;
  varying vec3 vLitColor;
  varying vec3 vShadeColor;
  varying vec3 vBacklitGlow;
  varying float vAlpha;
  varying float vQuadShade;
  varying float vCoreBoost;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec4 tex = texture2D(uSnowAtlas, vAtlasUv);
    // Strengthen dense snow interior while preserving FBM-torn ragged outer margins (zero round-ball inflation)
    float mask = mix(tex.r, smoothstep(0.08, 0.86, tex.r) * (0.68 + 0.32 * tex.r), vCoreBoost);
    float alpha = clamp(mask * vAlpha, 0.0, 0.97);
    if (alpha <= 0.008) discard;

    // Baked 3D micro-normal (B, A) + wave-level self-shadowing (darker belly, sky-lit crest)
    vec2 n2 = tex.ba * 2.0 - 1.0;
    float bellyOccl = tex.g * max(0.0, -vQuadShade) * 0.36;
    float litMix = clamp(
      0.46 + 0.44 * dot(n2, vSunInQuad) + 0.58 * vQuadShade - bellyOccl + 0.12 * (1.0 - tex.g),
      0.0,
      1.0
    );
    // Thin feathery rims (low tex.g) transmit backlit Mie sun glow most strongly
    vec3 col = mix(vShadeColor, vLitColor, litMix) + vBacklitGlow * (1.0 - tex.g * 0.74);
    gl_FragColor = vec4(col, alpha);
  }
`;
