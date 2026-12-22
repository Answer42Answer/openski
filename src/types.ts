export type Difficulty = 'novice' | 'easy' | 'intermediate' | 'advanced' | 'expert';
export type SimMode = 'overview' | 'preview' | 'ski' | 'gondola';
export type CameraMode = 'third' | 'filmer' | 'first' | 'cinema';
export type RideStyle = 'ski' | 'snowboard';
export type StanceMode = 'regular' | 'goofy';
export type OutfitId =
  | 'crimson_pro'
  | 'glacier_aurora'
  | 'sunset_rose'
  | 'stealth_obsidian'
  | 'retro_90s'
  | 'kran_expedition';
export type TechniqueMode = 'carve' | 'freestyle';
export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';
export type CrowdLevel = 'auto' | 'empty' | 'normal' | 'peak' | 'holiday';
export type WeatherMode = 'live' | 'clear' | 'light_snow' | 'heavy_snow' | 'windy';
export type WeatherCondition = 'clear' | 'light_snow' | 'heavy_snow' | 'windy';

export interface LiveWeatherInfo {
  source: 'open-meteo' | 'model';
  condition: WeatherCondition;
  conditionLabel: string;
  tempC: number;
  feelsLikeC: number;
  humidityPct: number;
  pressureHpa: number;
  snowQualityLabel: string;
  windKmh: number;
  windDirDeg: number;
  snowfallCmHr: number;
  snowDepthCm: number;
  visibilityKm: number;
  cloudCoverPct: number;
  updatedLabel: string;
}

export interface CrowdRecommendationReport {
  dailyTotalVisitors: number;
  activeOnSlopes: number;
  prepAndSummit: number;
  inLiftQueues: number;
  inBaseLodge: number;
  liftWaitMinutes: number;
  slopeDensityLabel: string;
  recommendationScore: number; // 0..100
  recommendationTier: 'strong_go' | 'go' | 'caution' | 'avoid';
  recommendationLabel: string;
  recommendationReason: string;
  isEstimatedAuto: boolean;
  /** Target rendered NPC counts (active carving vs stationary summit/prep/queue) */
  renderActiveNpcs: number;
  renderPrepNpcs: number;
}

export interface TerrainMeta {
  worldSize: number;
  gridSize: number;
  minElev: number;
  maxElev: number;
  baseElev: number;
  originLat: number;
  originLon: number;
  treelineMinElev?: number;
  treelineMaxElev?: number;
  forestDensity?: number;
  valleyBuildingMaxElev?: number;
  winterCoverSize?: number;
}

export interface ResortContributor {
  github: string;
  name?: string;
  pr?: number;
}

export interface ResortRegistryItem {
  id: string;
  status: 'lit';
  province: string;
  region: string;
  name: string;
  shortName: string;
  en: string;
  prefecture: string;
  mountainRange: string;
  grade: string;
  lat: number;
  lon: number;
  peakElevation: number;
  baseElevation: number;
  verticalDrop: number;
  totalTrails: number;
  totalLifts: number;
  winterWeather?: { windKmh: number; windDirDeg: number; feelsLikeC: number; pressureHpa: number };
  typicalTempC: number;
  typicalHumidityPct: number;
  snowQuality: string;
  sunsetAzimuthNote: string;
  dailyVisitorsTypical: number;
  liftCapacityHr: number;
  tagline: string;
  highlights: string[];
  dataDir: string;
  /** First verified contributor who lit up this resort with real DEM + calibrated trails/lifts */
  litBy?: ResortContributor;
  /** Whether this resort is featured on the curated public map (filters out minor 1–4 trail hills) */
  featuredOnMap?: boolean;
  /** Canonical macro region bucket for the Country -> Region -> Resort hierarchy */
  mapRegion?: string;
  /** Country identifier ('china' | 'japan' | ...) */
  country?: string;
  /** Curated display order within the national & regional showcase */
  curatedRank?: number;
  /** Grid dimension (e.g. 1360 or 2048) when the resort ships winter_cover.bin */
  winterCoverSize?: number;
}

