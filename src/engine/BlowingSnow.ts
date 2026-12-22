import * as THREE from 'three';
import type { LiveWeatherInfo, TimeOfDay } from '../types';
import type { TerrainField } from './TerrainField';
import {
  AIRBORNE_SNOW_FRAG_SHADER,
  AIRBORNE_SNOW_VERT_PARS,
  buildTrimmedHexQuad,
  createUpdateRangePool,
  packSlopeXZ,
  pushPooledUpdateRange,
  type AirborneSnowUniforms,
} from './SprayLighting';

/**
 * Single-draw ambient snow atmosphere (`BlowingSnow`):
 *   - Band 0: Exposed DEM ridge spindrift streamers driven by brisk wind (`inferred` from DEM TPI & splat).
 *   - Band 1: Cold clear morning diamond dust (`inferred` from clear sky, temp <= -5°C & morning sun).
 *   - Band 2: Lit weather snowfall & wind flurries during `light_snow`, `heavy_snow`, and `windy`.
 *
 * Costs ~0 ms when calm and idle:
 *   - Spindrift requires genuine ridge wind (> 4.2 m/s / ~15 km/h), so calm runs do 0 probes & 0 draws.
 *   - Zero per-frame heap allocations (reusable splat & ridge structs, base-DEM slopes without powderSupport).
 *   - Contiguous band layout shrinks `instanceCount` to only active bands (0 when idle).
 */

const BAND_SPINDRIFT = 0;
const BAND_DIAMOND_DUST = 1;
const BAND_FLURRY = 2;

const SPINDRIFT_RANGE_M = 128;
const SPINDRIFT_EVICT_SQ = 134 * 134;
const RESCAN_MOVE_SQ = 28 * 28;
const MAX_LOCAL_PROBES = 40;

export class BlowingSnow {
  /** Provenance tag for DEM topographic ridge exposure & diamond-dust meteorological thresholds. */
  public static readonly PROVENANCE = 'inferred' as const;

  public readonly mesh: THREE.Mesh;

  private readonly ridgeAnchorCount: number;
  private readonly wispsPerAnchor: number;
  private readonly spindriftCount: number;
  private readonly diamondCount: number;
  private readonly flurryCount: number;
  private readonly totalCount: number;

  private readonly instBuffer: THREE.InstancedInterleavedBuffer;
  private readonly instRangePool = createUpdateRangePool(4);
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  // Flat Float32Array: [x, y, z, strength, slopePack] per anchor
  private readonly anchorData: Float32Array;
  private scanCursor = 0;
  private localProbesDone = 0;
  private readonly lastScanOrigin = new THREE.Vector3(1e9, 0, 1e9);
  private anchorReplaceCursor = 0;

  private condition: LiveWeatherInfo['condition'] = 'clear';
  private tempC = -11;
  private windSpeedMs = 3.5;
  private windDirX = -0.88;
  private windDirZ = 0.47;
  private snowfallCmHr = 0;
  private timeOfDay: TimeOfDay | null = null;
  private gainDirty = true;
  private lastGainNight = -1;
  private lastGainSunY = -2;
  private lastGainWindX = 1e9;
  private lastGainWindZ = 1e9;

  private readonly uCameraAnchor = { value: new THREE.Vector3() };
  private readonly uFlurryTravel = { value: new THREE.Vector3() };
  private readonly uDiamondTravel = { value: new THREE.Vector3() };
  private readonly uSpindriftGain = { value: 0.0 };
  private readonly uDiamondGain = { value: 0.0 };
  private readonly uFlurryGain = { value: 0.0 };
  private readonly uFlurrySize = { value: 0.042 };
  private readonly uFlurryStreak = { value: 1.0 };
  private readonly uGustPhase = { value: 0.0 };

  private flurryVelX = -1.6;
  private flurryVelY = -2.2;
  private flurryVelZ = 0.8;

