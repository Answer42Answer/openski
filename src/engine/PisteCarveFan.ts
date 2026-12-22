import * as THREE from 'three';
import type { DeckFlex } from './DeckFlex';

/**
 * Groomed-piste / hard-snow carve fan dynamics and emission (`PisteCarveFan`).
 *
 * Models a continuous edge-pressure curve from subtle clean light carves through fast
 * 45–65+ km/h carves (>= 35 deg edge) up to hard carves, small skids, and broadside
 * hockey stops — building and fading smoothly through every turn with zero step switches.
 *
 * Geometry at 45–60+ km/h & >= 35 deg edge:
 *   - Spans the whole loaded edge (nose contact to tail), not just the tail
 *   - Throws a low, fast, fan-shaped sheet of fine snow outward to the outside of the turn
 *     (~25–42 deg off the travel vector -> ~1.1–1.7 m lateral fan visible at 5.5 m chase cam)
 *   - Knee-high (~0.48–0.65 m) at 60 km/h; brightest & densest at the loaded steel edge,
 *     breaking cleanly into sparkling discrete snow grains along the outer rim
 */

export const PISTE_KIND_GRAIN = 0;
export const PISTE_KIND_CLUMP = 1;
export const PISTE_KIND_CHIP = 2;
export const PISTE_KIND_SHEET_PUFF = 3;
export const PISTE_KIND_MIST = 4;

export interface PisteCarveState {
  edgeNorm: number;
  speedGate: number;
  edgeBite: number;
  skidRatio: number;
  hockeyFactor: number;
  hardCarveFactor: number;
  carveSharpness: number;
  /** Smooth C1-continuous edge-pressure carve fan drive (0..1.35, no binary switch). */
  carveFanDrive: number;
  /** Smooth edge-angle & speed ramp for 45+ km/h, 35 deg+ fan sheet presence (0..1). */
  fastFanFactor: number;
  /** Fraction of piste emissions contributed by small-to-medium skids (0..1). */
  smallSkidBoost: number;
  pisteGrainRate: number;
  pistePuffRate: number;
  carveGrainUpMax: number;
  carveSheetUpMax: number;
  baseOutSpeed: number;
  zMin: number;
  zMax: number;
}

export function createPisteCarveState(): PisteCarveState {
  return {
    edgeNorm: 0,
    speedGate: 0,
    edgeBite: 0,
    skidRatio: 0,
    hockeyFactor: 0,
    hardCarveFactor: 0,
    carveSharpness: 0,
    carveFanDrive: 0,
    fastFanFactor: 0,
    smallSkidBoost: 0,
    pisteGrainRate: 0,
    pistePuffRate: 0,
    carveGrainUpMax: 0,
    carveSheetUpMax: 0,
    baseOutSpeed: 0,
    zMin: -0.25,
    zMax: 0.70,
  };
}

/**
 * Evaluate continuous piste carving & skidding state (zero allocations).
 * Note: `edgeAngle` is `clamp(edgeRad / 1.06, -1, 1)` where 35 deg = 0.576, 40 deg = 0.659.
 */
