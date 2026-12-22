import type { CityData, Difficulty, LandmarkData, LiftData, ResortData, TrailData } from '../types';
import { Footprint } from './Footprint';
import { fitSupports, spaceStations } from './LiftSupports';
import {
  isGroomedRun,
  isSelfSwitchbackOverlap,
  measureANetSpacing,
  measureNetEndFlare,
  measureNetKinks,
  planResortNetting,
  resolveFencingProfile,
  type ANetSpacingStats,
  type CNetPlacement,
  type EdgeObstacleRef,
  type FencingProfileId,
  type FencingProvenance,
  type FencingStats,
  type GateEdgePoleRef,
  type JunctionSiteRef,
  type LiftPortalRef,
  type NetColor,
  type NetDiscAttachment,
  type NetKind,
  type NetKinkStats,
  type NetPlacement,
  type NetReason,
  type NetSection,
  type NetVertex,
  type ResolvedFencingProfile,
  type ResortFencingConfig,
  type RunFencingOverride,
  type SlowBannerPlan,
  type TowerSiteRef,
} from './NetPlanner';
import { PisteEdges, type PisteEdgeTerrain, type PisteSample, type PisteSide } from './PisteEdges';
import type { TerrainField } from './TerrainField';

export type {
  ANetSpacingStats,
  CNetPlacement,
  EdgeObstacleRef,
  FencingProfileId,
  FencingProvenance,
  FencingStats,
  GateEdgePoleRef,
  NetColor,
  NetDiscAttachment,
  NetKind,
  NetKinkStats,
  NetPlacement,
  NetReason,
  NetSection,
  NetVertex,
  ResolvedFencingProfile,
  ResortFencingConfig,
  RunFencingOverride,
};
export {
  isGroomedRun,
  isSelfSwitchbackOverlap,
  measureANetSpacing,
  measureNetEndFlare,
  measureNetKinks,
  resolveFencingProfile,
};

export type FacilityProvenance = 'surveyed' | 'sourced' | 'rider-reported' | 'inferred';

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
  fencing?: ResortFencingConfig;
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
  /** Present every ~200 m and at trail junctions on unfenced stretches */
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
  /** Parallel corral barrier polylines (mirrored from queue C-nets for diagnostics) */
  barriers: { x: number; y: number; z: number }[][];
  color: NetColor;
}

