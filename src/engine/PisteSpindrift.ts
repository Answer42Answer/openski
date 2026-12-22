import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import {
  packSlopeXZ,
  pushPooledUpdateRange,
  type BufferUpdateRange,
} from './SprayLighting';

/**
 * Rolling local open-piste spindrift snake anchor manager (`PisteSpindrift`).
 *
 * Places a small pool (6 desktop / 4 mobile) of ground-hugging sinuous spindrift snakes
 * on open snow/piste within 6–34 m of the camera/rider so thin snow ribbons visibly snake
 * across the corduroy close to the ground on windy or cold days.
 *
 * - Skips dense forest & urban footprints (`sampleSplat`) so sheltered woods stay quiet.
 * - Boosts intensity subtly on convex rolls/knolls (inferred from DEM TPI).
 * - Writes directly into `BlowingSnow`'s shared `InstancedInterleavedBuffer` (0 extra draw calls).
 * - Zero per-frame heap allocations; at most 1–2 DEM probes per frame when refreshing stale snakes,
 *   and 0 probes / 0 GPU uploads when inactive.
 */

const PISTE_EVICT_SQ = 38 * 38;
const PISTE_MIN_SPACING_SQ = 8.5 * 8.5;

export class PisteSpindrift {
  /** Provenance tag for inferred open-piste wind/cold spindrift placement. */
  public static readonly PROVENANCE = 'inferred' as const;

  public readonly snakeCount: number;
  public readonly wispsPerSnake: number;
  public readonly instanceCount: number;

  // Flat Float32Array: [x, y, z, strength, slopePack] per snake
  private readonly snakeData: Float32Array;
  private scanCursor = 0;
  private readonly tmpSplat: [number, number, number, number] = [0, 0, 0, 0];
  private readonly tmpProbe = { y: 0, strength: 0, slopePack: 0 };

  constructor(
    private readonly terrain: TerrainField,
    private readonly startSlot: number,
    private readonly bandId: number,
    private readonly mobilePerf = false
  ) {
    this.snakeCount = mobilePerf ? 4 : 6;
    this.wispsPerSnake = mobilePerf ? 4 : 6;
    this.instanceCount = this.snakeCount * this.wispsPerSnake;
    this.snakeData = new Float32Array(this.snakeCount * 5);
  }

  public initBuffer(arr: Float32Array, rand: () => number): void {
    for (let s = 0; s < this.snakeCount; s++) {
      const snakeSeed = rand();
      for (let w = 0; w < this.wispsPerSnake; w++) {
        const o = (this.startSlot + s * this.wispsPerSnake + w) * 8;
        arr[o] = 0;
        arr[o + 1] = -1000;
        arr[o + 2] = 0;
        arr[o + 3] = this.bandId;
        arr[o + 4] = (w + 0.5) / this.wispsPerSnake; // staggered position along the snake
        arr[o + 5] = snakeSeed; // shared curve seed -> all wisps travel one sinuous path
        arr[o + 6] = 0;
        arr[o + 7] = packSlopeXZ(0, 0);
      }
    }
  }

  public get activeSnakeCount(): number {
    let n = 0;
    for (let s = 0; s < this.snakeCount; s++) {
      if (this.snakeData[s * 5 + 3] > 0.02) n++;
    }
    return n;
  }

  public reset(
    instBuffer: THREE.InstancedInterleavedBuffer,
    rangePool: BufferUpdateRange[]
  ): void {
    this.snakeData.fill(0);
    this.scanCursor = 0;
    const arr = instBuffer.array as Float32Array;
    for (let i = 0; i < this.instanceCount; i++) {
      arr[(this.startSlot + i) * 8 + 6] = 0;
    }
    pushPooledUpdateRange(instBuffer, rangePool, this.startSlot * 8, this.instanceCount * 8);
  }

  private sampleBaseHeight(px: number, pz: number): number {
    return this.terrain.getBaseHeight
      ? this.terrain.getBaseHeight(px, pz)
      : this.terrain.getHeight(px, pz);
  }

  /** Probe open snow suitability, exact local slope, and subtle knoll/roll boost (0 allocs). */
  private sampleOpenSnow(x: number, z: number): boolean {
    const half = (this.terrain.meta?.worldSize ?? 8400) * 0.48;
    if (Math.abs(x) > half || Math.abs(z) > half) return false;

    let openness = 1.0;
    let pisteBoost = 1.0;
    if (this.terrain.sampleSplat) {
      const sp = this.terrain.sampleSplat(x, z, this.tmpSplat);
      const pisteR = sp[0];
      const forestB = sp[2];
      const urbanA = sp[3];
      openness = (1 - 0.92 * forestB) * (1 - 0.95 * urbanA);
      if (openness < 0.35) return false;
      pisteBoost = 0.85 + 0.25 * pisteR;
    }

    const h0 = this.sampleBaseHeight(x, z);
    const eps = 3.0;
    const hE = this.sampleBaseHeight(x + eps, z);
    const hW = this.sampleBaseHeight(x - eps, z);
    const hS = this.sampleBaseHeight(x, z + eps);
    const hN = this.sampleBaseHeight(x, z - eps);

    const slopeX = THREE.MathUtils.clamp((hE - hW) / (2 * eps), -1.3, 1.3);
    const slopeZ = THREE.MathUtils.clamp((hS - hN) / (2 * eps), -1.3, 1.3);

    // Subtle boost on exposed rolls & convex terrain breaks
    const tpi = h0 - 0.25 * (hE + hW + hS + hN);
    const rollBoost = 1 + 0.35 * THREE.MathUtils.clamp(tpi * 2.5, 0, 1);

    this.tmpProbe.y = h0;
    this.tmpProbe.strength = THREE.MathUtils.clamp(0.76 * openness * pisteBoost * rollBoost, 0.25, 1.0);
    this.tmpProbe.slopePack = packSlopeXZ(slopeX, slopeZ);
    return true;
  }

