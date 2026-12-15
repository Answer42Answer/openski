import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Mountain,
  Sparkles,
  Thermometer,
  Droplets,
  Wind,
  ArrowRight,
  Lock,
  Music,
  Volume2,
  VolumeX,
  Compass,
  MapPin,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import type {
  ChinaAtlasData,
  LiveWeatherInfo,
  PlannedResortItem,
  ResortRegistryItem,
} from '../types';
import { BGM_TRACKS, type BgmTrackId } from '../engine/AlpineAudio';
import { contextFromRegistry, fetchResortLiveWeather } from '../engine/ResortLiveData';
import { assetUrl } from '../utils/assetUrl';
import { OpenSkiMark } from './OpenSkiLogo';
import { isMobilePerformanceTier } from '../utils/deviceTier';
import type { ChinaAtlasBundle, ChinaReliefMeta, LoadingProgress } from '../utils/assetLoader';
import type { SiteTrafficStats } from '../utils/siteAnalytics';

interface China3DMapHubProps {
  atlas: ChinaAtlasData;
  atlasBundle?: ChinaAtlasBundle | null;
  initialResortId?: string;
  compact?: boolean;
  bgmTrackId: BgmTrackId;
  muted: boolean;
  trafficStats?: SiteTrafficStats | null;
  onSelectAndEnterResort: (resort: ResortRegistryItem) => void;
  onCycleBgm: () => void;
  onToggleMute: () => void;
  onProgress?: (progress: LoadingProgress) => void;
  onReady?: () => void;
}

type MapFocusRegion = 'china' | 'xinjiang' | 'northeast' | 'chongli' | 'east_central' | 'west';
type VenueFilter = 'all' | 'lit' | 'major';

interface ProjectedPin {
  id: string;
  shortName: string;
  grade: string;
  peakElev: number;
  status: 'lit' | 'planned';
  tier: 1 | 2 | 3;
  ax: number; // exact 3D mountain ground/tip screen X
  ay: number; // exact 3D mountain ground/tip screen Y
  x: number;  // de-overlapped label screen X
  y: number;  // de-overlapped label screen Y
  visible: boolean;
}

const LON_CENTER = 103.8;
const LAT_CENTER = 36.2;
const LAT_SCALE = 2.08;

/** Cosine-corrected geographic projection: preserves true China & high-latitude Xinjiang (44–49°N) proportions! */
function lonLatToMapXZ(lon: number, lat: number): [number, number] {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  return [(lon - LON_CENTER) * cosLat * 2.08, -(lat - LAT_CENTER) * LAT_SCALE];
}

function getProvinceReliefHeight(name: string, lon: number, lat: number): number {
  if (name.includes('西藏') || name.includes('青海')) return 2.35;
  if (name.includes('新疆')) return 1.85;
  if (name.includes('四川') || name.includes('甘肃') || name.includes('云南')) return 1.45;
  if (name.includes('内蒙古') || name.includes('山西') || name.includes('陕西') || name.includes('贵州')) return 1.15;
  if (lat > 41 && lon > 118) return 1.05; // Northeast Changbai / Khingan
  return 0.78;
}

/** Official 10-Dash Maritime Boundary Line of China (南海十段线, including East of Taiwan) */
const CHINA_TEN_DASH_SEGMENTS: [[number, number], [number, number]][] = [
  [[109.1, 16.4], [109.6, 14.8]],
  [[109.6, 12.6], [109.2, 10.6]],
  [[108.9, 8.6], [109.6, 6.7]],
  [[110.2, 5.2], [111.5, 4.1]],
  [[112.1, 3.8], [113.5, 4.4]],
  [[114.6, 5.4], [115.8, 6.8]],
  [[117.1, 8.2], [118.2, 9.8]],
  [[119.0, 11.4], [119.2, 13.4]],
  [[119.4, 15.2], [119.7, 17.5]],
  [[121.6, 20.6], [122.4, 22.8]],
];

/** Key South China Sea & East China Sea archipelago markers for crisp 3D territorial visibility */
const SCS_ISLAND_MARKERS: { name: string; lon: number; lat: number; radius: number }[] = [
  { name: '东沙群岛', lon: 116.72, lat: 20.70, radius: 0.24 },
  { name: '西沙群岛', lon: 112.33, lat: 16.83, radius: 0.34 },
  { name: '中沙群岛', lon: 114.40, lat: 15.80, radius: 0.26 },
  { name: '黄岩岛', lon: 117.75, lat: 15.15, radius: 0.22 },
  { name: '南沙群岛', lon: 114.36, lat: 10.38, radius: 0.38 },
  { name: '永暑礁', lon: 112.89, lat: 9.55, radius: 0.24 },
  { name: '美济礁', lon: 115.53, lat: 9.90, radius: 0.24 },
  { name: '曾母暗沙', lon: 112.27, lat: 3.97, radius: 0.24 },
  { name: '钓鱼岛', lon: 123.47, lat: 25.74, radius: 0.20 },
];

