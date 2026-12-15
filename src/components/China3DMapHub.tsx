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
  ArrowLeft,
  Globe,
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
  ChinaRegionId,
  LiveWeatherInfo,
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
  initialRegion?: ChinaRegionId | null;
  compact?: boolean;
  bgmTrackId: BgmTrackId;
  muted: boolean;
  trafficStats?: SiteTrafficStats | null;
  onBackToGlobe: () => void;
  onSelectAndEnterResort: (resort: ResortRegistryItem) => void;
  onCycleBgm: () => void;
  onToggleMute: () => void;
  onProgress?: (progress: LoadingProgress) => void;
  onReady?: () => void;
}

interface RegionDef {
  id: ChinaRegionId;
  name: string;
  shortName: string;
  subtitle: string;
  lon: number;
  lat: number;
  camDistY: number;
  camDistZ: number;
  accentDesc: string;
  flagshipId: string;
  provinces: string[];
}

const CHINA_REGIONS: RegionDef[] = [
  {
    id: 'xinjiang',
    name: '新疆雪域',
    shortName: '新疆',
    subtitle: '阿勒泰 · 天山粉雪圣殿',
    lon: 86.4,
    lat: 44.5,
    camDistY: 25.0,
    camDistZ: 21.0,
    accentDesc: '全国最大落差与顶级粉雪',
    flagshipId: 'jikepulin',
    provinces: ['新疆维吾尔自治区'],
  },
  {
    id: 'chongli',
    name: '崇礼 · 华北冬奥带',
    shortName: '华北/崇礼',
    subtitle: '崇礼冬奥核心 · 京津冀蒙晋',
    lon: 115.6,
    lat: 40.9,
    camDistY: 18.0,
    camDistZ: 14.5,
    accentDesc: '冬奥雪场集群 · 人气最高',
    flagshipId: 'he_wanlong',
    provinces: ['河北省', '北京市', '天津市', '山西省', '内蒙古自治区'],
  },
  {
    id: 'northeast',
    name: '东北粉雪带',
    shortName: '东北',
    subtitle: '吉林 · 长白山 · 亚布力',
    lon: 126.5,
    lat: 43.6,
    camDistY: 15.2,
    camDistZ: 12.0,
    accentDesc: '林海雪原 · 度假粉雪大场',
    flagshipId: 'jl_beidahu',
    provinces: ['吉林省', '黑龙江省', '辽宁省'],
  },
  {
    id: 'west',
    name: '西南 · 西北高山',
    shortName: '西南/西北',
    subtitle: '秦岭太白 · 川西高原',
    lon: 105.2,
    lat: 32.5,
    camDistY: 19.5,
    camDistZ: 16.0,
    accentDesc: '千米落差高海拔高山场',
    flagshipId: 'sn_aoshan',
    provinces: ['陕西省', '四川省', '重庆市', '甘肃省', '青海省', '云南省', '贵州省', '宁夏回族自治区'],
  },
  {
    id: 'central',
    name: '华中高山带',
    shortName: '华中',
    subtitle: '湖北神农架 · 河南嵩山/伏牛山',
    lon: 111.5,
    lat: 33.1,
    camDistY: 17.5,
    camDistZ: 14.2,
    accentDesc: '华中地标高山雪场',
    flagshipId: 'shennongjia',
    provinces: ['湖北省', '河南省', '湖南省', '山东省', '浙江省', '江苏省', '安徽省'],
  },
];

interface ProjectedResortPin {
  id: string;
  shortName: string;
  grade: string;
  peakElev: number;
  totalTrails: number;
  regionId: ChinaRegionId;
  ax: number;
  ay: number;
  x: number;
  y: number;
  visible: boolean;
}

interface ProjectedRegionPin {
  id: ChinaRegionId;
  name: string;
  shortName: string;
  count: number;
  maxDrop: number;
  x: number;
  y: number;
  visible: boolean;
}

const LON_CENTER = 103.8;
const LAT_CENTER = 36.2;
const LAT_SCALE = 2.08;

/** Cosine-corrected geographic projection preserving true China & high-latitude Xinjiang proportions */
function lonLatToMapXZ(lon: number, lat: number): [number, number] {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  return [(lon - LON_CENTER) * cosLat * 2.08, -(lat - LAT_CENTER) * LAT_SCALE];
}

function getResortRegionId(r: ResortRegistryItem): ChinaRegionId {
  if (r.mapRegion && CHINA_REGIONS.some((reg) => reg.id === r.mapRegion)) {
    return r.mapRegion as ChinaRegionId;
  }
  for (const reg of CHINA_REGIONS) {
    if (reg.provinces.includes(r.province)) return reg.id;
  }
  return 'chongli';
}

/** Official 10-Dash Maritime Boundary Line of China (南海十段线) */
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

const SCS_ISLAND_MARKERS: { name: string; lon: number; lat: number; radius: number }[] = [
  { name: '东沙群岛', lon: 116.72, lat: 20.7, radius: 0.24 },
  { name: '西沙群岛', lon: 112.33, lat: 16.83, radius: 0.34 },
  { name: '中沙群岛', lon: 114.4, lat: 15.8, radius: 0.26 },
  { name: '黄岩岛', lon: 117.75, lat: 15.15, radius: 0.22 },
  { name: '南沙群岛', lon: 114.36, lat: 10.38, radius: 0.38 },
  { name: '永暑礁', lon: 112.89, lat: 9.55, radius: 0.24 },
  { name: '美济礁', lon: 115.53, lat: 9.9, radius: 0.24 },
  { name: '曾母暗沙', lon: 112.27, lat: 3.97, radius: 0.24 },
  { name: '钓鱼岛', lon: 123.47, lat: 25.74, radius: 0.2 },
];

