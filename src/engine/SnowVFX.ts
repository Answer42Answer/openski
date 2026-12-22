import * as THREE from 'three';
import type { LiveWeatherInfo, RideStyle, TimeOfDay } from '../types';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import { CarveTracks } from './CarveTracks';
import { PressSnow } from './PressSnow';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import { createAirborneSnowUniforms, type AirborneSnowUniforms } from './SprayLighting';
import {
  PLAYER_SPRAY_CAP,
  SprayVolume,
  type RiderContactDynamics,
  type SprayDiagnostics,
} from './SprayVolume';
import { BlowingSnow } from './BlowingSnow';
import { CanopySnowfall } from './CanopySnowfall';

/**
 * Deterministic stratified particle budget.
 * Preserves fractional births across variable timesteps so 30, 60, and 120 Hz emit
 * the exact same mass of snow per metre travelled, and stratifies particle families
 * & rail lanes without random gaps or frame-rate pulsing.
 */
export class SprayBudget {
  private fraction = 0;
  private readonly balance = new Float64Array(4);
  private readonly edge = new Float64Array(8);

  public reset(): void {
    this.fraction = 0;
    this.balance.fill(0);
    this.edge.fill(0);
  }

  public grain(wake: number, fracture: number): number {
    const b = this.balance;
    b[0] += fracture;
    b[1] += 0.69 - 0.22 * wake - fracture;
    b[2] += 0.17 + 0.04 * wake;
    b[3] += 0.14 + 0.18 * wake;
    const a = b[0] > b[1] ? 0 : 1;
    const c = b[2] > b[3] ? 2 : 3;
    const pick = b[a] > b[c] ? a : c;
    b[pick]--;
    return pick;
  }

  public choose(lane: number, share: number, jitter: number): boolean {
    const w = this.edge[lane] + share;
    if (w > 0.19 + 0.62 * jitter) {
      this.edge[lane] = w - 1;
      return true;
    }
    this.edge[lane] = w;
    return false;
  }

  public take(dt: number, rate: number, mobile: boolean): number {
    const want = Math.min(PLAYER_SPRAY_CAP - 180, rate) * (mobile ? 0.38 : 1);
    const n = this.fraction + Math.max(0, dt * want);
    const count = Math.floor(n);
    this.fraction = n - count;
    return count;
  }
}

/** Share the 180 births/s NPC quota across up to 3 nearby visible guests in depth order. */
export function guestQuota(rank: number, count: number): number {
  return count === 1 ? 180 : count === 2 ? (rank === 0 ? 117 : 63) : rank === 0 ? 101 : rank === 1 ? 51 : 28;
}

/**
 * Airborne & contact snow VFX orchestrator (`SnowVFX`):
 *   - `tracks` (`CarveTracks`): ground snow ribbon & displaced banks (1 draw call)
 *   - `volume` (`SprayVolume`): 2-channel 3D ballistic contact-edge sheet + instanced layered
 *     filaments, falling/resting clumps, wind-drifted mist & NPC wakes (2 draw calls)
 *   - `blowing` (`BlowingSnow`): DEM-ridge spindrift streamers, cold clear morning diamond dust
 *     & lit weather flurries (1 draw call)
 *   - `canopy` (`CanopySnowfall`): wind-gust & rider-proximity tree bough snow bursts (0–1 draw call)
 *
 * Total draw calls in `SnowVFX.group`: <= 5 (strictly within the <= 6 draw-call budget).
 * Zero per-frame heap allocations; deterministic across 30, 60, and 120 Hz.
 */
export class SnowVFX {
  public readonly group = new THREE.Group();
  public readonly uniforms: AirborneSnowUniforms;
  public readonly tracks: CarveTracks;
  public readonly volume: SprayVolume;
  public readonly blowing: BlowingSnow;
  public readonly canopy: CanopySnowfall;

  private readonly press: PressSnow;
  private readonly budget = new SprayBudget();
  private readonly mobilePerf: boolean;
  private snowTime = 0;

  // Live rider contact & suspension state fed via zero-allocation `setRiderDynamics`
  private readonly dynamics: RiderContactDynamics = {
    load: 1,
    slip: 0,
    inclination: 0,
    press: null,
  };

