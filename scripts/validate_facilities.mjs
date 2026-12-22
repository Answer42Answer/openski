#!/usr/bin/env node
/**
 * Validates PisteEdges, regional fencing_profiles.json, FacilityRules / NetPlanner,
 * NightLighting, and per-resort facilities.json across all resorts in public/data/resorts/<id>/.
 *
 * Reports per resort:
 *  - Regional fencing profile & provenance (rider-reported / inferred, never surveyed)
 *  - Target band (min–max %) vs actual fenced share (%) overall, Left side %, Right side %, Raw edge %
 *  - B-net / A-net / C-net lengths (m), net-mounted discs & SLOW banners, orange pads, floodlights
 *  - Run crossings & inside-run placements (must be 0)
 *
 * Fails if:
 *  - Any resort misses its profile target range by > 5 percentage points
 *  - Any net crosses a run or any facility placement stands inside any run
 *  - Any GB/T 43701-2024 B-net/A-net geometry or schema invariant is violated
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as offlineServer } from 'node:http';
import path from 'node:path';
import { gunzipSync, inflateSync } from 'node:zlib';
import { createServer } from 'vite';

const VALID_REASONS = new Set([
  'run-edge',
  'dropoff',
  'steep-side',
  'outside-bend',
  'tower',
  'building',
  'merge',
  'queue',
  'carpet',
  'closure',
]);
const VALID_PROVENANCE = new Set(['surveyed', 'sourced', 'rider-reported', 'inferred']);
const VALID_FENCING_PROVENANCE = new Set(['rider-reported', 'inferred']);

/** Minimal pure-Node 8-bit RGB/RGBA PNG decoder using built-in zlib.inflateSync */
function decodePngRgba(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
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

function segmentsCross2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const abx = bx - ax;
  const abz = bz - az;
  const cdx = dx - cx;
  const cdz = dz - cz;
  const denom = abx * cdz - abz * cdx;
  if (Math.abs(denom) < 1e-8) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t >= 0.0 && t <= 1.0 && u >= 0.0 && u <= 1.0;
}

function buildTrailCrossGrid(trails) {
  const cellSize = 48;
  const cells = new Map();
  for (const tr of trails) {
    const pts = tr.points;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0];
      const az = pts[i - 1][2];
      const bx = pts[i][0];
      const bz = pts[i][2];
      if (Math.hypot(bx - ax, bz - az) < 0.05) continue;
      const seg = { trail: tr.name, ax, az, bx, bz };
      const minX = Math.floor(Math.min(ax, bx) / cellSize);
      const maxX = Math.floor(Math.max(ax, bx) / cellSize);
      const minZ = Math.floor(Math.min(az, bz) / cellSize);
      const maxZ = Math.floor(Math.max(az, bz) / cellSize);
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const k = cx * 65536 + cz;
          let list = cells.get(k);
          if (!list) {
            list = [];
            cells.set(k, list);
          }
          list.push(seg);
        }
      }
    }
  }
  return (ax, az, bx, bz) => {
    const minX = Math.floor(Math.min(ax, bx) / cellSize);
    const maxX = Math.floor(Math.max(ax, bx) / cellSize);
    const minZ = Math.floor(Math.min(az, bz) / cellSize);
    const maxZ = Math.floor(Math.max(az, bz) / cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const list = cells.get(cx * 65536 + cz);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (segmentsCross2D(ax, az, bx, bz, s.ax, s.az, s.bx, s.bz)) return s.trail;
        }
      }
    }
    return null;
  };
}

function loadResortTerrain(resortDir) {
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
      tmpH[row + x] = (rawH[row + Math.max(0, x - 1)] + 6 * rawH[row + x] + rawH[row + Math.min(gs - 1, x + 1)]) * 0.125;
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

  const ws = meta.worldSize;
  const half = ws * 0.5;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  return {
    meta,
    baseElev: meta.baseElev,
    valleyBuildingMaxElev: meta.valleyBuildingMaxElev,
    originLat: meta.originLat,
    originLon: meta.originLon,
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
    sampleSplat: splat
      ? (x, z) => {
          const px = Math.floor(clamp(((x + half) / ws) * (splat.width - 1), 0, splat.width - 1));
          const py = Math.floor(clamp(((z + half) / ws) * (splat.height - 1), 0, splat.height - 1));
          const idx = (py * splat.width + px) * 4;
          return [
            splat.data[idx] / 255,
            splat.data[idx + 1] / 255,
            splat.data[idx + 2] / 255,
            splat.data[idx + 3] / 255,
          ];
        }
      : undefined,
    sampleWinterCover: wcData
      ? (x, z) => {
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
          const px = Math.min(wcSize - 1, Math.max(0, Math.floor(ux * wcSize)));
          const pz = Math.min(wcSize - 1, Math.max(0, Math.floor(uz * wcSize)));
          return wcData[pz * wcSize + px] / 255;
        }
      : undefined,
  };
}

