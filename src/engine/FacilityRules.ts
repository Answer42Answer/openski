import type { CityData, Difficulty, LandmarkData, LiftData, ResortData, TrailData } from '../types';
import { Footprint } from './Footprint';
import { fitSupports, spaceStations } from './LiftSupports';
import { PisteEdges, type PisteEdgeTerrain, type PisteSample, type PisteSide } from './PisteEdges';
import type { TerrainField } from './TerrainField';

export type NetReason = 'dropoff' | 'outside-bend' | 'tower' | 'building' | 'merge' | 'queue';
export type FacilityProvenance = 'surveyed' | 'sourced' | 'inferred';

export interface FacilitySourceRef {
  title: string;
  url: string;
  date?: string;
  note?: string;
}

export interface NightTrailConfig {
  /** Trail `id`, `name`, or `en` in resort_data.json */
  trail: string;
  /** Optional fractional interval [startFrac, endFrac] in 0..1 when only part of a run is lit */
  range?: [number, number];
  provenance?: FacilityProvenance;
  note?: string;
}

export interface ResortFacilitiesData {
  version: 1;
  resortId: string;
  provenance: FacilityProvenance;
  sources: FacilitySourceRef[];
  nightSkiing: {
    enabled: boolean;
    provenance: FacilityProvenance;
    litTrails: (string | NightTrailConfig)[];
    litMagicCarpets?: boolean;
    mastSpacingM?: number;
    hoursNote?: string;
    note?: string;
  };
  snowmaking?: {
    provenance: FacilityProvenance;
    mode: 'groomed' | 'listed' | 'none';
    runs?: string[];
    spacingM?: number;
    side?: PisteSide;
    maxElevationM?: number;
    note?: string;
  };
  startArch?: {
    provenance: FacilityProvenance;
    enabled: boolean;
    trail?: string;
  };
  netOverrides?: {
    provenance: FacilityProvenance;
    suppressTrails?: string[];
    forceSegments?: {
      trail: string;
      side: PisteSide;
      startFrac: number;
      endFrac: number;
      reason: NetReason;
      severe?: boolean;
    }[];
    note?: string;
  };
}

export interface NetVertex {
  x: number;
  y: number;
  z: number;
  /** Outward hazard-side unit vector in XZ */
  hx: number;
  hz: number;
  /** Polycarbonate Ø 34 mm pole centre on the hazard side of the net */
  poleX: number;
  poleY: number;
  poleZ: number;
}

export interface NetSection {
  startDist: number;
  endDist: number;
  length: number;
  /** Sampled every ~2.0 m; consecutive sections overlap by ~0.5 m */
  points: NetVertex[];
}

export interface NetPlacement {
  trailId: string;
  trailName: string;
  side: PisteSide;
  reason: NetReason;
  severe: boolean;
  color: 'orange' | 'blue';
  startDist: number;
  endDist: number;
  length: number;
  /** Primary B-net row divided into 15–20 m sections overlapping by 0.5 m */
  sections: NetSection[];
  /** Staggered second B-net row 2.7 m behind primary row at severe hazards */
  secondRow: NetSection[];
}

export interface EdgePolePlacement {
  trailId: string;
  trailName: string;
  difficulty: Difficulty;
  side: PisteSide;
  dist: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Present every ~200 m and at trail junctions */
  discLabel?: string;
}

