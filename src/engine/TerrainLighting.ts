import * as THREE from 'three';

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

function makeWhiteTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** Neutral 1x1 white texture (identity mask) used before the GPU light bake has run. */
export function createNeutralLightTexture(): THREE.DataTexture {
  return makeWhiteTexture();
}

export const terrainLightUniforms = {
  /** Soft direct-sun visibility for the inner high-res DEM (R channel). */
  uTlSunVis: { value: makeWhiteTexture() as THREE.Texture },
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

const FRAG_DECL = /* glsl */ `
varying vec3 vTlWorldPos;
uniform sampler2D uTlSunVis;
uniform sampler2D uTlSkyVis;
uniform vec4 uTlBounds;
uniform float uTlSunStrength;
uniform float uTlAoStrength;
uniform float uTlDebug;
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

const FRAG_PRE = /* glsl */ `
  vec2 tlUv = clamp((vTlWorldPos.xz - uTlBounds.xy) / uTlBounds.zw, 0.0, 1.0);
  float tlSunVis = mix(1.0, texture2D(uTlSunVis, tlUv).r, uTlSunStrength);
  vec4 tlSkySample = texture2D(uTlSkyVis, tlUv);
  // R = combined ambient factor stored as 0..1 for a 0..1.5 range; keep luminous shadow floor (0.68..1.08) so shaded snow stays airy & soft
  float tlSkyVis = mix(1.0, clamp(tlSkySample.r * 1.5, 0.68, 1.08), uTlAoStrength);
  float tlExposure = tlSkySample.g;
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

export interface TerrainLightPatchOptions {
  /** Apply the sky-visibility (ambient occlusion) term. Default true. */
  ao?: boolean;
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

  material.onBeforeCompile = function (shader, renderer) {
    prevCompile.call(this, shader, renderer);

    shader.uniforms.uTlSunVis = terrainLightUniforms.uTlSunVis;
    shader.uniforms.uTlSkyVis = terrainLightUniforms.uTlSkyVis;
    shader.uniforms.uTlBounds = terrainLightUniforms.uTlBounds;
    shader.uniforms.uTlSunStrength = terrainLightUniforms.uTlSunStrength;
    shader.uniforms.uTlAoStrength = terrainLightUniforms.uTlAoStrength;
    shader.uniforms.uTlDebug = terrainLightUniforms.uTlDebug;

    if (shader.vertexShader.includes('#include <project_vertex>')) {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${VERT_DECL}\nvoid main() {`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
    }

    if (shader.fragmentShader.includes('#include <lights_fragment_begin>')) {
      let frag = shader.fragmentShader.replace('void main() {', `${FRAG_DECL}\nvoid main() {`);
      frag = frag.replace('#include <lights_fragment_begin>', `${FRAG_PRE}\n${getPatchedLightsBegin()}`);
      if (useAo) {
        frag = frag.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= tlSkyVis;
  reflectedLight.indirectSpecular *= tlSkyVis;`
        );
      }
      shader.fragmentShader = frag;
    }

    if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>\n${FRAG_DEBUG}`
      );
    }
  };

  material.customProgramCacheKey = () => `${prevKey}|terrainLight${useAo ? '+ao' : ''}`;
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
