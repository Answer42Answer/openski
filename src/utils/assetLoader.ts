import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ChinaAtlasData, EarthCountriesVectors, JapanAtlasData, WorldAtlasData } from '../types';
import { assetUrl } from './assetUrl';

export interface LoadingProgress {
  percent: number;
  stage: string;
  detail: string;
}

export interface ChinaReliefMeta {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  width: number;
  height: number;
  runtimeWidth?: number;
  runtimeHeight?: number;
  maxElev: number;
}

export interface ChinaAtlasBundle {
  atlas: ChinaAtlasData;
  reliefMeta: ChinaReliefMeta;
  demBuf: ArrayBuffer;
  albedoImg: HTMLImageElement;
  mask2kImg: HTMLImageElement;
  outerBorderData: { segments: [number, number, number, number][] };
}

export interface JapanAtlasBundle {
  atlas: JapanAtlasData;
  reliefMeta: ChinaReliefMeta;
  demBuf: ArrayBuffer;
  albedoImg: HTMLImageElement;
  mask2kImg: HTMLImageElement;
  outerBorderData: {
    segments: [number, number, number, number][];
    prefSegments?: [number, number, number, number][];
  };
}

export interface WorldEarthBundle {
  worldAtlas: WorldAtlasData;
  countriesVectors: EarthCountriesVectors;
  albedoImg: HTMLImageElement;
  reliefImg: HTMLImageElement;
}

type ByteProgressCb = (loaded: number, total: number) => void;

const rawBufferCache = new Map<string, Promise<ArrayBuffer>>();
let cachedAtlasBundlePromise: Promise<ChinaAtlasBundle> | null = null;
let cachedJapanAtlasBundlePromise: Promise<JapanAtlasBundle> | null = null;
let cachedWorldEarthPromise: Promise<WorldEarthBundle> | null = null;

export function formatBytesMB(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Streams a URL into an ArrayBuffer while reporting real incremental byte progress.
 * Gracefully falls back to estimatedBytes when Content-Length is unavailable (e.g. chunked gzip).
 */
export async function fetchArrayBufferWithProgress(
  url: string,
  estimatedBytes: number,
  onProgress?: ByteProgressCb
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  const contentLength = Number(res.headers.get('content-length') || 0);
  const hasExactLen = Number.isFinite(contentLength) && contentLength > 0;
  let total = hasExactLen ? contentLength : estimatedBytes;

  if (!res.body || typeof res.body.getReader !== 'function') {
    const buf = await res.arrayBuffer();
    onProgress?.(buf.byteLength, buf.byteLength);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (!hasExactLen && loaded > total) {
        total = Math.round(loaded * 1.08);
      }
      onProgress?.(loaded, Math.max(total, loaded));
    }
  }

  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onProgress?.(loaded, loaded);
  return out.buffer;
}

/**
 * Caches downloaded ArrayBuffers across resort switches so shared GLBs (skier, buildings, lifts, trees)
 * download only once per session!
 */
export function fetchCachedArrayBuffer(
  url: string,
  estimatedBytes: number,
  onProgress?: ByteProgressCb
): Promise<ArrayBuffer> {
  const existing = rawBufferCache.get(url);
  if (existing) {
    existing.then((buf) => onProgress?.(buf.byteLength, buf.byteLength)).catch(() => {});
    return existing;
  }
  const p = fetchArrayBufferWithProgress(url, estimatedBytes, onProgress).catch((err) => {
    rawBufferCache.delete(url);
    throw err;
  });
  rawBufferCache.set(url, p);
  return p;
}

export async function fetchJsonWithProgress<T>(
  url: string,
  estimatedBytes: number,
  onProgress?: ByteProgressCb
): Promise<T> {
  const buf = await fetchArrayBufferWithProgress(url, estimatedBytes, onProgress);
  const text = new TextDecoder('utf-8').decode(buf);
  return JSON.parse(text) as T;
}

export async function fetchImageWithProgress(
  url: string,
  estimatedBytes: number,
  onProgress?: ByteProgressCb
): Promise<HTMLImageElement> {
  const buf = await fetchArrayBufferWithProgress(url, estimatedBytes, onProgress);
  const blob = new Blob([buf]);
  const blobUrl = URL.createObjectURL(blob);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      URL.revokeObjectURL(blobUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(blobUrl);
      reject(err);
    };
    img.src = blobUrl;
  });
}

