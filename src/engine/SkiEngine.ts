import { RideFeedback } from './RideFeedback';
import * as THREE from 'three';
import { VisorView } from './VisorView';
import { RiderShadow } from './RiderShadow';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  CameraMode,
  CityData,
  CrowdLevel,
  CrowdRecommendationReport,
  LiftRideStatus,
  LiveWeatherInfo,
  NearbyLiftInfo,
  OutfitId,
  ResortData,
  ResortRegistryItem,
  RideStyle,
  SimMode,
  SkiTelemetry,
  StanceMode,
  TechniqueMode,
  TimeOfDay,
  TrailData,
  WeatherMode,
} from '../types';
import { QualityController, type QualityMode } from './Quality';
import { TerrainField } from './TerrainField';
import { AtmosphereSystem } from './AtmosphereSystem';
import { AlpinePostFX } from './PostFX';
import { ResortBuilder, type AnimatedLiftTrack } from './ResortBuilder';
import type { ResortFacilitiesData } from './FacilityRules';
import { TerrainParkSystem } from './TerrainParkSystem';
import { SkiJumpSystem } from './SkiJumpSystem';
import { CollisionWorld } from './CollisionWorld';
import { SkiCharacterRig } from './SkiCharacterRig';
import { SkiPhysics, type ControlInput } from './SkiPhysics';
import { SnowVFX } from './SnowVFX';
import { CrowdSystem } from './CrowdSystem';
import { TerrainLightBaker } from './TerrainLightBaker';
import { terrainLightUniforms, applyTerrainLightingToObject } from './TerrainLighting';
import { registerGlossyMaterials } from './EnvReflections';
import { AlpineAudio, type BgmTrackId } from './AlpineAudio';
import {
  ChallengeSystem,
  buildChallengesForResort,
  type ChallengeId,
  type ChallengeStatus,
} from './ChallengeSystem';
import {
  DEFAULT_ALTAY_CONTEXT,
  buildFallbackWeather,
  computeResortCrowdReport,
  contextFromRegistry,
  fetchResortLiveWeather,
  resolveWeatherPreset,
  type ResortClimateContext,
} from './ResortLiveData';
import { OUTFIT_PRESETS } from './WardrobeSystem';
import { assetUrl } from '../utils/assetUrl';
import { isMobilePerformanceTier } from '../utils/deviceTier';
import {
  ParallelProgressTracker,
  fetchCachedArrayBuffer,
  fetchJsonWithProgress,
  formatBytesMB,
  type LoadingProgress,
} from '../utils/assetLoader';

import { overviewPins, type ScreenPin } from './OverviewPins';
export type { ScreenPin } from './OverviewPins';

export interface PreviewPointInfo {
  elevationM: number;
  slopeDeg: number;
  remainingLengthM: number;
  remainingDropM: number;
  progress: number;
}

export interface EngineCallbacks {
  onLoaded: (resort: ResortData) => void;
  onProgress?: (progress: LoadingProgress) => void;
  onTelemetry: (t: SkiTelemetry) => void;
  onPinsUpdate: (pins: ScreenPin[]) => void;
  onTrailClicked: (trail: TrailData) => void;
  onPreviewUpdate: (info: PreviewPointInfo) => void;
  onAutoCruiseChange: (active: boolean) => void;
  onTechniqueChange?: (tech: TechniqueMode) => void;
  onRideStyleChange?: (style: RideStyle) => void;
  onStanceChange?: (stance: StanceMode) => void;
  onCameraModeChange?: (cm: CameraMode) => void;
  onOutfitChange?: (outfit: OutfitId) => void;
  onChallengeUpdate?: (status: ChallengeStatus) => void;
  onDropInTriggered?: () => void;
  onNearbyLiftChange?: (lift: NearbyLiftInfo | null) => void;
  onLiftRideUpdate?: (status: LiftRideStatus) => void;
  onModeAutoChange?: (mode: SimMode) => void;
  onWeatherUpdate?: (weather: LiveWeatherInfo) => void;
  onCrowdReportUpdate?: (report: CrowdRecommendationReport) => void;
  onBgmTrackChange?: (trackId: BgmTrackId) => void;
}

export interface SkiEngineOptions {
  resortMeta?: ResortRegistryItem;
  sharedAudio?: AlpineAudio;
  initialRideStyle?: RideStyle;
  initialStance?: StanceMode;
  initialOutfit?: OutfitId;
  initialTimeOfDay?: TimeOfDay;
  initialWeatherMode?: WeatherMode;
  initialCrowdLevel?: CrowdLevel;
  initialHeatmap?: boolean;
}

export class SkiEngine {
  private mobilePerf: boolean;
  private renderer: THREE.WebGLRenderer;
  private postFX: AlpinePostFX;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  public terrain: TerrainField;
  public atmosphere: AtmosphereSystem;
  public collisions: CollisionWorld;
  public park: TerrainParkSystem;
  public skiJumps: SkiJumpSystem;
  public resortBuilder: ResortBuilder;
  public character: SkiCharacterRig;
  public physics: SkiPhysics;
  public vfx: SnowVFX;
  public crowd: CrowdSystem;
  public audio: AlpineAudio;
  private ownsAudio = true;
  private resortMeta: ResortRegistryItem | null = null;
  private climateCtx: ResortClimateContext = DEFAULT_ALTAY_CONTEXT;
  private overviewCamPos = new THREE.Vector3(-680, 960, -1120);
  private overviewLookPos = new THREE.Vector3(780, 310, 120);
  private overviewShadowCenter = new THREE.Vector3(600, 300, 150);
  private overviewShadowRadius = 2100;
  public challenges: ChallengeSystem;
  private nightPisteLight: THREE.PointLight;
  private nightAheadLight: THREE.PointLight;
  public readonly feedback = new RideFeedback();
  private prevAirborneAudio = false;
  private lastClickTime = 0;
  private mobileFramePhase = 0;
  private activeDragPointerId: number | null = null;
  private lastOverviewPinSig = '';

  public resortData: ResortData | null = null;
  private mode: SimMode = 'overview';
  private cameraMode: CameraMode = 'third';
  private currentRideStyle: RideStyle = 'snowboard';
  private currentStance: StanceMode = 'regular';
  private currentOutfit: OutfitId = 'crimson_pro';
  private selectedTrail: TrailData | null = null;
  private gondolaTrackIndex = 0;
  private activeLiftTrack: AnimatedLiftTrack | null = null;
  private rideT = 0;
  private rideTimeScale: 1 | 2 | 4 | 8 = 1;
  private rideCamView: 'inside' | 'outside' = 'outside';
  private rideYawOffset = 0;
  private ridePitchOffset = 0;
  private currentNearbyLift: NearbyLiftInfo | null = null;
  private currentTimeOfDay: TimeOfDay = 'sunset';
  private currentCrowdLevel: CrowdLevel = 'auto';
  private currentWeatherMode: WeatherMode = 'live';
  private liveWeatherCache: LiveWeatherInfo | null = null;
  private activeWeatherInfo: LiveWeatherInfo | null = null;
  private previewProgress = 0.04;
  private previewFocalMm: 24 | 35 | 50 = 35;
  private previewYawOffset = 0;
  private previewPitchOffset = 0;
  private isDraggingPreview = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private keys: ControlInput = {
    left: false,
    right: false,
    tuck: false,
    brake: false,
    shiftMod: false,
    flipFwd: false,
    flipBack: false,
    jump: false,
    trick: false,
  };
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();

  // Smooth camera transition & velocity-aligned spring cinematography state
  private camPosSmooth = new THREE.Vector3();
  private camLookSmooth = new THREE.Vector3();
  private camRelOffsetSmooth = new THREE.Vector3(0, 1.4, 3.2);
  private chasePosOffsetSmooth = new THREE.Vector3(0, 1.5, 2.8);
  private chaseLookOffsetSmooth = new THREE.Vector3(0, -1.2, -18);
  private camHeadingSmooth = 0;
  private camRollSmooth = 0;
  private pursuitSpeed=0;
  private pursuitSide=0;
  private readonly pursuitVelocity=new THREE.Vector3();
  private lateralLoad=0;
  private slopeLoad=0;
  private skiOrbitYaw = 0;
  private skiOrbitPitch = 0;
  private skiOrbitIdleSec = 99;
  private wardrobeShowcaseSec = 0;
  private camTransitioning = false;
  private inspectingLandmark = false;
  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();
  private tmpFwdBody = new THREE.Vector3();
  private tmpRightBody = new THREE.Vector3();
  private tmpFwdCam = new THREE.Vector3();
  private tmpRightCam = new THREE.Vector3();
  private tmpSlopeFwd = new THREE.Vector3();
  private tmpDesiredPos = new THREE.Vector3();
  private tmpDesiredLook = new THREE.Vector3();
  private tmpDesiredOffset = new THREE.Vector3();
  private tmpDesiredLookOffset = new THREE.Vector3();
  private crowdClearance=0;
  private readonly cameraAnchor = new THREE.Vector3();
  private tmpBehindDir = new THREE.Vector3();

  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private uiEmitAcc = 0;
  private disposed = false;