export function evaluatePisteCarve(
  out: PisteCarveState,
  speed: number,
  absEdge: number,
  loadG: number,
  skidShear: number,
  pow01: number,
  board: boolean,
  bedYield: number
): void {
  const edgeLow = board ? 0.08 : 0.10;
  const edgeHigh = board ? 0.56 : 0.64;
  const edgeNorm = THREE.MathUtils.smoothstep(absEdge, edgeLow, edgeHigh);
  const speedGate = THREE.MathUtils.smoothstep(speed, 2.2, 10.5);
  const loadFactor = THREE.MathUtils.smoothstep(loadG, 0.40, 1.34);
  const edgeBite = edgeNorm * THREE.MathUtils.smoothstep(loadG, 0.35, 1.18);

  const skidRatio = THREE.MathUtils.clamp(
    skidShear / Math.max(0.08, edgeBite * 0.65 + skidShear),
    0,
    1
  );
  const hockeyFactor =
    THREE.MathUtils.smoothstep(skidShear, 0.42, 0.86) *
    THREE.MathUtils.smoothstep(speed, 2.0, 9.0);

  // Smooth C1 ramp through 25..39 deg edge (0.41..0.64) and 38..62 km/h (10.5..17.2 m/s):
  //   - Clean light carves (~20–25 deg, edge 0.34–0.42): subtle ankle-to-low-shin spray
  //   - 45+ km/h & >= 35 deg edge (speed >= 12.5, edge >= 0.57): rich low fast fan sheet,
  //     knee-high (~0.50–0.65 m) at 60 km/h (16.7 m/s)
  //   - Hard carves (edge >= 0.65, load >= 1.35) & small skids (slip 0.08..0.32): clearly more
  //   - Unweighted transitions (loadG dips < 0.75, edge drops): fades out smoothly, never snaps!
  const lightEdge = THREE.MathUtils.smoothstep(absEdge, 0.10, 0.44);
  const deepEdge = THREE.MathUtils.smoothstep(absEdge, 0.40, 0.63);
  const fastSpeed = THREE.MathUtils.smoothstep(speed, 10.0, 17.2);
  const fastFanFactor = deepEdge * (0.42 + 0.58 * fastSpeed) * loadFactor;
  const smallSkidBoost = THREE.MathUtils.smoothstep(skidShear, 0.06, 0.32) * speedGate;

  const hardCarveFactor = THREE.MathUtils.clamp(
    THREE.MathUtils.smoothstep(absEdge, board ? 0.44 : 0.48, board ? 0.68 : 0.74) *
      THREE.MathUtils.smoothstep(loadG, 1.06, 1.46) *
      (0.55 + 0.45 * THREE.MathUtils.smoothstep(speed, 10.5, 17.5)) +
      0.52 * smallSkidBoost,
    0,
    1
  );

  const carveFanDrive = THREE.MathUtils.clamp(
    (0.16 * lightEdge +
      0.84 * deepEdge * (0.42 + 0.58 * fastSpeed) +
      0.46 * smallSkidBoost * (0.35 + 0.65 * lightEdge)) *
      loadFactor *
      speedGate,
    0,
    1.35
  );

  const carveSharpness = THREE.MathUtils.clamp(
    edgeBite * (1 - 0.78 * skidRatio) * (1 - 0.55 * pow01),
    0,
    1
  );

  // Continuous emission rates (clean light carve stays subtle; 45–60 km/h 35+ deg carve & skids build smoothly)
  const pisteDrive = Math.max(carveFanDrive, skidShear * 1.15 * speedGate);
  const pisteGrainRate =
    speed > 1.6 && pisteDrive > 0.03
      ? (340 + 980 * THREE.MathUtils.clamp(pisteDrive * 0.88 + 0.28 * hockeyFactor, 0, 1.28)) *
        speedGate *
        bedYield *
        (board ? 1.08 : 1.04)
      : 0;

  // Sheet puffs build continuously with edge pressure (low on light carves, dense bright fan at 45–60 km/h & 35+ deg)
  const pistePuffRate =
    pisteDrive > 0.03
      ? (62 + 195 * fastFanFactor + 95 * smallSkidBoost + 210 * hockeyFactor) *
        THREE.MathUtils.smoothstep(pisteDrive, 0.03, 0.30) *
        speedGate
      : 0;

  // Slope-relative vertical launch speeds calibrated to real physical landmarks:
  //   Light clean carve (edge ~0.40, 14 m/s): sheet ~0.22 m, grains ~0.26–0.36 m (ankle-to-low-shin)
  //   45 km/h 36 deg carve:                   sheet ~0.40 m, grains ~0.44–0.52 m (low fast fan)
  //   60 km/h 39 deg carve:                   sheet ~0.52–0.60 m, grains ~0.58–0.70 m (knee-high!)
  //   Hard carve + small skid (edge 0.72+):   sheet ~0.68–0.78 m, grains ~0.80–1.05 m (knee-to-waist)
  //   Hockey stop:                            grains ~1.40–1.75 m (waist-to-head)
  const carveGrainUpMax =
    (THREE.MathUtils.lerp(2.45, 3.85, fastFanFactor) +
      0.85 * smallSkidBoost +
      0.38 * hardCarveFactor) *
    (0.46 + 0.54 * edgeNorm) *
    speedGate *
    THREE.MathUtils.clamp(0.84 + 0.16 * loadG, 0.80, 1.12);

  const carveSheetUpMax =
    (THREE.MathUtils.lerp(1.85, 3.15, fastFanFactor) +
      0.55 * smallSkidBoost +
      0.26 * hardCarveFactor) *
    (0.48 + 0.52 * edgeNorm) *
    speedGate *
    THREE.MathUtils.clamp(0.84 + 0.16 * loadG, 0.80, 1.10);

  // Fast outward throw creates a true 25–38 deg fan off the whole edge (never tucked behind the tail!)
  const baseOutSpeed =
    (2.15 +
      2.05 * fastFanFactor +
      1.15 * smallSkidBoost +
      1.85 * hockeyFactor +
      0.085 * speed * (0.35 + 0.65 * edgeNorm)) *
    speedGate;

  // Span the WHOLE loaded edge as edge pressure builds (nose contact -0.72 m to tail +0.68 m)
  const wholeEdgeSpan = Math.max(hockeyFactor, fastFanFactor, hardCarveFactor * 0.85, smallSkidBoost * 0.75);
  const zMin = THREE.MathUtils.lerp(-0.34, -0.72, THREE.MathUtils.clamp(wholeEdgeSpan, 0, 1));
  const zMax = 0.68;

  out.edgeNorm = edgeNorm;
  out.speedGate = speedGate;
  out.edgeBite = edgeBite;
  out.skidRatio = skidRatio;
  out.hockeyFactor = hockeyFactor;
  out.hardCarveFactor = hardCarveFactor;
  out.carveSharpness = carveSharpness;
  out.carveFanDrive = carveFanDrive;
  out.fastFanFactor = fastFanFactor;
  out.smallSkidBoost = smallSkidBoost;
  out.pisteGrainRate = pisteGrainRate;
  out.pistePuffRate = pistePuffRate;
  out.carveGrainUpMax = carveGrainUpMax;
  out.carveSheetUpMax = carveSheetUpMax;
  out.baseOutSpeed = baseOutSpeed;
  out.zMin = zMin;
  out.zMax = zMax;
}