/**
 * Loads a GLB via cached streaming ArrayBuffer + GLTFLoader.parseAsync so:
 *  - Real byte progress streams smoothly during initial load
 *  - Switching resorts reuses cached bytes (0 network transfer)
 *  - Every caller gets a fresh Three.js scene graph (safe across WebGL context rebuilds)
 */
export async function loadGltfWithProgress(
  loader: GLTFLoader,
  url: string,
  estimatedBytes: number,
  onProgress?: ByteProgressCb
): Promise<GLTF> {
  const buf = await fetchCachedArrayBuffer(url, estimatedBytes, onProgress);
  return loader.parseAsync(buf.slice(0), '');
}

/**
 * Tracks aggregate byte progress across a parallel batch of asset downloads.
 */
export class ParallelProgressTracker {
  private loadedMap = new Map<string, number>();
  private totalMap = new Map<string, number>();
  private doneSet = new Set<string>();
  private lastEmitTs = 0;

  constructor(
    private entries: Record<string, number>,
    private onUpdate: (loadedBytes: number, totalBytes: number, doneCount: number, totalCount: number) => void
  ) {
    for (const [k, est] of Object.entries(entries)) {
      this.loadedMap.set(k, 0);
      this.totalMap.set(k, est);
    }
  }

  public makeReporter(key: string): ByteProgressCb {
    return (loaded, total) => {
      this.loadedMap.set(key, loaded);
      if (total > 0) this.totalMap.set(key, total);
      if (loaded >= total && total > 0) {
        this.doneSet.add(key);
      }
      this.emit(false);
    };
  }

  public markDone(key: string): void {
    const t = this.totalMap.get(key) ?? 0;
    this.loadedMap.set(key, t);
    this.doneSet.add(key);
    this.emit(true);
  }

  public emit(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTs < 45) return;
    this.lastEmitTs = now;
    let loaded = 0;
    let total = 0;
    for (const [k, t] of this.totalMap.entries()) {
      const l = this.loadedMap.get(k) ?? 0;
      loaded += Math.min(l, t);
      total += t;
    }
    this.onUpdate(loaded, Math.max(1, total), this.doneSet.size, this.totalMap.size);
  }
}

/**
 * Single-wave parallel loader for the entire 3D China Ski Atlas.
 * Eliminates the old 2-stage waterfall (atlas.json -> relief assets) and caches the bundle in memory
 * so returning from any ski resort back to the China Atlas is instantaneous!
 */
