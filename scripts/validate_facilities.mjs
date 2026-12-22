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
import * as THREE from 'three';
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

  const getHeight = (x, z) => {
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
  };

  return {
    meta,
    baseElev: meta.baseElev,
    valleyBuildingMaxElev: meta.valleyBuildingMaxElev,
    originLat: meta.originLat,
    originLon: meta.originLon,
    getHeight,
    getBaseHeight: getHeight,
    getNormal(x, z, out = new THREE.Vector3(), eps = 3.0) {
      const hL = getHeight(x - eps, z);
      const hR = getHeight(x + eps, z);
      const hU = getHeight(x, z - eps);
      const hD = getHeight(x, z + eps);
      return out.set(hL - hR, 2 * eps, hU - hD).normalize();
    },
    winterCover: wcData ? { data: wcData, width: wcSize, height: wcSize } : null,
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
  if (!hw || hw.aNet.behindBNetM < 1.5 || hw.aNet.behindBNetM > 2.5) errors.push('fencing_profiles.json aNet.behindBNetM must be within 1.5–2.5 m');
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
  const {
    isGroomedRun,
    isSelfSwitchbackOverlap,
    measureANetSpacing,
    measureNetEndFlare,
    measureNetKinks,
    planResortFacilities,
  } = await server.ssrLoadModule('/src/engine/FacilityRules.ts');
  const { generateForestPlacement } = await server.ssrLoadModule('/src/engine/ForestPlacement.ts');
  const { CollisionWorld } = await server.ssrLoadModule('/src/engine/CollisionWorld.ts');
  const { Footprint } = await server.ssrLoadModule('/src/engine/Footprint.ts');
  const { fitSupports, spaceStations } = await server.ssrLoadModule('/src/engine/LiftSupports.ts');
  const { getTreeCrownRadius } = await server.ssrLoadModule('/src/engine/TreeSpecies.ts');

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
    let unFlaredEndCount = 0;
    let aNetHeavyIssues = 0;
    let aNetSpacingTooClose = 0;
    let aNetSpacingTooFar = 0;
    let aNetMinGap = Infinity;
    let aNetMaxGap = 0;
    let aNetPtsChecked = 0;
    let worstIntAng = 0;
    let worstAllAng = 0;
    let worstLat5m = 0;
    let kinkIssues = 0;
    let backtrackIssues = 0;
    let latShiftIssues = 0;
    let obstacleClipCount = 0;
    const unFlaredExamples = [];
    const kinkExamples = [];
    const aSpacingExamples = [];

    const nearAnyEdgeObstacle = (x, z, r) => {
      const r2 = r * r;
      for (const lm of plan.floodlights) {
        if ((lm.x - x) ** 2 + (lm.z - z) ** 2 < r2) return true;
      }
      for (const sg of plan.snowGuns) {
        if ((sg.x - x) ** 2 + (sg.z - z) ** 2 < (r + 0.6) ** 2) return true;
        if ((sg.hydrantX - x) ** 2 + (sg.hydrantZ - z) ** 2 < r2) return true;
      }
      return false;
    };

    // Reconstruct lift portals, boxes, and carpet endpoints for real-opening and end-anchor checks
    const spacedLifts = spaceStations(rd.lifts);
    const valBoxes = [];
    const valLiftPortals = [];
    const valCarpetEnds = [];
    for (const lf of spacedLifts) {
      if (lf.type === 'magic_carpet') {
        if (lf.pylons.length >= 2) {
          valCarpetEnds.push({ x: lf.pylons[0][0], z: lf.pylons[0][2] }, { x: lf.pylons[lf.pylons.length - 1][0], z: lf.pylons[lf.pylons.length - 1][2] });
        }
        continue;
      }
      if (lf.pylons.length < 2) continue;
      const isG = lf.type === 'gondola';
      const sc = isG ? 1.0 : 0.82;
      const pyls = fitSupports(lf, terrain, isG ? 3.3 : 2.7, isG ? 14.0 : 12.2);
      if (pyls.length < 2) continue;
      const p0 = pyls[0], p1 = pyls[1], pp = pyls[pyls.length - 2], pl = pyls[pyls.length - 1];
      const bYaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
      const tYaw = Math.atan2(pl[0] - pp[0], pl[2] - pp[2]) + Math.PI;
      valLiftPortals.push({ baseX: p0[0], baseZ: p0[2], baseYaw: bYaw, scale: sc, topX: pl[0], topZ: pl[2], topYaw: tYaw });
      valBoxes.push(new Footprint(`st-${lf.id}-b`, p0[0], p0[2], bYaw, 6.73 * sc, 10.4 * sc, p0[1] + 12));
      valBoxes.push(new Footprint(`st-${lf.id}-t`, pl[0], pl[2], tYaw, 6.73 * sc, 10.4 * sc, pl[1] + 12));
    }
    for (const [wid, ring] of Object.entries(rd.footprints ?? {})) {
      if (!ring || ring.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [rx, rz] of ring) { if (rx < minX) minX = rx; if (rx > maxX) maxX = rx; if (rz < minZ) minZ = rz; if (rz > maxZ) maxZ = rz; }
      const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;
      if (edges.clearance(cx, cz) > 2.0) valBoxes.push(new Footprint(`fp-${wid}`, cx, cz, 0, (maxX - minX) * 0.5, (maxZ - minZ) * 0.5, Infinity));
    }
    for (const lm of rd.landmarks ?? []) {
      if (lm.kind === 'city' || lm.kind === 'peak' || lm.kind === 'ski_jump') continue;
      const hw = lm.kind === 'base_lodge' ? 21.5 : lm.kind === 'summit_lodge' ? 15.0 : 8.0;
      const hd = lm.kind === 'base_lodge' ? 11.0 : lm.kind === 'summit_lodge' ? 8.0 : 7.0;
      const lx = lm.kind === 'summit_lodge' ? lm.pos[0] - 8.5 : lm.pos[0];
      const lz = lm.kind === 'summit_lodge' ? lm.pos[2] - 26.0 : lm.pos[2];
      if (edges.clearance(lx, lz) > Math.max(hw, hd) + 2.0) valBoxes.push(new Footprint(`lm-${lm.id}`, lx, lz, 0, hw, hd, Infinity));
    }
    const maxBldgElevVal = terrain.valleyBuildingMaxElev ?? 985;
    for (let ci = 0; ci < (city.buildings?.length ?? 0); ci++) {
      const [cx, cy, cz, bw, , bd, ang] = city.buildings[ci];
      if (cy + (terrain.baseElev ?? 0) > maxBldgElevVal) continue;
      if (edges.clearance(cx, cz) < Math.max(bw, bd) * 0.5 + 8.0) continue;
      valBoxes.push(new Footprint(`city-${ci}`, cx, cz, -ang, bw * 0.5, bd * 0.5, Infinity));
    }
    const inValBox = (x, z, margin) => valBoxes.some((b) => b.contains(x, z, b.owner === 'jilin-lookout' ? Math.max(margin, 22) : margin));
    const inValLiftAccess = (x, z) => {
      for (const lp of valLiftPortals) {
        const rad = 16.5 * lp.scale;
        const bx = lp.baseX - Math.sin(lp.baseYaw) * 11.5 * lp.scale;
        const bz = lp.baseZ - Math.cos(lp.baseYaw) * 11.5 * lp.scale;
        if ((x - bx) ** 2 + (z - bz) ** 2 < rad * rad) return true;
        const tx = lp.topX - Math.sin(lp.topYaw) * 10.5 * lp.scale;
        const tz = lp.topZ - Math.cos(lp.topYaw) * 10.5 * lp.scale;
        if ((x - tx) ** 2 + (z - tz) ** 2 < rad * rad) return true;
      }
      for (const ce of valCarpetEnds) {
        if ((x - ce.x) ** 2 + (z - ce.z) ** 2 < 8.5 * 8.5) return true;
      }
      return false;
    };

    // Build spatial hash of all net segments for obstacle & tree-crown checks
    const netSegGrid = new Map();
    const registerNetSeg = (ax, az, bx, bz) => {
      const minX = Math.floor(Math.min(ax, bx) / 16) - 1;
      const maxX = Math.floor(Math.max(ax, bx) / 16) + 1;
      const minZ = Math.floor(Math.min(az, bz) / 16) - 1;
      const maxZ = Math.floor(Math.max(az, bz) / 16) + 1;
      const dx = bx - ax, dz = bz - az, len2 = Math.max(1e-6, dx * dx + dz * dz);
      const seg = { ax, az, dx, dz, len2 };
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const k = (cx + 16384) * 32768 + (cz + 16384);
          let arr = netSegGrid.get(k);
          if (!arr) { arr = []; netSegGrid.set(k, arr); }
          arr.push(seg);
        }
      }
    };
    const minDistToAnyNet = (x, z) => {
      const list = netSegGrid.get((Math.floor(x / 16) + 16384) * 32768 + (Math.floor(z / 16) + 16384));
      if (!list) return Infinity;
      let best = Infinity;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const u = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2));
        const d2 = (x - (s.ax + s.dx * u)) ** 2 + (z - (s.az + s.dz * u)) ** 2;
        if (d2 < best) best = d2;
      }
      return best < Infinity ? Math.sqrt(best) : Infinity;
    };

    for (const net of plan.nets) {
      if (!VALID_REASONS.has(net.reason)) {
        failures.push(`${id}: net on ${net.trailId} invalid reason '${net.reason}'`);
      }

      // Check both open-slope ends of every B-net span for an intentional outward flare!
      if (net.sections.length > 0) {
        const firstPts = net.sections[0].points;
        const lastPts = net.sections[net.sections.length - 1].points;
        const tipStart = firstPts[0];
        const tipEnd = lastPts[lastPts.length - 1];
        const joinsAdjacentNet = (tip) =>
          plan.nets.some((other) => {
            if (other === net || other.trailId !== net.trailId || other.side !== net.side || other.sections.length === 0) return false;
            const oFirst = other.sections[0].points[0];
            const oLastSec = other.sections[other.sections.length - 1];
            const oLast = oLastSec.points[oLastSec.points.length - 1];
            return Math.hypot(tip.x - oFirst.x, tip.z - oFirst.z) < 3.5 || Math.hypot(tip.x - oLast.x, tip.z - oLast.z) < 3.5;
          });
        const hasGatePoleNear = (tip) =>
          plan.edgePoles.some((ep) => Math.hypot(ep.x - tip.x, ep.z - tip.z) < 1.25);
        const checkOpenEnd = (pts, isStart, tip) => {
          if (inValBox(tip.x, tip.z, 2.2) || joinsAdjacentNet(tip)) return;
          const fl = measureNetEndFlare(pts, isStart);
          if (fl.outwardShiftM >= 0.42 && fl.flareAngleDeg >= 6.0) return;
          // If the tip is hemmed in on its hazard side by an adjacent merging/parallel run
          // (narrow run divider where swinging outward would enter the neighboring run!),
          // it must terminate intentionally with a gate edge pole.
          const hazClr = edges.clearance(tip.x + tip.hx * 1.4, tip.z + tip.hz * 1.4);
          if (hazClr < 0.35 && hasGatePoleNear(tip)) return;
          unFlaredEndCount++;
          if (unFlaredExamples.length < 4) {
            unFlaredExamples.push(
              `${net.trailName}(${net.side < 0 ? 'L' : 'R'}) ${isStart ? 'start' : 'end'} shift=${fl.outwardShiftM.toFixed(2)}m ang=${fl.flareAngleDeg.toFixed(1)}° hazClr=${hazClr.toFixed(2)}m`
            );
          }
        };
        checkOpenEnd(firstPts, true, tipStart);
        checkOpenEnd(lastPts, false, tipEnd);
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
            registerNetSeg(q.x, q.z, p.x, p.z);
          }
        }
      }

      for (const aSec of net.secondRow) {
        if (aSec.heightM < 2.5 - 1e-4) specIssues++;
        if (aSec.paddedPosts) aNetHeavyIssues++;
        for (let i = 0; i < aSec.points.length; i++) {
          const p = aSec.points[i];
          const leanDeg = (Math.atan2(Math.hypot(p.leanX, p.leanZ), aSec.heightM) * 180) / Math.PI;
          if (leanDeg > 2.5) aNetHeavyIssues++;
          checkOutside('a-net', p.x, p.z);
          checkOutside('a-post', p.poleX, p.poleZ);
          if (i > 0) {
            const q = aSec.points[i - 1];
            const aBay = Math.hypot(p.x - q.x, p.z - q.z);
            if (aBay < 1.8 || aBay > 3.2) specIssues++;
            checkSegment('a-net', q.x, q.z, p.x, p.z);
            registerNetSeg(q.x, q.z, p.x, p.z);
          }
        }
      }

      // Kink & lateral-shift checks on open-slope interior bays (excluding 6.8 m flared ends)
      const bk = measureNetKinks(net.sections, edges, net.trailId);
      if (bk.maxInteriorAngleDeg > worstIntAng) worstIntAng = bk.maxInteriorAngleDeg;
      if (bk.maxOverallAngleDeg > worstAllAng) worstAllAng = bk.maxOverallAngleDeg;
      if (bk.maxLateralShiftPer5m > worstLat5m) worstLat5m = bk.maxLateralShiftPer5m;
      if (bk.backtracks > 0 || bk.maxOverallAngleDeg > 55.0) {
        backtrackIssues += Math.max(1, bk.backtracks);
        if (kinkExamples.length < 4) {
          kinkExamples.push(
            `BT ${net.trailId}(${net.side < 0 ? 'L' : 'R'}) int=${bk.maxInteriorAngleDeg.toFixed(1)}° all=${bk.maxOverallAngleDeg.toFixed(1)}°`
          );
        }
      }
      if (bk.maxInteriorAngleDeg > 20.0) {
        kinkIssues++;
        if (kinkExamples.length < 4) {
          kinkExamples.push(
            `${net.trailId}(${net.side < 0 ? 'L' : 'R'}) ang=${bk.maxInteriorAngleDeg.toFixed(1)}°@(${bk.worstAngleX.toFixed(0)},${bk.worstAngleZ.toFixed(0)})`
          );
        }
      }
      if (bk.maxLateralShiftPer5m > 2.0) {
        latShiftIssues++;
        if (kinkExamples.length < 4) {
          kinkExamples.push(
            `LAT ${net.trailId}(${net.side < 0 ? 'L' : 'R'}) ${bk.maxLateralShiftPer5m.toFixed(2)}m/5m@(${bk.worstLatX.toFixed(0)},${bk.worstLatZ.toFixed(0)})`
          );
        }
      }

      // A-net to B-net separation check (1.5–2.5 m where terrain/obstacles allow; hard floor >= 1.45 m)
      if (net.secondRow.length > 0) {
        const sp = measureANetSpacing(net.sections, net.secondRow, 1.45, 2.55);
        aNetPtsChecked += sp.pointCount;
        if (sp.pointCount > 0) {
          if (sp.minDistM < aNetMinGap) aNetMinGap = sp.minDistM;
          if (sp.maxDistM > aNetMaxGap) aNetMaxGap = sp.maxDistM;
          aNetSpacingTooClose += sp.tooCloseCount;
          if (sp.tooCloseCount > 0 && aSpacingExamples.length < 4) {
            aSpacingExamples.push(`${net.trailId}(${net.side < 0 ? 'L' : 'R'}) min=${sp.minDistM.toFixed(2)}m`);
          }
        }
        for (const aSec of net.secondRow) {
          for (const ap of aSec.points) {
            const pSp = measureANetSpacing(net.sections, [{ points: [ap] }], 1.45, 2.55);
            const nearObs = nearAnyEdgeObstacle(ap.x, ap.z, 1.8);
            if (pSp.maxDistM > (nearObs ? 3.15 : 2.55)) {
              aNetSpacingTooFar++;
              if (aSpacingExamples.length < 4) {
                aSpacingExamples.push(
                  `${net.trailId}(${net.side < 0 ? 'L' : 'R'}) max=${pSp.maxDistM.toFixed(2)}m${nearObs ? '(obs)' : ''}`
                );
              }
            }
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
            registerNetSeg(q.x, q.z, p.x, p.z);
          }
        }
      }
    }

    // Defect 5 check: NO net (A, B, or C) may pass through any lamp post, snow gun, or hydrant!
    for (const lm of plan.floodlights) {
      if (minDistToAnyNet(lm.x, lm.z) < 0.55) obstacleClipCount++;
    }
    for (const sg of plan.snowGuns) {
      if (minDistToAnyNet(sg.x, sg.z) < 1.05) obstacleClipCount++;
      if (minDistToAnyNet(sg.hydrantX, sg.hydrantZ) < 0.36) obstacleClipCount++;
    }

    // Defect 1 check: No unexplained gap > 15 m on fenced profiles (or mode='both'/'left'/'right' runs),
    // and NO exterior steep drop-off side > 15 m left open on ANY profile!
    let unexplainedGapCount = 0;
    let openDropoffCount = 0;
    const gapExamples = [];
    const overrideMap = new Map();
    for (const ov of facilities?.fencing?.runOverrides ?? []) {
      const k = String(ov.trail).trim().toLowerCase();
      for (const tr of rd.trails) {
        if (
          tr.id.toLowerCase() === k ||
          tr.name.trim().toLowerCase() === k ||
          tr.en.trim().toLowerCase() === k ||
          (tr.osmWays && tr.osmWays.some((w) => String(w) === k || `tr_${w}` === k))
        ) {
          overrideMap.set(tr.id, ov);
        }
      }
    }
    for (const tr of rd.trails) {
      if (!isGroomedRun(tr)) continue;
      const samples = edges.samples(tr.id);
      if (samples.length < 3) continue;
      const totalLen = samples[samples.length - 1].dist;
      if (totalLen < 40) continue;
      const ov = overrideMap.get(tr.id);
      const gateDists = (ov?.offPisteGates ?? []).map((f) => Math.max(0.08, Math.min(0.92, f)) * totalLen);
      const endApron = totalLen >= 160 ? 4.5 : 3.0;

      for (const side of [-1, 1]) {
        const isFencedSide =
          (plan.fencingProfile.fenceBothSidesDefault && ov?.mode !== 'none' && ov?.mode !== 'hazard-only' &&
            !(ov?.mode === 'left' && side === 1) && !(ov?.mode === 'right' && side === -1)) ||
          ov?.mode === 'both' ||
          (ov?.mode === 'left' && side === -1) ||
          (ov?.mode === 'right' && side === 1);

        const sideNets = plan.nets.filter((n) => n.trailId === tr.id && n.side === side);
        const STEP = 2.0;
        const cnt = Math.floor(totalLen / STEP) + 1;
        let unexpRun = 0;
        let dropRun = 0;
        let unexpStart = 0;
        let dropStart = 0;
        let prevEx = NaN;
        let prevEz = NaN;

        for (let k = 0; k < cnt; k++) {
          const d = Math.min(totalLen, k * STEP);
          // Interpolate edge sample at distance d (need physical 2D edge length so tight 110° inside corners
          // measure true edge metres rather than inflated centerline arc!)
          let lo = 0, hi = samples.length - 1;
          while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (samples[mid].dist <= d) lo = mid; else hi = mid; }
          const a = samples[lo], b = samples[hi];
          const f = Math.max(0, Math.min(1, (d - a.dist) / Math.max(1e-4, b.dist - a.dist)));
          let tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f;
          const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
          const ew = side < 0 ? a.left + (b.left - a.left) * f : a.right + (b.right - a.right) * f;
          const sx = -tz * side, sz = tx * side;
          const ex = x + sx * ew, ez = z + sz * ew;
          const physDs = Number.isFinite(prevEx) ? Math.min(STEP * 1.5, Math.hypot(ex - prevEx, ez - prevEz)) : 0;
          prevEx = ex;
          prevEz = ez;

          const covered =
            sideNets.some((n) => d >= n.startDist - 1.5 && d <= n.endDist + 1.5) ||
            minDistToAnyNet(ex + sx * 1.2, ez + sz * 1.2) < 2.8;
          if (covered) {
            if (isFencedSide && unexpRun > 15.0) {
              unexplainedGapCount++;
              if (gapExamples.length < 4) gapExamples.push(`${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(unexpStart)}-${Math.round(d)}m, phys=${Math.round(unexpRun)}m]`);
            }
            if (dropRun > 15.0) {
              openDropoffCount++;
              if (gapExamples.length < 4) gapExamples.push(`DROPOFF ${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(dropStart)}-${Math.round(d)}m, phys=${Math.round(dropRun)}m]`);
            }
            unexpRun = 0;
            dropRun = 0;
            continue;
          }
          const probeX = ex + sx * 0.9, probeZ = ez + sz * 0.9;

          const isRealOpening =
            edges.clearance(ex + sx * 0.55, ez + sz * 0.55, tr.id) < 0.38 ||
            isSelfSwitchbackOverlap(samples, d, ex + sx * 0.55, ez + sz * 0.55, 0.45, tx, tz) ||
            d < endApron ||
            totalLen - d < endApron ||
            gateDists.some((gd) => Math.abs(d - gd) <= 8.0) ||
            inValLiftAccess(probeX, probeZ) ||
            inValBox(probeX, probeZ, 0.85);

          if (isRealOpening) {
            if (isFencedSide && unexpRun > 15.0) {
              unexplainedGapCount++;
              if (gapExamples.length < 4) gapExamples.push(`${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(unexpStart)}-${Math.round(d)}m, phys=${Math.round(unexpRun)}m]`);
            }
            if (dropRun > 15.0) {
              openDropoffCount++;
              if (gapExamples.length < 4) gapExamples.push(`DROPOFF ${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(dropStart)}-${Math.round(d)}m, phys=${Math.round(dropRun)}m]`);
            }
            unexpRun = 0;
            dropRun = 0;
          } else {
            if (unexpRun === 0) unexpStart = d;
            unexpRun += physDs;
            const hEdge = terrain.getHeight(ex + sx * 0.8, ez + sz * 0.8);
            const hOut7 = terrain.getHeight(ex + sx * 7.8, ez + sz * 7.8);
            const dropDeg = (Math.atan2(hEdge - hOut7, 7.0) * 180) / Math.PI;
            if (dropDeg >= 20.0) {
              if (dropRun === 0) dropStart = d;
              dropRun += physDs;
            } else {
              if (dropRun > 15.0) {
                openDropoffCount++;
                if (gapExamples.length < 4) gapExamples.push(`DROPOFF ${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(dropStart)}-${Math.round(d)}m, phys=${Math.round(dropRun)}m]`);
              }
              dropRun = 0;
            }
          }
        }
        if (isFencedSide && unexpRun > 15.0) {
          unexplainedGapCount++;
          if (gapExamples.length < 4) gapExamples.push(`${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(unexpStart)}-${Math.round(totalLen)}m, phys=${Math.round(unexpRun)}m]`);
        }
        if (dropRun > 15.0) {
          openDropoffCount++;
          if (gapExamples.length < 4) gapExamples.push(`DROPOFF ${tr.id}(${tr.name}) ${side < 0 ? 'L' : 'R'} [${Math.round(dropStart)}-${Math.round(totalLen)}m, phys=${Math.round(dropRun)}m]`);
        }
      }
    }

    // Defect 3 check: NO tree crown may reach ANY net line (reading net plan via generateForestPlacement)!
    let treeCrownOnNetCount = 0;
    if (terrain.sampleSplat && netSegGrid.size > 0) {
      const forest = generateForestPlacement({
        terrain,
        pisteEdges: edges,
        trails: rd.trails,
        lifts: spacedLifts,
        landmarks: rd.landmarks ?? [],
        chaletZones: [],
        city: { buildings: city.buildings ?? [], roads: city.roads ?? [], rivers: city.rivers ?? [] },
        collisions: new CollisionWorld(),
        park: { isNearFeature: () => false },
        netPlan: plan,
        hasJilinLandmarks: Boolean(rd.footprints?.[1363031691] || rd.footprints?.[906756831]),
        mobilePerf: false,
      });
      for (let ti = 0; ti < forest.count; ti++) {
        const dNet = minDistToAnyNet(forest.tx[ti], forest.tz[ti]);
        if (dNet >= 16.0) continue;
        const sp = forest.activeSpecies[forest.speciesIdx[ti]];
        const crownR = getTreeCrownRadius(sp, forest.variantIdx[ti], forest.scaleXZ[ti]);
        if (dNet < crownR) treeCrownOnNetCount++;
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
    if (unexplainedGapCount > 0 || openDropoffCount > 0) {
      failures.push(
        `${id}: ${unexplainedGapCount} unexplained gap(s) >15m + ${openDropoffCount} open drop-off(s) >15m (${gapExamples.join(', ')})`
      );
    }
    if (unFlaredEndCount > 0) {
      failures.push(`${id}: ${unFlaredEndCount} net end(s) in open slope without a flare (${unFlaredExamples.join(', ')})`);
    }
    if (treeCrownOnNetCount > 0) {
      failures.push(`${id}: ${treeCrownOnNetCount} tree crown(s) reaching a net line`);
    }
    if (obstacleClipCount > 0) {
      failures.push(`${id}: ${obstacleClipCount} net(s) running through a lamp post, snow gun, or hydrant`);
    }
    if (aNetHeavyIssues > 0) {
      failures.push(`${id}: ${aNetHeavyIssues} A-net post lean (>2.5°) or pad-behind-B-net issues`);
    }
    if (aNetSpacingTooClose > 0 || aNetSpacingTooFar > 0) {
      failures.push(
        `${id}: A-net/B-net spacing violations (${aNetSpacingTooClose} <1.45m, ${aNetSpacingTooFar} over 2.55m open/3.15m obs; ${aSpacingExamples.join(', ')})`
      );
    }
    if (kinkIssues > 0 || backtrackIssues > 0 || latShiftIssues > 0) {
      failures.push(
        `${id}: net kink/lateral-shift violations (${kinkIssues} >20°, ${backtrackIssues} backtrack, ${latShiftIssues} >2.0m/5m; ${kinkExamples.join(', ')})`
      );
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
      maxAng: worstIntAng,
      lat5m: worstLat5m,
      aGap: aNetPtsChecked > 0 ? `${aNetMinGap.toFixed(1)}-${aNetMaxGap.toFixed(1)}` : '-',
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
      'B/A/C Net (m)'.padStart(18),
      'MaxAng'.padStart(6),
      'Lat5m'.padStart(5),
      'A-gap'.padStart(7),
      'Cross'.padStart(5),
    ].join(' | ')
  );
  console.log('-'.repeat(162));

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
        netStr.padStart(18),
        `${r.maxAng.toFixed(1)}°`.padStart(6),
        `${r.lat5m.toFixed(2)}`.padStart(5),
        r.aGap.padStart(7),
        String(r.bad).padStart(5),
      ].join(' | ')
    );
  }

  console.log('-'.repeat(162));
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
  const globalMaxAng = rows.reduce((m, r) => Math.max(m, r.maxAng), 0);
  const globalMaxLat = rows.reduce((m, r) => Math.max(m, r.lat5m), 0);
  console.log(`Validated ${rows.length} resorts | Crossings/InRun: ${totalBad} | Worst interior kink: ${globalMaxAng.toFixed(1)}° | Max lat/5m: ${globalMaxLat.toFixed(2)}m`);
  console.log(`Profile summary: ${summaryParts.join(' | ')}`);

  // When running the full catalog, enforce regional averages (mainland_other 75–88% inferred, Xinjiang >= 90% rider-reported)
  if (!filterArg && byProfile.mainland_other && byProfile.mainland_other.n >= 50) {
    const mAvg = byProfile.mainland_other.sum / byProfile.mainland_other.n;
    if (mAvg < 75.0 || mAvg > 88.0) {
      failures.push(`mainland_other average fenced share ${mAvg.toFixed(1)}% outside expected 75–88% inferred range`);
    }
  }
  if (!filterArg && byProfile.xinjiang && byProfile.xinjiang.n >= 10) {
    const xAvg = byProfile.xinjiang.sum / byProfile.xinjiang.n;
    if (xAvg < 90.0) {
      failures.push(`xinjiang average fenced share ${xAvg.toFixed(1)}% dropped below 90% rider-reported baseline`);
    }
  }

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