  private writeSnake(
    snakeIdx: number,
    x: number,
    y: number,
    z: number,
    strength: number,
    slopePack: number,
    instBuffer: THREE.InstancedInterleavedBuffer,
    rangePool: BufferUpdateRange[]
  ): void {
    const s5 = snakeIdx * 5;
    this.snakeData[s5] = x;
    this.snakeData[s5 + 1] = y;
    this.snakeData[s5 + 2] = z;
    this.snakeData[s5 + 3] = strength;
    this.snakeData[s5 + 4] = slopePack;

    const arr = instBuffer.array as Float32Array;
    const baseInst = this.startSlot + snakeIdx * this.wispsPerSnake;
    for (let w = 0; w < this.wispsPerSnake; w++) {
      const o = (baseInst + w) * 8;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = z;
      arr[o + 6] = strength;
      arr[o + 7] = slopePack;
    }
    pushPooledUpdateRange(instBuffer, rangePool, baseInst * 8, this.wispsPerSnake * 8);
  }

  /**
   * Maintain rolling local open-piste spindrift snakes around the camera/rider.
   * Returns the highest active snake index (0..snakeCount-1), or -1 if none active.
   */
  public update(
    cameraPos: THREE.Vector3,
    focusPos: THREE.Vector3,
    instBuffer: THREE.InstancedInterleavedBuffer,
    rangePool: BufferUpdateRange[]
  ): number {
    let highestActive = -1;
    let emptySlot = -1;

    // 1. Evict stale snakes outside the local 38 m rolling bubble
    for (let s = 0; s < this.snakeCount; s++) {
      const s5 = s * 5;
      if (this.snakeData[s5 + 3] <= 0.01) {
        if (emptySlot < 0) emptySlot = s;
        continue;
      }
      const dx = this.snakeData[s5] - cameraPos.x;
      const dz = this.snakeData[s5 + 2] - cameraPos.z;
      if (dx * dx + dz * dz > PISTE_EVICT_SQ) {
        this.writeSnake(s, 0, -1000, 0, 0, 0, instBuffer, rangePool);
        if (emptySlot < 0) emptySlot = s;
      } else {
        highestActive = s;
      }
    }

    // 2. Refresh at most 1–2 empty slots per frame (0 DEM probes once the rolling pool is full!)
    if (emptySlot >= 0) {
      // Bias slightly ahead of camera toward focusPos (rider / look corridor)
      let fwdX = focusPos.x - cameraPos.x;
      let fwdZ = focusPos.z - cameraPos.z;
      const fwdLen = Math.hypot(fwdX, fwdZ);
      if (fwdLen > 0.5) {
        fwdX /= fwdLen;
        fwdZ /= fwdLen;
      } else {
        fwdX = 0;
        fwdZ = -1;
      }
      const centerX = focusPos.x + fwdX * 10;
      const centerZ = focusPos.z + fwdZ * 10;

      const maxProbes = this.mobilePerf ? 2 : 3;
      for (let p = 0; p < maxProbes && emptySlot >= 0; p++) {
        const k = this.scanCursor++;
        const radialFrac = (((k * 0.61803398875) % 1) + 1) % 1;
        const radius = 5.5 + 23.0 * Math.sqrt(radialFrac);
        const theta = k * 2.399963229728653;
        const cx = centerX + Math.cos(theta) * radius;
        const cz = centerZ + Math.sin(theta) * radius;

        const dCamX = cx - cameraPos.x;
        const dCamZ = cz - cameraPos.z;
        if (dCamX * dCamX + dCamZ * dCamZ > PISTE_EVICT_SQ * 0.85) continue;

        let tooClose = false;
        for (let s = 0; s < this.snakeCount; s++) {
          const s5 = s * 5;
          if (this.snakeData[s5 + 3] <= 0.01) continue;
          const dx = this.snakeData[s5] - cx;
          const dz = this.snakeData[s5 + 2] - cz;
          if (dx * dx + dz * dz < PISTE_MIN_SPACING_SQ) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        if (!this.sampleOpenSnow(cx, cz)) continue;

        this.writeSnake(
          emptySlot,
          cx,
          this.tmpProbe.y,
          cz,
          this.tmpProbe.strength,
          this.tmpProbe.slopePack,
          instBuffer,
          rangePool
        );
        if (emptySlot > highestActive) highestActive = emptySlot;

        // Find next empty slot if any
        emptySlot = -1;
        for (let s = 0; s < this.snakeCount; s++) {
          if (this.snakeData[s * 5 + 3] <= 0.01) {
            emptySlot = s;
            break;
          }
        }
      }
    }

    return highestActive;
  }
}