export function loadChinaAtlasBundle(
  onProgress?: (progress: LoadingProgress) => void
): Promise<ChinaAtlasBundle> {
  if (cachedAtlasBundlePromise) {
    cachedAtlasBundlePromise.then(() => {
      onProgress?.({ percent: 88, stage: '正在恢复全国 3D 地形视图', detail: '已命中本地内存缓存' });
    }).catch(() => {});
    return cachedAtlasBundlePromise;
  }

  const tracker = new ParallelProgressTracker(
    {
      atlas: 760_000,
      meta: 400,
      dem: 393_216,
      albedo: 701_000,
      mask2k: 45_000,
      border: 145_000,
    },
    (loaded, total, doneCount, totalCount) => {
      const ratio = Math.min(1, loaded / total);
      const pct = Math.min(86, Math.max(4, Math.round(4 + ratio * 82)));
      let stage = '正在并行下载全国雪场目录与卫星地形';
      if (ratio > 0.35 && ratio <= 0.78) {
        stage = '正在加载冬季卫星影像与高程 DEM';
      } else if (ratio > 0.78) {
        stage = '正在解码 2K 海岸线矢量与雪场坐标';
      }
      onProgress?.({
        percent: pct,
        stage,
        detail: `${formatBytesMB(loaded)} / ${formatBytesMB(total)} · 资源 ${doneCount}/${totalCount}`,
      });
    }
  );

  onProgress?.({
    percent: 4,
    stage: '正在连接资源服务器并拉取中国雪域版图',
    detail: '准备下载卫星高程与精选雪场数据',
  });

  const promise = Promise.all([
    fetchJsonWithProgress<ChinaAtlasData>(
      assetUrl('/data/china_atlas.json?v=global2'),
      780_000,
      tracker.makeReporter('atlas')
    ),
    fetchJsonWithProgress<ChinaReliefMeta>(
      assetUrl('/data/china_relief_meta.json'),
      400,
      tracker.makeReporter('meta')
    ),
    fetchArrayBufferWithProgress(
      assetUrl('/data/china_relief_dem_512.bin'),
      393_216,
      tracker.makeReporter('dem')
    ),
    fetchImageWithProgress(
      assetUrl('/data/china_relief_albedo.webp?v=opt1'),
      701_000,
      tracker.makeReporter('albedo')
    ).catch(() =>
      // Graceful fallback to PNG for ultra-legacy browsers without WebP
      fetchImageWithProgress(assetUrl('/data/china_relief_albedo.png?v=esri2'), 5_400_000, tracker.makeReporter('albedo'))
    ),
    fetchImageWithProgress(
      assetUrl('/data/china_relief_mask_2k.png?v=2'),
      45_000,
      tracker.makeReporter('mask2k')
    ),
    fetchJsonWithProgress<{ segments: [number, number, number, number][] }>(
      assetUrl('/data/china_outer_border.json'),
      145_000,
      tracker.makeReporter('border')
    ),
  ])
    .then(([atlas, reliefMeta, demBuf, albedoImg, mask2kImg, outerBorderData]) => {
      tracker.emit(true);
      onProgress?.({
        percent: 88,
        stage: '正在构建 3D 全国卫星地形网格',
        detail: '生成连续浮雕山脉与雪场标注',
      });
      return { atlas, reliefMeta, demBuf, albedoImg, mask2kImg, outerBorderData };
    })
    .catch((err) => {
      cachedAtlasBundlePromise = null;
      throw err;
    });

  cachedAtlasBundlePromise = promise;
  return promise;
}

/**
 * Parallel loader & memory cache for the real-data 3D Global Earth Atlas
 * (NASA Blue Marble 4K WebP + global DEM/ocean relief + Natural Earth 50m country vectors + world ski registry).
 */
export function loadWorldEarthBundle(
  onProgress?: (progress: LoadingProgress) => void
): Promise<WorldEarthBundle> {
  if (cachedWorldEarthPromise) {
    cachedWorldEarthPromise
      .then(() => {
        onProgress?.({ percent: 92, stage: '正在恢复 3D 全球滑雪地球', detail: '已命中本地内存缓存' });
      })
      .catch(() => {});
    return cachedWorldEarthPromise;
  }

  const tracker = new ParallelProgressTracker(
    {
      worldAtlas: 9_000,
      countries: 162_000,
      albedo: 824_000,
      relief: 163_000,
    },
    (loaded, total, doneCount, totalCount) => {
      const ratio = Math.min(1, loaded / total);
      const pct = Math.min(88, Math.max(5, Math.round(5 + ratio * 83)));
      let stage = '正在加载全球 NASA 卫星影像与国界矢量';
      if (ratio > 0.45 && ratio <= 0.8) {
        stage = '正在加载全球高程 DEM 与海洋地形数据';
      } else if (ratio > 0.8) {
        stage = '正在构建 3D 实景滑雪地球';
      }
      onProgress?.({
        percent: pct,
        stage,
        detail: `${formatBytesMB(loaded)} / ${formatBytesMB(total)} · 资源 ${doneCount}/${totalCount}`,
      });
    }
  );

  onProgress?.({
    percent: 5,
    stage: '正在连接资源服务器并加载 3D 地球',
    detail: '拉取 NASA 全球卫星影像与 Natural Earth 国界',
  });

  const promise = Promise.all([
    fetchJsonWithProgress<WorldAtlasData>(
      assetUrl('/data/earth/world_atlas.json?v=jp1'),
      9_000,
      tracker.makeReporter('worldAtlas')
    ),
    fetchJsonWithProgress<EarthCountriesVectors>(
      assetUrl('/data/earth/earth_countries.json?v=1'),
      162_000,
      tracker.makeReporter('countries')
    ),
    fetchImageWithProgress(
      assetUrl('/data/earth/earth_albedo.webp?v=winter2'),
      920_000,
      tracker.makeReporter('albedo')
    ),
    fetchImageWithProgress(
      assetUrl('/data/earth/earth_relief.webp?v=winter2'),
      166_000,
      tracker.makeReporter('relief')
    ),
  ])
    .then(([worldAtlas, countriesVectors, albedoImg, reliefImg]) => {
      tracker.emit(true);
      onProgress?.({
        percent: 92,
        stage: '正在渲染 3D 全球滑雪版图',
        detail: '初始化大气散射、立体山脉与国家标注',
      });
      return { worldAtlas, countriesVectors, albedoImg, reliefImg };
    })
    .catch((err) => {
      cachedWorldEarthPromise = null;
      throw err;
    });

  cachedWorldEarthPromise = promise;
  return promise;
}