export type ChinaRegionId = 'xinjiang' | 'chongli' | 'northeast' | 'west' | 'central';
export type JapanRegionId = 'hokkaido' | 'nagano' | 'tohoku_niigata';

export interface JapanAtlasData {
  country: 'japan';
  name: string;
  en: string;
  sources: string[];
  activeResorts: ResortRegistryItem[];
}

export interface WorldCountryEntry {
  id: string;
  iso: string;
  name: string;
  en: string;
  continent: string;
  status: 'lit' | 'planned';
  lat: number;
  lon: number;
  cameraAlt: number;
  mountainRanges: string;
  peakElevation: number;
  season: string;
  tagline: string;
  flagshipPreview: string[];
  activeResortCount: number;
  regionCount: number;
}

export interface WorldAtlasData {
  version: string;
  sources: string[];
  countries: WorldCountryEntry[];
}

export interface EarthCountriesVectors {
  source: string;
  worldRings: [number, number][][];
  chinaLines: [number, number][][];
  skiCountryRings: Record<string, [number, number][][]>;
}

export interface PlannedResortItem {
  id: string;
  name: string;
  shortName: string;
  province: string;
  region: string;
  venueType?: 'outdoor' | 'indoor';
  lat: number;
  lon: number;
  peakElevation?: number;
  peakElev: number;
  drop: number;
  grade: string;
  note: string;
  featured?: boolean;
  /** Progressive zoom disclosure tier: 1 = national flagship, 2 = major regional, 3 = local/county outdoor resort */
  tier?: 1 | 2 | 3;
}

export interface NationalSkiStats {
  source: string;
  whiteBookTotal: number;
  whiteBookOutdoor: number;
  whiteBookIndoor: number;
  activeLitCount: number;
  mappedTotal: number;
  mappedOutdoor: number;
  mappedIndoor: number;
  provincesCovered: number;
}

export interface AtlasProvincePoly {
  adcode: string;
  name: string;
  center: [number, number];
  isXinjiang: boolean;
  rings: [number, number][][];
}

export interface AtlasPrefecturePoly {
  name: string;
  center: [number, number];
  rings: [number, number][][];
}

export interface ChinaAtlasData {
  provinces: AtlasProvincePoly[];
  xinjiangPrefectures: AtlasPrefecturePoly[];
  activeResorts: ResortRegistryItem[];
  plannedResorts: PlannedResortItem[];
  nationalStats?: NationalSkiStats;
}

export type WidthProvenance = 'surveyed' | 'sourced' | 'inferred';

export interface TrailData {
  /** Source ways for mapped routes. Do not add procedural rollers to their ordinary pistes. */
  publishedGrade?: string;
  publishedLength?: number;
  publishedDrop?: number;
  widthSource?: string;
  /** Provenance of per-point left/right width profile ('inferred' wherever resolution is too coarse). */
  widthProvenance?: WidthProvenance;
  /** Method/resolution note for per-point width profile (e.g. 'sentinel2_10m_clearing', 'inferred_dem_only'). */
  widthMethod?: string;
  /** Fraction (0..1) of trail points where a non-synthetic clearing boundary (>=20 m) was resolved. */
  widthMeasuredRatio?: number;
  /** Per-point groomed half-width in metres to skier's left (length === points.length). */
  left?: number[];
  /** Per-point groomed half-width in metres to skier's right (length === points.length). */
  right?: number[];
  osmWays?: number[];
  id: string;
  name: string;
  en: string;
  difficulty: Difficulty;
  grooming: string;
  pisteType: string;
  width: number;
  featured: boolean;
  desc: string;
  length: number;
  verticalDrop: number;
  startElevation: number;
  endElevation: number;
  avgSlope: number;
  maxSlope: number;
  points: [number, number, number, number][];
}

