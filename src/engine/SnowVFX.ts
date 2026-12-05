import * as THREE from 'three';
import type { LiveWeatherInfo, RideStyle } from '../types';
import { createSoftDiscTexture } from './AtmosphereSystem';

const MAX_SPRAY = 1800;
const TRACK_SEGMENTS = 400; // ~280m of crisp persistent S-turn snow tracks!
const FLURRY_COUNT = 2200;

export class SnowVFX {
  public group = new THREE.Group();

  // 1. Dynamic Powder Spray Particles
  private sprayPositions = new Float32Array(MAX_SPRAY * 3);
  private sprayVelocities = new Float32Array(MAX_SPRAY * 3);
  private sprayAges = new Float32Array(MAX_SPRAY);
  private sprayLifetimes = new Float32Array(MAX_SPRAY);
  private spraySizes = new Float32Array(MAX_SPRAY);
  private sprayGeo: THREE.BufferGeometry;
  private sprayMat: THREE.ShaderMaterial;
  private sprayCursor = 0;

  // 2. Dual Ski Tracks + Single Snowboard Track Ribbons (with ZERO air-gap bridges!)
  private trackPoints: { pos: THREE.Vector3; right: THREE.Vector3; isSki: boolean; width: number }[] = [];
  private wasOffSnow = true;
  private leftTrackMesh: THREE.Mesh;
  private rightTrackMesh: THREE.Mesh;
  private leftTrackPos: Float32Array;
  private rightTrackPos: Float32Array;
  private lastTrackPos = new THREE.Vector3(99999, 0, 99999);

  // 3. Weather-Driven Drifting Snow Crystals & Blizzard Flurries around Camera
  private flurryPositions = new Float32Array(FLURRY_COUNT * 3);
  private flurryGeo: THREE.BufferGeometry;
  private flurryMat: THREE.PointsMaterial;
  private flurryPoints: THREE.Points;
  private activeFlurryCount = 650;
  private flurryWindX = -1.6;
  private flurryFallY = -2.2;
  private flurryWindZ = 0.8;
  private mobilePerf: boolean;

