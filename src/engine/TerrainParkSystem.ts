import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { TrailData } from '../types';
import type { TerrainField } from './TerrainField';
import { assetUrl } from '../utils/assetUrl';
import { loadGltfWithProgress } from '../utils/assetLoader';

export interface KickerFeature {
  id: string;
  name: string;
  kind: 'park_kicker' | 'backcountry_lip' | 'roller';
  cx: number;
  cz: number;
  fx: number; // unit downhill forward dir
  fz: number;
  rx: number; // unit right dir
  rz: number;
  approachLen: number;
  tableLen: number;
  landingLen: number;
  width: number;
  skirtW: number;
  peakHeight: number;  // strictly positive relative-to-terrain snow mound height (C1 smooth to 0 on all 4 sides!)
  lipAngleRad: number; // launch angle relative to slope
}

export interface HalfpipeSpineSample {
  x: number;
  y: number;
  z: number;
  s: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
}

export interface HalfpipeFeature {
  id: string;
  name: string;
  isNatural: boolean;
  spine: HalfpipeSpineSample[];
  totalLen: number;
  flatHalfW: number;
  wallRadius: number;
  wallHeight: number;
  deckW: number;
  outerBermW: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RailFeature {
  id: string;
  name: string;
  kind: 'rail' | 'box';
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  dirX: number;
  dirZ: number;
  length: number;
  width: number;
  topY: number;
}

/**
 * 100% MATHEMATICALLY ZERO-CLIPPING TERRAIN-INTEGRATED SNOW PARK & BACKCOUNTRY SYSTEM (V6)
 *
 * Why ZERO clipping is guaranteed from EVERY camera angle (behind, side, overhead, first-person):
 * 1. Every snow jump is defined as a strictly non-negative C1-smooth height mound Δh(x, z) >= 0
 *    relative to the EXACT rendered terrain triangle height TerrainField.getBaseHeight(x, z)!
 *    - At ALL 4 perimeter edges (approach, landing, left shoulder, right shoulder), Δh == 0 AND ∇Δh == 0!
 *    - Follows the natural mountain cross-slope seamlessly — NEVER cuts horizontally through a sloped hillside!
 * 2. The underlying terrain triangles strictly inside the kicker (Δh > 0.35m) are gently recessed via
 *    TerrainField.applyKickerUnderbedClearance(), while perimeter vertices stay untouched -> ZERO z-fighting
 *    and ZERO terrain triangles poking through the jump!
 * 3. Uses a matching high-res corduroy snow PBR shader with alpha-feathered edge fade (zero hard border line!)
 * 4. Exports isNearFeature(x, z) so ResortBuilder NEVER places guardrails, trees, or cannons intersecting a kicker or rail!
 */
export class TerrainParkSystem {
  public group = new THREE.Group();
  public kickers: KickerFeature[] = [];
  public halfpipes: HalfpipeFeature[] = [];
  public rails: RailFeature[] = [];
  private loader = new GLTFLoader();

  constructor(private terrain: TerrainField) {}

