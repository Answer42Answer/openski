import * as THREE from 'three';
import { samplePisteSide } from './PisteEdges';
import { surfaceLoad } from './EdgeContact';
import type { RideStyle, SkiTelemetry, StanceMode, TechniqueMode, TrailData, TrickBanner } from '../types';
import type { TerrainField } from './TerrainField';
import type { TerrainParkSystem, RailFeature } from './TerrainParkSystem';
import type { CollisionWorld } from './CollisionWorld';
import type { SkierCollisionResult } from './CrowdSystem';
import type { SkiJumpHill, SkiJumpSystem } from './SkiJumpSystem';

export interface ControlInput {
  left: boolean;
  right: boolean;
  analogSteer?: number;    // Mobile virtual joystick continuous steer (-1 right .. +1 left)
  analogThrottle?: number; // Mobile virtual joystick continuous vertical (-1 brake .. +1 tuck)
  tuck: boolean;      // W / Up: Aero Tuck sprint on snow, Upright Aero-Tuck Dive in air (NEVER flips by accident!)
  brake: boolean;     // S / Down: Carve/Wedge Brake on snow, Spread-Eagle Air Brake in air (NEVER flips by accident!)
  shiftMod?: boolean; // Left/Right Shift: Hold Shift + W/S in air for Frontflip / Backflip!
  flipFwd?: boolean;  // Z: Dedicated single-key Frontflip in air!
  flipBack?: boolean; // X: Dedicated single-key Backflip in air!
  jump: boolean;      // Space: Charge Ollie -> Release to jump!
  trick: boolean;     // Q / C: Ground Butter Press/360 Spin on snow, 4 Pro Grabs in air!
}

export class SkiPhysics {
  public pos = new THREE.Vector3();
  public vel = new THREE.Vector3();
  public headingRad = 0;
  public edgeAngle = 0;
  public airborne = false;
  public airTime = 0;
  public landingImpact = 0;
  public style: RideStyle = 'snowboard';
  public preferredStance: StanceMode = 'regular';
  public ridingSwitch = false;
  public technique: TechniqueMode = 'carve';
  public autoCruise = false;

  // Trick & Freestyle State (Steep-inspired!)
  public airFlipPitch = 0;
  public airSpinYaw = 0;
  public grabbing = false;
  public grabVariant: 0 | 1 | 2 | 3 = 0;
  public grinding = false;
  public buttering = 0;
  public butterSpinYaw = 0;
  public butterVariant: 0 | 1 | 2 | 3 = 0;
  public butterProgress = 0;
  public butterDir: 1 | -1 = 1;
  public ollieCharge = 0;
  public wipedOut = false;
  public wipeoutTime = 0;

  private activeRail: RailFeature | null = null;
  private railCooldown = 0;
  private prevJumpHeld = false;
  private airStartY = 0;
  private airTotalSpinDeg = 0;
  private airTotalFlipDeg = 0;
  private airFlipSignedDeg = 0;
  private airGrabTime = 0;
  private poleElapsed = 0;
  private grindTime = 0;
  private butterSpinActive = false;
  private butterSpinDir: 1 | -1 = 1;
  private butterEntryTag = '顺势平花';
  private lastNeutralButterDir: 1 | -1 = -1;
  private butterChainCount = 0;
  private butterCooldown = 0;

  // Scoring & Banner Feed
  private totalScore = 0;
  private comboMultiplier = 1;
  private comboDecayTimer = 0;
  private bannerSeq = 1;
  private lastBanner: TrickBanner | null = null;
  private bannerTimer = 0;

  // Run stats
  private startElevationM = 1300;
  private totalDistanceM = 0;
  private activeTrail: TrailData | null = null;
  private allTrails: TrailData[] = [];
  private resortShortName = '雪场';
  private liftTerminals: { x: number; z: number }[] = [];
  private trailGrid = new Map<string, { trail: TrailData; x: number; z: number }[]>();
  private readonly trailGridCell = 96;
  private cruiseIndex = 0;
  private cruisePhase = 0;
  public lastSlopeChangeRate = 0;
  public airHeight = 0;
  /** Smooth 0..1 deep off-piste powder factor (0 = groomed corduroy piste, 1 = deep fluffy backcountry snowpack) */
  public powderDepth = 0;
  private normalTmp = new THREE.Vector3(0, 1, 0);
  private gravity = 13.6; // Crisp realistic alpine gravity (eliminates floaty moon jumps!)
  private crowdCollider: ((pos: THREE.Vector3, vel: THREE.Vector3, airH: number) => SkierCollisionResult) | null = null;
  private skiJumps: SkiJumpSystem | null = null;
  private onJumpInrun: SkiJumpHill | null = null;
  private jumpFlightHill: SkiJumpHill | null = null;
  private halfpipeAir = false;
  private jumpFlightDistM = 0;
  private lastJumpLandingDistM = 0;
  private carveHoldSec = 0;
  private carveActiveSign = 0;
  private carveChain = 0;
  private carveDecaySec = 0;
  private weatherPowderDrag = 0;
  private weatherWindX = 0;
  private weatherWindZ = 0;

  constructor(
    private terrain: TerrainField,
    private park: TerrainParkSystem,
    private collisions: CollisionWorld
  ) {}

  public setSkiJumpSystem(sj: SkiJumpSystem): void {
    this.skiJumps = sj;
  }

  public isOnJumpInrun(): boolean {
    return this.onJumpInrun !== null;
  }

  public getJumpInrunNormal(target = new THREE.Vector3()): THREE.Vector3 | null {
    if (!this.onJumpInrun || !this.skiJumps) return null;
    const h = this.onJumpInrun;
    const s = (this.pos.x - h.lipX) * h.fx + (this.pos.z - h.lipZ) * h.fz;
    const dyds = this.skiJumps.evalInrunSlope(h, Math.min(0, Math.max(-h.inrunLen, s)));
    // Surface tangent along forward direction is (fx, dyds, fz); upward normal = (-dyds*fx, 1, -dyds*fz) normalized
    return target.set(-dyds * h.fx, 1, -dyds * h.fz).normalize();
  }

  public setCrowdCollider(fn: (pos: THREE.Vector3, vel: THREE.Vector3, airH: number) => SkierCollisionResult): void {
    this.crowdCollider = fn;
  }

  public setWeatherParams(powderDrag: number, windX: number, windZ: number): void {
    this.weatherPowderDrag = powderDrag;
    this.weatherWindX = windX;
    this.weatherWindZ = windZ;
  }

  public getTotalScore(): number {
    return this.totalScore;
  }

  public consumeLastJumpDistance(): number {
    const d = this.lastJumpLandingDistM;
    this.lastJumpLandingDistM = 0;
    return d;
  }

  public setResortName(name: string): void {
    this.resortShortName = name || '雪场';
  }

  public setTrails(trails: TrailData[], lifts: { type: string; pylons: [number, number, number][] }[] = []): void {
    this.allTrails = trails;
    this.liftTerminals = [];
    for (const lf of lifts) {
      if (lf.type === 'magic_carpet' || lf.pylons.length < 2) continue;
      const p0 = lf.pylons[0];
      const pL = lf.pylons[lf.pylons.length - 1];
      this.liftTerminals.push({ x: p0[0], z: p0[2] }, { x: pL[0], z: pL[2] });
    }
    this.trailGrid.clear();
    for (const tr of trails) {
      for (let i = 0; i < tr.points.length; i += 2) {
        const px = tr.points[i][0];
        const pz = tr.points[i][2];
        const cx = Math.floor(px / this.trailGridCell);
        const cz = Math.floor(pz / this.trailGridCell);
        const key = `${cx},${cz}`;
        let list = this.trailGrid.get(key);
        if (!list) {
          list = [];
          this.trailGrid.set(key, list);
        }
        list.push({ trail: tr, x: px, z: pz });
      }
    }
  }

  private getGrabName(): string {
    if (this.style === 'ski') {
      return ['MUTE GRAB', 'SAFETY GRAB', 'JAPAN GRAB', 'TAIL GRAB'][this.grabVariant];
    }
    return ['INDY GRAB', 'METHOD AIR', 'STALEFISH GRAB', 'TAIL GRAB'][this.grabVariant];
  }

  private resetTrickAirState(): void {
    this.airFlipPitch = 0;
    this.airSpinYaw = 0;
    this.airTotalSpinDeg = 0;
    this.airTotalFlipDeg = 0;
    this.airFlipSignedDeg = 0;
    this.airGrabTime = 0;
    this.grabbing = false;
    this.grabVariant = 0;
  }

