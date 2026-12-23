import * as THREE from 'three';
import type { CarveTracks } from './CarveTracks';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import { packSlopeXZ } from './SprayLighting';
import {
  SPRAY_KIND_CHIP,
  SPRAY_KIND_GRAIN,
  SPRAY_KIND_MIST,
  SPRAY_KIND_SHEET_PUFF,
} from './SprayVolume';

/**
 * Extensible butter / press snow contact descriptor.
 * Current callers may pass a plain `THREE.Vector3` (`pressContact`), while upcoming
 * physics/rig hooks can pass `{ point, pressure, slip, popImpulse, landImpulse }`
 * directly without changing `SnowVFX.update`.
 */
export interface ButterSnowContact {
  readonly point: THREE.Vector3;
  /** Normalized load on the pressed nose or tail (0..1.6; inferred when omitted). */
  readonly pressure?: number;
  /** Contact lateral / rotational slip intensity (0..1.6; inferred when omitted). */
  readonly slip?: number;
  /** Optional takeoff pop impulse override (0..1.5; inferred from hop/airborne transitions). */
  readonly popImpulse?: number;
  /** Optional touchdown impulse override (0..1.5; inferred from hop/airborne transitions). */
  readonly landImpulse?: number;
}

export type PressContactInput = THREE.Vector3 | ButterSnowContact;

type EmitParticle = (
  p: THREE.Vector3,
  v: THREE.Vector3,
  sizeAndKind: number,
  life: number,
  age: number,
  slopePack: number
) => void;

export interface PressSnowDiagnostics {
  totalScrapeGrains: number;
  totalScrapePuffs: number;
  totalPopPuffs: number;
  totalLandingPuffs: number;
}

export function isButterSnowContact(input: PressContactInput): input is ButterSnowContact {
  return typeof (input as ButterSnowContact).point === 'object' && (input as ButterSnowContact).point !== null;
}

/**
 * Flatland butter / press snow VFX (`PressSnow`):
 *   - Pressed nose or tail scrapes a visible low fan of fine & sparkling snow grains plus
 *     a compact low scraping snow-dust core right at the contact patch (scales smoothly with
 *     travel speed, continuous spin slip, and press load).
 *   - Leaves a crisp low snow puff on pop takeoff and a directional low puff on touchdown.
 *   - Preserves zero per-frame heap allocations and 30/60/120 Hz emission invariance.
 */
export class PressSnow {
  public readonly diagnostics: PressSnowDiagnostics = {
    totalScrapeGrains: 0,
    totalScrapePuffs: 0,
    totalPopPuffs: 0,
    totalLandingPuffs: 0,
  };

  private readonly last = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  private connected = false;
  private wasGroundedPress = false;
  private wasButterAirborne = false;
  private hasPrevYaw = false;
  private prevYaw = 0;
  private puffCarry = 0;
  private rng = 0x6a09e667;

  constructor(
    private readonly emitGrain: EmitParticle,
    private readonly emitMist: EmitParticle,
    private readonly mobilePerf = false
  ) {}

  private nextRand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  public reset(): void {
    this.connected = false;
    this.wasGroundedPress = false;
    this.wasButterAirborne = false;
    this.hasPrevYaw = false;
    this.prevYaw = 0;
    this.puffCarry = 0;
    this.rng = 0x6a09e667;
    this.diagnostics.totalScrapeGrains = 0;
    this.diagnostics.totalScrapePuffs = 0;
    this.diagnostics.totalPopPuffs = 0;
    this.diagnostics.totalLandingPuffs = 0;
  }

  public end(tracks: CarveTracks): void {
    if (this.connected) tracks.break();
    this.connected = false;
    this.wasGroundedPress = false;
    this.wasButterAirborne = false;
    this.hasPrevYaw = false;
    this.puffCarry = 0;
  }