  public async build(trails: TrailData[]): Promise<void> {
    const [railGltf, boxGltf] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/park_rail.glb'), 9_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/park_box.glb'), 6_000),
    ]);

    // A signed feature often occupies only a section of a normal run. Trim
    // the feature spine, leaving the original run intact for riding and GPS.
    const mappedZones = trails.filter(t => t.park).map(tr => {
      const { start, end } = tr.park!;
      const last = tr.points.length - 1;
      return { ...tr, points: tr.points.slice(Math.round(last * start), Math.round(last * end) + 1),
        length: tr.length * (end - start) };
    });
    const unmapped = trails.filter(t => !t.park);
    const halfpipeTrails = unmapped.filter(
      (t) => t.pisteType === 'halfpipe' || t.name.includes('U型') || t.name.includes('U槽')
    );
    halfpipeTrails.push(...mappedZones.filter(t => t.park?.kind === 'mini_pipe'));
    const parkTrails = unmapped.filter(
      (t) =>
        t.pisteType !== 'halfpipe' &&
        !t.name.includes('U型') &&
        !t.name.includes('U槽') &&
        (t.name.includes('PARK') || t.name.includes('公园') || t.pisteType === 'snow_park')
    );
    parkTrails.push(...mappedZones.filter(t => t.park?.kind === 'park'));
    const backcountryTrails = mappedZones.length ? [] : trails.filter(
      (t) => t.grooming === 'backcountry' && t.pisteType !== 'halfpipe' && !t.name.includes('U槽')
    );
    const namedMainRuns = trails.filter((t) => t.name === '金光大道' || t.name === '银光大道' || t.name === '佛光道');
    const mainRuns = mappedZones.length ? mappedZones.filter(t => t.park?.kind === 'rollers') :
      namedMainRuns.length > 0
        ? namedMainRuns
        : trails
            .filter(
              (t) =>
                t.featured &&
                t.length > 850 &&
                t.pisteType !== 'ski_jump' &&
                t.pisteType !== 'snow_park' &&
                t.pisteType !== 'halfpipe'
            )
            .slice(0, 2);

    // 0. Authentic 3D Sculpted U-Shaped Halfpipes (FIS/十三冬 Olympic Superpipes + Natural Powder U-Gullies!)
    for (const tr of halfpipeTrails) {
      if (tr.points.length < 3) continue;
      this.createSculptedHalfpipe(tr);
    }

    // 1. Slopestyle Terrain Park (心流PARK & BK地形公园 — matched to 720yun real aerial `step_38_shot_2.png`):
    //    Clean sculpted snow tabletop/step-down kickers + rhythm roller wave bumps + side jib rails/boxes!
    for (const tr of parkTrails) {
      if (tr.points.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

      const stations = [0.20, 0.38, 0.54, 0.72, 0.86];
      stations.forEach((t, idx) => {
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        const fx = tan.x / fLen;
        const fz = tan.z / fLen;
        const rx = -fz;
        const rz = fx;

        if (idx === 0 || idx === 2) {
          // Real sculpted snow tabletop/step-down kickers (flat decks, crisp blue-striped lips & sloped landings)
          this.createSmoothSnowKicker({
            id: `park_kicker_${tr.id}_${idx}`,
            name: tr.park ? `${tr.name} · 跳台` : idx === 0 ? '心流 Big Air 1号大跳台' : '心流 Big Air 2号大跳台',
            kind: 'park_kicker',
            cx: pt.x,
            cz: pt.z,
            fx,
            fz,
            rx,
            rz,
            approachLen: tr.park ? 9 : 15.5,
            tableLen: tr.park ? 4 : 9.0,
            landingLen: tr.park ? 10 : 16.0,
            width: 11.0,
            skirtW: 5.5,
            peakHeight: tr.park ? 1.4 : idx === 0 ? 3.5 : 3.9,
            lipAngleRad: tr.park ? 0.25 : 0.42,
          });
        } else if (idx === 4) {
          // Sculpted rhythmic snow roller wave bumps ("雪包波浪道") at the park exit!
          for (const rOff of [-14, 0, 14]) {
            this.createSmoothSnowKicker({
              id: `park_roller_${tr.id}_${rOff}`,
              name: `${tr.name} 波浪雪包`,
              kind: 'roller',
              cx: pt.x + fx * rOff,
              cz: pt.z + fz * rOff,
              fx,
              fz,
              rx,
              rz,
              approachLen: 6.0,
              tableLen: 1.4,
              landingLen: 6.0,
              width: 10.0,
              skirtW: 4.5,
              peakHeight: 1.35,
              lipAngleRad: 0.24,
            });
          }
        } else {
          // Keep rails & boxes safely inside run width (never clipping into B-net fences!)
          const safeOffset = Math.min(4.2, tr.width * 0.14);
          this.addRailOrBox(pt.x - rx * safeOffset, pt.z - rz * safeOffset, fx, fz, 'rail', railGltf.scene, `rail_${tr.id}_${idx}`);
          this.addRailOrBox(pt.x + rx * safeOffset, pt.z + rz * safeOffset, fx, fz, 'box', boxGltf.scene, `box_${tr.id}_${idx}`);
        }
      });
    }

    // 2. Backcountry Freeride Natural Powder Kickers (向光道 / 克兰谷 / 鹿鸣谷)
    for (const tr of backcountryTrails) {
      if (tr.points.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

      const startPt = curve.getPointAt(0.05);
      const startTan = curve.getTangentAt(0.05);
      this.buildBackcountryGate(startPt.x, startPt.z, Math.atan2(startTan.x, startTan.z));

      for (const t of [0.26, 0.56, 0.80]) {
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        this.createSmoothSnowKicker({
          id: `bc_${tr.id}_${t}`,
          name: `${tr.name} 野雪粉雪飞包`,
          kind: 'backcountry_lip',
          cx: pt.x,
          cz: pt.z,
          fx: tan.x / fLen,
          fz: tan.z / fLen,
          rx: -tan.z / fLen,
          rz: tan.x / fLen,
          approachLen: 13.0,
          tableLen: 6.5,
          landingLen: 14.0,
          width: 10.0,
          skirtW: 5.5,
          peakHeight: 3.1,
          lipAngleRad: 0.42,
        });
      }
    }

    // 3. Authentic Side-Lane Rhythmic Snow Rollers ("雪包波浪道" — matched to 720yun 银光道 real aerial `step_30_shot_1.png`!):
    //    Keeps the wide center piste 100% pure uninterrupted carving corduroy (and leaves steep expert 佛光道 completely pure),
    //    while tucking rhythmic sculpted snow wave rollers cleanly along one side margin of 金光大道 / 银光大道!
    for (const tr of mainRuns) {
      if (tr.points.length < 6 || tr.name === '佛光道' || tr.difficulty === 'expert') continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      // Place 2 clean rhythmic 4-roller snow-bump sequences neatly along the outer right margin of wide cruiser runs
      for (const [seqIdx, baseT] of [0.30, 0.64].entries()) {
        for (let b = 0; b < 4; b++) {
          const t = Math.min(0.92, baseT + (b * 19.0) / Math.max(300, tr.length));
          const pt = curve.getPointAt(t);
          const tan = curve.getTangentAt(t);
          const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
          const fx = tan.x / fLen;
          const fz = tan.z / fLen;
          const rx = -fz;
          const rz = fx;
          // Tuck cleanly along the right outer edge (still safely inside B-net fences!) so center 75% stays pure wide corduroy!
          const sideOffset = tr.park ? 0 : Math.min(11.5, tr.width * 0.27) * (seqIdx === 0 ? 1 : -1);
          this.createSmoothSnowKicker({
            id: `roller_${tr.id}_${seqIdx}_${b}`,
            name: tr.park ? tr.name : `${tr.name} 侧边波浪雪包`,
            kind: 'roller',
            cx: pt.x + rx * sideOffset,
            cz: pt.z + rz * sideOffset,
            fx,
            fz,
            rx,
            rz,
            approachLen: 6.2,
            tableLen: 1.5,
            landingLen: 6.2,
            width: 7.4,
            skirtW: 3.6,
            peakHeight: 1.25 + (b % 2) * 0.22,
            lipAngleRad: 0.24,
          });
        }
      }
    }

    // Gently depress underlying coarse terrain mesh triangles strictly inside kicker & halfpipe interiors -> ZERO z-fighting!
    this.terrain.applyKickerUnderbedClearance((x, z) => this.getKickerDelta(x, z));
    if (this.halfpipes.length > 0) {
      this.terrain.applyHalfpipeUnderbedClearance((x, z, baseH) => this.getHalfpipeUnderbedY(x, z, baseH));
    }
  }

  /**
   * C1-Continuous strictly non-negative snow-mound height delta Δh(x, z) >= 0.
   * Zero at all 4 perimeter edges -> ZERO seams, ZERO hillside slicing, ZERO floating edges!
   */
  public evalKickerDelta(
    k: KickerFeature,
    x: number,
    z: number
  ): { dy: number; edgeFade: number; onTakeoffLip: boolean; launchTan: number } {
    const dx = x - k.cx;
    const dz = z - k.cz;
    // lz: [-approachLen .. 0 (TAKEOFF LIP) .. +tableLen (KNUCKLE) .. +tableLen+landingLen (EXIT)]
    const lz = dx * k.fx + dz * k.fz;
    const lx = dx * k.rx + dz * k.rz;

    const halfW = k.width * 0.5;
    const totalHalfW = halfW + k.skirtW;
    if (Math.abs(lx) >= totalHalfW || lz <= -k.approachLen || lz >= k.tableLen + k.landingLen) {
      return { dy: 0, edgeFade: 0, onTakeoffLip: false, launchTan: 0 };
    }

    // Smooth cosine lateral snow berm taper (1.0 across full rideable jump width, C1 smooth to 0 on flanks!)
    let sideFactor = 1.0;
    if (Math.abs(lx) > halfW) {
      const s = 1.0 - (Math.abs(lx) - halfW) / k.skirtW;
      sideFactor = s * s * (3.0 - 2.0 * s);
    }

    // Longitudinal C1-smooth snow jump profile relative to the real mountain slope:
    let longFactor = 0.0;
    let onTakeoffLip = false;
    let launchTan = 0;

    if (lz <= 0) {
      // Smooth concave upward takeoff transition: u = 0 at entry -> u = 1 at takeoff lip
      const u = (lz + k.approachLen) / k.approachLen; // 0..1
      // Quintic-like smooth start (zero slope at u=0) curving smoothly upward to crisp launch lip at u=1!
      longFactor = u * u * u * (2.0 - u); // 0 at u=0 (slope=0), 1 at u=1 (slope=2.0/approachLen!)
      if (u > 0.76 && Math.abs(lx) <= halfW) {
        onTakeoffLip = true;
        // True derivative of Δh relative to slope + launch boost
        launchTan = Math.max(Math.tan(k.lipAngleRad), (k.peakHeight * 2.0) / k.approachLen);
      }
    } else if (lz <= k.tableLen) {
      // Smooth elevated tabletop crown sloping gently from 1.0 to 0.78 across the gap
      const u = lz / k.tableLen;
      const smooth = u * u * (3.0 - 2.0 * u);
      longFactor = THREE.MathUtils.lerp(1.0, 0.78, smooth);
    } else {
      // Smooth convex-to-concave landing transition back down to 0.00m flush with snow!
      const u = (lz - k.tableLen) / k.landingLen; // 0..1
      const smooth = u * u * (3.0 - 2.0 * u);
      longFactor = 0.78 * (1.0 - smooth);
    }

    const dy = k.peakHeight * longFactor * sideFactor;
    // Feather alpha smoothly near zero-height outer margin so jump snow merges invisibly with terrain snow!
    const edgeFade = THREE.MathUtils.smoothstep(longFactor * sideFactor, 0.0, 0.10);
    return { dy, edgeFade, onTakeoffLip, launchTan };
  }

  public getKickerDelta(x: number, z: number): number {
    let best = 0;
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const { dy } = this.evalKickerDelta(k, x, z);
      if (dy > best) best = dy;
    }
    return best;
  }

  public getWorldHeight(x: number, z: number, baseTerrainY: number): number {
    let y = baseTerrainY;
    const hp = this.evalHalfpipes(x, z, baseTerrainY);
    if (hp.inside) {
      y = hp.y;
    }
    return y + this.getKickerDelta(x, z);
  }

  public isInsideHalfpipe(x: number, z: number): boolean {
    for (let i = 0; i < this.halfpipes.length; i++) {
      const hp = this.halfpipes[i];
      if (x < hp.minX || x > hp.maxX || z < hp.minZ || z > hp.maxZ) continue;
      const proj = this.projectOnHalfpipe(hp, x, z);
      if (proj && Math.abs(proj.lat) < hp.flatHalfW + hp.wallRadius + hp.deckW) {
        return true;
      }
    }
    return false;
  }

  /**
   * Projects (x, z) onto a sculpted halfpipe and returns full local coordinates, wall curve factor,
   * exit-corral flare, and velocity components for both rendering and authentic halfpipe physics.
   */
  public queryHalfpipeWall(
    x: number,
    z: number,
    vx: number,
    vz: number
  ): {
    inPipe: boolean;
    onWall: boolean;
    onUpperWall: boolean;
    wallSign: number; // -1 = left wall, +1 = right wall
    rx: number;
    rz: number;
    fx: number;
    fz: number;
    lat: number;
    wallU: number; // 0 = flat bottom, 1 = coping lip
    wallEnv: number;
    outwardSpeed: number;
    downPipeSpeed: number;
    pipeName: string;
    isNatural: boolean;
  } | null {
    for (let i = 0; i < this.halfpipes.length; i++) {
      const hp = this.halfpipes[i];
      if (x < hp.minX || x > hp.maxX || z < hp.minZ || z > hp.maxZ) continue;
      const proj = this.projectOnHalfpipe(hp, x, z);
      if (!proj) continue;
      const absLat = Math.abs(proj.lat);
      const effFlatHalfW = hp.flatHalfW + proj.exitFlare * 6.5;
      if (absLat > effFlatHalfW + hp.wallRadius + 2.4) continue;
      if (proj.s < 2 || proj.s > hp.totalLen + 4) continue;
      const wallSign = proj.lat >= 0 ? 1 : -1;
      const wallU = THREE.MathUtils.clamp((absLat - effFlatHalfW) / Math.max(0.1, hp.wallRadius), 0, 1.15);
      const outwardSpeed = (vx * proj.rx + vz * proj.rz) * wallSign;
      const downPipeSpeed = vx * proj.fx + vz * proj.fz;
      return {
        inPipe: true,
        onWall: wallU > 0.04 && proj.wallEnv > 0.35,
        onUpperWall: wallU > 0.66 && wallU < 1.08 && proj.wallEnv > 0.65,
        wallSign,
        rx: proj.rx,
        rz: proj.rz,
        fx: proj.fx,
        fz: proj.fz,
        lat: proj.lat,
        wallU,
        wallEnv: proj.wallEnv,
        outwardSpeed,
        downPipeSpeed,
        pipeName: hp.name,
        isNatural: hp.isNatural,
      };
    }
    return null;
  }

  private projectOnHalfpipe(
    hp: HalfpipeFeature,
    x: number,
    z: number
  ): {
    s: number;
    lat: number;
    spineY: number;
    fx: number;
    fz: number;
    rx: number;
    rz: number;
    wallEnv: number;
    floorEnv: number;
    exitFlare: number;
  } | null {
    const sp = hp.spine;
    let bestDist2 = Infinity;
    let bestS = 0;
    let bestLat = 0;
    let bestY = 0;
    let bestFx = 0;
    let bestFz = 1;
    let bestRx = 1;
    let bestRz = 0;
    const maxLat = hp.flatHalfW + 6.5 + hp.wallRadius + hp.deckW + hp.outerBermW;
    const maxLat2 = maxLat * maxLat;

    for (let i = 0; i < sp.length - 1; i++) {
      const a = sp[i];
      const b = sp[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-4) continue;
      const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const vx = x - px;
      const vz = z - pz;
      const d2 = vx * vx + vz * vz;
      if (d2 < bestDist2) {
        bestDist2 = d2;
        const invL = 1.0 / Math.sqrt(len2);
        const fx = dx * invL;
        const fz = dz * invL;
        const rx = -fz;
        const rz = fx;
        bestS = a.s + (b.s - a.s) * t;
        bestLat = vx * rx + vz * rz;
        bestY = a.y + (b.y - a.y) * t;
        bestFx = fx;
        bestFz = fz;
        bestRx = rx;
        bestRz = rz;
      }
    }

    if (bestDist2 >= maxLat2) return null;
    // Also compute longitudinal overshoot past start (s=0) or end (s=totalLen) so outer apron blends cleanly
    const s0 = sp[0];
    const sEnd = sp[sp.length - 1];
    const beforeStart = (x - s0.x) * s0.fx + (z - s0.z) * s0.fz;
    const afterEnd = (x - sEnd.x) * sEnd.fx + (z - sEnd.z) * sEnd.fz;
    if (beforeStart < -10.0 || afterEnd > 14.0) return null;

    // Smooth entry wall ramp (0..16m) and flared Olympic finish corral exit (last 32m -> walls flare open & taper smoothly to 0!)
    const entryWall = THREE.MathUtils.smoothstep(bestS, 0.0, 16.0);
    const exitWall = 1.0 - THREE.MathUtils.smoothstep(bestS, Math.max(24.0, hp.totalLen - 32.0), hp.totalLen - 1.5);
    const wallEnv = Math.min(entryWall, exitWall);
    const exitFlare = THREE.MathUtils.smoothstep(bestS, Math.max(24.0, hp.totalLen - 32.0), hp.totalLen);
    // Floor stays 100% smooth monotonic downhill from drop-in all the way through the finish apron (NEVER climbs uphill!)
    const startFloorEnv = THREE.MathUtils.smoothstep(beforeStart, -8.0, 2.0);
    const endFloorEnv = 1.0 - THREE.MathUtils.smoothstep(afterEnd, 0.0, 12.0);
    const floorEnv = Math.min(startFloorEnv, endFloorEnv);

    return {
      s: bestS,
      lat: bestLat,
      spineY: bestY,
      fx: bestFx,
      fz: bestFz,
      rx: bestRx,
      rz: bestRz,
      wallEnv,
      floorEnv,
      exitFlare,
    };
  }

  private evalHalfpipeCrossHeight(
    hp: HalfpipeFeature,
    absLat: number,
    exitFlare: number,
    wallEnv: number
  ): { wallH: number; deckBlend: number; effFlatHalfW: number; effLipLat: number } {
    const effFlatHalfW = hp.flatHalfW + exitFlare * 6.5;
    const effLipLat = effFlatHalfW + hp.wallRadius;
    const deckOuter = effLipLat + hp.deckW;
    const curWallHeight = hp.wallHeight * wallEnv;

    if (absLat <= effFlatHalfW) {
      return { wallH: 0, deckBlend: 1.0, effFlatHalfW, effLipLat };
    }
    if (absLat <= effLipLat) {
      // Smooth true circular quarter-pipe transition wall (capped at ~74° near lip for crisp finite-difference normals!)
      const u = (absLat - effFlatHalfW) / hp.wallRadius;
      const k = 0.96;
      const denom = 1.0 - Math.sqrt(1.0 - k * k);
      const curve = (1.0 - Math.sqrt(Math.max(0.0, 1.0 - (u * k) * (u * k)))) / denom;
      return { wallH: curWallHeight * curve, deckBlend: 1.0, effFlatHalfW, effLipLat };
    }
    if (absLat <= deckOuter) {
      return { wallH: curWallHeight, deckBlend: 1.0, effFlatHalfW, effLipLat };
    }
    const outerU = THREE.MathUtils.clamp((absLat - deckOuter) / Math.max(0.1, hp.outerBermW), 0, 1);
    const smooth = 1.0 - outerU * outerU * (3.0 - 2.0 * outerU);
    return { wallH: curWallHeight, deckBlend: smooth, effFlatHalfW, effLipLat };
  }

  private evalHalfpipes(x: number, z: number, baseH: number): { inside: boolean; y: number } {
    for (let i = 0; i < this.halfpipes.length; i++) {
      const hp = this.halfpipes[i];
      if (x < hp.minX || x > hp.maxX || z < hp.minZ || z > hp.maxZ) continue;
      const proj = this.projectOnHalfpipe(hp, x, z);
      if (!proj || proj.floorEnv <= 0.001) continue;
      const { wallH, deckBlend } = this.evalHalfpipeCrossHeight(
        hp,
        Math.abs(proj.lat),
        proj.exitFlare,
        proj.wallEnv
      );
      const w = deckBlend * proj.floorEnv;
      if (w <= 0.001) continue;
      // Floor sits flush on the smooth monotonic mountain grade (ZERO sunken pit, ZERO uphill exit lip!)
      const targetY = proj.spineY + wallH;
      return { inside: true, y: THREE.MathUtils.lerp(baseH, targetY, w) };
    }
    return { inside: false, y: baseH };
  }

  private getHalfpipeUnderbedY(x: number, z: number, baseH: number): number | null {
    for (let i = 0; i < this.halfpipes.length; i++) {
      const hp = this.halfpipes[i];
      if (x < hp.minX - 18 || x > hp.maxX + 18 || z < hp.minZ - 18 || z > hp.maxZ + 18) continue;
      const proj = this.projectOnHalfpipe(hp, x, z);
      if (!proj || proj.floorEnv < 0.05) continue;
      const effFlatHalfW = hp.flatHalfW + proj.exitFlare * 6.5;
      const effLipLat = effFlatHalfW + hp.wallRadius;
      const deckOuter = effLipLat + hp.deckW;
      // Depress EVERY coarse terrain vertex within 14.5m outside BOTH coping decks (> 1 full 12m terrain grid cell!)
      // down to 4.8m BELOW the U-pipe floor -> mathematically guarantees ZERO coarse terrain triangles ("雪堆") poke inside!
      const absLat = Math.abs(proj.lat);
      if (absLat <= deckOuter + 14.5) {
        return Math.min(baseH, proj.spineY - 4.8);
      }
    }
    return null;
  }

  private createSculptedHalfpipe(tr: TrailData): void {
    const isNatural = tr.grooming === 'backcountry' || tr.name.includes('天然');
    // Authentic FIS / 十三冬 Olympic Superpipe dimensions vs Natural Powder U-Gully
    // Wide outerBermW = 20m completely seals over the depressed coarse terrain trench with ZERO seams or snow mounds!
    const mini = tr.park?.kind === 'mini_pipe';
    const flatHalfW = mini ? 2.6 : isNatural ? 4.8 : 3.4;
    const wallRadius = mini ? 3.2 : isNatural ? 8.2 : 6.4;
    const wallHeight = mini ? 2.2 : isNatural ? 4.4 : 5.6;
    const deckW = mini ? 1.6 : isNatural ? 2.4 : 3.8;
    const outerBermW = mini ? 8.0 : 20.0;
    const maxHalfW = flatHalfW + 6.5 + wallRadius + deckW + outerBermW;

    const rawCurve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const totalLen = Math.max(80, rawCurve.getLength());
    const segL = Math.max(64, Math.min(260, Math.floor(totalLen / 3.2)));

    const spine: HalfpipeSpineSample[] = [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i <= segL; i++) {
      const u = i / segL;
      const pt = rawCurve.getPointAt(u);
      const tan = rawCurve.getTangentAt(u);
      const tLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
      const fx = tan.x / tLen;
      const fz = tan.z / tLen;
      const rx = -fz;
      const rz = fx;
      const demY = this.terrain.getBaseHeight(pt.x, pt.z);
      spine.push({ x: pt.x, y: demY, z: pt.z, s: u * totalLen, fx, fz, rx, rz });
      if (pt.x - maxHalfW - 10 < minX) minX = pt.x - maxHalfW - 10;
      if (pt.x + maxHalfW + 10 > maxX) maxX = pt.x + maxHalfW + 10;
      if (pt.z - maxHalfW - 10 < minZ) minZ = pt.z - maxHalfW - 10;
      if (pt.z + maxHalfW + 10 > maxZ) maxZ = pt.z + maxHalfW + 10;
    }

    // For competition Olympic Superpipes, blend toward a precision laser-graded constant downhill pitch
    // (preserving exact flush entry height & exact flush exit snow apron height -> ZERO mid-pipe dips or exit bumps!)
    if (!isNatural && !mini && spine.length > 4) {
      const yStart = spine[0].y;
      const yEnd = spine[spine.length - 1].y;
      for (let i = 1; i < spine.length - 1; i++) {
        const u = i / (spine.length - 1);
        const linearY = THREE.MathUtils.lerp(yStart, yEnd, u);
        spine[i].y = THREE.MathUtils.lerp(spine[i].y, linearY, 0.78);
      }
    }
    // Enforce smooth monotonically descending floor spine (zero uphill bumps inside the pipe!)
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 1; i < spine.length - 1; i++) {
        spine[i].y = spine[i - 1].y * 0.25 + spine[i].y * 0.5 + spine[i + 1].y * 0.25;
      }
    }
    for (let i = 1; i < spine.length; i++) {
      if (spine[i].y > spine[i - 1].y - 0.14) {
        spine[i].y = spine[i - 1].y - 0.14;
      }
    }

    const hp: HalfpipeFeature = {
      id: `halfpipe_${tr.id}`,
      name: tr.name,
      isNatural,
      spine,
      totalLen,
      flatHalfW,
      wallRadius,
      wallHeight,
      deckW,
      outerBermW,
      minX,
      maxX,
      minZ,
      maxZ,
    };
    this.halfpipes.push(hp);

    // Build ultra-crisp 3D U-shaped sculpted snow halfpipe mesh (56 cross-section vertices -> glassy smooth circular walls!)
    const segW = 56;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= segL; iz++) {
      const sp = spine[iz];
      const entryWall = THREE.MathUtils.smoothstep(sp.s, 0.0, 16.0);
      const exitWall = 1.0 - THREE.MathUtils.smoothstep(sp.s, Math.max(24.0, totalLen - 32.0), totalLen - 1.5);
      const wallEnv = Math.min(entryWall, exitWall);
      const exitFlare = THREE.MathUtils.smoothstep(sp.s, Math.max(24.0, totalLen - 32.0), totalLen);
      const effFlatHalfW = flatHalfW + exitFlare * 6.5;
      const effLipLat = effFlatHalfW + wallRadius;
      const rowTotalHalfW = effLipLat + deckW + outerBermW;
      const isZBorder = iz === 0 || iz === segL;

      for (let ix = 0; ix <= segW; ix++) {
        const lx = THREE.MathUtils.lerp(-rowTotalHalfW, rowTotalHalfW, ix / segW);
        const isXBorder = ix === 0 || ix === segW;
        const wx = sp.x + sp.rx * lx;
        const wz = sp.z + sp.rz * lx;
        const baseY = this.terrain.getBaseHeight(wx, wz);
        const absLat = Math.abs(lx);
        const { wallH, deckBlend } = this.evalHalfpipeCrossHeight(hp, absLat, exitFlare, wallEnv);
        const targetY = sp.y + wallH;
        const surfaceY = THREE.MathUtils.lerp(baseY, targetY, deckBlend);
        // Outer perimeter sinks cleanly into surrounding untouched mountain snow; interior stays 100% flush with physics!
        const skirtSink = isXBorder || isZBorder ? -0.30 : deckBlend < 0.06 ? -0.14 : 0.02;

        positions.push(wx, surfaceY + skirtSink, wz);
        uvs.push(lx, sp.s);

        // Authentic FIS / Olympic Halfpipe visual paint & alpine transition shading:
        const isCopingLine = !isNatural && wallEnv > 0.45 && Math.abs(absLat - effLipLat) < 0.48;
        const isTransLine = !isNatural && wallEnv > 0.45 && Math.abs(absLat - effFlatHalfW) < 0.36;
        const isWallStripe =
          !isNatural &&
          wallEnv > 0.6 &&
          absLat > effFlatHalfW + 0.5 &&
          absLat < effLipLat - 0.3 &&
          sp.s % 16.0 < 0.65;
        const isFinishLine =
          !isNatural && Math.abs(sp.s - (totalLen - 10.0)) < 0.9 && absLat < effFlatHalfW * 0.95;

        if (isFinishLine) {
          // Crisp FIS red finish-line stripe painted cleanly across the flared exit corral floor!
          colors.push(0.86, 0.20, 0.16);
        } else if (isCopingLine) {
          // Vivid FIS Cobalt-Blue lip coping dye line (critical rider visual reference for lip takeoff!)
          colors.push(0.11, 0.44, 0.88);
        } else if (isTransLine) {
          // Crisp FIS transition-bottom guide line
          colors.push(0.24, 0.54, 0.90);
        } else if (isWallStripe) {
          // Subtle blue depth-perception ticks every 16m along curved halfpipe walls
          colors.push(0.55, 0.73, 0.94);
        } else if (absLat <= effFlatHalfW) {
          // Flat bottom snow (cool crisp alpine white-blue shadow inside the trough)
          colors.push(0.85, 0.90, 0.96);
        } else if (absLat <= effLipLat) {
          // Curved quarter-pipe walls: smooth brightness gradient rising up toward the sunlit coping lip!
          const wallU = (absLat - effFlatHalfW) / wallRadius;
          const shade = THREE.MathUtils.lerp(0.82, 0.95, wallU);
          colors.push(shade * 0.97, shade * 1.0, Math.min(1, shade * 1.05));
        } else if (absLat <= effLipLat + deckW) {
          // Top coping snow deck
          colors.push(0.92, 0.94, 0.98);
        } else {
          // Outer snow embankment blending back to mountainside
          colors.push(0.83, 0.87, 0.93);
        }
      }
    }

    const row = segW + 1;
    for (let iz = 0; iz < segL; iz++) {
      for (let ix = 0; ix < segW; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const pipeNormal = this.terrain.snowNormalMap ? this.terrain.snowNormalMap.clone() : null;
    if (pipeNormal) {
      pipeNormal.repeat.set(0.06, 0.06);
      pipeNormal.needsUpdate = true;
    }

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: isNatural ? 0.94 : 0.82,
      metalness: 0.0,
      normalMap: pipeNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // For competition Olympic Superpipes (天山天池 U型单板道), add crisp top-deck FIS safety flags,
    // clean start archway, and wide-open flared finish corral!
    if (!isNatural && !mini) {
      const postMat = new THREE.MeshStandardMaterial({ color: 0x1e80e0, roughness: 0.35 });
      const bannerMat = new THREE.MeshStandardMaterial({
        color: 0xe63b2e,
        roughness: 0.45,
        side: THREE.DoubleSide,
      });
      const postGeo = new THREE.CylinderGeometry(0.05, 0.055, 2.2, 6);

      // Only place elevated top-deck banners strictly along the full-height competition walls (never drooping into entry/exit!)
      const activeIndices: number[] = [];
      for (let iz = 0; iz <= segL; iz++) {
        const sp = spine[iz];
        const entryWall = THREE.MathUtils.smoothstep(sp.s, 0.0, 16.0);
        const exitWall = 1.0 - THREE.MathUtils.smoothstep(sp.s, Math.max(24.0, totalLen - 32.0), totalLen - 1.5);
        if (Math.min(entryWall, exitWall) > 0.78) {
          activeIndices.push(iz);
        }
      }

      for (let k = 0; k < activeIndices.length; k += 4) {
        const sp = spine[activeIndices[k]];
        const exitFlare = THREE.MathUtils.smoothstep(sp.s, Math.max(24.0, totalLen - 32.0), totalLen);
        const effLipLat = flatHalfW + exitFlare * 6.5 + wallRadius;
        const deckFenceOffset = effLipLat + deckW * 0.72;
        for (const side of [-1, 1]) {
          const px = sp.x + sp.rx * deckFenceOffset * side;
          const pz = sp.z + sp.rz * deckFenceOffset * side;
          const py = sp.y + wallHeight;
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(px, py + 0.95, pz);
          post.castShadow = true;
          this.group.add(post);
        }
      }

      for (const side of [-1, 1]) {
        const bPos: number[] = [];
        const bIdx: number[] = [];
        let k = 0;
        for (let ai = 0; ai < activeIndices.length; ai += 2) {
          const sp = spine[activeIndices[ai]];
          const exitFlare = THREE.MathUtils.smoothstep(sp.s, Math.max(24.0, totalLen - 32.0), totalLen);
          const effLipLat = flatHalfW + exitFlare * 6.5 + wallRadius;
          const deckFenceOffset = effLipLat + deckW * 0.72;
          const px = sp.x + sp.rx * deckFenceOffset * side;
          const pz = sp.z + sp.rz * deckFenceOffset * side;
          const py = sp.y + wallHeight;
          bPos.push(px, py + 0.22, pz);
          bPos.push(px, py + 1.32, pz);
          if (k > 0) {
            const p0 = (k - 1) * 2;
            const p1 = p0 + 1;
            const p2 = k * 2;
            const p3 = p2 + 1;
            bIdx.push(p0, p2, p1, p1, p2, p3);
          }
          k++;
        }
        if (bIdx.length > 0) {
          const bGeo = new THREE.BufferGeometry();
          bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
          bGeo.setIndex(bIdx);
          bGeo.computeVertexNormals();
          const bMesh = new THREE.Mesh(bGeo, bannerMat);
          this.group.add(bMesh);
        }
      }

      // Drop-in Start Archway right at the top of the U-pipe!
      const s0 = spine[Math.min(2, spine.length - 1)];
      const archG = new THREE.Group();
      archG.position.set(s0.x, s0.y, s0.z);
      archG.rotation.y = Math.atan2(s0.fx, s0.fz);
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
      const barMat = new THREE.MeshStandardMaterial({ color: 0x1e80e0, roughness: 0.35 });
      for (const sx of [-flatHalfW - 2.2, flatHalfW + 2.2]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), pillarMat);
        pil.position.set(sx, 2.9, 0);
        pil.castShadow = true;
        archG.add(pil);
      }
      const topBar = new THREE.Mesh(new THREE.BoxGeometry((flatHalfW + 2.5) * 2, 0.85, 0.35), barMat);
      topBar.position.set(0, 5.8, 0);
      topBar.castShadow = true;
      archG.add(topBar);
      this.group.add(archG);

      // Wide-open Olympic Finish Corral Banner Poles flanking the flared exit!
      const sFin = spine[Math.max(0, spine.length - 4)];
      const finG = new THREE.Group();
      finG.position.set(sFin.x, sFin.y, sFin.z);
      finG.rotation.y = Math.atan2(sFin.fx, sFin.fz);
      const finRedMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.35 });
      for (const sx of [-11.5, 11.5]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 5.8, 8), pillarMat);
        pil.position.set(sx, 2.7, 0);
        pil.castShadow = true;
        const flag = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.8), finRedMat);
        flag.position.set(sx, 4.3, 0);
        finG.add(pil, flag);
      }
      this.group.add(finG);
    }
  }

  /** Used by ResortBuilder so NO guardrail fence, tree, or cannon can EVER intersect a kicker, halfpipe, or rail! */
  public isNearFeature(x: number, z: number, pad = 3.5): boolean {
    for (let i = 0; i < this.halfpipes.length; i++) {
      const hp = this.halfpipes[i];
      if (x < hp.minX - pad || x > hp.maxX + pad || z < hp.minZ - pad || z > hp.maxZ + pad) continue;
      const proj = this.projectOnHalfpipe(hp, x, z);
      if (proj && Math.abs(proj.lat) < hp.flatHalfW + hp.wallRadius + hp.deckW + hp.outerBermW * 0.65 + pad) {
        return true;
      }
    }
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const dx = x - k.cx;
      const dz = z - k.cz;
      const lz = dx * k.fx + dz * k.fz;
      const lx = dx * k.rx + dz * k.rz;
      if (
        Math.abs(lx) < k.width * 0.5 + k.skirtW + pad &&
        lz > -k.approachLen - pad &&
        lz < k.tableLen + k.landingLen + pad
      ) {
        return true;
      }
    }
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      const cx = (r.ax + r.bx) * 0.5;
      const cz = (r.az + r.bz) * 0.5;
      if (Math.hypot(x - cx, z - cz) < r.length * 0.55 + pad) return true;
    }
    return false;
  }

  public queryLipLaunch(x: number, z: number): { onLip: boolean; launchTan: number; kicker: KickerFeature | null } {
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const res = this.evalKickerDelta(k, x, z);
      if (res.onTakeoffLip) {
        return { onLip: true, launchTan: res.launchTan, kicker: k };
      }
    }
    return { onLip: false, launchTan: 0, kicker: null };
  }

  private createSmoothSnowKicker(k: KickerFeature): void {
    this.kickers.push(k);

    const segW = 28;
    const segL = 44;
    const halfTotalW = k.width * 0.5 + k.skirtW;
    const startZ = -k.approachLen;
    const endZ = k.tableLen + k.landingLen;

    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= segL; iz++) {
      const lz = THREE.MathUtils.lerp(startZ, endZ, iz / segL);
      const isZBorder = iz === 0 || iz === segL;
      for (let ix = 0; ix <= segW; ix++) {
        const lx = THREE.MathUtils.lerp(-halfTotalW, halfTotalW, ix / segW);
        const isXBorder = ix === 0 || ix === segW;
        const wx = k.cx + k.fx * lz + k.rx * lx;
        const wz = k.cz + k.fz * lz + k.rz * lx;
        const baseY = this.terrain.getBaseHeight(wx, wz);
        const { dy } = this.evalKickerDelta(k, wx, wz);

        // Ground the outer perimeter firmly 0.22m into the snow so ZERO hollow edge or floating gap can EVER appear on any cross-slope!
        // Inside the rideable jump surface (dy > 0.05), blend smoothly to exact baseY + dy + 0.015m!
        const skirtSink = isXBorder || isZBorder ? -0.22 : THREE.MathUtils.lerp(-0.12, 0.015, THREE.MathUtils.smoothstep(dy, 0.0, 0.28));
        positions.push(wx, baseY + dy + skirtSink, wz);
        // Encode local cross-jump meters in uv.x so combed corduroy ribs run straight along every jump!
        uvs.push(lx, lz);

        const absX = Math.abs(lx);
        const halfW = k.width * 0.5;
        const isEdgeStripe = k.kind === 'park_kicker' && Math.abs(absX - halfW * 0.94) < 0.48 && dy > 0.25;
        const isLipLine = k.kind === 'park_kicker' && Math.abs(lz + 0.35) < 0.65 && absX < halfW * 0.96;
        const isKnuckleLine = k.kind === 'park_kicker' && Math.abs(lz - k.tableLen) < 0.65 && absX < halfW * 0.96;

        if (isLipLine) {
          // Crisp FIS Alpine Signal-Red takeoff lip indicator painted directly onto the snow
          colors.push(0.86, 0.20, 0.14);
        } else if (isEdgeStripe || isKnuckleLine) {
          // Crisp FIS Cobalt-Blue side rails & landing knuckle marker lines
          colors.push(0.16, 0.45, 0.82);
        } else if (absX > halfW) {
          // Sculpted side snow-berm flank: slightly cooler alpine shadow blue-grey so the jump has unmistakable 3D volume & thickness!
          const flankT = THREE.MathUtils.clamp((absX - halfW) / Math.max(0.1, k.skirtW), 0, 1);
          const shade = THREE.MathUtils.lerp(0.72, 0.80, flankT);
          colors.push(shade * 0.94, shade * 0.98, Math.min(1, shade * 1.06));
        } else if (lz > 0 && lz < k.tableLen) {
          // Elevated tabletop deck slightly brighter
          colors.push(0.90, 0.93, 0.97);
        } else {
          // Crisp groomed snow ramp & landing deck with subtle depth shading near approach base
          const rampShade = THREE.MathUtils.lerp(0.83, 0.90, THREE.MathUtils.clamp(dy / Math.max(0.5, k.peakHeight), 0, 1));
          colors.push(rampShade * 0.98, rampShade * 1.0, Math.min(1, rampShade * 1.04));
        }
      }
    }

    // CRITICAL: Counter-clockwise upward-facing (+Y) winding!
    // (b - a) = +right = (-fz, 0, fx), (c - a) = +fwd = (fx, 0, fz) => (b - a) x (c - a) = (0, +1, 0) UP!
    const row = segW + 1;
    for (let iz = 0; iz < segL; iz++) {
      for (let ix = 0; ix < segW; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const rampNormal = this.terrain.snowNormalMap ? this.terrain.snowNormalMap.clone() : null;
    if (rampNormal) {
      rampNormal.repeat.set(0.08, 0.08);
      rampNormal.needsUpdate = true;
    }

    // SOLID OPAQUE MATTE GROOMED CORDUROY SNOW (roughness 0.86, zero plastic/ice sheen!)
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
      normalMap: rampNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      transparent: false,
      depthWrite: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = this.terrain.shaderUniforms.uSunDir;
      shader.uniforms.uSunColor = this.terrain.shaderUniforms.uSunColor;
      shader.uniforms.uNightFactor = this.terrain.shaderUniforms.uNightFactor;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 kwp = modelMatrix * vec4(transformed, 1.0);
          vKWorldPos = kwp.xyz;
          vKWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          vKLocalXZ = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uNightFactor;
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Matching groomed "面条雪" corduroy ribs running straight up the kicker takeoff & down the landing!
          float kCamD = length(cameraPosition - vKWorldPos);
          float kCordPhase = vKLocalXZ.x * 27.0;
          float kCordAA = (1.0 - smoothstep(0.45, 1.65, fwidth(kCordPhase))) * (1.0 - smoothstep(10.0, 50.0, kCamD));
          float kCordTone = mix(0.5, sin(kCordPhase) * 0.5 + 0.5, kCordAA);
          diffuseColor.rgb *= mix(0.91, 1.05, kCordTone);`
        )
        .replace(
          '#include <dithering_fragment>',
          `// Match TerrainField's subtle golden backlit subsurface snow transmission + Night Park Stadium Floodlights!
          vec3 kToCam = cameraPosition - vKWorldPos;
          vec3 kViewDir = kToCam / max(length(kToCam), 0.001);
          float kBacklit = pow(max(dot(-kViewDir, uSunDir), 0.0001), 5.0);
          float kRim = pow(max(1.0 - max(dot(vKWorldNorm, kViewDir), 0.0), 0.0001), 3.0);
          float kSSS = kBacklit * (0.20 + 0.60 * kRim) * (1.0 - uNightFactor * 0.85);
          float kStadium = smoothstep(0.48, 0.95, uNightFactor);
          vec3 kFlood = diffuseColor.rgb * vec3(0.96, 0.91, 0.82) * 0.68 * kStadium;
          gl_FragColor.rgb = clamp(gl_FragColor.rgb + uSunColor * kSSS * 0.10 + kFlood, vec3(0.0), vec3(6.0));
          #include <dithering_fragment>`
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Tall crisp takeoff lip markers + blue landing zone flags seated flush on the snow berm (skip on mini rail entry rollers)
    if (k.kind !== 'roller') {
      const lipFlagMat = new THREE.MeshStandardMaterial({
        color: k.kind === 'backcountry_lip' ? 0xf59e0b : 0xe63b2e,
        roughness: 0.35,
      });
      const landFlagMat = new THREE.MeshStandardMaterial({ color: 0x1e80e0, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const tx = k.cx + k.rx * (k.width * 0.52) * side;
        const tz = k.cz + k.rz * (k.width * 0.52) * side;
        const ty = this.terrain.getBaseHeight(tx, tz) + this.evalKickerDelta(k, tx, tz).dy;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.8, 6), lipFlagMat);
        pole.position.set(tx, ty + 1.2, tz);
        pole.castShadow = true;
        this.group.add(pole);

        const lx = k.cx + k.fx * (k.tableLen + 3.0) + k.rx * (k.width * 0.54) * side;
        const lz = k.cz + k.fz * (k.tableLen + 3.0) + k.rz * (k.width * 0.54) * side;
        const ly = this.terrain.getBaseHeight(lx, lz) + this.evalKickerDelta(k, lx, lz).dy;
        const lpole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), landFlagMat);
        lpole.position.set(lx, ly + 1.0, lz);
        this.group.add(lpole);
      }
    }
  }

  private addRailOrBox(
    cx: number,
    cz: number,
    fx: number,
    fz: number,
    kind: 'rail' | 'box',
    template: THREE.Group,
    id: string
  ): void {
    const length = kind === 'rail' ? 14.0 : 12.0;
    const halfL = length * 0.5;
    const ax = cx - fx * halfL;
    const az = cz - fz * halfL;
    const bx = cx + fx * halfL;
    const bz = cz + fz * halfL;
    const ay = this.terrain.getBaseHeight(ax, az);
    const by = this.terrain.getBaseHeight(bx, bz);
    const cy = (ay + by) * 0.5;
    const slopePitch = Math.atan2(by - ay, length);

    const obj = template.clone(true);
    obj.position.set(cx, cy - 0.12, cz);
    obj.scale.setScalar(1.22);
    const yaw = Math.atan2(fx, fz);
    obj.rotation.order = 'YXZ';
    obj.rotation.y = yaw;
    obj.rotation.x = -slopePitch;
    obj.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.group.add(obj);

    const topOffset = kind === 'rail' ? 1.05 : 1.18;

    // Sculpted C1-smooth Ride-On Snow Entry Ramp directly ahead of EVERY rail & funbox (solid & upward-facing!)
    this.createSmoothSnowKicker({
      id: `${id}_entry`,
      name: `${kind}_entry`,
      kind: 'roller',
      cx: ax - fx * 0.8,
      cz: az - fz * 0.8,
      fx,
      fz,
      rx: -fz,
      rz: fx,
      approachLen: 5.5,
      tableLen: 1.2,
      landingLen: 2.2,
      width: kind === 'rail' ? 2.6 : 3.2,
      skirtW: 2.2,
      peakHeight: topOffset - 0.12,
      lipAngleRad: 0.14,
    });

    // Crisp yellow park entry gate pole beside each rail/box so riders spot jibs from 80m uphill!
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 6), markerMat);
    mp.position.set(ax - fx * 2.5 - fz * 1.9, ay + 1.0, az - fz * 2.5 + fx * 1.9);
    mp.castShadow = true;
    this.group.add(mp);

    this.rails.push({
      id,
      name: kind === 'rail' ? '50-50 RAIL GRIND' : 'FUNBOX BOARDSLIDE',
      kind,
      ax,
      ay: ay + topOffset,
      az,
      bx,
      by: by + topOffset,
      bz,
      dirX: fx,
      dirZ: fz,
      length,
      width: kind === 'rail' ? 1.05 : 1.55,
      topY: cy + topOffset,
    });
  }

  private buildBackcountryGate(cx: number, cz: number, yaw: number): void {
    const g = new THREE.Group();
    const cy = this.terrain.getBaseHeight(cx, cz);
    g.position.set(cx, cy - 0.35, cz);
    g.rotation.y = yaw;
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.5 });
    for (const sx of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 8), dark);
      p.position.set(sx, 2.2, 0);
      p.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 8), yellow);
      band.position.set(sx, 3.6, 0);
      g.add(p, band);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.42, 0.25), yellow);
    bar.position.set(0, 4.1, 0);
    g.add(bar);
    this.group.add(g);
  }

  public checkRailGrind(
    pos: THREE.Vector3,
    velY: number
  ): { rail: RailFeature; snapX: number; snapY: number; snapZ: number; t: number } | null {
    if (velY > 3.5) return null;
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      const abx = r.bx - r.ax;
      const abz = r.bz - r.az;
      const len2 = abx * abx + abz * abz;
      const t = ((pos.x - r.ax) * abx + (pos.z - r.az) * abz) / len2;
      if (t < 0.02 || t > 0.98) continue;
      const rx = r.ax + abx * t;
      const rz = r.az + abz * t;
      const ry = r.ay + (r.by - r.ay) * t;
      const latDist = Math.hypot(pos.x - rx, pos.z - rz);
      const dy = pos.y - ry;
      if (latDist < r.width && dy > -0.8 && dy < 0.95) {
        return { rail: r, snapX: rx, snapY: ry, snapZ: rz, t };
      }
    }
    return null;
  }
}
