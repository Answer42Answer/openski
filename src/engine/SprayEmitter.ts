import * as THREE from 'three';
import type { RideStyle } from '../types';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import type { DeckFlex } from './DeckFlex';
import { looseSnow } from './SnowImprint';
import { packSlopeXZ } from './SprayLighting';

/**
 * Discrete snow sprite families packed into `iSizeKind = kind * 16.0 + radiusM`:
 *   0 = Fine powdery snow grain cluster (2–7 cm diameter, atlas row 0)
 *   1 = Jagged fractured snow clump (5.5–12 cm diameter, atlas row 1, sparse — arcs & settles briefly)
 *   2 = Crisp sparkling fine grain / crystal (1.8–4.2 cm diameter, atlas row 0, bright backlit glint)
 *   3 = Cohesive soft-edged sheet-body puff (20–48 cm base, atlas row 2, overlaps into one breaking sheet)
 *   4 = Ultra-soft trailing cloud / pale mist (32–125 cm expanded, atlas row 3, lingers downwind)
 *   5 = Thick fluffy powder bow-wave & hanging turn wave (36–115 cm expanded, rows 2–3, hangs 0.6–1.2 s)
 */
export const SPRAY_KIND_GRAIN = 0;
export const SPRAY_KIND_CLUMP = 1;
export const SPRAY_KIND_CHIP = 2;
export const SPRAY_KIND_SHEET_PUFF = 3;
export const SPRAY_KIND_MIST = 4;
export const SPRAY_KIND_POWDER_WAVE = 5;

// Backwards-compatible alias for PressSnow
export const SPRAY_KIND_FILAMENT = SPRAY_KIND_GRAIN;

export const GRAVITY_GRAIN = 9.81;
export const GRAVITY_CLUMP = 9.81;
export const GRAVITY_SHEET_PUFF = 6.4;
export const GRAVITY_MIST = 0.85;
export const GRAVITY_POWDER_WAVE = 2.55;

export const DRAG_GRAIN = 2.05;
export const DRAG_CLUMP = 1.32;
export const DRAG_SHEET_PUFF = 2.05;
export const DRAG_MIST = 2.55;
export const DRAG_POWDER_WAVE = 2.55;

/** Exact analytic ballistic peak height above slope with linear drag `k` and gravity `g`. */
export function ballisticPeakHeight(vyRel: number, g: number, k: number): number {
  if (vyRel <= 0) return 0;
  return vyRel / k - (g / (k * k)) * Math.log(1 + (k * vyRel) / g);
}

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

export interface SprayDiagnostics {
  shearFlux: number;
  skidRatio: number;
  carveSharpness: number;
  hardCarveFactor: number;
  realSinkDepthM: number;
  powderDrive: number;
  peakHeightM: number;
  plumeWidthM: number;
  lastPlayerGrains: number;
  lastPlayerMist: number;
  lastLandingBurst: number;
  emittedGrains: number;
  emittedClumps: number;
  emittedMist: number;
  emittedPowderWaves: number;
  emittedChips: number;
  emittedStreamChips: number;
}

export interface SpraySpawnSink {
  spawnPlayerGrain(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeAndKind: number,
    life: number,
    subAge: number,
    slopePack: number,
    snowTime: number
  ): void;
  spawnPlayerMist(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    sizeAndKind: number,
    life: number,
    subAge: number,
    slopePack: number,
    snowTime: number
  ): void;
}

/**
 * Contact-edge snow spray emitter (`SprayEmitter`).
 *
 * Uses slope-relative ballistic launch (`vy = v_horiz · slope + vUp`) and measures real
 * sink depth against the visible `SnowCover` surface (`terrain.getHeight` vs smooth `RidingSurface`
 * height in `riderPos.y`) so deep powder waves emerge cleanly at the snow collar rather than
 * getting buried beneath displaced pillows:
 *   - Clean piste carve: ankle to knee (~0.16–0.50 m), overlapping sheet breaking into fine grains
 *   - Hard piste carve:  knee to waist (~0.48–1.05 m), dense cohesive wave + sparse clumps
 *   - Hockey stop:       waist to head (~0.98–1.75 m) and 2–4 m wide broadside wall
 *   - Deep powder straight (40+ km/h): symmetrical knee-high bow wave on both sides + soft trailing cloud
 *   - Hard powder turn:  dense white waist-to-chest wave hanging 0.6–1.2 s before thinning out
 *   - Landing:           irregular directional splash forward & to the sides along travel,
 *                        stronger under tail & nose, scaled by impact (small puff on soft landings)
 */
export class SprayEmitter {
  private rngState = 0x9e3779b9;
  private wake = 0;
  private mistCarry = 0;
  private prevAirborne = false;
  private prevLandingImpact = 0;

  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpAft = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpDeckNose = new THREE.Vector3();
  private readonly tmpDeckTail = new THREE.Vector3();
  private readonly tmpDeckPt = new THREE.Vector3();
  private readonly tmpDeckAxis = new THREE.Vector3();
  private readonly tmpDeckRight = new THREE.Vector3();

  // Pre-allocated landing jet lobe parameters (zero per-frame heap allocation)
  private readonly jetAng = new Float32Array(5);
  private readonly jetSpeed = new Float32Array(5);
  private readonly jetUp = new Float32Array(5);

  public readonly diagnostics: SprayDiagnostics = {
    shearFlux: 0,
    skidRatio: 0,
    carveSharpness: 0,
    hardCarveFactor: 0,
    realSinkDepthM: 0,
    powderDrive: 0,
    peakHeightM: 0,
    plumeWidthM: 0,
    lastPlayerGrains: 0,
    lastPlayerMist: 0,
    lastLandingBurst: 0,
    emittedGrains: 0,
    emittedClumps: 0,
    emittedMist: 0,
    emittedPowderWaves: 0,
    emittedChips: 0,
    emittedStreamChips: 0,
  };

  constructor(
    private readonly terrain: TerrainField,
    private readonly mobilePerf = false
  ) {}

  private sampleBaseHeight(x: number, z: number): number {
    return this.terrain.getBaseHeight
      ? this.terrain.getBaseHeight(x, z)
      : this.terrain.getHeight(x, z);
  }

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public reset(): void {
    this.rngState = 0x9e3779b9;
    this.wake = 0;
    this.mistCarry = 0;
    this.prevAirborne = false;
    this.prevLandingImpact = 0;
    const d = this.diagnostics;
    d.shearFlux = 0;
    d.skidRatio = 0;
    d.carveSharpness = 0;
    d.hardCarveFactor = 0;
    d.realSinkDepthM = 0;
    d.powderDrive = 0;
    d.peakHeightM = 0;
    d.plumeWidthM = 0;
    d.lastPlayerGrains = 0;
    d.lastPlayerMist = 0;
    d.lastLandingBurst = 0;
    d.emittedGrains = 0;
    d.emittedClumps = 0;
    d.emittedMist = 0;
    d.emittedPowderWaves = 0;
    d.emittedChips = 0;
    d.emittedStreamChips = 0;
  }

