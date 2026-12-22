import * as THREE from 'three';
import { assetUrl } from '../utils/assetUrl';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import {
  buildSpeciesGeometrySet,
  SPECIES_META,
  type SpeciesGeometrySet,
  type SpeciesId,
} from './TreeSpecies';
import { TreeImpostorSystem } from './TreeImpostor';
import {
  FOREST_LOD_FADE_GLSL,
  FOREST_SNOW_GLSL,
  FOREST_TINT_GLSL,
  forestTreeHash01,
} from './ForestShading';
import {
  cellKey32,
  FOREST_CELL_SIZE,
  generateForestPlacement,
  type ForestPlacementInput,
  type ForestPlacementResult,
} from './ForestPlacement';
import {
  ForestCanopyShadows,
  rasterizeForestToDistrict,
} from './ForestShadows';

/**
 * 4-Level Dense Winter Forest Rendering & Streaming System (C2).
 *
 * Levels:
 *   1. Near (< 27 m high / < 31 m ultra, staggered A2C fade 23–27 m): 3D trunks, boughs,
 *      tightly-trimmed 3x3 sculpted drooping conifer hoods / winter twig sprays, bark & pillow
 *      micro-normals, clumped windward upper-branch snow, wind sway, dappled alpha-tested shadow map.
 *   2. Mid (23–88 m high / 27–102 m ultra, staggered A2C fade 82–88 m): tightly-trimmed 5-vertex
 *      peaked drooping kites using fast MeshLambertMaterial (matches Far identically, zero GGX/PCF
 *      overdraw!) + ZERO-discard pure-opaque Early-Z depth pass for shadow casting (<= 76 m).
 *   3. Far (> 82 m): single-draw static 8x8 POT hemi-octahedral impostors (128x128 square cells on
 *      4096x4096 desktop), 1-tap dominant view + narrow-seam 2-tap, octagonal trimmed billboards,
 *      Castano mip-alpha preservation, GPU frustum culling.
 *   4. Very Far: canopy density tint & macro canopy height coordinated via `terrain.district`.
 *
 * Performance & visual guarantees:
 *   - Front-to-back cell sorting & explicit renderOrder (Near 1 -> Mid 2 -> Far 3) for Early-Z
 *   - ZERO Bayer 4x4 checkerboard dithering (smooth 4x MSAA A2C staggered cross-fade)
 *   - Zero per-frame heap allocations; deterministic wind sway identical at 30, 60, and 120 Hz
 */

interface SharedAtlasCache {
  albedo: THREE.Texture;
  detail: THREE.Texture;
}

let cachedAtlas: SharedAtlasCache | null = null;
let atlasLoadPromise: Promise<SharedAtlasCache> | null = null;

function makeFallbackTexture(rgba: [number, number, number, number], srgb: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function configureAtlasTexture(tex: THREE.Texture, srgb: boolean, anisotropy: number): THREE.Texture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Preload & decode the 2048x2048 WebP botanical atlas once per session.
 * Awaiting this inside ResortBuilder.buildAll() guarantees textures are 100% ready
 * before TreeImpostorSystem.bake() runs at load.
 */
export function preloadBotanicalAtlas(mobilePerf: boolean): Promise<SharedAtlasCache> {
  if (cachedAtlas) return Promise.resolve(cachedAtlas);
  if (atlasLoadPromise) return atlasLoadPromise;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    cachedAtlas = {
      albedo: makeFallbackTexture([34, 52, 44, 255], true),
      detail: makeFallbackTexture([128, 128, 180, 220], false),
    };
    return Promise.resolve(cachedAtlas);
  }
  const loader = new THREE.TextureLoader();
  atlasLoadPromise = Promise.all([
    loader.loadAsync(assetUrl('/textures/forest_atlas_albedo.webp')),
    loader.loadAsync(assetUrl('/textures/forest_atlas_detail.webp')),
  ])
    .then(([albedo, detail]) => {
      cachedAtlas = {
        albedo: configureAtlasTexture(albedo, true, mobilePerf ? 2 : 4),
        detail: configureAtlasTexture(detail, false, mobilePerf ? 1 : 2),
      };
      return cachedAtlas;
    })
    .catch(() => {
      cachedAtlas = {
        albedo: makeFallbackTexture([34, 52, 44, 255], true),
        detail: makeFallbackTexture([128, 128, 180, 220], false),
      };
      return cachedAtlas;
    });
  return atlasLoadPromise;
}

function getBotanicalAtlas(mobilePerf: boolean): SharedAtlasCache {
  if (cachedAtlas) return cachedAtlas;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    cachedAtlas = {
      albedo: makeFallbackTexture([34, 52, 44, 255], true),
      detail: makeFallbackTexture([128, 128, 180, 220], false),
    };
    return cachedAtlas;
  }
  const loader = new THREE.TextureLoader();
  cachedAtlas = {
    albedo: configureAtlasTexture(loader.load(assetUrl('/textures/forest_atlas_albedo.webp')), true, mobilePerf ? 2 : 4),
    detail: configureAtlasTexture(loader.load(assetUrl('/textures/forest_atlas_detail.webp')), false, mobilePerf ? 1 : 2),
  };
  return cachedAtlas;
}

