import type { Difficulty, LiftData, TrailData } from '../types';
import { Footprint } from './Footprint';
import {
  ObstacleGrid,
  applyIntentionalEndFlares,
  deflectPolylineAroundObstacles,
  isSelfSwitchbackOverlap,
  measureNetEndFlare,
  projectOutsideRun,
  removePolylineBacktracks,
  smoothOutwardOffsetSpikes,
  smoothPolylineAndNormals,
  type EdgeObstacleRef,
  type PolyPoint2D,
} from './NetGeometry';
import { PisteEdges, type PisteEdgeTerrain, type PisteSample, type PisteSide } from './PisteEdges';
import fencingProfilesRaw from './fencing_profiles.json';

export type { EdgeObstacleRef };
export { isSelfSwitchbackOverlap, measureNetEndFlare };

export type NetKind = 'A' | 'B' | 'C';
export type NetColor = 'red' | 'blue' | 'orange';
export type NetReason =
  | 'run-edge'
  | 'dropoff'
  | 'steep-side'
  | 'outside-bend'
  | 'tower'
  | 'building'
  | 'merge'
  | 'queue'
  | 'carpet'
  | 'closure';

export type FencingProfileId = 'xinjiang' | 'songhuahu' | 'mainland_other' | 'japan';
export type FencingProvenance = 'rider-reported' | 'inferred';

export interface FencingColorPalette {
  primary: NetColor;
  secondary: NetColor;
  pattern: 'red-blue-blocks' | 'primary-with-blue-accents' | 'red-blue-by-difficulty' | 'hazard-primary';
  blockSections: number;
}

export interface FencingHardwareConfig {
  bNetSectionM: number;
  bNetMinSectionM: number;
  bNetPoleSpacingM: number;
  bNetPoleHeightM: number;
  bNetPoleDiameterM: number;
  bNetHeightM: number;
  bNetBottomGapM: number;
  bNetOverlapM: number;
  bNetOverlapHazardShiftM: number;
  bNetMeshPitchM: number;
  bNetOffsetMinM: number;
  bNetOffsetMaxM: number;
  bNetLeanRad: number;
  aNetHeightM: number;
  aNetPostSpacingM: number;
  aNetPostDiameterM: number;
  aNetBehindBNetM: number;
  aNetBottomGapM: number;
  aNetMeshPitchM: number;
  aNetLeanRad: number;
  cNetHeightM: number;
  cNetPoleSpacingM: number;
  cNetPoleDiameterM: number;
  cNetBottomGapM: number;
  cNetMeshPitchM: number;
  cNetLeanRad: number;
}

export interface RunFencingOverride {
  /** Trail `id`, `name`, `en`, or OSM way ID */
  trail: string;
  mode?: 'both' | 'left' | 'right' | 'hazard-only' | 'none';
  color?: NetColor;
  /** Optional marked off-piste gate fractional locations (0..1) */
  offPisteGates?: number[];
  provenance?: FencingProvenance;
  note?: string;
}

export interface ResortFencingConfig {
  profile?: FencingProfileId;
  provenance?: FencingProvenance;
  targetRangePct?: [number, number];
  colorPalette?: Partial<FencingColorPalette>;
  specs?: Partial<{
    bNetSectionM: number;
    bNetPoleSpacingM: number;
    bNetHeightM: number;
    bNetBottomGapM: number;
    bNetOverlapM: number;
    bNetMeshCm: number;
    bNetPoleLengthM: number;
    bNetPoleDiameterMm: number;
    aNetHeightM: number;
    aNetPostSpacingM: number;
    aNetBehindBNetM: number;
  }>;
  pads?: Partial<{ lamp: boolean; hydrant: boolean; pylon: boolean; gun: boolean }>;
  runOverrides?: RunFencingOverride[];
  note?: string;
}

export interface ResolvedFencingProfile {
  id: FencingProfileId;
  label: string;
  provenance: FencingProvenance;
  targetMinPct: number;
  targetMaxPct: number;
  targetIdealPct: number;
  fenceBothSidesDefault: boolean;
  fenceDifficulties: Set<Difficulty>;
  openForestGlades: boolean;
  forestOpenMinSplat: number;
  hazardOnly: boolean;
  offPisteGateIntervalM: number;
  offPisteGateWidthM: number;
  colorPalette: FencingColorPalette;
  aNetOnDropoffs: boolean;
  cNetQueuesAndCarpets: boolean;
  pads: { lamp: boolean; hydrant: boolean; pylon: boolean; gun: boolean };
  hardware: FencingHardwareConfig;
}

export interface NetVertex {
  x: number;
  y: number;
  z: number;
  /** Outward hazard-side unit vector in XZ */
  hx: number;
  hz: number;
  /** Polycarbonate or steel pole centre on the hazard side of the net */
  poleX: number;
  poleY: number;
  poleZ: number;
  /** Pole top lean displacement in XZ (slight outward rake + organic variation) */
  leanX: number;
  leanZ: number;
  /** Measured lateral offset outside PisteEdges (m) */
  offsetFromEdge: number;
}

export interface NetSection {
  kind: NetKind;
  color: NetColor;
  startDist: number;
  endDist: number;
  length: number;
  heightM: number;
  bottomGapM: number;
  meshPitchM: number;
  /** True for A-net rows that stand behind a B-net (when true, A-net posts carry no crash pads). */
  protectedByBNet?: boolean;
  /** True only when an A-net post is directly exposed to the run without a B-net in front. */
  paddedPosts?: boolean;
  /** Sampled at pole spacing (B: 1.5–2.2 m, A: 2–3 m, C: ~2 m); consecutive B-net sections overlap >= 1.5 m */
  points: NetVertex[];
}

export interface GateEdgePoleRef {
  trailId: string;
  trailName: string;
  difficulty: Difficulty;
  side: PisteSide;
  dist: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: 'marked-gate' | 'opening-mouth';
}

export interface NetPlacement {
  trailId: string;
  trailName: string;
  side: PisteSide;
  reason: NetReason;
  severe: boolean;
  color: NetColor;
  startDist: number;
  endDist: number;
  length: number;
  /** Primary B-net row divided into ~20 m sections overlapping >= 1.5 m (uphill on run side) */
  sections: NetSection[];
  /** A-net row 1.5 m behind B-net at drop-offs and steep hazard flanks (>= 2.5 m high, posts 2–3 m) */
  secondRow: NetSection[];
}

export interface CNetPlacement {
  kind: 'queue' | 'carpet' | 'closure';
  sourceId: string;
  label: string;
  color: NetColor;
  sections: NetSection[];
}

export interface NetDiscAttachment {
  trailId: string;
  trailName: string;
  difficulty: Difficulty;
  side: PisteSide;
  dist: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  discLabel: string;
  attachedToNet: boolean;
}

export interface SlowBannerPlan {
  trailId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  attachedToNet: boolean;
  /** When fixed to a B-net bay, spans between two pole points slightly on the run side */
  spanWidth?: number;
  hx?: number;
  hz?: number;
}

export interface FencingStats {
  profileId: FencingProfileId;
  profileLabel: string;
  provenance: FencingProvenance;
  targetMinPct: number;
  targetMaxPct: number;
  totalGroomedRunLengthM: number;
  totalRawEdgeLengthM: number;
  totalOuterEdgeLengthM: number;
  leftOuterEdgeLengthM: number;
  rightOuterEdgeLengthM: number;
  totalFencedLengthM: number;
  leftFencedLengthM: number;
  rightFencedLengthM: number;
  /** Primary share: fenced edge length / exterior (non-junction) groomed run edge length */
  fencedSharePct: number;
  leftFencedSharePct: number;
  rightFencedSharePct: number;
  /** Secondary share: fenced edge length / (2 * groomed run length) */
  rawEdgeFencedSharePct: number;
  bNetLengthM: number;
  aNetLengthM: number;
  cNetLengthM: number;
  netMountedDiscCount: number;
  netMountedSlowCount: number;
}

export interface TowerSiteRef {
  liftId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface LiftPortalRef {
  lift: LiftData;
  baseX: number;
  baseZ: number;
  baseYaw: number;
  scale: number;
  topX: number;
  topZ: number;
  topYaw: number;
}

export interface JunctionSiteRef {
  x: number;
  z: number;
  primaryTrail: TrailData;
  joiningTrail: TrailData;
  distOnPrimary: number;
  joinSideOnPrimary: PisteSide;
  isMerge: boolean;
}

export interface NetPlannerInputs {
  edges: PisteEdges;
  trails: TrailData[];
  lifts: LiftData[];
  terrain: PisteEdgeTerrain & { originLat?: number; originLon?: number };
  boxes: readonly Footprint[];
  towers: readonly TowerSiteRef[];
  liftPortals: readonly LiftPortalRef[];
  junctions: readonly JunctionSiteRef[];
  /** Edge obstacles (lamp posts, snow guns, hydrants) that nets must pass in front of or wrap around. */
  edgeObstacles?: readonly EdgeObstacleRef[];
  resortId?: string;
  resortName?: string;
  resortEn?: string;
  resortLocation?: string;
  fencingConfig?: ResortFencingConfig | null;
  legacyNetOverrides?: {
    suppressTrails?: string[];
    forceSegments?: {
      trail: string;
      side: PisteSide;
      startFrac: number;
      endFrac: number;
      reason: NetReason;
      severe?: boolean;
    }[];
  } | null;
  isNearParkFeature?: (x: number, z: number, radius: number) => boolean;
  shortTrailCode: (name: string, en: string) => string;
}

export interface NetPlanResult {
  profile: ResolvedFencingProfile;
  stats: FencingStats;
  nets: NetPlacement[];
  cNets: CNetPlacement[];
  netByReasonM: Record<NetReason, number>;
  netDiscs: NetDiscAttachment[];
  slowBanners: SlowBannerPlan[];
  gateEdgePoles: GateEdgePoleRef[];
  netPoleCells: Map<string, [number, number][]>;
}

const REASON_PRIORITY: Record<NetReason, number> = {
  dropoff: 10,
  tower: 9,
  building: 8,
  queue: 7,
  'outside-bend': 6,
  'steep-side': 5,
  merge: 4,
  carpet: 3,
  closure: 2,
  'run-edge': 1,
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function isGroomedRun(trail: TrailData): boolean {
  if (trail.grooming === 'backcountry') return false;
  if (trail.pisteType === 'halfpipe') return false;
  return (
    !trail.pisteType ||
    trail.pisteType === 'downhill' ||
    trail.pisteType === 'snow_park' ||
    trail.pisteType === 'ski_jump' ||
    trail.pisteType === 'connector'
  );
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

function pointInAnyBox(boxes: readonly Footprint[], x: number, z: number, margin: number): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const effMargin = b.owner === 'jilin-lookout' ? Math.max(margin, 22) : margin;
    if (b.contains(x, z, effMargin)) return true;
  }
  return false;
}

function segmentsCross2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): boolean {
  const abx = bx - ax;
  const abz = bz - az;
  const cdx = dx - cx;
  const cdz = dz - cz;
  const denom = abx * cdz - abz * cdx;
  if (Math.abs(denom) < 1e-8) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t >= 0.0 && t <= 1.0 && u >= 0.0 && u <= 1.0;
}

interface TrailSeg {
  trailId: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

class TrailCrossIndex {
  private readonly cellSize = 48;
  private readonly cells = new Map<number, TrailSeg[]>();

  constructor(trails: readonly TrailData[]) {
    for (const tr of trails) {
      const pts = tr.points;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0];
        const az = pts[i - 1][2];
        const bx = pts[i][0];
        const bz = pts[i][2];
        if (Math.hypot(bx - ax, bz - az) < 0.05) continue;
        const seg: TrailSeg = { trailId: tr.id, ax, az, bx, bz };
        const minX = Math.floor(Math.min(ax, bx) / this.cellSize);
        const maxX = Math.floor(Math.max(ax, bx) / this.cellSize);
        const minZ = Math.floor(Math.min(az, bz) / this.cellSize);
        const maxZ = Math.floor(Math.max(az, bz) / this.cellSize);
        for (let cx = minX; cx <= maxX; cx++) {
          for (let cz = minZ; cz <= maxZ; cz++) {
            const k = cx * 65536 + cz;
            const list = this.cells.get(k);
            if (list) list.push(seg);
            else this.cells.set(k, [seg]);
          }
        }
      }
    }
  }

  crossesAnyTrail(ax: number, az: number, bx: number, bz: number): boolean {
    const minX = Math.floor(Math.min(ax, bx) / this.cellSize);
    const maxX = Math.floor(Math.max(ax, bx) / this.cellSize);
    const minZ = Math.floor(Math.min(az, bz) / this.cellSize);
    const maxZ = Math.floor(Math.max(az, bz) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const list = this.cells.get(cx * 65536 + cz);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (segmentsCross2D(ax, az, bx, bz, s.ax, s.az, s.bx, s.bz)) return true;
        }
      }
    }
    return false;
  }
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

/**
 * Resolves the active regional fencing profile strictly from `fencing_profiles.json` data
 * plus any per-resort overrides in `facilities.json`. Never hardcodes regional shares in code.
 */
