import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Globe,
  Lock,
  Mountain,
  Music,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { WorldCountryEntry } from '../types';
import type { WorldEarthBundle } from '../utils/assetLoader';
import { BGM_TRACKS, type BgmTrackId } from '../engine/AlpineAudio';
import { OpenSkiMark } from './OpenSkiLogo';
import type { SiteTrafficStats } from '../utils/siteAnalytics';

interface GlobalEarthHubProps {
  bundle: WorldEarthBundle;
  compact?: boolean;
  bgmTrackId: BgmTrackId;
  muted: boolean;
  trafficStats?: SiteTrafficStats | null;
  onEnterCountry: (countryId: string) => void;
  onCycleBgm: () => void;
  onToggleMute: () => void;
  onReady?: () => void;
}

interface ProjectedCountryPin {
  id: string;
  name: string;
  en: string;
  status: 'lit' | 'planned';
  activeResortCount: number;
  x: number;
  y: number;
  visible: boolean;
  depthDot: number;
}

const EARTH_RADIUS = 10.0;

/** Convert geographic (lon, lat) in degrees to 3D point on Three.js SphereGeometry(radius). */
function lonLatToSphere(lon: number, lat: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = ((lon + 180) / 360) * Math.PI * 2;
  const theta = ((90 - lat) / 180) * Math.PI;
  const sinT = Math.sin(theta);
  out.set(
    -radius * Math.cos(phi) * sinT,
    radius * Math.cos(theta),
    radius * Math.sin(phi) * sinT
  );
  return out;
}

/** Official 10-Dash Maritime Boundary Line of China (南海十段线) on the 3D globe */
const CHINA_TEN_DASH_GLOBE: [[number, number], [number, number]][] = [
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

/** Approximate anchors for lit countries' ski regions visible as pulsing beacons on the Earth globe */
const LIT_REGION_BEACONS: { countryId: string; id: string; lon: number; lat: number }[] = [
  // China (5 regions)
  { countryId: 'china', id: 'xinjiang', lon: 88.2, lat: 47.4 },
  { countryId: 'china', id: 'chongli', lon: 115.4, lat: 40.9 },
  { countryId: 'china', id: 'northeast', lon: 126.8, lat: 43.4 },
  { countryId: 'china', id: 'west', lon: 105.6, lat: 32.5 },
  { countryId: 'china', id: 'central', lon: 111.5, lat: 33.0 },
  // Japan (3 regions)
  { countryId: 'japan', id: 'hokkaido', lon: 141.3, lat: 43.0 },
  { countryId: 'japan', id: 'nagano', lon: 138.1, lat: 36.8 },
  { countryId: 'japan', id: 'tohoku_niigata', lon: 140.4, lat: 38.5 },
];

function buildPolylinesGeometry(polylines: [number, number][][], radius: number): THREE.BufferGeometry {
  let segCount = 0;
  for (const ring of polylines) {
    if (ring.length >= 2) segCount += ring.length - 1;
  }
  const positions = new Float32Array(segCount * 6);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let ptr = 0;
  for (const ring of polylines) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [lon1, lat1] = ring[i];
      const [lon2, lat2] = ring[i + 1];
      // Skip anti-meridian wrap artifacts
      if (Math.abs(lon2 - lon1) > 170) continue;
      lonLatToSphere(lon1, lat1, radius, a);
      lonLatToSphere(lon2, lat2, radius, b);
      positions[ptr++] = a.x;
      positions[ptr++] = a.y;
      positions[ptr++] = a.z;
      positions[ptr++] = b.x;
      positions[ptr++] = b.y;
      positions[ptr++] = b.z;
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, ptr), 3));
  return geom;
}

const EARTH_VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uReliefMap;
  uniform float uDispScale;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    float elev = texture2D(uReliefMap, uv).r;
    // Physical continental & alpine mountain chain relief displacement
    vec3 displaced = position + normal * (elev * uDispScale);
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vLocalPos = position;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const EARTH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAlbedoMap;
  uniform sampler2D uReliefMap;
  uniform vec3 uSunDir;
  uniform vec2 uTexelSize;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 albedo = texture2D(uAlbedoMap, vUv).rgb;
    vec3 relief = texture2D(uReliefMap, vUv).rgb;
    float elev = relief.r;
    float water = relief.g;
    float snow = relief.b;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Compute real topographic normal perturbation from global elevation DEM derivatives
    float eL = texture2D(uReliefMap, vUv - vec2(uTexelSize.x, 0.0)).r;
    float eR = texture2D(uReliefMap, vUv + vec2(uTexelSize.x, 0.0)).r;
    float eD = texture2D(uReliefMap, vUv - vec2(0.0, uTexelSize.y)).r;
    float eU = texture2D(uReliefMap, vUv + vec2(0.0, uTexelSize.y)).r;

    // Construct tangent basis on the sphere
    vec3 upAxis = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upAxis, N));
    vec3 B = normalize(cross(N, T));
    float landMask = 1.0 - smoothstep(0.35, 0.65, water);
    float bumpStrength = 2.6 * landMask;
    vec3 topoN = normalize(N + T * ((eL - eR) * bumpStrength) + B * ((eD - eU) * bumpStrength));

    // Bright, crisp daytime alpine orbital illumination (never dark or muddy!)
    float ndlRaw = dot(topoN, L);
    float diffuse = smoothstep(-0.38, 0.86, ndlRaw);
    float ambient = 0.60;
    float fillLight = max(dot(topoN, normalize(vec3(-L.x, 0.42, -L.z))), 0.0) * 0.16;

    // Ocean realistic specular sun glint + crisp sunlit cerulean sheen
    vec3 H = normalize(L + V);
    float oceanMask = smoothstep(0.45, 0.85, water);
    float specOcean = pow(max(dot(N, H), 0.0), 38.0) * oceanMask * smoothstep(-0.1, 0.3, ndlRaw) * 0.36;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    // Crisp winter snowpack radiance so major alpine ski regions gleam cleanly
    float snowSparkle = snow * (0.08 + 0.14 * smoothstep(-0.1, 0.75, ndlRaw));

    vec3 litColor = albedo * (ambient + diffuse * 0.58 + fillLight)
      + vec3(0.92, 0.97, 1.0) * (specOcean + snowSparkle)
      + vec3(0.03, 0.10, 0.22) * oceanMask * fresnel * 0.55;

    // Clean bright Rayleigh sky-blue atmospheric scattering rim on the horizon limb
    vec3 atmoColor = mix(vec3(0.36, 0.68, 0.98), vec3(0.66, 0.88, 1.0), smoothstep(-0.2, 0.7, dot(N, L)));
    litColor = mix(litColor, atmoColor, fresnel * 0.44);

    gl_FragColor = vec4(litColor, 1.0);
  }
