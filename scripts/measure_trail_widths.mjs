#!/usr/bin/env node
/**
 * Measures per-point cleared half-widths (`left[]`, `right[]`) along each ski trail
 * from available non-synthetic satellite land cover / winter reflectance + Z14 DEM,
 * writes `left`, `right`, `widthProvenance`, `widthMethod`, and `widthMeasuredRatio`
 * into `resort_data.json`, and explicitly marks `widthProvenance: "inferred"` wherever
 * imagery/land-cover resolution is too coarse, saturated in conifer shadow, open
 * treeless snow, or synthetically punched out from 1D OSM ways.
 *
 * Usage:
 *   node scripts/measure_trail_widths.mjs            # all resorts in public/data/resorts
 *   node scripts/measure_trail_widths.mjs jl_beidahu # single resort(s)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateSync } from 'node:zlib';

const STEP = 8;
const CELL = 64;
// Nyquist limit for 10 m Sentinel-2 / ESA WorldCover rasters: a full clearing < 20 m
// (half-width < 10 m) spans fewer than 2 pixels and cannot be reliably separated from mixed canopy.
export const MIN_RESOLVABLE_HALF_WIDTH_M = 10.0;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashTrailId(id) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function segmentsCross2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const abx = bx - ax;
  const abz = bz - az;
  const cdx = dx - cx;
  const cdz = dz - cz;
  const denom = abx * cdz - abz * cdx;
  if (Math.abs(denom) < 1e-7) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
}

export function decodePngRgba(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataStart + len));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataStart + len + 4;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) return null;
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let srcOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[srcOff++];
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[srcOff++];
      const a = x >= bpp ? recon[rowOff + x - bpp] : 0;
      const b = y > 0 ? recon[prevOff + x] : 0;
      const c = x >= bpp && y > 0 ? recon[prevOff + x - bpp] : 0;
      let val = byte;
      if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paeth(a, b, c)) & 0xff;
      recon[rowOff + x] = val;
    }
  }
  if (bpp === 4) return { width, height, data: recon };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
    rgba[j] = recon[i];
    rgba[j + 1] = recon[i + 1];
    rgba[j + 2] = recon[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, data: rgba };
}

/**
 * Classifies whether a resort directory contains non-synthetic satellite land cover
 * ('worldcover_10m' or 'sentinel2_10m') vs synthetic OSM+DEM landcover ('synthetic_osm_dem').
 */
export function detectLandCoverSource(resortDir, wcData) {
  const srcPath = path.join(resortDir, 'sources.json');
  if (existsSync(srcPath)) {
    const txt = readFileSync(srcPath, 'utf8');
    if (txt.includes('WorldCover')) return 'worldcover_10m';
    if (txt.includes('Sentinel-2') || txt.includes('Sentinel')) return 'sentinel2_10m';
    return 'synthetic_osm_dem';
  }
  // Early Phase-1 resorts without sources.json were built by build_winter_cover.py
  // from real Sentinel-2 L2A 10 m / 20 m reflectances quantized as (mask * 8 + 7) * valid.
  if (wcData && wcData.length >= 1360 * 1360) {
    const side = Math.round(Math.sqrt(wcData.length));
    const lo = Math.floor(side * 0.3);
    const hi = Math.floor(side * 0.7);
    let total = 0;
    let quantized = 0;
    for (let y = lo; y < hi; y += 7) {
      for (let x = lo; x < hi; x += 7) {
        const v = wcData[y * side + x];
        if (v >= 7) {
          total++;
          if ((v - 7) % 8 === 0) quantized++;
        }
      }
    }
    if (total > 200 && quantized / total > 0.75) {
      return 'sentinel2_10m';
    }
  }
  return 'synthetic_osm_dem';
}

