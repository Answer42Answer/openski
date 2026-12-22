import * as THREE from 'three';
import type { RideStyle } from '../types';
import type { TerrainField } from './TerrainField';
import { looseSnow } from './SnowImprint';
import {
  AIRBORNE_SNOW_FRAG_SHADER,
  AIRBORNE_SNOW_VERT_PARS,
  buildTrimmedHexQuad,
  buildUnitQuad,
  createUpdateRangePool,
  packSlopeXZ,
  pushPooledUpdateRange,
  type AirborneSnowUniforms,
} from './SprayLighting';
import {
  DRAG_CLUMP,
  DRAG_GRAIN,
  DRAG_MIST,
  DRAG_POWDER_WAVE,
  DRAG_SHEET_PUFF,
  GRAVITY_CLUMP,
  GRAVITY_GRAIN,
  GRAVITY_MIST,
  GRAVITY_POWDER_WAVE,
  GRAVITY_SHEET_PUFF,
  SPRAY_KIND_CHIP,
  SPRAY_KIND_CLUMP,
  SPRAY_KIND_FILAMENT,
  SPRAY_KIND_GRAIN,
  SPRAY_KIND_MIST,
  SPRAY_KIND_POWDER_WAVE,
  SPRAY_KIND_SHEET_PUFF,
  SprayEmitter,
  type RiderContactDynamics,
  type SprayBudgetAllocator,
  type SprayDiagnostics,
  type SpraySpawnSink,
} from './SprayEmitter';

export {
  SPRAY_KIND_CHIP,
  SPRAY_KIND_CLUMP,
  SPRAY_KIND_FILAMENT,
  SPRAY_KIND_GRAIN,
  SPRAY_KIND_MIST,
  SPRAY_KIND_POWDER_WAVE,
  SPRAY_KIND_SHEET_PUFF,
  type RiderContactDynamics,
  type SprayBudgetAllocator,
  type SprayDiagnostics,
};

export const PLAYER_SPRAY_CAP = 1800;
const NPC_GRAIN_CAP_DESKTOP = 360;
const NPC_GRAIN_CAP_MOBILE = 120;

export const PLAYER_MIST_CAP_DESKTOP = 520;
const PLAYER_MIST_CAP_MOBILE = 168;
const NPC_MIST_CAP_DESKTOP = 64;
const NPC_MIST_CAP_MOBILE = 24;

/** Maximum velocity-stretch ratio permitted on any snow sprite (strictly <= 2.0x). */
export const MAX_VELOCITY_STRETCH = 1.80;

/**
 * Dual-pass instanced discrete snow sprite renderer (`SprayVolume`):
 *   - `grainMesh` (`SprayGrains`): 4-vertex unit quads for 1.8–12 cm fine grains & sparse jagged clumps.
 *   - `mistMesh`  (`SprayMist`):   6-vertex trimmed hex quads for cohesive sheet puffs, thick fluffy
 *                                  powder bow-waves / hanging turn waves, and soft trailing clouds.
 *
 * All per-instance attributes use `THREE.InstancedInterleavedBuffer` (meshPerAttribute = 1).
 * Zero ribbons, zero radial fans, zero large polygons, zero per-frame heap allocations.
 */
export class SprayVolume implements SpraySpawnSink {
  public readonly grainMesh: THREE.Mesh;
  public readonly mistMesh: THREE.Mesh;

  /** Player + NPC grain/clump instanced buffer (stride 10, slots 0..1799 = player, 1800..end = NPC). */
  public readonly particles: THREE.InstancedInterleavedBuffer;
  public readonly mistBuffer: THREE.InstancedInterleavedBuffer;
  public playerCursor = 0;
  public mistPlayerCursor = 0;

  private readonly emitter: SprayEmitter;
  private readonly grainNpcCap: number;
  private readonly grainTotalCap: number;
  private readonly mistPlayerCap: number;
  private readonly mistNpcCap: number;
  private readonly mistTotalCap: number;

  private grainNpcCursor = 0;
  private grainNpcHighWater = 0;
  private grainPlayerUpload = 0;
  private grainNpcUpload = 0;
  private grainHighWater = 0;
  private lastPlayerGrainExpiry = 0;
  private lastGrainExpiry = 0;
  private lastNpcGrainExpiry = 0;

  private mistNpcCursor = 0;
  private mistNpcHighWater = 0;
  private mistPlayerUpload = 0;
  private mistNpcUpload = 0;
  private mistHighWater = 0;
  private lastPlayerMistExpiry = 0;
  private lastMistExpiry = 0;
  private lastNpcMistExpiry = 0;

  private readonly grainGeo: THREE.InstancedBufferGeometry;
  private readonly mistGeo: THREE.InstancedBufferGeometry;
  private readonly grainMat: THREE.ShaderMaterial;
  private readonly mistMat: THREE.ShaderMaterial;

  private readonly grainRangePool = createUpdateRangePool(4);
  private readonly mistRangePool = createUpdateRangePool(4);

  private npcRngState = 0x243f6a88;
  private readonly guestCarry = new Float32Array(3);
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();

  private warmupSavedGrainVisible = false;
  private warmupSavedMistVisible = false;
  private warmupSavedGrainCount = 0;
  private warmupSavedMistCount = 0;