  private awardTrick(title: string, subtitle: string, basePts: number, failed = false): void {
    if (failed) {
      this.comboMultiplier = 1;
      this.comboDecayTimer = 0;
      this.lastBanner = { id: this.bannerSeq++, title, subtitle, points: 0, failed: true };
      this.bannerTimer = 2.6;
      return;
    }
    const pts = Math.round(basePts * this.comboMultiplier);
    this.totalScore += pts;
    this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);
    this.comboDecayTimer = 8.0;
    this.lastBanner = { id: this.bannerSeq++, title, subtitle, points: pts, failed: false };
    this.bannerTimer = 3.0;
  }

  private isNearLiftTerminal(x: number, z: number, minDist = 14.5): boolean {
    const r2 = minDist * minDist;
    for (let i = 0; i < this.liftTerminals.length; i++) {
      const dx = x - this.liftTerminals[i].x;
      const dz = z - this.liftTerminals[i].z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }

  public spawnOnTrail(trail: TrailData, progress = 0.02): void {
    this.activeTrail = trail;
    this.onJumpInrun = null;
    this.jumpFlightHill = null;
    this.jumpFlightDistM = 0;

    // If this is an Olympic Ski Jump (K95 / K70 / K37 / K18), spawn RIGHT AT THE TOP START GATE of the elevated steel in-run tower!
    const jumpHill = progress <= 0.10 ? this.skiJumps?.getHillForTrail(trail.id) ?? null : null;
    if (jumpHill) {
      this.onJumpInrun = jumpHill;
      this.pos.set(jumpHill.startX, jumpHill.startY, jumpHill.startZ);
      this.headingRad = Math.atan2(-jumpHill.fx, -jumpHill.fz);
      this.vel.set(jumpHill.fx * 6.5, jumpHill.steepTan * -6.5, jumpHill.fz * 6.5);
      this.edgeAngle = 0;
      this.airborne = false;
      this.airTime = 0;
      this.landingImpact = 0;
      this.grinding = false;
      this.activeRail = null;
      this.buttering = 0;
      this.butterSpinYaw = 0;
      this.butterSpinActive = false;
      this.ollieCharge = 0;
      this.wipedOut = false;
      this.wipeoutTime = 0;
      this.resetTrickAirState();
      this.startElevationM = jumpHill.startY + this.terrain.meta.baseElev;
      this.totalDistanceM = 0;
      this.cruiseIndex = 0;
      this.cruisePhase = 0;
      return;
    }

    const pts = trail.points;
    let idx = Math.min(pts.length - 2, Math.max(0, Math.floor(progress * (pts.length - 1))));
    // Skip any flat/uphill summit plaza point OR building/lift-terminal footprint (including downrange terminal directly ahead on summit traverses like 1号道!)
    if (progress <= 0.08) {
      while (
        idx < pts.length - 5 &&
        (pts[idx + 1][1] >= pts[idx][1] - 0.12 ||
          this.collisions.isBlocked(pts[idx][0], pts[idx][2], 3.2) ||
          this.isNearLiftTerminal(pts[idx][0], pts[idx][2], 16.0) ||
          this.isNearLiftTerminal(pts[idx + 2][0], pts[idx + 2][2], 16.0) ||
          (trail.name === '1号道' && idx < 6))
      ) {
        idx++;
      }
    }
    // Mid-trail starts, short runs and lift dismounts need the same protection.
    if (this.collisions.isBlocked(pts[idx][0],pts[idx][2],1.35)) {
      for (let offset=1; offset<pts.length; offset++) {
        const ahead = idx+offset, behind = idx-offset;
        if (ahead<pts.length-1 && !this.collisions.isBlocked(pts[ahead][0],pts[ahead][2],1.35)) {
          idx=ahead;
          break;
        }
        if (behind>=0 && !this.collisions.isBlocked(pts[behind][0],pts[behind][2],1.35)) {
          idx=behind;
          break;
        }
      }
    }
    const p0 = pts[idx];
    // On straight runs look 2 segments ahead; on tight S-bends/switchbacks align squarely down the immediate lane (idx -> idx + 1)!
    const p1 = pts[Math.min(pts.length - 1, idx + 1)];
    const p2 = pts[Math.min(pts.length - 1, idx + 2)];
    const d1x = p1[0] - p0[0];
    const d1z = p1[2] - p0[2];
    const d2x = p2[0] - p1[0];
    const d2z = p2[2] - p1[2];
    const l1 = Math.max(0.001, Math.hypot(d1x, d1z));
    const l2 = Math.max(0.001, Math.hypot(d2x, d2z));
    const turnCos = (d1x * d2x + d1z * d2z) / (l1 * l2);
    const pLook = pts.length > 6 && turnCos > 0.88 ? p2 : p1;

    const pt=this.collisions.freePoint(p0[0],p0[2],this.terrain.meta.worldSize*.465);
    this.pos.set(pt.x, this.terrain.getHeight(pt.x,pt.z), pt.z);
    const dx = pLook[0] - p0[0];
    const dz = pLook[2] - p0[2];
    this.headingRad = Math.atan2(-dx, -dz);

    const fwdX = -Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    this.vel.set(fwdX * 6.0, 0, fwdZ * 6.0);
    this.edgeAngle = 0;
    this.airborne = false;
    this.airTime = 0;
    this.landingImpact = 0;
    this.grinding = false;
    this.activeRail = null;
    this.buttering = 0;
    this.butterSpinYaw = 0;
    this.butterProgress = 0;
    this.butterSpinActive = false;
    this.ollieCharge = 0;
    this.wipedOut = false;
    this.wipeoutTime = 0;
    this.resetTrickAirState();

    this.startElevationM = this.terrain.getElevationMeters(this.pos.x, this.pos.z);
    this.totalDistanceM = 0;
    this.cruiseIndex = idx;
    this.cruisePhase = 0;
  }

  /** Steep-Style Helicopter Drop-In: spawn anywhere on Jiangjunshan facing cleanly down the natural fall line! */
  public spawnAtWorldPoint(x: number, z: number): void {
    const bound = this.terrain.meta.worldSize * 0.45;
    const {x:cx,z:cz} = this.collisions.freePoint(x,z,bound);
    const cy = this.terrain.getHeight(cx, cz);
    const n = this.terrain.getNormal(cx, cz, this.normalTmp, 4.0);
    // Steepest downhill vector lies along (n.x, n.z)
    const fallLen = Math.hypot(n.x, n.z);
    const dx = fallLen > 0.02 ? n.x / fallLen : -1;
    const dz = fallLen > 0.02 ? n.z / fallLen : 0;

    this.activeTrail = null;
    this.onJumpInrun = null;
    this.jumpFlightHill = null;
    this.jumpFlightDistM = 0;
    this.autoCruise = false;
    this.pos.set(cx, cy, cz);
    this.headingRad = Math.atan2(-dx, -dz);
    const fwdX = -Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    this.vel.set(fwdX * 5.0, 0, fwdZ * 5.0);
    this.edgeAngle = 0;
    this.airborne = false;
    this.airTime = 0;
    this.landingImpact = 0;
    this.grinding = false;
    this.activeRail = null;
    this.buttering = 0;
    this.butterSpinYaw = 0;
    this.butterProgress = 0;
    this.butterSpinActive = false;
    this.ollieCharge = 0;
    this.wipedOut = false;
    this.wipeoutTime = 0;
    this.resetTrickAirState();
    this.startElevationM = this.terrain.getElevationMeters(cx, cz);
    this.totalDistanceM = 0;
  }

  private boundaryCooldown=0;

  /** Slow only outward motion over the last 24 metres of usable DEM.
   * Keep tangential velocity and a hard backstop for falls and jumps. */
  private guardBoundary(dt: number) {
    const bound = this.terrain.meta.worldSize*.47-.6;
    this.boundaryCooldown=Math.max(0,this.boundaryCooldown-dt);
    for (const axis of ['x','z'] as const) {
      const side = Math.sign(this.pos[axis]);
      const gap=bound-Math.abs(this.pos[axis]);
      const out = side*this.vel[axis];
      if (gap >= 24) continue;
      if (gap<0) this.pos[axis]=side*bound;
      if (out<=0) continue;
      if (this.boundaryCooldown<=0 && !this.wipedOut) {
        this.lastBanner={id:this.bannerSeq++,title:'接近雪场边界',subtitle:'请转向雪场内侧',points:0,failed:false};
        this.bannerTimer=2;
        this.boundaryCooldown=6;
      }
      const pressure=1-THREE.MathUtils.smoothstep(gap,0,24);
      this.vel[axis]=side*(gap<=.1 ? -Math.min(4,1+.18*out) : out*Math.exp(-dt*pressure*6));
    }
  }

  public step(dt: number, input: ControlInput): SkiTelemetry {
    const safeDt = Math.min(dt, 0.05);
    this.lastSlopeChangeRate=0;
    this.landingImpact = Math.max(0, this.landingImpact - safeDt * 3.8);
    this.railCooldown = Math.max(0, this.railCooldown - safeDt);
    this.butterCooldown = Math.max(0, this.butterCooldown - safeDt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= safeDt;
      if (this.bannerTimer <= 0) this.lastBanner = null;
    }
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= safeDt;
      if (this.comboDecayTimer <= 0) this.comboMultiplier = 1;
    }

    // Handle brief dramatic Wipeout Tumble & smooth auto-recovery!
    if (this.wipedOut) {
      this.wipeoutTime += safeDt;
      this.vel.x *= Math.exp(-3.2 * safeDt);
      this.vel.z *= Math.exp(-3.2 * safeDt);
      this.vel.y=0;
      this.collisions.move(this.pos,this.vel,safeDt,.76,0);
      this.guardBoundary(safeDt);
      this.pos.y = this.terrain.getHeight(this.pos.x, this.pos.z);
      if (this.wipeoutTime > 1.25) {
        this.wipedOut = false;
        this.wipeoutTime = 0;
        const fwdX = -Math.sin(this.headingRad);
        const fwdZ = -Math.cos(this.headingRad);
        this.vel.set(fwdX * 5.0, 0, fwdZ * 5.0);
        this.guardBoundary(0);
      }
      return this.buildTelemetry(0, false, false, false);
    }

    // Determine effective controls (supports keyboard + continuous analog mobile virtual joystick!)
    const keySteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const analogS = input.analogSteer ?? 0;
    let steer = Math.abs(analogS) > 0.01 ? THREE.MathUtils.clamp(analogS, -1, 1) : keySteer;
    const analogT = input.analogThrottle ?? 0;
    let tucking = (input.tuck || analogT > 0.38) && !this.airborne;
    let braking = !this.airborne ? Math.max(input.brake ? 1.0 : 0.0, analogT < -0.25 ? Math.min(1, (-analogT - 0.25) / 0.75) : 0) : 0.0;

    if (Math.abs(steer) > 0.05 || braking > 0.1 || input.jump || input.trick) {
      this.autoCruise = false;
    }

    if (this.autoCruise && this.activeTrail && this.activeTrail.points.length > 2) {
      this.cruisePhase += safeDt * 1.65;
      const pts = this.activeTrail.points;
      let nearestIdx = this.cruiseIndex;
      let nearestDist = Infinity;
      const searchStart = Math.max(0, this.cruiseIndex - 2);
      for (let i = searchStart; i < pts.length; i++) {
        const d = Math.hypot(pts[i][0] - this.pos.x, pts[i][2] - this.pos.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = i;
        }
      }
      this.cruiseIndex = Math.max(this.cruiseIndex, nearestIdx);

      const lookIdx = Math.min(pts.length - 1, this.cruiseIndex + 2);
      const target = pts[lookIdx];
      const prev = pts[Math.max(0, lookIdx - 1)];
      const segDx = target[0] - prev[0];
      const segDz = target[2] - prev[2];
      const segLen = Math.max(0.1, Math.hypot(segDx, segDz));
      const sideX = -segDz / segLen;
      const sideZ = segDx / segLen;

      // First check pure centerline heading error so tight switchback hairpins hug the safe center apex!
      const centerHeading = Math.atan2(-(target[0] - this.pos.x), -(target[2] - this.pos.z));
      let centerDiff = centerHeading - this.headingRad;
      while (centerDiff > Math.PI) centerDiff -= Math.PI * 2;
      while (centerDiff < -Math.PI) centerDiff += Math.PI * 2;

      const straightFactor = THREE.MathUtils.clamp(1.0 - Math.abs(centerDiff) * 2.6, 0, 1);
      const rawPhase = Math.sin(this.cruisePhase);
      const cruiseSide = (rawPhase < 0 ? -1 : 1) as -1 | 1;
      const cruiseFrac = this.activeTrail.points.length > 1 ? this.cruiseIndex / (this.activeTrail.points.length - 1) : 0.5;
      const cruiseEdge = samplePisteSide(this.terrain.pisteEdges, this.activeTrail, cruiseFrac, cruiseSide);
      const baseWeaveAmp = this.activeTrail.name.includes('PARK') ? 1.5 : Math.min(7.5, Math.max(2.2, cruiseEdge * 0.38));
      const weave = rawPhase * baseWeaveAmp * straightFactor;
      const tx = target[0] + sideX * weave;
      const tz = target[2] + sideZ * weave;

      const desiredHeading = Math.atan2(-(tx - this.pos.x), -(tz - this.pos.z));
      let diff = desiredHeading - this.headingRad;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = THREE.MathUtils.clamp(diff * 3.4, -1, 1);

      const curSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (Math.abs(centerDiff) > 0.42 && curSpeed > 14) braking = 0.45;
      else if (curSpeed > 23) braking = 0.2;
      if (curSpeed < 13 && Math.abs(centerDiff) < 0.35) tucking = true;

      if (
        this.cruiseIndex >= pts.length - 2 ||
        Math.hypot(pts[pts.length - 1][0] - this.pos.x, pts[pts.length - 1][2] - this.pos.z) < 28
      ) {
        this.spawnOnTrail(this.activeTrail, 0.02);
      }
    }

    const groundH = this.terrain.getHeight(this.pos.x, this.pos.z);
    const hpState = this.park.queryHalfpipeWall(this.pos.x, this.pos.z, this.vel.x, this.vel.z);
    const inHalfpipeNow = Boolean(hpState?.inPipe);
    const normal = this.terrain.getNormal(this.pos.x, this.pos.z, this.normalTmp, inHalfpipeNow ? 0.75 : 2.2);
    const pisteMask = this.terrain.samplePisteMask(this.pos.x, this.pos.z);
    const onPiste = pisteMask > 0.12 || inHalfpipeNow;
    const rawPowder = inHalfpipeNow ? 0 : THREE.MathUtils.clamp(1.0 - pisteMask * 2.1, 0, 1);
    this.powderDepth = THREE.MathUtils.lerp(this.powderDepth, rawPowder, Math.min(1, safeDt * 6.5));
    const isSki = this.style === 'ski';
    const isFreestyle = this.technique === 'freestyle';

    // 0. ELEVATED OLYMPIC SKI-JUMP IN-RUN CHUTE PHYSICS (K95 / K70 / K37 / K18)
    if (this.onJumpInrun) {
      const h = this.onJumpInrun;
      const dx = this.pos.x - h.lipX;
      const dz = this.pos.z - h.lipZ;
      const s = dx * h.fx + dz * h.fz; // -inrunLen .. 0 (lip)
      const lat = dx * h.rx + dz * h.rz;

      const curSpeed = Math.max(6.0, Math.hypot(this.vel.x, this.vel.z));
      const slopeTan = Math.abs(this.skiJumps!.evalInrunSlope(h, Math.min(0, s)));
      const slopeSin = slopeTan / Math.sqrt(1 + slopeTan * slopeTan);
      // Fast low-friction porcelain ice tracks accelerate cleanly to real FIS takeoff speed (~95 km/h on K95!)
      const tuckBoost = input.tuck || this.autoCruise ? 1.18 : 1.0;
      const accel = (10.5 * slopeSin * tuckBoost - (input.brake ? 7.5 : 0.25)) * safeDt;
      const nextSpeed = THREE.MathUtils.clamp(curSpeed + accel, 5.5, h.targetSpeedMs * (input.tuck ? 1.06 : 0.98));

      // Keep skis smoothly centered inside the dual porcelain ice grooves (subtle steering allowed inside chute)
      const nextS = s + nextSpeed * safeDt;
      const nextLat = THREE.MathUtils.clamp(lat * Math.exp(-3.5 * safeDt) - steer * 1.2 * safeDt, -h.deckHalfW + 0.55, h.deckHalfW - 0.55);

      this.headingRad = Math.atan2(-h.fx, -h.fz);
      this.edgeAngle = THREE.MathUtils.lerp(this.edgeAngle, 0, safeDt * 10);
      this.pos.x = h.lipX + h.fx * nextS + h.rx * nextLat;
      this.pos.z = h.lipZ + h.fz * nextS + h.rz * nextLat;

      if (nextS >= 0.0) {
        // LAUNCH OFF THE CANTILEVERED TAKE-OFF TABLE INTO OLYMPIC SKI-JUMPING FLIGHT!
        const popBonus = input.jump || this.prevJumpHeld || this.autoCruise ? 2.45 : 0.45;
        const launchVy = nextSpeed * h.lipTan + popBonus;
        this.pos.y = h.lipY + 0.05;
        this.vel.set(h.fx * nextSpeed, launchVy, h.fz * nextSpeed);
        this.onJumpInrun = null;
        this.jumpFlightHill = h;
        this.jumpFlightDistM = 0;
        this.airborne = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.resetTrickAirState();
        this.prevJumpHeld = input.jump;
        return this.buildTelemetry(0, true, false, false);
      }

      const deckY = this.skiJumps!.evalInrunY(h, nextS);
      const slopeDyDs = this.skiJumps!.evalInrunSlope(h, nextS);
      this.pos.y = deckY;
      this.vel.set(h.fx * nextSpeed, nextSpeed * slopeDyDs, h.fz * nextSpeed);
      this.totalDistanceM += nextSpeed * safeDt;
      this.prevJumpHeld = input.jump;
      return this.buildTelemetry(input.brake ? 0.5 : 0, true, false, false);
    }

    // 1. RAIL GRINDING PHYSICS (Slopestyle Park Rails & Funboxes!)
    if (this.grinding && this.activeRail) {
      const r = this.activeRail;
      const grindSpeed = Math.max(11.5, Math.hypot(this.vel.x, this.vel.z));
      this.vel.x = r.dirX * grindSpeed;
      this.vel.z = r.dirZ * grindSpeed;
      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;

      const abx = r.bx - r.ax;
      const abz = r.bz - r.az;
      const t = ((this.pos.x - r.ax) * abx + (this.pos.z - r.az) * abz) / (abx * abx + abz * abz);
      this.grindTime += safeDt;
      this.headingRad = Math.atan2(-r.dirX, -r.dirZ);
      this.edgeAngle = THREE.MathUtils.lerp(this.edgeAngle, -steer * 0.4, safeDt * 8);

      if (t >= 0.99 || t <= 0.01 || input.jump) {
        // Pop cleanly off the end of the rail!
        const pts = Math.round(450 + this.grindTime * 550);
        this.awardTrick(r.name, `${this.grindTime.toFixed(1)}S CLEAN SLIDE`, pts);
        this.grinding = false;
        this.activeRail = null;
        this.railCooldown = 0.55;
        this.airborne = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.vel.y = input.jump ? 3.8 : 1.6;
        this.grindTime = 0;
      } else {
        this.pos.x = r.ax + abx * t;
        this.pos.z = r.az + abz * t;
        this.pos.y = r.ay + (r.by - r.ay) * t;
      }
      this.prevJumpHeld = input.jump;
      return this.buildTelemetry(0, false, false, !onPiste);
    }

    // 2. GROUND BUTTERING (平花 — 4 Distinct Discipline-Specific Styles for Snowboard vs Ski!)
    // - Snowboard (单板): 0=NOSE PRESS 360°, 1=TAIL WHEELIE 360°, 2=TRIPOD HAND-DRAG 360°, 3=NOLLIE POP 360°
    // - Ski (双板):       0=NOSE BUTTER 360°, 1=TAIL WHEELIE 360°, 2=ONE-FOOT SCISSOR 360°, 3=POLE-PLANT POP 360°
    // Spin direction adapts dynamically to steering (A/D or joystick), active carve edge, and stance.
    if (!this.airborne) {
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      if ((input.trick || (isFreestyle && this.butterSpinActive)) && horizSpeed > 5.0) {
        if (!this.butterSpinActive && this.butterCooldown <= 0 && (isFreestyle || input.trick)) {
          const goofyActive = (this.preferredStance === 'goofy') !== this.ridingSwitch;
          const stanceSign: 1 | -1 = goofyActive ? -1 : 1; // +1 Regular, -1 Goofy
          let dir: 1 | -1;
          let entryTag: string;

          if (Math.abs(steer) > 0.12) {
            dir = steer > 0 ? 1 : -1;
            if (isSki) {
              entryTag = dir > 0 ? '左倾切入' : '右倾切入';
            } else {
              const isToeside = this.edgeAngle * stanceSign > 0.06 || -steer * stanceSign > 0.12;
              entryTag = isToeside ? '前刃顺势切入' : '后刃顺势切入';
            }
          } else if (Math.abs(this.edgeAngle) > 0.08) {
            dir = this.edgeAngle < 0 ? 1 : -1;
            if (isSki) {
              entryTag = dir > 0 ? '左弯顺势' : '右弯顺势';
            } else {
              const isToeside = this.edgeAngle * stanceSign > 0;
              entryTag = isToeside ? '前刃压板切入' : '后刃压板切入';
            }
          } else {
            if (isSki) {
              dir = this.lastNeutralButterDir === 1 ? -1 : 1;
              this.lastNeutralButterDir = dir;
            } else {
              dir = this.butterChainCount % 2 === 0 ? stanceSign : stanceSign === 1 ? -1 : 1;
              this.lastNeutralButterDir = dir;
            }
            entryTag = '直滑顺势平花';
          }

          // Context-aware style selection (weight-forward -> Nose Press / Pop, weight-back -> Tail Wheelie, else cycle all 4!)
          let variant: 0 | 1 | 2 | 3;
          if (braking > 0.25) {
            variant = 1; // Tail Press Wheelie
          } else if (tucking) {
            variant = (this.butterChainCount % 2 === 0 ? 0 : 3) as 0 | 1 | 2 | 3; // Nose Press or Nollie/Pole Pop
          } else {
            variant = (this.butterChainCount % 4) as 0 | 1 | 2 | 3;
          }

          this.butterSpinActive = true;
          this.butterSpinDir = dir;
          this.butterDir = dir;
          this.butterVariant = variant;
          this.butterEntryTag = entryTag;
          this.butterProgress = 0;
          this.butterSpinYaw = 0;
        }
      }

      if (this.butterSpinActive) {
        // Variant 2 (Tripod / Scissor) holds slightly longer for expressive silhouette; Pop & Nose Press feel snappy!
        const baseDur = this.butterVariant === 2 ? 1.08 : this.butterVariant === 3 ? 0.96 : 1.00;
        const dur = isFreestyle ? baseDur * 0.88 : baseDur;
        this.butterProgress = Math.min(1, this.butterProgress + safeDt / dur);
        const p = this.butterProgress;

        // Expressive C2 steez spin curve: subtle -8° anticipation wind-up -> fluid 360° whip with stylish 180° apex hang -> stomp!
        const windup = p < 0.14 ? -Math.sin((p / 0.14) * Math.PI) * 0.14 : 0;
        const spinT = THREE.MathUtils.clamp((p - 0.08) / 0.86, 0, 1);
        const eased = spinT * spinT * spinT * (spinT * (spinT * 6 - 15) + 10);
        const apexHold = eased - Math.sin(eased * Math.PI * 2) * 0.055;
        this.butterSpinYaw = this.butterSpinDir * (windup + apexHold * Math.PI * 2);

        // Smooth bell envelope so press pitch rises organically & settles cleanly on stomp
        this.buttering = Math.sin(Math.pow(p, 0.82) * Math.PI);

        if (this.butterProgress >= 1) {
          this.butterSpinYaw = 0;
          this.butterProgress = 0;
          this.buttering = 0;
          this.butterSpinActive = false;
          this.butterCooldown = 0.45;
          this.butterChainCount += 1;
          const goofyActive = (this.preferredStance === 'goofy') !== this.ridingSwitch;
          const stanceSign: 1 | -1 = goofyActive ? -1 : 1;
          const isFrontside = this.butterSpinDir * stanceSign > 0;
          const fsBs = isFrontside ? 'FS' : 'BS';
          const lr = this.butterSpinDir > 0 ? '左转' : '右转';
          let title: string;
          let pts = 680;
          if (isSki) {
            if (this.butterVariant === 0) title = `双板压板头 ${lr} NOSE BUTTER 360°`;
            else if (this.butterVariant === 1) title = `双板翘板头 ${lr} TAIL WHEELIE 360°`;
            else if (this.butterVariant === 2) {
              title = `双板单脚剪刀 ${lr} SCISSOR BUTTER 360°`;
              pts = 760;
            } else {
              title = `双板点杖弹跳 ${lr} POLE-POP 360°`;
              pts = 780;
            }
          } else {
            if (this.butterVariant === 0) title = `单板板头压板 ${fsBs} NOSE PRESS 360°`;
            else if (this.butterVariant === 1) title = `单板翘头轮滑 ${fsBs} TAIL WHEELIE 360°`;
            else if (this.butterVariant === 2) {
              title = `单板三点摸雪 ${fsBs} TRIPOD 360°`;
              pts = 780;
            } else {
              title = `单板点板弹跳 ${fsBs} NOLLIE POP 360°`;
              pts = 760;
            }
          }
          this.awardTrick(title, `${this.butterEntryTag} · GROUND FREESTYLE`, pts);
        }
      } else {
        this.buttering = THREE.MathUtils.lerp(this.buttering, 0.0, safeDt * 10);
      }
    } else {
      this.buttering = 0;
      this.butterSpinYaw = 0;
      this.butterProgress = 0;
      this.butterSpinActive = false;
    }

    // 3. STEERING, CARVING & AERIAL FLIP/SPIN ROTATIONS
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const pow = this.powderDepth;
    // Progressive, non-twitchy alpine carving turn rate (silky floaty arcs in deep off-piste powder!)
    const turnRate = (isSki ? 1.42 : 1.28) * (isFreestyle ? 1.12 : 1.0) * (1.0 - 0.14 * pow);
    const baseSnowFriction =
      (isSki
        ? (onPiste ? 0.022 : 0.056)
        : (onPiste ? 0.026 : 0.042)) + this.weatherPowderDrag * (0.35 + 0.65 * pow);
    const aeroDrag = tucking ? 0.00055 : 0.00112;

    const targetEdge = -steer;
    const edgeLerpSpeed = (steer !== 0 ? (isSki ? 4.6 : 4.0) : (isSki ? 5.6 : 4.8)) * (1.0 - 0.24 * pow);
    this.edgeAngle = THREE.MathUtils.lerp(this.edgeAngle, targetEdge, Math.min(1, safeDt * edgeLerpSpeed));

    if (!this.airborne) {
      // Drive heading progressively from smooth edgeAngle (real ski/board edge-bite physics — zero abrupt A/D whip!)
      const steerEffectiveness = 0.52 + Math.min(0.56, horizSpeed / 20.0);
      this.headingRad += -this.edgeAngle * turnRate * steerEffectiveness * safeDt;
    } else if (this.jumpFlightHill) {
      // OLYMPIC SKI-JUMPING AERODYNAMIC V-GLIDE POSTURE:
      // Negative X rotation leans head forward over ski tips (-Z forward in Three.js right-handed space!)
      const targetGlidePitch = input.tuck ? -0.32 : -0.20;
      this.airFlipPitch = THREE.MathUtils.lerp(this.airFlipPitch, targetGlidePitch, Math.min(1, safeDt * 6.5));
      this.airSpinYaw = THREE.MathUtils.lerp(this.airSpinYaw, 0, Math.min(1, safeDt * 6.5));
      if (steer !== 0) {
        const jh = this.jumpFlightHill;
        this.vel.x -= jh.rx * steer * 2.2 * safeDt;
        this.vel.z -= jh.rz * steer * 2.2 * safeDt;
      }
      if (input.trick) {
        this.grabbing = true;
        this.grabVariant = 0;
        this.airGrabTime += safeDt;
      } else {
        this.grabbing = false;
      }
    } else {
      // AAA DECOUPLED AERIAL TRICK CONTROLS:
      // Three.js right-handed +X right, +Y up, -Z forward:
      //   Negative X rotation (-dFlip) = Head dives FORWARD over toes -> TRUE FRONTFLIP (前空翻)!
      //   Positive X rotation (+dFlip) = Head lays BACKWARD over heels -> TRUE BACKFLIP (后空翻)!
      const spinSpeed = isFreestyle ? 7.6 : 6.4;
      const flipSpeed = isFreestyle ? 7.8 : 6.8;
      const wantFrontflip = Boolean((input.shiftMod && input.tuck) || input.flipFwd);
      const wantBackflip = Boolean((input.shiftMod && input.brake) || input.flipBack);

      if (this.autoCruise && this.airTime > 0.12) {
        this.grabbing = true;
        this.grabVariant = (Math.floor(this.totalDistanceM / 120) % 4) as 0 | 1 | 2 | 3;
        this.airGrabTime += safeDt;
      } else {
        if (steer !== 0) {
          const dSpin = steer * spinSpeed * safeDt;
          this.airSpinYaw += dSpin;
          this.airTotalSpinDeg += Math.abs(THREE.MathUtils.radToDeg(dSpin));
        }
        if (wantFrontflip) {
          const dFlip = -flipSpeed * safeDt;
          this.airFlipPitch += dFlip;
          this.airFlipSignedDeg += THREE.MathUtils.radToDeg(dFlip);
          this.airTotalFlipDeg += Math.abs(THREE.MathUtils.radToDeg(dFlip));
        } else if (wantBackflip && !input.trick) {
          const dFlip = flipSpeed * safeDt;
          this.airFlipPitch += dFlip;
          this.airFlipSignedDeg += THREE.MathUtils.radToDeg(dFlip);
          this.airTotalFlipDeg += Math.abs(THREE.MathUtils.radToDeg(dFlip));
        } else if (this.airTotalFlipDeg <= 35) {
          // Holding plain W leans cleanly forward (-X), S leans slightly back (+X) without flipping!
          const aeroPitch = input.tuck ? -0.14 : input.brake ? 0.10 : 0.0;
          this.airFlipPitch = THREE.MathUtils.lerp(this.airFlipPitch, aeroPitch, Math.min(1, safeDt * 8.5));
        }
        if (input.trick) {
          if (!this.grabbing) {
            // Lock in distinct pro grab style based on directional tweak held when initiating Q!
            if (input.left) this.grabVariant = 1;       // METHOD AIR / SAFETY GRAB
            else if (input.right) this.grabVariant = 2; // STALEFISH / JAPAN GRAB
            else if (input.brake) this.grabVariant = 3; // TAIL GRAB (boned out!)
            else this.grabVariant = 0;                  // INDY / MUTE GRAB
          }
          this.grabbing = true;
          this.airGrabTime += safeDt;
        } else {
          this.grabbing = false;
        }
      }
    }

    const fwd = new THREE.Vector3(-Math.sin(this.headingRad), 0, -Math.cos(this.headingRad));
    const right = new THREE.Vector3(Math.cos(this.headingRad), 0, -Math.sin(this.headingRad));

    // Realistic Grounded Ollie Pop (~0.35m quick hop, ~0.85m full charged ollie on flat snow — no moon jumps!)
    let triggerJumpPower = 0;
    if (!this.airborne) {
      if (input.jump) {
        // Weighty ~0.52s full crouch-and-coil charge (quick tap still triggers crisp small hop!)
        this.ollieCharge = Math.min(1.0, this.ollieCharge + safeDt * 1.95);
      } else if (this.prevJumpHeld && this.ollieCharge > 0.02) {
        triggerJumpPower = ((isFreestyle ? 3.2 : 2.75) + this.ollieCharge * (isFreestyle ? 1.85 : 1.45)) * (1.0 - 0.14 * pow);
        this.ollieCharge = 0;
      } else {
        this.ollieCharge = Math.max(0, this.ollieCharge - safeDt * 6);
      }
    } else {
      this.ollieCharge = 0;
    }
    this.prevJumpHeld = input.jump;

    if (!this.airborne) {
      this.halfpipeAir = false;
      // Gravity projected cleanly along slope plane
      const gVec = new THREE.Vector3(0, -this.gravity, 0);
      const gDotN = gVec.dot(normal);
      const slopeAccel = gVec.clone().addScaledVector(normal, -gDotN);

      if (hpState && hpState.inPipe && hpState.wallEnv > 0.25) {
        // === AUTHENTIC OLYMPIC HALFPIPE 3D CONSERVATION-OF-ENERGY & TRANSITION PUMPING PHYSICS ===
        // 1. Integrate full 3D velocity along the curved halfpipe surface (preserves potential <-> kinetic energy!)
        const pipeGravityScale = hpState.onWall ? 1.06 : 1.0;
        this.vel.addScaledVector(slopeAccel, safeDt * pipeGravityScale);
        // Project 3D velocity cleanly onto curved wall tangent plane so vertical speed converts into horizontal wall speed!
        const vDotN = this.vel.dot(normal);
        this.vel.addScaledVector(normal, -vDotN);

        // 2. Smooth competition iced-pipe glide & knee-pump acceleration through curved transitions
        const speed3D = this.vel.length();
        if (braking <= 0.1 && speed3D > 1.0) {
          // Riding down the wall transition or pumping across flat bottom builds rhythmic Olympic amplitude (45-68 km/h)!
          let pumpAccel = 0;
          if (hpState.onWall && hpState.outwardSpeed < -0.8 && speed3D < 18.5) {
            pumpAccel = (tucking ? 3.0 : 2.1) * hpState.wallEnv;
          } else if (!hpState.onWall && tucking && speed3D < 15.5) {
            pumpAccel = 2.0;
          } else if (tucking && speed3D < 13.0) {
            pumpAccel = 1.4;
          }
          if (pumpAccel > 0) {
            this.vel.addScaledVector(this.vel, (pumpAccel * safeDt) / speed3D);
          }
        }

        // 3. Soft edge steering in the pipe: rider steers smoothly without stalling sideways on 60° walls!
        const vFwdP = this.vel.x * fwd.x + this.vel.z * fwd.z;
        const vLatP = this.vel.x * right.x + this.vel.z * right.z;
        const wallSoftness = hpState.onWall ? THREE.MathUtils.lerp(1.0, 0.28, hpState.wallU) : 0.85;
        const pipeEdgeGrip = (braking > 0.1 ? 2.2 : isSki ? 4.8 : 4.2) * wallSoftness;
        const newLatP = vLatP * Math.exp(-pipeEdgeGrip * safeDt);
        const carveCarry = Math.abs(vLatP - newLatP) * (braking > 0.1 ? 0.0 : 0.55);
        let newFwdP = vFwdP + (vFwdP >= 0 ? carveCarry : -carveCarry * 0.4);

        // Authentic sculpted-snow halfpipe glide + aerodynamic drag (keeps Olympic 45-68 km/h rhythm -> 5-7 big hits per run!)
        const pipeMu = hpState.isNatural ? 0.024 : 0.011;
        const pipeSpeedNow = Math.hypot(newFwdP, newLatP);
        const pipeDecel = pipeMu * this.gravity + 0.0014 * pipeSpeedNow * pipeSpeedNow + braking * 14.5;
        if (newFwdP >= 0) newFwdP = Math.max(0, newFwdP - pipeDecel * safeDt);
        else newFwdP = Math.min(0, newFwdP + pipeDecel * safeDt);

        const maxPipeSpeed = tucking ? 20.5 : 18.2;
        if (Math.abs(newFwdP) > maxPipeSpeed) {
          newFwdP = Math.sign(newFwdP) * THREE.MathUtils.lerp(Math.abs(newFwdP), maxPipeSpeed, safeDt * 3.2);
        }

        this.vel.x = fwd.x * newFwdP + right.x * newLatP;
        this.vel.z = fwd.z * newFwdP + right.z * newLatP;

        // 4. Gently arc heading along actual velocity on steep upper walls so skis/board never stall perpendicular to gravity!
        const hSpd = Math.hypot(this.vel.x, this.vel.z);
        if (hpState.onWall && hpState.wallU > 0.30 && hSpd > 3.5 && Math.abs(steer) < 0.25) {
          const velYaw = Math.atan2(-this.vel.x, -this.vel.z);
          let dYaw = velYaw - this.headingRad;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          this.headingRad += dYaw * Math.min(1, safeDt * (1.8 + hpState.wallU * 2.8));
        }
      } else {
        this.vel.addScaledVector(slopeAccel, safeDt);

        if (tucking && horizSpeed < (isSki ? 14.5 : 11.5)) {
          this.vel.addScaledVector(fwd, (isSki ? 5.8 : 3.8) * safeDt);
        }

        const vFwd = this.vel.x * fwd.x + this.vel.z * fwd.z;
        const vLat = this.vel.x * right.x + this.vel.z * right.z;

        // Deep off-piste powder softens lateral bite into creamy, surfy float turns (vs crisp rail-locked corduroy!)
        const edgeGrip = (braking > 0.1 ? 2.0 : isFreestyle ? 4.6 : isSki ? 7.6 : 6.0) * (1.0 - 0.42 * pow);
        const newLat = vLat * Math.exp(-edgeGrip * safeDt);
        const carveBoost = Math.abs(vLat - newLat) * (braking > 0.1 ? 0.0 : (isFreestyle ? 0.18 : 0.30) * (1.0 - 0.45 * pow));

        let newFwd = vFwd + carveBoost;
        const speedNow = Math.hypot(newFwd, newLat);
        const carveDrag = Math.abs(this.edgeAngle) * (this.technique === 'carve' ? 0.024 : 0.036) * (1.0 + 0.65 * pow);
        const brakeDecel = braking * (isSki ? 14.0 : 16.5) * (1.0 + 0.22 * pow);
        this.poleElapsed += safeDt;
        // Rhythmic Double-Poling Propulsion for Skiers accelerating on flat/gentle snow (< 16.5 m/s)
        const polingThrust =
          isSki && tucking && !this.ridingSwitch && speedNow < 16.5
            ? (2.2 + 2.4 * Math.max(0, Math.sin(this.poleElapsed * 9.6))) * (1 - speedNow / 18.0)
            : 0;
        const decel = (baseSnowFriction + carveDrag) * this.gravity + aeroDrag * speedNow * speedNow + brakeDecel;

        if (newFwd >= 0) newFwd = Math.max(0, newFwd + polingThrust * safeDt - decel * safeDt);
        else newFwd = Math.min(0, newFwd + decel * safeDt);

        const maxSpeed = tucking ? (isSki ? 32.0 : 29.0) : (isSki ? 26.5 : 24.5);
        if (newFwd > maxSpeed) newFwd = THREE.MathUtils.lerp(newFwd, maxSpeed, safeDt * 2.5);

        this.vel.x = fwd.x * newFwd + right.x * newLat;
        this.vel.z = fwd.z * newFwd + right.z * newLat;
      }

      const nextX = this.pos.x + this.vel.x * safeDt;
      const nextZ = this.pos.z + this.vel.z * safeDt;
      const nextGroundH = this.terrain.getHeight(nextX, nextZ);
      const terrainSlopeVy = (nextGroundH - groundH) / Math.max(0.001, safeDt);
      this.lastSlopeChangeRate=surfaceLoad(this.terrain,this.pos.x,this.pos.z,groundH,this.vel.x,this.vel.z);

      // Check True World-Space Tabletop Kicker / Backcountry Lip & Olympic Halfpipe Wall Launch!
      const lipInfo = this.park.queryLipLaunch(this.pos.x, this.pos.z);
      const hpWall = this.park.queryHalfpipeWall(this.pos.x, this.pos.z, this.vel.x, this.vel.z);

      if (hpWall && hpWall.onUpperWall && hpWall.outwardSpeed > 3.0 && (hpWall.wallU > 0.87 || triggerJumpPower > 0)) {
        // Authentic Olympic Halfpipe Coping Air: converts 3D wall climb speed into pure vertical amplitude & clean transition re-entry!
        this.airborne = true;
        this.halfpipeAir = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.resetTrickAirState();
        const climb3D = Math.hypot(hpWall.outwardSpeed, Math.max(0, terrainSlopeVy));
        const boostVy = THREE.MathUtils.clamp(
          climb3D * 0.82 + triggerJumpPower * 0.55,
          5.0,
          10.4
        );
        this.vel.y = boostVy;
        // Preserve smooth down-pipe momentum and add gentle inward return drift so rider lands cleanly on the curved wall!
        const vDownPipe = THREE.MathUtils.clamp(hpWall.downPipeSpeed, 4.8, 12.8);
        const inwardPush = THREE.MathUtils.clamp(1.25 + hpWall.outwardSpeed * 0.16, 1.3, 2.8);
        this.vel.x = hpWall.fx * vDownPipe - hpWall.rx * hpWall.wallSign * inwardPush;
        this.vel.z = hpWall.fz * vDownPipe - hpWall.rz * hpWall.wallSign * inwardPush;
      } else if (triggerJumpPower > 0) {
        this.airborne = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.resetTrickAirState();
        if (lipInfo.onLip) {
          // Controlled realistic Big Air pop off kicker lip (~3.2m-5.8m peak height above deck, lands cleanly on landing!)
          const rampUpVy = Math.max(1.2, terrainSlopeVy);
          this.vel.y = THREE.MathUtils.clamp(rampUpVy + triggerJumpPower * 0.72, 3.6, 7.6);
        } else {
          // Realistic slope ollie: follow downhill slope tangent + crisp perpendicular pop!
          this.vel.y = terrainSlopeVy * 0.55 + triggerJumpPower;
        }
      } else if (lipInfo.onLip && horizSpeed > 8.5) {
        // Crossing the crest of a kicker lip without pressing Space -> smooth natural tabletop arc!
        const aheadLip = this.park.queryLipLaunch(this.pos.x + fwd.x * 1.4, this.pos.z + fwd.z * 1.4);
        if (!aheadLip.onLip) {
          this.airborne = true;
          this.airTime = 0;
          this.airStartY = this.pos.y;
          this.resetTrickAirState();
          this.vel.y = THREE.MathUtils.clamp(Math.max(0.8, terrainSlopeVy) + horizSpeed * 0.16, 2.4, 5.4);
        } else {
          this.vel.y = terrainSlopeVy;
        }
      } else if (this.vel.y - terrainSlopeVy > 4.2 && horizSpeed > 15.5) {
        this.airborne = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.resetTrickAirState();
      } else {
        this.vel.y = terrainSlopeVy;
      }
    } else {
      // Ballistic Airborne Arc (+ Aerodynamic V-Style Lift during Olympic Ski-Jump Flights & Halfpipe Hangtime!)
      this.airTime += safeDt;
      const effGravity = this.jumpFlightHill ? 7.6 : this.halfpipeAir ? 11.8 : this.gravity;
      this.vel.y -= effGravity * safeDt;
      const airDrag = this.jumpFlightHill ? 0.015 : 0.05;
      this.vel.x = this.vel.x * Math.exp(-airDrag * safeDt) + this.weatherWindX * 0.08 * safeDt;
      this.vel.z = this.vel.z * Math.exp(-airDrag * safeDt) + this.weatherWindZ * 0.08 * safeDt;
      if (this.jumpFlightHill) {
        const jh = this.jumpFlightHill;
        this.jumpFlightDistM = Math.max(0, (this.pos.x - jh.lipX) * jh.fx + (this.pos.z - jh.lipZ) * jh.fz);
      }

      // Smart Time-to-Impact Stomp Assist: when player releases flip keys, smoothly tuck-and-extend upright for a clean stomp!
      const activelyFlipping = Boolean((input.shiftMod && (input.tuck || input.brake)) || input.flipFwd || input.flipBack);
      if (!activelyFlipping && !this.jumpFlightHill && this.airTotalFlipDeg > 35) {
        const nearestTurn = Math.round(this.airFlipPitch / (Math.PI * 2)) * (Math.PI * 2);
        const hAbove = Math.max(0, this.pos.y - groundH);
        const tti = this.vel.y < -0.5 ? hAbove / (-this.vel.y) : 1.5;
        if (Math.abs(nearestTurn - this.airFlipPitch) < 1.35) {
          const alignRate = tti < 0.42 ? 14.5 : 7.8;
          this.airFlipPitch = THREE.MathUtils.lerp(this.airFlipPitch, nearestTurn, Math.min(1, safeDt * alignRate));
        }
      }

      // Check Magnetic Slopestyle Rail / Funbox Grind Catch!
      if (this.railCooldown <= 0 && this.airTime > 0.08) {
        const catchRail = this.park.checkRailGrind(this.pos, this.vel.y);
        if (catchRail) {
          this.grinding = true;
          this.activeRail = catchRail.rail;
          this.grindTime = 0;
          this.airborne = false;
          this.pos.set(catchRail.snapX, catchRail.snapY, catchRail.snapZ);
          this.vel.y = 0;
          this.resetTrickAirState();
          return this.buildTelemetry(0, false, false, !onPiste);
        }
      }
    }

    // Integrate motion
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const airH = this.airborne ? Math.max(0,this.pos.y-groundH) : 0;
    const colRes = this.collisions.move(this.pos,this.vel,safeDt,.55,airH);
    if (colRes.hitSolid && colRes.impactSpeed > 17.5 && !this.autoCruise) {
      // High-speed direct tree/pylon crash -> Steep wipeout!
      this.wipedOut = true;
      this.wipeoutTime = 0;
      this.airborne = false;
      this.resetTrickAirState();
      this.awardTrick('碰撞摔倒 WIPEOUT', '高速撞击障碍物', 0, true);
    }

    // Real Skier-to-Skier & Summit/Trailhead Prep Zone Collisions!
    if (this.crowdCollider && !this.wipedOut) {
      const skCol = this.crowdCollider(this.pos, this.vel, airH);
      if (skCol.collided) {
        this.collisions.resolve(this.pos,this.vel,.55,airH);
        if (skCol.impactSpeed >= 12.2 && !this.autoCruise) {
          this.wipedOut = true;
          this.wipeoutTime = 0;
          this.airborne = false;
          this.landingImpact = 0.88;
          this.resetTrickAirState();
          this.awardTrick(
            skCol.isPrepSkier ? '准备区撞击 WIPEOUT' : '雪友碰撞摔倒 WIPEOUT',
            skCol.isPrepSkier ? '高速冲入出发/山顶准备区' : '雪道客流密集 · 未及时避让',
            0,
            true
          );
        } else if (skCol.impactSpeed >= 2.2) {
          this.landingImpact = Math.max(this.landingImpact, 0.45);
          this.lastBanner = {
            id: this.bannerSeq++,
            title: skCol.isPrepSkier ? '准备区擦碰 PREP ZONE' : '雪道擦碰避让 WATCH OUT',
            subtitle: skCol.isPrepSkier ? '减速通过山顶/道口准备区' : '客流密集 · 注意控制车距',
            points: 0,
            failed: true,
          };
          this.bannerTimer = 2.0;
        }
      }
    }

    this.guardBoundary(safeDt);

    // Subtle fresh heavy-snow drag on ground
    if (!this.airborne && this.weatherPowderDrag > 0.001) {
      const dragMul = Math.exp(-this.weatherPowderDrag * safeDt);
      this.vel.x *= dragMul;
      this.vel.z *= dragMul;
    }

    const newGroundH = this.terrain.getHeight(this.pos.x, this.pos.z);
    this.airHeight = Math.max(0, this.pos.y - newGroundH);
    if (this.airborne) {
      if (this.pos.y <= newGroundH) {
        const wasHalfpipeAir = this.halfpipeAir;
        this.pos.y = newGroundH;
        this.airborne = false;
        this.halfpipeAir = false;
        this.landingImpact = Math.min(1.0, this.airTime * 0.85);

        // HALFPIPE TRANSITION LANDING ENERGY CONSERVATION:
        // Project full 3D downward impact velocity onto the curved U-wall tangent plane so vertical fall converts
        // directly into explosive cross-pipe momentum straight toward the opposite wall!
        const landHp = this.park.queryHalfpipeWall(this.pos.x, this.pos.z, this.vel.x, this.vel.z);
        if (landHp && landHp.onWall) {
          const landN = this.terrain.getNormal(this.pos.x, this.pos.z, new THREE.Vector3(), 0.75);
          const vDotN = this.vel.dot(landN);
          if (vDotN < 0) {
            this.vel.addScaledVector(landN, -vDotN);
            this.vel.multiplyScalar(0.94); // 94% clean transition energy preservation!
            const hSpdLand = Math.hypot(this.vel.x, this.vel.z);
            if (hSpdLand > 3.0) {
              this.headingRad = Math.atan2(-this.vel.x, -this.vel.z);
            }
          }
          // Soften knee shock on clean angled transition re-entry
          this.landingImpact *= 0.65;
        } else if (pow > 0.15) {
          // Thick fluffy off-piste powder cushions jump landings like a pillow!
          this.landingImpact *= 1.0 - 0.38 * pow;
        }

        // Evaluate Landing Quality & Award Trick Score (only wipe out if genuinely landing inverted > 79°!)
        const normFlip = ((this.airFlipPitch % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const flipErr = Math.min(normFlip, Math.PI * 2 - normFlip);
        const badLanding = flipErr > 1.38 && this.airTotalFlipDeg > 135;
        const perfectStomp = flipErr < 0.36 && this.airTotalFlipDeg >= 260;

        // Determine whether landing spin completed an odd half-turn (180° / 540° -> SWITCH stance landing!)
        const relSpin = ((this.airSpinYaw % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        const landedSwitchTurn = Math.abs(relSpin) > Math.PI * 0.5;
        if (landedSwitchTurn && !badLanding && !this.jumpFlightHill) {
          this.ridingSwitch = !this.ridingSwitch;
        }

        if (this.jumpFlightHill) {
          const jh = this.jumpFlightHill;
          const distM = Math.round(
            Math.max(0, (this.pos.x - jh.lipX) * jh.fx + (this.pos.z - jh.lipZ) * jh.fz) * 10
          ) / 10;
          this.lastJumpLandingDistM = distM;
          const beatK = distM >= jh.kPoint;
          const beatHS = distM >= jh.hillSize;
          const pts = Math.round(distM * 28 + (beatK ? 600 : 0) + (beatHS ? 800 : 0));
          const badge = beatHS
            ? `超越 HS${jh.hillSize} 场地纪录！`
            : beatK
            ? `超越 K${jh.kPoint} 构造点！`
            : `目标 K${jh.kPoint} 构造点 · 滞空 ${this.airTime.toFixed(1)}S`;
          this.awardTrick(`K${jh.kPoint} 跳台着陆 · ${distM.toFixed(1)}M`, badge, pts);
          this.jumpFlightHill = null;
          this.jumpFlightDistM = 0;
        } else if (badLanding && !this.autoCruise) {
          this.wipedOut = true;
          this.wipeoutTime = 0;
          this.carveChain = 0;
          this.awardTrick('落地失误 WIPEOUT', '未及时松开空翻键回正', 0, true);
        } else if (this.airTime > 0.42 || this.airTotalSpinDeg > 130 || this.airTotalFlipDeg > 240 || this.airGrabTime > 0.15) {
          const flips = Math.round(this.airTotalFlipDeg / 360);
          const spins = Math.round(this.airTotalSpinDeg / 180) * 180;
          const parts: string[] = [];
          let pts = Math.round(this.airTime * 300);

          if (flips >= 1) {
            const fName = this.airFlipSignedDeg < 0 ? '前空翻 FRONTFLIP' : '后空翻 BACKFLIP';
            parts.push(flips > 1 ? `${flips}× ${fName}` : fName);
            pts += flips * 1200;
          }
          if (spins >= 180) {
            const switchTag = landedSwitchTurn
              ? this.style === 'snowboard'
                ? ' SWITCH 反脚'
                : ' SWITCH 倒滑'
              : '';
            parts.push(`${spins}°${switchTag}`);
            pts += spins * 2.5 + (landedSwitchTurn ? 200 : 0);
          }
          if (this.airGrabTime > 0.12) {
            parts.push(`${this.getGrabName()} 抓板`);
            pts += Math.round(450 + this.airGrabTime * 550);
          }
          if (perfectStomp) {
            parts.push('PERFECT STOMP');
            pts += 300;
          }
          if (parts.length === 0) {
            parts.push(
              wasHalfpipeAir
                ? 'U型池腾空 HALFPIPE AIR'
                : !onPiste
                ? '野雪飞跃 BACKCOUNTRY AIR'
                : 'BIG AIR 腾空'
            );
          }
          if (!onPiste) pts = Math.round(pts * 1.35); // Backcountry powder bonus!
          this.awardTrick(parts.join(' + '), `滞空 ${this.airTime.toFixed(1)}S · 落差 ${Math.max(1, Math.round(this.airStartY - this.pos.y))}M`, pts);
        }

        // Smoothly absorb ONLY residual landing alignment (keep downhill travel direction intact on 180°/540° Switch landings!)
        const residualYaw = landedSwitchTurn
          ? relSpin - Math.sign(relSpin) * Math.PI
          : relSpin;
        this.headingRad += THREE.MathUtils.clamp(residualYaw, -0.42, 0.42);
        this.resetTrickAirState();
        this.airTime = 0;
      }
    } else {
      this.pos.y = newGroundH;
      // Rhythmic Pure-Alpine S-Turn Carving Flow System ("完美换刃 PERFECT CARVE ×N")!
      if (!this.grinding && !this.wipedOut && onPiste && horizSpeed > 11.8 && braking < 0.08 && Math.abs(this.edgeAngle) > 0.46) {
        const sign = this.edgeAngle > 0 ? 1 : -1;
        this.carveDecaySec = 2.8;
        if (sign === this.carveActiveSign) {
          this.carveHoldSec += safeDt;
        } else {
          if (this.carveHoldSec >= 0.46) {
            this.carveChain++;
            if (this.carveChain >= 2) {
              const pts = 150 + Math.min(8, this.carveChain) * 65;
              this.awardTrick(
                `完美换刃 PERFECT CARVE ×${this.carveChain}`,
                `立刃 ${Math.round(Math.abs(this.edgeAngle) * 52)}° · 节奏刻滑心流`,
                pts
              );
            }
          }
          this.carveActiveSign = sign;
          this.carveHoldSec = safeDt;
        }
      } else {
        this.carveDecaySec -= safeDt;
        if (this.carveDecaySec <= 0) {
          this.carveChain = 0;
          this.carveHoldSec = 0;
          this.carveActiveSign = 0;
        }
      }
    }

    this.totalDistanceM += Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
    return this.buildTelemetry(braking, tucking, false, !onPiste);
  }

  private buildTelemetry(braking: number, tucking: boolean, _unused: boolean, offPiste: boolean): SkiTelemetry {
    const normal = this.terrain.getNormal(this.pos.x, this.pos.z, this.normalTmp);
    const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(normal.y, -1, 1)));

    // O(1) spatial-grid trail lookup (eliminates per-frame O(32 * N) brute-force scan!)
    let nearestTrail = this.activeTrail;
    let bestDist = 95;
    const gcx = Math.floor(this.pos.x / this.trailGridCell);
    const gcz = Math.floor(this.pos.z / this.trailGridCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.trailGrid.get(`${gcx + dx},${gcz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const d = Math.hypot(item.x - this.pos.x, item.z - this.pos.z);
          if (d < bestDist) {
            bestDist = d;
            nearestTrail = item.trail;
          }
        }
      }
    }

    const speedMs = Math.hypot(this.vel.x, this.vel.z);
    const elevM = this.pos.y + this.terrain.meta.baseElev;
    const headingDeg = ((THREE.MathUtils.radToDeg(-this.headingRad) % 360) + 360) % 360;
    const inPark = Boolean(
      nearestTrail &&
        (nearestTrail.name.includes('PARK') ||
          nearestTrail.name.includes('公园') ||
          nearestTrail.pisteType === 'snow_park' ||
          nearestTrail.pisteType === 'ski_jump' ||
          nearestTrail.pisteType === 'halfpipe')
    );
    const edgeClearance = this.terrain.pisteEdges?.clearance(this.pos.x, this.pos.z);
    const onGroomedTrailCorridor = Boolean(
      nearestTrail &&
        nearestTrail.grooming !== 'backcountry' &&
        (edgeClearance !== undefined && Number.isFinite(edgeClearance)
          ? edgeClearance < 5.5
          : bestDist < Math.max(24, nearestTrail.width * 0.65))
    );
    const inBackcountry =
      !inPark &&
      !onGroomedTrailCorridor &&
      (Boolean(nearestTrail && nearestTrail.grooming === 'backcountry' && bestDist < 85) || (offPiste && bestDist > 34));

    // Live in-progress aerial/grind/butter trick readout
    let liveTrickText = '';
    let liveTrickPoints = 0;
    if (this.grinding && this.activeRail) {
      liveTrickText = `${this.activeRail.name} · ${this.grindTime.toFixed(1)}S`;
      liveTrickPoints = Math.round(450 + this.grindTime * 550);
    } else if (this.onJumpInrun) {
      liveTrickText = `K${this.onJumpInrun.kPoint} 高架助滑道 · [SPACE] 起跳`;
      liveTrickPoints = 0;
    } else if (this.jumpFlightHill && this.airborne) {
      liveTrickText = `K${this.jumpFlightHill.kPoint} 空中滑翔 · ${this.jumpFlightDistM.toFixed(1)}M`;
      liveTrickPoints = Math.round(this.jumpFlightDistM * 28);
    } else if (this.airborne && this.airTime > 0.15) {
      const tags: string[] = [];
      if (this.airTotalFlipDeg > 110) tags.push(this.airFlipSignedDeg < 0 ? '前空翻 FRONTFLIP' : '后空翻 BACKFLIP');
      if (this.airTotalSpinDeg > 100) tags.push(`${Math.round(this.airTotalSpinDeg / 90) * 90}°`);
      if (this.grabbing) tags.push(this.getGrabName());
      liveTrickText = tags.length > 0 ? tags.join(' + ') : `AIR ${this.airTime.toFixed(1)}S`;
      liveTrickPoints = Math.round(this.airTime * 300 + this.airTotalSpinDeg * 2 + this.airTotalFlipDeg * 3.2 + this.airGrabTime * 500);
    } else if (this.buttering > 0.25) {
      const goofyNow = (this.preferredStance === 'goofy') !== this.ridingSwitch;
      const fsBs = this.butterSpinDir * (goofyNow ? -1 : 1) > 0 ? 'FS' : 'BS';
      if (this.style === 'ski') {
        const skiNames = ['NOSE BUTTER 压板头', 'TAIL WHEELIE 翘板头', 'SCISSOR 单脚剪刀腿', 'POLE-POP 点杖弹跳'] as const;
        liveTrickText = skiNames[this.butterVariant];
      } else {
        const boardNames = [
          `${fsBs} NOSE PRESS 压板头`,
          `${fsBs} TAIL WHEELIE 翘板头`,
          `${fsBs} TRIPOD 三点摸雪`,
          `${fsBs} NOLLIE POP 点板弹跳`,
        ] as const;
        liveTrickText = boardNames[this.butterVariant];
      }
      liveTrickPoints = this.butterVariant >= 2 ? 420 : 360;
    }

    const effectiveStance: StanceMode =
      (this.preferredStance === 'goofy') !== this.ridingSwitch ? 'goofy' : 'regular';

    return {
      speedKmh: Math.round(speedMs * 3.6),
      elevationM: Math.round(elevM),
      slopeDeg: Math.round(slopeDeg * 10) / 10,
      verticalDroppedM: Math.max(0, Math.round(this.startElevationM - elevM)),
      distanceM: Math.round(this.totalDistanceM),
      edgeAngleDeg: Math.round(Math.abs(this.edgeAngle) * 52),
      airborne: this.airborne,
      airTimeSec: Math.round(this.airTime * 10) / 10,
      grinding: this.grinding,
      buttering: this.buttering > 0.35,
      wipedOut: this.wipedOut,
      inBackcountry,
      inPark,
      ollieCharge: this.ollieCharge,
      liveTrickText,
      liveTrickPoints,
      totalScore: this.totalScore,
      comboMultiplier: this.comboMultiplier,
      lastBanner: this.lastBanner,
      currentTrailName:
        bestDist < 85 && nearestTrail ? nearestTrail.name : `${this.resortShortName}野雪区 BACKCOUNTRY`,
      currentTrailDiff: bestDist < 85 && nearestTrail ? nearestTrail.difficulty : 'expert',
      headingDeg: Math.round(headingDeg),
      posX: this.pos.x,
      posZ: this.pos.z,
      carvingIntensity: Math.abs(this.edgeAngle) * Math.min(1, speedMs / 16),
      brakingIntensity: braking * Math.min(1, speedMs / 8),
      tucking,
      airFlipDeg: this.airborne && this.airTotalFlipDeg > 35
        ? Math.round((((THREE.MathUtils.radToDeg(this.airFlipPitch) % 360) + 360) % 360))
        : 0,
      stompReady: (() => {
        if (!this.airborne || this.airTotalFlipDeg <= 35) return true;
        const nf = ((this.airFlipPitch % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return Math.min(nf, Math.PI * 2 - nf) < 0.95;
      })(),
      carveChain: this.carveChain,
      ridingSwitch: this.ridingSwitch,
      effectiveStance,
    };
  }
}