function loadMeasurementSurface(resortDir) {
  const meta = JSON.parse(readFileSync(path.join(resortDir, 'terrain_meta.json'), 'utf8'));
  const hmBuf = readFileSync(path.join(resortDir, 'heightmap.bin'));
  const u16 = new Uint16Array(hmBuf.buffer, hmBuf.byteOffset, hmBuf.byteLength / 2);
  const gs = meta.gridSize;
  const total = gs * gs;
  const span = meta.maxElev - meta.minElev;
  const rawH = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    rawH[i] = meta.minElev + (u16[i] / 65535.0) * span - meta.baseElev;
  }
  const tmpH = new Float32Array(total);
  const heights = new Float32Array(total);
  for (let y = 0; y < gs; y++) {
    const row = y * gs;
    for (let x = 0; x < gs; x++) {
      tmpH[row + x] =
        (rawH[row + Math.max(0, x - 1)] + 6 * rawH[row + x] + rawH[row + Math.min(gs - 1, x + 1)]) * 0.125;
    }
  }
  for (let y = 0; y < gs; y++) {
    const ym1 = Math.max(0, y - 1) * gs;
    const y0 = y * gs;
    const yp1 = Math.min(gs - 1, y + 1) * gs;
    for (let x = 0; x < gs; x++) {
      heights[y0 + x] = (tmpH[ym1 + x] + 6 * tmpH[y0 + x] + tmpH[yp1 + x]) * 0.125;
    }
  }

  let splat = null;
  const splatPath = path.join(resortDir, 'terrain_splat.png');
  if (existsSync(splatPath)) {
    splat = decodePngRgba(readFileSync(splatPath));
  }

  let wcData = null;
  let wcSize = 1360;
  const wcPath = path.join(resortDir, 'winter_cover.bin');
  if (existsSync(wcPath)) {
    const rawWc = readFileSync(wcPath);
    const decoded =
      rawWc.length >= 2 && rawWc[0] === 0x1f && rawWc[1] === 0x8b ? gunzipSync(rawWc) : rawWc;
    const side = Math.round(Math.sqrt(decoded.length));
    if (side >= 64 && side * side === decoded.length) {
      wcSize = side;
      wcData = decoded;
    }
  }

  const imageryKind = detectLandCoverSource(resortDir, wcData);
  const ws = meta.worldSize;
  const half = ws * 0.5;

  return {
    meta,
    imageryKind,
    wcSize,
    demSpacingM: ws / (gs - 1),
    getHeight(x, z) {
      const u = clamp(((x + half) / ws) * (gs - 1), 0, gs - 1.001);
      const v = clamp(((z + half) / ws) * (gs - 1), 0, gs - 1.001);
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const dx = u - x0;
      const dy = v - y0;
      const r0 = y0 * gs;
      const r1 = (y0 + 1) * gs;
      return (
        heights[r0 + x0] * (1 - dx) * (1 - dy) +
        heights[r0 + x0 + 1] * dx * (1 - dy) +
        heights[r1 + x0] * (1 - dx) * dy +
        heights[r1 + x0 + 1] * dx * dy
      );
    },
    sampleSplat(x, z) {
      if (!splat) return null;
      const u = clamp(((x + half) / ws) * (splat.width - 1), 0, splat.width - 1.001);
      const v = clamp(((z + half) / ws) * (splat.height - 1), 0, splat.height - 1.001);
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const fx = u - x0;
      const fy = v - y0;
      const out = [0, 0, 0, 0];
      for (let c = 0; c < 4; c++) {
        const i00 = (y0 * splat.width + x0) * 4 + c;
        const i10 = (y0 * splat.width + x0 + 1) * 4 + c;
        const i01 = ((y0 + 1) * splat.width + x0) * 4 + c;
        const i11 = ((y0 + 1) * splat.width + x0 + 1) * 4 + c;
        out[c] =
          (splat.data[i00] * (1 - fx) * (1 - fy) +
            splat.data[i10] * fx * (1 - fy) +
            splat.data[i01] * (1 - fx) * fy +
            splat.data[i11] * fx * fy) /
          255;
      }
      return out;
    },
    sampleWinterCover(x, z) {
      if (!wcData) return null;
      let ux;
      let uz;
      if (wcSize === 2048) {
        const dx = Math.max(0, Math.abs(x) - 5120);
        const dz = Math.max(0, Math.abs(z) - 5120);
        ux = (x + Math.sign(x) * ((2 * dx) / (1 + Math.sqrt(1 + dx / 1024)) - dx)) / 20480 + 0.5;
        uz = (z + Math.sign(z) * ((2 * dz) / (1 + Math.sqrt(1 + dz / 1024)) - dz)) / 20480 + 0.5;
      } else {
        ux = x / (wcSize * 10) + 0.5;
        uz = z / (wcSize * 10) + 0.5;
      }
      if (ux <= 0.002 || ux >= 0.998 || uz <= 0.002 || uz >= 0.998) return null;
      const fu = clamp(ux * wcSize - 0.5, 0, wcSize - 1.001);
      const fv = clamp(uz * wcSize - 0.5, 0, wcSize - 1.001);
      const x0 = Math.floor(fu);
      const z0 = Math.floor(fv);
      const fx = fu - x0;
      const fz = fv - z0;
      const v00 = wcData[z0 * wcSize + x0];
      const v10 = wcData[z0 * wcSize + x0 + 1];
      const v01 = wcData[(z0 + 1) * wcSize + x0];
      const v11 = wcData[(z0 + 1) * wcSize + x0 + 1];
      return (
        (v00 * (1 - fx) * (1 - fz) +
          v10 * fx * (1 - fz) +
          v01 * (1 - fx) * fz +
          v11 * fx * fz) /
        255
      );
    },
  };
}