  // QA / photo-mode state (deterministic captures: freeze the world, optionally pin an arbitrary camera)
  private paused = false;
  private lastTelemetry: SkiTelemetry | null = null;
  private photoCam: { pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null;

  // GPU-baked macro terrain lighting (soft mountain shadows + sky-visibility AO) for the inner DEM and 56 km vista
  private innerLightBaker: TerrainLightBaker;
  private outerLightBaker: TerrainLightBaker;
  private macroLightReady = false;

  public readonly quality: QualityController;
  private aoRequested = true;
  private pendingQualityApply = false;
  private pendingResize = false;
  private readonly debugPerfDom: boolean;

  // Bindings for clean teardown
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;

  constructor(
    private container: HTMLElement,
    private callbacks: EngineCallbacks,
    options?: SkiEngineOptions
  ) {
    this.resortMeta = options?.resortMeta ?? null;
    if (this.resortMeta) {
      this.climateCtx = contextFromRegistry(this.resortMeta);
    }
    if (options?.initialRideStyle) this.currentRideStyle = options.initialRideStyle;
    if (options?.initialStance) this.currentStance = options.initialStance;
    if (options?.initialOutfit) this.currentOutfit = options.initialOutfit;
    if (options?.initialTimeOfDay) this.currentTimeOfDay = options.initialTimeOfDay;
    if (options?.initialWeatherMode) this.currentWeatherMode = options.initialWeatherMode;
    if (options?.initialCrowdLevel) this.currentCrowdLevel = options.initialCrowdLevel;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.mobilePerf = isMobilePerformanceTier();
    this.debugPerfDom = typeof window !== 'undefined' && window.location.search.includes('debug=1');
    this.quality = new QualityController(this.mobilePerf, navigator.hardwareConcurrency,
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, w / h, this.mobilePerf ? 8.0 : 0.25, this.mobilePerf ? 32000 : 36000);
    this.camera.position.copy(this.overviewCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.mobilePerf, // Desktop uses 4x MSAA HalfFloat PostFX; mobile uses native on-chip TBDR hardware MSAA!
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: false,
    });
    this.renderer.setPixelRatio(this.quality.pixelRatio(w, h, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.mobilePerf ? 1.06 : 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    // Three r172 soft PCF reconstructs fractional texels with nine samples.
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Render one shadow map per simulation frame. The AO normals pass must not redraw it.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    // WebGL2 4x MSAA HDR Post-FX on desktop; direct fast-path rendering on mobile GPUs
    this.postFX = new AlpinePostFX(this.renderer, this.scene, this.camera, w, h, this.mobilePerf);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minDistance = 240;
    this.controls.maxDistance = 8800;
    this.controls.target.copy(this.overviewLookPos);
    this.controls.update();

    this.terrain = new TerrainField(this.mobilePerf);
    this.atmosphere = new AtmosphereSystem(this.scene, this.renderer, this.mobilePerf);
    this.terrain.snowDepth=this.atmosphere.snowDepth;
    this.atmosphere.setGeoContext(this.climateCtx.lat, this.climateCtx.peakElevation);

    // Macro terrain light bakers: natural alpine shadow/valley balance (baked ONCE on load/time-change -> 0.00ms/frame!)
    this.innerLightBaker = new TerrainLightBaker(this.renderer, this.mobilePerf
      ? { resolution: 1024, sunSteps: 128, sunGrowth: 1.048, skyAzimuths: 8, skySteps: 32, skyGrowth: 1.14, softness: 11, bias: 1.3, forestShadow: 0.34, treeHeight: 13, aoPower: 1.52, tpiNear: 40, tpiFar: 180, tpiGain: 1.75, tpiAmp: 0.12 }
      : { resolution: 1025, sunSteps: 176, sunGrowth: 1.038, skyAzimuths: 12, skySteps: 44, skyGrowth: 1.1, softness: 12, bias: 1.2, forestShadow: 0.35, treeHeight: 13, aoPower: 1.55, tpiNear: 40, tpiFar: 180, tpiGain: 1.8, tpiAmp: 0.12 });
    this.outerLightBaker = new TerrainLightBaker(this.renderer, this.mobilePerf
      ? { resolution: 320, sunSteps: 96, sunGrowth: 1.07, skyAzimuths: 8, skySteps: 24, skyGrowth: 1.2, softness: 13, bias: 2.8, aoPower: 1.50, tpiNear: 320, tpiFar: 1470, tpiGain: 1.7, tpiAmp: 0.12 }
      : { resolution: 512, sunSteps: 122, sunGrowth: 1.06, skyAzimuths: 10, skySteps: 34, skyGrowth: 1.16, softness: 15, bias: 1.65, aoPower: 1.55, tpiNear: 236, tpiFar: 1450, tpiGain: 1.8, tpiAmp: 0.12 });
    this.collisions = new CollisionWorld();
    this.park = new TerrainParkSystem(this.terrain);
    this.skiJumps = new SkiJumpSystem(this.terrain);
    const samples=this.mobilePerf ? this.renderer.getContext().getContextAttributes()?.antialias===true
      : this.renderer.capabilities.maxSamples>=4;
    this.resortBuilder = new ResortBuilder(this.terrain, this.collisions, this.park, this.mobilePerf,samples);
    if(!this.mobilePerf){
      this.postFX.panes=this.resortBuilder.windowReflections;
      this.postFX.panes.useHistory=true;
    }
    this.character = new SkiCharacterRig();
    this.physics = new SkiPhysics(this.terrain, this.park, this.collisions);
    this.physics.preferredStance = this.currentStance;
    this.vfx = new SnowVFX(this.terrain, this.mobilePerf);
    this.crowd = new CrowdSystem(this.terrain, this.mobilePerf,this.vfx);
    if (options?.sharedAudio) {
      this.audio = options.sharedAudio;
      this.ownsAudio = false;
    } else {
      this.audio = new AlpineAudio();
      this.ownsAudio = true;
    }
    this.audio.onTrackChange = (tid) => this.callbacks.onBgmTrackChange?.(tid);
    this.challenges = new ChallengeSystem(this.terrain);
    if (options?.initialHeatmap) {
      this.terrain.shaderUniforms.uHeatmapOpacity.value = 0.72;
    }

    this.scene.add(this.resortBuilder.group);
    this.scene.add(this.park.group);
    this.scene.add(this.skiJumps.group);
    this.scene.add(this.challenges.group);
    this.scene.add(this.character.container);
    if (!this.mobilePerf) {
      this.character.visor=new VisorView(this.terrain,this.collisions,this.crowd);
      this.terrain.riderShadow = this.postFX.riderShadow = new RiderShadow(this.character, this.atmosphere.sunDir, this.renderer,this.crowd,this.atmosphere.sunLight.shadow);
    }
    this.scene.add(this.vfx.group);
    this.scene.add(this.crowd.group);
    this.character.setVisible(false);

    // Dynamic overhead stadium floodlights for Night Skiing (brightly light rider, skis, fences & gates on-piste; dim off-piste!)
    this.nightPisteLight = new THREE.PointLight(0xfff4de, 0, 88, 1.5);
    this.nightAheadLight = new THREE.PointLight(0xfff0d4, 0, 95, 1.5);
    this.scene.add(this.nightPisteLight, this.nightAheadLight);

    this.onResizeBound = () => {
      if (this.paused || !this.rafId) {
        this.handleResize();
      } else {
        // Defer canvas/FBO resize to the start of the next rAF frame (BEFORE render) so resizing never flashes a black frame!
        this.pendingResize = true;
      }
    };
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
  }

  public async init(): Promise<void> {
    const dataDir = assetUrl(this.resortMeta?.dataDir ?? '/data/resorts/jiangjunshan').replace(/\/$/, '');
    const emitProgress = (percent: number, stage: string, detail: string) => {
      if (this.disposed) return;
      this.callbacks.onProgress?.({ percent, stage, detail });
    };
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    // Pre-download ALL resort data + 22 shared 3D GLB models in a SINGLE parallel wave (zero waterfall + cached across switches!)
    const sharedModelSpecs: [string, string, number][] = [
      ['gondola_pro', assetUrl('/models/gondola_pro.glb?v=2'), 164_000],
      ['chairlift_pro', assetUrl('/models/chairlift_pro.glb'), 56_000],
      ['lift_pylon', assetUrl('/models/lift_pylon.glb?v=2'), 153_000],
      ['lift_terminal', assetUrl('/models/lift_terminal.glb?v=4'), 253_456],
      ['summit_lodge', assetUrl('/models/summit_lodge.glb?v=5'), 782_216],
      ['base_lodge', assetUrl('/models/base_lodge.glb?v=5'), 1_042_336],
      ['resort_chalet', assetUrl('/models/resort_chalet.glb?v=5'), 319_532],
      ['pine_tree', assetUrl('/models/pine_tree.glb'), 105_000],
      ['pine_larch', assetUrl('/models/pine_larch.glb'), 160_000],
      ['snow_cannon', assetUrl('/models/snow_cannon.glb'), 10_000],
      ['snowcat', assetUrl('/models/snowcat.glb'), 38_000],
      ['ski_jump_tower', assetUrl('/models/ski_jump_tower.glb'), 18_000],
      ['park_rail', assetUrl('/models/park_rail.glb'), 9_000],
      ['park_box', assetUrl('/models/park_box.glb'), 6_000],
      ['npc_ski', assetUrl('/models/npc_ski.glb?v=15'), 1_093_712],
      ['npc_snowboard', assetUrl('/models/npc_snowboard.glb?v=15'), 1_040_488],
    ];

    const byteEntries: Record<string, number> = {
      terrain_meta: 400,
      heightmap: 2_100_000,
      terrain_splat: 860_000,
      resort_data: 95_000,
      city_data: 185_000,
      skier_pro: 1_550_000,
      snowboarder_pro: 1_450_000,
      snowboard_pro: 75_000,
      freeride_pack: 2_101_716,
    };
    for (const [key, , est] of sharedModelSpecs) {
      byteEntries[key] = est;
    }

    const tracker = new ParallelProgressTracker(byteEntries, (loaded, total, doneCount, totalCount) => {
      const ratio = Math.min(1, loaded / total);
      const pct = Math.min(68, Math.max(4, Math.round(4 + ratio * 64)));
      let stage = '正在并行下载卫星高程 DEM 与雪道贴图';
      if (ratio > 0.4 && ratio <= 0.8) {
        stage = '正在加载 3D 滑手、缆车与雪场建筑模型';
      } else if (ratio > 0.8) {
        stage = '正在解析 3D 模型与远景群山高程';
      }
      emitProgress(pct, stage, `${formatBytesMB(loaded)} / ${formatBytesMB(total)} · 资源 ${doneCount}/${totalCount}`);
    });

    emitProgress(4, '正在连接雪场数据与 3D 资源', '初始化卫星 DEM 与模型并发加载');

    // Kick off ResortBuilder / Park / Crowd GLB downloads immediately in parallel!
    const prefetchSharedModels = Promise.all(
      sharedModelSpecs.map(([key, url, est]) =>
        fetchCachedArrayBuffer(url, est, tracker.makeReporter(key)).catch(() => null)
      )
    );

    const [, resortData, cityData, localWays, facilitiesData] = await Promise.all([
      this.terrain.load(dataDir, {
        onMeta: tracker.makeReporter('terrain_meta'),
        onHeightmap: tracker.makeReporter('heightmap'),
        onSplat: tracker.makeReporter('terrain_splat'),
      }),
      fetchJsonWithProgress<ResortData>(`${dataDir}/resort_data.json?v=jl3`, 95_000, tracker.makeReporter('resort_data')),
      fetchJsonWithProgress<CityData>(`${dataDir}/city_data.json`, 185_000, tracker.makeReporter('city_data')),
      (this.resortMeta?.id??'jiangjunshan')==='jiangjunshan'
        ? fetch(`${dataDir}/valley_streets.json`).then(r=>r.ok?r.json() as Promise<Pick<CityData,'roads'>>:undefined)
          .catch(()=>undefined) : undefined,
      fetch(`${dataDir}/facilities.json`)
        .then((r) => (r.ok ? (r.json() as Promise<ResortFacilitiesData>) : null))
        .catch(() => null),
      this.character.load((key, loaded, total) => tracker.makeReporter(key)(loaded, total)),
      this.atmosphere.loadRealOuterVista(dataDir, this.terrain.rockRelief,this.terrain.scree,this.terrain.winterCover.texture),
      prefetchSharedModels,
    ]);
    if (this.disposed) return;

    tracker.emit(true);
    emitProgress(72, '正在计算实景压雪雪道与高程网格', `${resortData.trails.length} 条雪道 · ${resortData.lifts.length} 条索道`);
    await yieldFrame();
    if (this.disposed) return;

    if(localWays?.roads){
      for(const road of localWays.roads){
        for(const p of road.pts)p[1]=this.terrain.getHeight(p[0],p[2]);
        cityData.roads.push(road);
      }
    }
    this.resortData = resortData;
    const resortId = this.resortMeta?.id ?? 'jiangjunshan';
    const shortName = this.resortMeta?.shortName ?? resortData.resort.name;
    this.atmosphere.setGeoContext(
      this.resortMeta?.lat ?? this.climateCtx.lat ?? 47.83,
      this.resortMeta?.peakElevation ?? resortData.resort.peakElevation ?? 1325,
      this.resortMeta?.lon ?? this.climateCtx.lon ?? 88.14
    );
    this.challenges.setDefinitions(buildChallengesForResort(resortId, shortName, resortData.trails));

    // Grade real cross-slope ski piste beds & subtle snowcat shoulder berms into terrain BEFORE placing kickers & fences!
    this.terrain.gradeTrails(resortData.trails);
    // ResortBuilder mounts the tiled render mesh after the park has finished grading.

    emitProgress(80, '正在构建地形公园、U型池与跳台群', '对齐雪面高程与起跳台曲线');
    await yieldFrame();
    if (this.disposed) return;

    // Build physical Terrain Park & Backcountry tabletops FIRST, and hook exact world-height override (ZERO clipping!)
    await this.park.build(resortData.trails);
    if (this.disposed) return;
    this.terrain.setHeightOverride((x, z, baseH) => this.park.getWorldHeight(x, z, baseH),
      (x,z,r)=>this.park.intersects(x,z,r));

    // Build authentic Olympic elevated high-tower Ski Jumping Hills (K95 / K70 / K37 / K18) with rideable in-runs & FIS landing lines!
    this.skiJumps.build(resortData.trails);
    this.atmosphere.joinTerrain(this.terrain.mesh.geometry);
    this.physics.setSkiJumpSystem(this.skiJumps);

    emitProgress(88, '正在装配缆车索道、雪具大厅与 AI 滑手', '构建雪道护栏、森林与山顶地标');
    await yieldFrame();
    if (this.disposed) return;

    const litByLabel = this.resortMeta?.litBy
      ? `LIT BY @${this.resortMeta.litBy.name || this.resortMeta.litBy.github}`
      : undefined;
    await Promise.all([
      this.resortBuilder.buildAll(resortData, cityData, litByLabel, facilitiesData),
      this.crowd.init(resortData.trails, resortData.lifts, resortData.landmarks,this.character.fabricRelief),
    ]);
    if (this.disposed) return;

    emitProgress(96, '正在初始化太阳大气光照与实时气象', '编译着雪面色器并烘焙首帧阴影');
    await yieldFrame();
    if (this.disposed) return;

    // Bake mountain-scale soft sun shadows + sky-visibility AO from the real DEMs (inner 8.4 km + 56 km vista)
    this.initMacroTerrainLight();
    // Every lit material (terrain, forest, rocks, lodges, lifts, park, rider, NPCs) joins the baked lighting
    applyTerrainLightingToObject(this.scene);
    if(this.mobilePerf)this.character.detail.mobileShadows(this.character.trickGroup,this.atmosphere.sunLight.shadow);
    this.postFX.riderShadow?.attachReceivers();
    // Glossy materials (lenses, glass, chrome, helmet shells) keep crisp sky reflections
    registerGlossyMaterials(this.scene);

    this.physics.setResortName(shortName);
    this.physics.setTrails(resortData.trails, resortData.lifts);
    this.crowd.setObstacles(this.collisions);
    this.physics.setCrowdCollider((p, v, ah) => this.crowd.resolvePlayerCollision(p, v, ah));
    this.character.setStyle(this.currentRideStyle);
    this.character.applyOutfit(this.currentOutfit);
    this.physics.style = this.currentRideStyle;

    // Compute dynamic panoramic overview camera framing for ANY ski mountain in China
    this.computeOverviewFraming(resortId, resortData);
    this.camera.position.copy(this.overviewCamPos);
    this.controls.target.copy(this.overviewLookPos);
    this.controls.update();

    // Sync initial atmosphere uniforms
    this.setTimeOfDay(this.currentTimeOfDay);
    this.applyQuality();
    this.resortBuilder.setForestShadowCast(false);
    this.atmosphere.focusShadowOn(this.overviewShadowCenter, this.overviewShadowRadius);

    // Default highlight signature trail
    const defaultTrail =
      resortData.trails.find((t) => t.name === '金光大道') ||
      resortData.trails.find((t) => t.featured) ||
      resortData.trails[0];
    this.selectedTrail = defaultTrail;
    this.resortBuilder.highlightTrail(null, true);

    // Fetch real-time resort weather (Temp, %RH, hPa, Snow Quality) via Open-Meteo
    this.refreshWeatherAndCrowd();
    fetchResortLiveWeather(this.climateCtx).then((wx) => {
      if (this.disposed) return;
      this.liveWeatherCache = wx;
      this.refreshWeatherAndCrowd();
    });

    this.renderer.shadowMap.needsUpdate = true;
    this.lastOverviewPinSig = '';
    // Idempotent safety net: catch any material created after the initial patch pass (challenge gates, etc.)
    applyTerrainLightingToObject(this.scene);
    // Precompile shaders while the loading screen is still up when parallel compilation is supported.
    // On desktop, compile against the exact MSAA HalfFloat PostFX target so mid-run skiing never freezes 100-300ms on first draw!
    if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
      emitProgress(99, '正在准备雪场材质', '预编译雪道、建筑与索道的着色器');
      const prevCharVis = this.character.container.visible;
      this.character.container.visible = true;
      const targets: THREE.Object3D[] = [
        this.resortBuilder.group,
        this.crowd.riders,
        this.park.group,
        this.skiJumps.group,
        this.character.container,
      ];
      if (this.mobilePerf) {
        for (const obj of targets) this.renderer.compile(obj, this.camera, this.scene);
      } else {
        this.postFX.precompile(targets);
      }
      this.character.container.visible = prevCharVis;
      await yieldFrame();
      if (this.disposed) return;
    }
    emitProgress(100, '雪场实景加载完成', `${shortName} · 准备进入沙盘`);
    this.callbacks.onLoaded(resortData);
    this.clock.start();
    this.animate();
  }

  private computeOverviewFraming(resortId: string, resortData: ResortData): void {
    if (resortId === 'jiangjunshan') {
      this.overviewLookPos.set(780, 310, 120);
      this.overviewCamPos.set(-680, 960, -1120);
      this.overviewShadowCenter.set(600, 300, 150);
      this.overviewShadowRadius = 2100;
      return;
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let sumX = 0, sumY = 0, sumZ = 0, ptCount = 0;
    let downX = 0, downZ = 0;
    for (const tr of resortData.trails) {
      if (tr.points.length < 2) continue;
      const pStart = tr.points[0];
      const pEnd = tr.points[tr.points.length - 1];
      downX += pEnd[0] - pStart[0];
      downZ += pEnd[2] - pStart[2];
      for (const p of tr.points) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[2] < minZ) minZ = p[2];
        if (p[2] > maxZ) maxZ = p[2];
        sumX += p[0];
        sumY += p[1];
        sumZ += p[2];
        ptCount++;
      }
    }
    if (ptCount === 0) return;
    const cx = sumX / ptCount;
    const cy = sumY / ptCount;
    const cz = sumZ / ptCount;
    const span = Math.max(1400, Math.hypot(maxX - minX, maxZ - minZ));
    const dLen = Math.hypot(downX, downZ);
    const vx = dLen > 10 ? downX / dLen : -0.65;
    const vz = dLen > 10 ? downZ / dLen : -0.76;
    const sideX = -vz;
    const sideZ = vx;
    const camDist = THREE.MathUtils.clamp(span * 0.62, 1350, 3900);
    const camLift = THREE.MathUtils.clamp(span * 0.30, 560, 1550);
    const halfWorld = this.terrain.meta.worldSize * 0.46;
    const camX = THREE.MathUtils.clamp(cx + vx * camDist + sideX * camDist * 0.28, -halfWorld, halfWorld);
    const camZ = THREE.MathUtils.clamp(cz + vz * camDist + sideZ * camDist * 0.28, -halfWorld, halfWorld);
    const groundAtCam = this.terrain.getBaseHeight(camX, camZ);
    const camY = Math.max(cy + camLift, groundAtCam + 380);

    this.overviewLookPos.set(cx, cy + 40, cz);
    this.overviewCamPos.set(camX, camY, camZ);
    this.overviewShadowCenter.set(cx, cy, cz);
    this.overviewShadowRadius = THREE.MathUtils.clamp(span * 0.65, 1800, 4200);
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.currentTimeOfDay = tod;
    this.atmosphere.applyPreset(tod);
    this.rebakeMacroSunLight();
    this.terrain.shaderUniforms.uNightFactor.value = this.atmosphere.nightFactor;
    this.terrain.shaderUniforms.uSunDir.value.copy(this.atmosphere.sunDir);
    this.terrain.shaderUniforms.uSunColor.value.copy(this.atmosphere.sunColor);
    this.resortBuilder.setNightFactor(this.atmosphere.nightFactor);
    this.skiJumps.setNightFactor(this.atmosphere.nightFactor);

    // Bloom thresholds must sit ABOVE sunlit-snow radiance (~1.3-2.0 HDR), otherwise the whole piste blooms
    // and the frame turns into white fog. Only real highlights (sparkles, sun glints, lamps, hot sky) bloom.
    if (tod === 'sunset') {
      this.postFX.configureMood(0.20, 1.75, this.atmosphere.sunColor, this.atmosphere.nightFactor);
      this.vfx.setTint(0xffdfbf, this.atmosphere.sunDir, this.atmosphere.sunColor, this.atmosphere.nightFactor);
    } else if (tod === 'night') {
      this.postFX.configureMood(0.32, 0.85, this.atmosphere.sunColor, this.atmosphere.nightFactor);
      this.vfx.setTint(0xc8dcff, this.atmosphere.sunDir, this.atmosphere.sunColor, this.atmosphere.nightFactor);
    } else {
      this.postFX.configureMood(0.12, 2.6, this.atmosphere.sunColor, this.atmosphere.nightFactor);
      this.vfx.setTint(0xffffff, this.atmosphere.sunDir, this.atmosphere.sunColor, this.atmosphere.nightFactor);
    }
    this.refreshWeatherAndCrowd();
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setHeatmap(enabled: boolean): void {
    this.terrain.shaderUniforms.uHeatmapOpacity.value = enabled ? 0.72 : 0.0;
  }

  // ---------------------------------------------------------------------------------------------
  // GPU-baked macro terrain lighting
  // ---------------------------------------------------------------------------------------------

  /**
   * Bake soft mountain-scale sun shadows + sky-visibility AO from the real DEMs, once, right after load.
   * Every lit material in the scene then samples these two masks by world XZ (see TerrainLighting.ts).
   */
  private initMacroTerrainLight(): void {
    const inner = this.terrain.getHeightFieldSource();
    this.innerLightBaker.setSplat(this.terrain.splatTexture);
    this.innerLightBaker.setDistrict(this.terrain.district);
    this.innerLightBaker.setHeightField(inner);
    this.innerLightBaker.bakeSky();
    this.innerLightBaker.bakeSun(this.atmosphere.sunDir);

    terrainLightUniforms.uTlHeight.value = this.innerLightBaker.heightTexture;
    terrainLightUniforms.uTlSunVis.value = this.innerLightBaker.sunTexture;
    terrainLightUniforms.uTlSkyVis.value = this.innerLightBaker.skyTexture;
    terrainLightUniforms.uTlBounds.value.set(inner.minX, inner.minZ, inner.worldSize, inner.worldSize);

    const outer = this.atmosphere.getOuterHeightFieldSource();
    if (outer) {
      this.outerLightBaker.setHeightField(outer);
      this.outerLightBaker.bakeSky();
      this.outerLightBaker.bakeSun(this.atmosphere.sunDir);
      this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture, this.outerLightBaker.skyTexture);
    }
    this.macroLightReady = true;
  }

