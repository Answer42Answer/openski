import * as THREE from 'three';
import type { RideStyle } from '../types';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import type { DeckFlex } from './DeckFlex';
import { looseSnow } from './SnowImprint';
import { packSlopeXZ } from './SprayLighting';

/**
 * Discrete snow sprite families packed into `iSizeKind = kind * 16.0 + radiusM`:
 *   0 = Powdery multi-grain cluster (2–7 cm diameter, atlas row 0)
 *   1 = Jagged fractured snow clump (5–12 cm diameter, atlas row 1, arcs & settles briefly)
 *   2 = Sparkling fine snow grain (2–5 cm diameter, atlas row 0, crisp backlit glint)
 *   3 = Dense ragged sheet-body puff (20–38 cm diameter, atlas row 2, opaque white near edge)
 *   4 = Pale trailing mist / torn rim wisp (26–60 cm diameter, atlas rows 2–3, drifts downwind)
 */
export const SPRAY_KIND_GRAIN = 0;
export const SPRAY_KIND_CLUMP = 1;
export const SPRAY_KIND_CHIP = 2;
export const SPRAY_KIND_SHEET_PUFF = 3;
export const SPRAY_KIND_MIST = 4;

// Backwards-compatible alias for PressSnow
export const SPRAY_KIND_FILAMENT = SPRAY_KIND_GRAIN;

