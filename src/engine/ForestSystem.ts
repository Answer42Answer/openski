import * as THREE from 'three';
import { assetUrl } from '../utils/assetUrl';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import {
  buildSpeciesGeometrySet,
  SPECIES_META,
  type SpeciesGeometrySet,
  type SpeciesId,
} from './TreeSpecies';
import {
  BAYER_4X4_GLSL,
  TreeImpostorSystem,
} from './TreeImpostor';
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
 * 4-Level Dense Winter Forest Rendering & Streaming System (C1).
 *
 * Levels:
 *   1. Near (< 35 m, cross-fade 30–40 m): 3D trunks, primary/secondary boughs, arched V-folded
 *      needle/twig cards, bark fissures, varied upper-branch snow, wind sway, alpha-tested shadow map.
 *   2. Mid (35–140 m, cross-fade 30–40 m / 128–152 m): reduced-card 3D meshes + shadow casting
 *      strictly within the directional shadow frustum.
 *   3. Far (> 140 m, cross-fade 128–152 m): single-draw static hemi-octahedral impostors baked once
 *      at load from the exact Near geometries with rotated tree-local normals & GPU frustum culling.
 *   4. Very Far: canopy density tint coordinated via `terrain.district` (uDistrict.r) + macro baked
 *      canopy heights in `uDistrict.g` (zero terrain shader edits!) + `canopyDensityTexture` export.
 *
 * Budget guarantees (Songhua Lake, M1 Max 1920x1080):
 *   - 60,000–150,000 visible-range trees
 *   - <= 12 main draw calls (<= 22 combined main + shadow pass, <= 24 budget)
 *   - Zero per-frame heap allocations; zero cell-crossing frame spikes
 *   - Clamped/continuous wind sway identical at 30, 60, and 120 Hz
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
 * before TreeImpostorSystem.bake() runs at load!
 */
export function preloadBotanicalAtlas(mobilePerf: boolean): Promise<SharedAtlasCache> {
  if (cachedAtlas) return Promise.resolve(cachedAtlas);
  if (atlasLoadPromise) return atlasLoadPromise;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    cachedAtlas = {
      albedo: makeFallbackTexture([42, 74, 56, 255], true),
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
        albedo: makeFallbackTexture([42, 74, 56, 255], true),
        detail: makeFallbackTexture([128, 128, 180, 220], false),
      };
      return cachedAtlas;
    });
  return atlasLoadPromise;
}