export const China3DMapHub: React.FC<China3DMapHubProps> = ({
  atlas,
  atlasBundle = null,
  initialResortId,
  initialRegion = null,
  compact = false,
  bgmTrackId,
  muted,
  trafficStats,
  onBackToGlobe,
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

  // Curated map resorts ONLY: filters out low-drop/1–4 trail minor hills so every pin is a famous, fun destination!
  const curatedResorts = useMemo(() => {
    const hasFlag = atlas.activeResorts.some((r) => r.featuredOnMap === true);
    if (!hasFlag) return atlas.activeResorts;
    return atlas.activeResorts.filter((r) => r.featuredOnMap === true);
  }, [atlas.activeResorts]);

  const regionStats = useMemo(() => {
    const map = new Map<ChinaRegionId, { resorts: ResortRegistryItem[]; maxDrop: number; maxTrails: number }>();
    for (const reg of CHINA_REGIONS) {
      const list = curatedResorts.filter((r) => getResortRegionId(r) === reg.id);
      const maxDrop = list.reduce((m, r) => Math.max(m, r.verticalDrop), 0);
      const maxTrails = list.reduce((m, r) => Math.max(m, r.totalTrails), 0);
      map.set(reg.id, { resorts: list, maxDrop, maxTrails });
    }
    return map;
  }, [curatedResorts]);

  const [focusRegion, setFocusRegion] = useState<ChinaRegionId | null>(initialRegion);
  const [selectedLitId, setSelectedLitId] = useState<string>(
    initialResortId ?? curatedResorts[0]?.id ?? 'jikepulin'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [resortPins, setResortPins] = useState<ProjectedResortPin[]>([]);
  const [regionPins, setRegionPins] = useState<ProjectedRegionPin[]>([]);
  const [liveWxMap, setLiveWxMap] = useState<Record<string, LiveWeatherInfo>>({});
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => compact);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(true);

  const camGoalPosRef = useRef(new THREE.Vector3(-2, 62, 58));
  const camGoalLookRef = useRef(new THREE.Vector3(-2, 0, 2));
  const flyActiveRef = useRef(false);
  const focusRegionRef = useRef<ChinaRegionId | null>(focusRegion);
  const selectedLitIdRef = useRef<string>(selectedLitId);
  const forcePinSyncRef = useRef<() => void>(() => {});
  const panels = useRef({ compact, leftCollapsed, rightCollapsed });
  const national = useRef(focusRegion === null);

  const selectedLit = useMemo(
    () =>
      curatedResorts.find((r) => r.id === selectedLitId) ??
      atlas.activeResorts.find((r) => r.id === selectedLitId) ??
      curatedResorts[0],
    [curatedResorts, atlas.activeResorts, selectedLitId]
  );

  const activeRegionDef = useMemo(
    () => (focusRegion ? CHINA_REGIONS.find((r) => r.id === focusRegion) ?? null : null),
    [focusRegion]
  );

  const currentRegionResorts = useMemo(() => {
    if (!focusRegion) return curatedResorts;
    return regionStats.get(focusRegion)?.resorts ?? [];
  }, [focusRegion, curatedResorts, regionStats]);

  const searchedResorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return currentRegionResorts;
    return curatedResorts.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.shortName.toLowerCase().includes(q) ||
        r.en.toLowerCase().includes(q) ||
        r.province.includes(q) ||
        r.prefecture.toLowerCase().includes(q) ||
        r.mountainRange.toLowerCase().includes(q) ||
        (r.id === 'jl_songhuahu' && '万科松花湖'.includes(q)) ||
        (r.id === 'jl_changbaishan_luneng' && '长白山鲁能胜地'.includes(q))
    );
  }, [curatedResorts, currentRegionResorts, searchQuery]);

  useEffect(() => {
    setLeftCollapsed(compact);
  }, [compact]);

  useEffect(() => {
    panels.current = { compact, leftCollapsed, rightCollapsed };
    forcePinSyncRef.current();
  }, [compact, leftCollapsed, rightCollapsed]);

  useEffect(() => {
    focusRegionRef.current = focusRegion;
    forcePinSyncRef.current();
  }, [focusRegion]);

  useEffect(() => {
    selectedLitIdRef.current = selectedLitId;
    forcePinSyncRef.current();
  }, [selectedLitId]);

  // Fetch real-time Open-Meteo weather when a resort dossier is opened
  useEffect(() => {
    if (rightCollapsed || !selectedLit || liveWxMap[selectedLit.id]) return;
    let cancelled = false;
    fetchResortLiveWeather(contextFromRegistry(selectedLit)).then((wx) => {
      if (cancelled) return;
      setLiveWxMap((prev) => ({ ...prev, [selectedLit.id]: wx }));
    });
    return () => {
      cancelled = true;
    };
  }, [rightCollapsed, selectedLit, liveWxMap]);

  function frameChina() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const left = panels.current.compact ? 0 : 320;
    const distance = Math.max(102, Math.min(182, (132 * h) / Math.max(1, w - left)));
    const x = (-left * distance * Math.tan((21 * Math.PI) / 180)) / h;
    camGoalLookRef.current.set(x, 0, 0);
    camGoalPosRef.current.set(x, distance * 0.8, distance * 0.6);
  }

  const flyToCountryOverview = () => {
    national.current = true;
    setFocusRegion(null);
    setSearchQuery('');
    setRightCollapsed(true);
    setLeftCollapsed(compact);
    frameChina();
    flyActiveRef.current = true;
  };

  const flyToRegion = (regionId: ChinaRegionId) => {
    const def = CHINA_REGIONS.find((r) => r.id === regionId);
    if (!def) return;
    national.current = false;
    setFocusRegion(regionId);
    setSearchQuery('');
    setRightCollapsed(true);
    setLeftCollapsed(compact);

    const regResorts = regionStats.get(regionId)?.resorts ?? [];
    if (regResorts.length > 0 && !regResorts.some((r) => r.id === selectedLitId)) {
      const flagship = regResorts.find((r) => r.id === def.flagshipId) ?? regResorts[0];
      setSelectedLitId(flagship.id);
    }

    const [rx, rz] = lonLatToMapXZ(def.lon, def.lat);
    const shift = compact
      ? 0
      : (320 * def.camDistY * Math.tan((21 * Math.PI) / 180)) / Math.max(1, window.innerHeight) * 0.45;
    camGoalLookRef.current.set(rx - shift, 1.2, rz);
    camGoalPosRef.current.set(rx - shift + 1.2, def.camDistY, rz + def.camDistZ);
    flyActiveRef.current = true;
  };

  const selectAndFlyToResort = (r: ResortRegistryItem) => {
    const regId = getResortRegionId(r);
    national.current = false;
    setFocusRegion(regId);
    setSelectedLitId(r.id);
    setRightCollapsed(false);
    if (panels.current.compact) setLeftCollapsed(true);
    const [tx, tz] = lonLatToMapXZ(r.lon, r.lat);
    camGoalLookRef.current.set(tx, 1.6, tz);
    camGoalPosRef.current.set(tx + 1.8, 17.5, tz + 14.5);
    flyActiveRef.current = true;
  };

  // Apply initial region camera framing if returning from a resort into a specific region
  useEffect(() => {
    if (initialRegion) {
      flyToRegion(initialRegion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162944);
    scene.fog = new THREE.FogExp2(0x162944, 0.0018);

    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.5, 420);
    if (national.current) frameChina();
    camera.position.copy(camGoalPosRef.current);

    const mobilePerf = isMobilePerformanceTier();
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.enableZoom = false;
    controls.screenSpacePanning = false;
    controls.rotateSpeed = 0.48;
    controls.panSpeed = 0.65;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 9;
    controls.maxDistance = 190;
    controls.target.copy(camGoalLookRef.current);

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
        pendingZoom += THREE.MathUtils.clamp(e.deltaY, -35, 35) * 0.0065;
        return;
      }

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
          pendingOrbitTheta -= dxClamped * 0.0032;
          pendingOrbitPhi -= dyClamped * 0.0024;
        } else {
          const dist = camera.position.distanceTo(controls.target);
          const scale = dist * 0.00085;
          pendingPanX += dxClamped * scale;
          pendingPanZ += dyClamped * scale;
        }
      } else {
        const normDelta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        pendingZoom += THREE.MathUtils.clamp(normDelta, -140, 140) * 0.0014;
      }
    };
    renderer.domElement.addEventListener('pointerdown', stopAutoFly);
    renderer.domElement.addEventListener('wheel', onWheelGesture, { passive: false, capture: true });

    const hemi = new THREE.HemisphereLight(0xf4f9ff, 0x3b587a, 1.35);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.85);
    dirLight.position.set(-34, 62, 34);
    scene.add(dirLight);

    const eastFillLight = new THREE.DirectionalLight(0xbce0ff, 0.85);
    eastFillLight.position.set(46, 42, -18);
    scene.add(eastFillLight);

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

    const beaconHitTargets: { mesh: THREE.Object3D; resort: ResortRegistryItem }[] = [];
    const pulseRings: THREE.Mesh[] = [];
    const resortWorldAnchors: {
      resort: ResortRegistryItem;
      regionId: ChinaRegionId;
      pos: THREE.Vector3;
    }[] = [];
    const regionWorldAnchors: {
      def: RegionDef;
      count: number;
      maxDrop: number;
      pos: THREE.Vector3;
    }[] = [];

    let cancelled = false;
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const buildRealSatelliteMap = async () => {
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
        stage: '正在构建中国 3D 卫星地形网格',
        detail: '采样高程浮雕与五大雪域标注',
      });

      const demW = meta.runtimeWidth ?? meta.width;
      const demH = meta.runtimeHeight ?? meta.height;
      const u16 = new Uint16Array(demBuf);

      const mask2kCanvas = document.createElement('canvas');
      mask2kCanvas.width = demW;
      mask2kCanvas.height = demH;
      const mask2kCtx = mask2kCanvas.getContext('2d')!;
      mask2kCtx.drawImage(mask2kImg, 0, 0, demW, demH);
      const mask2kRgba = mask2kCtx.getImageData(0, 0, demW, demH).data;

      const albedoTex = new THREE.Texture(albedoImg);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      albedoTex.minFilter = THREE.LinearMipmapLinearFilter;
      albedoTex.magFilter = THREE.LinearFilter;
      albedoTex.needsUpdate = true;
      disposables.push(albedoTex);

      const mask2kTex = new THREE.Texture(mask2kImg);
      mask2kTex.minFilter = THREE.LinearMipmapLinearFilter;
      mask2kTex.magFilter = THREE.LinearFilter;
      mask2kTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      mask2kTex.needsUpdate = true;
      disposables.push(mask2kTex);

      const sampleRelief = (lon: number, lat: number): { elevM: number; inChina: number } => {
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
        return { elevM, inChina: mask2kRgba[mIdx] / 255 };
      };

      const elevToWorldY = (elevM: number): number => {
        const norm = Math.pow(THREE.MathUtils.clamp(elevM / 6500, 0, 1.25), 0.78);
        return 0.72 + norm * 4.55;
      };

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

      // Smooth vector architectural pedestal skirt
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
      const skirtMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      disposables.push(skirtGeo, skirtMat);
      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
      skirtMesh.renderOrder = 1;
      mapGroup.add(skirtMesh);

      renderer.render(scene, camera);
      onProgressRef.current?.({
        percent: 100,
        stage: '中国 3D 实景地形就绪',
        detail: `已加载 ${curatedResorts.length} 座精选知名大雪场`,
      });
      requestAnimationFrame(() => {
        if (!cancelled) onReadyRef.current?.();
      });

      await yieldFrame();
      if (cancelled) return;

      // Province & Xinjiang prefecture borders + 10-Dash Maritime Line
      const xjBorderMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92 });
      const xjPrefMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.3 });
      const otherBorderMat = new THREE.LineBasicMaterial({ color: 0xbad6f5, transparent: true, opacity: 0.65 });
      disposables.push(xjBorderMat, xjPrefMat, otherBorderMat);

      const xjBorderSegs: number[] = [];
      const otherBorderSegs: number[] = [];
      const xjPrefSegs: number[] = [];

      const pushRingToSegments = (ring: [number, number][], target: number[], yLift: number) => {
        if (ring.length < 2) return;
        for (let i = 0; i < ring.length - 1; i++) {
          const [lon0, lat0] = ring[i];
          const [lon1, lat1] = ring[i + 1];
          const [x0, z0] = lonLatToMapXZ(lon0, lat0);
          const [x1, z1] = lonLatToMapXZ(lon1, lat1);
          const y0 = lat0 < meta.latMin ? 0.26 : elevToWorldY(sampleRelief(lon0, lat0).elevM) + yLift;
          const y1 = lat1 < meta.latMin ? 0.26 : elevToWorldY(sampleRelief(lon1, lat1).elevM) + yLift;
          target.push(x0, y0, z0, x1, y1, z1);
        }
      };

      const litProvinceNames = new Set(curatedResorts.map((r) => r.province));
      for (const prov of atlas.provinces) {
        const isLitProv = prov.isXinjiang || litProvinceNames.has(prov.name);
        const target = isLitProv ? xjBorderSegs : otherBorderSegs;
        for (const ring of prov.rings) {
          pushRingToSegments(ring, target, isLitProv ? 0.09 : 0.06);
        }
      }
      for (const pref of atlas.xinjiangPrefectures) {
        for (const ring of pref.rings) {
          pushRingToSegments(ring, xjPrefSegs, 0.065);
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
        const baseY = isl.lat < meta.latMin ? 0.12 : elevToWorldY(sampleRelief(isl.lon, isl.lat).elevM) + 0.04;
        const m = new THREE.Mesh(sharedIslandGeo, scsIslandMat);
        m.scale.set(isl.radius * 3.4, 1, isl.radius * 3.4);
        m.position.set(ix, baseY + 0.08, iz);
        mapGroup.add(m);

        const halo = new THREE.Mesh(sharedShoalGeo, scsShoalMat);
        halo.scale.setScalar(isl.radius * 4.2);
        halo.position.set(ix, baseY + 0.02, iz);
        mapGroup.add(halo);
      }

      // 3D Beacons for ONLY the 42 curated famous ski resorts (zero 657 grey dot clutter!)
      const litPillarMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 });
      const litTipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const sharedPillarGeo = new THREE.CylinderGeometry(0.018, 0.036, 1.0, 8);
      const sharedTipGeo = new THREE.SphereGeometry(0.125, 10, 10);
      const sharedRingGeo = new THREE.RingGeometry(0.22, 0.30, 24);
      sharedRingGeo.rotateX(-Math.PI / 2);
      const sharedCoreRingGeo = new THREE.RingGeometry(0.08, 0.14, 18);
      sharedCoreRingGeo.rotateX(-Math.PI / 2);
      const sharedHitGeo = new THREE.CylinderGeometry(0.75, 0.75, 2.6, 8);
      const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
      disposables.push(
        litPillarMat,
        litTipMat,
        sharedPillarGeo,
        sharedTipGeo,
        sharedRingGeo,
        sharedCoreRingGeo,
        sharedHitGeo,
        sharedHitMat
      );

      for (const r of curatedResorts) {
        const [rx, rz] = lonLatToMapXZ(r.lon, r.lat);
        const s = sampleRelief(r.lon, r.lat);
        const baseY = elevToWorldY(Math.max(s.elevM, r.baseElevation)) + 0.05;
        const pillarH = 0.88 + THREE.MathUtils.clamp((r.peakElevation - 800) / 2600, 0, 1) * 0.98;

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
        beaconHitTargets.push({ mesh: hitMesh, resort: r });

        resortWorldAnchors.push({
          resort: r,
          regionId: getResortRegionId(r),
          pos: new THREE.Vector3(rx, baseY + pillarH + 0.08, rz),
        });
      }

      // Compute 3D anchors for the 5 Region Cluster Cards at Country Overview level
      for (const reg of CHINA_REGIONS) {
        const st = regionStats.get(reg.id);
        if (!st || st.resorts.length === 0) continue;
        const [rx, rz] = lonLatToMapXZ(reg.lon, reg.lat);
        const s = sampleRelief(reg.lon, reg.lat);
        const wy = elevToWorldY(s.elevM) + 2.4;
        regionWorldAnchors.push({
          def: reg,
          count: st.resorts.length,
          maxDrop: st.maxDrop,
          pos: new THREE.Vector3(rx, wy, rz),
        });
      }

      forcePinSyncRef.current();
    };

    buildRealSatelliteMap().catch((err) => {
      console.error('Failed to build real China 3D DEM relief:', err);
      if (!cancelled) onReadyRef.current?.();
    });

    // Subtle high-altitude snow dust
    const dustCount = 220;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 120;
      dustPos[i * 3 + 1] = 2 + Math.random() * 28;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xbfdbfe, size: 0.22, transparent: true, opacity: 0.4 });
    disposables.push(dustGeo, dustMat);
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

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
      const hits = raycaster.intersectObjects(
        beaconHitTargets.map((t) => t.mesh),
        false
      );
      if (hits.length > 0) {
        const match = beaconHitTargets.find((t) => t.mesh === hits[0].object);
        if (match) {
          selectAndFlyToResort(match.resort);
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
    forcePinSyncRef.current = () => {
      forcePinSync = true;
    };

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      if (flyActiveRef.current) {
        camera.position.lerp(camGoalPosRef.current, Math.min(1, dt * 4.5));
        controls.target.lerp(camGoalLookRef.current, Math.min(1, dt * 5.0));
        if (
          camera.position.distanceTo(camGoalPosRef.current) < 0.08 &&
          controls.target.distanceTo(camGoalLookRef.current) < 0.08
        ) {
          flyActiveRef.current = false;
        }
      } else {
        if (Math.abs(pendingPanX) > 1e-5 || Math.abs(pendingPanZ) > 1e-5) {
          camera.getWorldDirection(tmpFwd);
          tmpFwd.y = 0;
          if (tmpFwd.lengthSq() > 1e-6) tmpFwd.normalize();
          else tmpFwd.set(0, 0, -1);
          tmpRight.set(-tmpFwd.z, 0, tmpFwd.x).normalize();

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

      pulseRings.forEach((ring, idx) => {
        const phase = (elapsed * 1.25 + idx * 0.27) % 1;
        const s = 0.85 + phase * 1.45;
        ring.scale.set(s, s, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.72;
      });
      dust.rotation.y = elapsed * 0.015;

      renderer.render(scene, camera);

      emitAcc += dt;
      const pinInterval = mobilePerf ? 0.08 : 0.05;
      if (emitAcc >= pinInterval) {
        emitAcc = 0;
        const w = host.clientWidth;
        const h = host.clientHeight;
        const e = camera.matrixWorldInverse.elements;
        const curReg = focusRegionRef.current;
        const selId = selectedLitIdRef.current;
        const camSig = `${w}x${h}|${curReg ?? 'country'}|${selId}|${e[0].toFixed(3)},${e[5].toFixed(3)},${e[10].toFixed(3)},${e[12].toFixed(2)},${e[13].toFixed(2)},${e[14].toFixed(2)}|${resortWorldAnchors.length}`;
        if (!forcePinSync && camSig === lastCamSig) return;
        forcePinSync = false;
        lastCamSig = camSig;

        const { compact: isCmp, leftCollapsed: lc, rightCollapsed: rc } = panels.current;
        const leftPad = isCmp ? (lc ? 44 : 254) : 332;
        const rightPad = rc ? 44 : isCmp ? 276 : 372;
        const topPad = isCmp ? 64 : 96;

        // Level 1 (Country Overview): project the 5 Region Cluster Cards!
        if (curReg === null) {
          const nextRegPins: ProjectedRegionPin[] = [];
          for (const ra of regionWorldAnchors) {
            projTmp.copy(ra.pos).project(camera);
            if (projTmp.z >= 1) continue;
            const sx = Math.round((projTmp.x * 0.5 + 0.5) * w);
            const sy = Math.round((-projTmp.y * 0.5 + 0.5) * h);
            if (sx < leftPad || sx > w - rightPad || sy < topPad || sy > h - 48) continue;
            nextRegPins.push({
              id: ra.def.id,
              name: ra.def.name,
              shortName: ra.def.shortName,
              count: ra.count,
              maxDrop: ra.maxDrop,
              x: sx,
              y: sy,
              visible: true,
            });
          }
          // Gentle de-overlap among the 5 region cluster badges
          for (let pass = 0; pass < 6; pass++) {
            for (let i = 0; i < nextRegPins.length; i++) {
              for (let j = i + 1; j < nextRegPins.length; j++) {
                const dx = nextRegPins[j].x - nextRegPins[i].x;
                const dy = nextRegPins[j].y - nextRegPins[i].y;
                if (Math.abs(dx) < 138 && Math.abs(dy) < 42) {
                  const pushY = (42 - Math.abs(dy)) * 0.52;
                  const dirY = dy >= 0 ? 1 : -1;
                  nextRegPins[i].y -= pushY * dirY;
                  nextRegPins[j].y += pushY * dirY;
                }
              }
            }
          }
          setRegionPins(nextRegPins);
          setResortPins([]);
          return;
        }

        // Level 2 & 3 (Inside a Region): project ONLY this region's curated famous resorts!
        setRegionPins([]);
        const candidates: { pin: ProjectedResortPin; priority: number }[] = [];
        for (const a of resortWorldAnchors) {
          if (a.regionId !== curReg && a.resort.id !== selId) continue;
          projTmp.copy(a.pos).project(camera);
          if (projTmp.z >= 1) continue;
          const sx = Math.round((projTmp.x * 0.5 + 0.5) * w);
          const sy = Math.round((-projTmp.y * 0.5 + 0.5) * h);
          if (sx < leftPad || sx > w - rightPad || sy < topPad || sy > h - 42) continue;

          const isSel = a.resort.id === selId;
          candidates.push({
            pin: {
              id: a.resort.id,
              shortName: a.resort.shortName,
              grade: a.resort.grade,
              peakElev: a.resort.peakElevation,
              totalTrails: a.resort.totalTrails,
              regionId: a.regionId,
              ax: sx,
              ay: sy,
              x: sx,
              y: sy - 22,
              visible: true,
            },
            priority: isSel ? -1000 : -(a.resort.totalTrails * 10 + a.resort.verticalDrop * 0.1),
          });
        }

        candidates.sort((a, b) => a.priority - b.priority || a.pin.id.localeCompare(b.pin.id));
        const nextResortPins = candidates.map((c) => c.pin);

        // Deterministic screen-space repulsion so Chongli's dense cluster reads with crisp leader lines!
        nextResortPins.sort((a, b) => a.id.localeCompare(b.id));
        const boxW = isCmp ? 104 : 124;
        const boxH = isCmp ? 26 : 30;
        for (let pass = 0; pass < 12; pass++) {
          for (let i = 0; i < nextResortPins.length; i++) {
            for (let j = i + 1; j < nextResortPins.length; j++) {
              const dx = nextResortPins[j].x - nextResortPins[i].x;
              const dy = nextResortPins[j].y - nextResortPins[i].y;
              if (Math.abs(dx) < boxW && Math.abs(dy) < boxH) {
                const pushY = (boxH - Math.abs(dy)) * 0.54;
                const pushX = (boxW - Math.abs(dx)) * 0.12;
                const dirY = Math.abs(dy) < 3 ? (i % 2 === 0 ? -1 : 1) : dy > 0 ? 1 : -1;
                const dirX = Math.abs(dx) < 3 ? (i % 2 === 0 ? -1 : 1) : dx > 0 ? 1 : -1;
                nextResortPins[i].y -= pushY * dirY;
                nextResortPins[j].y += pushY * dirY;
                nextResortPins[i].x -= pushX * dirX;
                nextResortPins[j].x += pushX * dirX;
              }
            }
          }
        }
        for (let i = 0; i < nextResortPins.length; i++) {
          nextResortPins[i].x = Math.round(
            THREE.MathUtils.clamp(nextResortPins[i].x, leftPad + 36, w - rightPad - 36)
          );
          nextResortPins[i].y = Math.round(
            THREE.MathUtils.clamp(nextResortPins[i].y, isCmp ? 68 : 98, h - 48)
          );
        }

        setResortPins(nextResortPins);
      }
    };
    animate();

    return () => {
      cancelled = true;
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
  }, [atlas, atlasBundle, curatedResorts, regionStats]);

  const curBgm = BGM_TRACKS.find((t) => t.id === bgmTrackId) ?? BGM_TRACKS[0];
  const curWx = selectedLit ? liveWxMap[selectedLit.id] : undefined;
  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#162944] select-none">
      {/* Interactive 3D China Topographic Map Canvas */}
      <div ref={hostRef} className="absolute inset-0" />

      {/* Level 1: Projected 3D Region Cluster Cards (Country -> Region) */}
      {focusRegion === null && (
        <div className="absolute inset-0 pointer-events-none z-10">
          {regionPins.map((rp) => (
            <button
              key={rp.id}
              type="button"
              onClick={() => flyToRegion(rp.id)}
              style={{ transform: `translate3d(${rp.x}px, ${rp.y}px, 0) translate(-50%, -50%)` }}
              className="absolute pointer-events-auto will-change-transform group z-20"
            >
              <div
                style={{ backgroundColor: 'rgba(9, 16, 30, 0.93)' }}
                className="px-3 py-1.5 border border-[#f43f5e]/85 hover:border-white transition-colors shadow-[0_8px_26px_rgba(0,0,0,0.55)] flex items-center gap-2 whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-[#f43f5e] animate-pulse shrink-0" />
                <div className="text-left leading-tight">
                  <div className="text-[11.5px] font-bold text-white tracking-wider flex items-center gap-1.5">
                    <span>{rp.name}</span>
                    <span className="px-1.5 py-0.5 bg-[#e63b2e] text-[9.5px] font-mono font-bold text-white">
                      {rp.count}座
                    </span>
                  </div>
                  {!compact && (
                    <div className="text-[9px] font-mono text-sky-200/85 mt-0.5">
                      最大落差 {rp.maxDrop}m · 点击进入选场
                    </div>
                  )}
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-white/85 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Level 2 & 3: Crisp Hairline Leader Lines + Projected Curated Resort Badges */}
      {focusRegion !== null && (
        <>
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            {resortPins.map((p) => {
              if (!p.visible) return null;
              const isSelected = !rightCollapsed && selectedLitId === p.id;
              const midY = p.ay + (p.y - p.ay) * 0.55;
              return (
                <g key={`line_${p.id}`}>
                  <polyline
                    points={`${p.ax.toFixed(1)},${p.ay.toFixed(1)} ${p.ax.toFixed(1)},${midY.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`}
                    fill="none"
                    stroke={isSelected ? 'rgba(255, 255, 255, 0.95)' : 'rgba(244, 63, 94, 0.68)'}
                    strokeWidth={isSelected ? 1.4 : 0.95}
                  />
                  <circle
                    cx={p.ax}
                    cy={p.ay}
                    r={isSelected ? 3.0 : 2.2}
                    fill={isSelected ? '#ffffff' : '#f43f5e'}
                  />
                </g>
              );
            })}
          </svg>

          <div className="absolute inset-0 pointer-events-none z-10">
            {resortPins.map((p) => {
              if (!p.visible) return null;
              const isSelected = !rightCollapsed && selectedLitId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const r = curatedResorts.find((it) => it.id === p.id);
                    if (r) selectAndFlyToResort(r);
                  }}
                  onDoubleClick={() => {
                    const r = curatedResorts.find((it) => it.id === p.id);
                    if (r) onSelectAndEnterResort(r);
                  }}
                  style={{ transform: `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -100%)` }}
                  className={`absolute pointer-events-auto will-change-transform ${isSelected ? 'z-30' : 'z-20'}`}
                >
                  <div
                    style={{
                      backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.97)' : 'rgba(9, 14, 24, 0.92)',
                    }}
                    className={`px-2 py-[3.5px] text-[10.5px] font-semibold tracking-wider whitespace-nowrap flex items-center gap-1.5 shadow-md border transition-colors ${
                      isSelected
                        ? 'text-[#0a0c10] border-white'
                        : 'text-white border-white/25 hover:border-[#f43f5e]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#f43f5e]" />
                    <span>{p.shortName}</span>
                    <span className={`font-mono text-[9px] ${isSelected ? 'text-[#0a0c10]/65' : 'text-sky-200/80'}`}>
                      {p.totalTrails}道
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Top Hierarchical Breadcrumb Header (全球 -> 中国 -> 地区 -> 雪场) */}
      <header
        style={{
          left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px',
          right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px',
        }}
        className={`fixed ${compact ? 'top-2 gap-1.5' : 'top-4 gap-2'} z-30 flex items-center justify-between pointer-events-none`}
      >
        {/* Left Brand + Clickable Breadcrumb */}
        <div className="flex items-center gap-1.5 pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={onBackToGlobe}
            title="返回 3D 全球地球"
            className={`game-surface border-l-[3px] border-l-[#e63b2e] ${
              compact ? 'px-2 py-1' : 'px-3 py-2'
            } flex items-center gap-2 shadow-xl shrink-0 hover:bg-white/10 transition-colors`}
          >
            <OpenSkiMark className={compact ? 'w-5 h-5 shrink-0' : 'w-7 h-7 shrink-0'} />
            <span
              className={`${
                compact ? 'text-[10.5px]' : 'text-[13px]'
              } font-bold tracking-[0.14em] text-white uppercase whitespace-nowrap`}
            >
              OPEN<span className="text-[#e63b2e]">SKI</span>
            </span>
          </button>

          {/* Interactive Breadcrumb Trail: 全球 › 中国 › 地区 › 雪场 */}
          <nav
            aria-label="导航层级"
            className={`game-panel flex items-center ${
              compact ? 'px-2 py-1 text-[10px] gap-1' : 'px-3 py-2 text-[11px] gap-1.5'
            } font-mono tracking-wider whitespace-nowrap overflow-x-auto no-scrollbar`}
          >
            <button
              type="button"
              onClick={onBackToGlobe}
              className="flex items-center gap-1 text-sky-200 hover:text-white transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#e63b2e]" />
              <span>全球</span>
            </button>

            <ChevronRight className="w-3 h-3 text-white/35 shrink-0" />

            <button
              type="button"
              onClick={flyToCountryOverview}
              className={`transition-colors ${
                focusRegion === null
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              中国{!compact && ` (${curatedResorts.length}座精选)`}
            </button>

            {activeRegionDef && (
              <>
                <ChevronRight className="w-3 h-3 text-white/35 shrink-0" />
                <button
                  type="button"
                  onClick={() => flyToRegion(activeRegionDef.id)}
                  className={`transition-colors ${
                    rightCollapsed ? 'text-white font-bold' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {compact ? activeRegionDef.shortName : activeRegionDef.name}
                </button>
              </>
            )}

            {!rightCollapsed && selectedLit && (
              <>
                <ChevronRight className="w-3 h-3 text-white/35 shrink-0" />
                <span className="text-[#ff8a80] font-bold">{selectedLit.shortName}</span>
              </>
            )}
          </nav>
        </div>

        {/* Center Quick Region Pills on Desktop when inside a region */}
        {!compact && focusRegion !== null && (
          <div className="hidden xl:flex game-panel items-center pointer-events-auto overflow-hidden">
            {CHINA_REGIONS.map((reg, idx) => {
              const active = focusRegion === reg.id;
              const cnt = regionStats.get(reg.id)?.resorts.length ?? 0;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => flyToRegion(reg.id)}
                  className={`relative px-2.5 py-2 text-[10.5px] font-semibold tracking-wider whitespace-nowrap transition-colors ${
                    idx > 0 ? 'border-l border-white/10' : ''
                  } ${active ? 'bg-white text-[#0a0c10]' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
                >
                  <span>
                    {reg.shortName} ({cnt})
                  </span>
                  {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Right Telemetry + Audio Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          {trafficStats && (
            <div
              className={`game-panel ${
                compact ? 'px-2 py-1.5 text-[9.5px]' : 'px-2.5 py-2 text-[10.5px]'
              } flex items-center gap-1.5 font-mono text-white/80 whitespace-nowrap`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {compact ? (
                <span>{trafficStats.pv.toLocaleString()}次</span>
              ) : (
                <span>
                  <strong className="text-white">{trafficStats.pv.toLocaleString()}</strong> 人次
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

      {/* Left Hierarchical Directory Panel:
          - Level 1 (Country Overview): Pick from China's 5 Curated Ski Regions (+ Global Search)
          - Level 2/3 (Inside Region): Pick from that Region's Curated Famous Ski Resorts */}
      {compact && leftCollapsed ? (
        <button
          type="button"
          onClick={() => {
            setLeftCollapsed(false);
            setRightCollapsed(true);
          }}
          style={{ left: 'max(10px, env(safe-area-inset-left, 10px))' }}
          className="fixed top-12 z-20 min-h-[34px] game-panel px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-white pointer-events-auto shadow-xl"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#e63b2e]" />
          <span>
            {activeRegionDef
              ? `${activeRegionDef.shortName} · ${currentRegionResorts.length} 座雪场`
              : `选地区 · 中国 ${curatedResorts.length} 座精选`}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-white/70" />
        </button>
      ) : (
        <aside
          style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
          className={`fixed ${
            compact ? 'top-12 bottom-2.5 w-[240px] z-30' : 'top-20 bottom-6 w-[304px] z-20'
          } game-panel flex flex-col pointer-events-auto shadow-2xl`}
        >
          <div className="p-3 border-b border-white/10 space-y-2">
            {/* Context Back Row */}
            <div className="flex items-center justify-between gap-1.5">
              {focusRegion === null ? (
                <button
                  type="button"
                  onClick={onBackToGlobe}
                  className="text-[10.5px] font-mono text-sky-200 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回全球 3D 地球</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={flyToCountryOverview}
                  className="text-[10.5px] font-mono text-sky-200 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回中国五大雪域</span>
                </button>
              )}

              {compact && (
                <button
                  type="button"
                  onClick={() => setLeftCollapsed(true)}
                  className="px-1.5 py-0.5 text-[10px] text-white/65 hover:text-white flex items-center gap-0.5"
                >
                  <span>收起</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] font-bold tracking-[0.1em] text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#e63b2e]" />
                {isSearching
                  ? `搜索精选雪场 (${searchedResorts.length})`
                  : activeRegionDef
                  ? `${activeRegionDef.name} (${currentRegionResorts.length}座)`
                  : `中国五大雪域 · 请选地区`}
              </span>
              {!compact && !isSearching && !activeRegionDef && (
                <span className="text-[9.5px] font-mono text-white/55">精选 {curatedResorts.length} 座</span>
              )}
            </div>

            {/* Instant Search across Curated Resorts */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="直达知名雪场 (万龙·北大湖·吉克普林)..."
                className="w-full bg-white/[0.05] border border-white/12 pl-8 pr-7 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:outline-none focus:border-white/35"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Body: Either 5 Region Selector Cards (Level 1) OR Region's Curated Resorts List (Level 2 / Search) */}
          <div className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/8">
            {focusRegion === null && !isSearching ? (
              <div className="p-2.5 space-y-2">
                {CHINA_REGIONS.map((reg) => {
                  const st = regionStats.get(reg.id);
                  const count = st?.resorts.length ?? 0;
                  const topNames = (st?.resorts ?? [])
                    .slice(0, 3)
                    .map((r) => r.shortName)
                    .join(' · ');
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => flyToRegion(reg.id)}
                      className="w-full p-2.5 text-left bg-white/[0.03] hover:bg-white/[0.09] border border-white/10 hover:border-[#e63b2e]/70 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-bold text-white group-hover:text-white flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#f43f5e]" />
                          <span>{reg.name}</span>
                        </span>
                        <span className="px-1.5 py-0.5 bg-[#e63b2e]/90 text-white text-[9.5px] font-mono font-bold shrink-0">
                          {count} 座精选
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-white/60 flex items-center justify-between gap-2">
                        <span className="truncate">{reg.subtitle}</span>
                        <span className="font-mono text-sky-200/85 shrink-0">落差 {st?.maxDrop ?? 0}m</span>
                      </div>
                      <div className="mt-1.5 text-[9.5px] font-mono text-white/50 truncate flex items-center justify-between gap-1">
                        <span className="truncate">{topNames}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-white/40 group-hover:text-white shrink-0" />
                      </div>
                    </button>
                  );
                })}
                <div className="pt-1 text-[9.5px] text-white/45 leading-relaxed px-1">
                  已过滤掉低落差、雪道稀疏的小型练习场，仅展示雪道丰富、雪友口碑出众的知名实景大雪场。
                </div>
              </div>
            ) : (
              searchedResorts.map((r) => {
                const active = !rightCollapsed && selectedLitId === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => selectAndFlyToResort(r)}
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
                        {compact ? `${r.verticalDrop}m落差` : `${r.peakElevation}m · 落差${r.verticalDrop}m`}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-white/55 font-mono gap-1.5">
                      <span className="truncate">{r.prefecture}</span>
                      <span className="shrink-0 flex items-center gap-1.5 whitespace-nowrap">
                        {!compact && r.litBy && (
                          <span className="text-[#ff8a80] text-[9px]">@{r.litBy.name || r.litBy.github}</span>
                        )}
                        <span>
                          {r.totalTrails} 道 · {r.totalLifts} 索道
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
              })
            )}
          </div>
        </aside>
      )}

      {/* Right Selected Resort Dossier Card (Shown on Level 3 Resort Focus) */}
      {!rightCollapsed && selectedLit && (
        <aside
          style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
          className={`fixed ${
            compact
              ? 'top-12 bottom-[80px] w-[262px] flex flex-col overflow-hidden'
              : 'top-20 w-[348px] max-h-[calc(100dvh-236px)] overflow-y-auto touch-scroll-y p-4 space-y-3.5'
          } z-20 game-panel pointer-events-auto shadow-2xl`}
        >
          {compact ? (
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
                    <div className="text-[8.5px] text-white/45">索道</div>
                    <div className="text-[11px] font-bold text-white">{selectedLit.totalLifts}条</div>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 px-2 py-1.5 font-mono text-[9.5px] flex items-center justify-between gap-1.5 whitespace-nowrap">
                  <span className="flex items-center gap-1 text-white/90 shrink-0">
                    <Thermometer className="w-3 h-3 text-[#e63b2e] shrink-0" />
                    <strong>{curWx ? `${curWx.tempC}°C` : `${selectedLit.typicalTempC}°C`}</strong>
                    <span className="text-white/55">
                      {selectedLit.winterWeather && (!curWx || curWx.source === 'model')
                        ? '近三冬均值'
                        : curWx?.conditionLabel ?? '同步中'}
                    </span>
                  </span>
                  <span className="text-sky-200/90 truncate">
                    {curWx ? curWx.snowQualityLabel : selectedLit.snowQuality}
                  </span>
                </div>

                <p className="text-[10.5px] text-white/75 leading-snug line-clamp-2">{selectedLit.tagline}</p>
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
          ) : (
            <>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="float-right ml-3 text-xs text-white/75 hover:text-white"
              >
                收起 ×
              </button>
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

              <div className="bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5 font-mono text-[10px]">
                <div className="flex items-center justify-between text-white/85">
                  <span className="flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-[#e63b2e]" />
                    <strong>{curWx ? `${curWx.tempC}°C` : `${selectedLit.typicalTempC}°C`}</strong>
                    <span className="text-white/55">
                      {selectedLit.winterWeather && (!curWx || curWx.source === 'model')
                        ? '近三冬均值'
                        : curWx?.conditionLabel ?? '实况同步中'}
                    </span>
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
                    {curWx
                      ? `风 ${curWx.windKmh}km/h · 雪深 ${curWx.snowDepthCm}cm`
                      : selectedLit.sunsetAzimuthNote}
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
                      <div className="text-[11.5px] font-mono font-bold text-white truncate">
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
          )}
        </aside>
      )}

      {/* Standard Cartographic South China Sea Inset Map (南海诸岛标准附图) */}
      <button
        type="button"
        onClick={() => {
          national.current = false;
          const [tx, tz] = lonLatToMapXZ(115.2, 14.5);
          camGoalLookRef.current.set(tx, 1.0, tz);
          camGoalPosRef.current.set(tx + 2, 42, tz + 35);
          flyActiveRef.current = true;
        }}
        title="点击飞往台湾与南海诸岛海域"
        style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
        className={`fixed z-20 game-panel group overflow-hidden text-left transition hover:border-sky-300/50 ${
          compact ? 'bottom-2 w-[58px] h-[72px]' : 'bottom-4 w-[108px] h-[136px]'
        }`}
      >
        <svg viewBox="0 0 100 128" className="w-full h-full">
          <rect x="0" y="0" width="100" height="128" fill="#132844" />
          <path d="M0 32 H100 M0 64 H100 M0 96 H100 M33 0 V128 M66 0 V128" stroke="#254870" strokeWidth="0.5" opacity="0.55" />
          <path d="M0 24 Q20 26 42 22 Q64 16 82 6 L100 0 L0 0 Z" fill="#3c7c52" stroke="#a7e3bc" strokeWidth="0.9" />
          <path d="M18 33 Q24 30 28 36 Q26 43 19 42 Q15 38 18 33 Z" fill="#468c5d" stroke="#bbf7d0" strokeWidth="0.9" />
          <path d="M84 11 Q89 8 90 16 Q88 24 84 22 Q82 17 84 11 Z" fill="#468c5d" stroke="#bbf7d0" strokeWidth="0.9" />
          <circle cx="57" cy="34" r="1.6" fill="#e0f2fe" />
          <circle cx="35" cy="52" r="2.2" fill="#e0f2fe" />
          <circle cx="49" cy="57" r="1.7" fill="#e0f2fe" />
          <circle cx="67" cy="60" r="1.6" fill="#e0f2fe" />
          <circle cx="43" cy="85" r="2.3" fill="#e0f2fe" />
          <circle cx="53" cy="89" r="1.9" fill="#e0f2fe" />
          <circle cx="36" cy="94" r="1.6" fill="#e0f2fe" />
          <circle cx="38" cy="115" r="1.8" fill="#38bdf8" />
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

      {/* Bottom Clean Contextual Hint Strip */}
      {!compact && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 text-[10px] font-mono tracking-wider text-white/80 pointer-events-none flex items-center gap-3 whitespace-nowrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#f43f5e]" />
            <span>
              {activeRegionDef
                ? `${activeRegionDef.name} · ${currentRegionResorts.length} 座精选大雪场`
                : `中国精选知名大雪场 (${curatedResorts.length} 座 · 5 大雪域)`}
            </span>
          </span>
          <span className="text-white/30">|</span>
          <span>
            {activeRegionDef
              ? '点击雪场查看实况详情 · 双击直接进入 3D 滑行'
              : '点击任意雪域进入该地区选场 · 滚轮/双指自由浏览'}
          </span>
        </div>
      )}
    </div>
  );
};