export interface TowerPadPlacement {
  liftId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface QueueLanePlacement {
  liftId: string;
  liftName: string;
  /** Parallel corral barrier polylines (2–3 lanes, posts every ~2 m) */
  barriers: { x: number; y: number; z: number }[][];
  color: 'orange' | 'blue';
}

export interface SlowBannerPlacement {
  trailId: string;
  x: number;
  y: number;
  z: number;
  /** Faces uphill toward approaching skiers */
  yaw: number;
}

export interface MapBoardPlacement {
  id: string;
  title: string;
  subtitle: string;
  kind: 'summit' | 'base';
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface SnowGunPlacement {
  trailId: string;
  side: PisteSide;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hydrantX: number;
  hydrantY: number;
  hydrantZ: number;
  hydrantYaw: number;
}

export interface StartArchPlacement {
  trailId: string;
  trailName: string;
  trailEn: string;
  difficulty: Difficulty;
  statsLabel: string;
  style: 'span' | 'cantilever';
  x: number;
  y: number;
  z: number;
  yaw: number;
  spanWidth: number;
  pillars: { x: number; y: number; z: number }[];
}

export interface FloodlightMastPlacement {
  sourceId: string;
  x: number;
  y: number;
  z: number;
  inwardYaw: number;
}

export interface ResortFacilityPlan {
  provenance: FacilityProvenance;
  nightProvenance: FacilityProvenance;
  totalGroomedRunLengthM: number;
  totalRunEdgeLengthM: number;
  totalNetLengthM: number;
  netByReasonM: Record<NetReason, number>;
  nets: NetPlacement[];
  edgePoles: EdgePolePlacement[];
  towerPads: TowerPadPlacement[];
  queueLanes: QueueLanePlacement[];
  slowBanners: SlowBannerPlacement[];
  mapBoards: MapBoardPlacement[];
  snowGuns: SnowGunPlacement[];
  startArch: StartArchPlacement | null;
  floodlights: FloodlightMastPlacement[];
}

export interface FacilityRuleInputs {
  edges: PisteEdges;
  trails: TrailData[];
  lifts: LiftData[];
  landmarks?: LandmarkData[];
  footprints?: ResortData['footprints'];
  cityBuildings?: CityData['buildings'];
  resortName?: string;
  resortEn?: string;
  terrain: PisteEdgeTerrain & { baseElev?: number; valleyBuildingMaxElev?: number };
  facilities?: ResortFacilitiesData | null;
  /** Live collision boxes from ResortBuilder when available */
  existingStructures?: readonly Footprint[];
  /** Optional park-feature proximity check */
  isNearParkFeature?: (x: number, z: number, radius: number) => boolean;
  /** Set true if `lifts` has already been passed through `spaceStations` */
  liftsAlreadySpaced?: boolean;
}

interface TowerSite {
  liftId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface JunctionSite {
  x: number;
  z: number;
  primaryTrail: TrailData;
  joiningTrail: TrailData;
  distOnPrimary: number;
  /** Side of primaryTrail on which joiningTrail approaches (-1 left, +1 right) */
  joinSideOnPrimary: PisteSide;
  isMerge: boolean;
}

const REASON_PRIORITY: Record<NetReason, number> = {
  tower: 6,
  building: 5,
  dropoff: 4,
  'outside-bend': 3,
  merge: 2,
  queue: 1,
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function matchTrailKey(trail: TrailData, key: string): boolean {
  const k = key.trim().toLowerCase();
  if (!k) return false;
  return (
    trail.id.toLowerCase() === k ||
    trail.name.trim().toLowerCase() === k ||
    trail.en.trim().toLowerCase() === k ||
    (trail.osmWays ? trail.osmWays.some((w) => String(w) === k || `tr_${w}` === k) : false)
  );
}

function interpolateSampleAtDist(samples: readonly PisteSample[], dist: number): {
  x: number;
  z: number;
  tx: number;
  tz: number;
  left: number;
  right: number;
} {
  const n = samples.length;
  if (n === 1) {
    const s = samples[0];
    return { x: s.x, z: s.z, tx: s.tx, tz: s.tz, left: s.left, right: s.right };
  }
  const clamped = clamp(dist, 0, samples[n - 1].dist);
  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist <= clamped) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = clamp((clamped - a.dist) / Math.max(1e-4, b.dist - a.dist), 0, 1);
  let tx = a.tx + (b.tx - a.tx) * t;
  let tz = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(tx, tz) || 1;
  tx /= tLen;
  tz /= tLen;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    tx,
    tz,
    left: a.left + (b.left - a.left) * t,
    right: a.right + (b.right - a.right) * t,
  };
}

function extractTowersAndStructures(input: FacilityRuleInputs, spacedLifts: LiftData[]): {
  towers: TowerSite[];
  boxes: Footprint[];
  liftPortals: { lift: LiftData; baseX: number; baseZ: number; baseYaw: number; scale: number; topX: number; topZ: number; topYaw: number }[];
} {
  const towers: TowerSite[] = [];
  const boxes: Footprint[] = input.existingStructures ? [...input.existingStructures] : [];
  const hasExisting = boxes.length > 0;
  const liftPortals: {
    lift: LiftData;
    baseX: number;
    baseZ: number;
    baseYaw: number;
    scale: number;
    topX: number;
    topZ: number;
    topYaw: number;
  }[] = [];

  const terrainShim = { getBaseHeight: (x: number, z: number) => input.terrain.getHeight(x, z) } as unknown as TerrainField;

  for (const lift of spacedLifts) {
    if (lift.type === 'magic_carpet' || lift.pylons.length < 2) continue;
    const isGondola = lift.type === 'gondola';
    const cableHeight = isGondola ? 14.0 : 12.2;
    const trackHalfW = isGondola ? 3.3 : 2.7;
    const stationScale = isGondola ? 1.0 : 0.82;
    const pylons = fitSupports(lift, terrainShim, trackHalfW, cableHeight);
    if (pylons.length < 2) continue;

    const p0 = pylons[0];
    const p1 = pylons[1];
    const pPrev = pylons[pylons.length - 2];
    const pLast = pylons[pylons.length - 1];
    const baseYaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
    const topYaw = Math.atan2(pLast[0] - pPrev[0], pLast[2] - pPrev[2]) + Math.PI;

    liftPortals.push({
      lift,
      baseX: p0[0],
      baseZ: p0[2],
      baseYaw,
      scale: stationScale,
      topX: pLast[0],
      topZ: pLast[2],
      topYaw,
    });

    if (!hasExisting) {
      boxes.push(
        new Footprint(`station-${lift.id}-base`, p0[0], p0[2], baseYaw, 6.73 * stationScale, 10.4 * stationScale, p0[1] + 12),
        new Footprint(`station-${lift.id}-top`, pLast[0], pLast[2], topYaw, 6.73 * stationScale, 10.4 * stationScale, pLast[1] + 12)
      );
    }

    for (let i = 1; i < pylons.length - 1; i++) {
      const cur = pylons[i];
      const prev = pylons[i - 1];
      const next = pylons[i + 1];
      const yaw = Math.atan2(next[0] - prev[0], next[2] - prev[2]);
      towers.push({ liftId: lift.id, x: cur[0], y: cur[1], z: cur[2], yaw });
    }
  }

  if (!hasExisting) {
    // Reconstruct landmark, footprint, and valley building envelopes for pure/headless runs
    if (input.footprints) {
      for (const [wayId, ring] of Object.entries(input.footprints)) {
        if (!ring || ring.length < 3) continue;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [x, z] of ring) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
        const cx = (minX + maxX) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        if (input.edges.clearance(cx, cz) > 2.0) {
          boxes.push(new Footprint(`fp-${wayId}`, cx, cz, 0, (maxX - minX) * 0.5, (maxZ - minZ) * 0.5, Infinity));
        }
      }
    }

    for (const lm of input.landmarks ?? []) {
      if (lm.kind === 'city' || lm.kind === 'peak' || lm.kind === 'ski_jump') continue;
      const hw = lm.kind === 'base_lodge' ? 21.5 : lm.kind === 'summit_lodge' ? 15.0 : 8.0;
      const hd = lm.kind === 'base_lodge' ? 11.0 : lm.kind === 'summit_lodge' ? 8.0 : 7.0;
      const lx = lm.kind === 'summit_lodge' ? lm.pos[0] - 8.5 : lm.pos[0];
      const lz = lm.kind === 'summit_lodge' ? lm.pos[2] - 26.0 : lm.pos[2];
      if (input.edges.clearance(lx, lz) > Math.max(hw, hd) + 2.0) {
        boxes.push(new Footprint(`lm-${lm.id}`, lx, lz, 0, hw, hd, Infinity));
      }
    }

    const baseElev = input.terrain.baseElev ?? 0;
    const maxBldgElev = input.terrain.valleyBuildingMaxElev ?? 985;
    for (let i = 0; i < (input.cityBuildings?.length ?? 0); i++) {
      const [cx, cy, cz, bw, , bd, ang] = input.cityBuildings![i];
      if (cy + baseElev > maxBldgElev) continue;
      if (input.edges.clearance(cx, cz) < Math.max(bw, bd) * 0.5 + 8.0) continue;
      boxes.push(new Footprint(`city-${i}`, cx, cz, -ang, bw * 0.5, bd * 0.5, Infinity));
    }
  }

  return { towers, boxes, liftPortals };
}

function pointInAnyBox(boxes: readonly Footprint[], x: number, z: number, margin: number): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const effMargin = b.owner === 'jilin-lookout' ? Math.max(margin, 22) : margin;
    if (b.contains(x, z, effMargin)) return true;
  }
  return false;
}

function detectTrailJunctions(edges: PisteEdges, trails: TrailData[]): JunctionSite[] {
  const groomed = trails.filter(
    (t) =>
      t.grooming !== 'backcountry' &&
      (t.pisteType === 'downhill' || t.pisteType === 'snow_park') &&
      t.points.length >= 3
  );
  // Sort primary runs longest-first so shorter Tributary runs register as merging INTO main runs
  const sorted = [...groomed].sort((a, b) => b.length - a.length);
  const rank = new Map<string, number>();
  sorted.forEach((t, idx) => rank.set(t.id, idx));

  const sites: JunctionSite[] = [];

  for (const tr of sorted) {
    const samples = edges.samples(tr.id);
    if (samples.length < 5) continue;

    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1];
      const cur = samples[i];
      const prevClear = edges.clearance(prev.x, prev.z, tr.id);
      const curClear = edges.clearance(cur.x, cur.z, tr.id);

      const enteringMerge = prevClear > 2.2 && curClear <= 1.2;
      const leavingSplit = prevClear <= 1.2 && curClear > 2.2;
      if (!enteringMerge && !leavingSplit) continue;

      // Find which higher-ranked (or other) trail we are meeting
      let host: TrailData | null = null;
      let hostSample: PisteSample | null = null;
      let bestD = 55;
      for (const cand of sorted) {
        if (cand.id === tr.id) continue;
        const cSamples = edges.samples(cand.id);
        for (let k = 0; k < cSamples.length; k += 2) {
          const cs = cSamples[k];
          const d = Math.hypot(cs.x - cur.x, cs.z - cur.z);
          if (d < bestD) {
            bestD = d;
            host = cand;
            hostSample = cs;
          }
        }
      }
      if (!host || !hostSample) continue;
      // Avoid duplicate symmetric reports when both trails cross
      if ((rank.get(host.id) ?? 0) > (rank.get(tr.id) ?? 0) && bestD < 26) {
        // Keep the longer trail as primaryTrail
        const tmp = host;
        host = tr;
        const hostS = samples[i];
        const dx = hostSample.x - hostS.x;
        const dz = hostSample.z - hostS.z;
        const sideVal = -dx * hostS.tz + dz * hostS.tx;
        const joinSide: PisteSide = sideVal < 0 ? -1 : 1;
        if (!sites.some((s) => Math.hypot(s.x - hostS.x, s.z - hostS.z) < 44)) {
          sites.push({
            x: hostS.x,
            z: hostS.z,
            primaryTrail: host,
            joiningTrail: tmp,
            distOnPrimary: hostS.dist,
            joinSideOnPrimary: joinSide,
            isMerge: enteringMerge,
          });
        }
        continue;
      }

      const dx = cur.x - hostSample.x;
      const dz = cur.z - hostSample.z;
      const sideVal = -dx * hostSample.tz + dz * hostSample.tx;
      const joinSide: PisteSide = sideVal < 0 ? -1 : 1;
      if (!sites.some((s) => Math.hypot(s.x - hostSample!.x, s.z - hostSample!.z) < 44)) {
        sites.push({
          x: hostSample.x,
          z: hostSample.z,
          primaryTrail: host,
          joiningTrail: tr,
          distOnPrimary: hostSample.dist,
          joinSideOnPrimary: joinSide,
          isMerge: enteringMerge,
        });
      }
    }
  }

  return sites;
}