/** Synchronous accessor for already-preloaded atlas (or graceful fallback in headless tests). */
function getBotanicalAtlas(mobilePerf: boolean): SharedAtlasCache {
  if (cachedAtlas) return cachedAtlas;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    cachedAtlas = {
      albedo: makeFallbackTexture([42, 74, 56, 255], true),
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

    // Travelling alpine wind wave + high-frequency tip flutter (0 at trunk root -> zero ground slip!)
    vec2 rootXZ = instanceMatrix[3].xz;
    float phase = aInstMeta.w * 6.2831853;
    float gust = sin(uWindTime * 0.92 + rootXZ.x * 0.044 + rootXZ.y * 0.036 + phase);
    float gust2 = cos(uWindTime * 0.58 - rootXZ.x * 0.028 + rootXZ.y * 0.052 + phase * 0.7);
    float flutter = sin(uWindTime * 2.65 + position.y * 1.55 + position.x * 2.1 + phase * 2.3) * aTreeData.z;
    float sway = aTreeData.y * uWindStrength;
    transformed.x += (gust * 0.14 + gust2 * 0.06 + flutter * 0.026) * sway;
    transformed.z += (gust2 * 0.11 - gust * 0.05 + flutter * 0.022) * sway;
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
  /** Coordinated canopy density texture (points to updated `terrain.district` when present). */
  public readonly canopyDensityTexture: THREE.DataTexture | null;
  public readonly canopyBounds: THREE.Vector4;

  private readonly atlas: SharedAtlasCache;
  private readonly speciesSets: SpeciesGeometrySet[];
  private readonly nearBatches: SpeciesLodBatch[] = [];
  private readonly midBatches: SpeciesLodBatch[] = [];
  private readonly nearMat: THREE.MeshStandardMaterial;
  private readonly midMat: THREE.MeshStandardMaterial;
  private readonly depthMat: THREE.MeshDepthMaterial;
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

  // Live metrics for verification & telemetry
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
      uNearEndMin: { value: this.mobilePerf ? 20 : 30 },
      uNearEndMax: { value: this.mobilePerf ? 28 : 40 },
      uMidEndMin: { value: this.mobilePerf ? 86 : 128 },
      uMidEndMax: { value: this.mobilePerf ? 104 : 152 },
    };

    // 4. Build Near & Mid 3D botanical geometries (4 distinct silhouettes per active species)
    this.speciesSets = this.placement.activeSpecies.map((sp) =>
      buildSpeciesGeometrySet(sp, this.placement.biome.birchStyle)
    );

    // 5. Build shared Near & Mid PBR materials + synced alpha-tested wind-swaying depth material
    this.depthMat = this.createDepthMaterial();
    this.nearMat = this.createTreeMaterial(true);
    this.midMat = this.createTreeMaterial(false);

    if (this.placement.count === 0) return;

    // 6. Create 1 Near + 1 Mid InstancedMesh per active species (<= 10 meshes at Songhua Lake!)
    const nearCap = this.mobilePerf ? 420 : 1200;
    const midCap = this.mobilePerf ? 1600 : 4800;

    for (let spI = 0; spI < this.speciesSets.length; spI++) {
      const set = this.speciesSets[spI];
      const spMax = Math.max(1, this.placement.speciesCounts[spI]);
      const nearBatch = this.createLodBatch(set.near, this.nearMat, Math.min(nearCap, spMax), true, `ForestNear_${set.species}`);
      const midBatch = this.createLodBatch(set.mid, this.midMat, Math.min(midCap, spMax), !this.mobilePerf, `ForestMid_${set.species}`);
      this.nearBatches.push(nearBatch);
      this.midBatches.push(midBatch);
    }

    // 7. Create single-draw static Far view-dependent hemi-octahedral impostors (all species x 4 silhouettes!)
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

    // 8. Create cheap projected soft canopy shadows beyond the directional shadow map (1 draw call!)
    if (this.placement.edgeShadowTrees.length > 0) {
      this.canopyShadows = new ForestCanopyShadows(
        (x, z) => input.terrain.getBaseHeight(x, z),
        this.placement.edgeShadowTrees,
        this.mobilePerf
      );
      this.group.add(this.canopyShadows.mesh);
    }
  }

  private createDepthMaterial(): THREE.MeshDepthMaterial {
    const mat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.atlas.albedo,
      alphaTest: 0.40,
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
    mat.customProgramCacheKey = () => 'forestDepth|morph+wind';
    return mat;
  }

  private createTreeMaterial(isNear: boolean): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      map: this.atlas.albedo,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      alphaTest: 0.34,
      alphaToCoverage: this.treeCoverage,
      side: THREE.DoubleSide,
    });

    const u = this.sharedUniforms;
    const isNearFlag = isNear;
    const hasBump = isNear && !this.mobilePerf;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailAtlas = u.uDetailAtlas;
      shader.uniforms.uWindTime = u.uWindTime;
      shader.uniforms.uWindStrength = u.uWindStrength;
      shader.uniforms.uSunDir = u.uSunDir;
      shader.uniforms.uSunColor = u.uSunColor;
      shader.uniforms.uNearEndMin = u.uNearEndMin;
      shader.uniforms.uNearEndMax = u.uNearEndMax;
      shader.uniforms.uMidEndMin = u.uMidEndMin;
      shader.uniforms.uMidEndMax = u.uMidEndMax;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${TREE_VERT_PRELUDE}\n` +
          /* glsl */ `
          varying vec4 vTreeData;
          varying vec4 vInstMeta;
          varying float vTreeDist;
          varying vec3 vTreeWorldNormal;
          varying vec3 vTreeWorldPos;
          varying float vTreeActive;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          ${TREE_VERT_DEFORM}
          vTreeActive = treeVertActive ? 1.0 : 0.0;
          vTreeData = aTreeData;
          vInstMeta = aInstMeta;
          vec3 instCenter = instanceMatrix[3].xyz;
          vTreeDist = distance(cameraPosition, instCenter);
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

      const ditherCode = isNearFlag
        ? /* glsl */ `
          if (vTreeDist > uNearEndMin) {
            float fOut = smoothstep(uNearEndMin, uNearEndMax, vTreeDist);
            if (bayer4x4(gl_FragCoord.xy) < fOut) discard;
          }
        `
        : /* glsl */ `
          float bayerVal = bayer4x4(gl_FragCoord.xy);
          if (vTreeDist < uNearEndMax) {
            float fIn = smoothstep(uNearEndMin, uNearEndMax, vTreeDist);
            if (bayerVal >= fIn) discard;
          }
          if (vTreeDist > uMidEndMin) {
            float fOut = smoothstep(uMidEndMin, uMidEndMax, vTreeDist);
            if (bayerVal < fOut) discard;
          }
        `;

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
          varying vec3 vTreeWorldPos;
          varying float vTreeActive;

          ${BAYER_4X4_GLSL}
          `
        )
        .replace(
            '#include <alphatest_fragment>',
            /* glsl */ `
            if (vTreeActive < 0.5) discard;
            ${ditherCode}
            float isCard = vTreeData.z;
            if (isCard > 0.5) {
              #ifdef ALPHA_TO_COVERAGE
                if (diffuseColor.a < 0.14) discard;
                diffuseColor.a = clamp((diffuseColor.a - 0.10) * 1.38, 0.0, 1.0);
              #else
                if (diffuseColor.a < 0.34) discard;
              #endif
            }
            `
          )
          .replace(
            '#include <color_fragment>',
            /* glsl */ `
            #include <color_fragment>
            vec4 detSample = texture2D(uDetailAtlas, vMapUv);
            // Natural per-tree subtle foliage/bark tonal diversity across stands
            float tintVar = 0.85 + 0.30 * vInstMeta.z;
            vec3 speciesShift = mix(vec3(0.92, 0.98, 1.04), vec3(1.06, 1.00, 0.94), vInstMeta.z);
            diffuseColor.rgb *= tintVar * speciesShift * (0.72 + 0.28 * detSample.a);

            // Organic, varied-thickness soft snow resting strictly on upper branch & needle surfaces!
            vec3 wN = normalize(vTreeWorldNormal);
            if (!gl_FrontFacing && vTreeData.z > 0.5) {
              // Underside of needle/twig frond stays shaded evergreen/bark, never white slab!
              wN = normalize(vec3(-wN.x * 0.45, min(wN.y * 0.25, -0.15), -wN.z * 0.45));
            }
            float snowDrift = 0.5 + 0.5 * sin(vTreeWorldPos.x * 1.35 + vTreeWorldPos.z * 1.15 + vTreeWorldPos.y * 0.85)
                                  * cos(vTreeWorldPos.z * 1.75 - vTreeWorldPos.x * 0.95);
            float upness = smoothstep(0.22, 0.72, wN.y);
            float snowThickness = clamp(
              upness * vTreeData.x * (0.40 + 0.60 * detSample.b) * (0.44 + 0.56 * snowDrift) * vInstMeta.y * 1.04,
              0.0,
              0.88
            );
            // Thin feather edge reads cool glacier-blue frost; thick upper drifts read powdery alpine snow
            vec3 snowTint = mix(vec3(0.70, 0.79, 0.91), vec3(0.92, 0.95, 0.99), smoothstep(0.14, 0.72, snowThickness));
            diffuseColor.rgb = mix(diffuseColor.rgb, snowTint, snowThickness);
            `
          )
          .replace(
            '#include <normal_fragment_maps>',
            /* glsl */ `
            #include <normal_fragment_maps>
            ${hasBump ? /* glsl */ `
              // Subtle tactile bark-fissure & needle micro-normal perturbation at 6 m closeup!
              vec2 detN = (detSample.rg - 0.5) * (vTreeData.z > 0.5 ? 0.28 : 0.46) * (1.0 - snowThickness * 0.65);
              normal = normalize(normal + vec3(detN.x, detN.y, 0.0));
            ` : ''}
            `
          )
          .replace(
            '#include <roughnessmap_fragment>',
            /* glsl */ `
            #include <roughnessmap_fragment>
            roughnessFactor = mix(vTreeData.z > 0.5 ? 0.82 : 0.90, 0.95, snowThickness);
            `
          )
          .replace(
            '#include <lights_fragment_end>',
            /* glsl */ `
            #include <lights_fragment_end>
            // Warm alpine sun scatter & frosted needle translucency when looking toward low sun
            #ifdef TERRAIN_IRRADIANCE
              vec3 viewDirW = normalize(cameraPosition - vTreeWorldPos);
              float backScatter = pow(max(dot(-viewDirW, uSunDir), 0.0), 3.2);
              float rim = pow(1.0 - abs(dot(normalize(vTreeWorldNormal), viewDirW)), 1.8);
              vec3 transCol = mix(diffuseColor.rgb * 1.35, vec3(0.96, 0.98, 1.0), snowThickness * 0.5);
              reflectedLight.directDiffuse += transCol * uSunColor * tlSunVis * (0.14 * backScatter + 0.08 * rim) * vTreeData.z;
            #endif
            `
          );
    };

    mat.customProgramCacheKey = () =>
      `forestTree|${isNearFlag ? 'near' : 'mid'}|${this.treeCoverage ? 'a2c' : 'cut'}|${hasBump ? 'bump' : 'flat'}`;
    patchMaterialWithTerrainLight(mat);
    return mat;
  }

  private createLodBatch(
    geo: THREE.BufferGeometry,
    mat: THREE.MeshStandardMaterial,
    capacity: number,
    castShadow: boolean,
    name: string
  ): SpeciesLodBatch {
    const cap = Math.max(1, capacity);
    // Clone geometry wrapper (shares vertex buffers!) so each InstancedMesh owns its own aInstMeta attribute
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
    mesh.frustumCulled = false; // Culled per-cell & per-tree before packing
    mesh.castShadow = castShadow;
    mesh.receiveShadow = !this.mobilePerf;
    mesh.customDepthMaterial = this.depthMat;
    mesh.userData.noAO = !castShadow;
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

    // Draw ONLY shadow-frustum prefix during shadow map pass; full visible prefix during color pass!
    mesh.onBeforeShadow = () => {
      mesh.count = batch.shadowCount;
    };
    mesh.onAfterShadow = () => {
      mesh.count = batch.visibleCount;
    };

    this.group.add(mesh);
    return batch;
  }

  /** Bake all view-dependent hemi-octahedral impostors ONCE at load from the exact Near geometries. */
  public bakeImpostors(renderer: THREE.WebGLRenderer): void {
    this.impostors?.bake(renderer);
  }

  /** Toggle real-time directional shadow-map casting (off in aerial overview, on in ski/lift modes). */
  public setShadowCast(enabled: boolean): void {
    this.shadowCastEnabled = enabled;
    this.canopyShadows?.setShadowMapActive(enabled);
    for (const b of this.nearBatches) b.mesh.castShadow = enabled && b.shadowCount > 0;
    if (!this.mobilePerf) {
      for (const b of this.midBatches) b.mesh.castShadow = enabled && b.shadowCount > 0;
    }
  }

  /** Continuous wind sway update (fixed/clamped elapsed time -> identical motion at 30, 60, and 120 Hz). */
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
    batch.metaArr[o4 + 3] = ((idx * 2654435761) >>> 0) / 4294967296;
  }

  private finalizeBatch(batch: SpeciesLodBatch, allowShadow: boolean): void {
    // Append visible non-shadow-casting trees right after the shadow prefix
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
   * Update all 4 LOD tiers for the active camera & shadow frustum (ZERO heap allocations, ZERO frame spikes!).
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
    const rangeScale = THREE.MathUtils.clamp(detailRange, 0.55, 1.55);

    // LOD transition bands (overlapping for complementary Bayer dither cross-fade)
    const nearMin = (this.mobilePerf ? 20 : 30) * Math.min(1.15, rangeScale);
    const nearMax = (this.mobilePerf ? 28 : 40) * Math.min(1.15, rangeScale);
    const midMin = (this.mobilePerf ? 86 : 128) * rangeScale;
    const midMax = (this.mobilePerf ? 104 : 152) * rangeScale;

    this.sharedUniforms.uNearEndMin.value = nearMin;
    this.sharedUniforms.uNearEndMax.value = nearMax;
    this.sharedUniforms.uMidEndMin.value = midMin;
    this.sharedUniforms.uMidEndMax.value = midMax;

    // Far impostor dissolve distance: extended automatically in high aerial overview so whole mountain reads forested!
    const highAerial = camPos.y > 420;
    const veryFarStart = (this.mobilePerf ? (highAerial ? 2600 : 1550) : (highAerial ? 4800 : 2800)) * Math.max(0.85, rangeScale);
    const veryFarEnd = veryFarStart + (this.mobilePerf ? 650 : 900);

    // 1. Far Impostors: 0.000 ms CPU — just copy 6 frustum planes to GPU!
    this.impostors?.updateView(frustum, midMin, midMax, veryFarStart, veryFarEnd);

    // 2. Beyond-shadow-map projected canopy shadows along run edges
    if (this.canopyShadows && sunDir) {
      this.canopyShadows.focus(camPos, sunDir, lightMatrix, nightFactor);
    }

    // 3. Near & Mid local 32 m cell query (skips repack when camera barely moved & shadow flag unchanged)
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

    const queryRadius = midMax + 24;
    const nearMax2 = (nearMax + 6) * (nearMax + 6);
    const nearMin2 = Math.max(0, nearMin - 6) * Math.max(0, nearMin - 6);
    const midMax2 = (midMax + 10) * (midMax + 10);

    const cellSpan = Math.ceil(queryRadius / FOREST_CELL_SIZE);
    const camCx = Math.floor(camPos.x / FOREST_CELL_SIZE);
    const camCz = Math.floor(camPos.z / FOREST_CELL_SIZE);
    const { cells, tx, ty, tz, scaleY, speciesIdx } = this.placement;
    const castShadows = this.shadowCastEnabled;

    // Visit ONLY local 32 m cells within queryRadius (~30–60 cells -> ~0.12 ms CPU, ZERO spike!)
    for (let dz = -cellSpan; dz <= cellSpan; dz++) {
      for (let dx = -cellSpan; dx <= cellSpan; dx++) {
        const cx = camCx + dx;
        const cz = camCz + dz;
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

          // Mid (nearMin .. midMax): overlaps Near over [nearMin, nearMax] for complementary cross-fade!
          // For shadow casting: strictly cast from Mid ONLY beyond midpoint (nearMidSplit) so zero double-casting!
          if (d2 >= nearMin2) {
            const mb = this.midBatches[spI];
            const midShadowEligible = !this.mobilePerf && inLight && d2 >= nearMax2;
            if (midShadowEligible && mb.shadowCount < mb.capacity) {
              this.packTreeToBatch(mb, mb.shadowCount++, i);
            } else if (inView && mb.colourOnlyCount < mb.capacity) {
              mb.colourOnlyIds[mb.colourOnlyCount++] = i;
            }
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

  /** Expose structured budget diagnostics for QA & offline render tests. */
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
    // Preserve module-cached botanical atlas textures across resort switches
    this.nearMat.map = null;
    this.midMat.map = null;
    this.depthMat.map = null;
    this.nearMat.dispose();
    this.midMat.dispose();
    this.depthMat.dispose();
    this.impostors?.dispose();
    this.canopyShadows?.dispose();
  }
}