  private readonly tmpSplat: [number, number, number, number] = [0, 0, 0, 0];
  private readonly tmpRidge = { y: 0, strength: 0, slopePack: 0 };

  private warmupSavedVisible = false;
  private warmupSavedCount = 0;

  constructor(
    private readonly terrain: TerrainField,
    private readonly sharedUniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.ridgeAnchorCount = mobilePerf ? 5 : 8;
    this.wispsPerAnchor = mobilePerf ? 6 : 8;
    this.spindriftCount = this.ridgeAnchorCount * this.wispsPerAnchor;
    this.diamondCount = mobilePerf ? 28 : 64;
    this.flurryCount = mobilePerf ? 140 : 340;
    this.totalCount = this.spindriftCount + this.diamondCount + this.flurryCount;

    this.anchorData = new Float32Array(this.ridgeAnchorCount * 5);
    const arr = new Float32Array(this.totalCount * 8);
    let rng = 0x517cc1b7;
    const rand = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    // Band 0: Spindrift wisps (inactive until anchored on an exposed crest in brisk wind)
    for (let i = 0; i < this.spindriftCount; i++) {
      const o = i * 8;
      arr[o + 1] = -1000;
      arr[o + 3] = BAND_SPINDRIFT;
      arr[o + 4] = rand();
      arr[o + 5] = rand();
      arr[o + 6] = 0;
      arr[o + 7] = packSlopeXZ(0, 0);
    }

    // Band 1: Cold clear morning diamond dust
    const dStart = this.spindriftCount;
    for (let i = 0; i < this.diamondCount; i++) {
      const o = (dStart + i) * 8;
      arr[o] = rand();
      arr[o + 1] = rand();
      arr[o + 2] = rand();
      arr[o + 3] = BAND_DIAMOND_DUST;
      arr[o + 4] = rand();
      arr[o + 5] = rand();
      arr[o + 6] = 1;
    }

    // Band 2: Weather snowfall flurries
    const fStart = dStart + this.diamondCount;
    for (let i = 0; i < this.flurryCount; i++) {
      const o = (fStart + i) * 8;
      arr[o] = rand();
      arr[o + 1] = rand();
      arr[o + 2] = rand();
      arr[o + 3] = BAND_FLURRY;
      arr[o + 4] = rand();
      arr[o + 5] = rand();
      arr[o + 6] = 1;
    }

    this.instBuffer = new THREE.InstancedInterleavedBuffer(arr, 8).setUsage(THREE.DynamicDrawUsage);
    const hex = buildTrimmedHexQuad();
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(hex.positions, 3));
    this.geo.setIndex(new THREE.BufferAttribute(hex.indices, 1));
    this.geo.setAttribute('iAnchor', new THREE.InterleavedBufferAttribute(this.instBuffer, 3, 0));
    this.geo.setAttribute('iBand', new THREE.InterleavedBufferAttribute(this.instBuffer, 1, 3));
    this.geo.setAttribute('iSeeds', new THREE.InterleavedBufferAttribute(this.instBuffer, 2, 4));
    this.geo.setAttribute('iStrengthSlope', new THREE.InterleavedBufferAttribute(this.instBuffer, 2, 6));
    this.geo.instanceCount = 0;

    const defines: Record<string, string> = {};
    if (terrain.snowDepth) defines.USE_SNOW_SHADOW = '1';
    if (mobilePerf) defines.SNOW_MOBILE_VFX = '1';