  /**
   * Emit a low, directional pop or landing puff at the butter contact point (discrete event,
   * timestep-invariant across 30/60/120 Hz).
   */
  private emitBurstPuff(
    terrain: TerrainField,
    center: THREE.Vector3,
    riderVel: THREE.Vector3,
    intensity: number,
    isLanding: boolean,
    emitTouchdownGrains: boolean
  ): void {
    const scale = THREE.MathUtils.clamp(intensity, 0.35, 1.5);
    const n = terrain.getNormal(center.x, center.z, this.normal, 0.28);
    const ny = Math.max(0.32, n.y);
    const slopeX = -n.x / ny;
    const slopeZ = -n.z / ny;
    const slopePack = packSlopeXZ(slopeX, slopeZ);

    const hSpeed = Math.hypot(riderVel.x, riderVel.z);
    const fwdX = hSpeed > 0.4 ? riderVel.x / hSpeed : 0;
    const fwdZ = hSpeed > 0.4 ? riderVel.z / hSpeed : -1;
    const sideX = -fwdZ;
    const sideZ = fwdX;

    const baseCount = isLanding ? 15 : 11;
    const puffCount = Math.max(4, Math.round(baseCount * (this.mobilePerf ? 0.42 : 1.0)));

    for (let i = 0; i < puffCount; i++) {
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();
      const r3 = this.nextRand();

      // Fan forward & laterally along travel (broken asymmetric arc, never a flat ring)
      const frac = (i + 0.3 + 0.4 * r0) / puffCount;
      const ang = (frac - 0.5) * (isLanding ? 2.55 : 2.95) + (r1 - 0.5) * 0.28;
      const dirX = fwdX * Math.cos(ang) + sideX * Math.sin(ang);
      const dirZ = fwdZ * Math.cos(ang) + sideZ * Math.sin(ang);

      const jitter = 0.04 + 0.08 * r2;
      this.pos.set(
        center.x + dirX * jitter,
        center.y + 0.028 + 0.024 * r3,
        center.z + dirZ * jitter
      );

      const outSpd = (isLanding ? 1.35 + 1.85 * r1 : 1.15 + 1.50 * r1) * scale;
      const carry = isLanding ? 0.32 + 0.16 * r0 : 0.24 + 0.16 * r0;
      const vx = riderVel.x * carry + dirX * outSpd;
      const vz = riderVel.z * carry + dirZ * outSpd;
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp = (isLanding ? 0.85 + 0.90 * r2 : 0.95 + 0.82 * r2) * scale;
      this.vel.set(vx, vSlope + vUp, vz);

      const isSheet = i % 3 !== 0;
      const kind = isSheet ? SPRAY_KIND_SHEET_PUFF : SPRAY_KIND_MIST;
      const radius = isSheet
        ? 0.095 + 0.055 * r0 * Math.min(1.2, scale)
        : 0.115 + 0.060 * r0 * Math.min(1.2, scale);
      const life = isSheet
        ? (isLanding ? 0.32 : 0.26) + 0.16 * r3
        : (isLanding ? 0.42 : 0.34) + 0.22 * r3;

      this.emitMist(this.pos, this.vel, kind * 16 + radius, life, 0, slopePack);
      if (isLanding) this.diagnostics.totalLandingPuffs++;
      else this.diagnostics.totalPopPuffs++;
    }

    if (emitTouchdownGrains) {
      const grainCount = Math.max(4, Math.round(12 * (this.mobilePerf ? 0.42 : 1.0)));
      for (let k = 0; k < grainCount; k++) {
        const r0 = this.nextRand();
        const r1 = this.nextRand();
        const r2 = this.nextRand();
        const ang = ((k + 0.5) / grainCount - 0.5) * 2.4 + (r0 - 0.5) * 0.3;
        const dirX = fwdX * Math.cos(ang) + sideX * Math.sin(ang);
        const dirZ = fwdZ * Math.cos(ang) + sideZ * Math.sin(ang);

        this.pos.set(center.x, center.y + 0.014 + 0.010 * r1, center.z);
        const outSpd = (1.4 + 2.2 * r0) * scale;
        const carry = 0.28 + 0.14 * r2;
        const vx = riderVel.x * carry + dirX * outSpd;
        const vz = riderVel.z * carry + dirZ * outSpd;
        const vSlope = vx * slopeX + vz * slopeZ;
        const vUp = 0.65 + 0.70 * r1; // stays strictly < 1.4 m/s (low spray)
        this.vel.set(vx, vSlope + vUp, vz);

        const isChip = r2 > 0.52;
        const kind = isChip ? SPRAY_KIND_CHIP : SPRAY_KIND_GRAIN;
        const radius = isChip ? 0.013 + 0.013 * r0 : 0.018 + 0.022 * r0;
        const life = 0.26 + 0.18 * r2;
        this.emitGrain(this.pos, this.vel, kind * 16 + radius, life, 0, slopePack);
        this.diagnostics.totalScrapeGrains++;
      }
    }
  }

