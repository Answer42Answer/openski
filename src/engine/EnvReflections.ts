import { assetUrl } from '../utils/assetUrl';
import * as THREE from 'three';

/**
 * Reflection-environment registry.
 *
 * The scene-wide `scene.environment` (PMREM of the sky) is used as a *low-intensity* ambient fill, because a
 * physically bright sky would otherwise flood the snow with ambient light and wash the whole frame out.
 * Materials that genuinely need mirror-like sky reflections (goggle lenses, helmet shells, ski topsheets,
 * gondola and lodge glass) opt in here and get their own `envMap` + intensity instead.
 */

let currentEnv: THREE.Texture | null = null;
const registry = new Map<THREE.Material, number>();

/** Opt a glossy material into strong sky reflections. */
export function registerReflectiveMaterial<T extends THREE.MeshStandardMaterial>(material: T, intensity: number): T {
  if (!registry.has(material)) {
    material.addEventListener('dispose', () => registry.delete(material));
  }
  registry.set(material, intensity);
  material.envMapIntensity = intensity;
  if (currentEnv && material.envMap !== currentEnv) {
    material.envMap = currentEnv;
    material.needsUpdate = true;
  }
  return material;
}

/** Called by the atmosphere whenever the sky environment is regenerated (time-of-day / weather change). */
export function setEnvironmentTexture(texture: THREE.Texture | null): void {
  currentEnv = texture;
  for (const [mat, intensity] of registry) {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.envMap !== texture) {
      std.envMap = texture;
      std.envMapIntensity = intensity;
      std.needsUpdate = true;
    }
  }
}

/**
 * Heuristic opt-in for imported GLB materials: anything named like glass, lens, chrome or polished steel
 * keeps crisp sky reflections; everything else stays on the low-intensity scene environment.
 */
export function registerGlossyMaterials(root: THREE.Object3D): number {
  let count = 0;
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const std = m as THREE.MeshStandardMaterial;
      const isPhysical = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial === true;
      if (!std.isMeshStandardMaterial && !isPhysical) continue;
      const n = (std.name || '').toLowerCase();
      let intensity = 0;
      if (n==='alpineglass') intensity = .22;
      else if (n.includes('lens')) intensity = .68;
      else if (n.includes('glass') || n.includes('window') || n.includes('chrome')) intensity = 1.35;
      else if (n.includes('helmet') || n.includes('steel') || n.includes('galv') || n.includes('carbon')) intensity = 0.9;
      if (intensity > 0) {
        registerReflectiveMaterial(std, intensity);
        count++;
      }
    }
  });
  return count;
}

// One small reference panorama per WebGL context. Only the upper sky contributes
// to the background. The landscape and the horizon remain the resort's DEM.
let winter: THREE.Texture | undefined;
export function winterLight() {
  if (!winter) {
    winter = new THREE.TextureLoader().load(assetUrl('/textures/winter_light.jpg'));
    winter.wrapS = THREE.RepeatWrapping;
    winter.colorSpace = THREE.SRGBColorSpace;
  }
  return winter;
}
export const winterGLSL = `
  uniform sampler2D uWinter;
  // The first non-sky feature in the field reference is a tower at
  // (217,337) in the 2048 x 1024 source. Cap at row 314 including
  // room for bilinear taps and mips, both on the dome and the lens.
  float winterSkyY(float altitude){
    return .571+.425*clamp(altitude,0.,1.);
  }
  vec3 winterRadiance(vec3 d) {
    vec2 p = vec2(atan(d.z,d.x)*.15915494+.5, asin(clamp(d.y,-1.,1.))*.31830989+.5);
    // The atan wrap is one revolution, not a full-width pixel footprint.
    // Keep mip gradients on the shorter arc, including the 2x2 fragment
    // quads straddling the seam during a camera pan.
    vec2 dx=dFdx(p),dy=dFdy(p);
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    return textureGrad(uWinter,p,dx,dy).rgb;
  }
`;