  constructor(
    private readonly terrain: TerrainField,
    private readonly uniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.emitter = new SprayEmitter(terrain, mobilePerf);

    this.grainNpcCap = mobilePerf ? NPC_GRAIN_CAP_MOBILE : NPC_GRAIN_CAP_DESKTOP;
    this.grainTotalCap = PLAYER_SPRAY_CAP + this.grainNpcCap;
    this.particles = new THREE.InstancedInterleavedBuffer(
      new Float32Array(this.grainTotalCap * 10),
      10
    ).setUsage(THREE.DynamicDrawUsage);

    this.mistPlayerCap = mobilePerf ? PLAYER_MIST_CAP_MOBILE : PLAYER_MIST_CAP_DESKTOP;
    this.mistNpcCap = mobilePerf ? NPC_MIST_CAP_MOBILE : NPC_MIST_CAP_DESKTOP;
    this.mistTotalCap = this.mistPlayerCap + this.mistNpcCap;
    this.mistBuffer = new THREE.InstancedInterleavedBuffer(
      new Float32Array(this.mistTotalCap * 10),
      10
    ).setUsage(THREE.DynamicDrawUsage);

    const defines: Record<string, string> = {};
    if (terrain.snowDepth) defines.USE_SNOW_SHADOW = '1';
    if (mobilePerf) defines.SNOW_MOBILE_VFX = '1';

    // 1. Grains & Sparse Clumps (1.8–12 cm) — 4-vertex unit quad for fewest VS calls
    const quad = buildUnitQuad();
    this.grainGeo = new THREE.InstancedBufferGeometry();
    this.grainGeo.setAttribute('position', new THREE.BufferAttribute(quad.positions, 3));
    this.grainGeo.setIndex(new THREE.BufferAttribute(quad.indices, 1));
    this.grainGeo.setAttribute('iOrigin', new THREE.InterleavedBufferAttribute(this.particles, 3, 0));
    this.grainGeo.setAttribute('iVelocity', new THREE.InterleavedBufferAttribute(this.particles, 3, 3));
    this.grainGeo.setAttribute('iSizeKind', new THREE.InterleavedBufferAttribute(this.particles, 1, 6));
    this.grainGeo.setAttribute('iBirth', new THREE.InterleavedBufferAttribute(this.particles, 1, 7));
    this.grainGeo.setAttribute('iLife', new THREE.InterleavedBufferAttribute(this.particles, 1, 8));
    this.grainGeo.setAttribute('iSlopePack', new THREE.InterleavedBufferAttribute(this.particles, 1, 9));
    this.grainGeo.instanceCount = 0;

    this.grainMat = new THREE.ShaderMaterial({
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
          vAlpha = 0.0;
          vAtlasUv = vec2(0.0);
          vSunInQuad = vec2(0.0, 1.0);
          vLitColor = vec3(0.0);
          vShadeColor = vec3(0.0);
          vBacklitGlow = vec3(0.0);
          vQuadShade = 0.0;
          vCoreBoost = 0.0;

          float age = uSnowTime - iBirth;
          if (iLife <= 0.001 || age < 0.0 || age >= iLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float kind = floor(iSizeKind * 0.0625 + 0.0001);
          float radius = clamp(iSizeKind - kind * 16.0, 0.009, 0.060);
          float t = age / iLife;
          float seed = fract(iLife * 137.31 + radius * 293.7 + dot(iOrigin.xz, vec2(12.9898, 78.233)));
          float seed2 = fract(seed * 41.73 + iBirth * 1.19);
          vec2 slopeXZ = unpackSlopeXZ(iSlopePack);
          float groundY0 = iOrigin.y - 0.022;

          float isClump = step(0.5, kind) * (1.0 - step(1.5, kind));
          float isChip = step(1.5, kind);

          float drag = isClump > 0.5 ? (${DRAG_CLUMP.toFixed(2)} + 0.24 * seed)
                     : isChip > 0.5  ? (1.50 + 0.30 * seed)
                     : (${DRAG_GRAIN.toFixed(2)} + 0.42 * seed);
          float g = ${GRAVITY_GRAIN.toFixed(2)};

          float simAge = age;
          float settled = 0.0;
          float bounceLift = 0.0;

          if (isClump > 0.5) {
            float vSlope = dot(iVelocity.xz, slopeXZ);
            float vRelY = max(0.25, iVelocity.y - vSlope);
            float tFlight = max(0.12, (2.0 * vRelY) / (g + 0.55 * drag * vRelY));
            float tEnd = tFlight * 1.20;
            if (age >= tEnd) {
              simAge = tEnd;
              settled = 1.0;
            } else if (age > tFlight) {
              float sB = (age - tFlight) / max(0.04, tFlight * 0.20);
              bounceLift = max(0.0, 4.0 * sB * (1.0 - sB) * vRelY * 0.045);
            }
          }

          float att = exp(-drag * simAge);
          float run = (1.0 - att) / drag;
          float windLag = max(0.0, simAge - run);
          float gOverK = g / drag;

          vec3 travel = vec3(
            iVelocity.x * run + uWindVec.x * windLag * mix(0.24, 0.08, isClump),
            (iVelocity.y + gOverK) * run - gOverK * simAge + bounceLift,
            iVelocity.z * run + uWindVec.z * windLag * mix(0.24, 0.08, isClump)
          );

          vec3 centerPos = iOrigin + travel;
          float bedY = groundY0 + dot(centerPos.xz - iOrigin.xz, slopeXZ);
          float minY = bedY + mix(0.012, 0.014 + 0.12 * radius, isClump);
          if (centerPos.y < minY) {
            centerPos.y = minY;
            if (isClump > 0.5 && age > 0.16) settled = 1.0;
          }

          vec3 eyeVec = centerPos - cameraPosition;
          float camDist = length(eyeVec);
          if (camDist < 0.55 || camDist > 115.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          float effRadius = min(radius * mix(1.06, 0.86, t), max(0.010, camDist * 0.028));
          // Keep sparkling fine crystals crisp at 5.5 m chase camera without mip-vanishing
          if (isChip > 0.5) {
            effRadius = max(effRadius, min(0.022, camDist * 0.0022));
          }
          float form = smoothstep(0.0, 0.010, age);
          float decay = isClump > 0.5
            ? (1.0 - smoothstep(0.55, 1.0, t))
            : (1.0 - smoothstep(0.32, 1.0, t));
          float lensFade = smoothstep(0.55, 1.35, camDist);
          float baseOp = isClump > 0.5 ? mix(0.90, 0.48, settled) : (0.86 + 0.14 * seed);

          float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
          float pxSize = (2.0 * effRadius * focal) / max(1.0, camDist);
          float pxGate = smoothstep(0.42, 1.55, pxSize);

          float alpha = form * decay * lensFade * baseOp * pxGate;
          if (alpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          // Early view-space frustum cull BEFORE lighting & texture lookups
          vec4 mvCenter = viewMatrix * vec4(centerPos, 1.0);
          if (mvCenter.z > effRadius + 0.15) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          vec3 camFwd = eyeVec / camDist;
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

          vec3 instVel = vec3(
            iVelocity.x * att,
            (iVelocity.y + gOverK) * att - gOverK,
            iVelocity.z * att
          );

          vec3 axisU;
          vec3 axisV;
          float stretchU = 1.0;
          if (settled > 0.5) {
            float yaw = seed * 6.283185;
            float cs = cos(yaw), sn = sin(yaw);
            axisU = camRight * cs + camUp * sn;
            axisV = -camRight * sn + camUp * cs;
            stretchU = 1.12;
          } else {
            vec3 projVel = instVel - camFwd * dot(instVel, camFwd);
            float vLen = length(projVel);
            float spinRate = isClump > 0.5 ? (4.5 + 6.5 * seed) : (2.0 + 3.5 * seed);
            float rotAng = seed2 * 6.283185 + age * spinRate * (seed > 0.5 ? 1.0 : -1.0);
            if (isClump < 0.5 && vLen > 1.5) {
              axisU = projVel / vLen;
              axisV = normalize(cross(camFwd, axisU));
              stretchU = clamp(1.0 + (vLen - 1.5) * 0.072, 1.0, ${MAX_VELOCITY_STRETCH.toFixed(2)});
            } else {
              float cs = cos(rotAng), sn = sin(rotAng);
              axisU = camRight * cs + camUp * sn;
              axisV = -camRight * sn + camUp * cs;
              stretchU = isClump > 0.5 ? clamp(1.0 + vLen * 0.028, 1.0, 1.24) : 1.08;
            }
          }

          vec3 wp = centerPos
            + axisU * (position.x * effRadius * 2.0 * stretchU)
            + axisV * (position.y * effRadius * 2.0);

          float tileIdx = (isClump > 0.5 ? 4.0 : 0.0) + floor(seed2 * 3.999);
          float flipX = seed > 0.5 ? 1.0 : -1.0;
          float flipY = fract(seed * 13.7) > 0.5 ? 1.0 : -1.0;
          vAtlasUv = snowAtlasUv(position.xy, tileIdx, flipX, flipY);
          vAlpha = alpha;

          // Elevated fine grains breaking off crests catch open zenith skylight cleanly in shade
          float hAbove = max(0.0, centerPos.y - bedY);
          float crestSky = 0.52 * smoothstep(0.36, 1.12, hAbove);
          float useShadow = camDist < 14.0 ? 1.0 : 0.0;
          float sunVis;
          computeSnowVertexLight(
            centerPos,
            camDist,
            isChip > 0.5 ? 1.65 : (isClump > 0.5 ? 0.90 : 1.32),
            crestSky,
            useShadow,
            vLitColor,
            vShadeColor,
            vBacklitGlow,
            sunVis
          );
          // Tumbling facet sun-glint sparkle on breaking snow grains & crystals (zero FS overhead)
          if (sunVis > 0.04 && uNightFactor < 0.70 && isClump < 0.5) {
            float gPhase = uSnowTime * (9.5 + 11.5 * seed) + seed2 * 6.283185;
            vec3 facetN = normalize(vec3(sin(gPhase) * cos(gPhase * 0.73), cos(gPhase), sin(gPhase) * sin(gPhase * 0.73)));
            vec3 halfV = normalize(uSunDir - camFwd);
            float spec = pow(smoothstep(0.74, 0.994, abs(dot(facetN, halfV))), 2.2);
            float glint = spec * (isChip > 0.5 ? 1.35 : 0.42) * sunVis * (1.0 - uNightFactor);
            vLitColor = min(vec3(8.0), vLitColor + uSunColor * (uSunIntensity * 0.15 * glint));
            vBacklitGlow = min(vec3(6.0), vBacklitGlow + uSunColor * (uSunIntensity * 0.12 * glint));
          }
          vec3 domLight = normalize(mix(vec3(0.0, 1.0, 0.0), uSunDir, clamp(sunVis * (1.0 - uNightFactor) * 1.15, 0.0, 0.85)));
          vSunInQuad = normalize(vec2(dot(domLight, axisU) * flipX, dot(domLight, axisV) * flipY) + vec2(0.0, 0.22 * flipY));
          float quadUp = dot(axisU * position.x + axisV * position.y, vec3(0.0, 1.0, 0.0));
          vQuadShade = clamp(quadUp * 0.45 + 0.22 * smoothstep(0.38, 1.18, hAbove), -0.35, 0.48);
          vCoreBoost = 0.0;

          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: AIRBORNE_SNOW_FRAG_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.grainMesh = new THREE.Mesh(this.grainGeo, this.grainMat);
    this.grainMesh.name = 'SprayGrains';
    this.grainMesh.frustumCulled = false;
    this.grainMesh.visible = false;
    this.grainMesh.renderOrder = 13;

    // 2. Cohesive Sheet Puffs (kind 3) + Soft Trailing Cloud / Mist (kind 4) + Fluffy Powder Waves (kind 5)
    const hex = buildTrimmedHexQuad();
    this.mistGeo = new THREE.InstancedBufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(hex.positions, 3));
    this.mistGeo.setIndex(new THREE.BufferAttribute(hex.indices, 1));
    this.mistGeo.setAttribute('iOrigin', new THREE.InterleavedBufferAttribute(this.mistBuffer, 3, 0));
    this.mistGeo.setAttribute('iVelocity', new THREE.InterleavedBufferAttribute(this.mistBuffer, 3, 3));
    this.mistGeo.setAttribute('iSizeKind', new THREE.InterleavedBufferAttribute(this.mistBuffer, 1, 6));
    this.mistGeo.setAttribute('iBirth', new THREE.InterleavedBufferAttribute(this.mistBuffer, 1, 7));
    this.mistGeo.setAttribute('iLife', new THREE.InterleavedBufferAttribute(this.mistBuffer, 1, 8));
    this.mistGeo.setAttribute('iSlopePack', new THREE.InterleavedBufferAttribute(this.mistBuffer, 1, 9));
    this.mistGeo.instanceCount = 0;

    this.mistMat = new THREE.ShaderMaterial({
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
          vAlpha = 0.0;
          vAtlasUv = vec2(0.0);
          vSunInQuad = vec2(0.0, 1.0);
          vLitColor = vec3(0.0);
          vShadeColor = vec3(0.0);
          vBacklitGlow = vec3(0.0);
          vQuadShade = 0.0;
          vCoreBoost = 0.0;

          float age = uSnowTime - iBirth;
          if (iLife <= 0.001 || age < 0.0 || age >= iLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float kind = floor(iSizeKind * 0.0625 + 0.0001);
          float baseR = clamp(iSizeKind - kind * 16.0, 0.09, 0.38);
          float isSheetPuff = 1.0 - step(3.5, kind);
          float isPowderWave = step(4.5, kind);

          float t = age / iLife;
          float seed = fract(iLife * 113.7 + baseR * 179.3 + dot(iOrigin.xz, vec2(19.13, 53.71)));
          float seed2 = fract(seed * 31.7 + iBirth * 0.73);
          vec2 slopeXZ = unpackSlopeXZ(iSlopePack);
          float groundY0 = iOrigin.y - (isSheetPuff > 0.5 ? 0.045 : isPowderWave > 0.5 ? 0.065 : 0.12);

          float drag = isSheetPuff > 0.5
            ? (${DRAG_SHEET_PUFF.toFixed(2)} + 0.35 * seed)
            : isPowderWave > 0.5
              ? (${DRAG_POWDER_WAVE.toFixed(2)} + 0.32 * seed)
              : (${DRAG_MIST.toFixed(2)} + 0.42 * seed);
          float g = isSheetPuff > 0.5
            ? ${GRAVITY_SHEET_PUFF.toFixed(2)}
            : isPowderWave > 0.5
              ? ${GRAVITY_POWDER_WAVE.toFixed(2)}
              : ${GRAVITY_MIST.toFixed(2)};

          float att = exp(-drag * age);
          float run = (1.0 - att) / drag;
          float windLag = max(0.0, age - run);
          float gOverK = g / drag;

          // Aerodynamic curl: piste sheets break cleanly; powder waves arch outward & curl back at crest
          float ph = seed * 6.283185 + dot(iOrigin.xz, vec2(1.4, -1.2));
          float curlAmp = isSheetPuff > 0.5
            ? (0.11 * smoothstep(0.18, 0.95, t))
            : isPowderWave > 0.5
              ? (0.14 * smoothstep(0.18, 0.95, t))
              : (0.24 * min(age, 1.4));
          vec2 curl = vec2(sin(3.0 * age + ph), cos(2.6 * age + ph * 1.15)) * curlAmp;

          // Outward curling lip on powder wave crest (arches out & curls over as it climbs past t=0.14)
          vec2 crestArch = vec2(0.0);
          if (isPowderWave > 0.5) {
            float hLen = length(iVelocity.xz);
            if (hLen > 0.25) {
              crestArch = (iVelocity.xz / hLen) * (0.24 * smoothstep(0.14, 0.80, t));
            }
          }

          float windCouple = isSheetPuff > 0.5 ? 0.28 : isPowderWave > 0.5 ? 0.45 : 0.78;
          float buoyLift = isSheetPuff > 0.5 ? 0.0 : isPowderWave > 0.5 ? 0.10 : 0.12;

          vec3 travel = vec3(
            iVelocity.x * run + uWindVec.x * windLag * windCouple + curl.x + crestArch.x,
            (iVelocity.y + gOverK) * run - gOverK * age + buoyLift * smoothstep(0.0, 0.65, t),
            iVelocity.z * run + uWindVec.z * windLag * windCouple + curl.y + crestArch.y
          );

          vec3 centerPos = iOrigin + travel;
          float bedY = groundY0 + dot(centerPos.xz - iOrigin.xz, slopeXZ);
          float floorFrac = isSheetPuff > 0.5 ? 0.26 : isPowderWave > 0.5 ? 0.30 : 0.44;
          centerPos.y = max(bedY + baseR * floorFrac, centerPos.y);

          vec3 eyeVec = centerPos - cameraPosition;
          float camDist = length(eyeVec);
          if (camDist < 0.70 || camDist > 135.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          float form = isSheetPuff > 0.5
            ? smoothstep(0.0, 0.016, age)
            : isPowderWave > 0.5
              ? smoothstep(0.0, 0.022, age)
              : smoothstep(0.0, 0.085, age);
          // Piste sheet holds brightest & densest right at the loaded edge, then thins cleanly into grains;
          // Powder wave hangs thick through t=0..0.46, then feathers softly so aging wisps never look like marbles.
          float decay = isSheetPuff > 0.5
            ? (1.0 - smoothstep(0.22, 1.0, t)) * (1.0 - 0.30 * t)
            : isPowderWave > 0.5
              ? (1.0 - smoothstep(0.44, 1.0, t)) * (1.0 - 0.14 * t)
              : (1.0 - smoothstep(0.28, 1.0, t)) * (1.0 - 0.22 * t);
          float lensFade = (isPowderWave > 0.5 || isSheetPuff > 0.5)
            ? smoothstep(0.70, 1.55, camDist)
            : smoothstep(1.15, 2.35, camDist);
          float bedFade = isSheetPuff > 0.5
            ? smoothstep(-0.02, 0.035, centerPos.y - bedY)
            : isPowderWave > 0.5
              ? smoothstep(-0.02, 0.05, centerPos.y - bedY)
              : smoothstep(-0.01, 0.08, centerPos.y - bedY);
          // Brightest right at the loaded edge on piste carve sheets (0.84 -> 0.32); dense torn powder wave root
          float baseOp = isSheetPuff > 0.5
            ? (mix(0.84, 0.30, smoothstep(0.14, 0.72, t)) * (0.88 + 0.12 * seed))
            : isPowderWave > 0.5
              ? (mix(0.92, 0.52, smoothstep(0.24, 0.80, t)) * (0.90 + 0.10 * seed))
              : (0.30 + 0.16 * seed);

          float alpha = form * decay * lensFade * bedFade * baseOp;
          if (alpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          // Compact bright root off the edge expanding cleanly into torn breaking sheet / billowing crest
          float radius = isSheetPuff > 0.5
            ? min(0.30, baseR * (0.78 + 0.64 * smoothstep(0.0, 0.88, t)))
            : isPowderWave > 0.5
              ? min(0.54, baseR * (0.78 + 1.02 * smoothstep(0.0, 0.88, t)))
              : min(0.60, baseR * (0.86 + 0.92 * smoothstep(0.0, 0.92, t)));
          float screenCap = isSheetPuff > 0.5 ? 0.072 : isPowderWave > 0.5 ? 0.130 : 0.120;
          radius = min(radius, max(0.06, camDist * screenCap));

          // Early view-space frustum cull BEFORE lighting & texture lookups
          vec4 mvCenter = viewMatrix * vec4(centerPos, 1.0);
          if (mvCenter.z > radius * 1.4 + 0.25) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 camFwd = eyeVec / camDist;

          vec3 axisU;
          vec3 axisV;
          float aspect;
          if (isSheetPuff > 0.5 || isPowderWave > 0.5) {
            // Keep torn flow-aligned elongation along the breaking trajectory (never reverting to round 1:1 balls!)
            vec3 instVel = vec3(iVelocity.x * att, (iVelocity.y + gOverK) * att - gOverK, iVelocity.z * att);
            vec3 proj = instVel - camFwd * dot(instVel, camFwd);
            float pLen = length(proj);
            float flowBlend = isSheetPuff > 0.5 ? 1.0 : mix(0.92, 0.48, smoothstep(0.16, 0.82, t));
            if (pLen > 0.45) {
              vec3 flowU = proj / pLen;
              float spin = seed2 * 6.283185 + (seed - 0.5) * 0.55 * age;
              vec3 spinU = camRight * cos(spin) + camUp * sin(spin);
              axisU = normalize(mix(spinU, flowU, flowBlend));
              axisV = normalize(cross(camFwd, axisU));
              aspect = isSheetPuff > 0.5
                ? clamp(1.18 + pLen * 0.062, 1.18, ${MAX_VELOCITY_STRETCH.toFixed(2)})
                : clamp(1.26 + 0.24 * seed + pLen * 0.032 * flowBlend, 1.24, 1.72);
            } else {
              float spin = seed2 * 6.283185 + (seed - 0.5) * 0.55 * age;
              float cs = cos(spin), sn = sin(spin);
              axisU = camRight * cs + camUp * sn;
              axisV = -camRight * sn + camUp * cs;
              aspect = 1.28 + 0.24 * seed;
            }
          } else {
            float spin = seed2 * 6.283185 + (seed - 0.5) * 0.85 * age;
            float cs = cos(spin), sn = sin(spin);
            axisU = camRight * cs + camUp * sn;
            axisV = -camRight * sn + camUp * cs;
            aspect = 1.32 + 0.30 * seed;
          }

          vec3 wp = centerPos
            + axisU * (position.x * radius * 2.0 * aspect)
            + axisV * (position.y * radius * 2.0);

          // Row 2: torn multi-lobe breaking snow sheets & waves;
          // Row 3: shredded wispy outer powder veils & lingering snow clouds
          float tileIdx = isSheetPuff > 0.5
            ? ((seed > 0.72 ? 12.0 : 8.0) + floor(seed2 * 3.999))
            : isPowderWave > 0.5
              ? ((seed > 0.62 ? 12.0 : 8.0) + floor(seed2 * 3.999))
              : (12.0 + floor(seed2 * 3.999));
          float flipX = seed > 0.5 ? 1.0 : -1.0;
          float flipY = fract(seed * 9.3) > 0.5 ? 1.0 : -1.0;
          vAtlasUv = snowAtlasUv(position.xy, tileIdx, flipX, flipY);
          vAlpha = alpha;

          float hAbove = max(0.0, centerPos.y - bedY);
          float waveHeight01 = smoothstep(0.06, 0.98, hAbove);
          float powderMode = isPowderWave > 0.5 ? 1.0 : (isSheetPuff > 0.5 ? 0.16 : 0.44);
          float sunVis;
          computeSnowVertexLight(
            centerPos,
            camDist,
            isSheetPuff > 0.5 ? 1.55 : isPowderWave > 0.5 ? 1.55 : 1.50,
            powderMode,
            1.0,
            vLitColor,
            vShadeColor,
            vBacklitGlow,
            sunVis
          );

          // Brightest freshly sheared aerated snow right at the loaded steel edge (strictly shadow-gated)
          if (isSheetPuff > 0.5 && sunVis > 0.02) {
            float edgeFresh = (1.0 - smoothstep(0.0, 0.42, t)) * sunVis * (1.0 - uNightFactor);
            vLitColor = min(vec3(8.0), vLitColor * (1.0 + 0.24 * edgeFresh));
          }

          // In mountain shade (sunVis == 0), overhead zenith sky (0,1,0) is the dominant light source!
          vec3 domLight = normalize(mix(vec3(0.0, 1.0, 0.0), uSunDir, clamp(sunVis * (1.0 - uNightFactor) * 1.15, 0.0, 0.85)));
          vSunInQuad = normalize(vec2(dot(domLight, axisU) * flipX, dot(domLight, axisV) * flipY) + vec2(0.0, 0.25 * flipY));

          // Macro self-shadowing: underside belly stays shaded while upper crest catches zenith skylight;
          // keep per-quad shading gentle so individual powder quads blend as one torn wave (never separate spheres!)
          float quadUp = dot(axisU * position.x + axisV * position.y, vec3(0.0, 1.0, 0.0));
          if (isPowderWave > 0.5) {
            float crestLift = mix(-0.26, 0.36, waveHeight01);
            vQuadShade = clamp(quadUp * 0.50 + crestLift, -0.58, 0.58);
            vCoreBoost = mix(0.58, 0.0, smoothstep(0.16, 0.56, t));
          } else if (isSheetPuff > 0.5) {
            vQuadShade = clamp(quadUp * 0.46 + mix(-0.14, 0.24, 1.0 - t), -0.34, 0.40);
            vCoreBoost = 0.36 * (1.0 - smoothstep(0.0, 0.55, t));
          } else {
            vQuadShade = clamp(quadUp * 0.42 + mix(-0.12, 0.18, waveHeight01), -0.38, 0.38);
            vCoreBoost = 0.0;
          }

          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: AIRBORNE_SNOW_FRAG_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mistMesh = new THREE.Mesh(this.mistGeo, this.mistMat);
    this.mistMesh.name = 'SprayMist';
    this.mistMesh.frustumCulled = false;
    this.mistMesh.visible = false;
    this.mistMesh.renderOrder = 12;
  }

  public get diagnostics(): SprayDiagnostics {
    return this.emitter.diagnostics;
  }

  private sampleBaseHeight(x: number, z: number): number {
    return this.terrain.getBaseHeight
      ? this.terrain.getBaseHeight(x, z)
      : this.terrain.getHeight(x, z);
  }

  private nextNpcRand(): number {
    this.npcRngState = (Math.imul(this.npcRngState, 1664525) + 1013904223) >>> 0;
    return this.npcRngState / 4294967296;
  }

  public beginWarmup(): void {
    this.warmupSavedGrainVisible = this.grainMesh.visible;
    this.warmupSavedMistVisible = this.mistMesh.visible;
    this.warmupSavedGrainCount = this.grainGeo.instanceCount;
    this.warmupSavedMistCount = this.mistGeo.instanceCount;

    this.particles.clearUpdateRanges();
    this.particles.needsUpdate = true;
    this.mistBuffer.clearUpdateRanges();
    this.mistBuffer.needsUpdate = true;

    this.grainMesh.visible = true;
    this.mistMesh.visible = true;
    this.grainGeo.instanceCount = Math.max(1, this.warmupSavedGrainCount);
    this.mistGeo.instanceCount = Math.max(1, this.warmupSavedMistCount);
  }

  public endWarmup(): void {
    this.grainMesh.visible = this.warmupSavedGrainVisible;
    this.mistMesh.visible = this.warmupSavedMistVisible;
    this.grainGeo.instanceCount = this.warmupSavedGrainCount;
    this.mistGeo.instanceCount = this.warmupSavedMistCount;
  }

  public reset(): void {
    this.emitter.reset();
    this.guestCarry.fill(0);
    this.npcRngState = 0x243f6a88;

    this.playerCursor = 0;
    this.grainNpcCursor = 0;
    this.grainNpcHighWater = 0;
    this.grainPlayerUpload = 0;
    this.grainNpcUpload = 0;
    this.grainHighWater = 0;
    this.lastPlayerGrainExpiry = 0;
    this.lastGrainExpiry = 0;
    this.lastNpcGrainExpiry = 0;
    (this.particles.array as Float32Array).fill(0);
    this.particles.clearUpdateRanges();
    pushPooledUpdateRange(this.particles, this.grainRangePool, 0, this.particles.array.length);
    this.grainGeo.instanceCount = 0;
    this.grainMesh.visible = false;

    this.mistPlayerCursor = 0;
    this.mistNpcCursor = 0;
    this.mistNpcHighWater = 0;
    this.mistPlayerUpload = 0;
    this.mistNpcUpload = 0;
    this.mistHighWater = 0;
    this.lastPlayerMistExpiry = 0;
    this.lastMistExpiry = 0;
    this.lastNpcMistExpiry = 0;
    (this.mistBuffer.array as Float32Array).fill(0);
    this.mistBuffer.clearUpdateRanges();
    pushPooledUpdateRange(this.mistBuffer, this.mistRangePool, 0, this.mistBuffer.array.length);
    this.mistGeo.instanceCount = 0;
    this.mistMesh.visible = false;
  }

  public spawnPlayerGrain(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeOrPacked: number,
    life: number,
    subAge: number,
    slopeOrPacked = 0,
    snowTime = this.uniforms.uSnowTime.value
  ): void {
    const a = this.particles.array as Float32Array;
    const slot = this.playerCursor;
    this.playerCursor = (slot + 1) % PLAYER_SPRAY_CAP;
    if (this.grainHighWater < PLAYER_SPRAY_CAP) {
      this.grainHighWater = Math.max(this.grainHighWater, slot + 1);
    }
    const i = slot * 10;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    if (sizeOrPacked < 1) {
      a[i + 6] = SPRAY_KIND_GRAIN * 16 + THREE.MathUtils.clamp(sizeOrPacked, 0.009, 0.060);
    } else {
      const kind = Math.floor(sizeOrPacked / 16);
      const rad = THREE.MathUtils.clamp(sizeOrPacked - kind * 16, 0.009, 0.060);
      a[i + 6] = kind * 16 + rad;
    }
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = Math.abs(slopeOrPacked) < 16 ? packSlopeXZ(0, 0) : slopeOrPacked;
    const exp = snowTime + life - subAge;
    this.lastPlayerGrainExpiry = Math.max(this.lastPlayerGrainExpiry, exp);
    this.lastGrainExpiry = Math.max(this.lastGrainExpiry, exp);
  }

  public spawnPlayerParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeOrPacked: number,
    life: number,
    subAge: number,
    slopeOrPacked = 0,
    snowTime = this.uniforms.uSnowTime.value
  ): void {
    this.spawnPlayerGrain(pos, vel, sizeOrPacked, life, subAge, slopeOrPacked, snowTime);
  }

  public spawnPlayerMist(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeOrPacked: number,
    life: number,
    subAge: number,
    slopePack: number,
    snowTime: number
  ): void {
    const a = this.mistBuffer.array as Float32Array;
    const slot = this.mistPlayerCursor;
    this.mistPlayerCursor = (slot + 1) % this.mistPlayerCap;
    if (this.mistHighWater < this.mistPlayerCap) {
      this.mistHighWater = Math.max(this.mistHighWater, slot + 1);
    }
    const i = slot * 10;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    if (sizeOrPacked < 1) {
      a[i + 6] = SPRAY_KIND_MIST * 16 + THREE.MathUtils.clamp(sizeOrPacked, 0.09, 0.38);
    } else {
      const kind = Math.floor(sizeOrPacked / 16);
      const rad = THREE.MathUtils.clamp(sizeOrPacked - kind * 16, 0.09, 0.38);
      a[i + 6] = kind * 16 + rad;
    }
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = slopePack;
    const exp = snowTime + life - subAge;
    this.lastPlayerMistExpiry = Math.max(this.lastPlayerMistExpiry, exp);
    this.lastMistExpiry = Math.max(this.lastMistExpiry, exp);
  }

  private spawnNpcGrain(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    kind: number,
    radius: number,
    life: number,
    subAge: number,
    slopePack: number,
    snowTime: number
  ): void {
    const a = this.particles.array as Float32Array;
    const slot = PLAYER_SPRAY_CAP + this.grainNpcCursor;
    this.grainNpcCursor = (this.grainNpcCursor + 1) % this.grainNpcCap;
    if (this.grainNpcHighWater < this.grainNpcCap) {
      this.grainNpcHighWater = Math.max(this.grainNpcHighWater, this.grainNpcCursor === 0 ? this.grainNpcCap : this.grainNpcCursor);
    }
    const i = slot * 10;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    a[i + 6] = kind * 16 + THREE.MathUtils.clamp(radius, 0.009, 0.060);
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = slopePack;
    const exp = snowTime + life - subAge;
    this.lastGrainExpiry = Math.max(this.lastGrainExpiry, exp);
    this.lastNpcGrainExpiry = Math.max(this.lastNpcGrainExpiry, exp);
  }

  private spawnNpcMist(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    kind: number,
    radius: number,
    life: number,
    subAge: number,
    slopePack: number,
    snowTime: number
  ): void {
    const a = this.mistBuffer.array as Float32Array;
    const slot = this.mistPlayerCap + this.mistNpcCursor;
    this.mistNpcCursor = (this.mistNpcCursor + 1) % this.mistNpcCap;
    if (this.mistNpcHighWater < this.mistNpcCap) {
      this.mistNpcHighWater = Math.max(this.mistNpcHighWater, this.mistNpcCursor === 0 ? this.mistNpcCap : this.mistNpcCursor);
    }
    const i = slot * 10;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    a[i + 6] = kind * 16 + THREE.MathUtils.clamp(radius, 0.09, 0.38);
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = slopePack;
    const exp = snowTime + life - subAge;
    this.lastMistExpiry = Math.max(this.lastMistExpiry, exp);
    this.lastNpcMistExpiry = Math.max(this.lastNpcMistExpiry, exp);
  }

  public emitGuestWake(
    slot: number,
    dt: number,
    pose: THREE.Matrix4,
    vx: number,
    vz: number,
    edge: number,
    board: boolean,
    quotaRate: number,
    snowTime: number
  ): void {
    const safeDt = Math.min(0.05, dt);
    const m = pose.elements;
    const speed = Math.min(31, Math.hypot(vx, vz));
    if (speed < 2.2) return;

    const latVel = vx * m[0] + vz * m[2];
    const slip = Math.min(1, Math.abs(latVel) / Math.max(2.0, speed));
    const piste = this.terrain.samplePisteMask ? this.terrain.samplePisteMask(m[12], m[14]) : 1;
    const pow = THREE.MathUtils.clamp(1 - piste, 0, 1);

    // Do not emit wake spray (or wake GPU draws) for straight/gentle-gliding NPCs on piste!
    const activeDrive = Math.abs(edge) * 0.65 + slip * 0.95 + pow * 0.55;
    if (activeDrive < 0.14) return;
    // Only wake SprayMist for strong NPC carves or powder (keeps SprayMist completely idle on straight runs!)
    const allowNpcMist = activeDrive >= 0.30 || pow > 0.28;

    const load = Math.min(1.4, 0.35 + Math.abs(edge) * 0.95 + slip * 0.72);
    const bed = looseSnow(m[12], m[14]);
    const rate = speed * (11.0 * activeDrive) * (0.65 + 0.55 * bed);
    const want = this.guestCarry[slot] + safeDt * Math.min(quotaRate, rate) * (this.mobilePerf ? 0.40 : 1);
    const n = Math.floor(want);
    this.guestCarry[slot] = want - n;
    if (n <= 0) return;

    // Fast 3-tap base-DEM slope (zero closure allocations, zero powderSupport calls!)
    const cx = m[12];
    const cy = m[13];
    const cz = m[14];
    const hC = this.sampleBaseHeight(cx, cz);
    const slopeX = THREE.MathUtils.clamp(this.sampleBaseHeight(cx + 1.0, cz) - hC, -1.4, 1.4);
    const slopeZ = THREE.MathUtils.clamp(this.sampleBaseHeight(cx, cz + 1.0) - hC, -1.4, 1.4);
    const slopePack = packSlopeXZ(slopeX, slopeZ);

    for (let i = 0; i < n; i++) {
      const subAge = (safeDt * (i + 0.5)) / n;
      const r0 = this.nextNpcRand();
      const r1 = this.nextNpcRand();
      const r2 = this.nextNpcRand();

      const outSide = edge > 0.04 ? -1 : edge < -0.04 ? 1 : latVel >= 0 ? 1 : -1;
      const railX = board ? outSide * 0.13 : r0 < 0.78 ? outSide * 0.16 : -outSide * 0.14;
      const aftZ = (board ? 0.14 : 0.18) + 0.46 * r1;
      const wx = cx + railX * m[0] + aftZ * m[8] - vx * subAge;
      const wz = cz + railX * m[2] + aftZ * m[10] - vz * subAge;
      const wy = cy + (wx - cx) * slopeX + (wz - cz) * slopeZ;

      const isMist = allowNpcMist && r2 < 0.24 + 0.26 * pow;
      this.tmpPos.set(wx, wy + (isMist ? 0.07 : 0.022), wz);

      const latSpeed = outSide * (1.2 + 0.20 * speed * load) * (0.65 + 0.55 * r0) * (isMist ? 0.60 : 1.0);
      const carry = isMist ? 0.22 : 0.36;
      const pvx = vx * carry + m[0] * latSpeed;
      const pvz = vz * carry + m[2] * latSpeed;
      const vSlope = pvx * slopeX + pvz * slopeZ;
      this.tmpVel.set(
        pvx,
        vSlope + (isMist ? 0.9 : 1.4) + (0.7 + 1.3 * load + 0.8 * pow) * r1,
        pvz
      );

      if (isMist) {
        this.spawnNpcMist(
          this.tmpPos,
          this.tmpVel,
          pow > 0.35 ? SPRAY_KIND_POWDER_WAVE : r0 < 0.55 ? SPRAY_KIND_SHEET_PUFF : SPRAY_KIND_MIST,
          0.12 + 0.09 * r2,
          0.55 + 0.45 * r0,
          subAge,
          slopePack,
          snowTime
        );
      } else {
        const isClump = r0 < 0.08;
        this.spawnNpcGrain(
          this.tmpPos,
          this.tmpVel,
          isClump ? SPRAY_KIND_CLUMP : SPRAY_KIND_GRAIN,
          isClump ? 0.026 + 0.022 * r2 : 0.012 + 0.016 * r2,
          isClump ? 0.58 + 0.32 * r0 : 0.26 + 0.18 * r0,
          subAge,
          slopePack,
          snowTime
        );
      }
    }
  }

  public emitFallSpray(
    pose: THREE.Matrix4,
    vx: number,
    vz: number,
    down: number,
    dt: number,
    side: number,
    snowTime: number
  ): void {
    if (down < 0.01) return;
    const speed = Math.hypot(vx, vz);
    if (speed < 0.25) return;
    const safeDt = Math.min(0.05, dt);
    const m = pose.elements;
    const cx = m[12] + m[4] * 0.38 * down;
    const cy = m[13];
    const cz = m[14] + m[6] * 0.38 * down;
    const hC = this.sampleBaseHeight(cx, cz);
    const slopeX = THREE.MathUtils.clamp(this.sampleBaseHeight(cx + 1.0, cz) - hC, -1.4, 1.4);
    const slopeZ = THREE.MathUtils.clamp(this.sampleBaseHeight(cx, cz + 1.0) - hC, -1.4, 1.4);
    const slopePack = packSlopeXZ(slopeX, slopeZ);

    const count = Math.min(
      this.mobilePerf ? 8 : 18,
      Math.floor(safeDt * speed * (28 + 56 * down) + this.nextNpcRand())
    );
    for (let k = 0; k < count; k++) {
      const subAge = (safeDt * (k + 0.5)) / count;
      const r0 = this.nextNpcRand();
      const r1 = this.nextNpcRand();
      const r2 = this.nextNpcRand();
      const width = (r0 - 0.5) * (0.35 + 0.85 * down);
      const push = (r1 - 0.46 - side * 0.14) * (1.8 + 0.36 * speed);
      const px = cx + m[10] * width - vx * subAge;
      const pz = cz - m[8] * width - vz * subAge;
      const py = cy + (px - cx) * slopeX + (pz - cz) * slopeZ;
      const isMist = r2 < 0.34;
      this.tmpPos.set(px, py + (isMist ? 0.08 : 0.024), pz);
      const pvx = vx * 0.24 + m[10] * push;
      const pvz = vz * 0.24 - m[8] * push;
      const vSlope = pvx * slopeX + pvz * slopeZ;
      this.tmpVel.set(pvx, vSlope + 0.8 + r0 * r0 * (1.6 + 0.22 * speed), pvz);
      if (isMist) {
        this.spawnNpcMist(
          this.tmpPos,
          this.tmpVel,
          SPRAY_KIND_MIST,
          0.14 + 0.10 * r1,
          0.75 + 0.48 * r2,
          subAge,
          slopePack,
          snowTime
        );
      } else {
        this.spawnNpcGrain(
          this.tmpPos,
          this.tmpVel,
          r0 < 0.22 ? SPRAY_KIND_CLUMP : SPRAY_KIND_GRAIN,
          r0 < 0.22 ? 0.026 + 0.022 * r1 : 0.013 + 0.016 * r1,
          0.65 + 0.42 * r2,
          subAge,
          slopePack,
          snowTime
        );
      }
    }
  }

  public updatePlayer(
    safeDt: number,
    snowTime: number,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    headingRad: number,
    edgeAngle: number,
    braking: number,
    airborne: boolean,
    landingImpact: number,
    style: RideStyle,
    skiModeActive: boolean,
    grinding: boolean,
    leftSki: number,
    rightSki: number,
    powderDepth: number,
    pressingActive: boolean,
    budget: SprayBudgetAllocator,
    dynamics: RiderContactDynamics
  ): void {
    this.emitter.updatePlayer(
      this,
      safeDt,
      snowTime,
      riderPos,
      riderVel,
      headingRad,
      edgeAngle,
      braking,
      airborne,
      landingImpact,
      style,
      skiModeActive,
      grinding,
      leftSki,
      rightSki,
      powderDepth,
      pressingActive,
      budget,
      dynamics
    );
  }

  private flushRingRange(
    buf: THREE.InstancedInterleavedBuffer,
    pool: ReturnType<typeof createUpdateRangePool>,
    baseSlot: number,
    cap: number,
    startSlot: number,
    endSlot: number
  ): void {
    if (startSlot === endSlot) return;
    if (endSlot < startSlot) {
      pushPooledUpdateRange(buf, pool, (baseSlot + startSlot) * 10, (cap - startSlot) * 10);
      if (endSlot > 0) {
        pushPooledUpdateRange(buf, pool, baseSlot * 10, endSlot * 10);
      }
    } else {
      pushPooledUpdateRange(buf, pool, (baseSlot + startSlot) * 10, (endSlot - startSlot) * 10);
    }
  }

  public flush(snowTime: number): void {
    this.flushRingRange(
      this.particles,
      this.grainRangePool,
      0,
      PLAYER_SPRAY_CAP,
      this.grainPlayerUpload,
      this.playerCursor
    );
    this.grainPlayerUpload = this.playerCursor;

    this.flushRingRange(
      this.particles,
      this.grainRangePool,
      PLAYER_SPRAY_CAP,
      this.grainNpcCap,
      this.grainNpcUpload,
      this.grainNpcCursor
    );
    this.grainNpcUpload = this.grainNpcCursor;

    // Compact player & NPC high-water marks once expired so post-turn idle stays lean
    if (this.grainHighWater > 0 && snowTime > this.lastPlayerGrainExpiry + 0.05) {
      this.grainHighWater = 0;
      this.playerCursor = 0;
      this.grainPlayerUpload = 0;
    }
    if (this.grainNpcHighWater > 0 && snowTime > this.lastNpcGrainExpiry + 0.05) {
      this.grainNpcHighWater = 0;
      this.grainNpcCursor = 0;
      this.grainNpcUpload = 0;
    }

    const grainsActive = snowTime < this.lastGrainExpiry;
    this.grainMesh.visible = grainsActive;
    this.grainGeo.instanceCount = grainsActive
      ? snowTime < this.lastNpcGrainExpiry
        ? PLAYER_SPRAY_CAP + this.grainNpcHighWater
        : this.grainHighWater
      : 0;

    this.flushRingRange(
      this.mistBuffer,
      this.mistRangePool,
      0,
      this.mistPlayerCap,
      this.mistPlayerUpload,
      this.mistPlayerCursor
    );
    this.mistPlayerUpload = this.mistPlayerCursor;

    this.flushRingRange(
      this.mistBuffer,
      this.mistRangePool,
      this.mistPlayerCap,
      this.mistNpcCap,
      this.mistNpcUpload,
      this.mistNpcCursor
    );
    this.mistNpcUpload = this.mistNpcCursor;

    if (this.mistHighWater > 0 && snowTime > this.lastPlayerMistExpiry + 0.05) {
      this.mistHighWater = 0;
      this.mistPlayerCursor = 0;
      this.mistPlayerUpload = 0;
    }
    if (this.mistNpcHighWater > 0 && snowTime > this.lastNpcMistExpiry + 0.05) {
      this.mistNpcHighWater = 0;
      this.mistNpcCursor = 0;
      this.mistNpcUpload = 0;
    }

    const mistActive = snowTime < this.lastMistExpiry;
    this.mistMesh.visible = mistActive;
    this.mistGeo.instanceCount = mistActive
      ? snowTime < this.lastNpcMistExpiry
        ? this.mistPlayerCap + this.mistNpcHighWater
        : this.mistHighWater
      : 0;
  }
}
