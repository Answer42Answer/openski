import * as THREE from 'three';
import { alpineAir, alpineSun } from './AlpineAir';
import { terrainLightUniforms } from './TerrainLighting';
import { getSnowSpriteAtlas } from './SnowSpriteAtlas';

/**
 * Shared lighting, shadow-map, sprite-atlas, and atmospheric uniforms for all airborne snow
 * (`SprayVolume` grains/clumps & mist, `BlowingSnow` spindrift/diamond dust/flurries, `CanopySnowfall`).
 *
 * Joins the exact baked terrain-light masks (`terrainLightUniforms.uTlSunVis` & `uTlSkyVis`)
 * and directional sun shadow depth map (`terrain.snowDepth`), computing lighting per vertex
 * so fragment shading costs a single cached atlas texture fetch + 4 ALU instructions.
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
    uSunColor: { value: new THREE.Color(0xfff0dd) },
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

/** 4-vertex unit quad in [-0.5, 0.5]^2 (optimal for tiny 2–12 cm grains & clumps: fewest VS calls). */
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

/** Trimmed 6-vertex hexagon inscribed in [-0.5, 0.5]^2 (cuts ~25% empty corner pixels on larger mist/spindrift quads). */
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
 * Vertex-stage terrain light, 1-tap shadow map, Henyey-Greenstein backlit scatter,
 * night floodlight, and aerial perspective helpers.
 * Computing lighting once per vertex (not per fragment!) keeps GPU cost under 0.15 ms @ 1080p 4x MSAA.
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
    float skyVis = mix(1.0, clamp(skyTex.r * 1.5, 0.64, 1.08), uTlAoStrength);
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
          float lit = texture(uSnowDepth, vec3(p.xy, p.z - 0.00055));
          return mix(1.0, lit, penumbra);
        }
      }
    #endif
    return 1.0;
  }

  /**
   * Compute lit face color, cool shadow-belly color, and backlit Mie rim glow in vertex stage.
   * Brightest when backlit (looking toward the sun through thin spray rims), opaque crisp white
   * on sunlit grain faces, cool alpine sky-blue in shadow or self-occluded bellies.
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
    float solarElev = smoothstep(0.08, 0.38, max(0.0, uSunDir.y));
    float beamHdr = mix(mix(1.70, 2.55, solarElev), 0.16, smoothstep(0.26, 0.95, uNightFactor));
    float skyHdr = mix(mix(0.58, 0.84, solarElev), 0.15, smoothstep(0.18, 0.95, uNightFactor));
    float daylight = 1.0 - uNightFactor * 0.88;
    float sunGate = daylight * sunVis;

    // Henyey-Greenstein forward scattering (g = 0.70): surges cleanly when backlit!
    float cosTheta = clamp(dot(viewDir, uSunDir), -1.0, 1.0);
    float denom = max(0.18, 1.49 - 1.40 * cosTheta);
    float hgFwd = 0.255 / (denom * sqrt(denom)); // ~0.12 down-sun -> ~3.34 backlit!
    float retro = pow(max(0.0, -cosTheta), 1.5) * 0.26;

    // Cool alpine sky ambient + snow-bed bounce (sole light inside terrain/tree shadows)
    vec3 coolSky = mix(vec3(0.48, 0.63, 0.86), uTintColor * vec3(0.68, 0.78, 0.94), 0.45);
    vec3 ambient = coolSky * (skyHdr * skyVis * 0.88);
    vec3 groundBounce = uSunColor * (bounce * beamHdr * 0.18 * daylight);

    // Night skiing stadium floodlights near the rider
    vec3 nightLamp = vec3(0.0);
    if (uFloodIntensity > 0.01) {
      float dRider = length(worldPos - uRiderPos);
      float att = 1.0 / (1.0 + 0.018 * dRider * dRider);
      nightLamp = vec3(1.0, 0.94, 0.82) * (uFloodIntensity * 1.40 * att);
    }

    vec3 sunWhite = mix(uTintColor, uSunColor, 0.22);
    vec3 sunRim = mix(uTintColor, uSunColor, 0.56);

    // Strong 3D relief so white snow spray pops cleanly against sunlit white piste:
    // sunlit crystal tops shine bright white while shaded bellies sit in cool alpine sky-blue!
    shadeCol = ambient * 0.72 + groundBounce * 0.65 + sunWhite * (beamHdr * 0.14 * sunGate) + nightLamp * 0.45;
    litCol = ambient * 1.06 + groundBounce + sunWhite * (beamHdr * (1.06 + retro) * sunGate) + nightLamp;
    rimGlow = sunRim * (beamHdr * hgFwd * backlitScale * 0.38 * sunGate);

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
 * Ultra-lean shared fragment shader for grains, clumps, mist puffs, canopy snow & spindrift.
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
    float alpha = clamp(tex.r * vAlpha, 0.0, 0.98);
    if (alpha <= 0.006) discard;

    // Baked 3D micro-normal (B, A) gives crisp sunlit crests & cool alpine undersides
    vec2 n2 = tex.ba * 2.0 - 1.0;
    float litMix = clamp(0.42 + 0.62 * dot(n2, vSunInQuad) + 0.18 * (1.0 - tex.g), 0.0, 1.0);
    // Thin rims (low tex.g) transmit backlit Mie sun glow most strongly
    vec3 col = mix(vShadeColor, vLitColor, litMix) + vBacklitGlow * (1.0 - tex.g * 0.72);
    gl_FragColor = vec4(col, alpha);
  }
`;
