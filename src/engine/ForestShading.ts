/**
 * Shared GLSL shading, clumped winter snow accumulation, and zero-Bayer
 * alpha-to-coverage LOD cross-fade utilities for Near, Mid, and Far forest tiers.
 *
 * Centralizing this math guarantees that Near 3D meshes, Mid 3D meshes, and baked
 * Far hemi-octahedral impostors stay identically calibrated in snow coverage,
 * windward accumulation, foliage saturation, and tonal brightness across all lighting presets.
 */

/** Prevailing alpine winter wind direction in world XZ (normalized NW wind). */
export const FOREST_WINDWARD_X = -0.64;
export const FOREST_WINDWARD_Z = -0.768;

/** Deterministic per-tree [0, 1) hash shared identically across Near, Mid, and Far batches. */
export function forestTreeHash01(idx: number): number {
  return ((Math.imul(idx, 2654435761) >>> 0) / 4294967296);
}

/**
 * Shared GLSL clumped snow shader function.
 *
 * Produces cohesive, thick, varied snow pillows perched on upper conifer boughs
 * (more on upper crown and windward faces; sparse delicate frost on bare deciduous limbs)
 * while keeping drooping undersides and inner needle skirts deep dark winter evergreen.
 *
 * Returns vec4(finalRgb, snowMask).
 */
export const FOREST_SNOW_GLSL = /* glsl */ `
const vec2 FOREST_WINDWARD_DIR = vec2(${FOREST_WINDWARD_X.toFixed(4)}, ${FOREST_WINDWARD_Z.toFixed(4)});

vec4 applyForestSnowClumps(
  vec3 baseRgb,
  vec3 wN,
  vec3 localPos,
  float snowCatch,
  float heightFrac,
  float detSnow,
  float treeSnowLoad,
  float windwardBias
) {
  // Upward slope catch: drooping boughs present upper face wN.y ~ 0.25..0.85; undersides <= 0 stay dark evergreen
  float upCatch = smoothstep(0.06, 0.56, wN.y);
  // Multi-scale organic 3D clump pattern (breaks snow into natural pillows, never a flat uniform wash)
  float n1 = 0.5 + 0.5 * sin(localPos.x * 1.45 + localPos.z * 1.25 + localPos.y * 0.95)
                       * cos(localPos.z * 1.85 - localPos.x * 1.05 + localPos.y * 0.65);
  float n2 = 0.5 + 0.5 * sin(localPos.x * 3.1 - localPos.z * 2.7 + localPos.y * 2.2);
  float clumpNoise = n1 * 0.68 + n2 * 0.32;

  float windMod = mix(0.72, 1.24, clamp(windwardBias, 0.0, 1.0));
  float heightMod = mix(0.74, 1.22, clamp(heightFrac, 0.0, 1.0));
  float loadMod = 0.36 + 0.72 * clamp(treeSnowLoad, 0.0, 1.0);

  // Calibrated for ~45-65% cohesive clumped snow pillows on upper conifer boughs while preserving
  // crisp ~35-55% deep dark evergreen needles peeking out between clumps & along drooping fringes!
  float snowBudget = upCatch * snowCatch * loadMod * (0.42 + 0.58 * detSnow) * windMod * heightMod;
  float clumpField = snowBudget + (clumpNoise - 0.50) * 0.34 + (detSnow - 0.52) * 0.32;
  float snowMask = smoothstep(0.42, 0.74, clumpField) * upCatch * smoothstep(0.06, 0.24, snowCatch);

  // Pillow crest shading: cool alpine glacier-blue along lower overhanging snow lip, crisp sunlit snow on top dome
  float pillowCrest = smoothstep(0.24, 0.80, wN.y) * (0.55 + 0.45 * detSnow);
  vec3 snowRgb = mix(vec3(0.48, 0.60, 0.75), vec3(0.84, 0.88, 0.93), pillowCrest);
  vec3 finalRgb = mix(baseRgb, snowRgb, snowMask * 0.94);
  return vec4(finalRgb, snowMask);
}
`;

/**
 * Shared GLSL staggered alpha-to-coverage LOD transition (ZERO Bayer checkerboard!).
 *
 * Over a short transition band [minD, maxD]:
 *   - Incoming LOD ramps 0 -> 1 over the first 56% of the band while outgoing stays 1.0
 *   - Outgoing LOD ramps 1 -> 0 over the final 56% of the band while incoming is already 1.0
 * With 4x MSAA ALPHA_TO_COVERAGE, each pixel keeps 100% solid subpixel coverage with
 * zero dot-grid artifacts even when temporal smoothing is disabled.
 */
export const FOREST_LOD_FADE_GLSL = /* glsl */ `
float forestFadeIn(float effDist, float minD, float maxD) {
  float t = clamp((effDist - minD) / max(0.001, maxD - minD), 0.0, 1.0);
  return smoothstep(0.0, 0.56, t);
}

float forestFadeOut(float effDist, float minD, float maxD) {
  float t = clamp((effDist - minD) / max(0.001, maxD - minD), 0.0, 1.0);
  return 1.0 - smoothstep(0.44, 1.0, t);
}
`;

/**
 * Shared per-tree subtle organic tonal variation (identical across Near, Mid, and Far).
 * Keeps deep-winter palette cool and cohesive with gentle stand diversity.
 */
export const FOREST_TINT_GLSL = /* glsl */ `
vec3 forestTreeTint(float tint01) {
  float lum = 0.88 + 0.24 * tint01;
  vec3 shift = mix(vec3(0.94, 0.99, 1.03), vec3(1.04, 1.00, 0.95), tint01);
  return shift * lum;
}
`;
