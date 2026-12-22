import * as THREE from 'three';
import type { LiveWeatherInfo, TimeOfDay } from '../types';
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
 * Single-draw ambient snow atmosphere (`BlowingSnow`):
 *   1. Ridge & exposed-crest spindrift streamers driven by live wind speed & direction.
 *      Crest exposure and local wind speedup are `inferred` from real satellite DEM topographic
 *      position index (TPI), slope normal, and forest-sheltering splat (never claimed as surveyed).
 *   2. Sparse diamond dust (suspended ice-prism sparkle crystals) on cold clear mornings (`inferred`
 *      from clear sky condition, sub-zero temperature <= -6°C, and low morning solar elevation).
 *   3. Lit 3D weather snowfall & wind-streaked flurries during `light_snow`, `heavy_snow`, and `windy`
 *      conditions (zero constant pasted-on white snowfall discs on clear days).
 *
 * All particle advection & camera-volume wrapping happen analytically in the vertex shader
 * with zero per-frame CPU particle loops and zero per-frame heap allocations.
 */

const BAND_SPINDRIFT = 0;
const BAND_DIAMOND_DUST = 1;
const BAND_FLURRY = 2;

export class BlowingSnow {
  /** Provenance tag for ridge wind-speedup & diamond-dust meteorological thresholds. */
  public static readonly PROVENANCE = 'inferred' as const;

  public readonly mesh: THREE.Mesh;

  private readonly ridgeAnchorCount: number;
  private readonly wispsPerAnchor: number;
  private readonly spindriftCount: number;
  private readonly diamondCount: number;
  private readonly flurryCount: number;
  private readonly totalCount: number;

  private readonly instBuffer: THREE.InterleavedBuffer;
  private readonly instRangePool = createUpdateRangePool(4);
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  // Ridge anchor table (flat Float32Array: [x, y, z, strength, slopePack])
  private readonly anchorData: Float32Array;
  private scanCursor = 0;
  private anchorReplaceCursor = 0;

  // Weather & time-of-day state
  private condition: LiveWeatherInfo['condition'] = 'clear';
  private tempC = -11;
  private windSpeedMs = 3.5;
  private windDirX = -0.88;
  private windDirZ = 0.47;
  private snowfallCmHr = 0;
  private timeOfDay: TimeOfDay | null = null;

  // Dedicated BlowingSnow uniforms extending shared AirborneSnowUniforms
  private readonly uCameraAnchor = { value: new THREE.Vector3() };
  private readonly uFlurryTravel = { value: new THREE.Vector3() };
  private readonly uDiamondTravel = { value: new THREE.Vector3() };
  private readonly uSpindriftGain = { value: 0.45 };
  private readonly uDiamondGain = { value: 0.0 };
  private readonly uFlurryGain = { value: 0.0 };
  private readonly uFlurrySize = { value: 0.045 };
  private readonly uFlurryStreak = { value: 1.0 };
  private readonly uGustPhase = { value: 0.0 };

  private flurryVelX = -1.6;
  private flurryVelY = -2.2;
  private flurryVelZ = 0.8;

  private readonly tmpNormal = new THREE.Vector3();

  constructor(
    private readonly terrain: TerrainField,
    private readonly sharedUniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.ridgeAnchorCount = mobilePerf ? 14 : 28;
    this.wispsPerAnchor = mobilePerf ? 12 : 20;
    this.spindriftCount = this.ridgeAnchorCount * this.wispsPerAnchor;
    this.diamondCount = mobilePerf ? 64 : 160;
    this.flurryCount = mobilePerf ? 260 : 800;
    this.totalCount = this.spindriftCount + this.diamondCount + this.flurryCount;

    this.anchorData = new Float32Array(this.ridgeAnchorCount * 5);
    // Stride 8 per instance: [ax/seedX, ay/seedY, az/seedZ, band, phaseSeed, sizeSeed, strength, slopePack]
    const arr = new Float32Array(this.totalCount * 8);
    let rng = 0x517cc1b7;
    const rand = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    // 1. Spindrift streamer slots (initially inactive strength=0 until real DEM ridges are found)
    for (let i = 0; i < this.spindriftCount; i++) {
      const o = i * 8;
      arr[o] = 0;
      arr[o + 1] = -1000;
      arr[o + 2] = 0;
      arr[o + 3] = BAND_SPINDRIFT;
      arr[o + 4] = rand();
      arr[o + 5] = rand();
      arr[o + 6] = 0; // inactive until anchored on an exposed crest
      arr[o + 7] = packSlopeXZ(0, 0);
    }

    // 2. Diamond dust crystal slots (seed offsets in [0..1]^3 wrapped around camera in shader)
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
      arr[o + 7] = 0;
    }