  /** Re-bake only the sun masks (cheap) when the time of day changes. */
  private rebakeMacroSunLight(): void {
    if (!this.macroLightReady) return;
    this.innerLightBaker.bakeSun(this.atmosphere.sunDir);
    const outer = this.atmosphere.getOuterHeightFieldSource();
    if (outer) {
      this.outerLightBaker.bakeSun(this.atmosphere.sunDir);
      this.atmosphere.setOuterLightTextures(this.outerLightBaker.sunTexture, this.outerLightBaker.skyTexture);
    }
  }

  /** QA toggle: 0 disables the baked sun/AO terms so the effect can be A/B compared in place. */
  public setMacroLightStrength(sun: number, ao: number): void {
    terrainLightUniforms.uTlSunStrength.value = sun;
    terrainLightUniforms.uTlAoStrength.value = ao;
    this.atmosphere.setOuterLightStrength(Math.min(sun, ao));
  }

  /** QA: 0 = normal shading, 1 = sun-visibility mask, 2 = ambient factor, 3 = topographic exposure, 4 = raw sky visibility. */
  public setMacroLightDebug(mode: 0 | 1 | 2 | 3 | 4): void {
    terrainLightUniforms.uTlDebug.value = mode;
  }

  /** QA / quality: toggle ground-truth ambient occlusion (and its intensity / resolution scale). */
  public setAmbientOcclusion(enabled: boolean, intensity = 0.24, resolutionScale = 0.5): void {
    this.aoRequested = enabled;
    this.postFX.setAmbientOcclusion(enabled && this.quality.ao, intensity, Math.min(resolutionScale, this.quality.aoScale));
  }

  /** QA: switch the HDR tone-mapping operator ('agx' | 'aces' | 'neutral') to compare snow highlight roll-off. */
  public setToneMappingMode(mode: 'agx' | 'aces' | 'neutral'): void {
    const map = {
      agx: THREE.AgXToneMapping,
      aces: THREE.ACESFilmicToneMapping,
      neutral: THREE.NeutralToneMapping,
    } as const;
    this.renderer.toneMapping = map[mode];
  }

  /** QA: live display-referred grading controls. */
  public setGrading(params: { contrast?: number; saturation?: number; vignette?: number; grain?: number }): void {
    this.postFX.setGrading(params);
  }

  /** QA: override the tone-mapping exposure (normally driven by the time-of-day preset). */
  public setExposure(exposure: number): void {
    this.renderer.toneMappingExposure = exposure;
  }

  /** QA / calibration: scale the terrain albedo (snow is authored at ~0.95 and normally scaled down). */
  public setSnowAlbedoScale(scale: number): void {
    this.terrain.shaderUniforms.uAlbedoScale.value = scale;
  }

  /** QA / calibration: scale the three light sources independently to balance the light budget. */
  public setLightBudget(params: { sun?: number; hemi?: number; env?: number }): void {
    if (params.sun !== undefined) this.atmosphere.sunLight.intensity = params.sun;
    if (params.hemi !== undefined) this.atmosphere.hemiLight.intensity = params.hemi;
    if (params.env !== undefined) this.scene.environmentIntensity = params.env;
  }

