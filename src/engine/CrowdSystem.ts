import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CrowdLevel, LandmarkData, LiftData, TrailData } from '../types';
import type { TerrainField } from './TerrainField';
import { assetUrl } from '../utils/assetUrl';
import { loadGltfWithProgress } from '../utils/assetLoader';

interface ActiveSkierAgent {
  curve: THREE.CatmullRomCurve3;
  trailLen: number;
  trailWidth: number;
  t: number;
  speed: number;
  weaveAmp: number;
  weaveFreq: number;
  phase: number;
  isSnowboard: boolean;
  jacketColor: THREE.Color;
  // Live world state for real skier-to-skier collisions
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vz: number;
  knockedTimer: number;
  knockedYaw: number;
  hitCooldown: number;
}

interface PrepSkierAgent {
  wx: number;
  wy: number;
  wz: number;
  baseYaw: number;
  idlePhase: number;
  zone: 'summit' | 'trailhead' | 'lift_queue';
  isSnowboard: boolean;
  jacketColor: THREE.Color;
  knockedTimer: number;
  knockedDirX: number;
  knockedDirZ: number;
  hitCooldown: number;
}

const ALPINE_JACKETS = [
  0xdc2626, // Alpine red
  0x0284c7, // Glacier blue
  0xea580c, // Mountain orange
  0x059669, // Spruce green
  0xca8a04, // Gold ochre
  0xf1f5f9, // Glacier white
  0x4f46e5, // Deep cobalt
  0xbe123c, // Racing crimson
  0x0d9488, // Nordic teal
  0x334155, // Slate matte
];

interface InstancedMultiPrim {
  jacketMesh: THREE.InstancedMesh | null;
  darkMeshes: THREE.InstancedMesh[];
}

export interface SkierCollisionResult {
  collided: boolean;
  impactSpeed: number;
  isPrepSkier: boolean;
}

/**
 * Realistic Jiangjunshan Multi-Zone Crowd & Collision System (GPU-Instanced, ~8 Draw Calls!)
 * - Up to 160 active carving skiers/snowboarders weighted by real Jiangjunshan trail popularity
 * - Up to 80 stationary/prepping skiers at Guangmingding summit deck, trailhead staging areas & lift queues
 * - Real momentum-transfer skier-to-skier collision physics (bump deflection, NPC knockdown slide & recovery)
 */
export class CrowdSystem {
  public group = new THREE.Group();
  private skiInst: InstancedMultiPrim = { jacketMesh: null, darkMeshes: [] };
  private boardInst: InstancedMultiPrim = { jacketMesh: null, darkMeshes: [] };

  private activeSki: ActiveSkierAgent[] = [];
  private activeBoard: ActiveSkierAgent[] = [];
  private prepSki: PrepSkierAgent[] = [];
  private prepBoard: PrepSkierAgent[] = [];

  private readonly maxActivePerType = 80; // 160 total active carving skiers/boarders
  private readonly maxPrepPerType = 40;   // 80 total summit/trailhead/lift-queue prepping skiers
  private readonly maxInstPerType = 120;  // 240 total sculpted humans!

  private targetActivePerType = 28;
  private targetPrepPerType = 14;

  private dummy = new THREE.Object3D();
  private loader = new GLTFLoader();
  private ready = false;

  constructor(private terrain: TerrainField, private mobilePerf = false) {}

