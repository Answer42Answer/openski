import { RidingSurface } from './RidingSurface';
import { SnowSupport } from './SnowSupport';
import { approachDrag, kickerPop, hillLift } from './Takeoff';
import { CarveModel, G, SteeringSamples } from './CarveModel';
import { RideRecovery } from './RideRecovery';
import { FallMotion } from './FallMotion';
import { RideFrame } from './RideFrame';
import * as THREE from 'three';
import { ButterTrick } from './ButterTrick';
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
  trick: boolean;     // Q / C: Tap 360, brake + tap 180, hold to spin. Grab in the air.
}

const skiGrabs = ['MUTE GRAB', 'SAFETY GRAB', 'JAPAN GRAB', 'TAIL GRAB'];
const boardGrabs = ['INDY GRAB', 'METHOD AIR', 'STALEFISH GRAB', 'TAIL GRAB'];

export class SkiPhysics {
  public pos = new THREE.Vector3();
  public vel = new THREE.Vector3();
  public headingRad = 0;
  public edgeAngle = 0;
  public airborne = false;
  // A passive breakover carries momentum without initiating a trick.
  coastingAir = false;
  private readonly support = new SnowSupport();
  get absorption() { return this.support.absorption; }
  get terrainContact() { return this.support.terrainContact; }
  get braced() { return this.support.braced; }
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
  readonly butter = new ButterTrick();
  public butterChainCount = 0;
  get buttering() { return this.butter.load; }
  get butterSpinYaw() { return this.butter.yaw; }
  get butterVariant() { return this.butter.variant; }
  get butterProgress() { return this.butter.progress; }
  get butterDir() { return this.butter.dir; }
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

  private grindTime = 0;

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
  private backcountryName = '雪场野雪区 BACKCOUNTRY';
  private liftTerminals: { x: number; z: number }[] = [];
  private trailGrid = new Map<number, { trail: TrailData; x: number; z: number }[]>();
  private readonly trailGridCell = 96;
  private cruiseIndex = 0;
  private cruisePhase = 0;
  public lastSlopeChangeRate = 0;
  public airHeight = 0;
  /** Smooth 0..1 deep off-piste powder factor (0 = groomed corduroy piste, 1 = deep fluffy backcountry snowpack) */
  public powderDepth = 0;
  private normalTmp = new THREE.Vector3(0, 1, 0);
  readonly carve = new CarveModel();
  readonly fall = new FallMotion();
  readonly render = new RideFrame();
  private readonly previous = new RideFrame();
  private readonly forward = new THREE.Vector3();
  private readonly lateral = new THREE.Vector3();
  private readonly acceleration = new THREE.Vector3();
  private accumulator = 0;
  private readonly steering = new SteeringSamples();
  private brake = 0;
  private tuck = false;
  private offPiste = false;
  private readonly telemetry = {} as SkiTelemetry;
  private crowdCollider: ((pos: THREE.Vector3, vel: THREE.Vector3, airH: number) => SkierCollisionResult) | null = null;
  private skiJumps: SkiJumpSystem | null = null;
  private onJumpInrun: SkiJumpHill | null = null;
  private jumpFlightHill: SkiJumpHill | null = null;
  private halfpipeAir = false;
  private jumpFlightDistM = 0;
  private flightLift = 0;
  private lastJumpLandingDistM = 0;
  private carveHoldSec = 0;
  private carveActiveSign = 0;
  private carveChain = 0;
  private carveDecaySec = 0;
  private weatherPowderDrag = 0;
  private weatherWindX = 0;
  private weatherWindZ = 0;

  readonly surface: RidingSurface;
  private readonly recovery: RideRecovery;

  constructor(
    private terrain: TerrainField,
    private park: TerrainParkSystem,
    private collisions: CollisionWorld
  ) {
    this.surface = new RidingSurface(terrain);
    this.recovery = new RideRecovery(collisions,terrain);
  }

  public setSkiJumpSystem(sj: SkiJumpSystem): void {
    this.skiJumps = sj;
  }