  constructor(private readonly terrain: TerrainField, mobilePerf = false) {
    this.mobilePerf = mobilePerf;
    this.group.name = 'SnowVFXGroup';

    this.uniforms = createAirborneSnowUniforms(terrain.snowDepth);
    this.volume = new SprayVolume(terrain, this.uniforms, mobilePerf);
    this.blowing = new BlowingSnow(terrain, this.uniforms, mobilePerf);
    this.canopy = new CanopySnowfall(terrain, this.uniforms, mobilePerf);
    this.tracks = new CarveTracks(terrain);
    patchMaterialWithTerrainLight(this.tracks.mesh.material as THREE.Material, {
      snowDepth: terrain.snowDepth,
    });
    this.press = new PressSnow(
      (p, v, sizeAndKind, life, age, slopePack) =>
        this.volume.spawnPlayerParticle(p, v, sizeAndKind, life, age, slopePack, this.snowTime)
    );

    this.group.add(this.tracks.mesh);
    this.group.add(this.volume.sheetMesh);
    this.group.add(this.volume.particleMesh);
    this.group.add(this.blowing.mesh);
    this.group.add(this.canopy.mesh);
  }

  /** Backwards-compatible accessors used by flatland butter verification harness. */
  public get spray(): THREE.InterleavedBuffer {
    return this.volume.particles;
  }

  public get sprayCursor(): number {
    return this.volume.playerCursor;
  }

  public get diagnostics(): SprayDiagnostics {
    return this.volume.diagnostics;
  }

  /** Feed exact physics load, slip, inclination, runner flex frames & night floodlight level (0 allocs). */
  public setRiderDynamics(
    load: number,
    slip: number,
    inclination: number,
    press?: PressPose | null,
    nightFloodIntensity = 0
  ): void {
    this.dynamics.load = load;
    this.dynamics.slip = slip;
    this.dynamics.inclination = inclination;
    this.dynamics.press = press ?? null;
    this.uniforms.uFloodIntensity.value = THREE.MathUtils.clamp(nightFloodIntensity * 0.022, 0, 1.35);
  }

  public setWeather(weather: LiveWeatherInfo): void {
    this.blowing.setWeather(weather);
  }

  public expose(
    camera: THREE.PerspectiveCamera,
    height: number,
    _time: number,
    sunShadowMatrix?: THREE.Matrix4
  ): void {
    this.uniforms.uBufferHeight.value = height;
    if (sunShadowMatrix && this.terrain.snowDepth) {
      this.uniforms.uSunShadowMatrix.value.copy(sunShadowMatrix);
      this.uniforms.uHasSunShadow.value = this.uniforms.uNightFactor.value < 0.88 ? 1 : 0;
    } else {
      this.uniforms.uHasSunShadow.value = 0;
    }

    const sceneFog = this.group.parent && (this.group.parent as THREE.Scene).fog;
    if (sceneFog && (sceneFog as THREE.FogExp2).isFogExp2) {
      this.uniforms.uFogColor.value.copy((sceneFog as THREE.FogExp2).color);
      this.uniforms.uFogDensity.value = (sceneFog as THREE.FogExp2).density;
    }
    void camera;
  }

  public clearTracks(): void {
    this.budget.reset();
    this.snowTime = 0;
    this.uniforms.uSnowTime.value = 0;
    this.dynamics.load = 1;
    this.dynamics.slip = 0;
    this.dynamics.inclination = 0;
    this.volume.reset();
    this.canopy.reset();
    this.press.end(this.tracks);
    this.tracks.clear();
  }

  public breakTrack(): void {
    this.volume.breakSheet();
    this.press.end(this.tracks);
    this.tracks.break();
  }

  public setTint(
    colorHex: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    nightFactor?: number,
    tod?: TimeOfDay
  ): void {
    this.uniforms.uTintColor.value.setHex(colorHex);
    if (sunDir) this.uniforms.uSunDir.value.copy(sunDir).normalize();
    if (sunColor) this.uniforms.uSunColor.value.copy(sunColor);
    if (nightFactor !== undefined) this.uniforms.uNightFactor.value = nightFactor;
    this.blowing.setTimeOfDay(tod);
  }