function validateFencingProfilesData() {
  const errors = [];
  const data = JSON.parse(readFileSync(path.resolve('src/engine/fencing_profiles.json'), 'utf8'));
  if (data.version !== 1) errors.push('fencing_profiles.json version must be 1');
  for (const pid of ['xinjiang', 'songhuahu', 'mainland_other', 'japan']) {
    const p = data.profiles?.[pid];
    if (!p) {
      errors.push(`fencing_profiles.json missing profile '${pid}'`);
      continue;
    }
    if (!VALID_FENCING_PROVENANCE.has(p.provenance)) {
      errors.push(`fencing_profiles.json profile '${pid}' provenance '${p.provenance}' must be rider-reported or inferred (never surveyed)`);
    }
    if (!(p.targetMinPct >= 0 && p.targetMaxPct <= 100 && p.targetMinPct < p.targetMaxPct)) {
      errors.push(`fencing_profiles.json profile '${pid}' invalid target band`);
    }
  }
  const hw = data.hardware;
  if (!hw || hw.bNet.overlapM < 1.5) errors.push('fencing_profiles.json bNet.overlapM must be >= 1.5 m');
  if (!hw || hw.bNet.netHeightAboveSnowM < 2.0) errors.push('fencing_profiles.json bNet.netHeightAboveSnowM must be >= 2.0 m');
  if (!hw || hw.bNet.bottomGapM < 0.02 || hw.bNet.bottomGapM > 0.05) errors.push('fencing_profiles.json bNet.bottomGapM must be 2–5 cm');
  if (!hw || hw.aNet.heightAboveSnowM < 2.5) errors.push('fencing_profiles.json aNet.heightAboveSnowM must be >= 2.5 m');
  if (!hw || hw.aNet.behindBNetM < 1.4 || hw.aNet.behindBNetM > 1.6) errors.push('fencing_profiles.json aNet.behindBNetM must be ~1.5 m');
  return errors;
}

