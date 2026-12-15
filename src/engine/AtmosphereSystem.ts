import { alpineAir,alpineSun } from './AlpineAir';
import { winterGround, winterProjection } from './WinterCover';
import { winterLight, winterGLSL } from './EnvReflections';
import { ridgeMesh, ridgeLightGrid, stitchHorizon } from './RidgeMesh';
import { StaticVisibility } from './StaticVisibility';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { LiveWeatherInfo, TimeOfDay } from '../types';
import type { HeightFieldSource } from './TerrainLightBaker';
import { createNeutralLightTexture } from './TerrainLighting';
import { getTileableNoiseLUT, wallScan } from './TerrainField';
import { setEnvironmentTexture } from './EnvReflections';

export interface AtmospherePreset {
  elevation: number;
  azimuth: number;
  turbidity: number;
  rayleigh: number;
  mieCoefficient: number;
  mieDirectionalG: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
  nightFactor: number;
  cloudTint: number;
  cloudRim: number;
  cloudOpacity: number;
  /**
   * Scene-wide sky-environment (IBL) intensity. Kept low on purpose: a physically bright sky PMREM floods
   * the snow with ambient light and flattens the whole frame. Glossy materials opt into strong reflections
   * separately (see EnvReflections.ts).
   */
  envIntensity: number;
}

const PRESETS: Record<TimeOfDay, AtmospherePreset> = {
  morning: {
    elevation: 16,
    azimuth: 118,
    turbidity: 3.2,
    rayleigh: 1.6,
    mieCoefficient: 0.0045,
    mieDirectionalG: 0.82,
    sunColor: 0xffdeb8,
    sunIntensity: 3.4,
    // Soft alpine sky + snow bounce fill: keeps shadows luminous blue-grey without over-brightening protagonist or snow
    hemiSky: 0x84a9dd,
    hemiGround: 0xbec8d3,
    hemiIntensity: 1.47,
    fogColor: 0xb8cfe8,
    fogDensity: 0.00008,
    exposure: 0.86,
    nightFactor: 0.0,
    cloudTint: 0xeaf2fc,
    cloudRim: 0xffd7a8,
    cloudOpacity: 0.72,
    envIntensity: 0.18,
  },
  noon: {
    elevation: 36,
    azimuth: 195,
    turbidity: 1.6,
    rayleigh: 1.85,
    mieCoefficient: 0.0018,
    mieDirectionalG: 0.80,
    sunColor: 0xfff8eb,
    sunIntensity: 3.6,
    // Integrate a brighter lower hemisphere over snow. The upper
    // hemisphere stays cool so the sun-facing slopes retain contrast.
    hemiSky: 0x7da2d2,
    hemiGround: 0xd6e1ee,
    hemiIntensity: 1.78,
    fogColor: 0x99bfe6,
    fogDensity: 0.000046,
    exposure: 0.84,
    nightFactor: 0.0,
    cloudTint: 0xf4f8ff,
    cloudRim: 0xffffff,
    cloudOpacity: 0.52,
    envIntensity: 0.18,
  },
  sunset: {
    elevation: 7.5,
    azimuth: 286,
    turbidity: 6.4,
    rayleigh: 2.85,
    mieCoefficient: 0.0080,
    mieDirectionalG: 0.88,
    sunColor: 0xffa65c,
    sunIntensity: 3.15,
    // Luminous golden-hour sky + bright snow-bounce fill: soft, airy, low-contrast sunset without gloomy shadows
    hemiSky: 0xa8b8e2,
    hemiGround: 0x968ca8,
    hemiIntensity: 1.78,
    fogColor: 0xd4a89a,
    fogDensity: 0.000052,
    exposure: 0.99,
    nightFactor: 0.22,
    cloudTint: 0x747ca3,
    cloudRim: 0xff9a4d,
    cloudOpacity: 0.68,
    envIntensity: 0.28,
  },
  night: {
    elevation: -8,
    azimuth: 270,
    turbidity: 1.5,
    rayleigh: 0.6,
    mieCoefficient: 0.002,
    mieDirectionalG: 0.7,
    sunColor: 0x5d84c9,
    sunIntensity: 0.62, // Deep starry moonlight off-piste -> crisp contrast against floodlit pistes
    hemiSky: 0x1a3158,
    hemiGround: 0x0d172a,
    hemiIntensity: 0.42,
    fogColor: 0x060c18,
    fogDensity: 0.000125,
    exposure: 1.06,
    nightFactor: 1.0,
    cloudTint: 0x0e192e,
    cloudRim: 0x2b436e,
    cloudOpacity: 0.30,
    envIntensity: 0.10,
  },
};