export interface LiftData {
  /** Whole loop counts, including both terminal turns. */
  fleet?: { chairs: number; cabins: number; chairSeats: number; cabinSeats: number; provenance: 'sourced' | 'inferred' };
  bubble?: boolean;
  opened?: number;
  carriersPerSide?: number;
  ratedSpeed?: number;
  seats?: number;
  capacityHr?: number;
  equipmentSource?: string;
  detachable?: boolean;
  publishedLength?: number;
  publishedDrop?: number;
  osmType?: string;
  id: string;
  name: string;
  en: string;
  type: 'gondola' | 'chair_lift' | 'magic_carpet' | string;
  length: number;
  baseElevation: number;
  topElevation: number;
  pylons: [number, number, number][];
}

export interface LandmarkData {
  id: string;
  name: string;
  en: string;
  kind: string;
  pos: [number, number, number];
  elev: number;
}

export interface ResortData {
  footprints?: Record<string, [number, number][]>;
  resort: {
    name: string;
    en: string;
    location: string;
    peakElevation: number;
    baseElevation: number;
    verticalDrop: number;
    totalTrails: number;
    totalLifts: number;
  };
  trails: TrailData[];
  lifts: LiftData[];
  landmarks: LandmarkData[];
}

export interface CityData {
  buildings: [number, number, number, number, number, number, number][];
  roads: { kind: string; pts: [number, number, number][] }[];
  rivers: [number, number, number][][];
}

export interface TrickBanner {
  id: number;
  title: string;
  subtitle: string;
  points: number;
  failed?: boolean;
}

export interface SkiTelemetry {
  speedKmh: number;
  elevationM: number;
  slopeDeg: number;
  verticalDroppedM: number;
  distanceM: number;
  edgeAngleDeg: number;
  airborne: boolean;
  airTimeSec: number;
  grinding: boolean;
  buttering: boolean;
  wipedOut: boolean;
  inBackcountry: boolean;
  inPark: boolean;
  ollieCharge: number; // 0..1
  liveTrickText: string;
  liveTrickPoints: number;
  totalScore: number;
  comboMultiplier: number;
  lastBanner: TrickBanner | null;
  currentTrailName: string;
  currentTrailDiff: Difficulty | null;
  headingDeg: number;
  posX: number;
  posZ: number;
  carvingIntensity: number;
  brakingIntensity: number;
  tucking: boolean;
  airFlipDeg: number;
  stompReady: boolean;
  carveChain: number;
  ridingSwitch: boolean;
  effectiveStance: StanceMode;
}

export type LiftCategory = 'mixed' | 'express_gondola' | 'mid_gondola' | 'express_chair' | 'fixed_chair' | 'magic_carpet';

export interface LiftSpec {
  category: LiftCategory;
  categoryLabel: string;
  shortTag: string;
  speedMs: number;
  detachable: boolean;
}

export interface NearbyLiftInfo {
  liftId: string;
  name: string;
  category: LiftCategory;
  categoryLabel: string;
  speedMs: number;
  baseElev: number;
  topElev: number;
  lengthM: number;
  distanceM: number;
  estDurationSec: number;
}

export interface LiftRideStatus {
  active: boolean;
  liftId: string;
  name: string;
  category: LiftCategory;
  categoryLabel: string;
  nominalSpeedMs: number;
  currentSpeedMs: number;
  timeScale: 1 | 2 | 4 | 8;
  progress: number; // 0..1
  elevationM: number;
  baseElev: number;
  topElev: number;
  remainingSec: number;
  camView: 'inside' | 'outside';
}

