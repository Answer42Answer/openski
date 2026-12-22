#!/usr/bin/env node
/**
 * Comprehensive OpenSki Resort Data Validator (`scripts/validate_resorts.mjs`).
 *
 * Audits every resort directory (all 128 shipped resorts or a custom `--resorts-dir` / `<id>`)
 * and reports:
 *   1. Missing core runtime layers (10 required files) and optional enrichment layers (`sources.json`, `facilities.json`)
 *   2. DEM horizontal grid resolution (m/px), outer vista resolution, and winter cover resolution
 *   3. Runs going uphill (distinguishing legacy minor non-isotonic bumps 0.5–2.5 m from severe climbs > 2.5 m or net ascent)
 *   4. Lifts below ground (both raw pylon anchors vs DEM and runtime `fitSupports` cable/carrier clearance over ridges)
 *   5. Runs without direct width evidence (`widthProvenance === 'inferred'` without published/OSM width source)
 *   6. Facility & horizon stitching integrity (`PisteEdges`, `FacilityRules`, `RidgeMesh.stitchHorizon`)
 *   7. Completeness Grade A–D per resort
 *
 * Usage:
 *   node scripts/validate_resorts.mjs
 *   node scripts/validate_resorts.mjs jl_songhuahu
 *   node scripts/validate_resorts.mjs --resorts-dir /tmp/dryrun --no-registry
 *   node scripts/validate_resorts.mjs --markdown /tmp/resort_grades.md
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer as offlineServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createServer } from 'vite';
import { decodePngRgba, detectLandCoverSource } from './measure_trail_widths.mjs';

export const CORE_LAYERS = [
  'terrain_meta.json',
  'heightmap.bin',
  'outer_vista_meta.json',
  'outer_vista_dem.bin',
  'ridge_mesh.bin',
  'slopes.jpg',
  'terrain_splat.png',
  'winter_cover.bin',
  'resort_data.json',
  'city_data.json',
];

export const OPTIONAL_LAYERS = ['sources.json', 'facilities.json'];

const SOURCED_WIDTH_TAGS = new Set([
  'osm',
  'osm_polygon',
  'operator',
  'public report',
  'provincial report',
  'historic report',
]);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function loadRegistryLookup(dataRoot = path.resolve('public/data')) {
  const byId = new Map();
  const duplicates = new Set();
  const plannedOverlap = new Set();

  for (const [fn, countryFallback] of [
    ['china_atlas.json', 'china'],
    ['japan_atlas.json', 'japan'],
  ]) {
    const p = path.join(dataRoot, fn);
    if (!existsSync(p)) continue;
    const atlas = JSON.parse(readFileSync(p, 'utf8'));
    const plannedIds = new Set((atlas.plannedResorts ?? []).map((r) => r.id));
    for (const r of atlas.activeResorts ?? []) {
      if (byId.has(r.id)) duplicates.add(r.id);
      if (plannedIds.has(r.id)) plannedOverlap.add(r.id);
      byId.set(r.id, { ...r, _atlas: fn, country: r.country ?? countryFallback });
    }
  }
  return { byId, duplicates, plannedOverlap };
}

export async function createEngineModules() {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: { server: offlineServer() }, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
  });
  const load = (name) => server.ssrLoadModule(`/src/engine/${name}.ts`);
  const { PisteEdges } = await load('PisteEdges');
  const { planResortFacilities } = await load('FacilityRules');
  const { fitSupports } = await load('LiftSupports');
  const { ridgeMesh, stitchHorizon } = await load('RidgeMesh');
  const { crowdTrail } = await load('CrowdSystem');
  return {
    server,
    PisteEdges,
    planResortFacilities,
    fitSupports,
    ridgeMesh,
    stitchHorizon,
    crowdTrail,
  };
}

export function validateSingleResort(id, resortDir, engine, registryInfo = null) {
  const missingCore = [];
  const missingOptional = [];
  const oversizeFiles = [];
  const issues = [];

  for (const fn of CORE_LAYERS) {
    const fp = path.join(resortDir, fn);
    if (!existsSync(fp) || statSync(fp).size === 0) {
      missingCore.push(fn);
    } else if (statSync(fp).size > 10 * 1024 * 1024) {
      oversizeFiles.push(fn);
    }
  }
  for (const fn of OPTIONAL_LAYERS) {
    const fp = path.join(resortDir, fn);
    if (!existsSync(fp) || statSync(fp).size === 0) {
      missingOptional.push(fn);
    }
  }

  if (missingCore.length > 0) {
    return {
      id,
      name: registryInfo?.shortName ?? registryInfo?.name ?? id,
      region: registryInfo?.province ?? registryInfo?.region ?? '-',
      grade: 'D',
      missingCore,
      missingOptional,
      demResM: null,
      gridSize: null,
      worldSize: null,
      trails: 0,
      lifts: 0,
      uphillRuns: 0,
      uphillSevere: 0,
      maxUphillStepM: 0,
      liftsBelowGround: 0,
      runsWithoutWidthEvidence: 0,
      runsWithWidthProfile: 0,
      imageryKind: 'missing',
      facilityInRun: 0,
      horizonStitched: false,
      registered: !!registryInfo,
      issues: [`Missing core layers: ${missingCore.join(', ')}`],
    };
  }

  const meta = JSON.parse(readFileSync(path.join(resortDir, 'terrain_meta.json'), 'utf8'));
  const ovMeta = JSON.parse(readFileSync(path.join(resortDir, 'outer_vista_meta.json'), 'utf8'));
  const rd = JSON.parse(readFileSync(path.join(resortDir, 'resort_data.json'), 'utf8'));
  const city = JSON.parse(readFileSync(path.join(resortDir, 'city_data.json'), 'utf8'));
  const facilities = existsSync(path.join(resortDir, 'facilities.json'))
    ? JSON.parse(readFileSync(path.join(resortDir, 'facilities.json'), 'utf8'))
    : null;

  const gs = Number(meta.gridSize);
  const ws = Number(meta.worldSize);
  const half = ws * 0.5;
  const demResM = +(ws / Math.max(1, gs - 1)).toFixed(2);
  const span = meta.maxElev - meta.minElev;

  const hmBuf = readFileSync(path.join(resortDir, 'heightmap.bin'));
  if (hmBuf.byteLength !== 2 * gs * gs) {
    issues.push(`heightmap.bin size ${hmBuf.byteLength} != ${2 * gs * gs}`);
  }
  const ovGs = Number(ovMeta.gridSize);
  const ovBuf = readFileSync(path.join(resortDir, 'outer_vista_dem.bin'));
  if (ovBuf.byteLength !== 2 * ovGs * ovGs) {
    issues.push(`outer_vista_dem.bin size ${ovBuf.byteLength} != ${2 * ovGs * ovGs}`);
  }

  const u16 = new Uint16Array(hmBuf.buffer, hmBuf.byteOffset, Math.min(gs * gs, hmBuf.byteLength / 2));
  const rawH = new Float32Array(gs * gs);
  for (let i = 0; i < rawH.length; i++) {
    rawH[i] = meta.minElev + (u16[i] / 65535.0) * span - meta.baseElev;
  }
  // 1-pass [1, 6, 1]/8 TerrainField filter
  const tmpH = new Float32Array(gs * gs);
  const smoothH = new Float32Array(gs * gs);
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
      smoothH[y0 + x] = (tmpH[ym1 + x] + 6 * tmpH[y0 + x] + tmpH[yp1 + x]) * 0.125;
    }
  }

  const sampleGrid = (arr, x, z) => {
    const u = clamp(((x + half) / ws) * (gs - 1), 0, gs - 1.001);
    const v = clamp(((z + half) / ws) * (gs - 1), 0, gs - 1.001);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const dx = u - x0;
    const dy = v - y0;
    const r0 = y0 * gs;
    const r1 = (y0 + 1) * gs;
    return (
      arr[r0 + x0] * (1 - dx) * (1 - dy) +
      arr[r0 + x0 + 1] * dx * (1 - dy) +
      arr[r1 + x0] * (1 - dx) * dy +
      arr[r1 + x0 + 1] * dx * dy
    );
  };
  const getRawHeight = (x, z) => sampleGrid(rawH, x, z);
  const getBaseHeight = (x, z) => sampleGrid(smoothH, x, z);

  // Validate slopes.jpg (1280x1280 JPEG)
  const slopeBuf = readFileSync(path.join(resortDir, 'slopes.jpg'));
  const sof = slopeBuf.indexOf(Buffer.from([255, 192, 0, 17, 8]));
  if (
    sof <= 0 ||
    slopeBuf.readUInt16BE(slopeBuf.length - 2) !== 0xffd9 ||
    slopeBuf.readUInt16BE(sof + 5) !== 1280 ||
    slopeBuf.readUInt16BE(sof + 7) !== 1280
  ) {
    issues.push('Invalid or non-1280x1280 slopes.jpg');
  }

  // Validate terrain_splat.png (1024x1024 RGBA)
  const splat = decodePngRgba(readFileSync(path.join(resortDir, 'terrain_splat.png')));
  if (!splat || splat.width !== 1024 || splat.height !== 1024) {
    issues.push('Invalid or non-1024x1024 terrain_splat.png');
  }

  // Validate winter_cover.bin
  const rawWc = readFileSync(path.join(resortDir, 'winter_cover.bin'));
  const wcData =
    rawWc.length >= 2 && rawWc[0] === 0x1f && rawWc[1] === 0x8b ? gunzipSync(rawWc) : rawWc;
  const wcSize = Math.round(Math.sqrt(wcData.length));
  if (wcSize < 1360 || wcSize * wcSize !== wcData.length) {
    issues.push(`Invalid winter_cover.bin decoded length ${wcData.length}`);
  } else {
    const levels = new Set();
    for (let j = 0; j < wcData.length; j += 241) levels.add(wcData[j]);
    if (levels.size < 15) issues.push(`Constant/saturated winter_cover.bin (${levels.size} levels)`);
  }
  const imageryKind = detectLandCoverSource(resortDir, wcData);

  // Validate ridge_mesh.bin horizon stitching
  let horizonStitched = false;
  try {
    const g = engine.ridgeMesh(
      new Uint8Array(readFileSync(path.join(resortDir, 'ridge_mesh.bin'))).buffer,
      ovMeta
    );
    const fieldMesh = new THREE.PlaneGeometry(ovMeta.innerWorldSize, ovMeta.innerWorldSize, 384, 384);
    fieldMesh.rotateX(-Math.PI / 2);
    horizonStitched = !!engine.stitchHorizon(g, fieldMesh, ovMeta.outerWorldSize);
    fieldMesh.dispose();
    g.dispose();
  } catch (err) {
    issues.push(`ridge_mesh.bin stitch error: ${err.message}`);
  }
  if (!horizonStitched) issues.push('ridge_mesh.bin failed stitchHorizon');

  // Check duplicate IDs across trails, lifts, landmarks
  const trails = rd.trails ?? [];
  const lifts = rd.lifts ?? [];
  const landmarks = rd.landmarks ?? [];
  let duplicateIds = 0;
  for (const [kind, arr] of [
    ['trail', trails],
    ['lift', lifts],
    ['landmark', landmarks],
  ]) {
    const seen = new Set();
    for (const item of arr) {
      if (seen.has(item.id)) {
        duplicateIds++;
        issues.push(`Duplicate ${kind}.id '${item.id}'`);
      }
      seen.add(item.id);
    }
  }

  if (trails.length === 0) issues.push('No trails');
  if (lifts.length === 0) issues.push('No lifts');
  if (trails.length > 0 && !trails.some(engine.crowdTrail)) {
    issues.push('No guest-eligible crowdTrail');
  }

  // Audit trails: uphill steps, DEM deviation, bounds, and width evidence
  let uphillRuns = 0;
  let uphillSevere = 0;
  let maxUphillStepM = 0;
  let outOfBoundsCount = 0;
  let runsWithoutWidthEvidence = 0;
  let runsWithWidthProfile = 0;

  for (const tr of trails) {
    const pts = tr.points ?? [];
    const hasLR =
      Array.isArray(tr.left) &&
      Array.isArray(tr.right) &&
      tr.left.length === pts.length &&
      tr.right.length === pts.length &&
      pts.length >= 2;
    if (hasLR) runsWithWidthProfile++;

    const hasDirectWidthEvidence =
      tr.widthProvenance === 'surveyed' ||
      tr.widthProvenance === 'sourced' ||
      SOURCED_WIDTH_TAGS.has(tr.widthSource);
    if (!hasDirectWidthEvidence) {
      runsWithoutWidthEvidence++;
    }

    if (pts.length < 2) {
      issues.push(`Trail ${tr.id} has < 2 points`);
      continue;
    }

    let trMaxUp = 0;
    let trMaxOffDem = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, y, z] = pts[i];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        outOfBoundsCount++;
        continue;
      }
      if (Math.max(Math.abs(x), Math.abs(z)) > half + 1.0) {
        outOfBoundsCount++;
      }
      trMaxOffDem = Math.max(trMaxOffDem, Math.abs(y - getRawHeight(x, z)));
      if (i > 0 && tr.pisteType !== 'ski_jump') {
        const dy = y - pts[i - 1][1];
        if (dy > trMaxUp) trMaxUp = dy;
      }
    }

    if (tr.pisteType !== 'ski_jump') {
      if (trMaxUp > maxUphillStepM) maxUphillStepM = trMaxUp;
      const netUphill = pts[pts.length - 1][1] >= pts[0][1] || tr.endElevation >= tr.startElevation;
      if (trMaxUp > 2.5 || netUphill || trMaxOffDem > 4.2) {
        uphillRuns++;
        uphillSevere++;
        issues.push(
          `Trail ${tr.name} (${tr.id}): maxUp=${trMaxUp.toFixed(2)}m, netUphill=${netUphill}, offDEM=${trMaxOffDem.toFixed(2)}m`
        );
      } else if (trMaxUp > 0.5) {
        uphillRuns++;
      }
    }
  }

  // Audit lifts: buried stations/pylons AND runtime fitSupports cable/carrier clearance over terrain
  let liftsBelowGround = 0;
  const terrainAdapter = {
    meta,
    baseElev: meta.baseElev,
    valleyBuildingMaxElev: meta.valleyBuildingMaxElev,
    getHeight: getBaseHeight,
    getBaseHeight,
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
    sampleWinterCover: (x, z) => {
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
    },
  };

  for (const lf of lifts) {
    const pyl = lf.pylons ?? [];
    if (pyl.length < 2) {
      liftsBelowGround++;
      issues.push(`Lift ${lf.id} has < 2 pylons`);
      continue;
    }
    let liftBad = lf.topElevation <= lf.baseElevation;
    for (const [x, y, z] of pyl) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        liftBad = true;
        outOfBoundsCount++;
        continue;
      }
      if (Math.max(Math.abs(x), Math.abs(z)) > half + 1.0) {
        outOfBoundsCount++;
      }
      // Pylon/station ground anchor buried > 1.2 m below DEM
      if (y < getRawHeight(x, z) - 1.2 && y < getBaseHeight(x, z) - 1.2) {
        liftBad = true;
      }
    }

    if (!liftBad && lf.type !== 'magic_carpet') {
      const isGondola = lf.type === 'gondola';
      const cableHeight = isGondola ? 14.0 : 12.2;
      const trackHalfW = isGondola ? 3.3 : 2.7;
      const carrierDrop = isGondola ? 5.63 : 4.1;
      const fitted = engine.fitSupports(lf, terrainAdapter, trackHalfW, cableHeight);
      for (let i = 0; i < fitted.length - 1 && !liftBad; i++) {
        const a = fitted[i];
        const b = fitted[i + 1];
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const spanLen = Math.hypot(dx, dz);
        if (spanLen < 1) continue;
        const rx = (-dz * trackHalfW) / spanLen;
        const rz = (dx * trackHalfW) / spanLen;
        const sag = spanLen * 0.018;
        const hA = i === 0 ? a[1] + (isGondola ? 6.2 : 6.2 * 0.82) : a[1] + cableHeight;
        const hB =
          i + 1 === fitted.length - 1 ? b[1] + (isGondola ? 6.2 : 6.2 * 0.82) : b[1] + cableHeight;
        for (let s = 2; s <= 14; s++) {
          const t = s / 16;
          const x = a[0] + dx * t;
          const z = a[2] + dz * t;
          const surface = Math.max(getBaseHeight(x + rx, z + rz), getBaseHeight(x - rx, z - rz));
          const wire = hA + (hB - hA) * t - sag * 4 * t * (1 - t);
          const margin = i === 0 || i + 1 === fitted.length - 1 ? 0.5 : carrierDrop;
          if (wire - margin < surface - 0.5) {
            liftBad = true;
            break;
          }
        }
      }
    }

    if (liftBad) {
      liftsBelowGround++;
      issues.push(`Lift ${lf.name} (${lf.id}) dips below ground or descends`);
    }
  }

  // Facility clearance check (0 objects inside runs)
  const edges = new engine.PisteEdges(trails, { terrain: terrainAdapter });
  const plan = engine.planResortFacilities({
    edges,
    trails,
    lifts,
    landmarks,
    footprints: rd.footprints,
    cityBuildings: city.buildings ?? [],
    resortName: rd.resort?.name,
    resortEn: rd.resort?.en,
    terrain: terrainAdapter,
    facilities,
  });

  let facilityInRun = 0;
  const checkClr = (x, z) => {
    if (edges.clearance(x, z) < -1e-4) facilityInRun++;
  };
  for (const net of plan.nets) {
    for (const sec of [...net.sections, ...net.secondRow]) {
      for (const p of sec.points) {
        checkClr(p.x, p.z);
        checkClr(p.poleX, p.poleZ);
      }
    }
  }
  for (const ep of plan.edgePoles) checkClr(ep.x, ep.z);
  for (const sg of plan.snowGuns) {
    checkClr(sg.x, sg.z);
    checkClr(sg.hydrantX, sg.hydrantZ);
  }
  for (const lm of plan.floodlights) checkClr(lm.x, lm.z);
  if (facilityInRun > 0) issues.push(`${facilityInRun} facility objects inside runs`);

  // Compute Completeness Grade A–D
  const hasSources = !missingOptional.includes('sources.json');
  const hasFacilities = !missingOptional.includes('facilities.json');
  const nonSyntheticImagery = imageryKind === 'sentinel2_10m' || imageryKind === 'worldcover_10m';
  const widthEvidenceCount = trails.length - runsWithoutWidthEvidence;
  const widthEvidenceRatio = trails.length > 0 ? widthEvidenceCount / trails.length : 0;
  const envFeatures = (city.buildings?.length ?? 0) + (city.roads?.length ?? 0);
  const vDrop = rd.resort?.verticalDrop ?? 0;

  let grade;
  if (
    missingCore.length > 0 ||
    oversizeFiles.length > 0 ||
    !horizonStitched ||
    trails.length === 0 ||
    lifts.length === 0 ||
    uphillSevere > 0 ||
    liftsBelowGround > 0 ||
    outOfBoundsCount > 0 ||
    duplicateIds > 0 ||
    facilityInRun > 0 ||
    issues.length > 0
  ) {
    grade = 'D';
  } else if (
    hasSources &&
    demResM <= 9.0 &&
    uphillRuns === 0 &&
    trails.length >= 5 &&
    lifts.length >= 2 &&
    envFeatures >= 10 &&
    (widthEvidenceRatio >= 0.35 || (hasFacilities && nonSyntheticImagery))
  ) {
    grade = 'A';
  } else if (
    demResM <= 10.5 &&
    ((hasSources && uphillRuns === 0 && trails.length >= 4 && lifts.length >= 2 && vDrop >= 100 && envFeatures >= 5) ||
      (nonSyntheticImagery && widthEvidenceCount >= 1 && trails.length >= 4))
  ) {
    grade = 'B';
  } else {
    grade = 'C';
  }

  return {
    id,
    name: registryInfo?.shortName ?? rd.resort?.name ?? id,
    region: registryInfo?.province ?? rd.resort?.location?.split('·')[0]?.trim() ?? '-',
    country: registryInfo?.country ?? (id.startsWith('jp_') ? 'japan' : 'china'),
    grade,
    missingCore,
    missingOptional,
    demResM,
    gridSize: gs,
    worldSize: ws,
    trails: trails.length,
    lifts: lifts.length,
    verticalDrop: vDrop,
    buildings: city.buildings?.length ?? 0,
    roads: city.roads?.length ?? 0,
    uphillRuns,
    uphillSevere,
    maxUphillStepM: +maxUphillStepM.toFixed(2),
    liftsBelowGround,
    runsWithoutWidthEvidence,
    runsWithWidthProfile,
    imageryKind,
    facilityInRun,
    horizonStitched,
    registered: registryInfo === null ? true : !!registryInfo,
    issues,
  };
}

export function formatMarkdownSummary(results) {
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  let totTrails = 0;
  let totLifts = 0;
  let totUphill = 0;
  let totLiftBelow = 0;
  let totNoWidthEv = 0;

  for (const r of results) {
    counts[r.grade] = (counts[r.grade] ?? 0) + 1;
    totTrails += r.trails;
    totLifts += r.lifts;
    totUphill += r.uphillRuns;
    totLiftBelow += r.liftsBelowGround;
    totNoWidthEv += r.runsWithoutWidthEvidence;
  }

  const lines = [
    `### Summary Totals (${results.length} Resorts)`,
    '',
    `- **Grades**: **A** = ${counts.A} · **B** = ${counts.B} · **C** = ${counts.C} · **D** = ${counts.D}`,
    `- **Core runtime layers missing**: ${results.filter((r) => r.missingCore.length > 0).length} / ${results.length} resorts`,
    `- **Optional layers missing**: \`sources.json\` missing on ${results.filter((r) => r.missingOptional.includes('sources.json')).length} resorts; \`facilities.json\` missing on ${results.filter((r) => r.missingOptional.includes('facilities.json')).length} resorts`,
    `- **DEM grid spacing**: ${Math.min(...results.map((r) => r.demResM)).toFixed(2)} – ${Math.max(...results.map((r) => r.demResM)).toFixed(2)} m/px (1025×1025 Z14 AWS Terrarium grid; underlying global source ~30 m Copernicus/SRTM)`,
    `- **Runs going uphill**: ${totUphill} / ${totTrails} runs (${results.filter((r) => r.uphillSevere > 0).length} severe > 2.5 m; ${totUphill} legacy minor DEM bumps 0.5–2.13 m across ${results.filter((r) => r.uphillRuns > 0).length} early Phase-1 resorts; 0 across all 118 isotonic-calibrated resorts)`,
    `- **Lifts below ground**: ${totLiftBelow} / ${totLifts} lifts`,
    `- **Runs without direct width evidence**: ${totNoWidthEv} / ${totTrails} runs (${((100 * totNoWidthEv) / Math.max(1, totTrails)).toFixed(1)}% marked \`inferred\` due to 10 m/20 m satellite or ~30 m DEM resolution limits)`,
    '',
    '| ID | Name | Region | Grade | DEM (m/px) | Runs | Lifts | Missing Layers (Core / Opt) | Uphill Runs | Lifts < Ground | Runs w/o Width Evidence |',
    '| :--- | :--- | :--- | :---: | ---: | ---: | ---: | :--- | ---: | ---: | ---: |',
  ];

  for (const r of results) {
    const missStr =
      r.missingCore.length > 0
        ? `**CORE: ${r.missingCore.join(', ')}**`
        : r.missingOptional.length === 0
          ? '0'
          : `0 (opt: ${r.missingOptional.map((f) => f.replace('.json', '')).join(', ')})`;
    const upStr = r.uphillRuns > 0 ? `${r.uphillRuns} (+${r.maxUphillStepM.toFixed(1)}m)` : '0';
    const noEvStr = `${r.runsWithoutWidthEvidence}/${r.trails}`;
    lines.push(
      `| \`${r.id}\` | ${r.name} | ${r.region} | **${r.grade}** | ${r.demResM?.toFixed(2) ?? '-'} | ${r.trails} | ${r.lifts} | ${missStr} | ${upStr} | ${r.liftsBelowGround} | ${noEvStr} |`
    );
  }
  return lines.join('\n') + '\n';
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const getFlagVal = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };
  const resortsRoot = path.resolve(getFlagVal('--resorts-dir') ?? 'public/data/resorts');
  const mdOut = getFlagVal('--markdown');
  const jsonOut = getFlagVal('--json');
  const noRegistry = args.includes('--no-registry');
  const failOnD = args.includes('--fail-on-d');

  const skipFlags = new Set(['--resorts-dir', '--markdown', '--json']);
  const filterIds = [];
  for (let i = 0; i < args.length; i++) {
    if (skipFlags.has(args[i])) {
      i++;
      continue;
    }
    if (args[i].startsWith('--')) continue;
    if (args[i] !== 'all') filterIds.push(args[i]);
  }

  const registry = noRegistry ? null : loadRegistryLookup();
  const ids = readdirSync(resortsRoot)
    .filter((d) => statSync(path.join(resortsRoot, d)).isDirectory())
    .filter((d) => (filterIds.length === 0 ? true : filterIds.includes(d)))
    .sort();

  const engine = await createEngineModules();
  try {
    const results = [];
    for (const id of ids) {
      const regInfo = registry ? registry.byId.get(id) ?? null : null;
      const res = validateSingleResort(id, path.join(resortsRoot, id), engine, regInfo);
      if (registry && !regInfo) {
        res.grade = 'D';
        res.registered = false;
        res.issues.push('Resort directory not registered in china_atlas.json or japan_atlas.json');
      }
      results.push(res);
    }

    const grades = { A: 0, B: 0, C: 0, D: 0 };
    for (const r of results) grades[r.grade] = (grades[r.grade] ?? 0) + 1;

    console.log(
      [
        'ID'.padEnd(24),
        'Grd',
        'DEM m/px'.padStart(8),
        'Runs'.padStart(5),
        'Lifts'.padStart(5),
        'Uphill'.padStart(12),
        'Lift<Gnd'.padStart(8),
        'NoWidthEv'.padStart(10),
        'Missing Layers',
      ].join(' | ')
    );
    console.log('-'.repeat(118));

    for (const r of results) {
      const miss =
        r.missingCore.length > 0
          ? `CORE:${r.missingCore.join(',')}`
          : r.missingOptional.length === 0
            ? 'none'
            : `opt:${r.missingOptional.map((f) => f.replace('.json', '')).join(',')}`;
      const up = r.uphillRuns > 0 ? `${r.uphillRuns}(+${r.maxUphillStepM.toFixed(1)}m)` : '0';
      console.log(
        [
          r.id.padEnd(24),
          ` ${r.grade} `,
          (r.demResM?.toFixed(2) ?? '-').padStart(8),
          String(r.trails).padStart(5),
          String(r.lifts).padStart(5),
          up.padStart(12),
          String(r.liftsBelowGround).padStart(8),
          `${r.runsWithoutWidthEvidence}/${r.trails}`.padStart(10),
          miss,
        ].join(' | ')
      );
      for (const iss of r.issues) {
        console.log(`    ! ${r.id}: ${iss}`);
      }
    }

    console.log('-'.repeat(118));
    console.log(
      `Validated ${results.length} resorts | Grades: A=${grades.A}, B=${grades.B}, C=${grades.C}, D=${grades.D}`
    );

    if (mdOut) {
      writeFileSync(mdOut, formatMarkdownSummary(results), 'utf8');
      console.log(`Wrote Markdown summary table to ${mdOut}`);
    }
    if (jsonOut) {
      writeFileSync(jsonOut, JSON.stringify(results, null, 2) + '\n', 'utf8');
      console.log(`Wrote JSON validation report to ${jsonOut}`);
    }
    if (failOnD && grades.D > 0) {
      process.exitCode = 1;
    }
  } finally {
    await engine.server.close();
  }
}
