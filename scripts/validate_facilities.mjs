#!/usr/bin/env node
/**
 * Validates PisteEdges, FacilityRules, NightLighting, and optional facilities.json
 * across all resorts in public/data/resorts/<id>/.
 *
 * Prints per-resort:
 *  - B-net length per km of groomed run (m/km) and % of total run edge length
 *  - B-net share by hazard reason (dropoff, outside-bend, tower, building, merge, queue)
 *  - Night floodlight mast count and provenance
 *  - Count of any facility placement inside any run (must be 0)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as offlineServer } from 'node:http';
import path from 'node:path';
import { gunzipSync, inflateSync } from 'node:zlib';
import { createServer } from 'vite';

const VALID_REASONS = new Set(['dropoff', 'outside-bend', 'tower', 'building', 'merge', 'queue']);
const VALID_PROVENANCE = new Set(['surveyed', 'sourced', 'inferred']);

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

function loadResortTerrain(resortDir, resortId) {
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

function validateFacilitiesJsonSchema(resortId, fac, trails) {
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

  const resortsRoot = path.resolve('public/data/resorts');
  const filterArg = process.argv[2];
  const resortIds = readdirSync(resortsRoot)
    .filter((d) => statSync(path.join(resortsRoot, d)).isDirectory())
    .filter((d) => (!filterArg ? true : d === filterArg || d.includes(filterArg)))
    .sort();

  const failures = [];
  const rows = [];

  for (const id of resortIds) {
    const dir = path.join(resortsRoot, id);
    const rdPath = path.join(dir, 'resort_data.json');
    if (!existsSync(rdPath)) continue;

    const rd = JSON.parse(readFileSync(rdPath, 'utf8'));
    const cityPath = path.join(dir, 'city_data.json');
    const city = existsSync(cityPath) ? JSON.parse(readFileSync(cityPath, 'utf8')) : { buildings: [] };
    const facPath = path.join(dir, 'facilities.json');
    const facilities = existsSync(facPath) ? JSON.parse(readFileSync(facPath, 'utf8')) : null;

    if (facilities) {
      failures.push(...validateFacilitiesJsonSchema(id, facilities, rd.trails));
    }

    const terrain = loadResortTerrain(dir, id);
    const edges = new PisteEdges(rd.trails, { terrain });

    // Check major groomed trails have visible width variation and valid positive widths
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
      resortName: rd.resort?.name,
      resortEn: rd.resort?.en,
      terrain,
      facilities,
    });

    if (!facilities && (plan.floodlights.length !== 0 || plan.nightProvenance !== 'inferred')) {
      failures.push(`${id}: resort without facilities.json must have 0 lamps and nightProvenance='inferred'`);
    }

    // Check every facility placement against PisteEdges.clearance (must be >= 0: outside all runs!)
    let insideRunCount = 0;
    const insideExamples = [];
    const checkOutside = (kind, x, z) => {
      const cl = edges.clearance(x, z);
      if (cl < -1e-4) {
        insideRunCount++;
        if (insideExamples.length < 5) {
          insideExamples.push(`${kind}@(${x.toFixed(1)},${z.toFixed(1)}) clr=${cl.toFixed(2)}m`);
        }
      }
    };

    for (const net of plan.nets) {
      if (!VALID_REASONS.has(net.reason)) {
        failures.push(`${id}: net on ${net.trailId} missing valid reason ('${net.reason}')`);
      }
      if (net.length < 39.0) {
        failures.push(`${id}: net on ${net.trailId} shorter than 40 m (${net.length.toFixed(1)} m)`);
      }
      for (const sec of [...net.sections, ...net.secondRow]) {
        for (let i = 0; i < sec.points.length; i++) {
          const p = sec.points[i];
          checkOutside('net', p.x, p.z);
          checkOutside('net-pole', p.poleX, p.poleZ);
          if (i > 0) {
            const q = sec.points[i - 1];
            checkOutside('net-mid', (p.x + q.x) * 0.5, (p.z + q.z) * 0.5);
          }
        }
      }
    }

    for (const ep of plan.edgePoles) checkOutside('edge-pole', ep.x, ep.z);
    for (const tp of plan.towerPads) checkOutside('tower-pad', tp.x, tp.z);
    for (const ql of plan.queueLanes) {
      for (const bar of ql.barriers) {
        for (let i = 0; i < bar.length; i++) {
          checkOutside('queue-post', bar[i].x, bar[i].z);
          if (i > 0) checkOutside('queue-mid', (bar[i].x + bar[i - 1].x) * 0.5, (bar[i].z + bar[i - 1].z) * 0.5);
        }
      }
    }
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

    if (insideRunCount > 0) {
      failures.push(`${id}: ${insideRunCount} placements inside a run (${insideExamples.join(', ')})`);
    }

    const runKm = Math.max(0.001, plan.totalGroomedRunLengthM / 1000);
    const netPerKm = plan.totalNetLengthM / runKm;
    const edgeSharePct =
      plan.totalRunEdgeLengthM > 0 ? (100 * plan.totalNetLengthM) / plan.totalRunEdgeLengthM : 0;

    if ((id === 'jl_songhuahu' || id === 'jp_niseko') && edgeSharePct > 25.0) {
      failures.push(`${id}: B-net covers ${edgeSharePct.toFixed(1)}% of run edges (must be <= 25%)`);
    }
    if (edgeSharePct > 35.0) {
      failures.push(`${id}: excessive B-net coverage ${edgeSharePct.toFixed(1)}% (> 35%)`);
    }

    const reasonShares = {};
    for (const r of VALID_REASONS) {
      reasonShares[r] = plan.totalNetLengthM > 0 ? (100 * plan.netByReasonM[r]) / plan.totalNetLengthM : 0;
    }

    rows.push({
      id,
      runKm,
      netPerKm,
      edgeSharePct,
      reasonShares,
      netTotalM: plan.totalNetLengthM,
      lamps: plan.floodlights.length,
      nightProv: plan.nightProvenance,
      insideRunCount,
    });
  }

  console.log(
    [
      'Resort ID'.padEnd(24),
      'Run km'.padStart(7),
      'Net m/km'.padStart(9),
      'Edge %'.padStart(7),
      'Reason Share (drop / bend / twr / bldg / mrg / que)'.padEnd(52),
      'Lamps'.padStart(14),
      'InRun'.padStart(6),
    ].join(' | ')
  );
  console.log('-'.repeat(134));

  for (const r of rows) {
    const rs = r.reasonShares;
    const reasonStr =
      r.netTotalM > 0
        ? `drop:${rs.dropoff.toFixed(0).padStart(2)}% bend:${rs['outside-bend'].toFixed(0).padStart(2)}% twr:${rs.tower.toFixed(0).padStart(2)}% bld:${rs.building.toFixed(0).padStart(2)}% mrg:${rs.merge.toFixed(0).padStart(2)}% que:${rs.queue.toFixed(0).padStart(2)}%`
        : 'none (gentle / open)'.padEnd(52);
    const lampStr = `${String(r.lamps).padStart(3)} (${r.nightProv})`;
    console.log(
      [
        r.id.padEnd(24),
        r.runKm.toFixed(1).padStart(7),
        r.netPerKm.toFixed(0).padStart(9),
        `${r.edgeSharePct.toFixed(1)}%`.padStart(7),
        reasonStr.padEnd(52),
        lampStr.padStart(14),
        String(r.insideRunCount).padStart(6),
      ].join(' | ')
    );
  }

  console.log('-'.repeat(134));
  const totalInRun = rows.reduce((s, r) => s + r.insideRunCount, 0);
  const litResorts = rows.filter((r) => r.lamps > 0);
  console.log(
    `Validated ${rows.length} resorts | Lit resorts: ${litResorts.map((r) => `${r.id}(${r.lamps})`).join(', ') || 'none'} | Placements inside runs: ${totalInRun}`
  );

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