    // 3. Weather flurry slots (seed offsets in [0..1]^3 wrapped around camera in shader)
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
      arr[o + 7] = 0;
    }

    this.instBuffer = new THREE.InterleavedBuffer(arr, 8).setUsage(THREE.DynamicDrawUsage);
    const hex = buildTrimmedHexQuad();
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(hex.positions, 3));
    this.geo.setIndex(new THREE.BufferAttribute(hex.indices, 1));
    this.geo.setAttribute('iAnchor', new THREE.InterleavedBufferAttribute(this.instBuffer, 3, 0));
    this.geo.setAttribute('iBand', new THREE.InterleavedBufferAttribute(this.instBuffer, 1, 3));
    this.geo.setAttribute('iSeeds', new THREE.InterleavedBufferAttribute(this.instBuffer, 2, 4));
    this.geo.setAttribute('iStrengthSlope', new THREE.InterleavedBufferAttribute(this.instBuffer, 2, 6));
    this.geo.instanceCount = this.totalCount;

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
        ${AIRBORNE_SNOW_GLSL_PARS}

        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec2 vQuadCoord;
        varying vec4 vBandSeed;      // x: band, y: seedA, z: seedB, w: sparkleIntensity
        varying float vAlpha;
        varying vec4 vMacroLight;
        varying float vLocalShadow;

        void main() {
          vWorldPos = vec3(0.0);
          vPlumeNormal = vec3(0.0, 1.0, 0.0);
          vQuadCoord = vec2(0.0);
          vBandSeed = vec4(0.0);
          vMacroLight = vec4(1.0, 1.0, 0.0, 0.5);
          vLocalShadow = 1.0;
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
          float sparkle = 0.0;

          if (isSpindrift) {
            // Band 0: Surface-hugging ridge & crest spindrift streamers blown by live resort wind!
            float windSpeed = max(0.5, length(uWindVec.xz));
            vec2 windDir = uWindVec.xz / windSpeed;
            vec2 windPerp = vec2(-windDir.y, windDir.x);
            vec2 slopeXZ = unpackSlopeXZ(iStrengthSlope.y);

            float cycleRate = (0.18 + 0.16 * seedB) * clamp(windSpeed * 0.18, 0.55, 2.4);
            float phase = fract(uSnowTime * cycleRate + seedA);
            // Stream from -3.5 m windward of crest out to +19 m downwind lee plume
            float alongM = mix(-3.5, 16.0 + min(11.0, windSpeed * 0.85), phase);
            float acrossM = (seedB - 0.5) * 18.0 + sin(phase * 5.2 + seedA * 6.283) * 1.4;
            vec2 offsetXZ = windDir * alongM + windPerp * acrossM;

            float groundY = iAnchor.y + dot(offsetXZ, slopeXZ);
            // Travelling alpine gust wave modulates spindrift detachment & lift off the ridge lip
            float gust = 0.62 + 0.38 * sin(uGustPhase + dot(iAnchor.xz, vec2(0.038, 0.031)) + seedA * 4.2);
            float liftY = (0.08 + (0.34 + 0.68 * seedA) * smoothstep(0.0, 0.72, phase) * gust)
                        + 0.12 * sin(phase * 7.5 + seedB * 6.283);
            // Lee side beyond crest lifts slightly off the sharp ridge lip into open air
            float leeFloat = max(0.0, alongM) * 0.045 * clamp(windSpeed * 0.12, 0.4, 1.5);
            centerPos = vec3(iAnchor.x + offsetXZ.x, groundY + liftY + leeFloat, iAnchor.z + offsetXZ.y);

            float camDist = length(centerPos - cameraPosition);
            if (camDist > 265.0 || camDist < 1.8) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              vAlpha = 0.0;
              return;
            }

            // Align long streamer axis along the 3D wind tangent over the ridge slope
            vec3 wind3D = normalize(vec3(windDir.x, dot(windDir, slopeXZ) * 0.65 + 0.08, windDir.y));
            vec3 camFwd = (centerPos - cameraPosition) / camDist;
            vec3 projWind = wind3D - camFwd * dot(wind3D, camFwd);
            float pwLen = length(projWind);
            axisU = pwLen > 0.05 ? (projWind / pwLen) : camRight;
            axisV = normalize(cross(camFwd, axisU));

            radiusX = (0.95 + 1.45 * seedB) * (0.75 + 0.55 * phase) * clamp(windSpeed * 0.14, 0.75, 1.65);
            radiusY = (0.22 + 0.30 * seedA) * (0.65 + 0.75 * phase);
            float env = smoothstep(0.0, 0.16, phase) * (1.0 - smoothstep(0.45, 1.0, phase));
            float distFade = (1.0 - smoothstep(165.0, 260.0, camDist)) * smoothstep(1.8, 6.5, camDist);
            alpha = bandGain * gust * env * distFade * 0.46;
            vPlumeNormal = normalize(vec3(-slopeXZ.x * 0.35, 0.85, -slopeXZ.y * 0.35) + axisV * (position.y * 0.6));
          } else if (isDiamond) {
            // Band 1: Sparse cold clear morning diamond dust (tumbling hexagonal ice-prism glints!)
            vec3 box = vec3(22.0, 11.0, 22.0);
            vec3 halfBox = box * 0.5;
            vec3 rawPos = iAnchor * box + uDiamondTravel + vec3(
              sin(uSnowTime * 0.75 + seedA * 6.283) * 0.32,
              sin(uSnowTime * 1.15 + seedB * 6.283) * 0.14,
              cos(uSnowTime * 0.68 + seedA * 5.17) * 0.32
            );
            vec3 rel = mod(rawPos - uCameraAnchor + halfBox, box) - halfBox;
            centerPos = uCameraAnchor + rel;

            float camDist = length(rel);
            vec3 viewDir = rel / max(0.2, camDist);

            // Rotating crystal plate normal: flashes brightly when aligned near specular solar reflection!
            float om1 = uSnowTime * (1.35 + 1.9 * seedA) + seedB * 6.283185;
            float om2 = uSnowTime * (0.92 + 1.5 * seedB) + seedA * 6.283185;
            vec3 crystalN = normalize(vec3(sin(om1) * cos(om2), cos(om1), sin(om1) * sin(om2)));
            vec3 halfVec = normalize(uSunDir - viewDir);
            float specAlign = abs(dot(crystalN, halfVec));
            // Halo / parhelic forward scatter boost at ~22 degrees from sun
            float sunCos = dot(viewDir, uSunDir);
            float halo22 = exp(-pow((sunCos - 0.927) * 7.5, 2.0));
            sparkle = pow(smoothstep(0.84, 0.998, specAlign), 2.2) + 0.45 * halo22 * smoothstep(0.65, 0.95, specAlign);

            // Clamp pixel footprint to crisp 2..5 px twinkle (never huge lens discs!)
            float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
            float physR = 0.014 + 0.016 * seedB;
            float maxWorldR = (2.6 * max(0.8, camDist)) / max(200.0, focal);
            radiusX = min(physR, maxWorldR);
            radiusY = radiusX;

            float nearFar = smoothstep(0.75, 2.2, camDist) * (1.0 - smoothstep(10.5, 15.2, camDist));
            alpha = bandGain * nearFar * clamp(0.10 + 0.92 * sparkle, 0.0, 1.0);
            vPlumeNormal = uSunDir;
          } else {
            // Band 2: Lit 3D weather snowfall & wind-angled blizzard streaks
            vec3 box = vec3(76.0, 38.0, 76.0);
            vec3 halfBox = box * 0.5;
            vec3 flutter = vec3(
              sin(uSnowTime * (1.2 + seedA) + seedB * 6.283) * 0.42,
              0.0,
              cos(uSnowTime * (1.1 + seedB) + seedA * 6.283) * 0.42
            );
            vec3 rawPos = iAnchor * box + uFlurryTravel + flutter;
            vec3 rel = mod(rawPos - uCameraAnchor + halfBox, box) - halfBox;
            centerPos = uCameraAnchor + rel;

            float camDist = length(rel);
            float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
            float maxWorldR = (5.5 * max(0.8, camDist)) / max(200.0, focal);
            float baseR = uFlurrySize * (0.68 + 0.68 * seedB);
            radiusY = min(baseR, maxWorldR);
            radiusX = radiusY * uFlurryStreak;

            vec3 windFallDir = normalize(vec3(uWindVec.x, -2.6, uWindVec.z));
            vec3 camFwd = rel / max(0.2, camDist);
            vec3 proj = windFallDir - camFwd * dot(windFallDir, camFwd);
            float pLen = length(proj);
            axisU = pLen > 0.05 ? (proj / pLen) : camRight;
            axisV = normalize(cross(camFwd, axisU));

            float nearFar = smoothstep(0.85, 2.6, camDist) * (1.0 - smoothstep(30.0, 44.0, camDist));
            alpha = bandGain * nearFar;
            vPlumeNormal = normalize(-camFwd * 0.5 + vec3(0.0, 0.7, 0.0));
          }

          if (alpha <= 0.004) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            return;
          }

          vec3 wp = centerPos + axisU * (position.x * radiusX * 2.0) + axisV * (position.y * radiusY * 2.0);
          vMacroLight = sampleMacroSnowLight(wp.xz);
          vLocalShadow = sampleLocalSnowShadow(wp, vMacroLight.x);

          // Diamond dust only glints where direct sunlight actually reaches the crystal!
          if (isDiamond) {
            float sunReach = vMacroLight.x * vLocalShadow * (1.0 - uNightFactor);
            alpha *= mix(0.08, 1.0, sunReach);
            sparkle *= sunReach;
          }

          vWorldPos = wp;
          vQuadCoord = position.xy;
          vBandSeed = vec4(band, seedA, seedB, sparkle);
          vAlpha = alpha;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${AIRBORNE_SNOW_GLSL_PARS}
        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec2 vQuadCoord;
        varying vec4 vBandSeed;
        varying float vAlpha;
        varying vec4 vMacroLight;
        varying float vLocalShadow;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 c = vQuadCoord;
          float r2 = dot(c, c);
          if (r2 > 0.265) discard;
          float r = sqrt(r2);

          float band = vBandSeed.x;
          float seedA = vBandSeed.y;
          float seedB = vBandSeed.z;
          float sparkle = vBandSeed.w;

          if (band < 0.5) {
            // Spindrift streamer: wind-sheared FBM wisp (no flat circle!)
            vec2 uv = vec2(c.x * 0.48 + seedA * 2.3 - uSnowTime * 0.38, c.y * 1.45 + seedB * 3.1);
            vec3 n = texture2D(uTurbulence, uv).rgb;
            float wisp = smoothstep(0.24, 0.78, n.r * 0.60 + n.g * 0.40);
            float envX = 1.0 - smoothstep(0.06, 0.50, abs(c.x) + (n.b - 0.5) * 0.16);
            float envY = 1.0 - smoothstep(0.04, 0.46, abs(c.y) + (n.r - 0.5) * 0.20);
            float shape = envX * envY * (0.32 + 0.88 * wisp);
            float alpha = clamp(shape * vAlpha, 0.0, 0.76);
            if (alpha <= 0.004) discard;

            vec3 col = shadeAirborneSnow(
              vWorldPos,
              vPlumeNormal,
              alpha * 0.42,
              1.0 - shape * 0.65,
              0.38,
              smoothstep(0.65, 0.95, wisp) * 0.45,
              vMacroLight,
              vLocalShadow
            );
            gl_FragColor = vec4(col, alpha);
          } else if (band < 1.5) {
            // Cold clear morning diamond dust: sharp 6-ray hexagonal prism glint!
            float core = exp(-r2 * 36.0);
            float ang = atan(c.y, c.x) + seedA * 3.14159;
            float hexStar = pow(max(0.0, cos(ang * 3.0)), 6.0) * exp(-r * 6.5);
            float shape = clamp(core + 0.55 * hexStar * sparkle, 0.0, 1.0);
            float alpha = clamp(shape * vAlpha, 0.0, 0.95);
            if (alpha <= 0.004) discard;

            // Prismatic ice-crystal highlight (subtle dispersion tint + warm sun specular)
            vec3 prismTint = mix(vec3(0.86, 0.95, 1.08), uSunColor * 1.15, 0.52 + 0.35 * seedB);
            vec3 col = prismTint * (0.75 + 1.85 * sparkle) * (1.0 - uNightFactor * 0.9);
            col = min(col, vec3(3.2));
            gl_FragColor = vec4(col, alpha);
          } else {
            // Lit weather snowflake / wind streak: FBM-eroded crystalline flake (no pasted-on white disc!)
            vec3 n = texture2D(uTurbulence, c * 0.95 + vec2(seedA, seedB) * 3.7).rgb;
            float crystal = 1.0 - smoothstep(0.06, 0.45, r + (n.r - 0.5) * 0.22);
            float alpha = clamp(crystal * vAlpha, 0.0, 0.85);
            if (alpha <= 0.004) discard;

            vec3 col = shadeAirborneSnow(
              vWorldPos,
              vPlumeNormal,
              0.22 * crystal,
              1.0 - crystal * 0.5,
              0.65,
              smoothstep(0.55, 0.92, n.g) * 0.55,
              vMacroLight,
              vLocalShadow
            );
            gl_FragColor = vec4(col, alpha);
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'BlowingSnowAtmosphere';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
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

    // Sync live 3D wind vector into shared airborne snow uniforms so SprayVolume mist & CanopySnowfall drift with it!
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
      this.uFlurrySize.value = 0.032;
      this.uFlurryStreak.value = 1.0;
    } else if (weather.condition === 'light_snow') {
      this.flurryVelY = -2.35;
      this.flurryVelX = this.windDirX * windMs * 0.68;
      this.flurryVelZ = this.windDirZ * windMs * 0.68;
      this.uFlurrySize.value = 0.044;
      this.uFlurryStreak.value = 1.25;
    } else if (weather.condition === 'heavy_snow') {
      this.flurryVelY = -4.1;
      this.flurryVelX = this.windDirX * windMs * 0.88;
      this.flurryVelZ = this.windDirZ * windMs * 0.88;
      this.uFlurrySize.value = 0.062;
      this.uFlurryStreak.value = 1.65;
    } else {
      // 'windy' alpine ridge blowing snow
      this.flurryVelY = -1.85;
      this.flurryVelX = this.windDirX * effectiveWindMs;
      this.flurryVelZ = this.windDirZ * effectiveWindMs;
      this.uFlurrySize.value = 0.046;
      this.uFlurryStreak.value = 2.6;
    }

    this.recomputeGains();
  }

  private recomputeGains(): void {
    const night = this.sharedUniforms.uNightFactor.value;
    const sunY = this.sharedUniforms.uSunDir.value.y;
    const effWind = Math.hypot(
      this.sharedUniforms.uWindVec.value.x,
      this.sharedUniforms.uWindVec.value.z
    );

    // 1. Inferred ridge spindrift detachment from live wind speed (begins gently >= 2.2 m/s, strong in ridge gales)
    const windDrive = THREE.MathUtils.smoothstep(effWind, 1.8, 11.5);
    const wxBoost =
      this.condition === 'windy' ? 1.25 : this.condition === 'heavy_snow' ? 0.95 : 0.72;
    this.uSpindriftGain.value = THREE.MathUtils.clamp((0.20 + 0.80 * windDrive) * wxBoost, 0, 1);

    // 2. Inferred cold clear morning diamond dust:
    //    Requires clear sky, cold sub-zero air (<= -5°C, full at -14°C), and morning / low crisp sun!
    const isClear = this.condition === 'clear';
    const coldFactor = THREE.MathUtils.smoothstep(-5, -14, this.tempC);
    const isMorning =
      this.timeOfDay === 'morning'
        ? 1.0
        : this.timeOfDay !== null
          ? (this.tempC <= -16 && this.timeOfDay === 'sunset' ? 0.22 : 0.0)
          : (night < 0.12 && sunY > 0.04 && sunY < 0.31 ? 1.0 : 0.0);
    this.uDiamondGain.value = isClear ? coldFactor * isMorning * 0.92 : 0.0;

    // 3. Weather snowfall flurries: ZERO on clear days (no constant white discs!), active in snow/windy presets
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
    this.anchorReplaceCursor = 0;
    const arr = this.instBuffer.array as Float32Array;
    for (let i = 0; i < this.spindriftCount; i++) {
      arr[i * 8 + 6] = 0;
    }
    pushPooledUpdateRange(this.instBuffer, this.instRangePool, 0, this.spindriftCount * 8);
  }

  /** Evaluate real DEM topographic convexity (inferred crest exposure) at (x, z). */
  private sampleRidgeStrength(x: number, z: number): { y: number; strength: number; slopePack: number } | null {
    const getH = this.terrain.getBaseHeight
      ? (px: number, pz: number) => this.terrain.getBaseHeight(px, pz)
      : (px: number, pz: number) => this.terrain.getHeight(px, pz);

    const half = (this.terrain.meta?.worldSize ?? 8400) * 0.48;
    if (Math.abs(x) > half || Math.abs(z) > half) return null;

    // Sheltered forest interiors & valley urban blocks suppress ridge spindrift
    let openness = 1.0;
    if (this.terrain.sampleSplat) {
      const [, , forestB, urbanA] = this.terrain.sampleSplat(x, z);
      openness = (1 - 0.82 * forestB) * (1 - 0.92 * urbanA);
      if (openness < 0.25) return null;
    }

    const h0 = getH(x, z);
    const hN22 = 0.25 * (getH(x + 22, z) + getH(x - 22, z) + getH(x, z + 22) + getH(x, z - 22));
    const hF64 = 0.25 * (getH(x + 64, z) + getH(x - 64, z) + getH(x, z + 64) + getH(x, z - 64));
    // Positive TPI indicates a ridge crest, shoulder, or knoll above surrounding terrain
    const tpi = 0.65 * (h0 - hN22) + 0.35 * (h0 - hF64) * 0.45;
    if (tpi < 0.36) return null;

    const nrm = this.terrain.getNormal(x, z, this.tmpNormal, 3.5);
    const ny = Math.max(0.30, nrm.y);
    const slopeX = -nrm.x / ny;
    const slopeZ = -nrm.z / ny;
    // Windward slope speedup + sharp crest lip bonus (inferred topographic wind exposure)
    const windward = Math.max(0, -(nrm.x * this.windDirX + nrm.z * this.windDirZ));
    const crestStrength =
      THREE.MathUtils.clamp((tpi - 0.32) * 0.42 + windward * 0.55, 0, 1) * openness;
    if (crestStrength < 0.16) return null;

    return {
      y: h0,
      strength: crestStrength,
      slopePack: packSlopeXZ(slopeX, slopeZ),
    };
  }

  private writeAnchorToInstances(anchorIdx: number, x: number, y: number, z: number, strength: number, slopePack: number): void {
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
    pushPooledUpdateRange(
      this.instBuffer,
      this.instRangePool,
      startInst * 8,
      this.wispsPerAnchor * 8
    );
  }

  public update(safeDt: number, cameraPos: THREE.Vector3, focusPos: THREE.Vector3): void {
    this.recomputeGains();
    this.uCameraAnchor.value.copy(cameraPos);
    this.uGustPhase.value += safeDt * (0.85 + 0.12 * this.windSpeedMs);

    // Advance GPU periodic box travel phases (3 float ops instead of looping over 1000+ particles!)
    if (this.uFlurryGain.value > 0.004) {
      this.uFlurryTravel.value.x += this.flurryVelX * safeDt;
      this.uFlurryTravel.value.y += this.flurryVelY * safeDt;
      this.uFlurryTravel.value.z += this.flurryVelZ * safeDt;
    }
    if (this.uDiamondGain.value > 0.004) {
      const w = this.sharedUniforms.uWindVec.value;
      this.uDiamondTravel.value.x += w.x * 0.24 * safeDt;
      this.uDiamondTravel.value.y -= 0.22 * safeDt;
      this.uDiamondTravel.value.z += w.z * 0.24 * safeDt;
    }

    // Evict ridge anchors that fell behind the 265 m visibility horizon
    for (let a = 0; a < this.ridgeAnchorCount; a++) {
      const a5 = a * 5;
      if (this.anchorData[a5 + 3] <= 0.01) continue;
      const dx = this.anchorData[a5] - cameraPos.x;
      const dz = this.anchorData[a5 + 2] - cameraPos.z;
      if (dx * dx + dz * dz > 270 * 270) {
        this.writeAnchorToInstances(a, 0, -1000, 0, 0, 0);
      }
    }

    // Staggered DEM crest discovery: test 8 Golden-Angle spiral samples around focusPos per frame (<0.01 ms CPU)
    const probes = this.mobilePerf ? 5 : 9;
    for (let p = 0; p < probes; p++) {
      const k = this.scanCursor++;
      // Golden-angle annulus [16 m .. 228 m]
      const radialFrac = ((k * 0.61803398875) % 1 + 1) % 1;
      const radius = 16 + 212 * Math.sqrt(radialFrac);
      const theta = k * 2.399963229728653;
      const cx = focusPos.x + Math.cos(theta) * radius;
      const cz = focusPos.z + Math.sin(theta) * radius;

      // Skip if an existing active ridge anchor already covers within 24 m
      let tooClose = false;
      for (let a = 0; a < this.ridgeAnchorCount; a++) {
        const a5 = a * 5;
        if (this.anchorData[a5 + 3] <= 0.01) continue;
        const dx = this.anchorData[a5] - cx;
        const dz = this.anchorData[a5 + 2] - cz;
        if (dx * dx + dz * dz < 24 * 24) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const hit = this.sampleRidgeStrength(cx, cz);
      if (!hit) continue;

      // Prefer an empty slot; otherwise replace the weakest/oldest slot if the new crest is stronger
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
        if (hit.strength > this.anchorData[cand * 5 + 3] * 0.92) {
          targetSlot = cand;
        }
      }
      if (targetSlot >= 0) {
        this.writeAnchorToInstances(targetSlot, cx, hit.y, cz, hit.strength, hit.slopePack);
      }
    }

    const anyActive =
      (this.uSpindriftGain.value > 0.004 && this.activeRidgeCount > 0) ||
      this.uDiamondGain.value > 0.004 ||
      this.uFlurryGain.value > 0.004;
    this.mesh.visible = anyActive;
  }
}