  constructor(mobilePerf = false) {
    this.mobilePerf = mobilePerf;
    if (mobilePerf) this.activeFlurryCount = 260;
    this.sprayGeo = new THREE.BufferGeometry();
    this.sprayGeo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    this.sprayGeo.setAttribute('aSize', new THREE.BufferAttribute(this.spraySizes, 1));
    this.sprayGeo.setAttribute('aAge', new THREE.BufferAttribute(this.sprayAges, 1));
    this.sprayGeo.setAttribute('aLife', new THREE.BufferAttribute(this.sprayLifetimes, 1));

    for (let i = 0; i < MAX_SPRAY; i++) {
      this.sprayAges[i] = 99;
      this.sprayLifetimes[i] = 1;
    }

    this.sprayMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1e4) },
        uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.25).normalize() },
        uSunColor: { value: new THREE.Color(0xff8e3c) },
        uNightFactor: { value: 0.36 },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAge;
        attribute float aLife;
        varying float vAlpha;
        varying vec3 vWorldPos;
        void main() {
          float t = clamp(aAge / max(0.01, aLife), 0.0, 1.0);
          // Wispy, translucent powder: individual puffs must never stack into an opaque white blob.
          vAlpha = sin(t * 3.14159) * (1.0 - t) * 0.20;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mvPos = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPos;
          float grow = 0.8 + t * 2.3;
          gl_PointSize = clamp(aSize * grow * (300.0 / max(2.2, -mvPos.z)), 0.0, 52.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        varying float vAlpha;
        varying vec3 vWorldPos;
        void main() {
          if (vAlpha <= 0.008) discard;
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float soft = pow(max(1.0 - d * 2.0, 0.0001), 2.1);

          // Directional Mie forward-scattering (100% NaN-safe across all ANGLE/Metal/WebGL2 GPUs!)
          vec3 toFrag = vWorldPos - cameraPosition;
          float dCam = length(toFrag);
          if (dCam < 0.35) discard;
          vec3 viewDir = toFrag / dCam;
          float sunLen = length(uSunDir);
          vec3 sunN = sunLen > 0.001 ? (uSunDir / sunLen) : vec3(0.0, 1.0, 0.0);
          float mie = pow(max(dot(viewDir, sunN), 0.0001), 3.0) * (1.0 - uNightFactor * 0.85);
          float edgeTrans = smoothstep(0.08, 0.46, d);
          vec3 shadedBase = mix(vec3(0.76, 0.84, 0.95), uColor, 0.68);
          vec3 backlitGold = mix(uColor, uSunColor * 1.22, 0.72);
          vec3 finalCol = clamp(mix(shadedBase, backlitGold, clamp(mie * (0.45 + 0.55 * edgeTrans), 0.0, 1.0)), vec3(0.0), vec3(4.0));
          gl_FragColor = vec4(finalCol, clamp(soft * vAlpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    const sprayPts = new THREE.Points(this.sprayGeo, this.sprayMat);
    sprayPts.frustumCulled = false;
    this.group.add(sprayPts);

    // Build Dual Carved Track Meshes.
    // Lit (not unlit!) so the trough shadow follows the sun, the sky and the baked mountain shadow — soft cool snow-trough shadow.
    const trackMat = new THREE.MeshStandardMaterial({
      color: 0x9bb0ca,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const mkRibbon = () => {
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(TRACK_SEGMENTS * 2 * 3);
      // Explicit unit upward normals so PBR MeshStandardMaterial NEVER falls back to FLAT_SHADED
      // dFdx/dFdy cross-product normals (which produce NaN on degenerate zero-width air-gap ribbon triangles -> black bloom box!)
      const norms = new Float32Array(TRACK_SEGMENTS * 2 * 3);
      for (let i = 0; i < TRACK_SEGMENTS * 2; i++) {
        norms[i * 3] = 0;
        norms[i * 3 + 1] = 1;
        norms[i * 3 + 2] = 0;
      }
      const indices: number[] = [];
      for (let i = 0; i < TRACK_SEGMENTS - 1; i++) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
      geo.setIndex(indices);
      geo.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geo, trackMat);
      mesh.frustumCulled = false;
      mesh.userData.noAO = true;
      this.group.add(mesh);
      return { mesh, arr };
    };

    const leftR = mkRibbon();
    const rightR = mkRibbon();
    this.leftTrackMesh = leftR.mesh;
    this.leftTrackPos = leftR.arr;
    this.rightTrackMesh = rightR.mesh;
    this.rightTrackPos = rightR.arr;

    // Soft circular drifting snowflakes (never squares!)
    for (let i = 0; i < FLURRY_COUNT; i++) {
      this.flurryPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.flurryPositions[i * 3 + 1] = Math.random() * 44;
      this.flurryPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.flurryGeo = new THREE.BufferGeometry();
    this.flurryGeo.setAttribute('position', new THREE.BufferAttribute(this.flurryPositions, 3));
    const flakeTex = createSoftDiscTexture('#ffffff', 'rgba(235,245,255,0.5)');
    const flurryMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: flakeTex,
      size: 0.22,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.flurryMat = flurryMat;
    this.flurryGeo.setDrawRange(0, this.activeFlurryCount);
    this.flurryPoints = new THREE.Points(this.flurryGeo, flurryMat);
    this.flurryPoints.frustumCulled = false;
    this.group.add(this.flurryPoints);
  }

  /** Drive 3D snowfall density, crystal size & wind-angled streaks from live Altay weather! */
  public setWeather(weather: LiveWeatherInfo): void {
    const rad = THREE.MathUtils.degToRad(weather.windDirDeg);
    const windMs = Math.max(1.5, weather.windKmh / 3.6);
    if (weather.condition === 'clear') {
      this.activeFlurryCount = 240;
      this.flurryMat.size = 0.17;
      this.flurryMat.opacity = 0.36;
      this.flurryFallY = -1.3;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.45;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.45;
    } else if (weather.condition === 'light_snow') {
      this.activeFlurryCount = 1150;
      this.flurryMat.size = 0.24;
      this.flurryMat.opacity = 0.62;
      this.flurryFallY = -2.5;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.65;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.65;
    } else if (weather.condition === 'heavy_snow') {
      this.activeFlurryCount = FLURRY_COUNT;
      this.flurryMat.size = 0.34;
      this.flurryMat.opacity = 0.82;
      this.flurryFallY = -4.2;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.85;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.85;
    } else {
      // windy ridge blowing snow
      this.activeFlurryCount = 1650;
      this.flurryMat.size = 0.26;
      this.flurryMat.opacity = 0.68;
      this.flurryFallY = -1.9;
      this.flurryWindX = -Math.sin(rad) * Math.max(9.5, windMs * 1.15);
      this.flurryWindZ = -Math.cos(rad) * Math.max(9.5, windMs * 1.15);
    }
    this.flurryGeo.setDrawRange(0, this.activeFlurryCount);
  }

  public clearTracks(): void {
    this.trackPoints.length = 0;
    this.wasOffSnow = true;
    this.leftTrackPos.fill(0);
    this.rightTrackPos.fill(0);
    this.leftTrackMesh.geometry.setDrawRange(0, 0);
    this.rightTrackMesh.geometry.setDrawRange(0, 0);
    (this.leftTrackMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.rightTrackMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.lastTrackPos.set(99999, 0, 99999);
  }

  /** Cleanly break snow ribbon when switching Ski <-> Snowboard mid-run (zero cross-ribbon artifacts!) */
  public breakTrack(): void {
    this.wasOffSnow = true;
    this.lastTrackPos.set(99999, 0, 99999);
  }

  public setTint(colorHex: number, sunDir?: THREE.Vector3, sunColor?: THREE.Color, nightFactor?: number): void {
    this.sprayMat.uniforms.uColor.value.setHex(colorHex);
    if (sunDir) this.sprayMat.uniforms.uSunDir.value.copy(sunDir);
    if (sunColor) this.sprayMat.uniforms.uSunColor.value.copy(sunColor);
    if (nightFactor !== undefined) this.sprayMat.uniforms.uNightFactor.value = nightFactor;
  }

  private spawnParticle(pos: THREE.Vector3, vel: THREE.Vector3, size: number, life: number): void {
    const i = this.sprayCursor;
    this.sprayCursor = (this.sprayCursor + 1) % MAX_SPRAY;
    this.sprayPositions[i * 3] = pos.x;
    this.sprayPositions[i * 3 + 1] = pos.y;
    this.sprayPositions[i * 3 + 2] = pos.z;
    this.sprayVelocities[i * 3] = vel.x;
    this.sprayVelocities[i * 3 + 1] = vel.y;
    this.sprayVelocities[i * 3 + 2] = vel.z;
    this.spraySizes[i] = size;
    this.sprayAges[i] = 0;
    this.sprayLifetimes[i] = life;
  }

  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    headingRad: number,
    edgeAngle: number,
    braking: number,
    airborne: boolean,
    landingImpact: number,
    style: RideStyle,
    skiModeActive: boolean,
    grinding = false
  ): void {
    const safeDt = Math.min(dt, 0.05);

    if (skiModeActive && (!airborne || grinding)) {
      const speed = Math.hypot(riderVel.x, riderVel.z);
      const intensity = Math.abs(edgeAngle) * 1.35 + braking * 2.8 + landingImpact * 3.4 + (grinding ? 2.0 : 0);
      const rawEmit = speed > 1.8 ? Math.min(34, Math.floor(speed * (0.40 + intensity * 1.05))) : 0;
      const emitCount = this.mobilePerf ? Math.ceil(rawEmit * 0.38) : rawEmit;

      const right = new THREE.Vector3(Math.cos(headingRad), 0, -Math.sin(headingRad));
      const sprayDir = edgeAngle >= 0 ? -1 : 1;
      const pPos = new THREE.Vector3();
      const pVel = new THREE.Vector3();

      for (let k = 0; k < emitCount; k++) {
        pPos.copy(riderPos);
        pPos.x += (Math.random() - 0.5) * 0.5;
        pPos.y += 0.05 + Math.random() * 0.16;
        pPos.z += (Math.random() - 0.5) * 0.5;

        const outSpeed = (1.8 + speed * 0.26) * (0.55 + Math.random() * 1.0);
        pVel.set(
          riderVel.x * 0.20 + right.x * sprayDir * outSpeed + (Math.random() - 0.5) * 2.2,
          0.9 + Math.random() * (1.5 + braking * 2.4 + landingImpact * 3.0),
          riderVel.z * 0.20 + right.z * sprayDir * outSpeed + (Math.random() - 0.5) * 2.2
        );
        this.spawnParticle(
          pPos,
          pVel,
          grinding ? 0.55 + Math.random() * 0.4 : 1.1 + Math.random() * (1.4 + braking * 1.2),
          grinding ? 0.22 + Math.random() * 0.18 : 0.42 + Math.random() * 0.55
        );
      }

      if (grinding) {
        this.wasOffSnow = true;
      } else if (this.lastTrackPos.distanceTo(riderPos) > 0.72) {
        this.lastTrackPos.copy(riderPos);
        const curPos = riderPos.clone().add(new THREE.Vector3(0, 0.035, 0));
        const curRight = right.clone();

        // Break ribbon cleanly with degenerate zero-width vertices whenever landing after a jump/rail (ZERO floating midair bridge!)
        if (this.wasOffSnow && this.trackPoints.length > 0) {
          const prev = this.trackPoints[this.trackPoints.length - 1];
          this.trackPoints.push({ pos: prev.pos.clone(), right: prev.right.clone(), isSki: prev.isSki, width: 0 });
          this.trackPoints.push({ pos: curPos.clone(), right: curRight.clone(), isSki: style === 'ski', width: 0 });
        }
        this.wasOffSnow = false;

        this.trackPoints.push({
          pos: curPos,
          right: curRight,
          isSki: style === 'ski',
          width: style === 'ski' ? 0.085 : 0.16 + Math.abs(edgeAngle) * 0.08,
        });
        while (this.trackPoints.length > TRACK_SEGMENTS) {
          this.trackPoints.shift();
        }
        const n = this.trackPoints.length;
        for (let i = 0; i < TRACK_SEGMENTS; i++) {
          const tp = this.trackPoints[Math.min(i, Math.max(0, n - 1))];
          if (!tp) continue;
          const idx = i * 6;
          if (tp.width <= 0.001) {
            // Degenerate zero-area ribbon segment -> completely invisible across air gaps!
            this.leftTrackPos[idx] = tp.pos.x;
            this.leftTrackPos[idx + 1] = tp.pos.y;
            this.leftTrackPos[idx + 2] = tp.pos.z;
            this.leftTrackPos[idx + 3] = tp.pos.x;
            this.leftTrackPos[idx + 4] = tp.pos.y;
            this.leftTrackPos[idx + 5] = tp.pos.z;
            this.rightTrackPos[idx] = tp.pos.x;
            this.rightTrackPos[idx + 1] = tp.pos.y;
            this.rightTrackPos[idx + 2] = tp.pos.z;
            this.rightTrackPos[idx + 3] = tp.pos.x;
            this.rightTrackPos[idx + 4] = tp.pos.y;
            this.rightTrackPos[idx + 5] = tp.pos.z;
          } else if (tp.isSki) {
            // Two crisp parallel ski tracks spaced +-0.14m apart!
            const off = 0.14;
            const w = tp.width;
            this.leftTrackPos[idx] = tp.pos.x + tp.right.x * (-off - w);
            this.leftTrackPos[idx + 1] = tp.pos.y;
            this.leftTrackPos[idx + 2] = tp.pos.z + tp.right.z * (-off - w);
            this.leftTrackPos[idx + 3] = tp.pos.x + tp.right.x * (-off + w);
            this.leftTrackPos[idx + 4] = tp.pos.y;
            this.leftTrackPos[idx + 5] = tp.pos.z + tp.right.z * (-off + w);

            this.rightTrackPos[idx] = tp.pos.x + tp.right.x * (off - w);
            this.rightTrackPos[idx + 1] = tp.pos.y;
            this.rightTrackPos[idx + 2] = tp.pos.z + tp.right.z * (off - w);
            this.rightTrackPos[idx + 3] = tp.pos.x + tp.right.x * (off + w);
            this.rightTrackPos[idx + 4] = tp.pos.y;
            this.rightTrackPos[idx + 5] = tp.pos.z + tp.right.z * (off + w);
          } else {
            // Single sleek snowboard carved groove
            const w = tp.width;
            this.leftTrackPos[idx] = tp.pos.x - tp.right.x * w;
            this.leftTrackPos[idx + 1] = tp.pos.y;
            this.leftTrackPos[idx + 2] = tp.pos.z - tp.right.z * w;
            this.leftTrackPos[idx + 3] = tp.pos.x + tp.right.x * w;
            this.leftTrackPos[idx + 4] = tp.pos.y;
            this.leftTrackPos[idx + 5] = tp.pos.z + tp.right.z * w;

            // Collapse right track to zero width for snowboard
            this.rightTrackPos[idx] = tp.pos.x;
            this.rightTrackPos[idx + 1] = tp.pos.y;
            this.rightTrackPos[idx + 2] = tp.pos.z;
            this.rightTrackPos[idx + 3] = tp.pos.x;
            this.rightTrackPos[idx + 4] = tp.pos.y;
            this.rightTrackPos[idx + 5] = tp.pos.z;
          }
        }
        const activeDrawIndices = Math.max(0, (n - 1) * 6);
        this.leftTrackMesh.geometry.setDrawRange(0, activeDrawIndices);
        this.rightTrackMesh.geometry.setDrawRange(0, activeDrawIndices);
        (this.leftTrackMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (this.rightTrackMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    } else if (skiModeActive && airborne) {
      this.wasOffSnow = true;
    }

    for (let i = 0; i < MAX_SPRAY; i++) {
      if (this.sprayAges[i] < this.sprayLifetimes[i]) {
        this.sprayAges[i] += safeDt;
        const i3 = i * 3;
        this.sprayVelocities[i3 + 1] -= 4.8 * safeDt;
        this.sprayVelocities[i3] *= 0.96;
        this.sprayVelocities[i3 + 2] *= 0.96;
        this.sprayPositions[i3] += this.sprayVelocities[i3] * safeDt;
        this.sprayPositions[i3 + 1] += this.sprayVelocities[i3 + 1] * safeDt;
        this.sprayPositions[i3 + 2] += this.sprayVelocities[i3 + 2] * safeDt;
      }
    }
    (this.sprayGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.sprayGeo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
    (this.sprayGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.sprayGeo.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;

    const box = 90;
    const half = box * 0.5;
    for (let i = 0; i < this.activeFlurryCount; i++) {
      const i3 = i * 3;
      this.flurryPositions[i3] += this.flurryWindX * safeDt;
      this.flurryPositions[i3 + 1] += this.flurryFallY * safeDt;
      this.flurryPositions[i3 + 2] += this.flurryWindZ * safeDt;

      let dx = this.flurryPositions[i3] - cameraPos.x;
      let dy = this.flurryPositions[i3 + 1] - cameraPos.y;
      let dz = this.flurryPositions[i3 + 2] - cameraPos.z;
      if (dx > half) dx -= box;
      else if (dx < -half) dx += box;
      if (dy > 24) dy -= 48;
      else if (dy < -24) dy += 48;
      if (dz > half) dz -= box;
      else if (dz < -half) dz += box;

      this.flurryPositions[i3] = cameraPos.x + dx;
      this.flurryPositions[i3 + 1] = cameraPos.y + dy;
      this.flurryPositions[i3 + 2] = cameraPos.z + dz;
    }
    (this.flurryGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
