import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import {
  FOREST_LOD_FADE_GLSL,
  FOREST_SNOW_GLSL,
  FOREST_RIM_GLSL,
  FOREST_TINT_GLSL,
  forestTreeHash01,
} from './ForestShading';
import { SPECIES_META, type SpeciesGeometrySet } from './TreeSpecies';

// The far batch uses the same four crown shapes as the 3D trees. Each
// instance is a cropped quad, oriented toward the camera and relit in world space.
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
  // Five-species forests previously remapped the fourth silhouette to
  // the first at the switch. Use 96x128 cells there (48x64 on mobile).
  // Integer, mip-aligned cells fit all twenty shapes in the existing RTs.
  const slotCols = Math.max(4, speciesCount);
  const slotRows = 4;
  const variantsPerSpecies = 4;
  const slotW = Math.floor(16 / slotCols) * (atlasSize / 16);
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
  if ((isCard > 1.5 ? twigCoverage(alb.a) : alb.a) < cutoff) discard;

  vec4 det = texture2D(uDetailAtlas, vUv);
  vec3 n = normalize(vLocalNormal);
  vec3 baseRgb = alb.rgb * vColor * (0.76 + 0.24 * det.a);

  // Drooping undersides stay rich shadowed deep winter evergreen (never frosted/white underside!)
  if (!gl_FrontFacing && isCard > 0.5) {
    n = normalize(vec3(-n.x * .45, min(n.y * .22, -.22), -n.z * .45));
  }
  baseRgb = forestNeedles(baseRgb, isCard, vTreeData.x, n.y);

  // Average wind exposure across orientations for the baked stand.
  vec4 snowRes = isCard > 1.5 ? winterTwigs(baseRgb,n,det.b,vHeightFrac) : applyForestSnowClumps(
    baseRgb,
    n,
    vLocalPos,
    vTreeData.x,
    vHeightFrac,
    det.b,
    uSnowLoad,
    0.52
  );
  vec3 finalRgb = snowRes.rgb * mix(1., clamp(vColor.g * 1.10, .38, 1.), snowRes.a);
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