  /**
   * Compute contact-edge world spawn position using the pre-sampled local snow surface tangent plane
   * (zero per-particle terrain.getHeight calls -> eliminates 60–80 powderSupport calls/frame!).
   */
  private sampleContactEdgePoint(
    deck: DeckFlex | null,
    stationZ: number,
    edgeSide: number,
    railTrackX: number,
    board: boolean,
    riderPos: THREE.Vector3,
    emergeY: number,
    right: THREE.Vector3,
    aft: THREE.Vector3,
    slopeX: number,
    slopeZ: number,
    out: THREE.Vector3
  ): void {
    const deckPart = deck ? (deck as unknown as { part?: THREE.Mesh }).part : undefined;
    const halfW = board
      ? 0.132 + 0.022 * stationZ * stationZ
      : 0.056 + 0.016 * (stationZ + 0.05) * (stationZ + 0.05);

    if (deck && deckPart) {
      deck.world(-0.32, this.tmpDeckNose);
      deck.world(0.32, this.tmpDeckTail);
      this.tmpDeckAxis.subVectors(this.tmpDeckTail, this.tmpDeckNose);
      if (this.tmpDeckAxis.lengthSq() > 1e-6) {
        this.tmpDeckAxis.normalize();
        const flipped = this.tmpDeckAxis.dot(aft) < 0;
        const sampleZ = flipped ? -stationZ : stationZ;
        this.tmpDeckRight.crossVectors(this.tmpNormal, this.tmpDeckAxis);
        if (this.tmpDeckRight.lengthSq() > 1e-6) {
          this.tmpDeckRight.normalize();
          if (this.tmpDeckRight.dot(right) < 0) this.tmpDeckRight.negate();
          deck.world(sampleZ, this.tmpDeckPt);
          out.copy(this.tmpDeckPt).addScaledVector(this.tmpDeckRight, edgeSide * halfW);
          const localSurfaceY = emergeY + (out.x - riderPos.x) * slopeX + (out.z - riderPos.z) * slopeZ;
          out.y = Math.max(localSurfaceY, Math.min(localSurfaceY + 0.09, out.y));
          return;
        }
      }
    }

    const latOffset = railTrackX + edgeSide * halfW;
    const wx = riderPos.x + right.x * latOffset + aft.x * stationZ;
    const wz = riderPos.z + right.z * latOffset + aft.z * stationZ;
    const wy = emergeY + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ;
    out.set(wx, wy, wz);
  }

