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
  JapanAtlasData,
  JapanRegionId,
  LiveWeatherInfo,
  ResortRegistryItem,
} from '../types';
import { BGM_TRACKS, type BgmTrackId } from '../engine/AlpineAudio';
import { contextFromRegistry, fetchResortLiveWeather } from '../engine/ResortLiveData';
import { OpenSkiMark } from './OpenSkiLogo';
import { isMobilePerformanceTier } from '../utils/deviceTier';
import type { JapanAtlasBundle, LoadingProgress } from '../utils/assetLoader';
import type { SiteTrafficStats } from '../utils/siteAnalytics';

interface Japan3DMapHubProps {
  atlas: JapanAtlasData;
  bundle: JapanAtlasBundle;
  initialResortId?: string;
  initialRegion?: JapanRegionId | null;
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

interface JapanRegionDef {
  id: JapanRegionId;
  name: string;
  shortName: string;
  subtitle: string;
  lon: number;
  lat: number;
  camDistY: number;
  camDistZ: number;
  flagshipId: string;
}

const JAPAN_REGIONS: JapanRegionDef[] = [
  {
    id: 'hokkaido',
    name: '北海道粉雪圣殿',
    shortName: '北海道',
    subtitle: '二世谷 · 留寿都 · 富良野 · 喜乐乐 · 星野',
    lon: 141.6,
    lat: 43.0,
    camDistY: 16.5,
    camDistZ: 13.5,
    flagshipId: 'jp_niseko',
  },
  {
    id: 'nagano',
    name: '长野 · 日本阿尔卑斯',
    shortName: '长野/白马',
    subtitle: '白马八方尾根 · 五龙47 · 志贺高原 · 野泽温泉',
    lon: 138.15,
    lat: 36.75,
    camDistY: 12.8,
    camDistZ: 10.6,
    flagshipId: 'jp_hakuba_happo',
  },
  {
    id: 'tohoku_niigata',
    name: '新潟 · 东北豪雪带',
    shortName: '新潟/东北',
    subtitle: '妙高赤仓 · 藏王树冰 · 安比高原',
    lon: 139.85,
    lat: 38.4,
    camDistY: 19.5,
    camDistZ: 16.0,
    flagshipId: 'jp_zao_onsen',
  },
];

interface ProjectedResortPin {
  id: string;
  shortName: string;
  peakElev: number;
  totalTrails: number;
  regionId: JapanRegionId;
  ax: number;
  ay: number;
  x: number;
  y: number;
  visible: boolean;
}

interface ProjectedRegionPin {
  id: JapanRegionId;
  name: string;
  count: number;
  maxDrop: number;
  x: number;
  y: number;
  visible: boolean;
}

const LON_CENTER = 138.2;
const LAT_CENTER = 38.6;
const LAT_SCALE = 4.2;

function lonLatToJapanXZ(lon: number, lat: number): [number, number] {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  return [(lon - LON_CENTER) * cosLat * 4.2, -(lat - LAT_CENTER) * LAT_SCALE];
}

function getJapanRegionId(r: ResortRegistryItem): JapanRegionId {
  if (r.mapRegion === 'hokkaido' || r.mapRegion === 'nagano' || r.mapRegion === 'tohoku_niigata') {
    return r.mapRegion;
  }
  if (r.province.includes('北海道')) return 'hokkaido';
  if (r.province.includes('长野')) return 'nagano';
  return 'tohoku_niigata';
}

export const Japan3DMapHub: React.FC<Japan3DMapHubProps> = ({
  atlas,
  bundle,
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

  const resorts = atlas.activeResorts;

  const regionStats = useMemo(() => {
    const map = new Map<JapanRegionId, { resorts: ResortRegistryItem[]; maxDrop: number }>();
    for (const reg of JAPAN_REGIONS) {
      const list = resorts.filter((r) => getJapanRegionId(r) === reg.id);
      const maxDrop = list.reduce((m, r) => Math.max(m, r.verticalDrop), 0);
      map.set(reg.id, { resorts: list, maxDrop });
    }
    return map;
  }, [resorts]);

  const [focusRegion, setFocusRegion] = useState<JapanRegionId | null>(initialRegion);
  const [selectedId, setSelectedId] = useState<string>(initialResortId ?? resorts[0]?.id ?? 'jp_niseko');
  const [searchQuery, setSearchQuery] = useState('');
  const [resortPins, setResortPins] = useState<ProjectedResortPin[]>([]);
  const [regionPins, setRegionPins] = useState<ProjectedRegionPin[]>([]);
  const [liveWxMap, setLiveWxMap] = useState<Record<string, LiveWeatherInfo>>({});
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => compact);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(true);

  const camGoalPosRef = useRef(new THREE.Vector3(-4, 52, 46));
  const camGoalLookRef = useRef(new THREE.Vector3(-4, 0, -2));
  const flyActiveRef = useRef(false);
  const focusRegionRef = useRef<JapanRegionId | null>(focusRegion);
  const selectedIdRef = useRef<string>(selectedId);
  const forcePinSyncRef = useRef<() => void>(() => {});
  const panels = useRef({ compact, leftCollapsed, rightCollapsed });
  const national = useRef(focusRegion === null);

  const selectedResort = useMemo(
    () => resorts.find((r) => r.id === selectedId) ?? resorts[0],
    [resorts, selectedId]
  );

  const activeRegionDef = useMemo(
    () => (focusRegion ? JAPAN_REGIONS.find((r) => r.id === focusRegion) ?? null : null),
    [focusRegion]
  );

  const currentRegionResorts = useMemo(() => {
    if (!focusRegion) return resorts;
    return regionStats.get(focusRegion)?.resorts ?? [];
  }, [focusRegion, resorts, regionStats]);

  const searchedResorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return currentRegionResorts;
    return resorts.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.shortName.toLowerCase().includes(q) ||
        r.en.toLowerCase().includes(q) ||
        r.province.includes(q) ||
        r.prefecture.toLowerCase().includes(q) ||
        r.mountainRange.toLowerCase().includes(q)
    );
  }, [resorts, currentRegionResorts, searchQuery]);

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
    selectedIdRef.current = selectedId;
    forcePinSyncRef.current();
  }, [selectedId]);

  useEffect(() => {
    if (rightCollapsed || !selectedResort || liveWxMap[selectedResort.id]) return;
    let cancelled = false;
    fetchResortLiveWeather(contextFromRegistry(selectedResort)).then((wx) => {
      if (cancelled) return;
      setLiveWxMap((prev) => ({ ...prev, [selectedResort.id]: wx }));
    });
    return () => {
      cancelled = true;
    };
  }, [rightCollapsed, selectedResort, liveWxMap]);

  function frameJapan() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const left = panels.current.compact ? 0 : 320;
    const distance = Math.max(70, Math.min(115, (86 * h) / Math.max(1, w - left)));
    const x = (-left * distance * Math.tan((21 * Math.PI) / 180)) / h;
    camGoalLookRef.current.set(x + 2.0, 0.4, -3.5);
    camGoalPosRef.current.set(x + 2.0, distance * 0.78, distance * 0.62 - 3.5);
  }

  const flyToCountryOverview = () => {
    national.current = true;
    setFocusRegion(null);
    setSearchQuery('');
    setRightCollapsed(true);
    setLeftCollapsed(compact);
    frameJapan();
    flyActiveRef.current = true;
  };

  const flyToRegion = (regionId: JapanRegionId) => {
    const def = JAPAN_REGIONS.find((r) => r.id === regionId);
    if (!def) return;
    national.current = false;
    setFocusRegion(regionId);
    setSearchQuery('');
    setRightCollapsed(true);
    setLeftCollapsed(compact);

    const regResorts = regionStats.get(regionId)?.resorts ?? [];
    if (regResorts.length > 0 && !regResorts.some((r) => r.id === selectedId)) {
      const flagship = regResorts.find((r) => r.id === def.flagshipId) ?? regResorts[0];
      setSelectedId(flagship.id);
    }

    const [rx, rz] = lonLatToJapanXZ(def.lon, def.lat);
    const shift = compact
      ? 0
      : ((320 * def.camDistY * Math.tan((21 * Math.PI) / 180)) / Math.max(1, window.innerHeight)) * 0.42;
    camGoalLookRef.current.set(rx - shift, 1.2, rz);
    camGoalPosRef.current.set(rx - shift + 1.0, def.camDistY, rz + def.camDistZ);
    flyActiveRef.current = true;
  };

  const selectAndFlyToResort = (r: ResortRegistryItem) => {
    const regId = getJapanRegionId(r);
    national.current = false;
    setFocusRegion(regId);
    setSelectedId(r.id);
    setRightCollapsed(false);
    if (panels.current.compact) setLeftCollapsed(true);
    const [tx, tz] = lonLatToJapanXZ(r.lon, r.lat);
    camGoalLookRef.current.set(tx, 1.5, tz);
    camGoalPosRef.current.set(tx + 1.4, 13.5, tz + 11.2);
    flyActiveRef.current = true;
  };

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
    scene.fog = new THREE.FogExp2(0x162944, 0.0022);

    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.5, 360);
    if (national.current) frameJapan();
    camera.position.copy(camGoalPosRef.current);

    const mobilePerf = isMobilePerformanceTier();
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.screenSpacePanning = false;
    controls.rotateSpeed = 0.48;
    controls.panSpeed = 0.65;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 8;
    controls.maxDistance = 135;
    controls.target.copy(camGoalLookRef.current);

    const stopAutoFly = () => {
      flyActiveRef.current = false;
    };
    renderer.domElement.addEventListener('pointerdown', stopAutoFly);
    renderer.domElement.addEventListener('wheel', stopAutoFly, { passive: true });

    const hemi = new THREE.HemisphereLight(0xf4f9ff, 0x3b587a, 1.38);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.85);
    dirLight.position.set(-28, 56, 30);
    scene.add(dirLight);
    const eastFillLight = new THREE.DirectionalLight(0xbce0ff, 0.85);
    eastFillLight.position.set(42, 36, -18);
    scene.add(eastFillLight);

    const oceanGeo = new THREE.PlaneGeometry(220, 220);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshBasicMaterial({ color: 0x163252 });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -0.08, 0);
    scene.add(oceanMesh);

    const grid = new THREE.GridHelper(200, 50, 0x2c527a, 0x1e3c5e);
    grid.position.set(0, -0.05, 0);
    scene.add(grid);

    const disposables: { dispose: () => void }[] = [oceanGeo, oceanMat];
    const mapGroup = new THREE.Group();
    scene.add(mapGroup);

    const beaconHitTargets: { mesh: THREE.Object3D; resort: ResortRegistryItem }[] = [];
    const pulseRings: THREE.Mesh[] = [];
    const resortWorldAnchors: { resort: ResortRegistryItem; regionId: JapanRegionId; pos: THREE.Vector3 }[] = [];
    const regionWorldAnchors: { def: JapanRegionDef; count: number; maxDrop: number; pos: THREE.Vector3 }[] = [];

    let cancelled = false;

    const buildJapanMap = async () => {
      const meta = bundle.reliefMeta;
      const demW = meta.runtimeWidth ?? meta.width;
      const demH = meta.runtimeHeight ?? meta.height;
      const u16 = new Uint16Array(bundle.demBuf);

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = demW;
      maskCanvas.height = demH;
      const maskCtx = maskCanvas.getContext('2d')!;
      maskCtx.drawImage(bundle.mask2kImg, 0, 0, demW, demH);
      const maskRgba = maskCtx.getImageData(0, 0, demW, demH).data;

      const albedoTex = new THREE.Texture(bundle.albedoImg);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      albedoTex.needsUpdate = true;
      disposables.push(albedoTex);

      const mask2kTex = new THREE.Texture(bundle.mask2kImg);
      mask2kTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      mask2kTex.needsUpdate = true;
      disposables.push(mask2kTex);

      const sampleRelief = (lon: number, lat: number): { elevM: number; inJapan: number } => {
        const u = THREE.MathUtils.clamp(((lon - meta.lonMin) / (meta.lonMax - meta.lonMin)) * (demW - 1), 0, demW - 1.001);
        const v = THREE.MathUtils.clamp(((meta.latMax - lat) / (meta.latMax - meta.latMin)) * (demH - 1), 0, demH - 1.001);
        const ix = Math.floor(u);
        const iy = Math.floor(v);
        const fx = u - ix;
        const fy = v - iy;
        const row0 = iy * demW;
        const row1 = (iy + 1) * demW;
        const hU16 =
          u16[row0 + ix] * (1 - fx) * (1 - fy) +
          u16[row0 + ix + 1] * fx * (1 - fy) +
          u16[row1 + ix] * (1 - fx) * fy +
          u16[row1 + ix + 1] * fx * fy;
        const elevM = (hU16 / 65535.0) * meta.maxElev;
        const mIdx = (Math.round(v) * demW + Math.round(u)) * 4;
        return { elevM, inJapan: maskRgba[mIdx] / 255 };
      };

      const elevToWorldY = (elevM: number): number => {
        const norm = Math.pow(THREE.MathUtils.clamp(elevM / 3400, 0, 1.2), 0.78);
        return 0.68 + norm * 3.85;
      };

      const segX = mobilePerf ? 288 : 384;
      const segY = mobilePerf ? 252 : 336;
      const cols = segX + 1;
      const rows = segY + 1;
      const positions = new Float32Array(cols * rows * 3);
      const uvs = new Float32Array(cols * rows * 2);
      const indices: number[] = [];
      const nearGrid = new Uint8Array(cols * rows);

      for (let iy = 0; iy < rows; iy++) {
        const vNorm = iy / segY;
        const lat = meta.latMax - vNorm * (meta.latMax - meta.latMin);
        for (let ix = 0; ix < cols; ix++) {
          const uNorm = ix / segX;
          const lon = meta.lonMin + uNorm * (meta.lonMax - meta.lonMin);
          const idx = iy * cols + ix;
          const [mx, mz] = lonLatToJapanXZ(lon, lat);
          const s = sampleRelief(lon, lat);
          positions[idx * 3] = mx;
          positions[idx * 3 + 1] = elevToWorldY(s.elevM);
          positions[idx * 3 + 2] = mz;
          uvs[idx * 2] = uNorm;
          uvs[idx * 2 + 1] = 1.0 - vNorm;
          nearGrid[idx] = s.inJapan >= 0.04 ? 1 : 0;
        }
      }

      const dilated = new Uint8Array(cols * rows);
      for (let iy = 0; iy < rows; iy++) {
        for (let ix = 0; ix < cols; ix++) {
          let hit = 0;
          for (let dy = -2; dy <= 2 && !hit; dy++) {
            const ny = iy + dy;
            if (ny < 0 || ny >= rows) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = ix + dx;
              if (nx < 0 || nx >= cols) continue;
              if (nearGrid[ny * cols + nx]) {
                hit = 1;
                break;
              }
            }
          }
          dilated[iy * cols + ix] = hit;
        }
      }

      for (let iy = 0; iy < segY; iy++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iy * cols + ix;
          const b = a + 1;
          const c = (iy + 1) * cols + ix;
          const d = c + 1;
          if (dilated[a] || dilated[b] || dilated[c] || dilated[d]) {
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
        emissiveIntensity: 0.28,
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

      // Architectural coastal pedestal skirt
      const segs = bundle.outerBorderData.segments;
      const skirtPos = new Float32Array(segs.length * 6 * 3);
      const skirtCol = new Float32Array(segs.length * 6 * 3);
      const topC = new THREE.Color(0x7aa8d4);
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
      const coastVerts: number[] = [];
      for (let i = 0; i < segs.length; i++) {
        const [lo0, la0, lo1, la1] = segs[i];
        const [x0, z0] = lonLatToJapanXZ(lo0, la0);
        const [x1, z1] = lonLatToJapanXZ(lo1, la1);
        const y0 = elevToWorldY(sampleRelief(lo0, la0).elevM);
        const y1 = elevToWorldY(sampleRelief(lo1, la1).elevM);
        pushVert(x0, y0, z0, topC);
        pushVert(x0, yBot, z0, botC);
        pushVert(x1, y0, z1, topC);
        pushVert(x1, y0, z1, topC);
        pushVert(x0, yBot, z0, botC);
        pushVert(x1, yBot, z1, botC);
        coastVerts.push(x0, y0 + 0.06, z0, x1, y1 + 0.06, z1);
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

      const coastGeo = new THREE.BufferGeometry();
      coastGeo.setAttribute('position', new THREE.Float32BufferAttribute(coastVerts, 3));
      const coastMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.82 });
      disposables.push(coastGeo, coastMat);
      mapGroup.add(new THREE.LineSegments(coastGeo, coastMat));

      // Real Natural Earth 10m Japanese 47 Prefecture borders (都道府県) draped cleanly over the 3D terrain!
      const prefSegs = bundle.outerBorderData.prefSegments ?? [];
      if (prefSegs.length > 0) {
        const prefVerts: number[] = [];
        for (let i = 0; i < prefSegs.length; i++) {
          const [lo0, la0, lo1, la1] = prefSegs[i];
          const [x0, z0] = lonLatToJapanXZ(lo0, la0);
          const [x1, z1] = lonLatToJapanXZ(lo1, la1);
          const y0 = elevToWorldY(sampleRelief(lo0, la0).elevM) + 0.05;
          const y1 = elevToWorldY(sampleRelief(lo1, la1).elevM) + 0.05;
          prefVerts.push(x0, y0, z0, x1, y1, z1);
        }
        const prefGeo = new THREE.BufferGeometry();
        prefGeo.setAttribute('position', new THREE.Float32BufferAttribute(prefVerts, 3));
        const prefMat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.42 });
        disposables.push(prefGeo, prefMat);
        mapGroup.add(new THREE.LineSegments(prefGeo, prefMat));
      }

      // 3D Beacons for Japan's 12 curated flagship resorts
      const litPillarMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.94 });
      const litTipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const sharedPillarGeo = new THREE.CylinderGeometry(0.022, 0.044, 1.0, 8);
      const sharedTipGeo = new THREE.SphereGeometry(0.145, 10, 10);
      const sharedRingGeo = new THREE.RingGeometry(0.24, 0.34, 24);
      sharedRingGeo.rotateX(-Math.PI / 2);
      const sharedHitGeo = new THREE.CylinderGeometry(0.85, 0.85, 2.8, 8);
      const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
      disposables.push(litPillarMat, litTipMat, sharedPillarGeo, sharedTipGeo, sharedRingGeo, sharedHitGeo, sharedHitMat);

      for (const r of resorts) {
        const [rx, rz] = lonLatToJapanXZ(r.lon, r.lat);
        const s = sampleRelief(r.lon, r.lat);
        const baseY = elevToWorldY(Math.max(s.elevM, r.baseElevation)) + 0.06;
        const pillarH = 1.05 + THREE.MathUtils.clamp((r.peakElevation - 700) / 1600, 0, 1) * 1.1;

        const pillar = new THREE.Mesh(sharedPillarGeo, litPillarMat);
        pillar.scale.set(1, pillarH, 1);
        pillar.position.set(rx, baseY + pillarH * 0.5, rz);
        mapGroup.add(pillar);

        const tip = new THREE.Mesh(sharedTipGeo, litTipMat);
        tip.position.set(rx, baseY + pillarH, rz);
        mapGroup.add(tip);

        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        disposables.push(ringMat);
        const ring = new THREE.Mesh(sharedRingGeo, ringMat);
        ring.position.set(rx, baseY + 0.04, rz);
        mapGroup.add(ring);
        pulseRings.push(ring);

        const hitMesh = new THREE.Mesh(sharedHitGeo, sharedHitMat);
        hitMesh.position.set(rx, baseY + pillarH * 0.5, rz);
        mapGroup.add(hitMesh);
        beaconHitTargets.push({ mesh: hitMesh, resort: r });

        resortWorldAnchors.push({
          resort: r,
          regionId: getJapanRegionId(r),
          pos: new THREE.Vector3(rx, baseY + pillarH + 0.1, rz),
        });
      }

      for (const reg of JAPAN_REGIONS) {
        const st = regionStats.get(reg.id);
        if (!st || st.resorts.length === 0) continue;
        const [rx, rz] = lonLatToJapanXZ(reg.lon, reg.lat);
        const s = sampleRelief(reg.lon, reg.lat);
        regionWorldAnchors.push({
          def: reg,
          count: st.resorts.length,
          maxDrop: st.maxDrop,
          pos: new THREE.Vector3(rx, elevToWorldY(s.elevM) + 2.3, rz),
        });
      }

      renderer.render(scene, camera);
      onProgressRef.current?.({
        percent: 100,
        stage: '日本 3D 实景雪域版图就绪',
        detail: `已加载 ${resorts.length} 座日本知名大雪场`,
      });
      requestAnimationFrame(() => {
        if (!cancelled) onReadyRef.current?.();
      });
      forcePinSyncRef.current();
    };

    buildJapanMap().catch((err) => {
      console.error('Failed to build Japan 3D relief map:', err);
      if (!cancelled) onReadyRef.current?.();
    });

    const raycaster = new THREE.Raycaster();
    const downPt = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => downPt.set(e.clientX, e.clientY);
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
        if (match) selectAndFlyToResort(match.resort);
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
    let lastSig = '';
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
      }
      controls.update();

      pulseRings.forEach((ring, idx) => {
        const phase = (elapsed * 1.2 + idx * 0.25) % 1;
        const s = 0.85 + phase * 1.45;
        ring.scale.set(s, s, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.72;
      });

      renderer.render(scene, camera);

      emitAcc += dt;
      if (emitAcc >= 0.05) {
        emitAcc = 0;
        const w = host.clientWidth;
        const h = host.clientHeight;
        const e = camera.matrixWorldInverse.elements;
        const curReg = focusRegionRef.current;
        const selId = selectedIdRef.current;
        const sig = `${w}x${h}|${curReg ?? 'country'}|${selId}|${e[0].toFixed(3)},${e[5].toFixed(3)},${e[12].toFixed(2)},${e[14].toFixed(2)}|${resortWorldAnchors.length}`;
        if (!forcePinSync && sig === lastSig) return;
        forcePinSync = false;
        lastSig = sig;

        const { compact: isCmp, leftCollapsed: lc, rightCollapsed: rc } = panels.current;
        const leftPad = isCmp ? (lc ? 44 : 254) : 332;
        const rightPad = rc ? 44 : isCmp ? 276 : 372;
        const topPad = isCmp ? 64 : 96;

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
              count: ra.count,
              maxDrop: ra.maxDrop,
              x: sx,
              y: sy,
              visible: true,
            });
          }
          for (let pass = 0; pass < 6; pass++) {
            for (let i = 0; i < nextRegPins.length; i++) {
              for (let j = i + 1; j < nextRegPins.length; j++) {
                const dx = nextRegPins[j].x - nextRegPins[i].x;
                const dy = nextRegPins[j].y - nextRegPins[i].y;
                if (Math.abs(dx) < 142 && Math.abs(dy) < 46) {
                  const pushY = (46 - Math.abs(dy)) * 0.54;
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

        setRegionPins([]);
        const nextResortPins: ProjectedResortPin[] = [];
        for (const a of resortWorldAnchors) {
          if (a.regionId !== curReg && a.resort.id !== selId) continue;
          projTmp.copy(a.pos).project(camera);
          if (projTmp.z >= 1) continue;
          const sx = Math.round((projTmp.x * 0.5 + 0.5) * w);
          const sy = Math.round((-projTmp.y * 0.5 + 0.5) * h);
          if (sx < leftPad || sx > w - rightPad || sy < topPad || sy > h - 42) continue;
          nextResortPins.push({
            id: a.resort.id,
            shortName: a.resort.shortName,
            peakElev: a.resort.peakElevation,
            totalTrails: a.resort.totalTrails,
            regionId: a.regionId,
            ax: sx,
            ay: sy,
            x: sx,
            y: sy - 24,
            visible: true,
          });
        }
        nextResortPins.sort((a, b) => a.id.localeCompare(b.id));
        const boxW = isCmp ? 108 : 132;
        const boxH = isCmp ? 26 : 30;
        for (let pass = 0; pass < 10; pass++) {
          for (let i = 0; i < nextResortPins.length; i++) {
            for (let j = i + 1; j < nextResortPins.length; j++) {
              const dx = nextResortPins[j].x - nextResortPins[i].x;
              const dy = nextResortPins[j].y - nextResortPins[i].y;
              if (Math.abs(dx) < boxW && Math.abs(dy) < boxH) {
                const pushY = (boxH - Math.abs(dy)) * 0.54;
                const pushX = (boxW - Math.abs(dx)) * 0.14;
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
      renderer.domElement.removeEventListener('wheel', stopAutoFly);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [bundle, resorts, regionStats]);

  const curBgm = BGM_TRACKS.find((t) => t.id === bgmTrackId) ?? BGM_TRACKS[0];
  const curWx = selectedResort ? liveWxMap[selectedResort.id] : undefined;
  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#162944] select-none">
      <div ref={hostRef} className="absolute inset-0" />

      {/* Level 1: Projected 3D Region Cluster Cards */}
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

      {/* Level 2 & 3: Leader Lines & Projected Curated Japan Resort Pins */}
      {focusRegion !== null && (
        <>
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            {resortPins.map((p) => {
              const isSelected = !rightCollapsed && selectedId === p.id;
              const midY = p.ay + (p.y - p.ay) * 0.55;
              return (
                <g key={`line_${p.id}`}>
                  <polyline
                    points={`${p.ax.toFixed(1)},${p.ay.toFixed(1)} ${p.ax.toFixed(1)},${midY.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`}
                    fill="none"
                    stroke={isSelected ? 'rgba(255, 255, 255, 0.95)' : 'rgba(244, 63, 94, 0.68)'}
                    strokeWidth={isSelected ? 1.4 : 0.95}
                  />
                  <circle cx={p.ax} cy={p.ay} r={isSelected ? 3.0 : 2.2} fill={isSelected ? '#ffffff' : '#f43f5e'} />
                </g>
              );
            })}
          </svg>
          <div className="absolute inset-0 pointer-events-none z-10">
            {resortPins.map((p) => {
              const isSelected = !rightCollapsed && selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const r = resorts.find((it) => it.id === p.id);
                    if (r) selectAndFlyToResort(r);
                  }}
                  onDoubleClick={() => {
                    const r = resorts.find((it) => it.id === p.id);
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

      {/* Top Breadcrumb Header */}
      <header
        style={{
          left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px',
          right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px',
        }}
        className={`fixed ${compact ? 'top-2 gap-1.5' : 'top-4 gap-2'} z-30 flex items-center justify-between pointer-events-none`}
      >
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
            <span className={`${compact ? 'text-[10.5px]' : 'text-[13px]'} font-bold tracking-[0.14em] text-white uppercase whitespace-nowrap`}>
              OPEN<span className="text-[#e63b2e]">SKI</span>
            </span>
          </button>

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
              className={`transition-colors ${focusRegion === null ? 'text-white font-bold' : 'text-white/75 hover:text-white'}`}
            >
              日本{!compact && ` (${resorts.length}座名场)`}
            </button>
            {activeRegionDef && (
              <>
                <ChevronRight className="w-3 h-3 text-white/35 shrink-0" />
                <button
                  type="button"
                  onClick={() => flyToRegion(activeRegionDef.id)}
                  className={`transition-colors ${rightCollapsed ? 'text-white font-bold' : 'text-white/75 hover:text-white'}`}
                >
                  {compact ? activeRegionDef.shortName : activeRegionDef.name}
                </button>
              </>
            )}
            {!rightCollapsed && selectedResort && (
              <>
                <ChevronRight className="w-3 h-3 text-white/35 shrink-0" />
                <span className="text-[#ff8a80] font-bold">{selectedResort.shortName}</span>
              </>
            )}
          </nav>
        </div>

        {!compact && focusRegion !== null && (
          <div className="hidden xl:flex game-panel items-center pointer-events-auto overflow-hidden">
            {JAPAN_REGIONS.map((reg, idx) => {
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

        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          {trafficStats && (
            <div className={`game-panel ${compact ? 'px-2 py-1.5 text-[9.5px]' : 'px-2.5 py-2 text-[10.5px]'} flex items-center gap-1.5 font-mono text-white/80 whitespace-nowrap`}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span>{compact ? `${trafficStats.pv.toLocaleString()}次` : `${trafficStats.pv.toLocaleString()} 人次`}</span>
            </div>
          )}
          {!compact && (
            <button
              type="button"
              onClick={onCycleBgm}
              className="game-panel px-2.5 py-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-white/85 hover:text-white transition-colors"
            >
              <Music className="w-3.5 h-3.5" />
              <span>{curBgm.label}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            className={`game-panel ${compact ? 'p-1.5' : 'p-2'} text-white/75 hover:text-white transition-colors`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-white/40" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Left Directory Panel */}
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
          <span>{activeRegionDef ? `${activeRegionDef.shortName} · ${currentRegionResorts.length} 座` : `日本三大雪域 · ${resorts.length} 座`}</span>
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
                  <span>返回日本三大雪域</span>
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
                  ? `搜索日本雪场 (${searchedResorts.length})`
                  : activeRegionDef
                  ? `${activeRegionDef.name} (${currentRegionResorts.length}座)`
                  : `日本三大雪域 · 请选地区`}
              </span>
              {!compact && !isSearching && !activeRegionDef && (
                <span className="text-[9.5px] font-mono text-white/55">JAPOW {resorts.length} 座</span>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜日本雪场 (二世谷·白马·藏王·富良野)..."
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

          <div className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/8">
            {focusRegion === null && !isSearching ? (
              <div className="p-2.5 space-y-2">
                {JAPAN_REGIONS.map((reg) => {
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
                        <span className="text-[12.5px] font-bold text-white flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#f43f5e]" />
                          <span>{reg.name}</span>
                        </span>
                        <span className="px-1.5 py-0.5 bg-[#e63b2e]/90 text-white text-[9.5px] font-mono font-bold shrink-0">
                          {count} 座名场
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
                  全量采用真实 AWS Terrarium 卫星高程、OpenStreetMap 实测雪道/索道及 56km 外景群山（含羊蹄山与日本北阿尔卑斯）。
                </div>
              </div>
            ) : (
              searchedResorts.map((r) => {
                const active = !rightCollapsed && selectedId === r.id;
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
                      <span className="shrink-0 whitespace-nowrap">
                        {r.totalTrails} 道 · {r.totalLifts} 索道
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

      {/* Right Selected Resort Dossier Card */}
      {!rightCollapsed && selectedResort && (
        <aside
          style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
          className={`fixed ${
            compact
              ? 'top-12 bottom-3 w-[262px] flex flex-col overflow-hidden'
              : 'top-20 w-[348px] max-h-[calc(100dvh-110px)] overflow-y-auto touch-scroll-y p-4 space-y-3.5'
          } z-20 game-panel pointer-events-auto shadow-2xl`}
        >
          {compact ? (
            <>
              <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono font-bold shrink-0">
                    {selectedResort.grade}
                  </span>
                  <h2 className="text-[13px] font-bold text-white truncate">{selectedResort.shortName}</h2>
                </div>
                <button type="button" onClick={() => setRightCollapsed(true)} className="p-1 text-white/60 hover:text-white shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto touch-scroll-y px-3 py-2 space-y-2">
                <div className="grid grid-cols-4 gap-1 text-center bg-white/[0.04] py-1.5 px-1 border border-white/10 font-mono whitespace-nowrap">
                  <div><div className="text-[8.5px] text-white/45">海拔</div><div className="text-[11px] font-bold text-white">{selectedResort.peakElevation}m</div></div>
                  <div><div className="text-[8.5px] text-white/45">落差</div><div className="text-[11px] font-bold text-[#e63b2e]">{selectedResort.verticalDrop}m</div></div>
                  <div><div className="text-[8.5px] text-white/45">雪道</div><div className="text-[11px] font-bold text-white">{selectedResort.totalTrails}条</div></div>
                  <div><div className="text-[8.5px] text-white/45">索道</div><div className="text-[11px] font-bold text-white">{selectedResort.totalLifts}条</div></div>
                </div>
                <p className="text-[10.5px] text-white/75 leading-snug line-clamp-3">{selectedResort.tagline}</p>
              </div>
              <div className="p-2 border-t border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectAndEnterResort(selectedResort)}
                  className="w-full min-h-[36px] game-cta py-2 text-[11.5px] font-bold tracking-wider flex items-center justify-center gap-1.5"
                >
                  <span>进入 {selectedResort.shortName} 滑行</span>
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
                    {selectedResort.grade}
                  </span>
                  <span className="text-[10px] font-mono text-white/60 flex items-center gap-1">
                    <Compass className="w-3 h-3" />
                    {selectedResort.lat.toFixed(2)}°N · {selectedResort.lon.toFixed(2)}°E
                  </span>
                </div>
                <h2 className="text-[16px] font-bold text-white mt-2 leading-snug">{selectedResort.name}</h2>
                <div className="text-[11px] text-white/60 mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#e63b2e]" />
                  <span>
                    {selectedResort.prefecture} · {selectedResort.mountainRange}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center bg-white/[0.04] p-2.5 border border-white/10 font-mono">
                <div><div className="text-[9px] text-white/45">起点最高</div><div className="text-[13px] font-bold text-white">{selectedResort.peakElevation}m</div></div>
                <div><div className="text-[9px] text-white/45">垂直落差</div><div className="text-[13px] font-bold text-[#e63b2e]">{selectedResort.verticalDrop}m</div></div>
                <div><div className="text-[9px] text-white/45">已建雪道</div><div className="text-[13px] font-bold text-white">{selectedResort.totalTrails}条</div></div>
                <div><div className="text-[9px] text-white/45">索道设施</div><div className="text-[13px] font-bold text-white">{selectedResort.totalLifts}条</div></div>
              </div>

              <div className="bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5 font-mono text-[10px]">
                <div className="flex items-center justify-between text-white/85">
                  <span className="flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-[#e63b2e]" />
                    <strong>{curWx ? `${curWx.tempC}°C` : `${selectedResort.typicalTempC}°C`}</strong>
                    <span className="text-white/55">{curWx && curWx.source === 'open-meteo' ? curWx.conditionLabel : '近三冬均值'}</span>
                  </span>
                  <span className="flex items-center gap-1 text-white/75">
                    <Droplets className="w-3 h-3 text-sky-300" />
                    湿度 {curWx ? `${curWx.humidityPct}%` : `${selectedResort.typicalHumidityPct}%`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-white/65 border-t border-white/8 pt-1.5">
                  <span className="flex items-center gap-1">
                    <Mountain className="w-3 h-3 text-white/50" />
                    {curWx ? `${curWx.pressureHpa} hPa` : `基底 ${selectedResort.baseElevation}m`}
                  </span>
                  <span className="flex items-center gap-1">
                    <Wind className="w-3 h-3 text-white/50" />
                    {curWx ? `风 ${curWx.windKmh}km/h · 雪深 ${curWx.snowDepthCm}cm` : selectedResort.sunsetAzimuthNote}
                  </span>
                </div>
                <div className="text-[10px] text-sky-200/90 pt-0.5">
                  雪质特征：{selectedResort.snowQuality}
                </div>
              </div>

              {selectedResort.litBy && (
                <a
                  href={`https://github.com/${selectedResort.litBy.github}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#e63b2e]/12 border border-[#e63b2e]/40 hover:bg-[#e63b2e]/22 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 flex items-center justify-center bg-[#e63b2e] text-white text-[10px] font-bold shrink-0">★</span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[9px] font-mono tracking-[0.14em] text-white/55 uppercase">首亮贡献者 · FIRST LIGHTER</div>
                      <div className="text-[11.5px] font-mono font-bold text-white truncate">@{selectedResort.litBy.name || selectedResort.litBy.github}</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-mono text-white/75 shrink-0">GitHub ↗</span>
                </a>
              )}

              <p className="text-[11px] text-white/75 leading-relaxed">{selectedResort.tagline}</p>

              <div className="flex flex-wrap gap-1.5">
                {selectedResort.highlights.map((h) => (
                  <span key={h} className="px-2 py-0.5 bg-white/[0.06] border border-white/12 text-[10px] text-white/85">
                    {h}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onSelectAndEnterResort(selectedResort)}
                className="w-full game-cta py-2.5 text-[12px] font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 shadow-lg"
              >
                <span>进入 {selectedResort.shortName} 3D 实景滑雪场</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
        </aside>
      )}

      {!compact && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 text-[10px] font-mono tracking-wider text-white/80 pointer-events-none flex items-center gap-3 whitespace-nowrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#f43f5e]" />
            <span>
              {activeRegionDef
                ? `${activeRegionDef.name} · ${currentRegionResorts.length} 座实景名场`
                : `日本精选 JAPOW 知名大雪场 (${resorts.length} 座 · 3 大雪域)`}
            </span>
          </span>
          <span className="text-white/30">|</span>
          <span>AWS Terrarium DEM · OpenStreetMap 实测雪道与索道</span>
        </div>
      )}
    </div>
  );
};