/** Use published line data first, with simulated speeds for unclassified equipment. */
export function getLiftSpec(lift: LiftData): LiftSpec {
  if (lift.type === 'magic_carpet') {
    return {
      category: 'magic_carpet',
      categoryLabel: '雪场魔毯 · 传送带',
      shortTag: lift.ratedSpeed ? `魔毯 · 资料 ${lift.ratedSpeed}m/s` : '魔毯 · 模拟 0.85m/s',
      speedMs: lift.ratedSpeed ?? 0.85,
      detachable: false,
    };
  }
  if (lift.type === 'mixed' || lift.osmType === 'mixed_lift' || (lift.fleet?.chairs && lift.fleet.cabins)) {
    const speedMs = lift.ratedSpeed ?? 5;
    const tag = lift.fleet?.provenance === 'sourced'
      ? lift.fleet.chairSeats + '人椅 / ' + lift.fleet.cabinSeats + '人厢' : '混合索道';
    return { category: 'mixed', categoryLabel: tag, detachable: lift.detachable ?? true,
      speedMs, shortTag: tag + (lift.ratedSpeed ? ' · ' : ' · 模拟 ') + speedMs + 'm/s' };
  }
  if (lift.osmType || lift.ratedSpeed) {
    const cabin = lift.type === 'gondola';
    const detachable = lift.detachable ?? cabin;
    const speedMs = lift.ratedSpeed ?? (detachable ? 5 : 2.3);
    const label = (lift.seats ? lift.seats + '人' : '') + (cabin ? '吊厢' : detachable ? '高速吊椅' : '吊椅');
    return {
      category: cabin ? (speedMs >= 6 ? 'express_gondola' : 'mid_gondola') :
        (detachable ? 'express_chair' : 'fixed_chair'),
      categoryLabel: label + (lift.ratedSpeed ? ' · 资料速度' : ' · 模拟速度'),
      shortTag: label + ' · ' + (lift.ratedSpeed ? '资料 ' : '模拟 ') + speedMs + 'm/s',
      speedMs, detachable,
    };
  }
  if (lift.type === 'gondola') {
    const isExpress =
      lift.name.includes('高速') ||
      lift.en.includes('Express') ||
      lift.name.includes('红') ||
      lift.name.includes('黄') ||
      lift.name.includes('灰') ||
      lift.name.includes('狼') ||
      lift.name.includes('索道') ||
      lift.name.includes('3号') ||
      lift.name.includes('5号') ||
      lift.name.includes('7号');
    if (isExpress) {
      return {
        category: 'express_gondola',
        categoryLabel: '高速脱挂箱式索道',
        shortTag: '高速箱式 6.0M/S',
        speedMs: 6.0,
        detachable: true,
      };
    }
    return {
      category: 'mid_gondola',
      categoryLabel: '中速箱式索道',
      shortTag: '中速箱式 5.0M/S',
      speedMs: 5.0,
      detachable: true,
    };
  }
  // Chairlifts: distinguish high-speed detachable hybrid/express chair vs fixed-grip chairlift
  if (lift.name.includes('高速') || lift.name.includes('混合') || lift.en.includes('Express')) {
    return {
      category: 'express_chair',
      categoryLabel: '高速脱挂混合索道',
      shortTag: '高速混合 5.0M/S',
      speedMs: 5.0,
      detachable: true,
    };
  }
  return {
    category: 'fixed_chair',
    categoryLabel: '固定吊椅索道',
    shortTag: '固定吊椅 2.3M/S',
    speedMs: 2.3,
    detachable: false,
  };
}

export const DIFFICULTY_INFO: Record<
  Difficulty,
  { label: string; en: string; color: string; hex: number; badgeClass: string }
> = {
  novice: {
    label: '新手绿道',
    en: 'NOVICE',
    color: '#22c55e',
    hex: 0x22c55e,
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  easy: {
    label: '初级绿道',
    en: 'EASY',
    color: '#10b981',
    hex: 0x10b981,
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  intermediate: {
    label: '中级蓝道',
    en: 'INTERMEDIATE',
    color: '#38bdf8',
    hex: 0x38bdf8,
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
  advanced: {
    label: '高级红道',
    en: 'ADVANCED',
    color: '#ef4444',
    hex: 0xef4444,
    badgeClass: 'bg-red-500/20 text-red-300 border-red-400/50',
  },
  expert: {
    label: '极限黑道',
    en: 'EXPERT',
    color: '#0e1117',
    hex: 0x11151f,
    badgeClass: 'bg-zinc-950/90 text-white border-white/60',
  },
};
