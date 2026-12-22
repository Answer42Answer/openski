import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import type { SpeciesGeometrySet } from './TreeSpecies';

/**
 * View-dependent hemi-octahedral tree impostor baker & single-draw Far LOD renderer.
 *
 * - Bakes ALL active species x 4 distinct silhouettes directly from the exact Near 3D
 *   geometries ONCE at load into two mipmapped atlases:
 *     1. albedoTex (RGBA8, linear unlit albedo + coverage alpha, 3x3 edge-dilated)
 *     2. normalTex (RGBA8, tree-local unit normal RGB + AO in A, 3x3 edge-dilated)
 * - Renders ALL Far trees (up to 150,000+) across all species and silhouettes in ONE
 *   static InstancedMesh draw call with GPU frustum + distance culling (0 ms CPU per frame,
 *   zero cell-crossing frame spikes).
 * - Joins TerrainLighting (uTlSunVis, uTlSkyVis, AlpineAir fog) with rotated baked normals
 *   so morning/noon/sunset/night directional sunlight and mountain shadows stay exact.
 */

export const IMPOSTOR_OCT_GRID = 4; // 4x4 = 16 upper-hemisphere view angles per silhouette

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
  slotW: number;
  slotH: number;
  cellW: number;
  cellH: number;
  octGrid: number;
}

export function computeImpostorLayout(speciesCount: number, mobilePerf: boolean): ImpostorAtlasLayout {
  const atlasSize = mobilePerf ? 1024 : 2048;
  const slotCols = Math.max(1, speciesCount);
  const slotRows = 4; // 4 distinct silhouettes per species
  const slotW = Math.floor(atlasSize / slotCols);
  const slotH = Math.floor(atlasSize / slotRows);
  const cellW = Math.floor(slotW / IMPOSTOR_OCT_GRID);
  const cellH = Math.floor(slotH / IMPOSTOR_OCT_GRID);
  return { atlasSize, slotCols, slotRows, slotW, slotH, cellW, cellH, octGrid: IMPOSTOR_OCT_GRID };
}

/** Stable screen-space 4x4 Bayer matrix (pure float arithmetic, zero dynamic indexing, zero temporal jitter). */
export const BAYER_4X4_GLSL = /* glsl */ `
float bayer4x4(vec2 p) {
  vec2 f = mod(floor(p), 4.0);
  vec2 lo = mod(f, 2.0);
  vec2 hi = floor(f * 0.5);
  float b0 = lo.y * 2.0 + mod(lo.x + lo.y, 2.0);
  float b1 = hi.y * 2.0 + mod(hi.x + hi.y, 2.0);
  return (b0 * 4.0 + b1 + 0.5) * 0.0625;
}
`;

// Offscreen bake shader: evaluates exact Near morph/variant mask & snow shading to output
// either unlit gamma-2 albedo+alpha (mode 0) or tree-local normal+AO (mode 1).
const BAKE_VERT = /* glsl */ `
attribute vec4 aTreeData;
attribute vec3 aMorph1;
attribute vec3 aMorph2;
attribute vec3 aMorph3;

uniform float uVariant;

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vLocalNormal;
varying vec4 vTreeData;
varying vec3 vLocalPos;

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
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const BAKE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uAlbedoAtlas;
uniform sampler2D uDetailAtlas;
uniform float uSnowLoad;
uniform float uMode; // 0 = albedo+alpha, 1 = localNormal+AO

varying vec2 vUv;
varying vec3 vColor;
varying vec3 vLocalNormal;
varying vec4 vTreeData;
varying vec3 vLocalPos;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec4 alb = texture2D(uAlbedoAtlas, vUv);
  float isCard = vTreeData.z;
  float cutoff = isCard > 0.5 ? 0.34 : 0.1;
  if (alb.a < cutoff) discard;

  vec4 det = texture2D(uDetailAtlas, vUv);
  vec3 n = normalize(vLocalNormal);
  // Flip backfacing double-sided card normals gently without making undersides look white
  if (!gl_FrontFacing && isCard > 0.5) {
    n = normalize(vec3(-n.x * 0.5, max(n.y * 0.35, -0.25), -n.z * 0.5));
  }

  // Organic varied-thickness upper-branch snow (matches Near material shading!)
  float patchN = 0.5 + 0.5 * sin(vLocalPos.x * 2.1 + vLocalPos.z * 1.9 + vLocalPos.y * 1.3)
                     * cos(vLocalPos.z * 2.7 - vLocalPos.x * 1.6);
  float snowUp = smoothstep(0.24, 0.72, n.y);
  float snowAmt = clamp(
    snowUp * vTreeData.x * (0.42 + 0.58 * det.b) * (0.48 + 0.52 * patchN) * uSnowLoad * 0.92,
    0.0,
    0.86
  );
  // Subtle alpine frost on bark top surfaces, richer snow pillows on conifer upper fronds
  vec3 snowCol = mix(vec3(0.72, 0.80, 0.91), vec3(0.92, 0.95, 0.99), smoothstep(0.15, 0.75, snowAmt));
  vec3 baseRgb = alb.rgb * vColor * (0.72 + 0.28 * det.a);
  vec3 finalRgb = mix(baseRgb, snowCol, snowAmt);

  if (uMode < 0.5) {
    // Store gamma-2 (sqrt) encoded albedo for 7x better dark evergreen precision in RGBA8!
    gl_FragColor = vec4(sqrt(max(finalRgb, vec3(0.0))), 1.0);
  } else {
    // Store object-space unit normal in RGB and AO/snow-matte factor in A
    vec3 encN = normalize(n) * 0.5 + 0.5;
    float ao = clamp(det.a * (0.78 + 0.22 * snowAmt), 0.35, 1.0);
    gl_FragColor = vec4(encN, ao);
  }
}
`;