function buildOverlappingSections(
  vertices: NetVertex[],
  baseStartDist: number,
  stepM: number,
  edges: PisteEdges,
  terrain: PisteEdgeTerrain
): NetSection[] {
  if (vertices.length < 3) return [];
  const totalSpan = (vertices.length - 1) * stepM;
  if (totalSpan < 10) return [];

  // Divide into 15–20 m sections overlapping by ~0.5 m
  const targetSec = 17.5;
  const numSecs = Math.max(1, Math.round(totalSpan / targetSec));
  const secLen = totalSpan / numSecs;
  const sections: NetSection[] = [];

  for (let s = 0; s < numSecs; s++) {
    const s0 = Math.max(0, s * secLen - (s > 0 ? 0.5 : 0));
    const s1 = Math.min(totalSpan, (s + 1) * secLen);
    const layerShift = (s % 2) * 0.035; // Alternate 3.5 cm on hazard side so 0.5 m overlaps never z-fight

    const pts: NetVertex[] = [];
    let sectionValid = true;
    const sampleAt = (localD: number): NetVertex | null => {
      const fIdx = clamp(localD / stepM, 0, vertices.length - 1);
      const i0 = Math.min(vertices.length - 2, Math.floor(fIdx));
      const f = fIdx - i0;
      const a = vertices[i0];
      const b = vertices[i0 + 1];
      const hx = a.hx + (b.hx - a.hx) * f;
      const hz = a.hz + (b.hz - a.hz) * f;
      const hLen = Math.hypot(hx, hz) || 1;
      const ux = hx / hLen;
      const uz = hz / hLen;
      let x = a.x + (b.x - a.x) * f + ux * layerShift;
      let y = a.y + (b.y - a.y) * f;
      let z = a.z + (b.z - a.z) * f + uz * layerShift;

      // Guard against inward chord sag across convex piste curves
      const clr = edges.clearance(x, z);
      if (clr < 0.35) {
        const push = Math.min(1.6, 0.42 - clr);
        x += ux * push;
        z += uz * push;
        y = terrain.getHeight(x, z);
      }
      const poleX = x + ux * 0.055;
      const poleZ = z + uz * 0.055;
      if (edges.clearance(x, z) < 0.15 || edges.clearance(poleX, poleZ) < 0.15) {
        return null;
      }

      // 2.5 m polycarbonate pole Ø 34 mm placed on the hazard side (+5.5 cm outward from net plane)
      return {
        x,
        y,
        z,
        hx: ux,
        hz: uz,
        poleX,
        poleY: terrain.getHeight(poleX, poleZ),
        poleZ,
      };
    };

    for (let d = s0; d < s1 - 0.35; d += 2.0) {
      const pt = sampleAt(d);
      if (!pt) {
        sectionValid = false;
        break;
      }
      pts.push(pt);
    }
    if (sectionValid) {
      const endPt = sampleAt(s1);
      if (!endPt) sectionValid = false;
      else pts.push(endPt);
    }

    if (sectionValid && pts.length >= 2) {
      sections.push({
        startDist: baseStartDist + s0,
        endDist: baseStartDist + s1,
        length: s1 - s0,
        points: pts,
      });
    }
  }

  return sections;
}

/**
 * Pure, deterministic night floodlight mast planner.
 * Returns zero masts (`provenance: 'inferred'`) when a resort has no sourced night-skiing configuration.
 */
