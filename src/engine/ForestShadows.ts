import * as THREE from 'three';
import { terrainLightUniforms } from './TerrainLighting';
import { SPECIES_META } from './TreeSpecies';
import type { EdgeShadowTree, ForestPlacementResult } from './ForestPlacement';

/**
 * Long soft winter canopy shadows beyond the directional shadow map + Very-Far
 * canopy density coordination via the existing terrain `uDistrict` texture
 * (no terrain shader edits required).
 *
 * Two complementary mechanisms:
 * 1. Projected Canopy Shadows (`ForestCanopyShadows`):
 *    1 single dynamic terrain-conforming draw call projecting soft, tapered, scalloped
 *    canopy shadows from run-edge forest walls along -sunDir. Smoothly fades IN right
 *    where the real-time directional shadow map tapers out (`smoothstep(0.76, 0.98)`),
 *    modulated by `uTlSunVis` (zero double-shadowing inside mountain shade!).
 * 2. Baked Very-Far Canopy Tint & Macro Canopy Height (`rasterizeForestToDistrict`):
 *    Writes placed forest canopy density into `terrain.district` R channel (coordinated
 *    very-far canopy density tint in TerrainField without editing terrain shaders) and
 *    interior canopy height into G channel (baked into `uTlSunVis.g` by TerrainLightBaker).
 */

const MAX_ACTIVE_SHADOWS = 320;
const SEGMENTS_PER_SHADOW = 6; // 6 terrain-conforming crossbars -> smooth hillside hugging
const VERTS_PER_SHADOW = SEGMENTS_PER_SHADOW * 2;
const INDICES_PER_SHADOW = (SEGMENTS_PER_SHADOW - 1) * 6;

export class ForestCanopyShadows {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly uvAttr: THREE.BufferAttribute;
  private readonly lastEye = new THREE.Vector3(1e8, 0, 0);
  private readonly lastSun = new THREE.Vector3();
  private readonly treeCellSize = 64;
  private readonly treeCells = new Map<number, EdgeShadowTree[]>();
  private readonly maxActive: number;
  private shadowMapActive = true;

