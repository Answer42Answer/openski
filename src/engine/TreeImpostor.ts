import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import {
  FOREST_LOD_FADE_GLSL,
  FOREST_SNOW_GLSL,
  FOREST_TINT_GLSL,
  forestTreeHash01,
} from './ForestShading';
import type { SpeciesGeometrySet } from './TreeSpecies';

/**
 * High-resolution, zero-smear hemi-octahedral tree impostor baker & single-draw Far LOD renderer (C2).
 *
 * Key upgrades over C1:
 * - Exact power-of-two 4x4 slot grid on 4096x4096 desktop (2048x2048 mobile) with an 8x8
 *   hemi-octahedral view table (64 view angles, ~13 deg apart -> 128x128 square POT cells on desktop,
 *   64x64 on mobile). Zero non-POT mipmap bleed across cell boundaries, zero baking aspect squash!
 * - Crisp 1-tap dominant view with narrow-seam 2-tap blend (eliminates sideways 3-view smearing
 *   and cuts fragment texture bandwidth by ~65%).
 * - Regular-octagon billboard polygon circumscribed around the unit sphere projection (clips 17.2%
 *   empty corner overdraw in the vertex shader) + elevation-corrected vertical scale (zero overhead smear).
 * - Multi-pass edge dilation with dark evergreen fallback + Castano mip-alpha coverage preservation.
 * - Shares exact `applyForestSnowClumps` and `forestTreeTint` from ForestShading.ts so Near, Mid,
 *   and Far match in color, snow coverage, windward accumulation, and brightness.
 * - Zero-Bayer staggered alpha-to-coverage cross-fade (invisible at 1:1 pixels with 4x MSAA).
 */

export const IMPOSTOR_OCT_GRID = 8; // 8x8 = 64 upper-hemisphere view angles per silhouette

/** Encode a unit upper-hemisphere direction (y >= 0) into hemi-octahedral UV in [0, 1]^2. */
export function hemiOctEncode(dx: number, dy: number, dz: number, out: THREE.Vector2): THREE.Vector2 {
  const y = Math.max(dy, 0.0001);
  const inv = 1 / (Math.abs(dx) + y + Math.abs(dz));
  const x = dx * inv;
  const z = dz * inv;
  return out.set((x + z) * 0.5 + 0.5, (z - x) * 0.5 + 0.5);
}

/** Decode hemi-octahedral UV in [0, 1]^2 back to a unit upper-hemisphere direction (y >= 0). */
export function hemiOctDecode(u: number, v: number, out: THREE.Vector3): THREE.Vector3 {
  const ox = u * 2 - 1;
  const oz = v * 2 - 1;
  const x = (ox - oz) * 0.5;
  const z = (ox + oz) * 0.5;
  const y = Math.max(0, 1 - Math.abs(x) - Math.abs(z));
  return out.set(x, y, z).normalize();
}

export interface ImpostorAtlasLayout {
  atlasSize: number;
  slotCols: number;
  slotRows: number;
  variantsPerSpecies: number;
  slotW: number;
  slotH: number;
  cellW: number;
  cellH: number;
  octGrid: number;
}

export function computeImpostorLayout(
  speciesCount: number,
  mobilePerf: boolean,
  maxTexSize = 4096
): ImpostorAtlasLayout {
  const targetSize = mobilePerf ? 2048 : 4096;
  const atlasSize = Math.min(targetSize, maxTexSize >= 4096 ? 4096 : 2048);
  // Exact 4x4 power-of-two slot grid: 16 slots of 1024x1024 (desktop) or 512x512 (mobile)
  const slotCols = 4;
  const slotRows = 4;
  const variantsPerSpecies = Math.max(1, Math.min(4, Math.floor((slotCols * slotRows) / Math.max(1, speciesCount))));
  const slotW = atlasSize / slotCols;
  const slotH = atlasSize / slotRows;
  const cellW = slotW / IMPOSTOR_OCT_GRID;
  const cellH = slotH / IMPOSTOR_OCT_GRID;
  return {
    atlasSize,
    slotCols,
    slotRows,
    variantsPerSpecies,
    slotW,
    slotH,
    cellW,
    cellH,
    octGrid: IMPOSTOR_OCT_GRID,
  };
}

