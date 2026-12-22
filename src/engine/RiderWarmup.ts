import * as THREE from 'three';
import type { RiderShadow } from './RiderShadow';

/** The overview hides the player. compileAsync visits the colour materials
 * but skips uploads, object sorting and the separate near shadow pass. */
export function warmRider(renderer: THREE.WebGLRenderer, viewer: THREE.Camera,
  rider: THREE.Group, shadow?: RiderShadow) {
  const maps = new Set<THREE.Texture>();
  const collect = (material: THREE.Material) => {
    const {map, normalMap, bumpMap, alphaMap} = material as THREE.MeshStandardMaterial;
    for (const texture of [map, normalMap, bumpMap, alphaMap]) {
      if (texture?.image && !texture.isRenderTargetTexture) maps.add(texture);
    }
  };

  rider.updateMatrixWorld(true);
  rider.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    // r172 sorts even when frustumCulled is false. A missing *object*
    // bound on a SkinnedMesh triggers CPU skinning of the entire mesh.
    if (object instanceof THREE.SkinnedMesh && !object.boundingSphere)
      object.computeBoundingSphere();
    if (Array.isArray(object.material)) object.material.forEach(collect);
    else collect(object.material);
  });
  for (const texture of maps) renderer.initTexture(texture);

  if (!shadow) return;
  const near = new THREE.Camera();
  near.position.copy(rider.position);
  const visible = rider.visible;
  try {
    rider.visible = true;
    shadow.render(renderer, near, true);
  } finally {
    rider.visible = visible;
    // Restore the main light's caster set before rendering the overview.
    shadow.render(renderer, viewer, false);
  }
}
