#!/usr/bin/env node
/**
 * One-command ski resort onboarding pipeline for OpenSki (`scripts/add_resort.mjs`).
 *
 * Given a resort `--id`, `--name`, and either `--bbox minLon,minLat,maxLon,maxLat`
 * or `--osm-relation <relation_or_way_id>`, builds a complete, playable, validated
 * resort directory and registers it into the runtime atlas data with zero code edits:
 *
 *   1. Resolves geometry bounds & fetches (or loads read-only from `--raw-dir` caches)
 *      AWS Terrarium Z14 + Z11 DEM tiles, OpenStreetMap Overpass pistes/lifts/buildings/
 *      roads/rivers/lakes/forests/POIs, and Open-Meteo ERA5 winter climate.
 *   2. Bakes inner Z14 DEM (`heightmap.bin` + `terrain_meta.json`) and 56 km Z11 outer
 *      horizon (`outer_vista_dem.bin` + `outer_vista_meta.json` + `horizon.f32`).
 *   3. Composes `scripts/build_ridge_mesh.mjs` & `scripts/ridge_material.mjs` (FFmpeg)
 *      to build RTIN `ridge_mesh.bin` and 1280x1280 `slopes.jpg`.
 *   4. Compiles monotonic isotonic-calibrated trails, ascending aerialways/magic carpets,
 *      deduplicated landmarks, and 28 m piste-cleared buildings/roads/rivers (`resort_data.json`,
 *      `city_data.json`, `sources.json`).
 *   5. Bakes `terrain_splat.png` (1024x1024 RGBA) and `winter_cover.bin` (1360x1360 gzip),
 *      runs `measureResortTrailWidths` (`scripts/measure_trail_widths.mjs`) to populate
 *      per-point `left`/`right` widths with honest provenance, and re-paints the variable-width
 *      groomed piste R-channel on `terrain_splat.png`.
 *   6. Registers the resort in `public/data/japan_atlas.json` or `public/data/china_atlas.json`
 *      (unless `--dry-run` or custom `--out-dir` is active) and runs `validateSingleResort`
 *      (`scripts/validate_resorts.mjs`) + optional `--compare <shipped_dir>` diff report.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, gunzipSync, gzipSync } from 'node:zlib';
import { decodePngRgba, measureResortTrailWidths } from './measure_trail_widths.mjs';
import { createEngineModules, validateSingleResort } from './validate_resorts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------------------------------------------------------------------------
// Minimal Pure-Node RFC 2083 RGBA PNG Encoder (zero native/Python deps)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

export function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const dstOff = y * (stride + 1);
    raw[dstOff] = 0; // filter None
    const srcOff = y * stride;
    raw.set(rgba.subarray(srcOff, srcOff + stride), dstOff + 1);
  }
  const idat = deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Numerical & Raster Helpers (matching build_china_100_resorts.py)
// ---------------------------------------------------------------------------
function bilinearSampleGrid(grid, w, h, x, y) {
  const cx = clamp(x, 0, w - 1.00001);
  const cy = clamp(y, 0, h - 1.00001);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const r0 = y0 * w;
  const r1 = (y0 + 1) * w;
  return (
    grid[r0 + x0] * (1 - fx) * (1 - fy) +
    grid[r0 + x0 + 1] * fx * (1 - fy) +
    grid[r1 + x0] * (1 - fx) * fy +
    grid[r1 + x0 + 1] * fx * fy
  );
}

function gaussianBlur2D(arr, w, h, sigma) {
  if (sigma <= 0.05) return Float32Array.from(arr);
  const rad = Math.max(1, Math.ceil(sigma * 3.0));
  const kLen = 2 * rad + 1;
  const k = new Float32Array(kLen);
  let kSum = 0;
  for (let i = -rad; i <= rad; i++) {
    const v = Math.exp(-0.5 * (i / sigma) ** 2);
    k[i + rad] = v;
    kSum += v;
  }
  for (let i = 0; i < kLen; i++) k[i] /= kSum;

  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let d = -rad; d <= rad; d++) {
        const sx = clamp(x + d, 0, w - 1);
        acc += arr[row + sx] * k[d + rad];
      }
      tmp[row + x] = acc;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let d = -rad; d <= rad; d++) {
        const sy = clamp(y + d, 0, h - 1);
        acc += tmp[sy * w + x] * k[d + rad];
      }
      out[y * w + x] = acc;
    }
  }
  return out;
}

function repairVoidPixels(grid, w, h, thresh) {
  const out = Float32Array.from(grid);
  const win = new Float32Array(9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const sy = clamp(y + dy, 0, h - 1) * w;
        for (let dx = -1; dx <= 1; dx++) {
          win[n++] = grid[sy + clamp(x + dx, 0, w - 1)];
        }
      }
      win.sort();
      const med = win[4];
      const val = grid[y * w + x];
      if (val < -30.0 || Math.abs(val - med) > thresh) {
        out[y * w + x] = med;
      }
    }
  }
  return out;
}

function isotonicDecreasing(y) {
  const vals = [];
  const weights = [];
  for (let i = 0; i < y.length; i++) {
    vals.push(Number(y[i]));
    weights.push(1);
    while (vals.length >= 2 && vals[vals.length - 2] < vals[vals.length - 1]) {
      const w2 = weights.pop();
      const v2 = vals.pop();
      const w1 = weights[weights.length - 1];
      const v1 = vals[vals.length - 1];
      const wSum = w1 + w2;
      vals[vals.length - 1] = (v1 * w1 + v2 * w2) / wSum;
      weights[weights.length - 1] = wSum;
    }
  }
  const out = new Float64Array(y.length);
  let idx = 0;
  for (let b = 0; b < vals.length; b++) {
    for (let c = 0; c < weights[b]; c++) out[idx++] = vals[b];
  }
  return out;
}

function writeU16Raster(filePath, grid, n) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] < lo) lo = grid[i];
    if (grid[i] > hi) hi = grid[i];
  }
  if (hi - lo < 1.0) hi = lo + 1.0;
  const u16 = new Uint16Array(grid.length);
  const scale = 65535.0 / (hi - lo);
  for (let i = 0; i < grid.length; i++) {
    u16[i] = Math.round(clamp((grid[i] - lo) * scale, 0, 65535));
  }
  writeFileSync(filePath, Buffer.from(u16.buffer, u16.byteOffset, u16.byteLength));
  return {
    gridSize: n,
    minElev: +lo.toFixed(4),
    maxElev: +hi.toFixed(4),
  };
}

// 2D Grayscale Drawing Helpers for 1024x1024 Splat Channels
function drawThickSegment(buf, size, ax, ay, bx, by, radius, value) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - radius - 1));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + radius + 1));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - radius - 1));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by) + radius + 1));
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const r2 = radius * radius;
  for (let y = minY; y <= maxY; y++) {
    const row = y * size;
    for (let x = minX; x <= maxX; x++) {
      const t = len2 > 1e-6 ? clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1) : 0;
      const px = ax + dx * t;
      const py = ay + dy * t;
      if ((x - px) ** 2 + (y - py) ** 2 <= r2) {
        if (value > buf[row + x]) buf[row + x] = value;
      }
    }
  }
}

function drawPolyline(buf, size, ptsPx, widthPx, value) {
  const r = Math.max(0.75, widthPx * 0.5);
  for (let i = 0; i < ptsPx.length - 1; i++) {
    drawThickSegment(buf, size, ptsPx[i][0], ptsPx[i][1], ptsPx[i + 1][0], ptsPx[i + 1][1], r, value);
  }
}

function fillPolygon(buf, size, ringPx, value) {
  if (ringPx.length < 3) return;
  let minY = size - 1;
  let maxY = 0;
  for (const [, y] of ringPx) {
    if (y < minY) minY = Math.max(0, Math.floor(y));
    if (y > maxY) maxY = Math.min(size - 1, Math.ceil(y));
  }
  const nodes = [];
  for (let y = minY; y <= maxY; y++) {
    nodes.length = 0;
    const py = y + 0.5;
    for (let i = 0, j = ringPx.length - 1; i < ringPx.length; j = i++) {
      const xi = ringPx[i][0], yi = ringPx[i][1];
      const xj = ringPx[j][0], yj = ringPx[j][1];
      if ((yi < py && yj >= py) || (yj < py && yi >= py)) {
        nodes.push(xi + ((py - yi) / (yj - yi)) * (xj - xi));
      }
    }
    nodes.sort((a, b) => a - b);
    const row = y * size;
    for (let k = 0; k + 1 < nodes.length; k += 2) {
      const x0 = Math.max(0, Math.floor(nodes[k]));
      const x1 = Math.min(size - 1, Math.ceil(nodes[k + 1]));
      for (let x = x0; x <= x1; x++) {
        if (value > buf[row + x]) buf[row + x] = value;
      }
    }
  }
}

function paintVariablePisteCorridor(buf, size, ws, trail) {
  const pts = trail.points;
  if (pts.length < 2) return;
  const scale = size / ws;
  const hasLR =
    Array.isArray(trail.left) &&
    Array.isArray(trail.right) &&
    trail.left.length === pts.length &&
    trail.right.length === pts.length;

  if (!hasLR) {
    const pxPts = pts.map((p) => [p[0] * scale + size * 0.5, p[2] * scale + size * 0.5]);
    drawPolyline(buf, size, pxPts, Math.max(3, Math.round(scale * trail.width)), 255);
    return;
  }

  const leftSide = [];
  const rightSide = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[Math.min(pts.length - 1, i + 1)];
    const dx = p1[0] - p0[0];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dz) || 1;
    const rx = -dz / len;
    const rz = dx / len;
    const lw = trail.left[i];
    const rw = trail.right[i];
    leftSide.push([(pts[i][0] - rx * lw) * scale + size * 0.5, (pts[i][2] - rz * lw) * scale + size * 0.5]);
    rightSide.push([(pts[i][0] + rx * rw) * scale + size * 0.5, (pts[i][2] + rz * rw) * scale + size * 0.5]);
  }

  // Paint quad-by-quad along the piste so curved switchbacks never self-cancel under even-odd fill
  for (let i = 0; i < pts.length - 1; i++) {
    fillPolygon(buf, size, [leftSide[i], leftSide[i + 1], rightSide[i + 1], rightSide[i]], 255);
  }
}

// ---------------------------------------------------------------------------
// DEM Tile & Overpass & Climate Resolvers (Cache-First, Read-Only on --raw-dir)
// ---------------------------------------------------------------------------
function axisMercatorPixels(lon, lat, z, sizeM, n) {
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const scaleX = (2 ** z * 256.0) / 360.0;
  const scaleY = 2 ** (z - 1) * 256.0;
  for (let k = 0; k < n; k++) {
    const frac = n === 1 ? 0 : -0.5 + k / (n - 1);
    const dDeg = (frac * sizeM) / 111320.0;
    xs[k] = (lon + 180.0 + dDeg / cosLat) * scaleX;
    const latRad = ((lat - dDeg) * Math.PI) / 180.0;
    ys[k] = (1.0 - Math.asinh(Math.tan(latRad)) / Math.PI) * scaleY;
  }
  return { xs, ys };
}

function findCachedTile(z, i, j, rawDirs) {
  const name = `${z}_${i}_${j}.png`;
  const subdirs = [
    '',
    'tiles',
    'china100/tiles',
    'japan/tiles',
    `dem_tiles_z${z}`,
    'northeast',
  ];
  for (const base of rawDirs) {
    for (const sub of subdirs) {
      const p = sub ? path.join(base, sub, name) : path.join(base, name);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

async function loadTerrariumTileRgb(z, i, j, rawDirs, writeCacheDir, offline) {
  let tilePath = findCachedTile(z, i, j, [writeCacheDir, ...rawDirs]);
  if (!tilePath) {
    if (offline) {
      throw new Error(`Missing cached DEM tile ${z}_${i}_${j}.png in offline mode`);
    }
    const tilesOut = path.join(writeCacheDir, 'tiles');
    mkdirSync(tilesOut, { recursive: true });
    tilePath = path.join(tilesOut, `${z}_${i}_${j}.png`);
    let downloaded = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const host =
        attempt % 2 === 0
          ? 'https://s3.amazonaws.com/elevation-tiles-prod'
          : 'https://elevation-tiles-prod.s3.amazonaws.com';
      try {
        const res = await fetch(`${host}/terrarium/${z}/${i}/${j}.png`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        downloaded = Buffer.from(await res.arrayBuffer());
        break;
      } catch (err) {
        if (attempt === 3) throw new Error(`Failed to fetch Terrarium tile ${z}/${i}/${j}: ${err.message}`);
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    writeFileSync(tilePath, downloaded);
  }

  const pngBuf = readFileSync(tilePath);
  const decoded = decodePngRgba(pngBuf);
  if (decoded && decoded.width === 256 && decoded.height === 256) {
    return decoded.data; // RGBA stride 4
  }
  // Fallback via FFmpeg for paletted/non-standard PNG encodings
  const rgb24 = execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-i',
    tilePath,
    '-pix_fmt',
    'rgba',
    '-f',
    'rawvideo',
    '-',
  ]);
  if (rgb24.length !== 256 * 256 * 4) {
    throw new Error(`Unexpected tile dimensions in ${tilePath}`);
  }
  return new Uint8Array(rgb24.buffer, rgb24.byteOffset, rgb24.byteLength);
}

async function sampleDemGrid(lon, lat, z, sizeM, n, rawDirs, writeCacheDir, offline) {
  const bounds = axisMercatorPixels(lon, lat, z, sizeM, 2);
  const i0 = Math.floor((bounds.xs[0] - 2) / 256);
  const i1 = Math.floor((bounds.xs[1] + 2) / 256);
  const j0 = Math.floor((bounds.ys[0] - 2) / 256);
  const j1 = Math.floor((bounds.ys[1] + 2) / 256);

  const gw = (i1 - i0 + 1) * 256;
  const gh = (j1 - j0 + 1) * 256;
  let mosaic = new Float32Array(gw * gh);

  for (let ti = i0; ti <= i1; ti++) {
    for (let tj = j0; tj <= j1; tj++) {
      const rgba = await loadTerrariumTileRgb(z, ti, tj, rawDirs, writeCacheDir, offline);
      const ox = (ti - i0) * 256;
      const oy = (tj - j0) * 256;
      for (let py = 0; py < 256; py++) {
        const dstRow = (oy + py) * gw + ox;
        const srcRow = py * 256 * 4;
        for (let px = 0; px < 256; px++) {
          const k = srcRow + px * 4;
          mosaic[dstRow + px] = rgba[k] * 256.0 + rgba[k + 1] + rgba[k + 2] / 256.0 - 32768.0;
        }
      }
    }
  }

  mosaic = repairVoidPixels(mosaic, gw, gh, z === 14 ? 28.0 : 120.0);
  const { xs, ys } = axisMercatorPixels(lon, lat, z, sizeM, n);
  const offset = z === 14 ? 0.5 : 0.0;
  let out = new Float32Array(n * n);
  for (let iy = 0; iy < n; iy++) {
    const my = ys[iy] - (j0 * 256 + offset);
    const row = iy * n;
    for (let ix = 0; ix < n; ix++) {
      const mx = xs[ix] - (i0 * 256 + offset);
      out[row + ix] = bilinearSampleGrid(mosaic, gw, gh, mx, my);
    }
  }
  if (z === 14) {
    out = gaussianBlur2D(out, n, n, n >= 1000 ? 1.35 : 0.85);
  }
  return out;
}

function findCachedOsm(id, rawDirs) {
  const candidates = [
    `${id}.json`,
    `${id}.osm.json`,
    path.join('osm', `${id}.json`),
    path.join('china100', 'osm', `${id}.json`),
    path.join('japan', 'osm', `${id}.json`),
    path.join('northeast', `${id}.osm.json`),
    path.join('osm_audit', `${id}.json`),
  ];
  for (const base of rawDirs) {
    for (const rel of candidates) {
      const p = path.join(base, rel);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

async function queryOverpass(query) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const ep = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length];
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'OpenSki-AddResort/1.0 (+https://github.com/Answer42Answer/openski)',
        },
        body: new URLSearchParams({ data: query }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json.elements)) throw new Error('Invalid Overpass payload');
      return json;
    } catch (err) {
      if (attempt === 3) throw new Error(`Overpass query failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

function chooseWorldSizeFromSpan(spanM) {
  const standards = [5200, 6400, 8000, 8400, 8800, 9000];
  for (const std of standards) {
    if (Math.abs(spanM - std) <= std * 0.025) return std;
  }
  const padded = spanM * 1.12;
  for (const std of standards) {
    if (padded <= std) return std;
  }
  return clamp(Math.ceil(padded / 400) * 400, 5200, 12000);
}

async function resolveBoundsAndOsm(opts, rawDirs, writeCacheDir) {
  const cachedPath = findCachedOsm(opts.id, [writeCacheDir, ...rawDirs]);
  let osmJson = cachedPath ? JSON.parse(readFileSync(cachedPath, 'utf8')) : null;

  let lat = opts.lat;
  let lon = opts.lon;
  let worldSize = opts.worldSize;

  if (opts.bbox) {
    const [minLon, minLat, maxLon, maxLat] = opts.bbox;
    lat = +((minLat + maxLat) * 0.5).toFixed(6);
    lon = +((minLon + maxLon) * 0.5).toFixed(6);
    const spanX = (maxLon - minLon) * 111320 * Math.cos((lat * Math.PI) / 180);
    const spanZ = (maxLat - minLat) * 111320;
    if (!worldSize) worldSize = chooseWorldSizeFromSpan(Math.max(spanX, spanZ));
  } else if (opts.osmRelation) {
    const rawSpec = String(opts.osmRelation).trim();
    const isWay = rawSpec.startsWith('way');
    const numId = Number(rawSpec.replace(/^(relation|rel|way)[/:]?/i, ''));
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new Error(`Invalid --osm-relation identifier '${opts.osmRelation}'`);
    }
    if (!lat || !lon) {
      if (osmJson) {
        // Compute bounding box from cached OSM elements
        let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
        for (const el of osmJson.elements ?? []) {
          if (el.bounds) {
            minLat = Math.min(minLat, el.bounds.minlat);
            maxLat = Math.max(maxLat, el.bounds.maxlat);
            minLon = Math.min(minLon, el.bounds.minlon);
            maxLon = Math.max(maxLon, el.bounds.maxlon);
          }
          for (const g of el.geometry ?? []) {
            if (typeof g.lat === 'number' && typeof g.lon === 'number') {
              minLat = Math.min(minLat, g.lat);
              maxLat = Math.max(maxLat, g.lat);
              minLon = Math.min(minLon, g.lon);
              maxLon = Math.max(maxLon, g.lon);
            }
          }
        }
        if (!Number.isFinite(minLat)) throw new Error('Cached OSM file lacks geometry to infer relation bounds');
        lat = +((minLat + maxLat) * 0.5).toFixed(6);
        lon = +((minLon + maxLon) * 0.5).toFixed(6);
        const spanX = (maxLon - minLon) * 111320 * Math.cos((lat * Math.PI) / 180);
        const spanZ = (maxLat - minLat) * 111320;
        if (!worldSize) worldSize = chooseWorldSizeFromSpan(Math.max(spanX, spanZ));
      } else {
        if (opts.offline) {
          throw new Error(`Cannot resolve --osm-relation ${opts.osmRelation} in --offline mode without cached OSM`);
        }
        const bbQuery = `[out:json][timeout:30];${isWay ? 'way' : 'rel'}(${numId});out bb;`;
        const bbRes = await queryOverpass(bbQuery);
        const target = bbRes.elements?.[0];
        if (!target?.bounds) {
          throw new Error(`OSM ${isWay ? 'way' : 'relation'} ${numId} not found or has no bounds`);
        }
        const { minlat, minlon, maxlat, maxlon } = target.bounds;
        lat = +((minlat + maxlat) * 0.5).toFixed(6);
        lon = +((minlon + maxlon) * 0.5).toFixed(6);
        const spanX = (maxlon - minlon) * 111320 * Math.cos((lat * Math.PI) / 180);
        const spanZ = (maxlat - minlat) * 111320;
        if (!worldSize) worldSize = chooseWorldSizeFromSpan(Math.max(spanX, spanZ));
      }
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('Must supply either --bbox minLon,minLat,maxLon,maxLat or --osm-relation <id>');
  }
  if (!worldSize) worldSize = 6400;

  if (!osmJson) {
    if (opts.offline) {
      throw new Error(`Missing cached OSM file for '${opts.id}' in --offline mode`);
    }
    const halfM = worldSize * 0.5;
    const dy = halfM / 111320.0;
    const dx = halfM / (111320.0 * Math.cos((lat * Math.PI) / 180));
    const bboxStr = `${(lat - dy).toFixed(5)},${(lon - dx).toFixed(5)},${(lat + dy).toFixed(5)},${(lon + dx).toFixed(5)}`;
    const q =
      `[out:json][timeout:45][bbox:${bboxStr}];(` +
      'way["piste:type"];' +
      'way["aerialway"];' +
      'node["aerialway"];' +
      'way["building"];' +
      'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)$"];' +
      'way["waterway"~"^(river|stream)$"];' +
      'way["natural"="water"];' +
      'way["natural"="wood"];' +
      'way["landuse"="forest"];' +
      'node["natural"="peak"]["name"];' +
      'node["tourism"~"^(hotel|viewpoint)$"]["name"];' +
      'node["place"~"^(town|village|hamlet)$"]["name"];' +
      ');out geom;';
    osmJson = await queryOverpass(q);
    const osmOutDir = path.join(writeCacheDir, 'osm');
    mkdirSync(osmOutDir, { recursive: true });
    writeFileSync(path.join(osmOutDir, `${opts.id}.json`), JSON.stringify(osmJson));
  }

  return { lat, lon, worldSize, osmJson };
}

async function resolveWinterClimate(id, lat, lon, peakElev, rawDirs, writeCacheDir, offline) {
  const winters = [];
  const subdirs = ['climate', 'china100/climate', 'japan/climate', 'northeast'];
  for (const year of [2023, 2024, 2025]) {
    const fn = `winter-seamless-${year}.json`;
    for (const base of [writeCacheDir, ...rawDirs]) {
      let found = false;
      for (const sub of subdirs) {
        const p = path.join(base, sub, fn);
        if (existsSync(p)) {
          const d = JSON.parse(readFileSync(p, 'utf8'));
          if (d[id]) {
            winters.push(d[id]);
            found = true;
            break;
          }
        }
      }
      if (found) break;
    }
  }

  if (winters.length === 0 && !offline) {
    try {
      const url = new URL('https://archive-api.open-meteo.com/v1/archive');
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lon));
      url.searchParams.set('start_date', '2024-12-01');
      url.searchParams.set('end_date', '2025-02-28');
      url.searchParams.set('timezone', 'UTC');
      url.searchParams.set('models', 'era5_seamless');
      url.searchParams.set(
        'daily',
        'temperature_2m_mean,relative_humidity_2m_mean,wind_speed_10m_mean,apparent_temperature_mean,surface_pressure_mean,wind_direction_10m_dominant'
      );
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data?.daily) {
          winters.push(data.daily);
          const cDir = path.join(writeCacheDir, 'climate');
          mkdirSync(cDir, { recursive: true });
          writeFileSync(path.join(cDir, 'winter-seamless-2024.json'), JSON.stringify({ [id]: data.daily }));
        }
      }
    } catch {
      // Fall back to barometric/latitudinal winter estimate below
    }
  }

  if (winters.length > 0) {
    const meanClean = (field, fallback) => {
      const vals = [];
      for (const w of winters) {
        for (const v of w[field] ?? []) {
          if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
        }
      }
      if (vals.length === 0) return fallback;
      return +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
    };
    const dirs = [];
    for (const w of winters) {
      for (const v of w.wind_direction_10m_dominant ?? []) {
        if (typeof v === 'number' && Number.isFinite(v)) dirs.push(v);
      }
    }
    let windDirDeg = 305;
    if (dirs.length > 0) {
      let sinSum = 0;
      let cosSum = 0;
      for (const deg of dirs) {
        sinSum += Math.sin((deg * Math.PI) / 180);
        cosSum += Math.cos((deg * Math.PI) / 180);
      }
      windDirDeg = ((Math.round((Math.atan2(sinSum / dirs.length, cosSum / dirs.length) * 180) / Math.PI) % 360) + 360) % 360;
    }
    const fallbackP = +(1013.25 * (1 - 2.25577e-5 * peakElev) ** 5.25588).toFixed(1);
    return {
      source: 'era5',
      typicalTempC: meanClean('temperature_2m_mean', +(-2.0 - (lat - 30) * 0.45 - peakElev * 0.002).toFixed(1)),
      typicalHumidityPct: clamp(meanClean('relative_humidity_2m_mean', 56.0), 15.0, 95.0),
      winterWeather: {
        windKmh: meanClean('wind_speed_10m_mean', 14.0),
        feelsLikeC: meanClean('apparent_temperature_mean', -9.0),
        pressureHpa: meanClean('surface_pressure_mean', fallbackP),
        windDirDeg,
      },
    };
  }

  const tEst = +(2.5 - (Math.abs(lat) - 28.0) * 0.55 - peakElev * 0.0032).toFixed(1);
  const pEst = +(1013.25 * (1 - 2.25577e-5 * peakElev) ** 5.25588).toFixed(1);
  return {
    source: 'inferred_model',
    typicalTempC: tEst,
    typicalHumidityPct: 55.0,
    winterWeather: {
      windKmh: 14.0,
      feelsLikeC: +(tEst - 4.2).toFixed(1),
      pressureHpa: pEst,
      windDirDeg: 305,
    },
  };
}

// ---------------------------------------------------------------------------
// Trail, Lift, Building & Botanical Geometry Helpers
// ---------------------------------------------------------------------------
function regionalForestParams(province, lat, baseE, maxE) {
  if (province === '青海省' || province === '西藏自治区' || maxE > 3700) {
    return [baseE, Math.min(maxE, 3650), 0.55];
  }
  if (['新疆维吾尔自治区', '甘肃省', '宁夏回族自治区'].includes(province)) {
    return [Math.max(baseE, 1100), Math.min(maxE + 20, 3150), 0.72];
  }
  if (province === '内蒙古自治区') {
    return [baseE, Math.min(maxE + 25, 2200), 0.85];
  }
  if (['黑龙江省', '吉林省', '辽宁省', '北海道'].includes(province)) {
    return [baseE, maxE + 25, 1.15];
  }
  if (['四川省', '云南省', '贵州省', '重庆市', '湖北省', '浙江省', '河南省'].includes(province)) {
    return [baseE, Math.min(maxE + 25, 3600), 1.18];
  }
  // General alpine latitude-based treeline for North China / Japan Honshu / Europe / North America
  const latTreeline = Math.max(1150, 3650 - Math.max(0, Math.abs(lat) - 32) * 85);
  return [baseE, Math.min(maxE + 25, Math.max(2350, latTreeline)), 1.02];
}

function regionalSnowQuality(country, province, maxE) {
  if (country === 'japan') {
    return province === '北海道' ? '北海道顶级海效应干粉雪 (JAPOW)' : '日本高山丰沛天然粉雪';
  }
  if (province === '新疆维吾尔自治区') return '新疆高纬干粉雪';
  if (['黑龙江省', '吉林省', '辽宁省'].includes(province)) return '东北林间粉雪与机压雪道';
  if (['河北省', '北京市', '天津市', '山西省', '内蒙古自治区'].includes(province)) {
    return maxE >= 1900 ? '华北高原冬奥级干冷机压雪' : '华北干冷机压雪道';
  }
  if (['四川省', '云南省', '贵州省', '重庆市'].includes(province)) return '西南高山暖阳雪道';
  if (['青海省', '甘肃省', '陕西省'].includes(province)) return '西北高山干爽雪道';
  if (['浙江省', '湖北省', '河南省', '江苏省', '山东省'].includes(province)) {
    return maxE >= 900 ? '华东/华中高山雾凇雪道' : '山地机压造雪雪道';
  }
  return '高山天然粉雪与机压雪道';
}

function computeWinterSunsetAzimuth(latDeg, declDeg = -21.2, altDeg = 6.5) {
  const phi = (latDeg * Math.PI) / 180;
  const delta = (declDeg * Math.PI) / 180;
  const alpha = (altDeg * Math.PI) / 180;
  const cosA = clamp(
    (Math.sin(delta) - Math.sin(phi) * Math.sin(alpha)) / (Math.cos(phi) * Math.cos(alpha)),
    -1,
    1
  );
  return +(360.0 - (Math.acos(cosA) * 180) / Math.PI).toFixed(1);
}

function compassLabel(az) {
  if (az < 228.5) return '西南 (SW)';
  if (az < 236.25) return '西南偏西 (SW)';
  return '西偏南 (WSW)';
}

function normalizeDiff(rawDiff, avgSlope, maxSlope) {
  const map = {
    novice: 'novice',
    easy: 'easy',
    intermediate: 'intermediate',
    advanced: 'advanced',
    expert: 'expert',
    freeride: 'expert',
    extreme: 'expert',
  };
  if (rawDiff && map[rawDiff]) return map[rawDiff];
  if (maxSlope >= 31 || avgSlope >= 21) return 'expert';
  if (maxSlope >= 24 || avgSlope >= 16) return 'advanced';
  if (maxSlope >= 15 || avgSlope >= 10) return 'intermediate';
  if (maxSlope >= 9) return 'easy';
  return 'novice';
}

function nodesToXZ(geomList, lon0, lat0) {
  const cosLat = Math.cos((lat0 * Math.PI) / 180);
  return geomList.map((v) => [(v.lon - lon0) * 111320.0 * cosLat, (lat0 - v.lat) * 111320.0]);
}

function segLengths(pts) {
  const lens = new Float64Array(Math.max(0, pts.length - 1));
  for (let i = 0; i < pts.length - 1; i++) {
    lens[i] = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  return lens;
}

function resampleLine2D(pts, step = 10.0) {
  if (pts.length < 2) return pts;
  const lens = segLengths(pts);
  const cum = new Float64Array(pts.length);
  for (let i = 0; i < lens.length; i++) cum[i + 1] = cum[i] + lens[i];
  const total = cum[pts.length - 1];
  if (total < 1e-3) return pts;
  const n = Math.max(6, 1 + Math.round(total / step));
  const out = new Array(n);
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const d = (total * k) / (n - 1);
    while (seg + 1 < lens.length && cum[seg + 1] < d) seg++;
    const span = Math.max(1e-9, cum[seg + 1] - cum[seg]);
    const t = clamp((d - cum[seg]) / span, 0, 1);
    out[k] = [
      pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * t,
      pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * t,
    ];
  }
  return out;
}

function mergeNamedParts(parts) {
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < parts.length; i++) {
      const a = parts[i];
      if (!a.name) continue;
      for (let j = 0; j < parts.length; j++) {
        if (i === j) continue;
        const b = parts[j];
        if (a.name === b.name && a.end === b.start) {
          a.p = a.p.concat(b.p.slice(1));
          a.ids = a.ids.concat(b.ids);
          a.end = b.end;
          parts.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return parts;
}

function fitMonotonicDownhill(p, y, maxErr = 3.95) {
  let bestDrop = -1;
  let hi = 0;
  let runMax = -Infinity;
  for (let i = 0; i < y.length; i++) {
    if (y[i] > runMax) runMax = y[i];
    if (runMax - y[i] > bestDrop) {
      bestDrop = runMax - y[i];
      hi = i;
    }
  }
  let lo = 0;
  for (let i = 1; i <= hi; i++) {
    if (y[i] > y[lo]) lo = i;
  }
  if (hi - lo < 5 || y[lo] - y[hi] < 5.0) return null;

  const pSub = p.slice(lo, hi + 1);
  const ySub = y.slice(lo, hi + 1);
  const adj = isotonicDecreasing(ySub);
  let err = 0;
  let worstI = 0;
  for (let i = 0; i < ySub.length; i++) {
    const e = Math.abs(ySub[i] - adj[i]);
    if (e > err) {
      err = e;
      worstI = i;
    }
  }
  if (err <= maxErr) return { pOk: pSub, adjY: adj, err };

  let best = null;
  for (const [a, b] of [
    [0, worstI + 1],
    [worstI, ySub.length],
  ]) {
    if (b - a < 6) continue;
    const ps = pSub.slice(a, b);
    const ys = ySub.slice(a, b);
    if (ys[0] - ys[ys.length - 1] < 8.0) continue;
    const aj = isotonicDecreasing(ys);
    let er = 0;
    for (let i = 0; i < ys.length; i++) er = Math.max(er, Math.abs(ys[i] - aj[i]));
    if (er <= maxErr && (!best || ys[0] - ys[ys.length - 1] > best.adjY[0] - best.adjY[best.adjY.length - 1])) {
      best = { pOk: ps, adjY: aj, err: er };
    }
  }
  if (best) return best;

  const keepIdx = [0];
  for (let i = 1; i < ySub.length; i++) {
    if (ySub[i] <= ySub[keepIdx[keepIdx.length - 1]] + 3.2) keepIdx.push(i);
  }
  if (keepIdx.length >= 6) {
    const ps = keepIdx.map((idx) => pSub[idx]);
    const ys = keepIdx.map((idx) => ySub[idx]);
    if (ys[0] - ys[ys.length - 1] >= 8.0) {
      const aj = isotonicDecreasing(ys);
      let er = 0;
      for (let i = 0; i < ys.length; i++) er = Math.max(er, Math.abs(ys[i] - aj[i]));
      if (er <= maxErr) return { pOk: ps, adjY: aj, err: er };
    }
  }
  return null;
}

function finalizeTrailMetrics(pts4, baseElev) {
  if (pts4.length < 2) return { pts: pts4, length: 0, startElev: 0, endElev: 0, drop: 0, maxSlope: 0 };
  let totalLen = 0;
  const slopes = [];
  for (let i = 0; i < pts4.length; i++) {
    const j0 = i === 0 ? 0 : i - 1;
    const j1 = i === pts4.length - 1 ? i : i + 1;
    const dXZ = Math.hypot(pts4[j1][0] - pts4[j0][0], pts4[j1][2] - pts4[j0][2]);
    const dy = Math.max(0, pts4[j0][1] - pts4[j1][1]);
    const sl = +((Math.atan2(dy, Math.max(1.0, dXZ)) * 180) / Math.PI).toFixed(1);
    pts4[i][3] = sl;
    slopes.push(sl);
    if (i > 0) totalLen += Math.hypot(pts4[i][0] - pts4[i - 1][0], pts4[i][2] - pts4[i - 1][2]);
  }
  const sorted = [...slopes].sort((a, b) => a - b);
  let maxSlope;
  if (sorted.length >= 5) {
    const pos = 0.95 * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    maxSlope = +(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)).toFixed(1);
  } else {
    maxSlope = +sorted[sorted.length - 1].toFixed(1);
  }
  const startElev = Math.round(pts4[0][1] + baseElev);
  const endElev = Math.round(pts4[pts4.length - 1][1] + baseElev);
  return {
    pts: pts4,
    length: Math.round(totalLen),
    startElev,
    endElev,
    drop: Math.max(0, startElev - endElev),
    maxSlope,
  };
}

function polyOrientedBox(pts) {
  const closed =
    pts.length > 3 &&
    Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-4 &&
    Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-4;
  const ring = closed ? pts.slice(0, -1) : pts;
  if (ring.length < 3) return null;
  let area2 = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < ring.length; i++) {
    const next = ring[(i + 1) % ring.length];
    area2 += ring[i][0] * next[1] - ring[i][1] * next[0];
    cx += ring[i][0];
    cz += ring[i][1];
  }
  const area = 0.5 * Math.abs(area2);
  if (area < 24.0 || area > 90000.0) return null;
  cx /= ring.length;
  cz /= ring.length;

  let bestLen = -1;
  let bestDx = 1;
  let bestDz = 0;
  for (let i = 0; i < ring.length; i++) {
    const next = ring[(i + 1) % ring.length];
    const dx = next[0] - ring[i][0];
    const dz = next[1] - ring[i][1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      bestDx = dx;
      bestDz = dz;
    }
  }
  const ang = Math.atan2(-bestDz, bestDx);
  const rot = -Math.atan2(bestDz, bestDx);
  const ca = Math.cos(rot);
  const sa = Math.sin(rot);
  let minRx = Infinity, maxRx = -Infinity, minRz = Infinity, maxRz = -Infinity;
  for (const [x, z] of ring) {
    const rx = (x - cx) * ca - (z - cz) * sa;
    const rz = (x - cx) * sa + (z - cz) * ca;
    if (rx < minRx) minRx = rx;
    if (rx > maxRx) maxRx = rx;
    if (rz < minRz) minRz = rz;
    if (rz > maxRz) maxRz = rz;
  }
  return {
    cx,
    cz,
    wDim: clamp(maxRx - minRx, 5.0, 95.0),
    dDim: clamp(maxRz - minRz, 5.0, 95.0),
    ang,
    area,
  };
}

function clipPolylineToBox(pts, lim) {
  const segs = [];
  let cur = [];
  for (const pt of pts) {
    if (Math.abs(pt[0]) <= lim && Math.abs(pt[1]) <= lim) {
      cur.push(pt);
    } else {
      if (cur.length >= 2) segs.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) segs.push(cur);
  return segs;
}

// ---------------------------------------------------------------------------
// Main Onboarding Pipeline
// ---------------------------------------------------------------------------
export async function onboardResort(opts) {
  if (!opts.id || !/^[a-z0-9_]{2,64}$/.test(opts.id)) {
    throw new Error(`Invalid --id '${opts.id}': use lowercase [a-z0-9_]{2,64}`);
  }
  if (!opts.name) {
    throw new Error('Missing required --name "<Resort Display Name>"');
  }

  const resortsBase = opts.outDir
    ? path.resolve(opts.outDir)
    : opts.dryRun
      ? path.join(os.tmpdir(), `openski-dryrun-${opts.id}`)
      : path.join(ROOT, 'public/data/resorts');
  const resortDir = path.join(resortsBase, opts.id);
  mkdirSync(resortDir, { recursive: true });

  const writeCacheDir = opts.dryRun || opts.outDir
    ? path.join(resortsBase, '.cache')
    : path.join(ROOT, 'raw_data/onboard');
  mkdirSync(writeCacheDir, { recursive: true });

  const rawDirs = [
    ...(opts.rawDirs ?? []),
    path.join(ROOT, 'raw_data'),
  ].filter((d) => existsSync(d));

  // 1. Resolve bbox / OSM relation + Overpass data
  const { lat, lon, worldSize: ws, osmJson } = await resolveBoundsAndOsm(opts, rawDirs, writeCacheDir);
  const gs = opts.gridSize ?? 1025;
  const elements = [...(osmJson.elements ?? [])].sort((a, b) => a.id - b.id);
  if (elements.length === 0) {
    throw new Error(`OSM dataset for '${opts.id}' contains 0 elements`);
  }

  const inferredJapan = opts.id.startsWith('jp_') || (lon >= 129.0 && lon <= 146.0 && lat >= 30.0 && lat <= 46.0);
  const country = opts.country ?? (inferredJapan ? 'japan' : 'china');
  const province = opts.province ?? (country === 'japan' ? (lat >= 41.5 ? '北海道' : '长野县') : '高山雪域');
  const prefecture = opts.prefecture ?? province;
  const region = opts.region ?? (country === 'japan' ? (lat >= 41.5 ? '北海道粉雪圣殿' : '日本阿尔卑斯') : '实景高山雪区');
  const shortName = opts.shortName ?? opts.name;
  const enName = opts.en ?? opts.name;
  const mountainRange = opts.mountainRange ?? `${region} · 实测山系`;

  console.log(`[1/6] Resolved '${opts.id}' (${opts.name}) @ (${lat}, ${lon}), worldSize=${ws}m, grid=${gs}x${gs}`);

  // 2. Build Z14 inner DEM + Z11 56 km outer vista DEM
  const h = await sampleDemGrid(lon, lat, 14, ws, gs, rawDirs, writeCacheDir, opts.offline);
  const hmMeta = writeU16Raster(path.join(resortDir, 'heightmap.bin'), h, gs);
  const baseElev = Math.floor(hmMeta.minElev / 50.0) * 50;
  const [tMin, tMax, fDens] = regionalForestParams(province, lat, baseElev, hmMeta.maxElev);
  const terrainMeta = {
    ...hmMeta,
    worldSize: ws,
    baseElev,
    originLat: lat,
    originLon: lon,
    treelineMinElev: +tMin.toFixed(1),
    treelineMaxElev: +tMax.toFixed(1),
    forestDensity: fDens,
    valleyBuildingMaxElev: Math.ceil(hmMeta.maxElev) + 10,
    winterCoverSize: 1360,
  };
  writeFileSync(path.join(resortDir, 'terrain_meta.json'), JSON.stringify(terrainMeta, null, 2) + '\n');

  const wide = await sampleDemGrid(lon, lat, 11, 56000.0, 1025, rawDirs, writeCacheDir, opts.offline);
  const wideSafe = new Float32Array(wide.length);
  for (let i = 0; i < wide.length; i++) wideSafe[i] = Math.max(0.5, wide[i]);

  const surveyDir = path.join(writeCacheDir, 'surveys', opts.id);
  mkdirSync(surveyDir, { recursive: true });
  writeFileSync(path.join(surveyDir, 'horizon.f32'), Buffer.from(wideSafe.buffer));

  const ovGrid = new Float32Array(256 * 256);
  for (let iy = 0; iy < 256; iy++) {
    const sy = (iy * 1024) / 255;
    for (let ix = 0; ix < 256; ix++) {
      const sx = (ix * 1024) / 255;
      ovGrid[iy * 256 + ix] = bilinearSampleGrid(wideSafe, 1025, 1025, sx, sy);
    }
  }
  const ovMeta = {
    ...writeU16Raster(path.join(resortDir, 'outer_vista_dem.bin'), ovGrid, 256),
    outerWorldSize: 56000,
    innerWorldSize: ws,
    baseElev,
    waterLevelElev: null,
  };
  writeFileSync(path.join(resortDir, 'outer_vista_meta.json'), JSON.stringify(ovMeta) + '\n');

  // 3. Compose scripts/build_ridge_mesh.mjs (RTIN ridge_mesh.bin + 1280x1280 slopes.jpg)
  const surveysRoot = path.join(writeCacheDir, 'surveys');
  execFileSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts/build_ridge_mesh.mjs'),
      opts.id,
      '--resorts-dir',
      resortsBase,
      '--survey',
      surveysRoot,
    ],
    { stdio: 'pipe' }
  );
  execFileSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts/build_ridge_mesh.mjs'),
      opts.id,
      '--resorts-dir',
      resortsBase,
      '--survey',
      surveysRoot,
      '--slopes',
    ],
    { stdio: 'pipe' }
  );
  console.log(`[2/6] Baked Z14 DEM (${hmMeta.minElev.toFixed(0)}..${hmMeta.maxElev.toFixed(0)}m), Z11 outer vista, ridge_mesh.bin & slopes.jpg`);

  // 4. Parse OSM Pistes, Aerialways, Buildings, Roads, Rivers, Lakes, Forests & Landmarks
  const heightAtXZ = (x, z) =>
    bilinearSampleGrid(h, gs, gs, (x / ws + 0.5) * (gs - 1), (z / ws + 0.5) * (gs - 1));
  const xyzList = (pts2d) =>
    pts2d.map(([x, z]) => [+x.toFixed(2), +(heightAtXZ(x, z) - baseElev).toFixed(2), +z.toFixed(2)]);

  const clipLim = ws * 0.5 - 45.0;
  const parts = [];
  const osmPistePolygons = [];
  const lifts = [];
  const rawBuildings = [];
  const roads = [];
  const rivers = [];
  const lakes = [];
  const forests = [];
  const landmarksByName = new Map();
  const usedLandmarkIds = new Set();

  const addLandmark = (name, kind, x, z, baseId, srcKey, srcVal, eleTag = null) => {
    if (!name || landmarksByName.has(name) || Math.max(Math.abs(x), Math.abs(z)) >= ws * 0.5 - 55) return;
    const y = heightAtXZ(x, z);
    const elev =
      eleTag !== null && /^[0-9]+(\.[0-9]+)?$/.test(String(eleTag).trim())
        ? Number(eleTag)
        : Math.round(y);
    let uid = String(baseId);
    if (usedLandmarkIds.has(uid)) {
      uid = `${baseId}-${kind}`;
      let c = 2;
      while (usedLandmarkIds.has(uid)) uid = `${baseId}-${kind}${c++}`;
    }
    usedLandmarkIds.add(uid);
    landmarksByName.set(name, {
      id: uid,
      name,
      en: name,
      kind,
      pos: [+x.toFixed(2), +(y - baseElev).toFixed(2), +z.toFixed(2)],
      elev,
      [srcKey]: srcVal,
    });
  };

  for (const e of elements) {
    const t = e.tags ?? {};
    const eid = e.id;
    if (e.type === 'node') {
      if (typeof e.lat !== 'number' || typeof e.lon !== 'number') continue;
      const [[x, z]] = nodesToXZ([e], lon, lat);
      if (Math.max(Math.abs(x), Math.abs(z)) >= ws * 0.5 - 60) continue;
      const nm = (t.name ?? '').trim();
      if (!nm) continue;
      if (t.natural === 'peak' || t.tourism === 'viewpoint') {
        addLandmark(nm, 'peak', x, z, eid, 'osmNode', eid, t.ele ?? null);
      } else if (t.tourism === 'hotel') {
        addLandmark(nm, 'hotel', x, z, eid, 'osmNode', eid);
      } else if (['town', 'village', 'hamlet', 'suburb'].includes(t.place)) {
        addLandmark(nm, 'city', x, z, eid, 'osmNode', eid);
      } else if (/[站厅店馆]|大厅|餐厅|酒店/.test(nm)) {
        addLandmark(nm, 'facility', x, z, eid, 'osmNode', eid);
      }
      continue;
    }

    if (e.type !== 'way' || !Array.isArray(e.geometry) || e.geometry.length < 2) continue;
    let p = nodesToXZ(e.geometry, lon, lat);
    let maxCoord = 0;
    for (const [px, pz] of p) maxCoord = Math.max(maxCoord, Math.abs(px), Math.abs(pz));

    const aerial = t.aerialway;
    const ptype = t['piste:type'];

    if (ptype === 'downhill' || ptype === 'snow_park') {
      if (t.access === 'private' || t.access === 'no') continue;
      if (t.area === 'yes') {
        if (p.length >= 4 && maxCoord <= ws * 0.5 - 20) osmPistePolygons.push(p);
        continue;
      }
      if (maxCoord > ws * 0.5 - 40) continue;
      let nds = Array.isArray(e.nodes) ? [...e.nodes] : p.map((_, idx) => idx);
      if (nds.length >= 2 && nds[0] === nds[nds.length - 1]) continue;
      const yStart = heightAtXZ(p[0][0], p[0][1]);
      const yEnd = heightAtXZ(p[p.length - 1][0], p[p.length - 1][1]);
      if (yStart < yEnd) {
        p = [...p].reverse();
        nds = nds.reverse();
      }
      const nm = (t['piste:name'] ?? t.name ?? t['piste:ref'] ?? t.ref ?? '').trim();
      parts.push({ p, start: nds[0], end: nds[nds.length - 1], ids: [eid], name: nm, t });
    } else if (
      [
        'gondola',
        'chair_lift',
        'magic_carpet',
        'platter',
        't-bar',
        'drag_lift',
        'j-bar',
        'cable_car',
        'mixed_lift',
      ].includes(aerial)
    ) {
      if (maxCoord > ws * 0.5 - 40 || t.access === 'private' || t.access === 'no') continue;
      let y = p.map(([px, pz]) => heightAtXZ(px, pz));
      if (y[0] > y[y.length - 1]) {
        p = [...p].reverse();
        y = [...y].reverse();
      }
      const rise = y[y.length - 1] - y[0];
      if (rise < 1.5) continue;
      let ltype = 'magic_carpet';
      if (['gondola', 'cable_car', 'mixed_lift'].includes(aerial)) ltype = 'gondola';
      else if (aerial === 'chair_lift' || (['t-bar', 'platter', 'drag_lift', 'j-bar'].includes(aerial) && rise >= 35.0)) {
        ltype = 'chair_lift';
      }
      let nm = (t.name ?? t.ref ?? '').trim();
      if (/^[A-Z0-9]+( route)?$/.test(nm)) {
        nm = nm.split(' ')[0] + (ltype === 'magic_carpet' ? '' : '索');
      }
      if (!nm || nm === '魔毯') {
        const prefix = { chair_lift: '吊椅', gondola: '吊厢', magic_carpet: '魔毯' }[ltype];
        nm = `${prefix} · ${String(eid).slice(-4)}`;
      }
      const segs = segLengths(p);
      let len3d = 0;
      for (let i = 0; i < segs.length; i++) len3d += Math.hypot(segs[i], y[i + 1] - y[i]);
      lifts.push({
        id: String(eid),
        name: nm,
        en: t['name:en'] ?? nm,
        type: ltype,
        osmType: aerial,
        length: +len3d.toFixed(1),
        baseElevation: Math.round(y[0]),
        topElevation: Math.round(y[y.length - 1]),
        pylons: xyzList(p),
      });
    } else if ('building' in t && p.length >= 4 && maxCoord < ws * 0.5 - 45) {
      const ob = polyOrientedBox(p);
      if (!ob) continue;
      const label = (t.name ?? '').trim();
      if (label && /酒店|滑雪|大厅|餐厅|服务中心|接待中心|博物馆|游客中心|Club|旅社|度假|索道|Hotel|Lodge/i.test(label)) {
        const isHotel = /酒店|旅社|Club|度假村|Hotel/i.test(label);
        addLandmark(label, isHotel ? 'hotel' : 'facility', ob.cx, ob.cz, eid, 'osmWay', eid);
      }
      const measuredH = String(t.height ?? '').split(' ')[0];
      let bh;
      if (/^[0-9]+(\.[0-9]+)?$/.test(measuredH)) {
        bh = clamp(Number(measuredH), 4.0, 48.0);
      } else if (/^[0-9]+$/.test(String(t['building:levels'] ?? ''))) {
        bh = clamp(3.25 * Number(t['building:levels']), 4.5, 48.0);
      } else {
        bh = clamp(4.2 + Math.sqrt(ob.area) * 0.18, 5.0, 20.0);
      }
      const by = heightAtXZ(ob.cx, ob.cz) - baseElev;
      rawBuildings.push({
        dist: Math.hypot(ob.cx, ob.cz),
        box: [
          +ob.cx.toFixed(2),
          +by.toFixed(2),
          +ob.cz.toFixed(2),
          +ob.wDim.toFixed(2),
          +bh.toFixed(2),
          +ob.dDim.toFixed(2),
          +ob.ang.toFixed(3),
        ],
      });
    } else if (t.natural === 'water' && p.length >= 4) {
      lakes.push(p);
    } else if ((t.natural === 'wood' || t.landuse === 'forest') && p.length >= 4) {
      forests.push(p);
    } else if ('highway' in t || 'waterway' in t) {
      for (let coords2d of clipPolylineToBox(p, clipLim)) {
        const lens = segLengths(coords2d);
        let sum = 0;
        for (const l of lens) sum += l;
        if (sum < 12.0) continue;
        if (coords2d.length > 35) coords2d = resampleLine2D(coords2d, 22.0);
        const pts3 = xyzList(coords2d);
        if ('waterway' in t) rivers.push(pts3);
        else roads.push({ kind: t.highway, pts: pts3 });
      }
    }
  }

  // Compile & calibrate monotonic downhill trails
  const trails = [];
  const seenNames = new Map();
  for (const part of mergeNamedParts(parts)) {
    const pRs = resampleLine2D(part.p, 10.0);
    const yRs = pRs.map(([px, pz]) => heightAtXZ(px, pz));
    const fitted = fitMonotonicDownhill(pRs, yRs, 3.95);
    if (!fitted) continue;
    const rawPts4 = fitted.pOk.map(([px, pz], idx) => [
      +px.toFixed(2),
      +(fitted.adjY[idx] - baseElev).toFixed(2),
      +pz.toFixed(2),
      0,
    ]);
    const { pts, length, startElev, endElev, drop, maxSlope } = finalizeTrailMetrics(rawPts4, baseElev);
    if (length < 65 || drop < 6) continue;
    const avgSlope = +((Math.atan2(drop, Math.max(1, length)) * 180) / Math.PI).toFixed(1);
    const baseName = part.name || `雪道 · ${String(part.ids[0]).slice(-4)}`;
    const cnt = (seenNames.get(baseName) ?? 0) + 1;
    seenNames.set(baseName, cnt);
    const name = cnt > 1 ? `${baseName}（${cnt}）` : baseName;

    const t = part.t;
    let rawDiff = t['piste:difficulty'];
    for (const [cn, gr] of [
      ['初级', 'easy'],
      ['中级', 'intermediate'],
      ['高级', 'advanced'],
      ['黑道', 'expert'],
    ]) {
      if (name.includes(cn)) rawDiff = gr;
    }
    const diff = normalizeDiff(rawDiff, avgSlope, maxSlope);
    let tw;
    let wsrc;
    const rawW = String(t.width ?? t['piste:width'] ?? '').trim();
    if (/^[0-9]+$/.test(rawW)) {
      tw = clamp(Number(rawW), 14, 90);
      wsrc = 'osm';
    } else {
      tw = { novice: 38, easy: 36, intermediate: 32, advanced: 28, expert: 25 }[diff];
      wsrc = 'estimate';
    }

    trails.push({
      id: String(part.ids[0]),
      osmWays: part.ids,
      name,
      en: t['name:en'] ?? name,
      difficulty: diff,
      grooming: t['piste:grooming'] ?? 'classic',
      pisteType: t['piste:type'],
      width: tw,
      widthSource: wsrc,
      featured: false,
      desc: `${shortName} · 实测落差 ${drop}m · ${part.name ? 'OSM 实测雪道' : 'OSM 实测无名雪道'}`,
      length,
      verticalDrop: drop,
      startElevation: startElev,
      endElevation: endElev,
      avgSlope,
      maxSlope,
      points: pts,
      profileAdjustment: +fitted.err.toFixed(2),
    });
  }

  if (trails.length === 0 || lifts.length === 0) {
    throw new Error(
      `Insufficient mapped OSM ski features for '${opts.id}': valid trails=${trails.length}, lifts=${lifts.length}`
    );
  }

  trails.sort((a, b) => b.length - a.length);
  let featTrail = trails[0];
  let bestScore = -1;
  for (const tr of trails) {
    const score =
      tr.length *
      (['advanced', 'expert'].includes(tr.difficulty) ? 0.65 : 1.0) *
      (tr.profileAdjustment > 2.5 ? 0.35 : 1.0);
    if (score > bestScore) {
      bestScore = score;
      featTrail = tr;
    }
  }
  featTrail.featured = true;
  lifts.sort((a, b) => b.length - a.length);

  const peakElevation = Math.max(...trails.map((t) => t.startElevation));
  const baseElevation = Math.min(...trails.map((t) => t.endElevation));
  if (peakElevation - baseElevation < 12) {
    throw new Error(`Resort vertical drop too small (${peakElevation - baseElevation}m)`);
  }

  // Ensure deduplicated summit & base landmarks exist
  const landmarkList = () => [...landmarksByName.values()];
  if (!landmarkList().some((lm) => lm.kind === 'peak' || lm.kind === 'summit_lodge')) {
    const sp = featTrail.points[0];
    addLandmark(
      `${shortName}山顶起滑点 (${peakElevation}m)`,
      'summit_lodge',
      sp[0],
      sp[2],
      `${featTrail.osmWays[0]}-summit`,
      'osmWay',
      featTrail.osmWays[0],
      peakElevation
    );
  }
  if (!landmarkList().some((lm) => ['base_lodge', 'facility', 'hotel'].includes(lm.kind))) {
    const ep = featTrail.points[featTrail.points.length - 1];
    addLandmark(
      `${shortName}雪具大厅 (${baseElevation}m)`,
      'base_lodge',
      ep[0],
      ep[2],
      `${featTrail.osmWays[0]}-base`,
      'osmWay',
      featTrail.osmWays[0],
      baseElevation
    );
  }

  // Filter buildings for >= 28 m clearance from all piste vertices
  const pisteXY = [];
  for (const tr of trails) {
    for (let i = 0; i < tr.points.length; i += 2) pisteXY.push([tr.points[i][0], tr.points[i][2]]);
  }
  rawBuildings.sort((a, b) => a.dist - b.dist);
  const buildings = [];
  for (const { box } of rawBuildings) {
    if (buildings.length >= 1600) break;
    let minD2 = Infinity;
    for (const [px, pz] of pisteXY) {
      const d2 = (px - box[0]) ** 2 + (pz - box[2]) ** 2;
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 < 28.0 * 28.0) continue;
    buildings.push(box);
  }
  const clippedRoads = roads.slice(0, 380);
  const clippedRivers = rivers.slice(0, 50);

  // 5. Bake terrain_splat.png, winter_cover.bin, resort_data.json, city_data.json, sources.json
  const spSize = 1024;
  const scale = spSize / ws;
  const toPx = (pts) => pts.map((p) => [p[0] * scale + spSize * 0.5, p[p.length === 2 ? 1 : 2] * scale + spSize * 0.5]);

  // Resample DEM to 1024x1024 for slope & treeline
  const h1024 = new Float32Array(spSize * spSize);
  for (let iy = 0; iy < spSize; iy++) {
    const sy = (iy * (gs - 1)) / (spSize - 1);
    for (let ix = 0; ix < spSize; ix++) {
      const sx = (ix * (gs - 1)) / (spSize - 1);
      h1024[iy * spSize + ix] = bilinearSampleGrid(h, gs, gs, sx, sy);
    }
  }
  const cellM = ws / spSize;
  const slopeDeg = new Float32Array(spSize * spSize);
  for (let y = 0; y < spSize; y++) {
    const ym = Math.max(0, y - 1) * spSize;
    const yp = Math.min(spSize - 1, y + 1) * spSize;
    const dyM = (y === 0 || y === spSize - 1 ? 1 : 2) * cellM;
    for (let x = 0; x < spSize; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(spSize - 1, x + 1);
      const dxM = (x === 0 || x === spSize - 1 ? 1 : 2) * cellM;
      const gx = (h1024[y * spSize + xp] - h1024[y * spSize + xm]) / dxM;
      const gy = (h1024[yp + x] - h1024[ym + x]) / dyM;
      slopeDeg[y * spSize + x] = (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI;
    }
  }

  const urbanRaw = new Float32Array(spSize * spSize).fill(12);
  for (const b of buildings) {
    const cx = b[0] * scale + spSize * 0.5;
    const cz = b[2] * scale + spSize * 0.5;
    const rad = Math.max(1.5, Math.max(b[3], b[5]) * 0.5 * scale);
    fillPolygon(
      urbanRaw,
      spSize,
      [
        [cx - rad, cz - rad],
        [cx + rad, cz - rad],
        [cx + rad, cz + rad],
        [cx - rad, cz + rad],
      ],
      118
    );
  }
  for (const rd of clippedRoads) drawPolyline(urbanRaw, spSize, toPx(rd.pts), 2, 152);
  for (const rv of clippedRivers) drawPolyline(urbanRaw, spSize, toPx(rv), 2, 245);
  for (const lk of lakes) if (lk.length >= 3) fillPolygon(urbanRaw, spSize, toPx(lk), 255);
  const aCh = gaussianBlur2D(urbanRaw, spSize, spSize, 0.74);

  const forestRaw = new Float32Array(spSize * spSize);
  for (const fp of forests) if (fp.length >= 3) fillPolygon(forestRaw, spSize, toPx(fp), 1.0);
  const osmForest = gaussianBlur2D(forestRaw, spSize, spSize, 1.4);

  const bakeSplatAndWinterCover = () => {
    const pisteRaw = new Float32Array(spSize * spSize);
    for (const tr of trails) paintVariablePisteCorridor(pisteRaw, spSize, ws, tr);
    const rCh = gaussianBlur2D(pisteRaw, spSize, spSize, 0.72);
    const pisteBin = new Float32Array(spSize * spSize);
    for (let i = 0; i < pisteRaw.length; i++) pisteBin[i] = pisteRaw[i] > 0 ? 1.0 : 0.0;
    const pisteHalo = gaussianBlur2D(pisteBin, spSize, spSize, 2.0);

    const gCh = new Float32Array(spSize * spSize);
    const bCh = new Float32Array(spSize * spSize);
    const rgba = new Uint8Array(spSize * spSize * 4);
    for (let i = 0; i < spSize * spSize; i++) {
      const g = 255.0 * clamp((slopeDeg[i] - 28.0) / 18.0, 0, 1) * (1.0 - rCh[i] / 255.0);
      const inTreeline =
        clamp((tMax - h1024[i]) / 140.0, 0, 1) * clamp((h1024[i] - (tMin - 40.0)) / 90.0, 0, 1);
      const natForest = clamp(inTreeline * 0.62 + osmForest[i] * 0.55, 0, 1);
      const b =
        195.0 *
        natForest *
        clamp((41.0 - slopeDeg[i]) / 12.0, 0, 1) *
        clamp(1.0 - pisteHalo[i], 0, 1) *
        clamp((105.0 - aCh[i]) / 90.0, 0, 1);
      gCh[i] = g;
      bCh[i] = b;
      const o = i * 4;
      rgba[o] = Math.round(clamp(rCh[i], 0, 255));
      rgba[o + 1] = Math.round(clamp(g, 0, 255));
      rgba[o + 2] = Math.round(clamp(b, 0, 255));
      rgba[o + 3] = Math.round(clamp(aCh[i], 0, 255));
    }
    writeFileSync(path.join(resortDir, 'terrain_splat.png'), encodePngRgba(spSize, spSize, rgba));
    return { rCh, bCh };
  };

  let { rCh, bCh } = bakeSplatAndWinterCover();

  // Bake 1360x1360 gzipped winter_cover.bin
  const wcN = 1360;
  const wcW = 13600.0;
  const wcElev = new Float32Array(wcN * wcN);
  const qM = new Float64Array(wcN);
  for (let i = 0; i < wcN; i++) qM[i] = (i + 0.5 - wcN * 0.5) * (wcW / wcN);
  for (let iy = 0; iy < wcN; iy++) {
    const qhY = (qM[iy] / 56000.0 + 0.5) * 1024.0;
    for (let ix = 0; ix < wcN; ix++) {
      const qhX = (qM[ix] / 56000.0 + 0.5) * 1024.0;
      wcElev[iy * wcN + ix] = bilinearSampleGrid(wideSafe, 1025, 1025, qhX, qhY);
    }
  }
  const wcMask = new Uint8Array(wcN * wcN);
  const wcStep = wcW / wcN;
  const snowLatFactor = clamp((Math.abs(lat) - 25.0) / 20.0, 0, 1);
  for (let y = 0; y < wcN; y++) {
    const ym = Math.max(0, y - 1) * wcN;
    const yp = Math.min(wcN - 1, y + 1) * wcN;
    const dyM = (y === 0 || y === wcN - 1 ? 1 : 2) * wcStep;
    const suY = clamp((qM[y] / ws + 0.5) * (spSize - 1), 0, spSize - 1);
    const inY = Math.abs(qM[y]) < ws * 0.49;
    for (let x = 0; x < wcN; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(wcN - 1, x + 1);
      const dxM = (x === 0 || x === wcN - 1 ? 1 : 2) * wcStep;
      const wgx = (wcElev[y * wcN + xp] - wcElev[y * wcN + xm]) / dxM;
      const wgy = (wcElev[yp + x] - wcElev[ym + x]) / dyM;
      const gradMag = Math.hypot(wgx, wgy);
      const wSlope = (Math.atan(gradMag) * 180) / Math.PI;
      const southAspect = clamp(wgy / Math.max(0.05, gradMag), -1, 1);
      const inInner = inY && Math.abs(qM[x]) < ws * 0.49;
      const suX = clamp((qM[x] / ws + 0.5) * (spSize - 1), 0, spSize - 1);
      const elevVal = wcElev[y * wcN + x];

      const innerB = inInner
        ? bilinearSampleGrid(bCh, spSize, spSize, suX, suY) / 255.0
        : clamp((tMax - elevVal) / 220.0, 0, 1) * 0.42 * clamp((38.0 - wSlope) / 14.0, 0, 1);
      const innerA = inInner
        ? clamp((bilinearSampleGrid(aCh, spSize, spSize, suX, suY) - 20.0) / 140.0, 0, 1)
        : 0;
      const innerPiste = inInner ? bilinearSampleGrid(rCh, spSize, spSize, suX, suY) / 255.0 : 0;

      let bare = clamp(
        0.04 +
          (0.14 - 0.09 * snowLatFactor) * clamp((baseElevation + 120.0 - elevVal) / 400.0, 0, 1) +
          0.24 * innerB +
          0.42 * innerA +
          0.16 * clamp((wSlope - 28.0) / 22.0, 0, 1) * (0.6 + 0.4 * Math.max(0, southAspect)),
        0.02,
        0.92
      );
      bare *= 1.0 - innerPiste * 0.85;
      wcMask[y * wcN + x] = Math.round(7.0 + 245.0 * bare);
    }
  }
  writeFileSync(path.join(resortDir, 'winter_cover.bin'), gzipSync(wcMask, { level: 8 }));

  const stats = {
    name: opts.name,
    en: enName,
    peakElevation,
    baseElevation,
    verticalDrop: peakElevation - baseElevation,
    totalTrails: trails.length,
    totalLifts: lifts.length,
  };
  const resortData = {
    resort: { ...stats, location: `${province} · ${prefecture}` },
    trails,
    lifts,
    landmarks: landmarkList(),
  };
  writeFileSync(path.join(resortDir, 'resort_data.json'), JSON.stringify(resortData) + '\n');
  writeFileSync(
    path.join(resortDir, 'city_data.json'),
    JSON.stringify({ buildings, roads: clippedRoads, rivers: clippedRivers }) + '\n'
  );

  const clim = await resolveWinterClimate(opts.id, lat, lon, peakElevation, rawDirs, writeCacheDir, opts.offline);
  const az = computeWinterSunsetAzimuth(lat);
  const cdir = compassLabel(az);
  const liftTypeCounts = {};
  for (const lf of lifts) liftTypeCounts[lf.type] = (liftTypeCounts[lf.type] ?? 0) + 1;

  const sourcesDoc = {
    雪场: opts.name,
    省区: `${province} · ${prefecture}`,
    数据时点: osmJson.osm3s?.timestamp_osm_base ?? new Date().toISOString().slice(0, 10),
    地图: '© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright',
    地形: `AWS Terrain Tiles · Terrarium Z14 (${gs}x${gs}) / Z11 56km · https://registry.opendata.aws/terrain-tiles/`,
    离线气象:
      clim.source === 'era5'
        ? 'Open-Meteo / Copernicus ERA5-Seamless 冬季(12-2月)历史气候均值'
        : '海拔与纬度标准大气冬季估算 (inferred)',
    道宽溯源:
      osmPistePolygons.length > 0
        ? 'OSM area=yes 雪道多边形实测 + Z14 DEM 横坡约束'
        : 'inferred: Z14 DEM (~30m 源分辨率) + OSM 中心线对道宽清理边界过粗，采用地形与难度约束估算',
    线路与环境计数: {
      trails: trails.length,
      lifts: liftTypeCounts,
      buildings: buildings.length,
      roads: clippedRoads.length,
      rivers: clippedRivers.length,
      landmarks: landmarkList().length,
    },
    冬季落日方位: `${cdir} ${az}° (${lat.toFixed(2)}° 球面天文模型)`,
  };
  writeFileSync(path.join(resortDir, 'sources.json'), JSON.stringify(sourcesDoc, null, 2) + '\n');

  // Measure per-point left/right widths & re-bake variable-width piste splat R-channel
  const widthReport = measureResortTrailWidths(resortDir, { write: true, osmPistePolygons });
  const updatedRd = JSON.parse(readFileSync(path.join(resortDir, 'resort_data.json'), 'utf8'));
  trails.splice(0, trails.length, ...updatedRd.trails);
  ({ rCh, bCh } = bakeSplatAndWinterCover());
  console.log(
    `[3/6] Compiled ${trails.length} trails (widths sourced=${widthReport.sourcedTrails}, inferred=${widthReport.inferredTrails}), ` +
      `${lifts.length} lifts, ${buildings.length} buildings, ${clippedRoads.length} roads`
  );

  // 6. Build registry entry & register in atlas (unless --dry-run or custom --out-dir)
  const carpets = lifts.filter((l) => l.type === 'magic_carpet').length;
  const aerialCnt = lifts.length - carpets;
  const estVisitors = Math.max(400, Math.round(trails.reduce((s, t) => s + t.length * t.width, 0) / 220));
  const highlights = [
    mountainRange.split('·').pop().trim(),
    featTrail.name,
    aerialCnt > 0 ? `${aerialCnt} 条架空索道` : `${carpets} 条魔毯`,
    `落差 ${peakElevation - baseElevation}m`,
  ];
  const registryEntry = {
    ...stats,
    id: opts.id,
    status: 'lit',
    country,
    province,
    region,
    shortName,
    prefecture,
    mountainRange,
    grade: opts.featured ? '旗舰实景' : '实景建模',
    lat,
    lon,
    typicalTempC: clim.typicalTempC,
    typicalHumidityPct: clim.typicalHumidityPct,
    winterWeather: clim.winterWeather,
    snowQuality: regionalSnowQuality(country, province, peakElevation),
    sunsetAzimuthNote: `冬季实测落日方位 ${cdir} ${az}°（${lat.toFixed(2)}° 球面天文模型）`,
    dailyVisitorsTypical: estVisitors,
    liftCapacityHr: 1600 * aerialCnt + 650 * carpets,
    tagline: `${mountainRange} · ${trails.length} 条实测 OSM 雪道与 ${lifts.length} 条提升设施，落差 ${peakElevation - baseElevation}m。`,
    highlights,
    dataDir: `/data/resorts/${opts.id}`,
    featuredOnMap: Boolean(opts.featured),
    winterCoverSize: 1360,
    litBy: { github: opts.github ?? 'openski-contributor' },
  };

  const shouldRegister = !opts.dryRun && !opts.outDir;
  if (shouldRegister) {
    const atlasFile =
      country === 'japan'
        ? path.join(ROOT, 'public/data/japan_atlas.json')
        : path.join(ROOT, 'public/data/china_atlas.json');
    const atlas = JSON.parse(readFileSync(atlasFile, 'utf8'));
    atlas.activeResorts = (atlas.activeResorts ?? []).filter((r) => r.id !== opts.id);
    if (Array.isArray(atlas.plannedResorts)) {
      atlas.plannedResorts = atlas.plannedResorts.filter((r) => r.id !== opts.id);
    }
    atlas.activeResorts.push(registryEntry);
    if (atlas.nationalStats) {
      atlas.nationalStats.activeLitCount = atlas.activeResorts.length;
    }
    writeFileSync(
      atlasFile,
      (country === 'japan' ? JSON.stringify(atlas, null, 2) : JSON.stringify(atlas)) + '\n'
    );
    console.log(`[4/6] Registered '${opts.id}' in ${path.relative(ROOT, atlasFile)} (no code edits required)`);
  } else {
    writeFileSync(path.join(resortDir, 'registry_entry.preview.json'), JSON.stringify(registryEntry, null, 2) + '\n');
    console.log(`[4/6] Dry-run / custom out-dir mode: wrote registry preview to ${resortDir}`);
  }

  // 7. Validate built resort with engine modules
  const engine = await createEngineModules();
  let validation;
  try {
    validation = validateSingleResort(opts.id, resortDir, engine, registryEntry);
  } finally {
    await engine.server.close();
  }
  console.log(
    `[5/6] Validation Grade=${validation.grade} | DEM=${validation.demResM}m/px | uphillRuns=${validation.uphillRuns} | ` +
      `liftsBelowGround=${validation.liftsBelowGround} | facilityInRun=${validation.facilityInRun} | horizonStitched=${validation.horizonStitched}`
  );
  if (validation.issues.length > 0) {
    for (const iss of validation.issues) console.error(`  ! ${iss}`);
    throw new Error(`Resort '${opts.id}' failed validation with Grade ${validation.grade}`);
  }

  // 8. Optional quantitative comparison against a shipped directory
  let comparison = null;
  if (opts.compareDir) {
    comparison = compareWithShipped(resortDir, path.resolve(opts.compareDir));
    console.log('[6/6] Comparison against shipped resort:');
    console.log(JSON.stringify(comparison, null, 2));
  } else {
    console.log(`[6/6] Onboarding complete for '${opts.id}' -> ${resortDir}`);
  }

  return { resortDir, registryEntry, validation, comparison };
}

export function compareWithShipped(rebuiltDir, shippedDir) {
  const rbMeta = JSON.parse(readFileSync(path.join(rebuiltDir, 'terrain_meta.json'), 'utf8'));
  const shMeta = JSON.parse(readFileSync(path.join(shippedDir, 'terrain_meta.json'), 'utf8'));

  const rbRd = JSON.parse(readFileSync(path.join(rebuiltDir, 'resort_data.json'), 'utf8'));
  const shRd = JSON.parse(readFileSync(path.join(shippedDir, 'resort_data.json'), 'utf8'));

  const rbCity = JSON.parse(readFileSync(path.join(rebuiltDir, 'city_data.json'), 'utf8'));
  const shCity = JSON.parse(readFileSync(path.join(shippedDir, 'city_data.json'), 'utf8'));

  let demRmseM = null;
  let demMaxDiffM = null;
  if (rbMeta.gridSize === shMeta.gridSize) {
    const rbHm = readFileSync(path.join(rebuiltDir, 'heightmap.bin'));
    const shHm = readFileSync(path.join(shippedDir, 'heightmap.bin'));
    const rbU16 = new Uint16Array(rbHm.buffer, rbHm.byteOffset, rbHm.byteLength / 2);
    const shU16 = new Uint16Array(shHm.buffer, shHm.byteOffset, shHm.byteLength / 2);
    let sumSq = 0;
    let maxD = 0;
    for (let i = 0; i < rbU16.length; i++) {
      const hA = rbMeta.minElev + (rbU16[i] / 65535) * (rbMeta.maxElev - rbMeta.minElev);
      const hB = shMeta.minElev + (shU16[i] / 65535) * (shMeta.maxElev - shMeta.minElev);
      const d = Math.abs(hA - hB);
      sumSq += d * d;
      if (d > maxD) maxD = d;
    }
    demRmseM = +Math.sqrt(sumSq / rbU16.length).toFixed(4);
    demMaxDiffM = +maxD.toFixed(4);
  }

  const rbRidgeVerts = readFileSync(path.join(rebuiltDir, 'ridge_mesh.bin')).readUInt32LE(4);
  const shRidgeVerts = readFileSync(path.join(shippedDir, 'ridge_mesh.bin')).readUInt32LE(4);

  const rbWc = gunzipSync(readFileSync(path.join(rebuiltDir, 'winter_cover.bin')));
  const shWc = gunzipSync(readFileSync(path.join(shippedDir, 'winter_cover.bin')));
  let wcMad = 0;
  if (rbWc.length === shWc.length) {
    let diffSum = 0;
    for (let i = 0; i < rbWc.length; i++) diffSum += Math.abs(rbWc[i] - shWc[i]);
    wcMad = +(diffSum / rbWc.length / 255).toFixed(4);
  }

  return {
    worldSize: { rebuilt: rbMeta.worldSize, shipped: shMeta.worldSize },
    gridSize: { rebuilt: rbMeta.gridSize, shipped: shMeta.gridSize },
    minElevM: { rebuilt: rbMeta.minElev, shipped: shMeta.minElev },
    maxElevM: { rebuilt: rbMeta.maxElev, shipped: shMeta.maxElev },
    demRmseM,
    demMaxDiffM,
    ridgeMeshVertices: { rebuilt: rbRidgeVerts, shipped: shRidgeVerts },
    winterCoverMeanAbsDiff: wcMad,
    trails: {
      rebuiltCount: rbRd.trails.length,
      shippedCount: shRd.trails.length,
      matchingIds: rbRd.trails.filter((t) => shRd.trails.some((s) => s.id === t.id)).length,
      peakElevation: { rebuilt: rbRd.resort.peakElevation, shipped: shRd.resort.peakElevation },
      baseElevation: { rebuilt: rbRd.resort.baseElevation, shipped: shRd.resort.baseElevation },
    },
    lifts: {
      rebuiltCount: rbRd.lifts.length,
      shippedCount: shRd.lifts.length,
      matchingIds: rbRd.lifts.filter((l) => shRd.lifts.some((s) => s.id === l.id)).length,
    },
    city: {
      buildings: { rebuilt: rbCity.buildings.length, shipped: shCity.buildings.length },
      roads: { rebuilt: rbCity.roads.length, shipped: shCity.roads.length },
      rivers: { rebuilt: rbCity.rivers.length, shipped: shCity.rivers.length },
    },
  };
}

function parseCliArgs(argv) {
  const opts = { rawDirs: [], dryRun: false, offline: false, featured: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (a === '--dry-run') {
      opts.dryRun = true;
    } else if (a === '--offline') {
      opts.offline = true;
    } else if (a === '--featured') {
      opts.featured = true;
    } else if (a === '--id') {
      opts.id = argv[++i];
    } else if (a === '--name') {
      opts.name = argv[++i];
    } else if (a === '--short-name') {
      opts.shortName = argv[++i];
    } else if (a === '--en') {
      opts.en = argv[++i];
    } else if (a === '--bbox') {
      const nums = argv[++i].split(',').map(Number);
      if (nums.length !== 4 || nums.some((v) => !Number.isFinite(v)) || nums[0] >= nums[2] || nums[1] >= nums[3]) {
        throw new Error(`Invalid --bbox '${argv[i]}': expected minLon,minLat,maxLon,maxLat`);
      }
      opts.bbox = nums;
    } else if (a === '--osm-relation') {
      opts.osmRelation = argv[++i];
    } else if (a === '--world-size') {
      opts.worldSize = Number(argv[++i]);
    } else if (a === '--grid-size') {
      opts.gridSize = Number(argv[++i]);
    } else if (a === '--country') {
      opts.country = argv[++i];
    } else if (a === '--province') {
      opts.province = argv[++i];
    } else if (a === '--prefecture') {
      opts.prefecture = argv[++i];
    } else if (a === '--region') {
      opts.region = argv[++i];
    } else if (a === '--mountain-range') {
      opts.mountainRange = argv[++i];
    } else if (a === '--github') {
      opts.github = argv[++i];
    } else if (a === '--raw-dir') {
      opts.rawDirs.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--out-dir') {
      opts.outDir = argv[++i];
    } else if (a === '--compare') {
      opts.compareDir = argv[++i];
    } else {
      throw new Error(`Unknown argument '${a}'. Pass --help for usage.`);
    }
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage:
  node scripts/add_resort.mjs --id <resort_id> --name "<Display Name>" --bbox <minLon,minLat,maxLon,maxLat> [options]
  node scripts/add_resort.mjs --id <resort_id> --name "<Display Name>" --osm-relation <relation_id> [options]

Options:
  --short-name <str>       Short map/sidebar label (defaults to --name)
  --en <str>               English resort name (defaults to --name)
  --country <china|japan>  Target atlas registry (auto-inferred from coords/id when omitted)
  --province <str>         Province / Prefecture name
  --prefecture <str>       City / County label
  --region <str>           Ski belt / macro region label
  --mountain-range <str>   Mountain range label
  --world-size <metres>    Override square inner DEM span (auto-sized from bbox/relation)
  --grid-size <513|1025>   Inner DEM grid resolution (default: 1025)
  --featured               Feature resort on national map hub
  --github <handle>        Contributor GitHub handle for LIT BY credit
  --raw-dir <dir>          Read-only cache directory for DEM tiles / OSM / climate (repeatable)
  --out-dir <dir>          Custom output resorts directory (skips modifying public/data/*_atlas.json)
  --dry-run                Build into a temporary directory without touching public/data/
  --offline                Forbid network fetches; use cached raw data only
  --compare <shipped_dir>  Compare rebuilt resort quantitatively against an existing resort folder`);
    process.exit(0);
  }
  await onboardResort(opts);
}
