import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { cellKey32, type ForestPlacementResult } from './ForestPlacement';
import {
  AIRBORNE_SNOW_FRAG_SHADER,
  AIRBORNE_SNOW_VERT_PARS,
  buildUnitQuad,
  createUpdateRangePool,
  packSlopeXZ,
  pushPooledUpdateRange,
  type AirborneSnowUniforms,
} from './SprayLighting';

/**
 * Single-draw loose canopy snow shedding (`CanopySnowfall`):
 *   - Sheds cascading bough clumps (6–12 cm) & soft powder veils (20–44 cm) from nearby
 *     snow-laden trees when a brisk wind gust bends a bough or the rider sweeps close past a crown.
 *   - Near-zero idle cost even in dense forests (e.g., Songhua Lake):
 *       * Queries ForestPlacement's 32 m spatial cell hash (1–4 cells) instead of scanning
 *         thousands of 64-byte InstancedMesh matrices every frame.
 *       * Wind-gust shedding only activates in genuinely breezy wind (> 5.2 m/s / ~19 km/h),
 *         so calm straight runs cost 0 draw calls, 0 GPU uploads, and < 0.005 ms CPU.
 *       * Uses fast 3-tap base-DEM slopes instead of powderSupport getNormal calls.
 */

const CANOPY_CAP_DESKTOP = 144;
const CANOPY_CAP_MOBILE = 56;
const COOLDOWN_SLOTS = 256;
const GUST_CAM_RANGE_SQ = 38 * 38;

export class CanopySnowfall {
  public readonly mesh: THREE.Mesh;
  public cursor = 0;
  public totalRiderBursts = 0;
  public totalGustBursts = 0;
  public totalParticlesSpawned = 0;

  private readonly capacity: number;
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly rangePool = createUpdateRangePool(4);
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  private uploadStart = 0;
  private highWater = 0;
  private lastExpiry = 0;
  private gustBudgetAcc = 0;
  private treeProbeCursor = 0;
  private rngState = 0x7f4a7c15;

  private readonly treeCooldownUntil = new Float64Array(COOLDOWN_SLOTS);

  private boundForestGroup: THREE.Object3D | null = null;
  private forestPlacement: ForestPlacementResult | null = null;
  private readonly nearBatches: THREE.InstancedMesh[] = [];
  private bindMissTicks = 0;

  private explicitTrees: Float32Array | null = null;

  private hasPrevRider = false;
  private readonly prevRiderPos = new THREE.Vector3();

  private warmupSavedVisible = false;
  private warmupSavedCount = 0;

  constructor(
    private readonly terrain: TerrainField,
    private readonly uniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.capacity = mobilePerf ? CANOPY_CAP_MOBILE : CANOPY_CAP_DESKTOP;
    this.buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(this.capacity * 10), 10).setUsage(
      THREE.DynamicDrawUsage
    );

