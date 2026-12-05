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
import { isMobilePerformanceTier } from '../utils/deviceTier';

interface China3DMapHubProps {
  atlas: ChinaAtlasData;
  initialResortId?: string;
  compact?: boolean;
  bgmTrackId: BgmTrackId;
  muted: boolean;
  onSelectAndEnterResort: (resort: ResortRegistryItem) => void;
  onCycleBgm: () => void;
  onToggleMute: () => void;
}

type MapFocusRegion = 'china' | 'xinjiang' | 'northeast' | 'chongli' | 'west';

interface ProjectedPin {
  id: string;
  shortName: string;
  grade: string;
  peakElev: number;
  status: 'lit' | 'planned';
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

interface ChinaReliefMeta {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  width: number;
  height: number;
  maxElev: number;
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
  initialResortId = 'jiangjunshan',
  compact = false,
  bgmTrackId,
  muted,
  onSelectAndEnterResort,
  onCycleBgm,
  onToggleMute,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [focusRegion, setFocusRegion] = useState<MapFocusRegion>('china');
  const [selectedLitId, setSelectedLitId] = useState<string>(initialResortId);
  const [selectedPlanned, setSelectedPlanned] = useState<PlannedResortItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pins, setPins] = useState<ProjectedPin[]>([]);
  const [liveWxMap, setLiveWxMap] = useState<Record<string, LiveWeatherInfo>>({});

  const camGoalPosRef = useRef(new THREE.Vector3(-2, 62, 58));
  const camGoalLookRef = useRef(new THREE.Vector3(-2, 0, 2));
  const flyActiveRef = useRef(true);

  const selectedLit = useMemo(
    () => atlas.activeResorts.find((r) => r.id === selectedLitId) ?? atlas.activeResorts[0],
    [atlas.activeResorts, selectedLitId]
  );