/**
 * Single-wave parallel loader & memory cache for the 3D Japan Winter Satellite Ski Atlas.
 */
export function loadJapanAtlasBundle(
  onProgress?: (progress: LoadingProgress) => void
): Promise<JapanAtlasBundle> {
  if (cachedJapanAtlasBundlePromise) {
    cachedJapanAtlasBundlePromise
      .then(() => {
        onProgress?.({ percent: 90, stage: '正在恢复日本 3D 雪域地形视图', detail: '已命中本地内存缓存' });
      })
      .catch(() => {});
    return cachedJapanAtlasBundlePromise;
  }

  const tracker = new ParallelProgressTracker(
    {
      atlas: 32_000,
      meta: 300,
      dem: 1_835_008,
      albedo: 750_000,
      mask2k: 65_000,
      border: 190_000,
    },
    (loaded, total, doneCount, totalCount) => {
      const ratio = Math.min(1, loaded / total);
      const pct = Math.min(88, Math.max(5, Math.round(5 + ratio * 83)));
      onProgress?.({
        percent: pct,
        stage: ratio < 0.6 ? '正在加载日本列岛高程 DEM 与冬季卫星影像' : '正在解码日本精选雪场与海岸线矢量',
        detail: `${formatBytesMB(loaded)} / ${formatBytesMB(total)} · 资源 ${doneCount}/${totalCount}`,
      });
    }
  );

  onProgress?.({
    percent: 5,
    stage: '正在加载日本 3D 雪域实景版图',
    detail: '拉取北海道、长野阿尔卑斯与东北豪雪带数据',
  });

  const promise = Promise.all([
    fetchJsonWithProgress<JapanAtlasData>(
      assetUrl('/data/japan_atlas.json?v=hd2'),
      32_000,
      tracker.makeReporter('atlas')
    ),
    fetchJsonWithProgress<ChinaReliefMeta>(
      assetUrl('/data/japan_relief_meta.json?v=hd2'),
      300,
      tracker.makeReporter('meta')
    ),
    fetchArrayBufferWithProgress(
      assetUrl('/data/japan_relief_dem_512.bin?v=hd2'),
      1_835_008,
      tracker.makeReporter('dem')
    ),
    fetchImageWithProgress(
      assetUrl('/data/japan_relief_albedo.webp?v=hd2'),
      750_000,
      tracker.makeReporter('albedo')
    ),
    fetchImageWithProgress(
      assetUrl('/data/japan_relief_mask_2k.png?v=hd2'),
      65_000,
      tracker.makeReporter('mask2k')
    ),
    fetchJsonWithProgress<{
      segments: [number, number, number, number][];
      prefSegments?: [number, number, number, number][];
    }>(
      assetUrl('/data/japan_outer_border.json?v=hd2'),
      190_000,
      tracker.makeReporter('border')
    ),
  ])
    .then(([atlas, reliefMeta, demBuf, albedoImg, mask2kImg, outerBorderData]) => {
      tracker.emit(true);
      onProgress?.({
        percent: 90,
        stage: '正在构建日本 3D 卫星地形网格',
        detail: '生成北海道与日本阿尔卑斯立体山脉',
      });
      return { atlas, reliefMeta, demBuf, albedoImg, mask2kImg, outerBorderData };
    })
    .catch((err) => {
      cachedJapanAtlasBundlePromise = null;
      throw err;
    });

  cachedJapanAtlasBundlePromise = promise;
  return promise;
}
