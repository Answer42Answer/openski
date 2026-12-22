import * as THREE from 'three';
import type { RideStyle } from '../types';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import type { DeckFlex } from './DeckFlex';
import { looseSnow } from './SnowImprint';
import {
  AIRBORNE_SNOW_GLSL_PARS,
  buildTrimmedHexQuad,
  createUpdateRangePool,
  packSlopeXZ,
  pushPooledUpdateRange,
  type AirborneSnowUniforms,
} from './SprayLighting';

/**
 * Particle family tags packed into `iSizeAndKind = family * 16.0 + radiusM`:
 *   0 = Dense tangential ballistic sheet filament / landing burst jet (velocity-stretched)
 *   1 = Coarse tumbling snow clump that arcs down, hits sloped snow, and rests as a 3D snow mark
 *   2 = Fine suspended volumetric mist & powder contrail (lingers & drifts with live wind)
 *   3 = Crisp faceted ice-chip glint (groomed hardpack carve sparkle)
 */
export const SPRAY_KIND_FILAMENT = 0;
export const SPRAY_KIND_CLUMP = 1;
export const SPRAY_KIND_MIST = 2;
export const SPRAY_KIND_CHIP = 3;

export const PLAYER_SPRAY_CAP = 1800;
const NPC_SPRAY_CAP_DESKTOP = 360;
const NPC_SPRAY_CAP_MOBILE = 144;

const SHEET_CHANNELS = 2;
const SHEET_STEP_SEC = 1 / 90; // Fixed 90 Hz slice cadence -> identical geometry at 30, 60 & 120 Hz

export interface SprayBudgetAllocator {
  grain(wake: number, fracture: number): number;
  choose(lane: number, share: number, jitter: number): boolean;
  take(dt: number, rate: number, mobile: boolean): number;
  reset(): void;
}

export interface RiderContactDynamics {
  load: number;
  slip: number;
  inclination: number;
  press: PressPose | null;
}

/** Diagnostic snapshot of the last update step (used by deterministic headless tests). */
export interface SprayDiagnostics {
  shearFlux: number;
  skidRatio: number;
  carveSharpness: number;
  sheetThickness: number;
  sheetHeightM: number;
  lastPlayerEmitted: number;
  lastLandingBurst: number;
  emittedFilaments: number;
  emittedClumps: number;
  emittedMist: number;
  emittedChips: number;
  activeSheetSegments: number;
}

export class SprayVolume {
  public readonly sheetMesh: THREE.Mesh;
  public readonly particleMesh: THREE.Mesh;

  /** Player + NPC interleaved instance buffer (stride 10, slots 0..1799 = player, 1800..end = NPC). */
  public readonly particles: THREE.InterleavedBuffer;
  public playerCursor = 0;

  private readonly totalCap: number;
  private readonly npcCap: number;
  private npcCursor = 0;
  private playerUploadStart = 0;
  private npcUploadStart = 0;
  private lastParticleExpiry = 0;

  // Continuous 2-channel 3D ballistic edge sheet ring buffer
  private readonly sheetSegsPerChannel: number;
  private readonly sheetRows: number;
  private readonly sheetVertStride: number; // 2 * sheetRows vertices per independent segment
  private readonly sheetIndexStride: number;
  private readonly sheetOriginAttr: THREE.BufferAttribute;
  private readonly sheetVelAttr: THREE.BufferAttribute;
  private readonly sheetMetaAttr: THREE.BufferAttribute;
  private readonly sheetGroundAttr: THREE.BufferAttribute;
  private readonly sheetGeo: THREE.BufferGeometry;
  private readonly sheetMat: THREE.ShaderMaterial;
  private readonly particleGeo: THREE.InstancedBufferGeometry;
  private readonly particleMat: THREE.ShaderMaterial;

  // Per-channel previous cross-section state for seamless independent quad strips
  private readonly chanCursor = new Int32Array(SHEET_CHANNELS);
  private readonly chanConnected = new Uint8Array(SHEET_CHANNELS);
  private readonly chanSide = new Int8Array(SHEET_CHANNELS);
  private readonly chanAlong = new Float32Array(SHEET_CHANNELS);
  private readonly chanPrevOrigin: Float32Array;
  private readonly chanPrevVel: Float32Array;
  private readonly chanPrevMeta: Float32Array;
  private readonly chanPrevGround: Float32Array;
  private sheetCount = 0;
  private lastSheetExpiry = 0;
  private sheetStepAcc = 0;
  private landingSplashTimer = 0;
  private prevAirborne = false;
  private prevLandingImpact = 0;
  private wake = 0;

  // Previous rider frame for 30/60/120 Hz sub-step interpolation
  private hasPrevFrame = false;
  private readonly prevPos = new THREE.Vector3();
  private readonly prevVel = new THREE.Vector3();
  private prevHeading = 0;
  private prevEdge = 0;

  // Deterministic PRNGs (kept separate for player, sheet, and NPCs so guest count never shifts player RNG)
  private rngState = 0x9e3779b9;
  private npcRngState = 0x243f6a88;
  private readonly guestCarry = new Float32Array(3);

  // Pre-allocated scratch vectors (ZERO per-frame heap allocation)
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpAft = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpSubPos = new THREE.Vector3();
  private readonly tmpSubVel = new THREE.Vector3();
  private readonly tmpDeckNose = new THREE.Vector3();
  private readonly tmpDeckTail = new THREE.Vector3();
  private readonly tmpDeckPt = new THREE.Vector3();
  private readonly tmpDeckAxis = new THREE.Vector3();
  private readonly tmpDeckRight = new THREE.Vector3();
  private readonly particleRangePool = createUpdateRangePool(4);
  private readonly sheetOriginPool = createUpdateRangePool(4);
  private readonly sheetVelPool = createUpdateRangePool(4);
  private readonly sheetMetaPool = createUpdateRangePool(4);
  private readonly sheetGroundPool = createUpdateRangePool(4);

  public readonly diagnostics: SprayDiagnostics = {
    shearFlux: 0,
    skidRatio: 0,
    carveSharpness: 0,
    sheetThickness: 0,
    sheetHeightM: 0,
    lastPlayerEmitted: 0,
    lastLandingBurst: 0,
    emittedFilaments: 0,
    emittedClumps: 0,
    emittedMist: 0,
    emittedChips: 0,
    activeSheetSegments: 0,
  };