export const GRAVITY_GRAIN = 9.81;
export const GRAVITY_CLUMP = 9.81;
export const GRAVITY_SHEET_PUFF = 7.2;
export const GRAVITY_MIST = 1.25;
export const DRAG_GRAIN = 2.05;
export const DRAG_CLUMP = 1.32;
export const DRAG_SHEET_PUFF = 2.15;
export const DRAG_MIST = 2.95;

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
  peakHeightM: number;
  plumeWidthM: number;
  lastPlayerGrains: number;
  lastPlayerMist: number;
  lastLandingBurst: number;
  emittedGrains: number;
  emittedClumps: number;
  emittedMist: number;
  emittedChips: number;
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
 * Uses slope-relative ballistic launch (`vy = v_horiz · slope + vUp`) so heights match
 * real physical body landmarks regardless of slope steepness:
 *   - Clean carve: ankle to knee (~0.15–0.50 m), crisp on BOTH skis and snowboard
 *   - Hard carve:  knee to waist (~0.45–1.05 m), cohesive curved wave breaking into clumps
 *   - Hockey stop: waist to head (~0.95–1.75 m) and 2–4 m wide, dense opaque wall with torn crest
 *   - Powder turn: tall billowing cloud (1.15–2.1 m) briefly covering the rider + lingering pale mist
 *   - Landing:     low 360° radial ring burst (~0.20–0.62 m) around skis/board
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

  public readonly diagnostics: SprayDiagnostics = {
    shearFlux: 0,
    skidRatio: 0,
    carveSharpness: 0,
    hardCarveFactor: 0,
    peakHeightM: 0,
    plumeWidthM: 0,
    lastPlayerGrains: 0,
    lastPlayerMist: 0,
    lastLandingBurst: 0,
    emittedGrains: 0,
    emittedClumps: 0,
    emittedMist: 0,
    emittedChips: 0,
  };

  constructor(
    private readonly terrain: TerrainField,
    private readonly mobilePerf = false
  ) {}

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
    d.peakHeightM = 0;
    d.plumeWidthM = 0;
    d.lastPlayerGrains = 0;
    d.lastPlayerMist = 0;
    d.lastLandingBurst = 0;
    d.emittedGrains = 0;
    d.emittedClumps = 0;
    d.emittedMist = 0;
    d.emittedChips = 0;
  }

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
          const bed = this.terrain.getHeight(out.x, out.z);
          out.y = Math.max(bed, Math.min(bed + 0.08, out.y));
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

  /** Emit a low 360° radial ring burst around the skis or snowboard on touchdown. */
  private emitLandingRingBurst(
    sink: SpraySpawnSink,
    snowTime: number,
    riderPos: THREE.Vector3,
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
    impact: number
  ): number {
    const strength = THREE.MathUtils.clamp(impact, 0.16, 1.0);
    const mobileScale = this.mobilePerf ? 0.42 : 1.0;
    const grainCount = Math.max(28, Math.round((105 + 145 * strength * (1 + 0.28 * pow)) * mobileScale));
    const puffCount = Math.max(10, Math.round((24 + 28 * strength * (1 + 0.35 * pow)) * mobileScale));

    const rxFoot = isSki ? Math.max(0.24, Math.abs(rightSki - leftSki) * 0.5 + 0.12) : 0.22;
    const rzFoot = 0.70;
    const baseY = this.terrain.getHeight(riderPos.x, riderPos.z);
    const diag = this.diagnostics;

    for (let i = 0; i < grainCount; i++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      const theta = ((i + 0.5 + (r0 - 0.5) * 0.6) / grainCount) * Math.PI * 2;
      const cT = Math.cos(theta);
      const sT = Math.sin(theta);
      const wave = 0.80 + 0.36 * Math.sin(theta * 6.0 + 0.5) * Math.cos(theta * 3.0 - 0.4);

      const shell = 0.70 + 0.36 * r1;
      const localX = cT * rxFoot * shell;
      const localZ = sT * rzFoot * shell;
      const wx = riderPos.x + right.x * localX + aft.x * localZ;
      const wz = riderPos.z + right.z * localX + aft.z * localZ;
      const wy = baseY + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ + 0.022 + 0.024 * r2;
      this.tmpPos.set(wx, wy, wz);

      const dirBias = 0.78 + 0.30 * Math.abs(cT);
      const radialSpeed = (2.0 + 3.0 * strength) * dirBias * wave * (0.72 + 0.48 * r2);
      const dirX = right.x * cT + aft.x * sT;
      const dirZ = right.z * cT + aft.z * sT;
      const carry = 0.24 + 0.12 * r3;

      const isClump = r3 < 0.24;
      const kind = isClump ? SPRAY_KIND_CLUMP : r3 < 0.78 ? SPRAY_KIND_GRAIN : SPRAY_KIND_CHIP;
      if (kind === SPRAY_KIND_CLUMP) diag.emittedClumps++;
      else if (kind === SPRAY_KIND_GRAIN) diag.emittedGrains++;
      else diag.emittedChips++;

      const vx = riderVel.x * carry + dirX * radialSpeed;
      const vz = riderVel.z * carry + dirZ * radialSpeed;
      const vSlope = vx * slopeX + vz * slopeZ;
      // Slope-relative upward speed -> low ring burst 0.20..0.58 m above slope!
      const vUp = (1.85 + 1.80 * strength * (1 + 0.22 * pow)) * (0.64 + 0.52 * r1) * wave;
      this.tmpVel.set(vx, vSlope + vUp, vz);

      // Strictly 2–11 cm diameter (radius 0.010..0.055 m)
      const radius = isClump
        ? 0.026 + 0.026 * r0 * (1 + 0.12 * pow)
        : 0.014 + 0.020 * r0;
      const life = isClump ? 0.62 + 0.38 * r2 : 0.30 + 0.24 * r2;

      sink.spawnPlayerGrain(this.tmpPos, this.tmpVel, kind * 16 + Math.min(0.058, radius), life, 0, slopePack, snowTime);
    }

    for (let m = 0; m < puffCount; m++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const theta = ((m + 0.5 + (r0 - 0.5) * 0.5) / puffCount) * Math.PI * 2;
      const cT = Math.cos(theta);
      const sT = Math.sin(theta);
      const isCorePuff = m % 2 === 0;

      const wx = riderPos.x + right.x * (cT * rxFoot * 0.92) + aft.x * (sT * rzFoot * 0.85);
      const wz = riderPos.z + right.z * (cT * rxFoot * 0.92) + aft.z * (sT * rzFoot * 0.85);
      const wy = baseY + (wx - riderPos.x) * slopeX + (wz - riderPos.z) * slopeZ + 0.05;
      this.tmpPos.set(wx, wy, wz);

      const radialSpeed = (1.7 + 2.3 * strength) * (0.74 + 0.42 * r1);
      const dirX = right.x * cT + aft.x * sT;
      const dirZ = right.z * cT + aft.z * sT;
      const carry = 0.22 + 0.10 * r2;
      const vx = riderVel.x * carry + dirX * radialSpeed;
      const vz = riderVel.z * carry + dirZ * radialSpeed;
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp = isCorePuff
        ? (1.75 + 1.55 * strength) * (0.70 + 0.45 * r0)
        : (1.05 + 1.15 * strength * (1 + 0.25 * pow)) * (0.68 + 0.48 * r0);

      this.tmpVel.set(vx, vSlope + vUp, vz);

      const kind = isCorePuff ? SPRAY_KIND_SHEET_PUFF : SPRAY_KIND_MIST;
      const radius = isCorePuff ? 0.10 + 0.055 * r1 : 0.12 + (0.08 + 0.05 * pow) * r1;
      const life = isCorePuff ? 0.34 + 0.18 * r2 : 0.72 + 0.48 * r2 * (1 + 0.35 * pow);
      sink.spawnPlayerMist(this.tmpPos, this.tmpVel, kind * 16 + Math.min(0.24, radius), life, 0, slopePack, snowTime);
      diag.emittedMist++;
    }

    diag.peakHeightM = Math.max(diag.peakHeightM, ballisticPeakHeight(1.85 + 1.80 * strength, GRAVITY_CLUMP, DRAG_CLUMP));
    diag.plumeWidthM = Math.max(diag.plumeWidthM, 2.0 * (rxFoot + (2.0 + 3.0 * strength) / DRAG_GRAIN));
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
      diag.peakHeightM = 0;
      diag.plumeWidthM = 0;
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

    // Calibrated equally well for skis & snowboards (board sidecut reaches strong carve at slightly lower edgeAngle)
    const absEdge = Math.abs(edgeAngle);
    const edgeHigh = board ? 0.56 : 0.68;
    const edgeLow = board ? 0.08 : 0.10;
    const edgeNorm = THREE.MathUtils.smoothstep(absEdge, edgeLow, edgeHigh);
    const speedGate = THREE.MathUtils.smoothstep(speed, 2.0, 10.5);
    const edgeBite = edgeNorm * THREE.MathUtils.smoothstep(loadG, 0.35, 1.18);

    // Regime factors:
    //   Clean carve: edgeNorm ~ 0.45..0.75, hardCarve ~ 0..0.25 -> ankle to knee (0.18..0.48 m)
    //   Hard carve:  edgeNorm > 0.75 & loadG > 1.25 or light brush -> knee to waist (0.48..1.00 m)
    //   Hockey stop: skidShear > 0.48 -> waist to head (1.00..1.70 m) & 2..4 m wide!
    //   Powder turn: pow > 0.35 -> towering enveloping cloud (1.20..2.10 m)!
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
    const carveSharpness = THREE.MathUtils.clamp(edgeBite * (1 - 0.78 * skidRatio) * (1 - 0.52 * pow), 0, 1);
    const shearFlux = (0.28 * edgeBite + 0.96 * skidShear + 0.36 * pow) * loadG * speed;

    const loose = looseSnow(riderPos.x, riderPos.z);
    const bedYield = (0.78 + 0.38 * loose) * (1 + 0.42 * pow);

    const targetWake = THREE.MathUtils.clamp(
      0.16 * shearFlux + 0.52 * pow * speedGate + 0.85 * landingImpact,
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

    // 1. Landing onset trigger -> low 360° ring burst
    const justLanded =
      (this.prevAirborne && landingImpact > 0.08) ||
      (landingImpact > 0.14 && landingImpact > this.prevLandingImpact + 0.08);
    if (justLanded) {
      diag.lastLandingBurst = this.emitLandingRingBurst(
        sink,
        snowTime,
        riderPos,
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
        landingImpact
      );
    }
    this.prevAirborne = airborne;
    this.prevLandingImpact = landingImpact;

    const outSide =
      Math.abs(vRight) > 1.1 && skidRatio > 0.42
        ? Math.sign(vRight)
        : Math.abs(edgeAngle) > 0.03
          ? -Math.sign(edgeAngle)
          : vRight >= 0
            ? 1
            : -1;
    const engagedEdgeSide = -outSide;

    // 2. Continuous edge emission rates (grains/clumps + cohesive sheet-body puffs + pale trailing mist)
    const carveDrive = edgeBite * (0.68 + 0.32 * hardCarveFactor);
    const activeDrive = Math.max(carveDrive, skidShear * 1.15, pow * 0.90 * speedGate);

    const grainRate =
      speed > 1.6 && activeDrive > 0.05
        ? (580 + 1040 * THREE.MathUtils.clamp(activeDrive * 0.92 + 0.32 * hockeyFactor + 0.30 * pow, 0, 1)) *
          speedGate *
          bedYield *
          (board ? 1.12 : 1.0)
        : 0;
    const grainCount = budget.take(safeDt, grainRate, this.mobilePerf);
    diag.lastPlayerGrains = grainCount;

    // Sheet-body puffs (bind grains into an opaque curved ragged sheet near the edge) + pale mist puffs behind!
    const mistRate =
      speed > 2.0 && activeDrive > 0.06
        ? (115 + 145 * hardCarveFactor + 260 * hockeyFactor + 290 * pow) *
          speedGate *
          (0.82 + 0.25 * loose) *
          (this.mobilePerf ? 0.36 : 1.0)
        : 0;
    const mistWant = this.mistCarry + safeDt * mistRate;
    const mistCount = Math.floor(mistWant);
    this.mistCarry = mistWant - mistCount;
    diag.lastPlayerMist = mistCount;

    // Slope-relative vertical launch speeds calibrated to exact human height landmarks:
    //   Clean carve:  vUp ~ 2.1..3.2 -> peak 0.16..0.46 m (ankle to knee!)
    //   Hard carve:   vUp ~ 3.4..5.4 -> peak 0.45..1.00 m (knee to waist!)
    //   Hockey stop:  vUp ~ 5.2..7.6 -> peak 0.98..1.72 m (waist to head!)
    //   Powder turn:  vUp ~ 5.6..8.2 -> peak 1.20..2.08 m (covers rider for a moment!)
    const carveUpMax = THREE.MathUtils.lerp(3.15, 5.45, hardCarveFactor);
    const regimeUpMax = Math.max(
      carveUpMax * (0.48 + 0.52 * edgeNorm),
      7.45 * hockeyFactor,
      8.15 * pow * THREE.MathUtils.smoothstep(edgeNorm + skidShear * 0.8 + 0.30, 0.15, 0.85)
    ) * speedGate * THREE.MathUtils.clamp(0.82 + 0.18 * loadG, 0.78, 1.12);

    // Cohesive outward throw speed: crisp lateral rooster-tail on carve; compact 2–4 m wall on hockey stop;
    // tighter, taller enveloping plume in deep powder!
    const baseOutSpeed =
      (2.25 + 1.35 * hardCarveFactor + 1.85 * hockeyFactor + 0.09 * speed * (0.5 + 0.5 * edgeNorm)) *
      (1 - 0.34 * pow) *
      speedGate;

    const estPeakH = ballisticPeakHeight(regimeUpMax * 0.94, GRAVITY_CLUMP, DRAG_CLUMP);
    // Physical width across the broadside snow wall (edge length + nose/tail fan spread) vs outward throw reach
    const edgeSpan = hockeyFactor > 0.35 ? 1.44 : 0.85;
    const fanSpread = hockeyFactor * (2 * (0.72 * 1.15 + 0.28) / DRAG_GRAIN);
    const outReach = (baseOutSpeed * 0.95) / DRAG_GRAIN;
    const estWidthM = Math.max(edgeSpan + fanSpread, outReach);
    if (grainCount > 0) {
      diag.peakHeightM = Math.max(diag.peakHeightM, estPeakH);
      diag.plumeWidthM = Math.max(diag.plumeWidthM, estWidthM);
    }

    const deckBoard = board && dynamics.press ? dynamics.press.board : null;
    const deckL = isSki && dynamics.press ? dynamics.press.left : null;
    const deckR = isSki && dynamics.press ? dynamics.press.right : null;

    // Clumps ~14–26% (jagged powdery chunks breaking off the ragged crest!)
    const clumpShare = THREE.MathUtils.clamp(
      0.13 + 0.08 * hardCarveFactor + 0.10 * hockeyFactor + 0.08 * pow,
      0.11,
      0.28
    );

    // -------------------------------------------------------------------------
    // Emit discrete 2–12 cm powdery multi-grain clusters & jagged clumps
    // -------------------------------------------------------------------------
    for (let k = 0; k < grainCount; k++) {
      const subAge = (safeDt * (k + 0.5)) / grainCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      const rawGrade = budget.grain(meanWake, clumpShare);
      const isBowWave = pow > 0.28 && r0 < 0.24 * pow;

      let kind: number;
      if (rawGrade === 0) {
        kind = SPRAY_KIND_CLUMP;
      } else if (rawGrade === 3 && pow < 0.35 && hockeyFactor < 0.45 && r1 < 0.55) {
        kind = SPRAY_KIND_CHIP;
      } else {
        kind = SPRAY_KIND_GRAIN;
      }

      if (kind === SPRAY_KIND_GRAIN) diag.emittedGrains++;
      else if (kind === SPRAY_KIND_CLUMP) diag.emittedClumps++;
      else diag.emittedChips++;

      const throwSide = isBowWave ? (r2 < 0.55 ? outSide : -outSide) : outSide;
      const onPrimarySki = budget.choose(
        4 + rawGrade,
        0.5 + 0.35 * (outSide < 0 ? -1 : 1) * THREE.MathUtils.clamp(edgeNorm + 0.35 * skidRatio, 0.2, 1),
        r2
      );
      const railX = isSki ? (onPrimarySki ? rightSki : leftSki) : 0;
      const edgeSide = isBowWave ? throwSide : engagedEdgeSide;

      const zMin = isBowWave
        ? -0.74
        : THREE.MathUtils.lerp(-0.18, -0.72, Math.max(hockeyFactor, hardCarveFactor * 0.48, pow * 0.55));
      const zMax = isBowWave ? -0.14 : 0.72;
      const zBias = carveSharpness > 0.45 && !isBowWave ? Math.pow(r1, 0.74) : r1;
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

      const alongV = riderVel.x * slopeX + riderVel.z * slopeZ;
      this.tmpPos.x -= riderVel.x * subAge;
      this.tmpPos.z -= riderVel.z * subAge;
      this.tmpPos.y += 0.018 + 0.022 * r3 - alongV * subAge;

      // Coherent wave fingers along edge + time -> genuine ragged curved sheet with uneven crests & holes!
      const crestPhase = (snowTime - subAge) * 10.5 + stationZ * 5.2;
      const crestWave = 0.76 + 0.30 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.61 + 0.9);
      // Cohesive core (72% tightly grouped in curved sheet) vs outer ragged spray fingers (28%)
      const isOuterSpray = r0 > 0.72;
      const outScale = isOuterSpray ? 0.92 + 0.36 * r2 : 0.66 + 0.34 * r0;
      const upScale = isOuterSpray ? 0.82 + 0.28 * r3 : 0.62 + 0.38 * Math.pow(r3, 0.70);

      const fanAlong =
        isBowWave
          ? -0.18 * speed
          : hockeyFactor * (stationZ * 1.15 + (r0 - 0.5) * 0.55) +
            carveSharpness * (0.24 + 0.04 * speed) * (0.4 + 0.6 * r0);

      // In deep powder, billowing spray wraps up & momentarily covers the rider's torso/shoulders!
      const powderWrap = pow > 0.32 && !isBowWave && r0 > 0.52 ? -0.35 * pow : 1.0;
      const latSpeed =
        baseOutSpeed *
        outScale *
        crestWave *
        powderWrap *
        (kind === SPRAY_KIND_CLUMP ? 0.92 : 1.02);

      // Lower velocity carry so carve rooster-tail arcs outward cleanly and hockey-stop wall rises tightly in front!
      const carry =
        THREE.MathUtils.lerp(0.32, 0.14, hockeyFactor) * (1 - 0.32 * pow) + 0.06 * r2;

      const vx = riderVel.x * carry + right.x * (throwSide * latSpeed) + aft.x * fanAlong;
      const vz = riderVel.z * carry + right.z * (throwSide * latSpeed) + aft.z * fanAlong;
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp =
        0.25 +
        regimeUpMax *
          upScale *
          crestWave *
          (kind === SPRAY_KIND_CLUMP ? 1.02 : kind === SPRAY_KIND_CHIP ? 1.00 : 0.96);

      this.tmpVel.set(vx, vSlope + vUp, vz);

      // Strictly 2–12 cm diameter (radius 0.010 .. 0.060 m)
      let radius: number;
      let life: number;
      if (kind === SPRAY_KIND_CLUMP) {
        // 5–11 cm jagged powdery snow clumps (radius 0.025 .. 0.056 m)
        radius = 0.025 + Math.pow(r0, 1.35) * (0.022 + 0.005 * hockeyFactor + 0.004 * pow);
        // Clean parabolic arc + short rest on snow (keeps focus on the live sheet, not far-behind confetti)
        life = 0.52 + 0.42 * r1 + 0.22 * hockeyFactor + 0.20 * pow;
      } else if (kind === SPRAY_KIND_CHIP) {
        // 2–5 cm crisp sparkling snow grains
        radius = 0.011 + Math.pow(r0, 1.2) * 0.014;
        life = 0.26 + 0.20 * r1;
      } else {
        // 3–7.5 cm powdery multi-grain clusters (radius 0.015 .. 0.038 m)
        radius = 0.015 + Math.pow(r0, 1.1) * (0.016 + 0.004 * hockeyFactor + 0.003 * pow);
        life = 0.26 + 0.24 * r1 + 0.14 * hockeyFactor + 0.18 * pow;
      }

      sink.spawnPlayerGrain(
        this.tmpPos,
        this.tmpVel,
        kind * 16 + Math.min(0.060, Math.max(0.010, radius)),
        life,
        subAge,
        slopePack,
        snowTime
      );
    }

    // -------------------------------------------------------------------------
    // Emit cohesive sheet-body puffs (20–36 cm, opaque near edge) + pale trailing mist (26–58 cm)
    // -------------------------------------------------------------------------
    for (let m = 0; m < mistCount; m++) {
      const subAge = (safeDt * (m + 0.5)) / mistCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // 65% cohesive opaque-at-root sheet-body puffs (20–38 cm); 35% pale lingering mist (28–58 cm)
      const isSheetPuff = r2 < THREE.MathUtils.lerp(0.68, 0.54, pow);
      const isBowMist = pow > 0.30 && r0 < 0.28 * pow;
      const throwSide = isBowMist ? (r1 < 0.55 ? outSide : -outSide) : outSide;
      const railX = isSki ? (outSide < 0 ? leftSki : rightSki) : 0;
      const zMin = isBowMist
        ? -0.68
        : THREE.MathUtils.lerp(-0.18, -0.70, Math.max(hockeyFactor, hardCarveFactor * 0.48, pow * 0.55));
      const stationZ = THREE.MathUtils.lerp(zMin, 0.70, r1);
      const deck = board ? deckBoard : railX < 0 ? deckL : deckR;

      this.sampleContactEdgePoint(
        deck,
        stationZ,
        isBowMist ? throwSide : engagedEdgeSide,
        railX,
        board,
        riderPos,
        right,
        aft,
        slopeX,
        slopeZ,
        this.tmpPos
      );

      const alongV = riderVel.x * slopeX + riderVel.z * slopeZ;
      this.tmpPos.x -= riderVel.x * subAge;
      this.tmpPos.z -= riderVel.z * subAge;
      this.tmpPos.y += (isSheetPuff ? 0.055 : 0.11) + 0.05 * r2 - alongV * subAge;

      const crestPhase = (snowTime - subAge) * 10.5 + stationZ * 5.2;
      const crestWave = 0.78 + 0.28 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.61 + 0.9);
      const powderWrap = pow > 0.32 && !isBowMist && r0 > 0.46 ? -0.32 * pow : 1.0;

      const latSpeed =
        baseOutSpeed *
        (isSheetPuff ? 0.68 + 0.34 * r0 : 0.42 + 0.44 * r0) *
        crestWave *
        powderWrap;
      const fanAlong = hockeyFactor * (stationZ * 1.10 + (r3 - 0.5) * 0.50);
      const carry =
        (isSheetPuff
          ? THREE.MathUtils.lerp(0.30, 0.12, hockeyFactor)
          : THREE.MathUtils.lerp(0.20, 0.10, hockeyFactor)) *
          (1 - 0.30 * pow) +
        0.05 * r3;

      const vx = riderVel.x * carry + right.x * (throwSide * latSpeed) + aft.x * fanAlong;
      const vz = riderVel.z * carry + right.z * (throwSide * latSpeed) + aft.z * fanAlong;
      const vSlope = vx * slopeX + vz * slopeZ;

      let vUp: number;
      let baseRadius: number;
      let life: number;
      let kind: number;

      if (isSheetPuff) {
        // Sheet-body puffs match the curved ballistic sheet arc (g=7.2, k=2.15) -> solid white near edge!
        vUp = 0.30 + regimeUpMax * 0.92 * (0.56 + 0.44 * r3) * crestWave;
        baseRadius = 0.105 + r0 * (0.048 + 0.036 * hockeyFactor + 0.052 * pow); // 21..40 cm diameter!
        life = 0.26 + r1 * (0.16 + 0.14 * hockeyFactor + 0.20 * pow);
        kind = SPRAY_KIND_SHEET_PUFF;
      } else {
        // Pale lingering mist puffs behind the falling grains (g=1.25, k=2.95)
        const mistUpMax = Math.max(
          THREE.MathUtils.lerp(1.75, 3.30, hardCarveFactor) * (0.48 + 0.52 * edgeNorm),
          5.35 * hockeyFactor,
          6.55 * pow * THREE.MathUtils.smoothstep(edgeNorm + skidShear * 0.8 + 0.30, 0.15, 0.85)
        ) * speedGate;
        vUp = 0.30 + mistUpMax * (0.50 + 0.50 * r3) * crestWave;
        baseRadius = 0.12 + Math.pow(r0, 1.10) * (0.06 + 0.045 * hockeyFactor + 0.055 * pow); // max 60 cm at end!
        life = 0.72 + r1 * (0.42 + 0.48 * hockeyFactor + 0.98 * pow);
        kind = SPRAY_KIND_MIST;
      }

      this.tmpVel.set(vx, vSlope + vUp, vz);

      sink.spawnPlayerMist(
        this.tmpPos,
        this.tmpVel,
        kind * 16 + Math.min(0.24, Math.max(0.10, baseRadius)),
        life,
        subAge,
        slopePack,
        snowTime
      );
      diag.emittedMist++;
    }
  }
}