export function createSoftDiscTexture(innerHex = '#ffffff', midHex = 'rgba(255,255,255,0.45)'): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.35, midHex);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class AtmosphereSystem {
  public sky: Sky;
  public sunLight: THREE.DirectionalLight;
  readonly snowDepth?:THREE.DepthTexture;
  public hemiLight: THREE.HemisphereLight;
  public sunDir = new THREE.Vector3();
  public sunColor = new THREE.Color(0xff9b48);
  public fog: THREE.FogExp2;
  private starField: THREE.Points;
  private sunGlow: THREE.Sprite;
  private sunsetDome: THREE.Mesh;
  private sunsetUniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunsetStrength: { value: number };
    uDayStrength: { value: number };
    uAltFactor: { value: number };
  };
  private cloudDome: THREE.Mesh;
  private cloudUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uCloudTint: { value: THREE.Color };
    uCloudRim: { value: THREE.Color };
    uOpacity: { value: number };
    uSunsetStrength: { value: number };
  };
  private horizonPeaks: THREE.Group;
  private peakUniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunsetStrength: { value: number };
    uNightFactor: { value: number };
    uFogColor: { value: THREE.Color };
    uAirDensity: { value: number };
    uWaterLevelY: { value: number };
    uBaseElev: { value: number };
    uOuterSunVis: { value: THREE.Texture };
    uOuterSkyVis: { value: THREE.Texture };
    uOuterBounds: { value: THREE.Vector4 };
    uOuterLightStrength: { value: number };
  };
  private outerHeights: Float32Array | null = null;
  private outerGridSize = 0;
  private outerWorldSize = 0;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  public nightFactor = 0.42;
  private currentPresetMode: TimeOfDay = 'sunset';
  private activeWeather: LiveWeatherInfo | null = null;
  private geoLatDeg = 47.83;
  private geoLonDeg = 88.14;
  private geoPeakElevM = 1325;
  public lastSolarAzimuthDeg = 226.1;
  public lastSolarElevationDeg = 6.5;
  private mobilePerf = false;
  private shadowMapSize = 4096;
  private currentShadowExtent = 0;
  private tmpShadowTarget = new THREE.Vector3();
  private tmpLightRight = new THREE.Vector3();
  private tmpLightUp = new THREE.Vector3();
  private tmpWorldUp = new THREE.Vector3(0, 1, 0);

  /** Calibrates solar elevation, azimuth & high-altitude Rayleigh/Mie clarity from real resort GPS & altitude! */
  public setGeoContext(latDeg: number, peakElevM: number, lonDeg = 88.14): void {
    this.geoLatDeg = latDeg;
    this.geoLonDeg = lonDeg;
    this.geoPeakElevM = peakElevM;
    this.applyPreset(this.currentPresetMode);
  }

  /**
   * Computes physically accurate winter ski-season solar elevation & compass azimuth
   * (0°=N, 90°=E, 180°=S, 270°=W) for any resort's real GPS latitude using spherical astronomy:
   *   cos(A) = (sin(δ) - sin(φ)·sin(α)) / (cos(φ)·cos(α))
   * Uses real current date declination during winter ski season (Nov–Mar in NH / May–Sep in SH),
   * and peak winter ski-season declination (Jan 15 δ=-21.2° / Jul 15 δ=+21.5°) in off-season months.
   */
  private computeRealSolarPosition(mode: TimeOfDay): { elevDeg: number; azimuthDeg: number } {
    const latDeg = THREE.MathUtils.clamp(this.geoLatDeg, -66, 66);
    const isNorth = latDeg >= 0;
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
    const inRealWinter = isNorth
      ? dayOfYear >= 305 || dayOfYear <= 80
      : dayOfYear >= 125 && dayOfYear <= 265;
    const declDeg = inRealWinter
      ? -23.44 * Math.cos(THREE.MathUtils.degToRad((360 / 365) * (dayOfYear + 10)))
      : isNorth
        ? -21.2
        : 21.5;

    const phi = THREE.MathUtils.degToRad(latDeg);
    const delta = THREE.MathUtils.degToRad(declDeg);
    const noonElevDeg = THREE.MathUtils.clamp(90 - Math.abs(latDeg - declDeg), 12, 76);

    if (mode === 'noon') {
      return {
        elevDeg: noonElevDeg,
        azimuthDeg: latDeg >= declDeg ? 180 : 0,
      };
    }

    if (mode === 'night') {
      return { elevDeg: -8, azimuthDeg: 270 };
    }

    // Golden-hour sunset (6.5° above horizon) or crisp winter morning (~58% of noon elevation, capped 9°..16°)
    const targetElevDeg =
      mode === 'sunset'
        ? Math.min(6.5, noonElevDeg * 0.45)
        : THREE.MathUtils.clamp(noonElevDeg * 0.58, 9.5, 16.0);
    const alpha = THREE.MathUtils.degToRad(targetElevDeg);
    const cosDenom = Math.max(1e-4, Math.cos(phi) * Math.cos(alpha));
    const cosAz = THREE.MathUtils.clamp(
      (Math.sin(delta) - Math.sin(phi) * Math.sin(alpha)) / cosDenom,
      -1,
      1
    );
    const eastAzDeg = THREE.MathUtils.radToDeg(Math.acos(cosAz));
    // Subtle longitude solar-angle flavor does not shift true compass azimuth (which depends strictly on φ, δ, α)
    void this.geoLonDeg;
    return {
      elevDeg: targetElevDeg,
      azimuthDeg: mode === 'sunset' ? 360 - eastAzDeg : eastAzDeg,
    };
  }

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, mobilePerf = false) {
    this.mobilePerf = mobilePerf;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.sky = new Sky();
    this.sky.scale.setScalar(28000);
    this.sky.userData.noAO = true;
    // Sky writes far depth in its vertex shader. Fill only pixels left
    // uncovered by opaque terrain and structures, before the cloud domes.
    this.sky.renderOrder=1000;
    scene.add(this.sky);

    // 4K Razor-Sharp Shadow Map on desktop; crisp 2K shadow map on mobile (4.6cm/texel in tight 48m ski cascade!)
    this.sunLight = new THREE.DirectionalLight(0xff9b48, 2.9);
    this.sunLight.castShadow = true;
    const shadowSize = mobilePerf ? 2048 : 4096;
    this.shadowMapSize = shadowSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    {
      // The ordinary colour attachment still feeds three's other
      // materials. Reuse its depth attachment for filtering the piste.
      const size=Math.min(shadowSize,renderer.capabilities.maxTextureSize);
      const depth=this.snowDepth=new THREE.DepthTexture(size,size);
      depth.compareFunction=THREE.LessEqualCompare;
      depth.magFilter=depth.minFilter=THREE.LinearFilter;
      const target=new THREE.WebGLRenderTarget(size,size,{
        depthTexture:depth,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter
      });
      this.sunLight.shadow.map=target;
    }
    this.sunLight.shadow.camera.near = 200;
    this.sunLight.shadow.camera.far = 3200;
    this.sunLight.shadow.bias = mobilePerf ? -0.00055 : -0.00035;
    this.sunLight.shadow.normalBias = mobilePerf ? 0.065 : 0.045;
    this.setShadowFrustum(1400);
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x5c82c7, 0x2c3654, 0.68);
    scene.add(this.hemiLight);

    this.fog = new THREE.FogExp2(0xb8a3b4, 0.000084);
    scene.fog = this.fog;

    this.starField = this.buildStarField();
    scene.add(this.starField);

    this.sunsetUniforms = {
      uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.25).normalize() },
      uSunsetStrength: { value: 1.0 },
      uDayStrength: { value: 0.0 },
      uAltFactor: { value: 0.2 },
    };
    this.sunsetDome = this.buildSunsetHorizonDome();
    this.sunsetDome.userData.noAO = true;
    scene.add(this.sunsetDome);

    this.sunGlow = this.buildSunGlow();
    this.sunGlow.userData.noAO = true;
    scene.add(this.sunGlow);

    this.cloudUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.25).normalize() },
      uCloudTint: { value: new THREE.Color(0x56608a) },
      uCloudRim: { value: new THREE.Color(0xff8538) },
      uOpacity: { value: 0.72 },
      uSunsetStrength: { value: 1.0 },
    };
    this.cloudDome = this.buildCloudDome();
    this.cloudDome.userData.noAO = true;
    scene.add(this.cloudDome);

    this.peakUniforms = {
      uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.25).normalize() },
      uSunColor: { value: new THREE.Color(0xff8e3c) },
      uSunsetStrength: { value: 1.0 },
      uNightFactor: { value: 0.36 },
      uFogColor: { value: new THREE.Color(0xc99482) },
      uAirDensity: { value:this.fog.density },
      uWaterLevelY: { value: -99999.0 },
      uBaseElev: { value: 865.0 },
      uOuterSunVis: { value: createNeutralLightTexture() },
      uOuterSkyVis: { value: createNeutralLightTexture() },
      uOuterBounds: { value: new THREE.Vector4(-28000, -28000, 56000, 56000) },
      uOuterLightStrength: { value: 1.0 },
    };
    this.horizonPeaks = new THREE.Group();
    scene.add(this.horizonPeaks);

    this.applyPreset('sunset');
  }

  /**
   * Signature Altay Jiangjunshan "橘子海夕阳 & 蓝调天穹" Multi-Band Twilight Scattering Dome:
   * Renders rich Rayleigh-Ozone-Mie horizon bands (molten amber solar core -> tangerine/coral horizon ->
   * rose-violet afterglow -> deep sapphire "Blue Hour" zenith) that stay luminous even during light snow!
   */
  private buildSunsetHorizonDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(22500, 64, 32);
    const mat = new THREE.ShaderMaterial({
      uniforms: {...this.sunsetUniforms, uWinter:{value:winterLight()}},
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: winterGLSL + `
        uniform vec3 uSunDir;
        uniform float uSunsetStrength;
        uniform float uDayStrength;
        uniform float uAltFactor;
        varying vec3 vDir;

        void main() {
          if (uSunsetStrength <= 0.01 && uDayStrength <= 0.01) discard;
          vec3 d = normalize(vDir);
          if (d.y < -.16) discard;

          vec3 sDir = normalize(uSunDir);
          vec2 dHoriz = normalize(vec2(d.x, d.z) + vec2(1e-5));
          vec2 sHoriz = normalize(vec2(sDir.x, sDir.z) + vec2(1e-5));
          float azAlign = clamp(dot(dHoriz, sHoriz) * 0.5 + 0.5, 0.0, 1.0);
          float sunDot = max(dot(d, sDir), 0.0);

          // 1) Crisp High-Altitude Cobalt-Sapphire Daytime Alpine Sky (ACES-calibrated so noon sky NEVER washes white!)
          vec3 dayZenith = mix(vec3(0.038, 0.16, 0.48), vec3(0.022, 0.11, 0.40), uAltFactor);
          vec3 dayMid = mix(vec3(0.10, 0.31, 0.68), vec3(0.07, 0.25, 0.62), uAltFactor);
          vec3 dayHorizon = mix(vec3(0.28, 0.52, 0.82), vec3(0.22, 0.45, 0.78), uAltFactor * 0.5);
          vec3 dayCol = mix(dayHorizon, dayMid, smoothstep(-0.04, 0.10, d.y));
          dayCol = mix(dayCol, dayZenith, smoothstep(0.08, 0.42, d.y));
          float daySunGlow = pow(max(sunDot, 0.0001), 28.0) * 0.55 + pow(max(sunDot, 0.0001), 5.0) * 0.14;
          float daySunDisc = smoothstep(0.9991, 0.99985, sunDot) * 1.45;
          float compass = atan(dHoriz.y,dHoriz.x)-atan(sHoriz.y,sHoriz.x)+.63;
          float up = winterSkyY(d.y);
          vec3 clouds = winterRadiance(vec3(cos(compass),up,sin(compass)));
          vec3 naturalSky = pow(max(clouds,vec3(.0)),vec3(.4545));
          float haze = 1.-smoothstep(-.04,.25,d.y);
          dayCol = mix(dayCol,naturalSky,.62);
          dayCol = mix(dayCol,vec3(.81,.862,.96),haze*.51);
          dayCol += vec3(1.15, 1.06, 0.92) * (daySunGlow + daySunDisc);

          // 2) Signature Golden-Tangerine & Rose Sunset Sky ("橘子海夕阳 & 蓝调天穹")
          float hBand = exp(-max(d.y + 0.01, 0.0) * 7.2);
          float midBand = exp(-max(d.y - 0.06, 0.0) * 3.8) * smoothstep(-0.04, 0.06, d.y);
          float zenithBand = smoothstep(0.12, 0.56, d.y);

          vec3 moltenGold = vec3(1.28, 0.56, 0.14);
          vec3 tangerine = vec3(1.06, 0.34, 0.14);
          vec3 roseMagenta = vec3(0.66, 0.27, 0.46);
          vec3 cobaltBlueHour = vec3(0.10, 0.20, 0.44);

          float solarFocus = pow(max(azAlign, 0.0001), 2.0);
          vec3 horizonCol = mix(roseMagenta, tangerine, solarFocus);
          horizonCol = mix(horizonCol, moltenGold, pow(max(sunDot, 0.0001), 4.0));

          vec3 skyGrad = mix(horizonCol, roseMagenta * 0.95, clamp(d.y * 2.8, 0.0, 1.0));
          skyGrad = mix(skyGrad, cobaltBlueHour, zenithBand);

          // Soft molten-gold solar orb + silky radial Mie aureole (zero hard edge or bloom clipping)
          float sunCore = smoothstep(0.99935, 0.99988, sunDot) * 1.45;
          float sunInnerHalo = pow(max(sunDot, 0.0001), 96.0) * 0.58;
          float sunAureole = pow(max(sunDot, 0.0001), 22.0) * 0.44 + pow(max(sunDot, 0.0001), 5.0) * 0.20;
          vec3 sunsetCol = skyGrad + vec3(1.32, 0.66, 0.22) * (sunCore + sunInnerHalo + sunAureole);

          float sunsetAlpha = clamp((hBand * (0.88 + 0.12 * solarFocus) + midBand * 0.72 + zenithBand * 0.78 + sunAureole * 0.45) * uSunsetStrength, 0.0, 0.98);
          vec3 finalCol = mix(dayCol, sunsetCol, clamp(uSunsetStrength, 0.0, 1.0));
          float alpha = clamp(max(uDayStrength * 0.96, sunsetAlpha), 0.0, 0.98);
          gl_FragColor = vec4(finalCol,alpha*smoothstep(-.16,-.055,d.y));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -2;
    return m;
  }

  /** Procedural Volumetric Alpine Cirrus & Lenticular Clouds illuminated warm tangerine-gold by the sunset sun! */
  private buildCloudDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(16500, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.cloudUniforms, uCloudNoise: { value: getTileableNoiseLUT() } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uCloudTint;
        uniform vec3 uCloudRim;
        uniform float uOpacity;
        uniform float uSunsetStrength;
        varying vec3 vDir;

        uniform sampler2D uCloudNoise;
        float fbm(vec2 p) {
          vec2 q = mat2(.8, .6, -.6, .8) * p;
          return texture2D(uCloudNoise, p * .125).g * .79
               + texture2D(uCloudNoise, q * .42).g * .21;
        }
        void main() {
          vec3 d = normalize(vDir);
          if (d.y < 0.04) discard;
          // Project dome onto high-altitude cloud plane (y = 3.2km)
          vec2 uv = (d.xz / (d.y + 0.16)) * 1.45;
          vec2 wind = vec2(uTime * 0.008, uTime * 0.003);
          float n1 = fbm(uv + wind);
          float n2 = fbm(uv * 2.1 - wind * 1.4 + vec2(n1 * 0.85));
          float density = smoothstep(0.42, 0.80, n1 * 0.6 + n2 * 0.48);
          // Fade gently near horizon so clouds merge seamlessly with alpine haze
          float horizonFade = smoothstep(0.04, 0.24, d.y);
          float alpha = density * horizonFade * uOpacity * 0.48;
          if (alpha < 0.01) discard;

          // Molten tangerine-gold & rose forward Mie scattering rim toward sunset sun!
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float rim = pow(max(sunDot, 0.0001), 3.2) * 0.92 + pow(max(sunDot, 0.0001), 14.0) * 0.78;
          float underGlow = (1.0 - smoothstep(0.04, 0.32, d.y)) * uSunsetStrength * 0.55;
          vec3 warmCoral = vec3(1.0, 0.48, 0.28);
          vec3 rimCol = mix(uCloudRim, warmCoral, underGlow * 0.55);
          vec3 col = mix(uCloudTint, rimCol, clamp(rim + underGlow + (1.0 - density) * 0.36, 0.0, 1.0));
          // A second sample toward the sun gives the underside depth and a lit edge.
          float occluder = fbm(uv + wind + .19*uSunDir.xz);
          float relief = clamp(.95 + (n1 - occluder) * 1.1 - density*.18,.60,1.16);
          col *= mix(vec3(.92,.96,1.),vec3(1.),relief*.8) * relief;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -1;
    return m;
  }

  /**
   * 100% REAL-DATA 56km x 56km Surrounding Satellite Topography (AWS Terrarium Z11):
   * Replaces procedural fake peaks with the EXACT real mountains, valleys, plains & lakes
   * surrounding each ski resort from 4km out to 28km in every compass direction!
   */
  public horizonVisibility?: StaticVisibility;
  public async loadRealOuterVista(dataDir: string, rock: THREE.Texture, scree:THREE.Texture, cover:THREE.Texture): Promise<void> {
    const cleanDir = dataDir.replace(/\/$/, '');
    try {
      const [meta, binBuf, ridge] = await Promise.all([
        fetch(`${cleanDir}/outer_vista_meta.json`).then((r) =>
          r.json() as Promise<{
            gridSize: number;
            outerWorldSize: number;
            innerWorldSize: number;
            baseElev: number;
            minElev: number;
            maxElev: number;
            waterLevelElev: number | null;
          }>
        ),
        fetch(`${cleanDir}/outer_vista_dem.bin`).then((r) => r.arrayBuffer()),
        fetch(`${cleanDir}/ridge_mesh.bin`).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null),
      ]);

      // Clear any previous outer vista meshes
      while (this.horizonPeaks.children.length > 0) {
        const child = this.horizonPeaks.children[0] as THREE.Mesh;
        this.horizonPeaks.remove(child);
        child.geometry?.dispose();
        if (child.material) (child.material as THREE.Material).dispose();
      }

      const gs = meta.gridSize;
      const u16 = new Uint16Array(binBuf);
      const span = meta.maxElev - meta.minElev;
      const halfOuter = meta.outerWorldSize * 0.5;
      const innerHalf = meta.innerWorldSize * 0.5;

      // Keep a float copy of the real outer DEM for the GPU macro-light bake (56 km horizon shadows + AO).
      const outerH = new Float32Array(gs * gs);
      for (let i = 0; i < gs * gs; i++) {
        outerH[i] = meta.minElev + (u16[i] / 65535.0) * span - meta.baseElev;
      }
      this.outerHeights = outerH;
      this.outerGridSize = gs;
      this.outerWorldSize = meta.outerWorldSize;
      this.peakUniforms.uOuterBounds.value.set(-halfOuter, -halfOuter, meta.outerWorldSize, meta.outerWorldSize);

      const regularGrid = () => {
        const positions = new Float32Array(gs * gs * 3);
        const indices: number[] = [];

        for (let iy = 0; iy < gs; iy++) {
          const z = -halfOuter + (iy / (gs - 1)) * meta.outerWorldSize;
          for (let ix = 0; ix < gs; ix++) {
            const x = -halfOuter + (ix / (gs - 1)) * meta.outerWorldSize;
            const idx = iy * gs + ix;
            const realElev = meta.minElev + (u16[idx] / 65535.0) * span;
            let y = realElev - meta.baseElev;

            // Gently tuck the narrow overlap lip beneath the high-res inner Z14 DEM so there is ZERO Z-fighting!
            const maxCoord = Math.max(Math.abs(x), Math.abs(z));
            if (maxCoord < innerHalf + 260) {
              const tuck = 1.0 - THREE.MathUtils.smoothstep(maxCoord, innerHalf - 380, innerHalf + 260);
              y -= tuck * 36.0;
            }
            // Subtle Earth-curvature & outer edge drop at 26km..28km so horizon merges seamlessly into sky haze
            const rDist = Math.hypot(x, z);
            if (rDist > halfOuter * 0.88) {
              const edgeFade = THREE.MathUtils.smoothstep(rDist, halfOuter * 0.88, halfOuter * 1.15);
              y -= edgeFade * 180.0;
            }

            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;
          }
        }

        const holeHalf = innerHalf - 420;
        for (let iy = 0; iy < gs - 1; iy++) {
          const zMid = -halfOuter + ((iy + 0.5) / (gs - 1)) * meta.outerWorldSize;
          for (let ix = 0; ix < gs - 1; ix++) {
            const xMid = -halfOuter + ((ix + 0.5) / (gs - 1)) * meta.outerWorldSize;
            // Skip quads strictly inside the high-res inner Z14 terrain tile
            if (Math.abs(xMid) < holeHalf && Math.abs(zMid) < holeHalf) continue;
            const a = iy * gs + ix;
            const b = a + 1;
            const c = (iy + 1) * gs + ix;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      };

      let geo:THREE.BufferGeometry;
      try {
        geo=ridge ? ridgeMesh(ridge,meta) : regularGrid();
      } catch (err) {
        console.warn('Using regular horizon DEM',err);
        geo=regularGrid();
      }
      this.peakUniforms.uBaseElev.value = meta.baseElev;
      this.peakUniforms.uWaterLevelY.value =
        meta.waterLevelElev !== null && meta.waterLevelElev !== undefined
          ? meta.waterLevelElev - meta.baseElev
          : -99999.0;

      const mat = new THREE.ShaderMaterial({
        uniforms: { ...this.peakUniforms, uAlpineSun:alpineSun, uWinterCover:{value:cover}, uErosion:{value:scree}, uRelief: {value:rock}, uRidgeNoise: { value: getTileableNoiseLUT() } },
        vertexShader: `
          ${winterProjection}
          centroid varying vec3 vNormalW;
          centroid varying vec3 vWorldPos;
          void main() {
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vSurvey=projectSnow(wp.xz);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSunsetStrength;
          uniform float uNightFactor;
          uniform vec3 uFogColor;
          uniform float uAirDensity;
          ${alpineAir}
          uniform float uWaterLevelY;
          uniform float uBaseElev;
          uniform sampler2D uOuterSunVis;
          uniform sampler2D uOuterSkyVis;
          uniform vec4 uOuterBounds;
          uniform float uOuterLightStrength;
          centroid varying vec3 vNormalW;
          centroid varying vec3 vWorldPos;

          uniform sampler2D uRelief;
          uniform sampler2D uErosion;
          uniform sampler2D uRidgeNoise;
          ${winterGround(true)}
          ${wallScan}
          float fbm(vec2 p) {
            return texture2D(uRidgeNoise, p * .125).g;
          }

          void main() {
            vec3 baseN = normalize(vNormalW);
            vec3 face=surveySlope(vWorldPos.xz,baseN);
            vec2 surveyBend=face.rg-baseN.xz;
            vec2 oriented=mix(baseN.xz,face.rg,.966);
            baseN=normalize(vec3(oriented.x,sqrt(max(.035,1.-dot(oriented,oriented))),oriented.y));
            vec3 sDir = normalize(uSunDir);
            float absElevM = vWorldPos.y + uBaseElev;

            // Subtle realistic alpine crag & strata micro-relief on real Z11 satellite slopes
            vec2 pXZ = vWorldPos.xz * 0.0012;
            float nMacro = fbm(pXZ + vec2(absElevM * 0.0015));
            float nCrag = 1.0 - abs(fbm(pXZ * 3.0 - vec2(absElevM * 0.0038)) * 2.0 - 1.0);
            // Broad glacial folds and finer broken faces use independent projections.
            vec2 rockUV = vWorldPos.xz * .0013 + vec2(.00034,.00073)*absElevM;
            vec3 detail = textureGrad(uRelief,rockUV+vec2(.081*nMacro,.064*nCrag),
              dFdx(rockUV)*.78,dFdy(rockUV)*.78).rgb;
            vec3 fold = texture2D(uRelief, mat2(.6,.8,-.8,.6)*rockUV*.28).rgb;
            // Light catches small shoulders inside a DEM face. The fine
            // relief rotates independently of the larger wind-scoured flutes.
            // Keep the relief anchored to this valley. Repeating the
            // elevation survey as a detail tile duplicated whole ravines.
            vec3 spines=vec3(clamp(surveyBend,-.19,.19),.36*face.b+.19*(fold.b-.5));
            // Openness is a lighting cue. Preserve the surveyed gradient at
            // breaks of slope without drawing a bright and a dark contour
            // around every convex roll in the distance.
            float ridgeLine=clamp(face.b*.96,-.34,.3);
            float slope = length(baseN.xz);
            float exposure = smoothstep(.11,.45,slope+.20*(nMacro-.51)+.12*(fold.b-.45));
            vec2 relief = (detail.rg-.5)*.64 + (fold.rg-.5)*.36;
            vec2 fineSlope=spines.rg*(.062+exposure*.22);
            vec3 n = normalize(baseN+vec3(fineSlope.x,0.,fineSlope.y)+vec3(relief.x,0.,-relief.y)*(.21+exposure*.84));
            vec3 fissure = textureGrad(uRelief,rockUV*3.13+vec2(.033*detail.b,.061*nMacro),
              dFdx(rockUV)*2.63,dFdy(rockUV)*2.63).rgb;
            float broken = .78*(.49-detail.b)+.52*(fold.b-.5)+.43*(.51-fissure.b);
            float rib = dot(detail.rg-.5,vec2(.52,-.37))+dot(fissure.rg-.5,vec2(.48,.52));
            // Cut talus into sloping ledges. Wind-packed gullies retain
            // snow even where a neighbouring spur is bare.
            vec3 chip=wallSample(uRelief,vWorldPos,baseN,vec2(.0047,.0097),.13*fold.rg);
            float spurs=(chip.b-.51)*.94+dot(chip.rg-.5,vec2(.43,-.69));
            float branch=.54*spines.b+.34*dot(spines.rg,vec2(.65,.76));
            float scour=dot(baseN.xz,vec2(-.43,.68))*.16;
            float cliffMask = smoothstep(.407,.629,.36*length(n.xz)+.62*slope+broken*.66+rib*.92+
                spurs*(.43+1.37*exposure)+scour+(.13+exposure*.48)*ridgeLine+.37*branch);
            cliffMask *= mix(.036,.83,exposure);
            // Keep the oblique survey registered across the horizon seam.
            // A large displacement is tens of metres at the edge of the map.
            vec3 measured=winterMask(vWorldPos.xz,(spines.rg+chip.rg-.5)*(.39*exposure));
            // A mixed survey pixel usually contains some snow. At a
            // grazing angle, thresholding its footprint as one exposed
            // cliff turns a whole gully into a black stripe. Resolve loose
            // debris separately from steep, contiguous rock faces.
            float coverage=clamp(measured.x+.24*measured.z+.1*spurs+.063*branch,0.,1.);
            float mantle=smoothstep(.164,.845,coverage);
            float escarpment=smoothstep(.30,.658,slope+.14*branch);
            float stone=max(coverage*(.22+.28*exposure),mantle*(.69+.21*escarpment));
            float fissures=cliffMask*(.12+.33*escarpment+.42*mantle);
            cliffMask=mix(cliffMask,max(stone,fissures),measured.y);
            // Beyond the survey keep snow in hollows and on high ridges.
            // Resolve rock along drainage lines below the skyline.
            float summit=smoothstep(175.,960.,vWorldPos.y);
            cliffMask*=1.-(1.-measured.y)*(.34+.36*summit)*(1.-smoothstep(.22,.58,ridgeLine+scour));
            cliffMask*=.61+.39*smoothstep(-.13,.13,ridgeLine+.5*branch+.19*spurs);

            n=normalize(n+vec3(chip.r-.5,0.,.5-chip.g)*(.14+.6*exposure));
            n = normalize(n+vec3(fissure.r-.5,0.,.5-fissure.g)*(.26+.77*exposure));
            vec3 darkRock = mix(vec3(.084,.082,.084),vec3(.151,.112,.078),smoothstep(-.27,.32,scour+branch+broken))*(.53+detail.b+fold.b*.45);
            vec3 winterSnow = mix(vec3(.62,.72,.86), vec3(.95,.96,.99),
                clamp(.22+nMacro*.51+detail.b*.34,0.,1.));
            // Broken ledges should not lose their contrast in the
            // broad snow-covered part of a DEM cell.
            vec3 albedo = mix(winterSnow, darkRock, cliffMask * .92);
            albedo*=1.+clamp((detail.b-fissure.b)*(.42+.9*exposure),-.32,.24);
            albedo*=1.-measured.y*measured.x*vec3(.29,.32,.36)-.79*measured.z;
            albedo *= 1.+(.119+.24*exposure)*ridgeLine+.16*branch*exposure;
            albedo *= 1.+clamp(rib,-.21,.19)*(.21+.56*exposure);
            albedo *= (.74+.23*fold.b+.08*nCrag+.17*fissure.b)*(1.+spurs*(.15+.43*exposure));
            // Real Frozen Sapphire Sayram Lake basin when elevation is at 2073.5m water level!
            float isLake = step(vWorldPos.y, uWaterLevelY + 2.5) * step(-50000.0, uWaterLevelY);
            if (isLake > 0.5) {
              float iceWave = fbm(vWorldPos.xz * 0.0008);
              float crack = pow(max(1.0 - abs(sin(vWorldPos.x * 0.006 + iceWave * 3.2) * cos(vWorldPos.z * 0.006 - iceWave * 2.6)), 0.0), 16.0);
              albedo = mix(vec3(0.08, 0.26, 0.52), vec3(0.24, 0.52, 0.78), iceWave) + vec3(0.65, 0.82, 0.96) * crack * 0.30;
              n = vec3(0.0, 1.0, 0.0);
            }

            float ndl = max(dot(n, sDir), 0.0);
            vec2 oUv = clamp((vWorldPos.xz - uOuterBounds.xy) / uOuterBounds.zw, 0.0, 1.0);
            float oSun = mix(1.0, texture2D(uOuterSunVis, oUv).r, uOuterLightStrength);
            float oSky = mix(1.0, texture2D(uOuterSkyVis, oUv).r * 1.5, uOuterLightStrength);
            vec3 shadowAmbient = mix(vec3(0.38, 0.48, 0.68), vec3(0.07, 0.10, 0.19), uNightFactor);
            shadowAmbient = mix(shadowAmbient, vec3(0.44, 0.42, 0.60), uSunsetStrength * 0.58);
            shadowAmbient *= mix(1.0, clamp(oSky, 0.53, 1.11), 0.88);
            // Snowbanks facing the valley floor receive bounced light.
            // Dark slots receive less of the cool sky than exposed ridges.
            float trough=clamp(-ridgeLine*1.7-.45*branch,0.,.43)*exposure;
            shadowAmbient*=1.-.61*trough;
            float returnFlux=(.12+.66*min(.59,slope)+.37*trough)
              *(1.-oSun)*smoothstep(.01,.22,sDir.y)*(1.-uNightFactor);
            shadowAmbient+=vec3(.41,.435,.54)*returnFlux*(1.-.7*cliffMask);
            shadowAmbient+=vec3(.096,.085,.08)*(slope+trough*.4)*(1.-uNightFactor)*(1.-cliffMask);

            vec3 sunTint = mix(uSunColor, vec3(1.0, 0.54, 0.30), uSunsetStrength * 0.55);
            float sunCatch = ndl * (1.0 - uNightFactor * 0.86) * oSun;
            vec3 lit = albedo * (shadowAmbient + sunTint * sunCatch * (1.18 + uSunsetStrength * 0.55));

            vec3 finalCol=throughAir(lit,vWorldPos,uFogColor,uAirDensity);
            gl_FragColor = vec4(finalCol, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        fog: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      mesh.userData.noAO = true;
      mesh.renderOrder=950;
      mesh.name = 'RealOuterVista56km';
      this.horizonVisibility = undefined;
      this.horizonPeaks.add(mesh);
    } catch (err) {
      console.warn('Outer 56km satellite vista unavailable for', cleanDir, err);
    }
  }

  public joinTerrain(ground:THREE.BufferGeometry){
    const mesh=this.horizonPeaks.children[0] as THREE.Mesh|undefined;
    if(!mesh)return;
    if(stitchHorizon(mesh.geometry,ground,this.outerWorldSize)&&mesh.geometry.userData.adaptive){
      const res=this.mobilePerf?513:1025;
      const raster=ridgeLightGrid(mesh.geometry,ground,this.outerWorldSize,res);
      if(raster){
        this.outerHeights=raster;
        this.outerGridSize=res;
      }
    }
    this.horizonVisibility=new StaticVisibility(mesh,3500);
  }

  public update(elapsed: number, camPos?: THREE.Vector3): void {
    this.cloudUniforms.uTime.value = elapsed;
    if (camPos) {
      this.sky.position.set(camPos.x, 0, camPos.z);
      this.sunsetDome.position.set(camPos.x, 0, camPos.z);
      this.cloudDome.position.set(camPos.x, 0, camPos.z);
      this.starField.position.set(camPos.x, 0, camPos.z);
      if (this.sunGlow.visible) {
        this.sunGlow.position.copy(this.sunDir).multiplyScalar(12000);
        this.sunGlow.position.x += camPos.x;
        this.sunGlow.position.z += camPos.z;
      }
    }
  }

  /** Real outer 56 km DEM as a heightfield source for the GPU macro-light bake (null until loaded). */
  public getOuterHeightFieldSource(): HeightFieldSource | null {
    if (!this.outerHeights) return null;
    const half = this.outerWorldSize * 0.5;
    return {
      heights: this.outerHeights,
      gridSize: this.outerGridSize,
      worldSize: this.outerWorldSize,
      minX: -half,
      minZ: -half,
    };
  }

  /** Hand the baked outer-vista light masks to the horizon-peak shader. */
  public setOuterLightTextures(sunVis: THREE.Texture, skyVis: THREE.Texture): void {
    this.peakUniforms.uOuterSunVis.value = sunVis;
    this.peakUniforms.uOuterSkyVis.value = skyVis;
  }

  /** QA toggle for the baked outer-vista light terms (1 = on, 0 = off). */
  public setOuterLightStrength(strength: number): void {
    this.peakUniforms.uOuterLightStrength.value = strength;
  }

  public setShadowResolution(size: number) {
    if (this.shadowMapSize === size) return;
    this.shadowMapSize = size;
    const oldExtent=this.currentShadowExtent;
    this.currentShadowExtent=0;
    if(oldExtent>0)this.setShadowFrustum(oldExtent);
    const shadow = this.sunLight.shadow;
    shadow.mapSize.set(size, size);
    shadow.map?.setSize(size, size);
  }

  public setShadowFrustum(halfExtent: number): void {
    const targetNear = halfExtent <= 250 ? 1050 : 200;
    const targetFar = halfExtent <= 250 ? 1950 : 3200;
    const cam = this.sunLight.shadow.camera;
    if (
      Math.abs(halfExtent - this.currentShadowExtent) < 1e-3 &&
      Math.abs(cam.near - targetNear) < 1 &&
      Math.abs(cam.far - targetFar) < 1
    ) {
      return;
    }
    this.currentShadowExtent = halfExtent;
    // Express receiver offsets in metres per texel. A constant bias in
    // clip space otherwise detaches a close skier's shadow by 30–50 cm.
    const texel = halfExtent*2/this.shadowMapSize;
    this.sunLight.shadow.bias = -THREE.MathUtils.clamp(texel*.68,.014,1.28)/(targetFar-targetNear);
    this.sunLight.shadow.normalBias = THREE.MathUtils.clamp(texel*.88,.016,.69);
    cam.left = -halfExtent;
    cam.right = halfExtent;
    cam.top = halfExtent;
    cam.bottom = -halfExtent;
    cam.near = targetNear;
    cam.far = targetFar;
    cam.updateProjectionMatrix();
  }

  public focusShadowOn(target: THREE.Vector3, extent: number, snapToTexels = false): void {
    this.setShadowFrustum(extent);
    this.tmpShadowTarget.copy(target);
    if (snapToTexels || this.mobilePerf || extent <= 250) {
      // Lock orthographic shadow frustum to light-space texel grid on BOTH mobile & desktop to eliminate shadow edge swimming/flicker
      const texelWorld = (extent * 2) / this.shadowMapSize;
      this.tmpLightRight.crossVectors(this.tmpWorldUp, this.sunDir);
      if (this.tmpLightRight.lengthSq() < 1e-5) {
        this.tmpLightRight.set(1, 0, 0);
      } else {
        this.tmpLightRight.normalize();
      }
      this.tmpLightUp.crossVectors(this.sunDir, this.tmpLightRight).normalize();
      const u = Math.round(this.tmpShadowTarget.dot(this.tmpLightRight) / texelWorld) * texelWorld;
      const v = Math.round(this.tmpShadowTarget.dot(this.tmpLightUp) / texelWorld) * texelWorld;
      const w = this.tmpShadowTarget.dot(this.sunDir);
      this.tmpShadowTarget.set(0, 0, 0)
        .addScaledVector(this.tmpLightRight, u)
        .addScaledVector(this.tmpLightUp, v)
        .addScaledVector(this.sunDir, w);
    }
    this.sunLight.target.position.copy(this.tmpShadowTarget);
    this.sunLight.position.copy(this.tmpShadowTarget).addScaledVector(this.sunDir, 1500);
    this.sunLight.target.updateMatrixWorld();
  }

  private buildStarField(): THREE.Points {
    const count = 2000;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.06 + Math.random() * 0.94);
      const r = 14000;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const tint = 0.78 + Math.random() * 0.22;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint;
      colors[i * 3 + 2] = Math.min(1, tint + 0.14);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starTex = createSoftDiscTexture('#ffffff', 'rgba(200,225,255,0.4)');
    const mat = new THREE.PointsMaterial({
      size: 62,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
  }

  private buildSunGlow(): THREE.Sprite {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 250, 230, 1.0)');
    grad.addColorStop(0.12, 'rgba(255, 210, 135, 0.8)');
    grad.addColorStop(0.38, 'rgba(255, 135, 55, 0.22)');
    grad.addColorStop(1, 'rgba(255, 100, 30, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2200, 2200, 1);
    return sp;
  }

  public applyPreset(mode: TimeOfDay): void {
    this.currentPresetMode = mode;
    const p = PRESETS[mode];
    this.nightFactor = p.nightFactor;
    this.sunColor.setHex(p.sunColor);

    const skyUniforms = this.sky.material.uniforms;
    // High-altitude resorts (2800m–3539m Koktokay/Sayram/Kunlun) have thinner, crisper air (lower turbidity & deeper sapphire zenith)
    const altFactor = THREE.MathUtils.clamp((this.geoPeakElevM - 1200) / 2300, 0, 1);
    skyUniforms['turbidity'].value = Math.max(1.2, p.turbidity * (1 - 0.24 * altFactor));
    skyUniforms['rayleigh'].value = p.rayleigh * (1 + 0.14 * altFactor);
    skyUniforms['mieCoefficient'].value = p.mieCoefficient * (1 - 0.20 * altFactor);
    skyUniforms['mieDirectionalG'].value = p.mieDirectionalG;

    // Real astronomical solar geometry from resort GPS latitude + winter ski-season declination
    const solar = this.computeRealSolarPosition(mode);
    const adjElev = solar.elevDeg;
    const adjAzimuth = solar.azimuthDeg;
    this.lastSolarElevationDeg = adjElev;
    this.lastSolarAzimuthDeg = adjAzimuth;

    const elevRad = THREE.MathUtils.degToRad(Math.max(-10, adjElev));
    const azRad = THREE.MathUtils.degToRad(adjAzimuth);
    const cosE = Math.cos(elevRad);
    const sunPos = new THREE.Vector3(
      Math.sin(azRad) * cosE,
      Math.sin(elevRad),
      -Math.cos(azRad) * cosE
    ).normalize();

    skyUniforms['sunPosition'].value.copy(sunPos);

    if (mode === 'night') {
      this.sunDir.set(-0.55, 0.62, -0.55).normalize();
      this.sky.visible = false;
      this.scene.background = new THREE.Color(0x060c18);
      (this.starField.material as THREE.PointsMaterial).opacity = 0.92;
      this.sunGlow.visible = false;
    } else {
      this.sunDir.copy(sunPos);
      this.sky.visible = true;
      this.scene.background = null;
      (this.starField.material as THREE.PointsMaterial).opacity = mode === 'sunset' ? 0.22 : 0.0;
      this.sunGlow.visible = true;
      this.sunGlow.position.copy(sunPos).multiplyScalar(12000);
      const glowScale = mode === 'sunset' ? 1950 : 1800;
      this.sunGlow.scale.set(glowScale, glowScale, 1);
      const glowMat = this.sunGlow.material as THREE.SpriteMaterial;
      glowMat.color.setHex(mode === 'sunset' ? 0xff9244 : 0xffffff);
      glowMat.opacity = mode === 'sunset' ? 0.42 : 0.76;
    }

    const sunsetStr = mode === 'sunset' ? 1.0 : mode === 'morning' ? 0.30 : 0.0;
    const dayStr = mode === 'noon' ? 0.95 : mode === 'morning' ? 0.88 : 0.0;
    this.sunsetUniforms.uSunDir.value.copy(this.sunDir);
    this.sunsetUniforms.uSunsetStrength.value = sunsetStr;
    this.sunsetUniforms.uDayStrength.value = dayStr;
    this.sunsetUniforms.uAltFactor.value = altFactor;
    this.sunsetDome.visible = sunsetStr > 0.01 || dayStr > 0.01;

    this.cloudUniforms.uSunDir.value.copy(this.sunDir);
    this.cloudUniforms.uCloudTint.value.setHex(p.cloudTint);
    this.cloudUniforms.uCloudRim.value.setHex(p.cloudRim);
    this.cloudUniforms.uOpacity.value = p.cloudOpacity;
    this.cloudUniforms.uSunsetStrength.value = sunsetStr;

    this.peakUniforms.uSunDir.value.copy(this.sunDir);
    alpineSun.value.set(this.sunDir.x,this.sunDir.y,this.sunDir.z,sunsetStr);
    this.peakUniforms.uSunColor.value.setHex(p.sunColor);
    this.peakUniforms.uSunsetStrength.value = sunsetStr;
    this.peakUniforms.uNightFactor.value = p.nightFactor;
    this.peakUniforms.uFogColor.value.setHex(p.fogColor);

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.fog.color.setHex(p.fogColor);
    this.peakUniforms.uAirDensity.value=this.fog.density = p.fogDensity;
    this.renderer.toneMappingExposure = p.exposure;

    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    const envScene = new THREE.Scene();
    if (mode === 'night') {
      envScene.background = new THREE.Color(0x0d1830);
    } else {
      const skyClone = new Sky();
      skyClone.scale.setScalar(100);
      Object.keys(skyUniforms).forEach((k) => {
        skyClone.material.uniforms[k].value = skyUniforms[k].value;
      });
      envScene.add(skyClone);
    }
    this.envRT = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = p.envIntensity;
    setEnvironmentTexture(this.envRT.texture);
    if (this.activeWeather) {
      this.applyWeather(this.activeWeather);
    }
  }

  /** Dynamically modulate fog, volumetric cloud opacity & sunlight diffusion from real Altay weather! */
  public applyWeather(weather: LiveWeatherInfo): void {
    this.activeWeather = weather;
    const p = PRESETS[this.currentPresetMode];
    let fogMul = 1.0;
    let sunMul = 1.0;
    let cloudOp = p.cloudOpacity;

    if (weather.condition === 'clear') {
      fogMul = 0.85;
      sunMul = 1.04;
      cloudOp = Math.min(p.cloudOpacity, 0.42);
    } else if (weather.condition === 'light_snow') {
      fogMul = 1.38;
      sunMul = 0.88;
      cloudOp = Math.max(p.cloudOpacity, 0.78);
    } else if (weather.condition === 'heavy_snow') {
      fogMul = 2.35;
      sunMul = 0.64;
      cloudOp = 0.96;
    } else if (weather.condition === 'windy') {
      fogMul = 1.55;
      sunMul = 0.90;
      cloudOp = Math.max(p.cloudOpacity, 0.72);
    }

    // Modulate haze slightly with real relative humidity (%RH): arid 26% Kunlun is razor-clear; 75%+ moist snowfall thickens mist
    const humMul = 0.82 + ((weather.humidityPct ?? 52) / 100) * 0.36;
    const altClear = 1.0 - THREE.MathUtils.clamp((this.geoPeakElevM - 1300) / 3500, 0, 0.28);
    const isSunset = this.currentPresetMode === 'sunset';
    this.peakUniforms.uAirDensity.value=this.fog.density = p.fogDensity * (isSunset ? Math.min(fogMul, 1.28) : fogMul) * humMul * altClear;
    this.sunLight.intensity = p.sunIntensity * (isSunset ? Math.max(sunMul, 0.86) : sunMul);
    this.cloudUniforms.uOpacity.value =
      this.currentPresetMode === 'night' ? cloudOp * 0.48 : isSunset ? Math.min(cloudOp, 0.68) : cloudOp;
    if (isSunset) {
      this.sunsetUniforms.uSunsetStrength.value = weather.condition === 'heavy_snow' ? 0.58 : 0.96;
    }
  }

  public dispose(): void {
    this.sunLight.shadow.dispose();
    this.pmrem.dispose();
    if (this.envRT) this.envRT.dispose();
  }
}
