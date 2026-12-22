import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import {
  AIRBORNE_SNOW_GLSL_PARS,
  buildTrimmedHexQuad,
  createUpdateRangePool,
  packSlopeXZ,
  pushPooledUpdateRange,
  type AirborneSnowUniforms,
} from './SprayLighting';

/**
 * Single-draw loose canopy snow shedding (`CanopySnowfall`):
 *   - Sheds cascading bough clumps & shimmering powder veils from real nearby snow-laden trees
 *     when (a) a travelling wind gust bends a bough past peak deflection, or (b) the rider
 *     sweeps past a tree crown at speed.
 *   - Discovers live `WinterForestSystem` Near/Mid `InstancedMesh` batches directly from the scene
 *     hierarchy with zero modifications to `ForestSystem.ts` or `ForestPlacement.ts`, and also
 *     accepts explicit tree arrays for deterministic headless unit testing.
 *   - Auto-hides (`mesh.visible = false`, 0 draw calls) whenever no canopy snow is airborne.
 */

const CANOPY_CAP_DESKTOP = 640;
const CANOPY_CAP_MOBILE = 240;
const COOLDOWN_SLOTS = 256;

export class CanopySnowfall {
  public readonly mesh: THREE.Mesh;
  public cursor = 0;
  public totalRiderBursts = 0;
  public totalGustBursts = 0;
  public totalParticlesSpawned = 0;

  private readonly capacity: number;
  private readonly buffer: THREE.InterleavedBuffer;
  private readonly rangePool = createUpdateRangePool(4);
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  private uploadStart = 0;
  private lastExpiry = 0;
  private gustBudgetAcc = 0;
  private treeProbeCursor = 0;
  private rngState = 0x7f4a7c15;

  // Fixed-size spatial hash cooldown table (zero Map/Set allocations!)
  private readonly treeCooldownUntil = new Float64Array(COOLDOWN_SLOTS);

  // Cached scene references to WinterForestSystem Near & Mid InstancedMeshes
  private boundForestGroup: THREE.Object3D | null = null;
  private readonly nearBatches: THREE.InstancedMesh[] = [];
  private readonly midBatches: THREE.InstancedMesh[] = [];

  // Optional explicit tree table for headless unit tests: stride 6 [x, y, z, crownR, height, snowLoad01]
  private explicitTrees: Float32Array | null = null;

  private hasPrevRider = false;
  private readonly prevRiderPos = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();

  constructor(
    private readonly terrain: TerrainField,
    private readonly uniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.capacity = mobilePerf ? CANOPY_CAP_MOBILE : CANOPY_CAP_DESKTOP;
    // Stride 10: [x, y, z, vx, vy, vz, sizeAndKind, birth, life, slopePack]
    this.buffer = new THREE.InterleavedBuffer(new Float32Array(this.capacity * 10), 10).setUsage(
      THREE.DynamicDrawUsage
    );

    const hex = buildTrimmedHexQuad();
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(hex.positions, 3));
    this.geo.setIndex(new THREE.BufferAttribute(hex.indices, 1));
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
        ${AIRBORNE_SNOW_GLSL_PARS}

        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec2 vQuadCoord;
        varying vec3 vKindSeed;   // x: isClump, y: seed, z: ageNorm
        varying vec3 vGroundRef;
        varying vec2 vGroundSlope;
        varying float vAlpha;
        varying vec4 vMacroLight;
        varying float vLocalShadow;