export function resolveFencingProfile(args: {
  resortId?: string;
  resortName?: string;
  resortEn?: string;
  resortLocation?: string;
  originLat?: number;
  originLon?: number;
  fencingConfig?: ResortFencingConfig | null;
}): ResolvedFencingProfile {
  const profiles = fencingProfilesRaw.profiles as Record<string, any>;
  const hwRaw = fencingProfilesRaw.hardware;
  const cfg = args.fencingConfig ?? null;

  let chosenId: FencingProfileId | null = null;
  if (cfg?.profile && profiles[cfg.profile]) {
    chosenId = cfg.profile;
  }

  const idLower = (args.resortId ?? '').trim().toLowerCase();
  const nameBlob = `${args.resortName ?? ''} ${args.resortEn ?? ''}`.toLowerCase();
  const locLower = (args.resortLocation ?? '').toLowerCase();
  const lon = args.originLon;
  const lat = args.originLat;

  const order: FencingProfileId[] = ['songhuahu', 'japan', 'xinjiang', 'mainland_other'];

  if (!chosenId && idLower) {
    for (const pid of order) {
      const m = profiles[pid]?.match;
      if (!m) continue;
      if (Array.isArray(m.resortIds) && m.resortIds.some((r: string) => r.toLowerCase() === idLower)) {
        chosenId = pid;
        break;
      }
      if (Array.isArray(m.resortIdPrefixes) && m.resortIdPrefixes.some((p: string) => idLower.startsWith(p.toLowerCase()))) {
        chosenId = pid;
        break;
      }
    }
  }

  if (!chosenId && (nameBlob.trim() || locLower.trim())) {
    for (const pid of order) {
      const m = profiles[pid]?.match;
      if (!m) continue;
      if (
        Array.isArray(m.nameKeywords) &&
        m.nameKeywords.some((kw: string) => nameBlob.includes(kw.toLowerCase()))
      ) {
        chosenId = pid;
        break;
      }
      if (
        Array.isArray(m.locationKeywords) &&
        m.locationKeywords.some((kw: string) => locLower.includes(kw.toLowerCase()))
      ) {
        chosenId = pid;
        break;
      }
    }
  }

  if (!chosenId && typeof lon === 'number' && Number.isFinite(lon)) {
    for (const pid of order) {
      const m = profiles[pid]?.match;
      if (!m) continue;
      if (typeof m.minLon === 'number' && lon >= m.minLon) {
        chosenId = pid;
        break;
      }
      if (typeof m.maxLon === 'number' && lon <= m.maxLon && (typeof m.minLat !== 'number' || (lat ?? 40) >= m.minLat)) {
        chosenId = pid;
        break;
      }
    }
  }

  if (!chosenId) {
    chosenId =
      (order.find((pid) => profiles[pid]?.match?.default) as FencingProfileId | undefined) ?? 'mainland_other';
  }

  const base = profiles[chosenId];
  const minPct = cfg?.targetRangePct ? cfg.targetRangePct[0] : Number(base.targetMinPct);
  const maxPct = cfg?.targetRangePct ? cfg.targetRangePct[1] : Number(base.targetMaxPct);
  const idealPct = cfg?.targetRangePct
    ? clamp((minPct + maxPct) * 0.5, minPct, maxPct)
    : Number(base.targetIdealPct);

  const provenance: FencingProvenance =
    cfg?.provenance === 'rider-reported' || cfg?.provenance === 'inferred'
      ? cfg.provenance
      : base.provenance === 'rider-reported'
        ? 'rider-reported'
        : 'inferred';

  const specs = cfg?.specs;
  const hardware: FencingHardwareConfig = {
    bNetSectionM: clamp(specs?.bNetSectionM ?? hwRaw.bNet.sectionLengthM, 15, 22),
    bNetMinSectionM: hwRaw.bNet.minSectionLengthM,
    bNetPoleSpacingM: clamp(
      specs?.bNetPoleSpacingM ?? hwRaw.bNet.poleSpacingM,
      hwRaw.bNet.poleSpacingMinM,
      hwRaw.bNet.poleSpacingMaxM
    ),
    bNetPoleHeightM: hwRaw.bNet.poleHeightAboveSnowM,
    bNetPoleDiameterM: specs?.bNetPoleDiameterMm ? specs.bNetPoleDiameterMm / 1000 : hwRaw.bNet.poleDiameterM,
    bNetHeightM: Math.max(2.0, specs?.bNetHeightM ?? hwRaw.bNet.netHeightAboveSnowM),
    bNetBottomGapM: clamp(specs?.bNetBottomGapM ?? hwRaw.bNet.bottomGapM, 0.02, 0.05),
    bNetOverlapM: Math.max(1.5, specs?.bNetOverlapM ?? hwRaw.bNet.overlapM),
    bNetOverlapHazardShiftM: hwRaw.bNet.overlapHazardShiftM,
    bNetMeshPitchM: specs?.bNetMeshCm ? specs.bNetMeshCm / 100 : hwRaw.bNet.meshPitchM,
    bNetOffsetMinM: hwRaw.bNet.offsetMinM,
    bNetOffsetMaxM: hwRaw.bNet.offsetMaxM,
    bNetLeanRad: hwRaw.bNet.outwardLeanRad,
    aNetHeightM: Math.max(2.5, specs?.aNetHeightM ?? hwRaw.aNet.heightAboveSnowM),
    aNetPostSpacingM: clamp(
      specs?.aNetPostSpacingM ?? hwRaw.aNet.postSpacingM,
      hwRaw.aNet.postSpacingMinM,
      hwRaw.aNet.postSpacingMaxM
    ),
    aNetPostDiameterM: hwRaw.aNet.postDiameterM,
    aNetBehindBNetM: specs?.aNetBehindBNetM ?? hwRaw.aNet.behindBNetM,
    aNetBottomGapM: hwRaw.aNet.bottomGapM,
    aNetMeshPitchM: hwRaw.aNet.meshPitchM,
    aNetLeanRad: hwRaw.aNet.outwardLeanRad,
    cNetHeightM: hwRaw.cNet.heightAboveSnowM,
    cNetPoleSpacingM: hwRaw.cNet.poleSpacingM,
    cNetPoleDiameterM: hwRaw.cNet.poleDiameterM,
    cNetBottomGapM: hwRaw.cNet.bottomGapM,
    cNetMeshPitchM: hwRaw.cNet.meshPitchM,
    cNetLeanRad: hwRaw.cNet.outwardLeanRad,
  };

  return {
    id: chosenId,
    label: String(base.label),
    provenance,
    targetMinPct: minPct,
    targetMaxPct: maxPct,
    targetIdealPct: idealPct,
    fenceBothSidesDefault: Boolean(base.fenceBothSidesDefault),
    fenceDifficulties: new Set<Difficulty>((base.fenceDifficulties ?? []) as Difficulty[]),
    openForestGlades: Boolean(base.openForestGlades),
    forestOpenMinSplat: Number(base.forestOpenMinSplat ?? 0.3),
    hazardOnly: Boolean(base.hazardOnly),
    offPisteGateIntervalM: Number(base.offPisteGateIntervalM ?? 0),
    offPisteGateWidthM: Number(base.offPisteGateWidthM ?? 14),
    colorPalette: {
      primary: (cfg?.colorPalette?.primary ?? base.colorPalette.primary) as NetColor,
      secondary: (cfg?.colorPalette?.secondary ?? base.colorPalette.secondary) as NetColor,
      pattern: (cfg?.colorPalette?.pattern ?? base.colorPalette.pattern) as FencingColorPalette['pattern'],
      blockSections: cfg?.colorPalette?.blockSections ?? base.colorPalette.blockSections ?? 4,
    },
    aNetOnDropoffs: Boolean(base.aNetOnDropoffs),
    cNetQueuesAndCarpets: Boolean(base.cNetQueuesAndCarpets),
    pads: {
      lamp: cfg?.pads?.lamp ?? base.pads?.lamp ?? true,
      hydrant: cfg?.pads?.hydrant ?? base.pads?.hydrant ?? true,
      pylon: cfg?.pads?.pylon ?? base.pads?.pylon ?? true,
      gun: cfg?.pads?.gun ?? base.pads?.gun ?? true,
    },
    hardware,
  };
}

interface EdgeStation {
  dist: number;
  x: number;
  y: number;
  z: number;
  hx: number;
  hz: number;
  tx: number;
  tz: number;
  offset: number;
  /** True when this side faces non-run exterior terrain rather than an adjacent overlapping run */
  isExterior: boolean;
  /** True when a valid fence station can stand here outside runs, buildings, lift portals, and park */
  fenceable: boolean;
  /** Hazard / operational classification */
  reason: NetReason;
  tier1Hazard: boolean;
  needsANet: boolean;
  priority: number;
  forestSplat: number;
  forced: boolean;
  suppressed: boolean;
}

interface CandidateBlock {
  trail: TrailData;
  side: PisteSide;
  stations: EdgeStation[];
  startIdx: number;
  endIdx: number;
  lengthM: number;
  priority: number;
  reason: NetReason;
  hasTier1: boolean;
  hasANet: boolean;
  forced: boolean;
  suppressed: boolean;
  colorOverride?: NetColor;
  selected: boolean;
}

function chooseSectionColor(
  palette: FencingColorPalette,
  difficulty: Difficulty,
  side: PisteSide,
  reason: NetReason,
  hasANet: boolean,
  sectionIndex: number,
  trailSeed: number,
  override?: NetColor
): NetColor {
  if (override) return override;
  if (hasANet || reason === 'dropoff' || reason === 'tower') return palette.primary;
  if (reason === 'queue' || reason === 'carpet') return palette.secondary;

  if (palette.pattern === 'red-blue-blocks') {
    const block = Math.max(2, palette.blockSections);
    const phase = (trailSeed + (side > 0 ? 1 : 0)) % 2;
    const isSecondary = (Math.floor(sectionIndex / block) + phase) % 2 === 1;
    // Keep steep/expert & outside-bends predominantly primary red while showing authentic red/blue rhythm
    if (reason === 'outside-bend' && (difficulty === 'advanced' || difficulty === 'expert')) {
      return palette.primary;
    }
    return isSecondary ? palette.secondary : palette.primary;
  }

  if (palette.pattern === 'red-blue-by-difficulty') {
    if (difficulty === 'novice' || difficulty === 'easy') return palette.secondary;
    if (difficulty === 'intermediate') {
      const block = Math.max(2, palette.blockSections);
      return (Math.floor(sectionIndex / block) + (side > 0 ? 1 : 0)) % 2 === 0 ? palette.primary : palette.secondary;
    }
    return palette.primary;
  }

  if (palette.pattern === 'primary-with-blue-accents') {
    if (difficulty === 'novice' || difficulty === 'easy') {
      return sectionIndex % 6 >= 4 ? palette.secondary : palette.primary;
    }
    return palette.primary;
  }

  return palette.primary;
}

/**
 * Pure, data-driven alpine safety netting planner.
 * Implements regional fencing profiles (Xinjiang 80–92%, Mainland 60–80%, Songhua Lake 50–65%, Japan 10–20%),
 * wavy PisteEdges-following offsets (0.5–2 m), GB/T 43701-2024 >= 1.5 m uphill-on-run-side section overlaps,
 * A-net on drop-offs with B-net 1.5 m in front, C-net at queues/carpets/closures, and net-mounted trail discs & SLOW banners.
 */