// Offscreen bake shader: evaluates exact Near morph/variant mask & shared ForestShading snow clumps
// to output either gamma-2 unlit albedo+alpha (mode 0) or tree-local normal+snowMask (mode 1).
const BAKE_VERT = /* glsl */ `
attribute vec4 aTreeData;
attribute vec3 aMorph1;
attribute vec3 aMorph2;
attribute vec3 aMorph3;

uniform float uVariant;
uniform float uBaseHeight;

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vLocalNormal;
varying vec4 vTreeData;
varying vec3 vLocalPos;
varying float vHeightFrac;

void main() {
  float vIdx = floor(uVariant + 0.5);
  float bitOn = floor(mod(floor(aTreeData.w / exp2(vIdx) + 0.001), 2.0));
  if (bitOn < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 pos = position;
  if (vIdx > 0.5 && vIdx < 1.5) pos += aMorph1;
  else if (vIdx > 1.5 && vIdx < 2.5) pos += aMorph2;
  else if (vIdx > 2.5) pos += aMorph3;

  vUv = uv;
  vColor = color;
  vLocalNormal = normalize(normal);
  vTreeData = aTreeData;
  vLocalPos = pos;
  vHeightFrac = clamp(pos.y / max(1.0, uBaseHeight), 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const BAKE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uAlbedoAtlas;
uniform sampler2D uDetailAtlas;
uniform float uSnowLoad;
uniform float uMode; // 0 = albedo+alpha, 1 = localNormal+snowMask

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vLocalNormal;
varying vec4 vTreeData;
varying vec3 vLocalPos;
varying float vHeightFrac;

${FOREST_SNOW_GLSL}

void main() {
  vec4 alb = texture2D(uAlbedoAtlas, vUv);
  float isCard = vTreeData.z;
  float cutoff = isCard > 0.5 ? 0.34 : 0.1;
  if (alb.a < cutoff) discard;

  vec4 det = texture2D(uDetailAtlas, vUv);
  vec3 n = normalize(vLocalNormal);
  vec3 baseRgb = alb.rgb * vColor * (0.76 + 0.24 * det.a);

  // Drooping undersides stay rich shadowed deep winter evergreen (never frosted/white underside!)
  if (!gl_FrontFacing && isCard > 0.5) {
    n = normalize(vec3(-n.x * 0.45, min(n.y * 0.22, -0.22), -n.z * 0.45));
    if (isCard < 1.5) {
      baseRgb *= vec3(0.42, 0.52, 0.48);
    }
  } else if (isCard > 0.5 && isCard < 1.5 && vTreeData.x < 0.12) {
    // Dedicated dark under-bough evergreen skirt card
    baseRgb *= vec3(0.46, 0.56, 0.52);
  }

  // Subtle neutral windward = 0.52 in tree-local bake; world-space windward bias is applied dynamically at runtime!
  vec4 snowRes = applyForestSnowClumps(
    baseRgb,
    n,
    vLocalPos,
    vTreeData.x,
    vHeightFrac,
    det.b,
    uSnowLoad,
    0.52
  );
  vec3 finalRgb = snowRes.rgb;
  float snowMask = snowRes.a;

  // Gently round normal slightly toward dome crest on thick clumped snow pillows
  vec3 domeN = normalize(mix(n, normalize(vec3(n.x * 0.45, 0.92, n.z * 0.45)), snowMask * 0.28));

  if (uMode < 0.5) {
    // Store gamma-2 (sqrt) encoded linear albedo for high dark-evergreen precision in RGBA8
    gl_FragColor = vec4(sqrt(max(finalRgb, vec3(0.0))), 1.0);
  } else {
    // Store object-space unit normal in RGB and snow-clump mask in A
    gl_FragColor = vec4(domeN * 0.5 + 0.5, snowMask);
  }
}
`;

// Multi-pass 5x5 alpha-dilation shader clamped strictly inside each POT 128x128 (or 64x64) cell!
// Eliminates both black fringes AND pale cyan background bleed across all mipmap levels.
const DILATE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const DILATE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSrc;
uniform sampler2D uMask;
uniform vec2 uTexel;
uniform vec2 uSlotUv;
uniform vec2 uCellUv;
uniform float uOctGrid;
uniform float uKeepAlpha;
uniform float uFinalPass;
uniform float uMaskThresh;