  public isOnJumpInrun(): boolean {
    return this.onJumpInrun !== null;
  }

  get netLoad() { return this.collisions.net.load; }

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
    this.backcountryName = (name || '雪场') + '野雪区 BACKCOUNTRY';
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
        const key = cx * 65536 + cz;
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
    return (this.style === 'ski' ? skiGrabs : boardGrabs)[this.grabVariant];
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
      this.startElevationM = jumpHill.startY + this.terrain.meta.baseElev;
      this.totalDistanceM = 0;
      this.cruiseIndex = 0;
      this.cruisePhase = 0;
      this.resetMotion();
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
    this.surface.update(6,0);
    this.pos.set(pt.x, this.surface.getHeight(pt.x,pt.z), pt.z);
    const dx = pLook[0] - p0[0];
    const dz = pLook[2] - p0[2];
    this.headingRad = Math.atan2(-dx, -dz);

    const fwdX = -Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    this.vel.set(fwdX * 6.0, 0, fwdZ * 6.0);

    this.startElevationM = this.pos.y + this.terrain.meta.baseElev;
    this.totalDistanceM = 0;
    this.cruiseIndex = idx;
    this.cruisePhase = 0;
    this.resetMotion();
  }

  /** Steep-Style Helicopter Drop-In: spawn anywhere on Jiangjunshan facing cleanly down the natural fall line! */
  public spawnAtWorldPoint(x: number, z: number): void {
    const bound = this.terrain.meta.worldSize * 0.45;
    const {x:cx,z:cz} = this.collisions.freePoint(x,z,bound);
    this.surface.update(5,0);
    const cy = this.surface.getHeight(cx, cz);
    const n = this.surface.getNormal(cx, cz, this.normalTmp, 4.0);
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
    this.startElevationM = cy + this.terrain.meta.baseElev;
    this.totalDistanceM = 0;
    this.resetMotion();
  }

  private startFall(impact: number) {
    this.recovery.reset();
    this.fall.start(impact, this.edgeAngle || this.airFlipPitch);
    this.wipedOut = true;
    this.wipeoutTime = this.airHeight = this.ollieCharge = 0;
    this.coastingAir = this.airborne = this.halfpipeAir = false;
    this.butter.reset();
    this.resetTrickAirState();
    this.carve.reset();
    this.edgeAngle = 0;
    this.jumpFlightHill = null;
  }

  private resetMotion() {
    this.support.reset();
    this.accumulator = 0;
    this.steering.reset();
    this.recovery.reset();
    this.collisions.net.reset();
    this.edgeAngle = 0;
    this.coastingAir = this.airborne = false;
    this.airTime = 0;
    this.landingImpact = 0;
    this.grinding = false;
    this.activeRail = null;
    this.butter.reset();
    this.ollieCharge = 0;
    this.wipedOut = false;
    this.wipeoutTime = 0;
    this.resetTrickAirState();
    this.halfpipeAir = false;
    this.brake = this.railCooldown = this.lastSlopeChangeRate = 0;
    this.tuck = this.offPiste = false;
    this.carve.reset();
    this.powderDepth = this.airHeight = this.fall.down = 0;
    this.prevJumpHeld = false;
    this.render.sample(this);
    this.previous.sample(this);
  }

  private boundaryCooldown=0;

  /** Slow only outward motion over the last 24 metres of usable DEM.
   * Keep tangential velocity and a hard backstop for falls and jumps. */
  private guardBoundary(dt: number) {
    const bound = this.terrain.meta.worldSize*.47-.6;
    this.boundaryCooldown=Math.max(0,this.boundaryCooldown-dt);
    for (let i=0;i<2;i++) {
      const axis = i ? 'z' : 'x';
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

  /** Telemetry is a live view. Snapshot it at the lower-frequency HUD boundary. */
  public step(dt: number, input: ControlInput): SkiTelemetry {
    const h = 1/120;
    this.accumulator += THREE.MathUtils.clamp(dt,0,.05);
    while (this.accumulator >= h-1e-10) {
      this.previous.sample(this);
      this.tick(h,input,this.steering.tick(input.analogSteer ?? 0));
      this.accumulator -= h;
    }
    this.render.sample(this, Math.max(0,this.accumulator/h),this.previous);
    return this.buildTelemetry(this.brake,this.tuck,this.offPiste);
  }

  private controls(brake: number, tuck: boolean, offPiste: boolean) {
    this.brake = brake;
    this.tuck = tuck;
    this.offPiste = offPiste;
  }

  private tick(safeDt: number, input: ControlInput, analogS: number) {
    this.support.begin();
    this.surface.update(Math.hypot(this.vel.x,this.vel.z),safeDt);
    this.lastSlopeChangeRate=0;
    this.landingImpact = Math.max(0, this.landingImpact - safeDt * 3.8);
    this.railCooldown = Math.max(0, this.railCooldown - safeDt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= safeDt;
      if (this.bannerTimer <= 0) this.lastBanner = null;
    }
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= safeDt;
      if (this.comboDecayTimer <= 0) this.comboMultiplier = 1;
    }

    if (this.wipedOut) {
      this.wipeoutTime += safeDt;
      const n = this.surface.getNormal(this.pos.x,this.pos.z,this.normalTmp);
      const recovered = this.fall.step(safeDt,n,this.vel);
      this.headingRad=this.recovery.stand(safeDt,this.pos,this.vel,n,this.headingRad,this.wipeoutTime);
      this.collisions.move(this.pos,this.vel,safeDt,.76,0);
      this.guardBoundary(safeDt);
      this.pos.y = this.surface.getHeight(this.pos.x, this.pos.z);
      if (recovered) {
        this.wipedOut = false;
        this.wipeoutTime = 0;
        if (!this.recovery.active && this.vel.lengthSq() > 1) this.headingRad = Math.atan2(-this.vel.x,-this.vel.z);
      }
      return this.controls(0, false, false);
    }

    if(this.recovery.stepping){
      this.headingRad=this.recovery.stepOut(safeDt,this.pos,this.vel);
      this.pos.y=this.surface.getHeight(this.pos.x,this.pos.z);
      return this.controls(0,false,false);
    }

    // Determine effective controls (supports keyboard + continuous analog mobile virtual joystick!)
    const keySteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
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
      let centerDiff = centerHeading - this.headingRad - this.carve.slip;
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
      let diff = desiredHeading - this.headingRad - this.carve.slip;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = THREE.MathUtils.clamp(diff * 1.65, -1, 1);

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

    const groundH = this.surface.getHeight(this.pos.x, this.pos.z);
    const hpState = this.park.queryHalfpipeWall(this.pos.x, this.pos.z, this.vel.x, this.vel.z);
    const inHalfpipeNow = Boolean(hpState?.inPipe);
    const normal = this.surface.getNormal(this.pos.x, this.pos.z, this.normalTmp, inHalfpipeNow ? 0.75 : 2.2);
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
      const accel = (G * slopeSin * tuckBoost - (input.brake ? 7.5 : 0.25)) * safeDt;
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
        const popBonus = input.jump || this.prevJumpHeld || this.autoCruise ? 2.15 : 0.55;
        const launchVy = nextSpeed * h.lipTan + popBonus;
        this.pos.y = h.lipY + 0.05;
        this.vel.set(h.fx * nextSpeed, launchVy, h.fz * nextSpeed);
        this.onJumpInrun = null;
        this.jumpFlightHill = h;
        this.flightLift = hillLift(this.surface,h);
        this.jumpFlightDistM = 0;
        this.airborne = true;
        this.airTime = 0;
        this.airStartY = this.pos.y;
        this.resetTrickAirState();
        this.prevJumpHeld = input.jump;
        return this.controls(0, true, false);
      }

      const deckY = this.skiJumps!.evalInrunY(h, nextS);
      const slopeDyDs = this.skiJumps!.evalInrunSlope(h, nextS);
      this.pos.y = deckY;
      this.vel.set(h.fx * nextSpeed, nextSpeed * slopeDyDs, h.fz * nextSpeed);
      this.totalDistanceM += nextSpeed * safeDt;
      this.prevJumpHeld = input.jump;
      return this.controls(input.brake ? 0.5 : 0, true, false);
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
      return this.controls(0, false, !onPiste);
    }

    // 2. Ground presses consume the direction and fore/aft controls.
    // Do not simultaneously steer, hockey-stop or pole-push during the skid.
    const butter = this.butter;
    if (this.airborne) {
      if (butter.active) butter.reset();
    } else {
      if (input.trick && !butter.active) {
        const goofy = (this.preferredStance === 'goofy') !== this.ridingSwitch;
        const grade = -normal.x * Math.sin(this.headingRad) - normal.z * Math.cos(this.headingRad);
        butter.start(isSki, this.butterChainCount, goofy, steer, this.edgeAngle,
          braking, tucking, Math.hypot(this.vel.x, this.vel.z), grade, isFreestyle);
      }
      const pressing = butter.active;
      const landed = butter.step(safeDt,input.trick,Math.hypot(this.vel.x,this.vel.z),steer,braking,tucking);
      if (pressing) {
        braking = steer = 0;
        tucking = false;
      }
      if (landed) {
        if (butter.turns % 2) this.ridingSwitch = !this.ridingSwitch;
        this.butterChainCount++;
        this.awardTrick(butter.title(), `${butter.entry} · GROUND FREESTYLE`, butter.points());
      }
      this.vel.x *= butter.glide;
      this.vel.z *= butter.glide;
    }

    // 3. STEERING, CARVING & AERIAL FLIP/SPIN ROTATIONS
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const pow = this.powderDepth;
    const wall = hpState && hpState.inPipe && hpState.wallEnv > .25;
    if (wall || (this.airborne && !this.coastingAir)) {
      this.carve.reset();
      this.edgeAngle += (-steer-this.edgeAngle)*(1-Math.exp(-safeDt*5));
      if (!this.airborne) {
        this.headingRad -= this.edgeAngle * 1.35 * safeDt;
        this.carve.edgeRad = this.edgeAngle*.70;
        this.carve.inclination = this.edgeAngle*.55;
      }
    }
    if (this.airborne && this.jumpFlightHill) {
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
    } else if (this.airborne && !this.coastingAir) {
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

    // Realistic Grounded Ollie Pop (~0.35m quick hop, ~0.85m full charged ollie on flat snow — no moon jumps!)
    let triggerJumpPower = 0;
    if (!this.airborne) {
      if (input.jump) {
        // Weighty ~0.52s full crouch-and-coil charge (quick tap still triggers crisp small hop!)
        this.ollieCharge = Math.min(1.0, this.ollieCharge + safeDt * 1.95);
      } else if (this.prevJumpHeld && this.ollieCharge > 0.02) {
        triggerJumpPower = ((isFreestyle ? 2.65 : 2.35) + this.ollieCharge * (isFreestyle ? 1.65 : 1.45)) * (1.0 - 0.14 * pow);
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
      if (wall) {
        const fwd = this.forward.set(-Math.sin(this.headingRad),0,-Math.cos(this.headingRad));
        const right = this.lateral.set(-fwd.z,0,fwd.x);
        const slopeAccel = this.acceleration.set(0,-G,0).addScaledVector(normal,G*normal.y);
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
        const pipeDecel = pipeMu * G + 0.0014 * pipeSpeedNow * pipeSpeedNow + braking * 14.5;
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
        this.headingRad = this.carve.step(safeDt,this.vel,normal,this.headingRad,isSki,
          steer,braking,tucking,pow,isFreestyle,butter.active,this.ridingSwitch);
        if(!butter.active && !this.airborne && !this.grinding){
          this.headingRad=this.recovery.glide(safeDt,this.pos,this.vel,normal,this.headingRad,
            horizSpeed,steer,tucking,braking,this.carve.slip);
        }else this.recovery.reset();
        this.edgeAngle = THREE.MathUtils.clamp(this.carve.edgeRad / 1.06,-1,1);
        if (horizSpeed>21 && this.park.kickers?.length) approachDrag(this.park.kickers,this.pos,this.vel,safeDt);
      }

      const nextX = this.pos.x + this.vel.x * safeDt;
      const nextZ = this.pos.z + this.vel.z * safeDt;
      const nextGroundH = this.surface.getHeight(nextX, nextZ);
      const terrainSlopeVy = (nextGroundH - groundH) / Math.max(0.001, safeDt);
      this.lastSlopeChangeRate=surfaceLoad(this.surface,this.pos.x,this.pos.z,groundH,this.vel.x,this.vel.z);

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
        this.vel.y = boostVy * .90;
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
        this.vel.y = lipInfo.kicker && lipInfo.onLip
          ? kickerPop(this.surface,lipInfo.kicker,this.pos,this.vel,terrainSlopeVy,triggerJumpPower,safeDt)
          : terrainSlopeVy + triggerJumpPower;
      } else if (!inHalfpipeNow && !butter.active && !this.collisions.net.engaged && horizSpeed>3 &&
                 this.support.release(this.surface,this.pos,this.vel,nextGroundH,safeDt,this.park.kickers)) {
        this.coastingAir = this.airborne = true;
        this.airTime = safeDt;
        this.airStartY = this.pos.y;
      } else if (lipInfo.onLip && lipInfo.kicker && horizSpeed > 7.2) {
        const k = lipInfo.kicker;
        const along = (this.pos.x-k.cx)*k.fx + (this.pos.z-k.cz)*k.fz;
        const approach = this.vel.x*k.fx + this.vel.z*k.fz;
        if (along + safeDt*approach >= 0 && approach > 6) {
          this.airborne = true;
          this.airTime = 0;
          this.airStartY = this.pos.y;
          this.resetTrickAirState();
          this.vel.y = kickerPop(this.surface,k,this.pos,this.vel,terrainSlopeVy,0,safeDt);
        } else {
          this.vel.y = terrainSlopeVy;
        }
      } else {
        this.vel.y = terrainSlopeVy;
      }
    } else {
      // Ballistic Airborne Arc (+ Aerodynamic V-Style Lift during Olympic Ski-Jump Flights & Halfpipe Hangtime!)
      this.airTime += safeDt;
      const lift = this.jumpFlightHill
        ? this.flightLift * Math.min(1.09, (horizSpeed/this.jumpFlightHill.targetSpeedMs)**2) : 0;
      this.vel.y -= (G-lift) * safeDt;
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
      if (!this.coastingAir && this.railCooldown <= 0 && this.airTime > 0.08) {
        const catchRail = this.park.checkRailGrind(this.pos, this.vel.y);
        if (catchRail) {
          this.grinding = true;
          this.activeRail = catchRail.rail;
          this.grindTime = 0;
          this.airborne = false;
          this.pos.set(catchRail.snapX, catchRail.snapY, catchRail.snapZ);
          this.vel.y = 0;
          this.resetTrickAirState();
          return this.controls(0, false, !onPiste);
        }
      }
    }

    // Integrate motion
    const prevY = this.pos.y;
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const airH = this.airborne ? Math.max(0,this.pos.y-groundH) : butter.hop;
    this.collisions.net.walking=this.recovery.active;
    const colRes = this.collisions.move(this.pos,this.vel,safeDt,.55,airH);
    const bump=this.coastingAir || (!!this.terrain.cover && this.surface.prepared(prevX,prevZ)>0);
    this.support.absorb(bump,colRes.hitFence || colRes.hitSolid,safeDt);
    if (colRes.hitSolid && colRes.impactSpeed > 17.5 && !this.autoCruise) {
      // High-speed direct tree/pylon crash -> Steep wipeout!
      this.startFall(colRes.impactSpeed);
      this.awardTrick('碰撞摔倒 WIPEOUT', '高速撞击障碍物', 0, true);
    } else if (this.collisions.net.fallImpact && !this.autoCruise) {
      this.startFall(this.collisions.net.fallImpact);
      this.awardTrick('撞网摔倒 WIPEOUT', '高速撞上防护网', 0, true);
    } else if (!this.recovery.active && (colRes.hitFence || colRes.hitSolid) && !this.airborne && Math.hypot(this.vel.x,this.vel.z)>1) {
      this.headingRad = Math.atan2(-this.vel.x,-this.vel.z)-this.carve.slip;
    }

    // Real Skier-to-Skier & Summit/Trailhead Prep Zone Collisions!
    if (this.crowdCollider && !this.wipedOut) {
      const skCol = this.crowdCollider(this.pos, this.vel, airH);
      if (skCol.collided) {
        this.collisions.resolve(this.pos,this.vel,.55,airH);
        if (skCol.impactSpeed >= 12.2 && !this.autoCruise) {
          this.startFall(skCol.impactSpeed);
          this.landingImpact = 0.88;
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

    const newGroundH = this.surface.getHeight(this.pos.x, this.pos.z);
    this.airHeight = Math.max(0, this.pos.y - newGroundH);
    if (this.coastingAir) {
      if (this.pos.y <= newGroundH) {
        const n = this.surface.getNormal(this.pos.x,this.pos.z,this.normalTmp,.75);
        const impact = Math.max(0,-this.vel.dot(n));
        this.vel.y = -(this.vel.x*n.x+this.vel.z*n.z)/Math.max(.3,n.y);
        this.pos.y = newGroundH;
        this.coastingAir = this.airborne = false;
        this.airTime = 0;
        this.landingImpact = .68*THREE.MathUtils.smoothstep(impact,1,9);
      }
    } else if (this.airborne) {
      if (this.pos.y <= newGroundH) {
        const wasHalfpipeAir = this.halfpipeAir;
        this.pos.y = newGroundH;
        this.airborne = false;
        this.halfpipeAir = false;
        const landN = this.surface.getNormal(this.pos.x,this.pos.z,this.normalTmp,.75);
        const normalSpeed = Math.max(0,-this.vel.dot(landN));
        this.landingImpact = THREE.MathUtils.smoothstep(normalSpeed, .35, 8.6);

        // HALFPIPE TRANSITION LANDING ENERGY CONSERVATION:
        // Project full 3D downward impact velocity onto the curved U-wall tangent plane so vertical fall converts
        // directly into explosive cross-pipe momentum straight toward the opposite wall!
        const landHp = this.park.queryHalfpipeWall(this.pos.x, this.pos.z, this.vel.x, this.vel.z);
        if (landHp && landHp.onWall) {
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
          this.startFall(normalSpeed);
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
      // A short, snow-relative pop stays in the ground trick controller.
      // It has collision clearance but cannot also trigger an aerial grab.
      const stable = !butter.active && !inHalfpipeNow && !this.wipedOut && !colRes.hitSolid &&
        (!colRes.hitFence || this.terrainContact);
      this.airHeight = this.support.settle(this.vel,prevY,newGroundH,safeDt,stable,butter.hop);
      this.pos.y = newGroundH + this.airHeight;
      // Rhythmic Pure-Alpine S-Turn Carving Flow System ("完美换刃 PERFECT CARVE ×N")!
      if (!this.grinding && !this.wipedOut && onPiste && this.carve.linking && horizSpeed > 11.8 && braking < 0.08 && Math.abs(this.edgeAngle) > 0.46) {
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
                `立刃 ${Math.round(THREE.MathUtils.radToDeg(Math.abs(this.carve.edgeRad)))}° · 节奏刻滑心流`,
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
    return this.controls(braking, tucking, !onPiste);
  }

  private buildTelemetry(braking: number, tucking: boolean, offPiste: boolean): SkiTelemetry {
    const normal = this.surface.getNormal(this.pos.x, this.pos.z, this.normalTmp);
    const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(normal.y, -1, 1)));

    // O(1) spatial-grid trail lookup (eliminates per-frame O(32 * N) brute-force scan!)
    let nearestTrail = this.activeTrail;
    let bestDist = 95;
    const gcx = Math.floor(this.pos.x / this.trailGridCell);
    const gcz = Math.floor(this.pos.z / this.trailGridCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.trailGrid.get((gcx + dx)*65536 + gcz + dz);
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
    } else if (this.airborne && !this.coastingAir && this.airTime > 0.15) {
      if (this.airTotalFlipDeg > 110) liveTrickText = this.airFlipSignedDeg < 0 ? '前空翻 FRONTFLIP' : '后空翻 BACKFLIP';
      if (this.airTotalSpinDeg > 100) liveTrickText += (liveTrickText ? ' + ' : '') + Math.round(this.airTotalSpinDeg / 90) * 90 + '°';
      if (this.grabbing) liveTrickText += (liveTrickText ? ' + ' : '') + this.getGrabName();
      if (!liveTrickText) liveTrickText = `AIR ${this.airTime.toFixed(1)}S`;
      liveTrickPoints = Math.round(this.airTime * 300 + this.airTotalSpinDeg * 2 + this.airTotalFlipDeg * 3.2 + this.airGrabTime * 500);
    } else if (this.butter.active) {
      liveTrickText = this.butter.label;
      liveTrickPoints = this.butterVariant >= 2 ? 420 : 360;
    }

    const effectiveStance: StanceMode =
      (this.preferredStance === 'goofy') !== this.ridingSwitch ? 'goofy' : 'regular';

    const t = this.telemetry;
    const flip = ((this.airFlipPitch % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI);
    t.speedKmh = Math.round(speedMs * 3.6);
    t.elevationM = Math.round(elevM);
    t.slopeDeg = Math.round(slopeDeg * 10) / 10;
    t.verticalDroppedM = Math.max(0, Math.round(this.startElevationM - elevM));
    t.distanceM = Math.round(this.totalDistanceM);
    t.edgeAngleDeg = Math.round(THREE.MathUtils.radToDeg(Math.abs(this.carve.edgeRad)));
    t.airborne = this.airborne || this.butter.hop > 0;
    t.airTimeSec = Math.round(this.airTime * 10) / 10;
    t.grinding = this.grinding;
    t.buttering = this.butter.active;
    t.wipedOut = this.wipedOut;
    t.inBackcountry = inBackcountry;
    t.inPark = inPark;
    t.ollieCharge = this.ollieCharge;
    t.liveTrickText = liveTrickText;
    t.liveTrickPoints = liveTrickPoints;
    t.totalScore = this.totalScore;
    t.comboMultiplier = this.comboMultiplier;
    t.lastBanner = this.lastBanner;
    t.currentTrailName = bestDist < 85 && nearestTrail ? nearestTrail.name : this.backcountryName;
    t.currentTrailDiff = bestDist < 85 && nearestTrail ? nearestTrail.difficulty : 'expert';
    t.headingDeg = Math.round(headingDeg);
    t.posX = this.pos.x;
    t.posZ = this.pos.z;
    t.carvingIntensity = Math.abs(this.edgeAngle) * Math.min(1, speedMs / 16);
    t.brakingIntensity = Math.min(1,Math.max(braking*.46,Math.abs(Math.sin(this.carve.slip))*1.36))
      * Math.min(1,speedMs/8);
    t.tucking = tucking;
    t.airFlipDeg = this.airborne && this.airTotalFlipDeg > 35 ? Math.round(THREE.MathUtils.radToDeg(flip)) : 0;
    t.stompReady = !this.airborne || this.airTotalFlipDeg <= 35 || Math.min(flip,2*Math.PI-flip)<.95;
    t.carveChain = this.carveChain;
    t.ridingSwitch = this.ridingSwitch;
    t.effectiveStance = effectiveStance;
    return t;
  }
}