export function planResortNetting(input: NetPlannerInputs): NetPlanResult {
  const { edges, trails, lifts, terrain, boxes, towers, liftPortals, junctions } = input;
  const profile = resolveFencingProfile({
    resortId: input.resortId,
    resortName: input.resortName,
    resortEn: input.resortEn,
    resortLocation: input.resortLocation,
    originLat: terrain.originLat,
    originLon: terrain.originLon,
    fencingConfig: input.fencingConfig,
  });
  const hw = profile.hardware;
  const crossIndex = new TrailCrossIndex(trails);
  const obstacleGrid = new ObstacleGrid(input.edgeObstacles ?? []);
  const crossesAnyTrailFn = (ax: number, az: number, bx: number, bz: number) => crossIndex.crossesAnyTrail(ax, az, bx, bz);

  // Pre-index lift towers in 32 m cells
  const towerCells = new Map<string, TowerSiteRef[]>();
  for (const tw of towers) {
    const k = `${Math.floor(tw.x / 32)},${Math.floor(tw.z / 32)}`;
    const arr = towerCells.get(k);
    if (arr) arr.push(tw);
    else towerCells.set(k, [tw]);
  }

  // Pre-collect magic carpet endpoints for lift-access openings
  const carpetEnds: { x: number; z: number }[] = [];
  for (const lf of lifts) {
    if (lf.type !== 'magic_carpet' || lf.pylons.length < 2) continue;
    const p0 = lf.pylons[0];
    const p1 = lf.pylons[lf.pylons.length - 1];
    carpetEnds.push({ x: p0[0], z: p0[2] }, { x: p1[0], z: p1[2] });
  }

  const nearLiftAccess = (x: number, z: number): boolean => {
    for (let i = 0; i < liftPortals.length; i++) {
      const lp = liftPortals[i];
      const rad = 16.5 * lp.scale;
      // Base loading apron (downhill front of base station) & top unloading apron
      const bx = lp.baseX - Math.sin(lp.baseYaw) * 11.5 * lp.scale;
      const bz = lp.baseZ - Math.cos(lp.baseYaw) * 11.5 * lp.scale;
      if ((x - bx) * (x - bx) + (z - bz) * (z - bz) < rad * rad) return true;
      const tx = lp.topX - Math.sin(lp.topYaw) * 10.5 * lp.scale;
      const tz = lp.topZ - Math.cos(lp.topYaw) * 10.5 * lp.scale;
      if ((x - tx) * (x - tx) + (z - tz) * (z - tz) < rad * rad) return true;
    }
    for (let i = 0; i < carpetEnds.length; i++) {
      const dx = x - carpetEnds[i].x;
      const dz = z - carpetEnds[i].z;
      if (dx * dx + dz * dz < 8.5 * 8.5) return true;
    }
    return false;
  };

  // Resolve per-run overrides
  const legacySuppressed = new Set(
    (input.legacyNetOverrides?.suppressTrails ?? []).flatMap((k) =>
      trails.filter((t) => matchTrailKey(t, k)).map((t) => t.id)
    )
  );
  const runOverrideByTrail = new Map<string, RunFencingOverride>();
  for (const ov of input.fencingConfig?.runOverrides ?? []) {
    for (const tr of trails) {
      if (matchTrailKey(tr, ov.trail)) runOverrideByTrail.set(tr.id, ov);
    }
  }

  let totalGroomedRunLengthM = 0;
  let leftOuterEdgeLengthM = 0;
  let rightOuterEdgeLengthM = 0;

  const STEP = 2.0;
  const sideData: {
    trail: TrailData;
    side: PisteSide;
    stations: EdgeStation[];
    override?: RunFencingOverride;
    trailSeed: number;
  }[] = [];

  for (const trail of trails) {
    if (!isGroomedRun(trail)) continue;
    const samples = edges.samples(trail.id);
    if (samples.length < 3) continue;
    const totalLen = samples[samples.length - 1].dist;
    if (totalLen < 40) continue;

    totalGroomedRunLengthM += totalLen;
    const trailSeed = hashString(trail.id || trail.name);
    const override = runOverrideByTrail.get(trail.id);
    const isSuppressedTrail = legacySuppressed.has(trail.id) || override?.mode === 'none';
    const isBeginner = trail.difficulty === 'novice' || trail.difficulty === 'easy';
    const isExpertOrAdv = trail.difficulty === 'advanced' || trail.difficulty === 'expert';
    const endApron = totalLen >= 160 ? 4.0 : 2.5;

    // Collect marked off-piste gate distances from per-run overrides
    const gateDists: number[] = (override?.offPisteGates ?? []).map((f) => clamp(f, 0.08, 0.92) * totalLen);

    // Precompute legacy forced segment ranges on this trail
    const forcedRanges: { side: PisteSide; d0: number; d1: number; reason: NetReason; severe: boolean }[] = [];
    for (const fs of input.legacyNetOverrides?.forceSegments ?? []) {
      if (matchTrailKey(trail, fs.trail)) {
        forcedRanges.push({
          side: fs.side,
          d0: clamp(fs.startFrac, 0, 1) * totalLen,
          d1: clamp(fs.endFrac, 0, 1) * totalLen,
          reason: fs.reason,
          severe: Boolean(fs.severe),
        });
      }
    }

    for (const side of [-1, 1] as const) {
      const count = Math.floor(totalLen / STEP) + 1;
      const phase1 = ((trailSeed & 0xffff) / 65536) * Math.PI * 2 + (side < 0 ? 0.37 : 2.19);
      const phase2 = (((trailSeed >>> 12) & 0xffff) / 65536) * Math.PI * 2 + (side < 0 ? 1.84 : 0.71);

      const rawMeta: {
        dist: number;
        sp: ReturnType<typeof interpolateSampleAtDist>;
        sx: number;
        sz: number;
        edgeW: number;
        ex: number;
        ez: number;
        isExterior: boolean;
        isOpening: boolean;
      }[] = new Array(count);

      // Pass 1: Detect exterior groomed edge & natural openings
      for (let k = 0; k < count; k++) {
        const d = Math.min(totalLen, k * STEP);
        const sp = interpolateSampleAtDist(samples, d);
        const sx = -sp.tz * side;
        const sz = sp.tx * side;
        const edgeW = side < 0 ? sp.left : sp.right;
        const ex = sp.x + sx * edgeW;
        const ez = sp.z + sz * edgeW;

        // Exterior groomed edge test: true outer boundary must have >= 0.38 m clearance from every other run
        // AND must not lie inside a tight 180-degree self-switchback hairpin of the same trail!
        const otherClr = edges.clearance(ex + sx * 0.55, ez + sz * 0.55, trail.id);
        const selfSwitchback =
          otherClr >= 0.38 && isSelfSwitchbackOverlap(samples, d, ex + sx * 0.55, ez + sz * 0.55, 0.45, sp.tx, sp.tz);
        const isExterior = otherClr >= 0.38 && !selfSwitchback;
        if (k > 0 && isExterior) {
          const segDs = d - rawMeta[k - 1].dist;
          if (side < 0) leftOuterEdgeLengthM += segDs;
          else rightOuterEdgeLengthM += segDs;
        }

        const inEndApron = d < endApron || totalLen - d < endApron;
        const inGate = gateDists.some((gd) => Math.abs(d - gd) <= 7.0);
        const probeX = ex + sx * 0.9;
        const probeZ = ez + sz * 0.9;
        const inLift = nearLiftAccess(probeX, probeZ);
        const inBox = pointInAnyBox(boxes, probeX, probeZ, 0.65);

        // Never open a run edge just because a roller or park feature sits inside the run;
        // projectOutsideRun below nudges the net cleanly outside any skirt instead.
        const isOpening = !isExterior || inEndApron || inGate || inLift || inBox;
        rawMeta[k] = { dist: d, sp, sx, sz, edgeW, ex, ez, isExterior, isOpening };
      }

      // Pass 2: Distance along run to nearest opening (for subtle approach easing before terminal flare)
      const distToOpen = new Float32Array(count);
      distToOpen.fill(999);
      let acc = 999;
      for (let k = 0; k < count; k++) {
        if (rawMeta[k].isOpening) acc = 0;
        else acc += STEP;
        distToOpen[k] = acc;
      }
      acc = 999;
      for (let k = count - 1; k >= 0; k--) {
        if (rawMeta[k].isOpening) acc = 0;
        else acc += STEP;
        if (acc < distToOpen[k]) distToOpen[k] = acc;
      }

      // Pass 3: Wavy organic offset following PisteEdges (0.5–2 m), closing in on narrow traverses,
      // with 2D clearance-gradient rescue around concave inside bends and abrupt width steps
      const stations: EdgeStation[] = new Array(count);
      const sideSuppressed =
        isSuppressedTrail ||
        (override?.mode === 'left' && side === 1) ||
        (override?.mode === 'right' && side === -1);
      const sideForcedBoth =
        override?.mode === 'both' ||
        (override?.mode === 'left' && side === -1) ||
        (override?.mode === 'right' && side === 1);
      const sideHazardOnly = override?.mode === 'hazard-only';

      for (let k = 0; k < count; k++) {
        const m = rawMeta[k];
        const runW = m.sp.left + m.sp.right;
        const hIn = terrain.getHeight(m.sp.x - m.sx * 6.0, m.sp.z - m.sz * 6.0);
        const hEdge = terrain.getHeight(m.ex + m.sx * 0.8, m.ez + m.sz * 0.8);
        const hOut7 = terrain.getHeight(m.ex + m.sx * 7.8, m.ez + m.sz * 7.8);
        const hOut11 = terrain.getHeight(m.ex + m.sx * 11.8, m.ez + m.sz * 11.8);
        const crossDeg = (Math.atan2(Math.abs(hIn - hEdge), 6.8) * 180) / Math.PI;
        const dropDeg7 = (Math.atan2(hEdge - hOut7, 7.0) * 180) / Math.PI;
        const dropDeg11 = (Math.atan2(hEdge - hOut11, 11.0) * 180) / Math.PI;
        const dropDeg = Math.max(dropDeg7, dropDeg11);
        const inDownDeg = (Math.atan2(hIn - hEdge, 6.8) * 180) / Math.PI;
        const breakDeg = dropDeg - Math.max(0, inDownDeg);

        // Close in on narrow traverses (< 20 m or steep cross-slope), relax on wider runs, gently wavy
        const narrowT = clamp((21.0 - runW) / 11.0, 0, 1) * 0.72 + clamp((crossDeg - 11.0) / 16.0, 0, 0.45);
        const baseOff = 1.24 - 0.50 * clamp(narrowT, 0, 1);
        const wave = 0.24 * Math.sin(m.dist * 0.145 + phase1) + 0.13 * Math.cos(m.dist * 0.068 + phase2);
        const flareT = distToOpen[k] < 16.0 ? Math.pow(1 - distToOpen[k] / 16.0, 2) : 0;
        const flare = 0.35 * flareT;
        const targetOff = clamp(baseOff + wave + flare, hw.bNetOffsetMinM, hw.bNetOffsetMaxM);

        let px = m.ex + m.sx * targetOff;
        let pz = m.ez + m.sz * targetOff;
        let hxOut = m.sx;
        let hzOut = m.sz;
        let finalOff = targetOff;
        let fenceable = false;

        if (!m.isOpening) {
          const proj = projectOutsideRun(
            edges,
            trail.id,
            m.ex,
            m.ez,
            m.sx,
            m.sz,
            targetOff,
            hw.bNetOffsetMinM,
            hw.bNetOffsetMaxM,
            0.28,
            boxes,
            input.isNearParkFeature
          );
          if (proj.ok) {
            px = proj.x;
            pz = proj.z;
            hxOut = proj.hx;
            hzOut = proj.hz;
            finalOff = proj.offset;
            fenceable = true;
          }
        }

        // Uphill approach slope (~40 m window) & bend curvature (~32 m chord)
        const kUp = Math.max(0, k - 20);
        const dsUp = Math.max(6, m.dist - rawMeta[kUp].dist);
        const dhUp = Math.max(
          0,
          terrain.getHeight(rawMeta[kUp].sp.x, rawMeta[kUp].sp.z) - terrain.getHeight(m.sp.x, m.sp.z)
        );
        const approachSlopeDeg = (Math.atan2(dhUp, dsUp) * 180) / Math.PI;

        const kA = Math.max(0, k - 8);
        const kB = Math.min(count - 1, k + 8);
        const dsChord = Math.max(6, rawMeta[kB].dist - rawMeta[kA].dist);
        const turnRight = rawMeta[kA].sp.tx * rawMeta[kB].sp.tz - rawMeta[kA].sp.tz * rawMeta[kB].sp.tx;
        const outsideSide: PisteSide = turnRight > 0 ? -1 : 1;
        const absCurv = Math.abs(turnRight) / dsChord;

        const splat = terrain.sampleSplat ? terrain.sampleSplat(px + m.sx * 4.5, pz + m.sz * 4.5) : null;
        const rockSplat = splat ? splat[1] : 0;
        const forestSplat = splat ? splat[2] : 0;

        let reason: NetReason = 'run-edge';
        let tier1Hazard = false;
        let needsANet = false;
        let priority = isBeginner ? 48 : 66;

        // 1. Lift tower behind edge
        const tcx = Math.floor(m.ex / 32);
        const tcz = Math.floor(m.ez / 32);
        for (let ox = -1; ox <= 1 && reason === 'run-edge'; ox++) {
          for (let oz = -1; oz <= 1 && reason === 'run-edge'; oz++) {
            const tList = towerCells.get(`${tcx + ox},${tcz + oz}`);
            if (!tList) continue;
            for (let t = 0; t < tList.length; t++) {
              const tw = tList[t];
              const dx = tw.x - m.sp.x;
              const dz = tw.z - m.sp.z;
              if (Math.abs(dx * m.sp.tx + dz * m.sp.tz) > 9.0) continue;
              const latOut = dx * m.sx + dz * m.sz - m.edgeW;
              if (latOut >= 3.5 && latOut <= 13.5) {
                reason = 'tower';
                tier1Hazard = true;
                priority = 96;
                break;
              }
            }
          }
        }

        // 2. Building / lift terminal behind edge
        if (reason === 'run-edge' && m.dist > 16) {
          for (const probeD of [5.5, 8.5, 12.0]) {
            if (pointInAnyBox(boxes, m.ex + m.sx * probeD, m.ez + m.sz * probeD, 0.45)) {
              reason = 'building';
              tier1Hazard = true;
              priority = 94;
              break;
            }
          }
        }

        // 3. Drop-off / gully embankment / steep rocks & trees -> ALWAYS fenced (never open side!),
        //    with A-net 1.5 m behind B-net on steep drop-offs!
        if (reason === 'run-edge') {
          const steepDrop =
            dropDeg >= (isBeginner ? 19.5 : 18.0) ||
            (dropDeg >= (isBeginner ? 16.5 : 15.0) && breakDeg >= 7.5);
          const rockyOrTreedSteep =
            !isBeginner && dropDeg >= 16.5 && (rockSplat > 0.25 || (isExpertOrAdv && forestSplat > 0.35));
          if (steepDrop || rockyOrTreedSteep) {
            reason = 'dropoff';
            tier1Hazard = true;
            needsANet = profile.aNetOnDropoffs && (dropDeg >= 19.5 || (dropDeg >= 16.5 && breakDeg >= 9.0) || rockyOrTreedSteep);
            priority = 99 + Math.min(8, (dropDeg - 15) * 0.5);
          }
        }

        // 4. Outside of fast bend
        if (reason === 'run-edge' && side === outsideSide) {
          const fastTurn =
            (absCurv >= 0.010 && approachSlopeDeg >= 11.0) ||
            (absCurv >= 0.015 && approachSlopeDeg >= 7.5) ||
            (isExpertOrAdv && absCurv >= 0.008 && approachSlopeDeg >= 15.0);
          if (fastTurn) {
            reason = 'outside-bend';
            tier1Hazard = absCurv >= 0.0145 || approachSlopeDeg >= 13.5;
            priority = 84 + Math.min(12, absCurv * 420 + approachSlopeDeg * 0.35);
          } else if (absCurv >= 0.0075) {
            priority = Math.max(priority, 73 + Math.min(10, absCurv * 380));
          }
        }

        // 5. Merge containment / stop zone
        if (reason === 'run-edge') {
          for (let j = 0; j < junctions.length; j++) {
            const jc = junctions[j];
            if (jc.primaryTrail.id !== trail.id) continue;
            if (side === jc.joinSideOnPrimary) continue;
            if (m.dist >= jc.distOnPrimary - 14 && m.dist <= jc.distOnPrimary + 24) {
              reason = 'merge';
              tier1Hazard = !isBeginner && approachSlopeDeg >= 10.0;
              priority = Math.max(priority, 82);
              break;
            }
          }
        }

        // 6. Base stop-zone approach (bottom 70 m of run) & steep pitches (GB/T 43701-2024)
        if (reason === 'run-edge') {
          if (totalLen - m.dist <= 65) {
            priority = Math.max(priority, 78);
          } else if (!isBeginner && approachSlopeDeg >= 16.0) {
            reason = 'steep-side';
            priority = Math.max(priority, 76 + Math.min(8, (approachSlopeDeg - 15) * 0.6));
          }
        }

        // Forest glade attenuation (e.g. Songhua Lake post-2016 opened forest edges & Mainland wooded glades)
        if (!tier1Hazard && profile.openForestGlades && forestSplat >= profile.forestOpenMinSplat) {
          priority -= profile.id === 'songhuahu' ? (trail.featured ? 8 : 26) : 20;
        }
        // Featured main arteries carry slightly higher priority
        if (trail.featured && !tier1Hazard) priority += 6;
        if (sideForcedBoth) priority = Math.max(priority, 92);

        // Legacy explicit forced segments
        let forced = sideForcedBoth;
        for (const fr of forcedRanges) {
          if (fr.side === side && m.dist >= fr.d0 && m.dist <= fr.d1) {
            forced = true;
            reason = fr.reason;
            tier1Hazard = true;
            if (fr.severe) needsANet = profile.aNetOnDropoffs;
            priority = 98;
          }
        }

        // Hazard-only run override lowers non-hazard stations
        if (sideHazardOnly && !tier1Hazard && !forced) {
          priority = Math.min(priority, 12);
        }

        stations[k] = {
          dist: m.dist,
          x: px,
          y: terrain.getHeight(px, pz),
          z: pz,
          hx: hxOut,
          hz: hzOut,
          tx: m.sp.tx,
          tz: m.sp.tz,
          offset: finalOff,
          isExterior: m.isExterior,
          fenceable,
          reason,
          tier1Hazard,
          needsANet,
          priority,
          forestSplat,
          forced,
          suppressed: sideSuppressed && !forced && reason !== 'dropoff',
        };
      }

      // Smooth outward offset transitions around sharp inside-bend projections before chord checks
      smoothOutwardOffsetSpikes(stations, edges, boxes, input.isNearParkFeature);
      for (let k = 0; k < count; k++) {
        if (stations[k].fenceable) stations[k].y = terrain.getHeight(stations[k].x, stations[k].z);
      }

      // Verify consecutive station chords never cross a trail centerline or dip inside a run.
      // When a tight concave bend or abrupt width step skims a midpoint, push the station cleanly
      // outward along its normal or clearance gradient instead of punching a gap!
      for (let k = 1; k < count; k++) {
        const prev = stations[k - 1];
        const cur = stations[k];
        if (!prev.fenceable || !cur.fenceable) continue;
        const testChord = (ax: number, az: number, bx: number, bz: number): boolean => {
          const ch = Math.hypot(bx - ax, bz - az);
          if (ch > 18.0 || crossIndex.crossesAnyTrail(ax, az, bx, bz)) return false;
          const checks = ch > 4.0 ? [0.2, 0.4, 0.6, 0.8] : [0.25, 0.5, 0.75];
          for (let ci = 0; ci < checks.length; ci++) {
            const f = checks[ci];
            if (edges.clearance(ax + (bx - ax) * f, az + (bz - az) * f) < 0.20) return false;
          }
          return true;
        };
        if (!testChord(prev.x, prev.z, cur.x, cur.z)) {
          let rescued = false;
          for (const extra of [0.30, 0.65, 1.15, 1.75, 2.50, 3.50, 5.00, 7.00]) {
            const nx = cur.x + cur.hx * extra;
            const nz = cur.z + cur.hz * extra;
            if (
              edges.clearance(nx, nz) >= 0.26 &&
              edges.clearance(nx + cur.hx * 0.055, nz + cur.hz * 0.055) >= 0.26 &&
              !pointInAnyBox(boxes, nx, nz, 0.58) &&
              !input.isNearParkFeature?.(nx, nz, 0.0) &&
              testChord(prev.x, prev.z, nx, nz)
            ) {
              cur.x = nx;
              cur.z = nz;
              cur.y = terrain.getHeight(nx, nz);
              cur.offset += extra;
              rescued = true;
              break;
            }
          }
          if (!rescued) {
            // Symmetric rescue: try nudging `prev` outward when `cur` jumped out around a convex corner
            const prev2 = k >= 2 && stations[k - 2].fenceable ? stations[k - 2] : null;
            for (const extra of [0.45, 1.00, 1.80, 2.80, 4.20]) {
              const px = prev.x + prev.hx * extra;
              const pz = prev.z + prev.hz * extra;
              if (
                edges.clearance(px, pz) >= 0.26 &&
                edges.clearance(px + prev.hx * 0.055, pz + prev.hz * 0.055) >= 0.26 &&
                !pointInAnyBox(boxes, px, pz, 0.58) &&
                !input.isNearParkFeature?.(px, pz, 0.0) &&
                testChord(px, pz, cur.x, cur.z) &&
                (!prev2 || testChord(prev2.x, prev2.z, px, pz))
              ) {
                prev.x = px;
                prev.z = pz;
                prev.y = terrain.getHeight(px, pz);
                prev.offset += extra;
                rescued = true;
                break;
              }
            }
          }
          if (!rescued) {
            // Try 2D clearance-gradient rescue from the midpoint
            const mx = (prev.x + cur.x) * 0.5;
            const mz = (prev.z + cur.z) * 0.5;
            const proj = projectOutsideRun(
              edges,
              trail.id,
              mx,
              mz,
              cur.hx,
              cur.hz,
              0.9,
              0.4,
              4.0,
              0.28,
              boxes,
              input.isNearParkFeature
            );
            if (proj.ok && testChord(prev.x, prev.z, proj.x, proj.z)) {
              cur.x = proj.x;
              cur.z = proj.z;
              cur.y = terrain.getHeight(proj.x, proj.z);
              cur.hx = proj.hx;
              cur.hz = proj.hz;
              cur.offset += Math.hypot(proj.x - mx, proj.z - mz);
              rescued = true;
            }
          }
          if (!rescued) {
            // Try nudging `cur` along `prev`'s outward normal when `cur`'s local normal rotated into a pocket
            for (const extra of [0.65, 1.40, 2.40, 3.60, 5.20]) {
              const nx = cur.x + prev.hx * extra;
              const nz = cur.z + prev.hz * extra;
              if (
                edges.clearance(nx, nz) >= 0.26 &&
                edges.clearance(nx + prev.hx * 0.055, nz + prev.hz * 0.055) >= 0.26 &&
                !pointInAnyBox(boxes, nx, nz, 0.58) &&
                !input.isNearParkFeature?.(nx, nz, 0.0) &&
                testChord(prev.x, prev.z, nx, nz)
              ) {
                cur.x = nx;
                cur.z = nz;
                cur.y = terrain.getHeight(nx, nz);
                cur.hx = prev.hx;
                cur.hz = prev.hz;
                cur.offset += extra;
                rescued = true;
                break;
              }
            }
          }
          if (!rescued && k + 1 < count && stations[k + 1].fenceable) {
            // If `cur` is a single kinked corner station whose neighbors connect cleanly,
            // slide `cur` onto the clean chord prev -> next instead of severing the fence!
            const nxt = stations[k + 1];
            if (testChord(prev.x, prev.z, nxt.x, nxt.z)) {
              const mx = (prev.x + nxt.x) * 0.5;
              const mz = (prev.z + nxt.z) * 0.5;
              if (
                edges.clearance(mx, mz) >= 0.24 &&
                edges.clearance(mx + cur.hx * 0.055, mz + cur.hz * 0.055) >= 0.24 &&
                !pointInAnyBox(boxes, mx, mz, 0.58) &&
                !input.isNearParkFeature?.(mx, mz, 0.0)
              ) {
                cur.x = mx;
                cur.z = mz;
                cur.y = terrain.getHeight(mx, mz);
                cur.offset = Math.max(cur.offset, (prev.offset + nxt.offset) * 0.5);
                rescued = true;
              }
            }
          }
          if (!rescued) {
            cur.fenceable = false;
          }
        }
      }

      sideData.push({ trail, side, stations, override, trailSeed });
    }
  }

  const totalOuterEdgeLengthM = leftOuterEdgeLengthM + rightOuterEdgeLengthM;

  // Step 4: Partition contiguous fenceable runs into candidate blocks & select strictly by terrain/profile rules.
  // The regional share is a result of real terrain, run difficulty, and real openings — never a quota!
  // We NEVER remove net from an edge or carve fake gates just to hit a percentage.
  const allBlocks: CandidateBlock[] = [];
  const blockChunkLenM = profile.fenceBothSidesDefault ? 60.0 : profile.hazardOnly ? 26.0 : 44.0;
  const minBlockLenM = 6.0;

  for (const sd of sideData) {
    const sts = sd.stations;
    let i = 0;
    while (i < sts.length) {
      while (i < sts.length && !sts[i].fenceable) i++;
      if (i >= sts.length) break;
      let j = i;
      while (j + 1 < sts.length && sts[j + 1].fenceable) j++;
      const runLen = sts[j].dist - sts[i].dist;
      if (runLen >= minBlockLenM) {
        const numChunks = profile.fenceBothSidesDefault
          ? 1
          : Math.max(1, Math.round(runLen / blockChunkLenM));
        const chunkSts = (j - i) / numChunks;
        for (let c = 0; c < numChunks; c++) {
          const c0 = i + Math.round(c * chunkSts);
          const c1 = c === numChunks - 1 ? j : i + Math.round((c + 1) * chunkSts);
          if (c1 - c0 < 3) continue;
          const bLen = sts[c1].dist - sts[c0].dist;
          if (bLen < 5.5) continue;

          let sumPrio = 0;
          let maxPrio = 0;
          let hasTier1 = false;
          let hasANet = false;
          let forced = false;
          let suppressed = true;
          const counts: Partial<Record<NetReason, number>> = {};

          for (let k = c0; k <= c1; k++) {
            const st = sts[k];
            sumPrio += st.priority;
            if (st.priority > maxPrio) maxPrio = st.priority;
            if (st.tier1Hazard) hasTier1 = true;
            if (st.needsANet) hasANet = true;
            if (st.forced) forced = true;
            if (!st.suppressed) suppressed = false;
            counts[st.reason] = (counts[st.reason] ?? 0) + 1;
          }
          const avgPrio = sumPrio / (c1 - c0 + 1);
          let bestReason: NetReason = 'run-edge';
          let bestScore = -1;
          for (const [r, cnt] of Object.entries(counts) as [NetReason, number][]) {
            const sc = (r === 'run-edge' ? cnt * 0.4 : cnt * 4.0) + REASON_PRIORITY[r] * 3.0;
            if (sc > bestScore) {
              bestScore = sc;
              bestReason = r;
            }
          }

          // Pure rule-based selection: drop-offs and tier-1 hazards are ALWAYS fenced (never open side!).
          let selected = false;
          if (!suppressed) {
            if (forced || hasTier1) {
              selected = true;
            } else if (profile.fenceBothSidesDefault) {
              selected = true;
            } else if (!profile.hazardOnly) {
              if (sd.override?.mode === 'hazard-only') {
                selected = false;
              } else if (profile.id === 'songhuahu') {
                selected = avgPrio >= 56;
              } else {
                selected = profile.fenceDifficulties.has(sd.trail.difficulty) ? avgPrio >= 46 : avgPrio >= 70;
              }
            }
          }

          allBlocks.push({
            trail: sd.trail,
            side: sd.side,
            stations: sts,
            startIdx: c0,
            endIdx: c1,
            lengthM: bLen,
            priority: hasTier1 ? maxPrio + 25 : avgPrio * 0.72 + maxPrio * 0.28,
            reason: bestReason,
            hasTier1,
            hasANet,
            forced,
            suppressed,
            colorOverride: sd.override?.color,
            selected,
          });
        }
      }
      i = j + 1;
    }
  }

  // Merge adjacent selected blocks back into continuous physical spans per (trail, side).
  const selectedMaskBySide = new Map<string, Uint8Array>();
  for (const sd of sideData) {
    selectedMaskBySide.set(`${sd.trail.id}:${sd.side}`, new Uint8Array(sd.stations.length));
  }
  for (const b of allBlocks) {
    if (!b.selected) continue;
    const mask = selectedMaskBySide.get(`${b.trail.id}:${b.side}`)!;
    for (let k = b.startIdx; k <= b.endIdx; k++) {
      if (b.stations[k].fenceable) mask[k] = 1;
    }
  }
  // Ensure any isolated drop-off / tier1Hazard station within a short span is never dropped
  for (const sd of sideData) {
    const mask = selectedMaskBySide.get(`${sd.trail.id}:${sd.side}`)!;
    for (let k = 0; k < sd.stations.length; k++) {
      const st = sd.stations[k];
      if (st.fenceable && !st.suppressed && (st.reason === 'dropoff' || st.forced)) {
        mask[k] = 1;
      }
    }
  }

  // Step 5 & 6: Build physical B-net sections (20 m, >= 1.5 m uphill-on-run-side overlap, 1.5–2.2 m pole spacing)
  //             and A-net sections (1.5 m behind B-net on drop-offs, >= 2.5 m high, 2–3 m post spacing)
  const nets: NetPlacement[] = [];
  const netByReasonM: Record<NetReason, number> = {
    'run-edge': 0,
    dropoff: 0,
    'steep-side': 0,
    'outside-bend': 0,
    tower: 0,
    building: 0,
    merge: 0,
    queue: 0,
    carpet: 0,
    closure: 0,
  };
  let leftFencedLengthM = 0;
  let rightFencedLengthM = 0;
  let bNetLengthM = 0;
  let aNetLengthM = 0;
  let cNetLengthM = 0;

  const netPoleCells = new Map<string, [number, number][]>();
  const addNetPolePos = (x: number, z: number) => {
    const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    const arr = netPoleCells.get(k);
    if (arr) arr.push([x, z]);
    else netPoleCells.set(k, [[x, z]]);
  };

  // Track net vertices per trail so trail discs & SLOW banners can mount directly to nets!
  const netAnchorsByTrail = new Map<
    string,
    { side: PisteSide; dist: number; vertex: NetVertex; tx: number; tz: number; nextVertex?: NetVertex }[]
  >();
  const gateEdgePoles: GateEdgePoleRef[] = [];

  for (const sd of sideData) {
    const sts = sd.stations;
    const mask = selectedMaskBySide.get(`${sd.trail.id}:${sd.side}`)!;
    const trailAnchors = netAnchorsByTrail.get(sd.trail.id) ?? [];
    if (!netAnchorsByTrail.has(sd.trail.id)) netAnchorsByTrail.set(sd.trail.id, trailAnchors);

    let sectionCounter = 0;
    let i = 0;
    while (i < sts.length) {
      while (i < sts.length && !mask[i]) i++;
      if (i >= sts.length) break;
      let j = i;
      while (j + 1 < sts.length && mask[j + 1]) j++;

      const spanStations = sts.slice(i, j + 1);
      if (spanStations.length >= 3) {
        const spanStartD = spanStations[0].dist;
        const spanEndD = spanStations[spanStations.length - 1].dist;
        const spanLen = spanEndD - spanStartD;

        if (spanLen >= 5.5) {
          // Determine dominant reason & whether drop-offs need A-net behind this B-net
          const rCounts: Partial<Record<NetReason, number>> = {};
          let hasANetTrigger = false;
          for (const st of spanStations) {
            rCounts[st.reason] = (rCounts[st.reason] ?? 0) + 1;
            if (st.needsANet) hasANetTrigger = true;
          }
          let domReason: NetReason = 'run-edge';
          let bestSc = -1;
          for (const [r, cnt] of Object.entries(rCounts) as [NetReason, number][]) {
            const sc = (r === 'run-edge' ? cnt * 0.5 : cnt * 3.5) + REASON_PRIORITY[r] * 4;
            if (sc > bestSc) {
              bestSc = sc;
              domReason = r;
            }
          }

          const sectionGroups = buildBNetOverlappingSections(
            spanStations,
            hw,
            profile.colorPalette,
            sd.trail.difficulty,
            sd.side,
            domReason,
            hasANetTrigger,
            sectionCounter,
            sd.trailSeed,
            sd.override?.color,
            edges,
            terrain,
            boxes,
            crossIndex,
            obstacleGrid
          );

          // Build A-net 1.5 m behind B-net on drop-offs / steep rock/tree flanks (near-vertical, no pads behind B-net)
          const allANets = profile.aNetOnDropoffs
            ? buildANetBehindDropoffs(spanStations, hw, edges, terrain, boxes, crossIndex, obstacleGrid)
            : [];

          for (let gIdx = 0; gIdx < sectionGroups.length; gIdx++) {
            const grp = sectionGroups[gIdx];
            const sections = grp.sections;
            sectionCounter += sections.length;
            const coveredLen = grp.coveredTrailDist;
            if (sd.side < 0) leftFencedLengthM += coveredLen;
            else rightFencedLengthM += coveredLen;
            bNetLengthM += coveredLen;
            netByReasonM[domReason] += coveredLen;

            // Emit visible gate edge poles flanking open-slope terminal wings so every opening reads intentionally
            const firstSec = sections[0];
            const lastSec = sections[sections.length - 1];
            const firstPt = firstSec.points[0];
            const lastPt = lastSec.points[lastSec.points.length - 1];
            const emitTerminalPole = (pt: NetVertex, distAlong: number, stIdx: number, kind: 'opening-mouth' | 'marked-gate') => {
              // Place gate edge pole right at the opening mouth (on the run-side edge of the net tip,
              // or directly beside the tip if run clearance is tight)
              for (const inShift of [0.36, 0.14, 0.0]) {
                const gpx = pt.x - pt.hx * inShift;
                const gpz = pt.z - pt.hz * inShift;
                if (
                  edges.clearance(gpx, gpz) >= 0.16 &&
                  !pointInAnyBox(boxes, gpx, gpz, 0.45) &&
                  obstacleGrid.pointHitsObstacle(gpx, gpz, 0.26) === null
                ) {
                  const st = spanStations[clamp(stIdx, 0, spanStations.length - 1)];
                  gateEdgePoles.push({
                    trailId: sd.trail.id,
                    trailName: sd.trail.name,
                    difficulty: sd.trail.difficulty,
                    side: sd.side,
                    dist: distAlong,
                    x: gpx,
                    y: terrain.getHeight(gpx, gpz),
                    z: gpz,
                    yaw: Math.atan2(-st.tx, -st.tz),
                    kind,
                  });
                  return;
                }
              }
            };
            if (!pointInAnyBox(boxes, firstPt.x, firstPt.z, 2.0)) {
              emitTerminalPole(firstPt, grp.startTrailDist, 0, grp.startFlared ? 'opening-mouth' : 'marked-gate');
            }
            if (!pointInAnyBox(boxes, lastPt.x, lastPt.z, 2.0)) {
              emitTerminalPole(lastPt, grp.endTrailDist, spanStations.length - 1, grp.endFlared ? 'opening-mouth' : 'marked-gate');
            }

            for (const sec of sections) {
              for (let pi = 0; pi < sec.points.length; pi++) {
                const pt = sec.points[pi];
                addNetPolePos(pt.poleX, pt.poleZ);
                const frac = sec.points.length > 1 ? pi / (sec.points.length - 1) : 0;
                const estTrailD = grp.startTrailDist + frac * coveredLen;
                const stIdx = clamp(Math.round((estTrailD - spanStartD) / STEP), 0, spanStations.length - 1);
                trailAnchors.push({
                  side: sd.side,
                  dist: estTrailD,
                  vertex: pt,
                  tx: spanStations[stIdx].tx,
                  tz: spanStations[stIdx].tz,
                  nextVertex: pi + 1 < sec.points.length ? sec.points[pi + 1] : undefined,
                });
              }
            }

            const groupANets =
              gIdx === 0
                ? allANets
                : [];
            for (const aSec of groupANets) {
              aNetLengthM += aSec.length;
              for (const pt of aSec.points) addNetPolePos(pt.poleX, pt.poleZ);
            }

            nets.push({
              trailId: sd.trail.id,
              trailName: sd.trail.name,
              side: sd.side,
              reason: domReason,
              severe: groupANets.length > 0 || domReason === 'dropoff',
              color: sections[0].color,
              startDist: grp.startTrailDist,
              endDist: grp.endTrailDist,
              length: coveredLen,
              sections,
              secondRow: groupANets,
            });
          }
        }
      }
      i = j + 1;
    }
  }

  // Step 7: Build C-net at lift queues, magic carpets, and closures/beginner merges!
  const cNets: CNetPlacement[] = [];
  if (profile.cNetQueuesAndCarpets) {
    // 7A. Lift boarding queue corrals outside base terminals
    for (const lp of liftPortals) {
      const sinY = Math.sin(lp.baseYaw);
      const cosY = Math.cos(lp.baseYaw);
      const startBack = 10.4 * lp.scale + 1.8;
      const laneLen = 8.0;
      const laneSections: NetSection[] = [];
      const qColor: NetColor = lp.lift.type === 'gondola' ? profile.colorPalette.primary : profile.colorPalette.secondary;

      for (const laneLat of [-2.4, -0.8, 0.8, 2.4]) {
        const rawPts: { x: number; z: number; hx: number; hz: number }[] = [];
        let valid = true;
        const steps = 4; // 2.0 m pole spacing
        for (let s = 0; s <= steps; s++) {
          const back = startBack + (s / steps) * laneLen;
          const wx = lp.baseX - sinY * back + cosY * laneLat * lp.scale;
          const wz = lp.baseZ - cosY * back - sinY * laneLat * lp.scale;
          if (
            edges.clearance(wx, wz) < 0.45 ||
            pointInAnyBox(boxes, wx, wz, 0.45) ||
            obstacleGrid.pointHitsObstacle(wx, wz, 0.38) !== null
          ) {
            valid = false;
            break;
          }
          if (rawPts.length > 0) {
            const prev = rawPts[rawPts.length - 1];
            if (
              edges.clearance((wx + prev.x) * 0.5, (wz + prev.z) * 0.5) < 0.35 ||
              crossIndex.crossesAnyTrail(prev.x, prev.z, wx, wz) ||
              obstacleGrid.segmentHitsObstacle(prev.x, prev.z, wx, wz, 0.34) !== null
            ) {
              valid = false;
              break;
            }
          }
          const sideSign = laneLat >= 0 ? 1 : -1;
          rawPts.push({ x: wx, z: wz, hx: cosY * sideSign, hz: -sinY * sideSign });
        }
        if (valid && rawPts.length >= 2) {
          const sec = buildCNetSection(rawPts, qColor, hw, terrain);
          laneSections.push(sec);
          cNetLengthM += sec.length;
          netByReasonM.queue += sec.length;
          for (const p of sec.points) addNetPolePos(p.poleX, p.poleZ);
        }
      }

      if (laneSections.length >= 2) {
        cNets.push({
          kind: 'queue',
          sourceId: lp.lift.id,
          label: lp.lift.name,
          color: qColor,
          sections: laneSections,
        });
      }
    }

    // 7B. Magic carpet side channeling C-nets (strictly outside all runs and clear of boarding/exit aprons)
    for (const lf of lifts) {
      if (lf.type !== 'magic_carpet' || lf.pylons.length < 2) continue;
      const p0 = lf.pylons[0];
      const p1 = lf.pylons[lf.pylons.length - 1];
      const dx = p1[0] - p0[0];
      const dz = p1[2] - p0[2];
      const totalCarpetLen = Math.hypot(dx, dz);
      if (totalCarpetLen < 16) continue;
      const tx = dx / totalCarpetLen;
      const tz = dz / totalCarpetLen;
      const rx = -tz;
      const rz = tx;
      const carpetSections: NetSection[] = [];
      const cColor: NetColor = profile.colorPalette.secondary;

      for (const side of [-1, 1] as const) {
        let curPts: { x: number; z: number; hx: number; hz: number }[] = [];
        const flushCarpet = () => {
          if (curPts.length >= 3) {
            const sec = buildCNetSection(curPts, cColor, hw, terrain);
            carpetSections.push(sec);
            cNetLengthM += sec.length;
            netByReasonM.carpet += sec.length;
            for (const p of sec.points) addNetPolePos(p.poleX, p.poleZ);
          }
          curPts = [];
        };

        for (let d = 4.0; d <= totalCarpetLen - 4.0; d += hw.cNetPoleSpacingM) {
          const wx = p0[0] + tx * d + rx * side * 3.4;
          const wz = p0[2] + tz * d + rz * side * 3.4;
          const poleX = wx + rx * side * 0.04;
          const poleZ = wz + rz * side * 0.04;
          let ok =
            edges.clearance(wx, wz) >= 0.35 &&
            edges.clearance(poleX, poleZ) >= 0.35 &&
            !pointInAnyBox(boxes, wx, wz, 0.45) &&
            obstacleGrid.pointHitsObstacle(wx, wz, 0.38) === null;
          if (ok && curPts.length > 0) {
            const prev = curPts[curPts.length - 1];
            if (
              edges.clearance((wx + prev.x) * 0.5, (wz + prev.z) * 0.5) < 0.30 ||
              crossIndex.crossesAnyTrail(prev.x, prev.z, wx, wz) ||
              obstacleGrid.segmentHitsObstacle(prev.x, prev.z, wx, wz, 0.34) !== null
            ) {
              ok = false;
            }
          }
          if (ok) curPts.push({ x: wx, z: wz, hx: rx * side, hz: rz * side });
          else flushCarpet();
        }
        flushCarpet();
      }

      if (carpetSections.length > 0) {
        cNets.push({
          kind: 'carpet',
          sourceId: lf.id,
          label: lf.name,
          color: cColor,
          sections: carpetSections,
        });
      }
    }

    // 7C. C-net at beginner merges & off-piste closure tapers (strictly outside all runs!)
    for (const jc of junctions) {
      if (!jc.isMerge) continue;
      const isBeginnerMerge =
        jc.joiningTrail.difficulty === 'novice' ||
        jc.joiningTrail.difficulty === 'easy' ||
        jc.primaryTrail.difficulty === 'novice' ||
        jc.primaryTrail.difficulty === 'easy';
      if (!isBeginnerMerge) continue;
      const samples = edges.samples(jc.primaryTrail.id);
      if (samples.length < 4) continue;
      const outerSide: PisteSide = (jc.joinSideOnPrimary * -1) as PisteSide;
      const rawPts: { x: number; z: number; hx: number; hz: number }[] = [];
      const dStart = Math.max(8, jc.distOnPrimary - 12);
      const dEnd = Math.min(samples[samples.length - 1].dist - 8, jc.distOnPrimary + 8);
      if (dEnd - dStart < 6) continue;
      for (let d = dStart; d <= dEnd; d += hw.cNetPoleSpacingM) {
        const sp = interpolateSampleAtDist(samples, d);
        const sx = -sp.tz * outerSide;
        const sz = sp.tx * outerSide;
        const edgeW = outerSide < 0 ? sp.left : sp.right;
        // Place just inside/along shoulder if not overlapping an existing B-net pole
        const wx = sp.x + sx * (edgeW + 0.72);
        const wz = sp.z + sz * (edgeW + 0.72);
        if (
          edges.clearance(wx, wz) < 0.40 ||
          pointInAnyBox(boxes, wx, wz, 0.6) ||
          obstacleGrid.pointHitsObstacle(wx, wz, 0.38) !== null
        ) break;
        if (rawPts.length > 0) {
          const prev = rawPts[rawPts.length - 1];
          if (
            edges.clearance((wx + prev.x) * 0.5, (wz + prev.z) * 0.5) < 0.35 ||
            crossIndex.crossesAnyTrail(prev.x, prev.z, wx, wz) ||
            obstacleGrid.segmentHitsObstacle(prev.x, prev.z, wx, wz, 0.34) !== null
          ) {
            break;
          }
        }
        // Skip if a B-net already runs within 1.5 m right here
        const cx = Math.floor(wx / 8);
        const cz = Math.floor(wz / 8);
        let hasBNet = false;
        for (let ox = -1; ox <= 1 && !hasBNet; ox++) {
          for (let oz = -1; oz <= 1 && !hasBNet; oz++) {
            const arr = netPoleCells.get(`${cx + ox},${cz + oz}`);
            if (!arr) continue;
            for (const [px, pz] of arr) {
              if ((px - wx) * (px - wx) + (pz - wz) * (pz - wz) < 2.25) {
                hasBNet = true;
                break;
              }
            }
          }
        }
        if (hasBNet) break;
        rawPts.push({ x: wx, z: wz, hx: sx, hz: sz });
      }
      if (rawPts.length >= 4) {
        const sec = buildCNetSection(rawPts, profile.colorPalette.primary, hw, terrain);
        cNets.push({
          kind: 'closure',
          sourceId: `merge-${jc.primaryTrail.id}-${Math.round(jc.distOnPrimary)}`,
          label: `${jc.primaryTrail.name} merge closure`,
          color: profile.colorPalette.primary,
          sections: [sec],
        });
        cNetLengthM += sec.length;
        netByReasonM.closure += sec.length;
        for (const p of sec.points) addNetPolePos(p.poleX, p.poleZ);
      }
    }
  }

  // Step 8: Trail discs & SLOW banners fixed directly to nets (fallback to standalone on unfenced stretches)
  const netDiscs: NetDiscAttachment[] = [];
  for (const trail of trails) {
    if (!isGroomedRun(trail) || trail.pisteType === 'ski_jump') continue;
    const samples = edges.samples(trail.id);
    if (samples.length < 4) continue;
    const totalLen = samples[samples.length - 1].dist;
    if (totalLen < 90) continue;
    const anchors = netAnchorsByTrail.get(trail.id);
    if (!anchors || anchors.length === 0) continue;

    const label = input.shortTrailCode(trail.name, trail.en);
    for (let targetD = 32; targetD <= totalLen - 20; targetD += 190) {
      let best = null as (typeof anchors)[number] | null;
      let bestDiff = 18;
      for (let a = 0; a < anchors.length; a++) {
        const diff = Math.abs(anchors[a].dist - targetD);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = anchors[a];
        }
      }
      if (!best) continue;
      // Mount disc slightly on the run side of the B-net pole so it never clips into mesh
      const dx = best.vertex.x - best.vertex.hx * 0.05;
      const dz = best.vertex.z - best.vertex.hz * 0.05;
      if (edges.clearance(dx, dz) < 0.15) continue;
      netDiscs.push({
        trailId: trail.id,
        trailName: trail.name,
        difficulty: trail.difficulty,
        side: best.side,
        dist: best.dist,
        x: dx,
        y: best.vertex.y,
        z: dz,
        yaw: Math.atan2(-best.tx, -best.tz),
        discLabel: label,
        attachedToNet: true,
      });
    }
  }

  // SLOW banners at trail merges & fast base runouts — fixed directly onto B-net bays where present!
  const slowBanners: SlowBannerPlan[] = [];
  const tryMountSlowOnNet = (trailId: string, targetDist: number): SlowBannerPlan | null => {
    const anchors = netAnchorsByTrail.get(trailId);
    if (!anchors || anchors.length === 0) return null;
    let best: (typeof anchors)[number] | null = null;
    let bestDiff = 26;
    for (let a = 0; a < anchors.length; a++) {
      const anc = anchors[a];
      if (!anc.nextVertex) continue;
      const bayLen = Math.hypot(anc.nextVertex.x - anc.vertex.x, anc.nextVertex.z - anc.vertex.z);
      if (bayLen < 1.35 || bayLen > 2.4) continue;
      const diff = Math.abs(anc.dist - targetDist);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = anc;
      }
    }
    if (!best || !best.nextVertex) return null;
    const p = best.vertex;
    const q = best.nextVertex;
    const mx = (p.x + q.x) * 0.5 - p.hx * 0.055;
    const mz = (p.z + q.z) * 0.5 - p.hz * 0.055;
    if (edges.clearance(mx, mz) < 0.15) return null;
    if (slowBanners.some((sb) => Math.hypot(sb.x - mx, sb.z - mz) < 42.0)) return null;
    const spanW = clamp(Math.hypot(q.x - p.x, q.z - p.z) * 0.86, 1.25, 1.75);
    // Align banner flat against the B-net face facing inward toward the piste (-hx, -hz)!
    const faceYaw = Math.atan2(-p.hx, -p.hz);
    return {
      trailId,
      x: mx,
      y: (p.y + q.y) * 0.5,
      z: mz,
      yaw: faceYaw,
      attachedToNet: true,
      spanWidth: spanW,
      hx: p.hx,
      hz: p.hz,
    };
  };

  for (const jc of junctions) {
    if (!jc.isMerge) continue;
    for (const tr of [jc.primaryTrail, jc.joiningTrail]) {
      const samples = edges.samples(tr.id);
      if (samples.length < 4) continue;
      let bestIdx = -1;
      let bestD = Infinity;
      for (let k = 0; k < samples.length; k++) {
        const d = Math.hypot(samples[k].x - jc.x, samples[k].z - jc.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = k;
        }
      }
      if (bestIdx < 0) continue;
      const targetDist = Math.max(14, samples[bestIdx].dist - 24.0);

      const mounted = tryMountSlowOnNet(tr.id, targetDist);
      if (mounted) {
        slowBanners.push(mounted);
        continue;
      }

      // Fallback freestanding twin-pole SLOW banner when merge shoulder is unfenced
      const sp = interpolateSampleAtDist(samples, targetDist);
      const rx = -sp.tz;
      const rz = sp.tx;
      for (const side of [-1, 1] as const) {
        const edgeW = side < 0 ? sp.left : sp.right;
        const bx = sp.x + rx * side * (edgeW + 1.55);
        const bz = sp.z + rz * side * (edgeW + 1.55);
        if (edges.clearance(bx, bz) < 1.0) continue;
        if (pointInAnyBox(boxes, bx, bz, 1.2)) continue;
        if (slowBanners.some((sb) => Math.hypot(sb.x - bx, sb.z - bz) < 46.0)) continue;
        slowBanners.push({
          trailId: tr.id,
          x: bx,
          y: terrain.getHeight(bx, bz),
          z: bz,
          yaw: Math.atan2(-sp.tx, -sp.tz),
          attachedToNet: false,
        });
        break;
      }
    }
  }

  // Also mount SLOW banners on B-nets approaching base runout / stop zones on long main runs
  for (const trail of trails) {
    if (!isGroomedRun(trail) || trail.length < 450) continue;
    const samples = edges.samples(trail.id);
    if (samples.length < 5) continue;
    const totalLen = samples[samples.length - 1].dist;
    const mounted = tryMountSlowOnNet(trail.id, Math.max(40, totalLen - 55));
    if (mounted) slowBanners.push(mounted);
  }

  const totalRawEdgeLengthM = totalGroomedRunLengthM * 2;
  const totalFencedLengthM = leftFencedLengthM + rightFencedLengthM;
  const fencedSharePct = totalOuterEdgeLengthM > 0 ? (100 * totalFencedLengthM) / totalOuterEdgeLengthM : 0;
  const leftFencedSharePct = leftOuterEdgeLengthM > 0 ? (100 * leftFencedLengthM) / leftOuterEdgeLengthM : 0;
  const rightFencedSharePct = rightOuterEdgeLengthM > 0 ? (100 * rightFencedLengthM) / rightOuterEdgeLengthM : 0;
  const rawEdgeFencedSharePct = totalRawEdgeLengthM > 0 ? (100 * totalFencedLengthM) / totalRawEdgeLengthM : 0;

  return {
    profile,
    stats: {
      profileId: profile.id,
      profileLabel: profile.label,
      provenance: profile.provenance,
      targetMinPct: profile.targetMinPct,
      targetMaxPct: profile.targetMaxPct,
      totalGroomedRunLengthM,
      totalRawEdgeLengthM,
      totalOuterEdgeLengthM,
      leftOuterEdgeLengthM,
      rightOuterEdgeLengthM,
      totalFencedLengthM,
      leftFencedLengthM,
      rightFencedLengthM,
      fencedSharePct,
      leftFencedSharePct,
      rightFencedSharePct,
      rawEdgeFencedSharePct,
      bNetLengthM,
      aNetLengthM,
      cNetLengthM,
      netMountedDiscCount: netDiscs.length,
      netMountedSlowCount: slowBanners.filter((s) => s.attachedToNet).length,
    },
    nets,
    cNets,
    netByReasonM,
    netDiscs,
    slowBanners,
    gateEdgePoles,
    netPoleCells,
  };
}

