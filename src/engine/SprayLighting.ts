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

/** Zero-allocation pooled replacement for `addUpdateRange` with bounded range count. */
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
    const slot = pool[ranges.length];
    slot.start = start;
    slot.count = count;
    ranges.push(slot);
  } else {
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
  }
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
   * Compute lit-face color, cool shadow-belly color, and backlit Mie rim glow in vertex stage.
   * Uses the same Lambert RECIPROCAL_PI + live hemiSky + locally-shadow-gated bounce budget as
   * TerrainMaterial so spray inside tree or mountain shadows matches the shadowed snow around it
   * (never brighter or flat grey-white), while sunlit backlit spray glows luminously.
   */
  void computeSnowVertexLight(
    vec3 worldPos,
    float camDist,
    float backlitScale,
    out vec3 litCol,
    out vec3 shadeCol,
    out vec3 rimGlow
  ) {
    vec4 macro = sampleMacroSnowLight(worldPos.xz);
    float localShadow = sampleLocalSnowShadow(worldPos, macro.x);

    if (uTlDebug > 0.5) {
      vec3 dbg = uTlDebug < 1.5 ? vec3(macro.x * localShadow)
               : uTlDebug < 2.5 ? vec3(macro.y)
               : vec3(macro.w);
      litCol = dbg;
      shadeCol = dbg;
      rimGlow = vec3(0.0);
      return;
    }

    float sunVis = macro.x * localShadow;
    float skyVis = macro.y;
    float bounce = macro.z;

    vec3 viewDir = (worldPos - cameraPosition) / max(0.001, camDist);
    float daylight = 1.0 - smoothstep(0.28, 0.94, uNightFactor);
    float sunGate = daylight * sunVis;
    float solarElev = smoothstep(0.06, 0.42, max(0.0, uSunDir.y));

    // Dual-lobe Henyey-Greenstein forward scattering:
    //   broad silver-lining lobe (g=0.55) + tight backlit glow peak (g=0.78)
    float cosTheta = clamp(dot(viewDir, uSunDir), -1.0, 1.0);
    float dBroad = max(0.24, 1.3025 - 1.10 * cosTheta);
    float hgBroad = 0.174 / (dBroad * sqrt(dBroad));
    float dTight = max(0.11, 1.6084 - 1.56 * cosTheta);
    float hgTight = 0.098 / (dTight * sqrt(dTight));
    float miePhase = 0.48 * hgBroad + 0.38 * hgTight;
    float retro = pow(max(0.0, -cosTheta), 1.6) * 0.18;

    // Exact shadow-matched indirect light (mirrors TerrainMaterial's RECIPROCAL_PI * albedo budget).
    // Attenuate macro snow bounce inside local tree/rider shadows so shaded spray never lifts above
    // the shadowed piste snow around it.
    vec3 skyIrrad = uHemiSky * (uHemiIntensity * skyVis);
    vec3 valleyFill = vec3(0.24, 0.29, 0.37) * daylight;
    float localBounceGate = 0.26 + 0.74 * localShadow;
    vec3 groundBounce = uSunColor * (uSunIntensity * bounce * 0.052 * localBounceGate * daylight);
    vec3 sunsetHorizon = vec3(1.10, 0.50, 0.16) * (uAlpineSun.w * (0.20 + 0.80 * localShadow) * skyVis * 0.34);

    // Lambert snow reflectance (1 / PI * freshSnowAlbedo) calibrated to match shadowed snow:
    // sky-facing crests sit just above compacted shadowed piste in cool alpine blue (~1.08x),
    // undersides sit just below (~0.88x) — never glowing flat grey-white in shadow!
    vec3 shadowLit = (skyIrrad + valleyFill + groundBounce + sunsetHorizon) * (0.31831 * 1.15);
    vec3 shadowBelly = shadowLit * vec3(0.76, 0.80, 0.88);

    // Night skiing stadium floodlights near the rider
    vec3 nightLamp = vec3(0.0);
    if (uFloodIntensity > 0.01) {
      float dRider = length(worldPos - uRiderPos);
      float att = 1.0 / (1.0 + 0.018 * dRider * dRider);
      nightLamp = vec3(1.0, 0.94, 0.82) * (uFloodIntensity * 1.25 * att);
    }

    vec3 sunTint = mix(uSunColor, uTintColor * uSunColor, 0.35);
    vec3 sunDirect = sunTint * (uSunIntensity * (0.25 + 0.23 * solarElev) * (0.31831 * 0.92) * sunGate);

    // In shadow (sunGate == 0): litCol == shadowLit (matches surrounding shadowed snow!), rimGlow == 0.
    // In sun (sunGate > 0): crisp white sunlit crests, airy cool-blue undersides, radiant backlit glow!
    shadeCol = shadowBelly + sunDirect * 0.28 + nightLamp * 0.42;
    litCol = shadowLit + sunDirect * (1.0 + retro) + nightLamp;
    rimGlow = sunTint * (uSunIntensity * 0.31831 * miePhase * backlitScale * 0.56 * sunGate);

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
 * Executes 1 cached 256x256 atlas lookup + baked 3D normal lighting + backlit thin-rim glow.
 */
export const AIRBORNE_SNOW_FRAG_SHADER = /* glsl */ `
  uniform sampler2D uSnowAtlas;
  varying vec2 vAtlasUv;
  varying vec2 vSunInQuad;
  varying vec3 vLitColor;
  varying vec3 vShadeColor;
  varying vec3 vBacklitGlow;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec4 tex = texture2D(uSnowAtlas, vAtlasUv);
    float alpha = clamp(tex.r * vAlpha, 0.0, 0.96);
    if (alpha <= 0.008) discard;

    // Baked 3D micro-normal (B, A): crisp on grains/clumps, very gentle on clouds so overlapping puffs merge
    vec2 n2 = tex.ba * 2.0 - 1.0;
    float litMix = clamp(0.48 + 0.52 * dot(n2, vSunInQuad) + 0.14 * (1.0 - tex.g), 0.0, 1.0);
    // Thin feathery rims (low tex.g) transmit backlit Mie sun glow most strongly
    vec3 col = mix(vShadeColor, vLitColor, litMix) + vBacklitGlow * (1.0 - tex.g * 0.76);
    gl_FragColor = vec4(col, alpha);
  }
`;
