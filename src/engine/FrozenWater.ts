import * as THREE from 'three';
import { patchMaterialWithTerrainLight } from './TerrainLighting';

// Inferred snow cover over winter ice. Share the linear reflectances
// between the river mask, outer DEM and the level lake surface.
export const frozenWater = /* glsl */ `
  vec3 frostAlbedo(float drift, float fracture) {
    vec3 bare = vec3(.38,.48,.485);
    vec3 covered = vec3(.78,.813,.827);
    return mix(bare,covered,smoothstep(.12,.89,drift)) + vec3(.115)*fracture;
  }
`;

export function sayramIce() {
  const material = new THREE.MeshLambertMaterial({ transparent:true, depthWrite:false });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = frozenWater + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      vec2 p = vTlWorldPos.xz;
      float shore = smoothstep(2100.,3400.,-p.x)*smoothstep(1350.,2450.,-p.y);
      float outer = 1.-smoothstep(4200.,6600.,length(p+vec2(6800.,5600.)));
      diffuseColor.a *= shore*outer*.94;
      if (diffuseColor.a<.01) discard;
      float wave = .5+.5*sin(p.x*.0045+cos(p.y*.0038)*2.2);
      float vein = 1.-abs(sin(p.x*.012+wave*2.4)*cos(p.y*.011-wave*1.9));
      diffuseColor.rgb = frostAlbedo(.65*wave+.2,pow(vein,18.));
    `);
  };
  patchMaterialWithTerrainLight(material);
  return material;
}
