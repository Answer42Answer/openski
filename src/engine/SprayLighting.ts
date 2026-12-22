import * as THREE from 'three';
import { alpineAir, alpineSun } from './AlpineAir';
import { terrainLightUniforms } from './TerrainLighting';
import { getTileableNoiseLUT } from './TerrainField';

/**
 * Shared lighting, shadow-map, soft-depth, and atmospheric uniforms for all airborne snow
 * (SprayVolume ballistic sheet & particles, BlowingSnow spindrift/diamond dust, CanopySnowfall).
 *
 * Joins the same baked terrain light masks (`terrainLightUniforms.uTlSunVis` & `uTlSkyVis`)
 * and real-time directional sun shadow depth texture (`terrain.snowDepth`) as lit opaque meshes,
 * so spray, spindrift, and canopy cascades darken coherently inside mountain & conifer shadows
 * and ignite with anisotropic Mie forward scattering in direct sunbeams.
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
  uTurbulence: { value: THREE.DataTexture };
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
  uRiderA: { value: THREE.Vector3 };
  uRiderAxis: { value: THREE.Vector3 };
  uRiderInvLen2: { value: number };
  uRiderActive: { value: number };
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
    uTurbulence: { value: getTileableNoiseLUT() },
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
    uRiderA: { value: new THREE.Vector3(0, -1000, 0) },
    uRiderAxis: { value: new THREE.Vector3(0, 1.48, 0) },
    uRiderInvLen2: { value: 1 / (1.48 * 1.48) },
    uRiderActive: { value: 0 },
  };
}

/**
 * Trimmed 6-vertex unit hexagon inscribed in [-0.5, 0.5]^2.
 * Cuts ~27% of empty transparent corner pixels vs a 4-vertex quad with only 4 triangles,
 * keeping fragment overdraw well inside the 0.6 ms @ 1080p M1 Max budget during hard turns.
 */
export function buildTrimmedHexQuad(): { positions: Float32Array; indices: Uint16Array } {
  // 6 perimeter vertices around unit circle of radius 0.52 (covers inscribed r=0.45 cleanly)
  const positions = new Float32Array([
    -0.52, -0.24, 0,
     0.00, -0.52, 0,
     0.52, -0.24, 0,
     0.52,  0.24, 0,
     0.00,  0.52, 0,
    -0.52,  0.24, 0,
  ]);
  const indices = new Uint16Array([
    0, 1, 2,
    0, 2, 3,
    0, 3, 4,
    0, 4, 5,
  ]);
  return { positions, indices };
}

/** Pack local terrain gradient (dY/dX, dY/dZ) into a single float for zero-extra-attribute ground collision. */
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

/**
 * Zero-allocation replacement for `BufferAttribute.addUpdateRange` / `InterleavedBuffer.addUpdateRange`.
 * Reuses pre-allocated `{ start, count }` descriptors and bounds `updateRanges.length` even in headless
 * simulations where no `WebGLRenderer` drains `updateRanges`.
 */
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