        void main() {
          vWorldPos = vec3(0.0);
          vPlumeNormal = vec3(0.0, 1.0, 0.0);
          vQuadCoord = vec2(0.0);
          vKindSeed = vec3(0.0);
          vGroundRef = vec3(0.0);
          vGroundSlope = vec2(0.0);
          vMacroLight = vec4(1.0, 1.0, 0.0, 0.5);
          vLocalShadow = 1.0;
          vAlpha = 0.0;

          float age = uSnowTime - iBirth;
          if (iLife <= 0.001 || age < 0.0 || age >= iLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // iSizeKind >= 16 => bough clump; < 16 => drifting powder veil curtain
          float isClump = step(16.0, iSizeKind);
          float baseSize = iSizeKind - isClump * 16.0;
          float t = age / iLife;
          float seed = fract(iLife * 97.13 + baseSize * 151.7 + dot(iOrigin.xz, vec2(17.13, 43.91)));
          vec2 slopeXZ = unpackSlopeXZ(iSlopePack);

          // Bough clumps fall crisply and break into mist; fine powder veils float & drift with wind!
          float drag = mix(2.25 + 0.45 * seed, 0.92 + 0.25 * seed, isClump);
          float g = mix(1.95, 6.85, isClump);
          float att = exp(-drag * age);
          float run = (1.0 - att) / drag;

          vec3 travel = vec3(
            iVelocity.x * run,
            iVelocity.y * age - 0.5 * g * age * age,
            iVelocity.z * run
          );
          float windLag = max(0.0, age - run);
          vec2 swirl = vec2(
            sin(2.8 * age + seed * 6.283),
            cos(2.4 * age + seed * 5.13)
          ) * (0.18 * (1.0 - isClump) * min(age, 1.8));
          travel.xz += uWindVec.xz * (mix(0.76, 0.26, isClump) * windLag) + swirl;

          vec3 centerPos = iOrigin + travel;
          // Ground height decoded from iVelocity.y floor ref or approximated via iOrigin base
          // Note: iOrigin.y is up in the crown; iLife fractional encoding stays clean while groundY0
          // is passed via iSlopePack + terrain height at trunk stored in groundY offset:
          float groundY0 = iOrigin.y - max(0.5, floor(iLife * 0.1) * 10.0);
          float realLife = iLife - floor(iLife * 0.1) * 10.0;
          t = clamp(age / max(0.05, realLife), 0.0, 1.0);
          if (age >= realLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          float bedY = groundY0 + dot(centerPos.xz - iOrigin.xz, slopeXZ);
          if (centerPos.y < bedY + 0.02) {
            centerPos.y = bedY + 0.02;
          }

          float camDist = length(centerPos - cameraPosition);
          float radius = baseSize * mix(0.65 + 1.45 * smoothstep(0.0, 0.85, t), 1.0 + 0.35 * t, isClump);
          radius = min(radius, max(0.04, camDist * 0.28));

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 camFwd = (centerPos - cameraPosition) / max(0.2, camDist);

          // Elongate falling canopy veils vertically along their fall + wind vector!
          vec3 fallVel = vec3(
            iVelocity.x * att + uWindVec.x * (1.0 - att) * 0.72,
            iVelocity.y - g * age,
            iVelocity.z * att + uWindVec.z * (1.0 - att) * 0.72
          );
          vec3 proj = fallVel - camFwd * dot(fallVel, camFwd);
          float pLen = length(proj);
          vec3 axisU = pLen > 0.15 ? (proj / pLen) : camUp;
          vec3 axisV = normalize(cross(camFwd, axisU));
          float stretchU = mix(1.55, 1.25, isClump);

          vec3 wp = centerPos + axisU * (position.x * radius * 2.0 * stretchU) + axisV * (position.y * radius * 2.0);
          vMacroLight = sampleMacroSnowLight(wp.xz);
          vLocalShadow = sampleLocalSnowShadow(wp, vMacroLight.x);

          float form = smoothstep(0.0, 0.12, age);
          float fade = 1.0 - smoothstep(0.35, 1.0, t);
          float distFade = 1.0 - smoothstep(52.0, 74.0, camDist);
          vAlpha = form * fade * distFade * mix(0.48, 0.82, isClump);
          vWorldPos = wp;
          vPlumeNormal = normalize(-camFwd * 0.45 + vec3(0.0, 0.72, 0.0));
          vQuadCoord = position.xy;
          vKindSeed = vec3(isClump, seed, t);
          vGroundRef = vec3(iOrigin.x, groundY0, iOrigin.z);
          vGroundSlope = slopeXZ;

          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${AIRBORNE_SNOW_GLSL_PARS}
        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec2 vQuadCoord;
        varying vec3 vKindSeed;
        varying vec3 vGroundRef;
        varying vec2 vGroundSlope;
        varying float vAlpha;
        varying vec4 vMacroLight;
        varying float vLocalShadow;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 c = vQuadCoord;
          float r2 = dot(c, c);
          if (r2 > 0.265) discard;
          float r = sqrt(r2);

          float isClump = vKindSeed.x;
          float seed = vKindSeed.y;
          vec3 n = texture2D(uTurbulence, c * 0.78 + vec2(seed * 2.9, fract(seed * 6.3) * 3.7)).rgb;

          float shape;
          if (isClump > 0.5) {
            // Broken bough snow clump
            shape = 1.0 - smoothstep(0.10, 0.42, r + (n.r - 0.5) * 0.22);
          } else {
            // Falling powder veil streak from conifer bough
            float streak = smoothstep(0.22, 0.78, n.g * 0.62 + n.b * 0.38);
            shape = (1.0 - smoothstep(0.05, 0.48, r + (n.r - 0.5) * 0.25)) * (0.38 + 0.85 * streak);
          }

          float softDepth = softSnowAndRiderFade(
            vWorldPos,
            vGroundRef.xz,
            vGroundRef.y,
            vGroundSlope,
            0.14,
            0.80
          );
          float alpha = clamp(shape * vAlpha * softDepth, 0.0, 0.88);
          if (alpha <= 0.004) discard;

          vec3 col = shadeAirborneSnow(
            vWorldPos,
            vPlumeNormal,
            alpha * mix(0.48, 0.95, isClump),
            1.0 - shape * 0.72,
            mix(0.28, 0.62, isClump),
            smoothstep(0.62, 0.92, n.b) * 0.45,
            vMacroLight,
            vLocalShadow
          );
          gl_FragColor = vec4(col, alpha);
        }
      `,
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

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  /** Inject explicit trees `[x, y, z, crownR, height, snowLoad01, ...]` for deterministic tests. */
  public setExplicitTrees(trees: Float32Array | null): void {
    this.explicitTrees = trees;
  }

  public reset(): void {
    this.cursor = 0;
    this.uploadStart = 0;
    this.lastExpiry = 0;
    this.gustBudgetAcc = 0;
    this.treeProbeCursor = 0;
    this.totalRiderBursts = 0;
    this.totalGustBursts = 0;
    this.totalParticlesSpawned = 0;
    this.hasPrevRider = false;
    this.treeCooldownUntil.fill(0);
    this.buffer.array.fill(0);
    this.buffer.clearUpdateRanges();
    pushPooledUpdateRange(this.buffer, this.rangePool, 0, this.buffer.array.length);
    this.geo.instanceCount = 0;
    this.mesh.visible = false;
  }

  private bindSceneForest(vfxGroup: THREE.Object3D): void {
    const root = vfxGroup.parent;
    if (!root) return;
    if (this.boundForestGroup && this.boundForestGroup.parent) return;

    this.boundForestGroup = null;
    this.nearBatches.length = 0;
    this.midBatches.length = 0;

    const forest = root.getObjectByName('WinterForestSystem');
    if (!forest) return;

    this.boundForestGroup = forest;
    for (let i = 0; i < forest.children.length; i++) {
      const child = forest.children[i] as THREE.InstancedMesh;
      if (!child.isInstancedMesh) continue;
      if (child.name.startsWith('ForestNear_')) this.nearBatches.push(child);
      else if (child.name.startsWith('ForestMid_')) this.midBatches.push(child);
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
    const nrm = this.terrain.getNormal(tx, tz, this.tmpNormal, 1.2);
    const ny = Math.max(0.32, nrm.y);
    const slopePack = packSlopeXZ(-nrm.x / ny, -nrm.z / ny);
    const wind = this.uniforms.uWindVec.value;
    const arr = this.buffer.array as Float32Array;

    for (let k = 0; k < count; k++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      const hFrac = THREE.MathUtils.lerp(minHeightFrac, maxHeightFrac, r0);
      const dropH = Math.max(1.2, treeH * hFrac);
      // Conifer crown tapers with height
      const boughR = crownR * (1.08 - 0.72 * hFrac) * (0.38 + 0.62 * r1);
      const ang = r2 * 6.2831853;
      const dx = Math.cos(ang) * boughR * 0.7 + biasDirX * boughR * 0.42;
      const dz = Math.sin(ang) * boughR * 0.7 + biasDirZ * boughR * 0.42;

      const ox = tx + dx;
      const oy = ty + dropH;
      const oz = tz + dz;

      const isClump = r3 < 0.34;
      const radius = isClump
        ? (0.045 + 0.055 * r1) * (0.75 + 0.4 * snowLoad)
        : (0.20 + 0.24 * r1) * (0.75 + 0.45 * snowLoad);
      const realLife = isClump ? 1.35 + 0.85 * r0 : 1.75 + 1.25 * r0;
      // Quantize drop height in 10 m steps only? No: keep realLife < 9.5 s and pack integer dropBucket*10
      // Wait: dropBucket = Math.max(1, Math.round(dropH / 10)) * 10 would be coarse; instead use groundY directly!
      // Let's keep realLife in (0.5 .. 4.5) and add 10 * Math.max(1, Math.round(dropH))? No: 10 * round(dropH)
      // recovers dropH to +-0.5 m accuracy for soft ground fade!
      const dropMetersInt = Math.max(1, Math.min(24, Math.round(dropH)));
      const packedLife = dropMetersInt * 10 + Math.min(9.2, realLife);

      const i = this.cursor * 10;
      this.cursor = (this.cursor + 1) % this.capacity;
      arr[i] = ox;
      arr[i + 1] = oy;
      arr[i + 2] = oz;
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
    const hasSceneForest = this.nearBatches.length > 0 || this.midBatches.length > 0;

    if (!hasExplicit && !hasSceneForest) {
      this.mesh.visible = snowTime < this.lastExpiry;
      return;
    }

    const speed = Math.hypot(riderVel.x, riderVel.z);
    if (!this.hasPrevRider || this.prevRiderPos.distanceToSquared(riderPos) > 25) {
      this.prevRiderPos.copy(riderPos);
      this.hasPrevRider = true;
    }

    // -------------------------------------------------------------------------
    // 1. RIDER-PASS TREE SHEDDING (swept segment check -> identical at 30/60/120 Hz!)
    // -------------------------------------------------------------------------
    if (skiModeActive && speed > 2.1) {
      const ax = this.prevRiderPos.x;
      const az = this.prevRiderPos.z;
      const bx = riderPos.x;
      const bz = riderPos.z;
      const mobileScale = this.mobilePerf ? 0.42 : 1.0;

      if (hasExplicit) {
        const tArr = this.explicitTrees!;
        const nTrees = Math.floor(tArr.length / 6);
        for (let t = 0; t < nTrees; t++) {
          const o = t * 6;
          const tx = tArr[o];
          const ty = tArr[o + 1];
          const tz = tArr[o + 2];
          const crownR = tArr[o + 3];
          const treeH = tArr[o + 4];
          const snowLoad = tArr[o + 5];
          if (snowLoad < 0.16) continue;

          const trigR = crownR + 1.85 + Math.min(1.6, speed * 0.075);
          const d2 = CanopySnowfall.segmentDistSqXZ(ax, az, bx, bz, tx, tz);
          if (d2 > trigR * trigR) continue;

          const slot = this.treeHashSlot(tx, tz);
          if (snowTime < this.treeCooldownUntil[slot]) continue;
          this.treeCooldownUntil[slot] = snowTime + 3.4;

          const prox = 1 - Math.sqrt(d2) / trigR;
          const count = Math.max(4, Math.round((10 + 14 * snowLoad * (0.5 + 0.5 * prox)) * mobileScale));
          const toRiderLen = Math.max(0.1, Math.hypot(bx - tx, bz - tz));
          this.spawnBoughBurst(
            tx,
            ty,
            tz,
            crownR,
            treeH,
            snowLoad,
            count,
            0.20,
            0.66,
            (bx - tx) / toRiderLen,
            (bz - tz) / toRiderLen,
            snowTime
          );
          this.totalRiderBursts++;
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
            const snowLoad = metaArr ? metaArr[idx * 4 + 1] : 0.65;
            if (snowLoad < 0.16) continue;
            const m16 = idx * 16;
            const tx = mArr[m16 + 12];
            const ty = mArr[m16 + 13];
            const tz = mArr[m16 + 14];
            const scaleXZ = Math.hypot(mArr[m16], mArr[m16 + 2]);
            const scaleY = Math.abs(mArr[m16 + 5]);
            const crownR = Math.max(1.1, 1.95 * scaleXZ);
            const treeH = Math.max(4.5, 11.2 * scaleY);

            const trigR = crownR + 1.85 + Math.min(1.6, speed * 0.075);
            const d2 = CanopySnowfall.segmentDistSqXZ(ax, az, bx, bz, tx, tz);
            if (d2 > trigR * trigR) continue;

            const slot = this.treeHashSlot(tx, tz);
            if (snowTime < this.treeCooldownUntil[slot]) continue;
            this.treeCooldownUntil[slot] = snowTime + 3.4;

            const prox = 1 - Math.sqrt(d2) / trigR;
            const burstN = Math.max(4, Math.round((10 + 14 * snowLoad * (0.5 + 0.5 * prox)) * mobileScale));
            const toRiderLen = Math.max(0.1, Math.hypot(bx - tx, bz - tz));
            this.spawnBoughBurst(
              tx,
              ty,
              tz,
              crownR,
              treeH,
              snowLoad,
              burstN,
              0.20,
              0.66,
              (bx - tx) / toRiderLen,
              (bz - tz) / toRiderLen,
              snowTime
            );
            this.totalRiderBursts++;
          }
        }
      }
    }
    this.prevRiderPos.copy(riderPos);

    // -------------------------------------------------------------------------
    // 2. WIND-GUST CANOPY SHEDDING (synchronized to ForestSystem wind wave!)
    // -------------------------------------------------------------------------
    const wind = this.uniforms.uWindVec.value;
    const windSpeed = Math.hypot(wind.x, wind.z);
    const gustDrive = THREE.MathUtils.smoothstep(windSpeed, 2.4, 12.5);
    if (gustDrive > 0.02) {
      const probesPerSec = (10 + 36 * gustDrive) * (this.mobilePerf ? 0.5 : 1.0);
      this.gustBudgetAcc += safeDt * probesPerSec;
      const probeTicks = Math.min(12, Math.floor(this.gustBudgetAcc));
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
          crownR = tArr[o + 3];
          treeH = tArr[o + 4];
          snowLoad = tArr[o + 5];
          phase = ((idx * 0.6180339887) % 1);
          found = true;
        } else {
          const totalBatches = this.nearBatches.length + this.midBatches.length;
          if (totalBatches > 0) {
            const bIdx = cursor % totalBatches;
            const batch =
              bIdx < this.nearBatches.length
                ? this.nearBatches[bIdx]
                : this.midBatches[bIdx - this.nearBatches.length];
            if (batch.visible && batch.count > 0) {
              const instIdx = Math.floor(cursor / totalBatches) % batch.count;
              const mArr = batch.instanceMatrix.array as Float32Array;
              const m16 = instIdx * 16;
              tx = mArr[m16 + 12];
              ty = mArr[m16 + 13];
              tz = mArr[m16 + 14];
              const dx = tx - cameraPos.x;
              const dz = tz - cameraPos.z;
              if (dx * dx + dz * dz <= 62 * 62) {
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

        // Exact travelling wind-gust wave used by ForestSystem TREE_VERT_DEFORM!
        const gustWave = Math.sin(snowTime * 0.92 + tx * 0.044 + tz * 0.036 + phase * 6.2831853);
        const threshold = THREE.MathUtils.lerp(0.84, 0.56, gustDrive);
        if (gustWave < threshold) continue;

        const slot = this.treeHashSlot(tx, tz);
        if (snowTime < this.treeCooldownUntil[slot]) continue;
        this.treeCooldownUntil[slot] = snowTime + THREE.MathUtils.lerp(5.2, 2.6, gustDrive);

        const burstN = Math.max(3, Math.round((7 + 11 * snowLoad * gustDrive) * mobileScale));
        this.spawnBoughBurst(
          tx,
          ty,
          tz,
          crownR,
          treeH,
          snowLoad,
          burstN,
          0.42,
          0.88,
          windDirX,
          windDirZ,
          snowTime
        );
        this.totalGustBursts++;
      }
    }

    // Flush partial buffer update range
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
    this.mesh.visible = active;
    this.geo.instanceCount = active ? this.capacity : 0;
  }
}