  public setCrowdLevel(level: CrowdLevel): void {
    this.currentCrowdLevel = level;
    this.refreshWeatherAndCrowd();
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.currentWeatherMode = mode;
    this.refreshWeatherAndCrowd();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private refreshWeatherAndCrowd(): void {
    const baseLive: LiveWeatherInfo = this.liveWeatherCache || buildFallbackWeather(this.climateCtx);
    const wx = resolveWeatherPreset(this.currentWeatherMode, baseLive);
    this.activeWeatherInfo = wx;

    this.atmosphere.applyWeather(wx);
    this.vfx.setWeather(wx);

    // Subtle real weather physics: fresh heavy snow adds powder drag; ridge wind nudges airborne trajectory
    const windRad = THREE.MathUtils.degToRad(wx.windDirDeg);
    const windMs = wx.windKmh / 3.6;
    const snowDrag = wx.condition === 'heavy_snow' ? 0.09 : wx.condition === 'light_snow' ? 0.025 : 0;
    this.physics.setWeatherParams(snowDrag, -Math.sin(windRad) * windMs, -Math.cos(windRad) * windMs);

    const report = computeResortCrowdReport(this.currentCrowdLevel, this.currentTimeOfDay, wx, this.climateCtx);
    this.crowd.setDynamicCounts(report.renderActiveNpcs, report.renderPrepNpcs);

    this.callbacks.onWeatherUpdate?.(wx);
    this.callbacks.onCrowdReportUpdate?.(report);
  }

  public setRideStyle(style: RideStyle): void {
    const changed = this.currentRideStyle !== style;
    this.currentRideStyle = style;
    this.character.setStyle(style);
    this.physics.style = style;
    this.physics.preferredStance = this.currentStance;
    if (changed) {
      this.physics.ridingSwitch = false;
      this.vfx.breakTrack();
      this.callbacks.onRideStyleChange?.(style);
    }
  }

  public getRideStyle(): RideStyle {
    return this.currentRideStyle;
  }

  public setPreferredStance(stance: StanceMode): void {
    this.currentStance = stance;
    this.physics.preferredStance = stance;
    this.physics.ridingSwitch = false;
    this.callbacks.onStanceChange?.(stance);
  }

  public toggleStance(): void {
    if (this.currentRideStyle === 'snowboard') {
      const effective: StanceMode = this.physics.ridingSwitch
        ? this.physics.preferredStance === 'regular'
          ? 'goofy'
          : 'regular'
        : this.physics.preferredStance;
      const next: StanceMode = effective === 'regular' ? 'goofy' : 'regular';
      this.setPreferredStance(next);
    } else {
      // Skis: toggle Forward ↔ Switch (倒滑) on the fly!
      this.physics.ridingSwitch = !this.physics.ridingSwitch;
    }
  }

  public setOutfit(outfit: OutfitId, triggerShowcase = false): void {
    this.currentOutfit = outfit;
    this.character.applyOutfit(outfit);
    if (triggerShowcase && this.mode === 'ski' && this.cameraMode === 'third') {
      this.wardrobeShowcaseSec = 2.8;
    }
    this.callbacks.onOutfitChange?.(outfit);
  }

  public cycleOutfit(): void {
    const idx = OUTFIT_PRESETS.findIndex((o) => o.id === this.currentOutfit);
    const next = OUTFIT_PRESETS[(idx + 1) % OUTFIT_PRESETS.length];
    this.setOutfit(next.id, true);
  }

  public setTechnique(tech: TechniqueMode): void {
    this.physics.technique = tech;
    this.callbacks.onTechniqueChange?.(tech);
  }

  /**
   * Mobile-only dynamic near/far depth-buffer precision optimizer:
   * Raises `camera.near` from 0.25m to 0.85m in 3rd-person ski/lift/preview and 8.0m in overview
   * (boosting 150m–1200m mid/base Z-buffer precision 3.4×–32× to eliminate Z-fighting flicker),
   * while keeping `far = 32000` so the 56 km vista & 22.5 km sunset/cloud domes never clip.
   * Desktop `near/far` remains 100% untouched.
   */
  private syncMobileCameraClipPlanes(): void {
    if (!this.mobilePerf) return;
    let targetNear = 0.85;
    const targetFar = 32000;
    if (this.mode === 'overview') {
      targetNear = 8.0;
    } else if (this.mode === 'ski' && this.cameraMode === 'first') {
      targetNear = 0.28;
    }
    if (Math.abs(this.camera.near - targetNear) > 1e-3 || Math.abs(this.camera.far - targetFar) > 1) {
      this.camera.near = targetNear;
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }
  }

  public setCameraMode(cm: CameraMode): void {
    this.crowdClearance=0;
    this.cameraMode = cm;
    if (cm === 'filmer') {
      this.skiOrbitYaw = 0;
      this.skiOrbitPitch = 0;
      const fwd = new THREE.Vector3(-Math.sin(this.physics.headingRad), 0, -Math.cos(this.physics.headingRad));
      const right = new THREE.Vector3(Math.cos(this.physics.headingRad), 0, -Math.sin(this.physics.headingRad));
      this.camRelOffsetSmooth.set(
        fwd.x * 2.45 + right.x * 1.75,
        1.24,
        fwd.z * 2.45 + right.z * 1.75
      );
    } else if (cm === 'third') {
      const fwd = new THREE.Vector3(-Math.sin(this.physics.headingRad), 0, -Math.cos(this.physics.headingRad));
      this.pursuitSpeed=0;
      this.pursuitSide=0;
      this.lateralLoad=this.slopeLoad=0;
      this.pursuitVelocity.copy(this.physics.vel);
      this.chasePosOffsetSmooth.set(-fwd.x * 3.35, 1.52, -fwd.z * 3.35);
      this.chaseLookOffsetSmooth.set(fwd.x * 20, -1.5, fwd.z * 20);
    }
    if (this.mode === 'ski') {
      this.character.setVisible(true);
      this.character.setFirstPersonMode(cm === 'first');
    }
    this.syncMobileCameraClipPlanes();
    this.callbacks.onCameraModeChange?.(cm);
  }

  // ---------------------------------------------------------------------------------------------
  // QA / Photo-mode API (used by automated visual-diff captures and by players who want a freeze-frame)
  // ---------------------------------------------------------------------------------------------

  /** Freeze the whole world simulation (physics, crowd, lifts, clouds, particles); camera orbit stays live. */
  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.renderer.info.autoReset = true;
      this.clock.getDelta(); // avoid a large dt spike on resume
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  /** Pin the camera to an absolute world-space viewpoint (meters, local tangent plane, +Y up). */
  public setPhotoCamera(px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov = 50): void {
    const pos=new THREE.Vector3(px,py,pz),look=new THREE.Vector3(lx,ly,lz);
    // An uphill portrait can place the camera below the slope even when
    // it is above the rider. Keep the near-plane corners clear as well.
    const halfHeight=Math.tan(fov*Math.PI/360)*this.camera.near;
    const margin=Math.max(.42,halfHeight*Math.hypot(1,this.camera.aspect)+.19);
    if(!this.collisions.inBuilding(lx,lz,.35) && pos.distanceToSquared(look)<18*18)
      this.collisions.clipCamera(look,pos);
    pos.y=Math.max(pos.y,this.terrain.getHeight(pos.x,pos.z)+margin);
    this.photoCam={pos,look,fov};
  }

  public clearPhotoCamera(): void {
    this.photoCam = null;
  }

  /** Pin the camera relative to the rider (meters in rider-local space: +forward, +right, +up). */
  public setPhotoCameraRelative(forward: number, right: number, up: number, lookUp = 1.0, fov = 50): void {
    const h = this.physics.headingRad;
    const fwdX = -Math.sin(h);
    const fwdZ = -Math.cos(h);
    const rgtX = Math.cos(h);
    const rgtZ = -Math.sin(h);
    const p = this.physics.pos;
    this.setPhotoCamera(
      p.x + fwdX * forward + rgtX * right,
      p.y + up,
      p.z + fwdZ * forward + rgtZ * right,
      p.x,
      p.y + lookUp,
      p.z,
      fov
    );
  }

  private applyPhotoCamera(): void {
    if (!this.photoCam) return;
    this.camera.position.copy(this.photoCam.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.photoCam.look);
    const extent = THREE.MathUtils.clamp(this.photoCam.pos.distanceTo(this.photoCam.look)*1.7,this.mobilePerf?56:86,1600);
    this.atmosphere.focusShadowOn(this.photoCam.look,extent,true);
    this.renderer.shadowMap.needsUpdate = true;
    if (Math.abs(this.camera.fov - this.photoCam.fov) > 0.01) {
      this.camera.fov = this.photoCam.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Compact render statistics for QA dashboards (draw calls / triangles / textures / frame ms). */
  public getRenderStats(): { calls: number; triangles: number; geometries: number; textures: number; programs: number } {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
    };
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setBgmTrack(trackId: BgmTrackId): void {
    this.audio.unlock();
    this.audio.setBgmTrack(trackId);
  }

  public cycleBgmTrack(): BgmTrackId {
    this.audio.unlock();
    return this.audio.cycleBgmTrack();
  }

  public setAutoCruise(active: boolean): void {
    this.physics.autoCruise = active;
    this.callbacks.onAutoCruiseChange(active);
  }

  public selectTrail(trail: TrailData, focusCamera = true): void {
    this.selectedTrail = trail;
    if (this.mode === 'overview') {
      this.nightPisteLight.intensity = 0;
      this.nightAheadLight.intensity = 0;
      this.resortBuilder.highlightTrail(trail.id, true);
      if (focusCamera && trail.points.length >= 2) {
        this.inspectingLandmark = false;
        this.controls.minDistance=240;
        this.atmosphere.focusShadowOn(this.overviewShadowCenter,this.overviewShadowRadius);
        this.renderer.shadowMap.needsUpdate=true;
        const mid = trail.points[Math.floor(trail.points.length * 0.4)];
        const start = trail.points[0];
        this.camTargetLook.set(mid[0], mid[1], mid[2]);
        // Position camera slightly downhill & elevated to frame the entire run + mountain backdrop
        const end = trail.points[trail.points.length - 1];
        const dx = end[0] - start[0];
        const dz = end[2] - start[2];
        const len = Math.max(100, Math.hypot(dx, dz));
        const nx = dx / len;
        const nz = dz / len;
        this.camTargetPos.set(
          mid[0] + nx * 900 - nz * 620,
          Math.max(start[1] + 420, mid[1] + 580),
          mid[2] + nz * 900 + nx * 620
        );
        this.camTransitioning = true;
      }
    } else if (this.mode === 'preview') {
      this.enterPreviewMode(trail, 0.04);
    } else if (this.mode === 'ski') {
      this.startSkiing(trail, 0.02);
    }
  }

  public focusLandmark([,,x,z,h,dx,dy,dz]:import('./LandmarkViews').LandmarkView):void {
    if (this.mode !== 'overview') return;
    this.camTransitioning=false;
    this.inspectingLandmark = true;
    this.controls.minDistance=14;
    const y=this.terrain.getBaseHeight(x,z)+h;
    this.resortBuilder.highlightTrail(null,false);
    this.controls.target.set(x,y,z);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(dx,dy,dz));
    this.camera.position.y=Math.max(this.camera.position.y,
      this.terrain.getBaseHeight(this.camera.position.x,this.camera.position.z)+5);
    this.controls.update();
    this.atmosphere.focusShadowOn(this.controls.target,Math.max(55,Math.hypot(dx,dz)),true);
    this.renderer.shadowMap.needsUpdate=true;
  }

  public enterOverviewMode(): void {
    this.inspectingLandmark = false;
    this.controls.minDistance=240;
    this.mode = 'overview';
    this.challenges.stop();
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
    this.controls.enabled = true;
    this.character.setVisible(false);
    this.resortBuilder.highlightTrail(this.selectedTrail?.id ?? null, true);
    this.resortBuilder.setForestShadowCast(false);
    this.camera.fov = 55;
    this.syncMobileCameraClipPlanes();
    this.camera.updateProjectionMatrix();
    this.atmosphere.focusShadowOn(this.overviewShadowCenter, this.overviewShadowRadius);
    if (this.mobilePerf) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Smooth zoom out to scenic mountain overview
    this.camTargetLook.copy(this.overviewLookPos);
    this.camTargetPos.copy(this.overviewCamPos);
    this.camTransitioning = true;
  }

  /** Board ANY of the 15 Jiangjunshan lifts (Express Gondola 6.0m/s, Mid Gondola/Chair 5.0m/s, Fixed Chair 2.3m/s, Magic Carpet 0.85m/s) from base to summit! */
  public boardLift(liftId?: string): void {
    this.audio.unlock();
    const all = this.resortBuilder.animatedLifts;
    if (all.length === 0) return;

    let idx = 0;
    if (liftId) {
      const found = all.findIndex((t) => t.lift.id === liftId);
      idx = found >= 0 ? found : 0;
    } else {
      idx = (this.gondolaTrackIndex + 1) % all.length;
    }
    this.gondolaTrackIndex = idx;
    const track = all[idx];
    this.activeLiftTrack = track;
    this.rideT = track.isMagicCarpet ? 0.01 : 0.018; // Start cleanly at the open base station exit (zero roof clipping!)
    this.rideTimeScale = 1;
    this.rideCamView = track.isMagicCarpet ? 'inside' : 'outside';
    this.rideYawOffset = 0;
    this.ridePitchOffset = 0;
    this.currentNearbyLift = null;
    this.callbacks.onNearbyLiftChange?.(null);

    this.mode = 'gondola';
    this.challenges.stop();
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
    this.controls.enabled = false;
    this.camTransitioning = false;
    this.character.setVisible(false);
    this.resortBuilder.highlightTrail(null, false);
    this.resortBuilder.setForestShadowCast(true);
    this.camera.fov = track.isMagicCarpet ? 64 : 60;
    this.syncMobileCameraClipPlanes();
    this.camera.updateProjectionMatrix();

    // Snap camera immediately to base boarding station so transition is crisp
    const startPt = track.curveUp.getPointAt(this.rideT);
    const startTan = track.curveUp.getTangentAt(this.rideT);
    const side = new THREE.Vector3(-startTan.z, 0, startTan.x).normalize();
    if (this.rideCamView === 'outside') {
      this.camPosSmooth.copy(startPt).addScaledVector(startTan, -10.0).addScaledVector(side, 5.2).add(new THREE.Vector3(0, -1.2, 0));
      this.camLookSmooth.copy(startPt).addScaledVector(startTan, 20).add(new THREE.Vector3(0, -2.5, 0));
    } else {
      this.camPosSmooth.copy(startPt).add(new THREE.Vector3(0, track.isMagicCarpet ? 1.55 : -1.9, 0));
      this.camLookSmooth.copy(startPt).addScaledVector(startTan, 24);
    }
    this.camera.position.copy(this.camPosSmooth);
    this.camera.lookAt(this.camLookSmooth);
    this.callbacks.onModeAutoChange?.('gondola');
    this.emitLiftRideStatus(track, track.detachable ? 1.4 : track.speed);
  }

  /** Backward-compatible entry: cycle or jump to a specific lift by index */
  public enterGondolaMode(liftIndex?: number): void {
    const all = this.resortBuilder.animatedLifts;
    if (all.length === 0) return;
    if (liftIndex !== undefined) {
      const target = all[liftIndex % all.length];
      this.boardLift(target.lift.id);
    } else {
      // Cycle through all lifts starting with Gondola #3 first
      const nextIdx = this.activeLiftTrack ? (this.gondolaTrackIndex + 1) % all.length : 0;
      this.boardLift(all[nextIdx].lift.id);
    }
  }

  public setLiftTimeScale(scale: 1 | 2 | 4 | 8): void {
    this.rideTimeScale = scale;
    if (this.activeLiftTrack && this.mode === 'gondola') {
      this.emitLiftRideStatus(this.activeLiftTrack, this.computeCurrentLiftSpeed(this.activeLiftTrack, this.rideT));
    }
  }

  public setLiftCamView(view: 'inside' | 'outside'): void {
    this.rideCamView = view;
    this.rideYawOffset = 0;
    this.ridePitchOffset = 0;
    if (this.activeLiftTrack && this.mode === 'gondola') {
      this.emitLiftRideStatus(this.activeLiftTrack, this.computeCurrentLiftSpeed(this.activeLiftTrack, this.rideT));
    }
  }

  /** Dismount cleanly at the current lift's summit station and immediately ski downhill! */
  public dismountLiftAtSummit(): void {
    const track = this.activeLiftTrack;
    this.activeLiftTrack = null;
    this.callbacks.onLiftRideUpdate?.({
      active: false,
      liftId: '',
      name: '',
      category: 'express_gondola',
      categoryLabel: '',
      nominalSpeedMs: 0,
      currentSpeedMs: 0,
      timeScale: 1,
      progress: 0,
      elevationM: 0,
      baseElev: 0,
      topElev: 0,
      remainingSec: 0,
      camView: 'outside',
    });

    if (track && this.resortData) {
      // Find the closest ski trail starting near this lift's summit unloading plaza!
      let bestTrail: TrailData | null = null;
      let bestDist = 170;
      for (const tr of this.resortData.trails) {
        if (tr.points.length < 3) continue;
        const p0 = tr.points[0];
        const d = Math.hypot(p0[0] - track.topPos.x, p0[2] - track.topPos.z);
        if (d < bestDist) {
          bestDist = d;
          bestTrail = tr;
        }
      }
      if (bestTrail) {
        this.callbacks.onModeAutoChange?.('ski');
        this.startSkiing(bestTrail, 0.02, false);
        return;
      }
      // Otherwise spawn cleanly just outside the summit unloading platform facing downhill!
      const topTan = track.curveUp.getTangentAt(0.98);
      const exitX = track.topPos.x + topTan.x * 16;
      const exitZ = track.topPos.z + topTan.z * 16;
      this.callbacks.onModeAutoChange?.('ski');
      this.dropInAtWorldPoint(exitX, exitZ);
      return;
    }

    this.callbacks.onModeAutoChange?.('ski');
    this.startSkiing(this.selectedTrail || undefined, 0.02, false);
  }

  private computeCurrentLiftSpeed(track: AnimatedLiftTrack, t: number): number {
    if (!track.detachable) return track.speed;
    // Authentic Doppelmayr detachable grip acceleration out of base station & deceleration into summit station!
    const stationRamp = 0.032;
    const minSpeed = 1.4;
    if (t < stationRamp) {
      return THREE.MathUtils.lerp(minSpeed, track.speed, THREE.MathUtils.smoothstep(t, 0, stationRamp));
    }
    if (t > 1 - stationRamp) {
      return THREE.MathUtils.lerp(track.speed, minSpeed, THREE.MathUtils.smoothstep(t, 1 - stationRamp, 1));
    }
    return track.speed;
  }

  private emitLiftRideStatus(track: AnimatedLiftTrack, currentSpeedMs: number): void {
    const pt = track.curveUp.getPointAt(THREE.MathUtils.clamp(this.rideT, 0, 1));
    const elevM = Math.round(pt.y + this.terrain.meta.baseElev);
    const remainingDist = Math.max(0, (1 - this.rideT) * track.length);
    const remainingSec = Math.round(remainingDist / Math.max(0.5, track.speed));
    this.callbacks.onLiftRideUpdate?.({
      active: true,
      liftId: track.lift.id,
      name: track.lift.name,
      category: track.category,
      categoryLabel: track.categoryLabel,
      nominalSpeedMs: track.speed,
      currentSpeedMs: Math.round(currentSpeedMs * 100) / 100,
      timeScale: this.rideTimeScale,
      progress: THREE.MathUtils.clamp(this.rideT, 0, 1),
      elevationM: elevM,
      baseElev: track.lift.baseElevation,
      topElev: track.lift.topElevation,
      remainingSec,
      camView: this.rideCamView,
    });
  }

  private findNearbyLift(px: number, pz: number): NearbyLiftInfo | null {
    let bestTrack: AnimatedLiftTrack | null = null;
    let bestDist = Infinity;

    for (const track of this.resortBuilder.animatedLifts) {
      const dBase = Math.hypot(px - track.basePos.x, pz - track.basePos.z);
      const lowerPt = track.curveUp.getPointAt(0.06);
      const dLower = Math.hypot(px - lowerPt.x, pz - lowerPt.z);
      const d = Math.min(dBase, dLower + 28);
      const maxRange = track.isMagicCarpet ? 65 : 105;
      if (d < maxRange && d < bestDist) {
        bestDist = d;
        bestTrack = track;
      }
    }
    if (!bestTrack) return null;
    return {
      liftId: bestTrack.lift.id,
      name: bestTrack.lift.name,
      category: bestTrack.category,
      categoryLabel: bestTrack.categoryLabel,
      speedMs: bestTrack.speed,
      baseElev: bestTrack.lift.baseElevation,
      topElev: bestTrack.lift.topElevation,
      lengthM: Math.round(bestTrack.length),
      distanceM: Math.round(bestDist),
      estDurationSec: Math.round(bestTrack.length / bestTrack.speed),
    };
  }

  public getCurrentGondolaName(): string {
    if (this.activeLiftTrack) return this.activeLiftTrack.lift.name;
    const first = this.resortBuilder.animatedLifts[0];
    return first ? first.lift.name : '3号高速箱式索道';
  }

  /** Concert-style real human sightline preview at any point along any ski trail! */
  public enterPreviewMode(trail?: TrailData, progress = 0.04): void {
    const target = trail || this.selectedTrail || this.resortData?.trails[0];
    if (!target) return;
    this.selectedTrail = target;
    this.mode = 'preview';
    this.challenges.stop();
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
    this.controls.enabled = false;
    this.camTransitioning = false;
    this.character.setVisible(false);
    // Pure photographic real-world view without giant floating pipes obstructing the run!
    this.resortBuilder.highlightTrail(null, false);
    this.resortBuilder.setForestShadowCast(true);
    this.syncMobileCameraClipPlanes();
    this.previewYawOffset = 0;
    this.previewPitchOffset = 0;
    this.setPreviewProgress(progress);
  }

  public setPreviewFocalMm(mm: 24 | 35 | 50): void {
    this.previewFocalMm = mm;
    // True 35mm full-frame vertical FOV calculation (24mm sensor height)
    const vFov = THREE.MathUtils.radToDeg(2 * Math.atan(24 / (2 * mm)));
    this.camera.fov = vFov;
    this.camera.updateProjectionMatrix();
  }

  public setPreviewProgress(progress: number): void {
    this.previewProgress = THREE.MathUtils.clamp(progress, 0.0, 0.96);
    if (!this.selectedTrail || this.selectedTrail.points.length < 2) return;
    const pts = this.selectedTrail.points;
    const fIdx = this.previewProgress * (pts.length - 1);
    const i0 = Math.min(pts.length - 2, Math.floor(fIdx));
    const frac = fIdx - i0;
    const p0 = pts[i0];
    const p1 = pts[i0 + 1];
    const px = THREE.MathUtils.lerp(p0[0], p1[0], frac);
    const pz = THREE.MathUtils.lerp(p0[2], p1[2], frac);
    const py = this.terrain.getHeight(px, pz);

    const lookIdx = Math.min(pts.length - 1, i0 + 4);
    const pl = pts[lookIdx];
    const lx = pl[0];
    const lz = pl[2];
    const ly = this.terrain.getHeight(lx, lz);

    this.camera.position.set(px, py + 1.72, pz); // true standing human eye height 1.72m!
    this.setPreviewFocalMm(this.previewFocalMm);
    this.updatePreviewCameraLook(px, py + 1.72, pz, lx, ly + 1.1, lz);

    this.atmosphere.focusShadowOn(new THREE.Vector3(px, py, pz), this.mobilePerf ? 110 : 360, this.mobilePerf);
    if (this.mobilePerf) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    const elevM = Math.round(py + this.terrain.meta.baseElev);
    const slopeDeg = Math.round(this.terrain.getSlopeDeg(px, pz) * 10) / 10;
    const endElev = this.selectedTrail.endElevation;

    this.callbacks.onPreviewUpdate({
      elevationM: elevM,
      slopeDeg,
      remainingLengthM: Math.round(this.selectedTrail.length * (1 - this.previewProgress)),
      remainingDropM: Math.max(0, elevM - endElev),
      progress: this.previewProgress,
    });
  }

  private updatePreviewCameraLook(cx: number, cy: number, cz: number, lx: number, ly: number, lz: number): void {
    const dir = new THREE.Vector3(lx - cx, ly - cy, lz - cz).normalize();
    const baseYaw = Math.atan2(dir.x, dir.z);
    const basePitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.95, 0.95));

    const yaw = baseYaw + this.previewYawOffset;
    const pitch = THREE.MathUtils.clamp(basePitch + this.previewPitchOffset, -1.25, 0.85);
    const lookDir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    );
    this.camera.lookAt(cx + lookDir.x * 80, cy + lookDir.y * 80, cz + lookDir.z * 80);
  }

  public startSkiing(trail?: TrailData, progress?: number, autoCruise = false): void {
    this.audio.unlock();
    const target = trail || this.selectedTrail || this.resortData?.trails[0];
    if (!target) return;
    this.selectedTrail = target;

    const startProg = progress !== undefined ? progress : this.mode === 'preview' ? this.previewProgress : 0.02;
    this.mode = 'ski';
    this.controls.enabled = false;
    this.camTransitioning = false;
    this.vfx.clearTracks();
    // Hide floating tube ribbons in Ski Mode for pure photorealistic AAA immersion!
    this.resortBuilder.highlightTrail(null, false);
    this.resortBuilder.setForestShadowCast(true);
    this.physics.style = this.currentRideStyle;
    this.physics.preferredStance = this.currentStance;
    this.character.setStyle(this.currentRideStyle);
    this.character.applyOutfit(this.currentOutfit);
    this.character.setVisible(true);
    this.character.setFirstPersonMode(this.cameraMode === 'first');

    this.physics.spawnOnTrail(target, startProg);
    this.physics.autoCruise = autoCruise;
    this.callbacks.onAutoCruiseChange(autoCruise);
    this.camHeadingSmooth = this.physics.headingRad;
    this.camRollSmooth = 0;
    this.skiOrbitYaw = 0;
    this.skiOrbitPitch = 0;
    this.wardrobeShowcaseSec = 0;

    // Snap camera immediately behind rider at snug 3A hero distance (on 35° K95/K70 start gate, enforce clearance ABOVE the elevated snow deck behind the rider!)
    const fwd = new THREE.Vector3(-Math.sin(this.physics.headingRad), 0, -Math.cos(this.physics.headingRad));
    if (this.physics.isOnJumpInrun()) {
      const camX = this.physics.pos.x - fwd.x * 2.65;
      const camZ = this.physics.pos.z - fwd.z * 2.65;
      const deckBehind = this.skiJumps.queryInrun(camX, camZ, target.id);
      const camY = Math.max(this.physics.pos.y + 2.8, (deckBehind ? deckBehind.deckY : this.physics.pos.y + 1.8) + 1.48);
      this.camPosSmooth.set(camX, camY, camZ);
      this.camLookSmooth.copy(this.physics.pos).addScaledVector(fwd, 26).add(new THREE.Vector3(0, -11.5, 0));
    } else {
      this.camPosSmooth.copy(this.physics.pos).addScaledVector(fwd, -3.35).add(new THREE.Vector3(0, 1.55, 0));
      this.camLookSmooth.copy(this.physics.pos).addScaledVector(fwd, 20).add(new THREE.Vector3(0, 0.65, 0));
    }
    this.chasePosOffsetSmooth.subVectors(this.camPosSmooth, this.physics.pos);
    this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth, this.physics.pos);
    this.camera.position.copy(this.camPosSmooth);
    this.camera.lookAt(this.camLookSmooth);
    this.camera.fov = 54;
    this.syncMobileCameraClipPlanes();
    this.camera.updateProjectionMatrix();
    if (this.mobilePerf) {
      this.atmosphere.focusShadowOn(this.physics.pos, 48, true);
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public startChallenge(id: ChallengeId): void {
    if (!this.resortData) return;
    const trail = this.challenges.start(id, this.resortData.trails, this.physics.getTotalScore());
    if (!trail) return;
    this.startSkiing(trail, 0.02, false);
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
  }

  public stopChallenge(): void {
    this.challenges.stop();
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
  }

  /** Steep-Style Helicopter Drop-In: click anywhere on 3D terrain or Minimap to spawn & ski! */
  public dropInAtWorldPoint(x: number, z: number): void {
    this.audio.unlock();
    this.challenges.stop();
    this.callbacks.onChallengeUpdate?.(this.challenges.getStatus());
    this.mode = 'ski';
    this.controls.enabled = false;
    this.camTransitioning = false;
    this.vfx.clearTracks();
    this.resortBuilder.highlightTrail(null, false);
    this.resortBuilder.setForestShadowCast(true);
    this.physics.style = this.currentRideStyle;
    this.physics.preferredStance = this.currentStance;
    this.character.setStyle(this.currentRideStyle);
    this.character.applyOutfit(this.currentOutfit);
    this.character.setVisible(true);
    this.character.setFirstPersonMode(this.cameraMode === 'first');

    this.physics.spawnAtWorldPoint(x, z);
    this.callbacks.onAutoCruiseChange(false);
    this.camHeadingSmooth = this.physics.headingRad;
    this.camRollSmooth = 0;

    const fwd = new THREE.Vector3(-Math.sin(this.physics.headingRad), 0, -Math.cos(this.physics.headingRad));
    this.camPosSmooth.copy(this.physics.pos).addScaledVector(fwd, -3.35).add(new THREE.Vector3(0, 1.55, 0));
    this.camLookSmooth.copy(this.physics.pos).addScaledVector(fwd, 20).add(new THREE.Vector3(0, 0.65, 0));
    this.chasePosOffsetSmooth.subVectors(this.camPosSmooth, this.physics.pos);
    this.chaseLookOffsetSmooth.subVectors(this.camLookSmooth, this.physics.pos);
    this.camera.position.copy(this.camPosSmooth);
    this.camera.lookAt(this.camLookSmooth);
    this.syncMobileCameraClipPlanes();
    if (this.mobilePerf) {
      this.atmosphere.focusShadowOn(this.physics.pos, 48, true);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.callbacks.onDropInTriggered?.();
  }

  public respawnCurrentRun(): void {
    if (this.mode === 'ski') {
      const chStatus = this.challenges.getStatus();
      if (chStatus.active && chStatus.id) {
        this.startChallenge(chStatus.id);
      } else if (this.selectedTrail) {
        this.startSkiing(this.selectedTrail, 0.02, this.physics.autoCruise);
      }
    }
  }

  /** Virtual touch/on-screen control hook */
  public setVirtualInput(partial: Partial<ControlInput>): void {
    Object.assign(this.keys, partial);
  }

  public setQuality(mode: QualityMode): void {
    this.quality.select(mode);
    // When running in rAF, defer resize/reallocation to the start of the next frame (BEFORE render)
    // so changing quality NEVER clears the already-presented canvas into a 1-frame black flash!
    if (this.rafId && !this.paused) {
      this.pendingQualityApply = true;
    } else {
      this.applyQuality();
    }
  }

  private applyQuality(): void {
    this.pendingQualityApply = false;
    this.pendingResize = false;
    this.resortBuilder.detailRange = this.quality.distance;
    this.atmosphere.setShadowResolution(this.quality.shadowSize);
    this.renderer.shadowMap.needsUpdate = true;
    this.setAmbientOcclusion(this.aoRequested);
    this.handleResize();
  }

  private handleResize(): void {
    this.pendingResize = false;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const ratio = this.quality.pixelRatio(w, h, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.floor(w * ratio));
    const targetH = Math.max(1, Math.floor(h * ratio));
    const canvas = this.renderer.domElement;
    // Only mutate WebGL canvas dimensions when backing pixel size or DPR actually changed
    // (unconditional setSize clears the drawing buffer to black!).
    if (ratio !== this.renderer.getPixelRatio() || canvas.width !== targetW || canvas.height !== targetH) {
      if (ratio !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h);
    }
    this.postFX.setSize(w, h);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.audio.unlock();
    const k = e.code;
    if (k === 'KeyA' || k === 'ArrowLeft') this.keys.left = true;
    if (k === 'KeyD' || k === 'ArrowRight') this.keys.right = true;
    if (k === 'KeyW' || k === 'ArrowUp') this.keys.tuck = true;
    if (k === 'KeyS' || k === 'ArrowDown') this.keys.brake = true;
    if (k === 'ShiftLeft' || k === 'ShiftRight') this.keys.shiftMod = true;
    if (k === 'KeyZ') this.keys.flipFwd = true;
    if (k === 'KeyX') this.keys.flipBack = true;
    if (k === 'KeyQ' || k === 'KeyC') this.keys.trick = true;
    if (k === 'Space') {
      e.preventDefault();
      this.keys.jump = true;
    }
    if (k === 'KeyF' && this.mode === 'ski') {
      this.setTechnique(this.physics.technique === 'carve' ? 'freestyle' : 'carve');
    }
    if (k === 'KeyR' && this.mode === 'ski') {
      this.respawnCurrentRun();
    }
    if (k === 'KeyE' && this.mode === 'ski') {
      this.setAutoCruise(!this.physics.autoCruise);
    }
    if (k === 'KeyB') {
      this.setRideStyle(this.currentRideStyle === 'ski' ? 'snowboard' : 'ski');
    }
    if (k === 'KeyT' && !e.repeat) {
      this.toggleStance();
    }
    if (k === 'KeyO') {
      this.cycleOutfit();
    }
    if (k === 'KeyV' && this.mode === 'ski') {
      const order: CameraMode[] = ['third', 'filmer', 'first', 'cinema'];
      const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
      this.setCameraMode(next);
    }
    if (k === 'KeyV' && this.mode === 'gondola') {
      this.setLiftCamView(this.rideCamView === 'outside' ? 'inside' : 'outside');
    }
    if (k === 'KeyG' && this.mode === 'ski' && this.currentNearbyLift) {
      this.boardLift(this.currentNearbyLift.liftId);
    }
    if (k === 'KeyN' && !e.repeat) {
      this.cycleBgmTrack();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const k = e.code;
    if (k === 'KeyA' || k === 'ArrowLeft') this.keys.left = false;
    if (k === 'KeyD' || k === 'ArrowRight') this.keys.right = false;
    if (k === 'KeyW' || k === 'ArrowUp') this.keys.tuck = false;
    if (k === 'KeyS' || k === 'ArrowDown') this.keys.brake = false;
    if (k === 'ShiftLeft' || k === 'ShiftRight') this.keys.shiftMod = false;
    if (k === 'KeyZ') this.keys.flipFwd = false;
    if (k === 'KeyX') this.keys.flipBack = false;
    if (k === 'KeyQ' || k === 'KeyC') this.keys.trick = false;
    if (k === 'Space') this.keys.jump = false;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.activeDragPointerId !== null) return;
    this.activeDragPointerId = e.pointerId;
    this.pointerDownPos.set(e.clientX, e.clientY);
    if (this.mode === 'overview') {
      this.nightPisteLight.intensity = 0;
      this.nightAheadLight.intensity = 0;
      this.camTransitioning = false;
    } else if (this.mode === 'preview' || this.mode === 'gondola' || this.mode === 'ski') {
      this.isDraggingPreview = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.activeDragPointerId !== null && e.pointerId !== this.activeDragPointerId) return;
    if (this.mode === 'preview' && this.isDraggingPreview) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.previewYawOffset -= dx * 0.0042;
      this.previewPitchOffset = THREE.MathUtils.clamp(this.previewPitchOffset - dy * 0.0035, -0.75, 0.75);
      this.refreshPreviewLook();
    } else if (this.mode === 'gondola' && this.isDraggingPreview) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.rideYawOffset -= dx * 0.0045;
      this.ridePitchOffset = THREE.MathUtils.clamp(this.ridePitchOffset - dy * 0.0035, -0.65, 0.55);
    } else if (this.mode === 'ski' && this.isDraggingPreview && (this.cameraMode === 'third' || this.cameraMode === 'filmer')) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.skiOrbitYaw -= dx * 0.0055;
      this.skiOrbitPitch = THREE.MathUtils.clamp(this.skiOrbitPitch + dy * 0.004, -0.35, 0.65);
      this.skiOrbitIdleSec = 0;
      this.wardrobeShowcaseSec = 0;
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.activeDragPointerId !== null && e.pointerId !== this.activeDragPointerId) return;
    this.activeDragPointerId = null;
    this.isDraggingPreview = false;
    if (this.mode !== 'overview' || this.inspectingLandmark) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // was an orbit drag, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    // Double-click ANYWHERE on the 3D mountain in Overview -> Instant Steep Helicopter Drop-In!
    const nowMs = performance.now();
    const isDoubleClick = nowMs - this.lastClickTime < 340;
    this.lastClickTime = nowMs;
    if (isDoubleClick && this.terrain.mesh) {
      const terrainHits = this.raycaster.intersectObject(this.terrain.mesh, false);
      if (terrainHits.length > 0) {
        const pt = terrainHits[0].point;
        this.dropInAtWorldPoint(pt.x, pt.z);
        return;
      }
    }

    const meshes = this.resortBuilder.trailHitMeshes.map((m) => m.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const hitId = hits[0].object.userData.trailId;
      const found = this.resortBuilder.trailHitMeshes.find((m) => m.trail.id === hitId);
      if (found) {
        this.selectTrail(found.trail, true);
        this.callbacks.onTrailClicked(found.trail);
      }
    }
  }

  private refreshPreviewLook(): void {
    if (!this.selectedTrail || this.selectedTrail.points.length < 2) return;
    const pts = this.selectedTrail.points;
    const fIdx = this.previewProgress * (pts.length - 1);
    const i0 = Math.min(pts.length - 2, Math.floor(fIdx));
    const lookIdx = Math.min(pts.length - 1, i0 + 4);
    const pl = pts[lookIdx];
    const ly = this.terrain.getHeight(pl[0], pl[2]);
    this.updatePreviewCameraLook(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      pl[0],
      ly + 1.1,
      pl[2]
    );
  }

  private projectLandmarks(): ScreenPin[] {
    const view = this.renderer.domElement;
    return this.resortData ? overviewPins(this.resortData, this.selectedTrail, this.camera,
      this.terrain, view.clientWidth, view.clientHeight) : [];
  }

  private updateSkiCamera(dt: number, telemetry: SkiTelemetry): void {
    const pos = this.physics.pos;
    const heading = this.physics.headingRad;
    const horizSpeed = Math.hypot(this.physics.vel.x, this.physics.vel.z);
    const onJump = this.physics.isOnJumpInrun();
    const speedNorm = THREE.MathUtils.clamp(telemetry.speedKmh / 95, 0, 1);

    // Shortest-angle helper for silky gimbal rotation without 360° wrap jumps
    const angleDiff = (a: number, b: number) => {
      let d = a - b;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    // Smooth, anti-motion-sickness camera heading: 90% actual travel trajectory + 10% ski heading
    let targetCamHeading = heading;
    if (!onJump && horizSpeed > 2.4) {
      const velHeading = Math.atan2(-this.physics.vel.x, -this.physics.vel.z);
      targetCamHeading = velHeading + angleDiff(heading, velHeading) * 0.10;
    }
    const headLerp = 1.0 - Math.exp(-dt * (onJump ? 12.0 : 3.8));
    this.camHeadingSmooth += angleDiff(targetCamHeading, this.camHeadingSmooth) * headLerp;

    if (!this.isDraggingPreview) {
      this.skiOrbitIdleSec += dt;
      if (this.cameraMode === 'third' && this.skiOrbitIdleSec > 2.0) {
        this.skiOrbitYaw = THREE.MathUtils.lerp(this.skiOrbitYaw, 0, Math.min(1, dt * 4.2));
        this.skiOrbitPitch = THREE.MathUtils.lerp(this.skiOrbitPitch, 0, Math.min(1, dt * 4.2));
      }
    }
    if (this.wardrobeShowcaseSec > 0) {
      this.wardrobeShowcaseSec = Math.max(0, this.wardrobeShowcaseSec - dt);
    }

    this.tmpFwdBody.set(-Math.sin(heading), 0, -Math.cos(heading));
    this.tmpRightBody.set(Math.cos(heading), 0, -Math.sin(heading));
    this.tmpFwdCam.set(-Math.sin(this.camHeadingSmooth), 0, -Math.cos(this.camHeadingSmooth));
    this.tmpRightCam.set(Math.cos(this.camHeadingSmooth), 0, -Math.sin(this.camHeadingSmooth));
    const fwdBody = this.tmpFwdBody;
    const rightBody = this.tmpRightBody;
    const fwdCam = this.tmpFwdCam;
    const rightCam = this.tmpRightCam;

    if (this.cameraMode === 'first') {
      // True GoPro MAX Helmet First-Person POV: stabilized horizon + carving skis / snowboard nose & poles visible!
      const headPos = this.character.getHeadWorldPosition(this.tmpDesiredPos);
      const slopeN = this.physics.getJumpInrunNormal() ?? this.terrain.getNormal(pos.x, pos.z);
      const slopeFwd = this.tmpSlopeFwd.crossVectors(slopeN, rightBody).normalize();

      const bob = Math.sin(this.elapsed * 9.5) * 0.028 * speedNorm * (telemetry.airborne ? 0 : 1);
      const landDip = -this.physics.landingImpact * 0.18;
      headPos.addScaledVector(fwdBody, -0.10);
      headPos.y += bob + landDip + 0.06;
      this.camera.position.lerp(headPos, Math.min(1, dt * 24));

      const lookTarget = this.tmpDesiredLook
        .copy(headPos)
        .addScaledVector(slopeFwd, 24)
        .addScaledVector(rightBody, -this.physics.edgeAngle * 1.1);
      lookTarget.y -= 6.2;
      this.camera.lookAt(lookTarget);
      this.camRollSmooth = THREE.MathUtils.lerp(this.camRollSmooth, -this.physics.edgeAngle * 0.042, Math.min(1, dt * 4.5));
      this.camera.rotateZ(this.camRollSmooth);

      const targetFov = 88 + speedNorm * 11 + (telemetry.tucking ? 4 : 0);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 5.5);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'filmer') {
      // Red Bull Ski-Film Rider-Locked Front-Quarter Gimbal Cam:
      // Smooths offset in the RIDER-RELATIVE frame so there is ZERO high-speed lag pushing the skier into the corner!
      const baseAngle = 2.54 + this.skiOrbitYaw; // ~145° front-three-quarter heroic lead angle (draggable 360°!)
      const cosA = Math.cos(baseAngle);
      const sinA = Math.sin(baseAngle);
      const dist = 3.15 + speedNorm * 0.28;
      const height = 1.24 + this.skiOrbitPitch * 1.8 - (telemetry.airborne ? 0.12 : 0);

      const desiredOffset = this.tmpDesiredOffset.set(
        (fwdCam.x * (-cosA) + rightCam.x * sinA) * dist,
        height,
        (fwdCam.z * (-cosA) + rightCam.z * sinA) * dist
      );
      this.camRelOffsetSmooth.lerp(desiredOffset, Math.min(1, dt * 10.5));

      const desiredPos = this.tmpDesiredPos.copy(pos).add(this.camRelOffsetSmooth);
      const minG = this.terrain.getHeight(desiredPos.x, desiredPos.z) + 0.95;
      desiredPos.y = Math.max(desiredPos.y, minG);

      // Frame athlete cleanly slightly above/left of center (100% clear of bottom-right speedometer at 0-110 km/h!)
      const desiredLook = this.tmpDesiredLook
        .copy(pos)
        .addScaledVector(fwdCam, -0.35)
        .addScaledVector(rightCam, -0.22);
      desiredLook.y += 0.96 - this.physics.landingImpact * 0.14;

      this.camPosSmooth.copy(desiredPos);
      this.camLookSmooth.copy(desiredLook);
      this.camera.position.copy(desiredPos);
      this.camera.lookAt(desiredLook);
      this.camRollSmooth = THREE.MathUtils.lerp(this.camRollSmooth, this.physics.edgeAngle * 0.014 * speedNorm, Math.min(1, dt * 4));
      this.camera.rotateZ(this.camRollSmooth);

      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50 + speedNorm * 6, dt * 5);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'cinema') {
      // FPV Helicopter / DJI Inspire Tracking Shot with smooth banking & elevated terrain clearance!
      const angle = Math.sin(this.elapsed * 0.28) * 0.72 + 0.78;
      const desiredPos = this.tmpDesiredPos
        .copy(pos)
        .addScaledVector(fwdCam, -Math.cos(angle) * 10.2)
        .addScaledVector(rightCam, Math.sin(angle) * 9.2);
      desiredPos.y += 5.8;
      const minG = this.terrain.getHeight(desiredPos.x, desiredPos.z) + 3.2;
      desiredPos.y = Math.max(desiredPos.y, minG);

      this.camPosSmooth.lerp(desiredPos, Math.min(1, dt * 4.8));
      const desiredLook = this.tmpDesiredLook.copy(pos).addScaledVector(fwdCam, 2.2);
      desiredLook.y += 1.1;
      this.camLookSmooth.lerp(desiredLook, Math.min(1, dt * 8));
      this.camera.position.copy(this.camPosSmooth);
      this.camera.lookAt(this.camLookSmooth);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 53 + speedNorm * 8, dt * 4);
      this.camera.updateProjectionMatrix();
    } else {
      // 3A Steep / Shredders Velocity-Spring Hero Chase Camera:
      // - Rule-of-Thirds Carve Framing + Subtle G-Force Horizon Roll (~3.8°)
      // - Steep-Slope Elevation Lift + Low-Angle Big-Air Silhouette + Optional Live Mouse Orbit / Wardrobe Showcase!
      const showcaseBlend = THREE.MathUtils.smoothstep(this.wardrobeShowcaseSec, 0.0, 0.65);
      const effOrbitYaw = THREE.MathUtils.lerp(this.skiOrbitYaw, 2.32, showcaseBlend);
      const effOrbitPitch = THREE.MathUtils.lerp(this.skiOrbitPitch, -0.06, showcaseBlend);

      const steepLift = onJump ? 0 : THREE.MathUtils.smoothstep(telemetry.slopeDeg, 19, 36) * 0.36;
      const airPull = telemetry.airborne ? 0.52 : 0.0;
      const tuckPull = telemetry.tucking && !telemetry.airborne ? 0.20 : 0.0;
      const landThud = -this.physics.landingImpact * 0.24;
      // Gentle camera crouch dip (-0.08m) so the rider's deep 36 cm vertical squat reads unmistakably against the horizon!
      const crouchDip = -telemetry.ollieCharge * 0.08 * (1 - (telemetry.airborne ? 1 : 0));
      const baseDist = onJump
        ? 2.85 + speedNorm * 0.55
        : 3.35 + speedNorm * 0.85 + tuckPull + airPull - telemetry.ollieCharge * 0.12;
      // A following skier eases into a turn after the leader and closes
      // up under braking. Smooth the difference in velocities, not the
      // absolute world coordinates, to avoid lag when cruising fast.
      const speed=telemetry.speedKmh/3.6;
      const lean=this.physics.edgeAngle;
      this.pursuitSpeed+=(speed-this.pursuitSpeed)*(1-Math.exp(-dt*2.1));
      this.pursuitSide+=(lean-this.pursuitSide)*(1-Math.exp(-dt*2.75));
      const follow=onJump||telemetry.airborne?0:1-showcaseBlend;
      const delay=THREE.MathUtils.clamp((speed-this.pursuitSpeed)*.14,-.31,.45);
      // The following skier crosses the same grade a fraction later.
      // Resolve turns in the current view rather than locking the lens
      // to the athlete's waist on a sideslip. Reject discontinuous cuts.
      const dv=this.pursuitVelocity;
      const tracking=dt>.001&&dt<.08&&dv.distanceToSquared(this.physics.vel)<6.25;
      dv.sub(this.physics.vel);
      const gain=1-Math.exp(-dt*5.4);
      const load=tracking?THREE.MathUtils.clamp(dv.dot(rightCam)/(.0981+9.81*dt),-1,1):0;
      const dip=tracking?THREE.MathUtils.clamp(dv.y/(.07+7.2*dt),-1,1):0;
      this.lateralLoad+=(load-this.lateralLoad)*gain;
      this.slopeLoad+=(dip-this.slopeLoad)*gain;
      dv.copy(this.physics.vel);
      const dist = THREE.MathUtils.lerp(baseDist, 2.85, showcaseBlend)+follow*delay;
      const height =
        (onJump
          ? 1.44 + speedNorm * 0.12
          : 1.48 + steepLift + speedNorm * 0.12 - (telemetry.airborne ? 0.12 : 0) + landThud + crouchDip) +
        effOrbitPitch * 1.6 + follow*(.146*this.slopeLoad-.082*Math.abs(this.lateralLoad));

      const cosY = Math.cos(effOrbitYaw);
      const sinY = Math.sin(effOrbitYaw);
      const behindDir = this.tmpBehindDir.set(
        fwdCam.x * (-cosY) + rightCam.x * sinY,
        0,
        fwdCam.z * (-cosY) + rightCam.z * sinY
      );
      // Gentle outer-carve offset (anti-dizziness: minimal horizontal camera swing on A/D edge changes!)
      const carveFraming = -lean * .25 * (1 - showcaseBlend)+
        follow*THREE.MathUtils.clamp((this.pursuitSide-lean)*.66+.38*this.lateralLoad,-.47,.47);
      const desiredPos = this.tmpDesiredPos
        .copy(pos)
        .addScaledVector(behindDir, dist)
        .addScaledVector(rightCam, carveFraming);
      desiredPos.y += height;

      const lookDist = THREE.MathUtils.lerp(20, 0.35, Math.max(showcaseBlend, Math.min(1, Math.abs(effOrbitYaw) * 0.75)));
      const slopeAheadH = this.terrain.getHeight(pos.x + fwdCam.x * 20, pos.z + fwdCam.z * 20);
      const lookLeadX = rightCam.x * (-this.physics.edgeAngle * 1.30) * (1 - showcaseBlend);
      const lookLeadZ = rightCam.z * (-this.physics.edgeAngle * 1.30) * (1 - showcaseBlend);
      const baseLookY = onJump
        ? pos.y - 10.2
        : telemetry.airborne
          ? pos.y - 1.05
          : Math.max(slopeAheadH + 1.65, pos.y - 4.25 - steepLift * 1.35) + landThud * 0.5;
      const desiredLook = this.tmpDesiredLook.set(
        pos.x + fwdCam.x * lookDist + lookLeadX,
        THREE.MathUtils.lerp(baseLookY, pos.y + 1.08, Math.max(showcaseBlend, Math.min(1, Math.abs(effOrbitYaw) * 0.75))),
        pos.z + fwdCam.z * lookDist + lookLeadZ
      );

      // Smooth in rider-relative space so high speed (100+ km/h) NEVER induces +4.5m world-space lerp lag behind the rider!
      this.tmpDesiredOffset.subVectors(desiredPos, pos);
      this.tmpDesiredLookOffset.subVectors(desiredLook, pos);
      this.chasePosOffsetSmooth.lerp(this.tmpDesiredOffset, Math.min(1, dt * 7.2));
      this.chaseLookOffsetSmooth.lerp(this.tmpDesiredLookOffset, Math.min(1, dt * 7.8));
      this.camPosSmooth.copy(pos).add(this.chasePosOffsetSmooth);
      this.camLookSmooth.copy(pos).add(this.chaseLookOffsetSmooth);

      // Multi-point terrain + elevated ski-jump in-run deck clearance check AFTER rider-relative offset so camera NEVER dips under snow!
      const midX = (pos.x + this.camPosSmooth.x) * 0.5;
      const midZ = (pos.z + this.camPosSmooth.z) * 0.5;
      let minGroundY = Math.max(
        this.terrain.getHeight(this.camPosSmooth.x, this.camPosSmooth.z) + 1.12,
        this.terrain.getHeight(midX, midZ) + 0.85
      );
      const hitCam = this.skiJumps.queryInrun(this.camPosSmooth.x, this.camPosSmooth.z, this.selectedTrail?.id);
      const hitMid = this.skiJumps.queryInrun(midX, midZ, this.selectedTrail?.id);
      if (hitCam) minGroundY = Math.max(minGroundY, hitCam.deckY + 1.48);
      if (hitMid) minGroundY = Math.max(minGroundY, hitMid.deckY + 1.18);
      if (this.camPosSmooth.y < minGroundY) {
        this.camPosSmooth.y = minGroundY;
        this.chasePosOffsetSmooth.y = minGroundY - pos.y;
      }

      // Ultra-subtle high-speed corduroy feel (> 68 km/h, stabilized to prevent any screen shake dizziness)
      const chatterAmp =
        !telemetry.airborne && !telemetry.inBackcountry && telemetry.speedKmh > 68 && showcaseBlend < 0.1
          ? ((telemetry.speedKmh - 68) / 45) * 0.0035 * (1 + Math.abs(this.physics.edgeAngle) * 0.35)
          : 0;
      const chatX = chatterAmp > 0 ? Math.sin(this.elapsed * 38.0) * chatterAmp : 0;
      const chatY = chatterAmp > 0 ? Math.cos(this.elapsed * 52.0) * chatterAmp : 0;
      this.camera.position.set(this.camPosSmooth.x + chatX, this.camPosSmooth.y + chatY, this.camPosSmooth.z);
      this.camera.lookAt(this.camLookSmooth);

      // Calm horizon stabilization (~1.0° max gentle tilt instead of dizzying 3.8° roll!)
      const targetRoll =
        -this.physics.edgeAngle * 0.018 * speedNorm * (telemetry.airborne || onJump ? 0.10 : 1.0) * (1 - showcaseBlend);
      this.camRollSmooth = THREE.MathUtils.lerp(this.camRollSmooth, targetRoll, Math.min(1, dt * 3.8));
      this.camera.rotateZ(this.camRollSmooth+.009*follow*this.lateralLoad);

      const targetFov =
        54.0 +
        speedNorm * 6.5 +
        (telemetry.tucking ? 2.0 : 0) +
        (telemetry.airborne ? 2.2 : 0) -
        telemetry.ollieCharge * 2.2;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, THREE.MathUtils.lerp(targetFov, 50, showcaseBlend), dt * 5);
      this.camera.updateProjectionMatrix();
    }
    if (this.cameraMode !== 'first') {
      this.cameraAnchor.copy(pos);
      this.cameraAnchor.y += 1.18;
      this.collisions.clipCamera(this.cameraAnchor,this.camera.position);
      const eye=this.camera.position,anchor=this.cameraAnchor;
      const dz=Math.hypot(eye.x-anchor.x,eye.z-anchor.z);
      const required=this.crowd.cameraRise(eye,this.camera.near);
      this.crowdClearance=Math.max(required,this.crowdClearance*Math.exp(-dt*5.8));
      if(this.crowdClearance>.001&&dz>1.1){
        const pitch=Math.atan2(eye.y-anchor.y,dz);
        eye.y+=this.crowdClearance;
        this.camera.rotateX(pitch-Math.atan2(eye.y-anchor.y,dz));
      }
    }
  }

  private prepareView() {
    this.renderer.info.autoReset=false;
    this.renderer.info.reset();
    // Update with this frame's focus rather than last frame's shadow frustum.
    const sun=this.atmosphere.sunLight;
    sun.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const lightView=sun.shadow.getFrustum();
    this.resortBuilder.mastShadows?.focus(this.camera.position,this.atmosphere.sunDir,
      sun.shadow.matrix,this.atmosphere.nightFactor);
    this.character.detail.update(this.camera,this.renderer.domElement.height,this.character.container.position);
    this.character.visor?.capture(this.renderer,this.camera,this.character,this.elapsed,
      this.mode==='ski' && !!this.postFX.gtaoPass?.enabled);
    const frustum = this.resortBuilder.prepareView(this.camera,lightView,this.renderer.domElement.height);
    this.vfx.expose(this.camera,this.renderer.domElement.height,this.elapsed);
    this.atmosphere.horizonVisibility?.update(frustum,this.camera.position);
    this.crowd.prepareView(this.camera.position, frustum, this.resortBuilder.detailRange,lightView,
      this.mobilePerf?undefined:this.character.container.position,
      this.renderer.domElement.height*.5*this.camera.projectionMatrix.elements[5]);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    // Flush deferred quality/resize changes BEFORE rendering so the newly sized WebGL backbuffer
    // is immediately populated in this exact frame (100% eliminates mid-gameplay black flashes!).
    if (this.pendingQualityApply) {
      this.applyQuality();
    } else if (this.pendingResize) {
      this.handleResize();
    }

    const frameTime = this.clock.getDelta();
    const dt = Math.min(0.05, frameTime);

    // Photo-mode freeze: world simulation halts completely (clouds, lifts, crowd, physics, particles)
    // while the ski chase camera still responds to mouse-drag orbit so shots can be framed.
    if (this.paused) {
      if (this.mode === 'ski' && this.lastTelemetry) {
        this.updateSkiCamera(dt, this.lastTelemetry);
      }
      this.applyPhotoCamera();
      this.prepareView();
      this.postFX.update(this.camera, this.atmosphere.sunDir, this.atmosphere.nightFactor, 0, false, this.elapsed);
      this.postFX.render();
      return;
    }

    this.elapsed += dt;
    this.terrain.shaderUniforms.uSnowSparkleTime.value = this.elapsed;

    // 2-phase staggered mobile scheduler for distant static/lift animations;
    // Shadows & NPC crowd run EVERY frame (60Hz) in active ski/lift modes so shadows & NPCs NEVER strobe or flicker!
    this.mobileFramePhase = (this.mobileFramePhase + 1) % 2;
    const updateMobileShadowThisFrame = this.mobilePerf && this.mode !== 'overview';

    // Live animated clouds, gondolas, chairlifts, fluttering flags, snow cannons, and sculpted AI skiers
    this.atmosphere.update(this.elapsed, this.camera.position);
    this.resortBuilder.update(
      dt,
      this.elapsed,
      this.mobilePerf ? this.mobileFramePhase === 0 : undefined,
      this.camera.position
    );
    this.crowd.update(dt, this.elapsed);

    if (this.mode === 'overview') {
      this.nightPisteLight.intensity = 0;
      this.nightAheadLight.intensity = 0;
      if (this.camTransitioning) {
        this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 4.0));
        this.controls.target.lerp(this.camTargetLook, Math.min(1, dt * 4.5));
        if (this.camera.position.distanceTo(this.camTargetPos) < 12) {
          this.camTransitioning = false;
        }
      }
      this.controls.update();
      this.vfx.update(dt, this.camera.position, this.physics.pos, this.physics.vel, 0, 0, 0, false, 0, this.physics.style, false);
      this.audio.update(0, 0, 0, false, false);

      this.uiEmitAcc += dt;
      const uiEmitInterval = this.mobilePerf ? 0.1 : 0.05;
      if (this.uiEmitAcc > uiEmitInterval) {
        this.uiEmitAcc = 0;
        const me = this.camera.matrixWorldInverse.elements;
        const pinSig = `${this.selectedTrail?.id}|${this.renderer.domElement.clientWidth}x${this.renderer.domElement.clientHeight}|${this.camera.fov}|${me[0].toFixed(3)},${me[5].toFixed(3)},${me[10].toFixed(3)},${me[12].toFixed(1)},${me[13].toFixed(1)},${me[14].toFixed(1)}`;
        if (pinSig !== this.lastOverviewPinSig) {
          this.lastOverviewPinSig = pinSig;
          this.callbacks.onPinsUpdate(this.projectLandmarks());
        }
      }
    } else if (this.mode === 'preview') {
      this.vfx.update(dt, this.camera.position, this.physics.pos, this.physics.vel, 0, 0, 0, false, 0, this.physics.style, false);
      this.audio.update(0, 0, 0, false, false);
    } else if (this.mode === 'gondola') {
      // Authentic Base-to-Summit Lift Ride Simulation with real speed classes (6.0 / 5.0 / 2.3 / 0.85 m/s) + station accel/decel!
      const track = this.activeLiftTrack || this.resortBuilder.animatedLifts[0];
      if (track) {
        const curSpeed = this.computeCurrentLiftSpeed(track, this.rideT);
        this.rideT += (curSpeed * this.rideTimeScale * dt) / track.length;

        if (this.rideT >= 0.996) {
          // Arrived cleanly at summit station -> automatically dismount onto the summit ski slope!
          this.dismountLiftAtSummit();
        } else {
          const tClamped = THREE.MathUtils.clamp(this.rideT, 0.001, 0.999);
          const cabPos = track.curveUp.getPointAt(tClamped);
          const tan = track.curveUp.getTangentAt(tClamped);
          const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

          // Sync the player's actual 3D gondola cabin / chairlift instance to exact rideT!
          this.resortBuilder.syncPlayerCabin(track, tClamped, this.elapsed);

          // Gentle realistic cable sway (stronger on open chairlifts, calm on heavy 8-person gondolas, zero on magic carpets)
          const swayAmp = track.isMagicCarpet ? 0 : track.isGondola ? 0.05 : 0.14;
          const sway = Math.sin(this.elapsed * 1.45) * swayAmp;

          if (this.rideCamView === 'inside') {
            // Unobstructed seated panoramic front-window / open-chair / standing-carpet POV with 360° mouse-drag look!
            const eyeOffsetY = track.isMagicCarpet ? 1.55 : track.isGondola ? -2.05 : -2.65;
            const eyeForward = track.isMagicCarpet ? 0 : track.isGondola ? 1.35 : 0.88;
            const eyePos = cabPos
              .clone()
              .addScaledVector(tan, eyeForward)
              .addScaledVector(side, sway)
              .add(new THREE.Vector3(0, eyeOffsetY, 0));
            const baseYaw = Math.atan2(tan.x, tan.z) + this.rideYawOffset;
            const basePitch = Math.asin(THREE.MathUtils.clamp(tan.y, -0.7, 0.7)) - 0.08 + this.ridePitchOffset;
            const lookDir = new THREE.Vector3(
              Math.sin(baseYaw) * Math.cos(basePitch),
              Math.sin(basePitch),
              Math.cos(baseYaw) * Math.cos(basePitch)
            );
            this.camPosSmooth.lerp(eyePos, Math.min(1, dt * 14));
            this.camera.position.copy(this.camPosSmooth);
            this.camera.lookAt(eyePos.x + lookDir.x * 60, eyePos.y + lookDir.y * 60, eyePos.z + lookDir.z * 60);
          } else {
            // Exterior Hero Chase Camera tracking the ascending gondola / chairlift past steel pylons (orbitable via mouse drag!)
            const baseYaw = Math.atan2(tan.x, tan.z) + this.rideYawOffset;
            const orbitDist = track.isGondola ? 11.2 : 8.8;
            const sideAngle = baseYaw - 0.48;
            const camGoal = cabPos
              .clone()
              .add(
                new THREE.Vector3(
                  -Math.sin(sideAngle) * orbitDist,
                  -1.2 + this.ridePitchOffset * 5.0,
                  -Math.cos(sideAngle) * orbitDist
                )
              );
            const minG = this.terrain.getHeight(camGoal.x, camGoal.z) + 1.8;
            camGoal.y = Math.max(camGoal.y, minG);
            const lookGoal = cabPos.clone().addScaledVector(tan, 12).add(new THREE.Vector3(0, -1.8, 0));
            this.camPosSmooth.lerp(camGoal, Math.min(1, dt * 8));
            this.camLookSmooth.lerp(lookGoal, Math.min(1, dt * 8));
            this.camera.position.copy(this.camPosSmooth);
            this.camera.lookAt(this.camLookSmooth);
          }

          if (!this.mobilePerf) {
            this.atmosphere.focusShadowOn(cabPos, 220);
          } else if (updateMobileShadowThisFrame) {
            this.atmosphere.focusShadowOn(cabPos, 110, true);
          }

          this.uiEmitAcc += dt;
          if (this.uiEmitAcc > 0.08) {
            this.uiEmitAcc = 0;
            this.emitLiftRideStatus(track, curSpeed);
          }
        }
      }
      this.vfx.update(dt, this.camera.position, this.physics.pos, this.physics.vel, 0, 0, 0, false, 0, this.physics.style, false);
      this.audio.update(track ? track.speed * 3.2 : 12, 0, 0, false, false);
    } else if (this.mode === 'ski') {
      const telemetry = this.physics.step(dt, this.keys);
      this.lastTelemetry = telemetry;

      // Update fluid spring-damper Steep athlete pose (align flush with 35° elevated in-run chute when ski-jumping!)
      this.character.container.position.copy(this.physics.pos);
      const chuteNormal=this.physics.getJumpInrunNormal();
      const slopeN = chuteNormal ?? this.terrain.getNormal(this.physics.pos.x, this.physics.pos.z, undefined, 1.4);
      this.character.update({
        dt,
        elapsed: this.elapsed,
        speedMs: Math.hypot(this.physics.vel.x, this.physics.vel.z),
        verticalVel: this.physics.vel.y,
        slopeChangeRate: this.physics.lastSlopeChangeRate,
        trafficYaw:this.crowd.glance(this.physics.pos,this.physics.headingRad),
        edgeAngle: this.physics.edgeAngle,
        steerInput:
          Math.abs(this.keys.analogSteer ?? 0) > 0.02
            ? (this.keys.analogSteer ?? 0)
            : (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0),
        tucking: telemetry.tucking,
        braking: telemetry.brakingIntensity,
        ollieCharge: this.physics.ollieCharge,
        technique: this.physics.technique,
        airborne: telemetry.airborne,
        airHeight: this.physics.airHeight,
        airTime: telemetry.airTimeSec,
        airFlipPitch: this.physics.airFlipPitch,
        airSpinYaw: this.physics.airSpinYaw,
        grabbing: this.physics.grabbing,
        grabVariant: this.physics.grabVariant,
        grinding: this.physics.grinding,
        buttering: this.physics.buttering,
        butterSpinYaw: this.physics.butterSpinYaw,
        butterVariant: this.physics.butterVariant,
        butterProgress: this.physics.butterProgress,
        butterDir: this.physics.butterDir,
        wipedOut: this.physics.wipedOut,
        wipeoutTime: this.physics.wipeoutTime,
        landingImpact: this.physics.landingImpact,
        powderDepth: this.physics.powderDepth,
        slopeNormal: slopeN,
        ground: chuteNormal ? undefined : this.terrain,
        headingRad: this.physics.headingRad,
        preferredStance: this.physics.preferredStance,
        ridingSwitch: this.physics.ridingSwitch,
      });

      // Tight 64m 4K Shadow Cascade -> ultra-crisp 3cm shadows on poles, skis, pines, kickers & B-nets!
      // On mobile, update sun shadow matrix ONLY on the exact frame ShadowMap renders (zero 30Hz matrix/map desync!)
      // and tighten near-field cascade to 48m with texel snapping (9.3 cm/texel, zero edge swimming!).
      if (!this.mobilePerf) {
        this.atmosphere.focusShadowOn(this.physics.pos, 110);
      } else if (updateMobileShadowThisFrame) {
        this.atmosphere.focusShadowOn(this.physics.pos, 48, true);
      }
      this.updateSkiCamera(dt, telemetry);

      // Dynamic Night Skiing Stadium Floodlight tracking rider on-piste (dims dramatically when entering dark backcountry!)
      const stadiumOn = THREE.MathUtils.smoothstep(this.atmosphere.nightFactor, 0.48, 0.95);
      if (stadiumOn > 0.01) {
        const fwdX = -Math.sin(this.physics.headingRad);
        const fwdZ = -Math.cos(this.physics.headingRad);
        const targetOnPiste = telemetry.inBackcountry
          ? 0.06
          : this.resortBuilder.getNightIllumination(this.physics.pos.x, this.physics.pos.z);
        const desiredMain = 56 * stadiumOn * targetOnPiste;
        const desiredAhead = 42 * stadiumOn * targetOnPiste;
        this.nightPisteLight.intensity = THREE.MathUtils.lerp(this.nightPisteLight.intensity, desiredMain, Math.min(1, dt * 6));
        this.nightAheadLight.intensity = THREE.MathUtils.lerp(this.nightAheadLight.intensity, desiredAhead, Math.min(1, dt * 6));
        this.nightPisteLight.position.set(this.physics.pos.x + fwdX * 4, this.physics.pos.y + 11.5, this.physics.pos.z + fwdZ * 4);
        this.nightAheadLight.position.set(this.physics.pos.x + fwdX * 26, this.physics.pos.y + 12.5, this.physics.pos.z + fwdZ * 26);
      } else {
        this.nightPisteLight.intensity = 0;
        this.nightAheadLight.intensity = 0;
      }

      // Surface-aware spray: groomed corduroy throws crisp directional edge fans,
      // while thick off-piste powder erupts towering billowing bow-wave & tail clouds!
      const extraSpray = (telemetry.buttering ? 0.75 : 0) + (telemetry.wipedOut ? 1.8 : 0);
      this.vfx.update(
        dt,
        this.camera.position,
        this.physics.pos,
        this.physics.vel,
        this.physics.headingRad,
        this.character.contact.edge,
        telemetry.brakingIntensity + extraSpray,
        telemetry.airborne || telemetry.grinding,
        this.physics.landingImpact,
        this.physics.style,
        true,
        telemetry.grinding, this.character.contact.left, this.character.contact.right,
        this.physics.powderDepth
      );
      this.feedback.step(dt,telemetry,this.physics.landingImpact,this.character.contact.edge);
      if (this.prevAirborneAudio && !telemetry.airborne) {
        this.audio.playLandingThump(this.physics.landingImpact);
      }
      this.prevAirborneAudio = telemetry.airborne;

      this.audio.update(
        telemetry.speedKmh,
        telemetry.carvingIntensity,
        telemetry.brakingIntensity,
        telemetry.airborne,
        true,
        telemetry.inBackcountry,
        telemetry.grinding
      );

      const landedJumpDistM = this.physics.consumeLastJumpDistance();
      const chStatus = this.challenges.update(
        dt,
        this.physics.pos,
        telemetry.speedKmh,
        telemetry.totalScore,
        (isFin) => {
          this.audio.playGateChime(isFin);
        },
        landedJumpDistM
      );

      this.uiEmitAcc += dt;
      const uiEmitInterval = this.mobilePerf ? 0.1 : 0.05;
      if (this.uiEmitAcc > uiEmitInterval) {
        this.uiEmitAcc = 0;
        this.callbacks.onTelemetry(telemetry);
        if (chStatus) this.callbacks.onChallengeUpdate?.(chStatus);
        // Check proximity to ALL 15 Jiangjunshan lift base stations -> show interactive "坐缆车 [G]" button!
        const nearby = this.findNearbyLift(this.physics.pos.x, this.physics.pos.z);
        if (
          nearby?.liftId !== this.currentNearbyLift?.liftId ||
          (nearby && this.currentNearbyLift && Math.abs(nearby.distanceM - this.currentNearbyLift.distanceM) >= 3)
        ) {
          this.currentNearbyLift = nearby;
          this.callbacks.onNearbyLiftChange?.(nearby);
        }
      }
    }

    const liveSpeedKmh = this.mode === 'ski' ? Math.hypot(this.physics.vel.x, this.physics.vel.z) * 3.6 : 0;
    this.applyPhotoCamera();
    this.prepareView();
    this.postFX.update(
      this.camera,
      this.atmosphere.sunDir,
      this.atmosphere.nightFactor,
      liveSpeedKmh,
      this.mode === 'ski' && this.physics.airborne,
      this.elapsed,
      this.mode === 'ski' ? this.physics.pos : undefined,
      this.mode === 'ski' ? this.character.exposureRig : null,
      this.crowd.passing
    );
    if (!this.mobilePerf || updateMobileShadowThisFrame) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.postFX.render();

    // Queue auto-quality adjustments for the START of the next frame (never resize canvas after render!).
    if (!document.hidden && this.quality.sample(frameTime)) {
      this.pendingQualityApply = true;
    }

    // Expose honest full-frame WebGL2 render metrics (scene + shadows + postFX)
    const perf = {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      tier: this.quality.tier,
      dpr: Number(this.renderer.getPixelRatio().toFixed(2)),
    };
    (window as unknown as Record<string, unknown>).__skiPerf = perf;
    if (this.debugPerfDom && this.uiEmitAcc === 0) {
      this.renderer.domElement.dataset.perf = JSON.stringify(perf);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    if (this.ownsAudio) {
      this.audio.dispose();
    } else {
      // Silence snow friction SFX when exiting resort while keeping BGM radio smoothly playing!
      this.audio.update(0, 0, 0, false, false);
    }
    const textures = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      const mesh = obj as THREE.Mesh;
      mesh.customDepthMaterial?.dispose();
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          for (const value of Object.values(m)) {
            if (value instanceof THREE.Texture && !value.isRenderTargetTexture) textures.add(value);
          }
          m.dispose();
        }
      }
    });
    for (const texture of textures) texture.dispose();
    this.innerLightBaker.dispose();
    this.outerLightBaker.dispose();
    this.terrain.shaderUniforms.uTrailFlowMap.value.dispose();
    this.terrain.imprint.field.dispose();
    this.terrain.traffic.dispose();
    this.terrain.winterCover.texture.dispose();
    this.terrain.district?.dispose();
    this.terrain.rockRelief.dispose();
    this.terrain.scree.dispose();
    this.terrain.ruttedSnow.dispose();
    this.terrain.powderRelief.dispose();
    if (this.terrain.splatTexture) this.terrain.splatTexture.dispose();
    if (this.terrain.snowNormalMap) this.terrain.snowNormalMap.dispose();
    this.character.dispose();
    this.controls.dispose();
    this.postFX.dispose();
    this.atmosphere.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