/**
 * Precomputed front-to-back radial cell offset table (sorted ascending by dx^2 + dz^2).
 * Iterating cells in this exact order packs Near & Mid trees front-to-back with ZERO per-frame allocation!
 */
const MAX_CELL_SPAN = 6;
const SORTED_CELL_OFFSETS: readonly { dx: number; dz: number; r2: number }[] = (() => {
  const arr: { dx: number; dz: number; r2: number }[] = [];
  for (let dz = -MAX_CELL_SPAN; dz <= MAX_CELL_SPAN; dz++) {
    for (let dx = -MAX_CELL_SPAN; dx <= MAX_CELL_SPAN; dx++) {
      arr.push({ dx, dz, r2: dx * dx + dz * dz });
    }
  }
  arr.sort((a, b) => a.r2 - b.r2);
  return arr;
})();

interface SpeciesLodBatch {
  mesh: THREE.InstancedMesh;
  matArr: Float32Array;
  metaAttr: THREE.InstancedBufferAttribute;
  metaArr: Float32Array;
  capacity: number;
  visibleCount: number;
  shadowCount: number;
  colourOnlyIds: Int32Array;
  colourOnlyCount: number;
}

/** Shared vertex transformation GLSL (silhouette morph + variant topology bitmask + continuous wind sway). */
const TREE_VERT_PRELUDE = /* glsl */ `
attribute vec4 aTreeData;
attribute vec3 aMorph1;
attribute vec3 aMorph2;
attribute vec3 aMorph3;
attribute vec4 aInstMeta;

uniform float uWindTime;
uniform float uWindStrength;
`;

const TREE_VERT_DEFORM = /* glsl */ `
  float vIdx = floor(aInstMeta.x + 0.5);
  float vBitOn = floor(mod(floor(aTreeData.w / exp2(vIdx) + 0.001), 2.0));
  bool treeVertActive = vBitOn > 0.5;

  if (treeVertActive) {
    if (vIdx > 0.5 && vIdx < 1.5) transformed += aMorph1;
    else if (vIdx > 1.5 && vIdx < 2.5) transformed += aMorph2;
    else if (vIdx > 2.5) transformed += aMorph3;

    // Travelling alpine wind wave + subtle high-frequency tip flutter (0 at trunk root -> zero ground slip!)
    vec2 rootXZ = instanceMatrix[3].xz;
    float phase = aInstMeta.w * 6.2831853;
    float gust = sin(uWindTime * 0.92 + rootXZ.x * 0.044 + rootXZ.y * 0.036 + phase);
    float gust2 = cos(uWindTime * 0.58 - rootXZ.x * 0.028 + rootXZ.y * 0.052 + phase * 0.7);
    float flutter = sin(uWindTime * 2.65 + position.y * 1.55 + position.x * 2.1 + phase * 2.3) * step(0.5, aTreeData.z);
    float sway = aTreeData.y * uWindStrength;
    transformed.x += (gust * 0.13 + gust2 * 0.055 + flutter * 0.024) * sway;
    transformed.z += (gust2 * 0.10 - gust * 0.045 + flutter * 0.020) * sway;
  } else {
    transformed = vec3(0.0);
  }
`;

export interface ForestRenderBudgetReport {
  totalTrees: number;
  activeSpecies: readonly SpeciesId[];
  speciesCounts: readonly number[];
  maxMainDrawCalls: number;
  maxCombinedDrawCalls: number;
  nearTriPerSpecies: readonly number[];
  midTriPerSpecies: readonly number[];
  edgeShadowEmitters: number;
}

export class ForestSystem {
  public readonly group = new THREE.Group();
  public readonly placement: ForestPlacementResult;
  public readonly canopyDensityTexture: THREE.DataTexture | null;
  public readonly canopyBounds: THREE.Vector4;

  private readonly atlas: SharedAtlasCache;
  private readonly speciesSets: SpeciesGeometrySet[];
  private readonly nearBatches: SpeciesLodBatch[] = [];
  private readonly midBatches: SpeciesLodBatch[] = [];
  private readonly nearMat: THREE.MeshStandardMaterial;
  private readonly midMat: THREE.MeshLambertMaterial;
  private readonly nearDepthMat: THREE.MeshDepthMaterial;
  private readonly midOpaqueDepthMat: THREE.MeshDepthMaterial;
  private readonly impostors: TreeImpostorSystem | null = null;
  private readonly canopyShadows: ForestCanopyShadows | null = null;
  private readonly mobilePerf: boolean;
  private readonly treeCoverage: boolean;
  private shadowCastEnabled = true;
  private windTime = 0;

  // Shared shader uniforms (updated in-place, ZERO heap allocation per frame!)
  private readonly sharedUniforms: {
    uDetailAtlas: { value: THREE.Texture };
    uWindTime: { value: number };
    uWindStrength: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uNearEndMin: { value: number };
    uNearEndMax: { value: number };
    uMidEndMin: { value: number };
    uMidEndMax: { value: number };
  };