interface BNetSectionGroup {
  sections: NetSection[];
  startTrailDist: number;
  endTrailDist: number;
  coveredTrailDist: number;
  startFlared: boolean;
  endFlared: boolean;
}

function buildBNetOverlappingSections(
  spanStations: readonly EdgeStation[],
  hw: FencingHardwareConfig,
  palette: FencingColorPalette,
  difficulty: Difficulty,
  side: PisteSide,
  reason: NetReason,
  hasANet: boolean,
  sectionCounterStart: number,
  trailSeed: number,
  colorOverride: NetColor | undefined,
  edges: PisteEdges,
  terrain: PisteEdgeTerrain,
  boxes: readonly Footprint[],
  crossIndex: TrailCrossIndex,
  obstacleGrid: ObstacleGrid
): BNetSectionGroup[] {
  const n = spanStations.length;
  if (n < 3) return [];

  const crossesAnyTrailFn = (ax: number, az: number, bx: number, bz: number) => crossIndex.crossesAnyTrail(ax, az, bx, bz);

  // Build smoothed polyline outside runs/boxes, route cleanly in front of (or around) lamps & snow guns,
  // and flare both open ends outward away from the slope BEFORE slicing into 20 m overlapping sections.
  const basePts: PolyPoint2D[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const st = spanStations[i];
    let bx = st.x;
    let bz = st.z;
    let off = st.offset;
    const clr = edges.clearance(bx, bz);
    if (clr < 0.28) {
      const push = Math.min(0.65, 0.34 - clr);
      bx += st.hx * push;
      bz += st.hz * push;
      off += push;
    }
    basePts[i] = { x: bx, z: bz, hx: st.hx, hz: st.hz, dist: st.dist, offset: off };
  }

  removePolylineBacktracks(basePts, edges, boxes, crossesAnyTrailFn);
  smoothPolylineAndNormals(basePts, 1, 1, 0.28, edges, boxes, true);
  deflectPolylineAroundObstacles(basePts, 'B', obstacleGrid, edges, boxes, crossesAnyTrailFn);
  const flareRes = applyIntentionalEndFlares(basePts, edges, boxes, obstacleGrid, crossesAnyTrailFn);

  const m = basePts.length;
  if (m < 3) return [];
  const arc = new Float64Array(m);
  arc[0] = 0;
  for (let i = 1; i < m; i++) {
    arc[i] = arc[i - 1] + Math.hypot(basePts[i].x - basePts[i - 1].x, basePts[i].z - basePts[i - 1].z);
  }
  const totalArc = arc[m - 1];
  if (totalArc < 5.0) return [];

  const overlap = hw.bNetOverlapM; // >= 1.5 m per GB/T 43701-2024
  const targetSec = hw.bNetSectionM; // ~20 m
  const numSecs =
    totalArc <= targetSec + 1.5 ? 1 : Math.max(2, Math.round((totalArc - overlap) / Math.max(8, targetSec - overlap)));
  const stride = numSecs === 1 ? totalArc : (totalArc - overlap) / numSecs;

  const interpAtArc = (localArc: number) => {
    const targetA = clamp(localArc, 0, totalArc);
    let lo = 0;
    let hi = m - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] <= targetA) lo = mid;
      else hi = mid;
    }
    const a = basePts[lo];
    const b = basePts[hi];
    const f = clamp((targetA - arc[lo]) / Math.max(1e-4, arc[hi] - arc[lo]), 0, 1);
    const hx = a.hx + (b.hx - a.hx) * f;
    const hz = a.hz + (b.hz - a.hz) * f;
    const hLen = Math.hypot(hx, hz) || 1;
    return {
      dist: a.dist + (b.dist - a.dist) * f,
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      hx: hx / hLen,
      hz: hz / hLen,
      offset: a.offset + (b.offset - a.offset) * f,
    };
  };

  const makeVertex = (
    x: number,
    z: number,
    hx: number,
    hz: number,
    offset: number,
    bIdx: number
  ): NetVertex => {
    const poleX = x + hx * 0.055;
    const poleZ = z + hz * 0.055;
    const jitter = Math.sin(x * 1.73 + z * 2.41 + bIdx * 4.1);
    const leanMag = hw.bNetHeightM * (hw.bNetLeanRad + 0.020 * jitter);
    const tanJitter = hw.bNetHeightM * 0.015 * Math.cos(x * 2.17 - z * 1.63);
    return {
      x,
      y: terrain.getHeight(x, z),
      z,
      hx,
      hz,
      poleX,
      poleY: terrain.getHeight(poleX, poleZ),
      poleZ,
      leanX: hx * leanMag - hz * tanJitter,
      leanZ: hz * leanMag + hx * tanJitter,
      offsetFromEdge: offset,
    };
  };

  const groups: BNetSectionGroup[] = [];
  let curGroup: NetSection[] = [];
  let curStartTrailD = 0;
  let curEndTrailD = 0;
  const flushGroup = () => {
    if (curGroup.length > 0) {
      groups.push({
        sections: curGroup,
        startTrailDist: curStartTrailD,
        endTrailDist: curEndTrailD,
        coveredTrailDist: Math.max(0, curEndTrailD - curStartTrailD),
        startFlared: groups.length === 0 ? flareRes.startFlared : true,
        endFlared: true,
      });
      curGroup = [];
    }
  };

  for (let s = 0; s < numSecs; s++) {
    const a0 = s * stride;
    const a1 = s === numSecs - 1 ? totalArc : Math.min(totalArc, a0 + stride + overlap);
    const secArcLen = a1 - a0;
    if (secArcLen < 3.6) {
      flushGroup();
      continue;
    }

    const hasPrevInGroup = curGroup.length > 0;
    const stStart = interpAtArc(a0);
    const stEnd = interpAtArc(a1);

    // Sample poles along [a0, a1] with adaptive chord-safe stepping so tight bends or end flares
    // stay strictly inside GB/T 43701-2024's 1.5–2.2 m pole spacing instead of dropping whole 20 m sections!
    const sampleSection = (extraOverlapShift: number): NetVertex[] | null => {
      const targetStep = clamp(hw.bNetPoleSpacingM, 1.72, 1.96);
      const numBays = Math.max(2, Math.round(secArcLen / targetStep));
      const bayArc = secArcLen / numBays;
      const pts: NetVertex[] = [];

      const evalPos = (arcPos: number, idx: number) => {
        const localOff = arcPos - a0;
        const st = interpAtArc(arcPos);
        let hazardShift = 0;
        if (hasPrevInGroup) {
          const baseShift = hw.bNetOverlapHazardShiftM + extraOverlapShift;
          if (localOff <= overlap + 0.25) hazardShift = baseShift;
          else if (localOff < overlap + 2.6) {
            const t = (localOff - (overlap + 0.25)) / 2.35;
            hazardShift = baseShift * (1 - t);
          }
        }
        let x = st.x + st.hx * hazardShift;
        let z = st.z + st.hz * hazardShift;
        let effOff = st.offset + hazardShift;

        // Local clearance rescue if hazardShift or interpolation skimmed a run box corner
        const clr = Math.min(edges.clearance(x, z), edges.clearance(x + st.hx * 0.055, z + st.hz * 0.055));
        if (clr < 0.22) {
          const push = clamp(0.28 - clr, 0.06, 0.55);
          x += st.hx * push;
          z += st.hz * push;
          effOff += push;
        }
        return makeVertex(x, z, st.hx, st.hz, effOff, idx);
      };

      // Pass A: try fast uniform arc stepping (checking [0.25, 0.5, 0.75] chord clearance!)
      const segRunClear = (ax: number, az: number, bx: number, bz: number): boolean =>
        edges.clearance(ax + (bx - ax) * 0.25, az + (bz - az) * 0.25) >= 0.12 &&
        edges.clearance((ax + bx) * 0.5, (az + bz) * 0.5) >= 0.12 &&
        edges.clearance(ax + (bx - ax) * 0.75, az + (bz - az) * 0.75) >= 0.12;

      const rescueStart = (raw: NetVertex): NetVertex | null => {
        const okStart = (v: NetVertex) =>
          edges.clearance(v.x, v.z) >= 0.16 &&
          edges.clearance(v.poleX, v.poleZ) >= 0.16 &&
          !pointInAnyBox(boxes, v.x, v.z, 0.48) &&
          obstacleGrid.pointHitsObstacle(v.x, v.z, 0.30) === null;
        if (okStart(raw)) return raw;
        for (const push of [0.22, 0.48, 0.80, -0.18, 1.15, 1.65, -0.35, 2.25]) {
          const cand = makeVertex(raw.x + raw.hx * push, raw.z + raw.hz * push, raw.hx, raw.hz, raw.offsetFromEdge + push, 0);
          if (okStart(cand)) return cand;
        }
        return null;
      };

      const rescueStep = (prev: NetVertex, raw: NetVertex, idx: number): NetVertex | null => {
        const okVert = (v: NetVertex) => {
          const d = Math.hypot(v.x - prev.x, v.z - prev.z);
          return (
            d >= 1.44 &&
            d <= 2.26 &&
            edges.clearance(v.x, v.z) >= 0.16 &&
            edges.clearance(v.poleX, v.poleZ) >= 0.16 &&
            segRunClear(prev.x, prev.z, v.x, v.z) &&
            !pointInAnyBox(boxes, v.x, v.z, 0.48) &&
            !crossIndex.crossesAnyTrail(prev.x, prev.z, v.x, v.z) &&
            obstacleGrid.pointHitsObstacle(v.x, v.z, 0.30) === null &&
            obstacleGrid.segmentHitsObstacle(prev.x, prev.z, v.x, v.z, 0.26) === null
          );
        };
        if (okVert(raw)) return raw;
        for (const push of [0.18, 0.38, 0.65, -0.16, 0.95, 1.35, -0.32, 1.85]) {
          const cand = makeVertex(raw.x + raw.hx * push, raw.z + raw.hz * push, raw.hx, raw.hz, raw.offsetFromEdge + push, idx);
          if (okVert(cand)) return cand;
        }
        // If chord is slightly out of [1.44, 2.26] on a sharp corner, project along (prev -> raw) to 1.85 m
        const dx = raw.x - prev.x;
        const dz = raw.z - prev.z;
        const dl = Math.hypot(dx, dz);
        if (dl > 0.25) {
          for (const push of [0, 0.28, 0.65, 1.10, -0.20]) {
            const tx = prev.x + (dx / dl) * 1.85 + raw.hx * push;
            const tz = prev.z + (dz / dl) * 1.85 + raw.hz * push;
            const cand = makeVertex(tx, tz, raw.hx, raw.hz, raw.offsetFromEdge + push, idx);
            if (okVert(cand)) return cand;
          }
        }
        return null;
      };

      let uniformOk = true;
      for (let b = 0; b <= numBays; b++) {
        const v = evalPos(a0 + b * bayArc, b);
        if (pts.length === 0) {
          const fixed0 = rescueStart(v);
          if (!fixed0) {
            uniformOk = false;
            break;
          }
          pts.push(fixed0);
        } else {
          const prev = pts[pts.length - 1];
          const fixed = rescueStep(prev, v, b);
          if (!fixed) {
            uniformOk = false;
            break;
          }
          pts.push(fixed);
        }
      }
      if (uniformOk && pts.length >= 2) return pts;

      // Pass B: adaptive chord-distance walker (handles sharp concave bends / tight flares gracefully!)
      const walkPts: NetVertex[] = [];
      const v0 = rescueStart(evalPos(a0, 0));
      if (!v0) return null;
      walkPts.push(v0);
      let curA = a0;
      let bIdx = 1;
      while (curA < a1 - 0.1 && bIdx < 40) {
        const prev = walkPts[walkPts.length - 1];
        const remArc = a1 - curA;
        if (remArc <= 2.20) {
          const vEndRaw = evalPos(a1, bIdx);
          const vEndFixed = rescueStep(prev, vEndRaw, bIdx);
          if (vEndFixed) {
            walkPts.push(vEndFixed);
            return walkPts;
          }
          // If tail chord is slightly short because of tight curve, merge into previous vertex by moving it to a1
          if (Math.hypot(vEndRaw.x - prev.x, vEndRaw.z - prev.z) < 1.44 && walkPts.length >= 2) {
            const prev2 = walkPts[walkPts.length - 2];
            const vMerge = rescueStep(prev2, vEndRaw, bIdx - 1);
            if (vMerge) {
              walkPts[walkPts.length - 1] = vMerge;
              return walkPts;
            }
          }
          break;
        }

        // Binary-search forward arc position achieving chord in [1.55, 2.12] m
        // (allow up to +7.5 m arc search so sharp hairpin V-tips step cleanly across the apex)
        const wantChord = remArc < 3.8 ? remArc * 0.5 : 1.88;
        let loA = curA + 1.42;
        let hiA = Math.min(a1, curA + 2.95);
        if (Math.hypot(evalPos(hiA, bIdx).x - prev.x, evalPos(hiA, bIdx).z - prev.z) < 1.55 && hiA < a1) {
          for (let probeA = hiA + 0.8; probeA <= Math.min(a1, curA + 8.0); probeA += 0.8) {
            hiA = Math.min(a1, probeA);
            if (Math.hypot(evalPos(hiA, bIdx).x - prev.x, evalPos(hiA, bIdx).z - prev.z) >= wantChord) break;
          }
        }
        let chosenA = Math.min(a1, curA + wantChord);
        for (let it = 0; it < 9; it++) {
          const midA = (loA + hiA) * 0.5;
          const vm = evalPos(midA, bIdx);
          const d = Math.hypot(vm.x - prev.x, vm.z - prev.z);
          chosenA = midA;
          if (d < wantChord) loA = midA;
          else hiA = midA;
        }
        let vnFixed = rescueStep(prev, evalPos(chosenA, bIdx), bIdx);
        if (!vnFixed) {
          for (const dA of [0.35, -0.35, 0.75, -0.60]) {
            const altA = clamp(chosenA + dA, curA + 0.8, a1);
            vnFixed = rescueStep(prev, evalPos(altA, bIdx), bIdx);
            if (vnFixed) {
              chosenA = altA;
              break;
            }
          }
        }
        if (!vnFixed) break;
        walkPts.push(vnFixed);
        curA = chosenA;
        bIdx++;
      }

      return walkPts.length >= 3 ? walkPts : null;
    };

    let pts = sampleSection(0);
    if (pts && hasPrevInGroup) {
      // Verify uphill-on-run-side clearance at overlap start; if pinched on a tight turn, bump hazardShift slightly
      const checkHazardDot = (candPts: NetVertex[]) => {
        const prevSec = curGroup[curGroup.length - 1];
        const dn0 = candPts[0];
        let bestD2 = Infinity;
        let hDot = 0;
        for (let k = 1; k < prevSec.points.length; k++) {
          const pa = prevSec.points[k - 1];
          const pb = prevSec.points[k];
          const abx = pb.x - pa.x;
          const abz = pb.z - pa.z;
          const ab2 = Math.max(1e-6, abx * abx + abz * abz);
          const t = clamp(((dn0.x - pa.x) * abx + (dn0.z - pa.z) * abz) / ab2, 0, 1);
          const cx = pa.x + abx * t;
          const cz = pa.z + abz * t;
          const d2 = (dn0.x - cx) ** 2 + (dn0.z - cz) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            const hx = pa.hx + (pb.hx - pa.hx) * t;
            const hz = pa.hz + (pb.hz - pa.hz) * t;
            const hl = Math.hypot(hx, hz) || 1;
            hDot = (dn0.x - cx) * (hx / hl) + (dn0.z - cz) * (hz / hl);
          }
        }
        return hDot;
      };
      if (checkHazardDot(pts) < 0.05) {
        let fixedOverlap = false;
        for (const extra of [0.14, 0.28, 0.44]) {
          const bumped = sampleSection(extra);
          if (bumped && checkHazardDot(bumped) >= 0.05) {
            pts = bumped;
            fixedOverlap = true;
            break;
          }
        }
        if (!fixedOverlap) {
          flushGroup();
        }
      }
    }

    if (pts && pts.length >= 2) {
      const color = chooseSectionColor(
        palette,
        difficulty,
        side,
        reason,
        hasANet,
        sectionCounterStart + s,
        trailSeed,
        colorOverride
      );
      if (curGroup.length === 0) curStartTrailD = stStart.dist;
      curEndTrailD = stEnd.dist;
      curGroup.push({
        kind: 'B',
        color,
        startDist: a0,
        endDist: a1,
        length: secArcLen,
        heightM: hw.bNetHeightM,
        bottomGapM: hw.bNetBottomGapM,
        meshPitchM: hw.bNetMeshPitchM,
        points: pts,
      });
    } else {
      flushGroup();
    }
  }
  flushGroup();

  // Ensure every emitted open-slope group end (including any mid-span split or tight parallel corridor)
  // turns visibly outward into an angled funnel wing with exact GB/T 43701-2024 bay lengths.
  const ensureTerminalFlareOnSection = (sec: NetSection, isStart: boolean, singleSection: boolean): boolean => {
    const pts = sec.points;
    if (pts.length < 3) return false;
    const checkTip = () => {
      const tIdx = isStart ? 0 : pts.length - 1;
      if (pointInAnyBox(boxes, pts[tIdx].x, pts[tIdx].z, 2.0)) return true;
      const curFl = measureNetEndFlare(pts, isStart);
      return curFl.outwardShiftM >= 0.48 && curFl.flareAngleDeg >= 6.6;
    };
    if (checkTip()) return true;

    const step = isStart ? 1 : -1;
    // Try 3-bay, 2-bay, and compact 1-bay outward wings (with 1.85 m or 1.62 m bays) so even
    // narrow ~0.7–1.2 m corridors between parallel runs get a crisp outward funnel flare!
    for (let trim = 0; trim <= 3; trim++) {
      const tipIdx = isStart ? 0 : pts.length - 1;
      if (pts.length < 3) break;
      if (pointInAnyBox(boxes, pts[tipIdx].x, pts[tipIdx].z, 2.0)) return true;
      const maxK = singleSection ? Math.max(1, Math.floor((pts.length - 1) / 2)) : Math.min(3, pts.length - 2);
      const orig = pts.map((p) => ({ ...p }));

      const tryKs: number[] = [];
      for (let k = Math.min(3, maxK); k >= 1; k--) tryKs.push(k);

      for (const kCount of tryKs) {
        const refIdx = tipIdx + step * kCount;
        const ref = pts[refIdx];
        const backIdx = clamp(refIdx + step, 0, pts.length - 1);
        const refPrev = pts[backIdx];
        let dirX = ref.x - refPrev.x;
        let dirZ = ref.z - refPrev.z;
        let dirL = Math.hypot(dirX, dirZ);
        if (dirL < 0.1) {
          dirX = pts[refIdx - step].x - ref.x;
          dirZ = pts[refIdx - step].z - ref.z;
          dirL = Math.hypot(dirX, dirZ) || 1;
        }
        dirX /= dirL;
        dirZ /= dirL;
        // Make (tanX, tanZ) strictly orthogonal to (ref.hx, ref.hz) so rotating toward (ref.hx, ref.hz) is exact!
        const dotH = dirX * ref.hx + dirZ * ref.hz;
        let tanX = dirX - ref.hx * dotH;
        let tanZ = dirZ - ref.hz * dotH;
        const tanL = Math.hypot(tanX, tanZ);
        if (tanL > 0.1) {
          tanX /= tanL;
          tanZ /= tanL;
        } else {
          // Fallback strictly orthogonal tangent oriented toward the open tip
          const px1 = -ref.hz;
          const pz1 = ref.hx;
          const tip = pts[tipIdx];
          const sgn = (tip.x - ref.x) * px1 + (tip.z - ref.z) * pz1 >= 0 ? 1 : -1;
          tanX = px1 * sgn;
          tanZ = pz1 * sgn;
        }

        const seqs =
          kCount === 1
            ? [[28], [24], [34], [21], [40], [48]]
            : kCount === 2
              ? [
                  [18, 32],
                  [14, 24],
                  [11, 20],
                  [9, 16],
                  [8, 14],
                  [22, 38],
                ]
              : [
                  [14, 24, 34],
                  [12, 20, 28],
                  [10, 17, 24],
                  [16, 26, 38],
                  [8, 14, 20],
                ];

        for (const stepLen of [1.85, 1.62]) {
          for (const degSeq of seqs) {
            let cx = ref.x;
            let cz = ref.z;
            let curOff = ref.offsetFromEdge;
            let ok = true;
            const built: NetVertex[] = [];

            for (let j = 1; j <= kCount; j++) {
              const rad = (degSeq[Math.min(j - 1, degSeq.length - 1)] * Math.PI) / 180;
              let vx = tanX * Math.cos(rad) + ref.hx * Math.sin(rad);
              let vz = tanZ * Math.cos(rad) + ref.hz * Math.sin(rad);
              const vl = Math.hypot(vx, vz) || 1;
              vx /= vl;
              vz /= vl;
              const nx = cx + vx * stepLen;
              const nz = cz + vz * stepLen;
              const nhx = ref.hx;
              const nhz = ref.hz;
              const px = nx + nhx * 0.055;
              const pz = nz + nhz * 0.055;

              if (
                edges.clearance(nx, nz) < 0.16 ||
                edges.clearance(px, pz) < 0.16 ||
                edges.clearance(cx + (nx - cx) * 0.25, cz + (nz - cz) * 0.25) < 0.12 ||
                edges.clearance((cx + nx) * 0.5, (cz + nz) * 0.5) < 0.12 ||
                edges.clearance(cx + (nx - cx) * 0.75, cz + (nz - cz) * 0.75) < 0.12 ||
                pointInAnyBox(boxes, nx, nz, 0.48) ||
                crossIndex.crossesAnyTrail(cx, cz, nx, nz) ||
                obstacleGrid.pointHitsObstacle(nx, nz, 0.30) !== null ||
                obstacleGrid.segmentHitsObstacle(cx, cz, nx, nz, 0.26) !== null
              ) {
                ok = false;
                break;
              }
              curOff += Math.sin(rad) * stepLen;
              built.push(makeVertex(nx, nz, nhx, nhz, curOff, j));
              cx = nx;
              cz = nz;
            }

            if (ok && built.length === kCount) {
              for (let j = 1; j <= kCount; j++) {
                pts[refIdx - step * j] = built[j - 1];
              }
              const fl = measureNetEndFlare(pts, isStart);
              if (fl.outwardShiftM >= 0.46 && fl.flareAngleDeg >= 6.4) return true;
              for (let j = 1; j <= kCount; j++) {
                const idx = refIdx - step * j;
                pts[idx] = orig[idx];
              }
            }
          }
        }
      }

      // Pinched mouth: trim 1 pole back into open snow if the section stays long enough
      if (trim < 3 && pts.length >= (singleSection ? 6 : 5)) {
        if (isStart) pts.shift();
        else pts.pop();
        if (checkTip()) return true;
      } else {
        break;
      }
    }
    return checkTip();
  };

  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const grp = groups[gIdx];
    const firstSec = grp.sections[0];
    const lastSec = grp.sections[grp.sections.length - 1];
    const single = firstSec === lastSec;
    grp.startFlared = ensureTerminalFlareOnSection(firstSec, true, single);
    grp.endFlared = ensureTerminalFlareOnSection(lastSec, false, single);
  }

  return groups;
}