  /** Cheap layered spray for up to 3 nearby visible NPC skiers/snowboarders. */
  public guestWake(
    slot: number,
    dt: number,
    pose: THREE.Matrix4,
    vx: number,
    vz: number,
    edge: number,
    board: boolean,
    count: number
  ): void {
    if (slot < 0 || slot >= 3) return;
    this.volume.emitGuestWake(
      slot,
      dt,
      pose,
      vx,
      vz,
      edge,
      board,
      guestQuota(slot, count),
      this.snowTime
    );
  }

  /** Sliding fall snow fan for knocked-down NPCs. */
  public fallSpray(
    pose: THREE.Matrix4,
    vx: number,
    vz: number,
    down: number,
    dt: number,
    side: number
  ): void {
    this.volume.emitFallSpray(pose, vx, vz, down, dt, side, this.snowTime);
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
    grinding = false,
    leftSki = -0.12,
    rightSki = 0.12,
    powderDepth = 0,
    pressContact?: THREE.Vector3
  ): void {
    const safeDt = Math.min(Math.max(0, dt), 0.05);
    this.snowTime += safeDt;
    this.uniforms.uSnowTime.value = this.snowTime;

    // Update rider 3D soft-depth capsule (leans with inclination / edgeAngle so enveloping powder clouds wrap cleanly)
    if (skiModeActive) {
      const lean = Math.abs(this.dynamics.inclination) > 1e-3 ? this.dynamics.inclination : edgeAngle * 0.72;
      const sinL = Math.sin(lean);
      const cosL = Math.cos(lean);
      const rightX = Math.cos(headingRad);
      const rightZ = -Math.sin(headingRad);
      const spineLen = 1.48;
      this.uniforms.uRiderA.value.set(riderPos.x, riderPos.y + 0.06, riderPos.z);
      this.uniforms.uRiderAxis.value.set(
        rightX * sinL * spineLen,
        cosL * spineLen,
        rightZ * sinL * spineLen
      );
      this.uniforms.uRiderInvLen2.value = 1 / (spineLen * spineLen);
      this.uniforms.uRiderActive.value = 1;
    } else {
      this.uniforms.uRiderActive.value = 0;
      this.uniforms.uFloodIntensity.value = 0;
    }

    const pressing = Boolean(pressContact) && !airborne;
    if (!pressing) {
      this.press.end(this.tracks);
    }

    if (pressing && pressContact) {
      const grains = this.budget.take(safeDt, 56 * Math.hypot(riderVel.x, riderVel.z), this.mobilePerf);
      this.press.stamp(this.terrain, this.tracks, pressContact, grains, safeDt);
      this.volume.updatePlayer(
        safeDt,
        this.snowTime,
        riderPos,
        riderVel,
        headingRad,
        edgeAngle,
        braking,
        airborne,
        landingImpact,
        style,
        skiModeActive,
        grinding,
        leftSki,
        rightSki,
        powderDepth,
        true,
        this.budget,
        this.dynamics
      );
    } else {
      this.volume.updatePlayer(
        safeDt,
        this.snowTime,
        riderPos,
        riderVel,
        headingRad,
        edgeAngle,
        braking,
        airborne,
        landingImpact,
        style,
        skiModeActive,
        grinding,
        leftSki,
        rightSki,
        powderDepth,
        false,
        this.budget,
        this.dynamics
      );

      if (skiModeActive && (!airborne || grinding)) {
        if (grinding) {
          this.tracks.break();
        } else {
          const pow = THREE.MathUtils.clamp(powderDepth, 0, 1);
          const intensity = Math.abs(edgeAngle) * 1.35 + braking * 2.8 + landingImpact * 3.4;
          this.tracks.stamp(
            riderPos,
            headingRad,
            style,
            Math.min(1, intensity + 0.35 * pow),
            edgeAngle,
            leftSki,
            rightSki,
            pow
          );
        }
      } else {
        this.tracks.break();
      }
    }

    // Reset one-frame dynamics hints if caller doesn't refresh next frame
    this.dynamics.slip = 0;

    this.volume.flush(this.snowTime);
    this.blowing.update(safeDt, cameraPos, skiModeActive ? riderPos : cameraPos);
    this.canopy.update(safeDt, this.snowTime, this.group, cameraPos, riderPos, riderVel, skiModeActive);
  }
}