function validateFacilitiesJsonSchema(resortId, rawText, fac, trails) {
  const errors = [];
  if (fac.version !== 1) errors.push(`${resortId}: facilities.json version must be 1`);
  if (fac.resortId !== resortId) errors.push(`${resortId}: facilities.json resortId '${fac.resortId}' != '${resortId}'`);
  if (!VALID_PROVENANCE.has(fac.provenance)) errors.push(`${resortId}: invalid provenance '${fac.provenance}'`);
  if (!Array.isArray(fac.sources)) {
    errors.push(`${resortId}: sources must be an array`);
  } else if (fac.provenance !== 'inferred' && fac.sources.length === 0) {
    errors.push(`${resortId}: non-inferred facilities.json must list verifiable sources`);
  } else {
    for (const s of fac.sources) {
      if (!s.title || typeof s.url !== 'string' || !/^https?:\/\/\S+/.test(s.url)) {
        errors.push(`${resortId}: invalid source entry ${JSON.stringify(s)}`);
      }
    }
  }

  // Never cite Koktokay's ambiguous "5000" net quantity as metres
  if (resortId === 'koktokay' && /\b5,?000\s*(?:m\b|米|metres|meters)/i.test(rawText)) {
    errors.push(`${resortId}: must not cite ambiguous net quantity '5000' as metres`);
  }

  const matchKey = (k) => {
    const lk = String(k).trim().toLowerCase();
    return trails.some(
      (t) =>
        t.id.toLowerCase() === lk ||
        t.name.trim().toLowerCase() === lk ||
        t.en.trim().toLowerCase() === lk ||
        (t.osmWays ? t.osmWays.some((w) => String(w) === lk || `tr_${w}` === lk) : false)
    );
  };

  if (fac.fencing) {
    if (fac.fencing.provenance && !VALID_FENCING_PROVENANCE.has(fac.fencing.provenance)) {
      errors.push(`${resortId}: fencing.provenance '${fac.fencing.provenance}' must be 'rider-reported' or 'inferred', never 'surveyed'`);
    }
    for (const ov of fac.fencing.runOverrides ?? []) {
      if (!matchKey(ov.trail)) errors.push(`${resortId}: fencing.runOverrides trail '${ov.trail}' not found in resort_data.json`);
      if (ov.provenance && !VALID_FENCING_PROVENANCE.has(ov.provenance)) {
        errors.push(`${resortId}: fencing.runOverrides provenance '${ov.provenance}' must be 'rider-reported' or 'inferred'`);
      }
    }
  }

  if (!fac.nightSkiing || typeof fac.nightSkiing.enabled !== 'boolean') {
    errors.push(`${resortId}: missing nightSkiing.enabled`);
  } else {
    if (!VALID_PROVENANCE.has(fac.nightSkiing.provenance)) {
      errors.push(`${resortId}: invalid nightSkiing.provenance`);
    }
    for (const item of fac.nightSkiing.litTrails ?? []) {
      const key = typeof item === 'string' ? item : item.trail;
      if (!matchKey(key)) errors.push(`${resortId}: litTrail '${key}' not found in resort_data.json`);
      if (typeof item === 'object' && item.provenance && !VALID_PROVENANCE.has(item.provenance)) {
        errors.push(`${resortId}: invalid litTrail provenance '${item.provenance}'`);
      }
    }
  }

  if (fac.snowmaking) {
    if (!VALID_PROVENANCE.has(fac.snowmaking.provenance)) {
      errors.push(`${resortId}: invalid snowmaking.provenance`);
    }
    for (const r of fac.snowmaking.runs ?? []) {
      if (!matchKey(r)) errors.push(`${resortId}: snowmaking run '${r}' not found in resort_data.json`);
    }
  }

  if (fac.startArch?.trail && !matchKey(fac.startArch.trail)) {
    errors.push(`${resortId}: startArch.trail '${fac.startArch.trail}' not found in resort_data.json`);
  }

  return errors;
}

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: { server: offlineServer() }, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});