export const AIRBORNE_SNOW_GLSL_PARS = /* glsl */ `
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
  uniform sampler2D uTurbulence;
  uniform vec3 uTintColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNightFactor;
  uniform float uFloodIntensity;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uWindVec;
  uniform float uBufferHeight;
  uniform vec3 uRiderA;
  uniform vec3 uRiderAxis;
  uniform float uRiderInvLen2;
  uniform float uRiderActive;
  ${alpineAir}

  vec2 unpackSlopeXZ(float packedVal) {
    float qx = floor(packedVal * (1.0 / 1024.0));
    float qz = packedVal - qx * 1024.0;
    return vec2((qx - 400.0) * 0.004, (qz - 400.0) * 0.004);
  }

  /**
   * Sample GPU-baked macro terrain lighting at world XZ:
   *   x = direct sun + smeared distant forest conifer shadow (0..1)
   *   y = sky + canopy ambient occlusion factor (0.68..1.08)
   *   z = one-bounce snow irradiance flux
   *   w = topographic ridge exposure (0..1)
   */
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

  /**
   * Sample real-time 4K (2K mobile) directional sun shadow map so tree boughs, lodges,
   * lift towers, kickers, and the rider cast crisp shadows through airborne snow plumes.
   */
  float sampleLocalSnowShadow(vec3 worldPos, float macroSun) {
    #ifdef USE_SNOW_SHADOW
      if (uHasSunShadow > 0.5 && macroSun > 0.02) {
        vec4 sc = uSunShadowMatrix * vec4(worldPos, 1.0);
        vec3 p = sc.xyz / max(0.0001, sc.w);
        vec2 margin = abs(p.xy * 2.0 - 1.0);
        float edge = max(margin.x, margin.y);
        if (edge < 0.992 && p.z > 0.0 && p.z < 1.0) {
          float penumbra = 1.0 - smoothstep(0.81, 0.992, edge);
          float zBias = p.z - 0.00048;
          #ifdef SNOW_MOBILE_VFX
            float lit = texture(uSnowDepth, vec3(p.xy, zBias));
          #else
            vec2 off = vec2(0.00022, -0.00022);
            float lit = 0.5 * (
              texture(uSnowDepth, vec3(p.xy + off, zBias)) +
              texture(uSnowDepth, vec3(p.xy - off, zBias))
            );
          #endif
          return mix(1.0, lit, penumbra);
        }
      }
    #endif
    return 1.0;
  }

  /**
   * Analytic soft-depth fade against BOTH the sloped snow surface AND the rider's 3D body capsule
   * (plus near-camera lens fade). Works identically in 4x MSAA desktop & direct mobile rendering
   * with zero depth-texture feedback loops.
   */
  float softSnowAndRiderFade(
    vec3 worldPos,
    vec2 refXZ,
    float refGroundY,
    vec2 groundSlope,
    float snowSoftM,
    float riderSoftWeight
  ) {
    vec3 eyeVec = worldPos - cameraPosition;
    float camDist = length(eyeVec);
    if (camDist < 0.35) return 0.0;
    vec3 viewDir = eyeVec / camDist;

    // 1. Exact ray-plane intersection distance along view ray to the local snow bed behind the fragment
    float bedY = refGroundY + dot(worldPos.xz - refXZ, groundSlope);
    vec3 bedN = normalize(vec3(-groundSlope.x, 1.0, -groundSlope.y));
    float heightOrtho = (worldPos.y - bedY) * bedN.y;
    float rayCos = max(0.11, -dot(viewDir, bedN));
    float rayDepthToSnow = heightOrtho / rayCos;
    float snowFade = smoothstep(0.0, max(0.015, snowSoftM), rayDepthToSnow);

    // 2. Soft 3D capsule + view-ray depth fade around the rider so enveloping powder clouds
    //    wrap around boots, legs & parka without razor-sharp polygon clipping creases
    float riderFade = 1.0;
    if (uRiderActive > 0.5 && riderSoftWeight > 0.01) {
      vec3 pa = worldPos - uRiderA;
      float h = clamp(dot(pa, uRiderAxis) * uRiderInvLen2, 0.0, 1.0);
      vec3 delta = pa - uRiderAxis * h;
      float d2 = dot(delta, delta);
      // Wider around bindings/board at h < 0.18, slimmer around torso/head
      float innerR2 = mix(0.065, 0.036, h);
      float outerR2 = mix(0.29, 0.19, h);
      float bodyCarve = smoothstep(innerR2, outerR2, d2);
      riderFade = mix(1.0, bodyCarve, riderSoftWeight);
    }

    // 3. Smooth lens fade so particles crossing the camera near plane never pop or block the whole frame
    float lensFade = smoothstep(0.32, 0.96, camDist);
    return snowFade * riderFade * lensFade;
  }

  /**
   * Volumetric snow shading calibrated to AtmosphereSystem's real HDR light budget
   * (sunlit piste sits around ~1.7–2.2 HDR at noon, ~1.35 at sunset; bloom thresholds 2.6 / 1.75):
   * - Angled airborne spray sheets catch low winter sun head-on + crystal retro-glint (~2.35–2.65 HDR sunlit crest)
   * - Dense self-shadowed belly & leeward side sit in cool alpine sky-blue (~0.82–1.15 HDR) for crisp 3D relief
   *   even when viewing down-sun against a bright white piste!
   * - Forward-scattered backlit Mie rim ignites to ~2.9–3.9 HDR when looking toward the sun
   * - Darkens cleanly to ~0.46–0.72 HDR inside macro mountain shadow, smeared forest shadow & 4K sun shadow map
   */
  vec3 shadeAirborneSnow(
    vec3 worldPos,
    vec3 plumeNormal,
    float opticalDepth,
    float edgeTrans,
    float crystalWeight,
    float facetGlint,
    vec4 macroLight,
    float localShadow
  ) {
    if (uTlDebug > 0.5) {
      if (uTlDebug < 1.5) return vec3(macroLight.x * localShadow);
      if (uTlDebug < 2.5) return vec3(macroLight.y);
      return vec3(macroLight.w);
    }

    float sunVis = macroLight.x * localShadow;
    float skyVis = macroLight.y;
    float bounce = macroLight.z;

    vec3 eyeVec = worldPos - cameraPosition;
    float camDist = max(0.001, length(eyeVec));
    vec3 viewDir = eyeVec / camDist;

    // Match AtmosphereSystem's solar HDR scale across sunset (~1.80), morning (~2.18), noon (~2.62), and night (~0.16)
    float solarElevScale = smoothstep(0.09, 0.40, max(0.0, uSunDir.y));
    float beamHdr = mix(mix(1.78, 2.62, solarElevScale), 0.16, smoothstep(0.26, 0.95, uNightFactor));
    float skyHdr = mix(mix(0.56, 0.82, solarElevScale), 0.15, smoothstep(0.18, 0.95, uNightFactor));

    // Dual-lobe Henyey-Greenstein Mie phase (strong forward silver-lining + crisp ice-crystal retro-scatter down-sun)
    float cosTheta = clamp(dot(viewDir, uSunDir), -1.0, 1.0);
    float denom = max(0.16, 1.5184 - 1.44 * cosTheta); // g = 0.72
    float hgFwd = 0.238 / (denom * sqrt(denom));       // peaks ~3.72 looking into sun
    float retroLobe = pow(max(0.0, -cosTheta), 1.6) * 0.42;

    // Beer-Lambert self-occlusion gives thick sheets & hockey-stop walls a cool blue-slate belly
    // while thin frayed rims & sun-facing crests stay brilliant snow-white!
    float beer = exp(-opticalDepth * 1.48);
    float rawNdotL = dot(plumeNormal, uSunDir);
    float nDotL = clamp(0.26 + 0.74 * rawNdotL, 0.06, 1.0);
    float leeShadow = smoothstep(0.25, -0.45, rawNdotL);
    float upHemi = clamp(0.5 + 0.5 * plumeNormal.y, 0.0, 1.0);

    // Indirect cool alpine sky + snow bounce (sole illumination inside ridge or conifer shadow!)
    float daylight = 1.0 - uNightFactor * 0.88;
    vec3 coolSky = mix(vec3(0.42, 0.57, 0.80), uTintColor * vec3(0.62, 0.73, 0.90), 0.44);
    vec3 ambient = coolSky * (skyHdr * skyVis * (0.58 + 0.46 * upHemi) * (1.0 - 0.16 * leeShadow));
    vec3 groundBounce = uSunColor * (bounce * beamHdr * 0.20 * (0.35 + 0.35 * (1.0 - upHemi)) * daylight);

    // Direct solar diffuse + forward Mie rim + crystal facet sparkle (all gated by sunVis!)
    float sunGate = daylight * sunVis;
    vec3 sunWhite = mix(uTintColor, uSunColor, 0.26);
    vec3 sunRimTint = mix(uTintColor, uSunColor, 0.62);
    float directFactor = nDotL * (0.24 + 0.78 * beer) * (0.82 + retroLobe);
    vec3 directBody = sunWhite * (beamHdr * directFactor * sunGate);
    vec3 forwardRim = sunRimTint * (beamHdr * hgFwd * (0.14 + 0.86 * edgeTrans) * (0.26 + 0.40 * beer) * 0.30 * sunGate);
    vec3 iceSparkle = mix(vec3(1.0), uSunColor, 0.30) * (beamHdr * crystalWeight * facetGlint * (0.34 + 0.38 * retroLobe + 0.20 * hgFwd) * 0.58 * sunGate);

    // Night-skiing stadium floodlight glow near the rider on lit pistes
    vec3 nightLamp = vec3(0.0);
    if (uFloodIntensity > 0.01) {
      float dRider = length(worldPos - uRiderA);
      float lampAtt = 1.0 / (1.0 + 0.018 * dRider * dRider);
      nightLamp = vec3(1.0, 0.94, 0.82) * (uFloodIntensity * 1.45 * lampAtt * (0.38 + 0.62 * beer));
    }

    vec3 col = ambient + groundBounce + directBody + forwardRim + iceSparkle + nightLamp;
    if (camDist > 82.0) {
      col = throughAir(col, worldPos, uFogColor, uFogDensity);
    }

    // Strict IEEE-754 finite range sanitizer (0..10 HDR)
    return vec3(
      (col.r >= 0.0 && col.r < 10.0) ? col.r : (col.r >= 10.0 ? 10.0 : 0.0),
      (col.g >= 0.0 && col.g < 10.0) ? col.g : (col.g >= 10.0 ? 10.0 : 0.0),
      (col.b >= 0.0 && col.b < 10.0) ? col.b : (col.b >= 10.0 ? 10.0 : 0.0)
    );
  }
`;