  constructor(
    private readonly terrain: TerrainField,
    private readonly uniforms: AirborneSnowUniforms,
    private readonly mobilePerf = false
  ) {
    this.npcCap = mobilePerf ? NPC_SPRAY_CAP_MOBILE : NPC_SPRAY_CAP_DESKTOP;
    this.totalCap = PLAYER_SPRAY_CAP + this.npcCap;
    this.particles = new THREE.InterleavedBuffer(new Float32Array(this.totalCap * 10), 10).setUsage(
      THREE.DynamicDrawUsage
    );

    this.sheetSegsPerChannel = mobilePerf ? 36 : 68;
    this.sheetRows = mobilePerf ? 4 : 5;
    this.sheetVertStride = this.sheetRows * 2;
    this.sheetIndexStride = (this.sheetRows - 1) * 6;

    this.chanPrevOrigin = new Float32Array(SHEET_CHANNELS * this.sheetRows * 3);
    this.chanPrevVel = new Float32Array(SHEET_CHANNELS * this.sheetRows * 3);
    this.chanPrevMeta = new Float32Array(SHEET_CHANNELS * this.sheetRows * 4);
    this.chanPrevGround = new Float32Array(SHEET_CHANNELS * this.sheetRows * 4);

    const totalSheetSegs = SHEET_CHANNELS * this.sheetSegsPerChannel;
    const totalSheetVerts = totalSheetSegs * this.sheetVertStride;

    this.sheetOriginAttr = new THREE.BufferAttribute(new Float32Array(totalSheetVerts * 3), 3).setUsage(
      THREE.DynamicDrawUsage
    );
    this.sheetVelAttr = new THREE.BufferAttribute(new Float32Array(totalSheetVerts * 3), 3).setUsage(
      THREE.DynamicDrawUsage
    );
    this.sheetMetaAttr = new THREE.BufferAttribute(new Float32Array(totalSheetVerts * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );
    this.sheetGroundAttr = new THREE.BufferAttribute(new Float32Array(totalSheetVerts * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );

    const sheetIndices = new Uint16Array(totalSheetSegs * this.sheetIndexStride);
    let idxPtr = 0;
    const rows = this.sheetRows;
    for (let s = 0; s < totalSheetSegs; s++) {
      const base = s * this.sheetVertStride;
      for (let r = 0; r < rows - 1; r++) {
        const a0 = base + r;
        const a1 = base + r + 1;
        const b0 = base + rows + r;
        const b1 = base + rows + r + 1;
        sheetIndices[idxPtr++] = a0;
        sheetIndices[idxPtr++] = b0;
        sheetIndices[idxPtr++] = a1;
        sheetIndices[idxPtr++] = a1;
        sheetIndices[idxPtr++] = b0;
        sheetIndices[idxPtr++] = b1;
      }
    }

    this.sheetGeo = new THREE.BufferGeometry();
    //Three.js requires a `position` attribute; bind `position` to `sheetOriginAttr` at zero extra memory cost
    this.sheetGeo.setAttribute('position', this.sheetOriginAttr);
    this.sheetGeo.setAttribute('aEjectVel', this.sheetVelAttr);
    this.sheetGeo.setAttribute('aSheetMeta', this.sheetMetaAttr);
    this.sheetGeo.setAttribute('aGroundInfo', this.sheetGroundAttr);
    this.sheetGeo.setIndex(new THREE.BufferAttribute(sheetIndices, 1));
    this.sheetGeo.setDrawRange(0, 0);

    const defines: Record<string, string> = {};
    if (terrain.snowDepth) defines.USE_SNOW_SHADOW = '1';
    if (mobilePerf) defines.SNOW_MOBILE_VFX = '1';

    this.sheetMat = new THREE.ShaderMaterial({
      defines,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aEjectVel;
        attribute vec4 aSheetMeta;   // x: birth, y: life, z: vRow (0..1), w: thickness (0..1)
        attribute vec4 aGroundInfo;  // x: slopeX, y: groundY0, z: slopeZ, w: uAlong
        ${AIRBORNE_SNOW_GLSL_PARS}

        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec4 vSheetUvAge;    // x: uAlong, y: vRow, z: normAge, w: thickness
        varying vec3 vGroundRef;     // x: refX, y: refGroundY, z: refZ
        varying vec2 vGroundSlope;
        varying float vSheetAlpha;

        void main() {
          float birth = aSheetMeta.x;
          float life = aSheetMeta.y;
          float row = aSheetMeta.z;
          float thickness = aSheetMeta.w;
          float age = uSnowTime - birth;

          if (life <= 0.001 || age < -0.02 || age >= life || thickness <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vSheetAlpha = 0.0;
            vWorldPos = vec3(0.0);
            vPlumeNormal = vec3(0.0, 1.0, 0.0);
            vSheetUvAge = vec4(0.0);
            vGroundRef = vec3(0.0);
            vGroundSlope = vec2(0.0);
            return;
          }

          float safeAge = max(0.0, age);
          float t = clamp(safeAge / life, 0.0, 1.0);

          // Row 0 hugs the trailing edge root while upper rows ride out along the ballistic parabola,
          // sculpting a curved 3D rooster-tail / snow-wall curtain right off the steel edge!
          float leadSpan = (0.042 + 0.068 * thickness) * row;
          float effAge = safeAge * (0.20 + 0.86 * row) + leadSpan;
          float drag = mix(2.75, 1.78, thickness);
          float att = exp(-drag * effAge);
          float run = (1.0 - att) / drag;
          float g = mix(8.8, 6.4, thickness);

          vec3 travel = vec3(
            aEjectVel.x * run,
            aEjectVel.y * effAge - 0.5 * g * effAge * effAge,
            aEjectVel.z * run
          );
          // Upper crest catches live mountain wind & slight turbulent curl as it slows
          float windLag = max(0.0, effAge - run) * (0.35 + 0.45 * row);
          travel.xz += uWindVec.xz * windLag;

          vec3 wp = position + travel;
          vec2 slopeXZ = aGroundInfo.xz;
          float bedY = aGroundInfo.y + dot(wp.xz - position.xz, slopeXZ);
          wp.y = max(bedY + 0.012 + 0.035 * row, wp.y);

          vec2 horizDir = normalize(aEjectVel.xz + vec2(1e-5, 1e-5));
          // Sculpted 3D normal: curves from outward sheet belly (row=0) up over the sunlit crest (row=1)
          vPlumeNormal = normalize(vec3(
            horizDir.x * (0.72 - 0.55 * row),
            0.28 + 0.72 * row,
            horizDir.y * (0.72 - 0.55 * row)
          ));

          vWorldPos = wp;
          vSheetUvAge = vec4(aGroundInfo.w, row, t, thickness);
          vGroundRef = vec3(position.x, aGroundInfo.y, position.z);
          vGroundSlope = slopeXZ;
          // Crisp immediate formation at the steel edge, smooth dissolve into trailing mist
          float fadeOut = 1.0 - smoothstep(0.32 + 0.26 * thickness, 1.0, t);
          vSheetAlpha = fadeOut * clamp(0.46 + 0.58 * thickness, 0.0, 1.0);

          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${AIRBORNE_SNOW_GLSL_PARS}
        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec4 vSheetUvAge;
        varying vec3 vGroundRef;
        varying vec2 vGroundSlope;
        varying float vSheetAlpha;

        void main() {
          if (vSheetAlpha <= 0.004) discard;

          float uAlong = vSheetUvAge.x;
          float row = vSheetUvAge.y;
          float normAge = vSheetUvAge.z;
          float thickness = vSheetUvAge.w;

          // Anisotropic spray striations stretched along the ballistic ejection filaments
          vec2 uvFast = vec2(uAlong * 0.85, row * 0.52 - normAge * 0.85);
          vec2 uvFine = vec2(uAlong * 2.35 + 0.37, row * 1.15 - normAge * 1.45);
          vec3 nA = texture2D(uTurbulence, uvFast).rgb;
          vec3 nB = texture2D(uTurbulence, uvFine).rgb;
          float fbm = nA.r * 0.56 + nB.g * 0.44;
          float streak = smoothstep(0.18, 0.82, nB.r * 0.62 + nA.b * 0.38);

          // Ragged FBM-eroded top crest fingers (no flat ribbon top edge!)
          float crestHeight = 0.66 + 0.34 * fbm - 0.14 * normAge;
          float crestMask = 1.0 - smoothstep(crestHeight - 0.26, crestHeight + 0.06, row);
          // Root taper right at the base edge + denser striated body
          float rootMask = smoothstep(0.0, 0.11, row + 0.04);
          float bodyDensity = crestMask * rootMask * mix(0.45 + 0.68 * streak, 0.72 + 0.42 * fbm, thickness);

          float softDepth = softSnowAndRiderFade(
            vWorldPos,
            vGroundRef.xz,
            vGroundRef.y,
            vGroundSlope,
            0.022 + 0.042 * thickness,
            0.85
          );
          float alpha = clamp(bodyDensity * vSheetAlpha * softDepth, 0.0, 0.94);
          if (alpha <= 0.005) discard;

          vec4 macroLight = sampleMacroSnowLight(vWorldPos.xz);
          float localShadow = sampleLocalSnowShadow(vWorldPos, macroLight.x);

          // Dense lower wall self-shadows while frayed upper spray fingers transmit forward-scattered sun
          float opticalDepth = alpha * (0.65 + 1.45 * thickness) * (1.15 - 0.68 * row);
          float edgeTrans = clamp(1.0 - alpha * 0.82 + 0.35 * row, 0.0, 1.0);
          float facetGlint = smoothstep(0.64, 0.94, nB.b * 0.55 + streak * 0.45) * (1.0 - 0.45 * thickness);

          vec3 col = shadeAirborneSnow(
            vWorldPos,
            normalize(vPlumeNormal + vec3((nA.g - 0.5) * 0.32, (fbm - 0.5) * 0.25, (nB.r - 0.5) * 0.32)),
            opticalDepth,
            edgeTrans,
            0.55 - 0.30 * thickness,
            facetGlint,
            macroLight,
            localShadow
          );
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.sheetMesh = new THREE.Mesh(this.sheetGeo, this.sheetMat);
    this.sheetMesh.name = 'SprayBallisticSheet';
    this.sheetMesh.frustumCulled = false;
    this.sheetMesh.renderOrder = 12;

    // 2. Instanced Trimmed Hexagonal Volumetric Particles (Filaments, Clumps, Mist, Ice Chips + NPC wakes)
    const hex = buildTrimmedHexQuad();
    this.particleGeo = new THREE.InstancedBufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(hex.positions, 3));
    this.particleGeo.setIndex(new THREE.BufferAttribute(hex.indices, 1));
    this.particleGeo.setAttribute('iOrigin', new THREE.InterleavedBufferAttribute(this.particles, 3, 0));
    this.particleGeo.setAttribute('iVelocity', new THREE.InterleavedBufferAttribute(this.particles, 3, 3));
    this.particleGeo.setAttribute('iSizeKind', new THREE.InterleavedBufferAttribute(this.particles, 1, 6));
    this.particleGeo.setAttribute('iBirth', new THREE.InterleavedBufferAttribute(this.particles, 1, 7));
    this.particleGeo.setAttribute('iLife', new THREE.InterleavedBufferAttribute(this.particles, 1, 8));
    this.particleGeo.setAttribute('iSlopePack', new THREE.InterleavedBufferAttribute(this.particles, 1, 9));
    this.particleGeo.instanceCount = 0;

    this.particleMat = new THREE.ShaderMaterial({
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
        varying vec4 vMeta;         // x: kind (0..3), y: seed, z: settled (0..1), w: opticalScale
        varying vec3 vGroundRef;
        varying vec2 vGroundSlope;
        varying float vAlpha;
        #ifdef SNOW_MOBILE_VFX
          varying vec4 vMacroLight;
          varying float vLocalShadow;
        #endif

        void main() {
          float age = uSnowTime - iBirth;
          if (iLife <= 0.001 || age < 0.0 || age >= iLife) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vAlpha = 0.0;
            vWorldPos = vec3(0.0);
            vPlumeNormal = vec3(0.0, 1.0, 0.0);
            vQuadCoord = vec2(0.0);
            vMeta = vec4(0.0);
            vGroundRef = vec3(0.0);
            vGroundSlope = vec2(0.0);
            #ifdef SNOW_MOBILE_VFX
              vMacroLight = vec4(1.0, 1.0, 0.0, 0.5);
              vLocalShadow = 1.0;
            #endif
            return;
          }

          float kind = floor(iSizeKind * 0.0625 + 0.0001); // / 16.0
          float baseSize = max(0.015, iSizeKind - kind * 16.0);
          float t = age / iLife;
          float seed = fract(iLife * 137.31 + baseSize * 193.7 + dot(iOrigin.xz, vec2(12.9898, 78.233)));
          vec2 slopeXZ = unpackSlopeXZ(iSlopePack);
          float groundY0 = iOrigin.y - (kind > 1.5 && kind < 2.5 ? 0.075 : 0.032);

          float isFilament = 1.0 - step(0.5, kind);
          float isClump = step(0.5, kind) * (1.0 - step(1.5, kind));
          float isMist = step(1.5, kind) * (1.0 - step(2.5, kind));
          float isChip = step(2.5, kind);

          // Physical family kinematics:
          // - Clumps (1): low air drag, full gravity, impact sloped snow, bounce once, then rest as 3D snow clods!
          // - Mist (2): high air drag, buoyant curl eddy, lingers & drifts downwind with live uWindVec!
          // - Filaments (0) & Chips (3): fast tangential jets & ballistic ice fragments!
          float drag = isMist > 0.5 ? (3.15 + 0.55 * seed)
                     : isClump > 0.5 ? (0.82 + 0.28 * seed)
                     : isFilament > 0.5 ? (2.15 + 0.45 * seed)
                     : (1.35 + 0.35 * seed);
          float g = isMist > 0.5 ? 0.42
                  : isClump > 0.5 ? 9.81
                  : isFilament > 0.5 ? 7.65
                  : 9.45;

          float settled = 0.0;
          float simAge = age;
          float bounceLift = 0.0;

          if (isClump > 0.5) {
            // Compute flight time relative to the actual sloped terrain bed
            float vSlope = dot(iVelocity.xz, slopeXZ);
            float vRelY = max(0.22, iVelocity.y - vSlope);
            float gEff = g / sqrt(1.0 + dot(slopeXZ, slopeXZ));
            float tFlight = max(0.10, 2.0 * vRelY / gEff);
            float tEnd = tFlight * 1.30;
            if (age >= tEnd) {
              simAge = tEnd;
              settled = 1.0;
            } else if (age > tFlight) {
              float sB = age - tFlight;
              float tBounce = tFlight * 0.30;
              bounceLift = max(0.0, 4.0 * (sB / tBounce) * (1.0 - sB / tBounce) * vRelY * 0.085);
            }
          }

          float att = exp(-drag * simAge);
          float run = (1.0 - att) / drag;
          vec3 travel = vec3(
            iVelocity.x * run,
            iVelocity.y * simAge - 0.5 * g * simAge * simAge + bounceLift,
            iVelocity.z * run
          );

          // Wind advection & coherent turbulent eddy on suspended mist / powder contrail
          if (isMist > 0.5) {
            float windCarry = max(0.0, simAge - run);
            float ph = dot(iOrigin.xz, vec2(1.93, -1.47)) + seed * 6.283185;
            vec2 curl = vec2(
              sin(4.4 * simAge + ph),
              cos(3.8 * simAge + ph * 1.13)
            ) * (0.26 * min(simAge, 1.35));
            travel.xz += uWindVec.xz * (0.82 * windCarry) + curl;
            travel.y += (0.14 + 0.24 * baseSize) * smoothstep(0.0, 0.72, t) + 0.07 * sin(3.6 * simAge + ph);
          } else if (isFilament > 0.5) {
            travel.xz += uWindVec.xz * max(0.0, simAge - run) * 0.28;
          }

          vec3 centerPos = iOrigin + travel;
          float bedY = groundY0 + dot(centerPos.xz - iOrigin.xz, slopeXZ);

          if (isClump > 0.5 && settled > 0.5) {
            centerPos.y = bedY + 0.012 + 0.16 * baseSize;
          } else {
            centerPos.y = max(bedY + (isMist > 0.5 ? 0.12 * baseSize : 0.022), centerPos.y);
          }

          // Radius growth & anisotropic velocity stretch
          float radius = baseSize;
          if (isMist > 0.5) {
            radius = baseSize * (0.52 + 1.88 * smoothstep(0.0, 0.85, t));
          } else if (isFilament > 0.5) {
            radius = baseSize * (0.70 + 0.88 * smoothstep(0.0, 0.65, t));
          } else if (isClump > 0.5) {
            radius = baseSize * mix(1.0, 1.28, settled);
          } else {
            radius = baseSize * (1.0 - 0.16 * t);
          }

          // Cap world radius near camera lens so close puffs never explode fill-rate
          float camDist = length(centerPos - cameraPosition);
          radius = min(radius, max(0.04, camDist * 0.34));

          // Instantaneous 3D velocity for anisotropic billboard alignment
          vec3 instVel = vec3(iVelocity.x * att, iVelocity.y - g * simAge, iVelocity.z * att);
          if (isMist > 0.5) instVel.xz += uWindVec.xz * (1.0 - att) * 0.82;

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 camFwd = normalize(centerPos - cameraPosition);

          vec3 axisU = camRight;
          vec3 axisV = camUp;
          float stretchU = 1.0;

          if (isClump > 0.5 && settled > 0.5) {
            // Landed coarse clumps lie flat on the snow slope as 3D snow clod / crater marks!
            vec3 groundN = normalize(vec3(-slopeXZ.x, 1.0, -slopeXZ.y));
            float yaw = seed * 6.283185;
            vec3 tang = normalize(cross(groundN, vec3(cos(yaw), 0.0, sin(yaw))));
            vec3 bitang = cross(groundN, tang);
            axisU = tang;
            axisV = bitang;
            stretchU = 1.22;
            vPlumeNormal = normalize(groundN + axisU * (position.x * 0.75) + axisV * (position.y * 0.75));
          } else {
            // Project 3D velocity onto screen billboard plane for directional streak alignment
            vec3 projVel = instVel - camFwd * dot(instVel, camFwd);
            float vLen = length(projVel);
            if (isMist > 0.5) {
              float spin = (seed - 0.5) * 1.15 * age + seed * 6.283185;
              float cs = cos(spin), sn = sin(spin);
              axisU = camRight * cs + camUp * sn;
              axisV = -camRight * sn + camUp * cs;
              stretchU = 1.12;
            } else if (vLen > 0.25) {
              axisU = projVel / vLen;
              axisV = normalize(cross(camFwd, axisU));
              stretchU = isFilament > 0.5 ? clamp(1.45 + vLen * 0.22, 1.45, 3.65)
                       : isChip > 0.5 ? clamp(1.15 + vLen * 0.12, 1.15, 2.35)
                       : clamp(1.0 + vLen * 0.05, 1.0, 1.45);
            } else {
              float spin = age * (6.5 + 8.0 * seed) + seed * 6.283185;
              float cs = cos(spin), sn = sin(spin);
              axisU = camRight * cs + camUp * sn;
              axisV = -camRight * sn + camUp * cs;
            }
            // Spherical puff normal: lateral + vertical relief so one side catches winter sun and lee side stays cool blue!
            vPlumeNormal = normalize(-camFwd * 0.32 + camUp * (0.28 + position.y * 1.28) + camRight * (position.x * 1.22));
          }

          vec3 wp = centerPos + axisU * (position.x * radius * 2.0 * stretchU) + axisV * (position.y * radius * 2.0);

          // Lifecycle opacity envelope
          float form = isMist > 0.5 ? smoothstep(0.0, 0.09, age) : smoothstep(0.0, 0.018, age);
          float decay = isClump > 0.5
            ? (1.0 - smoothstep(0.74, 1.0, t))
            : isMist > 0.5
              ? (1.0 - smoothstep(0.20, 1.0, t)) * (1.0 - 0.35 * t)
              : (1.0 - smoothstep(0.28, 1.0, t));
          float baseOpacity = isMist > 0.5 ? 0.56
                            : isFilament > 0.5 ? 0.76
                            : isClump > 0.5 ? mix(0.92, 0.78, settled)
                            : 0.88;

          // Sub-pixel energy conservation so distant crisp chips twinkle cleanly without aliasing disappearances
          float focal = 0.5 * uBufferHeight * projectionMatrix[1][1];
          float pxSize = max(0.5, (2.0 * radius * focal) / max(1.0, camDist));
          float pxGate = smoothstep(0.45, 1.85, pxSize);

          vWorldPos = wp;
          vQuadCoord = position.xy;
          vMeta = vec4(kind, seed, settled, baseSize);
          vGroundRef = vec3(iOrigin.x, groundY0, iOrigin.z);
          vGroundSlope = slopeXZ;
          vAlpha = form * decay * baseOpacity * pxGate;

          #ifdef SNOW_MOBILE_VFX
            vMacroLight = sampleMacroSnowLight(wp.xz);
            vLocalShadow = sampleLocalSnowShadow(wp, vMacroLight.x);
          #endif

          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${AIRBORNE_SNOW_GLSL_PARS}
        varying vec3 vWorldPos;
        varying vec3 vPlumeNormal;
        varying vec2 vQuadCoord;
        varying vec4 vMeta;
        varying vec3 vGroundRef;
        varying vec2 vGroundSlope;
        varying float vAlpha;
        #ifdef SNOW_MOBILE_VFX
          varying vec4 vMacroLight;
          varying float vLocalShadow;
        #endif

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 c = vQuadCoord; // in [-0.52, 0.52]
          float r2 = dot(c, c);
          if (r2 > 0.265) discard;
          float r = sqrt(r2);

          float kind = vMeta.x;
          float seed = vMeta.y;
          float settled = vMeta.z;

          vec2 seedOff = vec2(seed * 3.17, fract(seed * 7.91) * 4.13);
          vec3 noiseA = texture2D(uTurbulence, c * 0.62 + seedOff).rgb;

          float shape = 0.0;
          float opticalDepth = 0.4;
          float crystalWeight = 0.2;
          float facetGlint = 0.0;
          float snowSoftDist = 0.05;
          float riderSoftW = 0.85;

          if (kind > 1.5 && kind < 2.5) {
            // Family 2: Fine suspended volumetric mist & powder contrail (multi-octave eroded FBM cloud, ZERO round disc!)
            vec3 noiseB = texture2D(uTurbulence, c * 1.45 - seedOff.yx * 1.3).rgb;
            float fbm = noiseA.r * 0.52 + noiseA.g * 0.24 + noiseB.b * 0.24;
            float radial = 1.0 - smoothstep(0.04, 0.49, r + (fbm - 0.52) * 0.28);
            float wisps = smoothstep(0.24, 0.78, fbm * 0.74 + noiseB.r * 0.26);
            shape = radial * (0.36 + 0.86 * wisps);
            opticalDepth = shape * (0.88 + 0.65 * vMeta.w);
            crystalWeight = 0.14;
            snowSoftDist = 0.095;
            riderSoftW = 0.94;
          } else if (kind < 0.5) {
            // Family 0: Tangential ballistic sheet filament / landing burst jet
            vec2 filUv = vec2(c.x * 0.42, c.y * 1.35) + seedOff;
            vec3 noiseF = texture2D(uTurbulence, filUv).rgb;
            float streak = smoothstep(0.20, 0.80, noiseF.g * 0.65 + noiseA.b * 0.35);
            float taperX = 1.0 - smoothstep(0.08, 0.49, abs(c.x) + (noiseA.r - 0.5) * 0.16);
            float taperY = 1.0 - smoothstep(0.03, 0.46, abs(c.y) + (noiseF.r - 0.5) * 0.22);
            shape = taperX * taperY * (0.42 + 0.88 * streak);
            opticalDepth = shape * 0.92;
            crystalWeight = 0.48;
            facetGlint = smoothstep(0.62, 0.92, streak * 0.6 + noiseA.g * 0.4);
            snowSoftDist = 0.028;
            riderSoftW = 0.78;
          } else if (kind < 1.5) {
            // Family 1: Coarse fractured snow clump (tumbling in flight -> 3D resting snow clod + crater shadow on impact!)
            vec2 w = c + (noiseA.rg - 0.5) * 0.22;
            float ang = max(max(abs(w.x) * 0.92 + abs(w.y) * 0.38, abs(w.y) * 0.94 + abs(w.x) * 0.32), length(w));
            float clod = 1.0 - smoothstep(0.14, 0.39, ang + (noiseA.b - 0.5) * 0.16);
            // Secondary broken crumb satellite while airborne
            vec2 sub = c - vec2(0.17, -0.13) * (0.5 + seed);
            float crumb = (1.0 - settled) * (1.0 - smoothstep(0.04, 0.14, length(sub) + (noiseA.r - 0.5) * 0.06));
            // Resting snow mark ring: subtle compressed snow rim around landed clod
            float crater = settled * (1.0 - smoothstep(0.22, 0.48, r + (noiseA.g - 0.5) * 0.12)) * 0.52;
            shape = max(max(clod, crumb * 0.85), crater);
            // Landed crater rim slightly higher optical depth so its compressed shadow rim reads on sunlit snow!
            opticalDepth = mix(0.85 + 0.55 * clod, 1.35 - 0.65 * clod, settled * (1.0 - clod));
            crystalWeight = 0.68;
            facetGlint = smoothstep(0.56, 0.88, noiseA.g * 0.55 + (0.5 - c.y) * 0.65);
            snowSoftDist = settled > 0.5 ? 0.004 : 0.025;
            riderSoftW = 0.55;
          } else {
            // Family 3: Crisp faceted groomed-snow ice chip
            vec2 fc = abs(c + (noiseA.gb - 0.5) * 0.16);
            float shard = max(fc.x * 0.88 + fc.y * 0.45, fc.y * 0.92 + fc.x * 0.36);
            shape = 1.0 - smoothstep(0.08, 0.36, shard + (noiseA.r - 0.5) * 0.18);
            opticalDepth = 0.32 * shape;
            crystalWeight = 1.0;
            facetGlint = smoothstep(0.45, 0.86, fract(seed * 19.3) * 0.55 + noiseA.b * 0.45 + (0.35 - c.y) * 0.45);
            snowSoftDist = 0.02;
            riderSoftW = 0.5;
          }

          float softDepth = (kind > 0.5 && kind < 1.5 && settled > 0.5)
            ? smoothstep(0.45, 1.4, length(vWorldPos - cameraPosition))
            : softSnowAndRiderFade(vWorldPos, vGroundRef.xz, vGroundRef.y, vGroundSlope, snowSoftDist, riderSoftW);

          float alpha = clamp(shape * vAlpha * softDepth, 0.0, 0.96);
          if (alpha <= 0.004) discard;

          #ifdef SNOW_MOBILE_VFX
            vec4 macroLight = vMacroLight;
            float localShadow = vLocalShadow;
          #else
            vec4 macroLight = sampleMacroSnowLight(vWorldPos.xz);
            float localShadow = sampleLocalSnowShadow(vWorldPos, macroLight.x);
          #endif

          float edgeTrans = clamp(1.0 - shape * 0.84, 0.0, 1.0);
          vec3 perturbedN = normalize(vPlumeNormal + vec3((noiseA.r - 0.5) * 0.34, (noiseA.g - 0.5) * 0.28, (noiseA.b - 0.5) * 0.34));
          vec3 col = shadeAirborneSnow(
            vWorldPos,
            perturbedN,
            opticalDepth,
            edgeTrans,
            crystalWeight,
            facetGlint,
            macroLight,
            localShadow
          );

          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.particleMesh = new THREE.Mesh(this.particleGeo, this.particleMat);
    this.particleMesh.name = 'SprayLayeredParticles';
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 13;
  }

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private nextNpcRand(): number {
    this.npcRngState = (Math.imul(this.npcRngState, 1664525) + 1013904223) >>> 0;
    return this.npcRngState / 4294967296;
  }

  public breakSheet(): void {
    this.chanConnected.fill(0);
    this.sheetStepAcc = 0;
    this.hasPrevFrame = false;
  }

  public reset(): void {
    this.breakSheet();
    this.wake = 0;
    this.prevAirborne = false;
    this.prevLandingImpact = 0;
    this.landingSplashTimer = 0;
    this.guestCarry.fill(0);
    this.rngState = 0x9e3779b9;
    this.npcRngState = 0x243f6a88;

    this.playerCursor = 0;
    this.npcCursor = 0;
    this.playerUploadStart = 0;
    this.npcUploadStart = 0;
    this.lastParticleExpiry = 0;
    this.particles.array.fill(0);
    this.particles.clearUpdateRanges();
    pushPooledUpdateRange(this.particles, this.particleRangePool, 0, this.particles.array.length);
    this.particleGeo.instanceCount = 0;

    this.chanCursor.fill(0);
    this.chanAlong.fill(0);
    this.sheetCount = 0;
    this.lastSheetExpiry = 0;
    (this.sheetOriginAttr.array as Float32Array).fill(0);
    (this.sheetVelAttr.array as Float32Array).fill(0);
    (this.sheetMetaAttr.array as Float32Array).fill(0);
    (this.sheetGroundAttr.array as Float32Array).fill(0);
    this.sheetOriginAttr.clearUpdateRanges();
    this.sheetVelAttr.clearUpdateRanges();
    this.sheetMetaAttr.clearUpdateRanges();
    this.sheetGroundAttr.clearUpdateRanges();
    this.sheetOriginAttr.needsUpdate = true;
    this.sheetVelAttr.needsUpdate = true;
    this.sheetMetaAttr.needsUpdate = true;
    this.sheetGroundAttr.needsUpdate = true;
    this.sheetGeo.setDrawRange(0, 0);
  }

  /**
   * Low-level player particle write (stride 10).
   * Used directly by `PressSnow` (which passes raw radius < 16 -> `SPRAY_KIND_FILAMENT` / `CHIP`)
   * and by `SprayVolume`'s layered contact-edge emitter.
   */
  public spawnPlayerParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeOrPacked: number,
    life: number,
    subAge: number,
    slopeOrPacked = 0,
    snowTime = this.uniforms.uSnowTime.value
  ): void {
    const a = this.particles.array as Float32Array;
    const i = this.playerCursor * 10;
    this.playerCursor = (this.playerCursor + 1) % PLAYER_SPRAY_CAP;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    // Raw sizes < 0.09 from PressSnow map cleanly to crisp snow chips (SPRAY_KIND_CHIP)
    a[i + 6] = sizeOrPacked < 0.09 ? SPRAY_KIND_CHIP * 16 + sizeOrPacked : sizeOrPacked;
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = Math.abs(slopeOrPacked) < 16 ? packSlopeXZ(0, 0) : slopeOrPacked;
    this.lastParticleExpiry = Math.max(this.lastParticleExpiry, snowTime + life - subAge);
  }

  private spawnNpcParticle(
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
    const slot = PLAYER_SPRAY_CAP + this.npcCursor;
    this.npcCursor = (this.npcCursor + 1) % this.npcCap;
    const i = slot * 10;
    a[i] = pos.x;
    a[i + 1] = pos.y;
    a[i + 2] = pos.z;
    a[i + 3] = vel.x;
    a[i + 4] = vel.y;
    a[i + 5] = vel.z;
    a[i + 6] = kind * 16 + radius;
    a[i + 7] = snowTime - subAge;
    a[i + 8] = life;
    a[i + 9] = slopePack;
    this.lastParticleExpiry = Math.max(this.lastParticleExpiry, snowTime + life - subAge);
  }

  /**
   * Cheap 2-layer NPC wake (tangential edge-sheet filament + drifting sunlit mist)
   * written into the dedicated NPC ring slice so passing guests read clearly from chase camera
   * without stealing particles from the player's turn or adding a draw call.
   */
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
    if (speed < 1.5) return;

    const latVel = vx * m[0] + vz * m[2];
    const slip = Math.min(1, Math.abs(latVel) / Math.max(2.0, speed));
    const load = Math.min(1.4, 0.35 + Math.abs(edge) * 0.95 + slip * 0.72);
    const bed = looseSnow(m[12], m[14]);
    const piste = this.terrain.samplePisteMask ? this.terrain.samplePisteMask(m[12], m[14]) : 1;
    const pow = THREE.MathUtils.clamp(1 - piste, 0, 1);

    const rate = speed * (4.5 + 11.5 * (Math.abs(edge) * 0.6 + slip * 0.9 + pow * 0.45)) * (0.65 + 0.7 * bed);
    const want = this.guestCarry[slot] + safeDt * Math.min(quotaRate, rate) * (this.mobilePerf ? 0.42 : 1);
    const n = Math.floor(want);
    this.guestCarry[slot] = want - n;
    if (n <= 0) return;

    const nrm = this.terrain.getNormal(m[12], m[14], this.tmpNormal, 0.8);
    const ny = Math.max(0.32, nrm.y);
    const slopePack = packSlopeXZ(-nrm.x / ny, -nrm.z / ny);

    for (let i = 0; i < n; i++) {
      const subAge = safeDt * (i + 0.5) / n;
      const r0 = this.nextNpcRand();
      const r1 = this.nextNpcRand();
      const r2 = this.nextNpcRand();

      const outSide = edge > 0.04 ? -1 : edge < -0.04 ? 1 : (latVel >= 0 ? 1 : -1);
      const railX = board ? outSide * 0.13 : (r0 < 0.78 ? outSide * 0.16 : -outSide * 0.14);
      const aftZ = (board ? 0.15 : 0.20) + 0.46 * r1;
      const wx = m[12] + railX * m[0] + aftZ * m[8] - vx * subAge;
      const wz = m[14] + railX * m[2] + aftZ * m[10] - vz * subAge;
      const wy = this.terrain.getHeight(wx, wz);

      const isMist = r2 < (0.34 + 0.38 * pow);
      this.tmpPos.set(wx, wy + (isMist ? 0.075 : 0.032), wz);

      const latSpeed = outSide * (1.15 + 0.28 * speed * load) * (0.65 + 0.65 * r0) * (isMist ? 0.62 : 1.0);
      const carry = isMist ? 0.24 : 0.38;
      this.tmpVel.set(
        vx * carry + m[0] * latSpeed,
        (isMist ? 0.55 : 0.72) + (0.65 + 1.25 * load + 0.8 * pow) * r1,
        vz * carry + m[2] * latSpeed
      );

      if (isMist) {
        this.spawnNpcParticle(
          this.tmpPos,
          this.tmpVel,
          SPRAY_KIND_MIST,
          0.22 + (0.20 + 0.24 * pow) * r2,
          0.85 + 0.65 * r0,
          subAge,
          slopePack,
          snowTime
        );
      } else {
        this.spawnNpcParticle(
          this.tmpPos,
          this.tmpVel,
          SPRAY_KIND_FILAMENT,
          0.11 + 0.11 * r2,
          0.30 + 0.20 * r0,
          subAge,
          slopePack,
          snowTime
        );
      }
    }
  }

  /** Sliding fall snow fan for knocked-down NPCs or wiped-out player. */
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
    const cz = m[14] + m[6] * 0.38 * down;
    const nrm = this.terrain.getNormal(cx, cz, this.tmpNormal, 0.7);
    const ny = Math.max(0.32, nrm.y);
    const slopePack = packSlopeXZ(-nrm.x / ny, -nrm.z / ny);

    const count = Math.min(
      this.mobilePerf ? 8 : 20,
      Math.floor(safeDt * speed * (32 + 64 * down) + this.nextNpcRand())
    );
    for (let k = 0; k < count; k++) {
      const subAge = safeDt * (k + 0.5) / count;
      const r0 = this.nextNpcRand();
      const r1 = this.nextNpcRand();
      const r2 = this.nextNpcRand();
      const width = (r0 - 0.5) * (0.35 + 0.85 * down);
      const push = (r1 - 0.46 - side * 0.14) * (1.8 + 0.38 * speed);
      const px = cx + m[10] * width - vx * subAge;
      const pz = cz - m[8] * width - vz * subAge;
      const py = this.terrain.getHeight(px, pz);
      const isMist = r2 < 0.48;
      this.tmpPos.set(px, py + (isMist ? 0.075 : 0.032), pz);
      this.tmpVel.set(
        vx * 0.24 + m[10] * push,
        0.35 + r0 * r0 * (1.2 + 0.20 * speed),
        vz * 0.24 - m[8] * push
      );
      this.spawnNpcParticle(
        this.tmpPos,
        this.tmpVel,
        isMist ? SPRAY_KIND_MIST : SPRAY_KIND_CLUMP,
        isMist ? 0.24 + 0.26 * r1 : 0.035 + 0.045 * r1,
        isMist ? 0.95 + 0.55 * r2 : 1.6 + 0.8 * r2,
        subAge,
        slopePack,
        snowTime
      );
    }
  }

  /**
   * Sample a real 3D contact-edge point on a flexed `DeckFlex` runner when attached,
   * or fall back seamlessly to the analytic ski/snowboard rail frame.
   */
  private sampleContactEdgePoint(
    deck: DeckFlex | null,
    stationZ: number,
    edgeSide: number,
    railTrackX: number,
    board: boolean,
    riderPos: THREE.Vector3,
    right: THREE.Vector3,
    aft: THREE.Vector3,
    slopeX: number,
    slopeZ: number,
    out: THREE.Vector3
  ): void {
    const deckPart = deck ? (deck as unknown as { part?: THREE.Mesh }).part : undefined;
    const halfW = board
      ? 0.131 + 0.024 * stationZ * stationZ
      : 0.058 + 0.018 * (stationZ + 0.05) * (stationZ + 0.05);

    if (deck && deckPart) {
      deck.world(-0.32, this.tmpDeckNose);
      deck.world(0.32, this.tmpDeckTail);
      this.tmpDeckAxis.subVectors(this.tmpDeckTail, this.tmpDeckNose);
      if (this.tmpDeckAxis.lengthSq() > 1e-6) {
        this.tmpDeckAxis.normalize();
        // Right-handed Y-up: groundNormal x aftAxis points toward +X right edge of runner
        this.tmpDeckRight.crossVectors(this.tmpNormal, this.tmpDeckAxis);
        if (this.tmpDeckRight.lengthSq() > 1e-6) {
          this.tmpDeckRight.normalize();
          deck.world(stationZ, this.tmpDeckPt);
          out.copy(this.tmpDeckPt).addScaledVector(this.tmpDeckRight, edgeSide * halfW);
          const bed = this.terrain.getHeight(out.x, out.z);
          out.y = Math.max(bed, Math.min(bed + 0.09, out.y));
          return;
        }
      }
    }

    const latOffset = railTrackX + edgeSide * halfW;
    const wx = riderPos.x + right.x * latOffset + aft.x * stationZ;
    const wz = riderPos.z + right.z * latOffset + aft.z * stationZ;
    const bedY =
      Math.abs(this.terrain.getHeight(riderPos.x, riderPos.z) - riderPos.y) < 0.30
        ? this.terrain.getHeight(wx, wz)
        : riderPos.y + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ;
    out.set(wx, bedY, wz);
  }

  /** Append one cross-section slice to one of the two 3D ballistic sheet channels. */
  private emitSheetSlice(
    channel: 0 | 1,
    sideSign: number,
    edgeOrigin: THREE.Vector3,
    aftDir: THREE.Vector3,
    ejectVelBase: THREE.Vector3,
    sheetSpanAlong: number,
    thickness: number,
    life: number,
    birthTime: number,
    groundY0: number,
    slopeX: number,
    slopeZ: number,
    travelStep: number
  ): void {
    const rows = this.sheetRows;
    const prevOff3 = channel * rows * 3;
    const prevOff4 = channel * rows * 4;

    if (this.chanConnected[channel] && this.chanSide[channel] !== sideSign) {
      this.chanConnected[channel] = 0;
    }
    this.chanSide[channel] = sideSign;
    const append = this.chanConnected[channel] === 1;
    const along = append ? this.chanAlong[channel] + travelStep : 0;
    this.chanAlong[channel] = along;

    const segIdx = channel * this.sheetSegsPerChannel + this.chanCursor[channel];
    const vertStart = segIdx * this.sheetVertStride;

    const oArr = this.sheetOriginAttr.array as Float32Array;
    const vArr = this.sheetVelAttr.array as Float32Array;
    const mArr = this.sheetMetaAttr.array as Float32Array;
    const gArr = this.sheetGroundAttr.array as Float32Array;

    for (let r = 0; r < rows; r++) {
      const rowFrac = r / (rows - 1);
      // Slight fan divergence from edge root (row=0) to outer crest (row=1)
      const aftShift = (rowFrac - 0.25) * sheetSpanAlong;
      const ox = edgeOrigin.x + aftDir.x * aftShift;
      const oz = edgeOrigin.z + aftDir.z * aftShift;
      const oy = edgeOrigin.y + (ox - edgeOrigin.x) * slopeX + (oz - edgeOrigin.z) * slopeZ + 0.015;

      const speedScale = 0.58 + 0.64 * rowFrac;
      const vx = ejectVelBase.x * speedScale;
      const vy = ejectVelBase.y * (0.42 + 0.78 * rowFrac);
      const vz = ejectVelBase.z * speedScale;

      if (append) {
        const a3 = (vertStart + r) * 3;
        const b3 = (vertStart + rows + r) * 3;
        const a4 = (vertStart + r) * 4;
        const b4 = (vertStart + rows + r) * 4;

        oArr[a3] = this.chanPrevOrigin[prevOff3 + r * 3];
        oArr[a3 + 1] = this.chanPrevOrigin[prevOff3 + r * 3 + 1];
        oArr[a3 + 2] = this.chanPrevOrigin[prevOff3 + r * 3 + 2];
        vArr[a3] = this.chanPrevVel[prevOff3 + r * 3];
        vArr[a3 + 1] = this.chanPrevVel[prevOff3 + r * 3 + 1];
        vArr[a3 + 2] = this.chanPrevVel[prevOff3 + r * 3 + 2];
        mArr[a4] = this.chanPrevMeta[prevOff4 + r * 4];
        mArr[a4 + 1] = this.chanPrevMeta[prevOff4 + r * 4 + 1];
        mArr[a4 + 2] = this.chanPrevMeta[prevOff4 + r * 4 + 2];
        mArr[a4 + 3] = this.chanPrevMeta[prevOff4 + r * 4 + 3];
        gArr[a4] = this.chanPrevGround[prevOff4 + r * 4];
        gArr[a4 + 1] = this.chanPrevGround[prevOff4 + r * 4 + 1];
        gArr[a4 + 2] = this.chanPrevGround[prevOff4 + r * 4 + 2];
        gArr[a4 + 3] = this.chanPrevGround[prevOff4 + r * 4 + 3];

        oArr[b3] = ox;
        oArr[b3 + 1] = oy;
        oArr[b3 + 2] = oz;
        vArr[b3] = vx;
        vArr[b3 + 1] = vy;
        vArr[b3 + 2] = vz;
        mArr[b4] = birthTime;
        mArr[b4 + 1] = life;
        mArr[b4 + 2] = rowFrac;
        mArr[b4 + 3] = thickness;
        gArr[b4] = slopeX;
        gArr[b4 + 1] = groundY0;
        gArr[b4 + 2] = slopeZ;
        gArr[b4 + 3] = along;
      }

      this.chanPrevOrigin[prevOff3 + r * 3] = ox;
      this.chanPrevOrigin[prevOff3 + r * 3 + 1] = oy;
      this.chanPrevOrigin[prevOff3 + r * 3 + 2] = oz;
      this.chanPrevVel[prevOff3 + r * 3] = vx;
      this.chanPrevVel[prevOff3 + r * 3 + 1] = vy;
      this.chanPrevVel[prevOff3 + r * 3 + 2] = vz;
      this.chanPrevMeta[prevOff4 + r * 4] = birthTime;
      this.chanPrevMeta[prevOff4 + r * 4 + 1] = life;
      this.chanPrevMeta[prevOff4 + r * 4 + 2] = rowFrac;
      this.chanPrevMeta[prevOff4 + r * 4 + 3] = thickness;
      this.chanPrevGround[prevOff4 + r * 4] = slopeX;
      this.chanPrevGround[prevOff4 + r * 4 + 1] = groundY0;
      this.chanPrevGround[prevOff4 + r * 4 + 2] = slopeZ;
      this.chanPrevGround[prevOff4 + r * 4 + 3] = along;
    }

    this.chanConnected[channel] = 1;
    if (!append) return;

    pushPooledUpdateRange(this.sheetOriginAttr, this.sheetOriginPool, vertStart * 3, this.sheetVertStride * 3);
    pushPooledUpdateRange(this.sheetVelAttr, this.sheetVelPool, vertStart * 3, this.sheetVertStride * 3);
    pushPooledUpdateRange(this.sheetMetaAttr, this.sheetMetaPool, vertStart * 4, this.sheetVertStride * 4);
    pushPooledUpdateRange(this.sheetGroundAttr, this.sheetGroundPool, vertStart * 4, this.sheetVertStride * 4);

    this.chanCursor[channel] = (this.chanCursor[channel] + 1) % this.sheetSegsPerChannel;
    this.sheetCount = Math.min(
      SHEET_CHANNELS * this.sheetSegsPerChannel,
      Math.max(this.sheetCount, (channel + 1) * this.sheetSegsPerChannel)
    );
    this.lastSheetExpiry = Math.max(this.lastSheetExpiry, birthTime + life);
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
    const diag = this.diagnostics;
    diag.lastPlayerEmitted = 0;
    diag.lastLandingBurst = 0;

    if (!skiModeActive || pressingActive || airborne || grinding) {
      this.breakSheet();
      this.prevAirborne = airborne;
      this.prevLandingImpact = landingImpact;
      this.wake += (0 - this.wake) * (1 - Math.exp(-safeDt * 6.5));
      diag.shearFlux = 0;
      return;
    }

    const isSki = style === 'ski';
    const board = !isSki;
    const speed = Math.hypot(riderVel.x, riderVel.z);
    const pow = THREE.MathUtils.clamp(powderDepth, 0, 1);

    const right = this.tmpRight.set(Math.cos(headingRad), 0, -Math.sin(headingRad));
    const aft = this.tmpAft.set(Math.sin(headingRad), 0, Math.cos(headingRad));
    const normal = this.terrain.getNormal(riderPos.x, riderPos.z, this.tmpNormal, 0.72);
    const ny = Math.max(0.32, normal.y);
    const slopeX = -normal.x / ny;
    const slopeZ = -normal.z / ny;
    const slopePack = packSlopeXZ(slopeX, slopeZ);
    const groundY0 = this.terrain.getHeight(riderPos.x, riderPos.z);

    // Recover true lateral slip speed & slip angle from (riderVel, headingRad) or explicit CarveModel slip
    const vRight = riderVel.x * right.x + riderVel.z * right.z;
    const vAft = riderVel.x * aft.x + riderVel.z * aft.z;
    const kinematicSlip = speed > 0.35 ? Math.atan2(-vRight, Math.max(0.05, -vAft)) : 0;
    const slipRad = Math.abs(dynamics.slip) > 1e-4 ? dynamics.slip : kinematicSlip;
    const skidShear = Math.min(1, Math.max(Math.abs(Math.sin(slipRad)), braking * 0.78));

    // Normal contact load in g (from CarveModel or inferred from edge inclination)
    const loadG = THREE.MathUtils.clamp(
      dynamics.load > 0.05 ? dynamics.load : Math.hypot(1, Math.tan(THREE.MathUtils.clamp(edgeAngle * 0.85, -1.1, 1.1))),
      0.15,
      2.4
    );

    // Clean carve steel-edge shave + broadside skid displacement + powder displacement
    const absEdge = Math.abs(edgeAngle);
    const edgeBite = THREE.MathUtils.smoothstep(absEdge, 0.14, 0.82) * THREE.MathUtils.smoothstep(loadG, 0.42, 1.38);
    const edgeShave = 0.068 * edgeBite;
    const shearFlux = (edgeShave + 0.94 * skidShear + 0.24 * pow) * loadG * speed;
    const skidRatio = THREE.MathUtils.clamp(skidShear / Math.max(0.04, edgeShave * 2.2 + skidShear), 0, 1);
    const carveSharpness = THREE.MathUtils.clamp(edgeBite * (1 - 0.82 * skidRatio) * (1 - 0.55 * pow), 0, 1);

    const loose = looseSnow(riderPos.x, riderPos.z);
    const bedYield = (0.48 + 0.74 * loose) * (1 + 0.62 * pow);

    const targetWake = THREE.MathUtils.clamp(
      0.16 * shearFlux + 0.48 * pow * THREE.MathUtils.smoothstep(speed, 2, 12) + 0.85 * landingImpact,
      0,
      1
    );
    const prevWake = this.wake;
    const wakeRate = targetWake > prevWake ? 16 : 5.4;
    const wakeStep = -Math.expm1(-safeDt * wakeRate);
    this.wake = prevWake + (targetWake - prevWake) * wakeStep;
    const meanWake =
      safeDt * wakeRate > 1e-4
        ? targetWake - (targetWake - prevWake) * (wakeStep / (safeDt * wakeRate))
        : this.wake;

    // -------------------------------------------------------------------------
    // 1. LANDING IMPULSE BURST (frame-rate invariant onset trigger!)
    // -------------------------------------------------------------------------
    const justLanded =
      (this.prevAirborne && landingImpact > 0.10) ||
      (landingImpact > 0.16 && landingImpact > this.prevLandingImpact + 0.10);
    if (justLanded) {
      this.landingSplashTimer = 0.15;
      const burstStrength = THREE.MathUtils.clamp(landingImpact, 0.15, 1.0);
      const burstCount = Math.max(
        4,
        Math.round((18 + 38 * burstStrength * (1 + 0.45 * pow)) * (this.mobilePerf ? 0.42 : 1))
      );
      diag.lastLandingBurst = burstCount;

      const deckBoard = board && dynamics.press ? dynamics.press.board : null;
      const deckL = isSki && dynamics.press ? dynamics.press.left : null;
      const deckR = isSki && dynamics.press ? dynamics.press.right : null;

      for (let b = 0; b < burstCount; b++) {
        // Alternate symmetrically left (-1) and right (+1) for unmistakable bilateral landing stomp burst!
        const side = b % 2 === 0 ? 1 : -1;
        const r0 = this.nextRand();
        const r1 = this.nextRand();
        const r2 = this.nextRand();
        const stationZ = THREE.MathUtils.lerp(-0.56, 0.56, (b + 0.5) / burstCount + (r0 - 0.5) * 0.12);
        const railX = isSki ? (side > 0 ? rightSki : leftSki) : 0;
        const deck = board ? deckBoard : side > 0 ? deckR : deckL;

        this.sampleContactEdgePoint(
          deck,
          stationZ,
          side,
          railX,
          board,
          riderPos,
          right,
          aft,
          slopeX,
          slopeZ,
          this.tmpPos
        );

        // Radial outward + forward/aft fan velocity from base compression
        const radialOut = (2.4 + 4.8 * burstStrength) * (0.58 + 0.68 * r1) * (1 - 0.14 * pow);
        const foreAftSpread = -stationZ * (1.6 + 2.4 * burstStrength);
        const carry = 0.34 + 0.22 * r0;

        // Layer mix in landing burst: 42% radial ballistic jets, 26% coarse falling clumps, 32% expanding shock mist
        const kindPick = r2 < 0.42 ? SPRAY_KIND_FILAMENT : r2 < 0.68 ? SPRAY_KIND_CLUMP : SPRAY_KIND_MIST;
        if (kindPick === SPRAY_KIND_FILAMENT) diag.emittedFilaments++;
        else if (kindPick === SPRAY_KIND_CLUMP) diag.emittedClumps++;
        else diag.emittedMist++;

        this.tmpPos.y += kindPick === SPRAY_KIND_MIST ? 0.075 : 0.032;
        const upSpeed =
          (kindPick === SPRAY_KIND_CLUMP ? 1.55 : kindPick === SPRAY_KIND_MIST ? 1.05 : 1.35) *
          (0.65 + 1.85 * burstStrength) *
          (0.55 + 0.70 * r0) *
          (1 + 0.26 * pow);

        this.tmpVel.set(
          riderVel.x * carry + right.x * (side * radialOut) + aft.x * foreAftSpread,
          upSpeed,
          riderVel.z * carry + right.z * (side * radialOut) + aft.z * foreAftSpread
        );

        const radius =
          kindPick === SPRAY_KIND_CLUMP
            ? 0.042 + 0.048 * r1 * (1 + 0.35 * pow)
            : kindPick === SPRAY_KIND_MIST
              ? 0.28 + (0.26 + 0.28 * pow) * r1
              : 0.15 + 0.16 * r1;
        const life =
          kindPick === SPRAY_KIND_CLUMP
            ? 2.2 + 1.1 * r0
            : kindPick === SPRAY_KIND_MIST
              ? 1.15 + 0.95 * r0 * (1 + 0.4 * pow)
              : 0.32 + 0.22 * r0;

        this.spawnPlayerParticle(this.tmpPos, this.tmpVel, kindPick * 16 + radius, life, 0, slopePack, snowTime);
      }
    }

    this.prevAirborne = airborne;
    this.prevLandingImpact = landingImpact;
    this.landingSplashTimer = Math.max(0, this.landingSplashTimer - safeDt);

    // Dominant snow-throw lateral side (+1 = +right, -1 = -right):
    // Outward away from engaged carve edge, or downhill ahead of a broadside hockey-stop!
    const outSide =
      Math.abs(vRight) > 1.15 && skidRatio > 0.38
        ? Math.sign(vRight)
        : Math.abs(edgeAngle) > 0.035
          ? -Math.sign(edgeAngle)
          : vRight >= 0
            ? 1
            : -1;
    const engagedEdgeSide = -outSide; // The steel edge biting into the snow (+1 right edge or -1 left edge)

    // -------------------------------------------------------------------------
    // 2. LAYER (a) CONTINUOUS 3D BALLISTIC SHEET RIBBON (fixed 90 Hz sub-slices)
    // -------------------------------------------------------------------------
    const sheetThickness = THREE.MathUtils.clamp(
      0.30 * edgeBite * THREE.MathUtils.smoothstep(speed, 3.2, 12.5) +
        0.76 * skidShear * THREE.MathUtils.smoothstep(speed, 1.8, 9) * Math.min(1.3, loadG) +
        0.52 * pow * THREE.MathUtils.smoothstep(speed, 2.5, 11) +
        0.68 * (this.landingSplashTimer > 0 ? landingImpact + 0.35 : 0),
      0,
      1
    );
    const sheetLife = 0.25 + 0.34 * sheetThickness + 0.12 * pow;
    const sheetLateralSpeed =
      (1.55 + 0.33 * speed * (0.48 + 0.72 * edgeBite) + 0.68 * Math.abs(vRight)) *
      (0.76 + 0.44 * loadG) *
      (1 - 0.14 * pow);
    const sheetUpSpeed =
      (0.92 + 1.38 * edgeBite + 2.95 * skidShear + 1.55 * pow + 1.7 * landingImpact) *
      THREE.MathUtils.smoothstep(speed, 1.6, 8.5) *
      (0.74 + 0.34 * loadG);
    // Approximate peak crest height above bed: vy^2 / (2g)
    const sheetHeightM = (sheetUpSpeed * sheetUpSpeed) / (2 * 7.6);

    diag.shearFlux = shearFlux;
    diag.skidRatio = skidRatio;
    diag.carveSharpness = carveSharpness;
    diag.sheetThickness = sheetThickness;
    diag.sheetHeightM = sheetHeightM;

    const deckBoard = board && dynamics.press ? dynamics.press.board : null;
    const deckL = isSki && dynamics.press ? dynamics.press.left : null;
    const deckR = isSki && dynamics.press ? dynamics.press.right : null;

    if (speed > 1.8 && sheetThickness > 0.05) {
      if (!this.hasPrevFrame || this.prevPos.distanceToSquared(riderPos) > 16) {
        this.prevPos.copy(riderPos);
        this.prevVel.copy(riderVel);
        this.prevHeading = headingRad;
        this.prevEdge = edgeAngle;
        this.hasPrevFrame = true;
      }

      this.sheetStepAcc = Math.min(SHEET_STEP_SEC * 4, this.sheetStepAcc + safeDt);
      const subSlices = Math.floor(this.sheetStepAcc / SHEET_STEP_SEC);
      if (subSlices > 0) {
        this.sheetStepAcc -= subSlices * SHEET_STEP_SEC;
        const travelPerSlice = (speed * safeDt) / subSlices;

        for (let s = 0; s < subSlices; s++) {
          const frac = (s + 1) / subSlices;
          const subTime = snowTime - safeDt * (1 - frac);
          this.tmpSubPos.lerpVectors(this.prevPos, riderPos, frac);
          this.tmpSubVel.lerpVectors(this.prevVel, riderVel, frac);
          const dHead = headingRad - this.prevHeading;
          const subHead = this.prevHeading + frac * Math.atan2(Math.sin(dHead), Math.cos(dHead));
          const subRightX = Math.cos(subHead);
          const subRightZ = -Math.sin(subHead);
          const subAftX = Math.sin(subHead);
          const subAftZ = Math.cos(subHead);
          const subGroundY = this.terrain.getHeight(this.tmpSubPos.x, this.tmpSubPos.z);

          this.tmpRight.set(subRightX, 0, subRightZ);
          this.tmpAft.set(subAftX, 0, subAftZ);

          const splashMode = this.landingSplashTimer > 0.01;
          const powderBow = !splashMode && pow > 0.36 && skidRatio < 0.45;

          // Channel 0: Primary loaded outside ski OR snowboard main edge (or +right landing splash wing)
          const ch0OutSide = splashMode ? 1 : outSide;
          const ch0EdgeSide = splashMode ? 1 : engagedEdgeSide;
          const ch0RailX = isSki ? (ch0OutSide < 0 ? leftSki : rightSki) : 0;
          const ch0StationZ = splashMode
            ? 0.05
            : THREE.MathUtils.lerp(0.36, 0.02, skidRatio) - 0.16 * pow;
          const ch0Deck = frac > 0.85 ? (board ? deckBoard : ch0OutSide < 0 ? deckL : deckR) : null;

          this.sampleContactEdgePoint(
            ch0Deck,
            ch0StationZ,
            ch0EdgeSide,
            ch0RailX,
            board,
            this.tmpSubPos,
            this.tmpRight,
            this.tmpAft,
            slopeX,
            slopeZ,
            this.tmpPos
          );

          // Momentum carry: lower in hockey stop so the snow wall shoots downhill ahead of the slowing board!
          const carry0 = THREE.MathUtils.lerp(0.46, 0.24, skidRatio);
          this.tmpVel.set(
            this.tmpSubVel.x * carry0 + subRightX * (ch0OutSide * sheetLateralSpeed),
            sheetUpSpeed,
            this.tmpSubVel.z * carry0 + subRightZ * (ch0OutSide * sheetLateralSpeed)
          );
          const spanAlong0 = THREE.MathUtils.lerp(0.34, 0.92, Math.max(skidRatio, pow * 0.65));

          this.emitSheetSlice(
            0,
            ch0OutSide,
            this.tmpPos,
            this.tmpAft,
            this.tmpVel,
            spanAlong0,
            sheetThickness,
            sheetLife,
            subTime,
            subGroundY,
            slopeX,
            slopeZ,
            travelPerSlice
          );

          // Channel 1:
          // - Skis: lighter inside-ski parallel plume (distinct twin-track rooster-tails!)
          // - Snowboard carve/skid: overlapping aft/nose extension along the same engaged edge for a wide unbroken curtain!
          // - Landing / deep powder bow-wave: opposite-side symmetric wing (-1)!
          const ch1Bilateral = splashMode || powderBow;
          const ch1OutSide = ch1Bilateral ? -ch0OutSide : outSide;
          const ch1EdgeSide = ch1Bilateral ? ch1OutSide : engagedEdgeSide;
          const ch1RailX = isSki ? (ch1OutSide < 0 ? leftSki : rightSki) : 0;
          const ch1StationZ = splashMode
            ? 0.05
            : powderBow
              ? -0.34
              : isSki
                ? THREE.MathUtils.lerp(0.32, 0.02, skidRatio)
                : THREE.MathUtils.lerp(0.54, -0.38, skidRatio);
          const ch1Weight = splashMode ? 1.0 : powderBow ? 0.68 * pow : isSki ? (0.36 + 0.44 * skidRatio) : 0.92;
          const ch1Deck = frac > 0.85 ? (board ? deckBoard : ch1OutSide < 0 ? deckL : deckR) : null;

          this.sampleContactEdgePoint(
            ch1Deck,
            ch1StationZ,
            ch1EdgeSide,
            ch1RailX,
            board,
            this.tmpSubPos,
            this.tmpRight,
            this.tmpAft,
            slopeX,
            slopeZ,
            this.tmpPos
          );

          this.tmpVel.set(
            this.tmpSubVel.x * carry0 + subRightX * (ch1OutSide * sheetLateralSpeed * (0.72 + 0.28 * ch1Weight)),
            sheetUpSpeed * (0.68 + 0.32 * ch1Weight),
            this.tmpSubVel.z * carry0 + subRightZ * (ch1OutSide * sheetLateralSpeed * (0.72 + 0.28 * ch1Weight))
          );

          this.emitSheetSlice(
            1,
            ch1OutSide,
            this.tmpPos,
            this.tmpAft,
            this.tmpVel,
            spanAlong0 * 0.88,
            sheetThickness * ch1Weight,
            sheetLife * (0.82 + 0.18 * ch1Weight),
            subTime,
            subGroundY,
            slopeX,
            slopeZ,
            travelPerSlice
          );
        }
      }

      this.prevPos.copy(riderPos);
      this.prevVel.copy(riderVel);
      this.prevHeading = headingRad;
      this.prevEdge = edgeAngle;
    } else {
      this.breakSheet();
    }

    // Restore current-frame right/aft vectors after sub-stepping
    right.set(Math.cos(headingRad), 0, -Math.sin(headingRad));
    aft.set(Math.sin(headingRad), 0, Math.cos(headingRad));

    // -------------------------------------------------------------------------
    // 3. LAYERED VOLUMETRIC PARTICLES: (a) Filaments/Chips, (b) Clumps, (c) Mist
    // -------------------------------------------------------------------------
    // Discharge rate per second scales physically with (shearFlux + powder displacement)
    const activity =
      THREE.MathUtils.clamp(0.28 * shearFlux + 0.62 * skidShear * speed * 0.12 + 0.52 * pow, 0, 1.35);
    const rawRate =
      speed > 1.6 && (activity > 0.025 || meanWake > 0.04)
        ? speed * (14 + 132 * Math.min(1.2, activity + 0.25 * meanWake)) * bedYield
        : 0;
    const emitCount = budget.take(safeDt, rawRate, this.mobilePerf);
    diag.lastPlayerEmitted = emitCount;

    const clumpShare = THREE.MathUtils.clamp(
      0.06 + 0.15 * skidRatio + 0.07 * edgeBite + 0.05 * loose + 0.04 * pow,
      0.05,
      0.30
    );

    for (let k = 0; k < emitCount; k++) {
      const subAge = (safeDt * (k + 0.5)) / emitCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // Stratified grain draw via SprayBudget, then mapped to maneuver-specific physical layers:
      // budget.grain returns: 0 = coarse clump, 1 = crisp chip/filament, 2 = sheet filament, 3 = suspended mist
      const rawGrade = budget.grain(this.wake, clumpShare);
      let kind: number;
      let isBowWave = false;

      if (pow > 0.25) {
        // Deep powder: billow into waist/shoulder-high clouds & long contrail + soft clumps + bow-wave spray
        if (rawGrade === 0) kind = SPRAY_KIND_CLUMP;
        else if (rawGrade === 1 && r0 < 0.76 * pow) kind = SPRAY_KIND_MIST;
        else if (rawGrade === 2 && r0 < 0.58 * pow) kind = SPRAY_KIND_MIST;
        else kind = rawGrade === 3 ? SPRAY_KIND_MIST : SPRAY_KIND_FILAMENT;
        if (r1 < 0.28 * pow) isBowWave = true;
      } else if (skidRatio > 0.42) {
        // Hockey stop / hard skid: wide wall of filaments + heavy coarse clump shower + hanging whiteout mist
        if (rawGrade === 0 || (rawGrade === 1 && r0 < 0.18 * skidRatio)) kind = SPRAY_KIND_CLUMP;
        else if (rawGrade === 3 || (rawGrade === 1 && r0 > 0.72)) kind = SPRAY_KIND_MIST;
        else kind = SPRAY_KIND_FILAMENT;
      } else {
        // Clean groomed carve: sharp tangential sheet filaments + sparkling ice chips + light trailing mist wisp
        if (rawGrade === 0) kind = SPRAY_KIND_CLUMP;
        else if (rawGrade === 1) kind = r0 < 0.52 ? SPRAY_KIND_CHIP : SPRAY_KIND_FILAMENT;
        else if (rawGrade === 2) kind = SPRAY_KIND_FILAMENT;
        else kind = r0 < 0.55 ? SPRAY_KIND_MIST : SPRAY_KIND_FILAMENT;
      }

      if (kind === SPRAY_KIND_FILAMENT) diag.emittedFilaments++;
      else if (kind === SPRAY_KIND_CLUMP) diag.emittedClumps++;
      else if (kind === SPRAY_KIND_MIST) diag.emittedMist++;
      else diag.emittedChips++;

      // Lateral rail & throw direction:
      // - Bow-wave splits off both sides of the nose/tips
      // - Skis concentrate 80% on the loaded outside ski and 20% on the inside ski
      // - Snowboard concentrates along the single engaged toe or heel steel edge
      const throwSide = isBowWave
        ? r2 < 0.58 ? outSide : -outSide
        : budget.choose(rawGrade, 0.5 + 0.47 * outSide * THREE.MathUtils.clamp(edgeBite + skidRatio, 0.25, 1), r2)
          ? 1
          : -1;
      const onPrimarySki = budget.choose(
        4 + rawGrade,
        0.5 + 0.36 * (outSide < 0 ? -1 : 1) * THREE.MathUtils.clamp(edgeBite + 0.4 * skidRatio, 0.15, 1),
        r3
      );
      const railX = isSki ? (onPrimarySki ? rightSki : leftSki) : 0;
      const edgeSide = isBowWave ? throwSide : engagedEdgeSide;

      // Longitudinal station along the real contact edge:
      // - Clean carve: concentrated aft [0.00 .. +0.64 m] for a razor-sharp rooster-tail exit
      // - Hockey stop / skid: spans the entire broadside edge [-0.58 .. +0.60 m] for a wide wall!
      // - Bow-wave: nose / shovel [-0.74 .. -0.14 m]
      const zMin = isBowWave ? -0.74 : THREE.MathUtils.lerp(-0.04, -0.58, Math.max(skidRatio, pow * 0.55));
      const zMax = isBowWave ? -0.14 : isSki ? 0.66 : 0.60;
      const zBias = carveSharpness > 0.35 && !isBowWave ? Math.pow(r1, 0.68) : r1;
      const stationZ = THREE.MathUtils.lerp(zMin, zMax, zBias);

      const deck = board ? deckBoard : railX < 0 ? deckL : deckR;
      this.sampleContactEdgePoint(
        deck,
        stationZ,
        edgeSide,
        railX,
        board,
        riderPos,
        right,
        aft,
        slopeX,
        slopeZ,
        this.tmpPos
      );

      // Sub-frame continuous back-projection so 30, 60 & 120 Hz form identical continuous trails
      const alongV = riderVel.x * slopeX + riderVel.z * slopeZ;
      this.tmpPos.x -= riderVel.x * subAge;
      this.tmpPos.z -= riderVel.z * subAge;
      this.tmpPos.y += (kind === SPRAY_KIND_MIST ? 0.075 : 0.032) - alongV * subAge;

      // Tangential & normal launch velocity from edge mechanics
      const baseLatSpeed =
        (1.15 + 0.34 * speed * (0.38 + 0.68 * edgeBite) + 0.72 * Math.abs(vRight)) *
        (0.72 + 0.42 * loadG) *
        (1 - 0.14 * pow);
      // Clean carve has tight angular focus; skid & powder fan wider
      const spreadJitter = THREE.MathUtils.lerp(0.78 + 0.42 * r0, 0.45 + 1.05 * r0, Math.max(skidRatio, pow));
      const latSpeed =
        baseLatSpeed *
        spreadJitter *
        (kind === SPRAY_KIND_MIST ? 0.58 : kind === SPRAY_KIND_CLUMP ? 0.88 : 1.04);

      const carry =
        kind === SPRAY_KIND_MIST
          ? THREE.MathUtils.lerp(0.28, 0.16, skidRatio) + 0.14 * r2
          : kind === SPRAY_KIND_FILAMENT
            ? THREE.MathUtils.lerp(0.48, 0.24, skidRatio) + 0.16 * r2
            : THREE.MathUtils.lerp(0.36, 0.20, skidRatio) + 0.20 * r2;

      const upBase =
        (0.55 + 1.25 * edgeBite + 2.95 * skidShear + 1.65 * pow) *
        (0.68 + 0.36 * loadG) *
        THREE.MathUtils.smoothstep(speed, 1.5, 9.0);
      const upSpeed =
        0.24 +
        upBase *
          (0.45 + 0.85 * Math.pow(r3, 1.35)) *
          (kind === SPRAY_KIND_CLUMP
            ? 1.12
            : kind === SPRAY_KIND_MIST
              ? 0.82 + 0.38 * pow
              : kind === SPRAY_KIND_CHIP
                ? 1.05
                : 0.94);

      const aftKick = isBowWave ? -0.18 * speed : carveSharpness * (0.4 + 0.10 * speed) * (0.4 + 0.6 * r2);

      this.tmpVel.set(
        riderVel.x * carry + right.x * (throwSide * latSpeed) + aft.x * aftKick,
        upSpeed,
        riderVel.z * carry + right.z * (throwSide * latSpeed) + aft.z * aftKick
      );

      let radius: number;
      let life: number;
      if (kind === SPRAY_KIND_CLUMP) {
        radius = 0.036 + Math.pow(r0, 1.6) * (0.044 + 0.028 * pow + 0.018 * skidRatio);
        // Long lifetime covers parabolic flight (~0.45 s) + 2.0..2.8 s resting snow-mark phase on the slope!
        life = 2.3 + 1.1 * r1;
      } else if (kind === SPRAY_KIND_MIST) {
        radius = 0.20 + Math.pow(r0, 1.25) * (0.18 + 0.34 * pow + 0.24 * skidRatio);
        life = 1.05 + r1 * (0.75 + 1.15 * pow + 0.55 * skidRatio);
      } else if (kind === SPRAY_KIND_FILAMENT) {
        radius = 0.10 + r0 * (0.09 + 0.10 * skidRatio + 0.07 * pow);
        life = 0.26 + r1 * (0.20 + 0.14 * skidRatio);
      } else {
        // Crisp groomed ice-chip glint
        radius = 0.028 + Math.pow(r0, 1.5) * 0.042;
        life = 0.28 + r1 * 0.24;
      }

      this.spawnPlayerParticle(this.tmpPos, this.tmpVel, kind * 16 + radius, life, subAge, slopePack, snowTime);
    }
  }

  /** Flush partial GPU buffer update ranges once per frame (zero full-buffer re-uploads!). */
  public flush(snowTime: number): void {
    // 1. Flush ballistic sheet draw range
    const sheetActive = snowTime < this.lastSheetExpiry && this.sheetCount > 0;
    this.sheetMesh.visible = sheetActive;
    this.sheetGeo.setDrawRange(0, sheetActive ? this.sheetCount * this.sheetIndexStride : 0);
    this.diagnostics.activeSheetSegments = sheetActive ? this.sheetCount : 0;

    // 2. Flush newly spawned player & NPC particle ranges (zero heap allocation!)
    if (this.playerUploadStart !== this.playerCursor) {
      if (this.playerCursor < this.playerUploadStart) {
        pushPooledUpdateRange(
          this.particles,
          this.particleRangePool,
          this.playerUploadStart * 10,
          (PLAYER_SPRAY_CAP - this.playerUploadStart) * 10
        );
        if (this.playerCursor > 0) {
          pushPooledUpdateRange(this.particles, this.particleRangePool, 0, this.playerCursor * 10);
        }
      } else {
        pushPooledUpdateRange(
          this.particles,
          this.particleRangePool,
          this.playerUploadStart * 10,
          (this.playerCursor - this.playerUploadStart) * 10
        );
      }
      this.playerUploadStart = this.playerCursor;
    }

    if (this.npcUploadStart !== this.npcCursor) {
      const base = PLAYER_SPRAY_CAP;
      if (this.npcCursor < this.npcUploadStart) {
        pushPooledUpdateRange(
          this.particles,
          this.particleRangePool,
          (base + this.npcUploadStart) * 10,
          (this.npcCap - this.npcUploadStart) * 10
        );
        if (this.npcCursor > 0) {
          pushPooledUpdateRange(this.particles, this.particleRangePool, base * 10, this.npcCursor * 10);
        }
      } else {
        pushPooledUpdateRange(
          this.particles,
          this.particleRangePool,
          (base + this.npcUploadStart) * 10,
          (this.npcCursor - this.npcUploadStart) * 10
        );
      }
      this.npcUploadStart = this.npcCursor;
    }

    const particlesActive = snowTime < this.lastParticleExpiry;
    this.particleMesh.visible = particlesActive;
    this.particleGeo.instanceCount = particlesActive ? this.totalCap : 0;
  }
}