  /**
   * Emit an irregular, broken directional landing splash along the travel vector:
   *   - Throws snow forward and diagonally to the sides (never a circular doughnut ring)
   *   - Concentrated strongly under tail (44%) and nose (36%), lighter underfoot (20%)
   *   - Steeply scaled by impact energy so a soft landing produces a small puff only
   */
  private emitLandingSplash(
    sink: SpraySpawnSink,
    snowTime: number,
    riderPos: THREE.Vector3,
    emergeY: number,
    riderVel: THREE.Vector3,
    right: THREE.Vector3,
    aft: THREE.Vector3,
    slopeX: number,
    slopeZ: number,
    slopePack: number,
    isSki: boolean,
    leftSki: number,
    rightSki: number,
    pow: number,
    impact: number,
    edgeAngle: number
  ): number {
    const s = THREE.MathUtils.clamp((impact - 0.03) / 0.97, 0, 1);
    if (s <= 0.005) return 0;
    // Convex impact scaling: soft landing (impact ~0.14) -> energy ~0.045 (small puff only);
    // hard stomp (impact ~0.88) -> energy ~0.80 (full broken splash).
    const energy = s * (0.30 + 0.70 * s);
    const powBoost = 1 + 0.38 * Math.min(1.2, pow);
    const mobileScale = this.mobilePerf ? 0.42 : 1.0;

    const grainCount = Math.max(8, Math.round((14 + 195 * energy * powBoost) * mobileScale));
    const puffCount = Math.max(3, Math.round((4 + 34 * energy * powBoost) * mobileScale));

    // Horizontal travel direction (forward = direction of motion; fallback = board/ski forward)
    const hSpeed = Math.hypot(riderVel.x, riderVel.z);
    const fwdX = hSpeed > 1.2 ? riderVel.x / hSpeed : -aft.x;
    const fwdZ = hSpeed > 1.2 ? riderVel.z / hSpeed : -aft.z;
    const travRX = -fwdZ;
    const travRZ = fwdX;

    // 5 irregular directional jet pockets strictly forward & to the sides (breaks any circular symmetry!)
    // Base pockets: forward-left, forward-right, side-left, side-right, off-center nose jet
    const edgeBias = THREE.MathUtils.clamp(-edgeAngle * 0.32, -0.25, 0.25);
    this.jetAng[0] = -0.58 + (this.nextRand() - 0.5) * 0.34 + edgeBias; // forward-left
    this.jetAng[1] = 0.58 + (this.nextRand() - 0.5) * 0.34 + edgeBias;  // forward-right
    this.jetAng[2] = -1.24 + (this.nextRand() - 0.5) * 0.32;            // lateral-left
    this.jetAng[3] = 1.24 + (this.nextRand() - 0.5) * 0.32;             // lateral-right
    this.jetAng[4] = (this.nextRand() - 0.5) * 0.50 + edgeBias;         // irregular nose plow jet
    for (let j = 0; j < 5; j++) {
      this.jetSpeed[j] = 0.68 + 0.74 * this.nextRand();
      this.jetUp[j] = 0.72 + 0.62 * this.nextRand();
    }

    const halfFootX = isSki ? Math.max(0.16, Math.abs(rightSki - leftSki) * 0.5 + 0.06) : 0.15;
    const diag = this.diagnostics;

    // 1. Directional broken grains & sparse clumps (stronger under tail & nose)
    for (let i = 0; i < grainCount; i++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // 44% under tail, 36% under nose, 20% mid-edge
      let stationZ: number;
      let zoneGain: number;
      let lobeIdx: number;
      if (r0 < 0.44) {
        // Tail stomp: strong outward-and-forward side shear under tail
        stationZ = 0.34 + 0.46 * r1;
        zoneGain = 1.08;
        lobeIdx = r2 < 0.5 ? (r3 < 0.55 ? 2 : 0) : (r3 < 0.55 ? 3 : 1);
      } else if (r0 < 0.80) {
        // Nose slap: strong forward & forward-diagonal plow along travel
        stationZ = -0.80 + 0.48 * r1;
        zoneGain = 1.04;
        lobeIdx = r2 < 0.38 ? 0 : r2 < 0.76 ? 1 : 4;
      } else {
        // Mid-edge squeeze
        stationZ = -0.32 + 0.66 * r1;
        zoneGain = 0.74;
        lobeIdx = r2 < 0.5 ? 2 : 3;
      }

      const sideSign = this.jetAng[lobeIdx] >= 0 ? 1 : -1;
      const railX = isSki ? (sideSign > 0 ? rightSki : leftSki) : sideSign * halfFootX * (0.55 + 0.45 * r3);
      const wx = riderPos.x + right.x * (railX + (r2 - 0.5) * 0.08) + aft.x * stationZ;
      const wz = riderPos.z + right.z * (railX + (r2 - 0.5) * 0.08) + aft.z * stationZ;
      const wy = emergeY + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ + 0.018 + 0.024 * r3;
      this.tmpPos.set(wx, wy, wz);

      // Irregular scatter within each directional jet lobe (creates broken gaps between jets)
      const ang = this.jetAng[lobeIdx] + (r3 - 0.5) * 0.38;
      const dirX = fwdX * Math.cos(ang) + travRX * Math.sin(ang);
      const dirZ = fwdZ * Math.cos(ang) + travRZ * Math.sin(ang);

      const throwSpeed = (1.15 + 3.85 * energy * powBoost) * zoneGain * this.jetSpeed[lobeIdx] * (0.62 + 0.58 * r2);
      const carry = 0.42 + 0.28 * r1;

      // Many fine grains (85%+), very few clumps (~7% on hard stomp, 0% on soft landing)
      const isClump = energy > 0.20 && r3 < 0.075 * energy;
      const kind = isClump ? SPRAY_KIND_CLUMP : r3 < 0.58 ? SPRAY_KIND_GRAIN : SPRAY_KIND_CHIP;
      if (kind === SPRAY_KIND_CLUMP) diag.emittedClumps++;
      else if (kind === SPRAY_KIND_GRAIN) diag.emittedGrains++;
      else diag.emittedChips++;

      const vx = riderVel.x * carry + dirX * throwSpeed;
      const vz = riderVel.z * carry + dirZ * throwSpeed;
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp =
        (0.95 + 3.25 * energy * (1 + 0.32 * Math.min(1.2, pow))) *
        zoneGain *
        this.jetUp[lobeIdx] *
        (0.55 + 0.55 * r1);
      this.tmpVel.set(vx, vSlope + vUp, vz);

      // Wide size variation: many fine grains, sparse clumps
      const radius = isClump
        ? 0.026 + Math.pow(r0, 1.3) * 0.026
        : kind === SPRAY_KIND_CHIP
          ? 0.009 + Math.pow(r0, 1.5) * 0.011
          : 0.011 + Math.pow(r0, 1.8) * 0.022;
      const life = isClump
        ? 0.42 + (0.45 * energy + 0.22 * r2)
        : 0.20 + (0.26 * energy + 0.16 * r2);

      sink.spawnPlayerGrain(
        this.tmpPos,
        this.tmpVel,
        kind * 16 + Math.min(0.058, Math.max(0.009, radius)),
        life,
        0,
        slopePack,
        snowTime
      );
    }

    // 2. Soft broken puffs anchored under tail & nose, sweeping forward & sideways along travel
    const usePowWave = pow > 0.28;
    for (let m = 0; m < puffCount; m++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();

      const underTail = m % 5 < 2; // 40% tail, 40% nose, 20% mid
      const underNose = !underTail && m % 5 < 4;
      const stationZ = underTail
        ? 0.36 + 0.42 * r0
        : underNose
          ? -0.76 + 0.44 * r0
          : -0.25 + 0.50 * r0;
      const lobeIdx = underTail ? (r1 < 0.5 ? 2 : 3) : underNose ? (r1 < 0.4 ? 0 : r1 < 0.8 ? 1 : 4) : (r1 < 0.5 ? 2 : 3);
      const sideSign = this.jetAng[lobeIdx] >= 0 ? 1 : -1;

      const railX = isSki ? (sideSign > 0 ? rightSki : leftSki) : sideSign * halfFootX * 0.9;
      const wx = riderPos.x + right.x * railX + aft.x * stationZ;
      const wz = riderPos.z + right.z * railX + aft.z * stationZ;
      const wy = emergeY + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ + 0.045 + 0.04 * r2;
      this.tmpPos.set(wx, wy, wz);

      const ang = this.jetAng[lobeIdx] + (r2 - 0.5) * 0.32;
      const dirX = fwdX * Math.cos(ang) + travRX * Math.sin(ang);
      const dirZ = fwdZ * Math.cos(ang) + travRZ * Math.sin(ang);
      const throwSpeed = (0.95 + 2.75 * energy * powBoost) * this.jetSpeed[lobeIdx] * (0.68 + 0.42 * r1);
      const carry = 0.40 + 0.24 * r0;

      const vx = riderVel.x * carry + dirX * throwSpeed;
      const vz = riderVel.z * carry + dirZ * throwSpeed;
      const vSlope = vx * slopeX + vz * slopeZ;

      let kind: number;
      let vUp: number;
      let baseRadius: number;
      let life: number;

      if (usePowWave && m % 2 === 0) {
        kind = SPRAY_KIND_POWDER_WAVE;
        vUp = (1.15 + 3.15 * energy * Math.min(1.25, pow)) * (0.68 + 0.42 * r0);
        baseRadius = 0.16 + (0.08 + 0.10 * energy) * r1;
        life = 0.55 + (0.45 * energy + 0.35 * r2);
        diag.emittedPowderWaves++;
      } else if (m % 2 === 0) {
        kind = SPRAY_KIND_SHEET_PUFF;
        vUp = (0.95 + 2.40 * energy) * (0.66 + 0.44 * r0);
        baseRadius = 0.10 + (0.06 + 0.06 * energy) * r1;
        life = 0.24 + 0.22 * energy + 0.12 * r2;
        diag.emittedMist++;
      } else {
        kind = SPRAY_KIND_MIST;
        vUp = (0.65 + 1.55 * energy * powBoost) * (0.68 + 0.42 * r0);
        baseRadius = 0.13 + (0.08 + 0.09 * energy) * r1;
        life = 0.42 + (0.55 * energy + 0.35 * r2) * powBoost;
        diag.emittedMist++;
      }

      this.tmpVel.set(vx, vSlope + vUp, vz);
      sink.spawnPlayerMist(
        this.tmpPos,
        this.tmpVel,
        kind * 16 + Math.min(0.38, Math.max(0.09, baseRadius)),
        life,
        0,
        slopePack,
        snowTime
      );
    }

    const peakEst = ballisticPeakHeight(0.95 + 3.25 * energy * (1 + 0.32 * Math.min(1.2, pow)), GRAVITY_CLUMP, DRAG_CLUMP);
    diag.peakHeightM = Math.max(diag.peakHeightM, peakEst);
    diag.plumeWidthM = Math.max(diag.plumeWidthM, 2.0 * (halfFootX + (1.15 + 3.85 * energy) / DRAG_GRAIN));
    return grainCount + puffCount;
  }