  private buildInstancedGroup(scene: THREE.Group, maxCount: number): InstancedMultiPrim {
    const result: InstancedMultiPrim = { jacketMesh: null, darkMeshes: [] };
    scene.updateMatrixWorld(true);
    scene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const m = child as THREE.Mesh;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      const inst = new THREE.InstancedMesh(m.geometry, mat, maxCount);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      this.group.add(inst);

      if (mat.name.includes('Jacket')) {
        result.jacketMesh = inst;
      } else {
        result.darkMeshes.push(inst);
      }
    });
    return result;
  }

  public async init(trails: TrailData[], lifts: LiftData[] = [], landmarks: LandmarkData[] = []): Promise<void> {
    const [skiGltf, boardGltf] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/npc_ski.glb'), 152_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/npc_snowboard.glb'), 146_000),
    ]);

    this.skiInst = this.buildInstancedGroup(skiGltf.scene, this.maxInstPerType);
    this.boardInst = this.buildInstancedGroup(boardGltf.scene, this.maxInstPerType);

    const validTrails = trails.filter(
      (t) => (t.pisteType === 'downhill' || t.pisteType === 'snow_park') && t.points.length >= 4 && t.length > 320
    );
    if (validTrails.length === 0) return;

    // Prioritize flagship Jiangjunshan runs (金光大道, 银光大道, 云海大道, 阳光大道, 心流PARK) like real visitor traffic!
    const sorted = [...validTrails].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    const curves = sorted.map((t) => ({
      trail: t,
      curve: new THREE.CatmullRomCurve3(t.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))),
    }));

    const makeActive = (isBoard: boolean): ActiveSkierAgent[] => {
      const list: ActiveSkierAgent[] = [];
      for (let i = 0; i < this.maxActivePerType; i++) {
        // ~65% traffic on flagship runs, ~35% distributed across secondary runs
        const pickIdx = i < 52 ? i % Math.min(8, curves.length) : i % curves.length;
        const { trail, curve } = curves[pickIdx];
        const isBeginner = trail.difficulty === 'novice' || trail.difficulty === 'easy';
        const speed = isBeginner ? 6.2 + Math.random() * 3.8 : 10.2 + Math.random() * 9.0;
        const col = new THREE.Color(ALPINE_JACKETS[(i + (isBoard ? 3 : 0)) % ALPINE_JACKETS.length]);

        list.push({
          curve,
          trailLen: Math.max(100, trail.length),
          trailWidth: trail.width,
          t: 0.04 + Math.random() * 0.92,
          speed,
          weaveAmp: Math.min(10.5, trail.width * (0.14 + Math.random() * 0.22)),
          weaveFreq: 1.0 + Math.random() * 1.35,
          phase: Math.random() * Math.PI * 2,
          isSnowboard: isBoard,
          jacketColor: col,
          wx: 0,
          wy: 0,
          wz: 0,
          vx: 0,
          vz: 0,
          knockedTimer: 0,
          knockedYaw: 0,
          hitCooldown: 0,
        });
      }
      return list;
    };

    // Build realistic stationary/prepping skier clusters at Summit Guangmingding, Trailhead Prep Zones & Lift Base Queues!
    const prepSpots: { x: number; z: number; yaw: number; zone: PrepSkierAgent['zone'] }[] = [];

    // 1) Summit Guangmingding Lounge & Top Prep Staging Plaza
    const summitLm = landmarks.find((l) => l.kind === 'summit_lodge');
    if (summitLm) {
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2 + Math.random() * 0.3;
        const rad = 11 + Math.random() * 24;
        prepSpots.push({
          x: summitLm.pos[0] + Math.cos(ang) * rad,
          z: summitLm.pos[2] + Math.sin(ang) * rad,
          yaw: Math.random() * Math.PI * 2,
          zone: 'summit',
        });
      }
    }

    // 2) Trailhead Strapping-In & Staging Flanks (standing off to the left/right edges ~5–11m from centerline so they look real!)
    const stagingTrails = sorted.slice(0, Math.min(8, sorted.length));
    for (const tr of stagingTrails) {
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      for (let k = 0; k < 4; k++) {
        const pt = curve.getPointAt(0.015 + k * 0.012);
        const tan = curve.getTangentAt(0.015 + k * 0.012);
        const sideX = -tan.z;
        const sideZ = tan.x;
        const sLen = Math.max(0.01, Math.hypot(sideX, sideZ));
        const lr = k % 2 === 0 ? 1 : -1;
        const lat = (9.5 + Math.random() * 5.0) * lr;
        prepSpots.push({
          x: pt.x + (sideX / sLen) * lat,
          z: pt.z + (sideZ / sLen) * lat,
          yaw: Math.atan2(-tan.x, -tan.z) + (Math.random() - 0.5) * 0.7,
          zone: 'trailhead',
        });
      }
    }

    // 3) Lift Base Terminal Queues (3索, 2索, 5索, 6索, 7索, 1索)
    const majorLifts = lifts.filter((l) => l.type !== 'magic_carpet' && l.pylons.length >= 2);
    for (const lf of majorLifts) {
      const p0 = lf.pylons[0];
      const p1 = lf.pylons[1];
      const dx = p1[0] - p0[0];
      const dz = p1[2] - p0[2];
      const len = Math.max(1, Math.hypot(dx, dz));
      const fx = dx / len;
      const fz = dz / len;
      const rx = -fz;
      const rz = fx;
      for (let q = 0; q < 5; q++) {
        const back = 7.5 + q * 2.4 + Math.random() * 0.6;
        const lane = ((q % 2) - 0.5) * 2.2 + (Math.random() - 0.5) * 0.6;
        prepSpots.push({
          x: p0[0] - fx * back + rx * lane,
          z: p0[2] - fz * back + rz * lane,
          yaw: Math.atan2(-fx, -fz) + (Math.random() - 0.5) * 0.3,
          zone: 'lift_queue',
        });
      }
    }

    const makePrep = (isBoard: boolean): PrepSkierAgent[] => {
      const list: PrepSkierAgent[] = [];
      for (let i = 0; i < this.maxPrepPerType; i++) {
        const sp = prepSpots[(i * 2 + (isBoard ? 1 : 0)) % Math.max(1, prepSpots.length)];
        const wx = sp ? sp.x : 1260 + (Math.random() - 0.5) * 30;
        const wz = sp ? sp.z : 175 + (Math.random() - 0.5) * 30;
        const wy = this.terrain.getHeight(wx, wz);
        const col = new THREE.Color(ALPINE_JACKETS[(i + (isBoard ? 6 : 2)) % ALPINE_JACKETS.length]);
        list.push({
          wx,
          wy,
          wz,
          baseYaw: sp ? sp.yaw : Math.random() * Math.PI * 2,
          idlePhase: Math.random() * Math.PI * 2,
          zone: sp ? sp.zone : 'summit',
          isSnowboard: isBoard,
          jacketColor: col,
          knockedTimer: 0,
          knockedDirX: 0,
          knockedDirZ: 0,
          hitCooldown: 0,
        });
      }
      return list;
    };

    this.activeSki = makeActive(false);
    this.activeBoard = makeActive(true);
    this.prepSki = makePrep(false);
    this.prepBoard = makePrep(true);
    this.ready = true;
    this.setDynamicCounts(56, 28);
  }

  /** Set rendered active & prep NPC totals directly from the live Jiangjunshan crowd flow report! */
  public setDynamicCounts(totalActive: number, totalPrep: number): void {
    const scale = this.mobilePerf ? 0.38 : 1.0;
    this.targetActivePerType = Math.min(this.maxActivePerType, Math.max(0, Math.round(totalActive * 0.5 * scale)));
    this.targetPrepPerType = Math.min(this.maxPrepPerType, Math.max(0, Math.round(totalPrep * 0.5 * scale)));
    this.syncInstanceCounts();
  }

  public setLevel(level: CrowdLevel): void {
    if (level === 'empty') this.setDynamicCounts(14, 8);
    else if (level === 'normal' || level === 'auto') this.setDynamicCounts(58, 28);
    else if (level === 'peak') this.setDynamicCounts(112, 54);
    else this.setDynamicCounts(160, 80); // holiday peak!
  }

  private syncInstanceCounts(): void {
    const totalPerType = this.targetActivePerType + this.targetPrepPerType;
    const apply = (grp: InstancedMultiPrim, activeArr: ActiveSkierAgent[], prepArr: PrepSkierAgent[]) => {
      if (grp.jacketMesh) {
        grp.jacketMesh.count = totalPerType;
        for (let i = 0; i < this.targetActivePerType; i++) {
          grp.jacketMesh.setColorAt(i, activeArr[i].jacketColor);
        }
        for (let j = 0; j < this.targetPrepPerType; j++) {
          grp.jacketMesh.setColorAt(this.targetActivePerType + j, prepArr[j].jacketColor);
        }
        if (grp.jacketMesh.instanceColor) grp.jacketMesh.instanceColor.needsUpdate = true;
      }
      grp.darkMeshes.forEach((m) => (m.count = totalPerType));
    };
    if (!this.ready) return;
    apply(this.skiInst, this.activeSki, this.prepSki);
    apply(this.boardInst, this.activeBoard, this.prepBoard);
    this.group.visible = totalPerType > 0;
  }

  /**
   * Real Skier-to-Skier Momentum Collision Solver (Active Slope Riders + Summit/Trailhead/Queue Prepping Skiers!)
   */
  public resolvePlayerCollision(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    airborneHeight: number
  ): SkierCollisionResult {
    const res: SkierCollisionResult = { collided: false, impactSpeed: 0, isPrepSkier: false };
    if (!this.ready || airborneHeight > 1.85) return res;

    const minDist = 1.18;
    const minDist2 = minDist * minDist;

    const testActive = (list: ActiveSkierAgent[]) => {
      for (let i = 0; i < this.targetActivePerType; i++) {
        const a = list[i];
        if (a.hitCooldown > 0) continue;
        const dx = pos.x - a.wx;
        const dz = pos.z - a.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist2 && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          // Push player cleanly outside NPC capsule
          pos.x = a.wx + nx * (minDist + 0.06);
          pos.z = a.wz + nz * (minDist + 0.06);

          const relVx = vel.x - a.vx;
          const relVz = vel.z - a.vz;
          const vn = relVx * nx + relVz * nz;
          const impact = Math.max(2.5, Math.abs(vn));

          // Momentum deflection
          if (vn < 0) {
            vel.x -= nx * vn * 0.92;
            vel.z -= nz * vn * 0.92;
          } else {
            vel.x += nx * 3.0;
            vel.z += nz * 3.0;
          }
          vel.x *= 0.76;
          vel.z *= 0.76;

          // Knock NPC tumbling onto the snow!
          a.knockedTimer = 3.2;
          a.knockedYaw = Math.atan2(-nx, -nz);
          a.hitCooldown = 0.85;

          res.collided = true;
          res.impactSpeed = Math.max(res.impactSpeed, impact);
          res.isPrepSkier = false;
        }
      }
    };

    const testPrep = (list: PrepSkierAgent[]) => {
      for (let i = 0; i < this.targetPrepPerType; i++) {
        const p = list[i];
        if (p.hitCooldown > 0) continue;
        const dx = pos.x - p.wx;
        const dz = pos.z - p.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist2 && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          pos.x = p.wx + nx * (minDist + 0.06);
          pos.z = p.wz + nz * (minDist + 0.06);

          const vn = vel.x * nx + vel.z * nz;
          const impact = Math.max(2.5, Math.hypot(vel.x, vel.z));
          if (vn < 0) {
            vel.x -= nx * vn * 1.05;
            vel.z -= nz * vn * 1.05;
          }
          vel.x *= 0.70;
          vel.z *= 0.70;

          p.knockedTimer = 3.4;
          p.knockedDirX = -nx;
          p.knockedDirZ = -nz;
          p.hitCooldown = 0.9;

          res.collided = true;
          res.impactSpeed = Math.max(res.impactSpeed, impact);
          res.isPrepSkier = true;
        }
      }
    };

    testActive(this.activeSki);
    testActive(this.activeBoard);
    testPrep(this.prepSki);
    testPrep(this.prepBoard);
    return res;
  }

  private updatePool(
    activeArr: ActiveSkierAgent[],
    prepArr: PrepSkierAgent[],
    grp: InstancedMultiPrim,
    dt: number,
    elapsed: number
  ): void {
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();
    const normal = new THREE.Vector3();

    // 1) Active Carving Riders
    for (let i = 0; i < this.targetActivePerType; i++) {
      const a = activeArr[i];
      if (a.hitCooldown > 0) a.hitCooldown = Math.max(0, a.hitCooldown - dt);

      if (a.knockedTimer > 0) {
        a.knockedTimer = Math.max(0, a.knockedTimer - dt);
        // Slide gently downhill while lying on snow, then smoothly stand back up in final 0.8s!
        const slideFactor = Math.min(1, a.knockedTimer / 2.2);
        a.t += (a.speed * 0.25 * slideFactor * dt) / a.trailLen;
        if (a.t >= 0.985) a.t = 0.02;
        a.curve.getPointAt(a.t, pt);
        a.wx = THREE.MathUtils.lerp(a.wx, pt.x, dt * 1.2);
        a.wz = THREE.MathUtils.lerp(a.wz, pt.z, dt * 1.2);
        a.wy = this.terrain.getHeight(a.wx, a.wz);
        a.vx = 0;
        a.vz = 0;

        const standUp = a.knockedTimer < 0.8 ? 1.0 - a.knockedTimer / 0.8 : 0.0;
        const lieTilt = THREE.MathUtils.lerp(1.32, 0.0, standUp);
        this.dummy.position.set(a.wx, a.wy + (1 - standUp) * 0.12, a.wz);
        this.dummy.rotation.order = 'YXZ';
        this.dummy.rotation.set(0, a.knockedYaw, lieTilt);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
      } else {
        a.t += (a.speed * dt) / a.trailLen;
        if (a.t >= 0.985) a.t = 0.015;

        a.curve.getPointAt(a.t, pt);
        a.curve.getTangentAt(a.t, tan);
        side.set(-tan.z, 0, tan.x).normalize();

        const weave = Math.sin(elapsed * a.weaveFreq + a.phase);
        const weaveDeriv = Math.cos(elapsed * a.weaveFreq + a.phase);
        const wx = pt.x + side.x * weave * a.weaveAmp;
        const wz = pt.z + side.z * weave * a.weaveAmp;
        const wy = this.terrain.getHeight(wx, wz);
        this.terrain.getNormal(wx, wz, normal);

        const travelX = tan.x + side.x * weaveDeriv * 0.42;
        const travelZ = tan.z + side.z * weaveDeriv * 0.42;
        const tLen = Math.max(0.01, Math.hypot(travelX, travelZ));
        a.wx = wx;
        a.wy = wy;
        a.wz = wz;
        a.vx = (travelX / tLen) * a.speed;
        a.vz = (travelZ / tLen) * a.speed;

        const yaw = Math.atan2(-travelX, -travelZ);
        const slopePitch = Math.acos(THREE.MathUtils.clamp(normal.y, 0, 1)) * 0.72;
        const carveBank = -weaveDeriv * 0.36;

        this.dummy.position.set(wx, wy, wz);
        this.dummy.rotation.order = 'YXZ';
        this.dummy.rotation.set(-slopePitch, yaw, carveBank);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
      }

      if (grp.jacketMesh) grp.jacketMesh.setMatrixAt(i, this.dummy.matrix);
      for (let d = 0; d < grp.darkMeshes.length; d++) {
        grp.darkMeshes[d].setMatrixAt(i, this.dummy.matrix);
      }
    }

    // 2) Stationary / Prepping Skiers (Summit Deck, Trailhead Strapping-In, Lift Queues)
    for (let j = 0; j < this.targetPrepPerType; j++) {
      const p = prepArr[j];
      if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);

      const slot = this.targetActivePerType + j;
      if (p.knockedTimer > 0) {
        p.knockedTimer = Math.max(0, p.knockedTimer - dt);
        const standUp = p.knockedTimer < 0.9 ? 1.0 - p.knockedTimer / 0.9 : 0.0;
        const lieTilt = THREE.MathUtils.lerp(1.28, 0.0, standUp);
        const slideD = Math.min(1, p.knockedTimer / 2.6) * 0.85;
        const sx = p.wx + p.knockedDirX * slideD;
        const sz = p.wz + p.knockedDirZ * slideD;
        const sy = this.terrain.getHeight(sx, sz);

        this.dummy.position.set(sx, sy + (1 - standUp) * 0.12, sz);
        this.dummy.rotation.order = 'YXZ';
        this.dummy.rotation.set(0, p.baseYaw, lieTilt);
      } else {
        // Gentle idle weight-shift / looking around / strapping-in motion
        const sway = Math.sin(elapsed * 1.4 + p.idlePhase) * 0.045;
        const lookTurn = Math.sin(elapsed * 0.55 + p.idlePhase * 1.7) * 0.22;
        this.dummy.position.set(p.wx, p.wy, p.wz);
        this.dummy.rotation.order = 'YXZ';
        this.dummy.rotation.set(0, p.baseYaw + lookTurn, sway);
      }
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();

      if (grp.jacketMesh) grp.jacketMesh.setMatrixAt(slot, this.dummy.matrix);
      for (let d = 0; d < grp.darkMeshes.length; d++) {
        grp.darkMeshes[d].setMatrixAt(slot, this.dummy.matrix);
      }
    }

    if (grp.jacketMesh) grp.jacketMesh.instanceMatrix.needsUpdate = true;
    grp.darkMeshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  }

  private mobileStepAcc = 0;
  private mobileFrameToggle = false;

  public update(dt: number, elapsed: number, runScheduledStep?: boolean): void {
    if (!this.ready || this.targetActivePerType + this.targetPrepPerType === 0) return;
    let stepDt = dt;
    if (this.mobilePerf) {
      this.mobileStepAcc += dt;
      if (runScheduledStep !== undefined) {
        if (!runScheduledStep) return;
      } else {
        this.mobileFrameToggle = !this.mobileFrameToggle;
        if (this.mobileFrameToggle) return;
      }
      stepDt = this.mobileStepAcc;
      this.mobileStepAcc = 0;
    }
    this.updatePool(this.activeSki, this.prepSki, this.skiInst, stepDt, elapsed);
    this.updatePool(this.activeBoard, this.prepBoard, this.boardInst, stepDt, elapsed);
  }
}