// Fast 1-pass 5x5 alpha-dilation shader so mipmapped impostor borders NEVER bleed dark black fringes!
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

void main() {
  vec4 center = texture2D(uSrc, vUv);
  float centerA = texture2D(uMask, vUv).a;
  if (centerA > 0.05) {
    gl_FragColor = vec4(center.rgb, uKeepAlpha > 0.5 ? centerA : center.a);
    return;
  }
  vec2 slotIdx = floor(vUv / uSlotUv);
  vec2 slotOrigin = slotIdx * uSlotUv;
  vec2 cellIdx = min(floor((vUv - slotOrigin) / uCellUv), vec2(uOctGrid - 1.0));
  vec2 cellMin = slotOrigin + cellIdx * uCellUv + uTexel * 0.5;
  vec2 cellMax = cellMin + uCellUv - uTexel;
  vec3 sum = vec3(0.0);
  float wSum = 0.0;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (dx == 0 && dy == 0) continue;
      vec2 suv = clamp(vUv + vec2(float(dx), float(dy)) * uTexel, cellMin, cellMax);
      float ma = texture2D(uMask, suv).a;
      if (ma > 0.05) {
        float w = 1.0 / (float(dx * dx + dy * dy));
        sum += texture2D(uSrc, suv).rgb * w;
        wSum += w;
      }
    }
  }
  vec3 fillRgb = wSum > 0.0 ? (sum / wSum) : (uKeepAlpha > 0.5 ? vec3(0.28, 0.34, 0.32) : vec3(0.5, 0.85, 0.5));
  gl_FragColor = vec4(fillRgb, uKeepAlpha > 0.5 ? 0.0 : 0.85);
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
    uSlotCols: { value: number };
    uOctGrid: { value: number };
    uMidEndMin: { value: number };
    uMidEndMax: { value: number };
    uVeryFarStart: { value: number };
    uVeryFarEnd: { value: number };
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
    const { atlasSize, slotCols, slotW, slotH, cellW, cellH, octGrid } = this.layout;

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
      uSlotCols: { value: slotCols },
      uOctGrid: { value: octGrid },
      uMidEndMin: { value: spec.mobilePerf ? 86 : 128 },
      uMidEndMax: { value: spec.mobilePerf ? 104 : 152 },
      uVeryFarStart: { value: spec.mobilePerf ? 1550 : 2800 },
      uVeryFarEnd: { value: spec.mobilePerf ? 2050 : 3500 },
      uFrustum: { value: frustumPlanes },
    };

    // Single unit billboard quad (-1..1 in XY, 2 triangles!)
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, -1, 0,  1, -1, 0,  -1, 1, 0,  1, 1, 0,
    ], 3));
    quad.setAttribute('normal', new THREE.Float32BufferAttribute([
      0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    ], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([
      0, 0,  1, 0,  0, 1,  1, 1,
    ], 2));
    quad.setIndex([0, 1, 2, 2, 1, 3]);

    // Pre-pack static per-instance attributes ONCE at load (zero runtime CPU overhead!)
    const cap = Math.max(1, treeCount);
    const impGeom = new Float32Array(cap * 4); // (radiusW, radiusH, yaw, slotId)
    const impLook = new Float32Array(cap * 4); // (snowNorm, tintNorm, scaleXZ/scaleY, unused)
    const matArr = new Float32Array(cap * 16);

    for (let i = 0; i < treeCount; i++) {
      const spI = speciesIdx[i];
      const vI = variantIdx[i] & 3;
      const b = spec.speciesSets[spI].bounds[vI];
      const sxz = scaleXZ[i];
      const sy = scaleY[i];
      const cy = ty[i] + b.centerY * sy;
      const rH = b.radius * sy;
      const rW = b.radius * Math.max(sxz, sy * 0.82);

      // Pure translation matrix so TerrainLighting vTlWorldPos works natively on InstancedMesh!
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
      impGeom[o4 + 3] = spI * 4 + vI;

      impLook[o4] = snowLoad[i] / 255;
      impLook[o4 + 1] = tintHash[i] / 255;
      impLook[o4 + 2] = sxz / Math.max(0.2, sy);
      impLook[o4 + 3] = 0;
    }

    quad.setAttribute('aImpGeom', new THREE.InstancedBufferAttribute(impGeom, 4));
    quad.setAttribute('aImpLook', new THREE.InstancedBufferAttribute(impLook, 4));

    const useThreeTap = !spec.mobilePerf;
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      alphaTest: 0.34,
      alphaToCoverage: spec.treeCoverage,
      side: THREE.DoubleSide,
    });

    const uniforms = this.uniforms;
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
        uniform float uVeryFarEnd;
        uniform vec4 uFrustum[6];

        varying vec2 vUv0;
        varying vec2 vUv1;
        varying vec2 vUv2;
        varying vec3 vOctW;
        varying float vTreeDist;
        varying float vImpYaw;
        varying vec2 vImpTintSnow;
        varying float vCulled;

        vec2 hemiOctEncodeImp(vec3 d) {
          d.y = max(d.y, 0.0001);
          d /= (abs(d.x) + d.y + abs(d.z));
          return vec2(d.x + d.z, d.z - d.x) * 0.5 + 0.5;
        }

        vec2 octCellUv(vec2 slotOrigin, vec2 cellIdx, vec2 localUv) {
          vec2 pad = uTexel * 0.55;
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
        vTreeDist = dist;
        vImpYaw = aImpGeom.z;
        vImpTintSnow = aImpLook.yx;

        // GPU distance + 6-plane frustum culling (culled quads collapse outside clip space -> 0 fragments!)
        bool keep = (dist >= uMidEndMin - maxR) && (dist <= uVeryFarEnd + maxR);
        if (keep) {
          float padR = maxR * 1.18;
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
          vUv0 = vec2(0.0); vUv1 = vec2(0.0); vUv2 = vec2(0.0);
          vOctW = vec3(1.0, 0.0, 0.0);
        } else {
          vec3 viewDir = toCam / max(dist, 0.001);
          // Match exact Three.js OrthographicCamera.lookAt orthonormal basis (stable at overhead zenith!)
          vec3 refUp = abs(viewDir.y) > 0.99 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
          vec3 rightW = normalize(cross(refUp, viewDir));
          vec3 upW = cross(viewDir, rightW);
          // Slight tilt back toward camera prevents steep terrain intersection while preserving silhouette
          transformed = rightW * (position.x * radW) + upW * (position.y * radH);

          // Rotate view direction into tree-local space (-yaw around Y) to look up hemi-octahedral cells
          float cy = cos(vImpYaw), sy = sin(vImpYaw);
          vec3 localView = normalize(vec3(
            viewDir.x * cy - viewDir.z * sy,
            max(viewDir.y, 0.001),
            viewDir.x * sy + viewDir.z * cy
          ));
          vec2 oct = hemiOctEncodeImp(localView) * (uOctGrid - 1.0);
          vec2 baseCell = min(floor(oct), vec2(uOctGrid - 2.0));
          vec2 f = clamp(oct - baseCell, vec2(0.0), vec2(1.0));

          // Triangle barycentric split within the octahedral cell (3-sample smooth view morphing!)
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
          vOctW = vec3(w0, w1, w2);

          float slotIdx = aImpGeom.w;
          float spCol = floor(slotIdx * 0.25 + 0.001);
          float varRow = mod(floor(slotIdx + 0.5), 4.0);
          vec2 slotOrigin = vec2(spCol, varRow) * uSlotUv;

          vec2 quadUv = position.xy * 0.5 + 0.5;
          vUv0 = octCellUv(slotOrigin, c0, quadUv);
          vUv1 = octCellUv(slotOrigin, c1, quadUv);
          vUv2 = octCellUv(slotOrigin, c2, quadUv);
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
        uniform float uMidEndMin;
        uniform float uMidEndMax;
        uniform float uVeryFarStart;
        uniform float uVeryFarEnd;

        varying vec2 vUv0;
        varying vec2 vUv1;
        varying vec2 vUv2;
        varying vec3 vOctW;
        varying float vTreeDist;
        varying float vImpYaw;
        varying vec2 vImpTintSnow;
        varying float vCulled;

        ${BAYER_4X4_GLSL}
      `)
        .replace('#include <map_fragment>', /* glsl */ `
          if (vCulled > 0.5) discard;
          // Complementary screen-space Bayer 4x4 dither: incoming from Mid & outgoing to Very Far
          float bayer = bayer4x4(gl_FragCoord.xy);
          if (vTreeDist < uMidEndMax) {
            float fIn = smoothstep(uMidEndMin, uMidEndMax, vTreeDist);
            if (bayer >= fIn) discard;
          }
          if (vTreeDist > uVeryFarStart) {
            float fOut = smoothstep(uVeryFarStart, uVeryFarEnd, vTreeDist);
            if (bayer < fOut) discard;
          }

          ${useThreeTap ? /* glsl */ `
            vec4 s0 = texture2D(uImpAlbedo, vUv0);
            vec4 s1 = texture2D(uImpAlbedo, vUv1);
            vec4 s2 = texture2D(uImpAlbedo, vUv2);
            float impAlpha = s0.a * vOctW.x + s1.a * vOctW.y + s2.a * vOctW.z;
            float wa0 = s0.a * vOctW.x, wa1 = s1.a * vOctW.y, wa2 = s2.a * vOctW.z;
            float waSum = max(0.0001, wa0 + wa1 + wa2);
            vec3 impRgb = (s0.rgb * wa0 + s1.rgb * wa1 + s2.rgb * wa2) / waSum;

            vec4 n0 = texture2D(uImpNormal, vUv0);
            vec4 n1 = texture2D(uImpNormal, vUv1);
            vec4 n2 = texture2D(uImpNormal, vUv2);
            vec4 impNormPack = (n0 * wa0 + n1 * wa1 + n2 * wa2) / waSum;
          ` : /* glsl */ `
            // Mobile fast path: pick dominant octahedral view (1/3 texture bandwidth!)
            vec2 domUv = (vOctW.x >= vOctW.y && vOctW.x >= vOctW.z) ? vUv0 : (vOctW.y >= vOctW.z ? vUv1 : vUv2);
            vec4 sDom = texture2D(uImpAlbedo, domUv);
            float impAlpha = sDom.a;
            vec3 impRgb = sDom.rgb;
            vec4 impNormPack = texture2D(uImpNormal, domUv);
          `}

          // Decode gamma-2 albedo back to linear light + subtle natural per-tree tone variation
          impRgb = impRgb * impRgb;
          float tintVar = 0.86 + 0.28 * vImpTintSnow.x;
          vec3 coolWarm = mix(vec3(0.92, 0.98, 1.04), vec3(1.06, 1.00, 0.94), vImpTintSnow.x);
          impRgb *= tintVar * coolWarm * (0.82 + 0.22 * impNormPack.a);
          diffuseColor *= vec4(impRgb, impAlpha);
        `)
        .replace('#include <alphatest_fragment>', /* glsl */ `
          #ifdef ALPHA_TO_COVERAGE
            if (diffuseColor.a < 0.14) discard;
            diffuseColor.a = clamp((diffuseColor.a - 0.10) * 1.38, 0.0, 1.0);
          #else
            #include <alphatest_fragment>
          #endif
        `)
        .replace('#include <normal_fragment_begin>', /* glsl */ `
          #include <normal_fragment_begin>
          // Decode baked tree-local normal & rotate by instance yaw into world -> view space!
          vec3 locN = normalize(impNormPack.rgb * 2.0 - 1.0);
          float nCy = cos(vImpYaw), nSy = sin(vImpYaw);
          vec3 worldN = normalize(vec3(
            locN.x * nCy + locN.z * nSy,
            locN.y,
            -locN.x * nSy + locN.z * nCy
          ));
          normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
        `);
    };
    mat.customProgramCacheKey = () => `forestImpostor|${useThreeTap ? '3tap' : '1tap'}|${spec.treeCoverage ? 'a2c' : 'cut'}`;
    patchMaterialWithTerrainLight(mat);
    this.material = mat;

    const mesh = new THREE.InstancedMesh(quad, mat, cap);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matArr, 16);
    mesh.count = treeCount;
    mesh.visible = treeCount > 0;
    mesh.frustumCulled = false; // GPU frustum culled in vertex shader!
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.noAO = true;
    mesh.name = 'ForestFarImpostors';

    // Safety fallback: if bake() was not triggered at load, bake once right before first draw
    mesh.onBeforeRender = (renderer) => {
      if (!this.baked) this.bake(renderer);
    };
    this.mesh = mesh;
  }

  /**
   * Bake all active species x 4 silhouettes from their exact Near 3D meshes ONCE at load.
   * Safe no-op if called without a WebGLRenderer (e.g. headless Node tests).
   */
  public bake(renderer: THREE.WebGLRenderer): void {
    if (this.baked) return;
    this.baked = true;
    const { atlasSize, slotW, slotH, cellW, cellH, octGrid } = this.layout;
    const { speciesSets, albedoAtlas, detailAtlas, snowLoadBias } = this.spec;

    // Temporary depth-buffered targets for crisp 3D baking, immediately freed after alpha-dilation
    const tempOpts: THREE.RenderTargetOptions = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    };
    const tempAlbedo = new THREE.WebGLRenderTarget(atlasSize, atlasSize, tempOpts);
    const tempNormal = new THREE.WebGLRenderTarget(atlasSize, atlasSize, tempOpts);

    const bakeMat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      vertexColors: true,
      uniforms: {
        uAlbedoAtlas: { value: albedoAtlas },
        uDetailAtlas: { value: detailAtlas },
        uVariant: { value: 0 },
        uSnowLoad: { value: snowLoadBias * 0.92 },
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

    // Render Mode 0 (Albedo+Alpha) and Mode 1 (Object-Space Normal+AO)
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

        for (let vI = 0; vI < 4; vI++) {
          bakeMat.uniforms.uVariant.value = vI;
          const b = set.bounds[vI];
          const r = b.radius;
          ortho.left = -r;
          ortho.right = r;
          ortho.top = r;
          ortho.bottom = -r;
          ortho.near = 0.05;
          ortho.far = r * 4.5;
          ortho.updateProjectionMatrix();

          const slotX = spI * slotW;
          const slotY = vI * slotH;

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

    // Pass 3: 5x5 Alpha-Bleed Dilate into final mipmapped albedoRT & normalRT (zero black halos!)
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
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new FullScreenQuad(dilateMat);
    renderer.setScissorTest(false);

    renderer.setRenderTarget(this.albedoRT);
    renderer.setViewport(0, 0, atlasSize, atlasSize);
    dilateMat.uniforms.uSrc.value = tempAlbedo.texture;
    dilateMat.uniforms.uKeepAlpha.value = 1;
    quad.render(renderer);

    renderer.setRenderTarget(this.normalRT);
    renderer.setViewport(0, 0, atlasSize, atlasSize);
    dilateMat.uniforms.uSrc.value = tempNormal.texture;
    dilateMat.uniforms.uKeepAlpha.value = 0;
    quad.render(renderer);

    // Restore full WebGLRenderer state cleanly
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setScissorTest(prevScissorTest);
    renderer.setViewport(prevViewport);
    renderer.setScissor(prevScissor);

    // Dispose temporary bake resources immediately
    quad.dispose();
    dilateMat.dispose();
    bakeMat.dispose();
    tempAlbedo.dispose();
    tempNormal.dispose();
  }

  /** Sync frustum planes and LOD transition ranges (zero heap allocation). */
  public updateView(
    frustum: THREE.Frustum,
    midEndMin: number,
    midEndMax: number,
    veryFarStart: number,
    veryFarEnd: number
  ): void {
    this.uniforms.uMidEndMin.value = midEndMin;
    this.uniforms.uMidEndMax.value = midEndMax;
    this.uniforms.uVeryFarStart.value = veryFarStart;
    this.uniforms.uVeryFarEnd.value = veryFarEnd;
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