  /**
   * Handle butter pop/landing transitions and continuous press-patch scraping (0 allocs).
   * Returns `true` when grounded butter pressing handled snow tracks & spray for this step.
   */
  public step(
    terrain: TerrainField,
    tracks: CarveTracks,
    contactInput: PressContactInput | undefined,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    airborne: boolean,
    load: number,
    slip: number,
    pressPose: PressPose | null,
    takeGrains: (rate: number) => number,
    dt: number
  ): boolean {
    const hopActive = airborne || ((pressPose?.hop ?? 0) > 0.015);
    const hasContact = contactInput !== undefined;

    if (!hasContact) {
      // If butter ended right out of a hop/pop, still fire the touchdown puff once!
      if (this.wasButterAirborne && !hopActive) {
        const landCenter = this.pos.copy(riderPos);
        landCenter.y = terrain.getHeight(landCenter.x, landCenter.z);
        this.emitBurstPuff(terrain, landCenter, riderVel, 0.92, true, false);
      }
      this.end(tracks);
      return false;
    }

    const meta = isButterSnowContact(contactInput) ? contactInput : null;
    const patch: THREE.Vector3 = meta ? meta.point : (contactInput as THREE.Vector3);
    const patchMeta = patch as THREE.Vector3 & { pressure?: number; slip?: number };

    // Pop takeoff: grounded press -> airborne / hop
    if (hopActive) {
      if (this.wasGroundedPress && !this.wasButterAirborne) {
        const popOrigin = this.connected ? this.last : patch;
        const popStrength = meta?.popImpulse ?? THREE.MathUtils.clamp(0.75 + 0.25 * load, 0.7, 1.25);
        this.emitBurstPuff(terrain, popOrigin, riderVel, popStrength, false, false);
      }
      if (this.connected) {
        tracks.break();
        this.connected = false;
      }
      this.wasGroundedPress = false;
      this.wasButterAirborne = true;
      this.puffCarry = 0;
      return false;
    }

    // Touchdown landing: airborne butter hop -> grounded press resumes
    const justLandedFromPop = this.wasButterAirborne;
    this.wasButterAirborne = false;

    const speed = Math.hypot(riderVel.x, riderVel.z);

    // Infer continuous spin scrub from PressPose.yaw rate when caller does not supply explicit slip
    let yawRate = 0;
    if (pressPose && pressPose.active) {
      if (this.hasPrevYaw && dt > 1e-4) {
        yawRate = Math.min(10, Math.abs(pressPose.yaw - this.prevYaw) / dt);
      }
      this.prevYaw = pressPose.yaw;
      this.hasPrevYaw = true;
    } else {
      this.hasPrevYaw = false;
    }

    const explicitPressure = meta?.pressure ?? patchMeta.pressure;
    const explicitSlip = meta?.slip ?? patchMeta.slip;
    const pressure = THREE.MathUtils.clamp(
      explicitPressure !== undefined ? explicitPressure : 0.78 + 0.28 * THREE.MathUtils.clamp(load, 0.4, 1.8),
      0.2,
      1.6
    );
    const contactSlip = THREE.MathUtils.clamp(
      explicitSlip !== undefined ? explicitSlip : Math.max(0.18, yawRate * 0.12 + Math.abs(slip) * 0.85),
      0.08,
      1.5
    );

    if (justLandedFromPop) {
      const landStrength = meta?.landImpulse ?? THREE.MathUtils.clamp(0.85 + 0.25 * pressure, 0.75, 1.35);
      this.emitBurstPuff(terrain, patch, riderVel, landStrength, true, true);
    }

    const effectiveSpeed = speed + contactSlip * 2.4;
    const grainRate = (115 + 72 * effectiveSpeed) * pressure;
    const grainCount = takeGrains(grainRate);

    this.stamp(terrain, tracks, patch, riderPos, riderVel, grainCount, pressure, contactSlip, dt);
    this.wasGroundedPress = true;
    return true;
  }