// Multi-pass 5x5 dilation, clamped to each view cell.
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
    tintHash: Uint8Array,
    leanX: Float32Array,
    leanZ: Float32Array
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
      uMidEndMin: { value: spec.mobilePerf ? 55 : 68 },
      uMidEndMax: { value: spec.mobilePerf ? 67 : 84 },
      uVeryFarStart: { value: spec.mobilePerf ? 1550 : 2800 },
      uVeryFarEnd: { value: spec.mobilePerf ? 2050 : 3500 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xffdfa8) },
      uFrustum: { value: frustumPlanes },
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);

    // Pre-pack static per-instance attributes ONCE at load (zero runtime CPU overhead!)
    const cap = Math.max(1, treeCount);
    const impGeom = new Float32Array(cap * 4); // (radiusW, radiusH, yaw, slotId + half crop)
    const impLook = new Float32Array(cap * 4); // (tintNorm, snowNorm, root offset, treeHash01)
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
      // Small-angle YXZ trunk lean in the otherwise identity basis.
      // Shear the quad at its foot so the tree keeps its pose at handoff.
      const c = Math.cos(yaw[i]), s = Math.sin(yaw[i]);
      matArr[o16 + 4] = s * leanX[i] - c * leanZ[i];
      matArr[o16 + 5] = 1;
      matArr[o16 + 6] = c * leanX[i] + s * leanZ[i];
      matArr[o16 + 10] = 1;
      matArr[o16 + 12] = tx[i];
      matArr[o16 + 13] = cy;
      matArr[o16 + 14] = tz[i];
      matArr[o16 + 15] = 1;

      const o4 = i * 4;
      impGeom[o4] = rW;
      impGeom[o4 + 1] = rH;
      impGeom[o4 + 2] = yaw[i];
      impGeom[o4 + 3] = spI * variantsPerSpecies + vI + .5 * b.widthRatio;

      impLook[o4] = tintHash[i] / 255;
      // Sign preserves leaf habit even for a lightly loaded evergreen.
      const evergreen = SPECIES_META[spec.speciesSets[spI].species].evergreen;
      impLook[o4 + 1] = snowLoad[i] / (evergreen ? 255 : -255);
      impLook[o4 + 2] = b.centerY * sy;
      impLook[o4 + 3] = forestTreeHash01(i);
    }

    quadGeo.setAttribute('aImpGeom', new THREE.InstancedBufferAttribute(impGeom, 4));
    quadGeo.setAttribute('aImpLook', new THREE.InstancedBufferAttribute(impLook, 4));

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
        varying vec4 vImpLook;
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
        // Match the 3D fade at the trunk base, including on steep slopes.
        float effDist = length(toCam + vec3(0., aImpLook.z, 0.)) + jitter;
        vTreeDist = effDist;
        vImpYaw = aImpGeom.z;
        vImpLook = vec4(aImpLook.x,abs(aImpLook.y),position.y*.5+.5,step(0.,aImpLook.y));

        // GPU distance + 6-plane frustum culling (culled billboards collapse outside clip space -> 0 fragments!)
        bool keep = effDist >= uMidEndMin && effDist <= uVeryFarEnd + maxR;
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
          float crop = 2. * fract(aImpGeom.w);
          transformed = rightW * (position.x * radW * crop) + upW * (position.y * effRadH);

          transformed.xz += instanceMatrix[1].xz * aImpLook.z;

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

          float slotIdx = floor(aImpGeom.w);
          float slotCol = mod(slotIdx, uSlotCols);
          float slotRow = floor(slotIdx / uSlotCols + 0.0001);
          vec2 slotOrigin = vec2(slotCol, slotRow) * uSlotUv;

          vec2 quadUv = position.xy * vec2(.5 * crop, .5) + .5;
          vUvDom = octCellUv(slotOrigin, domC, quadUv);
          vUvAlt = octCellUv(slotOrigin, altC, quadUv);
          ${allowSeamBlend
            ? `float seamRatio = altW / max(0.001, domW + altW);
               vBlendAlt = smoothstep(0.26, 0.50, seamRatio) * 0.5;`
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
        varying vec4 vImpLook;
        varying float vCulled;

        ${FOREST_LOD_FADE_GLSL}
        ${FOREST_TINT_GLSL}
        ${FOREST_RIM_GLSL}
      `)
        .replace('#include <map_fragment>', /* glsl */ `
          if (vCulled > 0.5) discard;

          // Sample dominant albedo FIRST and discard empty billboard space BEFORE uImpNormal & lighting!
          // Both views use the same derivatives. Evaluate them before
          // divergent alpha tests so fine silhouettes stay mip-stable.
          float stand = smoothstep(78., 219., vTreeDist);
          vec2 dx = dFdx(vUvDom) * (1. + .65 * stand);
          vec2 dy = dFdy(vUvDom) * (1. + .65 * stand);
          vec4 sDom = textureGrad(uImpAlbedo, vUvDom, dx, dy);
          float impAlpha = sDom.a;
          vec3 impRgb = sDom.rgb;
          float altMix = 0.0;

          ${allowSeamBlend ? /* glsl */ `
            if (vBlendAlt > 0.01) {
              vec4 sAlt = textureGrad(uImpAlbedo, vUvAlt, dx, dy);
              float w0 = sDom.a * (1.0 - vBlendAlt);
              float w1 = sAlt.a * vBlendAlt;
              impAlpha = w0 + w1;
              if (impAlpha > 0.001) {
                impRgb = (sDom.rgb * w0 + sAlt.rgb * w1) / impAlpha;
                altMix = w1 / impAlpha;
              }
            }
          ` : ''}

          // Retain crown coverage at high mips without magnifying every
          // subpixel twig into a hard, opaque speck.
          float footprint2 = max(dot(dx,dx), dot(dy,dy)) * uAtlasSize * uAtlasSize;
          float mip = clamp(.5 * log2(max(1., footprint2)), 0., 3.5);
          impAlpha = min(1., impAlpha * (1. + .16 * mip));
          impAlpha *= 1. - .26*(1.-vImpLook.w)*stand;
          float lodFade = forestFadeIn(vTreeDist, uMidEndMin, uMidEndMax);
          #ifdef ALPHA_TO_COVERAGE
            float finalA = impAlpha * lodFade * forestFadeOut(vTreeDist, uVeryFarStart, uVeryFarEnd);
            if (finalA < .075) discard;
          #else
            if (impAlpha * lodFade < .31) discard;
            float finalA = 1.;
          #endif

          // The nearest stands retain branch normals. At distance, smoothly
          // approach a sky-facing canopy and retire both normal samples.
          float crown = smoothstep(.28, .89, vImpLook.z);
          vec3 impWorldN = vec3(0., 1., 0.);
          float impSnowMask = vImpLook.y * crown;
          if (vTreeDist < 300.) {
            vec4 impNormPack = textureGrad(uImpNormal, vUvDom, dx, dy);
            ${allowSeamBlend ? /* glsl */ `
              if (altMix > .02) {
                impNormPack = mix(impNormPack, textureGrad(uImpNormal, vUvAlt, dx, dy), altMix);
              }
            ` : ''}
            vec3 locN = impNormPack.rgb * 2. - 1.;
            float nCy = cos(vImpYaw), nSy = sin(vImpYaw);
            vec3 branch = vec3(locN.x*nCy + locN.z*nSy, locN.y, locN.z*nCy - locN.x*nSy);
            float farMix = smoothstep(180., 300., vTreeDist);
            vec3 canopy = vec3(0., .33 + .49*crown, 0.);
            vec3 average = mix(branch, canopy, mix(.52*stand, 1., farMix));
            impWorldN = normalize(average + vec3(0., .018, 0.));
            impSnowMask = mix(impNormPack.a, impSnowMask, farMix);
          }
          impRgb *= impRgb;
          impRgb *= 1. + (vImpLook.y - .68) * .44 * impSnowMask;
          // Preserve warm bare stems and cool evergreen interiors. Only
          // snow-bearing upper crowns converge toward the snow colour.
          vec3 body = mix(vec3(.148,.135,.121),vec3(.023,.046,.049),vImpLook.w);
          float load = vImpLook.y*(.52+.59*vImpLook.x);
          vec3 mantle = vec3(.31,.37,.43)*(crown*load);
          impRgb = mix(impRgb,body+mantle,.63*stand);
          diffuseColor *= vec4(impRgb * forestTreeTint(vImpLook.x), finalA);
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
            reflectedLight.directDiffuse += forestRim(impViewDirW, impWorldN, diffuseColor.rgb, impSnowMask)
              * tlSunVis;
          #endif
        `);
    };
    mat.customProgramCacheKey = () =>
      `forestImpostorD7|${allowSeamBlend ? '2tap' : '1tap'}|${spec.treeCoverage ? 'a2c' : 'cut'}`;
    patchMaterialWithTerrainLight(mat);
    this.material = mat;

    const mesh = new THREE.InstancedMesh(quadGeo, mat, cap);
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
   * Bake all active species x silhouettes into 8x8 hemi-octahedral cells ONCE at load.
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
    const slotW = this.layout.slotW * (atlasSize / this.layout.atlasSize);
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
    // r172 scales setViewport/setScissor by the drawing pixel ratio,
    // including during offscreen passes. Atlas coordinates are physical pixels.
    const px = 1 / renderer.getPixelRatio();

    // Render Mode 0 (Albedo+Alpha) and Mode 1 (Object-Space Normal+SnowMask)
    for (const [mode, target] of [[0, tempAlbedo], [1, tempNormal]] as const) {
      bakeMat.uniforms.uMode.value = mode;
      renderer.setRenderTarget(target);
      renderer.setScissorTest(false);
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
              renderer.setViewport(vx * px, vy * px, cellW * px, cellH * px);
              renderer.render(bakeScene, ortho);
            }
          }
        }
      }
    }

    // Two dilation passes fill a four-pixel margin inside each cell.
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