export type SlowBannerPlacement = SlowBannerPlan;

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
  fencingProfile: ResolvedFencingProfile;
  fencingStats: FencingStats;
  totalGroomedRunLengthM: number;
  totalRunEdgeLengthM: number;
  totalNetLengthM: number;
  netByReasonM: Record<NetReason, number>;
  nets: NetPlacement[];
  cNets: CNetPlacement[];
  netDiscs: NetDiscAttachment[];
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
  resortId?: string;
  resortName?: string;
  resortEn?: string;
  resortLocation?: string;
  terrain: PisteEdgeTerrain & {
    baseElev?: number;
    valleyBuildingMaxElev?: number;
    originLat?: number;
    originLon?: number;
  };
  facilities?: ResortFacilitiesData | null;
  /** Live collision boxes from ResortBuilder when available */
  existingStructures?: readonly Footprint[];
  /** Optional park-feature proximity check */
  isNearParkFeature?: (x: number, z: number, radius: number) => boolean;
  /** Set true if `lifts` has already been passed through `spaceStations` */
  liftsAlreadySpaced?: boolean;
}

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
  towers: TowerSiteRef[];
  boxes: Footprint[];
  liftPortals: LiftPortalRef[];
} {
  const towers: TowerSiteRef[] = [];
  const boxes: Footprint[] = input.existingStructures ? [...input.existingStructures] : [];
  const hasExisting = boxes.length > 0;
  const liftPortals: LiftPortalRef[] = [];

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

function detectTrailJunctions(edges: PisteEdges, trails: TrailData[]): JunctionSiteRef[] {
  const groomed = trails.filter((t) => isGroomedRun(t) && t.points.length >= 3);
  const sorted = [...groomed].sort((a, b) => b.length - a.length);
  const rank = new Map<string, number>();
  sorted.forEach((t, idx) => rank.set(t.id, idx));

  const sites: JunctionSiteRef[] = [];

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
      if ((rank.get(host.id) ?? 0) > (rank.get(tr.id) ?? 0) && bestD < 26) {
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

          // Keep lamp masts comfortably back from run edges so B-nets can pass cleanly in front on the run side
          if (input.edges.clearance(px, pz) < 2.0) continue;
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
          let placed = false;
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
            placed = true;
            break;
          }
          if (placed) break;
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
 * Delegates regional A-net/B-net/C-net & net-mounted signage to `NetPlanner.ts`
 * and pairs them with unfenced edge marker poles, orange safety pads (lamps, hydrants, pylons, guns),
 * base/summit trail map boards, snowmaking stations, at most one start arch, and sourced night floodlights.
 */
export function planResortFacilities(input: FacilityRuleInputs): ResortFacilityPlan {
  const { edges, trails, terrain, facilities } = input;
  const spacedLifts = input.liftsAlreadySpaced ? input.lifts : spaceStations(input.lifts);
  const { towers, boxes, liftPortals } = extractTowersAndStructures(input, spacedLifts);
  const junctions = detectTrailJunctions(edges, trails);

  // Plan floodlights and snow guns BEFORE netting so nets pass cleanly in front of them
  // (on the run side) or wrap around them without ever running through a mast, gun, or hydrant.
  const nightPlan = planNightFloodlights({ ...input, lifts: spacedLifts, liftsAlreadySpaced: true });

  const snowGuns: SnowGunPlacement[] = [];
  const snowCfg = facilities?.snowmaking;
  const snowMode = snowCfg?.mode ?? 'groomed';
  if (snowMode !== 'none') {
    const gunSpacing = clamp(snowCfg?.spacingM ?? 135, 75, 240);
    const prefSide: PisteSide = snowCfg?.side ?? 1;
    const maxElev = snowCfg?.maxElevationM ?? Infinity;
    const baseElev = terrain.baseElev ?? 0;

    const snowTrails = trails.filter((tr) => {
      if (!isGroomedRun(tr) || tr.length < 280) return false;
      if (snowMode === 'listed') {
        return (snowCfg?.runs ?? []).some((k) => matchTrailKey(tr, k));
      }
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

        if (edges.clearance(gx, gz) < 2.2 || edges.clearance(hx, hz) < 2.0) continue;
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

  const edgeObstacles: EdgeObstacleRef[] = [];
  for (const lm of nightPlan.masts) {
    edgeObstacles.push({ x: lm.x, z: lm.z, radius: 0.44, kind: 'lamp' });
  }
  for (const sg of snowGuns) {
    edgeObstacles.push({ x: sg.x, z: sg.z, radius: 0.98, kind: 'gun' });
    edgeObstacles.push({ x: sg.hydrantX, z: sg.hydrantZ, radius: 0.28, kind: 'hydrant' });
  }

  const netPlan = planResortNetting({
    edges,
    trails,
    lifts: spacedLifts,
    terrain,
    boxes,
    towers,
    liftPortals,
    junctions,
    edgeObstacles,
    resortId: input.resortId ?? facilities?.resortId,
    resortName: input.resortName,
    resortEn: input.resortEn,
    resortLocation: input.resortLocation,
    fencingConfig: facilities?.fencing,
    legacyNetOverrides: facilities?.netOverrides,
    isNearParkFeature: input.isNearParkFeature,
    shortTrailCode,
  });

  const { netPoleCells } = netPlan;
  const nearAnyNetPole = (x: number, z: number, r = 2.4): boolean => {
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

  // Index net-mounted discs by trail so unfenced stretches don't duplicate nearby discs
  const netDiscDistsByTrail = new Map<string, number[]>();
  for (const nd of netPlan.netDiscs) {
    const list = netDiscDistsByTrail.get(nd.trailId);
    if (list) list.push(nd.dist);
    else netDiscDistsByTrail.set(nd.trailId, [nd.dist]);
  }

  // Piste edge marker poles on unfenced run stretches + gate edge poles at intentional openings
  const edgePoles: EdgePolePlacement[] = [];
  for (const gp of netPlan.gateEdgePoles) {
    edgePoles.push({
      trailId: gp.trailId,
      trailName: gp.trailName,
      difficulty: gp.difficulty,
      side: gp.side,
      dist: gp.dist,
      x: gp.x,
      y: gp.y,
      z: gp.z,
      yaw: gp.yaw,
    });
  }
  for (const trail of trails) {
    if (!isGroomedRun(trail) || trail.pisteType === 'ski_jump') continue;
    const samples = edges.samples(trail.id);
    if (samples.length < 3) continue;
    const totalLen = samples[samples.length - 1].dist;
    if (totalLen < 90) continue;

    const poleSpacing = trail.featured ? 28.0 : 34.0;
    const existingDiscs = netDiscDistsByTrail.get(trail.id) ?? [];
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
      const alreadyHasNetDisc = existingDiscs.some((nd) => Math.abs(nd - d) < 85);
      const wantDisc = !alreadyHasNetDisc && (d >= nextDiscDist || nearJunction);
      let emittedDiscAtStation = false;

      for (const side of [1, -1] as const) {
        const edgeW = side < 0 ? sp.left : sp.right;
        const px = sp.x + rx * side * (edgeW + 0.55);
        const pz = sp.z + rz * side * (edgeW + 0.55);
        if (edges.clearance(px, pz) < 0.32) continue;
        if (nearAnyNetPole(px, pz, 2.5)) continue;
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
          yaw: Math.atan2(-sp.tx, -sp.tz),
          discLabel: attachDisc ? shortTrailCode(trail.name, trail.en) : undefined,
        });
      }

      if (emittedDiscAtStation && d >= nextDiscDist) {
        nextDiscDist = d + 200.0;
      }
    }
  }

  // Orange safety crash pads on intermediate lift towers near skiable runs (strictly outside runs)
  const towerPads: TowerPadPlacement[] = [];
  if (netPlan.profile.pads.pylon) {
    for (const tw of towers) {
      const cl = edges.clearance(tw.x, tw.z);
      if (cl >= 0.45 && cl <= 36.0) {
        towerPads.push({
          liftId: tw.liftId,
          x: tw.x,
          y: tw.y,
          z: tw.z,
          yaw: tw.yaw,
        });
      }
    }
  }

  // Mirror queue C-nets into legacy `queueLanes` field for diagnostics compatibility
  const queueLanes: QueueLanePlacement[] = netPlan.cNets
    .filter((c) => c.kind === 'queue')
    .map((c) => ({
      liftId: c.sourceId,
      liftName: c.label,
      color: c.color,
      barriers: c.sections.map((sec) => sec.points.map((p) => ({ x: p.x, y: p.y, z: p.z }))),
    }));

  // Small base & summit trail map boards (2–4 per resort, outside runs and buildings)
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

  // At most ONE start arch per resort, with every pillar strictly outside all runs
  let startArch: StartArchPlacement | null = null;
  if (facilities?.startArch?.enabled !== false) {
    const requestedKey = facilities?.startArch?.trail;
    const candidates = [
      ...(requestedKey ? trails.filter((t) => matchTrailKey(t, requestedKey)) : []),
      ...trails.filter((t) => t.featured && isGroomedRun(t)),
      ...trails.filter((t) => isGroomedRun(t)),
    ];
    for (const tr of candidates) {
      const samples = edges.samples(tr.id);
      if (samples.length < 5) continue;
      const statsLabel = `${Math.round(tr.length)}M · MAX ${Math.round(tr.maxSlope)}°`;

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

  return {
    provenance: facilities?.provenance ?? netPlan.stats.provenance,
    nightProvenance: nightPlan.provenance,
    fencingProfile: netPlan.profile,
    fencingStats: netPlan.stats,
    totalGroomedRunLengthM: netPlan.stats.totalGroomedRunLengthM,
    totalRunEdgeLengthM: netPlan.stats.totalRawEdgeLengthM,
    totalNetLengthM: netPlan.stats.bNetLengthM,
    netByReasonM: netPlan.netByReasonM,
    nets: netPlan.nets,
    cNets: netPlan.cNets,
    netDiscs: netPlan.netDiscs,
    edgePoles,
    towerPads,
    queueLanes,
    slowBanners: netPlan.slowBanners,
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
  return name.slice(0, 3);
}