`;

const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // BackSide shell: dot(N, V) is negative at edges facing camera, near 0 at limb
    float rim = clamp(0.72 - abs(dot(N, V)), 0.0, 1.0);
    float glow = pow(rim, 3.0) * 1.15;
    float sunFactor = smoothstep(-0.35, 0.75, dot(N, normalize(uSunDir)));
    vec3 col = mix(vec3(0.14, 0.38, 0.78), vec3(0.45, 0.78, 1.0), sunFactor);
    gl_FragColor = vec4(col, glow * (0.48 + 0.42 * sunFactor));
  }
`;

export const GlobalEarthHub: React.FC<GlobalEarthHubProps> = ({
  bundle,
  compact = false,
  bgmTrackId,
  muted,
  trafficStats,
  onEnterCountry,
  onCycleBgm,
  onToggleMute,
  onReady,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onEnterCountryRef = useRef(onEnterCountry);
  onEnterCountryRef.current = onEnterCountry;

  const countries = bundle.worldAtlas.countries;
  const chinaCountry = useMemo(
    () => countries.find((c) => c.id === 'china') ?? countries[0],
    [countries]
  );

  const [selectedCountryId, setSelectedCountryId] = useState<string>('china');
  const [divingIntoCountry, setDivingIntoCountry] = useState<string | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => compact);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(() => compact);
  const [pins, setPins] = useState<ProjectedCountryPin[]>([]);

  const selectedCountry = useMemo(
    () => countries.find((c) => c.id === selectedCountryId) ?? chinaCountry,
    [countries, selectedCountryId, chinaCountry]
  );

  const selectedIdRef = useRef<string>('china');
  const diveTargetRef = useRef<string | null>(null);
  const flyDirGoalRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const flyDistGoalRef = useRef<number>(24.5);
  const flyActiveRef = useRef<boolean>(false);
  const panelsRef = useRef({ compact, leftCollapsed, rightCollapsed });

  useEffect(() => {
    setLeftCollapsed(compact);
    setRightCollapsed(compact);
  }, [compact]);

  useEffect(() => {
    panelsRef.current = { compact, leftCollapsed, rightCollapsed };
  }, [compact, leftCollapsed, rightCollapsed]);

  const flyToCountry = (country: WorldCountryEntry, distScale = 1.0) => {
    setSelectedCountryId(country.id);
    selectedIdRef.current = country.id;
    const dir = lonLatToSphere(country.lon, country.lat, 1.0).normalize();
    flyDirGoalRef.current.copy(dir);
    const baseDist = (compact ? 29.0 : 27.2) * (country.cameraAlt / 2.35) * distScale;
    flyDistGoalRef.current = Math.max(15.5, Math.min(36, baseDist));
    flyActiveRef.current = true;
  };

  const triggerDiveIntoCountry = (country: WorldCountryEntry) => {
    if (diveTargetRef.current || country.status !== 'lit') return;
    setSelectedCountryId(country.id);
    selectedIdRef.current = country.id;
    diveTargetRef.current = country.id;
    setDivingIntoCountry(country.id);
    const dir = lonLatToSphere(country.lon, country.lat, 1.0).normalize();
    flyDirGoalRef.current.copy(dir);
    flyDistGoalRef.current = 14.2;
    flyActiveRef.current = true;
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    // Bright refined Nordic orbital slate-blue (matches China 3D map aesthetic, never pitch black!)
    scene.background = new THREE.Color(0x10223b);

    const camera = new THREE.PerspectiveCamera(
      40,
      host.clientWidth / Math.max(1, host.clientHeight),
      0.2,
      500
    );

    // Start centered gracefully on China showing the full luminous spherical globe & atmosphere halo
    const initialDir = lonLatToSphere(chinaCountry.lon, chinaCountry.lat - 4.0, 1.0).normalize();
    const initDist = compact ? 29.2 : 27.6;
    camera.position.copy(initialDir).multiplyScalar(initDist);
    flyDirGoalRef.current.copy(initialDir);
    flyDistGoalRef.current = initDist;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.085;
    controls.enablePan = false;
    controls.rotateSpeed = 0.52;
    controls.zoomSpeed = 0.72;
    controls.minDistance = 15.2;
    controls.maxDistance = 38.0;
    controls.target.set(0, 0, 0);

    const disposables: { dispose: () => void }[] = [];

    // Sun positioned to give rich alpine sunlight across Eurasia & East Asia while keeping globe dimensional
    const sunDir = lonLatToSphere(122, 26, 1.0).normalize();

    // 1. Deep Space Starfield
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    let seed = 42019;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 135 + rand() * 85;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const tint = rand();
      const bright = 0.45 + rand() * 0.55;
      if (tint < 0.25) {
        starCol[i * 3] = 0.75 * bright;
        starCol[i * 3 + 1] = 0.88 * bright;
        starCol[i * 3 + 2] = 1.0 * bright;
      } else if (tint > 0.82) {
        starCol[i * 3] = 1.0 * bright;
        starCol[i * 3 + 1] = 0.91 * bright;
        starCol[i * 3 + 2] = 0.78 * bright;
      } else {
        starCol[i * 3] = 0.92 * bright;
        starCol[i * 3 + 1] = 0.95 * bright;
        starCol[i * 3 + 2] = 1.0 * bright;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);
    disposables.push(starGeo, starMat);

    // 2. Real-Data 3D Earth Sphere (NASA Blue Marble 4K + Global Elevation Relief + Ocean Specular Mask)
    const albedoTex = new THREE.Texture(bundle.albedoImg);
    albedoTex.colorSpace = THREE.SRGBColorSpace;
    albedoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    albedoTex.wrapS = THREE.RepeatWrapping;
    albedoTex.wrapT = THREE.ClampToEdgeWrapping;
    albedoTex.needsUpdate = true;

    const reliefTex = new THREE.Texture(bundle.reliefImg);
    reliefTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    reliefTex.wrapS = THREE.RepeatWrapping;
    reliefTex.wrapT = THREE.ClampToEdgeWrapping;
    reliefTex.needsUpdate = true;
    disposables.push(albedoTex, reliefTex);

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 128, 96);
    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uAlbedoMap: { value: albedoTex },
        uReliefMap: { value: reliefTex },
        uDispScale: { value: 0.24 },
        uSunDir: { value: sunDir },
        uTexelSize: { value: new THREE.Vector2(1 / 2048, 1 / 1024) },
      },
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // 3. Outer Rayleigh Atmospheric Halo Shell
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.072, 64, 48);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: { value: sunDir } },
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);
    disposables.push(atmoGeo, atmoMat);

    // 4. Subtle Geographic Graticule (Lat/Lon lines every 30 deg)
    const gratLines: [number, number][][] = [];
    for (let lat = -60; lat <= 60; lat += 30) {
      const ring: [number, number][] = [];
      for (let lon = -180; lon <= 180; lon += 4) ring.push([lon, lat]);
      gratLines.push(ring);
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const meridian: [number, number][] = [];
      for (let lat = -84; lat <= 84; lat += 4) meridian.push([lon, lat]);
      gratLines.push(meridian);
    }
    const gratGeo = buildPolylinesGeometry(gratLines, EARTH_RADIUS * 1.003);
    const gratMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(gratGeo, gratMat));
    disposables.push(gratGeo, gratMat);

    // 5. Real Natural Earth 50m World Country Borders (crisp alpine slate-blue readable over bright winter snow!)
    const worldBorderGeo = buildPolylinesGeometry(bundle.countriesVectors.worldRings, EARTH_RADIUS * 1.005);
    const worldBorderMat = new THREE.LineBasicMaterial({
      color: 0x3b6998,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(worldBorderGeo, worldBorderMat));
    disposables.push(worldBorderGeo, worldBorderMat);

    // 6. Highlightable Global Ski Country Borders (lit countries like Japan glow crimson; planned countries crisp blue)
    const litIsoSet = new Set(countries.filter((c) => c.status === 'lit').map((c) => c.iso));
    const skiCountryBorderMats = new Map<string, THREE.LineBasicMaterial>();
    for (const [iso, rings] of Object.entries(bundle.countriesVectors.skiCountryRings)) {
      const isLitIso = litIsoSet.has(iso);
      const g = buildPolylinesGeometry(rings, EARTH_RADIUS * (isLitIso ? 1.012 : 1.0075));
      const m = new THREE.LineBasicMaterial({
        color: isLitIso ? 0xe63b2e : 0x0284c7,
        transparent: true,
        opacity: isLitIso ? 0.98 : 0.68,
        depthWrite: false,
      });
      scene.add(new THREE.LineSegments(g, m));
      skiCountryBorderMats.set(iso, m);
      disposables.push(g, m);
    }

    // 7. Official China Standard Border (Lit Country — Bold Alpine Crimson + Warm Coral Halo + 10-Dash Line)
    const chinaBorderGeo = buildPolylinesGeometry(bundle.countriesVectors.chinaLines, EARTH_RADIUS * 1.012);
    const chinaBorderMat = new THREE.LineBasicMaterial({
      color: 0xe63b2e,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(chinaBorderGeo, chinaBorderMat));
    disposables.push(chinaBorderGeo, chinaBorderMat);

    const chinaHaloGeo = buildPolylinesGeometry(bundle.countriesVectors.chinaLines, EARTH_RADIUS * 1.016);
    const chinaHaloMat = new THREE.LineBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(chinaHaloGeo, chinaHaloMat));
    disposables.push(chinaHaloGeo, chinaHaloMat);

    const dashGeo = buildPolylinesGeometry(CHINA_TEN_DASH_GLOBE, EARTH_RADIUS * 1.009);
    const dashMat = new THREE.LineBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(dashGeo, dashMat));
    disposables.push(dashGeo, dashMat);

    // 8. Precision 3D Beacons for China's 5 Curated Ski Regions + Subtle Dots for Planned Ski Nations
    const pulseRings: THREE.Mesh[] = [];
    const ringGeo = new THREE.RingGeometry(0.10, 0.145, 28);
    const dotGeo = new THREE.SphereGeometry(0.075, 14, 14);
    const plannedDotGeo = new THREE.SphereGeometry(0.068, 12, 12);
    const litDotMat = new THREE.MeshBasicMaterial({ color: 0xff4d5a });
    const plannedDotMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.82 });
    disposables.push(ringGeo, dotGeo, plannedDotGeo, litDotMat, plannedDotMat);

    const normalTmp = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1);

    for (const rb of LIT_REGION_BEACONS) {
      const p = lonLatToSphere(rb.lon, rb.lat, EARTH_RADIUS * 1.022);
      const dot = new THREE.Mesh(dotGeo, litDotMat);
      dot.position.copy(p);
      scene.add(dot);

      const rMat = new THREE.MeshBasicMaterial({
        color: 0xff5a67,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, rMat);
      ring.position.copy(p);
      normalTmp.copy(p).normalize();
      ring.quaternion.setFromUnitVectors(zAxis, normalTmp);
      scene.add(ring);
      pulseRings.push(ring);
      disposables.push(rMat);
    }

    // Center pulsing halo on China + anchors for projected country pins
    const countryAnchors = countries.map((c) => {
      const worldPos = lonLatToSphere(c.lon, c.lat, EARTH_RADIUS * (c.status === 'lit' ? 1.032 : 1.02));
      if (c.status === 'planned') {
        const d = new THREE.Mesh(plannedDotGeo, plannedDotMat);
        d.position.copy(worldPos);
        scene.add(d);
      }
      return { country: c, worldPos, dir: worldPos.clone().normalize() };
    });

    // Raycast direct clicks on the Earth globe (clicking China surface selects/enters China!)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const stopFly = () => {
      if (!diveTargetRef.current) {
        flyActiveRef.current = false;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      stopFly();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(earthMesh, false);
      if (hits.length > 0) {
        const hitDir = hits[0].point.clone().normalize();
        // Find closest ski country within angular threshold
        let best: WorldCountryEntry | null = null;
        let bestDot = 0.945; // ~19 deg
        for (const a of countryAnchors) {
          const d = hitDir.dot(a.dir);
          // Give China a slightly wider clickable surface radius matching its geographic span
          const thresh = a.country.id === 'china' ? 0.90 : 0.955;
          if (d > thresh && d > bestDot - (a.country.id === 'china' ? 0.04 : 0)) {
            bestDot = d;
            best = a.country;
          }
        }
        if (best) {
          if (best.status === 'lit' && selectedIdRef.current === best.id) {
            triggerDiveIntoCountry(best);
          } else {
            flyToCountry(best);
            if (panelsRef.current.compact) {
              setRightCollapsed(false);
              setLeftCollapsed(true);
            }
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', stopFly, { passive: true });

    const onResize = () => {
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Signal first frame ready immediately after scene setup
    renderer.render(scene, camera);
    onReadyRef.current?.();

    let raf = 0;
    const clock = new THREE.Clock();
    const curDirTmp = new THREE.Vector3();
    const camDirTmp = new THREE.Vector3();
    const projTmp = new THREE.Vector3();
    let emitAcc = 0;
    let diveElapsed = 0;
    let diveTriggered = false;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      // Smooth spherical great-circle camera flight (never clips through Earth!)
      if (flyActiveRef.current) {
        const curDist = camera.position.length();
        curDirTmp.copy(camera.position).divideScalar(Math.max(0.001, curDist));
        const isDiving = Boolean(diveTargetRef.current);
        const rotLerp = Math.min(1, dt * (isDiving ? 6.5 : 4.6));
        const distLerp = Math.min(1, dt * (isDiving ? 5.2 : 4.2));
        curDirTmp.lerp(flyDirGoalRef.current, rotLerp).normalize();
        const nextDist = THREE.MathUtils.lerp(curDist, flyDistGoalRef.current, distLerp);
        camera.position.copy(curDirTmp).multiplyScalar(nextDist);

        if (isDiving) {
          diveElapsed += dt;
          if (!diveTriggered && (diveElapsed > 0.42 || nextDist < 15.1)) {
            diveTriggered = true;
            const targetCountry = diveTargetRef.current!;
            onEnterCountryRef.current(targetCountry);
            return;
          }
        } else if (
          curDirTmp.dot(flyDirGoalRef.current) > 0.9997 &&
          Math.abs(nextDist - flyDistGoalRef.current) < 0.08
        ) {
          flyActiveRef.current = false;
        }
      }

      controls.update();

      // Gently steer directional sunlight with an oblique alpine offset from the viewer's hemisphere
      // so rotating from China to Europe (Alps), North America (Rockies), or NZ always shows dramatic sunlit 3D relief!
      camDirTmp.copy(camera.position).normalize();
      sunDir
        .copy(camDirTmp)
        .add(new THREE.Vector3(0.28, 0.36, 0.14))
        .normalize();

      // Animate precision pulsing beacons on China's 5 ski regions
      for (let i = 0; i < pulseRings.length; i++) {
        const ring = pulseRings[i];
        const phase = (elapsed * 0.9 + i * 0.22) % 1;
        const s = 0.85 + phase * 1.55;
        ring.scale.set(s, s, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.68;
      }

      // Highlight selected ski country border smoothly (lit countries keep alpine crimson; planned countries bright cyan!)
      const selId = selectedIdRef.current;
      const selCountryObj = countries.find((c) => c.id === selId);
      const selIso = selCountryObj?.iso ?? '';
      skiCountryBorderMats.forEach((mat, iso) => {
        const active = iso === selIso;
        if (litIsoSet.has(iso)) {
          mat.color.setHex(active ? 0xff4d5a : 0xe63b2e);
          mat.opacity = active ? 1.0 : 0.88;
        } else {
          mat.color.setHex(active ? 0x0ea5e9 : 0x2563eb);
          mat.opacity = active ? 0.98 : 0.54;
        }
      });
      chinaBorderMat.opacity = selId === 'china' ? 1.0 : 0.82;
      chinaHaloMat.opacity = 0.32 + 0.16 * Math.sin(elapsed * 2.4);

      stars.rotation.y = elapsed * 0.004;

      renderer.render(scene, camera);

      // Project front-hemisphere country callouts cleanly (~20Hz throttled), clipped strictly to open viewport
      emitAcc += dt;
      if (emitAcc >= 0.048) {
        emitAcc = 0;
        const w = host.clientWidth;
        const h = host.clientHeight;
        const { compact: isCmp, leftCollapsed: lc, rightCollapsed: rc } = panelsRef.current;
        const leftPad = isCmp ? (lc ? 24 : 254) : 332;
        const rightPad = isCmp ? (rc ? 24 : 276) : 368;
        const topPad = isCmp ? 56 : 94;
        const bottomPad = isCmp ? 52 : 58;
        camDirTmp.copy(camera.position).normalize();
        const nextPins: ProjectedCountryPin[] = [];

        for (const a of countryAnchors) {
          const dot = a.dir.dot(camDirTmp);
          const minDot = a.country.status === 'lit' || a.country.id === selectedIdRef.current ? 0.18 : 0.46;
          if (dot < minDot) continue; // Keep limb clean: only show front-facing countries!
          projTmp.copy(a.worldPos).project(camera);
          if (projTmp.z >= 1) continue;
          const sx = Math.round((projTmp.x * 0.5 + 0.5) * w);
          const sy = Math.round((-projTmp.y * 0.5 + 0.5) * h);
          if (sx < leftPad || sx > w - rightPad || sy < topPad || sy > h - bottomPad) continue;
          nextPins.push({
            id: a.country.id,
            name: a.country.name,
            en: a.country.en,
            status: a.country.status,
            activeResortCount: a.country.activeResortCount,
            x: sx,
            y: sy,
            visible: true,
            depthDot: dot,
          });
        }

        // Clean screen-space de-overlap for dense European Alps pins (Switzerland/France/Austria/Italy)
        nextPins.sort((a, b) => (a.status === 'lit' ? -1 : b.status === 'lit' ? 1 : b.depthDot - a.depthDot));
        const pinW = isCmp ? 76 : 122;
        const pinH = isCmp ? 26 : 30;
        for (let pass = 0; pass < 8; pass++) {
          for (let i = 0; i < nextPins.length; i++) {
            for (let j = i + 1; j < nextPins.length; j++) {
              const dx = nextPins[j].x - nextPins[i].x;
              const dy = nextPins[j].y - nextPins[i].y;
              if (Math.abs(dx) < pinW && Math.abs(dy) < pinH) {
                const pushY = (pinH - Math.abs(dy)) * 0.54;
                const pushX = (pinW - Math.abs(dx)) * 0.14;
                const dirY = Math.abs(dy) < 3 ? (i % 2 === 0 ? -1 : 1) : dy > 0 ? 1 : -1;
                const dirX = Math.abs(dx) < 3 ? (i % 2 === 0 ? -1 : 1) : dx > 0 ? 1 : -1;
                if (nextPins[i].status !== 'lit') {
                  nextPins[i].y -= pushY * dirY * 0.5;
                  nextPins[i].x -= pushX * dirX * 0.4;
                }
                nextPins[j].y += pushY * dirY * 0.75;
                nextPins[j].x += pushX * dirX * 0.6;
              }
            }
          }
        }
        for (let i = 0; i < nextPins.length; i++) {
          nextPins[i].x = Math.round(THREE.MathUtils.clamp(nextPins[i].x, leftPad + 28, w - rightPad - 28));
          nextPins[i].y = Math.round(THREE.MathUtils.clamp(nextPins[i].y, topPad + 14, h - bottomPad));
        }
        setPins(nextPins);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', stopFly);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [bundle, chinaCountry, countries, compact]);

  const curBgm = BGM_TRACKS.find((t) => t.id === bgmTrackId) ?? BGM_TRACKS[0];
  const litCountries = useMemo(() => countries.filter((c) => c.status === 'lit'), [countries]);
  const plannedCountries = useMemo(() => countries.filter((c) => c.status === 'planned'), [countries]);

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden bg-[#10223b] select-none transition-opacity duration-300 ${
        divingIntoCountry ? 'opacity-90' : 'opacity-100'
      }`}
    >
      {/* Interactive 3D Real-Satellite Earth Canvas */}
      <div ref={hostRef} className="absolute inset-0" />

      {/* Projected Front-Hemisphere Interactive Country Pills */}
      <div className="absolute inset-0 pointer-events-none z-10">
        {pins.map((p) => {
          const isLit = p.status === 'lit';
          const isSelected = selectedCountryId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                const target = countries.find((c) => c.id === p.id);
                if (!target) return;
                if (isLit && isSelected) {
                  triggerDiveIntoCountry(target);
                } else {
                  flyToCountry(target);
                  if (compact) {
                    setRightCollapsed(false);
                    setLeftCollapsed(true);
                  }
                }
              }}
              onDoubleClick={() => {
                const target = countries.find((c) => c.id === p.id);
                if (target && isLit) triggerDiveIntoCountry(target);
              }}
              style={{
                transform: `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%, -125%)`,
                opacity: isLit ? 1 : Math.min(0.95, 0.45 + p.depthDot * 0.65),
              }}
              className={`absolute pointer-events-auto will-change-transform transition-opacity duration-150 ${
                isLit ? 'z-30' : isSelected ? 'z-25' : 'z-15 hover:opacity-100'
              }`}
            >
              {isLit ? (
                <div
                  style={{ backgroundColor: 'rgba(10, 17, 30, 0.94)' }}
                  className="px-2.5 py-1 border border-[#ff4d5a] shadow-[0_6px_22px_rgba(230,59,46,0.45)] flex items-center gap-1.5 whitespace-nowrap group hover:border-white transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-[#ff4d5a] animate-pulse shrink-0" />
                  <span className="text-[11.5px] font-bold tracking-wider text-white">{p.name}</span>
                  <span className="text-[9.5px] font-mono px-1.5 py-0.5 bg-[#e63b2e] text-white font-bold">
                    {p.activeResortCount}座精选
                  </span>
                  <ArrowRight className="w-3 h-3 text-white/90" />
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.96)' : 'rgba(9, 16, 29, 0.88)',
                  }}
                  className={`px-2 py-[3px] text-[10px] font-medium tracking-wider whitespace-nowrap flex items-center gap-1.5 border shadow-md transition-colors ${
                    isSelected
                      ? 'text-[#0a0c10] border-white font-bold'
                      : 'text-white/85 border-white/25 hover:border-sky-300/70 hover:text-white'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSelected ? 'bg-[#0a0c10]' : 'bg-sky-200/70'
                    }`}
                  />
                  <span>{p.name}</span>
                  {!compact && (
                    <span className={`text-[8.5px] font-mono ${isSelected ? 'text-[#0a0c10]/60' : 'text-white/40'}`}>
                      {p.en}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Top Global Atlas Navigation Header */}
      <header
        style={{
          left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px',
          right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px',
        }}
        className={`fixed ${compact ? 'top-2 gap-1.5' : 'top-4 gap-2'} z-30 flex items-center justify-between pointer-events-none`}
      >
        {/* Brand + Breadcrumb Level 0 */}
        <div className="flex items-center gap-2 pointer-events-auto min-w-0">
          <div
            className={`game-surface border-l-[3px] border-l-[#e63b2e] ${
              compact ? 'px-2.5 py-1' : 'px-3.5 py-2'
            } flex items-center ${compact ? 'gap-2' : 'gap-3'} shadow-xl shrink-0`}
          >
            <OpenSkiMark className={compact ? 'w-6 h-6 shrink-0' : 'w-8 h-8 shrink-0'} />
            <div>
              <div
                className={`${
                  compact ? 'text-[11px] tracking-[0.08em]' : 'text-[14px] tracking-[0.16em]'
                } font-bold text-white uppercase leading-none flex items-center gap-1.5 whitespace-nowrap`}
              >
                <span>
                  OPEN<span className="text-[#e63b2e]">SKI</span>
                  {!compact && <span className="hidden lg:inline"> · 全球 3D 实景滑雪地球</span>}
                </span>
              </div>
              {!compact && (
                <div className="hidden lg:block text-[10px] font-mono tracking-[0.1em] text-white/65 mt-1">
                  全球选国 → 地区 → 精选实景雪场 · 已点亮 {litCountries.map((c) => `${c.name}(${c.activeResortCount}座)`).join(' · ')}
                </div>
              )}
            </div>
          </div>

          {/* 4-Step Flow Breadcrumb Indicator */}
          {!compact && (
            <div className="hidden md:flex items-center gap-1.5 game-panel px-3 py-2 text-[10.5px] font-mono tracking-wider whitespace-nowrap">
              <span className="flex items-center gap-1 text-white font-bold">
                <Globe className="w-3.5 h-3.5 text-[#e63b2e]" />
                <span>1. 全球选国</span>
              </span>
              <ChevronRight className="w-3 h-3 text-white/30" />
              <span className="text-white/40">2. 选择地区</span>
              <ChevronRight className="w-3 h-3 text-white/30" />
              <span className="text-white/40">3. 精选雪场</span>
              <ChevronRight className="w-3 h-3 text-white/30" />
              <span className="text-white/40">4. 3D 实景滑行</span>
            </div>
          )}
        </div>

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
                  <span className="hidden xl:inline">累计体验 </span>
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

      {/* Left Global Countries Directory */}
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
          <Globe className="w-3.5 h-3.5 text-[#e63b2e]" />
          <span>国家目录 · 已点亮 {litCountries.length} 国</span>
          <ChevronRight className="w-3.5 h-3.5 text-white/70" />
        </button>
      ) : (
        <aside
          style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
          className={`fixed ${
            compact ? 'top-12 bottom-2.5 w-[236px] z-30' : 'top-20 bottom-6 w-[296px] z-20'
          } game-panel flex flex-col pointer-events-auto shadow-2xl`}
        >
          <div className="p-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.12em] text-white uppercase flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#e63b2e]" />
              <span>全球滑雪国家 ({countries.length})</span>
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
              <span className="text-[9.5px] font-mono text-emerald-300/90">已点亮 {litCountries.length} 国</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/8">
            {/* Lit Countries Section */}
            <div className="p-2.5 space-y-2">
              <div className="text-[9.5px] font-mono tracking-[0.14em] text-[#ff8a80] uppercase flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-[#e63b2e]" />
                <span>已点亮 · 可进入 3D 滑行</span>
              </div>
              {litCountries.map((c) => {
                const active = selectedCountryId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => flyToCountry(c)}
                    className={`p-2.5 cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#e63b2e]/14 border-[#e63b2e]/70'
                        : 'bg-white/[0.04] border-white/12 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white text-[9px] font-mono font-bold shrink-0">
                          已点亮
                        </span>
                        <span className="text-[13px] font-bold text-white truncate">{c.name}</span>
                        <span className="text-[10px] font-mono text-white/50">{c.en}</span>
                      </div>
                      <span className="text-[10px] font-mono text-sky-200 shrink-0">
                        {c.regionCount} 大区
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-white/65 flex items-center justify-between">
                      <span>精选知名雪场 {c.activeResortCount} 座</span>
                      <span>最高 {c.peakElevation}m</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerDiveIntoCountry(c);
                      }}
                      className="mt-2.5 w-full game-cta py-1.5 text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>进入{c.name}雪域 · 选择地区</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Upcoming Global Ski Nations */}
            <div className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[9.5px] font-mono tracking-[0.12em] text-white/45 uppercase">
                <span>全球规划雪国 ({plannedCountries.length})</span>
                <span>待社区点亮</span>
              </div>
              {plannedCountries.map((c) => {
                const active = selectedCountryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      flyToCountry(c);
                      if (compact) {
                        setLeftCollapsed(true);
                        setRightCollapsed(false);
                      }
                    }}
                    className={`w-full px-2.5 py-2 text-left border transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-white/14 border-white/50 text-white'
                        : 'bg-white/[0.02] border-white/8 text-white/70 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Lock className="w-2.5 h-2.5 text-sky-200/60 shrink-0" />
                        <span className="text-[11.5px] font-semibold truncate">{c.name}</span>
                        <span className="text-[9.5px] font-mono text-white/40 truncate">{c.en}</span>
                      </div>
                      <div className="text-[9.5px] text-white/45 truncate mt-0.5">
                        {c.flagshipPreview.slice(0, 2).join(' · ')}
                      </div>
                    </div>
                    <span className="text-[9px] font-mono text-white/45 shrink-0">{c.continent}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      )}

      {/* Right Selected Country Dossier Card */}
      {compact && rightCollapsed ? (
        <div
          style={{ right: 'max(10px, env(safe-area-inset-right, 10px))' }}
          className="fixed bottom-3 z-20 flex flex-col items-end gap-1.5 pointer-events-auto"
        >
          <button
            type="button"
            onClick={() =>
              triggerDiveIntoCountry(selectedCountry.status === 'lit' ? selectedCountry : chinaCountry)
            }
            className="min-h-[36px] game-cta px-3.5 py-1.5 text-[11.5px] font-bold tracking-wider flex items-center gap-1.5 shadow-xl"
          >
            <span>
              进入{(selectedCountry.status === 'lit' ? selectedCountry : chinaCountry).name}雪域 (
              {(selectedCountry.status === 'lit' ? selectedCountry : chinaCountry).activeResortCount}座)
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <aside
          style={{ right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px' }}
          className={`fixed ${
            compact
              ? 'top-12 bottom-3 w-[258px] flex flex-col overflow-hidden'
              : 'top-20 w-[332px] max-h-[calc(100dvh-110px)] overflow-y-auto touch-scroll-y p-4 space-y-3.5'
          } z-20 game-panel pointer-events-auto shadow-2xl`}
        >
          {compact ? (
            <>
              <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 text-[9px] font-mono font-bold shrink-0 ${
                      selectedCountry.status === 'lit'
                        ? 'bg-[#e63b2e] text-white'
                        : 'bg-white/15 text-white/80'
                    }`}
                  >
                    {selectedCountry.status === 'lit' ? '已点亮' : '待点亮'}
                  </span>
                  <h2 className="text-[13px] font-bold text-white truncate">{selectedCountry.name}</h2>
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
                <div className="text-[10px] font-mono text-white/60">{selectedCountry.mountainRanges}</div>
                <p className="text-[10.5px] text-white/75 leading-snug">{selectedCountry.tagline}</p>
                <div className="flex flex-wrap gap-1">
                  {selectedCountry.flagshipPreview.slice(0, 4).map((name) => (
                    <span
                      key={name}
                      className="px-1.5 py-0.5 bg-white/[0.06] border border-white/12 text-[9.5px] text-white/85"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="p-2 border-t border-white/10 shrink-0">
                {selectedCountry.status === 'lit' ? (
                  <button
                    type="button"
                    onClick={() => triggerDiveIntoCountry(selectedCountry)}
                    className="w-full min-h-[36px] game-cta py-2 text-[11.5px] font-bold tracking-wider flex items-center justify-center gap-1.5"
                  >
                    <span>进入{selectedCountry.name} · 选择地区</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => flyToCountry(chinaCountry)}
                    className="w-full min-h-[34px] game-btn py-1.5 text-[11px] font-bold tracking-wider"
                  >
                    返回已点亮的中国雪域
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-white/10 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold tracking-wider ${
                      selectedCountry.status === 'lit'
                        ? 'bg-[#e63b2e] text-white'
                        : 'bg-white/15 text-white/85'
                    }`}
                  >
                    {selectedCountry.status === 'lit' ? '已点亮国家 · PLAYABLE' : '全球规划 · COMING SOON'}
                  </span>
                  <span className="text-[10px] font-mono text-white/55 flex items-center gap-1">
                    <Compass className="w-3 h-3" />
                    {Math.abs(selectedCountry.lat).toFixed(1)}°{selectedCountry.lat >= 0 ? 'N' : 'S'} ·{' '}
                    {Math.abs(selectedCountry.lon).toFixed(1)}°{selectedCountry.lon >= 0 ? 'E' : 'W'}
                  </span>
                </div>
                <h2 className="text-[18px] font-bold text-white mt-2 leading-tight flex items-baseline gap-2">
                  <span>{selectedCountry.name}</span>
                  <span className="text-[11px] font-mono font-normal text-white/50">{selectedCountry.en}</span>
                </h2>
                <div className="text-[10.5px] text-white/60 mt-1 flex items-center gap-1.5">
                  <Mountain className="w-3.5 h-3.5 text-[#e63b2e] shrink-0" />
                  <span>{selectedCountry.mountainRanges}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center bg-white/[0.04] p-2.5 border border-white/10 font-mono">
                <div>
                  <div className="text-[9px] text-white/45">最高雪场海拔</div>
                  <div className="text-[13px] font-bold text-white">{selectedCountry.peakElevation}m</div>
                </div>
                <div>
                  <div className="text-[9px] text-white/45">雪域大区</div>
                  <div className="text-[13px] font-bold text-sky-200">{selectedCountry.regionCount} 个</div>
                </div>
                <div>
                  <div className="text-[9px] text-white/45">精选点亮</div>
                  <div
                    className={`text-[13px] font-bold ${
                      selectedCountry.status === 'lit' ? 'text-[#e63b2e]' : 'text-white/50'
                    }`}
                  >
                    {selectedCountry.status === 'lit' ? `${selectedCountry.activeResortCount} 座` : '待建模'}
                  </div>
                </div>
              </div>

              <div className="text-[10.5px] font-mono text-sky-200/85 bg-white/[0.03] border border-white/10 px-2.5 py-2">
                典型雪季：{selectedCountry.season}
              </div>

              <p className="text-[11.5px] text-white/75 leading-relaxed">{selectedCountry.tagline}</p>

              <div className="space-y-1.5">
                <div className="text-[9.5px] font-mono tracking-[0.14em] text-white/45 uppercase">
                  代表性知名雪场
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCountry.flagshipPreview.map((item) => (
                    <span
                      key={item}
                      className="px-2 py-0.5 bg-white/[0.06] border border-white/12 text-[10.5px] text-white/85"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              {selectedCountry.status === 'lit' ? (
                <button
                  type="button"
                  onClick={() => triggerDiveIntoCountry(selectedCountry)}
                  className="w-full game-cta py-2.5 text-[12px] font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 shadow-lg"
                >
                  <span>进入{selectedCountry.name}雪域 · 选择地区</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="bg-white/[0.03] border border-white/10 p-2.5 text-[10.5px] text-white/65 leading-relaxed">
                    该国家暂未完成实景 DEM 建模。欢迎在 GitHub 提交真实卫星高程与校准雪道 PR，成为该国雪场的
                    <strong className="text-white"> 首亮贡献者（First Lighter）</strong>！
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => flyToCountry(chinaCountry)}
                      className="game-btn py-2 text-[11px] font-bold tracking-wider"
                    >
                      回到中国
                    </button>
                    <a
                      href="https://github.com/Answer42Answer/openski"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="game-btn py-2 text-[11px] font-bold tracking-wider text-center border-[#e63b2e]/50 hover:bg-[#e63b2e]/20"
                    >
                      GitHub 贡献 ↗
                    </a>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>
      )}

      {/* Bottom Gesture & Real-Data Attribution Strip */}
      {!compact && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 game-surface px-3.5 py-1.5 text-[10px] font-mono tracking-wider text-white/75 pointer-events-none flex items-center gap-3 whitespace-nowrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#ff4d5a]" />
            <span>
              已点亮国家：{litCountries.map((c) => `${c.name} ${c.activeResortCount}座`).join(' · ')}
            </span>
          </span>
          <span className="text-white/30">|</span>
          <span>拖拽旋转 3D 地球 · 滚轮缩放 · 点击高亮国家进入选区</span>
          <span className="text-white/30">|</span>
          <span className="text-sky-200/80">NASA Blue Marble · Terra MODIS Snow · Natural Earth 50m</span>
        </div>
      )}
    </div>
  );
};
