/** Shared winter foliage shading for the live meshes and atlas bake. */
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

// The source atlas has painted snow. Suppress it on the central bough
// (part .75) and under hanging sprays, so only the lit top can collect snow.
vec3 forestNeedles(vec3 base, float part, float catchment, float up) {
  if (part < .5 || part > 1.5) return base;
  float exposed = smoothstep(.04, .48, up) * smoothstep(.08, .64, catchment);
  float pigment = mix(.14, part < .9 ? .27 : .84, exposed);
  return base * pigment + vec3(.008, .022, .024) * (1. - pigment);
}

// Filtered twig cards otherwise accumulate into an opaque black crown.
// Only the woody strokes and their upper frost survive minification.
// Use the same transfer for the live tree and its octahedral bake.
float twigCoverage(float alpha) {
  return clamp((alpha-.249)*1.06,0.,1.);
}
vec4 winterTwigs(vec3 bark,vec3 n,float frost,float height) {
  float rime=smoothstep(.156,.389,frost+.18*n.y)*(.38+.46*height);
  vec3 wood=vec3(.112,.098,.09)+bark*.73;
  return vec4(mix(wood,vec3(.59,.66,.74),rime),rime);
}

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
  // Bough curvature carries the snow. Keep the detail texture a minor
  // perturbation so minification cannot turn isolated needles white.
  float upCatch = smoothstep(0.07, 0.61, wN.y);
  float roll = sin(dot(localPos, vec3(1.45, .95, 1.25)))
             * cos(dot(localPos, vec3(-1.05, .65, 1.85)));
  float supply = (.43 + .68 * treeSnowLoad) * (.84 + .31 * windwardBias);
  float deposit = snowCatch * supply * (.80 + .34 * heightFrac) * (.68 + .32 * detSnow);
  float snowMask = upCatch * smoothstep(.30, .76, deposit + .105 * roll + .12 * (detSnow - .5));

  // Pillow crest shading: cool alpine glacier-blue along lower overhanging snow lip, crisp sunlit snow on top dome
  float pillowCrest = smoothstep(0.24, 0.80, wN.y) * (0.55 + 0.45 * detSnow);
  vec3 snowRgb = mix(vec3(0.48, 0.60, 0.75), vec3(0.84, 0.88, 0.93), pillowCrest);
  vec3 finalRgb = mix(baseRgb, snowRgb, snowMask * 0.94);
  return vec4(finalRgb, snowMask);
}
`;

// Let the incoming representation fill gaps before retiring the outgoing one.
// Both meshes evaluate distance and phase at the same tree root.
export const FOREST_LOD_FADE_GLSL = /* glsl */ `
float forestFadeIn(float effDist, float minD, float maxD) {
  float t = clamp((effDist - minD) / max(0.001, maxD - minD), 0.0, 1.0);
  return smoothstep(0.0, 0.65, t);
}

float forestFadeOut(float effDist, float minD, float maxD) {
  float t = clamp((effDist - minD) / max(0.001, maxD - minD), 0.0, 1.0);
  return 1.0 - smoothstep(0.35, 1.0, t);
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

// Grazing transmission follows the solar disc. Bound it by the underlying
// diffuse colour and terrain visibility, even at very low sun elevations.
export const FOREST_RIM_GLSL = /* glsl */ `
vec3 forestRim(vec3 viewW, vec3 n, vec3 albedo, float snow) {
  float towardSun = max(0., dot(-viewW, uSunDir));
  float grazing = 1. - abs(dot(n, viewW));
  float lowSun = 1. - smoothstep(.07, .48, uSunDir.y);
  float scatter = towardSun * towardSun * (.064 + .20 * lowSun * grazing * grazing);
  return uSunColor * (albedo + vec3(.085, .107, .082) * (1. - snow)) * scatter;
}
`;