export function planNightFloodlights(input: FacilityRuleInputs): {
  provenance: FacilityProvenance;
  masts: FloodlightMastPlacement[];
} {
  const spacedLifts = input.liftsAlreadySpaced ? input.lifts : spaceStations(input.lifts);
  const { boxes } = extractTowersAndStructures(input, spacedLifts);
  const nightCfg = input.facilities?.nightSkiing;

  if (!nightCfg || !nightCfg.enabled) {
    return {
      provenance: nightCfg?.provenance ?? 'inferred',
      masts: [],
    };
  }

  const masts: FloodlightMastPlacement[] = [];
  const spacing = clamp(nightCfg.mastSpacingM ?? 58, 38, 95);
  const CELL = 48;
  const mastGrid = new Map<string, FloodlightMastPlacement[]>();

  const tooCloseToExistingMast = (x: number, z: number, minDist = 26): boolean => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const minD2 = minDist * minDist;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = mastGrid.get(`${cx + ox},${cz + oz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const dx = list[i].x - x;
          const dz = list[i].z - z;
          if (dx * dx + dz * dz < minD2) return true;
        }
      }
    }
    return false;
  };

  const registerMast = (m: FloodlightMastPlacement) => {
    masts.push(m);
    const key = `${Math.floor(m.x / CELL)},${Math.floor(m.z / CELL)}`;
    const list = mastGrid.get(key);
    if (list) list.push(m);
    else mastGrid.set(key, [m]);
  };

  for (const entry of nightCfg.litTrails) {
    const key = typeof entry === 'string' ? entry : entry.trail;
    const range = typeof entry === 'string' ? [0, 1] : (entry.range ?? [0, 1]);
    const matched = input.trails.filter((t) => matchTrailKey(t, key));

    for (const tr of matched) {
      if (tr.grooming === 'backcountry') continue;
      const samples = input.edges.samples(tr.id);
      if (samples.length < 3) continue;
      const totalDist = samples[samples.length - 1].dist;
      const dStart = Math.max(18, totalDist * clamp(range[0], 0, 1));
      const dEnd = Math.min(totalDist - 16, totalDist * clamp(range[1], 0, 1));
      if (dEnd - dStart < 32) continue;

      let stepIdx = 0;
      for (let d = dStart; d <= dEnd; d += spacing) {
        stepIdx++;
        const sp = interpolateSampleAtDist(samples, d);
        const rx = -sp.tz;
        const rz = sp.tx;
        const preferredSide: PisteSide = stepIdx % 2 === 0 ? 1 : -1;

        for (const side of [preferredSide, (preferredSide * -1) as PisteSide]) {
          const edgeW = side < 0 ? sp.left : sp.right;
          const px = sp.x + rx * side * (edgeW + 2.8);
          const pz = sp.z + rz * side * (edgeW + 2.8);

          // Never stand inside any run, park feature, or building
          if (input.edges.clearance(px, pz) < 1.8) continue;
          if (input.isNearParkFeature?.(px, pz, 8.5)) continue;
          if (pointInAnyBox(boxes, px, pz, 1.8)) continue;
          if (tooCloseToExistingMast(px, pz, 28)) continue;

          const py = input.terrain.getHeight(px, pz);
          const inwardYaw = Math.atan2(-rx * side, -rz * side);
          registerMast({ sourceId: tr.id, x: px, y: py, z: pz, inwardYaw });
          break;
        }
      }
    }
  }

  if (nightCfg.litMagicCarpets) {
    for (const lift of spacedLifts) {
      if (lift.type !== 'magic_carpet' || lift.pylons.length < 2) continue;
      const a = lift.pylons[0];
      const b = lift.pylons[lift.pylons.length - 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 25) continue;
      const tx = dx / len;
      const tz = dz / len;
      const rx = -tz;
      const rz = tx;
      const count = Math.max(2, Math.min(4, Math.round(len / 56)));

      for (let k = 0; k < count; k++) {
        const f = (k + 0.5) / count;
        const cx = a[0] + dx * f;
        const cz = a[2] + dz * f;

        for (const side of [1, -1] as const) {
          for (const lat of [5.5, 9.5, 14.5]) {
            const px = cx + rx * side * lat;
            const pz = cz + rz * side * lat;
            if (input.edges.clearance(px, pz) < 1.6) continue;
            if (pointInAnyBox(boxes, px, pz, 1.8)) continue;
            if (tooCloseToExistingMast(px, pz, 26)) continue;
            const py = input.terrain.getHeight(px, pz);
            registerMast({
              sourceId: `carpet-${lift.id}`,
              x: px,
              y: py,
              z: pz,
              inwardYaw: Math.atan2(-rx * side, -rz * side),
            });
            k += 0; // placed for this station
            side === 1 ? undefined : undefined;
            lat === 5.5 ? undefined : undefined;
            // exit both inner loops once placed
            break;
          }
          if (masts.length > 0 && masts[masts.length - 1].sourceId === `carpet-${lift.id}` &&
              Math.hypot(masts[masts.length - 1].x - cx, masts[masts.length - 1].z - cz) < 16) {
            break;
          }
        }
      }
    }
  }

  return {
    provenance: nightCfg.provenance,
    masts,
  };
}

/**
 * Pure, testable alpine resort facility planner.
 * Turns varying `PisteEdges`, DEM terrain, lifts, towers, buildings, and trail junctions
 * into physically grounded B-nets (with explicit reasons), edge poles, discs, tower crash pads,
 * lift queue lanes, merge slow banners, map boards, snowmaking guns/hydrants, start arch, and floodlights.
 */
export function planResortFacilities(input: FacilityRuleInputs): ResortFacilityPlan {
  const { edges, trails, terrain, facilities } = input;
  const spacedLifts = input.liftsAlreadySpaced ? input.lifts : spaceStations(input.lifts);
  const { towers, boxes, liftPortals } = extractTowersAndStructures(input, spacedLifts);
  const junctions = detectTrailJunctions(edges, trails);

  const suppressedNetTrails = new Set(
    (facilities?.netOverrides?.suppressTrails ?? []).flatMap((k) =>
      trails.filter((t) => matchTrailKey(t, k)).map((t) => t.id)
    )
  );

  const nets: NetPlacement[] = [];
  const edgePoles: EdgePolePlacement[] = [];
  const netByReasonM: Record<NetReason, number> = {
    dropoff: 0,
    'outside-bend': 0,
    tower: 0,
    building: 0,
    merge: 0,
    queue: 0,
  };

  let totalGroomedRunLengthM = 0;
  let totalNetLengthM = 0;

  // Spatial hash of emitted B-net pole positions so piste edge poles never double-up on a net post
  const netPoleCells = new Map<string, [number, number][]>();
  const addNetPolePos = (x: number, z: number) => {
    const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    const arr = netPoleCells.get(k);
    if (arr) arr.push([x, z]);
    else netPoleCells.set(k, [[x, z]]);
  };
  const nearAnyNetPole = (x: number, z: number, r = 2.1): boolean => {
    const cx = Math.floor(x / 8);
    const cz = Math.floor(z / 8);
    const r2 = r * r;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const arr = netPoleCells.get(`${cx + ox},${cz + oz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const dx = arr[i][0] - x;
          const dz = arr[i][1] - z;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
    }
    return false;
  };

  // Pre-index towers in 32 m spatial cells
  const towerCells = new Map<string, TowerSite[]>();
  for (const tw of towers) {
    const k = `${Math.floor(tw.x / 32)},${Math.floor(tw.z / 32)}`;
    const arr = towerCells.get(k);
    if (arr) arr.push(tw);
    else towerCells.set(k, [tw]);
  }

  for (const trail of trails) {
    if (
      trail.grooming === 'backcountry' ||
      (trail.pisteType !== 'downhill' && trail.pisteType !== 'snow_park' && trail.pisteType !== 'ski_jump')
    ) {
      continue;
    }
    const samples = edges.samples(trail.id);
    if (samples.length < 3) continue;
    const totalLen = samples[samples.length - 1].dist;
    if (totalLen < 60) continue;

    totalGroomedRunLengthM += totalLen;

    if (totalLen >= 135 && !suppressedNetTrails.has(trail.id)) {
      const isBeginner = trail.difficulty === 'novice' || trail.difficulty === 'easy';
      const isExpertOrAdv = trail.difficulty === 'advanced' || trail.difficulty === 'expert';

      for (const side of [-1, 1] as const) {
        type Trigger = { dist: number; reason: NetReason; severe: boolean };
        const triggers: Trigger[] = [];

        for (let i = 1; i < samples.length - 1; i++) {
          const s = samples[i];
          const edgeW = side < 0 ? s.left : s.right;
          const rx = -s.tz;
          const rz = s.tx;
          const sx = rx * side;
          const sz = rz * side;
          const ex = s.x + sx * edgeW;
          const ez = s.z + sz * edgeW;

          // Skip open trail confluences where another run shares this snow boundary
          if (edges.clearance(ex + sx * 1.1, ez + sz * 1.1, trail.id) < 0.7) continue;
          if (input.isNearParkFeature?.(ex, ez, 10.5)) continue;

          // Uphill approach slope over ~56 m
          const iUp = Math.max(0, i - 7);
          const dsUp = Math.max(8, s.dist - samples[iUp].dist);
          const dhUp = Math.max(0, terrain.getHeight(samples[iUp].x, samples[iUp].z) - terrain.getHeight(s.x, s.z));
          const approachSlopeDeg = (Math.atan2(dhUp, dsUp) * 180) / Math.PI;

          // Local 32 m bend curvature
          const iA = Math.max(0, i - 2);
          const iB = Math.min(samples.length - 1, i + 2);
          const dsChord = Math.max(8, samples[iB].dist - samples[iA].dist);
          const turnRight = samples[iA].tx * samples[iB].tz - samples[iA].tz * samples[iB].tx;
          const outsideSide: PisteSide = turnRight > 0 ? -1 : 1;
          const absCurv = Math.abs(turnRight) / dsChord;

          let firedReason: NetReason | null = null;
          let severe = false;

          // Rule 1: Lift tower hazard >= 4 m behind the net (lateral offset [4.85 m, 11.8 m] outside edge)
          const tcx = Math.floor(ex / 32);
          const tcz = Math.floor(ez / 32);
          for (let ox = -1; ox <= 1 && !firedReason; ox++) {
            for (let oz = -1; oz <= 1 && !firedReason; oz++) {
              const tList = towerCells.get(`${tcx + ox},${tcz + oz}`);
              if (!tList) continue;
              for (let k = 0; k < tList.length; k++) {
                const tw = tList[k];
                const dx = tw.x - s.x;
                const dz = tw.z - s.z;
                const along = dx * s.tx + dz * s.tz;
                if (Math.abs(along) > 7.5) continue;
                const latOut = dx * sx + dz * sz - edgeW;
                if (latOut >= 4.85 && latOut <= 11.8) {
                  firedReason = 'tower';
                  severe = isExpertOrAdv && approachSlopeDeg >= 16;
                  break;
                }
              }
            }
          }

          // Rule 2: Building / lift terminal wall >= 4 m behind the net ([4.85 m, 13.5 m] outside edge)
          if (!firedReason && s.dist > 22) {
            const pNearX = ex + sx * 4.8;
            const pNearZ = ez + sz * 4.8;
            if (!pointInAnyBox(boxes, pNearX, pNearZ, 0.05)) {
              for (const probeD of [6.0, 8.5, 11.5]) {
                if (pointInAnyBox(boxes, ex + sx * probeD, ez + sz * probeD, 0.4)) {
                  firedReason = 'building';
                  severe = approachSlopeDeg >= 15.5;
                  break;
                }
              }
            }
          }

          // Rule 3: Lift boarding queue protection near base terminals
          if (!firedReason && s.dist > totalLen - 110) {
            for (let k = 0; k < liftPortals.length; k++) {
              const lp = liftPortals[k];
              // Queue entrance apron sits ~14 m in front of base terminal along -sin(yaw), -cos(yaw)
              const qx = lp.baseX - Math.sin(lp.baseYaw) * 14 * lp.scale;
              const qz = lp.baseZ - Math.cos(lp.baseYaw) * 14 * lp.scale;
              const dx = qx - s.x;
              const dz = qz - s.z;
              const along = dx * s.tx + dz * s.tz;
              const latOut = dx * sx + dz * sz - edgeW;
              if (Math.abs(along) <= 16 && latOut >= 4.5 && latOut <= 18.5) {
                firedReason = 'queue';
                break;
              }
            }
          }

          // Rule 4: Steep drop-off / gully embankment starting within 2 m of the groomed edge
          if (!firedReason) {
            const hEdge = terrain.getHeight(ex + sx * 1.0, ez + sz * 1.0);
            const hOut = terrain.getHeight(ex + sx * 8.0, ez + sz * 8.0);
            const dropDeg = (Math.atan2(hEdge - hOut, 7.0) * 180) / Math.PI;
            const hIn = terrain.getHeight(ex - sx * 6.0, ez - sz * 6.0);
            const inDeg = (Math.atan2(hIn - hEdge, 7.0) * 180) / Math.PI;
            const breakDeg = dropDeg - Math.max(0, inDeg);

            if (isBeginner) {
              // Wide, gentle, tree-lined beginner runs only net genuine steep embankments
              if (dropDeg >= 23.5 || (dropDeg >= 20.5 && breakDeg >= 12.5)) {
                firedReason = 'dropoff';
                severe = dropDeg >= 28.0;
              }
            } else if (dropDeg >= 20.0 || (dropDeg >= 16.8 && breakDeg >= 10.0)) {
              firedReason = 'dropoff';
              severe = dropDeg >= 26.5 || (isExpertOrAdv && dropDeg >= 23.0);
            }
          }

          // Rule 5: Outside of fast bends
          if (!firedReason && side === outsideSide) {
            const hEdge = terrain.getHeight(ex + sx * 0.5, ez + sz * 0.5);
            const hOut6 = terrain.getHeight(ex + sx * 6.5, ez + sz * 6.5);
            const naturalCatchBank = hOut6 - hEdge > 1.35;

            if (isBeginner) {
              const wideTreeLined =
                s.left + s.right >= 28 && (terrain.sampleSplat ? terrain.sampleSplat(ex + sx * 9, ez + sz * 9)[2] > 0.25 : false);
              if (!wideTreeLined && !naturalCatchBank && absCurv >= 0.021 && approachSlopeDeg >= 10.5) {
                firedReason = 'outside-bend';
              }
            } else {
              const fastTurn =
                (absCurv >= 0.0115 && approachSlopeDeg >= 13.0) ||
                (absCurv >= 0.0165 && approachSlopeDeg >= 9.5) ||
                (isExpertOrAdv && absCurv >= 0.0092 && approachSlopeDeg >= 17.5);
              if (fastTurn && (!naturalCatchBank || absCurv >= 0.019 || approachSlopeDeg >= 18.5)) {
                firedReason = 'outside-bend';
                severe = absCurv >= 0.0185 && approachSlopeDeg >= 16.5;
              }
            }
          }

          // Rule 6: Merge outer containment shoulder where two fast trails converge
          if (!firedReason && !isBeginner && approachSlopeDeg >= 10.0) {
            for (let k = 0; k < junctions.length; k++) {
              const jc = junctions[k];
              if (!jc.isMerge || jc.primaryTrail.id !== trail.id) continue;
              // Outer containment side is opposite the open merging tributary side
              if (side === jc.joinSideOnPrimary) continue;
              if (s.dist >= jc.distOnPrimary - 10 && s.dist <= jc.distOnPrimary + 22) {
                firedReason = 'merge';
                break;
              }
            }
          }

          if (firedReason) {
            triggers.push({ dist: s.dist, reason: firedReason, severe });
          }
        }

        // Append any explicit sourced net overrides from facilities.json
        for (const ov of facilities?.netOverrides?.forceSegments ?? []) {
          if (ov.side !== side || !matchTrailKey(trail, ov.trail)) continue;
          const d0 = clamp(ov.startFrac, 0, 1) * totalLen;
          const d1 = clamp(ov.endFrac, 0, 1) * totalLen;
          for (let d = d0; d <= d1; d += PisteEdges.STEP) {
            triggers.push({ dist: d, reason: ov.reason, severe: Boolean(ov.severe) });
          }
        }

        if (triggers.length === 0) continue;
        triggers.sort((a, b) => a.dist - b.dist);

        // Consolidate nearby triggers into continuous hazard intervals
        type RawInterval = {
          rawStart: number;
          rawEnd: number;
          counts: Record<NetReason, number>;
          severe: boolean;
        };
        const rawIntervals: RawInterval[] = [];
        for (const tr of triggers) {
          const last = rawIntervals[rawIntervals.length - 1];
          if (last && tr.dist - last.rawEnd <= 18.0) {
            last.rawEnd = Math.max(last.rawEnd, tr.dist);
            last.counts[tr.reason] = (last.counts[tr.reason] ?? 0) + 1;
            last.severe = last.severe || tr.severe;
          } else {
            const counts: Record<NetReason, number> = {
              dropoff: 0,
              'outside-bend': 0,
              tower: 0,
              building: 0,
              merge: 0,
              queue: 0,
            };
            counts[tr.reason] = 1;
            rawIntervals.push({ rawStart: tr.dist, rawEnd: tr.dist, counts, severe: tr.severe });
          }
        }

        // Expand each interval: starts >= 12 m uphill of hazard (at least 10 m) and >= 46 m total length (40–60 m)
        type ExpandedInterval = { startDist: number; endDist: number; reason: NetReason; severe: boolean };
        const expanded: ExpandedInterval[] = [];
        for (const iv of rawIntervals) {
          let bestReason: NetReason = 'dropoff';
          let bestScore = -1;
          for (const r of Object.keys(iv.counts) as NetReason[]) {
            const c = iv.counts[r];
            if (c <= 0) continue;
            const score = c * 10 + REASON_PRIORITY[r];
            if (score > bestScore) {
              bestScore = score;
              bestReason = r;
            }
          }
          const minLen = iv.severe ? 54.0 : 46.0;
          let s0 = Math.max(6.0, iv.rawStart - 14.0);
          let s1 = Math.min(totalLen - 4.0, Math.max(iv.rawEnd + 6.0, s0 + minLen));
          if (s1 - s0 < 42.0 && totalLen >= 54.0) {
            s0 = Math.max(6.0, s1 - 44.0);
          }
          const prev = expanded[expanded.length - 1];
          if (prev && s0 - prev.endDist <= 14.0) {
            prev.endDist = Math.max(prev.endDist, s1);
            if (REASON_PRIORITY[bestReason] > REASON_PRIORITY[prev.reason]) {
              prev.reason = bestReason;
            }
            prev.severe = prev.severe || iv.severe;
          } else {
            expanded.push({ startDist: s0, endDist: s1, reason: bestReason, severe: iv.severe });
          }
        }

        // Sample exact 2.0 m stations outside PisteEdges and clip cleanly around open trail junctions
        for (const iv of expanded) {
          const subRuns: { startD: number; pts: NetVertex[] }[] = [];
          let currentPts: NetVertex[] = [];
          let currentStartD = iv.startDist;

          const flushSubRun = () => {
            if (currentPts.length >= 21) {
              // >= 21 points at 2.0 m step => >= 40.0 m physical B-net installation!
              subRuns.push({ startD: currentStartD, pts: currentPts });
            }
            currentPts = [];
          };

          for (let d = iv.startDist; d <= iv.endDist + 0.01; d += 2.0) {
            const sp = interpolateSampleAtDist(samples, d);
            const edgeW = side < 0 ? sp.left : sp.right;
            const sx = -sp.tz * side;
            const sz = sp.tx * side;

            let placed: NetVertex | null = null;
            for (const extraOut of [1.05, 1.50, 2.05]) {
              const px = sp.x + sx * (edgeW + extraOut);
              const pz = sp.z + sz * (edgeW + extraOut);
              const poleX = px + sx * 0.055;
              const poleZ = pz + sz * 0.055;

              if (edges.clearance(px, pz) < 0.55 || edges.clearance(poleX, poleZ) < 0.58) continue;
              if (pointInAnyBox(boxes, px, pz, 0.8) || pointInAnyBox(boxes, poleX, poleZ, 0.8)) continue;
              if (input.isNearParkFeature?.(px, pz, 9.0)) continue;

              // Ensure chord from previous 2 m vertex also stays strictly outside all runs
              if (currentPts.length > 0) {
                const prev = currentPts[currentPts.length - 1];
                const chord = Math.hypot(px - prev.x, pz - prev.z);
                if (chord > 3.8 || chord < 0.4) break;
                const mx = (prev.x + px) * 0.5;
                const mz = (prev.z + pz) * 0.5;
                if (edges.clearance(mx, mz) < 0.48) continue;
              }

              const py = terrain.getHeight(px, pz);
              placed = {
                x: px,
                y: py,
                z: pz,
                hx: sx,
                hz: sz,
                poleX,
                poleY: terrain.getHeight(poleX, poleZ),
                poleZ,
              };
              break;
            }

            if (!placed) {
              flushSubRun();
              currentStartD = d + 2.0;
            } else {
              if (currentPts.length === 0) currentStartD = d;
              currentPts.push(placed);
            }
          }
          flushSubRun();

          for (const sr of subRuns) {
            const sections = buildOverlappingSections(sr.pts, sr.startD, 2.0, edges, terrain);
            if (sections.length === 0) continue;

            let actualLen = 0;
            for (let k = 1; k < sr.pts.length; k++) {
              actualLen += Math.hypot(sr.pts[k].x - sr.pts[k - 1].x, sr.pts[k].z - sr.pts[k - 1].z);
            }
            if (actualLen < 39.5) continue;

            for (const sec of sections) {
              for (const p of sec.points) addNetPolePos(p.poleX, p.poleZ);
            }

            // Staggered second row 2.7 m behind primary row (2–4 m apart) at severe hazards
            let secondRow: NetSection[] = [];
            if (iv.severe && sr.pts.length >= 16) {
              const row2Pts: NetVertex[] = [];
              // Inset by 3 stations (6 m) at each end so second row staggers cleanly behind primary
              for (let k = 3; k < sr.pts.length - 3; k++) {
                const p1 = sr.pts[k];
                const x2 = p1.x + p1.hx * 2.7;
                const z2 = p1.z + p1.hz * 2.7;
                const px2 = x2 + p1.hx * 0.055;
                const pz2 = z2 + p1.hz * 0.055;
                if (edges.clearance(x2, z2) < 0.6 || edges.clearance(px2, pz2) < 0.6) break;
                if (pointInAnyBox(boxes, x2, z2, 0.8)) break;
                if (row2Pts.length > 0) {
                  const prev2 = row2Pts[row2Pts.length - 1];
                  if (
                    Math.hypot(x2 - prev2.x, z2 - prev2.z) > 4.2 ||
                    edges.clearance((x2 + prev2.x) * 0.5, (z2 + prev2.z) * 0.5) < 0.5
                  ) {
                    break;
                  }
                }
                row2Pts.push({
                  x: x2,
                  y: terrain.getHeight(x2, z2),
                  z: z2,
                  hx: p1.hx,
                  hz: p1.hz,
                  poleX: px2,
                  poleY: terrain.getHeight(px2, pz2),
                  poleZ: pz2,
                });
              }
              if (row2Pts.length >= 11) {
                secondRow = buildOverlappingSections(row2Pts, sr.startD + 6.0, 2.0, edges, terrain);
                for (const sec of secondRow) {
                  for (const p of sec.points) addNetPolePos(p.poleX, p.poleZ);
                }
              }
            }

            const useBlue =
              iv.reason === 'queue' ||
              (!iv.severe && isBeginner && iv.reason !== 'dropoff' && iv.reason !== 'tower');

            nets.push({
              trailId: trail.id,
              trailName: trail.name,
              side,
              reason: iv.reason,
              severe: iv.severe,
              color: useBlue ? 'blue' : 'orange',
              startDist: sections[0].startDist,
              endDist: sections[sections.length - 1].endDist,
              length: actualLen,
              sections,
              secondRow,
            });
            totalNetLengthM += actualLen;
            netByReasonM[iv.reason] += actualLen;
          }
        }
      }
    }

    // Piste edge marker poles (Ø <= 50 mm, ~2 m above snow, coloured by difficulty + 80 cm right / 30 cm left orange band)
    // Name/number discs about every 200 m and at junctions
    if (trail.pisteType !== 'ski_jump' && totalLen >= 90) {
      const poleSpacing = trail.featured ? 26.0 : 32.0;
      let nextDiscDist = 28.0;

      for (let d = 14.0; d <= totalLen - 10.0; d += poleSpacing) {
        const sp = interpolateSampleAtDist(samples, d);
        const rx = -sp.tz;
        const rz = sp.tx;
        const nearJunction = junctions.some(
          (jc) =>
            (jc.primaryTrail.id === trail.id || jc.joiningTrail.id === trail.id) &&
            Math.hypot(jc.x - sp.x, jc.z - sp.z) < poleSpacing * 0.75
        );
        const wantDisc = d >= nextDiscDist || nearJunction;
        let emittedDiscAtStation = false;

        for (const side of [1, -1] as const) {
          const edgeW = side < 0 ? sp.left : sp.right;
          const px = sp.x + rx * side * (edgeW + 0.55);
          const pz = sp.z + rz * side * (edgeW + 0.55);
          if (edges.clearance(px, pz) < 0.32) continue;
          if (nearAnyNetPole(px, pz, 2.0)) continue;
          if (pointInAnyBox(boxes, px, pz, 0.8)) continue;
          if (input.isNearParkFeature?.(px, pz, 8.5)) continue;

          const attachDisc = wantDisc && !emittedDiscAtStation;
          if (attachDisc) emittedDiscAtStation = true;

          edgePoles.push({
            trailId: trail.id,
            trailName: trail.name,
            difficulty: trail.difficulty,
            side,
            dist: d,
            x: px,
            y: terrain.getHeight(px, pz),
            z: pz,
            // Face uphill toward approaching skiers
            yaw: Math.atan2(-sp.tx, -sp.tz),
            discLabel: attachDisc ? shortTrailCode(trail.name, trail.en) : undefined,
          });
        }

        if (emittedDiscAtStation && d >= nextDiscDist) {
          nextDiscDist = d + 200.0;
        }
      }
    }
  }

  // Tower crash pads on intermediate lift towers near skiable runs (strictly outside runs)
  const towerPads: TowerPadPlacement[] = [];
  for (const tw of towers) {
    const cl = edges.clearance(tw.x, tw.z);
    if (cl >= 0.45 && cl <= 28.0) {
      towerPads.push({
        liftId: tw.liftId,
        x: tw.x,
        y: tw.y,
        z: tw.z,
        yaw: tw.yaw,
      });
    }
  }

  // Lift queue corral lanes outside base terminals
  const queueLanes: QueueLanePlacement[] = [];
  for (const lp of liftPortals) {
    const sinY = Math.sin(lp.baseYaw);
    const cosY = Math.cos(lp.baseYaw);
    // Station local axes: forward uphill = (sinY, cosY); right = (cosY, -sinY)
    // Entrance sits on the downhill side (-forward) starting beyond 10.4*scale + 1.4 m
    const startBack = 10.4 * lp.scale + 1.8;
    const laneLen = 7.5;
    const barriers: { x: number; y: number; z: number }[][] = [];

    for (const laneLat of [-2.4, -0.8, 0.8, 2.4]) {
      const pts: { x: number; y: number; z: number }[] = [];
      let valid = true;
      for (let step = 0; step <= 3; step++) {
        const back = startBack + (step / 3) * laneLen;
        const wx = lp.baseX - sinY * back + cosY * laneLat * lp.scale;
        const wz = lp.baseZ - cosY * back - sinY * laneLat * lp.scale;
        if (edges.clearance(wx, wz) < 0.55 || pointInAnyBox(boxes, wx, wz, 0.45)) {
          valid = false;
          break;
        }
        pts.push({ x: wx, y: terrain.getHeight(wx, wz), z: wz });
      }
      if (valid && pts.length >= 2) barriers.push(pts);
    }

    if (barriers.length >= 2) {
      queueLanes.push({
        liftId: lp.lift.id,
        liftName: lp.lift.name,
        barriers,
        color: lp.lift.type === 'gondola' ? 'orange' : 'blue',
      });
    }
  }

  // Slow banners strictly at trail merges (facing uphill, outside PisteEdges)
  const slowBanners: SlowBannerPlacement[] = [];
  for (const jc of junctions) {
    if (!jc.isMerge) continue;
    for (const tr of [jc.primaryTrail, jc.joiningTrail]) {
      const samples = edges.samples(tr.id);
      if (samples.length < 4) continue;
      // Find sample ~22 m uphill of the merge point
      let bestIdx = -1;
      let bestD = Infinity;
      for (let i = 0; i < samples.length; i++) {
        const d = Math.hypot(samples[i].x - jc.x, samples[i].z - jc.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) continue;
      const targetDist = Math.max(12, samples[bestIdx].dist - 22.0);
      const sp = interpolateSampleAtDist(samples, targetDist);
      const rx = -sp.tz;
      const rz = sp.tx;

      for (const side of [-1, 1] as const) {
        const edgeW = side < 0 ? sp.left : sp.right;
        const bx = sp.x + rx * side * (edgeW + 1.65);
        const bz = sp.z + rz * side * (edgeW + 1.65);
        if (edges.clearance(bx, bz) < 1.1) continue;
        if (pointInAnyBox(boxes, bx, bz, 1.2)) continue;
        if (slowBanners.some((sb) => Math.hypot(sb.x - bx, sb.z - bz) < 48.0)) continue;
        slowBanners.push({
          trailId: tr.id,
          x: bx,
          y: terrain.getHeight(bx, bz),
          z: bz,
          yaw: Math.atan2(-sp.tx, -sp.tz),
        });
        break;
      }
    }
  }

  // Small base & summit trail map boards (2–5 per resort, outside runs and buildings)
  const mapBoards: MapBoardPlacement[] = [];
  const mapAnchors: { id: string; kind: 'summit' | 'base'; x: number; z: number }[] = [];
  for (const lm of input.landmarks ?? []) {
    if (lm.kind === 'summit_lodge') mapAnchors.push({ id: lm.id, kind: 'summit', x: lm.pos[0], z: lm.pos[2] });
    else if (lm.kind === 'base_lodge') mapAnchors.push({ id: lm.id, kind: 'base', x: lm.pos[0], z: lm.pos[2] });
  }
  if (!mapAnchors.some((a) => a.kind === 'summit') && liftPortals.length > 0) {
    mapAnchors.push({ id: 'top-0', kind: 'summit', x: liftPortals[0].topX, z: liftPortals[0].topZ });
  }
  if (!mapAnchors.some((a) => a.kind === 'base') && liftPortals.length > 0) {
    mapAnchors.push({ id: 'base-0', kind: 'base', x: liftPortals[0].baseX, z: liftPortals[0].baseZ });
  }

  for (const anc of mapAnchors.slice(0, 4)) {
    let placed = false;
    for (const rad of [14, 22, 30, 40]) {
      if (placed) break;
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2 + 0.4;
        const mx = anc.x + Math.cos(ang) * rad;
        const mz = anc.z + Math.sin(ang) * rad;
        const cl = edges.clearance(mx, mz);
        if (cl < 2.6 || cl > 34.0) continue;
        if (pointInAnyBox(boxes, mx, mz, 2.5)) continue;
        if (mapBoards.some((mb) => Math.hypot(mb.x - mx, mb.z - mz) < 60)) continue;
        const h0 = terrain.getHeight(mx, mz);
        const h1 = terrain.getHeight(mx + 2, mz);
        const h2 = terrain.getHeight(mx, mz + 2);
        if (Math.hypot(h1 - h0, h2 - h0) / 2.0 > 0.32) continue;

        mapBoards.push({
          id: `map-${anc.id}`,
          title: input.resortName ?? '雪道导览图',
          subtitle: anc.kind === 'summit' ? 'SUMMIT TRAIL MAP · 山顶导览' : 'BASE TRAIL MAP · 雪场导览',
          kind: anc.kind,
          x: mx,
          y: h0,
          z: mz,
          yaw: Math.atan2(anc.x - mx, anc.z - mz),
        });
        placed = true;
        break;
      }
    }
  }

  // Snow guns and paired hydrants along ONE consistent side of snowmaking runs
  const snowGuns: SnowGunPlacement[] = [];
  const snowCfg = facilities?.snowmaking;
  const snowMode = snowCfg?.mode ?? 'groomed';
  if (snowMode !== 'none') {
    const gunSpacing = clamp(snowCfg?.spacingM ?? 135, 75, 240);
    const prefSide: PisteSide = snowCfg?.side ?? 1;
    const maxElev = snowCfg?.maxElevationM ?? Infinity;
    const baseElev = terrain.baseElev ?? 0;

    const snowTrails = trails.filter((tr) => {
      if (tr.grooming === 'backcountry' || tr.pisteType !== 'downhill' || tr.length < 280) return false;
      if (snowMode === 'listed') {
        return (snowCfg?.runs ?? []).some((k) => matchTrailKey(tr, k));
      }
      // Default 'groomed': primary groomed runs (featured or >= 650 m)
      return tr.featured || tr.length >= 650;
    });

    for (const tr of snowTrails) {
      const samples = edges.samples(tr.id);
      if (samples.length < 6) continue;
      const totalLen = samples[samples.length - 1].dist;

      for (let d = 58.0; d <= totalLen - 42.0; d += gunSpacing) {
        const sp = interpolateSampleAtDist(samples, d);
        const spHyd = interpolateSampleAtDist(samples, Math.max(12, d - 1.8));
        const rx = -sp.tz;
        const rz = sp.tx;
        const edgeW = prefSide < 0 ? sp.left : sp.right;
        const edgeWHyd = prefSide < 0 ? spHyd.left : spHyd.right;

        const gx = sp.x + rx * prefSide * (edgeW + 3.4);
        const gz = sp.z + rz * prefSide * (edgeW + 3.4);
        const gy = terrain.getHeight(gx, gz);
        if (gy + baseElev > maxElev) continue;

        const hx = spHyd.x + rx * prefSide * (edgeWHyd + 2.8);
        const hz = spHyd.z + rz * prefSide * (edgeWHyd + 2.8);

        if (edges.clearance(gx, gz) < 2.1 || edges.clearance(hx, hz) < 1.8) continue;
        if (pointInAnyBox(boxes, gx, gz, 1.8) || pointInAnyBox(boxes, hx, hz, 1.5)) continue;
        if (input.isNearParkFeature?.(gx, gz, 10.0)) continue;
        if (snowGuns.some((sg) => Math.hypot(sg.x - gx, sg.z - gz) < 38.0)) continue;

        const inwardYaw = Math.atan2(-rx * prefSide, -rz * prefSide);
        snowGuns.push({
          trailId: tr.id,
          side: prefSide,
          x: gx,
          y: gy,
          z: gz,
          yaw: inwardYaw,
          hydrantX: hx,
          hydrantY: terrain.getHeight(hx, hz),
          hydrantZ: hz,
          hydrantYaw: inwardYaw,
        });
      }
    }
  }

  // At most ONE start arch per resort, with every pillar strictly outside all runs
  let startArch: StartArchPlacement | null = null;
  if (facilities?.startArch?.enabled !== false) {
    const requestedKey = facilities?.startArch?.trail;
    const candidates = [
      ...(requestedKey ? trails.filter((t) => matchTrailKey(t, requestedKey)) : []),
      ...trails.filter((t) => t.featured && t.grooming !== 'backcountry' && t.pisteType === 'downhill'),
      ...trails.filter((t) => t.grooming !== 'backcountry' && t.pisteType === 'downhill'),
    ];
    for (const tr of candidates) {
      const samples = edges.samples(tr.id);
      if (samples.length < 5) continue;
      const statsLabel = `${Math.round(tr.length)}M · MAX ${Math.round(tr.maxSlope)}°`;

      // Option A: Span across the trailhead staging apron 6.8 m uphill of sample[0] if completely outside all runs
      const s0 = samples[0];
      const rx0 = -s0.tz;
      const rz0 = s0.tx;
      const spanHalf = 5.6;
      const ax = s0.x - s0.tx * 6.8;
      const az = s0.z - s0.tz * 6.8;
      const pLx = ax - rx0 * spanHalf;
      const pLz = az - rz0 * spanHalf;
      const pRx = ax + rx0 * spanHalf;
      const pRz = az + rz0 * spanHalf;

      if (
        edges.clearance(pLx, pLz) >= 1.2 &&
        edges.clearance(pRx, pRz) >= 1.2 &&
        edges.clearance(ax, az) >= 1.2 &&
        !pointInAnyBox(boxes, pLx, pLz, 1.5) &&
        !pointInAnyBox(boxes, pRx, pRz, 1.5)
      ) {
        const pyL = terrain.getHeight(pLx, pLz);
        const pyR = terrain.getHeight(pRx, pRz);
        startArch = {
          trailId: tr.id,
          trailName: tr.name,
          trailEn: tr.en,
          difficulty: tr.difficulty,
          statsLabel,
          style: 'span',
          x: ax,
          y: Math.min(pyL, pyR),
          z: az,
          yaw: Math.atan2(s0.tx, s0.tz),
          spanWidth: spanHalf * 2,
          pillars: [
            { x: pLx, y: pyL, z: pLz },
            { x: pRx, y: pyR, z: pRz },
          ],
        };
        break;
      }

      // Option B: Cantilevered trailhead portal standing cleanly on the shoulder outside PisteEdges near dist = 16 m
      const sp = interpolateSampleAtDist(samples, Math.min(16, samples[samples.length - 1].dist * 0.15));
      const rx = -sp.tz;
      const rz = sp.tx;
      for (const side of [1, -1] as const) {
        const edgeW = side < 0 ? sp.left : sp.right;
        const c1x = sp.x + rx * side * (edgeW + 1.45);
        const c1z = sp.z + rz * side * (edgeW + 1.45);
        const c2x = sp.x + rx * side * (edgeW + 3.25);
        const c2z = sp.z + rz * side * (edgeW + 3.25);
        if (
          edges.clearance(c1x, c1z) >= 1.1 &&
          edges.clearance(c2x, c2z) >= 1.1 &&
          !pointInAnyBox(boxes, c1x, c1z, 1.4) &&
          !pointInAnyBox(boxes, c2x, c2z, 1.4)
        ) {
          const y1 = terrain.getHeight(c1x, c1z);
          const y2 = terrain.getHeight(c2x, c2z);
          startArch = {
            trailId: tr.id,
            trailName: tr.name,
            trailEn: tr.en,
            difficulty: tr.difficulty,
            statsLabel,
            style: 'cantilever',
            x: (c1x + c2x) * 0.5,
            y: Math.min(y1, y2),
            z: (c1z + c2z) * 0.5,
            // Orient local +X inward toward piste so cantilever arm overhangs shoulder without pillars entering run
            yaw: Math.atan2(sp.tx * side, sp.tz * side),
            spanWidth: 5.4,
            pillars: [
              { x: c1x, y: y1, z: c1z },
              { x: c2x, y: y2, z: c2z },
            ],
          };
          break;
        }
      }
      if (startArch) break;
    }
  }

  const nightPlan = planNightFloodlights({ ...input, lifts: spacedLifts, liftsAlreadySpaced: true });
  const totalRunEdgeLengthM = totalGroomedRunLengthM * 2;

  return {
    provenance: facilities?.provenance ?? 'inferred',
    nightProvenance: nightPlan.provenance,
    totalGroomedRunLengthM,
    totalRunEdgeLengthM,
    totalNetLengthM,
    netByReasonM,
    nets,
    edgePoles,
    towerPads,
    queueLanes,
    slowBanners,
    mapBoards,
    snowGuns,
    startArch,
    floodlights: nightPlan.masts,
  };
}

function shortTrailCode(name: string, en: string): string {
  const ascii = name.match(/^[A-Za-z0-9-]{1,6}/);
  if (ascii) return ascii[0].toUpperCase();
  const num = name.match(/^(\d+)号/);
  if (num) return `#${num[1]}`;
  const trimmed = name.replace(/(コース|雪道|大道|初级道|中级道|高级道)$/u, '').trim();
  if (trimmed.length > 0 && trimmed.length <= 4) return trimmed;
  if (en && en.length <= 7) return en.toUpperCase();
  return (trimmed || name).slice(0, 3);
}