void main() {
  vec4 center = texture2D(uSrc, vUv);
  float centerM = texture2D(uMask, vUv).a;
  // Original opaque tree silhouette pixel (mask > 0.75): always preserve exact baked value & full alpha
  if (centerM > 0.75) {
    gl_FragColor = vec4(center.rgb, uKeepAlpha > 0.5 ? 1.0 : center.a);
    return;
  }
  // Already dilated in pass 1 (0.20 < mask <= 0.75): keep its dilated RGB/normal, zero coverage alpha on final pass
  if (uFinalPass > 0.5 && centerM > 0.20) {
    gl_FragColor = vec4(center.rgb, uKeepAlpha > 0.5 ? 0.0 : center.a);
    return;
  }

  vec2 slotIdx = floor(vUv / uSlotUv);
  vec2 slotOrigin = slotIdx * uSlotUv;
  vec2 cellIdx = min(floor((vUv - slotOrigin) / uCellUv), vec2(uOctGrid - 1.0));
  vec2 cellMin = slotOrigin + cellIdx * uCellUv + uTexel * 0.5;
  vec2 cellMax = cellMin + uCellUv - uTexel;
  vec3 sum = vec3(0.0);
  float aSum = 0.0;
  float wSum = 0.0;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (dx == 0 && dy == 0) continue;
      vec2 suv = clamp(vUv + vec2(float(dx), float(dy)) * uTexel, cellMin, cellMax);
      float ma = texture2D(uMask, suv).a;
      if (ma > uMaskThresh) {
        float w = 1.0 / float(dx * dx + dy * dy);
        vec4 s = texture2D(uSrc, suv);
        sum += s.rgb * w;
        aSum += s.a * w;
        wSum += w;
      }
    }
  }
  if (wSum > 0.0) {
    vec3 rgb = sum / wSum;
    float outA = uKeepAlpha > 0.5
      ? (uFinalPass > 0.5 ? 0.0 : 0.45)
      : (aSum / wSum);
    gl_FragColor = vec4(rgb, outA);
  } else {
    // Deep neutral winter evergreen-charcoal fallback (NEVER pale cyan!) and balanced outward normal (NEVER straight up!)
    vec3 bgRgb = uKeepAlpha > 0.5 ? vec3(0.11, 0.14, 0.13) : vec3(0.50, 0.58, 0.50);
    gl_FragColor = vec4(bgRgb, 0.0);
  }
}
`;

export interface ImpostorBakeSpec {
  speciesSets: readonly SpeciesGeometrySet[];
  albedoAtlas: THREE.Texture;
  detailAtlas: THREE.Texture;
  snowLoadBias: number;
  mobilePerf: boolean;
  treeCoverage: boolean;
}

/** Build a regular octagon circumscribed around the unit disk x^2 + y^2 <= 1 (17.2% less raster area than a square!). */
function createOctagonBillboardGeometry(): THREE.BufferGeometry {
  const k = Math.tan(Math.PI / 8); // ~0.41421356
  const verts = [
    -k, -1, 0,
     k, -1, 0,
     1, -k, 0,
     1,  k, 0,
     k,  1, 0,
    -k,  1, 0,
    -1,  k, 0,
    -1, -k, 0,
  ];
  const normals = new Float32Array(8 * 3);
  for (let i = 0; i < 8; i++) normals[i * 3 + 1] = 1;
  const uvs = new Float32Array(8 * 2);
  for (let i = 0; i < 8; i++) {
    uvs[i * 2] = verts[i * 3] * 0.5 + 0.5;
    uvs[i * 2 + 1] = verts[i * 3 + 1] * 0.5 + 0.5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  return geo;
}

export class TreeImpostorSystem {
  public readonly layout: ImpostorAtlasLayout;
  public readonly mesh: THREE.InstancedMesh;
  public readonly material: THREE.MeshLambertMaterial;
  private readonly albedoRT: THREE.WebGLRenderTarget;
  private readonly normalRT: THREE.WebGLRenderTarget;
  private baked = false;
  private readonly spec: ImpostorBakeSpec;

  // Shared runtime uniforms (zero per-frame allocation)
  public readonly uniforms: {
    uImpAlbedo: { value: THREE.Texture };
    uImpNormal: { value: THREE.Texture };
    uCellUv: { value: THREE.Vector2 };
    uSlotUv: { value: THREE.Vector2 };
    uTexel: { value: THREE.Vector2 };
    uAtlasSize: { value: number };
    uSlotCols: { value: number };
    uOctGrid: { value: number };
    uMidEndMin: { value: number };
    uMidEndMax: { value: number };
    uVeryFarStart: { value: number };
    uVeryFarEnd: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uFrustum: { value: THREE.Vector4[] };
  };

  constructor(
    spec: ImpostorBakeSpec,
    treeCount: number,
    tx: Float32Array,
    ty: Float32Array,
    tz: Float32Array,
    scaleXZ: Float32Array,
    scaleY: Float32Array,
    yaw: Float32Array,
    speciesIdx: Uint8Array,
    variantIdx: Uint8Array,
    snowLoad: Uint8Array,
    tintHash: Uint8Array
  ) {
    this.spec = spec;
    this.layout = computeImpostorLayout(spec.speciesSets.length, spec.mobilePerf);
    const { atlasSize, slotCols, variantsPerSpecies, slotW, slotH, cellW, cellH, octGrid } = this.layout;

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
    };
    this.albedoRT = new THREE.WebGLRenderTarget(atlasSize, atlasSize, rtOpts);
    this.normalRT = new THREE.WebGLRenderTarget(atlasSize, atlasSize, rtOpts);
    this.albedoRT.texture.anisotropy = spec.mobilePerf ? 2 : 4;
    this.normalRT.texture.anisotropy = spec.mobilePerf ? 1 : 2;

    const frustumPlanes = Array.from({ length: 6 }, () => new THREE.Vector4(0, 1, 0, 1e6));
    this.uniforms = {
      uImpAlbedo: { value: this.albedoRT.texture },
      uImpNormal: { value: this.normalRT.texture },
      uCellUv: { value: new THREE.Vector2(cellW / atlasSize, cellH / atlasSize) },
      uSlotUv: { value: new THREE.Vector2(slotW / atlasSize, slotH / atlasSize) },
      uTexel: { value: new THREE.Vector2(1 / atlasSize, 1 / atlasSize) },
      uAtlasSize: { value: atlasSize },
      uSlotCols: { value: slotCols },
      uOctGrid: { value: octGrid },
      uMidEndMin: { value: spec.mobilePerf ? 62 : 82 },
      uMidEndMax: { value: spec.mobilePerf ? 67 : 88 },
      uVeryFarStart: { value: spec.mobilePerf ? 1550 : 2800 },
      uVeryFarEnd: { value: spec.mobilePerf ? 2050 : 3500 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xffdfa8) },
      uFrustum: { value: frustumPlanes },
    };

    const octGeo = createOctagonBillboardGeometry();

    // Pre-pack static per-instance attributes ONCE at load (zero runtime CPU overhead!)
    const cap = Math.max(1, treeCount);
    const impGeom = new Float32Array(cap * 4); // (radiusW, radiusH, yaw, slotId)
    const impLook = new Float32Array(cap * 4); // (tintNorm, snowNorm, unused, treeHash01)
    const matArr = new Float32Array(cap * 16);

    for (let i = 0; i < treeCount; i++) {
      const spI = speciesIdx[i];
      const vI = (variantIdx[i] & 3) % variantsPerSpecies;
      const b = spec.speciesSets[spI].bounds[vI];
      const sxz = scaleXZ[i];
      const sy = scaleY[i];
      const cy = ty[i] + b.centerY * sy;
      const rH = b.radius * sy;
      // Cap horizontal billboard stretch so Zone 2/3 trees stay naturally conical (never horizontally smeared!)
      const rW = b.radius * Math.min(sxz, sy * 1.16);

      const o16 = i * 16;
      matArr[o16] = 1;
      matArr[o16 + 5] = 1;
      matArr[o16 + 10] = 1;
      matArr[o16 + 12] = tx[i];
      matArr[o16 + 13] = cy;
      matArr[o16 + 14] = tz[i];
      matArr[o16 + 15] = 1;

      const o4 = i * 4;
      impGeom[o4] = rW;
      impGeom[o4 + 1] = rH;
      impGeom[o4 + 2] = yaw[i];
      impGeom[o4 + 3] = spI * variantsPerSpecies + vI;

      impLook[o4] = tintHash[i] / 255;
      impLook[o4 + 1] = snowLoad[i] / 255;
      impLook[o4 + 2] = 0;
      impLook[o4 + 3] = forestTreeHash01(i);
    }

    octGeo.setAttribute('aImpGeom', new THREE.InstancedBufferAttribute(impGeom, 4));
    octGeo.setAttribute('aImpLook', new THREE.InstancedBufferAttribute(impLook, 4));

    const allowSeamBlend = !spec.mobilePerf;
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      alphaTest: 0.36,
      alphaToCoverage: spec.treeCoverage,
      side: THREE.FrontSide,
    });

    const uniforms = this.uniforms;
    const useCoverage = spec.treeCoverage;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `
        #include <common>
        attribute vec4 aImpGeom;
        attribute vec4 aImpLook;
        uniform vec2 uCellUv;
        uniform vec2 uSlotUv;
        uniform vec2 uTexel;
        uniform float uSlotCols;
        uniform float uOctGrid;
        uniform float uMidEndMin;
        uniform float uMidEndMax;
        uniform float uVeryFarStart;
        uniform float uVeryFarEnd;
        uniform vec4 uFrustum[6];

        varying vec2 vUvDom;
        varying vec2 vUvAlt;
        varying float vBlendAlt;
        varying float vTreeDist;
        varying float vImpYaw;
        varying vec3 vImpLook;
        varying float vCulled;

        vec2 hemiOctEncodeImp(vec3 d) {
          d.y = max(d.y, 0.0001);
          d /= (abs(d.x) + d.y + abs(d.z));
          return vec2(d.x + d.z, d.z - d.x) * 0.5 + 0.5;
        }

        vec2 octCellUv(vec2 slotOrigin, vec2 cellIdx, vec2 localUv) {
          vec2 pad = uTexel * 0.75;
          vec2 uvInset = clamp(localUv, vec2(0.0), vec2(1.0)) * (uCellUv - pad * 2.0) + pad;
          return slotOrigin + cellIdx * uCellUv + uvInset;
        }
      `).replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vec3 center = instanceMatrix[3].xyz;
        float radW = aImpGeom.x;
        float radH = aImpGeom.y;
        float maxR = max(radW, radH);
        vec3 toCam = cameraPosition - center;
        float dist = length(toCam);
        float jitter = (aImpLook.w - 0.5) * 3.0;
        float effDist = dist + jitter;
        vTreeDist = effDist;
        vImpYaw = aImpGeom.z;
        vImpLook = vec3(aImpLook.x, aImpLook.y, aImpLook.w);

        // GPU distance + 6-plane frustum culling (culled billboards collapse outside clip space -> 0 fragments!)
        ${useCoverage
          ? `bool keep = (effDist >= uMidEndMin - 1.5) && (effDist <= uVeryFarEnd + maxR);`
          : `float midSplit = 0.5 * (uMidEndMin + uMidEndMax);
             bool keep = (effDist >= midSplit) && (effDist <= uVeryFarEnd + maxR);`
        }
        if (keep) {
          float padR = maxR * 1.15;
          for (int k = 0; k < 6; k++) {
            if (dot(uFrustum[k].xyz, center) + uFrustum[k].w < -padR) {
              keep = false;
              break;
            }
          }
        }
        vCulled = keep ? 0.0 : 1.0;

        if (!keep) {
          transformed = vec3(0.0);
          vUvDom = vec2(0.0);
          vUvAlt = vec2(0.0);
          vBlendAlt = 0.0;
        } else {
          vec3 viewDir = toCam / max(dist, 0.001);
          vec3 refUp = abs(viewDir.y) > 0.99 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
          vec3 rightW = normalize(cross(refUp, viewDir));
          vec3 upW = cross(viewDir, rightW);

          // Elevation-corrected vertical radius: horizon uses tree height radH, overhead uses circular crown radW
          // (eliminates sideways horizontal smearing in aerial views!)
          float elev2 = viewDir.y * viewDir.y;
          float effRadH = mix(radH, radW, elev2);
          ${!useCoverage
            ? `float farShrink = 1.0 - smoothstep(uVeryFarStart, uVeryFarEnd, effDist);
               radW *= farShrink;
               effRadH *= farShrink;`
            : ''
          }
          transformed = rightW * (position.x * radW) + upW * (position.y * effRadH);

          // Rotate view direction into tree-local space (-yaw around Y)
          float cy = cos(vImpYaw), sy = sin(vImpYaw);
          vec3 localView = normalize(vec3(
            viewDir.x * cy - viewDir.z * sy,
            max(viewDir.y, 0.001),
            viewDir.x * sy + viewDir.z * cy
          ));
          vec2 oct = hemiOctEncodeImp(localView) * (uOctGrid - 1.0);
          vec2 baseCell = min(floor(oct), vec2(uOctGrid - 2.0));
          vec2 f = clamp(oct - baseCell, vec2(0.0), vec2(1.0));

          vec2 c0, c1, c2;
          float w0, w1, w2;
          if (f.x >= f.y) {
            c0 = baseCell;
            c1 = baseCell + vec2(1.0, 0.0);
            c2 = baseCell + vec2(1.0, 1.0);
            w0 = 1.0 - f.x;
            w1 = f.x - f.y;
            w2 = f.y;
          } else {
            c0 = baseCell;
            c1 = baseCell + vec2(0.0, 1.0);
            c2 = baseCell + vec2(1.0, 1.0);
            w0 = 1.0 - f.y;
            w1 = f.y - f.x;
            w2 = f.x;
          }

          // Pick dominant and runner-up view in vertex shader: crisp 1-tap almost everywhere,
          // narrow 2-tap blend ONLY right on the seam between adjacent ~13-deg cells (ZERO 3-way smear!)
          vec2 domC = c0, altC = c1;
          float domW = w0, altW = w1;
          if (w1 > domW) { altC = domC; altW = domW; domC = c1; domW = w1; }
          if (w2 > domW) { altC = domC; altW = domW; domC = c2; domW = w2; }
          else if (w2 > altW) { altC = c2; altW = w2; }

          float slotIdx = floor(aImpGeom.w + 0.5);
          float slotCol = mod(slotIdx, uSlotCols);
          float slotRow = floor(slotIdx / uSlotCols + 0.0001);
          vec2 slotOrigin = vec2(slotCol, slotRow) * uSlotUv;

          vec2 quadUv = position.xy * 0.5 + 0.5;
          vUvDom = octCellUv(slotOrigin, domC, quadUv);
          vUvAlt = octCellUv(slotOrigin, altC, quadUv);
          ${allowSeamBlend
            ? `float seamRatio = altW / max(0.001, domW + altW);
               vBlendAlt = domW > 0.68 ? 0.0 : smoothstep(0.30, 0.50, seamRatio) * 0.5;`
            : `vBlendAlt = 0.0;`
          }
        }
      `).replace('#include <project_vertex>', /* glsl */ `
        #include <project_vertex>
        if (vCulled > 0.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      `);

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `
        #include <common>
        uniform sampler2D uImpAlbedo;
        uniform sampler2D uImpNormal;
        uniform float uAtlasSize;
        uniform float uMidEndMin;
        uniform float uMidEndMax;
        uniform float uVeryFarStart;
        uniform float uVeryFarEnd;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;

        varying vec2 vUvDom;
        varying vec2 vUvAlt;
        varying float vBlendAlt;
        varying float vTreeDist;
        varying float vImpYaw;
        varying vec3 vImpLook;
        varying float vCulled;

        ${FOREST_LOD_FADE_GLSL}
        ${FOREST_TINT_GLSL}
      `)
        .replace('#include <map_fragment>', /* glsl */ `
          if (vCulled > 0.5) discard;

          // Sample dominant albedo FIRST and discard empty billboard space BEFORE uImpNormal & lighting!
          vec4 sDom = texture2D(uImpAlbedo, vUvDom);
          float impAlpha = sDom.a;
          vec3 impRgb = sDom.rgb;
          float altMix = 0.0;

          ${allowSeamBlend ? /* glsl */ `
            if (vBlendAlt > 0.01) {
              vec4 sAlt = texture2D(uImpAlbedo, vUvAlt);
              float w0 = sDom.a * (1.0 - vBlendAlt);
              float w1 = sAlt.a * vBlendAlt;
              impAlpha = w0 + w1;
              if (impAlpha > 0.001) {
                impRgb = (sDom.rgb * w0 + sAlt.rgb * w1) / impAlpha;
                altMix = w1 / impAlpha;
              }
            }
          ` : ''}

          // Castano alpha-mip coverage preservation: keeps distant conifer tips crisp & full across mips!
          vec2 dxTex = dFdx(vUvDom * uAtlasSize);
          vec2 dyTex = dFdy(vUvDom * uAtlasSize);
          float mipEst = max(0.0, 0.5 * log2(max(dot(dxTex, dxTex), dot(dyTex, dyTex))));
          impAlpha = clamp(impAlpha * (1.0 + min(mipEst, 3.5) * 0.30), 0.0, 1.0);

          #ifdef ALPHA_TO_COVERAGE
            float lodFade = forestFadeIn(vTreeDist, uMidEndMin, uMidEndMax)
                          * forestFadeOut(vTreeDist, uVeryFarStart, uVeryFarEnd);
            if (lodFade < 0.02 || impAlpha < 0.14) discard;
            float finalA = clamp((impAlpha - 0.12) * 1.48, 0.0, 1.0) * lodFade;
          #else
            if (impAlpha < 0.36) discard;
            float finalA = impAlpha;
          #endif

          // Only fetch uImpNormal for surviving opaque/edge tree pixels!
          vec4 impNormPack = texture2D(uImpNormal, vUvDom);
          ${allowSeamBlend ? /* glsl */ `
            if (altMix > 0.02) {
              impNormPack = mix(impNormPack, texture2D(uImpNormal, vUvAlt), altMix);
            }
          ` : ''}

          // Decode baked tree-local normal & rotate by instance yaw into world space
          vec3 locN = normalize(impNormPack.rgb * 2.0 - 1.0);
          float nCy = cos(vImpYaw), nSy = sin(vImpYaw);
          vec3 impWorldN = normalize(vec3(
            locN.x * nCy + locN.z * nSy,
            locN.y,
            -locN.x * nSy + locN.z * nCy
          ));

          // Decode gamma-2 albedo back to linear light + matched per-tree tint + world windward snow modulation!
          impRgb = impRgb * impRgb;
          impRgb *= forestTreeTint(vImpLook.x);

          // Subtle world-space windward/per-tree snow brightness match (zero pop from Mid -> Far!)
          float impSnowMask = impNormPack.a;
          float windDot = dot(normalize(impWorldN.xz + vec2(0.0001)), vec2(-0.64, -0.768));
          float snowDelta = clamp((vImpLook.y - 0.52) * 0.45 + windDot * 0.20, -0.22, 0.30) * smoothstep(0.12, 0.65, impWorldN.y);
          if (snowDelta > 0.0) {
            impRgb = mix(impRgb, vec3(0.80, 0.85, 0.91), snowDelta * (0.35 + 0.65 * impSnowMask));
          } else {
            impRgb *= 1.0 + snowDelta * impSnowMask * 0.45;
          }

          // Match MeshStandardMaterial (1 - F0 = 0.96) diffuse calibration so Far matches Near & Mid identically
          diffuseColor *= vec4(impRgb * 0.96, finalA);
        `)
        .replace('#include <alphatest_fragment>', /* glsl */ `
          // Alpha test & A2C fade already handled right after albedo fetch above!
        `)
        .replace('#include <normal_fragment_begin>', /* glsl */ `
          #include <normal_fragment_begin>
          normal = normalize((viewMatrix * vec4(impWorldN, 0.0)).xyz);
        `)
        .replace('#include <lights_fragment_end>', /* glsl */ `
          #include <lights_fragment_end>
          #ifdef TERRAIN_IRRADIANCE
            vec3 impViewDirW = normalize(cameraPosition - vTlWorldPos);
            float impBack = pow(max(dot(-impViewDirW, uSunDir), 0.0), 3.4);
            reflectedLight.directDiffuse += mix(diffuseColor.rgb * 1.2, vec3(0.92, 0.95, 1.0), impSnowMask * 0.45)
              * uSunColor * tlSunVis * (0.09 * impBack);
          #endif
        `);
    };
    mat.customProgramCacheKey = () =>
      `forestImpostorC2|${allowSeamBlend ? '2tap' : '1tap'}|${spec.treeCoverage ? 'a2c' : 'cut'}`;
    patchMaterialWithTerrainLight(mat);
    this.material = mat;

    const mesh = new THREE.InstancedMesh(octGeo, mat, cap);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matArr, 16);
    mesh.count = treeCount;
    mesh.visible = treeCount > 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3; // Render after Terrain (0), Near (1), Mid (2) for maximum Early-Z rejection!
    mesh.userData.noAO = true;
    mesh.name = 'ForestFarImpostors';

    mesh.onBeforeRender = (renderer) => {
      if (!this.baked) this.bake(renderer);
    };
    this.mesh = mesh;
  }

  /**
   * Bake all active species x silhouettes into exact POT 8x8 hemi-octahedral cells ONCE at load.
   */
  public bake(renderer: THREE.WebGLRenderer): void {
    if (this.baked) return;
    this.baked = true;

    const maxTex = renderer.capabilities?.maxTextureSize ?? 4096;
    if (maxTex < this.layout.atlasSize) {
      // Gracefully resize on constrained WebGL contexts
      const safeSize = 2048;
      this.albedoRT.setSize(safeSize, safeSize);
      this.normalRT.setSize(safeSize, safeSize);
      this.uniforms.uAtlasSize.value = safeSize;
      this.uniforms.uTexel.value.set(1 / safeSize, 1 / safeSize);
    }

    const atlasSize = this.albedoRT.width;
    const { slotCols, slotRows, variantsPerSpecies, octGrid } = this.layout;
    const slotW = atlasSize / slotCols;
    const slotH = atlasSize / slotRows;
    const cellW = slotW / octGrid;
    const cellH = slotH / octGrid;
    const { speciesSets, albedoAtlas, detailAtlas, snowLoadBias } = this.spec;

    const tempOpts: THREE.RenderTargetOptions = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    };
    const pingOpts: THREE.RenderTargetOptions = {
      ...tempOpts,
      depthBuffer: false,
    };
    const tempAlbedo = new THREE.WebGLRenderTarget(atlasSize, atlasSize, tempOpts);
    const tempNormal = new THREE.WebGLRenderTarget(atlasSize, atlasSize, tempOpts);
    const pingRT = new THREE.WebGLRenderTarget(atlasSize, atlasSize, pingOpts);

    const bakeMat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      vertexColors: true,
      uniforms: {
        uAlbedoAtlas: { value: albedoAtlas },
        uDetailAtlas: { value: detailAtlas },
        uVariant: { value: 0 },
        uBaseHeight: { value: 13.5 },
        uSnowLoad: { value: THREE.MathUtils.clamp(snowLoadBias * 0.88, 0.2, 1.0) },
        uMode: { value: 0 },
      },
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: true,
      toneMapped: false,
    });

    const bakeScene = new THREE.Scene();
    const bakeMesh = new THREE.Mesh(speciesSets[0].near, bakeMat);
    bakeMesh.frustumCulled = false;
    bakeScene.add(bakeMesh);

    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    const dir = new THREE.Vector3();
    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();
    const prevAutoClear = renderer.autoClear;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevScissorTest = renderer.getScissorTest();
    const prevViewport = new THREE.Vector4();
    const prevScissor = new THREE.Vector4();
    renderer.getViewport(prevViewport);
    renderer.getScissor(prevScissor);

    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.setScissorTest(true);

    // Render Mode 0 (Albedo+Alpha) and Mode 1 (Object-Space Normal+SnowMask)
    for (const [mode, target] of [[0, tempAlbedo], [1, tempNormal]] as const) {
      bakeMat.uniforms.uMode.value = mode;
      renderer.setRenderTarget(target);
      renderer.setViewport(0, 0, atlasSize, atlasSize);
      renderer.setScissor(0, 0, atlasSize, atlasSize);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);

      for (let spI = 0; spI < speciesSets.length; spI++) {
        const set = speciesSets[spI];
        bakeMesh.geometry = set.near;

        for (let vI = 0; vI < variantsPerSpecies; vI++) {
          const slotId = spI * variantsPerSpecies + vI;
          const slotCol = slotId % slotCols;
          const slotRow = Math.floor(slotId / slotCols);
          bakeMat.uniforms.uVariant.value = vI;
          const b = set.bounds[vI];
          bakeMat.uniforms.uBaseHeight.value = Math.max(4.0, b.centerY * 2.0);
          const r = b.radius;
          ortho.left = -r;
          ortho.right = r;
          ortho.top = r;
          ortho.bottom = -r;
          ortho.near = 0.05;
          ortho.far = r * 4.5;
          ortho.updateProjectionMatrix();

          const slotX = slotCol * slotW;
          const slotY = slotRow * slotH;

          for (let iy = 0; iy < octGrid; iy++) {
            for (let ix = 0; ix < octGrid; ix++) {
              hemiOctDecode(ix / (octGrid - 1), iy / (octGrid - 1), dir);
              if (Math.abs(dir.y) > 0.99) ortho.up.set(0, 0, -1);
              else ortho.up.set(0, 1, 0);
              ortho.position.set(dir.x * r * 2.1, b.centerY + dir.y * r * 2.1, dir.z * r * 2.1);
              ortho.lookAt(0, b.centerY, 0);
              ortho.updateMatrixWorld();

              const vx = slotX + ix * cellW;
              const vy = slotY + iy * cellH;
              renderer.setViewport(vx, vy, cellW, cellH);
              renderer.setScissor(vx, vy, cellW, cellH);
              renderer.render(bakeScene, ortho);
            }
          }
        }
      }
    }

    // 2-Pass 5x5 Alpha-Bleed Dilation (4 px halo inside every POT cell -> clean mipmaps, zero cyan/black fringes!)
    const dilateMat = new THREE.ShaderMaterial({
      vertexShader: DILATE_VERT,
      fragmentShader: DILATE_FRAG,
      uniforms: {
        uSrc: { value: tempAlbedo.texture },
        uMask: { value: tempAlbedo.texture },
        uTexel: { value: new THREE.Vector2(1 / atlasSize, 1 / atlasSize) },
        uSlotUv: { value: new THREE.Vector2(slotW / atlasSize, slotH / atlasSize) },
        uCellUv: { value: new THREE.Vector2(cellW / atlasSize, cellH / atlasSize) },
        uOctGrid: { value: octGrid },
        uKeepAlpha: { value: 1 },
        uFinalPass: { value: 0 },
        uMaskThresh: { value: 0.75 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new FullScreenQuad(dilateMat);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, atlasSize, atlasSize);

    // Albedo Pass 1: tempAlbedo -> pingRT (1..2 px dilation; pingRT.a = 1.0 original, 0.45 ring-1, 0.0 outer)
    renderer.setRenderTarget(pingRT);
    dilateMat.uniforms.uSrc.value = tempAlbedo.texture;
    dilateMat.uniforms.uMask.value = tempAlbedo.texture;
    dilateMat.uniforms.uKeepAlpha.value = 1;
    dilateMat.uniforms.uFinalPass.value = 0;
    dilateMat.uniforms.uMaskThresh.value = 0.75;
    quad.render(renderer);

    // Albedo Pass 2: pingRT -> albedoRT (3..4 px dilation; preserves exact 1.0 alpha ONLY on original tree!)
    renderer.setRenderTarget(this.albedoRT);
    dilateMat.uniforms.uSrc.value = pingRT.texture;
    dilateMat.uniforms.uMask.value = pingRT.texture;
    dilateMat.uniforms.uKeepAlpha.value = 1;
    dilateMat.uniforms.uFinalPass.value = 1;
    dilateMat.uniforms.uMaskThresh.value = 0.20;
    quad.render(renderer);

    // Normal Pass 1: tempNormal -> tempAlbedo (reusing tempAlbedo as scratch; pingRT.a > 0.75 = original tree)
    renderer.setRenderTarget(tempAlbedo);
    dilateMat.uniforms.uSrc.value = tempNormal.texture;
    dilateMat.uniforms.uMask.value = pingRT.texture;
    dilateMat.uniforms.uKeepAlpha.value = 0;
    dilateMat.uniforms.uFinalPass.value = 0;
    dilateMat.uniforms.uMaskThresh.value = 0.75;
    quad.render(renderer);

    // Normal Pass 2: tempAlbedo -> normalRT (3..4 px dilation using pingRT's 1.0/0.45 mask!)
    renderer.setRenderTarget(this.normalRT);
    dilateMat.uniforms.uSrc.value = tempAlbedo.texture;
    dilateMat.uniforms.uMask.value = pingRT.texture;
    dilateMat.uniforms.uKeepAlpha.value = 0;
    dilateMat.uniforms.uFinalPass.value = 1;
    dilateMat.uniforms.uMaskThresh.value = 0.20;
    quad.render(renderer);

    // Restore WebGLRenderer state cleanly
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setScissorTest(prevScissorTest);
    renderer.setViewport(prevViewport);
    renderer.setScissor(prevScissor);

    quad.dispose();
    dilateMat.dispose();
    bakeMat.dispose();
    tempAlbedo.dispose();
    tempNormal.dispose();
    pingRT.dispose();
  }

  /** Sync frustum planes, LOD ranges, and sunlight uniforms (zero heap allocation). */
  public updateView(
    frustum: THREE.Frustum,
    midEndMin: number,
    midEndMax: number,
    veryFarStart: number,
    veryFarEnd: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color
  ): void {
    this.uniforms.uMidEndMin.value = midEndMin;
    this.uniforms.uMidEndMax.value = midEndMax;
    this.uniforms.uVeryFarStart.value = veryFarStart;
    this.uniforms.uVeryFarEnd.value = veryFarEnd;
    if (sunDir) this.uniforms.uSunDir.value.copy(sunDir);
    if (sunColor) this.uniforms.uSunColor.value.copy(sunColor);
    const dst = this.uniforms.uFrustum.value;
    for (let i = 0; i < 6; i++) {
      const p = frustum.planes[i];
      dst[i].set(p.normal.x, p.normal.y, p.normal.z, p.constant);
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.albedoRT.dispose();
    this.normalRT.dispose();
  }
}