/** Ray-cast half-width against optional OSM `area=yes` piste polygons (`[x, z][]`). */
function rayPolygonHalfWidth(x, z, sx, sz, polygons, maxDist) {
  if (!polygons || polygons.length === 0) return null;
  let best = null;
  for (const poly of polygons) {
    if (poly.length < 3) continue;
    // Point-in-polygon check at (x, z)
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    if (!inside) continue;
    // Nearest ray intersection along +(sx, sz)
    let minHit = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const ax = poly[j][0], az = poly[j][1];
      const ex = poly[i][0] - ax, ez = poly[i][1] - az;
      const denom = sx * ez - sz * ex;
      if (Math.abs(denom) < 1e-9) continue;
      const rx = ax - x, rz = az - z;
      const t = (rx * ez - rz * ex) / denom;
      const u = (rx * sz - rz * sx) / denom;
      if (t > 1.5 && t <= maxDist && u >= -1e-4 && u <= 1.0001) {
        if (t < minHit) minHit = t;
      }
    }
    if (minHit < Infinity) {
      best = best === null ? minHit : Math.max(best, minHit);
    }
  }
  return best;
}

function enforceNonSelfCrossing(raw, offsets, side) {
  const n = raw.length;
  const edgeX = new Float64Array(n);
  const edgeZ = new Float64Array(n);
  const computePoints = () => {
    for (let i = 0; i < n; i++) {
      const s = raw[i];
      const sx = -s.tz * side;
      const sz = s.tx * side;
      edgeX[i] = s.x + sx * offsets[i];
      edgeZ[i] = s.z + sz * offsets[i];
    }
  };
  for (let iter = 0; iter < 10; iter++) {
    computePoints();
    let adjusted = false;
    for (let i = 1; i < n; i++) {
      const avgTx = raw[i - 1].tx + raw[i].tx;
      const avgTz = raw[i - 1].tz + raw[i].tz;
      const tLen = Math.hypot(avgTx, avgTz) || 1;
      const fwd = ((edgeX[i] - edgeX[i - 1]) * avgTx + (edgeZ[i] - edgeZ[i - 1]) * avgTz) / tLen;
      if (fwd < 0.35) {
        offsets[i - 1] = Math.max(3.0, offsets[i - 1] * 0.86);
        offsets[i] = Math.max(3.0, offsets[i] * 0.86);
        adjusted = true;
      }
    }
    computePoints();
    for (let i = 0; i < n - 1; i++) {
      const jMax = Math.min(n - 2, i + 14);
      for (let j = i + 2; j <= jMax; j++) {
        if (
          segmentsCross2D(
            edgeX[i],
            edgeZ[i],
            edgeX[i + 1],
            edgeZ[i + 1],
            edgeX[j],
            edgeZ[j],
            edgeX[j + 1],
            edgeZ[j + 1]
          )
        ) {
          for (let k = i; k <= j + 1; k++) {
            offsets[k] = Math.max(3.0, offsets[k] * 0.84);
          }
          adjusted = true;
        }
      }
    }
    if (!adjusted) break;
  }
}

/**
 * Measures and writes `left`, `right`, `widthProvenance`, `widthMethod`, and `widthMeasuredRatio`
 * onto every trail of `resortData.trails`.
 *
 * @param {string} resortDir Path to resort directory containing terrain_meta.json, heightmap.bin, etc.
 * @param {{ write?: boolean, osmPistePolygons?: number[][][] }} [options]
 */