    const quad = buildUnitQuad();
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(quad.positions, 3));
    this.geo.setIndex(new THREE.BufferAttribute(quad.indices, 1));
    this.geo.setAttribute('iOrigin', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    this.geo.setAttribute('iVelocity', new THREE.InterleavedBufferAttribute(this.buffer, 3, 3));
    this.geo.setAttribute('iSizeKind', new THREE.InterleavedBufferAttribute(this.buffer, 1, 6));
    this.geo.setAttribute('iBirth', new THREE.InterleavedBufferAttribute(this.buffer, 1, 7));
    this.geo.setAttribute('iLife', new THREE.InterleavedBufferAttribute(this.buffer, 1, 8));
    this.geo.setAttribute('iSlopePack', new THREE.InterleavedBufferAttribute(this.buffer, 1, 9));
    this.geo.instanceCount = 0;

    const defines: Record<string, string> = {};
    if (terrain.snowDepth) defines.USE_SNOW_SHADOW = '1';
    if (mobilePerf) defines.SNOW_MOBILE_VFX = '1';

    this.mat = new THREE.ShaderMaterial({
      defines,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 iOrigin;
        attribute vec3 iVelocity;
        attribute float iSizeKind;
        attribute float iBirth;
        attribute float iLife;
        attribute float iSlopePack;
        ${AIRBORNE_SNOW_VERT_PARS}

        varying vec2 vAtlasUv;
        varying vec2 vSunInQuad;
        varying vec3 vLitColor;
        varying vec3 vShadeColor;
        varying vec3 vBacklitGlow;
        varying float vAlpha;
        varying float vQuadShade;
        varying float vCoreBoost;

        void main() {
          vAtlasUv = vec2(0.0);
          vSunInQuad = vec2(0.0, 1.0);
          vLitColor = vec3(0.0);
          vShadeColor = vec3(0.0);
          vBacklitGlow = vec3(0.0);
          vAlpha = 0.0;
          vQuadShade = 0.0;
          vCoreBoost = 0.0;

          float age = uSnowTime - iBirth;
          // Packed life = dropMetersInt * 10.0 + realLife (dropMetersInt in 1..24 m, realLife in 0.5..9.2 s)
          float dropM = floor(iLife * 0.1);
          float realLife = iLife - dropM * 10.0;
          if (realLife <= 0.001 || age < 0.0 || age >= realLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float isClump = step(16.0, iSizeKind);
          float baseSize = clamp(iSizeKind - isClump * 16.0, 0.025, 0.24);
          float t = age / realLife;
          float seed = fract(realLife * 97.13 + baseSize * 151.7 + dot(iOrigin.xz, vec2(17.13, 43.91)));
          vec2 slopeXZ = unpackSlopeXZ(iSlopePack);
          float groundY0 = iOrigin.y - max(0.5, dropM);

          float drag = mix(2.25 + 0.45 * seed, 0.92 + 0.25 * seed, isClump);
          float g = mix(1.95, 6.85, isClump);
          float att = exp(-drag * age);
          float run = (1.0 - att) / drag;
          float windLag = max(0.0, age - run);
          float gOverK = g / drag;

          vec2 swirl = vec2(
            sin(2.8 * age + seed * 6.283),
            cos(2.4 * age + seed * 5.13)
          ) * (0.16 * (1.0 - isClump) * min(age, 1.6));

          vec3 travel = vec3(
            iVelocity.x * run + uWindVec.x * mix(0.70, 0.24, isClump) * windLag + swirl.x,
            (iVelocity.y + gOverK) * run - gOverK * age,
            iVelocity.z * run + uWindVec.z * mix(0.70, 0.24, isClump) * windLag + swirl.y
          );

          vec3 centerPos = iOrigin + travel;
          float bedY = groundY0 + dot(centerPos.xz - iOrigin.xz, slopeXZ);
          centerPos.y = max(bedY + 0.03, centerPos.y);

          vec3 eyeVec = centerPos - cameraPosition;
          float camDist = length(eyeVec);
          if (camDist < 0.85 || camDist > 60.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float form = smoothstep(0.0, 0.12, age);
          float fade = 1.0 - smoothstep(0.35, 1.0, t);
          float distFade = (1.0 - smoothstep(38.0, 58.0, camDist)) * smoothstep(0.85, 2.0, camDist);
          float bedFade = smoothstep(0.0, 0.16, centerPos.y - bedY);
          float alpha = form * fade * distFade * bedFade * mix(0.36, 0.78, isClump);
          if (alpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          vec3 camFwd = eyeVec / camDist;
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

          float radius = baseSize * mix(0.78 + 0.55 * smoothstep(0.0, 0.85, t), 1.0, isClump);
          radius = min(radius, max(0.035, camDist * 0.062));

          // Early view-space frustum cull BEFORE lighting & texture lookups
          vec4 mvCenter = viewMatrix * vec4(centerPos, 1.0);
          if (mvCenter.z > radius * 1.5 + 0.25) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          vec3 fallVel = vec3(
            iVelocity.x * att + uWindVec.x * (1.0 - att) * 0.65,
            (iVelocity.y + gOverK) * att - gOverK,
            iVelocity.z * att + uWindVec.z * (1.0 - att) * 0.65
          );
          vec3 proj = fallVel - camFwd * dot(fallVel, camFwd);
          float pLen = length(proj);
          vec3 axisU = pLen > 0.15 ? (proj / pLen) : camUp;
          vec3 axisV = normalize(cross(camFwd, axisU));
          float stretchU = mix(1.42, 1.18, isClump);

          vec3 wp = centerPos
            + axisU * (position.x * radius * 2.0 * stretchU)
            + axisV * (position.y * radius * 2.0);

          float tileIdx = isClump > 0.5
            ? (4.0 + floor(seed * 3.999))
            : (12.0 + floor(seed * 3.999));
          float flipX = seed > 0.5 ? 1.0 : -1.0;
          float flipY = fract(seed * 11.3) > 0.5 ? 1.0 : -1.0;
          vAtlasUv = snowAtlasUv(position.xy, tileIdx, flipX, flipY);
          vAlpha = alpha;

          float sunVis;
          computeSnowVertexLight(
            centerPos,
            camDist,
            mix(1.40, 0.95, isClump),
            0.0,
            1.0,
            vLitColor,
            vShadeColor,
            vBacklitGlow,
            sunVis
          );
          vec3 domLight = normalize(mix(vec3(0.0, 1.0, 0.0), uSunDir, clamp(sunVis * (1.0 - uNightFactor) * 1.15, 0.0, 0.85)));
          vSunInQuad = vec2(dot(domLight, axisU) * flipX, dot(domLight, axisV) * flipY);
          float quadUp = dot(axisU * position.x + axisV * position.y, vec3(0.0, 1.0, 0.0));
          vQuadShade = clamp(quadUp * 0.35, -0.28, 0.28);
          vCoreBoost = 0.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: AIRBORNE_SNOW_FRAG_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'CanopySnowfall';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 13;
  }

  public beginWarmup(): void {
    this.warmupSavedVisible = this.mesh.visible;
    this.warmupSavedCount = this.geo.instanceCount;
    this.buffer.clearUpdateRanges();
    this.buffer.needsUpdate = true;
    this.mesh.visible = true;
    this.geo.instanceCount = Math.max(1, this.warmupSavedCount);
  }

  public endWarmup(): void {
    this.mesh.visible = this.warmupSavedVisible;
    this.geo.instanceCount = this.warmupSavedCount;
  }

  private sampleBaseHeight(x: number, z: number): number {
    return this.terrain.getBaseHeight
      ? this.terrain.getBaseHeight(x, z)
      : this.terrain.getHeight(x, z);
  }

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public setExplicitTrees(trees: Float32Array | null): void {
    this.explicitTrees = trees;
  }

  public reset(): void {
    this.cursor = 0;
    this.uploadStart = 0;
    this.highWater = 0;
    this.lastExpiry = 0;
    this.gustBudgetAcc = 0;
    this.treeProbeCursor = 0;
    this.totalRiderBursts = 0;
    this.totalGustBursts = 0;
    this.totalParticlesSpawned = 0;
    this.hasPrevRider = false;
    this.treeCooldownUntil.fill(0);
    (this.buffer.array as Float32Array).fill(0);
    this.buffer.clearUpdateRanges();
    pushPooledUpdateRange(this.buffer, this.rangePool, 0, this.buffer.array.length);
    this.geo.instanceCount = 0;
    this.mesh.visible = false;
  }

  private bindSceneForest(vfxGroup: THREE.Object3D): void {
    const root = vfxGroup.parent;
    if (!root) return;
    if (this.boundForestGroup && this.boundForestGroup.parent) return;
    if (this.bindMissTicks > 0) {
      this.bindMissTicks--;
      return;
    }

    this.boundForestGroup = null;
    this.forestPlacement = null;
    this.nearBatches.length = 0;

    const forest = root.getObjectByName('WinterForestSystem');
    if (!forest) {
      this.bindMissTicks = 60;
      return;
    }

    this.boundForestGroup = forest;
    const placement = forest.userData?.forestPlacement as ForestPlacementResult | undefined;
    if (placement && placement.count > 0 && placement.cells) {
      this.forestPlacement = placement;
      return;
    }

    for (let i = 0; i < forest.children.length; i++) {
      const child = forest.children[i] as THREE.InstancedMesh;
      if (!child.isInstancedMesh) continue;
      if (child.name.startsWith('ForestNear_')) this.nearBatches.push(child);
    }
  }

  private treeHashSlot(tx: number, tz: number): number {
    const ix = Math.round(tx * 2);
    const iz = Math.round(tz * 2);
    return ((Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) >>> 0) & (COOLDOWN_SLOTS - 1);
  }

  private spawnBoughBurst(
    tx: number,
    ty: number,
    tz: number,
    crownR: number,
    treeH: number,
    snowLoad: number,
    count: number,
    minHeightFrac: number,
    maxHeightFrac: number,
    biasDirX: number,
    biasDirZ: number,
    snowTime: number
  ): void {
    // Fast 3-tap base-DEM slope (zero closure allocation, zero powderSupport calls!)
    const hC = this.sampleBaseHeight(tx, tz);
    const slopeX = THREE.MathUtils.clamp((this.sampleBaseHeight(tx + 1.5, tz) - hC) / 1.5, -1.4, 1.4);
    const slopeZ = THREE.MathUtils.clamp((this.sampleBaseHeight(tx, tz + 1.5) - hC) / 1.5, -1.4, 1.4);
    const slopePack = packSlopeXZ(slopeX, slopeZ);
    const wind = this.uniforms.uWindVec.value;
    const arr = this.buffer.array as Float32Array;

    for (let k = 0; k < count; k++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      const hFrac = THREE.MathUtils.lerp(minHeightFrac, maxHeightFrac, r0);
      const dropH = Math.max(1.2, treeH * hFrac);
      const boughR = crownR * (1.08 - 0.72 * hFrac) * (0.38 + 0.62 * r1);
      const ang = r2 * 6.2831853;
      const dx = Math.cos(ang) * boughR * 0.7 + biasDirX * boughR * 0.42;
      const dz = Math.sin(ang) * boughR * 0.7 + biasDirZ * boughR * 0.42;

      const isClump = r3 < 0.36;
      const radius = isClump
        ? THREE.MathUtils.clamp((0.030 + 0.026 * r1) * (0.8 + 0.3 * snowLoad), 0.028, 0.060)
        : THREE.MathUtils.clamp((0.12 + 0.10 * r1) * (0.8 + 0.3 * snowLoad), 0.10, 0.22);
      const realLife = isClump ? 1.15 + 0.65 * r0 : 1.45 + 0.90 * r0;
      const dropMetersInt = Math.max(1, Math.min(24, Math.round(dropH)));
      const packedLife = dropMetersInt * 10 + Math.min(9.2, realLife);

      const slot = this.cursor;
      this.cursor = (slot + 1) % this.capacity;
      if (this.highWater < this.capacity) {
        this.highWater = Math.max(this.highWater, slot + 1);
      }

      const i = slot * 10;
      arr[i] = tx + dx;
      arr[i + 1] = ty + dropH;
      arr[i + 2] = tz + dz;
      arr[i + 3] = wind.x * 0.22 + (dx / Math.max(0.2, crownR)) * (0.45 + 0.65 * r2);
      arr[i + 4] = isClump ? -0.35 - 0.55 * r0 : -0.15 - 0.30 * r0;
      arr[i + 5] = wind.z * 0.22 + (dz / Math.max(0.2, crownR)) * (0.45 + 0.65 * r2);
      arr[i + 6] = (isClump ? 16 : 0) + radius;
      arr[i + 7] = snowTime;
      arr[i + 8] = packedLife;
      arr[i + 9] = slopePack;

      this.lastExpiry = Math.max(this.lastExpiry, snowTime + realLife);
      this.totalParticlesSpawned++;
    }
  }

  private static segmentDistSqXZ(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    px: number,
    pz: number
  ): number {
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz;
    const t = len2 > 1e-6 ? THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / len2, 0, 1) : 0;
    const cx = ax + abx * t - px;
    const cz = az + abz * t - pz;
    return cx * cx + cz * cz;
  }

  public update(
    safeDt: number,
    snowTime: number,
    vfxGroup: THREE.Object3D,
    cameraPos: THREE.Vector3,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    skiModeActive: boolean
  ): void {
    if (!this.explicitTrees) {
      this.bindSceneForest(vfxGroup);
    }

    const hasExplicit = !!this.explicitTrees && this.explicitTrees.length >= 6;
    const placement = this.forestPlacement;
    const hasSceneForest = placement !== null || this.nearBatches.length > 0;

    if (!hasExplicit && !hasSceneForest) {
      const active = snowTime < this.lastExpiry;
      this.mesh.visible = active;
      this.geo.instanceCount = active ? this.highWater : 0;
      return;
    }

    const speed = Math.hypot(riderVel.x, riderVel.z);
    if (!this.hasPrevRider || this.prevRiderPos.distanceToSquared(riderPos) > 25) {
      this.prevRiderPos.copy(riderPos);
      this.hasPrevRider = true;
    }

    // 1. Rider-pass tree shedding: O(1) center-of-piste early-out + swept-segment stride gating
    //    (sweeps exact continuous path every >= 1.25 m -> 5–8x fewer forest cell loops with 0 missed trees!)
    if (skiModeActive && speed > 2.2) {
      const movedSq =
        (riderPos.x - this.prevRiderPos.x) * (riderPos.x - this.prevRiderPos.x) +
        (riderPos.z - this.prevRiderPos.z) * (riderPos.z - this.prevRiderPos.z);
      if (movedSq >= 1.25 * 1.25) {
        const ax = this.prevRiderPos.x;
        const az = this.prevRiderPos.z;
        const bx = riderPos.x;
        const bz = riderPos.z;
        this.prevRiderPos.copy(riderPos);

        const midX = 0.5 * (ax + bx);
        const midZ = 0.5 * (az + bz);
        const speedPad = Math.min(1.2, speed * 0.06);
        const maxTrigPad = 5.4 + speedPad;

        // Fast O(1) groomed-piste interior early-out: trees always sit >= 1.1 m outside piste edge,
        // so when all 5 points around the rider are deep inside groomed piste, skip tree cell scans!
        const cover = !hasExplicit ? this.terrain.cover : undefined;
        const clearOfTreeline =
          cover !== undefined &&
          cover.groomed(midX, midZ) > 0.99 &&
          cover.groomed(midX - maxTrigPad, midZ) > 0.94 &&
          cover.groomed(midX + maxTrigPad, midZ) > 0.94 &&
          cover.groomed(midX, midZ - maxTrigPad) > 0.94 &&
          cover.groomed(midX, midZ + maxTrigPad) > 0.94;

        if (!clearOfTreeline) {
          const halfSpanX = 0.5 * Math.abs(bx - ax) + maxTrigPad;
          const halfSpanZ = 0.5 * Math.abs(bz - az) + maxTrigPad;
          const mobileScale = this.mobilePerf ? 0.42 : 1.0;

          if (hasExplicit) {
            const tArr = this.explicitTrees!;
            const nTrees = Math.floor(tArr.length / 6);
            for (let t = 0; t < nTrees; t++) {
              const o = t * 6;
              const tx = tArr[o];
              if (Math.abs(tx - midX) > halfSpanX) continue;
              const tz = tArr[o + 2];
              if (Math.abs(tz - midZ) > halfSpanZ) continue;
              const snowLoad = tArr[o + 5];
              if (snowLoad < 0.16) continue;
              const ty = tArr[o + 1];
              const crownR = tArr[o + 3];
              const treeH = tArr[o + 4];

              const trigR = crownR + 1.35 + speedPad;
              const d2 = CanopySnowfall.segmentDistSqXZ(ax, az, bx, bz, tx, tz);
              if (d2 > trigR * trigR) continue;

              const slot = this.treeHashSlot(tx, tz);
              if (snowTime < this.treeCooldownUntil[slot]) continue;
              this.treeCooldownUntil[slot] = snowTime + 4.2;

              const prox = 1 - Math.sqrt(d2) / trigR;
              const count = Math.max(4, Math.round((10 + 10 * snowLoad * (0.5 + 0.5 * prox)) * mobileScale));
              const toRiderLen = Math.max(0.1, Math.hypot(bx - tx, bz - tz));
              this.spawnBoughBurst(
                tx, ty, tz, crownR, treeH, snowLoad, count, 0.20, 0.66,
                (bx - tx) / toRiderLen, (bz - tz) / toRiderLen, snowTime
              );
              this.totalRiderBursts++;
            }
          } else if (placement) {
            const invCell = 1 / placement.cellSize;
            const minCx = Math.floor((midX - halfSpanX) * invCell);
            const maxCx = Math.floor((midX + halfSpanX) * invCell);
            const minCz = Math.floor((midZ - halfSpanZ) * invCell);
            const maxCz = Math.floor((midZ + halfSpanZ) * invCell);
            const { tx: arrX, ty: arrY, tz: arrZ, scaleXZ, scaleY, snowLoad: arrSnow, cells } = placement;

            for (let cz = minCz; cz <= maxCz; cz++) {
              for (let cx = minCx; cx <= maxCx; cx++) {
                const cell = cells.get(cellKey32(cx, cz));
                if (!cell) continue;
                const end = cell.start + cell.count;
                for (let idx = cell.start; idx < end; idx++) {
                  const snowByte = arrSnow[idx];
                  if (snowByte < 41) continue; // < 0.16
                  const tx = arrX[idx];
                  if (Math.abs(tx - midX) > halfSpanX) continue;
                  const tz = arrZ[idx];
                  if (Math.abs(tz - midZ) > halfSpanZ) continue;

                  const crownR = Math.max(1.1, 1.95 * scaleXZ[idx]);
                  const trigR = crownR + 1.35 + speedPad;
                  const d2 = CanopySnowfall.segmentDistSqXZ(ax, az, bx, bz, tx, tz);
                  if (d2 > trigR * trigR) continue;

                  const slot = this.treeHashSlot(tx, tz);
                  if (snowTime < this.treeCooldownUntil[slot]) continue;
                  this.treeCooldownUntil[slot] = snowTime + 4.2;

                  const snowLoad = snowByte * (1 / 255);
                  const treeH = Math.max(4.5, 11.2 * scaleY[idx]);
                  const prox = 1 - Math.sqrt(d2) / trigR;
                  const burstN = Math.max(4, Math.round((8 + 10 * snowLoad * (0.5 + 0.5 * prox)) * mobileScale));
                  const toRiderLen = Math.max(0.1, Math.hypot(bx - tx, bz - tz));
                  this.spawnBoughBurst(
                    tx, arrY[idx], tz, crownR, treeH, snowLoad, burstN, 0.20, 0.66,
                    (bx - tx) / toRiderLen, (bz - tz) / toRiderLen, snowTime
                  );
                  this.totalRiderBursts++;
                }
              }
            }
          } else {
            for (let b = 0; b < this.nearBatches.length; b++) {
              const batch = this.nearBatches[b];
              const countInst = batch.count;
              if (!batch.visible || countInst <= 0) continue;
              const mArr = batch.instanceMatrix.array as Float32Array;
              const metaAttr = batch.geometry.getAttribute('aInstMeta') as THREE.InstancedBufferAttribute | undefined;
              const metaArr = metaAttr ? (metaAttr.array as Float32Array) : null;

              for (let idx = 0; idx < countInst; idx++) {
                const m16 = idx * 16;
                const tx = mArr[m16 + 12];
                if (Math.abs(tx - midX) > halfSpanX) continue;
                const tz = mArr[m16 + 14];
                if (Math.abs(tz - midZ) > halfSpanZ) continue;
                const snowLoad = metaArr ? metaArr[idx * 4 + 1] : 0.65;
                if (snowLoad < 0.16) continue;

                const ty = mArr[m16 + 13];
                const scaleXZ = Math.hypot(mArr[m16], mArr[m16 + 2]);
                const scaleY = Math.abs(mArr[m16 + 5]);
                const crownR = Math.max(1.1, 1.95 * scaleXZ);
                const treeH = Math.max(4.5, 11.2 * scaleY);

                const trigR = crownR + 1.35 + speedPad;
                const d2 = CanopySnowfall.segmentDistSqXZ(ax, az, bx, bz, tx, tz);
                if (d2 > trigR * trigR) continue;

                const slot = this.treeHashSlot(tx, tz);
                if (snowTime < this.treeCooldownUntil[slot]) continue;
                this.treeCooldownUntil[slot] = snowTime + 4.2;

                const prox = 1 - Math.sqrt(d2) / trigR;
                const burstN = Math.max(4, Math.round((8 + 10 * snowLoad * (0.5 + 0.5 * prox)) * mobileScale));
                const toRiderLen = Math.max(0.1, Math.hypot(bx - tx, bz - tz));
                this.spawnBoughBurst(
                  tx, ty, tz, crownR, treeH, snowLoad, burstN, 0.20, 0.66,
                  (bx - tx) / toRiderLen, (bz - tz) / toRiderLen, snowTime
                );
                this.totalRiderBursts++;
              }
            }
          }
        }
      }
    } else {
      this.prevRiderPos.copy(riderPos);
    }

    // 2. Throttled wind-gust canopy shedding: ONLY in genuinely breezy wind (> 5.2 m/s / ~19 km/h)
    const wind = this.uniforms.uWindVec.value;
    const windSpeed = Math.hypot(wind.x, wind.z);
    const gustDrive = THREE.MathUtils.smoothstep(windSpeed, 5.2, 13.0);
    if (gustDrive > 0.02) {
      const probesPerSec = (3 + 14 * gustDrive) * (this.mobilePerf ? 0.45 : 1.0);
      this.gustBudgetAcc += safeDt * probesPerSec;
      const probeTicks = Math.min(this.mobilePerf ? 1 : 2, Math.floor(this.gustBudgetAcc));
      this.gustBudgetAcc -= probeTicks;

      const windDirX = windSpeed > 0.1 ? wind.x / windSpeed : -1;
      const windDirZ = windSpeed > 0.1 ? wind.z / windSpeed : 0;
      const mobileScale = this.mobilePerf ? 0.45 : 1.0;

      for (let p = 0; p < probeTicks; p++) {
        const cursor = this.treeProbeCursor++;
        let tx = 0;
        let ty = 0;
        let tz = 0;
        let crownR = 2.0;
        let treeH = 11.0;
        let snowLoad = 0;
        let phase = 0;
        let found = false;

        if (hasExplicit) {
          const tArr = this.explicitTrees!;
          const nTrees = Math.floor(tArr.length / 6);
          const idx = cursor % nTrees;
          const o = idx * 6;
          tx = tArr[o];
          ty = tArr[o + 1];
          tz = tArr[o + 2];
          const dx = tx - cameraPos.x;
          const dz = tz - cameraPos.z;
          if (dx * dx + dz * dz <= GUST_CAM_RANGE_SQ) {
            crownR = tArr[o + 3];
            treeH = tArr[o + 4];
            snowLoad = tArr[o + 5];
            phase = (idx * 0.6180339887) % 1;
            found = true;
          }
        } else if (placement) {
          // O(1) probe in the 3×3 spatial cells around the camera
          const invCell = 1 / placement.cellSize;
          const camCx = Math.floor(cameraPos.x * invCell);
          const camCz = Math.floor(cameraPos.z * invCell);
          const cellPick = cursor % 9;
          const dcx = (cellPick % 3) - 1;
          const dcz = Math.floor(cellPick / 3) - 1;
          const cell = placement.cells.get(cellKey32(camCx + dcx, camCz + dcz));
          if (cell && cell.count > 0) {
            const idx = cell.start + (Math.floor(cursor / 9) % cell.count);
            tx = placement.tx[idx];
            tz = placement.tz[idx];
            const dx = tx - cameraPos.x;
            const dz = tz - cameraPos.z;
            if (dx * dx + dz * dz <= GUST_CAM_RANGE_SQ) {
              ty = placement.ty[idx];
              crownR = Math.max(1.1, 1.95 * placement.scaleXZ[idx]);
              treeH = Math.max(4.5, 11.2 * placement.scaleY[idx]);
              snowLoad = placement.snowLoad[idx] * (1 / 255);
              phase = (idx * 0.6180339887) % 1;
              found = true;
            }
          }
        } else {
          const totalBatches = this.nearBatches.length;
          if (totalBatches > 0) {
            const batch = this.nearBatches[cursor % totalBatches];
            if (batch.visible && batch.count > 0) {
              const instIdx = Math.floor(cursor / totalBatches) % batch.count;
              const mArr = batch.instanceMatrix.array as Float32Array;
              const m16 = instIdx * 16;
              tx = mArr[m16 + 12];
              tz = mArr[m16 + 14];
              const dx = tx - cameraPos.x;
              const dz = tz - cameraPos.z;
              if (dx * dx + dz * dz <= GUST_CAM_RANGE_SQ) {
                ty = mArr[m16 + 13];
                const scaleXZ = Math.hypot(mArr[m16], mArr[m16 + 2]);
                const scaleY = Math.abs(mArr[m16 + 5]);
                crownR = Math.max(1.1, 1.95 * scaleXZ);
                treeH = Math.max(4.5, 11.2 * scaleY);
                const metaAttr = batch.geometry.getAttribute('aInstMeta') as
                  | THREE.InstancedBufferAttribute
                  | undefined;
                if (metaAttr) {
                  const ma = metaAttr.array as Float32Array;
                  snowLoad = ma[instIdx * 4 + 1];
                  phase = ma[instIdx * 4 + 3];
                } else {
                  snowLoad = 0.6;
                }
                found = true;
              }
            }
          }
        }

        if (!found || snowLoad < 0.20) continue;

        const gustWave = Math.sin(snowTime * 0.92 + tx * 0.044 + tz * 0.036 + phase * 6.2831853);
        const threshold = THREE.MathUtils.lerp(0.86, 0.60, gustDrive);
        if (gustWave < threshold) continue;

        const slot = this.treeHashSlot(tx, tz);
        if (snowTime < this.treeCooldownUntil[slot]) continue;
        this.treeCooldownUntil[slot] = snowTime + THREE.MathUtils.lerp(11.0, 5.5, gustDrive);

        const burstN = Math.max(3, Math.round((5 + 7 * snowLoad * gustDrive) * mobileScale));
        this.spawnBoughBurst(
          tx, ty, tz, crownR, treeH, snowLoad, burstN, 0.42, 0.88, windDirX, windDirZ, snowTime
        );
        this.totalGustBursts++;
      }
    }

    // Flush partial GPU upload range only when new particles spawned
    if (this.uploadStart !== this.cursor) {
      if (this.cursor < this.uploadStart) {
        pushPooledUpdateRange(
          this.buffer,
          this.rangePool,
          this.uploadStart * 10,
          (this.capacity - this.uploadStart) * 10
        );
        if (this.cursor > 0) {
          pushPooledUpdateRange(this.buffer, this.rangePool, 0, this.cursor * 10);
        }
      } else {
        pushPooledUpdateRange(
          this.buffer,
          this.rangePool,
          this.uploadStart * 10,
          (this.cursor - this.uploadStart) * 10
        );
      }
      this.uploadStart = this.cursor;
    }

    const active = snowTime < this.lastExpiry;
    if (!active) {
      this.highWater = 0;
      this.cursor = 0;
      this.uploadStart = 0;
    }
    this.mesh.visible = active;
    this.geo.instanceCount = active ? this.highWater : 0;
  }
}
