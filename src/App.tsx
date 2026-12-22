import { landmarkViews } from './engine/LandmarkViews';
import { vibrationAvailable, vibrationEnabled } from './engine/RideFeedback';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Eye,
  CableCar,
  X,
  Flame,
  Trophy,
  CloudSnow,
  Wind,
  Users,
  Shirt,
  Camera,
  Music,
  Droplets,
  Globe,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { SkiEngine, PreviewPointInfo, ScreenPin } from './engine/SkiEngine';
import {
  CHALLENGES,
  type ChallengeDef,
  type ChallengeId,
  type ChallengeStatus,
} from './engine/ChallengeSystem';
import { OUTFIT_PRESETS } from './engine/WardrobeSystem';
import { AlpineAudio, BGM_TRACKS, type BgmTrackId } from './engine/AlpineAudio';
import type {
  CameraMode,
  ChinaAtlasData,
  ChinaRegionId,
  CrowdLevel,
  CrowdRecommendationReport,
  JapanAtlasData,
  JapanRegionId,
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
} from './types';
import { DIFFICULTY_INFO } from './types';
import { loadQuality, saveQuality, QUALITY_LABELS, type QualityMode } from './engine/Quality';
import { installDebugBridge } from './utils/debugBridge';
import { TopBar } from './components/TopBar';
import { TrailSidebar } from './components/TrailSidebar';
import { PreviewControls } from './components/PreviewControls';
import { SkiHUD } from './components/SkiHUD';
import { Minimap } from './components/Minimap';
import { China3DMapHub } from './components/China3DMapHub';
import { Japan3DMapHub } from './components/Japan3DMapHub';
import { GlobalEarthHub } from './components/GlobalEarthHub';
import { LandscapeGuard, useDeviceViewport } from './components/LandscapeGuard';
import { MobileTouchControls } from './components/MobileTouchControls';
import { trackSkiEvent, useSiteTraffic } from './utils/siteAnalytics';
import { LoadingOverlay } from './components/LoadingOverlay';
import {
  loadChinaAtlasBundle,
  loadJapanAtlasBundle,
  loadWorldEarthBundle,
  type ChinaAtlasBundle,
  type JapanAtlasBundle,
  type LoadingProgress,
  type WorldEarthBundle,
} from './utils/assetLoader';

const INITIAL_TELEMETRY: SkiTelemetry = {
  speedKmh: 0,
  elevationM: 1310,
  slopeDeg: 12,
  verticalDroppedM: 0,
  distanceM: 0,
  edgeAngleDeg: 0,
  airborne: false,
  airTimeSec: 0,
  grinding: false,
  buttering: false,
  wipedOut: false,
  inBackcountry: false,
  inPark: false,
  ollieCharge: 0,
  liveTrickText: '',
  liveTrickPoints: 0,
  totalScore: 0,
  comboMultiplier: 1,
  lastBanner: null,
  currentTrailName: '',
  currentTrailDiff: 'intermediate',
  headingDeg: 315,
  posX: 1265,
  posZ: 185,
  carvingIntensity: 0,
  brakingIntensity: 0,
  tucking: false,
  airFlipDeg: 0,
  stompReady: true,
  carveChain: 0,
  ridingSwitch: false,
  effectiveStance: 'regular',
};

const INITIAL_PREVIEW: PreviewPointInfo = {
  elevationM: 1305,
  slopeDeg: 14.5,
  remainingLengthM: 2300,
  remainingDropM: 390,
  progress: 0.04,
};

function defaultResortTimeOfDay(_resortId: string): TimeOfDay {
  // All ski resorts launch in golden-hour sunset atmosphere by default
  return 'sunset';
}