  constructor(
    private readonly getBaseHeight: (x: number, z: number) => number,
    edgeTrees: readonly EdgeShadowTree[],
    mobilePerf = false
  ) {
    this.maxActive = mobilePerf ? 140 : MAX_ACTIVE_SHADOWS;
    for (const t of edgeTrees) {
      const k = this.cellKey(Math.floor(t.x / this.treeCellSize), Math.floor(t.z / this.treeCellSize));
      let arr = this.treeCells.get(k);
      if (!arr) { arr = []; this.treeCells.set(k, arr); }
      arr.push(t);
    }

    const pos = new Float32Array(this.maxActive * VERTS_PER_SHADOW * 3);
    const uv = new Float32Array(this.maxActive * VERTS_PER_SHADOW * 4); // (side -1..1, along 0..1, opacity, softness)
    const indices: number[] = [];
    for (let i = 0; i < this.maxActive; i++) {
      const base = i * VERTS_PER_SHADOW;
      for (let j = 0; j < SEGMENTS_PER_SHADOW - 1; j++) {
        const k = base + j * 2;
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }

    this.posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(uv, 4).setUsage(THREE.DynamicDrawUsage);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('aShadow', this.uvAttr);
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      uniforms: {
        uLightMatrix: { value: new THREE.Matrix4() },
        uBounds: terrainLightUniforms.uTlBounds,
        uSunVis: terrainLightUniforms.uTlSunVis,
        uFade: { value: 1.0 },
        uShadowMapActive: { value: 1.0 },
        uMaxDist: { value: mobilePerf ? 360.0 : 580.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aShadow;
        uniform mat4 uLightMatrix;
        uniform vec4 uBounds;
        varying vec4 vShadow;
        varying vec2 vLightClip;
        varying vec2 vLandUv;
        varying float vCamDist;

        void main() {
          vShadow = aShadow;
          vec4 lightP = uLightMatrix * vec4(position, 1.0);
          vLightClip = (lightP.xy / max(lightP.w, 0.0001)) * 2.0 - 1.0;
          vLandUv = clamp((position.xz - uBounds.xy) / uBounds.zw, 0.001, 0.999);
          vCamDist = distance(position, cameraPosition);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uSunVis;
        uniform float uFade;
        uniform float uShadowMapActive;
        uniform float uMaxDist;

        varying vec4 vShadow;
        varying vec2 vLightClip;
        varying vec2 vLandUv;
        varying float vCamDist;

        void main() {
          // Smooth handoff right where the real-time shadow map's penumbra tapers out!
          vec2 border = abs(vLightClip);
          float outsideShadowMap = mix(1.0, smoothstep(0.76, 0.98, max(border.x, border.y)), uShadowMapActive);
          if (outsideShadowMap < 0.01) discard;

          // Tapered organic conifer/deciduous crown shadow silhouette along projection ray
          float along = vShadow.y;
          float widthTaper = mix(0.82, 0.22, smoothstep(0.15, 0.98, along));
          float edgeSoft = mix(0.28, 0.72, along);
          float across = 1.0 - smoothstep(widthTaper * (1.0 - edgeSoft), widthTaper + 0.12, abs(vShadow.x));
          float lengthwise = smoothstep(0.0, 0.08, along) * (1.0 - smoothstep(0.58, 1.0, along));
          float distFade = 1.0 - smoothstep(uMaxDist * 0.62, uMaxDist, vCamDist);
          // Never double-darken snow that is already inside a mountain ridge shadow!
          float terrainSun = texture2D(uSunVis, vLandUv).r;

          float alpha = across * lengthwise * vShadow.z * outsideShadowMap * distFade * terrainSun * uFade * 0.44;
          if (alpha < 0.008) discard;
          // Cool alpine blue-slate winter snow shadow tone
          gl_FragColor = vec4(0.085, 0.138, 0.235, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    mat.forceSinglePass = true;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.userData.noAO = true;
    mesh.visible = false;
    mesh.name = 'ForestCanopyShadows';
    this.mesh = mesh;
  }

  private cellKey(cx: number, cz: number): number {
    return (cx + 16384) * 32768 + (cz + 16384);
  }

  public setShadowMapActive(active: boolean): void {
    this.shadowMapActive = active;
    this.mesh.material.uniforms.uShadowMapActive.value = active ? 1.0 : 0.0;
  }

  /**
   * Update projected canopy shadows beyond the live shadow cascade.
   * Rebuilds terrain-conforming ribbons ONLY when camera moves > 28 m or sun shifts (zero per-frame alloc!).
   */
  public focus(
    eye: THREE.Vector3,
    sunDir: THREE.Vector3,
    lightMatrix: THREE.Matrix4 | undefined,
    nightFactor: number
  ): void {
    const { mesh } = this;
    if (this.treeCells.size === 0 || nightFactor > 0.85 || sunDir.y < 0.045) {
      mesh.visible = false;
      return;
    }
    if (lightMatrix) {
      mesh.material.uniforms.uLightMatrix.value.copy(lightMatrix);
    }
    mesh.material.uniforms.uShadowMapActive.value = this.shadowMapActive && lightMatrix ? 1.0 : 0.0;
    mesh.material.uniforms.uFade.value = THREE.MathUtils.clamp(1 - nightFactor * 1.15, 0, 1);
    mesh.visible = true;

    if (
      this.lastEye.distanceToSquared(eye) < 28 * 28 &&
      this.lastSun.distanceToSquared(sunDir) < 1e-6
    ) {
      return;
    }
    this.lastEye.copy(eye);
    this.lastSun.copy(sunDir);

    const horiz = Math.max(0.02, Math.hypot(sunDir.x, sunDir.z));
    // Project AWAY from sun along ground plane
    const ux = -sunDir.x / horiz;
    const uz = -sunDir.z / horiz;
    const tanElev = Math.max(0.10, sunDir.y / horiz);
    const rx = -uz;
    const rz = ux;

    const maxRange = mesh.material.uniforms.uMaxDist.value as number;
    const maxR2 = maxRange * maxRange;
    const cellSpan = Math.ceil(maxRange / this.treeCellSize);
    const ecx = Math.floor(eye.x / this.treeCellSize);
    const ecz = Math.floor(eye.z / this.treeCellSize);

    const posArr = this.posAttr.array as Float32Array;
    const uvArr = this.uvAttr.array as Float32Array;
    let n = 0;

    // Spiral outward from camera cell so nearest beyond-cascade runs always fill the budget first
    for (let ring = 0; ring <= cellSpan && n < this.maxActive; ring++) {
      for (let dz = -ring; dz <= ring && n < this.maxActive; dz++) {
        for (let dx = -ring; dx <= ring && n < this.maxActive; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const list = this.treeCells.get(this.cellKey(ecx + dx, ecz + dz));
          if (!list) continue;
          for (let i = 0; i < list.length && n < this.maxActive; i++) {
            const t = list[i];
            const ex = t.x - eye.x, ez = t.z - eye.z;
            const d2 = ex * ex + ez * ez;
            if (d2 > maxR2) continue;

            // Project canopy top ray to terrain (clamped to 72 m for very low sunset grazing angles)
            const nominalLen = Math.min(72, t.height / tanElev);
            const tipX = t.x + ux * nominalLen;
            const tipZ = t.z + uz * nominalLen;
            const slopeDrop = this.getBaseHeight(tipX, tipZ) - t.y;
            const projLen = THREE.MathUtils.clamp((t.height - slopeDrop * 0.55) / tanElev, 6, 76);

            const halfW = t.crownRadius * 1.15;
            const vBase = n * VERTS_PER_SHADOW;

            for (let s = 0; s < SEGMENTS_PER_SHADOW; s++) {
              const along = s / (SEGMENTS_PER_SHADOW - 1);
              const dist = along * projLen;
              const cx = t.x + ux * dist;
              const cz = t.z + uz * dist;
              // Penumbra widens slightly with distance from trunk
              const w = halfW * (0.92 + 0.32 * along);

              for (let side = 0; side < 2; side++) {
                const sgn = side === 0 ? -1 : 1;
                const px = cx + rx * w * sgn;
                const pz = cz + rz * w * sgn;
                const py = this.getBaseHeight(px, pz) + 0.045;
                const vi = vBase + s * 2 + side;
                posArr[vi * 3] = px;
                posArr[vi * 3 + 1] = py;
                posArr[vi * 3 + 2] = pz;
                uvArr[vi * 4] = sgn;
                uvArr[vi * 4 + 1] = along;
                uvArr[vi * 4 + 2] = t.opacity;
                uvArr[vi * 4 + 3] = 1.0;
              }
            }
            n++;
          }
        }
      }
    }

    mesh.geometry.setDrawRange(0, n * INDICES_PER_SHADOW);
    if (n > 0) {
      this.posAttr.clearUpdateRanges();
      this.posAttr.addUpdateRange(0, n * VERTS_PER_SHADOW * 3);
      this.posAttr.needsUpdate = true;
      this.uvAttr.clearUpdateRanges();
      this.uvAttr.addUpdateRange(0, n * VERTS_PER_SHADOW * 4);
      this.uvAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/**
 * Rasterize placed forest canopy into the existing terrain `uDistrict` RG8 DataTexture:
 * - R channel: Very-Far canopy density tint (coordinated via existing TerrainField `uDistrict.r`,
 *   automatically masked off groomed pistes and strengthened beyond 160–1310 m — zero terrain shader edits!)
 * - G channel: Macro canopy height in half-meters for TerrainLightBaker's `cityLight` ray-march.
 *   Interior stands write full canopy height; immediate piste-edge trees write moderated height so
 *   near-field real-time branch shadows keep bright sunlit gaps between crowns!
 */
export function rasterizeForestToDistrict(
  districtTex: THREE.DataTexture | undefined,
  worldSize: number,
  placement: ForestPlacementResult
): THREE.DataTexture | null {
  if (!districtTex || placement.count === 0) return null;
  const img = districtTex.image as { width: number; height: number; data: Uint8Array };
  if (!img || !img.data || img.width <= 1) return null;

  const n = img.width;
  const pitch = worldSize / n;
  const invPitch = 1 / pitch;
  const pixels = img.data;
  const { tx, tz, scaleXZ, scaleY, speciesIdx, activeSpecies, count } = placement;

  // Build quick lookup of edge-shadow trees so immediate run-edge canopies use moderated baked G height
  // (leaving near-piste dappled sunbeams crisp while ForestCanopyShadows handles 90..580 m run shadows!)
  const edgeSet = new Set<number>();
  for (const e of placement.edgeShadowTrees) {
    edgeSet.add((Math.floor(e.x / 6) + 16384) * 32768 + (Math.floor(e.z / 6) + 16384));
  }

  for (let i = 0; i < count; i++) {
    const spMeta = SPECIES_META[activeSpecies[speciesIdx[i]]];
    const x = tx[i], z = tz[i];
    const gx = n * 0.5 + x * invPitch - 0.5;
    const gz = n * 0.5 + z * invPitch - 0.5;
    const span = spMeta.crownRadius * scaleXZ[i];
    const r = Math.hypot(0.85, span * invPitch);
    const opacity = spMeta.canopyOpacity * Math.min(1, span / (0.42 * pitch));
    const nearEdge = edgeSet.has((Math.floor(x / 6) + 16384) * 32768 + (Math.floor(z / 6) + 16384));
    // Moderate baked height right on run edge so live shadow-map sunbeams through tree gaps stay luminous!
    const heightFactor = nearEdge ? 0.42 : 0.92;
    const topHalfM = 2 * spMeta.baseHeight * scaleY[i] * opacity * heightFactor;

    const j0 = Math.max(0, Math.ceil(gz - r));
    const j1 = Math.min(n - 1, Math.floor(gz + r));
    const i0 = Math.max(0, Math.ceil(gx - r));
    const i1 = Math.min(n - 1, Math.floor(gx + r));
    const invR2 = 1 / (r * r);

    for (let pj = j0; pj <= j1; pj++) {
      const dz = pj - gz;
      const dz2 = dz * dz;
      for (let pi = i0; pi <= i1; pi++) {
        const dx = pi - gx;
        const cov = 1 - (dx * dx + dz2) * invR2;
        if (cov <= 0) continue;
        const k = (pj * n + pi) * 2;
        // R: very-far canopy density tint (soft dark timberland tone, never overwrites roads/buildings)
        const tintVal = Math.round(74 * opacity * cov);
        if (tintVal > pixels[k]) pixels[k] = tintVal;
        // G: canopy height for macro baked sun shadows (never overwrites taller buildings)
        const hVal = Math.min(255, Math.round(topHalfM * Math.sqrt(cov)));
        if (hVal > pixels[k + 1]) pixels[k + 1] = hVal;
      }
    }
  }

  districtTex.needsUpdate = true;
  return districtTex;
}