  public stamp(
    terrain: TerrainField,
    tracks: CarveTracks,
    patch: THREE.Vector3,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    count: number,
    pressure: number,
    contactSlip: number,
    dt: number
  ): void {
    if (!this.connected || this.last.distanceToSquared(patch) > 4) {
      tracks.break();
      this.last.copy(patch);
      this.connected = true;
    }

    const dx = patch.x - this.last.x;
    const dz = patch.z - this.last.z;
    const distance = Math.hypot(dx, dz);
    const hSpeed = Math.hypot(riderVel.x, riderVel.z);

    let dirX: number;
    let dirZ: number;
    if (distance > 0.0001) {
      dirX = dx / distance;
      dirZ = dz / distance;
      // 'snowboard' stamps a single wide butter scuff channel even in a one-ski press
      tracks.stamp(patch, Math.atan2(-dx, -dz), 'snowboard', .42 + .58 * pressure,
        0, 0, 0, 0, contactSlip);
    } else if (hSpeed > 0.25) {
      dirX = riderVel.x / hSpeed;
      dirZ = riderVel.z / hSpeed;
    } else {
      this.last.copy(patch);
      return;
    }

    const n = terrain.getNormal(patch.x, patch.z, this.normal, 0.28);
    const ny = Math.max(0.32, n.y);
    const slopeX = -n.x / ny;
    const slopeZ = -n.z / ny;
    const slopePack = packSlopeXZ(slopeX, slopeZ);

    // Outward radial bias from rider center toward the pressed nose/tail strengthens the fan direction
    const toPatchX = patch.x - riderPos.x;
    const toPatchZ = patch.z - riderPos.z;
    const toPatchLen = Math.hypot(toPatchX, toPatchZ);
    const radX = toPatchLen > 0.08 ? toPatchX / toPatchLen : 0;
    const radZ = toPatchLen > 0.08 ? toPatchZ / toPatchLen : 0;

    // Perpendicular scrape vector across the pressed nose/tail edge
    const perpX = -dirZ;
    const perpZ = dirX;
    const fanBoost = THREE.MathUtils.clamp(0.75 + 0.45 * contactSlip + 0.045 * hSpeed, 0.75, 1.55);

    // 1. Small crisp fan of snow grains & sparkling chips scraping off the pressed nose or tail
    if (count > 0 && (distance > 0.0001 || hSpeed > 0.25)) {
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        const r0 = this.nextRand();
        const r1 = this.nextRand();
        const r2 = this.nextRand();
        const r3 = this.nextRand();

        const sideSign = r0 < 0.5 ? -1 : 1;
        const sideMag = (1.35 + 2.35 * Math.abs(r0 - 0.5) * 2) * fanBoost;
        const radMag = (0.35 + 0.75 * r3) * (toPatchLen > 0.08 ? 1 : 0);
        const carry = 0.18 + 0.16 * r2;

        const vx = riderVel.x * carry + perpX * (sideSign * sideMag) + radX * radMag;
        const vz = riderVel.z * carry + perpZ * (sideSign * sideMag) + radZ * radMag;
        const vSlope = vx * slopeX + vz * slopeZ;
        // Low crisp fan (0.62..1.34 m/s -> low spray hugging the pressed nose/tail, strictly < 1.4 m/s)
        const vUp = 0.62 + 0.72 * r1;
        this.vel.set(vx, vSlope + vUp, vz);

        const p = this.pos.lerpVectors(patch, this.last, f);
        p.y += 0.014 + 0.011 * r3;

        const isGrain = r2 < 0.56;
        const kind = isGrain ? SPRAY_KIND_GRAIN : SPRAY_KIND_CHIP;
        const radius = isGrain
          ? 0.020 + 0.024 * Math.pow(r3, 1.2)
          : 0.013 + 0.014 * r3;
        const life = isGrain ? 0.28 + 0.18 * r1 : 0.24 + 0.16 * r1;
        this.emitGrain(p, this.vel, kind * 16 + radius, life, dt * f, slopePack);
        this.diagnostics.totalScrapeGrains++;
      }
    }

    // 2. Subtle compact low snow-dust core at the scraping nose/tail so the fan reads clearly at chase distance
    const puffRate =
      (hSpeed > 1.2 || contactSlip > 0.22)
        ? (42 + 48 * Math.min(1.4, contactSlip) + 3.2 * hSpeed) *
          Math.min(1.3, pressure) *
          (this.mobilePerf ? 0.38 : 1.0)
        : 0;
    const puffWant = this.puffCarry + dt * puffRate;
    const puffCount = Math.floor(puffWant);
    this.puffCarry = puffWant - puffCount;

    for (let m = 0; m < puffCount; m++) {
      const f = (m + 0.5) / puffCount;
      const r0 = this.nextRand();
      const r1 = this.nextRand();
      const r2 = this.nextRand();

      const sideSign = m % 2 === 0 ? 1 : -1;
      const sideMag = (0.95 + 1.55 * r0) * fanBoost;
      const carry = 0.20 + 0.14 * r1;

      const vx = riderVel.x * carry + perpX * (sideSign * sideMag) + radX * (0.45 * r2);
      const vz = riderVel.z * carry + perpZ * (sideSign * sideMag) + radZ * (0.45 * r2);
      const vSlope = vx * slopeX + vz * slopeZ;
      const vUp = 0.78 + 0.68 * r1;
      this.vel.set(vx, vSlope + vUp, vz);

      const p = this.pos.lerpVectors(patch, this.last, f);
      p.y += 0.026 + 0.018 * r2;

      const radius = 0.092 + 0.036 * r0;
      const life = 0.20 + 0.13 * r2;
      this.emitMist(p, this.vel, SPRAY_KIND_SHEET_PUFF * 16 + radius, life, dt * f, slopePack);
      this.diagnostics.totalScrapePuffs++;
    }

    this.last.copy(patch);
  }
}