export function App() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SkiEngine | null>(null);
  const sharedAudioRef = useRef<AlpineAudio | null>(null);
  const portraitPausedRef = useRef(false);
  const viewport = useDeviceViewport();
  const trafficStats = useSiteTraffic();
  const [touchControlsOverride, setTouchControlsOverride] = useState<boolean | null>(null);
  const touchControlsActive =
    touchControlsOverride !== null
      ? touchControlsOverride
      : viewport.isTouchDevice;

  const [worldBundle, setWorldBundle] = useState<WorldEarthBundle | null>(null);
  const [worldReady, setWorldReady] = useState(false);
  const [worldProgress, setWorldProgress] = useState<LoadingProgress>({
    percent: 4,
    stage: '正在连接资源服务器并加载 3D 地球',
    detail: '拉取 NASA 全球卫星影像与 Natural Earth 国界',
  });

  const [atlas, setAtlas] = useState<ChinaAtlasData | null>(null);
  const [atlasBundle, setAtlasBundle] = useState<ChinaAtlasBundle | null>(null);
  const [atlasReady, setAtlasReady] = useState(false);
  const [atlasProgress, setAtlasProgress] = useState<LoadingProgress>({
    percent: 4,
    stage: '正在连接资源服务器并拉取中国雪域版图',
    detail: '准备下载卫星高程与精选雪场数据',
  });

  const [japanAtlas, setJapanAtlas] = useState<JapanAtlasData | null>(null);
  const [japanBundle, setJapanBundle] = useState<JapanAtlasBundle | null>(null);
  const [japanReady, setJapanReady] = useState(false);
  const [japanProgress, setJapanProgress] = useState<LoadingProgress>({
    percent: 4,
    stage: '正在加载日本 3D 雪域实景版图',
    detail: '准备下载北海道与日本阿尔卑斯数据',
  });

  const [activeCountry, setActiveCountry] = useState<'china' | 'japan'>(() => {
    const qCountry = new URLSearchParams(window.location.search).get('country');
    if (qCountry === 'japan') return 'japan';
    const qResort = new URLSearchParams(window.location.search).get('resort');
    if (qResort?.startsWith('jp_')) return 'japan';
    return 'china';
  });
  const [initialAtlasRegion, setInitialAtlasRegion] = useState<ChinaRegionId | null>(() => {
    const qReg = new URLSearchParams(window.location.search).get('region') as ChinaRegionId | null;
    return qReg && ['xinjiang', 'chongli', 'northeast', 'west', 'central'].includes(qReg) ? qReg : null;
  });
  const [initialJapanRegion, setInitialJapanRegion] = useState<JapanRegionId | null>(() => {
    const qReg = new URLSearchParams(window.location.search).get('region') as JapanRegionId | null;
    return qReg && ['hokkaido', 'nagano', 'tohoku_niigata'].includes(qReg) ? qReg : null;
  });
  const [screen, setScreen] = useState<'globe' | 'atlas' | 'resort'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('country') === 'china' || params.get('country') === 'japan' || params.get('region')) {
      return 'atlas';
    }
    return 'globe';
  });
  const [activeResortMeta, setActiveResortMeta] = useState<ResortRegistryItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [resortProgress, setResortProgress] = useState<LoadingProgress>({
    percent: 4,
    stage: '正在初始化 3D 雪场引擎',
    detail: '准备下载卫星高程 DEM 与 3D 模型',
  });
  const [resort, setResort] = useState<ResortData | null>(null);
  const [challengeDefs, setChallengeDefs] = useState<ChallengeDef[]>(CHALLENGES);
  const [mode, setMode] = useState<SimMode>('overview');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [rideStyle, setRideStyle] = useState<RideStyle>('snowboard');
  const [stance, setStance] = useState<StanceMode>('regular');
  const [outfitId, setOutfitId] = useState<OutfitId>('crimson_pro');
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [technique, setTechnique] = useState<TechniqueMode>('carve');
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>('auto');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('live');
  const [weatherInfo, setWeatherInfo] = useState<LiveWeatherInfo | null>(null);
  const [crowdReport, setCrowdReport] = useState<CrowdRecommendationReport | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('third');
  const [heatmap, setHeatmap] = useState(false);
  const [cameraMotion, setCameraMotion] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('openski.cameraMotion') ?? .35);
      if (saved >= 0 && saved <= 1) return saved;
    } catch { /* Storage may be disabled. */ }
    return .35;
  });
  const [goggleRim, setGoggleRim] = useState(false);
  const [ambientOcclusion, setAmbientOcclusion] = useState(true);
  const [quality, setQuality] = useState(loadQuality);
  const [feedback, setFeedback] = useState(vibrationEnabled);
  const [bgmTrackId, setBgmTrackId] = useState<BgmTrackId>('sunset_dreams');
  const [muted, setMuted] = useState(false);
  const [autoCruise, setAutoCruise] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileWeatherOpen, setMobileWeatherOpen] = useState(false);
  const [nearbyLift, setNearbyLift] = useState<NearbyLiftInfo | null>(null);
  const [liftRide, setLiftRide] = useState<LiftRideStatus | null>(null);
  const [challengeStatus, setChallengeStatus] = useState<ChallengeStatus | null>(null);

  const [selectedTrail, setSelectedTrail] = useState<TrailData | null>(null);
  const [telemetry, setTelemetry] = useState<SkiTelemetry>(INITIAL_TELEMETRY);
  const [previewInfo, setPreviewInfo] = useState<PreviewPointInfo>(INITIAL_PREVIEW);
  const [focalMm, setFocalMm] = useState<24 | 35 | 50>(35);
  const views = landmarkViews[activeResortMeta?.id ?? ''];
  const [sight, setSight] = useState('');
  const [showPins, setShowPins] = useState(true);
  const [pins, setPins] = useState<ScreenPin[]>([]);

  const getSharedAudio = useCallback((): AlpineAudio => {
    if (!sharedAudioRef.current) {
      const audio = new AlpineAudio();
      audio.onTrackChange = (tid) => setBgmTrackId(tid);
      sharedAudioRef.current = audio;
    }
    return sharedAudioRef.current;
  }, []);

  // Bind first-gesture BGM unlock listener WITHOUT eagerly downloading 5.8 MB MP3 during initial Atlas load!
  useEffect(() => {
    getSharedAudio();
    return () => {
      sharedAudioRef.current?.dispose();
      sharedAudioRef.current = null;
    };
  }, [getSharedAudio]);

  // Load Global 3D Earth bundle immediately for Level 0 (全球选国), and load China Atlas in parallel or prefetch
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const hasDeepLinkResort = Boolean(params.get('resort'));

    if (!hasDeepLinkResort) {
      loadWorldEarthBundle((p) => {
        if (!cancelled) setWorldProgress(p);
      })
        .then((bundle) => {
          if (!cancelled) setWorldBundle(bundle);
        })
        .catch((err) => {
          console.error('Failed to load Global 3D Earth:', err);
          if (!cancelled) {
            setWorldReady(true);
            setScreen('atlas');
          }
        });
    }

    // Load China Atlas immediately for deep-links or atlas screen; otherwise prefetch silently right after
    const startChinaLoad = () => {
      loadChinaAtlasBundle((p) => {
        if (!cancelled) setAtlasProgress(p);
      })
        .then((bundle) => {
          if (cancelled) return;
          setAtlasBundle(bundle);
          setAtlas(bundle.atlas);
          const qResort = params.get('resort');
          if (qResort) {
            const matched = bundle.atlas.activeResorts.find((r) => r.id === qResort);
            if (matched) {
              setActiveResortMeta(matched);
              setTimeOfDay(defaultResortTimeOfDay(matched.id));
              setScreen('resort');
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load China 3D Ski Atlas:', err);
          if (!cancelled) {
            setAtlasProgress({
              percent: 100,
              stage: '中国雪域版图加载失败，请刷新重试',
              detail: String(err?.message ?? err),
            });
            setAtlasReady(true);
          }
        });
    };

    const startJapanLoad = () => {
      loadJapanAtlasBundle((p) => {
        if (!cancelled) setJapanProgress(p);
      })
        .then((bundle) => {
          if (cancelled) return;
          setJapanBundle(bundle);
          setJapanAtlas(bundle.atlas);
          const qResort = params.get('resort');
          if (qResort && qResort.startsWith('jp_')) {
            const matched = bundle.atlas.activeResorts.find((r) => r.id === qResort);
            if (matched) {
              setActiveCountry('japan');
              setActiveResortMeta(matched);
              setTimeOfDay(defaultResortTimeOfDay(matched.id));
              setScreen('resort');
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load Japan 3D Ski Atlas:', err);
          if (!cancelled) setJapanReady(true);
        });
    };

    const qResortInit = params.get('resort');
    if (qResortInit?.startsWith('jp_') || params.get('country') === 'japan') {
      startJapanLoad();
      const tidC = window.setTimeout(startChinaLoad, 800);
      return () => {
        cancelled = true;
        window.clearTimeout(tidC);
      };
    } else if (hasDeepLinkResort || screen === 'atlas') {
      startChinaLoad();
    } else {
      const tid = window.setTimeout(() => {
        startChinaLoad();
        startJapanLoad();
      }, 350);
      return () => {
        cancelled = true;
        window.clearTimeout(tid);
      };
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Quietly prefetch the 3D SkiEngine chunk in the background once the Globe or China Atlas is rendered & idle!
  useEffect(() => {
    if (!worldReady && !atlasReady) return;
    const timer = window.setTimeout(() => {
      import('./engine/SkiEngine').catch(() => {});
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [worldReady, atlasReady]);

  // Global [N] shortcut on the Globe / China Atlas screens for seamless BGM switching
  useEffect(() => {
    if (screen === 'resort') return;
    const onAtlasKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyN' && !e.repeat) {
        const audio = getSharedAudio();
        audio.unlock();
        audio.cycleBgmTrack();
      }
    };
    window.addEventListener('keydown', onAtlasKey);
    return () => window.removeEventListener('keydown', onAtlasKey);
  }, [screen, getSharedAudio]);

  // Mount & initialize 3D SkiEngine (code-split lazy chunk + streaming progress) whenever user enters a ski resort
  useEffect(() => {
    if (screen !== 'resort' || !activeResortMeta || !canvasHostRef.current) return;

    let disposed = false;
    let engine: SkiEngine | null = null;

    setLoading(true);
    setResortProgress({
      percent: 3,
      stage: '正在加载 3D 滑雪模拟引擎模块',
      detail: `${activeResortMeta.shortName} · ${activeResortMeta.totalTrails} 条雪道`,
    });
    setResort(null);
    setMode('overview');
    setDrawerOpen(false);
    setWardrobeOpen(false);
    setNearbyLift(null);
    setLiftRide(null);
    setChallengeStatus(null);
    setPins([]);

    const sharedAudio = getSharedAudio();
    sharedAudio.onTrackChange = (tid) => setBgmTrackId(tid);
    const hostEl = canvasHostRef.current;
    const q = new URLSearchParams(window.location.search);
    const qTod = q.get('tod') as TimeOfDay | null;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setDrawerOpen((v) => !v);
      } else if (e.code === 'KeyM') {
        setMode('overview');
        setSight('');
        engine?.enterOverviewMode();
      }
    };
    window.addEventListener('keydown', onKey);

    import('./engine/SkiEngine')
      .then(({ SkiEngine: SkiEngineCtor }) => {
        if (disposed || !hostEl) return;
        const created = new SkiEngineCtor(
          hostEl,
          {
            onProgress: (p) => {
              if (!disposed) setResortProgress(p);
            },
            onLoaded: (data) => {
              if (disposed) return;
              setResort(data);
              const sight = views?.find(v => v[0] === q.get('landmark') && q.get('resort') === activeResortMeta.id);
              setSight('');
              if (sight && q.get('autostart') !== '1') {
                created.focusLandmark(sight);
                setSight(sight[0]);
              }
              setChallengeDefs(created.challenges.getDefinitions());
              const def =
                data.trails.find((t) => t.name === '金光大道') ||
                data.trails.find((t) => t.featured) ||
                data.trails[0];
              setSelectedTrail(def);
              if (def) {
                setTelemetry((prev) => ({
                  ...prev,
                  currentTrailName: def.name,
                  currentTrailDiff: def.difficulty,
                }));
              }
              setLoading(false);

              // QA deep-link automation: ?resort=..&tod=..&cam=..&outfit=..&style=..&weather=..&autostart=1&trail=..&progress=0.2&cruise=1&freeze=1
              const qCam = q.get('cam') as CameraMode | null;
              if (qCam) created.setCameraMode(qCam);
              const qOutfit = q.get('outfit') as OutfitId | null;
              if (qOutfit) created.setOutfit(qOutfit, false);
              const qStyle = q.get('style') as RideStyle | null;
              if (qStyle) created.setRideStyle(qStyle);
              const qWeather = q.get('weather') as WeatherMode | null;
              if (qTod) setTimeOfDay(qTod);
              if (qWeather) {
                setWeatherMode(qWeather);
                created.setWeatherMode(qWeather);
              }
              if (q.get('autostart') === '1') {
                const qTrail = q.get('trail');
                const trail = qTrail ? data.trails.find((t) => t.name === qTrail || t.id === qTrail) : def;
                setMode('ski');
                setDrawerOpen(false);
                created.startSkiing(trail ?? def, Number(q.get('progress') ?? 0.04), q.get('cruise') === '1');
                if (q.get('freeze') === '1') {
                  window.setTimeout(() => created.setPaused(true), Number(q.get('freezeDelay') ?? 1500));
                }
              } else if (q.get('freeze') === '1') {
                created.setPaused(true);
              }
              created.setAmbientOcclusion(ambientOcclusion);
            },
            onTelemetry: (t) => setTelemetry(t),
            onPinsUpdate: (p) => setPins(p),
            onTrailClicked: (t) => { setSight(''); setSelectedTrail(t); },
            onPreviewUpdate: (info) => setPreviewInfo(info),
            onAutoCruiseChange: (active) => setAutoCruise(active),
            onTechniqueChange: (tech) => setTechnique(tech),
            onRideStyleChange: (style) => setRideStyle(style),
            onStanceChange: (st) => setStance(st),
            onCameraModeChange: (cm) => setCameraMode(cm),
            onOutfitChange: (oid) => setOutfitId(oid),
            onChallengeUpdate: (st) => setChallengeStatus(st),
            onNearbyLiftChange: (lf) => setNearbyLift(lf),
            onLiftRideUpdate: (st) => setLiftRide(st.active ? st : null),
            onWeatherUpdate: (wx) => setWeatherInfo(wx),
            onCrowdReportUpdate: (rep) => setCrowdReport(rep),
            onBgmTrackChange: (tid) => setBgmTrackId(tid),
            onModeAutoChange: (nextM) => {
              setSight('');
              setMode(nextM);
              setDrawerOpen(false);
            },
            onDropInTriggered: () => {
              setMode('ski');
              setDrawerOpen(false);
            },
          },
          {
            resortMeta: activeResortMeta,
            sharedAudio,
            initialRideStyle: rideStyle,
            initialStance: stance,
            initialOutfit: outfitId,
            initialTimeOfDay: qTod ?? defaultResortTimeOfDay(activeResortMeta.id),
            initialWeatherMode: weatherMode,
            initialCrowdLevel: crowdLevel,
            initialHeatmap: heatmap,
          }
        );
        engine = created;
        created.cameraMotion = cameraMotion;
        engineRef.current = created;
        installDebugBridge(created);
        document.title = `${activeResortMeta.name} · OpenSki`;

        created.init().catch((err) => {
          console.error(`Failed to initialize ${activeResortMeta.name}:`, err);
          if (!disposed) setLoading(false);
        });
      })
      .catch((err) => {
        console.error('Failed to load SkiEngine chunk:', err);
        if (!disposed) setLoading(false);
      });

    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activeResortMeta?.id]);

  const [renderStatus, setRenderStatus] = useState('');
  useEffect(() => {
    if (!drawerOpen || loading) return;
    const update = () => {
      const q = engineRef.current?.quality;
      if (q) setRenderStatus([q.mode === 'auto' ? '当前' + QUALITY_LABELS[q.tier] : '',
        q.fps ? q.fps + ' FPS' : ''].filter(Boolean).join(' · '));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [drawerOpen, loading, quality]);

  // Authoritative sync: guarantees TopBar Ski/Board button & Outfit NEVER drift out of sync with live 3D rig
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.getRideStyle() !== rideStyle) {
      eng.setRideStyle(rideStyle);
    }
  }, [rideStyle, loading]);

  const handleEnterResort = useCallback(
    (item: ResortRegistryItem) => {
      const audio = getSharedAudio();
      audio.unlock();
      trackSkiEvent('enter_resort', { resortId: item.id, resortName: item.shortName });
      setActiveResortMeta(item);
      setTimeOfDay(defaultResortTimeOfDay(item.id));
      setScreen('resort');
    },
    [getSharedAudio]
  );

  const handleEnterCountry = useCallback((countryId: string) => {
    if (countryId === 'japan') {
      setActiveCountry('japan');
      setInitialJapanRegion(null);
      setJapanReady(false);
      setJapanProgress({
        percent: 88,
        stage: '正在展开日本 3D 雪域实景版图',
        detail: '准备进入北海道、长野与东北三大雪域',
      });
      setScreen('atlas');
      if (!japanBundle) {
        loadJapanAtlasBundle((p) => setJapanProgress(p))
          .then((bundle) => {
            setJapanBundle(bundle);
            setJapanAtlas(bundle.atlas);
          })
          .catch(() => setJapanReady(true));
      }
      return;
    }
    if (countryId !== 'china') return;
    setActiveCountry('china');
    setInitialAtlasRegion(null);
    setAtlasReady(false);
    setAtlasProgress({
      percent: 88,
      stage: '正在展开中国 3D 卫星雪域版图',
      detail: '准备进入五大雪域地区选择',
    });
    setScreen('atlas');
    if (!atlasBundle) {
      loadChinaAtlasBundle((p) => setAtlasProgress(p))
        .then((bundle) => {
          setAtlasBundle(bundle);
          setAtlas(bundle.atlas);
        })
        .catch(() => setAtlasReady(true));
    }
  }, [atlasBundle, japanBundle]);

  const handleBackToGlobe = useCallback(() => {
    document.title = 'OpenSki — Open-Source 3D Alpine Ski Simulator | 开源 3D 实景滑雪场模拟器';
    setWorldReady(false);
    setScreen('globe');
    if (!worldBundle) {
      loadWorldEarthBundle((p) => setWorldProgress(p))
        .then((bundle) => setWorldBundle(bundle))
        .catch(() => setWorldReady(true));
    }
  }, [worldBundle]);

  const handleReturnToAtlas = useCallback(() => {
    document.title = 'OpenSki — Open-Source 3D Alpine Ski Simulator | 开源 3D 实景滑雪场模拟器';
    const isJp = activeResortMeta?.country === 'japan' || activeResortMeta?.id.startsWith('jp_');
    if (isJp) {
      setActiveCountry('japan');
      const jr = activeResortMeta?.mapRegion;
      setInitialJapanRegion(
        jr === 'hokkaido' || jr === 'nagano' || jr === 'tohoku_niigata' ? jr : null
      );
      setJapanReady(false);
      setScreen('atlas');
      if (!japanBundle) {
        loadJapanAtlasBundle((p) => setJapanProgress(p))
          .then((bundle) => {
            setJapanBundle(bundle);
            setJapanAtlas(bundle.atlas);
          })
          .catch(() => setJapanReady(true));
      }
      return;
    }
    setActiveCountry('china');
    const cr = activeResortMeta?.mapRegion;
    setInitialAtlasRegion(
      cr === 'xinjiang' || cr === 'chongli' || cr === 'northeast' || cr === 'west' || cr === 'central'
        ? cr
        : null
    );
    setAtlasReady(false);
    setAtlasProgress({
      percent: 90,
      stage: '正在恢复中国 3D 雪域视图',
      detail: '从本地缓存重建 3D 卫星版图',
    });
    setScreen('atlas');
  }, [activeResortMeta, japanBundle]);

  const handleGlobalCycleBgm = useCallback(() => {
    const audio = getSharedAudio();
    audio.unlock();
    const next = audio.cycleBgmTrack();
    setBgmTrackId(next);
  }, [getSharedAudio]);

  const handleGlobalToggleMute = useCallback(() => {
    const audio = getSharedAudio();
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  }, [getSharedAudio, muted]);

  const quickDropTrails = useMemo(() => {
    if (!resort) return [];
    const picked: TrailData[] = [];
    const pushUnique = (tr?: TrailData) => {
      if (tr && !picked.some((p) => p.id === tr.id) && picked.length < 8) {
        picked.push(tr);
      }
    };
    resort.trails.filter((t) => t.featured).forEach(pushUnique);
    resort.trails
      .filter((t) => t.pisteType === 'ski_jump' || t.pisteType === 'snow_park' || t.pisteType === 'halfpipe')
      .forEach(pushUnique);
    resort.trails.filter((t) => t.grooming === 'backcountry').forEach(pushUnique);
    resort.trails.forEach(pushUnique);
    return picked;
  }, [resort]);

  const handleModeChange = (nextMode: SimMode) => {
    const eng = engineRef.current;
    if (!eng) return;
    setSight('');
    setMode(nextMode);
    setDrawerOpen(false);
    setWardrobeOpen(false);
    setMobileWeatherOpen(false);
    if (nextMode === 'overview') {
      eng.enterOverviewMode();
    } else if (nextMode === 'preview') {
      const target = selectedTrail || resort?.trails[0];
      if (target) eng.enterPreviewMode(target, 0.04);
    } else if (nextMode === 'gondola') {
      eng.enterGondolaMode(0);
    } else if (nextMode === 'ski') {
      const target = selectedTrail || resort?.trails[0];
      if (target) eng.startSkiing(target, undefined, false);
    }
  };

  const selectSight = (key:string) => {
    const view = views?.find(v => v[0] === key);
    setSight(view?.[0] ?? '');
    if (view) engineRef.current?.focusLandmark(view);
    else engineRef.current?.enterOverviewMode();
  };
  const stepSight = (delta:number) => {
    const i=views.findIndex(v=>v[0]===sight);
    selectSight(views[(i+delta+views.length)%views.length][0]);
  };

  const handleSelectTrail = (t: TrailData) => {
    setSelectedTrail(t);
    setSight('');
    engineRef.current?.selectTrail(t, true);
  };

  const handlePreviewTrail = (t: TrailData) => {
    setSelectedTrail(t);
    setMode('preview');
    setDrawerOpen(false);
    engineRef.current?.enterPreviewMode(t, 0.04);
  };

  const handleSkiTrail = (t: TrailData, cruise = false) => {
    trackSkiEvent('start_skiing', { trailId: t.id, trailName: t.name, style: rideStyle, cruise });
    setSelectedTrail(t);
    setMode('ski');
    setDrawerOpen(false);
    engineRef.current?.stopChallenge();
    engineRef.current?.startSkiing(t, 0.02, cruise);
  };

  const handleStartChallenge = (id: ChallengeId) => {
    setMode('ski');
    setDrawerOpen(false);
    engineRef.current?.startChallenge(id);
  };

  const handleVirtualInput = useCallback((partial: Parameters<SkiEngine['setVirtualInput']>[0]) => {
    engineRef.current?.setVirtualInput(partial);
  }, []);

  const handleRideLift = (liftId?: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    setMode('gondola');
    setDrawerOpen(false);
    if (liftId) {
      eng.boardLift(liftId);
    } else {
      eng.enterGondolaMode();
    }
  };

  // Auto-pause 3D simulation whenever mobile device rotates to portrait; seamlessly resume on landscape!
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (viewport.isPortraitBlocked) {
      if (!eng.isPaused()) {
        portraitPausedRef.current = true;
        eng.setPaused(true);
      }
    } else if (portraitPausedRef.current) {
      portraitPausedRef.current = false;
      eng.setPaused(false);
    }
  }, [viewport.isPortraitBlocked, loading]);

  // ============================================================================
  // SCREEN 0: 3D GLOBAL EARTH ATLAS HUB (全球 3D 实景地球 · 选国家)
  // ============================================================================
  if (screen === 'globe') {
    return (
      <>
        {worldBundle && (
          <div className={viewport.isPortraitBlocked ? 'w-full h-full invisible pointer-events-none' : 'w-full h-full'}>
            <GlobalEarthHub
              bundle={worldBundle}
              compact={viewport.isCompactLandscape}
              bgmTrackId={bgmTrackId}
              muted={muted}
              trafficStats={trafficStats}
              onEnterCountry={handleEnterCountry}
              onCycleBgm={handleGlobalCycleBgm}
              onToggleMute={handleGlobalToggleMute}
              onReady={() => setWorldReady(true)}
            />
          </div>
        )}
        {!worldReady && !viewport.isPortraitBlocked && (
          <LoadingOverlay
            title="OPENSKI · 全球 3D 滑雪地球"
            subtitle="GLOBAL EARTH · NASA BLUE MARBLE · NATURAL EARTH 50M"
            progress={worldProgress}
            hint="正在构建 3D 实景地球"
          />
        )}
        <LandscapeGuard viewport={viewport} />
      </>
    );
  }

  // ============================================================================
  // SCREEN 1: 3D COUNTRY SKI ATLAS (中国 / 日本 · 国家 → 地区 → 精选雪场)
  // ============================================================================
  if (screen === 'atlas' && activeCountry === 'japan') {
    return (
      <>
        {japanAtlas && japanBundle && (
          <div className={viewport.isPortraitBlocked ? 'w-full h-full invisible pointer-events-none' : 'w-full h-full'}>
            <Japan3DMapHub
              atlas={japanAtlas}
              bundle={japanBundle}
              initialResortId={activeResortMeta?.id?.startsWith('jp_') ? activeResortMeta.id : 'jp_niseko'}
              initialRegion={initialJapanRegion}
              compact={viewport.isCompactLandscape}
              bgmTrackId={bgmTrackId}
              muted={muted}
              trafficStats={trafficStats}
              onBackToGlobe={handleBackToGlobe}
              onSelectAndEnterResort={handleEnterResort}
              onCycleBgm={handleGlobalCycleBgm}
              onToggleMute={handleGlobalToggleMute}
              onProgress={setJapanProgress}
              onReady={() => setJapanReady(true)}
            />
          </div>
        )}
        {!japanReady && !viewport.isPortraitBlocked && (
          <LoadingOverlay
            title="日本 3D JAPOW 雪域版图"
            subtitle="HOKKAIDO · NAGANO ALPS · TOHOKU · 12 ICONIC RESORTS"
            progress={japanProgress}
            hint="正在加载日本列岛 3D 地形"
          />
        )}
        <LandscapeGuard viewport={viewport} />
      </>
    );
  }

  if (screen === 'atlas') {
    return (
      <>
        {atlas && (
          <div className={viewport.isPortraitBlocked ? 'w-full h-full invisible pointer-events-none' : 'w-full h-full'}>
            <China3DMapHub
              atlas={atlas}
              atlasBundle={atlasBundle}
              initialResortId={activeResortMeta?.id ?? 'jikepulin'}
              initialRegion={initialAtlasRegion}
              compact={viewport.isCompactLandscape}
              bgmTrackId={bgmTrackId}
              muted={muted}
              trafficStats={trafficStats}
              onBackToGlobe={handleBackToGlobe}
              onSelectAndEnterResort={handleEnterResort}
              onCycleBgm={handleGlobalCycleBgm}
              onToggleMute={handleGlobalToggleMute}
              onProgress={setAtlasProgress}
              onReady={() => setAtlasReady(true)}
            />
          </div>
        )}
        {!atlasReady && !viewport.isPortraitBlocked && (
          <LoadingOverlay
            title="中国 3D 雪域实景版图"
            subtitle="5 SKI REGIONS · 42 CURATED RESORTS · SATELLITE DEM ATLAS"
            progress={atlasProgress}
            hint="首次加载自动缓存"
          />
        )}
        <LandscapeGuard viewport={viewport} />
      </>
    );
  }

  // ============================================================================
  // SCREEN 2: ACTIVE 3D REAL-TERRAIN SKI RESORT SIMULATOR
  // ============================================================================
  const enShort = (activeResortMeta?.en ?? 'JIANGJUNSHAN').split(' ')[0].toUpperCase();
  const resortTitle = activeResortMeta
    ? `${activeResortMeta.shortName} · ${enShort}`
    : '将军山 · JIANGJUNSHAN';
  const resortSub = activeResortMeta
    ? `${activeResortMeta.prefecture} ${activeResortMeta.lat.toFixed(2)}°N · ${activeResortMeta.peakElevation}M`
    : 'ALTAY 47.83°N · 1325M';
  const minimapLabel = activeResortMeta
    ? `${enShort} · ${activeResortMeta.peakElevation}M`
    : 'ALTAY · 1325M';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06090f]">
      {/* 3D WebGL Viewport (stays mounted for instant resume when rotating phone to landscape) */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 w-full h-full ${viewport.isPortraitBlocked ? 'invisible pointer-events-none' : ''}`}
      />

      {/* Suppress ALL game UI & loading overlays when in mobile portrait — show ONLY pure LandscapeGuard */}
      {!viewport.isPortraitBlocked && (
        <>
      {!loading && mode === 'overview' && !sight && showPins && (
        <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden">
          <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
            {pins.map(p => (
              <g key={p.id} stroke="white">
                <path d={`M${p.x} ${p.y}l${p.dx} ${p.dy}`} stroke="#11283c" strokeWidth="3" opacity=".55" />
                <path d={`M${p.x} ${p.y}l${p.dx} ${p.dy}`} />
                <circle cx={p.x} cy={p.y} r="3" fill={p.trail ? DIFFICULTY_INFO[p.trail.difficulty].color : '#fcbb52'} />
              </g>
            ))}
          </svg>
          {pins.map(({id,name,sub,trail,x,y,dx,dy}) => {
            const active = !!trail && selectedTrail?.id === trail.id;
            const style = {transform: `translate3d(${x+dx}px,${y+dy}px,0) translate(-50%,-50%)`};
            const box = 'absolute left-0 top-0 flex gap-1.5 items-center whitespace-nowrap px-2 py-1 text-[11px] font-semibold shadow-md border rounded-sm ';
            return trail ? (
              <button key={id} type="button" data-tag={id} style={style} aria-pressed={active}
                onClick={() => handleSelectTrail(trail)}
                className={box + 'pointer-events-auto hover:border-white ' +
                  (active ? 'bg-white text-slate-950 border-white' : 'bg-slate-950/85 text-white border-white/40')}>
                <i className="w-2 h-2 rotate-45 border border-white/50" style={{background:DIFFICULTY_INFO[trail.difficulty].color}}/>
                {name}
              </button>
            ) : (
              <div key={id} data-tag={id} style={style} className={box+'bg-[#182a3a]/90 border-amber-200/60 text-amber-100'}>
                {name}{sub && <span className="font-mono text-[10px] text-white/80">{sub}</span>}
              </div>
            );
          })}
        </div>
      )}

      {/* Minimalist AAA Top Navigation */}
      {!loading && (
        <TopBar
          resortTitle={resortTitle}
          resortSub={resortSub}
          litBy={activeResortMeta?.litBy}
          compact={viewport.isCompactLandscape}
          mode={mode}
          rideStyle={rideStyle}
          stance={stance}
          ridingSwitch={telemetry.ridingSwitch}
          effectiveStance={mode === 'ski' ? telemetry.effectiveStance : stance}
          outfitId={outfitId}
          wardrobeOpen={wardrobeOpen}
          bgmTrackId={bgmTrackId}
          muted={muted}
          drawerOpen={drawerOpen}
          onOpenAtlas={handleReturnToAtlas}
          onModeChange={handleModeChange}
          onRideStyleChange={(s) => {
            setRideStyle(s);
            setTelemetry((prev) => ({ ...prev, ridingSwitch: false, effectiveStance: stance }));
            engineRef.current?.setRideStyle(s);
          }}
          onToggleStance={() => {
            if (rideStyle === 'snowboard') {
              const cur = mode === 'ski' ? telemetry.effectiveStance : stance;
              const next: StanceMode = cur === 'regular' ? 'goofy' : 'regular';
              setStance(next);
              setTelemetry((prev) => ({ ...prev, ridingSwitch: false, effectiveStance: next }));
              engineRef.current?.setPreferredStance(next);
            } else {
              setTelemetry((prev) => ({ ...prev, ridingSwitch: !prev.ridingSwitch }));
              engineRef.current?.toggleStance();
            }
          }}
          onToggleWardrobe={() => {
            setWardrobeOpen((v) => !v);
            setDrawerOpen(false);
            setMobileWeatherOpen(false);
          }}
          onCycleBgm={handleGlobalCycleBgm}
          onToggleMute={handleGlobalToggleMute}
          onToggleDrawer={() => {
            setDrawerOpen((v) => !v);
            setWardrobeOpen(false);
            setMobileWeatherOpen(false);
          }}
          onCycleGondola={() => handleRideLift()}
        />
      )}

      {/* Tap-outside Backdrop for Mobile Modal Sheets (Wardrobe / Settings) */}
      {!loading && viewport.isCompactLandscape && (wardrobeOpen || drawerOpen) && (
        <div
          onClick={() => {
            setWardrobeOpen(false);
            setDrawerOpen(false);
          }}
          className="fixed inset-0 z-40 bg-black/40 pointer-events-auto"
        />
      )}

      {/* Sleek Designer Ski Wardrobe & Gear Customizer Popover (6 Curated Loose Alpine Kits + 1-Click Front Filmer Showcase!) */}
      {!loading && wardrobeOpen && (
        <div
          style={
            viewport.isCompactLandscape
              ? { right: 'max(10px, env(safe-area-inset-right, 10px))' }
              : undefined
          }
          className={`fixed ${
            viewport.isCompactLandscape
              ? 'top-12 bottom-2.5 z-50 w-[min(92vw,372px)] p-3 flex flex-col gap-2'
              : 'top-16 right-5 z-40 w-[336px] p-4 space-y-3'
          } game-panel pointer-events-auto shadow-2xl`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0">
            <div className="flex items-center gap-2">
              <Shirt className="w-3.5 h-3.5 text-[#e63b2e]" />
              <span className="text-[11px] font-bold tracking-[0.16em] text-white uppercase">
                角色潮牌穿搭系统
              </span>
              {!viewport.isCompactLandscape && (
                <span className="text-[9px] font-mono text-white/45">[O] 换装</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setWardrobeOpen(false)}
              className="p-1 -mr-1 text-white/60 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className={
              viewport.isCompactLandscape
                ? 'flex-1 min-h-0 overflow-y-auto touch-scroll-y space-y-2 pr-0.5'
                : 'space-y-3'
            }
          >
            <div className="grid grid-cols-2 gap-1.5">
              {OUTFIT_PRESETS.map((o) => {
                const active = outfitId === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setOutfitId(o.id);
                      trackSkiEvent('select_outfit', { outfitId: o.id });
                      engineRef.current?.setOutfit(o.id, true);
                    }}
                    className={`${viewport.isCompactLandscape ? 'p-1.5' : 'p-2'} text-left border transition flex flex-col gap-1 ${
                      active
                        ? 'bg-white text-[#0a0c10] border-white'
                        : 'bg-white/[0.04] text-white border-white/12 hover:border-white/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold tracking-wider truncate">{o.name}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span
                          className="w-2.5 h-2.5 border border-black/25"
                          style={{ backgroundColor: o.swatchPrimary }}
                        />
                        <span
                          className="w-2.5 h-2.5 border border-black/25"
                          style={{ backgroundColor: o.swatchSecondary }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/25"
                          style={{ backgroundColor: o.swatchGoggle }}
                        />
                      </div>
                    </div>
                    <div className={`text-[8px] font-mono tracking-wider truncate ${active ? 'text-[#0a0c10]/70' : 'text-white/45'}`}>
                      {o.brandTag}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="text-[10px] text-white/70 bg-white/[0.04] border border-white/10 px-2.5 py-1.5 leading-relaxed">
              {OUTFIT_PRESETS.find((o) => o.id === outfitId)?.desc}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pt-0.5 shrink-0">
            {mode !== 'ski' ? (
              <button
                type="button"
                onClick={() => {
                  const target = selectedTrail || resort?.trails[0];
                  if (target) {
                    setWardrobeOpen(false);
                    setMode('ski');
                    setCameraMode('filmer');
                    engineRef.current?.setCameraMode('filmer');
                    engineRef.current?.startSkiing(target, 0.02, true);
                  }
                }}
                className="w-full game-cta py-2 text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                开启滑行跟拍欣赏新穿搭
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const nextCam = cameraMode === 'filmer' ? 'third' : 'filmer';
                  setCameraMode(nextCam);
                  engineRef.current?.setCameraMode(nextCam);
                  if (viewport.isCompactLandscape) setWardrobeOpen(false);
                }}
                className="w-full game-btn py-2 text-[11px] font-semibold tracking-wider flex items-center justify-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraMode === 'filmer' ? '切回后方追随机位' : '切换侧前跟拍机位看正脸雪镜'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compact Live Resort Weather (Temp + %RH Humidity + Snow Quality) + Daily Crowd Strip (Overview Mode Top-Center) */}
      {!loading && mode === 'overview' && !sight && weatherInfo && crowdReport && (
        viewport.isCompactLandscape ? (
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(true);
              setWardrobeOpen(false);
            }}
            title="点击展开实时气象与客流设置"
            className="fixed top-12 left-1/2 -translate-x-1/2 z-20 min-h-[34px] game-surface px-3 py-1.5 flex items-center gap-2 pointer-events-auto whitespace-nowrap shadow-lg"
          >
            <CloudSnow className="w-3.5 h-3.5 text-white/80 shrink-0" />
            <span className="text-[10.5px] font-mono font-bold text-white">{weatherInfo.tempC}°C</span>
            <span className="text-[10px] font-mono text-sky-200/90">{weatherInfo.snowQualityLabel.slice(0, 4)}</span>
            <span className="text-white/30">|</span>
            <span className="text-[10px] font-mono text-white/85">推荐 {crowdReport.recommendationScore}</span>
          </button>
        ) : (
          <button
            onClick={() => setDrawerOpen(true)}
            title="点击调整实时气象、湿度与客流场景"
            className="fixed top-[62px] left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 flex items-center gap-3 pointer-events-auto hover:bg-white/[0.08] transition whitespace-nowrap"
          >
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-white/90">
              <CloudSnow className="w-3.5 h-3.5 text-white/75" />
              <span>{weatherInfo.tempC}°C</span>
              <span className="text-white/70">{weatherInfo.conditionLabel}</span>
              <span className="text-white/35">|</span>
              <Droplets className="w-3 h-3 text-sky-300/80" />
              <span>{weatherInfo.humidityPct}%RH</span>
              <span className="text-sky-200/85">{weatherInfo.snowQualityLabel}</span>
              <span className="text-white/35">|</span>
              <Wind className="w-3 h-3 text-white/60" />
              <span>{weatherInfo.windKmh}KM/H</span>
            </span>
            <span className="text-white/25">|</span>
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-white/90">
              <Users className="w-3.5 h-3.5 text-white/70" />
              <span>日约 {crowdReport.dailyTotalVisitors.toLocaleString()}人</span>
            </span>
            <span className="text-white/25">|</span>
            <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold">
              <span className="text-white/60">推荐值</span>
              <span className="text-white">{crowdReport.recommendationScore}</span>
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${
                  crowdReport.recommendationTier === 'avoid'
                    ? 'bg-[#e63b2e] text-white'
                    : crowdReport.recommendationTier === 'caution'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#0a0c10]'
                }`}
              >
                {crowdReport.recommendationLabel}
              </span>
            </span>
          </button>
        )
      )}

      {/* Live Resort Telemetry & Go/No-Go Recommendation Panel (Ski Mode Top-Left — Progressive Pill on Mobile!) */}
      {!loading && mode === 'ski' && weatherInfo && crowdReport && (
        (viewport.isCompactLandscape || touchControlsActive) && !mobileWeatherOpen ? (
          <button
            type="button"
            onClick={() => setMobileWeatherOpen(true)}
            style={{ left: 'max(12px, env(safe-area-inset-left, 12px))' }}
            className="fixed top-12 z-20 min-h-[30px] game-surface px-2.5 py-1 flex items-center gap-1.5 text-[10px] font-mono text-white/95 pointer-events-auto shadow-lg"
          >
            <CloudSnow className="w-3.5 h-3.5 text-sky-200 shrink-0" />
            <span className="font-bold">{weatherInfo.tempC}°C</span>
            <span className="text-sky-200/90">{weatherInfo.snowQualityLabel.slice(0, 4)}</span>
            <span className="text-white/35">·</span>
            <span>推荐{crowdReport.recommendationScore}</span>
            <ChevronDown className="w-3 h-3 text-white/65" />
          </button>
        ) : (
          <div
            onClick={() => {
              if (viewport.isCompactLandscape || touchControlsActive) {
                setMobileWeatherOpen(false);
              } else {
                setDrawerOpen(true);
              }
            }}
            title={viewport.isCompactLandscape || touchControlsActive ? '点击收起实况卡片' : '点击切换天气或客流场景'}
            style={{ left: viewport.isCompactLandscape || touchControlsActive ? 'max(12px, env(safe-area-inset-left, 12px))' : '20px' }}
            className={`fixed ${
              viewport.isCompactLandscape || touchControlsActive
                ? 'top-12 w-[238px] px-2.5 py-2 space-y-1.5 z-30'
                : 'top-[68px] w-[278px] px-3 py-2.5 space-y-2 z-20'
            } game-surface pointer-events-auto cursor-pointer hover:border-white/25 transition shadow-lg`}
          >
            {(viewport.isCompactLandscape || touchControlsActive) && (
              <div className="flex items-center justify-between border-b border-white/10 pb-1 text-[9.5px] font-mono text-white/65">
                <span>实时雪场气象与客流</span>
                <span className="flex items-center gap-0.5 text-white/80">
                  收起 <ChevronUp className="w-3 h-3" />
                </span>
              </div>
            )}
            {/* Row 1: Real Resort Weather + Humidity + Pressure */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 text-white font-semibold truncate">
                  <CloudSnow className="w-3.5 h-3.5 text-white/75 shrink-0" />
                  <span>{weatherInfo.tempC}°C</span>
                  <span className="truncate">{weatherInfo.conditionLabel}</span>
                </span>
                <span className="text-white/55 shrink-0">
                  风{weatherInfo.windKmh} · 雪{weatherInfo.snowDepthCm}CM
                </span>
              </div>
              <div className="flex items-center justify-between text-[9px] font-mono text-white/65">
                <span>湿度 {weatherInfo.humidityPct}%RH · {weatherInfo.pressureHpa}hPa</span>
                <span className="text-sky-200/85">{weatherInfo.snowQualityLabel}</span>
              </div>
            </div>

            {/* Row 2: Daily Visitor Flow & Spatial Distribution */}
            <div className="border-t border-white/10 pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-white/65 flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  日客流约 <strong className="text-white">{crowdReport.dailyTotalVisitors.toLocaleString()}</strong>
                </span>
                <span className="text-white/65">排队 ~{crowdReport.liftWaitMinutes}分</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[9px] font-mono text-white/75 bg-white/[0.04] px-1.5 py-1">
                <span>道上 {crowdReport.activeOnSlopes.toLocaleString()}</span>
                <span>山顶/准备 {crowdReport.prepAndSummit.toLocaleString()}</span>
                <span>索道 {crowdReport.inLiftQueues.toLocaleString()}</span>
              </div>
            </div>

            {/* Row 3: Go/No-Go Recommendation Index (0–100) */}
            <div className="border-t border-white/10 pt-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 font-mono">
                  <span className="text-[9px] text-white/55 tracking-wider uppercase">出行推荐值</span>
                  <span className="text-sm font-black text-white tabular-nums">{crowdReport.recommendationScore}</span>
                  <span className="text-[9px] text-white/45">/100</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                    crowdReport.recommendationTier === 'avoid'
                      ? 'bg-[#e63b2e] text-white'
                      : crowdReport.recommendationTier === 'caution'
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-[#0a0c10]'
                  }`}
                >
                  {crowdReport.recommendationLabel}
                </span>
              </div>
              <div className="w-full h-[2px] bg-white/15 mt-1 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${crowdReport.recommendationScore}%`,
                    backgroundColor: crowdReport.recommendationTier === 'avoid' ? '#e63b2e' : '#ffffff',
                  }}
                />
              </div>
              <div className="mt-1 text-[9px] text-white/60 leading-snug">{crowdReport.recommendationReason}</div>
            </div>

            {(viewport.isCompactLandscape || touchControlsActive) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileWeatherOpen(false);
                  setDrawerOpen(true);
                }}
                className="w-full game-btn py-1 text-[10px] font-semibold tracking-wider text-center"
              >
                调整天气与客流场景
              </button>
            )}
          </div>
        )
      )}

      {/* Slide-out Tactical Game Settings Drawer */}
      {!loading && drawerOpen && resort && (
        <div
          style={
            viewport.isCompactLandscape
              ? { right: 'max(10px, env(safe-area-inset-right, 10px))' }
              : undefined
          }
          className={`fixed ${
            viewport.isCompactLandscape
              ? 'top-12 bottom-2.5 z-50 w-[min(92vw,356px)] p-3.5 space-y-3.5'
              : 'top-16 right-5 z-40 w-[312px] max-h-[calc(100vh-84px)] p-4 space-y-4'
          } overflow-y-auto touch-scroll-y game-panel pointer-events-auto shadow-2xl`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-[11px] font-bold tracking-[0.16em] text-white uppercase">
              环境与装备设置
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="p-1 -mr-1 text-white/60 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {viewport.isCompactLandscape && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (rideStyle === 'snowboard') {
                    const cur = mode === 'ski' ? telemetry.effectiveStance : stance;
                    const next: StanceMode = cur === 'regular' ? 'goofy' : 'regular';
                    setStance(next);
                    setTelemetry((prev) => ({ ...prev, ridingSwitch: false, effectiveStance: next }));
                    engineRef.current?.setPreferredStance(next);
                  } else {
                    setTelemetry((prev) => ({ ...prev, ridingSwitch: !prev.ridingSwitch }));
                    engineRef.current?.toggleStance();
                  }
                }}
                className="game-btn py-2 px-2.5 text-[10.5px] font-semibold flex items-center justify-center gap-1.5"
              >
                <span>
                  {rideStyle === 'snowboard'
                    ? (mode === 'ski' ? telemetry.effectiveStance : stance) === 'regular'
                      ? '站姿：左脚 Regular'
                      : '站姿：右脚 Goofy'
                    : telemetry.ridingSwitch
                    ? '姿态：双板倒滑'
                    : '姿态：双板正滑'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleGlobalToggleMute}
                className="game-btn py-2 px-2.5 text-[10.5px] font-semibold flex items-center justify-center gap-1.5"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-white/45" /> : <Volume2 className="w-3.5 h-3.5 text-[#e63b2e]" />}
                <span>{muted ? '音效：已静音' : '音效：开启中'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleReturnToAtlas}
            className="w-full game-btn py-2 px-3 text-[11px] font-bold tracking-wider flex items-center justify-center gap-2 border-white/25 hover:border-[#e63b2e] hover:bg-[#e63b2e]/15"
          >
            <Globe className="w-3.5 h-3.5 text-[#e63b2e]" />
            <span>返回 3D 滑雪版图 · 切换地区与雪场</span>
          </button>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-white/60">
              <span>画质</span>
              <span className="tabular-nums">{renderStatus}</span>
            </div>
            <div role="group" aria-label="画质" className="grid grid-cols-5 gap-1">
              {(Object.keys(QUALITY_LABELS) as QualityMode[]).map(value => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={value === quality}
                  className={`py-2 text-[11px] font-semibold ${value === quality ? 'game-btn-active' : 'game-btn'}`}
                  onClick={() => {
                    engineRef.current?.setQuality(value);
                    setQuality(value);
                    saveQuality(value);
                  }}
                >
                  {QUALITY_LABELS[value]}
                </button>
              ))}
            </div>
          </div>

          {vibrationAvailable() && (
            <button type="button" aria-pressed={feedback}
              className={`w-full py-2 text-[11px] font-semibold ${feedback ? 'game-btn-active' : 'game-btn'}`}
              onClick={() => {
                engineRef.current?.feedback.setEnabled(!feedback);
                setFeedback(!feedback);
              }}>
              滑行触感 · {feedback ? '已开启' : '已关闭'}
            </button>
          )}

          {/* Time of Day */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono tracking-widest text-white/50 uppercase">时段与真实太阳高度角</div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'morning', label: '清晨' },
                  { id: 'noon', label: '正午' },
                  { id: 'sunset', label: '落日' },
                  { id: 'night', label: '夜场' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setTimeOfDay(t.id);
                    engineRef.current?.setTimeOfDay(t.id);
                  }}
                  className={`py-1.5 text-[11px] font-semibold transition ${
                    timeOfDay === t.id ? 'game-btn-active' : 'game-btn'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Resort Live Weather Simulation (Open-Meteo Temp + %RH + hPa) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-widest text-white/50 uppercase">
              <span>{activeResortMeta?.shortName ?? '雪场'}实况气象</span>
              {weatherInfo && <span className="text-white/70">{weatherInfo.updatedLabel}</span>}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'live', label: '实时' },
                  { id: 'clear', label: '晴朗' },
                  { id: 'light_snow', label: '小雪' },
                  { id: 'heavy_snow', label: '大雪' },
                  { id: 'windy', label: '强风' },
                ] as const
              ).map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    setWeatherMode(w.id);
                    engineRef.current?.setWeatherMode(w.id);
                  }}
                  className={`py-1.5 text-[10px] font-semibold transition ${
                    weatherMode === w.id ? 'game-btn-active' : 'game-btn'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            {weatherInfo && (
              <div className="bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-[9.5px] font-mono text-white/75 flex items-center justify-between">
                <span>
                  {weatherInfo.tempC}°C · {weatherInfo.humidityPct}%RH · {weatherInfo.pressureHpa}hPa
                </span>
                <span className="text-sky-200/90">{weatherInfo.snowQualityLabel}</span>
              </div>
            )}
          </div>

          {/* Realistic Daily Crowd Flow Scenario */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-widest text-white/50 uppercase">
              <span>雪场日客流模拟</span>
              {crowdReport && (
                <span className="text-white/80">约 {crowdReport.dailyTotalVisitors.toLocaleString()} 人/日</span>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'auto', label: '今日' },
                  { id: 'empty', label: '包场' },
                  { id: 'normal', label: '平日' },
                  { id: 'peak', label: '旺季' },
                  { id: 'holiday', label: '春节' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setCrowdLevel(c.id);
                    engineRef.current?.setCrowdLevel(c.id);
                  }}
                  className={`py-1.5 text-[10px] font-semibold transition ${
                    crowdLevel === c.id ? 'game-btn-active' : 'game-btn'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {crowdReport && (
              <div className="bg-white/[0.04] border border-white/10 p-2 space-y-1 text-[10px] font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-white/60">出行推荐指数</span>
                  <span className="flex items-center gap-1.5">
                    <strong className="text-white">{crowdReport.recommendationScore}/100</strong>
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-bold ${
                        crowdReport.recommendationTier === 'avoid'
                          ? 'bg-[#e63b2e] text-white'
                          : crowdReport.recommendationTier === 'caution'
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-[#0a0c10]'
                      }`}
                    >
                      {crowdReport.recommendationLabel}
                    </span>
                  </span>
                </div>
                <div className="text-[9px] text-white/55">
                  雪道 {crowdReport.activeOnSlopes.toLocaleString()} · 山顶/准备 {crowdReport.prepAndSummit.toLocaleString()} · 索道 {crowdReport.inLiftQueues.toLocaleString()} · 大厅 {crowdReport.inBaseLodge.toLocaleString()}
                </div>
                <div className="text-[9px] text-white/75 leading-relaxed">{crowdReport.recommendationReason}</div>
              </div>
            )}
          </div>

          {/* Slope Heatmap & Optional First-Person Goggle Rim */}
          <div className="space-y-2 pt-1 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white/80 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#e63b2e]" />
                真实坡度热力图层
              </span>
              <button
                onClick={() => {
                  const next = !heatmap;
                  setHeatmap(next);
                  engineRef.current?.setHeatmap(next);
                }}
                className={`px-3 py-1 text-[10px] font-mono font-bold transition ${
                  heatmap ? 'bg-[#e63b2e] text-white' : 'game-btn'
                }`}
              >
                {heatmap ? 'ON' : 'OFF'}
              </button>
            </div>
            {engineRef.current?.quality.ao && (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-white/80">环境光遮蔽 (GTAO)</span>
                <button
                  onClick={() => {
                    const next = !ambientOcclusion;
                    setAmbientOcclusion(next);
                    engineRef.current?.setAmbientOcclusion(next);
                  }}
                  className={`px-3 py-1 text-[10px] font-mono font-bold transition ${
                    ambientOcclusion ? 'bg-white text-[#0a0c10]' : 'game-btn'
                  }`}
                >
                  {ambientOcclusion ? 'ON' : 'OFF'}
                </button>
              </div>
            )}
            <label className="flex items-center justify-between gap-3 text-[11px] text-white/80">
              镜头动态
              <input type="range" className="w-28 accent-white" min="0" max="1" step="0.05"
                value={cameraMotion} onChange={event => {
                  const value = event.currentTarget.valueAsNumber;
                  setCameraMotion(value);
                  if (engineRef.current) engineRef.current.cameraMotion = value;
                  try { localStorage.setItem('openski.cameraMotion',String(value)); } catch { /* Session only. */ }
                }} />
              <span className="w-8 text-right font-mono">{Math.round(cameraMotion*100)}%</span>
            </label>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white/80">第一人称雪镜边框</span>
              <button
                onClick={() => setGoggleRim((v) => !v)}
                className={`px-3 py-1 text-[10px] font-mono font-bold transition ${
                  goggleRim ? 'bg-white text-[#0a0c10]' : 'game-btn'
                }`}
              >
                {goggleRim ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white/80">移动端虚拟摇杆触控</span>
              <button
                onClick={() => setTouchControlsOverride(!touchControlsActive)}
                className={`px-3 py-1 text-[10px] font-mono font-bold transition ${
                  touchControlsActive ? 'bg-[#e63b2e] text-white' : 'game-btn'
                }`}
              >
                {touchControlsActive ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Ski Resort BGM Radio */}
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="text-[10px] font-mono tracking-widest text-white/50 uppercase flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Music className="w-3 h-3 text-[#e63b2e]" />
                雪场音乐电台 [N]
              </span>
              <span className="text-[9px] text-white/40">保留雪板摩擦声</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {BGM_TRACKS.map((tr) => {
                const active = bgmTrackId === tr.id;
                return (
                  <button
                    key={tr.id}
                    onClick={() => {
                      const audio = getSharedAudio();
                      audio.unlock();
                      audio.setBgmTrack(tr.id);
                      setBgmTrackId(tr.id);
                    }}
                    className={`px-2 py-1.5 text-[11px] text-left truncate transition ${
                      active ? 'bg-white text-[#0a0c10] font-bold' : 'game-btn text-white/80'
                    }`}
                    title={tr.subtitle}
                  >
                    ♪ {tr.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Native Alpine Trail Challenges */}
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="text-[10px] font-mono tracking-widest text-white/50 uppercase flex items-center gap-1.5">
              <Trophy className="w-3 h-3 text-[#e63b2e]" />
              {activeResortMeta?.shortName ?? '雪场'}实景挑战赛
            </div>
            <div className="space-y-1">
              {challengeDefs.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => handleStartChallenge(ch.id)}
                  className="w-full game-btn px-2.5 py-1.5 text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-white truncate">{ch.title}</div>
                    <div className="text-[9px] text-white/50 truncate">{ch.desc}</div>
                  </div>
                  <span className="text-[9px] font-mono text-white/75 shrink-0">
                    {engineRef.current?.challenges.getBestLabel(ch) ?? '未挑战'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Quick Drop-in Runs */}
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="text-[10px] font-mono tracking-widest text-white/50 uppercase">
              精选雪道一键空降
            </div>
            <div className="grid grid-cols-2 gap-1">
              {quickDropTrails.map((tr) => {
                const di = DIFFICULTY_INFO[tr.difficulty] ?? DIFFICULTY_INFO.intermediate;
                return (
                  <button
                    key={tr.id}
                    onClick={() => handleSkiTrail(tr, false)}
                    className="game-btn px-2 py-1.5 text-[11px] flex items-center gap-1.5 text-left truncate"
                  >
                    <span
                      className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                        tr.difficulty === 'expert' ? 'border border-white/85' : ''
                      }`}
                      style={{ backgroundColor: di.color }}
                    />
                    <span className="truncate">{tr.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subtle OpenSki Site Visitor Telemetry Footer */}
          {trafficStats && (
            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-white/55">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>OpenSki 站点实况</span>
              </span>
              <span>
                累计 <strong className="text-white/90">{trafficStats.pv.toLocaleString()}</strong> 次 · 雪友{' '}
                <strong className="text-white/90">{trafficStats.uv.toLocaleString()}</strong> 人
              </span>
            </div>
          )}
        </div>
      )}

      {/* Overview Mode: Left Tactical Trail Roster + Bottom Minimal Action Bar */}
      {!loading && resort && mode === 'overview' && (
        <>
          {!sight && <TrailSidebar
            trails={resort.trails}
            lifts={resort.lifts}
            selectedTrail={selectedTrail}
            compact={viewport.isCompactLandscape}
            onSelectTrail={handleSelectTrail}
            onPreviewTrail={handlePreviewTrail}
            onSkiTrail={handleSkiTrail}
            onRideLift={(liftId) => handleRideLift(liftId)}
          />}

          {selectedTrail && (
            <div
              className={`fixed ${
                viewport.isCompactLandscape
                  ? 'bottom-2.5 px-3 py-1.5 gap-2.5 max-w-[94vw]'
                  : 'bottom-5 px-4 py-2.5 gap-4'
              } left-1/2 -translate-x-1/2 z-20 game-panel flex items-center pointer-events-auto whitespace-nowrap`}
            >
              {sight ? <button className="game-btn px-3 py-1.5 text-xs" onClick={()=>stepSight(-1)} aria-label="上一处地标">‹ 上一处</button>
                : <div className="text-xs flex items-center gap-2 min-w-0 overflow-hidden">
                <span
                  className={`w-2 h-2 rotate-45 shrink-0 ${
                    selectedTrail.difficulty === 'expert' ? 'border border-white/85' : ''
                  }`}
                  style={{ backgroundColor: (DIFFICULTY_INFO[selectedTrail.difficulty] ?? DIFFICULTY_INFO.intermediate).color }}
                />
                <span className="font-bold tracking-wider text-white truncate max-w-[140px] md:max-w-none">
                  {selectedTrail.name}
                </span>
                <span className="font-mono text-[10.5px] text-white/55 hidden lg:inline">
                  {selectedTrail.length}M · DROP {selectedTrail.verticalDrop}M · MAX {selectedTrail.maxSlope}°
                </span>
              </div>}
              {views && <select aria-label="地标近景" value={sight} className="game-btn px-2 py-1.5 text-[11px] cursor-pointer max-w-[126px]"
                onChange={e => selectSight(e.target.value)}>
                <option value="" className="text-black">{sight ? '返回全景' : '地标近景'}</option>
                {views.map(([key,name]) => <option value={key} key={key} className="text-black">{name}</option>)}
              </select>}
              {sight ? <>
                <button className="game-btn px-3 py-1.5 text-xs" onClick={()=>stepSight(1)} aria-label="下一处地标">下一处 ›</button>
                <button className="game-btn px-2 py-1.5 text-[11px]" onClick={() => handleModeChange('overview')}>返回全景</button>
              </>
                : <button type="button" aria-pressed={showPins} onClick={() => setShowPins(!showPins)}
                className="game-btn px-2 py-1.5 text-[11px]">{showPins ? '隐藏标注' : '显示标注'}</button>}
              {!sight && <><button
                type="button"
                onClick={() => handlePreviewTrail(selectedTrail)}
                className={`game-btn ${viewport.isCompactLandscape ? 'px-2.5 py-1.5 text-[10.5px]' : 'px-3 py-1.5 text-[11px]'} font-semibold flex items-center gap-1`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{viewport.isCompactLandscape ? '视角' : '实地视角'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSkiTrail(selectedTrail, false)}
                className={`game-cta ${viewport.isCompactLandscape ? 'px-3 py-1.5 text-[10.5px]' : 'px-4 py-1.5 text-[11px]'} font-bold tracking-wider flex items-center gap-1`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>开始滑降</span>
              </button></>}
            </div>
          )}
        </>
      )}

      {/* Sightline Preview Mode */}
      {!loading && mode === 'preview' && selectedTrail && (
        <PreviewControls
          trail={selectedTrail}
          info={previewInfo}
          focalMm={focalMm}
          compact={viewport.isCompactLandscape}
          onProgressChange={(p) => engineRef.current?.setPreviewProgress(p)}
          onFocalChange={(mm) => {
            setFocalMm(mm);
            engineRef.current?.setPreviewFocalMm(mm);
          }}
          onStartSkiHere={(cruise) => {
            setMode('ski');
            engineRef.current?.startSkiing(selectedTrail, previewInfo.progress, cruise);
          }}
          onBackOverview={() => handleModeChange('overview')}
        />
      )}

      {/* Authentic Live Lift Ride Simulation HUD */}
      {!loading && mode === 'gondola' && liftRide && (
        <div
          className={`fixed ${
            viewport.isCompactLandscape
              ? 'bottom-2.5 px-3 py-2 gap-1.5 w-[min(94vw,640px)]'
              : 'bottom-6 px-5 py-3 gap-2.5 min-w-[560px] max-w-[92vw]'
          } left-1/2 -translate-x-1/2 z-30 game-panel flex flex-col pointer-events-auto`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 bg-[#e63b2e] animate-pulse shrink-0" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold tracking-wider text-white">{liftRide.name}</span>
                  <span className="px-1.5 py-0.5 bg-white/10 text-[9px] font-mono text-white/80">
                    {liftRide.categoryLabel}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-white/60 mt-0.5 flex items-center gap-2">
                  <span>
                    实时 {liftRide.currentSpeedMs.toFixed(liftRide.nominalSpeedMs < 1 ? 2 : 1)} M/S
                    {liftRide.nominalSpeedMs > liftRide.currentSpeedMs + 0.4 ? ' (进出站减速)' : ''}
                  </span>
                  <span>·</span>
                  <span>
                    海拔 {liftRide.elevationM}M / {liftRide.topElev}M
                  </span>
                  <span>·</span>
                  <span>
                    预计剩余{' '}
                    {Math.floor(liftRide.remainingSec / 60) > 0
                      ? `${Math.floor(liftRide.remainingSec / 60)}分${(liftRide.remainingSec % 60).toString().padStart(2, '0')}秒`
                      : `${liftRide.remainingSec}秒`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center border border-white/12 bg-black/30">
                {([1, 2, 4, 8] as const).map((sc) => (
                  <button
                    key={sc}
                    onClick={() => engineRef.current?.setLiftTimeScale(sc)}
                    title={sc === 1 ? '1× 真实物理速度' : `${sc}× 加速上山`}
                    className={`px-2 py-1 text-[10px] font-mono font-bold transition ${
                      liftRide.timeScale === sc ? 'bg-white text-[#0a0c10]' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {sc}×
                  </button>
                ))}
              </div>
              <button
                onClick={() => engineRef.current?.setLiftCamView(liftRide.camView === 'inside' ? 'outside' : 'inside')}
                className="game-btn px-2.5 py-1.5 text-[10px] font-semibold flex items-center gap-1"
              >
                <Eye className="w-3 h-3" />
                {liftRide.camView === 'inside' ? '外部跟拍 [V]' : '座舱视角 [V]'}
              </button>
              <button
                onClick={() => handleRideLift()}
                className="game-btn px-2.5 py-1.5 text-[10px] font-semibold flex items-center gap-1"
              >
                <CableCar className="w-3 h-3" />
                换索道
              </button>
              <button
                onClick={() => engineRef.current?.dismountLiftAtSummit()}
                className="game-cta px-3.5 py-1.5 text-[11px] font-bold tracking-wider flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                山顶下车开滑
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-[9px] font-mono text-white/50">{liftRide.baseElev}M 起点站</span>
            <div className="flex-1 h-[3px] bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#e63b2e] transition-all duration-100"
                style={{ width: `${Math.max(1, liftRide.progress * 100)}%` }}
              />
            </div>
            <span className="text-[9px] font-mono text-white/80 tabular-nums">
              {Math.round(liftRide.progress * 100)}% · {liftRide.topElev}M 山顶站
            </span>
            <span className="text-[9px] font-mono text-white/40 ml-1">{liftRide.camView === 'inside' ? '拖动转头观景' : '拖动调整机位'}</span>
          </div>
        </div>
      )}

      {/* Optional Minimalist Ski Goggle Optical Rim Overlay (First-Person POV only) */}
      {!loading && mode === 'ski' && cameraMode === 'first' && goggleRim && (
        <div
          className="fixed inset-0 pointer-events-none z-10"
          style={{
            boxShadow: 'inset 0 0 95px 38px rgba(8, 12, 20, 0.72)',
            borderRadius: '44px',
          }}
        />
      )}

      {/* Minimalist Steep-Style Ski HUD */}
      {!loading && resort && mode === 'ski' && (
        <SkiHUD
          telemetry={telemetry}
          cameraMode={cameraMode}
          rideStyle={rideStyle}
          technique={technique}
          autoCruise={autoCruise}
          touchControlsActive={touchControlsActive}
          compact={viewport.isCompactLandscape}
          challenge={challengeStatus}
          nearbyLift={nearbyLift}
          onCameraModeChange={(cm) => {
            setCameraMode(cm);
            engineRef.current?.setCameraMode(cm);
          }}
          onTechniqueChange={(tech) => {
            setTechnique(tech);
            engineRef.current?.setTechnique(tech);
          }}
          onToggleAutoCruise={() => engineRef.current?.setAutoCruise(!autoCruise)}
          onRespawn={() => engineRef.current?.respawnCurrentRun()}
          onStopChallenge={() => engineRef.current?.stopChallenge()}
          onBoardLift={(liftId) => handleRideLift(liftId)}
        />
      )}

      {/* Dual-Thumb Mobile & Tablet Landscape Virtual Joystick + Action Buttons */}
      {!loading && resort && mode === 'ski' && touchControlsActive && (
        <MobileTouchControls
          compact={viewport.isCompactLandscape}
          airborne={telemetry.airborne}
          ollieCharge={telemetry.ollieCharge}
          onVirtualInput={handleVirtualInput}
        />
      )}

      {/* Dynamic Topographic Minimap (Hidden in Ski mode on touch devices so top-right speedometer stays spacious!) */}
      {!loading && resort && !(sight && mode === 'overview') && !drawerOpen && !wardrobeOpen && mode !== 'gondola' && !(mode === 'ski' && touchControlsActive) && (
        <Minimap
          trails={resort.trails}
          selectedTrailId={selectedTrail?.id ?? null}
          locationLabel={minimapLabel}
          playerX={telemetry.posX}
          playerZ={telemetry.posZ}
          headingDeg={telemetry.headingDeg}
          showPlayer={mode === 'ski'}
          compact={viewport.isCompactLandscape}
          onDropIn={(wx, wz) => engineRef.current?.dropInAtWorldPoint(wx, wz)}
        />
      )}

          {/* Real Streaming Progress Loading Screen */}
          {loading && (
            <LoadingOverlay
              title={activeResortMeta ? `${activeResortMeta.prefecture} · ${activeResortMeta.shortName}` : '阿勒泰 · 将军山'}
              subtitle={
                activeResortMeta
                  ? `SATELLITE DEM · ${activeResortMeta.totalTrails} RUNS · ${activeResortMeta.totalLifts} LIFTS · PEAK ${activeResortMeta.peakElevation}M`
                  : 'REAL DEM · 32 RUNS · 15 LIFTS · RIGGED ATHLETE'
              }
              progress={resortProgress}
              hint="模型切场自动复用"
              litBy={activeResortMeta?.litBy}
            />
          )}
        </>
      )}

      {/* Mandatory Pure Landscape Mask for Portrait Phones & Tablets */}
      <LandscapeGuard viewport={viewport} />
    </div>
  );
}

export default App;
