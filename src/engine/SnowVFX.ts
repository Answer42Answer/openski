import * as THREE from 'three';
import type { LiveWeatherInfo, RideStyle, TimeOfDay } from '../types';
import type { TerrainField } from './TerrainField';
import type { PressPose } from './PressPose';
import { CarveTracks } from './CarveTracks';
import {
  PressSnow,
  type ButterSnowContact,
  type PressContactInput,
  type PressSnowDiagnostics,
} from './PressSnow';
import { patchMaterialWithTerrainLight } from './TerrainLighting';

export type { ButterSnowContact, PressContactInput, PressSnowDiagnostics };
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
 *   - `tracks` (`CarveTracks`): ground snow tracks & displaced banks (1 draw call)
 *   - `volume` (`SprayVolume`): discrete 2–12 cm grains/clumps + 20–60 cm pale mist puffs (0–2 draw calls)
 *   - `blowing` (`BlowingSnow`): DEM-ridge spindrift, morning diamond dust & weather flurries (0–1 draw call)
 *   - `canopy` (`CanopySnowfall`): wind-gust & rider-pass tree bough snow shedding (0–1 draw call)
 *
 * Total draw calls in `SnowVFX.group`: <= 5 (0–3 active in typical runs).
 * Pre-compiles shaders & pre-allocates GPU buffers during loading via `beginWarmup`/`endWarmup`.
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
  private savedTracksDrawCount = 0;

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
        this.volume.spawnPlayerParticle(p, v, sizeAndKind, life, age, slopePack, this.snowTime),
      (p, v, sizeAndKind, life, age, slopePack) =>
        this.volume.spawnPlayerMist(p, v, sizeAndKind, life, age, slopePack, this.snowTime),
      mobilePerf
    );

    this.group.add(this.tracks.mesh);
    this.group.add(this.volume.mistMesh);
    this.group.add(this.volume.grainMesh);
    this.group.add(this.blowing.mesh);
    this.group.add(this.canopy.mesh);
  }

  /** Backwards-compatible accessors used by flatland butter verification harness. */
  public get spray(): THREE.InstancedInterleavedBuffer {
    return this.volume.particles;
  }

  public get sprayCursor(): number {
    return this.volume.playerCursor;
  }

  public get diagnostics(): SprayDiagnostics {
    return this.volume.diagnostics;
  }

  public get pressDiagnostics(): PressSnowDiagnostics {
    return this.press.diagnostics;
  }

  /**
   * Pre-upload the sprite atlas, pre-allocate all GPU instance VBOs, and enable a 1-instance
   * degenerate draw on every VFX mesh so loading warmup compiles every WebGL2/Metal PSO upfront
   * (eliminating 55–60 ms first-use shader compile stalls during gameplay).
   */
  public beginWarmup(renderer?: THREE.WebGLRenderer): void {
    if (renderer) {
      renderer.initTexture(this.uniforms.uSnowAtlas.value);
    }
    this.volume.beginWarmup();
    this.blowing.beginWarmup();
    this.canopy.beginWarmup();
    this.savedTracksDrawCount = this.tracks.mesh.geometry.drawRange.count;
    if (this.savedTracksDrawCount === 0) {
      this.tracks.mesh.geometry.setDrawRange(0, 3);
    }
  }

  public endWarmup(): void {
    this.volume.endWarmup();
    this.blowing.endWarmup();
    this.canopy.endWarmup();
    if (this.savedTracksDrawCount === 0) {
      this.tracks.mesh.geometry.setDrawRange(0, 0);
    }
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
    sunShadowMatrix?: THREE.Matrix4,
    sunLight?: THREE.DirectionalLight,
    hemiLight?: THREE.HemisphereLight
  ): void {
    this.uniforms.uBufferHeight.value = height;
    if (sunShadowMatrix && this.terrain.snowDepth) {
      this.uniforms.uSunShadowMatrix.value.copy(sunShadowMatrix);
      this.uniforms.uHasSunShadow.value = this.uniforms.uNightFactor.value < 0.88 ? 1 : 0;
    } else {
      this.uniforms.uHasSunShadow.value = 0;
    }

    if (sunLight) {
      this.uniforms.uSunColor.value.copy(sunLight.color);
      this.uniforms.uSunIntensity.value = sunLight.intensity;
    }
    if (hemiLight) {
      this.uniforms.uHemiSky.value.copy(hemiLight.color);
      this.uniforms.uHemiGround.value.copy(hemiLight.groundColor);
      this.uniforms.uHemiIntensity.value = hemiLight.intensity;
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
    this.press.reset();
    this.press.end(this.tracks);
    this.tracks.clear();
  }

  public breakTrack(): void {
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
    if (tod === 'morning') {
      this.uniforms.uSunIntensity.value = 8.4;
      this.uniforms.uHemiSky.value.setHex(0x9aafcd);
      this.uniforms.uHemiGround.value.setHex(0xd2c4b5);
      this.uniforms.uHemiIntensity.value = 1.47;
    } else if (tod === 'noon') {
      this.uniforms.uSunIntensity.value = 9.6;
      this.uniforms.uHemiSky.value.setHex(0x90adda);
      this.uniforms.uHemiGround.value.setHex(0xd6e1ee);
      this.uniforms.uHemiIntensity.value = 1.69;
    } else if (tod === 'sunset') {
      this.uniforms.uSunIntensity.value = 6.6;
      this.uniforms.uHemiSky.value.setHex(0x8ca4ca);
      this.uniforms.uHemiGround.value.setHex(0xdda37e);
      this.uniforms.uHemiIntensity.value = 1.69;
    } else if (tod === 'night') {
      this.uniforms.uSunIntensity.value = 0.62;
      this.uniforms.uHemiSky.value.setHex(0x1a3158);
      this.uniforms.uHemiGround.value.setHex(0x0d172a);
      this.uniforms.uHemiIntensity.value = 0.42;
    }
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

  /** Sliding fall snow burst for knocked-down NPCs. */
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

  private takePressGrains = (rate: number): number =>
    this.budget.take(this.lastSafeDt, rate, this.mobilePerf);
  private lastSafeDt = 0;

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
    pressContact?: PressContactInput
  ): void {
    const safeDt = Math.min(Math.max(0, dt), 0.05);
    this.lastSafeDt = safeDt;
    this.snowTime += safeDt;
    this.uniforms.uSnowTime.value = this.snowTime;

    if (skiModeActive) {
      this.uniforms.uRiderPos.value.copy(riderPos);
    } else {
      this.uniforms.uFloodIntensity.value = 0;
    }

    const pressing = this.press.step(
      this.terrain,
      this.tracks,
      skiModeActive && !grinding ? pressContact : undefined,
      riderPos,
      riderVel,
      airborne,
      this.dynamics.load,
      this.dynamics.slip,
      this.dynamics.press,
      this.takePressGrains,
      safeDt
    );

    if (pressing) {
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

    this.dynamics.slip = 0;

    this.volume.flush(this.snowTime);
    this.blowing.update(safeDt, cameraPos, skiModeActive ? riderPos : cameraPos);
    this.canopy.update(safeDt, this.snowTime, this.group, cameraPos, riderPos, riderVel, skiModeActive);
  }
}