function buildANetBehindDropoffs(
  spanStations: readonly EdgeStation[],
  hw: FencingHardwareConfig,
  edges: PisteEdges,
  terrain: PisteEdgeTerrain,
  boxes: readonly Footprint[],
  crossIndex: TrailCrossIndex,
  obstacleGrid: ObstacleGrid
): NetSection[] {
  const out: NetSection[] = [];
  const n = spanStations.length;
  const crossesAnyTrailFn = (ax: number, az: number, bx: number, bz: number) => crossIndex.crossesAnyTrail(ax, az, bx, bz);
  let i = 0;

  while (i < n) {
    while (i < n && !spanStations[i].needsANet) i++;
    if (i >= n) break;
    let j = i;
    while (j + 1 < n && (spanStations[j + 1].needsANet || (j + 2 < n && spanStations[j + 2].needsANet))) j++;

    const a0 = Math.max(0, i - 2);
    const a1 = Math.min(n - 1, j + 2);
    const subCount = a1 - a0 + 1;
    if (subCount >= 4) {
      // Build raw A-net polyline 1.5 m behind B-net, smooth BOTH positions & outward normals
      // so steel posts stand near-vertical and evenly aligned, and route cleanly around lamps & snow guns!
      const rawA: PolyPoint2D[] = new Array(subCount);
      for (let k = 0; k < subCount; k++) {
        const st = spanStations[a0 + k];
        rawA[k] = {
          x: st.x + st.hx * hw.aNetBehindBNetM,
          z: st.z + st.hz * hw.aNetBehindBNetM,
          hx: st.hx,
          hz: st.hz,
          dist: st.dist,
          offset: st.offset + hw.aNetBehindBNetM,
        };
      }
      smoothPolylineAndNormals(rawA, 2, 3, 0.34, edges, boxes, false);
      deflectPolylineAroundObstacles(rawA, 'A', obstacleGrid, edges, boxes, crossesAnyTrailFn);
      smoothPolylineAndNormals(rawA, 0, 2, 0.34, edges, boxes, false);

      const arc = new Float64Array(subCount);
      for (let k = 1; k < subCount; k++) {
        arc[k] = arc[k - 1] + Math.hypot(rawA[k].x - rawA[k - 1].x, rawA[k].z - rawA[k - 1].z);
      }
      const totalArc = arc[subCount - 1];
      if (totalArc >= 10.0) {
        const numBays = Math.max(4, Math.round(totalArc / hw.aNetPostSpacingM));
        const bayArc = totalArc / numBays;
        let curPts: NetVertex[] = [];
        let curStartArc = 0;

        const flush = (lastArc: number) => {
          if (curPts.length >= 4 && lastArc - curStartArc >= 7.5) {
            out.push({
              kind: 'A',
              color: 'red',
              startDist: curStartArc,
              endDist: lastArc,
              length: lastArc - curStartArc,
              heightM: hw.aNetHeightM,
              bottomGapM: hw.aNetBottomGapM,
              meshPitchM: hw.aNetMeshPitchM,
              // A-net stands 1.5 m behind the B-net on the run side -> NO crash pads on A-net posts!
              protectedByBNet: true,
              paddedPosts: false,
              points: curPts,
            });
          }
          curPts = [];
        };

        for (let b = 0; b <= numBays; b++) {
          const targetA = b * bayArc;
          let lo = 0;
          let hi = subCount - 1;
          while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (arc[mid] <= targetA) lo = mid;
            else hi = mid;
          }
          const ra = rawA[lo];
          const rb = rawA[hi];
          const f = clamp((targetA - arc[lo]) / Math.max(1e-4, arc[hi] - arc[lo]), 0, 1);
          const hxRaw = ra.hx + (rb.hx - ra.hx) * f;
          const hzRaw = ra.hz + (rb.hz - ra.hz) * f;
          const hLen = Math.hypot(hxRaw, hzRaw) || 1;
          const hx = hxRaw / hLen;
          const hz = hzRaw / hLen;

          const ax = ra.x + (rb.x - ra.x) * f;
          const az = ra.z + (rb.z - ra.z) * f;
          const postX = ax + hx * 0.065;
          const postZ = az + hz * 0.065;

          let ok =
            edges.clearance(ax, az) >= 0.35 &&
            edges.clearance(postX, postZ) >= 0.35 &&
            !pointInAnyBox(boxes, ax, az, 0.65) &&
            obstacleGrid.pointHitsObstacle(ax, az, 0.42) === null;

          if (ok && curPts.length > 0) {
            const prev = curPts[curPts.length - 1];
            const aBay = Math.hypot(ax - prev.x, az - prev.z);
            const c25 = edges.clearance(prev.x + (ax - prev.x) * 0.25, prev.z + (az - prev.z) * 0.25);
            const c50 = edges.clearance((prev.x + ax) * 0.5, (prev.z + az) * 0.5);
            const c75 = edges.clearance(prev.x + (ax - prev.x) * 0.75, prev.z + (az - prev.z) * 0.75);
            if (
              aBay < 1.85 ||
              aBay > 3.15 ||
              c25 < 0.25 ||
              c50 < 0.25 ||
              c75 < 0.25 ||
              crossIndex.crossesAnyTrail(prev.x, prev.z, ax, az) ||
              obstacleGrid.segmentHitsObstacle(prev.x, prev.z, ax, az, 0.38) !== null
            ) {
              ok = false;
            }
          }

          if (ok) {
            if (curPts.length === 0) curStartArc = targetA;
            const leanMag = hw.aNetHeightM * hw.aNetLeanRad;
            curPts.push({
              x: ax,
              y: terrain.getHeight(ax, az),
              z: az,
              hx,
              hz,
              poleX: postX,
              poleY: terrain.getHeight(postX, postZ),
              poleZ: postZ,
              leanX: hx * leanMag,
              leanZ: hz * leanMag,
              offsetFromEdge: ra.offset + (rb.offset - ra.offset) * f,
            });
          } else {
            flush(Math.max(0, targetA - bayArc));
          }
        }
        flush(totalArc);
      }
    }

    i = j + 1;
  }

  return out;
}