  const filteredLitResorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return atlas.activeResorts;
    return atlas.activeResorts.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.shortName.toLowerCase().includes(q) ||
        r.prefecture.toLowerCase().includes(q) ||
        r.mountainRange.toLowerCase().includes(q)
    );
  }, [atlas.activeResorts, searchQuery]);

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
    setFocusRegion(region);
    flyActiveRef.current = true;
    if (region === 'china') {
      camGoalLookRef.current.set(-1.0, 0, 3.0);
      camGoalPosRef.current.set(-1.0, 74, 66);
    } else if (region === 'xinjiang') {
      const [xx, xz] = lonLatToMapXZ(85.5, 43.5);
      camGoalLookRef.current.set(xx, 1.5, xz);
      camGoalPosRef.current.set(xx + 2.5, 25.5, xz + 21.5);
    } else if (region === 'northeast') {
      const [nx, nz] = lonLatToMapXZ(126.5, 43.5);
      camGoalLookRef.current.set(nx, 1.0, nz);
      camGoalPosRef.current.set(nx - 2.0, 22.0, nz + 18.0);
    } else if (region === 'chongli') {
      const [cx, cz] = lonLatToMapXZ(115.6, 40.9);
      camGoalLookRef.current.set(cx, 1.0, cz);
      camGoalPosRef.current.set(cx, 18.5, cz + 15.0);
    } else if (region === 'west') {
      const [wx, wz] = lonLatToMapXZ(106.5, 32.5);
      camGoalLookRef.current.set(wx, 1.2, wz);
      camGoalPosRef.current.set(wx, 24.0, wz + 19.5);
    }
  };

  const flyToCoordinates = (lon: number, lat: number, zoomHeight = 20.5) => {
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
    camera.position.set(-2.0, 62, 58);

    const mobilePerf = isMobilePerformanceTier();
    const renderer = new THREE.WebGLRenderer({ antialias: !mobilePerf, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobilePerf ? 1.25 : 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.20;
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
    controls.maxDistance = 120;
    controls.target.set(-2.0, 0, 2.0);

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
    const pulseRings: THREE.Mesh[] = [];
    const pinWorldAnchors: {
      id: string;
      shortName: string;
      grade: string;
      peakElev: number;
      status: 'lit' | 'planned';
      pos: THREE.Vector3;
    }[] = [];

    let cancelled = false;

    const buildRealSatelliteMap = async () => {
      // Load 1024x768 Ultra-Sharp AWS S3 Terrarium Satellite DEM + Mask (biome texture is synthesized live from real DEM!)
      const [meta, demBuf, maskImg] = await Promise.all([
        fetch(assetUrl('/data/china_relief_meta.json')).then((r) => r.json() as Promise<ChinaReliefMeta>),
        fetch(assetUrl('/data/china_relief_dem.bin')).then((r) => r.arrayBuffer()),
        new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = assetUrl('/data/china_relief_mask.png');
        }),
      ]);
      if (cancelled) return;

      const u16 = new Uint16Array(demBuf);
      const canvas = document.createElement('canvas');
      canvas.width = meta.width;
      canvas.height = meta.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(maskImg, 0, 0);
      const maskRgba = ctx.getImageData(0, 0, meta.width, meta.height).data;

      // Synthesize Realistic Physical Geography Biome Albedo directly from the 1024x768 Satellite DEM + (lon, lat):
      // - Lush emerald forests & valleys in South/East/Central China, Hainan & Taiwan (ZERO fake lowland snow!)
      // - Golden Taklamakan / Junggar / Gobi / Qaidam deserts & arid steppe basins
      // - Warm terracotta-ochre Loess Plateau & golden-brown Qinghai-Tibet high plateau tundra
      // - Boreal pine forests in Northeast China & Xinjiang river valleys
      // - Crisp glacier-white SNOW ONLY on real snow-line mountains (Altai, Tianshan, Kunlun, Himalayas, Changbai peaks)!
      const mw = meta.width;
      const mh = meta.height;
      const biomeCanvas = document.createElement('canvas');
      biomeCanvas.width = mw;
      biomeCanvas.height = mh;
      const bCtx = biomeCanvas.getContext('2d')!;
      const biomeImg = bCtx.createImageData(mw, mh);
      const bPx = biomeImg.data;

      const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
      const smoothstep = (e0: number, e1: number, x: number) => {
        const t = clamp01((x - e0) / (e1 - e0));
        return t * t * (3 - 2 * t);
      };
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const gauss2D = (lon: number, lat: number, cx: number, cy: number, sx: number, sy: number) => {
        const dx = (lon - cx) / sx;
        const dy = (lat - cy) / sy;
        return Math.exp(-0.5 * (dx * dx + dy * dy));
      };

      const lonSpan = meta.lonMax - meta.lonMin;
      const latSpan = meta.latMax - meta.latMin;

      for (let y = 0; y < mh; y++) {
        const vNorm = y / (mh - 1);
        const lat = meta.latMax - vNorm * latSpan;
        const rowOffset = y * mw;
        const yUp = Math.max(0, y - 1) * mw;
        const yDn = Math.min(mh - 1, y + 1) * mw;

        for (let x = 0; x < mw; x++) {
          const idx = rowOffset + x;
          const p4 = idx * 4;
          const inChina = maskRgba[p4] / 255;
          const inLake = maskRgba[p4 + 2] / 255;

          if (inChina < 0.12) {
            bPx[p4] = 22;
            bPx[p4 + 1] = 50;
            bPx[p4 + 2] = 82;
            bPx[p4 + 3] = 255;
            continue;
          }

          const lon = meta.lonMin + (x / (mw - 1)) * lonSpan;
          const elev = (u16[idx] / 65535.0) * meta.maxElev;

          // Real satellite DEM hillshade from central differences (crisp NW alpine sunlight!)
          const hL = (u16[rowOffset + Math.max(0, x - 1)] / 65535.0) * meta.maxElev;
          const hR = (u16[rowOffset + Math.min(mw - 1, x + 1)] / 65535.0) * meta.maxElev;
          const hU = (u16[yUp + x] / 65535.0) * meta.maxElev;
          const hD = (u16[yDn + x] / 65535.0) * meta.maxElev;
          const gx = (hR - hL) * 0.00115;
          const gy = (hD - hU) * 0.00115;
          const invLen = 1.0 / Math.sqrt(gx * gx + gy * gy + 1.0);
          const nx = -gx * invLen;
          const ny = -gy * invLen;
          const nz = invLen;
          const slope = 1.0 - nz;
          // Sun from NW-W (-0.58, -0.42, 0.70)
          const shade = clamp01(nx * -0.58 + ny * -0.42 + nz * 0.70);
          const hill = 0.76 + shade * 0.44;

          // Subtle deterministic organic micro-variation (prevents flat plastic zones)
          const micro =
            (Math.sin(lon * 5.7 + lat * 4.3) * 0.5 + Math.cos(lon * 11.3 - lat * 9.1) * 0.5) * 0.04;

          // 1. Base humid vegetation green (subtropical emerald in south -> olive-pine in north)
          const northT = smoothstep(23.0, 48.0, lat);
          let r = lerp(52, 74, northT);
          let g = lerp(132, 118, northT);
          let b = lerp(74, 72, northT);

          // Forested hills in humid East/South/Southwest/Taiwan/Hainan & Northeast Changbai/Khingan
          const forestHill = smoothstep(260, 1450, elev) * (1.0 - smoothstep(2600, 3800, elev));
          r = lerp(r, 44, forestHill * 0.48);
          g = lerp(g, 96, forestHill * 0.44);
          b = lerp(b, 58, forestHill * 0.42);

          // North China & Northeast fertile plains (gentle warm sage-olive)
          const northPlain =
            smoothstep(32.5, 36.5, lat) *
            (1.0 - smoothstep(46.0, 50.0, lat)) *
            smoothstep(112.0, 117.0, lon) *
            (1.0 - smoothstep(180, 520, elev));
          r = lerp(r, 118, northPlain * 0.48);
          g = lerp(g, 138, northPlain * 0.42);
          b = lerp(b, 84, northPlain * 0.42);

          // 2. Authentic Arid Deserts, Gobi, Loess Plateau & Dry Basins!
          // Taklamakan Desert (Tarim Basin)
          const taklamakan =
            gauss2D(lon, lat, 83.2, 39.2, 5.6, 2.35) * (1.0 - smoothstep(1450, 2100, elev));
          // Junggar / Gurbantünggüt Basin (Northern Xinjiang)
          const junggar =
            gauss2D(lon, lat, 86.8, 45.2, 3.6, 1.55) * (1.0 - smoothstep(950, 1450, elev));
          // Badain Jaran / Tengger / Gobi / Hexi / Inner Mongolia Steppe
          const gobi =
            gauss2D(lon, lat, 101.5, 40.6, 7.8, 3.1) * (1.0 - smoothstep(1950, 2900, elev));
          // Qaidam Basin
          const qaidam =
            gauss2D(lon, lat, 94.8, 37.3, 3.1, 1.35) * (1.0 - smoothstep(3200, 3950, elev));

          const desertMix = clamp01(Math.max(taklamakan * 1.25, junggar * 0.92, gobi * 0.88, qaidam * 0.95));
          // Golden desert sand & warm Gobi ochre
          r = lerp(r, 206, desertMix);
          g = lerp(g, 174, desertMix);
          b = lerp(b, 122, desertMix);

          // Loess Plateau (Shaanxi / Shanxi / Gansu)
          const loess =
            gauss2D(lon, lat, 108.5, 36.8, 3.8, 2.2) *
            smoothstep(650, 1150, elev) *
            (1.0 - smoothstep(1950, 2600, elev));
          r = lerp(r, 176, loess * 0.65);
          g = lerp(g, 148, loess * 0.60);
          b = lerp(b, 102, loess * 0.58);

          // Inner Mongolia Steppe grassland
          const steppe =
            gauss2D(lon, lat, 114.5, 43.2, 6.2, 2.5) * (1.0 - smoothstep(1400, 2000, elev));
          r = lerp(r, 146, steppe * 0.55);
          g = lerp(g, 154, steppe * 0.50);
          b = lerp(b, 98, steppe * 0.50);

          // 3. High-Altitude Alpine Rock & Qinghai-Tibet Plateau Tundra (brown-olive / slate-tan rock, NOT all white!)
          const plateauSteppe =
            smoothstep(2900, 4150, elev) * (1.0 - smoothstep(4950, 5600, elev));
          r = lerp(r, 152, plateauSteppe * 0.72);
          g = lerp(g, 140, plateauSteppe * 0.68);
          b = lerp(b, 116, plateauSteppe * 0.64);

          // Exposed alpine granite ridges on steep slopes above 2200m
          const rockReveal = smoothstep(0.06, 0.22, slope) * smoothstep(1600, 3200, elev);
          r = lerp(r, 124, rockReveal * 0.58);
          g = lerp(g, 122, rockReveal * 0.58);
          b = lerp(b, 126, rockReveal * 0.58);

          // 4. REAL Latitude-Dependent Snowline — ONLY snow where snow genuinely falls & stays!
          // - Altai (47°N): winter snow > 1,350m (valleys remain forest/steppe)
          // - Tianshan (43°N): snow > 2,250m (Ili meadows stay green, desert stays golden!)
          // - Changbai / Khingan (42-50°N, east): snow caps > 1,300m
          // - Kunlun / Qilian / Tibet / Hengduan (28-38°N): permanent snow peaks > 4,650m
          // - South China / Hainan / Taiwan (< 26°N): ZERO snow (snowline > 4,400m)
          let snowLine = 4850;
          if (lat > 38.5) {
            const highLatT = smoothstep(38.5, 48.0, lat);
            snowLine = lerp(3400, 1300, highLatT);
          } else if (lat > 28.0) {
            snowLine = lerp(4950, 4450, smoothstep(28.0, 38.5, lat));
          } else {
            snowLine = 4900; // Tropical/subtropical South China, Hainan & Taiwan stay lush green!
          }
          // Gentle winter snow dusting on northernmost Greater Khingan & Altai highlands only
          const snowAmt = smoothstep(snowLine, snowLine + 850, elev);
          r = lerp(r, 240, snowAmt * 0.92);
          g = lerp(g, 246, snowAmt * 0.93);
          b = lerp(b, 254, snowAmt * 0.95);

          // 5. Major Alpine & Freshwater Lakes (Sapphire blue: Qinghai, Sayram, Namtso, Poyang, Dongting, Taihu)
          if (inLake > 0.25) {
            const lk = smoothstep(0.25, 0.72, inLake);
            r = lerp(r, 42, lk);
            g = lerp(g, 126, lk);
            b = lerp(b, 198, lk);
          }

          // Apply real satellite DEM hillshade + subtle organic grain
          const mult = hill * (1.0 + micro);
          bPx[p4] = Math.min(255, Math.max(0, Math.round(r * mult)));
          bPx[p4 + 1] = Math.min(255, Math.max(0, Math.round(g * mult)));
          bPx[p4 + 2] = Math.min(255, Math.max(0, Math.round(b * mult)));
          bPx[p4 + 3] = 255;
        }
      }
      bCtx.putImageData(biomeImg, 0, 0);

      const albedoTex = new THREE.CanvasTexture(biomeCanvas);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = Math.min(mobilePerf ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
      albedoTex.minFilter = THREE.LinearMipmapLinearFilter;
      albedoTex.magFilter = THREE.LinearFilter;
      albedoTex.needsUpdate = true;
      disposables.push(albedoTex);

      // Bilinear sampler for exact real satellite elevation (meters) and China/Xinjiang mask at any (lon, lat)
      const sampleRelief = (lon: number, lat: number): { elevM: number; inChina: number; inXJ: number; inLake: number } => {
        const u = THREE.MathUtils.clamp(((lon - meta.lonMin) / (meta.lonMax - meta.lonMin)) * (meta.width - 1), 0, meta.width - 1.001);
        const v = THREE.MathUtils.clamp(((meta.latMax - lat) / (meta.latMax - meta.latMin)) * (meta.height - 1), 0, meta.height - 1.001);
        const ix = Math.floor(u);
        const iy = Math.floor(v);
        const fx = u - ix;
        const fy = v - iy;
        const row0 = iy * meta.width;
        const row1 = (iy + 1) * meta.width;
        const h00 = u16[row0 + ix];
        const h10 = u16[row0 + ix + 1];
        const h01 = u16[row1 + ix];
        const h11 = u16[row1 + ix + 1];
        const hU16 = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
        const elevM = (hU16 / 65535.0) * meta.maxElev;

        const mIdx = (Math.round(v) * meta.width + Math.round(u)) * 4;
        return {
          elevM,
          inChina: maskRgba[mIdx] / 255,
          inXJ: maskRgba[mIdx + 1] / 255,
          inLake: maskRgba[mIdx + 2] / 255,
        };
      };

      const elevToWorldY = (elevM: number, inChina: number, inXJ: number): number => {
        if (inChina < 0.25) return -0.02;
        const norm = Math.pow(THREE.MathUtils.clamp(elevM / 6500, 0, 1.25), 0.78);
        return 0.72 + (inXJ > 0.5 ? 0.24 : 0.0) + norm * 4.55;
      };

      // 1. High-Speed Real Satellite 3D Topographic Relief Mesh (320x240 desktop / 224x168 mobile)
      // Mapped with lifted 1024x768 baked hillshade texture & fast Lambert shader (3x faster GPU shading!)
      const segX = mobilePerf ? 224 : 320;
      const segY = mobilePerf ? 168 : 240;
      const cols = segX + 1;
      const rows = segY + 1;
      const positions = new Float32Array(cols * rows * 3);
      const uvs = new Float32Array(cols * rows * 2);
      const indices: number[] = [];
      const inChinaGrid = new Uint8Array(cols * rows);

      for (let iy = 0; iy < rows; iy++) {
        const vNorm = iy / segY;
        const lat = meta.latMax - vNorm * (meta.latMax - meta.latMin);
        for (let ix = 0; ix < cols; ix++) {
          const uNorm = ix / segX;
          const lon = meta.lonMin + uNorm * (meta.lonMax - meta.lonMin);
          const idx = iy * cols + ix;
          const [mx, mz] = lonLatToMapXZ(lon, lat);
          const s = sampleRelief(lon, lat);
          const wy = elevToWorldY(s.elevM, s.inChina, s.inXJ);

          positions[idx * 3] = mx;
          positions[idx * 3 + 1] = wy;
          positions[idx * 3 + 2] = mz;
          uvs[idx * 2] = uNorm;
          uvs[idx * 2 + 1] = 1.0 - vNorm;
          inChinaGrid[idx] = s.inChina >= 0.25 ? 1 : 0;
        }
      }

      for (let iy = 0; iy < segY; iy++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iy * cols + ix;
          const b = a + 1;
          const c = (iy + 1) * cols + ix;
          const d = c + 1;
          if (inChinaGrid[a] || inChinaGrid[b] || inChinaGrid[c] || inChinaGrid[d]) {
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
      });
      disposables.push(reliefMat);
      mapGroup.add(new THREE.Mesh(reliefGeo, reliefMat));

      // 2. Batch ALL 34 Province Borders (incl. Taiwan, Hainan, South China Sea Islands) & 14 Xinjiang Prefectures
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

      for (const prov of atlas.provinces) {
        const isXJ = prov.isXinjiang;
        const target = isXJ ? xjBorderSegs : otherBorderSegs;
        for (const ring of prov.rings) {
          pushRingToSegments(ring, target, isXJ, isXJ ? 0.09 : 0.06);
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

      // 3. Refined Architectural 3D Micro-Beacons (Shared Geometries for minimal GPU memory & fast draw!)
      const litPillarMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.90 });
      const litTipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const plannedTipMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85 });
      const sharedPillarGeo = new THREE.CylinderGeometry(0.016, 0.032, 1.0, 8);
      const sharedTipGeo = new THREE.SphereGeometry(0.115, 10, 10);
      const sharedRingGeo = new THREE.RingGeometry(0.20, 0.27, 24);
      sharedRingGeo.rotateX(-Math.PI / 2);
      const sharedCoreRingGeo = new THREE.RingGeometry(0.07, 0.13, 18);
      sharedCoreRingGeo.rotateX(-Math.PI / 2);
      const sharedHitGeo = new THREE.CylinderGeometry(0.65, 0.65, 2.4, 8);
      const sharedPlannedDotGeo = new THREE.SphereGeometry(0.09, 8, 8);
      const sharedPlannedHitGeo = new THREE.CylinderGeometry(0.60, 0.60, 1.4, 6);
      const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
      disposables.push(
        litPillarMat,
        litTipMat,
        plannedTipMat,
        sharedPillarGeo,
        sharedTipGeo,
        sharedRingGeo,
        sharedCoreRingGeo,
        sharedHitGeo,
        sharedPlannedDotGeo,
        sharedPlannedHitGeo,
        sharedHitMat
      );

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
          pos: new THREE.Vector3(rx, baseY + pillarH + 0.08, rz),
        });
      }

      for (const pr of atlas.plannedResorts) {
        const [px, pz] = lonLatToMapXZ(pr.lon, pr.lat);
        const s = sampleRelief(pr.lon, pr.lat);
        const baseY = elevToWorldY(Math.max(s.elevM, pr.peakElev * 0.65), 1, 0) + 0.05;

        const dot = new THREE.Mesh(sharedPlannedDotGeo, plannedTipMat);
        dot.position.set(px, baseY + 0.12, pz);
        mapGroup.add(dot);

        const hitMesh = new THREE.Mesh(sharedPlannedHitGeo, sharedHitMat);
        hitMesh.position.set(px, baseY + 0.5, pz);
        mapGroup.add(hitMesh);
        beaconHitTargets.push({ mesh: hitMesh, id: pr.id, status: 'planned' });

        pinWorldAnchors.push({
          id: pr.id,
          shortName: pr.shortName,
          grade: pr.grade,
          peakElev: pr.peakElev,
          status: 'planned',
          pos: new THREE.Vector3(px, baseY + 0.16, pz),
        });
      }
    };

    buildRealSatelliteMap().catch((err) => console.error('Failed to build real China 3D DEM relief:', err));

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
      const cssRotated = document.documentElement.classList.contains('force-landscape');
      const ndc = cssRotated
        ? new THREE.Vector2(
            ((e.clientY - rect.top) / rect.height) * 2 - 1,
            ((e.clientX - rect.left) / rect.width) * 2 - 1
          )
        : new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(beaconHitTargets.map((t) => t.mesh), false);
      if (hits.length > 0) {
        const match = beaconHitTargets.find((t) => t.mesh === hits[0].object);
        if (match) {
          if (match.status === 'lit') {
            setSelectedPlanned(null);
            setSelectedLitId(match.id);
            const found = atlas.activeResorts.find((r) => r.id === match.id);
            if (found) flyToCoordinates(found.lon, found.lat, 18.5);
          } else {
            const pFound = atlas.plannedResorts.find((p) => p.id === match.id) ?? null;
            setSelectedPlanned(pFound);
            if (pFound) flyToCoordinates(pFound.lon, pFound.lat, 20.0);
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
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const clock = new THREE.Clock();
    const projTmp = new THREE.Vector3();
    let emitAcc = 0;
    let lastCamSig = '';
    let forcePinSync = true;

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

      renderer.render(scene, camera);

      emitAcc += dt;
      const pinInterval = mobilePerf ? 0.065 : 0.04;
      if (emitAcc >= pinInterval) {
        emitAcc = 0;
        const w = host.clientWidth;
        const h = host.clientHeight;
        const e = camera.matrixWorldInverse.elements;
        const camSig = `${w}x${h}|${e[0].toFixed(3)},${e[5].toFixed(3)},${e[10].toFixed(3)},${e[12].toFixed(2)},${e[13].toFixed(2)},${e[14].toFixed(2)}|${pinWorldAnchors.length}`;
        if (!forcePinSync && camSig === lastCamSig) {
          return;
        }
        forcePinSync = false;
        lastCamSig = camSig;
        const leftPad = w < 960 ? 220 : 305;
        const rightPad = w < 960 ? 248 : 345;
        const nextPins: ProjectedPin[] = pinWorldAnchors.map((a) => {
          projTmp.copy(a.pos).project(camera);
          const sx = (projTmp.x * 0.5 + 0.5) * w;
          const sy = (-projTmp.y * 0.5 + 0.5) * h;
          const vis =
            projTmp.z < 1 &&
            sx > leftPad &&
            sx < w - rightPad &&
            sy > (h < 500 ? 48 : 68) &&
            sy < h - 32;
          return {
            id: a.id,
            shortName: a.shortName,
            grade: a.grade,
            peakElev: a.peakElev,
            status: a.status,
            ax: sx,
            ay: sy,
            x: sx,
            y: sy - (a.status === 'lit' ? 22 : 14),
            visible: vis,
          };
        });
        // Multi-pass vertical & gentle horizontal repulsion so adjacent resorts fan out cleanly with architectural SVG leader lines!
        for (let pass = 0; pass < 4; pass++) {
          for (let i = 0; i < nextPins.length; i++) {
            if (!nextPins[i].visible) continue;
            for (let j = i + 1; j < nextPins.length; j++) {
              if (!nextPins[j].visible) continue;
              const dx = nextPins[j].x - nextPins[i].x;
              const dy = nextPins[j].y - nextPins[i].y;
              if (Math.abs(dx) < 92 && Math.abs(dy) < 25) {
                const pushY = (25 - Math.abs(dy)) * 0.56;
                const pushX = (92 - Math.abs(dx)) * 0.08;
                if (dy >= 0) {
                  nextPins[i].y -= pushY;
                  nextPins[j].y += pushY;
                } else {
                  nextPins[i].y += pushY;
                  nextPins[j].y -= pushY;
                }
                if (dx >= 0) {
                  nextPins[i].x -= pushX;
                  nextPins[j].x += pushX;
                } else {
                  nextPins[i].x += pushX;
                  nextPins[j].x -= pushX;
                }
              }
            }
          }
        }
        setPins(nextPins);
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
                r={isSelected ? 2.6 : isLit ? 2.0 : 1.4}
                fill={isSelected ? '#ffffff' : isLit ? '#f43f5e' : '#94a3b8'}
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
              style={{ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)` }}
              className={`absolute pointer-events-auto transition-all ${
                isSelected
                  ? 'z-30 scale-105'
                  : isLit
                  ? 'z-20 hover:scale-105'
                  : 'z-10 opacity-65 hover:opacity-95'
              }`}
            >
              <div
                style={{
                  backgroundColor: isSelected
                    ? 'rgba(255, 255, 255, 0.96)'
                    : isLit
                    ? 'rgba(9, 14, 24, 0.84)'
                    : 'rgba(9, 13, 22, 0.68)',
                }}
                className={`backdrop-blur-md px-2 py-[3px] text-[10px] font-semibold tracking-wider whitespace-nowrap flex items-center gap-1.5 shadow-md border ${
                  isSelected
                    ? 'text-[#0a0c10] border-white'
                    : isLit
                    ? 'text-white border-white/25 hover:border-[#f43f5e]'
                    : 'text-white/55 border-white/10'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isLit ? 'bg-[#f43f5e]' : 'bg-white/30'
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
        <div className={`game-surface border-l-[3px] border-l-[#e63b2e] ${compact ? 'px-2.5 py-1' : 'px-3.5 py-2'} flex items-center gap-3 pointer-events-auto shadow-xl shrink-0`}>
          <div>
            <div className={`${compact ? 'text-[11px] tracking-[0.08em]' : 'text-[14px] tracking-[0.16em]'} font-bold text-white uppercase leading-none flex items-center gap-1.5 whitespace-nowrap`}>
              <span>{compact ? 'OPENSKI · 3D 雪场' : 'OPENSKI · 开源 3D 实景滑雪版图'}</span>
              <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono tracking-widest">
                新疆全境点亮
              </span>
            </div>
            {!compact && (
              <div className="text-[10px] font-mono tracking-[0.15em] text-white/70 mt-1">
                REAL Z14 SATELLITE DEM · OPENSTREETMAP PISTES & LIFTS · LIVE OPEN-METEO TELEMETRY
              </div>
            )}
          </div>
        </div>

        {/* Center Region Camera Switcher */}
        <nav className="game-panel flex items-center pointer-events-auto overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'china', label: compact ? '全国' : '全国 3D 总览' },
              { id: 'xinjiang', label: compact ? '新疆(10)' : '新疆 · 已点亮 (10)' },
              { id: 'northeast', label: compact ? '东北' : '东北冰雪带 · 待点亮' },
              { id: 'chongli', label: compact ? '崇礼' : '崇礼冬奥带 · 待点亮' },
              { id: 'west', label: compact ? '西南' : '秦岭/西南 · 待点亮' },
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
                {tab.label}
                {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
              </button>
            );
          })}
        </nav>

        {/* Right Audio Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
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

      {/* Left Roster: All 10 Lit-Up Xinjiang Ski Resorts + National Progress */}
      <aside
        style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
        className={`fixed ${compact ? 'top-12 bottom-2.5 w-[212px]' : 'top-20 bottom-6 w-[308px]'} z-20 game-panel flex flex-col pointer-events-auto shadow-2xl`}
      >
        <div className="p-3 border-b border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.14em] text-white uppercase flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#e63b2e]" />
              新疆已点亮雪场 ({atlas.activeResorts.length})
            </span>
            <span className="text-[10px] font-mono text-white/55">
              全国规划 {atlas.activeResorts.length + atlas.plannedResorts.length} 座
            </span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索将军山 / 可可托海 / 吉克普林 / 赛里木湖..."
              className="w-full bg-white/[0.05] border border-white/12 pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:outline-none focus:border-white/35"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/8">
          {filteredLitResorts.map((r) => {
            const active = !selectedPlanned && selectedLitId === r.id;
            return (
              <div
                key={r.id}
                onClick={() => {
                  setSelectedPlanned(null);
                  setSelectedLitId(r.id);
                  flyToCoordinates(r.lon, r.lat, 18.5);
                }}
                className={`p-3 cursor-pointer transition-colors ${
                  active ? 'bg-white/[0.11] border-l-[3px] border-l-[#e63b2e]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono font-bold shrink-0">
                      {r.grade}
                    </span>
                    <span className="text-[12px] font-bold text-white truncate">{r.shortName}</span>
                  </div>
                  <span className="text-[10px] font-mono text-white/75 shrink-0">
                    {r.peakElevation}m · 落差{r.verticalDrop}m
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-white/55 font-mono">
                  <span className="truncate">{r.prefecture}</span>
                  <span className="shrink-0">
                    {r.totalTrails}道 / {r.totalLifts}索
                  </span>
                </div>
                {active && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAndEnterResort(r);
                    }}
                    className="mt-2 w-full game-cta py-1.5 text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5"
                  >
                    <span>进入 {r.shortName} 实景滑行</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {/* National Planned Section Preview */}
          <div className="px-3 py-2 bg-white/[0.02]">
            <div className="text-[9px] font-mono tracking-widest text-white/40 uppercase mb-1.5">
              全国后续点亮梯队 ({atlas.plannedResorts.length} 座规划中)
            </div>
            <div className="grid grid-cols-2 gap-1">
              {atlas.plannedResorts.map((pr) => {
                const isSel = selectedPlanned?.id === pr.id;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanned(pr);
                      flyToCoordinates(pr.lon, pr.lat, 20.0);
                    }}
                    className={`px-2 py-1 text-[10px] text-left truncate flex items-center gap-1 border transition ${
                      isSel
                        ? 'bg-white/15 text-white border-white/40'
                        : 'bg-white/[0.02] text-white/45 border-white/8 hover:text-white/75'
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5 shrink-0 opacity-60" />
                    <span className="truncate">{pr.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Selected Resort Real-Data Dossier Card */}
      <aside
        style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
        className={`fixed ${compact ? 'top-12 bottom-2.5 w-[236px] p-2.5 space-y-2 overflow-y-auto' : 'top-20 w-[348px] max-h-[calc(100dvh-100px)] overflow-y-auto p-4 space-y-3.5'} z-20 game-panel pointer-events-auto shadow-2xl`}
      >
        {selectedPlanned ? (
          <>
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-white/15 text-white/80 text-[9px] font-mono font-bold">
                    即将点亮 · {selectedPlanned.grade}
                  </span>
                  <span className="text-[10px] font-mono text-white/55">{selectedPlanned.region}</span>
                </div>
                <h2 className="text-base font-bold text-white mt-1.5">{selectedPlanned.name}</h2>
                <div className="text-[10px] font-mono text-white/55 mt-0.5">
                  {selectedPlanned.province} · {selectedPlanned.lat.toFixed(2)}°N, {selectedPlanned.lon.toFixed(2)}°E
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center bg-white/[0.04] p-2.5 border border-white/8">
              <div>
                <div className="text-[9px] font-mono text-white/50">最高海拔</div>
                <div className="text-sm font-mono font-bold text-white">{selectedPlanned.peakElev}M</div>
              </div>
              <div>
                <div className="text-[9px] font-mono text-white/50">最大垂直落差</div>
                <div className="text-sm font-mono font-bold text-white">{selectedPlanned.drop}M</div>
              </div>
            </div>

            <p className="text-[11px] text-white/70 leading-relaxed">{selectedPlanned.note}</p>

            <div className="bg-white/[0.04] border border-white/10 p-2.5 text-[10px] text-white/65 leading-relaxed">
              该雪场处于全国实景版图下一阶段高精度 DEM 与 OSM 雪道复刻队列。今晚已率先全量点亮
              <strong className="text-white"> 新疆维吾尔自治区 10 大代表滑雪场</strong>，点击左侧任意新疆雪场即可立刻进入滑行！
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedPlanned(null);
                flyToRegion('xinjiang');
              }}
              className="w-full game-btn py-2 text-[11px] font-bold tracking-wider"
            >
              返回已点亮新疆雪场
            </button>
          </>
        ) : selectedLit ? (
          <>
            <div className="border-b border-white/10 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 bg-[#e63b2e] text-white text-[10px] font-mono font-bold tracking-wider">
                  {selectedLit.grade} 实景已点亮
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
                <div className="text-[9px] text-white/45">巅峰海拔</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.peakElevation}m</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">垂直落差</div>
                <div className="text-[13px] font-bold text-[#e63b2e]">{selectedLit.verticalDrop}m</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">实测雪道</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.totalTrails}条</div>
              </div>
              <div>
                <div className="text-[9px] text-white/45">架空索道</div>
                <div className="text-[13px] font-bold text-white">{selectedLit.totalLifts}条</div>
              </div>
            </div>

            {/* Live Open-Meteo Temperature, Relative Humidity, Pressure & Snow Quality */}
            <div className="bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5 font-mono text-[10px]">
              <div className="flex items-center justify-between text-white/85">
                <span className="flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-[#e63b2e]" />
                  <strong>{curWx ? `${curWx.tempC}°C` : `${selectedLit.typicalTempC}°C`}</strong>
                  <span className="text-white/55">{curWx ? curWx.conditionLabel : '实况同步中'}</span>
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
                  {curWx ? `风 ${curWx.windKmh}km/h · 雪深 ${curWx.snowDepthCm}cm` : selectedLit.sunsetAzimuthNote}
                </span>
              </div>
              <div className="text-[10px] text-sky-200/90 pt-0.5">
                雪质特征：{curWx ? curWx.snowQualityLabel : selectedLit.snowQuality}
              </div>
            </div>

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
      </aside>

      {/* Standard Cartographic South China Sea Inset Map (南海诸岛标准附图 — clickable to inspect!) */}
      <button
        type="button"
        onClick={() => flyToCoordinates(115.2, 14.5, 42)}
        title="点击飞往台湾与南海诸岛海域"
        className={`fixed z-20 game-panel group overflow-hidden text-left transition hover:border-sky-300/50 ${
          compact ? 'bottom-2 right-[238px] w-[62px] h-[78px]' : 'bottom-14 right-[360px] w-[104px] h-[132px]'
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

      {/* Bottom Hint Strip (Desktop / Tablet only so compact phone landscape stays clean) */}
      {!compact && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 text-[10px] font-mono tracking-wider text-white/80 pointer-events-none flex items-center gap-3.5 whitespace-nowrap">
          <span>触控板双指滑动横移 · 双指捏合缩放</span>
          <span>左键拖拽旋转（Shift/右键横移）</span>
          <span>单击预览 · 双击空降雪场</span>
        </div>
      )}
    </div>
  );
};