export interface PistePuffPlan {
  isSheetPuff: boolean;
  railX: number;
  stationZ: number;
  deck: DeckFlex | null;
  yLift: number;
  sizeAndKind: number;
  life: number;
}

export function createPistePuffPlan(): PistePuffPlan {
  return {
    isSheetPuff: true,
    railX: 0,
    stationZ: 0,
    deck: null,
    yLift: 0.036,
    sizeAndKind: 0,
    life: 0.3,
  };
}

/**
 * Plan one groomed-piste carving/skidding sheet puff or trailing fine mist puff (zero allocations).
 * Spans the entire loaded edge (front contact to tail) and fans fast & low to the outside of the turn.
 */
export function planPisteCarvePuff(
  outPlan: PistePuffPlan,
  outVel: THREE.Vector3,
  state: PisteCarveState,
  strat: number,
  subAge: number,
  snowTime: number,
  r0: number,
  r1: number,
  r2: number,
  r3: number,
  isSki: boolean,
  board: boolean,
  outSide: number,
  leftSki: number,
  rightSki: number,
  deckBoard: DeckFlex | null,
  deckL: DeckFlex | null,
  deckR: DeckFlex | null,
  riderVel: THREE.Vector3,
  right: THREE.Vector3,
  aft: THREE.Vector3,
  slopeX: number,
  slopeZ: number
): void {
  // 80% cohesive edge-bright fan sheet puffs, 20% pale trailing fine haze
  const isSheetPuff = r2 < 0.80;
  // Twin skis throw mainly off the loaded outside ski (~74%), plus a companion fan off the inside ski (~26%)
  const useOutsideSki = !isSki || r3 < 0.74;
  const railX = isSki
    ? useOutsideSki
      ? (outSide < 0 ? leftSki : rightSki)
      : (outSide < 0 ? rightSki : leftSki)
    : 0;
  const stationZ = THREE.MathUtils.lerp(state.zMin, state.zMax, strat);
  const deck = board ? deckBoard : railX < 0 ? deckL : deckR;

  const crestPhase = (snowTime - subAge) * 11.2 + stationZ * 4.8;
  const crestWave = 0.84 + 0.20 * Math.sin(crestPhase) * Math.cos(crestPhase * 0.61 + 0.85);

  // Taper profile along the loaded edge: shovel starts crisp & slightly lower, mid-to-tail arcs up to full knee height
  const edgeArc = 0.76 + 0.30 * THREE.MathUtils.smoothstep(strat, 0.0, 0.72);
  const fanFlare = 0.92 + 0.18 * (1 - strat * 0.55);

  // Tight velocity coherence on sheet puffs merges them into ONE continuous fan-shaped sheet off the whole edge
  const latSpeed =
    state.baseOutSpeed *
    (isSheetPuff ? (0.78 + 0.28 * r0) * fanFlare : 0.46 + 0.42 * r0) *
    crestWave;

  // Sweep along the turn arc so the fan opens smoothly from nose to tail without collapsing behind the tail
  const fanAlong =
    state.hockeyFactor * (stationZ * 1.12 + (r3 - 0.5) * 0.45) +
    (1 - state.hockeyFactor) * (stationZ * 0.38 * state.fastFanFactor + (r3 - 0.45) * 0.30);

  // Moderate forward carry (~0.40–0.50 in fast carves) opens the fan to ~28–40 deg off the travel line
  const carry =
    (isSheetPuff
      ? THREE.MathUtils.lerp(0.46, 0.14, state.hockeyFactor)
      : THREE.MathUtils.lerp(0.28, 0.10, state.hockeyFactor)) +
    0.05 * r3;

  const vx = riderVel.x * carry + right.x * (outSide * latSpeed) + aft.x * fanAlong;
  const vz = riderVel.z * carry + right.z * (outSide * latSpeed) + aft.z * fanAlong;
  const vSlope = vx * slopeX + vz * slopeZ;

  let vUp: number;
  let baseRadius: number;
  let life: number;
  let kind: number;

  if (isSheetPuff) {
    const upMax = Math.max(state.carveSheetUpMax, 5.45 * state.hockeyFactor * state.speedGate);
    vUp = 0.24 + upMax * edgeArc * (0.68 + 0.32 * r3) * crestWave;
    // Compact bright root off the edge (0.10..0.22 m) scaling smoothly with edge pressure
    const pressureSize = THREE.MathUtils.clamp(state.fastFanFactor * 0.8 + state.smallSkidBoost * 0.6, 0, 1);
    baseRadius =
      0.10 +
      Math.pow(r0, 1.1) * (0.055 + 0.042 * pressureSize + 0.045 * state.hockeyFactor);
    life = 0.25 + r1 * (0.14 + 0.08 * pressureSize + 0.16 * state.hockeyFactor);
    kind = PISTE_KIND_SHEET_PUFF;
  } else {
    const mistUpMax = Math.max(
      THREE.MathUtils.lerp(1.40, 2.75, Math.max(state.fastFanFactor, state.hardCarveFactor)) *
        (0.45 + 0.55 * state.edgeNorm),
      4.75 * state.hockeyFactor
    ) * state.speedGate;
    vUp = 0.26 + mistUpMax * (0.52 + 0.48 * r3) * crestWave;
    baseRadius = 0.13 + Math.pow(r0, 1.1) * (0.07 + 0.06 * state.hockeyFactor);
    life = 0.52 + r1 * (0.34 + 0.42 * state.hockeyFactor);
    kind = PISTE_KIND_MIST;
  }

  outVel.set(vx, vSlope + vUp, vz);
  outPlan.isSheetPuff = isSheetPuff;
  outPlan.railX = railX;
  outPlan.stationZ = stationZ;
  outPlan.deck = deck;
  outPlan.yLift = (isSheetPuff ? 0.036 : 0.095) + 0.032 * r2;
  outPlan.sizeAndKind = kind * 16 + Math.min(0.25, Math.max(0.09, baseRadius));
  outPlan.life = life;
}