    this.mat = new THREE.ShaderMaterial({
      defines,
      uniforms: {
        ...this.sharedUniforms,
        uCameraAnchor: this.uCameraAnchor,
        uFlurryTravel: this.uFlurryTravel,
        uDiamondTravel: this.uDiamondTravel,
        uSpindriftGain: this.uSpindriftGain,
        uDiamondGain: this.uDiamondGain,
        uFlurryGain: this.uFlurryGain,
        uFlurrySize: this.uFlurrySize,
        uFlurryStreak: this.uFlurryStreak,
        uGustPhase: this.uGustPhase,
      },
      vertexShader: /* glsl */ `
        attribute vec3 iAnchor;
        attribute float iBand;
        attribute vec2 iSeeds;
        attribute vec2 iStrengthSlope;

        uniform vec3 uCameraAnchor;
        uniform vec3 uFlurryTravel;
        uniform vec3 uDiamondTravel;
        uniform float uSpindriftGain;
        uniform float uDiamondGain;
        uniform float uFlurryGain;
        uniform float uFlurrySize;
        uniform float uFlurryStreak;
        uniform float uGustPhase;
        ${AIRBORNE_SNOW_VERT_PARS}

        varying vec2 vAtlasUv;
        varying vec2 vSunInQuad;
        varying vec3 vLitColor;
        varying vec3 vShadeColor;
        varying vec3 vBacklitGlow;
        varying float vAlpha;

        void main() {
          vAtlasUv = vec2(0.0);
          vSunInQuad = vec2(0.0, 1.0);
          vLitColor = vec3(0.0);
          vShadeColor = vec3(0.0);
          vBacklitGlow = vec3(0.0);
          vAlpha = 0.0;

          float band = iBand;
          float seedA = iSeeds.x;
          float seedB = iSeeds.y;
          float strength = iStrengthSlope.x;

          bool isSpindrift = band < 0.5;
          bool isDiamond = band >= 0.5 && band < 1.5;

          float bandGain = isSpindrift ? (uSpindriftGain * strength)
                         : isDiamond ? uDiamondGain
                         : uFlurryGain;
          if (bandGain <= 0.004) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 centerPos = vec3(0.0);
          vec3 axisU = camRight;
          vec3 axisV = camUp;
          float radiusX = 0.1;
          float radiusY = 0.1;
          float alpha = 0.0;
          float tileIdx = 12.0;
          float backlitScale = 1.25;
          float camDist = 10.0;

          if (isSpindrift) {
            float windSpeed = max(0.5, length(uWindVec.xz));
            vec2 windDir = uWindVec.xz / windSpeed;
            vec2 windPerp = vec2(-windDir.y, windDir.x);
            vec2 slopeXZ = unpackSlopeXZ(iStrengthSlope.y);

            float cycleRate = (0.18 + 0.15 * seedB) * clamp(windSpeed * 0.18, 0.55, 2.2);
            float phase = fract(uSnowTime * cycleRate + seedA);
            float alongM = mix(-2.5, 11.0 + min(7.0, windSpeed * 0.65), phase);
            float acrossM = (seedB - 0.5) * 12.0 + sin(phase * 4.8 + seedA * 6.283) * 1.1;
            vec2 offsetXZ = windDir * alongM + windPerp * acrossM;

            float groundY = iAnchor.y + dot(offsetXZ, slopeXZ);
            float gust = 0.62 + 0.38 * sin(uGustPhase + dot(iAnchor.xz, vec2(0.038, 0.031)) + seedA * 4.2);
            float liftY = 0.08 + (0.28 + 0.52 * seedA) * smoothstep(0.0, 0.72, phase) * gust;
            float leeFloat = max(0.0, alongM) * 0.04 * clamp(windSpeed * 0.12, 0.4, 1.4);
            centerPos = vec3(iAnchor.x + offsetXZ.x, groundY + liftY + leeFloat, iAnchor.z + offsetXZ.y);

            camDist = length(centerPos - cameraPosition);
            if (camDist > ${SPINDRIFT_RANGE_M.toFixed(1)} || camDist < 2.2) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }

            vec3 wind3D = normalize(vec3(windDir.x, dot(windDir, slopeXZ) * 0.6 + 0.06, windDir.y));
            vec3 camFwd = (centerPos - cameraPosition) / camDist;
            vec3 projWind = wind3D - camFwd * dot(wind3D, camFwd);
            float pwLen = length(projWind);
            axisU = pwLen > 0.05 ? (projWind / pwLen) : camRight;
            axisV = normalize(cross(camFwd, axisU));

            radiusY = min((0.18 + 0.18 * seedA) * (0.72 + 0.48 * phase), camDist * 0.045);
            radiusX = min(radiusY * 1.95, camDist * 0.085);

            float env = smoothstep(0.0, 0.18, phase) * (1.0 - smoothstep(0.48, 1.0, phase));
            float distFade = (1.0 - smoothstep(86.0, ${SPINDRIFT_RANGE_M.toFixed(1)}, camDist)) * smoothstep(2.2, 7.0, camDist);
            alpha = bandGain * gust * env * distFade * 0.36;
            tileIdx = 12.0 + floor(seedB * 3.999);
            backlitScale = 1.55;
          } else if (isDiamond) {
            vec3 box = vec3(20.0, 10.0, 20.0);
            vec3 halfBox = box * 0.5;
            vec3 rawPos = iAnchor * box + uDiamondTravel + vec3(
              sin(uSnowTime * 0.75 + seedA * 6.283) * 0.28,
              sin(uSnowTime * 1.15 + seedB * 6.283) * 0.12,
              cos(uSnowTime * 0.68 + seedA * 5.17) * 0.28
            );
            vec3 rel = mod(rawPos - uCameraAnchor + halfBox, box) - halfBox;
            centerPos = uCameraAnchor + rel;
            camDist = length(rel);
            vec3 viewDir = rel / max(0.2, camDist);

            float om1 = uSnowTime * (1.35 + 1.9 * seedA) + seedB * 6.283185;
            float om2 = uSnowTime * (0.92 + 1.5 * seedB) + seedA * 6.283185;
            vec3 crystalN = normalize(vec3(sin(om1) * cos(om2), cos(om1), sin(om1) * sin(om2)));
            vec3 halfVec = normalize(uSunDir - viewDir);
            float sparkle = pow(smoothstep(0.84, 0.998, abs(dot(crystalN, halfVec))), 2.2);

            float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
            float maxWorldR = (2.4 * max(0.8, camDist)) / max(200.0, focal);
            radiusX = min(0.014 + 0.014 * seedB, maxWorldR);
            radiusY = radiusX;

            float nearFar = smoothstep(0.8, 2.2, camDist) * (1.0 - smoothstep(10.0, 14.5, camDist));
            alpha = bandGain * nearFar * clamp(0.08 + 0.92 * sparkle, 0.0, 1.0);
            tileIdx = floor(seedA * 3.999);
            backlitScale = 1.80;
          } else {
            vec3 box = vec3(64.0, 32.0, 64.0);
            vec3 halfBox = box * 0.5;
            vec3 flutter = vec3(
              sin(uSnowTime * (1.2 + seedA) + seedB * 6.283) * 0.36,
              0.0,
              cos(uSnowTime * (1.1 + seedB) + seedA * 6.283) * 0.36
            );
            vec3 rawPos = iAnchor * box + uFlurryTravel + flutter;
            vec3 rel = mod(rawPos - uCameraAnchor + halfBox, box) - halfBox;
            centerPos = uCameraAnchor + rel;
            camDist = length(rel);

            float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
            float maxWorldR = (4.8 * max(0.8, camDist)) / max(200.0, focal);
            radiusY = min(uFlurrySize * (0.68 + 0.64 * seedB), maxWorldR);
            radiusX = radiusY * min(1.85, uFlurryStreak);

            vec3 windFallDir = normalize(vec3(uWindVec.x, -2.6, uWindVec.z));
            vec3 camFwd = rel / max(0.2, camDist);
            vec3 proj = windFallDir - camFwd * dot(windFallDir, camFwd);
            float pLen = length(proj);
            axisU = pLen > 0.05 ? (proj / pLen) : camRight;
            axisV = normalize(cross(camFwd, axisU));

            float nearFar = smoothstep(0.9, 2.6, camDist) * (1.0 - smoothstep(26.0, 38.0, camDist));
            alpha = bandGain * nearFar * 0.78;
            tileIdx = floor(seedB * 3.999);
            backlitScale = 1.15;
          }

          if (alpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          vec3 wp = centerPos + axisU * (position.x * radiusX * 2.0) + axisV * (position.y * radiusY * 2.0);
          float flipX = seedA > 0.5 ? 1.0 : -1.0;
          float flipY = seedB > 0.5 ? 1.0 : -1.0;
          vAtlasUv = snowAtlasUv(position.xy, tileIdx, flipX, flipY);
          vSunInQuad = vec2(dot(uSunDir, axisU) * flipX, dot(uSunDir, axisV) * flipY);

          computeSnowVertexLight(centerPos, camDist, backlitScale, vLitColor, vShadeColor, vBacklitGlow);
          if (isDiamond) {
            float sunBoost = (1.0 - uNightFactor * 0.9);
            vLitColor *= 1.35 * sunBoost;
            vBacklitGlow *= 1.5 * sunBoost;
          }
          vAlpha = alpha;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: AIRBORNE_SNOW_FRAG_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'BlowingSnowAtmosphere';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 14;
  }

  public beginWarmup(): void {
    this.warmupSavedVisible = this.mesh.visible;
    this.warmupSavedCount = this.geo.instanceCount;
    this.instBuffer.clearUpdateRanges();
    this.instBuffer.needsUpdate = true;
    this.mesh.visible = true;
    this.geo.instanceCount = Math.max(1, this.warmupSavedCount);
  }

  public endWarmup(): void {
    this.mesh.visible = this.warmupSavedVisible;
    this.geo.instanceCount = this.warmupSavedCount;
  }

  public get activeRidgeCount(): number {
    let n = 0;
    for (let i = 0; i < this.ridgeAnchorCount; i++) {
      if (this.anchorData[i * 5 + 3] > 0.02) n++;
    }
    return n;
  }

  public get diamondDustStrength(): number {
    return this.uDiamondGain.value;
  }

  public get spindriftStrength(): number {
    return this.uSpindriftGain.value;
  }

  public get flurryStrength(): number {
    return this.uFlurryGain.value;
  }

  public setTimeOfDay(tod?: TimeOfDay): void {
    if (tod) this.timeOfDay = tod;
    this.gainDirty = true;
    this.recomputeGains();
  }

  public setWeather(weather: LiveWeatherInfo): void {
    this.condition = weather.condition;
    this.tempC = weather.tempC;
    this.snowfallCmHr = weather.snowfallCmHr;
    const rad = THREE.MathUtils.degToRad(weather.windDirDeg);
    const windMs = Math.max(1.2, weather.windKmh / 3.6);
    this.windSpeedMs = windMs;
    this.windDirX = -Math.sin(rad);
    this.windDirZ = -Math.cos(rad);

    const effectiveWindMs = weather.condition === 'windy' ? Math.max(9.5, windMs * 1.2) : windMs;
    this.sharedUniforms.uWindVec.value.set(
      this.windDirX * effectiveWindMs,
      0,
      this.windDirZ * effectiveWindMs
    );

    if (weather.condition === 'clear') {
      this.flurryVelY = -0.24;
      this.flurryVelX = this.windDirX * windMs * 0.35;
      this.flurryVelZ = this.windDirZ * windMs * 0.35;
      this.uFlurrySize.value = 0.030;
      this.uFlurryStreak.value = 1.0;
    } else if (weather.condition === 'light_snow') {
      this.flurryVelY = -2.35;
      this.flurryVelX = this.windDirX * windMs * 0.68;
      this.flurryVelZ = this.windDirZ * windMs * 0.68;
      this.uFlurrySize.value = 0.040;
      this.uFlurryStreak.value = 1.25;
    } else if (weather.condition === 'heavy_snow') {
      this.flurryVelY = -4.1;
      this.flurryVelX = this.windDirX * windMs * 0.88;
      this.flurryVelZ = this.windDirZ * windMs * 0.88;
      this.uFlurrySize.value = 0.056;
      this.uFlurryStreak.value = 1.55;
    } else {
      this.flurryVelY = -1.85;
      this.flurryVelX = this.windDirX * effectiveWindMs;
      this.flurryVelZ = this.windDirZ * effectiveWindMs;
      this.uFlurrySize.value = 0.042;
      this.uFlurryStreak.value = 1.85;
    }

    this.gainDirty = true;
    this.recomputeGains();
  }

  private recomputeGains(): void {
    const night = this.sharedUniforms.uNightFactor.value;
    const sunY = this.sharedUniforms.uSunDir.value.y;
    const wx = this.sharedUniforms.uWindVec.value.x;
    const wz = this.sharedUniforms.uWindVec.value.z;
    if (
      !this.gainDirty &&
      night === this.lastGainNight &&
      sunY === this.lastGainSunY &&
      wx === this.lastGainWindX &&
      wz === this.lastGainWindZ
    ) {
      return;
    }
    this.gainDirty = false;
    this.lastGainNight = night;
    this.lastGainSunY = sunY;
    this.lastGainWindX = wx;
    this.lastGainWindZ = wz;

    const effWind = Math.hypot(wx, wz);

    // Require genuine alpine ridge wind (> 4.2 m/s / ~15 km/h) so calm days incur 0 probes & 0 draws!
    const windDrive = THREE.MathUtils.smoothstep(effWind, 4.2, 12.0);
    const wxBoost =
      this.condition === 'windy' ? 1.25 : this.condition === 'heavy_snow' ? 0.95 : 0.80;
    this.uSpindriftGain.value = THREE.MathUtils.clamp(windDrive * wxBoost, 0, 1);

    const isClear = this.condition === 'clear';
    const coldFactor = THREE.MathUtils.smoothstep(-5, -14, this.tempC);
    const isMorning =
      this.timeOfDay === 'morning'
        ? 1.0
        : this.timeOfDay !== null
          ? this.tempC <= -16 && this.timeOfDay === 'sunset'
            ? 0.22
            : 0.0
          : night < 0.12 && sunY > 0.04 && sunY < 0.31
            ? 1.0
            : 0.0;
    this.uDiamondGain.value = isClear ? coldFactor * isMorning * 0.92 : 0.0;

    if (this.condition === 'clear' && this.snowfallCmHr < 0.08) {
      this.uFlurryGain.value = 0.0;
    } else if (this.condition === 'light_snow') {
      this.uFlurryGain.value = 0.58;
    } else if (this.condition === 'heavy_snow') {
      this.uFlurryGain.value = 0.84;
    } else {
      this.uFlurryGain.value = 0.64;
    }
  }

  public reset(): void {
    this.anchorData.fill(0);
    this.scanCursor = 0;
    this.localProbesDone = 0;
    this.lastScanOrigin.set(1e9, 0, 1e9);
    this.anchorReplaceCursor = 0;
    const arr = this.instBuffer.array as Float32Array;
    for (let i = 0; i < this.spindriftCount; i++) {
      arr[i * 8 + 6] = 0;
    }
    pushPooledUpdateRange(this.instBuffer, this.instRangePool, 0, this.spindriftCount * 8);
    this.mesh.visible = false;
    this.geo.instanceCount = 0;
  }

  /** Evaluate inferred DEM topographic ridge exposure at (x, z) with zero heap allocations. */
  private sampleRidgeStrength(x: number, z: number): boolean {
    const getH = this.terrain.getBaseHeight
      ? (px: number, pz: number) => this.terrain.getBaseHeight(px, pz)
      : (px: number, pz: number) => this.terrain.getHeight(px, pz);

    const half = (this.terrain.meta?.worldSize ?? 8400) * 0.48;
    if (Math.abs(x) > half || Math.abs(z) > half) return false;

    const h0 = getH(x, z);
    const hE = getH(x + 22, z);
    const hW = getH(x - 22, z);
    const hS = getH(x, z + 22);
    const hN = getH(x, z - 22);
    const tpi = h0 - 0.25 * (hE + hW + hS + hN);
    if (tpi < 0.65) return false;

    let openness = 1.0;
    if (this.terrain.sampleSplat) {
      const sp = this.terrain.sampleSplat(x, z, this.tmpSplat);
      const forestB = sp[2];
      const urbanA = sp[3];
      openness = (1 - 0.82 * forestB) * (1 - 0.92 * urbanA);
      if (openness < 0.25) return false;
    }

    // Reuse the 4 DEM neighbors directly for ridge gradient & windward normal (zero powderSupport calls!)
    const slopeX = THREE.MathUtils.clamp((hE - hW) / 44, -1.5, 1.5);
    const slopeZ = THREE.MathUtils.clamp((hS - hN) / 44, -1.5, 1.5);
    const invN = 1 / Math.hypot(-slopeX, 1, -slopeZ);
    const nx = -slopeX * invN;
    const nz = -slopeZ * invN;
    const windward = Math.max(0, -(nx * this.windDirX + nz * this.windDirZ));
    const crestStrength = THREE.MathUtils.clamp((tpi - 0.55) * 0.40 + windward * 0.55, 0, 1) * openness;
    if (crestStrength < 0.16) return false;

    this.tmpRidge.y = h0;
    this.tmpRidge.strength = crestStrength;
    this.tmpRidge.slopePack = packSlopeXZ(slopeX, slopeZ);
    return true;
  }

  private writeAnchorToInstances(
    anchorIdx: number,
    x: number,
    y: number,
    z: number,
    strength: number,
    slopePack: number
  ): void {
    const a5 = anchorIdx * 5;
    this.anchorData[a5] = x;
    this.anchorData[a5 + 1] = y;
    this.anchorData[a5 + 2] = z;
    this.anchorData[a5 + 3] = strength;
    this.anchorData[a5 + 4] = slopePack;

    const arr = this.instBuffer.array as Float32Array;
    const startInst = anchorIdx * this.wispsPerAnchor;
    for (let w = 0; w < this.wispsPerAnchor; w++) {
      const o = (startInst + w) * 8;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = z;
      arr[o + 6] = strength;
      arr[o + 7] = slopePack;
    }
    pushPooledUpdateRange(this.instBuffer, this.instRangePool, startInst * 8, this.wispsPerAnchor * 8);
  }

  public update(safeDt: number, cameraPos: THREE.Vector3, focusPos: THREE.Vector3): void {
    this.recomputeGains();

    const wantSpindrift = this.uSpindriftGain.value > 0.004;
    const wantDiamond = this.uDiamondGain.value > 0.004;
    const wantFlurry = this.uFlurryGain.value > 0.004;

    if (!wantSpindrift && !wantDiamond && !wantFlurry) {
      this.geo.instanceCount = 0;
      this.mesh.visible = false;
      return;
    }

    this.uCameraAnchor.value.copy(cameraPos);
    this.uGustPhase.value += safeDt * (0.85 + 0.12 * this.windSpeedMs);

    if (wantFlurry) {
      this.uFlurryTravel.value.x += this.flurryVelX * safeDt;
      this.uFlurryTravel.value.y += this.flurryVelY * safeDt;
      this.uFlurryTravel.value.z += this.flurryVelZ * safeDt;
    }
    if (wantDiamond) {
      const w = this.sharedUniforms.uWindVec.value;
      this.uDiamondTravel.value.x += w.x * 0.24 * safeDt;
      this.uDiamondTravel.value.y -= 0.22 * safeDt;
      this.uDiamondTravel.value.z += w.z * 0.24 * safeDt;
    }

    // Evict anchors that moved beyond the local camera horizon (only when spindrift is active)
    let highestSpindriftAnchor = -1;
    if (wantSpindrift) {
      for (let a = 0; a < this.ridgeAnchorCount; a++) {
        const a5 = a * 5;
        if (this.anchorData[a5 + 3] <= 0.01) continue;
        const dx = this.anchorData[a5] - cameraPos.x;
        const dz = this.anchorData[a5 + 2] - cameraPos.z;
        if (dx * dx + dz * dz > SPINDRIFT_EVICT_SQ) {
          this.writeAnchorToInstances(a, 0, -1000, 0, 0, 0);
        } else {
          highestSpindriftAnchor = a;
        }
      }

      // Throttled local DEM crest scan: sweeps 40 points and rests until rider moves > 28 m
      const movedSq =
        (focusPos.x - this.lastScanOrigin.x) * (focusPos.x - this.lastScanOrigin.x) +
        (focusPos.z - this.lastScanOrigin.z) * (focusPos.z - this.lastScanOrigin.z);
      if (movedSq > RESCAN_MOVE_SQ) {
        this.lastScanOrigin.copy(focusPos);
        this.localProbesDone = 0;
      }

      if (this.localProbesDone < MAX_LOCAL_PROBES) {
        const probes = this.mobilePerf ? 1 : 2;
        for (let p = 0; p < probes && this.localProbesDone < MAX_LOCAL_PROBES; p++) {
          this.localProbesDone++;
          const k = this.scanCursor++;
          const radialFrac = (((k * 0.61803398875) % 1) + 1) % 1;
          const radius = 16 + 108 * Math.sqrt(radialFrac);
          const theta = k * 2.399963229728653;
          const cx = focusPos.x + Math.cos(theta) * radius;
          const cz = focusPos.z + Math.sin(theta) * radius;

          let tooClose = false;
          for (let a = 0; a < this.ridgeAnchorCount; a++) {
            const a5 = a * 5;
            if (this.anchorData[a5 + 3] <= 0.01) continue;
            const dx = this.anchorData[a5] - cx;
            const dz = this.anchorData[a5 + 2] - cz;
            if (dx * dx + dz * dz < 26 * 26) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;

          if (!this.sampleRidgeStrength(cx, cz)) continue;

          let targetSlot = -1;
          for (let a = 0; a < this.ridgeAnchorCount; a++) {
            if (this.anchorData[a * 5 + 3] <= 0.01) {
              targetSlot = a;
              break;
            }
          }
          if (targetSlot < 0) {
            const cand = this.anchorReplaceCursor;
            this.anchorReplaceCursor = (this.anchorReplaceCursor + 1) % this.ridgeAnchorCount;
            if (this.tmpRidge.strength > this.anchorData[cand * 5 + 3] * 0.92) targetSlot = cand;
          }
          if (targetSlot >= 0) {
            this.writeAnchorToInstances(
              targetSlot,
              cx,
              this.tmpRidge.y,
              cz,
              this.tmpRidge.strength,
              this.tmpRidge.slopePack
            );
            if (targetSlot > highestSpindriftAnchor) highestSpindriftAnchor = targetSlot;
          }
        }
      }
    }

    // Dynamic compact instanceCount: 0 draw calls when no band is active near the camera!
    if (wantFlurry) {
      this.geo.instanceCount = this.totalCount;
      this.mesh.visible = true;
    } else if (wantDiamond) {
      this.geo.instanceCount = this.spindriftCount + this.diamondCount;
      this.mesh.visible = true;
    } else if (wantSpindrift && highestSpindriftAnchor >= 0) {
      this.geo.instanceCount = (highestSpindriftAnchor + 1) * this.wispsPerAnchor;
      this.mesh.visible = true;
    } else {
      this.geo.instanceCount = 0;
      this.mesh.visible = false;
    }
  }
}