export const China3DMapHub: React.FC<China3DMapHubProps> = ({
  atlas,
  atlasBundle = null,
  initialResortId = 'jiangjunshan',
  compact = false,
  bgmTrackId,
  muted,
  trafficStats,
  onSelectAndEnterResort,
  onCycleBgm,
  onToggleMute,
  onProgress,
  onReady,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const onProgressRef = useRef(onProgress);
  const onReadyRef = useRef(onReady);
  onProgressRef.current = onProgress;
  onReadyRef.current = onReady;
  const [focusRegion, setFocusRegion] = useState<MapFocusRegion>('china');
  const [venueFilter, setVenueFilter] = useState<VenueFilter>('all');
  const [selectedLitId, setSelectedLitId] = useState<string>(initialResortId);
  const [selectedPlanned, setSelectedPlanned] = useState<PlannedResortItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [listLimit, setListLimit] = useState(() => (compact ? 16 : 24));
  const [zoomTier, setZoomTier] = useState<1 | 2 | 3>(1);
  const [pins, setPins] = useState<ProjectedPin[]>([]);
  const [liveWxMap, setLiveWxMap] = useState<Record<string, LiveWeatherInfo>>({});

  const camGoalPosRef = useRef(new THREE.Vector3(-2, 62, 58));
  const camGoalLookRef = useRef(new THREE.Vector3(-2, 0, 2));
  const flyActiveRef = useRef(false);
  const venueFilterRef = useRef<VenueFilter>('all');
  const selectedLitIdRef = useRef<string>(initialResortId);
  const selectedPlannedIdRef = useRef<string | null>(null);
  const tier1OutdoorObjsRef = useRef<THREE.Object3D[]>([]);
  const tier2OutdoorObjsRef = useRef<THREE.Object3D[]>([]);
  const tier3OutdoorObjsRef = useRef<THREE.Object3D[]>([]);
  const selectedPlannedRingRef = useRef<THREE.Mesh | null>(null);
  const plannedAnchorPosRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const forcePinSyncRef = useRef<() => void>(() => {});

  const outdoorResorts = useMemo(
    () => atlas.plannedResorts.filter((p) => (p.venueType ?? 'outdoor') !== 'indoor'),
    [atlas.plannedResorts]
  );

  const plannedCounts = useMemo(() => {
    let major = 0;
    for (const p of outdoorResorts) {
      if ((p.tier ?? (p.featured ? 1 : 3)) <= 2) major++;
    }
    return { major, total: outdoorResorts.length };
  }, [outdoorResorts]);

  const selectedLit = useMemo(
    () => atlas.activeResorts.find((r) => r.id === selectedLitId) ?? atlas.activeResorts[0],
    [atlas.activeResorts, selectedLitId]
  );
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => compact);
  const [rightCollapsed, setRightCollapsed] = useState(true);
  const panels = useRef({ compact, leftCollapsed, rightCollapsed });
  const national = useRef(true);
  useEffect(() => {
    panels.current = { compact, leftCollapsed, rightCollapsed };
    forcePinSyncRef.current();
  }, [compact, leftCollapsed, rightCollapsed]);

  // Centre the relief in the open viewport. The national view leaves room for
  // the directory, while the resort dossier opens on demand.
  function frameChina() {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    const left = panels.current.compact ? 0 : 328;
    const distance = Math.max(103, Math.min(185, 133 * h / Math.max(1, w - left)));
    const x = -left * distance * Math.tan(21 * Math.PI / 180) / h;
    camGoalLookRef.current.set(x, 0, 0);
    camGoalPosRef.current.set(x, distance * .8, distance * .6);
  }
  useEffect(() => {
    setLeftCollapsed(compact);
  }, [compact]);

  const REGION_PROVINCES: Record<string, string[]> = {
    xinjiang: ['新疆维吾尔自治区'],
    northeast: ['吉林省', '黑龙江省', '辽宁省'],
    chongli: ['北京市', '天津市', '河北省', '山西省', '内蒙古自治区'],
    east_central: ['浙江省', '江苏省', '安徽省', '山东省', '河南省', '湖北省', '湖南省'],
    west: ['四川省', '重庆市', '贵州省', '云南省', '陕西省', '甘肃省', '青海省', '宁夏回族自治区'],
  };
  const regionLitCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [k, provs] of Object.entries(REGION_PROVINCES)) {
      out[k] = atlas.activeResorts.filter((r) => provs.includes(r.province)).length;
    }
    return out;
  }, [atlas.activeResorts]);
  const REGION_TITLES: Record<string, string> = {
    xinjiang: '新疆',
    northeast: '东北',
    chongli: '华北',
    east_central: '华中/华东',
    west: '西南/西北',
  };
  const regionTitle = REGION_TITLES[focusRegion] ?? '全国';
  const activeProvs = focusRegion !== 'china' ? REGION_PROVINCES[focusRegion] : undefined;
  const regionList = useMemo(() => {
    if (!activeProvs || searchQuery.trim()) return atlas.activeResorts;
    const filtered = atlas.activeResorts.filter((r) => activeProvs.includes(r.province));
    return filtered.length > 0 ? filtered : atlas.activeResorts;
  }, [atlas.activeResorts, activeProvs, searchQuery]);
  const regional = Boolean(activeProvs && !searchQuery.trim());
  const directoryCounts = useMemo(() => {
    if (!activeProvs) return plannedCounts;
    const entries = outdoorResorts.filter((p) => activeProvs.includes(p.province));
    return { total: entries.length, major: entries.filter((p) => (p.tier ?? (p.featured ? 1 : 3)) <= 2).length };
  }, [activeProvs, outdoorResorts, plannedCounts]);
  const filteredLitResorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return regionList;
    return atlas.activeResorts.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.shortName.toLowerCase().includes(q) ||
        r.en.toLowerCase().includes(q) ||
        r.province.includes(q) || r.region.includes(q) ||
        (r.id === 'jl_songhuahu' && '万科松花湖'.includes(q)) ||
        (r.id === 'jl_changbaishan_luneng' && '长白山鲁能胜地'.includes(q)) ||
        r.prefecture.toLowerCase().includes(q) ||
        r.mountainRange.toLowerCase().includes(q)
    );
  }, [atlas.activeResorts, regionList, searchQuery]);

  const filteredPlannedResorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return outdoorResorts.filter((p) => {
      const t = p.tier ?? (p.featured ? 1 : 3);
      if (venueFilter === 'lit') return false;
      if (!q && activeProvs && !activeProvs.includes(p.province)) return false;
      if (venueFilter === 'major' && t > 2) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortName.toLowerCase().includes(q) ||
        p.province.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.note.toLowerCase().includes(q)
      );
    });
  }, [outdoorResorts, searchQuery, venueFilter, activeProvs]);

  // Sync filter & active selection refs cleanly (3D layer visibility + opacity smoothly follows zoomTier + filter!)
  useEffect(() => {
    venueFilterRef.current = venueFilter;
    forcePinSyncRef.current();
  }, [venueFilter]);

  useEffect(() => {
    selectedLitIdRef.current = selectedLitId;
    forcePinSyncRef.current();
  }, [selectedLitId]);

  useEffect(() => {
    selectedPlannedIdRef.current = selectedPlanned?.id ?? null;
    const ring = selectedPlannedRingRef.current;
    if (ring) {
      if (selectedPlanned) {
        const pos = plannedAnchorPosRef.current.get(selectedPlanned.id);
        if (pos) {
          ring.position.set(pos.x, pos.y - 0.11, pos.z);
          ring.visible = true;
          (ring.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
        } else {
          ring.visible = false;
        }
      } else {
        ring.visible = false;
      }
    }
    forcePinSyncRef.current();
  }, [selectedPlanned]);

  // Fetch real-time Open-Meteo temperature, %RH humidity & snow quality for the highlighted Xinjiang resort!
  useEffect(() => {
    if (!selectedLit || liveWxMap[selectedLit.id]) return;
    let cancelled = false;
    fetchResortLiveWeather(contextFromRegistry(selectedLit)).then((wx) => {
      if (cancelled) return;
      setLiveWxMap((prev) => ({ ...prev, [selectedLit.id]: wx }));
    });
    return () => {
      cancelled = true;
    };
  }, [selectedLit, liveWxMap]);

  const flyToRegion = (region: MapFocusRegion) => {
    national.current = region === 'china';
    setFocusRegion(region);
    setSearchQuery('');
    if (region !== 'china') {
      const regProvs = REGION_PROVINCES[region];
      const regResorts = regProvs ? atlas.activeResorts.filter((r) => regProvs.includes(r.province)) : [];
      if (regResorts.length > 0) {
        setSelectedPlanned(null);
        if (!regResorts.some((r) => r.id === selectedLitId)) {
          const flagship =
            regResorts.find((r) => ['jiangjunshan', 'jl_beidahu', 'he_wanlong', 'sc_xiling', 'shennongjia'].includes(r.id)) ??
            regResorts[0];
          setSelectedLitId(flagship.id);
        }
        setRightCollapsed(true);
        setLeftCollapsed(compact);
      }
    }
    flyActiveRef.current = true;
    if (region === 'china') {
      setRightCollapsed(true);
      setLeftCollapsed(compact);
      frameChina();
    } else if (region === 'xinjiang') {
      const [xx, xz] = lonLatToMapXZ(85.5, 43.5);
      camGoalLookRef.current.set(xx, 1.5, xz);
      camGoalPosRef.current.set(xx + 2.5, 25.5, xz + 21.5);
    } else if (region === 'northeast') {
      const [nx, nz] = lonLatToMapXZ(126.5, 43.9);
      const shift = compact ? 0 : 328 * 17.5 * Math.tan(21*Math.PI/180) / window.innerHeight;
      camGoalLookRef.current.set(nx - shift, 1.0, nz);
      camGoalPosRef.current.set(nx - shift - 1.0, 14.5, nz + 11.0);
    } else if (region === 'chongli') {
      const [cx, cz] = lonLatToMapXZ(115.6, 40.9);
      camGoalLookRef.current.set(cx, 1.0, cz);
      camGoalPosRef.current.set(cx, 18.5, cz + 15.0);
    } else if (region === 'east_central') {
      const [ex, ez] = lonLatToMapXZ(115.2, 33.2);
      camGoalLookRef.current.set(ex, 0.9, ez);
      camGoalPosRef.current.set(ex, 26.0, ez + 21.5);
    } else if (region === 'west') {
      const [wx, wz] = lonLatToMapXZ(106.5, 32.5);
      camGoalLookRef.current.set(wx, 1.2, wz);
      camGoalPosRef.current.set(wx, 24.0, wz + 19.5);
    }
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('region') === 'northeast') flyToRegion('northeast');
  }, []);

  const flyToCoordinates = (lon: number, lat: number, zoomHeight = 20.5) => {
    national.current = false;
    setRightCollapsed(false);
    if (panels.current.compact) setLeftCollapsed(true);
    const [tx, tz] = lonLatToMapXZ(lon, lat);
    camGoalLookRef.current.set(tx, 1.6, tz);
    camGoalPosRef.current.set(tx + 1.8, zoomHeight, tz + zoomHeight * 0.84);
    flyActiveRef.current = true;
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    // Bright Nordic Alpine Slate-Blue sky & subtle atmospheric depth (no longer pitch black!)
    scene.background = new THREE.Color(0x162944);
    scene.fog = new THREE.FogExp2(0x162944, 0.0018);

    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.5, 420);
    if (national.current) frameChina();
    camera.position.copy(camGoalPosRef.current);

    const mobilePerf = isMobilePerformanceTier();
    // Native TBDR hardware MSAA + Retina DPR 2.0 on mobile (~30 draw calls -> locked 60 FPS with razor-sharp satellite relief!)
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.10;
    controls.enableZoom = false; // Handled smoothly by unified MacBook trackpad pinch + mouse wheel controller
    controls.screenSpacePanning = false; // Always pan parallel to China's terrain plane
    controls.rotateSpeed = 0.48;
    controls.panSpeed = 0.65;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 9;
    controls.maxDistance = 190;
    controls.target.copy(camGoalLookRef.current);

    // MacBook Trackpad & Mouse Ergonomic Gesture Controller (1:1 Apple Maps feel — NO double-inertia overshoot!):
    // macOS trackpad wheel events already include native momentum, so we apply crisp, calm direct deltas!
    let pendingPanX = 0;
    let pendingPanZ = 0;
    let pendingZoom = 0;
    let pendingOrbitTheta = 0;
    let pendingOrbitPhi = 0;
    let lastTrackpadTs = 0;
    const tmpFwd = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpOffset = new THREE.Vector3();
    const tmpSpherical = new THREE.Spherical();

    const stopAutoFly = () => {
      flyActiveRef.current = false;
    };
    const onWheelGesture = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      flyActiveRef.current = false;

      const now = performance.now();
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);

      if (e.ctrlKey) {
        // Native macOS trackpad pinch-to-zoom (calm, accurate, zero runaway)
        pendingZoom += THREE.MathUtils.clamp(e.deltaY, -35, 35) * 0.0065;
        return;
      }

      // Distinguish MacBook trackpad two-finger slide from discrete clicky mouse scroll wheel
      const isDiscreteMouseWheel =
        absX === 0 &&
        e.deltaMode === 0 &&
        absY >= 48 &&
        (absY % 100 === 0 || absY % 120 === 0) &&
        now - lastTrackpadTs > 450;

      const isTrackpad = !isDiscreteMouseWheel && (e.deltaMode === 0 || absX > 0);
      if (isTrackpad) {
        lastTrackpadTs = now;
        const dxClamped = THREE.MathUtils.clamp(e.deltaX, -80, 80);
        const dyClamped = THREE.MathUtils.clamp(e.deltaY, -80, 80);
        if (e.altKey || e.shiftKey) {
          // Option/Shift + two-finger slide -> gentle 3D orbit rotation & tilt
          pendingOrbitTheta -= dxClamped * 0.0032;
          pendingOrbitPhi -= dyClamped * 0.0024;
        } else {
          // Standard MacBook two-finger slide -> calm 1:1 Apple Maps horizontal panning!
          const dist = camera.position.distanceTo(controls.target);
          const scale = dist * 0.00085;
          pendingPanX += dxClamped * scale;
          pendingPanZ += dyClamped * scale;
        }
      } else {
        // Standard mouse scroll wheel -> smooth zoom
        const normDelta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        pendingZoom += THREE.MathUtils.clamp(normDelta, -140, 140) * 0.0014;
      }
    };
    renderer.domElement.addEventListener('pointerdown', stopAutoFly);
    renderer.domElement.addEventListener('wheel', onWheelGesture, { passive: false, capture: true });

    // Bright Daylight-Cartographic Lighting for Natural Satellite Biomes (forests, deserts, plateaus & snow peaks!)
    const hemi = new THREE.HemisphereLight(0xf4f9ff, 0x3b587a, 1.35);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.85);
    dirLight.position.set(-34, 62, 34);
    scene.add(dirLight);

    const eastFillLight = new THREE.DirectionalLight(0xbce0ff, 0.85);
    eastFillLight.position.set(46, 42, -18);
    scene.add(eastFillLight);

    // Subtle luminous ocean plane + crisp cartographic lat/lon grid covering Mainland, Taiwan & South China Sea
    const oceanGeo = new THREE.PlaneGeometry(240, 240);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshBasicMaterial({ color: 0x163252 });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(2, -0.08, 12);
    scene.add(oceanMesh);

    const grid = new THREE.GridHelper(220, 55, 0x2c527a, 0x1e3c5e);
    grid.position.set(2, -0.05, 12);
    scene.add(grid);

    const disposables: { dispose: () => void }[] = [oceanGeo, oceanMat];
    const mapGroup = new THREE.Group();
    scene.add(mapGroup);

    const beaconHitTargets: { mesh: THREE.Object3D; id: string; status: 'lit' | 'planned' }[] = [];
    let tier1HitInst: THREE.InstancedMesh | null = null;
    let tier2HitInst: THREE.InstancedMesh | null = null;
    let tier3HitInst: THREE.InstancedMesh | null = null;
    const tier1Items: PlannedResortItem[] = [];
    const tier2Items: PlannedResortItem[] = [];
    const tier3Items: PlannedResortItem[] = [];
    const pulseRings: THREE.Mesh[] = [];
    const pinWorldAnchors: {
      id: string;
      shortName: string;
      grade: string;
      peakElev: number;
      status: 'lit' | 'planned';
      tier: 1 | 2 | 3;
      pos: THREE.Vector3;
    }[] = [];
    const plannedAnchorMap = new Map<string, THREE.Vector3>();
    plannedAnchorPosRef.current = plannedAnchorMap;
    tier1OutdoorObjsRef.current = [];
    tier2OutdoorObjsRef.current = [];
    tier3OutdoorObjsRef.current = [];

    // Smooth progressive opacity controllers (layers glide in seamlessly instead of popping or freezing!)
    const fadeMaterials: {
      t1Dot?: THREE.MeshBasicMaterial;
      t1Stem?: THREE.MeshBasicMaterial;
      t2Dot?: THREE.MeshBasicMaterial;
      t2Stem?: THREE.MeshBasicMaterial;
      t3Dot?: THREE.MeshBasicMaterial;
      t3Stem?: THREE.MeshBasicMaterial;
    } = {};
    let tier1Ready = false;
    let tier2Ready = false;
    let tier3Ready = false;
    let curZoomTierLive: 1 | 2 | 3 = 1;

    let cancelled = false;
    const deferredTimers: number[] = [];
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        deferredTimers.push(id);
      });

    const buildRealSatelliteMap = async () => {
      // Use preloaded parallel bundle (512x384 DEM 384KB + 2K WebP satellite albedo 684KB + 2K vector mask 44KB)
      // — eliminates the old 2-stage waterfall, 5.3MB PNG, 1.5MB DEM & redundant 468KB mask fetch!
      let meta: ChinaReliefMeta;
      let demBuf: ArrayBuffer;
      let albedoImg: HTMLImageElement;
      let mask2kImg: HTMLImageElement;
      let outerBorderData: { segments: [number, number, number, number][] };

      if (atlasBundle) {
        meta = atlasBundle.reliefMeta;
        demBuf = atlasBundle.demBuf;
        albedoImg = atlasBundle.albedoImg;
        mask2kImg = atlasBundle.mask2kImg;
        outerBorderData = atlasBundle.outerBorderData;
      } else {
        const loadImg = (src: string) =>
          new Promise<HTMLImageElement>((resolve, reject) => {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = () => resolve(im);
            im.onerror = reject;
            im.src = src;
          });
        [meta, demBuf, albedoImg, mask2kImg, outerBorderData] = await Promise.all([
          fetch(assetUrl('/data/china_relief_meta.json')).then((r) => r.json() as Promise<ChinaReliefMeta>),
          fetch(assetUrl('/data/china_relief_dem_512.bin')).then((r) => r.arrayBuffer()),
          loadImg(assetUrl('/data/china_relief_albedo.webp?v=opt1')).catch(() =>
            loadImg(assetUrl('/data/china_relief_albedo.png?v=esri2'))
          ),
          loadImg(assetUrl('/data/china_relief_mask_2k.png?v=2')),
          fetch(assetUrl('/data/china_outer_border.json')).then(
            (r) => r.json() as Promise<{ segments: [number, number, number, number][] }>
          ),
        ]);
      }
      if (cancelled) return;

      onProgressRef.current?.({
        percent: 91,
        stage: '正在构建 3D 全国卫星地形网格',
        detail: '采样高程浮雕与国界轮廓',
      });

      const demW = meta.runtimeWidth ?? meta.width;
      const demH = meta.runtimeHeight ?? meta.height;
      const u16 = new Uint16Array(demBuf);

      // Sample opaque 2K vector mask (downsampled to demW x demH) for exact 100% hole-free land coverage
      const mask2kCanvas = document.createElement('canvas');
      mask2kCanvas.width = demW;
      mask2kCanvas.height = demH;
      const mask2kCtx = mask2kCanvas.getContext('2d')!;
      mask2kCtx.drawImage(mask2kImg, 0, 0, demW, demH);
      const mask2kRgba = mask2kCtx.getImageData(0, 0, demW, demH).data;

      // Direct GPU upload of pre-baked 2048x1536 NASA/Esri Deep-Winter Satellite WebP Albedo
      const albedoTex = new THREE.Texture(albedoImg);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      albedoTex.minFilter = THREE.LinearMipmapLinearFilter;
      albedoTex.magFilter = THREE.LinearFilter;
      albedoTex.needsUpdate = true;
      disposables.push(albedoTex);

      // Ultra-smooth 2048x1536 anti-aliased vector cutout mask (eliminates ALL rectangular grid stair-step jaggies!)
      const mask2kTex = new THREE.Texture(mask2kImg);
      mask2kTex.minFilter = THREE.LinearMipmapLinearFilter;
      mask2kTex.magFilter = THREE.LinearFilter;
      mask2kTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      mask2kTex.needsUpdate = true;
      disposables.push(mask2kTex);

      // Bilinear sampler for exact real satellite elevation (meters) and China mask at any (lon, lat)
      const sampleRelief = (lon: number, lat: number): { elevM: number; inChina: number; inXJ: number; inLake: number } => {
        const u = THREE.MathUtils.clamp(((lon - meta.lonMin) / (meta.lonMax - meta.lonMin)) * (demW - 1), 0, demW - 1.001);
        const v = THREE.MathUtils.clamp(((meta.latMax - lat) / (meta.latMax - meta.latMin)) * (demH - 1), 0, demH - 1.001);
        const ix = Math.floor(u);
        const iy = Math.floor(v);
        const fx = u - ix;
        const fy = v - iy;
        const row0 = iy * demW;
        const row1 = (iy + 1) * demW;
        const h00 = u16[row0 + ix];
        const h10 = u16[row0 + ix + 1];
        const h01 = u16[row1 + ix];
        const h11 = u16[row1 + ix + 1];
        const hU16 = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
        const elevM = (hU16 / 65535.0) * meta.maxElev;

        const mIdx = (Math.round(v) * demW + Math.round(u)) * 4;
        return {
          elevM,
          inChina: mask2kRgba[mIdx] / 255,
          inXJ: 0,
          inLake: 0,
        };
      };

      // Smooth continuous real DEM elevation (NO binary stair-step cliff drops at borders or province seams!)
      const elevToWorldY = (elevM: number, _inChina = 1, _inXJ = 0): number => {
        const norm = Math.pow(THREE.MathUtils.clamp(elevM / 6500, 0, 1.25), 0.78);
        return 0.72 + norm * 4.55;
      };

      // 1. Smooth Continuous 3D Topographic Relief Mesh (384x288 desktop / 288x216 mobile for crisp alpine mountain relief!)
      // Top surface stays smooth across the coastline & is clipped on GPU by the 2048x1536 anti-aliased vector mask!
      const segX = mobilePerf ? 288 : 384;
      const segY = mobilePerf ? 216 : 288;
      const cols = segX + 1;
      const rows = segY + 1;
      const positions = new Float32Array(cols * rows * 3);
      const uvs = new Float32Array(cols * rows * 2);
      const indices: number[] = [];
      const nearChinaGrid = new Uint8Array(cols * rows);

      for (let iy = 0; iy < rows; iy++) {
        const vNorm = iy / segY;
        const lat = meta.latMax - vNorm * (meta.latMax - meta.latMin);
        for (let ix = 0; ix < cols; ix++) {
          const uNorm = ix / segX;
          const lon = meta.lonMin + uNorm * (meta.lonMax - meta.lonMin);
          const idx = iy * cols + ix;
          const [mx, mz] = lonLatToMapXZ(lon, lat);
          const s = sampleRelief(lon, lat);
          const wy = elevToWorldY(s.elevM);

          positions[idx * 3] = mx;
          positions[idx * 3 + 1] = wy;
          positions[idx * 3 + 2] = mz;
          uvs[idx * 2] = uNorm;
          uvs[idx * 2 + 1] = 1.0 - vNorm;
          nearChinaGrid[idx] = s.inChina >= 0.05 ? 1 : 0;
        }
      }

      // Dilate active quad mask by 2 cells so the 2K vector alpha cutout slices cleanly inside smooth flat quads!
      const dilatedGrid = new Uint8Array(cols * rows);
      for (let iy = 0; iy < rows; iy++) {
        for (let ix = 0; ix < cols; ix++) {
          let hit = 0;
          for (let dy = -2; dy <= 2 && !hit; dy++) {
            const ny = iy + dy;
            if (ny < 0 || ny >= rows) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = ix + dx;
              if (nx < 0 || nx >= cols) continue;
              if (nearChinaGrid[ny * cols + nx]) {
                hit = 1;
                break;
              }
            }
          }
          dilatedGrid[iy * cols + ix] = hit;
        }
      }

      for (let iy = 0; iy < segY; iy++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iy * cols + ix;
          const b = a + 1;
          const c = (iy + 1) * cols + ix;
          const d = c + 1;
          if (dilatedGrid[a] || dilatedGrid[b] || dilatedGrid[c] || dilatedGrid[d]) {
            indices.push(a, c, b, b, c, d);
          }
        }
      }

      const reliefGeo = new THREE.BufferGeometry();
      reliefGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      reliefGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      reliefGeo.setIndex(indices);
      reliefGeo.computeVertexNormals();
      disposables.push(reliefGeo);

      const reliefMat = new THREE.MeshLambertMaterial({
        map: albedoTex,
        emissiveMap: albedoTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.24,
        transparent: true,
        depthWrite: true,
      });
      // Sub-pixel fwidth()-antialiased 2048x1536 vector border cutout (ZERO stair-step jaggies!)
      reliefMat.onBeforeCompile = (shader) => {
        shader.uniforms.uMask2k = { value: mask2kTex };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uMask2k;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            float vMask = texture2D(uMask2k, vMapUv).r;
            float fw = max(fwidth(vMask), 0.02);
            float cutAlpha = smoothstep(0.5 - fw * 0.85, 0.5 + fw * 0.85, vMask);
            if (cutAlpha < 0.04) discard;
            diffuseColor.a *= cutAlpha;`
          );
      };
      disposables.push(reliefMat);
      const reliefMesh = new THREE.Mesh(reliefGeo, reliefMat);
      reliefMesh.renderOrder = 2;
      mapGroup.add(reliefMesh);

      // 1b. Laser-Smooth Vector 3D Architectural Pedestal Skirt extruded along exact outer coastline & national border!
      // Replaces coarse rectangular grid cliffs with 4,699 smooth vector quads in a SINGLE draw call!
      const segs = outerBorderData.segments;
      const skirtPos = new Float32Array(segs.length * 6 * 3);
      const skirtCol = new Float32Array(segs.length * 6 * 3);
      const topC = new THREE.Color(0x6d99c2);
      const botC = new THREE.Color(0x1b3658);
      let sPtr = 0;
      let cPtr = 0;
      const pushVert = (x: number, y: number, z: number, col: THREE.Color) => {
        skirtPos[sPtr++] = x;
        skirtPos[sPtr++] = y;
        skirtPos[sPtr++] = z;
        skirtCol[cPtr++] = col.r;
        skirtCol[cPtr++] = col.g;
        skirtCol[cPtr++] = col.b;
      };
      const yBot = -0.06;
      for (let i = 0; i < segs.length; i++) {
        const [lo0, la0, lo1, la1] = segs[i];
        const [x0, z0] = lonLatToMapXZ(lo0, la0);
        const [x1, z1] = lonLatToMapXZ(lo1, la1);
        const y0 = elevToWorldY(sampleRelief(lo0, la0).elevM);
        const y1 = elevToWorldY(sampleRelief(lo1, la1).elevM);
        // Two triangles forming a smooth vertical architectural wall from DEM crest down to ocean floor
        pushVert(x0, y0, z0, topC);
        pushVert(x0, yBot, z0, botC);
        pushVert(x1, y0, z1, topC);

        pushVert(x1, y0, z1, topC);
        pushVert(x0, yBot, z0, botC);
        pushVert(x1, yBot, z1, botC);
      }
      const skirtGeo = new THREE.BufferGeometry();
      skirtGeo.setAttribute('position', new THREE.BufferAttribute(skirtPos, 3));
      skirtGeo.setAttribute('color', new THREE.BufferAttribute(skirtCol, 3));
      skirtGeo.computeVertexNormals();
      const skirtMat = new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      });
      disposables.push(skirtGeo, skirtMat);
      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
      skirtMesh.renderOrder = 1;
      mapGroup.add(skirtMesh);

      // STAGE 1 COMPLETE: Render the 3D satellite relief terrain immediately & dismiss the loading overlay!
      // Subsequent layers (borders, Xinjiang active pillars, Tier 1 -> Tier 2 -> Tier 3) mount progressively across idle frames.
      renderer.render(scene, camera);
      onProgressRef.current?.({
        percent: 100,
        stage: '全国 3D 地形就绪，正在渐进展开雪场图层',
        detail: `先呈现全国 ${atlas.activeResorts.length} 座激活雪场与重点标志`,
      });
      requestAnimationFrame(() => {
        if (!cancelled) onReadyRef.current?.();
      });

      await yieldFrame();
      if (cancelled) return;

      // STAGE 2: Borders (34 provinces + 14 Xinjiang prefectures + 10-dash line) & 10 Active Lit Xinjiang Beacons
      // into JUST 3 GPU LineSegments draw calls (down from ~450 separate THREE.Line draw calls -> 20x faster!)
      const xjBorderMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 });
      const xjPrefMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.34 });
      const otherBorderMat = new THREE.LineBasicMaterial({ color: 0xbad6f5, transparent: true, opacity: 0.72 });
      disposables.push(xjBorderMat, xjPrefMat, otherBorderMat);

      const xjBorderSegs: number[] = [];
      const otherBorderSegs: number[] = [];
      const xjPrefSegs: number[] = [];

      const pushRingToSegments = (
        ring: [number, number][],
        target: number[],
        isXJ: boolean,
        yLift: number
      ) => {
        if (ring.length < 2) return;
        for (let i = 0; i < ring.length - 1; i++) {
          const [lon0, lat0] = ring[i];
          const [lon1, lat1] = ring[i + 1];
          const [x0, z0] = lonLatToMapXZ(lon0, lat0);
          const [x1, z1] = lonLatToMapXZ(lon1, lat1);
          const y0 =
            lat0 < meta.latMin
              ? 0.26
              : elevToWorldY(sampleRelief(lon0, lat0).elevM, 1, isXJ ? 1 : sampleRelief(lon0, lat0).inXJ) + yLift;
          const y1 =
            lat1 < meta.latMin
              ? 0.26
              : elevToWorldY(sampleRelief(lon1, lat1).elevM, 1, isXJ ? 1 : sampleRelief(lon1, lat1).inXJ) + yLift;
          target.push(x0, y0, z0, x1, y1, z1);
        }
      };

      const litProvinceNames = new Set(atlas.activeResorts.map((r) => r.province));
      for (const prov of atlas.provinces) {
        const isLitProv = prov.isXinjiang || litProvinceNames.has(prov.name);
        const target = isLitProv ? xjBorderSegs : otherBorderSegs;
        for (const ring of prov.rings) {
          pushRingToSegments(ring, target, prov.isXinjiang, isLitProv ? 0.09 : 0.06);
        }
      }

      for (const pref of atlas.xinjiangPrefectures) {
        for (const ring of pref.rings) {
          pushRingToSegments(ring, xjPrefSegs, true, 0.065);
        }
      }

      const mountBatchedSegments = (verts: number[], mat: THREE.LineBasicMaterial) => {
        if (verts.length === 0) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        disposables.push(g);
        mapGroup.add(new THREE.LineSegments(g, mat));
      };

      mountBatchedSegments(otherBorderSegs, otherBorderMat);
      mountBatchedSegments(xjBorderSegs, xjBorderMat);
      mountBatchedSegments(xjPrefSegs, xjPrefMat);

      // 2b. Official 10-Dash Maritime Boundary Line (南海十段线) & South China Sea / Diaoyu 3D Archipelagos
      const tenDashVerts: number[] = [];
      for (const [[lon0, lat0], [lon1, lat1]] of CHINA_TEN_DASH_SEGMENTS) {
        const [x0, z0] = lonLatToMapXZ(lon0, lat0);
        const [x1, z1] = lonLatToMapXZ(lon1, lat1);
        tenDashVerts.push(x0, 0.18, z0, x1, 0.18, z1);
      }
      const tenDashMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 });
      disposables.push(tenDashMat);
      mountBatchedSegments(tenDashVerts, tenDashMat);

      const scsIslandMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const scsShoalMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
      });
      const sharedIslandGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.24, 8);
      const sharedShoalGeo = new THREE.RingGeometry(0.32, 0.56, 16);
      sharedShoalGeo.rotateX(-Math.PI / 2);
      disposables.push(scsIslandMat, scsShoalMat, sharedIslandGeo, sharedShoalGeo);

      for (const isl of SCS_ISLAND_MARKERS) {
        const [ix, iz] = lonLatToMapXZ(isl.lon, isl.lat);
        const baseY = isl.lat < meta.latMin ? 0.12 : elevToWorldY(sampleRelief(isl.lon, isl.lat).elevM, 1, 0) + 0.04;
        const m = new THREE.Mesh(sharedIslandGeo, scsIslandMat);
        m.scale.set(isl.radius * 3.4, 1, isl.radius * 3.4);
        m.position.set(ix, baseY + 0.08, iz);
        mapGroup.add(m);

        const halo = new THREE.Mesh(sharedShoalGeo, scsShoalMat);
        halo.scale.setScalar(isl.radius * 4.2);
        halo.position.set(ix, baseY + 0.02, iz);
        mapGroup.add(halo);
      }

      // 3. Refined Architectural 3D Micro-Beacons (100% Real Outdoor Ski Resorts):
      //    - Active Lit Xinjiang Resorts (10): Glowing Signal-Red Pillars + Pulsing Halo Rings
      //    - Major Regional Outdoor Resorts (Tier 1 & 2, ~199): Bright Frosted-Silver Pins + Stems
      //    - Local / County Outdoor Resorts (Tier 3, ~566): Compact Slate-Ice Micro Pins
      const litPillarMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.90 });
      const litTipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const selRingMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });

      const sharedPillarGeo = new THREE.CylinderGeometry(0.016, 0.032, 1.0, 8);
      const sharedTipGeo = new THREE.SphereGeometry(0.115, 10, 10);
      const sharedRingGeo = new THREE.RingGeometry(0.20, 0.27, 24);
      sharedRingGeo.rotateX(-Math.PI / 2);
      const sharedCoreRingGeo = new THREE.RingGeometry(0.07, 0.13, 18);
      sharedCoreRingGeo.rotateX(-Math.PI / 2);
      const sharedHitGeo = new THREE.CylinderGeometry(0.65, 0.65, 2.4, 8);
      const sharedMajorDotGeo = new THREE.SphereGeometry(0.088, 7, 7);
      const sharedMajorStemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.18, 5);
      const sharedLocalDotGeo = new THREE.SphereGeometry(0.064, 6, 6);
      const sharedLocalStemGeo = new THREE.CylinderGeometry(0.009, 0.013, 0.12, 4);
      const sharedSelRingGeo = new THREE.RingGeometry(0.24, 0.36, 24);
      sharedSelRingGeo.rotateX(-Math.PI / 2);
      const sharedPlannedHitGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.0, 6);
      const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
      disposables.push(
        litPillarMat,
        litTipMat,
        selRingMat,
        sharedPillarGeo,
        sharedTipGeo,
        sharedRingGeo,
        sharedCoreRingGeo,
        sharedHitGeo,
        sharedMajorDotGeo,
        sharedMajorStemGeo,
        sharedLocalDotGeo,
        sharedLocalStemGeo,
        sharedSelRingGeo,
        sharedPlannedHitGeo,
        sharedHitMat
      );

      const selRingMesh = new THREE.Mesh(sharedSelRingGeo, selRingMat);
      selRingMesh.visible = false;
      mapGroup.add(selRingMesh);
      selectedPlannedRingRef.current = selRingMesh;

      for (const r of atlas.activeResorts) {
        const [rx, rz] = lonLatToMapXZ(r.lon, r.lat);
        const s = sampleRelief(r.lon, r.lat);
        const baseY = elevToWorldY(Math.max(s.elevM, r.baseElevation), 1, 1) + 0.05;
        const pillarH = 0.85 + ((r.peakElevation - 1000) / 2600) * 0.95;

        const pillar = new THREE.Mesh(sharedPillarGeo, litPillarMat);
        pillar.scale.set(1, pillarH, 1);
        pillar.position.set(rx, baseY + pillarH * 0.5, rz);
        mapGroup.add(pillar);

        const tip = new THREE.Mesh(sharedTipGeo, litTipMat);
        tip.position.set(rx, baseY + pillarH, rz);
        mapGroup.add(tip);

        const coreRing = new THREE.Mesh(sharedCoreRingGeo, litTipMat);
        coreRing.position.set(rx, baseY + 0.03, rz);
        mapGroup.add(coreRing);

        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        disposables.push(ringMat);
        const ring = new THREE.Mesh(sharedRingGeo, ringMat);
        ring.position.set(rx, baseY + 0.035, rz);
        mapGroup.add(ring);
        pulseRings.push(ring);

        const hitMesh = new THREE.Mesh(sharedHitGeo, sharedHitMat);
        hitMesh.position.set(rx, baseY + pillarH * 0.5, rz);
        mapGroup.add(hitMesh);
        beaconHitTargets.push({ mesh: hitMesh, id: r.id, status: 'lit' });

        pinWorldAnchors.push({
          id: r.id,
          shortName: r.shortName,
          grade: r.grade,
          peakElev: r.peakElevation,
          status: 'lit',
          tier: 1,
          pos: new THREE.Vector3(rx, baseY + pillarH + 0.08, rz),
        });
      }

      // STAGE 2 COMPLETE: Show Xinjiang 10 active resorts right away without waiting for 763 unlit pins!
      forcePinSyncRef.current();
      await waitMs(mobilePerf ? 180 : 110);
      if (cancelled) return;

      // STAGE 3: Progressive 3-Tier Nationwide Outdoor Ski Resorts (zero initial crowding, zero mobile frame stall!)
      //   - Tier 1 (~38 National Flagships): fades in gently on national overview
      //   - Tier 2 (~161 Regional Outdoor): stays hidden at overview -> smoothly fades in when zooming into a region!
      //   - Tier 3 (~564 County/Local): built in Stage 4 idle frame -> smoothly fades in only at close-up zoom!
      const t1DotMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.0 });
      const t1StemMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.0 });
      const t2DotMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.0 });
      const t2StemMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.0 });
      const t3DotMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.0 });
      const t3StemMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.0 });
      disposables.push(t1DotMat, t1StemMat, t2DotMat, t2StemMat, t3DotMat, t3StemMat);
      fadeMaterials.t1Dot = t1DotMat;
      fadeMaterials.t1Stem = t1StemMat;
      fadeMaterials.t2Dot = t2DotMat;
      fadeMaterials.t2Stem = t2StemMat;
      fadeMaterials.t3Dot = t3DotMat;
      fadeMaterials.t3Stem = t3StemMat;

      const t1Positions: THREE.Vector3[] = [];
      const t2Positions: THREE.Vector3[] = [];
      const t3Positions: THREE.Vector3[] = [];

      for (const pr of atlas.plannedResorts) {
        if (pr.venueType === 'indoor') continue;
        const [px, pz] = lonLatToMapXZ(pr.lon, pr.lat);
        const s = sampleRelief(pr.lon, pr.lat);
        const tier: 1 | 2 | 3 = pr.tier ?? (pr.featured ? 1 : 3);
        const baseY = elevToWorldY(Math.max(s.elevM, pr.peakElev * 0.55), 1, s.inXJ) + 0.05;
        const anchorPos = new THREE.Vector3(px, baseY + (tier === 1 ? 0.22 : tier === 2 ? 0.18 : 0.13), pz);
        plannedAnchorMap.set(pr.id, anchorPos);

        if (tier === 1) {
          tier1Items.push(pr);
          t1Positions.push(new THREE.Vector3(px, baseY, pz));
        } else if (tier === 2) {
          tier2Items.push(pr);
          t2Positions.push(new THREE.Vector3(px, baseY, pz));
        } else {
          tier3Items.push(pr);
          t3Positions.push(new THREE.Vector3(px, baseY, pz));
        }

        pinWorldAnchors.push({
          id: pr.id,
          shortName: pr.shortName,
          grade: pr.grade,
          peakElev: pr.peakElev,
          status: 'planned',
          tier,
          pos: anchorPos,
        });
      }

      const dummy = new THREE.Object3D();

      if (tier1Items.length > 0) {
        const dots = new THREE.InstancedMesh(sharedMajorDotGeo, t1DotMat, tier1Items.length);
        const stems = new THREE.InstancedMesh(sharedMajorStemGeo, t1StemMat, tier1Items.length);
        const hits = new THREE.InstancedMesh(sharedPlannedHitGeo, sharedHitMat, tier1Items.length);
        for (let i = 0; i < tier1Items.length; i++) {
          const p = t1Positions[i];
          dummy.position.set(p.x, p.y + 0.21, p.z);
          dummy.scale.setScalar(1.28);
          dummy.updateMatrix();
          dots.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.10, p.z);
          dummy.scale.set(1, 1.22, 1);
          dummy.updateMatrix();
          stems.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.38, p.z);
          dummy.scale.setScalar(1.05);
          dummy.updateMatrix();
          hits.setMatrixAt(i, dummy.matrix);
        }
        dots.instanceMatrix.needsUpdate = true;
        stems.instanceMatrix.needsUpdate = true;
        hits.instanceMatrix.needsUpdate = true;
        mapGroup.add(dots, stems, hits);
        tier1HitInst = hits;
        tier1OutdoorObjsRef.current = [dots, stems, hits];
        tier1Ready = true;
      }

      forcePinSyncRef.current();
      await yieldFrame();
      if (cancelled) return;

      if (tier2Items.length > 0) {
        const dots = new THREE.InstancedMesh(sharedMajorDotGeo, t2DotMat, tier2Items.length);
        const stems = new THREE.InstancedMesh(sharedMajorStemGeo, t2StemMat, tier2Items.length);
        const hits = new THREE.InstancedMesh(sharedPlannedHitGeo, sharedHitMat, tier2Items.length);
        for (let i = 0; i < tier2Items.length; i++) {
          const p = t2Positions[i];
          dummy.position.set(p.x, p.y + 0.16, p.z);
          dummy.scale.setScalar(0.95);
          dummy.updateMatrix();
          dots.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.08, p.z);
          dummy.scale.set(1, 0.95, 1);
          dummy.updateMatrix();
          stems.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.35, p.z);
          dummy.scale.setScalar(0.95);
          dummy.updateMatrix();
          hits.setMatrixAt(i, dummy.matrix);
        }
        dots.instanceMatrix.needsUpdate = true;
        stems.instanceMatrix.needsUpdate = true;
        hits.instanceMatrix.needsUpdate = true;
        dots.visible = false;
        stems.visible = false;
        hits.visible = false;
        mapGroup.add(dots, stems, hits);
        tier2HitInst = hits;
        tier2OutdoorObjsRef.current = [dots, stems, hits];
        tier2Ready = true;
      }

      // STAGE 4: Deferred idle build of 564 local/county Tier 3 micro-pins (zero startup delay, shown only on close zoom!)
      await waitMs(mobilePerf ? 420 : 240);
      if (cancelled) return;

      if (tier3Items.length > 0) {
        const dots = new THREE.InstancedMesh(sharedLocalDotGeo, t3DotMat, tier3Items.length);
        const stems = new THREE.InstancedMesh(sharedLocalStemGeo, t3StemMat, tier3Items.length);
        const hits = new THREE.InstancedMesh(sharedPlannedHitGeo, sharedHitMat, tier3Items.length);
        for (let i = 0; i < tier3Items.length; i++) {
          const p = t3Positions[i];
          dummy.position.set(p.x, p.y + 0.12, p.z);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          dots.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.06, p.z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stems.setMatrixAt(i, dummy.matrix);

          dummy.position.set(p.x, p.y + 0.32, p.z);
          dummy.scale.setScalar(0.88);
          dummy.updateMatrix();
          hits.setMatrixAt(i, dummy.matrix);
        }
        dots.instanceMatrix.needsUpdate = true;
        stems.instanceMatrix.needsUpdate = true;
        hits.instanceMatrix.needsUpdate = true;
        dots.visible = false;
        stems.visible = false;
        hits.visible = false;
        mapGroup.add(dots, stems, hits);
        tier3HitInst = hits;
        tier3OutdoorObjsRef.current = [dots, stems, hits];
        tier3Ready = true;
      }

      forcePinSyncRef.current();
    };

    buildRealSatelliteMap().catch((err) => {
      console.error('Failed to build real China 3D DEM relief:', err);
      if (!cancelled) onReadyRef.current?.();
    });

    // Subtle drifting high-altitude snow dust particles
    const dustCount = 260;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 120;
      dustPos[i * 3 + 1] = 2 + Math.random() * 28;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xbfdbfe, size: 0.22, transparent: true, opacity: 0.42 });
    disposables.push(dustGeo, dustMat);
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // Raycaster for 3D map pin clicks
    const raycaster = new THREE.Raycaster();
    const downPt = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      downPt.set(e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      // 1. Prioritize active lit Xinjiang resorts
      const litHits = raycaster.intersectObjects(beaconHitTargets.map((t) => t.mesh), false);
      if (litHits.length > 0) {
        const match = beaconHitTargets.find((t) => t.mesh === litHits[0].object);
        if (match && match.status === 'lit') {
          setSelectedPlanned(null);
          setSelectedLitId(match.id);
          const found = atlas.activeResorts.find((r) => r.id === match.id);
          if (found) flyToCoordinates(found.lon, found.lat, 18.5);
          return;
        }
      }
      // 2. Raycast visible progressive nationwide Outdoor InstancedMesh layers (Tier 1 -> Tier 2 -> Tier 3)!
      const instTargets: THREE.InstancedMesh[] = [];
      if (tier1HitInst && tier1HitInst.visible) instTargets.push(tier1HitInst);
      if (tier2HitInst && tier2HitInst.visible) instTargets.push(tier2HitInst);
      if (tier3HitInst && tier3HitInst.visible) instTargets.push(tier3HitInst);
      if (instTargets.length > 0) {
        const instHits = raycaster.intersectObjects(instTargets, false);
        if (instHits.length > 0 && instHits[0].instanceId !== undefined) {
          const hitObj = instHits[0].object;
          const idx = instHits[0].instanceId;
          const pFound =
            hitObj === tier1HitInst
              ? tier1Items[idx]
              : hitObj === tier2HitInst
              ? tier2Items[idx]
              : tier3Items[idx];
          if (pFound) {
            setSelectedPlanned(pFound);
            flyToCoordinates(pFound.lon, pFound.lat, 18.0);
          }
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!host) return;
      camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
      if (national.current && panels.current.rightCollapsed) {
        frameChina();
        flyActiveRef.current = true;
      }
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const clock = new THREE.Clock();
    const projTmp = new THREE.Vector3();
    let emitAcc = 0;
    let lastCamSig = '';
    let forcePinSync = true;
    let prevVisibleUnlitIds = new Set<string>();
    let prevEmittedPins: ProjectedPin[] = [];
    forcePinSyncRef.current = () => {
      forcePinSync = true;
    };

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      if (flyActiveRef.current) {
        camera.position.lerp(camGoalPosRef.current, Math.min(1, dt * 4.2));
        controls.target.lerp(camGoalLookRef.current, Math.min(1, dt * 4.8));
        if (
          camera.position.distanceTo(camGoalPosRef.current) < 0.08 &&
          controls.target.distanceTo(camGoalLookRef.current) < 0.08
        ) {
          flyActiveRef.current = false;
        }
      } else {
        // Apply calm, direct 1:1 trackpad pan/pinch/orbit deltas (no multi-frame inertia amplification!)
        if (Math.abs(pendingPanX) > 1e-5 || Math.abs(pendingPanZ) > 1e-5) {
          camera.getWorldDirection(tmpFwd);
          tmpFwd.y = 0;
          if (tmpFwd.lengthSq() > 1e-6) tmpFwd.normalize();
          else tmpFwd.set(0, 0, -1);
          tmpRight.set(-tmpFwd.z, 0, tmpFwd.x).normalize();

          // Smooth fraction per frame so total integral equals exactly 1.0x pendingPan!
          const alpha = 1.0 - Math.exp(-dt * 24.0);
          const curX = pendingPanX * alpha;
          const curZ = pendingPanZ * alpha;
          pendingPanX -= curX;
          pendingPanZ -= curZ;

          const stepX = tmpRight.x * curX - tmpFwd.x * curZ;
          const stepZ = tmpRight.z * curX - tmpFwd.z * curZ;
          const nextTx = THREE.MathUtils.clamp(controls.target.x + stepX, -52, 46);
          const nextTz = THREE.MathUtils.clamp(controls.target.z + stepZ, -32, 66);
          const dx = nextTx - controls.target.x;
          const dz = nextTz - controls.target.z;
          controls.target.x = nextTx;
          controls.target.z = nextTz;
          camera.position.x += dx;
          camera.position.z += dz;
        }
        if (
          Math.abs(pendingZoom) > 1e-5 ||
          Math.abs(pendingOrbitTheta) > 1e-5 ||
          Math.abs(pendingOrbitPhi) > 1e-5
        ) {
          const alpha = 1.0 - Math.exp(-dt * 22.0);
          const curZ = pendingZoom * alpha;
          const curT = pendingOrbitTheta * alpha;
          const curP = pendingOrbitPhi * alpha;
          pendingZoom -= curZ;
          pendingOrbitTheta -= curT;
          pendingOrbitPhi -= curP;

          tmpOffset.copy(camera.position).sub(controls.target);
          tmpSpherical.setFromVector3(tmpOffset);
          tmpSpherical.radius = THREE.MathUtils.clamp(
            tmpSpherical.radius * Math.exp(curZ),
            controls.minDistance,
            controls.maxDistance
          );
          tmpSpherical.theta += curT;
          tmpSpherical.phi = THREE.MathUtils.clamp(
            tmpSpherical.phi + curP,
            controls.minPolarAngle,
            controls.maxPolarAngle
          );
          tmpOffset.setFromSpherical(tmpSpherical);
          camera.position.copy(controls.target).add(tmpOffset);
        }
      }
      controls.update();
      // Keep drag-pan target cleanly within China's full territorial bounds (incl. Xinjiang, Taiwan & South China Sea)
      if (!flyActiveRef.current) {
        const clampedX = THREE.MathUtils.clamp(controls.target.x, -52, 46);
        const clampedZ = THREE.MathUtils.clamp(controls.target.z, -32, 66);
        if (clampedX !== controls.target.x || clampedZ !== controls.target.z) {
          camera.position.x += clampedX - controls.target.x;
          camera.position.z += clampedZ - controls.target.z;
          controls.target.x = clampedX;
          controls.target.z = clampedZ;
        }
      }

      // Animate pulsing signal-red rings on Xinjiang active ski resorts
      pulseRings.forEach((ring, idx) => {
        const phase = (elapsed * 1.4 + idx * 0.35) % 1;
        const s = 0.9 + phase * 1.45;
        ring.scale.set(s, s, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.78;
      });
      dust.rotation.y = elapsed * 0.015;

      // Smoothly reveal progressive 3D resort dot layers by zoom tier + filter (zero jarring pop, zero overview clutter!)
      const vfLive = venueFilterRef.current;
      const showT1 = tier1Ready && (vfLive === 'all' || vfLive === 'major');
      const showT2 = tier2Ready && (vfLive === 'all' || vfLive === 'major') && curZoomTierLive >= 2;
      const showT3 = tier3Ready && vfLive === 'all' && curZoomTierLive >= 3;
      const fadeStep = Math.min(1, dt * 6.5);

      const syncLayerFade = (
        objs: THREE.Object3D[],
        dotMat: THREE.MeshBasicMaterial | undefined,
        stemMat: THREE.MeshBasicMaterial | undefined,
        wantVisible: boolean,
        targetDotOp: number,
        targetStemOp: number
      ) => {
        if (!dotMat || !stemMat || objs.length === 0) return;
        const goalDot = wantVisible ? targetDotOp : 0;
        const goalStem = wantVisible ? targetStemOp : 0;
        dotMat.opacity += (goalDot - dotMat.opacity) * fadeStep;
        stemMat.opacity += (goalStem - stemMat.opacity) * fadeStep;
        const vis = dotMat.opacity > 0.025;
        if (objs[0].visible !== vis) {
          for (let i = 0; i < objs.length; i++) objs[i].visible = vis;
        }
      };

      syncLayerFade(tier1OutdoorObjsRef.current, fadeMaterials.t1Dot, fadeMaterials.t1Stem, showT1, 0.90, 0.56);
      syncLayerFade(tier2OutdoorObjsRef.current, fadeMaterials.t2Dot, fadeMaterials.t2Stem, showT2, 0.86, 0.52);
      syncLayerFade(tier3OutdoorObjsRef.current, fadeMaterials.t3Dot, fadeMaterials.t3Stem, showT3, 0.72, 0.40);

      renderer.render(scene, camera);

      emitAcc += dt;
      const pinInterval = mobilePerf ? 0.085 : 0.055;
      if (emitAcc >= pinInterval) {
        emitAcc = 0;
        const w = host.clientWidth;
        const h = host.clientHeight;
        const e = camera.matrixWorldInverse.elements;
        const vf = venueFilterRef.current;
        const selLitId = selectedLitIdRef.current;
        const selPlannedId = selectedPlannedIdRef.current;
        const camSig = `${w}x${h}|${vf}|${selLitId}|${selPlannedId ?? ''}|${e[0].toFixed(3)},${e[5].toFixed(3)},${e[10].toFixed(3)},${e[12].toFixed(2)},${e[13].toFixed(2)},${e[14].toFixed(2)}|${pinWorldAnchors.length}`;
        if (!forcePinSync && camSig === lastCamSig) {
          return;
        }
        forcePinSync = false;
        lastCamSig = camSig;
        const { compact, leftCollapsed, rightCollapsed } = panels.current;
        const leftPad = compact ? (leftCollapsed ? 48 : 256) : 343;
        const rightPad = rightCollapsed ? 53 : compact ? 285 : 386;
        const topPad = compact ? 70 : 107;
        const camDist = camera.position.distanceTo(controls.target);

        // Zoom-Tier Hysteresis (deadband eliminates boundary flickering when pinching near 52 / 28!):
        //   Tier 1 (Overview, camDist > 56): Xinjiang key flagships + ~38 Tier 1 national flagships
        //   Tier 2 (Regional, 26..50): All 10 Xinjiang + ~199 Major regional outdoor ski resorts
        //   Tier 3 (Close-up, camDist < 26): Full 773 outdoor resorts including county/local hills!
        let nextZoomTier: 1 | 2 | 3 = curZoomTierLive;
        if (curZoomTierLive === 1) {
          if (camDist < 26) nextZoomTier = 3;
          else if (camDist < 50) nextZoomTier = 2;
        } else if (curZoomTierLive === 2) {
          if (camDist < 26) nextZoomTier = 3;
          else if (camDist > 56) nextZoomTier = 1;
        } else {
          if (camDist > 56) nextZoomTier = 1;
          else if (camDist > 31) nextZoomTier = 2;
        }
        curZoomTierLive = nextZoomTier;
        const curZoomTier = nextZoomTier;
        setZoomTier((prev) => (prev === curZoomTier ? prev : curZoomTier));

        const litCandidates: { pin: ProjectedPin; priority: number }[] = [];
        const unlitCandidates: { pin: ProjectedPin; priority: number }[] = [];

        for (const a of pinWorldAnchors) {
          const isLit = a.status === 'lit';
          const isSelLit = isLit && !selPlannedId && a.id === selLitId;
          const isSelPlanned = !isLit && a.id === selPlannedId;
          if (!isLit) {
            if (vf === 'lit') continue;
            if (vf === 'major' && a.tier > 2 && !isSelPlanned) continue;
            if (a.tier > curZoomTier && !isSelPlanned) continue;
          }
          projTmp.copy(a.pos).project(camera);
          const sx = Math.round((projTmp.x * 0.5 + 0.5) * w);
          const sy = Math.round((-projTmp.y * 0.5 + 0.5) * h);
          const vis =
            projTmp.z < 1 &&
            sx > leftPad &&
            sx < w - rightPad &&
            sy > topPad &&
            sy < h - 42;
          if (!vis) continue;

          const item: ProjectedPin = {
            id: a.id,
            shortName: a.shortName,
            grade: a.grade,
            peakElev: a.peakElev,
            status: a.status,
            tier: a.tier,
            ax: sx,
            ay: sy,
            x: sx,
            y: sy - (isLit ? 20 : isSelPlanned ? 18 : 12),
            visible: true,
          };

          if (isLit || isSelPlanned) {
            // Prioritize active selected resort + highest-elevation / flagship Xinjiang resorts cleanly!
            const litPrio = isSelLit || isSelPlanned ? -1000 :
              curZoomTier === 1 && a.id === 'jl_beidahu' ? -400 : -a.peakElev * 0.05;
            litCandidates.push({ pin: item, priority: litPrio });
          } else {
            // Deterministic importance priority + sticky bonus (-45) for already-visible labels -> ZERO flicker/swapping!
            const stickyBonus = prevVisibleUnlitIds.has(a.id) ? -45 : 0;
            const priority = a.tier * 100 - a.peakElev * 0.008 + stickyBonus;
            unlitCandidates.push({ pin: item, priority });
          }
        }

        // 1. Progressive nationwide lit-resort label density (cleanly scales to 100+ lit resorts!):
        //    - Tier 1 (National Overview): show well-spaced national flagships across every ski belt
        //    - Tier 2 (Regional): expand smoothly with spatial de-overlap
        //    - Tier 3 (Close-up): show all nearby lit resorts cleanly
        litCandidates.sort((a, b) => a.priority - b.priority || a.pin.id.localeCompare(b.pin.id));
        const litPins: ProjectedPin[] = [];
        const maxLitForTier =
          curZoomTier === 1 ? (compact ? 7 : 12) : curZoomTier === 2 ? (compact ? 14 : 26) : (compact ? 22 : 42);
        const minDx = curZoomTier === 1 ? (compact ? 86 : 104) : curZoomTier === 2 ? (compact ? 72 : 84) : (compact ? 58 : 68);
        const minDy = curZoomTier === 1 ? 24 : curZoomTier === 2 ? 21 : 18;
        for (const lc of litCandidates) {
          if (lc.priority > -500) {
            if (litPins.length >= maxLitForTier) continue;
            let cramped = false;
            for (const ex of litPins) {
              if (Math.abs(lc.pin.x - ex.x) < minDx && Math.abs(lc.pin.y - ex.y) < minDy) {
                cramped = true;
                break;
              }
            }
            if (cramped) continue;
          }
          litPins.push(lc.pin);
        }

        // Deterministic repulsion by sorted ID (tie-breaker uses stable index -> ZERO vibrating sign-flips!)
        litPins.sort((a, b) => a.id.localeCompare(b.id));
        for (let pass = 0; pass < 8; pass++) {
          for (let i = 0; i < litPins.length; i++) {
            for (let j = i + 1; j < litPins.length; j++) {
              const dx = litPins[j].x - litPins[i].x;
              const dy = litPins[j].y - litPins[i].y;
              if (Math.abs(dx) < 116 && Math.abs(dy) < 29) {
                const pushY = (29 - Math.abs(dy)) * 0.52;
                const pushX = (116 - Math.abs(dx)) * 0.06;
                const dirY = Math.abs(dy) < 4 ? 1 : dy > 0 ? 1 : -1;
                litPins[i].y -= pushY * dirY;
                litPins[j].y += pushY * dirY;
                const dirX = Math.abs(dx) < 4 ? 1 : dx > 0 ? 1 : -1;
                litPins[i].x -= pushX * dirX;
                litPins[j].x += pushX * dirX;
              }
            }
          }
        }
        for (let i = 0; i < litPins.length; i++) {
          litPins[i].x = Math.round(THREE.MathUtils.clamp(litPins[i].x, leftPad + 27, w - rightPad - 20));
          litPins[i].y = Math.max(compact ? 66 : 96, Math.round(litPins[i].y));
        }

        // 2. Greedy screen-space collision culling with sticky stability for unlit outdoor labels
        unlitCandidates.sort((a, b) => a.priority - b.priority || a.pin.id.localeCompare(b.pin.id));
        const maxUnlitLabels = compact
          ? curZoomTier === 1 ? 4 : curZoomTier === 2 ? 9 : 14
          : curZoomTier === 1 ? 8 : curZoomTier === 2 ? 18 : 28;
        const padX = curZoomTier === 1 ? 104 : curZoomTier === 2 ? 90 : 80;
        const padY = curZoomTier === 1 ? 28 : curZoomTier === 2 ? 24 : 21;
        const nextPins: ProjectedPin[] = [...litPins];
        const nextUnlitIds = new Set<string>();
        let addedUnlit = 0;

        for (const c of unlitCandidates) {
          if (addedUnlit >= maxUnlitLabels) break;
          const p = c.pin;
          let collides = false;
          for (let i = 0; i < nextPins.length; i++) {
            if (Math.abs(p.x - nextPins[i].x) < padX && Math.abs(p.y - nextPins[i].y) < padY) {
              collides = true;
              break;
            }
          }
          if (!collides) {
            p.x = Math.round(p.x);
            p.y = Math.round(p.y);
            nextPins.push(p);
            nextUnlitIds.add(p.id);
            addedUnlit++;
          }
        }
        prevVisibleUnlitIds = nextUnlitIds;

        // Skip React reconciliation when pin set & integer coordinates didn't materially move (eliminates micro-jitter!)
        let unchanged = prevEmittedPins.length === nextPins.length;
        if (unchanged) {
          for (let i = 0; i < nextPins.length; i++) {
            const a = prevEmittedPins[i];
            const b = nextPins[i];
            if (
              a.id !== b.id ||
              Math.abs(a.x - b.x) >= 2 ||
              Math.abs(a.y - b.y) >= 2 ||
              Math.abs(a.ax - b.ax) >= 2 ||
              Math.abs(a.ay - b.ay) >= 2
            ) {
              unchanged = false;
              break;
            }
          }
        }
        if (!unchanged) {
          prevEmittedPins = nextPins;
          setPins(nextPins);
        }
      }
    };
    animate();

    return () => {
      cancelled = true;
      deferredTimers.forEach((tid) => window.clearTimeout(tid));
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', stopAutoFly);
      renderer.domElement.removeEventListener('wheel', onWheelGesture, { capture: true });
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [atlas]);

  const curBgm = BGM_TRACKS.find((t) => t.id === bgmTrackId) ?? BGM_TRACKS[0];
  const curWx = selectedLit ? liveWxMap[selectedLit.id] : undefined;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#162944] select-none">
      {/* Interactive 3D China Topographic Map Canvas */}
      <div ref={hostRef} className="absolute inset-0" />

      {/* Crisp Hairline Architectural SVG Leader Lines connecting 3D Mountain Peaks to Clean De-Overlapped Badges */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
        {pins.map((p) => {
          if (!p.visible) return null;
          const isLit = p.status === 'lit';
          const isSelected = isLit ? !selectedPlanned && selectedLitId === p.id : selectedPlanned?.id === p.id;
          const midY = p.ay + (p.y - p.ay) * 0.55;
          const strokeCol = isSelected
            ? 'rgba(255, 255, 255, 0.92)'
            : isLit
            ? 'rgba(244, 63, 94, 0.62)'
            : p.tier === 1
            ? 'rgba(203, 213, 225, 0.42)'
            : 'rgba(148, 163, 184, 0.28)';
          return (
            <g key={`line_${p.status}_${p.id}`}>
              <polyline
                points={`${p.ax.toFixed(1)},${p.ay.toFixed(1)} ${p.ax.toFixed(1)},${midY.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`}
                fill="none"
                stroke={strokeCol}
                strokeWidth={isSelected ? 1.25 : 0.85}
                strokeDasharray={isLit ? undefined : '2 2'}
              />
              <circle
                cx={p.ax}
                cy={p.ay}
                r={isSelected ? 2.6 : isLit ? 2.0 : p.tier === 1 ? 1.7 : 1.3}
                fill={isSelected ? '#ffffff' : isLit ? '#f43f5e' : p.tier === 1 ? '#e2e8f0' : '#94a3b8'}
              />
            </g>
          );
        })}
      </svg>

      {/* Projected Interactive 3D Resort Glass Micro-Badges */}
      <div className="absolute inset-0 pointer-events-none z-10">
        {pins.map((p) => {
          if (!p.visible) return null;
          const isLit = p.status === 'lit';
          const isSelected = isLit ? !selectedPlanned && selectedLitId === p.id : selectedPlanned?.id === p.id;
          return (
            <button
              key={`${p.status}_${p.id}`}
              type="button"
              onClick={() => {
                if (isLit) {
                  setSelectedPlanned(null);
                  setSelectedLitId(p.id);
                  const r = atlas.activeResorts.find((it) => it.id === p.id);
                  if (r) flyToCoordinates(r.lon, r.lat, 18.5);
                } else {
                  const pr = atlas.plannedResorts.find((it) => it.id === p.id) ?? null;
                  setSelectedPlanned(pr);
                  if (pr) flyToCoordinates(pr.lon, pr.lat, 20.0);
                }
              }}
              onDoubleClick={() => {
                if (isLit) {
                  const r = atlas.activeResorts.find((it) => it.id === p.id);
                  if (r) onSelectAndEnterResort(r);
                }
              }}
              style={{ transform: `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -100%)` }}
              className={`absolute pointer-events-auto will-change-transform transition-opacity duration-200 ${
                isSelected
                  ? 'z-30'
                  : isLit
                  ? 'z-20'
                  : 'z-10 opacity-70 hover:opacity-100'
              }`}
            >
              <div
                style={{
                  backgroundColor: isSelected
                    ? 'rgba(255, 255, 255, 0.96)'
                    : isLit
                    ? compact
                      ? 'rgba(9, 14, 24, 0.92)'
                      : 'rgba(9, 14, 24, 0.84)'
                    : compact
                    ? 'rgba(9, 13, 22, 0.82)'
                    : 'rgba(9, 13, 22, 0.70)',
                }}
                className={`${compact ? '' : 'backdrop-blur-md'} px-2 py-[3px] text-[10px] font-semibold tracking-wider whitespace-nowrap flex items-center gap-1.5 shadow-md border ${
                  isSelected
                    ? 'text-[#0a0c10] border-white'
                    : isLit
                    ? 'text-white border-white/25 hover:border-[#f43f5e]'
                    : 'text-white/65 border-white/12'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isLit
                      ? 'bg-[#f43f5e]'
                      : p.tier === 1
                      ? 'bg-slate-200/85'
                      : 'bg-white/40'
                  }`}
                />
                <span>{p.shortName}</span>
                {isLit && (
                  <span className={`font-mono text-[9px] ${isSelected ? 'text-[#0a0c10]/65' : 'text-sky-200/75'}`}>
                    {p.peakElev}m
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Top National Atlas Navigation Header */}
      <header
        style={{
          left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px',
          right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px',
        }}
        className={`fixed ${compact ? 'top-2 gap-1.5' : 'top-4 gap-2'} z-30 flex items-center justify-between pointer-events-none`}
      >
        <div className={`game-surface border-l-[3px] border-l-[#e63b2e] ${compact ? 'px-2.5 py-1' : 'px-3.5 py-2'} flex items-center ${compact ? 'gap-2' : 'gap-3'} pointer-events-auto shadow-xl shrink-0`}>
          <OpenSkiMark className={compact ? 'w-6 h-6 shrink-0' : 'w-8 h-8 shrink-0'} />
          <div>
            <div className={`${compact ? 'text-[11px] tracking-[0.08em]' : 'text-[14px] tracking-[0.16em]'} font-bold text-white uppercase leading-none flex items-center gap-1.5 whitespace-nowrap`}>
              <span>
                OPEN<span className="text-[#e63b2e]">SKI</span>
                {!compact && <span className="hidden xl:inline"> · 开源 3D 实景滑雪版图</span>}
              </span>
              <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono tracking-widest">
                {compact ? `${atlas.activeResorts.length}座` : `已点亮 ${atlas.activeResorts.length} 座`}
              </span>
            </div>
            {!compact && (
              <div className="hidden xl:block text-[10px] font-mono tracking-[0.12em] text-white/70 mt-1">
                全国真实室外滑雪场 {atlas.activeResorts.length + plannedCounts.total} 座（白皮书运营 {atlas.nationalStats?.whiteBookOutdoor ?? 682} 家 · 覆盖 {atlas.nationalStats?.provincesCovered ?? 28} 省区）
              </div>
            )}
          </div>
        </div>

        {/* Center Region Camera Switcher */}
        <nav className="game-panel flex items-center pointer-events-auto overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'china', label: compact ? '全国' : `全国总览 (${atlas.activeResorts.length})` },
              { id: 'xinjiang', label: compact ? '新疆' : `新疆 (${regionLitCounts.xinjiang || 0})` },
              { id: 'northeast', label: compact ? '东北' : `东北 (${regionLitCounts.northeast || 0})` },
              { id: 'chongli', label: compact ? '华北' : `华北/崇礼 (${regionLitCounts.chongli || 0})` },
              { id: 'east_central', label: compact ? '华中' : `华中/华东 (${regionLitCounts.east_central || 0})` },
              { id: 'west', label: compact ? '西南' : `西南/西北 (${regionLitCounts.west || 0})` },
            ] as const
          ).map((tab, idx) => {
            const active = focusRegion === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => flyToRegion(tab.id)}
                className={`relative ${compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3.5 py-2 text-[11px]'} font-semibold tracking-wider whitespace-nowrap transition-colors ${
                  idx > 0 ? 'border-l border-white/10' : ''
                } ${active ? 'bg-white text-[#0a0c10]' : 'text-white/75 hover:text-white hover:bg-white/5'}`}
              >
                <span className="2xl:hidden">{tab.label.slice(0,2)}</span>
                <span className="hidden 2xl:inline">{tab.label}</span>
                {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
              </button>
            );
          })}
        </nav>

        {/* Right Live Visitor Telemetry + Audio Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          {trafficStats && (
            <div
              title={
                trafficStats.isLocalDev
                  ? `本地开发预览（线上自动读取真实访客计数）：累计体验 ${trafficStats.pv} 人次 · 独立访客 ${trafficStats.uv} 人`
                  : `OpenSki 站点累计体验 ${trafficStats.pv.toLocaleString()} 人次 · 独立雪友 ${trafficStats.uv.toLocaleString()} 人`
              }
              className={`game-panel ${compact ? 'px-2 py-1.5 text-[9.5px]' : 'px-2.5 py-2 text-[10.5px]'} flex items-center gap-1.5 font-mono text-white/80 whitespace-nowrap`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {compact ? (
                <span>{trafficStats.pv.toLocaleString()}次</span>
              ) : (
                <span>
                  <span className="hidden xl:inline">累计体验 </span><strong className="text-white">{trafficStats.pv.toLocaleString()}</strong> 人次<span className="hidden xl:inline"> · 访客{' '}
                  <strong className="text-white">{trafficStats.uv.toLocaleString()}</strong></span>
                </span>
              )}
            </div>
          )}
          {!compact && (
            <button
              type="button"
              onClick={onCycleBgm}
              title={`切换背景音乐 [N] · 当前：${curBgm.subtitle}`}
              className="game-panel px-2.5 py-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-white/85 hover:text-white transition-colors"
            >
              <Music className="w-3.5 h-3.5" />
              <span>{curBgm.label}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? '开启音乐与音效' : '静音'}
            className={`game-panel ${compact ? 'p-1.5' : 'p-2'} text-white/75 hover:text-white transition-colors`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-white/40" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Left Roster: All 10 Lit-Up Xinjiang Ski Resorts + National Progress (Progressive Pill on Mobile) */}
      {compact && leftCollapsed ? (
        <button
          type="button"
          onClick={() => { setLeftCollapsed(false); setRightCollapsed(true); }}
          style={{ left: 'max(10px, env(safe-area-inset-left, 10px))' }}
          className="fixed top-12 z-20 min-h-[34px] game-panel px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-white pointer-events-auto shadow-xl"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#e63b2e]" />
          <span>{regional ? `${regionTitle}雪场` : '雪场目录'} · 已点亮 {regionList.length} 座</span>
          <ChevronRight className="w-3.5 h-3.5 text-white/70" />
        </button>
      ) : (
        <aside
          style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
          className={`fixed ${compact ? 'top-12 bottom-2.5 w-[236px] z-30' : 'top-20 bottom-6 w-[308px] z-20'} game-panel flex flex-col pointer-events-auto shadow-2xl`}
        >
          <div className="p-3 border-b border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold tracking-[0.12em] text-white uppercase flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#e63b2e]" />
                {regional ? `${regionTitle}雪场` : '已点亮雪场'} ({filteredLitResorts.length})
              </span>
              {compact ? (
                <button
                  type="button"
                  onClick={() => setLeftCollapsed(true)}
                  className="px-1.5 py-0.5 text-[10px] text-white/65 hover:text-white flex items-center gap-0.5"
                >
                  <span>收起</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-[10px] font-mono text-white/60">
                  {regional ? `${regionTitle}室外` : '全国室外'} {regionList.length + directoryCounts.total} 座
                </span>
              )}
            </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'all', label: compact ? `全部 ${regionList.length + directoryCounts.total}` : `全部室外 ${regionList.length + directoryCounts.total}` },
                { id: 'lit', label: compact ? `点亮 ${regionList.length}` : `已点亮 ${regionList.length}` },
                { id: 'major', label: compact ? `重点 ${regionList.length + directoryCounts.major}` : `重点雪场 ${regionList.length + directoryCounts.major}` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setVenueFilter(f.id)}
                className={`py-1 px-1 text-[9.5px] font-mono font-semibold whitespace-nowrap truncate transition border ${
                  venueFilter === f.id
                    ? 'bg-white text-[#0a0c10] border-white'
                    : 'bg-white/[0.04] text-white/65 border-white/10 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setListLimit(100);
              }}
              placeholder="搜全国室外雪场/省份/区县(崇礼·亚布力·西岭)..."
              className="w-full bg-white/[0.05] border border-white/12 pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:outline-none focus:border-white/35"
            />
          </div>
        </div>

        <div key={focusRegion} className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/8">
          {filteredLitResorts.map((r) => {
            const active = !selectedPlanned && selectedLitId === r.id;
            return (
              <div
                key={r.id}
                onClick={() => {
                  setSelectedPlanned(null);
                  setSelectedLitId(r.id);
                  setRightCollapsed(false);
                  if (compact) setLeftCollapsed(true);
                  flyToCoordinates(r.lon, r.lat, 18.5);
                }}
                className={`${compact ? 'px-2.5 py-2' : 'p-3'} cursor-pointer transition-colors ${
                  active ? 'bg-white/[0.11] border-l-[3px] border-l-[#e63b2e]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono font-bold shrink-0">
                      {r.grade}
                    </span>
                    <span className="text-[12px] font-bold text-white truncate">{r.shortName}</span>
                  </div>
                  <span className="text-[10px] font-mono text-white/75 shrink-0 whitespace-nowrap">
                    {compact ? `${r.peakElevation}m` : `${r.peakElevation}m · 落差${r.verticalDrop}m`}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-white/55 font-mono gap-1.5">
                  <span className="truncate">{r.prefecture}</span>
                  <span className="shrink-0 flex items-center gap-1.5 whitespace-nowrap">
                    {!compact && r.litBy && (
                      <span className="text-[#ff8a80] text-[9px]">@{r.litBy.name || r.litBy.github}</span>
                    )}
                    <span>
                      {r.totalTrails} 道 · {r.totalLifts} 条索道及魔毯
                    </span>
                  </span>
                </div>
                {active && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAndEnterResort(r);
                    }}
                    className="mt-2 w-full game-cta py-1.5 text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{compact ? `进入 ${r.shortName}` : `进入 ${r.shortName} 实景滑行`}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Nationwide Unlit Outdoor Ski Resorts Directory */}
          {venueFilter !== 'lit' && (
            <div className="px-3 py-2.5 bg-white/[0.02] space-y-2">
              <div className="flex items-center justify-between text-[9.5px] font-mono tracking-wider text-white/50 uppercase">
                <span>
                  {regional ? '东北' : '全国'}未激活室外雪场 ({filteredPlannedResorts.length} 座)
                </span>
                <span className="text-slate-300/75">
                  重点 {directoryCounts.major} · 全量 {directoryCounts.total}
                </span>
              </div>
              <div className="space-y-1 max-h-[340px] overflow-y-auto touch-scroll-y pr-0.5">
                {filteredPlannedResorts.slice(0, searchQuery.trim() ? 200 : listLimit).map((pr) => {
                  const isSel = selectedPlanned?.id === pr.id;
                  const isMajor = (pr.tier ?? 3) <= 2;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlanned(pr);
                        flyToCoordinates(pr.lon, pr.lat, 18.0);
                      }}
                      className={`w-full px-2 py-1.5 text-[10px] text-left flex items-center justify-between gap-1.5 border transition ${
                        isSel
                          ? 'bg-white/15 text-white border-white/40'
                          : 'bg-white/[0.02] text-white/60 border-white/8 hover:text-white/90 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Lock className={`w-2.5 h-2.5 shrink-0 ${isMajor ? 'opacity-75 text-sky-200' : 'opacity-40'}`} />
                        <span className="truncate font-medium">{pr.name}</span>
                      </span>
                      <span className="text-[9px] font-mono shrink-0 text-white/45">
                        {pr.province.replace(/省|市|自治区|维吾尔|回族|壮族/g, '')}
                      </span>
                    </button>
                  );
                })}
                {!searchQuery.trim() && filteredPlannedResorts.length > listLimit && (
                  <button
                    type="button"
                    onClick={() => setListLimit((n) => n + 150)}
                    className="w-full py-1.5 text-center text-[9.5px] font-mono text-sky-200/80 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition"
                  >
                    展开更多雪场（已显示 {listLimit} / {filteredPlannedResorts.length} 座）
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
      )}

      {/* Right Selected Resort Real-Data Dossier Card */}
      {rightCollapsed ? (
        <div
          style={{ right: 'max(10px, env(safe-area-inset-right, 10px))' }}
          className={`fixed ${compact ? "bottom-[86px]" : "bottom-[164px]"} z-20 flex flex-col items-end gap-1.5 pointer-events-auto`}
        >
          {selectedLit && !selectedPlanned && (
            <button
              type="button"
              onClick={() => onSelectAndEnterResort(selectedLit)}
              className="min-h-[34px] game-cta px-3 py-1.5 text-[11px] font-bold tracking-wider flex items-center gap-1 shadow-lg"
            >
              <span>进入 {selectedLit.shortName}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => { setRightCollapsed(false); if (compact) setLeftCollapsed(true); }}
            className="min-h-[34px] game-panel px-2.5 py-1.5 text-[10.5px] font-semibold text-white/90 shadow-lg"
          >
            雪场详情
          </button>
        </div>
      ) : (
      <aside
        style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
        className={`fixed ${
          compact
            ? 'top-12 bottom-[80px] w-[262px] flex flex-col overflow-hidden'
            : 'top-20 w-[348px] max-h-[calc(100dvh-236px)] overflow-y-auto touch-scroll-y p-4 space-y-3.5'
        } z-20 game-panel pointer-events-auto shadow-2xl`}
      >
        {!compact && <button type="button" onClick={() => setRightCollapsed(true)}
          className="float-right ml-3 text-xs text-white/80 hover:text-white">收起详情 ×</button>}
        {compact && selectedLit && !selectedPlanned ? (
          /* Mobile-First Zero-Scroll-CTA Resort Dossier: Pinned Header + Clean Non-Wrapping Body + Pinned Enter CTA! */
          <>
            <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono font-bold shrink-0">
                  {selectedLit.grade}
                </span>
                <h2 className="text-[13px] font-bold text-white truncate">{selectedLit.shortName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="p-1 text-white/60 hover:text-white shrink-0"
                title="收起"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto touch-scroll-y px-3 py-2 space-y-2">
              <div className="text-[10px] text-white/65 flex items-center justify-between gap-1.5 whitespace-nowrap">
                <span className="flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[#e63b2e] shrink-0" />
                  <span className="truncate">{selectedLit.prefecture}</span>
                </span>
                {selectedLit.litBy && (
                  <span className="text-[9.5px] font-mono text-[#ff8a80] shrink-0">
                    ★ @{selectedLit.litBy.name || selectedLit.litBy.github}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1 text-center bg-white/[0.04] py-1.5 px-1 border border-white/10 font-mono whitespace-nowrap">
                <div>
                  <div className="text-[8.5px] text-white/45">海拔</div>
                  <div className="text-[11px] font-bold text-white">{selectedLit.peakElevation}m</div>
                </div>
                <div>
                  <div className="text-[8.5px] text-white/45">落差</div>
                  <div className="text-[11px] font-bold text-[#e63b2e]">{selectedLit.verticalDrop}m</div>
                </div>
                <div>
                  <div className="text-[8.5px] text-white/45">雪道</div>
                  <div className="text-[11px] font-bold text-white">{selectedLit.totalTrails}条</div>
                </div>
                <div>
                  <div className="text-[8.5px] text-white/45">索道及魔毯</div>
                  <div className="text-[11px] font-bold text-white">{selectedLit.totalLifts}条</div>
                </div>
              </div>

              <div className="bg-white/[0.03] border border-white/10 px-2 py-1.5 font-mono text-[9.5px] flex items-center justify-between gap-1.5 whitespace-nowrap">
                <span className="flex items-center gap-1 text-white/90 shrink-0">
                  <Thermometer className="w-3 h-3 text-[#e63b2e] shrink-0" />
                  <strong>{curWx ? `${curWx.tempC}°C` : `${selectedLit.typicalTempC}°C`}</strong>
                  <span className="text-white/55">{selectedLit.winterWeather && (!curWx || curWx.source === 'model') ? '近三冬均值' : curWx?.conditionLabel ?? '同步中'}</span>
                </span>
                <span className="text-sky-200/90 truncate">
                  {curWx ? curWx.snowQualityLabel : selectedLit.snowQuality}
                </span>
              </div>

              <p className="text-[10.5px] text-white/75 leading-snug line-clamp-2">{selectedLit.tagline}</p>
              {selectedLit.region === '东北冰雪带' && (
                <a className="block text-[9px] text-white/60 underline" href={assetUrl(selectedLit.dataDir + '/sources.json?v=jl3')} target="_blank" rel="noreferrer">© OpenStreetMap 贡献者 · ESA WorldCover · Copernicus</a>
              )}
            </div>

            <div className="p-2 border-t border-white/10 bg-[#0b111c]/85 shrink-0">
              <button
                type="button"
                onClick={() => onSelectAndEnterResort(selectedLit)}
                className="w-full min-h-[36px] game-cta py-2 text-[11.5px] font-bold tracking-[0.08em] flex items-center justify-center gap-1.5 shadow-lg whitespace-nowrap"
              >
                <span>进入 {selectedLit.shortName} 滑行</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </>
        ) : compact && selectedPlanned ? (
          <>
            <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-white/15 text-white/80 shrink-0">
                  待点亮
                </span>
                <h2 className="text-[12.5px] font-bold text-white truncate">{selectedPlanned.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="p-1 text-white/60 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto touch-scroll-y px-3 py-2 space-y-2">
              <div className="grid grid-cols-2 gap-1.5 text-center bg-white/[0.04] py-1.5 border border-white/8 font-mono">
                <div>
                  <div className="text-[8.5px] text-white/50">海拔</div>
                  <div className="text-[12px] font-bold text-white">{selectedPlanned.peakElev}m</div>
                </div>
                <div>
                  <div className="text-[8.5px] text-white/50">落差</div>
                  <div className="text-[12px] font-bold text-white">{selectedPlanned.drop}m</div>
                </div>
              </div>
              <p className="text-[10.5px] text-white/75 leading-snug line-clamp-3">{selectedPlanned.note}</p>
            </div>
            <div className="p-2 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedPlanned(null);
                  flyToRegion('china');
                }}
                className="w-full min-h-[34px] game-btn py-1.5 text-[11px] font-bold tracking-wider whitespace-nowrap"
              >
                返回已点亮雪场
              </button>
            </div>
          </>
        ) : (
        <>
        {selectedPlanned ? (
          <>
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-white/15 text-white/85">
                    室外滑雪场 · 未激活 · {selectedPlanned.grade}
                  </span>
                  <span className="text-[10px] font-mono text-white/55">{selectedPlanned.region}</span>
                </div>
                <h2 className="text-base font-bold text-white mt-1.5">{selectedPlanned.name}</h2>
                <div className="text-[10px] font-mono text-white/55 mt-0.5">
                  {selectedPlanned.province} · {selectedPlanned.lat.toFixed(3)}°N, {selectedPlanned.lon.toFixed(3)}°E
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center bg-white/[0.04] p-2.5 border border-white/8">
              <div>
                <div className="text-[9px] font-mono text-white/50">最高海拔</div>
                <div className="text-sm font-mono font-bold text-white">{selectedPlanned.peakElev}M</div>
              </div>
              <div>
                <div className="text-[9px] font-mono text-white/50">估算垂直落差</div>
                <div className="text-sm font-mono font-bold text-white">{selectedPlanned.drop}M</div>
              </div>
            </div>

            <p className="text-[11px] text-white/75 leading-relaxed">{selectedPlanned.note}</p>

            <div className="bg-white/[0.04] border border-white/10 p-2.5 text-[10px] text-white/65 leading-relaxed">
              该雪场已完成全国地理坐标标注，目前处于待建模状态（暂未开放 3D 实景滑行）。当前全国已点亮并激活
              <strong className="text-white"> {atlas.activeResorts.length} 座实景滑雪场</strong>，点击左侧任意已点亮雪场即可立刻进入 3D 滑行！
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedPlanned(null);
                flyToRegion('china');
              }}
              className="w-full game-btn py-2 text-[11px] font-bold tracking-wider"
            >
              返回已点亮实景雪场
            </button>
          </>
        ) : selectedLit ? (
          <>
            <div className="border-b border-white/10 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 bg-[#e63b2e] text-white text-[10px] font-mono font-bold tracking-wider">
                  {selectedLit.grade}
                </span>
                <span className="text-[10px] font-mono text-white/60 flex items-center gap-1">
                  <Compass className="w-3 h-3" />
                  {selectedLit.lat.toFixed(2)}°N · {selectedLit.lon.toFixed(2)}°E
                </span>
              </div>
              <h2 className="text-[16px] font-bold text-white mt-2 leading-snug">{selectedLit.name}</h2>
              <div className="text-[11px] text-white/60 mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#e63b2e]" />
                <span>
                  {selectedLit.prefecture} · {selectedLit.mountainRange}
                </span>
              </div>
            </div>

            {/* Real Elevation, Vertical Drop, Trails & Lifts Telemetry */}
            <div className="grid grid-cols-4 gap-1.5 text-center bg-white/[0.04] p-2.5 border border-white/10 font-mono">
              <div>
                <div className="text-[9px] text-white/45">起点最高</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.peakElevation}m</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">垂直落差</div>
                <div className="text-[13px] font-bold text-[#e63b2e]">{selectedLit.verticalDrop}m</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">已建雪道</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.totalTrails}条</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">索道及魔毯</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.totalLifts}条</div>
              </div>
            </div>

            {selectedLit.region === '东北冰雪带' && (
              <div className="text-[10px] text-white/60 leading-relaxed">
                仅统计已建模线路。© OpenStreetMap 贡献者 · ESA WorldCover · Copernicus
                <a className="underline ml-1" href={assetUrl(selectedLit.dataDir + '/sources.json?v=jl3')} target="_blank" rel="noreferrer">数据来源</a>
              </div>
            )}
            {/* Live Open-Meteo Temperature, Relative Humidity, Pressure & Snow Quality */}
            <div className="bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5 font-mono text-[10px]">
              <div className="flex items-center justify-between text-white/85">
                <span className="flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-[#e63b2e]" />
                  <strong>{curWx ? `${curWx.tempC}°C` : `${selectedLit.typicalTempC}°C`}</strong>
                  <span className="text-white/55">{selectedLit.winterWeather && (!curWx || curWx.source === 'model') ? '近三冬均值' : curWx?.conditionLabel ?? '实况同步中'}</span>
                </span>
                <span className="flex items-center gap-1 text-white/75">
                  <Droplets className="w-3 h-3 text-sky-300" />
                  湿度 {curWx ? `${curWx.humidityPct}%` : `${selectedLit.typicalHumidityPct}%`}
                </span>
              </div>
              <div className="flex items-center justify-between text-white/65 border-t border-white/8 pt-1.5">
                <span className="flex items-center gap-1">
                  <Mountain className="w-3 h-3 text-white/50" />
                  {curWx ? `${curWx.pressureHpa} hPa` : `基底 ${selectedLit.baseElevation}m`}
                </span>
                <span className="flex items-center gap-1">
                  <Wind className="w-3 h-3 text-white/50" />
                  {curWx ? `风 ${curWx.windKmh}km/h · ${curWx.source === 'model' ? '模拟' : ''}雪深 ${curWx.snowDepthCm}cm` : selectedLit.sunsetAzimuthNote}
                </span>
              </div>
              <div className="text-[10px] text-sky-200/90 pt-0.5">
                雪质特征：{curWx ? curWx.snowQualityLabel : selectedLit.snowQuality}
              </div>
            </div>

            {selectedLit.litBy && (
              <a
                href={`https://github.com/${selectedLit.litBy.github}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#e63b2e]/12 border border-[#e63b2e]/40 hover:bg-[#e63b2e]/22 transition-colors group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 flex items-center justify-center bg-[#e63b2e] text-white text-[10px] font-bold shrink-0">
                    ★
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9px] font-mono tracking-[0.14em] text-white/55 uppercase">
                      首亮贡献者 · FIRST LIGHTER
                    </div>
                    <div className="text-[11.5px] font-mono font-bold text-white truncate group-hover:text-white">
                      @{selectedLit.litBy.name || selectedLit.litBy.github}
                    </div>
                  </div>
                </div>
                <span className="text-[9.5px] font-mono text-white/75 shrink-0">
                  {selectedLit.litBy.pr ? `PR #${selectedLit.litBy.pr} ↗` : 'GitHub ↗'}
                </span>
              </a>
            )}

            <p className="text-[11px] text-white/75 leading-relaxed">{selectedLit.tagline}</p>

            <div className="flex flex-wrap gap-1.5">
              {selectedLit.highlights.map((h) => (
                <span
                  key={h}
                  className="px-2 py-0.5 bg-white/[0.06] border border-white/12 text-[10px] text-white/85"
                >
                  {h}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onSelectAndEnterResort(selectedLit)}
              className="w-full game-cta py-2.5 text-[12px] font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 shadow-lg"
            >
              <span>进入 {selectedLit.shortName} 3D 实景滑雪场</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : null}
        </>
        )}
      </aside>
      )}

      {/* Standard Cartographic South China Sea Inset Map (南海诸岛标准附图 — anchored cleanly at far bottom-right corner!) */}
      <button
        type="button"
        onClick={() => flyToCoordinates(115.2, 14.5, 42)}
        title="点击飞往台湾与南海诸岛海域"
        style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
        className={`fixed z-20 game-panel group overflow-hidden text-left transition hover:border-sky-300/50 ${
          compact ? 'bottom-2 w-[58px] h-[72px]' : 'bottom-4 w-[108px] h-[136px]'
        }`}
      >
        <svg viewBox="0 0 100 128" className="w-full h-full">
          <rect x="0" y="0" width="100" height="128" fill="#132844" />
          {/* Subtle ocean graticule */}
          <path d="M0 32 H100 M0 64 H100 M0 96 H100 M33 0 V128 M66 0 V128" stroke="#254870" strokeWidth="0.5" opacity="0.55" />
          {/* South China coast, Hainan & Taiwan (natural lush subtropical emerald green!) */}
          <path d="M0 24 Q20 26 42 22 Q64 16 82 6 L100 0 L0 0 Z" fill="#3c7c52" stroke="#a7e3bc" strokeWidth="0.9" />
          <path d="M18 33 Q24 30 28 36 Q26 43 19 42 Q15 38 18 33 Z" fill="#468c5d" stroke="#bbf7d0" strokeWidth="0.9" />
          <path d="M84 11 Q89 8 90 16 Q88 24 84 22 Q82 17 84 11 Z" fill="#468c5d" stroke="#bbf7d0" strokeWidth="0.9" />
          {/* Dongsha, Xisha, Zhongsha, Huangyan, Nansha, Zengmu Ansha */}
          <circle cx="57" cy="34" r="1.6" fill="#e0f2fe" />
          <circle cx="35" cy="52" r="2.2" fill="#e0f2fe" />
          <circle cx="49" cy="57" r="1.7" fill="#e0f2fe" />
          <circle cx="67" cy="60" r="1.6" fill="#e0f2fe" />
          <circle cx="43" cy="85" r="2.3" fill="#e0f2fe" />
          <circle cx="53" cy="89" r="1.9" fill="#e0f2fe" />
          <circle cx="36" cy="94" r="1.6" fill="#e0f2fe" />
          <circle cx="38" cy="115" r="1.8" fill="#38bdf8" />
          {/* Standard 10-Dash Line */}
          <g stroke="#7dd3fc" strokeWidth="1.5" strokeLinecap="round">
            <line x1="20" y1="53" x2="23" y2="61" />
            <line x1="23" y1="71" x2="21" y2="80" />
            <line x1="20" y1="90" x2="24" y2="99" />
            <line x1="27" y1="107" x2="34" y2="114" />
            <line x1="40" y1="117" x2="49" y2="114" />
            <line x1="56" y1="109" x2="64" y2="101" />
            <line x1="70" y1="92" x2="76" y2="83" />
            <line x1="79" y1="74" x2="80" y2="64" />
            <line x1="81" y1="54" x2="83" y2="43" />
            <line x1="91" y1="28" x2="95" y2="18" />
          </g>
          {!compact && (
            <>
              <text x="86" y="30" fill="#bae6fd" fontSize="6" textAnchor="middle">台湾</text>
              <text x="23" y="49" fill="#bae6fd" fontSize="5.5" textAnchor="middle">海南</text>
              <text x="50" y="124" fill="#e0f2fe" fontSize="7.2" fontWeight="700" textAnchor="middle" letterSpacing="1.2">
                南海诸岛
              </text>
            </>
          )}
        </svg>
      </button>

      {/* Bottom Legend + Progressive Zoom Tier Indicator + Gesture Hint Strip */}
      {!compact && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 text-[10px] font-mono tracking-wider text-white/80 pointer-events-none flex items-center gap-3 whitespace-nowrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#f43f5e]" />
            <span>已点亮实景 ({atlas.activeResorts.length})</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-200/90" />
            <span>全国室外·待激活 ({plannedCounts.total})</span>
          </span>
          <span className="text-white/35">|</span>
          <span className="text-sky-200/90">
            渐进图层：{zoomTier === 1 ? '全国总览 · 仅显重点旗舰' : zoomTier === 2 ? '区域展开 · 新疆全量+区域重点' : '近景详图 · 展开全国县域雪场'}
          </span>
          <span className="text-white/35">|</span>
          <span>双指/滚轮缩放逐级展开 · 点击点位查看</span>
        </div>
      )}
    </div>
  );
};
