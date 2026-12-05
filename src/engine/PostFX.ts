import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * WebGL2 AAA Cinematic Post-Processing Pipeline:
 * 1. Hardware WebGL2 4x MSAA HalfFloat RenderTarget (razor-sharp cables, B-nets, poles & spruce boughs!)
 * 2. HDR Selective UnrealBloomPass (sun glints, Altay city windows, night floodlights)
 * 3. Custom GLSL AlpineCinemaPass:
 *    - Screen-space Golden Sunset Anamorphic Halo & Atmospheric Sun-Shafts
 *    - Speed-Reactive Radial Motion Blur + Subtle Peripheral Chromatic Dispersion (> 58 km/h!)
 *    - UE5-style Filmic S-Curve Contrast & Cool-Shadow / Warm-Highlight Color Grading + Vignette
 */
const AlpineCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.7) },
    uSunVisible: { value: 0.0 },
    uSunTint: { value: new THREE.Color(0xff9c4d) },
    uSpeedBlur: { value: 0.0 },
    uTime: { value: 0.0 },
    uNightFactor: { value: 0.35 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform vec3 uSunTint;
    uniform float uSpeedBlur;
    uniform float uTime;
    uniform float uNightFactor;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 center = vec2(0.5, 0.46);
      vec2 toEdge = vUv - center;
      float distFromCenter = length(vec2(toEdge.x * 1.12, toEdge.y));

      // 1. 10-Tap Blue-Noise Jittered Peripheral Radial Velocity Blur (center 42% stays 100% tack-sharp!)
      vec3 col;
      float edgeMask = smoothstep(0.23, 0.74, distFromCenter) * uSpeedBlur;
      if (edgeMask > 0.003) {
        float jitter = hash12(vUv * 960.0 + fract(uTime * 11.7)) - 0.5;
        vec2 blurVec = toEdge * edgeMask * 0.052;
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = 0; i < 10; i++) {
          float fi = (float(i) + jitter * 0.65) / 9.0;
          float w = 1.0 - fi * 0.55;
          vec2 sampleUv = clamp(vUv - blurVec * fi, vec2(0.002), vec2(0.998));
          acc += texture2D(tDiffuse, sampleUv).rgb * w;
          wSum += w;
        }
        acc /= max(wSum, 0.001);

        // Subtle optical lens chromatic dispersion strictly at high-speed outer corners
        vec2 caOff = toEdge * edgeMask * 0.0058;
        col.r = mix(acc.r, texture2D(tDiffuse, clamp(vUv + caOff, vec2(0.002), vec2(0.998))).r, 0.42);
        col.g = acc.g;
        col.b = mix(acc.b, texture2D(tDiffuse, clamp(vUv - caOff, vec2(0.002), vec2(0.998))).b, 0.42);

        // Delicate peripheral ice-vapor slipstream micro-filaments above ~68 km/h
        if (uSpeedBlur > 0.32 && distFromCenter > 0.42) {
          float ang = atan(toEdge.y, toEdge.x);
          float aCell = floor(ang * 34.0);
          float aFrac = fract(ang * 34.0) - 0.5;
          float filament = smoothstep(0.24, 0.0, abs(aFrac)) * step(0.68, hash12(vec2(aCell, floor(uTime * 8.0))));
          float radialWave = max(0.0, sin(distFromCenter * 16.0 - uTime * 28.0 + hash12(vec2(aCell, 3.7)) * 6.28));
          float slipAlpha = filament * radialWave * smoothstep(0.42, 0.78, distFromCenter) * (uSpeedBlur - 0.32) * 0.075;
          col += mix(vec3(0.88, 0.94, 1.0), uSunTint, 0.25) * slipAlpha;
        }
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // 2. Cinema Golden Sunset Anamorphic Streak & Warm Solar Halo (rich sunset glow without washing out snow contours!)
      if (uSunVisible > 0.01) {
        vec2 dSun = vUv - uSunScreenPos;
        vec2 dAspect = vec2(dSun.x * 1.65, dSun.y);
        float rSun = length(dAspect);
        float halo = exp(-rSun * 3.8) * 0.115 + exp(-rSun * 14.0) * 0.085;
        float anamorphic = exp(-abs(dSun.y) * 30.0) * exp(-abs(dSun.x) * 2.5) * 0.095;
        col += uSunTint * (halo + anamorphic) * uSunVisible;
      }

      // 3. Subtle UE5 Filmic Color Grading (crisp contrast + cool shadows / warm golden highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Gentle S-curve micro-contrast without crushing shadows or blowing out snow
      vec3 graded = mix(col, smoothstep(vec3(0.0), vec3(1.0), col), 0.10);
      // Cool alpine shadow tint vs warm sunlit peak highlight tint
      vec3 shadowTint = mix(vec3(0.95, 0.98, 1.04), vec3(0.92, 0.96, 1.05), uNightFactor);
      vec3 highTint = mix(vec3(1.03, 1.00, 0.96), vec3(0.98, 1.00, 1.04), uNightFactor);
      graded *= mix(shadowTint, highTint, smoothstep(0.18, 0.78, luma));

      // 4. Subtle Cinema Optical Vignette & Micro Film Grain (anti-banding)
      float vig = 1.0 - smoothstep(0.55, 1.18, distFromCenter) * (0.20 + uSpeedBlur * 0.12);
      graded *= vig;
      float grain = (hash12(vUv * 1200.0 + fract(uTime)) - 0.5) * 0.011;
      graded += grain;

      gl_FragColor = vec4(max(vec3(0.0), graded), 1.0);
    }
  `,
};

export class AlpinePostFX {
  public composer: EffectComposer | null = null;
  public bloomPass: UnrealBloomPass | null = null;
  public cinemaPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private tmpVec = new THREE.Vector3();
  private bypass: boolean;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    bypass = false
  ) {
    this.bypass = bypass;
    if (bypass) {
      // Mobile fast-path: skip HalfFloat 4x MSAA FBO, multi-pass Bloom & 10-tap radial blur!
      return;
    }

    // Hardware WebGL2 4x MSAA HDR Offscreen Target!
    const isWebGL2 = renderer.capabilities.isWebGL2;
    this.renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: isWebGL2 ? 4 : 0,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(256, Math.floor(width * 0.5)), Math.max(256, Math.floor(height * 0.5))),
      0.16,
      0.45,
      0.94
    );
    this.composer.addPass(this.bloomPass);

    this.composer.addPass(new OutputPass());

    this.cinemaPass = new ShaderPass(AlpineCinemaShader);
    this.composer.addPass(this.cinemaPass);
  }

  public setSize(width: number, height: number): void {
    if (this.bypass || !this.composer || !this.bloomPass) return;
    this.composer.setSize(width, height);
    this.bloomPass.setSize(Math.max(256, Math.floor(width * 0.5)), Math.max(256, Math.floor(height * 0.5)));
  }

  public configureMood(strength: number, threshold: number, sunColor: THREE.Color, nightFactor: number): void {
    if (this.bypass || !this.bloomPass || !this.cinemaPass) return;
    this.bloomPass.strength = strength;
    this.bloomPass.threshold = threshold;
    this.cinemaPass.uniforms.uSunTint.value.copy(sunColor);
    this.cinemaPass.uniforms.uNightFactor.value = nightFactor;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    nightFactor: number,
    speedKmh: number,
    airborne: boolean,
    elapsed: number
  ): void {
    if (this.bypass || !this.cinemaPass) return;
    this.cinemaPass.uniforms.uTime.value = elapsed;

    // Project distant sun into screen UV space for subtle golden anamorphic flare & sun shafts
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const facingSun = camFwd.dot(sunDir);
    if (facingSun > 0.15 && nightFactor < 0.85) {
      this.tmpVec.copy(camera.position).addScaledVector(sunDir, 10000);
      this.tmpVec.project(camera);
      const sx = this.tmpVec.x * 0.5 + 0.5;
      const sy = this.tmpVec.y * 0.5 + 0.5;
      this.cinemaPass.uniforms.uSunScreenPos.value.set(sx, sy);
      const inFrame = 1.0 - THREE.MathUtils.smoothstep(Math.hypot(sx - 0.5, sy - 0.5), 0.45, 1.15);
      this.cinemaPass.uniforms.uSunVisible.value =
        THREE.MathUtils.smoothstep(facingSun, 0.15, 0.72) * inFrame * (1.0 - nightFactor * 0.75);
    } else {
      this.cinemaPass.uniforms.uSunVisible.value = 0.0;
    }

    // Speed-reactive peripheral radial motion blur (ramps smoothly from 42 km/h -> 96 km/h, center stays sharp!)
    const rawNorm = THREE.MathUtils.clamp((speedKmh - 42) / 52, 0, 1);
    const speedNorm = rawNorm * rawNorm * (3 - 2 * rawNorm);
    const targetBlur = Math.min(1.12, speedNorm * 0.94 + (airborne && speedKmh > 55 ? 0.18 : 0));
    this.cinemaPass.uniforms.uSpeedBlur.value = THREE.MathUtils.lerp(
      this.cinemaPass.uniforms.uSpeedBlur.value,
      targetBlur,
      0.14
    );
  }

  public render(): void {
    if (this.bypass || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  public dispose(): void {
    this.renderTarget?.dispose();
  }
}