  public updatePlayer(
    sink: SpraySpawnSink,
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
    diag.lastPlayerGrains = 0;
    diag.lastPlayerMist = 0;
    diag.lastLandingBurst = 0;

    if (!skiModeActive || pressingActive || airborne || grinding) {
      this.prevAirborne = airborne;
      this.prevLandingImpact = landingImpact;
      this.wake += (0 - this.wake) * (1 - Math.exp(-safeDt * 6.5));
      diag.shearFlux = 0;
      diag.realSinkDepthM = 0;
      diag.powderDrive = 0;
      diag.peakHeightM = 0;
      diag.plumeWidthM = 0;
      return;
    }

    const isSki = style === 'ski';
    const board = !isSki;
    const speed = Math.hypot(riderVel.x, riderVel.z);
    const powMask = THREE.MathUtils.clamp(powderDepth, 0, 1);

    const right = this.tmpRight.set(Math.cos(headingRad), 0, -Math.sin(headingRad));
    const aft = this.tmpAft.set(Math.sin(headingRad), 0, Math.cos(headingRad));

    const vRight = riderVel.x * right.x + riderVel.z * right.z;
    const vAft = riderVel.x * aft.x + riderVel.z * aft.z;
    const kinematicSlip = speed > 0.35 ? Math.atan2(-vRight, Math.max(0.05, -vAft)) : 0;
    const slipRad = Math.abs(dynamics.slip) > 1e-4 ? dynamics.slip : kinematicSlip;
    const sinSlip = Math.abs(Math.sin(slipRad));
    const skidShear = Math.min(1, Math.max(sinSlip, braking * 0.85));

    const loadG = THREE.MathUtils.clamp(
      dynamics.load > 0.05
        ? dynamics.load
        : Math.hypot(1, Math.tan(THREE.MathUtils.clamp(edgeAngle * 0.85, -1.1, 1.1))),
      0.2,
      2.4
    );

    const absEdge = Math.abs(edgeAngle);
    const edgeHigh = board ? 0.56 : 0.68;
    const edgeLow = board ? 0.08 : 0.10;
    const edgeNorm = THREE.MathUtils.smoothstep(absEdge, edgeLow, edgeHigh);
    const speedGate = THREE.MathUtils.smoothstep(speed, 2.0, 10.5);
    const edgeBite = edgeNorm * THREE.MathUtils.smoothstep(loadG, 0.35, 1.18);

    const justLanded =
      (this.prevAirborne && landingImpact > 0.03) ||
      (landingImpact > 0.10 && landingImpact > this.prevLandingImpact + 0.07);

    // Fast idle early-out on slow groomed straight glide (zero terrain height or slope lookups!)
    if (
      powMask <= 0.005 &&
      !justLanded &&
      edgeBite <= 0.04 &&
      skidShear <= 0.04 &&
      speed <= 10.0
    ) {
      this.prevAirborne = airborne;
      this.prevLandingImpact = landingImpact;
      this.wake += (0 - this.wake) * (1 - Math.exp(-safeDt * 6.5));
      diag.shearFlux = 0;
      diag.skidRatio = 0;
      diag.carveSharpness = 0;
      diag.hardCarveFactor = 0;
      diag.realSinkDepthM = 0;
      diag.powderDrive = 0;
      diag.peakHeightM = 0;
      diag.plumeWidthM = 0;
      return;
    }

    const outSide =
      Math.abs(vRight) > 1.1 && skidShear > 0.38
        ? Math.sign(vRight)
        : Math.abs(edgeAngle) > 0.03
          ? -Math.sign(edgeAngle)
          : vRight >= 0
            ? 1
            : -1;
    const engagedEdgeSide = -outSide;

    // Fast single-frame base-DEM slope sample (zero closures, zero per-particle height queries!)
    const eps = 0.85;
    const hL = this.sampleBaseHeight(riderPos.x - eps, riderPos.z);
    const hR = this.sampleBaseHeight(riderPos.x + eps, riderPos.z);
    const hU = this.sampleBaseHeight(riderPos.x, riderPos.z - eps);
    const hD = this.sampleBaseHeight(riderPos.x, riderPos.z + eps);
    const normal = this.tmpNormal.set(hL - hR, 2 * eps, hU - hD).normalize();
    const ny = Math.max(0.32, normal.y);
    const slopeX = -normal.x / ny;
    const slopeZ = -normal.z / ny;
    const slopePack = packSlopeXZ(slopeX, slopeZ);

    // Measure REAL snowpack depth & REAL sink depth against the visible snow surface ONLY when
    // off-piste/powder or landing (skip powderSupport queries completely on groomed straight runs!).
    const hasCover = Boolean(this.terrain.cover);
    let realPackM = powMask * 0.34;
    let realSinkM = powMask * 0.22;
    let emergeY = riderPos.y;
    let pow = powMask;

    if (powMask > 0.005 || justLanded) {
      const centerVisY = this.terrain.getHeight(riderPos.x, riderPos.z);
      if (hasCover) {
        const noseX = riderPos.x - aft.x * 0.68;
        const noseZ = riderPos.z - aft.z * 0.68;
        const baseHere = this.sampleBaseHeight(riderPos.x, riderPos.z);
        const visNose = this.terrain.getHeight(noseX, noseZ);
        const baseNose = this.sampleBaseHeight(noseX, noseZ);
        let visCollar = Math.max(centerVisY, visNose);
        if (powMask > 0.14) {
          // Sample visible snow lip just outside the loaded edge so outer powder pillows never bury the root
          const outX = riderPos.x + right.x * (outSide * 0.42);
          const outZ = riderPos.z + right.z * (outSide * 0.42);
          const visOut = this.terrain.getHeight(outX, outZ);
          if (visOut > visCollar) visCollar = visOut;
        }
        const packHere = Math.max(0, centerVisY - baseHere);
        const packNose = Math.max(0, visNose - baseNose);
        realPackM = Math.max(packHere, packNose);
        const rideNoseY = riderPos.y + (noseX - riderPos.x) * slopeX + (noseZ - riderPos.z) * slopeZ;
        const sinkHere = Math.max(0, centerVisY - riderPos.y);
        const sinkNose = Math.max(0, visNose - rideNoseY);
        realSinkM = Math.max(sinkHere, sinkNose);

        // Emerge cleanly at the visible snow collar (prevents depth-buffer burial under tall powder pillows!)
        emergeY = Math.max(riderPos.y, Math.min(visCollar, riderPos.y + 0.50));

        const packNorm = THREE.MathUtils.clamp(realPackM / 0.25, 0, 1.32);
        const sinkNorm = THREE.MathUtils.clamp(realSinkM / 0.22, 0, 1.35);
        // Strength strictly follows real sink depth & real loose pack (0 on groomed piste, minimal on bare rock)
        const looseBase = Math.max(packNorm, powMask * (realPackM > 0.02 ? 0.85 : 0.12));
        const sinkMod = 0.45 + 0.72 * sinkNorm + 0.22 * packNorm;
        pow = THREE.MathUtils.clamp(looseBase * sinkMod, 0, 1.35);
      } else if (Math.abs(centerVisY - riderPos.y) < 0.35) {
        emergeY = centerVisY;
      }
    }

    const pow01 = Math.min(1, pow);
    diag.realSinkDepthM = realSinkM;
    diag.powderDrive = pow;

    // Powder bow-wave speed ramp: strong by 50 km/h (13.9 m/s) and surges further at 60+ km/h!
    const powSpeedGate =
      THREE.MathUtils.smoothstep(speed, 2.6, 11.1) *
      (1 + 0.26 * THREE.MathUtils.smoothstep(speed, 11.1, 19.5));

    const skidRatio = THREE.MathUtils.clamp(skidShear / Math.max(0.08, edgeBite * 0.65 + skidShear), 0, 1);
    const hockeyFactor = THREE.MathUtils.smoothstep(skidShear, 0.42, 0.86) * THREE.MathUtils.smoothstep(speed, 2.0, 9.0);
    const hardCarveFactor = THREE.MathUtils.clamp(
      THREE.MathUtils.smoothstep(absEdge, board ? 0.46 : 0.54, board ? 0.74 : 0.82) *
        THREE.MathUtils.smoothstep(loadG, 1.12, 1.58) *
        (0.65 + 0.35 * THREE.MathUtils.smoothstep(speed, 11, 18)) +
        0.48 * THREE.MathUtils.smoothstep(skidShear, 0.12, 0.42),
      0,
      1
    );
    const carveSharpness = THREE.MathUtils.clamp(edgeBite * (1 - 0.78 * skidRatio) * (1 - 0.55 * pow01), 0, 1);
    const powTurnDrive = THREE.MathUtils.clamp(edgeNorm * 0.98 + skidShear * 1.15, 0, 1);
    const powTurnBlend = THREE.MathUtils.smoothstep(powTurnDrive, 0.08, 0.52);
    const shearFlux = (0.28 * edgeBite + 0.96 * skidShear + 0.48 * pow) * loadG * speed;

    // Fast loose piste grain stream above 10 m/s for sense of speed (disabled while grinding or in deep powder)
    const streamDrive =
      !grinding && speed > 10
        ? THREE.MathUtils.smoothstep(speed, 10, 26) * (1 - 0.75 * skidShear) * (1 - pow01)
        : 0;
    const streamChance = 0.39 * streamDrive;

    const loose = looseSnow(riderPos.x, riderPos.z);
    const bedYield = (0.78 + 0.34 * loose) * (1 + 0.35 * pow);

    const targetWake = THREE.MathUtils.clamp(
      0.16 * shearFlux + 0.62 * pow01 * powSpeedGate + 0.85 * landingImpact,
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

    diag.shearFlux = shearFlux;
    diag.skidRatio = skidRatio;
    diag.carveSharpness = carveSharpness;
    diag.hardCarveFactor = hardCarveFactor;

    // 1. Landing onset trigger -> irregular directional splash forward & sideways along travel
    if (justLanded) {
      diag.lastLandingBurst = this.emitLandingSplash(
        sink,
        snowTime,
        riderPos,
        emergeY,
        riderVel,
        right,
        aft,
        slopeX,
        slopeZ,
        slopePack,
        isSki,
        leftSki,
        rightSki,
        pow,
        landingImpact,
        edgeAngle
      );
    }
    this.prevAirborne = airborne;
    this.prevLandingImpact = landingImpact;

    // 2. Continuous emission rates:
    //    - Slow straight piste glide (speed <= 10, pow == 0, edge == 0, slip == 0): 0 grains, 0 puffs!
    //    - Fast straight piste glide (speed > 10, pow == 0): lean stream of fast skimming chips only (0 mist)!
    //    - Deep powder straight (50+ km/h): symmetrical shin-to-knee bow wave on both sides + soft wake!
    //    - Hard powder turn (50+ km/h): dense opaque curling waist-to-chest wave + crest grains + soft trail!
    const carveDrive = edgeBite * (0.68 + 0.32 * hardCarveFactor);
    const powContinuousDrive = pow * powSpeedGate * (0.76 + 0.48 * powTurnBlend);
    const activeDrive = Math.max(carveDrive, skidShear * 1.15, powContinuousDrive);
    const pureStreamOnly = activeDrive <= 0.05 && streamChance > 0.002;

    const baseGrainRate =
      speed > 1.6 && activeDrive > 0.05
        ? (540 + 960 * THREE.MathUtils.clamp(activeDrive * 0.90 + 0.30 * hockeyFactor + 0.32 * pow, 0, 1.20)) *
          Math.max(speedGate, pow01 * powSpeedGate) *
          bedYield *
          (board ? 1.10 : 1.0)
        : 0;
    const streamFloorRate = pureStreamOnly ? 185 * streamChance * (board ? 1.06 : 1.0) : 0;
    const grainRate = Math.max(baseGrainRate, streamFloorRate);
    const grainCount = budget.take(safeDt, grainRate, this.mobilePerf);
    diag.lastPlayerGrains = grainCount;

    // Cohesive sheet puffs on piste + opaque curling bow-wave/turn-wave & soft trail in powder
    const pistePuffRate =
      carveDrive > 0.05 || skidShear > 0.06
        ? (135 + 140 * hardCarveFactor + 225 * hockeyFactor) * speedGate
        : 0;
    const powderPuffRate =
      pow > 0.14 && speed > 2.4
        ? (205 + 145 * powTurnBlend) * Math.min(1.24, pow) * powSpeedGate
        : 0;
    const mistRate =
      Math.max(pistePuffRate, powderPuffRate) *
      (0.84 + 0.22 * loose) *
      (this.mobilePerf ? 0.36 : 1.0);
    const mistWant = this.mistCarry + safeDt * mistRate;
    const mistCount = Math.floor(mistWant);
    this.mistCarry = mistWant - mistCount;
    diag.lastPlayerMist = mistCount;

    // Slope-relative vertical launch speeds calibrated to real physical landmarks:
    //   Clean piste carve:  vUp ~ 2.0..3.1  -> peak 0.16..0.46 m (ankle to knee)
    //   Hard piste carve:   vUp ~ 3.4..5.4  -> peak 0.46..1.00 m (knee to waist)
    //   Hockey stop:        vUp ~ 5.2..7.5  -> peak 0.98..1.72 m (waist to head)
    //   Powder straight:    grains vUp ~ 3.6..4.8 -> peak 0.40..0.66 m (shin-to-knee bow wave)
    //   Powder hard turn:   grains vUp ~ 6.4..8.6 -> peak 1.18..1.78 m (breaking fine powder at waist-chest crest)
    const carveUpMax = THREE.MathUtils.lerp(3.10, 5.40, hardCarveFactor);
    const powGrainUpMax =
      THREE.MathUtils.lerp(4.10, 8.40, powTurnBlend) *
      Math.min(1.25, pow) *
      powSpeedGate;
    const regimeUpMax = Math.max(
      carveUpMax * (0.48 + 0.52 * edgeNorm) * speedGate,
      7.40 * hockeyFactor * speedGate,
      powGrainUpMax
    ) * THREE.MathUtils.clamp(0.84 + 0.16 * loadG, 0.80, 1.14);

    // Powder wave puff vertical launch (g = 2.55, drag = 2.55):
    //   Straight (50–60 km/h): vUp ~ 2.1..3.0 -> peak 0.38..0.62 m (shin-to-knee bow wave!)
    //   Hard turn (50+ km/h):  vUp ~ 3.6..5.1 -> peak 0.95..1.52 m (waist-to-chest curling wave!)
    const powWaveUpMax =
      THREE.MathUtils.lerp(2.45, 4.75, powTurnBlend) *
      Math.min(1.22, pow) *
      powSpeedGate *
      THREE.MathUtils.clamp(0.86 + 0.14 * loadG, 0.82, 1.12);

    const baseOutSpeed =
      (2.25 + 1.35 * hardCarveFactor + 1.85 * hockeyFactor + 0.09 * speed * (0.5 + 0.5 * edgeNorm)) *
      speedGate;
    const powOutSpeed =
      (1.75 + 2.35 * powTurnBlend + 0.088 * speed) * Math.min(1.22, pow) * powSpeedGate;

    const estGrainPeak = pureStreamOnly
      ? ballisticPeakHeight(1.46, GRAVITY_GRAIN, DRAG_GRAIN)
      : ballisticPeakHeight(regimeUpMax * 0.94, GRAVITY_CLUMP, DRAG_CLUMP);
    const estWavePeak = pow > 0.2 ? ballisticPeakHeight(powWaveUpMax * 0.94, GRAVITY_POWDER_WAVE, DRAG_POWDER_WAVE) : 0;
    const estPeakH = Math.max(estGrainPeak, estWavePeak);
    const edgeSpan = hockeyFactor > 0.35 ? 1.44 : 0.85;
    const fanSpread = hockeyFactor * (2 * (0.72 * 1.15 + 0.28) / DRAG_GRAIN);
    const outReach = (Math.max(baseOutSpeed, powOutSpeed) * 0.95) / DRAG_GRAIN;
    const estWidthM = Math.max(edgeSpan + fanSpread, outReach);
    if (grainCount > 0 || mistCount > 0) {
      diag.peakHeightM = Math.max(diag.peakHeightM, estPeakH);
      diag.plumeWidthM = Math.max(diag.plumeWidthM, estWidthM);
    }

    const deckBoard = board && dynamics.press ? dynamics.press.board : null;
    const deckL = isSki && dynamics.press ? dynamics.press.left : null;
    const deckR = isSki && dynamics.press ? dynamics.press.right : null;

    // Few clumps (4.5–8.5%), many fine sparkling grains & micro-clusters!
    const clumpShare = THREE.MathUtils.clamp(
      0.045 + 0.022 * hardCarveFactor + 0.028 * hockeyFactor + 0.015 * pow01,
      0.04,
      0.09
    );

    // Straight powder -> 100% symmetrical left/right bow wave; hard powder turn -> 0% bow wave
    // (100% of the curling wave focuses cleanly off the loaded outside edge!).
    const powBowFrac = pow01 * (1 - powTurnBlend);
    const alongV = riderVel.x * slopeX + riderVel.z * slopeZ;

    // -------------------------------------------------------------------------
    // Emit discrete fine grains, sparkling chips (including fast speed-stream chips),
    // and sparse jagged clumps
    // -------------------------------------------------------------------------
    for (let k = 0; k < grainCount; k++) {
      const subAge = (safeDt * (k + 0.5)) / grainCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // Fast loose piste grain stream (> 10 m/s): either pure straight-glide stream or up to 0.39 of chips
      let isStreamChip = pureStreamOnly;
      let kind: number;
      let rawGrade = 2;

      if (pureStreamOnly) {
        kind = SPRAY_KIND_CHIP;
      } else {
        rawGrade = budget.grain(meanWake, clumpShare);
        if (rawGrade === 0) {
          kind = SPRAY_KIND_CLUMP;
        } else if (rawGrade === 3 || (rawGrade === 2 && r1 < 0.42)) {
          kind = SPRAY_KIND_CHIP;
          if (streamChance > 0 && this.nextRand() < streamChance) {
            isStreamChip = true;
          }
        } else {
          kind = SPRAY_KIND_GRAIN;
        }
      }

      if (isStreamChip) {
        diag.emittedChips++;
        diag.emittedStreamChips++;
        const throwSide = pureStreamOnly
          ? (k % 2 === 0 ? 1 : -1)
          : r2 < 0.78
            ? outSide
            : -outSide;
        const railX = isSki ? (throwSide < 0 ? leftSki : rightSki) : 0;
        const r4 = this.nextRand();
        const r5 = this.nextRand();
        const stationZ = THREE.MathUtils.lerp(-0.55, 0.58, r4);
        const deck = board ? deckBoard : railX < 0 ? deckL : deckR;

        this.sampleContactEdgePoint(
          deck,
          stationZ,
          throwSide,
          railX,
          board,
          riderPos,
          emergeY,
          right,
          aft,
          slopeX,
          slopeZ,
          this.tmpPos
        );
        this.tmpPos.x -= riderVel.x * subAge;
        this.tmpPos.z -= riderVel.z * subAge;
        this.tmpPos.y += 0.015 + 0.018 * r3 - alongV * subAge;

        // Exact speed-stream spec: outward 1.8–5.2 m/s, up 0.55–1.46 m/s, forward carry 4–12.5%,
        // radius 14–37 mm, life 0.31–0.43 s.
        const outSpd = 1.8 + 3.4 * r0;
        const upSpd = 0.55 + 0.91 * r1;
        const carry = 0.04 + 0.085 * r2;
        const vx = riderVel.x * carry + right.x * (throwSide * outSpd);
        const vz = riderVel.z * carry + right.z * (throwSide * outSpd);
        const vSlope = vx * slopeX + vz * slopeZ;
        this.tmpVel.set(vx, vSlope + upSpd, vz);

        const radius = 0.014 + 0.023 * r3;
        const life = 0.31 + 0.12 * r5;

        sink.spawnPlayerGrain(
          this.tmpPos,
          this.tmpVel,
          SPRAY_KIND_CHIP * 16 + radius,
          life,
          subAge,
          slopePack,
          snowTime
        );
        continue;
      }

      const isBowWave = pow > 0.16 && r0 < powBowFrac;

      if (kind === SPRAY_KIND_GRAIN) diag.emittedGrains++;
      else if (kind === SPRAY_KIND_CLUMP) diag.emittedClumps++;
      else diag.emittedChips++;

      // Straight powder bow wave pushes symmetrically to BOTH left (-1) and right (+1) sides;
      // hard powder turns focus coherently off the loaded outside edge!
      const throwSide = isBowWave ? (k % 2 === 0 ? 1 : -1) : outSide;
      const onPrimarySki = budget.choose(
        4 + rawGrade,
        0.5 + 0.35 * (throwSide < 0 ? -1 : 1) * THREE.MathUtils.clamp(edgeNorm + 0.35 * skidRatio, 0.2, 1),
        r2
      );
      const railX = isSki ? (onPrimarySki ? rightSki : leftSki) : 0;
      const edgeSide = isBowWave ? throwSide : pow > 0.24 ? throwSide * 0.5 : engagedEdgeSide;

      const zMin = isBowWave
        ? -0.86
        : THREE.MathUtils.lerp(-0.20, -0.76, Math.max(hockeyFactor, hardCarveFactor * 0.50, pow01 * 0.72));
      const zMax = isBowWave ? 0.28 : 0.74;
      const zBias = carveSharpness > 0.45 && !isBowWave ? Math.pow(r1, 0.76) : r1;
      const stationZ = THREE.MathUtils.lerp(zMin, zMax, zBias);

      const deck = board ? deckBoard : railX < 0 ? deckL : deckR;
      this.sampleContactEdgePoint(
        deck,
        stationZ,
        edgeSide,
        railX,
        board,
        riderPos,
        emergeY,
        right,
        aft,
        slopeX,
        slopeZ,
        this.tmpPos
      );

      this.tmpPos.x -= riderVel.x * subAge;
      this.tmpPos.z -= riderVel.z * subAge;
      this.tmpPos.y += (isBowWave ? 0.045 : pow > 0.22 ? 0.040 : 0.018) + 0.028 * r3 - alongV * subAge;

      const crestPhase = (snowTime - subAge) * 10.5 + stationZ * 5.2;
      const crestWave = 0.78 + 0.28 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.61 + 0.9);
      // Cohesive inner grains (55%) + faster outer spray breaking off the curling crest (45% in powder)
      const isOuterSpray = r0 > (pow > 0.22 ? 0.55 : 0.65);
      const outScale = isOuterSpray ? 1.06 + 0.38 * r2 : 0.70 + 0.28 * r0;
      const upScale = isOuterSpray ? 0.86 + 0.26 * r3 : 0.64 + 0.36 * Math.pow(r3, 0.72);

      const fanAlong =
        isBowWave
          ? -0.06 * speed + (r0 - 0.35) * 0.85
          : hockeyFactor * (stationZ * 1.15 + (r0 - 0.5) * 0.55) +
            carveSharpness * (0.24 + 0.04 * speed) * (0.4 + 0.6 * r0) +
            pow01 * powTurnBlend * (stationZ * 0.45);

      const useOut = isBowWave ? powOutSpeed : Math.max(baseOutSpeed, powOutSpeed * 0.98);
      const latSpeed = useOut * outScale * crestWave * (kind === SPRAY_KIND_CLUMP ? 0.90 : 1.08);

      const carry = isBowWave
        ? 0.52 + 0.14 * r2
        : pow > 0.22
          ? THREE.MathUtils.lerp(0.42, 0.28, powTurnBlend) + 0.08 * r2
          : THREE.MathUtils.lerp(0.34, 0.14, hockeyFactor) + 0.06 * r2;

      const vx = riderVel.x * carry + right.x * (throwSide * latSpeed) + aft.x * fanAlong;
      const vz = riderVel.z * carry + right.z * (throwSide * latSpeed) + aft.z * fanAlong;
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp =
        0.25 +
        regimeUpMax *
          upScale *
          crestWave *
          (kind === SPRAY_KIND_CLUMP ? 1.02 : kind === SPRAY_KIND_CHIP ? 1.05 : 0.98);

      this.tmpVel.set(vx, vSlope + vUp, vz);

      // Wide power-law size variation: mostly fine 1.8–4.8 cm spray grains, sparse 5.5–11.5 cm clumps!
      let radius: number;
      let life: number;
      if (kind === SPRAY_KIND_CLUMP) {
        radius = 0.028 + Math.pow(r0, 1.45) * (0.024 + 0.004 * hockeyFactor + 0.004 * pow01);
        life = 0.50 + 0.40 * r1 + 0.20 * hockeyFactor + 0.24 * pow01;
      } else if (kind === SPRAY_KIND_CHIP) {
        radius = 0.010 + Math.pow(r0, 1.45) * (0.012 + 0.004 * pow01);
        life = 0.24 + 0.20 * r1 + 0.14 * pow01;
      } else {
        radius = 0.012 + Math.pow(r0, 1.85) * (0.024 + 0.004 * hockeyFactor + 0.006 * pow01);
        life = 0.28 + 0.24 * r1 + 0.14 * hockeyFactor + 0.26 * pow01;
      }

      sink.spawnPlayerGrain(
        this.tmpPos,
        this.tmpVel,
        kind * 16 + Math.min(0.060, Math.max(0.009, radius)),
        life,
        subAge,
        slopePack,
        snowTime
      );
    }

    // -------------------------------------------------------------------------
    // Emit cohesive overlapping sheet puffs (piste) OR dense sculpted curling powder waves,
    // symmetrical shin-to-knee bow waves, and soft trailing clouds (deep powder)
    // -------------------------------------------------------------------------
    const isPowderRegime = pow > 0.22;
    for (let m = 0; m < mistCount; m++) {
      const subAge = (safeDt * (m + 0.5)) / mistCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // Stratified stationZ along the contact edge ensures tight opaque overlap with zero holes at the root!
      const strat = (m + 0.25 + 0.50 * r1) / Math.max(1, mistCount);

      if (isPowderRegime) {
        // Deep powder: 74–78% dense opaque curling wave (shin-to-knee symmetrical bow wave straight;
        //              focused loaded-edge waist-to-chest curling wave on turns),
        //              22–26% soft billowing powder trail lingering behind the wave!
        const isTrailingCloud = r2 > THREE.MathUtils.lerp(0.74, 0.78, powTurnBlend);
        const isBowPuff = !isTrailingCloud && r0 < powBowFrac;

        let throwSide: number;
        if (isBowPuff) {
          throwSide = m % 2 === 0 ? 1 : -1;
        } else if (isTrailingCloud) {
          // Straight -> soft trail behind both sides; turning -> follows the loaded outside wave!
          throwSide = powTurnBlend < 0.35 ? (m % 2 === 0 ? 1 : -1) : outSide;
        } else {
          throwSide = outSide;
        }

        // Twin skis carving powder: outside ski takes ~74% of the wave, inside ski knits seamlessly beside it
        const useOutsideSki = isBowPuff || r3 < 0.74;
        const railX = isSki
          ? useOutsideSki
            ? (throwSide < 0 ? leftSki : rightSki)
            : (throwSide < 0 ? rightSki : leftSki)
          : 0;
        const stationZ = isTrailingCloud
          ? THREE.MathUtils.lerp(-0.15, 0.88, strat)
          : isBowPuff
            ? THREE.MathUtils.lerp(-0.86, 0.26, strat)
            : THREE.MathUtils.lerp(-0.74, 0.76, strat);

        const deck = board ? deckBoard : railX < 0 ? deckL : deckR;
        this.sampleContactEdgePoint(
          deck,
          stationZ,
          isTrailingCloud ? throwSide * 0.55 : isBowPuff ? throwSide : throwSide * 0.45,
          railX,
          board,
          riderPos,
          emergeY,
          right,
          aft,
          slopeX,
          slopeZ,
          this.tmpPos
        );

        this.tmpPos.x -= riderVel.x * subAge;
        this.tmpPos.z -= riderVel.z * subAge;
        this.tmpPos.y += (isTrailingCloud ? 0.14 : isBowPuff ? 0.055 : 0.075) + 0.055 * r3 - alongV * subAge;

        const crestPhase = (snowTime - subAge) * 9.0 + stationZ * 4.6;
        const crestWave = 0.86 + 0.18 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.58 + 0.7);

        let kind: number;
        let latSpeed: number;
        let fanAlong: number;
        let carry: number;
        let vUp: number;
        let baseRadius: number;
        let life: number;

        if (isTrailingCloud) {
          // Soft billowing wake trail lingering 1.0–1.8 s behind the curling wave
          kind = SPRAY_KIND_MIST;
          latSpeed = (0.75 + 1.85 * powSpeedGate * (0.5 + 0.5 * powTurnBlend)) * (0.50 + 0.65 * r0) * Math.min(1.24, pow);
          fanAlong = 0.40 + 0.90 * r1;
          carry = 0.15 + 0.12 * r2;
          const cloudUp = THREE.MathUtils.lerp(1.45, 3.85, powTurnBlend) * Math.min(1.24, pow) * powSpeedGate;
          vUp = 0.35 + cloudUp * (0.55 + 0.48 * r3);
          baseRadius = 0.19 + r0 * (0.11 + 0.05 * powTurnBlend);
          life = 1.02 + r1 * (0.52 + 0.48 * powTurnBlend) * Math.min(1.22, 0.78 + 0.32 * pow);
          diag.emittedMist++;
        } else {
          // Coherent opaque curling wave: tight shin-to-knee bow wave straight, waist-to-chest curling wave on turns!
          kind = SPRAY_KIND_POWDER_WAVE;
          // Tight velocity coherence along the loaded edge creates ONE sculpted curling wall instead of random fog!
          latSpeed = powOutSpeed * (isBowPuff ? 0.78 + 0.28 * r0 : 0.82 + 0.28 * r0) * crestWave;
          fanAlong = isBowPuff
            ? -0.04 * speed + (r3 - 0.4) * 0.45
            : hockeyFactor * stationZ * 0.85 + stationZ * 0.35;
          carry = isBowPuff
            ? 0.52 + 0.14 * r2
            : THREE.MathUtils.lerp(0.46, 0.34, powTurnBlend) + 0.06 * r2;
          // Front-mid edge lifts slightly steeper than tail -> natural curling crest profile!
          const noseArc = isBowPuff ? 0.92 + 0.16 * (1 - strat) : 0.88 + 0.22 * (1 - strat * 0.7);
          vUp = 0.32 + powWaveUpMax * (0.72 + 0.30 * r3) * noseArc * crestWave;
          // Compact opaque root (0.13–0.21 m bow wave, 0.16–0.27 m curling turn wave) expanding cleanly at crest
          baseRadius = isBowPuff
            ? 0.13 + r0 * 0.08 * Math.min(1.15, 0.88 + 0.22 * pow)
            : 0.16 + r0 * (0.09 + 0.04 * powTurnBlend) * Math.min(1.16, 0.88 + 0.22 * pow);
          // Straight bow wave hangs ~0.60..0.92 s; hard turn wave hangs thick 0.82..1.32 s then thins cleanly!
          life = isBowPuff
            ? 0.60 + r1 * 0.32
            : THREE.MathUtils.lerp(0.76, 0.92, powTurnBlend) + r1 * THREE.MathUtils.lerp(0.28, 0.42, powTurnBlend);
          diag.emittedPowderWaves++;
        }

        const vx = riderVel.x * carry + right.x * (throwSide * latSpeed) + aft.x * fanAlong;
        const vz = riderVel.z * carry + right.z * (throwSide * latSpeed) + aft.z * fanAlong;
        const vSlope = vx * slopeX + vz * slopeZ;
        this.tmpVel.set(vx, vSlope + vUp, vz);

        sink.spawnPlayerMist(
          this.tmpPos,
          this.tmpVel,
          kind * 16 + Math.min(0.38, Math.max(0.09, baseRadius)),
          life,
          subAge,
          slopePack,
          snowTime
        );
      } else {
        // Groomed piste: 72% cohesive overlapping sheet-body puffs right at the edge + 28% pale lingering mist!
        const isSheetPuff = r2 < 0.72;
        const railX = isSki ? (outSide < 0 ? leftSki : rightSki) : 0;
        const zMin = THREE.MathUtils.lerp(-0.20, -0.72, Math.max(hockeyFactor, hardCarveFactor * 0.50));
        const stationZ = THREE.MathUtils.lerp(zMin, 0.70, strat);
        const deck = board ? deckBoard : railX < 0 ? deckL : deckR;

        this.sampleContactEdgePoint(
          deck,
          stationZ,
          engagedEdgeSide,
          railX,
          board,
          riderPos,
          emergeY,
          right,
          aft,
          slopeX,
          slopeZ,
          this.tmpPos
        );

        this.tmpPos.x -= riderVel.x * subAge;
        this.tmpPos.z -= riderVel.z * subAge;
        this.tmpPos.y += (isSheetPuff ? 0.048 : 0.10) + 0.04 * r2 - alongV * subAge;

        const crestPhase = (snowTime - subAge) * 10.5 + stationZ * 5.2;
        const crestWave = 0.80 + 0.24 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.61 + 0.9);

        // Tighter lateral speed coherence on sheet puffs so they overlap cleanly near the board edge into ONE sheet!
        const latSpeed = baseOutSpeed * (isSheetPuff ? 0.72 + 0.24 * r0 : 0.44 + 0.40 * r0) * crestWave;
        const fanAlong = hockeyFactor * (stationZ * 1.10 + (r3 - 0.5) * 0.45);
        const carry =
          (isSheetPuff
            ? THREE.MathUtils.lerp(0.32, 0.12, hockeyFactor)
            : THREE.MathUtils.lerp(0.20, 0.10, hockeyFactor)) +
          0.04 * r3;

        const vx = riderVel.x * carry + right.x * (outSide * latSpeed) + aft.x * fanAlong;
        const vz = riderVel.z * carry + right.z * (outSide * latSpeed) + aft.z * fanAlong;
        const vSlope = vx * slopeX + vz * slopeZ;

        let vUp: number;
        let baseRadius: number;
        let life: number;
        let kind: number;

        if (isSheetPuff) {
          vUp = 0.26 + regimeUpMax * 0.88 * (0.62 + 0.36 * r3) * crestWave;
          // Wide natural size variation with soft feathery edges (0.11..0.24 m base)
          baseRadius = 0.11 + Math.pow(r0, 1.15) * (0.065 + 0.048 * hockeyFactor + 0.025 * hardCarveFactor);
          life = 0.26 + r1 * (0.16 + 0.16 * hockeyFactor);
          kind = SPRAY_KIND_SHEET_PUFF;
        } else {
          const mistUpMax = Math.max(
            THREE.MathUtils.lerp(1.55, 3.00, hardCarveFactor) * (0.48 + 0.52 * edgeNorm),
            4.85 * hockeyFactor
          ) * speedGate;
          vUp = 0.28 + mistUpMax * (0.50 + 0.50 * r3) * crestWave;
          baseRadius = 0.14 + Math.pow(r0, 1.1) * (0.08 + 0.06 * hockeyFactor);
          life = 0.62 + r1 * (0.38 + 0.45 * hockeyFactor);
          kind = SPRAY_KIND_MIST;
        }

        this.tmpVel.set(vx, vSlope + vUp, vz);
        sink.spawnPlayerMist(
          this.tmpPos,
          this.tmpVel,
          kind * 16 + Math.min(0.38, Math.max(0.09, baseRadius)),
          life,
          subAge,
          slopePack,
          snowTime
        );
        diag.emittedMist++;
      }
    }
  }
}