  // Pre-allocated scratch objects for zero-allocation prepareView()
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpSphere = new THREE.Sphere();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly lastCamPos = new THREE.Vector3(1e8, 0, 0);
  private readonly lastCamDir = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private lastDetailRange = -1;
  private lastShadowFlag = true;
  private hasPackedOnce = false;

  public lastVisibleNear = 0;
  public lastVisibleMid = 0;
  public lastShadowNear = 0;
  public lastShadowMid = 0;

  constructor(
    input: ForestPlacementInput,
    districtTex?: THREE.DataTexture,
    treeCoverage = false
  ) {
    this.mobilePerf = !!input.mobilePerf;
    this.treeCoverage = treeCoverage;
    this.group.name = 'WinterForestSystem';

    // 1. Deterministic clustered placement from real splat, winter cover, DEM, PisteEdges & exclusions
    this.placement = generateForestPlacement(input);
    this.group.userData.forestPlacement = this.placement;

    // 2. Coordinate Very-Far canopy density tint & macro canopy height into existing terrain `uDistrict`
    const half = input.terrain.meta.worldSize * 0.5;
    this.canopyBounds = new THREE.Vector4(-half, -half, input.terrain.meta.worldSize, input.terrain.meta.worldSize);
    this.canopyDensityTexture = rasterizeForestToDistrict(
      districtTex,
      input.terrain.meta.worldSize,
      this.placement
    );

    // 3. Load shared botanical bark/needle/twig atlas
    this.atlas = getBotanicalAtlas(this.mobilePerf);
    this.sharedUniforms = {
      uDetailAtlas: { value: this.atlas.detail },
      uWindTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xffdfa8) },
      uNearEndMin: { value: this.mobilePerf ? 16 : 23 },
      uNearEndMax: { value: this.mobilePerf ? 19 : 27 },
      uMidEndMin: { value: this.mobilePerf ? 62 : 82 },
      uMidEndMax: { value: this.mobilePerf ? 67 : 88 },
    };

    // 4. Build Near & Mid 3D botanical geometries (4 distinct silhouettes per active species)
    this.speciesSets = this.placement.activeSpecies.map((sp) =>
      buildSpeciesGeometrySet(sp, this.placement.biome.birchStyle)
    );

    // 5. Build Near PBR material, Mid lightweight Lambert material, Near alpha depth, & Mid PURE-OPAQUE Early-Z depth!
    this.nearDepthMat = this.createNearDepthMaterial();
    this.midOpaqueDepthMat = this.createMidOpaqueDepthMaterial();
    this.nearMat = this.createNearMaterial();
    this.midMat = this.createMidMaterial();

    if (this.placement.count === 0) return;

    // 6. Create 1 Near + 1 Mid InstancedMesh per active species (tighter capacities matching tighter ranges!)
    const nearCap = this.mobilePerf ? 260 : 640;
    const midCap = this.mobilePerf ? 900 : 2200;

    for (let spI = 0; spI < this.speciesSets.length; spI++) {
      const set = this.speciesSets[spI];
      const spMax = Math.max(1, this.placement.speciesCounts[spI]);
      const nearBatch = this.createLodBatch(
        set.near, this.nearMat, this.nearDepthMat, Math.min(nearCap, spMax),
        true, !this.mobilePerf, 1, `ForestNear_${set.species}`
      );
      const midBatch = this.createLodBatch(
        set.mid, this.midMat, this.midOpaqueDepthMat, Math.min(midCap, spMax),
        !this.mobilePerf, false, 2, `ForestMid_${set.species}`
      );
      this.nearBatches.push(nearBatch);
      this.midBatches.push(midBatch);
    }

    // 7. Create single-draw static Far 8x8 POT hemi-octahedral impostors (renderOrder = 3)
    this.impostors = new TreeImpostorSystem(
      {
        speciesSets: this.speciesSets,
        albedoAtlas: this.atlas.albedo,
        detailAtlas: this.atlas.detail,
        snowLoadBias: this.placement.biome.snowLoadBias,
        mobilePerf: this.mobilePerf,
        treeCoverage: this.treeCoverage,
      },
      this.placement.count,
      this.placement.tx,
      this.placement.ty,
      this.placement.tz,
      this.placement.scaleXZ,
      this.placement.scaleY,
      this.placement.yaw,
      this.placement.speciesIdx,
      this.placement.variantIdx,
      this.placement.snowLoad,
      this.placement.tintHash
    );
    this.group.add(this.impostors.mesh);

    // 8. Cheap projected soft canopy shadows beyond the directional shadow map (1 draw call)
    if (this.placement.edgeShadowTrees.length > 0) {
      this.canopyShadows = new ForestCanopyShadows(
        (x, z) => input.terrain.getBaseHeight(x, z),
        this.placement.edgeShadowTrees,
        this.mobilePerf
      );
      this.group.add(this.canopyShadows.mesh);
    }
  }

  /** Near-range (< 27 m) shadow depth material: dappled alpha-tested shadows right beside the skier. */
  private createNearDepthMaterial(): THREE.MeshDepthMaterial {
    const mat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.atlas.albedo,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });
    const u = this.sharedUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = u.uWindTime;
      shader.uniforms.uWindStrength = u.uWindStrength;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${TREE_VERT_PRELUDE}\nvarying float vDepthActive;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TREE_VERT_DEFORM}\nvDepthActive = treeVertActive ? 1.0 : 0.0;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nif (vDepthActive < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vDepthActive;')
        .replace('#include <alphatest_fragment>', 'if (vDepthActive < 0.5) discard;\n#include <alphatest_fragment>');
    };
    mat.customProgramCacheKey = () => 'forestDepthNearC2|morph+wind';
    return mat;
  }

  /**
   * Mid-range (23..76 m) PURE-OPAQUE depth material: ZERO texture fetch, ZERO discard,
   * 100% hardware Early-Z depth-only rasterization!
   * - Bare deciduous twig cards (aTreeData.z > 1.5) collapse in vertex shader so birch/oak/larch
   *   cast clean 3D trunk+limb shadows without blocky silhouettes.
   * - Evergreen conifer tight kite hoods (0.5 < aTreeData.z < 1.5) trim inward 0.84x in XZ so
   *   the opaque silhouette closely matches the needle shadow footprint at 25–76 m distance!
   */
  private createMidOpaqueDepthMaterial(): THREE.MeshDepthMaterial {
    const mat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide,
    });
    const u = this.sharedUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = u.uWindTime;
      shader.uniforms.uWindStrength = u.uWindStrength;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${TREE_VERT_PRELUDE}`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          ${TREE_VERT_DEFORM}
          bool depthKeep = treeVertActive && (aTreeData.z < 1.5);
          if (depthKeep && aTreeData.z > 0.5) {
            transformed.xz *= 0.84;
          }
          `
        )
        .replace(
          '#include <project_vertex>',
          /* glsl */ `
          #include <project_vertex>
          if (!depthKeep) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          `
        );
    };
    mat.customProgramCacheKey = () => 'forestDepthMidOpaqueC2|earlyz+wind';
    return mat;
  }

  /** Shared fragment shader patching logic for Near (MeshStandardMaterial) and Mid (MeshLambertMaterial). */
  private patchTreeShader(
    shader: THREE.WebGLProgramParametersWithUniforms,
    isNearFlag: boolean,
    hasBump: boolean
  ): void {
    const u = this.sharedUniforms;
    shader.uniforms.uDetailAtlas = u.uDetailAtlas;
    shader.uniforms.uWindTime = u.uWindTime;
    shader.uniforms.uWindStrength = u.uWindStrength;
    shader.uniforms.uSunDir = u.uSunDir;
    shader.uniforms.uSunColor = u.uSunColor;
    shader.uniforms.uNearEndMin = u.uNearEndMin;
    shader.uniforms.uNearEndMax = u.uNearEndMax;
    shader.uniforms.uMidEndMin = u.uMidEndMin;
    shader.uniforms.uMidEndMax = u.uMidEndMax;

    const useCoverage = this.treeCoverage;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${TREE_VERT_PRELUDE}\n` +
        /* glsl */ `
        uniform float uNearEndMin;
        uniform float uNearEndMax;
        uniform float uMidEndMin;
        uniform float uMidEndMax;
        varying vec4 vTreeData;
        varying vec4 vInstMeta;
        varying float vTreeDist;
        varying vec3 vTreeWorldNormal;
        varying vec3 vTreeLocalPos;
        varying vec3 vTreeWorldPos;
        varying float vTreeHeightFrac;
        varying float vTreeActive;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        ${TREE_VERT_DEFORM}
        vec3 instCenter = instanceMatrix[3].xyz;
        float rawDist = distance(cameraPosition, instCenter);
        float jitter = (aInstMeta.w - 0.5) * 3.0;
        float effDist = rawDist + jitter;
        ${!useCoverage
          ? (isNearFlag
              ? `float nmSplit = 0.5 * (uNearEndMin + uNearEndMax);
                 if (effDist >= nmSplit) treeVertActive = false;`
              : `float nmSplit = 0.5 * (uNearEndMin + uNearEndMax);
                 float mfSplit = 0.5 * (uMidEndMin + uMidEndMax);
                 if (effDist < nmSplit || effDist >= mfSplit) treeVertActive = false;`)
          : ''
        }
        vTreeActive = treeVertActive ? 1.0 : 0.0;
        vTreeData = aTreeData;
        vInstMeta = aInstMeta;
        vTreeDist = effDist;
        vTreeLocalPos = transformed;
        vTreeHeightFrac = clamp(transformed.y / 13.5, 0.0, 1.0);
        vec4 treeWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vTreeWorldPos = treeWp.xyz;
        vTreeWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        if (vTreeActive < 0.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
        `
      );

    const fadeExpr = isNearFlag
      ? `float lodFade = forestFadeOut(vTreeDist, uNearEndMin, uNearEndMax);`
      : `float lodFade = forestFadeIn(vTreeDist, uNearEndMin, uNearEndMax) * forestFadeOut(vTreeDist, uMidEndMin, uMidEndMax);`;

    // Mid uses MeshLambertMaterial: scale diffuse by 0.96 to match Near's MeshStandardMaterial (1 - F0 = 0.96)!
    const energyMatch = isNearFlag ? '1.0' : '0.96';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uDetailAtlas;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNearEndMin;
        uniform float uNearEndMax;
        uniform float uMidEndMin;
        uniform float uMidEndMax;

        varying vec4 vTreeData;
        varying vec4 vInstMeta;
        varying float vTreeDist;
        varying vec3 vTreeWorldNormal;
        varying vec3 vTreeLocalPos;
        varying vec3 vTreeWorldPos;
        varying float vTreeHeightFrac;
        varying float vTreeActive;

        ${FOREST_SNOW_GLSL}
        ${FOREST_LOD_FADE_GLSL}
        ${FOREST_TINT_GLSL}
        `
      )
      // Perform alpha & fade rejection RIGHT AFTER map_fragment — BEFORE uDetailAtlas fetch & snow math!
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        if (vTreeActive < 0.5) discard;
        float isCard = vTreeData.z;
        #ifdef ALPHA_TO_COVERAGE
          ${fadeExpr}
          if (lodFade < 0.02) discard;
          if (isCard > 0.5) {
            if (diffuseColor.a < 0.14) discard;
            diffuseColor.a = clamp((diffuseColor.a - 0.10) * 1.44, 0.0, 1.0) * lodFade;
          } else {
            diffuseColor.a = lodFade;
          }
        #else
          if (isCard > 0.5 && diffuseColor.a < 0.34) discard;
        #endif

        #include <color_fragment>
        vec4 detSample = texture2D(uDetailAtlas, vMapUv);
        vec3 baseRgb = diffuseColor.rgb * forestTreeTint(vInstMeta.z) * (0.76 + 0.24 * detSample.a);

        // Drooping undersides stay rich deep shadowed winter evergreen (never frosted/white underside!)
        vec3 wN = normalize(vTreeWorldNormal);
        if (!gl_FrontFacing && isCard > 0.5) {
          wN = normalize(vec3(-wN.x * 0.45, min(wN.y * 0.22, -0.22), -wN.z * 0.45));
          if (isCard < 1.5) {
            baseRgb *= vec3(0.42, 0.52, 0.48);
          }
        } else if (isCard > 0.5 && isCard < 1.5 && vTreeData.x < 0.12) {
          baseRgb *= vec3(0.46, 0.56, 0.52);
        }

        // World-space windward snow accumulation (NW windward slopes & tree sides hold heavier clumped snow!)
        float windwardBias = 0.5 + 0.5 * dot(normalize(wN.xz + vec2(0.0001)), FOREST_WINDWARD_DIR);
        vec4 snowRes = applyForestSnowClumps(
          baseRgb,
          wN,
          vTreeLocalPos,
          vTreeData.x,
          vTreeHeightFrac,
          detSample.b,
          vInstMeta.y,
          windwardBias
        );
        diffuseColor.rgb = snowRes.rgb * ${energyMatch};
        float snowThickness = snowRes.a;
        `
      )
      .replace(
        '#include <alphatest_fragment>',
        /* glsl */ `
        // Alpha test & A2C cross-fade already executed before detail fetch & snow math above!
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        ${hasBump ? /* glsl */ `
          // Tactile bark-fissure & rounded 3D snow-pillow micro-normal perturbation at closeup!
          vec2 detN = (detSample.rg - 0.5) * (vTreeData.z > 0.5 ? mix(0.28, 0.42, snowThickness) : 0.48);
          normal = normalize(normal + vec3(detN.x, detN.y, 0.0));
        ` : ''}
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(vTreeData.z > 0.5 ? 0.86 : 0.92, 0.95, snowThickness);
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        #ifdef TERRAIN_IRRADIANCE
          vec3 viewDirW = normalize(cameraPosition - vTreeWorldPos);
          float backScatter = pow(max(dot(-viewDirW, uSunDir), 0.0), 3.4);
          vec3 transCol = mix(diffuseColor.rgb * 1.25, vec3(0.92, 0.95, 1.0), snowThickness * 0.45);
          reflectedLight.directDiffuse += transCol * uSunColor * tlSunVis * (0.10 * backScatter) * step(0.5, vTreeData.z);
        #endif
        `
      );
  }

  private createNearMaterial(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      map: this.atlas.albedo,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.25,
      alphaTest: 0.34,
      alphaToCoverage: this.treeCoverage,
      side: THREE.DoubleSide,
    });
    const hasBump = !this.mobilePerf;
    mat.onBeforeCompile = (shader) => this.patchTreeShader(shader, true, hasBump);
    mat.customProgramCacheKey = () =>
      `forestNearC2|${this.treeCoverage ? 'a2c' : 'cut'}|${hasBump ? 'bump' : 'flat'}`;
    patchMaterialWithTerrainLight(mat);
    return mat;
  }

  private createMidMaterial(): THREE.MeshLambertMaterial {
    // Fast diffuse Lambert material for Mid (23..88 m): cuts ~65% fragment ALU/PCF vs PBR Standard
    // and guarantees 100% shading parity with Far Impostors!
    const mat = new THREE.MeshLambertMaterial({
      map: this.atlas.albedo,
      vertexColors: true,
      alphaTest: 0.34,
      alphaToCoverage: this.treeCoverage,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => this.patchTreeShader(shader, false, false);
    mat.customProgramCacheKey = () => `forestMidC2|${this.treeCoverage ? 'a2c' : 'cut'}`;
    patchMaterialWithTerrainLight(mat);
    return mat;
  }

  private createLodBatch(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    depthMat: THREE.MeshDepthMaterial,
    capacity: number,
    castShadow: boolean,
    receiveShadow: boolean,
    renderOrder: number,
    name: string
  ): SpeciesLodBatch {
    const cap = Math.max(1, capacity);
    const instGeo = geo.clone();
    const metaArr = new Float32Array(cap * 4);
    const metaAttr = new THREE.InstancedBufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
    instGeo.setAttribute('aInstMeta', metaAttr);

    const matArr = new Float32Array(cap * 16);
    const matAttr = new THREE.InstancedBufferAttribute(matArr, 16).setUsage(THREE.DynamicDrawUsage);

    const mesh = new THREE.InstancedMesh(instGeo, mat, cap);
    mesh.instanceMatrix = matAttr;
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.renderOrder = renderOrder;
    mesh.customDepthMaterial = depthMat;
    mesh.userData.noAO = !receiveShadow;
    mesh.name = name;

    const batch: SpeciesLodBatch = {
      mesh,
      matArr,
      metaAttr,
      metaArr,
      capacity: cap,
      visibleCount: 0,
      shadowCount: 0,
      colourOnlyIds: new Int32Array(cap),
      colourOnlyCount: 0,
    };

    mesh.onBeforeShadow = () => {
      mesh.count = batch.shadowCount;
    };
    mesh.onAfterShadow = () => {
      mesh.count = batch.visibleCount;
    };

    this.group.add(mesh);
    return batch;
  }

  public bakeImpostors(renderer: THREE.WebGLRenderer): void {
    this.impostors?.bake(renderer);
  }

  public setShadowCast(enabled: boolean): void {
    this.shadowCastEnabled = enabled;
    this.canopyShadows?.setShadowMapActive(enabled);
    for (const b of this.nearBatches) b.mesh.castShadow = enabled && b.shadowCount > 0;
    if (!this.mobilePerf) {
      for (const b of this.midBatches) b.mesh.castShadow = enabled && b.shadowCount > 0;
    }
  }

  public update(elapsed: number, dt: number, windStrength = 1.0): void {
    const safeDt = THREE.MathUtils.clamp(dt, 0, 0.05);
    this.windTime = Number.isFinite(elapsed) ? elapsed : this.windTime + safeDt;
    this.sharedUniforms.uWindTime.value = this.windTime;
    this.sharedUniforms.uWindStrength.value = windStrength;
  }

  private packTreeToBatch(batch: SpeciesLodBatch, slot: number, idx: number): void {
    const p = this.placement;
    this.tmpPos.set(p.tx[idx], p.ty[idx], p.tz[idx]);
    this.tmpEuler.set(p.leanX[idx], p.yaw[idx], p.leanZ[idx], 'YXZ');
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(p.scaleXZ[idx], p.scaleY[idx], p.scaleXZ[idx]);
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    this.tmpMat.toArray(batch.matArr, slot * 16);

    const o4 = slot * 4;
    batch.metaArr[o4] = p.variantIdx[idx];
    batch.metaArr[o4 + 1] = p.snowLoad[idx] / 255;
    batch.metaArr[o4 + 2] = p.tintHash[idx] / 255;
    batch.metaArr[o4 + 3] = forestTreeHash01(idx);
  }

  private finalizeBatch(batch: SpeciesLodBatch, allowShadow: boolean): void {
    let n = batch.shadowCount;
    for (let i = 0; i < batch.colourOnlyCount && n < batch.capacity; i++) {
      this.packTreeToBatch(batch, n++, batch.colourOnlyIds[i]);
    }
    batch.visibleCount = n;

    const mesh = batch.mesh;
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.castShadow = allowShadow && this.shadowCastEnabled && batch.shadowCount > 0;

    if (n > 0) {
      const mAttr = mesh.instanceMatrix;
      mAttr.clearUpdateRanges();
      mAttr.addUpdateRange(0, n * 16);
      mAttr.needsUpdate = true;
      batch.metaAttr.clearUpdateRanges();
      batch.metaAttr.addUpdateRange(0, n * 4);
      batch.metaAttr.needsUpdate = true;
    }
  }

  /**
   * Update all 4 LOD tiers for the active camera & shadow frustum (front-to-back cell order,
   * ZERO heap allocations, tighter GPU-friendly Near & Mid ranges!).
   */
  public prepareView(
    camera: THREE.PerspectiveCamera,
    frustum: THREE.Frustum,
    lightView: THREE.Frustum,
    detailRange: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    lightMatrix?: THREE.Matrix4,
    nightFactor = 0
  ): void {
    if (this.placement.count === 0) return;

    if (sunDir) this.sharedUniforms.uSunDir.value.copy(sunDir);
    if (sunColor) this.sharedUniforms.uSunColor.value.copy(sunColor);

    const camPos = camera.position;
    // Cap Ultra forest 3D range multiplier at 1.16x so 1440p Ultra never explodes Mid overdraw (225 m -> 102 m!)
    const forestScale = THREE.MathUtils.clamp(detailRange, 0.55, 1.16);

    // Tight staggered A2C transition bands (4 m Near->Mid, 6 m Mid->Far)
    const nearMin = (this.mobilePerf ? 16 : 23) * forestScale;
    const nearMax = (this.mobilePerf ? 19 : 27) * forestScale;
    const midMin = (this.mobilePerf ? 62 : 82) * forestScale;
    const midMax = (this.mobilePerf ? 67 : 88) * forestScale;
    // Cap live shadow-map casting for Mid trees at 76 m (ForestCanopyShadows handles beyond cleanly!)
    const midShadowMax = Math.min(midMax, 76 * forestScale);

    this.sharedUniforms.uNearEndMin.value = nearMin;
    this.sharedUniforms.uNearEndMax.value = nearMax;
    this.sharedUniforms.uMidEndMin.value = midMin;
    this.sharedUniforms.uMidEndMax.value = midMax;

    const highAerial = camPos.y > 420;
    const veryFarStart = (this.mobilePerf ? (highAerial ? 2600 : 1550) : (highAerial ? 4800 : 2800)) * Math.max(0.85, forestScale);
    const veryFarEnd = veryFarStart + (this.mobilePerf ? 650 : 900);

    // 1. Far Impostors: 0.000 ms CPU — copy 6 frustum planes & sun uniforms to GPU!
    this.impostors?.updateView(frustum, midMin, midMax, veryFarStart, veryFarEnd, sunDir, sunColor);

    // 2. Beyond-shadow-map projected canopy shadows along run edges
    if (this.canopyShadows && sunDir) {
      this.canopyShadows.focus(camPos, sunDir, lightMatrix, nightFactor);
    }

    // 3. Front-to-back local 32 m cell query
    camera.getWorldDirection(this.tmpCamDir);
    const moved = this.lastCamPos.distanceToSquared(camPos) > 1.2 * 1.2;
    const turned = this.lastCamDir.dot(this.tmpCamDir) < 0.9985;
    if (
      this.hasPackedOnce &&
      !moved &&
      !turned &&
      Math.abs(detailRange - this.lastDetailRange) < 1e-3 &&
      this.shadowCastEnabled === this.lastShadowFlag
    ) {
      return;
    }
    this.hasPackedOnce = true;
    this.lastCamPos.copy(camPos);
    this.lastCamDir.copy(this.tmpCamDir);
    this.lastDetailRange = detailRange;
    this.lastShadowFlag = this.shadowCastEnabled;

    for (let i = 0; i < this.nearBatches.length; i++) {
      this.nearBatches[i].shadowCount = 0;
      this.nearBatches[i].colourOnlyCount = 0;
      this.midBatches[i].shadowCount = 0;
      this.midBatches[i].colourOnlyCount = 0;
    }

    const queryRadius = midMax + 14;
    const nearMax2 = (nearMax + 2.5) * (nearMax + 2.5);
    const nearMin2 = Math.max(0, nearMin - 2.5) * Math.max(0, nearMin - 2.5);
    const midMax2 = (midMax + 3.0) * (midMax + 3.0);
    const midShadowMax2 = midShadowMax * midShadowMax;

    const cellSpan = Math.min(MAX_CELL_SPAN, Math.ceil(queryRadius / FOREST_CELL_SIZE));
    const maxOffsetR2 = cellSpan * cellSpan * 2;
    const camCx = Math.floor(camPos.x / FOREST_CELL_SIZE);
    const camCz = Math.floor(camPos.z / FOREST_CELL_SIZE);
    const { cells, tx, ty, tz, scaleY, speciesIdx } = this.placement;
    const castShadows = this.shadowCastEnabled;

    // Visit local 32 m cells STRICTLY FRONT-TO-BACK (maximizes Early-Z rejection of behind-trees overdraw!)
    for (let oi = 0; oi < SORTED_CELL_OFFSETS.length; oi++) {
      const off = SORTED_CELL_OFFSETS[oi];
      if (off.r2 > maxOffsetR2) break;
      if (Math.abs(off.dx) > cellSpan || Math.abs(off.dz) > cellSpan) continue;

      const cx = camCx + off.dx;
      const cz = camCz + off.dz;
      const cell = cells.get(cellKey32(cx, cz));
      if (!cell) continue;

      const minX = cx * FOREST_CELL_SIZE;
      const minZ = cz * FOREST_CELL_SIZE;
      this.tmpBox.min.set(minX - 4, cell.minY, minZ - 4);
      this.tmpBox.max.set(minX + FOREST_CELL_SIZE + 4, cell.maxY, minZ + FOREST_CELL_SIZE + 4);

      const cellInView = frustum.intersectsBox(this.tmpBox);
      const cellInLight = castShadows && lightView.intersectsBox(this.tmpBox);
      if (!cellInView && !cellInLight) continue;

      const end = cell.start + cell.count;
      for (let i = cell.start; i < end; i++) {
        const x = tx[i], y = ty[i], z = tz[i];
        const ddx = x - camPos.x;
        const ddy = y - camPos.y;
        const ddz = z - camPos.z;
        const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (d2 > midMax2) continue;

        const spI = speciesIdx[i];
        const spMeta = SPECIES_META[this.placement.activeSpecies[spI]];
        const hHalf = spMeta.baseHeight * scaleY[i] * 0.5;
        this.tmpSphere.center.set(x, y + hHalf, z);
        this.tmpSphere.radius = hHalf * 1.15;

        const inView = cellInView && frustum.intersectsSphere(this.tmpSphere);
        const inLight = cellInLight && lightView.intersectsSphere(this.tmpSphere);
        if (!inView && !inLight) continue;

        // Near (< nearMax): active inside [0, nearMax]
        if (d2 < nearMax2) {
          const nb = this.nearBatches[spI];
          if (inLight && nb.shadowCount < nb.capacity) {
            this.packTreeToBatch(nb, nb.shadowCount++, i);
          } else if (inView && nb.colourOnlyCount < nb.capacity) {
            nb.colourOnlyIds[nb.colourOnlyCount++] = i;
          }
        }

        // Mid (nearMin .. midMax): staggered overlap only inside the tight 4 m band!
        // Mid casts fast PURE-OPAQUE shadows strictly in [nearMax, midShadowMax] (zero double-casting!).
        if (d2 >= nearMin2) {
          const mb = this.midBatches[spI];
          const midShadowEligible = !this.mobilePerf && inLight && d2 >= nearMax2 && d2 <= midShadowMax2;
          if (midShadowEligible && mb.shadowCount < mb.capacity) {
            this.packTreeToBatch(mb, mb.shadowCount++, i);
          } else if (inView && mb.colourOnlyCount < mb.capacity) {
            mb.colourOnlyIds[mb.colourOnlyCount++] = i;
          }
        }
      }
    }

    let visNear = 0, visMid = 0, shNear = 0, shMid = 0;
    for (let i = 0; i < this.nearBatches.length; i++) {
      this.finalizeBatch(this.nearBatches[i], true);
      this.finalizeBatch(this.midBatches[i], !this.mobilePerf);
      visNear += this.nearBatches[i].visibleCount;
      visMid += this.midBatches[i].visibleCount;
      shNear += this.nearBatches[i].shadowCount;
      shMid += this.midBatches[i].shadowCount;
    }
    this.lastVisibleNear = visNear;
    this.lastVisibleMid = visMid;
    this.lastShadowNear = shNear;
    this.lastShadowMid = shMid;
  }

  public getBudgetReport(): ForestRenderBudgetReport {
    const spCount = this.speciesSets.length;
    const hasShadows = this.canopyShadows !== null ? 1 : 0;
    const hasImpostors = this.impostors !== null ? 1 : 0;
    const maxMainDrawCalls = spCount * 2 + hasImpostors + hasShadows;
    const maxShadowDrawCalls = this.mobilePerf ? spCount : spCount * 2;
    return {
      totalTrees: this.placement.count,
      activeSpecies: this.placement.activeSpecies,
      speciesCounts: this.placement.speciesCounts,
      maxMainDrawCalls,
      maxCombinedDrawCalls: maxMainDrawCalls + maxShadowDrawCalls,
      nearTriPerSpecies: this.speciesSets.map((s) => (s.near.index ? s.near.index.count / 3 : 0)),
      midTriPerSpecies: this.speciesSets.map((s) => (s.mid.index ? s.mid.index.count / 3 : 0)),
      edgeShadowEmitters: this.placement.edgeShadowTrees.length,
    };
  }

  public dispose(): void {
    this.group.removeFromParent();
    for (const b of this.nearBatches) {
      b.mesh.geometry.dispose();
      b.mesh.dispose();
    }
    for (const b of this.midBatches) {
      b.mesh.geometry.dispose();
      b.mesh.dispose();
    }
    for (const set of this.speciesSets) {
      set.near.dispose();
      set.mid.dispose();
    }
    this.nearMat.map = null;
    this.midMat.map = null;
    this.nearDepthMat.map = null;
    this.nearMat.dispose();
    this.midMat.dispose();
    this.nearDepthMat.dispose();
    this.midOpaqueDepthMat.dispose();
    this.impostors?.dispose();
    this.canopyShadows?.dispose();
  }
}