function buildCNetSection(
  rawPts: readonly { x: number; z: number; hx: number; hz: number }[],
  color: NetColor,
  hw: FencingHardwareConfig,
  terrain: PisteEdgeTerrain
): NetSection {
  let len = 0;
  const pts: NetVertex[] = rawPts.map((p, idx) => {
    if (idx > 0) {
      len += Math.hypot(p.x - rawPts[idx - 1].x, p.z - rawPts[idx - 1].z);
    }
    const poleX = p.x + p.hx * 0.04;
    const poleZ = p.z + p.hz * 0.04;
    const leanMag = hw.cNetHeightM * hw.cNetLeanRad;
    return {
      x: p.x,
      y: terrain.getHeight(p.x, p.z),
      z: p.z,
      hx: p.hx,
      hz: p.hz,
      poleX,
      poleY: terrain.getHeight(poleX, poleZ),
      poleZ,
      leanX: p.hx * leanMag,
      leanZ: p.hz * leanMag,
      offsetFromEdge: 0.8,
    };
  });

  return {
    kind: 'C',
    color,
    startDist: 0,
    endDist: len,
    length: len,
    heightM: hw.cNetHeightM,
    bottomGapM: hw.cNetBottomGapM,
    meshPitchM: hw.cNetMeshPitchM,
    points: pts,
  };
}