try {
  const { PisteEdges } = await server.ssrLoadModule('/src/engine/PisteEdges.ts');
  const { planResortFacilities } = await server.ssrLoadModule('/src/engine/FacilityRules.ts');

  const failures = [...validateFencingProfilesData()];
  const resortsRoot = path.resolve('public/data/resorts');
  const filterArg = process.argv[2];
  const resortIds = readdirSync(resortsRoot)
    .filter((d) => statSync(path.join(resortsRoot, d)).isDirectory())
    .filter((d) => (!filterArg ? true : d === filterArg || d.includes(filterArg)))
    .sort();

  const rows = [];

  for (const id of resortIds) {
    const dir = path.join(resortsRoot, id);
    const rdPath = path.join(dir, 'resort_data.json');
    if (!existsSync(rdPath)) continue;

    const rd = JSON.parse(readFileSync(rdPath, 'utf8'));
    const cityPath = path.join(dir, 'city_data.json');
    const city = existsSync(cityPath) ? JSON.parse(readFileSync(cityPath, 'utf8')) : { buildings: [] };
    const facPath = path.join(dir, 'facilities.json');
    let facilities = null;
    if (existsSync(facPath)) {
      const rawFac = readFileSync(facPath, 'utf8');
      facilities = JSON.parse(rawFac);
      failures.push(...validateFacilitiesJsonSchema(id, rawFac, facilities, rd.trails));
    }

    const terrain = loadResortTerrain(dir);
    const edges = new PisteEdges(rd.trails, { terrain });
    const crossesAnyTrail = buildTrailCrossGrid(rd.trails);

    // Verify PisteEdges positive valid widths
    for (const tr of rd.trails) {
      const samples = edges.samples(tr.id);
      for (const s of samples) {
        if (!Number.isFinite(s.left) || !Number.isFinite(s.right) || s.left <= 0 || s.right <= 0) {
          failures.push(`${id}: invalid PisteEdges sample on trail ${tr.id}`);
          break;
        }
      }
      if (tr.grooming !== 'backcountry' && tr.pisteType === 'downhill' && tr.length >= 650 && samples.length >= 25) {
        let minW = Infinity;
        let maxW = 0;
        for (const s of samples) {
          const w = s.left + s.right;
          if (w < minW) minW = w;
          if (w > maxW) maxW = w;
        }
        if (maxW / minW < 1.18) {
          failures.push(
            `${id}: trail ${tr.name} (${tr.id}) lacks visible width variation (min=${minW.toFixed(1)}m, max=${maxW.toFixed(1)}m)`
          );
        }
      }
    }

    const plan = planResortFacilities({
      edges,
      trails: rd.trails,
      lifts: rd.lifts,
      landmarks: rd.landmarks,
      footprints: rd.footprints,
      cityBuildings: city.buildings,
      resortId: id,
      resortName: rd.resort?.name,
      resortEn: rd.resort?.en,
      resortLocation: rd.resort?.location,
      terrain,
      facilities,
    });

    if (!facilities && (plan.floodlights.length !== 0 || plan.nightProvenance !== 'inferred')) {
      failures.push(`${id}: resort without facilities.json must have 0 lamps and nightProvenance='inferred'`);
    }

    // Check every facility placement against PisteEdges.clearance AND 2D trail crossings (must be 0!)
    let insideRunCount = 0;
    let crossingCount = 0;
    const badExamples = [];
    const checkOutside = (kind, x, z) => {
      const cl = edges.clearance(x, z);
      if (cl < -1e-4) {
        insideRunCount++;
        if (badExamples.length < 5) {
          badExamples.push(`${kind}@(${x.toFixed(1)},${z.toFixed(1)}) clr=${cl.toFixed(2)}m`);
        }
      }
    };
    const checkSegment = (kind, ax, az, bx, bz) => {
      for (const f of [0.25, 0.5, 0.75]) {
        checkOutside(`${kind}-mid`, ax + (bx - ax) * f, az + (bz - az) * f);
      }
      const crossedTrail = crossesAnyTrail(ax, az, bx, bz);
      if (crossedTrail) {
        crossingCount++;
        if (badExamples.length < 5) {
          badExamples.push(`${kind}-crosses-${crossedTrail}`);
        }
      }
    };

    let minBNetOff = Infinity;
    let maxBNetOff = -Infinity;
    let overlapIssues = 0;
    let specIssues = 0;

    for (const net of plan.nets) {
      if (!VALID_REASONS.has(net.reason)) {
        failures.push(`${id}: net on ${net.trailId} invalid reason '${net.reason}'`);
      }

      for (let si = 0; si < net.sections.length; si++) {
        const sec = net.sections[si];
        if (sec.heightM < 2.0 - 1e-4 || sec.bottomGapM < 0.02 - 1e-4 || sec.bottomGapM > 0.05 + 1e-4) {
          specIssues++;
        }
        if (si > 0) {
          const prev = net.sections[si - 1];
          const overlap = prev.endDist - sec.startDist;
          if (overlap < 1.48) overlapIssues++;
          // Verify uphill section (prev) stands strictly on the run side relative to downhill section (sec)
          const dnStart = sec.points[0];
          let bestPerpX = prev.points[prev.points.length - 1].x;
          let bestPerpZ = prev.points[prev.points.length - 1].z;
          let bestHx = prev.points[prev.points.length - 1].hx;
          let bestHz = prev.points[prev.points.length - 1].hz;
          let bestD2 = Infinity;
          for (let k = 1; k < prev.points.length; k++) {
            const pa = prev.points[k - 1];
            const pb = prev.points[k];
            const abx = pb.x - pa.x;
            const abz = pb.z - pa.z;
            const ab2 = Math.max(1e-6, abx * abx + abz * abz);
            const t = Math.max(0, Math.min(1, ((dnStart.x - pa.x) * abx + (dnStart.z - pa.z) * abz) / ab2));
            const cx = pa.x + abx * t;
            const cz = pa.z + abz * t;
            const d2 = (dnStart.x - cx) ** 2 + (dnStart.z - cz) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestPerpX = cx;
              bestPerpZ = cz;
              const hx = pa.hx + (pb.hx - pa.hx) * t;
              const hz = pa.hz + (pb.hz - pa.hz) * t;
              const hl = Math.hypot(hx, hz) || 1;
              bestHx = hx / hl;
              bestHz = hz / hl;
            }
          }
          const hazardDot = (dnStart.x - bestPerpX) * bestHx + (dnStart.z - bestPerpZ) * bestHz;
          if (hazardDot < 0.04) overlapIssues++;
        }

        for (let i = 0; i < sec.points.length; i++) {
          const p = sec.points[i];
          if (p.offsetFromEdge < minBNetOff) minBNetOff = p.offsetFromEdge;
          if (p.offsetFromEdge > maxBNetOff) maxBNetOff = p.offsetFromEdge;
          checkOutside('b-net', p.x, p.z);
          checkOutside('b-pole', p.poleX, p.poleZ);
          if (i > 0) {
            const q = sec.points[i - 1];
            const bay = Math.hypot(p.x - q.x, p.z - q.z);
            if (bay < 1.4 || bay > 2.3) specIssues++;
            checkSegment('b-net', q.x, q.z, p.x, p.z);
          }
        }
      }

      for (const aSec of net.secondRow) {
        if (aSec.heightM < 2.5 - 1e-4) specIssues++;
        for (let i = 0; i < aSec.points.length; i++) {
          const p = aSec.points[i];
          checkOutside('a-net', p.x, p.z);
          checkOutside('a-post', p.poleX, p.poleZ);
          if (i > 0) {
            const q = aSec.points[i - 1];
            const aBay = Math.hypot(p.x - q.x, p.z - q.z);
            if (aBay < 1.8 || aBay > 3.2) specIssues++;
            checkSegment('a-net', q.x, q.z, p.x, p.z);
          }
        }
      }
    }

    for (const cn of plan.cNets) {
      for (const sec of cn.sections) {
        for (let i = 0; i < sec.points.length; i++) {
          const p = sec.points[i];
          checkOutside(`c-${cn.kind}`, p.x, p.z);
          checkOutside(`c-${cn.kind}-pole`, p.poleX, p.poleZ);
          if (i > 0) {
            const q = sec.points[i - 1];
            checkSegment(`c-${cn.kind}`, q.x, q.z, p.x, p.z);
          }
        }
      }
    }

    for (const nd of plan.netDiscs) checkOutside('net-disc', nd.x, nd.z);
    for (const ep of plan.edgePoles) checkOutside('edge-pole', ep.x, ep.z);
    for (const tp of plan.towerPads) checkOutside('tower-pad', tp.x, tp.z);
    for (const sb of plan.slowBanners) checkOutside('slow-banner', sb.x, sb.z);
    for (const mb of plan.mapBoards) checkOutside('map-board', mb.x, mb.z);
    for (const sg of plan.snowGuns) {
      checkOutside('snow-gun', sg.x, sg.z);
      checkOutside('hydrant', sg.hydrantX, sg.hydrantZ);
    }
    if (plan.startArch) {
      for (const pil of plan.startArch.pillars) checkOutside('arch-pillar', pil.x, pil.z);
    }
    for (const lm of plan.floodlights) checkOutside('floodlight-mast', lm.x, lm.z);

    if (insideRunCount > 0 || crossingCount > 0) {
      failures.push(
        `${id}: ${insideRunCount} inside-run + ${crossingCount} trail-crossing placements (${badExamples.join(', ')})`
      );
    }
    if (overlapIssues > 0) {
      failures.push(`${id}: ${overlapIssues} B-net section overlap issues (must be >= 1.5 m with uphill on run side)`);
    }
    if (specIssues > 0) {
      failures.push(`${id}: ${specIssues} GB/T 43701-2024 net height/gap/spacing spec issues`);
    }

    const st = plan.fencingStats;
    if (!VALID_FENCING_PROVENANCE.has(st.provenance)) {
      failures.push(`${id}: fencing provenance '${st.provenance}' must be rider-reported or inferred`);
    }
    if (st.bNetLengthM >= 400 && maxBNetOff - minBNetOff < 0.30) {
      failures.push(
        `${id}: B-net offset lacks organic wavy variation (min=${minBNetOff.toFixed(2)}m, max=${maxBNetOff.toFixed(2)}m)`
      );
    }

    // Fail if resort misses its regional fencing profile target range by > 5 percentage points!
    if (st.totalOuterEdgeLengthM >= 60) {
      if (st.fencedSharePct < st.targetMinPct - 5.0 || st.fencedSharePct > st.targetMaxPct + 5.0) {
        failures.push(
          `${id} (${st.profileId}): fenced share ${st.fencedSharePct.toFixed(1)}% (L:${st.leftFencedSharePct.toFixed(1)}% R:${st.rightFencedSharePct.toFixed(1)}%) misses profile ${st.targetMinPct}–${st.targetMaxPct}% by > 5 points`
        );
      }
    }

    rows.push({
      id,
      profileId: st.profileId,
      prov: st.provenance,
      band: `${st.targetMinPct}-${st.targetMaxPct}%`,
      runKm: st.totalGroomedRunLengthM / 1000,
      fencedPct: st.fencedSharePct,
      leftPct: st.leftFencedSharePct,
      rightPct: st.rightFencedSharePct,
      rawPct: st.rawEdgeFencedSharePct,
      bNetM: st.bNetLengthM,
      aNetM: st.aNetLengthM,
      cNetM: st.cNetLengthM,
      netSigns: `${st.netMountedDiscCount}d/${st.netMountedSlowCount}s`,
      pads: `${plan.floodlights.length}/${plan.snowGuns.length}/${plan.towerPads.length}/${plan.snowGuns.length}`,
      lamps: plan.floodlights.length,
      bad: insideRunCount + crossingCount,
    });
  }

  console.log(
    [
      'Resort ID'.padEnd(22),
      'Profile'.padEnd(14),
      'Prov'.padEnd(14),
      'Band'.padStart(7),
      'Run km'.padStart(6),
      'Fence%'.padStart(7),
      'Left%'.padStart(6),
      'Right%'.padStart(6),
      'Raw%'.padStart(6),
      'B/A/C Net (m)'.padStart(20),
      'NetSign'.padStart(8),
      'Lamps'.padStart(5),
      'Cross'.padStart(5),
    ].join(' | ')
  );
  console.log('-'.repeat(156));

  for (const r of rows) {
    const netStr = `${Math.round(r.bNetM)}/${Math.round(r.aNetM)}/${Math.round(r.cNetM)}`;
    console.log(
      [
        r.id.padEnd(22),
        r.profileId.padEnd(14),
        r.prov.padEnd(14),
        r.band.padStart(7),
        r.runKm.toFixed(1).padStart(6),
        `${r.fencedPct.toFixed(1)}%`.padStart(7),
        `${r.leftPct.toFixed(1)}%`.padStart(6),
        `${r.rightPct.toFixed(1)}%`.padStart(6),
        `${r.rawPct.toFixed(1)}%`.padStart(6),
        netStr.padStart(20),
        r.netSigns.padStart(8),
        String(r.lamps).padStart(5),
        String(r.bad).padStart(5),
      ].join(' | ')
    );
  }

  console.log('-'.repeat(156));
  const totalBad = rows.reduce((s, r) => s + r.bad, 0);
  const byProfile = {};
  for (const r of rows) {
    const g = (byProfile[r.profileId] ??= { n: 0, sum: 0, min: 100, max: 0 });
    g.n++;
    g.sum += r.fencedPct;
    if (r.fencedPct < g.min) g.min = r.fencedPct;
    if (r.fencedPct > g.max) g.max = r.fencedPct;
  }
  const summaryParts = Object.entries(byProfile).map(
    ([k, v]) => `${k}(n=${v.n}: avg ${(v.sum / v.n).toFixed(1)}%, range ${v.min.toFixed(1)}–${v.max.toFixed(1)}%)`
  );
  console.log(`Validated ${rows.length} resorts | Crossings/InRun: ${totalBad}`);
  console.log(`Profile summary: ${summaryParts.join(' | ')}`);

  if (failures.length > 0) {
    console.error(`\nVALIDATION FAILED (${failures.length} issues):`);
    for (const f of failures) console.error('  - ' + f);
    process.exitCode = 1;
  } else {
    console.log('ALL RESORTS PASSED FACILITY VALIDATION.');
  }
} finally {
  await server.close();
}