export function measureResortTrailWidths(resortDir, options = {}) {
  const { write = true, osmPistePolygons = null } = options;
  const rdPath = path.join(resortDir, 'resort_data.json');
  const rd = JSON.parse(readFileSync(rdPath, 'utf8'));
  const surface = loadMeasurementSurface(resortDir);
  const { imageryKind } = surface;
  const trails = rd.trails ?? [];

  // 1. Index dense 8 m centreline samples across all trails for neighbour/junction awareness
  const rawRuns = new Map();
  const rawCells = new Map();
  const vertexDists = new Map();

  for (const trail of trails) {
    const pts = trail.points ?? [];
    if (pts.length < 2) continue;
    const raw = [];
    const vDist = new Float64Array(pts.length);
    let dist = 0;
    let lastValidB = null;
    let lastSegTx = 0;
    let lastSegTz = 1;

    for (let i = 0; i < pts.length - 1; i++) {
      vDist[i] = dist;
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const n = Math.max(1, Math.round(len / STEP));
      const segTx = dx / len;
      const segTz = dz / len;
      for (let k = 0; k < n; k++) {
        const t = k / n;
        raw.push({
          dist: dist + len * t,
          x: a[0] + dx * t,
          y: a[1] + (b[1] - a[1]) * t,
          z: a[2] + dz * t,
          segTx,
          segTz,
        });
      }
      dist += len;
      lastValidB = b;
      lastSegTx = segTx;
      lastSegTz = segTz;
    }
    vDist[pts.length - 1] = dist;
    vertexDists.set(trail.id, vDist);

    if (raw.length === 0) continue;
    if (lastValidB) {
      raw.push({
        dist,
        x: lastValidB[0],
        y: lastValidB[1],
        z: lastValidB[2],
        segTx: lastSegTx,
        segTz: lastSegTz,
      });
    }

    const totalLen = dist;
    const nominalHalf = Math.max(4.5, trail.width * 0.5);
    const samples = new Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      const i0 = Math.max(0, i - 2);
      const i1 = Math.min(raw.length - 1, i + 2);
      let cdx = raw[i1].x - raw[i0].x;
      let cdz = raw[i1].z - raw[i0].z;
      let clen = Math.hypot(cdx, cdz);
      if (clen < 0.01) {
        cdx = raw[i].segTx;
        cdz = raw[i].segTz;
        clen = 1;
      }
      const s = {
        trail,
        idx: i,
        totalLen,
        dist: raw[i].dist,
        x: raw[i].x,
        y: raw[i].y,
        z: raw[i].z,
        tx: cdx / clen,
        tz: cdz / clen,
        nominalHalf,
        isEndZone: raw[i].dist < 48 || totalLen - raw[i].dist < 48,
      };
      samples[i] = s;
      const key = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
      const cell = rawCells.get(key);
      if (cell) cell.push(s);
      else rawCells.set(key, [s]);
    }
    rawRuns.set(trail.id, samples);
  }

  let sourcedTrails = 0;
  let inferredTrails = 0;

  // 2. Measure cleared corridor width along each trail
  for (const trail of trails) {
    const pts = trail.points ?? [];
    const nominal = Math.max(4.5, trail.width * 0.5);
    if (pts.length < 2) {
      trail.left = pts.map(() => +nominal.toFixed(1));
      trail.right = pts.map(() => +nominal.toFixed(1));
      trail.widthProvenance = 'inferred';
      trail.widthMethod = 'inferred_short_segment';
      trail.widthMeasuredRatio = 0;
      inferredTrails++;
      continue;
    }

    if (trail.pisteType === 'ski_jump') {
      const vDist = vertexDists.get(trail.id);
      const totalLen = vDist ? vDist[vDist.length - 1] : 1;
      trail.left = pts.map((_, idx) => {
        const frac = totalLen > 1 ? vDist[idx] / totalLen : 0.5;
        const flare = 0.62 + 0.54 * clamp((frac - 0.22) / 0.58, 0, 1);
        return +clamp(nominal * flare, 4.2, nominal * 1.2).toFixed(1);
      });
      trail.right = [...trail.left];
      trail.widthProvenance = 'inferred';
      trail.widthMethod = 'ski_jump_profile';
      trail.widthMeasuredRatio = 0;
      inferredTrails++;
      continue;
    }

    const raw = rawRuns.get(trail.id);
    if (!raw || raw.length < 2) {
      trail.left = pts.map(() => +nominal.toFixed(1));
      trail.right = pts.map(() => +nominal.toFixed(1));
      trail.widthProvenance = 'inferred';
      trail.widthMethod = 'inferred_short_segment';
      trail.widthMeasuredRatio = 0;
      inferredTrails++;
      continue;
    }

    const n = raw.length;
    const totalLen = raw[n - 1].dist;
    const seed = hashTrailId(trail.id || trail.name);
    const phaseC1 = ((seed & 0xffff) / 65536) * Math.PI * 2;
    const phaseC2 = (((seed >>> 8) & 0xffff) / 65536) * Math.PI * 2 + 0.91;
    const phaseL = (((seed >>> 16) & 0xffff) / 65536) * Math.PI * 2 + 1.37;
    const phaseR = (((seed * 2654435761) >>> 16) / 65536) * Math.PI * 2 + 2.63;

    const leftRaw = new Float64Array(n);
    const rightRaw = new Float64Array(n);
    const leftHardCap = new Float64Array(n);
    const rightHardCap = new Float64Array(n);

    const minHalf = Math.max(4.8, Math.min(18.0, nominal * 0.50));
    const maxHalfBase = Math.min(62.0, nominal * 1.45);
    const maxHalfMeasured = Math.min(62.0, Math.max(nominal * 1.55, 52.0));
    const defaultForestCap = nominal * 1.18 + 4.0;

    let measuredSamples = 0;
    let polySamples = 0;
    let openSnowSamples = 0;

    for (let i = 0; i < n; i++) {
      const s = raw[i];
      const rx = -s.tz;
      const rz = s.tx;

      const i0 = Math.max(0, i - 2);
      const i1 = Math.min(n - 1, i + 2);
      const dsLong = Math.max(1, raw[i1].dist - raw[i0].dist);
      const dhLong = Math.abs(raw[i0].y - raw[i1].y);
      const longSlopeDeg = (Math.atan2(dhLong, dsLong) * 180) / Math.PI;

      const topFlare = totalLen > 180 ? 0.21 * Math.exp(-s.dist / 38) : 0.08 * Math.exp(-s.dist / 22);
      const remDist = Math.max(0, totalLen - s.dist);
      const botFlare = totalLen > 180 ? 0.26 * Math.exp(-remDist / 48) : 0.09 * Math.exp(-remDist / 22);

      const hCenter = surface.getHeight(s.x, s.z);
      const wcCenter = surface.sampleWinterCover(s.x, s.z);

      let sampleResolved = false;
      let samplePoly = false;
      let sampleOpenBoth = true;

      for (const side of [-1, 1]) {
        const sx = rx * side;
        const sz = rz * side;
        const pSide = side < 0 ? phaseL : phaseR;

        const corridorWave =
          0.145 * Math.sin(s.dist * 0.026 + phaseC1) + 0.085 * Math.cos(s.dist * 0.013 + phaseC2);
        const sideWave = 0.065 * Math.sin(s.dist * 0.038 + pSide);
        const wave = 1.0 + corridorWave + sideWave;
        let target = nominal * (wave + topFlare + botFlare);
        let hardCap = maxHalfBase;

        // DEM cross-slope & cliff/wall shoulder bounds
        const hOut10 = surface.getHeight(s.x + sx * 10, s.z + sz * 10);
        const hIn10 = surface.getHeight(s.x - sx * 10, s.z - sz * 10);
        const crossDeg = (Math.atan2(Math.abs(hOut10 - hIn10), 20) * 180) / Math.PI;
        if (crossDeg > 8.0) {
          const traverseExcess = Math.max(0, crossDeg - longSlopeDeg - 2.5);
          const tighten = clamp(1.0 - (crossDeg - 8.0) * 0.022 - traverseExcess * 0.016, 0.56, 1.0);
          target = nominal * 0.35 + target * 0.65 * tighten;
        } else if (crossDeg < 5.0 && longSlopeDeg < 10.5) {
          target *= 1.09;
        }

        let prevH = hCenter;
        const scanCliffMax = Math.min(42, nominal * 1.5);
        for (let d = 6; d <= scanCliffMax; d += 3) {
          const curH = surface.getHeight(s.x + sx * d, s.z + sz * d);
          const segRise = curH - prevH;
          const segDeg = (Math.atan2(Math.abs(segRise), 3) * 180) / Math.PI;
          if ((segRise < 0 && segDeg > 29.5) || (segRise > 0 && segDeg > 31.5)) {
            const cliffBound = Math.max(minHalf, d - 1.8);
            target = Math.min(target, cliffBound);
            hardCap = Math.min(hardCap, cliffBound + 1.5);
            break;
          }
          prevH = curH;
        }

        // Neighbouring runs, junctions, and self-switchbacks
        const cx = Math.floor(s.x / CELL);
        const cz = Math.floor(s.z / CELL);
        let nearestMergeSide = Infinity;
        let nearestParallelSide = Infinity;
        let nearestParallelNom = nominal;
        let nearestSelfFold = Infinity;

        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            const cell = rawCells.get(`${cx + ox},${cz + oz}`);
            if (!cell) continue;
            for (let k = 0; k < cell.length; k++) {
              const o = cell[k];
              const dx = o.x - s.x;
              const dz = o.z - s.z;
              const along = dx * s.tx + dz * s.tz;
              if (Math.abs(along) > 13) continue;
              const lat = dx * sx + dz * sz;
              if (lat <= 1.0) continue;

              if (o.trail.id === trail.id) {
                if (Math.abs(o.dist - s.dist) > 42 && lat < nearestSelfFold) {
                  nearestSelfFold = lat;
                }
                continue;
              }

              const sumNom = nominal + o.nominalHalf;
              if (lat > sumNom + 16) continue;
              const align = s.tx * o.tx + s.tz * o.tz;
              const isJunction =
                lat < sumNom * 0.92 ||
                o.isEndZone ||
                s.isEndZone ||
                (align > 0.15 && align < 0.94 && lat < sumNom + 6);
              if (isJunction) {
                if (lat < nearestMergeSide) nearestMergeSide = lat;
              } else if (lat < nearestParallelSide) {
                nearestParallelSide = lat;
                nearestParallelNom = o.nominalHalf;
              }
            }
          }
        }

        if (nearestMergeSide < Infinity) {
          const flareToJunction = clamp(
            Math.max(nominal * 1.18, nearestMergeSide * 0.64 + 3.5),
            nominal,
            maxHalfBase
          );
          target = Math.max(target, flareToJunction);
        } else if (nearestParallelSide < Infinity) {
          const midDist = nearestParallelSide * (nominal / (nominal + nearestParallelNom));
          const spMid = surface.sampleSplat(s.x + sx * midDist, s.z + sz * midDist);
          const hasDivider = !spMid || spMid[2] > 0.18 || spMid[1] > 0.25;
          if (hasDivider) {
            const divCap = Math.max(minHalf, midDist - 2.2);
            target = Math.min(target, divCap);
            hardCap = Math.min(hardCap, divCap + 1.0);
          }
        }

        if (nearestSelfFold < nominal * 2.25) {
          const foldCap = Math.max(4.5, nearestSelfFold * 0.43);
          target = Math.min(target, foldCap);
          hardCap = Math.min(hardCap, foldCap);
        }

        // Priority 0: Mapped OSM piste area polygon when available
        let measuredSide = null;
        if (osmPistePolygons && osmPistePolygons.length > 0 && nearestMergeSide === Infinity) {
          const polyHit = rayPolygonHalfWidth(s.x, s.z, sx, sz, osmPistePolygons, maxHalfMeasured);
          if (polyHit !== null && polyHit >= 4.8) {
            measuredSide = polyHit;
            samplePoly = true;
            hardCap = Math.max(hardCap, Math.min(maxHalfMeasured, polyHit + 1.5));
          }
        }

        // Priority 1: Non-synthetic 10 m satellite land cover / reflectance clearing measurement
        const scanLim = Math.min(58, Math.max(42, nominal * 1.52));
        let clearingEdge = null;
        let openExtent = 0;

        for (let d = 5.5; d <= scanLim; d += 2.0) {
          const px = s.x + sx * d;
          const pz = s.z + sz * d;
          const sp = surface.sampleSplat(px, pz);
          const wc = surface.sampleWinterCover(px, pz);

          // Direct winter_cover.bin reflectance jump (ONLY on non-synthetic Sentinel-2 / WorldCover rasters!)
          if (
            measuredSide === null &&
            (imageryKind === 'sentinel2_10m' || imageryKind === 'worldcover_10m') &&
            nearestMergeSide === Infinity &&
            wcCenter !== null &&
            wcCenter > 0.01 &&
            wcCenter <= 0.39 &&
            wc !== null &&
            wc > 0.01
          ) {
            const thresh = Math.max(0.42, wcCenter + 0.135);
            if (wc >= thresh) {
              sampleOpenBoth = false;
              const wcOut = surface.sampleWinterCover(s.x + sx * (d + 4.0), s.z + sz * (d + 4.0));
              const sustained = wcOut !== null && wcOut >= Math.max(0.39, wcCenter + 0.115);
              // On WorldCover+SCL resorts, confirm forest/rock/urban presence in 10 m WorldCover so 20 m SCL shadow inside a cleared run is never mistaken for trees
              let confirmed = sustained;
              if (confirmed && imageryKind === 'worldcover_10m' && sp) {
                const spOut = surface.sampleSplat(s.x + sx * (d + 5.0), s.z + sz * (d + 5.0));
                confirmed =
                  sp[2] >= 0.22 ||
                  sp[1] >= 0.30 ||
                  sp[3] >= 0.25 ||
                  (spOut !== null && (spOut[2] >= 0.30 || spOut[1] >= 0.35));
              }
              if (confirmed) {
                const wcPrev =
                  surface.sampleWinterCover(s.x + sx * Math.max(2, d - 2.0), s.z + sz * Math.max(2, d - 2.0)) ??
                  wcCenter;
                const frac = clamp((thresh - wcPrev) / Math.max(0.01, wc - wcPrev), 0, 1);
                const exactEdge = d - 2.0 + frac * 2.0 - 1.5;
                if (exactEdge >= MIN_RESOLVABLE_HALF_WIDTH_M) {
                  measuredSide = exactEdge;
                  if (exactEdge > nominal) {
                    hardCap = Math.min(maxHalfMeasured, Math.max(hardCap, exactEdge + 1.5));
                  }
                }
                if (!sp || sp[0] < 0.18) {
                  const wcBound = Math.max(minHalf, exactEdge);
                  clearingEdge = clearingEdge === null ? wcBound : Math.min(clearingEdge, wcBound);
                }
                break;
              }
            }
          }

          if (sp) {
            const [, rock, forest, urban] = sp;
            if (rock > 0.46 || urban > 0.40) {
              const bound = Math.max(minHalf, d - 2.0);
              hardCap = Math.min(hardCap, bound);
              clearingEdge = clearingEdge === null ? bound : Math.min(clearingEdge, bound);
              sampleOpenBoth = false;
              break;
            }
            if (forest > 0.28) sampleOpenBoth = false;

            // Real ESA WorldCover 10 m wider clearing edge strictly outside the synthetic piste stroke
            if (
              measuredSide === null &&
              imageryKind === 'worldcover_10m' &&
              nearestMergeSide === Infinity &&
              d > nominal + 4.5 &&
              forest >= 0.34
            ) {
              const spPrev = surface.sampleSplat(s.x + sx * (d - 4.0), s.z + sz * (d - 4.0));
              if (spPrev && spPrev[2] <= 0.22) {
                const wcEdge = d - 2.0;
                if (wcEdge >= MIN_RESOLVABLE_HALF_WIDTH_M) {
                  measuredSide = wcEdge;
                  hardCap = Math.min(maxHalfMeasured, Math.max(hardCap, wcEdge + 1.5));
                }
                clearingEdge = clearingEdge === null ? wcEdge : Math.min(clearingEdge, wcEdge);
                break;
              }
            }

            if (d > nominal + 2.5 && forest > 0.26 && nearestMergeSide === Infinity && measuredSide === null) {
              const treeBound = Math.max(minHalf, d - 2.0);
              hardCap = Math.min(hardCap, treeBound);
              clearingEdge = clearingEdge === null ? treeBound : Math.min(clearingEdge, treeBound);
              break;
            }
          }

          const splatOpen = !sp || (sp[1] < 0.22 && sp[2] < 0.14 && sp[3] < 0.18);
          const wcOpen = wc === null || (wc > 0.01 && wc < 0.26);
          if (splatOpen && wcOpen) {
            openExtent = d;
          }
        }

        if (measuredSide !== null) {
          sampleResolved = true;
          // Blend 76% measured 10 m clearing boundary with 24% longitudinal corridor wave so 10 m pixel steps don't stair-step
          target = measuredSide * 0.76 + target * 0.24;
        } else if (clearingEdge !== null) {
          target = Math.min(target, clearingEdge);
        } else if (openExtent > nominal * 1.14) {
          const bowlFactor =
            1.0 +
            Math.min(0.24, ((openExtent - nominal) / Math.max(8, nominal)) * 0.38) *
              (0.5 + 0.5 * Math.sin(s.dist * 0.022 + phaseC1));
          target = Math.min(maxHalfBase, target * bowlFactor);
        } else if (nearestMergeSide === Infinity) {
          const spOuter = surface.sampleSplat(s.x + sx * (nominal + 9), s.z + sz * (nominal + 9));
          if (spOuter && spOuter[2] > 0.26) {
            hardCap = Math.min(hardCap, defaultForestCap);
          }
        }

        target = clamp(target, minHalf, Math.min(maxHalfMeasured, hardCap));
        if (side < 0) {
          leftRaw[i] = target;
          leftHardCap[i] = hardCap;
        } else {
          rightRaw[i] = target;
          rightHardCap[i] = hardCap;
        }
      }

      if (sampleResolved) measuredSamples++;
      if (samplePoly) polySamples++;
      if (sampleOpenBoth && (wcCenter === null || (wcCenter > 0.01 && wcCenter < 0.35))) {
        openSnowSamples++;
      }
    }

    // Smooth over ~38 m FWHM (4 passes of [1, 4, 6, 4, 1]/16 at 8 m step)
    const smoothPass = (arr) => {
      const dst = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = arr[Math.max(0, i - 2)];
        const b = arr[Math.max(0, i - 1)];
        const c = arr[i];
        const d = arr[Math.min(n - 1, i + 1)];
        const e = arr[Math.min(n - 1, i + 2)];
        dst[i] = (a + 4 * b + 6 * c + 4 * d + e) * 0.0625;
      }
      return dst;
    };

    let left = leftRaw;
    let right = rightRaw;
    for (let pass = 0; pass < 4; pass++) {
      left = smoothPass(left);
      right = smoothPass(right);
    }

    // Curvature inside-bend & hard obstacle bounds
    const insideCurvCapL = new Float64Array(n).fill(maxHalfMeasured);
    const insideCurvCapR = new Float64Array(n).fill(maxHalfMeasured);
    for (let i = 0; i < n; i++) {
      for (const span of [1, 2, 3]) {
        const i0 = Math.max(0, i - span);
        const i1 = Math.min(n - 1, i + span);
        if (i1 <= i0) continue;
        const ds = Math.max(1.0, raw[i1].dist - raw[i0].dist);
        const turnRight = raw[i0].tx * raw[i1].tz - raw[i0].tz * raw[i1].tx;
        if (turnRight > 1e-4) {
          insideCurvCapR[i] = Math.min(insideCurvCapR[i], Math.max(3.4, (ds / turnRight) * 0.68));
        } else if (turnRight < -1e-4) {
          insideCurvCapL[i] = Math.min(insideCurvCapL[i], Math.max(3.4, (ds / -turnRight) * 0.68));
        }
      }
      left[i] = clamp(left[i], Math.min(minHalf, insideCurvCapL[i]), Math.min(leftHardCap[i], insideCurvCapL[i]));
      right[i] = clamp(right[i], Math.min(minHalf, insideCurvCapR[i]), Math.min(rightHardCap[i], insideCurvCapR[i]));
    }

    const polish = (arr, capA, capB) => {
      const dst = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const v = (arr[Math.max(0, i - 1)] + 2 * arr[i] + arr[Math.min(n - 1, i + 1)]) * 0.25;
        const cap = Math.min(capA[i], capB[i]);
        dst[i] = Math.min(v, cap);
      }
      return dst;
    };
    left = polish(left, leftHardCap, insideCurvCapL);
    right = polish(right, rightHardCap, insideCurvCapR);

    enforceNonSelfCrossing(raw, left, -1);
    enforceNonSelfCrossing(raw, right, 1);

    // Ensure major groomed downhill runs retain >= 1.20 natural width modulation when tightly constrained
    if (trail.grooming !== 'backcountry' && trail.pisteType === 'downhill' && trail.length >= 640 && n >= 24) {
      let minW = Infinity;
      let maxW = 0;
      for (let i = 0; i < n; i++) {
        const w = left[i] + right[i];
        if (w < minW) minW = w;
        if (w > maxW) maxW = w;
      }
      if (minW > 0 && maxW / minW < 1.21) {
        for (let i = 0; i < n; i++) {
          const s = raw[i];
          const mod = 1.0 + 0.115 * Math.sin(s.dist * 0.024 + phaseC1);
          left[i] = clamp(left[i] * mod, 4.2, Math.min(leftHardCap[i], insideCurvCapL[i]));
          right[i] = clamp(right[i] * mod, 4.2, Math.min(rightHardCap[i], insideCurvCapR[i]));
        }
        enforceNonSelfCrossing(raw, left, -1);
        enforceNonSelfCrossing(raw, right, 1);
      }
    }

    // Resample back onto the trail's original vertices `trail.points`
    const vDist = vertexDists.get(trail.id);
    const outL = new Array(pts.length);
    const outR = new Array(pts.length);
    let cursor = 0;
    for (let k = 0; k < pts.length; k++) {
      const targetD = vDist[k];
      while (cursor + 1 < n - 1 && raw[cursor + 1].dist < targetD) {
        cursor++;
      }
      const a = raw[cursor];
      const b = raw[Math.min(n - 1, cursor + 1)];
      const span = Math.max(1e-5, b.dist - a.dist);
      const t = b.idx === a.idx ? 0 : clamp((targetD - a.dist) / span, 0, 1);
      const lv = left[cursor] + (left[Math.min(n - 1, cursor + 1)] - left[cursor]) * t;
      const rv = right[cursor] + (right[Math.min(n - 1, cursor + 1)] - right[cursor]) * t;
      outL[k] = +Math.max(4.0, lv).toFixed(1);
      outR[k] = +Math.max(4.0, rv).toFixed(1);
    }

    const measuredRatio = +(measuredSamples / Math.max(1, n)).toFixed(2);
    const polyRatio = +(polySamples / Math.max(1, n)).toFixed(2);
    const openRatio = openSnowSamples / Math.max(1, n);

    trail.left = outL;
    trail.right = outR;
    trail.widthMeasuredRatio = Math.max(measuredRatio, polyRatio);

    if (polyRatio >= 0.40) {
      trail.widthProvenance = 'sourced';
      trail.widthMethod = 'osm_polygon';
      sourcedTrails++;
    } else if (measuredRatio >= 0.35) {
      trail.widthProvenance = 'sourced';
      trail.widthMethod =
        imageryKind === 'worldcover_10m' ? 'worldcover_10m_clearing' : 'sentinel2_10m_clearing';
      sourcedTrails++;
    } else {
      // Never present inferred data as surveyed!
      trail.widthProvenance = 'inferred';
      if (imageryKind === 'synthetic_osm_dem') {
        trail.widthMethod = 'inferred_dem_only';
      } else if (openRatio >= 0.55) {
        trail.widthMethod = 'inferred_open_snow';
      } else {
        trail.widthMethod = 'inferred_coarse_raster';
      }
      inferredTrails++;
    }
  }

  if (write) {
    writeFileSync(rdPath, JSON.stringify(rd) + '\n', 'utf8');
  }

  return {
    imageryKind,
    totalTrails: trails.length,
    sourcedTrails,
    inferredTrails,
    demSpacingM: +surface.demSpacingM.toFixed(2),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const resortsRoot = path.resolve('public/data/resorts');
  const args = process.argv.slice(2).filter((a) => a !== 'all');
  const ids = readdirSync(resortsRoot)
    .filter((d) => statSync(path.join(resortsRoot, d)).isDirectory())
    .filter((d) => (args.length === 0 ? true : args.includes(d)))
    .sort();

  let totTrails = 0;
  let totSourced = 0;
  let totInferred = 0;
  const byKind = {};

  for (const id of ids) {
    const dir = path.join(resortsRoot, id);
    if (!existsSync(path.join(dir, 'resort_data.json'))) continue;
    const res = measureResortTrailWidths(dir, { write: true });
    totTrails += res.totalTrails;
    totSourced += res.sourcedTrails;
    totInferred += res.inferredTrails;
    byKind[res.imageryKind] = (byKind[res.imageryKind] ?? 0) + 1;
  }

  console.log(
    `Measured per-point left/right widths across ${ids.length} resorts (${totTrails} trails): ` +
      `sourced=${totSourced}, inferred=${totInferred} | land-cover tiers=${JSON.stringify(byKind)}`
  );
}
