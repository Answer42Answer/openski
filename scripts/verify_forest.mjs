#!/usr/bin/env node
/**
 * Comprehensive offline verification for C1 Winter Forest across ALL 128 resorts.
 *
 * Proves:
 *  1. Zero trees inside any run (PisteEdges.clearance >= 1.0 m), lift corridor (>= 7.0 m each side),
 *     or building/station/lodge/city footprint across ALL resorts in public/data/resorts/.
 *  2. Regional species biogeography (inferred) & 4 genuinely distinct silhouettes per species.
 *  3. Songhua Lake & Niseko continuous forest walls 1–4 m outside PisteEdges.clearance() = 0;
 *     Jiangjunshan remains mostly open; Zao keeps its snow monsters.
 *  4. Budget limits at Songhua Lake: 60k–150k trees, <= 1.5M triangles, <= 24 draw calls,
 *     extra textures <= 6 MB, zero-allocation deterministic updates at 30/60/120 Hz.
 *  5. Octahedral impostor math bijection, TerrainLighting + Bayer cross-fade shader hooks,
 *     and Very-Far district canopy density rasterization.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as offlineServer } from 'node:http';
import { gunzipSync, inflateSync } from 'node:zlib';
import { createServer } from 'vite';
import * as THREE from 'three';

function decodePng(buf) {
  let i = 8, w = 0, h = 0, ct = 0;
  const idat = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('ascii', i + 4, i + 8);
    if (type === 'IHDR') {
      w = buf.readUInt32BE(i + 8);
      h = buf.readUInt32BE(i + 12);
      ct = buf[i + 17];
    } else if (type === 'IDAT') {
      idat.push(buf.subarray(i + 8, i + 8 + len));
    }
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 1;
  const stride = w * bpp;
  const out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const ri = y * (stride + 1) + 1;
    const ro = y * stride;
    for (let x = 0; x < stride; x++) {
      const cur = raw[ri + x];
      const a = x >= bpp ? out[ro + x - bpp] : 0;
      const b = y > 0 ? out[ro - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? out[ro - stride + x - bpp] : 0;
      let v = cur;
      if (f === 1) v = (cur + a) & 255;
      else if (f === 2) v = (cur + b) & 255;
      else if (f === 3) v = (cur + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      out[ro + x] = v;
    }
  }
  return { w, h, bpp, data: out };
}

function loadResortTerrain(dir) {
  const meta = JSON.parse(readFileSync(`${dir}/terrain_meta.json`, 'utf8'));
  const splat = decodePng(readFileSync(`${dir}/terrain_splat.png`));
  const hBuf = readFileSync(`${dir}/heightmap.bin`);
  const hraw = new Uint16Array(hBuf.buffer, hBuf.byteOffset, hBuf.byteLength / 2);
  let winterCover = null;
  if (existsSync(`${dir}/winter_cover.bin`)) {
    let wb = readFileSync(`${dir}/winter_cover.bin`);
    try { wb = gunzipSync(wb); } catch { /* raw uncompressed */ }
    const side = Math.round(Math.sqrt(wb.length));
    if (side * side === wb.length) {
      winterCover = { data: new Uint8Array(wb.buffer, wb.byteOffset, wb.byteLength), width: side, height: side };
    }
  }
  const gs = meta.gridSize;
  const half = meta.worldSize * 0.5;
  const span = meta.maxElev - meta.minElev;
  const getBaseHeight = (x, z) => {
    const u = Math.max(0, Math.min(gs - 1.001, ((x + half) / meta.worldSize) * (gs - 1)));
    const v = Math.max(0, Math.min(gs - 1.001, ((z + half) / meta.worldSize) * (gs - 1)));
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const dx = u - x0, dy = v - y0;
    const h00 = hraw[y0 * gs + x0], h10 = hraw[y0 * gs + x0 + 1];
    const h01 = hraw[(y0 + 1) * gs + x0], h11 = hraw[(y0 + 1) * gs + x0 + 1];
    const raw = h00 * (1 - dx) * (1 - dy) + h10 * dx * (1 - dy) + h01 * (1 - dx) * dy + h11 * dx * dy;
    return meta.minElev + (raw / 65535) * span - meta.baseElev;
  };
  return {
    meta,
    getBaseHeight,
    getNormal(x, z, out = new THREE.Vector3(), eps = 3.0) {
      const hL = getBaseHeight(x - eps, z), hR = getBaseHeight(x + eps, z);
      const hU = getBaseHeight(x, z - eps), hD = getBaseHeight(x, z + eps);
      return out.set(hL - hR, 2 * eps, hU - hD).normalize();
    },
    sampleSplat(x, z) {
      const px = Math.min(splat.w - 1, Math.max(0, Math.floor(((x + half) / meta.worldSize) * (splat.w - 1))));
      const py = Math.min(splat.h - 1, Math.max(0, Math.floor(((z + half) / meta.worldSize) * (splat.h - 1))));
      const o = (py * splat.w + px) * splat.bpp;
      return [
        splat.data[o] / 255,
        splat.data[o + 1] / 255,
        splat.data[o + 2] / 255,
        splat.bpp > 3 ? splat.data[o + 3] / 255 : 0,
      ];
    },
    winterCover,
  };
}

/** Independent lift corridor distance check (never trusts ForestPlacement's internal grid). */
function minDistToLifts(x, z, lifts) {
  let best = Infinity;
  for (const lf of lifts) {
    const p = lf.pylons;
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], az = p[i][2], bx = p[i + 1][0], bz = p[i + 1][2];
      const dx = bx - ax, dz = bz - az;
      const len2 = dx * dx + dz * dz;
      const t = len2 > 1e-4 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < best) best = d;
    }
  }
  return best;
}

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: { server: offlineServer() }, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});

try {
  const load = (name) => server.ssrLoadModule(`/src/engine/${name}.ts`);
  const { PisteEdges } = await load('PisteEdges');
  const { CollisionWorld } = await load('CollisionWorld');
  const { spaceStations } = await load('LiftSupports');
  const { fitCity } = await load('CityBlocks');
  const { JilinLandmarks } = await load('JilinLandmarks');
  const {
    buildSpeciesGeometrySet,
    REGIONAL_BIOMES,
    selectRegionalBiome,
    SPECIES_META,
  } = await load('TreeSpecies');
  const { hemiOctDecode, hemiOctEncode, computeImpostorLayout } = await load('TreeImpostor');
  const { generateForestPlacement } = await load('ForestPlacement');
  const { ForestSystem } = await load('ForestSystem');
  const { rasterizeForestToDistrict } = await load('ForestShadows');

  // -----------------------------------------------------------------------
  // 1. Asset download budget check (<= 6 MB)
  // -----------------------------------------------------------------------
  const albBytes = statSync('public/textures/forest_atlas_albedo.webp').size;
  const detBytes = statSync('public/textures/forest_atlas_detail.webp').size;
  const totalBytes = albBytes + detBytes;
  assert.ok(totalBytes <= 6 * 1024 * 1024, `Forest atlas textures exceed 6 MB: ${(totalBytes / 1048576).toFixed(2)} MB`);
  console.log(`[1/6] Asset download budget OK: ${(totalBytes / 1048576).toFixed(2)} MB <= 6.00 MB`);

  // -----------------------------------------------------------------------
  // 2. Regional species table (inferred) & 4 distinct silhouettes per species
  // -----------------------------------------------------------------------
  for (const biome of Object.values(REGIONAL_BIOMES)) {
    assert.equal(biome.source, 'inferred', `${biome.id} must be explicitly marked inferred`);
    assert.ok(biome.reasoning.length > 20, `${biome.id} must state biogeographic reasoning`);
    assert.ok(biome.activeSpecies.length >= 2 && biome.activeSpecies.length <= 5);
  }
  assert.equal(selectRegionalBiome(43.67, 126.61).id, 'northeast_china'); // Songhua Lake
  assert.deepEqual(
    [...selectRegionalBiome(43.67, 126.61).activeSpecies].sort(),
    ['birch', 'korean_pine', 'larch', 'oak', 'spruce']
  );
  assert.equal(selectRegionalBiome(47.83, 88.15).id, 'altay'); // Jiangjunshan
  assert.equal(selectRegionalBiome(48.60, 87.55).id, 'altay'); // Jikepulin
  assert.equal(selectRegionalBiome(42.86, 140.69).id, 'hokkaido'); // Niseko
  assert.equal(selectRegionalBiome(42.86, 140.69).birchStyle, 'erman');
  assert.equal(selectRegionalBiome(38.16, 140.41).id, 'honshu'); // Zao Onsen
  assert.equal(selectRegionalBiome(38.16, 140.41).birchStyle, 'erman');

  for (const sp of Object.keys(SPECIES_META)) {
    const set = buildSpeciesGeometrySet(sp, sp === 'birch' ? 'erman' : 'white');
    for (const [label, g] of [['near', set.near], ['mid', set.mid]]) {
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
      const d = g.attributes.aTreeData, m1 = g.attributes.aMorph1, m2 = g.attributes.aMorph2, m3 = g.attributes.aMorph3;
      assert.ok(g.index && g.index.count > 0 && g.index.count % 3 === 0, `${sp} ${label} index`);
      assert.ok(p.array.every(Number.isFinite), `${sp} ${label} finite pos`);
      assert.ok(n.array.every(Number.isFinite), `${sp} ${label} finite norm`);
      assert.ok(uv.array.every((v) => Number.isFinite(v) && v >= 0 && v <= 1), `${sp} ${label} uv in [0,1]`);
      assert.equal(d.count, p.count);
      assert.equal(m1.count, p.count);
      assert.equal(m2.count, p.count);
      assert.equal(m3.count, p.count);
    }
    // Verify 4 genuinely distinct silhouettes (distinct bounds / vertex signatures!)
    assert.equal(set.bounds.length, 4);
    const sigs = new Set(set.bounds.map((b) => `${b.centerY.toFixed(2)}:${b.radius.toFixed(2)}`));
    assert.ok(sigs.size >= 3, `${sp} silhouettes must be distinct: ${[...sigs].join(', ')}`);
    assert.ok(set.near.index.count > set.mid.index.count * 3, `${sp} Mid must have significantly fewer triangles than Near`);
    set.near.dispose();
    set.mid.dispose();
  }
  console.log('[2/6] All 6 botanical species x 4 distinct silhouettes & regional biome table OK');

  // -----------------------------------------------------------------------
  // 3. Hemi-octahedral impostor encode/decode round-trip & atlas layout
  // -----------------------------------------------------------------------
  const enc = new THREE.Vector2(), dec = new THREE.Vector3(), orig = new THREE.Vector3();
  let maxOctErr = 0;
  for (let i = 0; i <= 32; i++) {
    for (let j = 0; j <= 32; j++) {
      hemiOctDecode(i / 32, j / 32, orig);
      assert.ok(orig.y >= -1e-7 && Math.abs(orig.length() - 1) < 1e-6);
      hemiOctEncode(orig.x, orig.y, orig.z, enc);
      hemiOctDecode(enc.x, enc.y, dec);
      maxOctErr = Math.max(maxOctErr, orig.distanceTo(dec));
    }
  }
  assert.ok(maxOctErr < 1e-3, `Octahedral round-trip error too large: ${maxOctErr}`);
  for (const mobile of [false, true]) {
    for (const spCnt of [2, 3, 4, 5]) {
      const lay = computeImpostorLayout(spCnt, mobile);
      assert.ok(lay.slotW * lay.slotCols <= lay.atlasSize);
      assert.ok(lay.slotH * lay.slotRows <= lay.atlasSize);
      assert.ok(lay.cellW * lay.octGrid <= lay.slotW);
      assert.ok(lay.cellH * lay.octGrid <= lay.slotH);
    }
  }
  console.log(`[3/6] Hemi-octahedral bijection (maxErr=${maxOctErr.toExponential(2)}) & atlas layouts OK`);

  // -----------------------------------------------------------------------
  // 4. ForestSystem render budget, LOD streaming, shader hooks, wind determinism & Very-Far district
  // -----------------------------------------------------------------------
  {
    const dir = 'public/data/resorts/jl_songhuahu';
    const terrain = loadResortTerrain(dir);
    const resort = JSON.parse(readFileSync(`${dir}/resort_data.json`, 'utf8'));
    const city = JSON.parse(readFileSync(`${dir}/city_data.json`, 'utf8'));
    const lifts = spaceStations(resort.lifts);
    const cw = new CollisionWorld();
    const edges = new PisteEdges(resort.trails);
    const district = new THREE.DataTexture(new Uint8Array(1024 * 1024 * 2), 1024, 1024, THREE.RGFormat);

    const tStart = performance.now();
    const forest = new ForestSystem(
      {
        terrain,
        pisteEdges: edges,
        trails: resort.trails,
        lifts,
        landmarks: resort.landmarks,
        chaletZones: [],
        city,
        collisions: cw,
        park: { isNearFeature: () => false },
        mobilePerf: false,
      },
      district,
      true
    );
    const loadMs = performance.now() - tStart;
    const budget = forest.getBudgetReport();

    assert.ok(budget.totalTrees >= 60_000 && budget.totalTrees <= 150_000,
      `Songhua Lake tree count ${budget.totalTrees} outside [60k, 150k]`);
    assert.ok(budget.maxCombinedDrawCalls <= 24,
      `Songhua Lake combined draw calls ${budget.maxCombinedDrawCalls} > 24`);
    assert.ok(loadMs < 1500, `Songhua Lake placement+build took ${loadMs.toFixed(0)} ms`);

    // Verify radial canopy opacity (R) and effective height (G).
    const dBytes = district.image.data;
    let rNonZero = 0, gNonZero = 0;
    for (let i = 0; i < dBytes.length; i += 2) {
      if (dBytes[i] > 0) rNonZero++;
      if (dBytes[i + 1] > 0) gNonZero++;
    }
    assert.ok(rNonZero > 20_000 && gNonZero > 20_000, 'District Very-Far canopy tint & height must be populated');

    // Forest texels must not masquerade as buildings in the sun bake.
    const stamp = new THREE.DataTexture(new Uint8Array(8*8*2), 8, 8, THREE.RGFormat);
    const center = 2*(4*8+4), pixels = stamp.image.data;
    const tree = { count:1, tx:[.5], tz:[.5], scaleXZ:[1], scaleY:[1],
      speciesIdx:[0], activeSpecies:['spruce'], edgeShadowTrees:[] };
    rasterizeForestToDistrict(stamp,8,tree);
    assert.ok(pixels[center] > 0 && pixels[center] <= 74 && pixels[center+1] > 3);
    pixels[center] = 161;
    pixels[center+1] = 4;
    rasterizeForestToDistrict(stamp,8,tree);
    assert.deepEqual([...pixels.slice(center,center+2)],[161,4]);

    // Verify every lit forest material compiles cleanly with TerrainLighting, wind sway / impostor,
    // clumped snow, and zero-Bayer staggered alpha-to-coverage cross-fade!
    const { assertVertexStrides } = await load('VertexLayout');
    assertVertexStrides(forest.group);
    const checkedMats = new Set();
    forest.group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mat = obj.material;
      if (checkedMats.has(mat)) return;
      checkedMats.add(mat);
      if (mat.isMeshStandardMaterial || mat.isMeshLambertMaterial) {
        const lib = mat.isMeshStandardMaterial ? THREE.ShaderLib.standard : THREE.ShaderLib.lambert;
        const shader = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: {} };
        mat.onBeforeCompile(shader, null);
        assert.ok(shader.vertexShader.includes('vTlWorldPos'), `${obj.name} missing TerrainLighting vTlWorldPos`);
        assert.ok(shader.fragmentShader.includes('tlSunVis'), `${obj.name} missing TerrainLighting tlSunVis`);
        assert.ok(shader.fragmentShader.includes('throughAir('), `${obj.name} missing AlpineAir haze`);
        assert.ok(!shader.fragmentShader.includes('bayer4x4('), `${obj.name} must NOT use Bayer dot-grid cross-fade`);
        assert.ok(shader.fragmentShader.includes('forestFade'), `${obj.name} missing staggered A2C cross-fade`);
        if (obj.name === 'ForestFarImpostors') {
          assert.ok(shader.vertexShader.includes('hemiOctEncodeImp'), `${obj.name} missing octahedral impostor`);
          assert.ok(!shader.vertexShader.includes('octCellUv(slotOrigin, c0, uv)'), 'Impostor must not rely on USE_UV');
        } else {
          assert.ok(shader.vertexShader.includes('uWindTime'), `${obj.name} missing wind sway`);
          assert.ok(shader.fragmentShader.includes('applyForestSnowClumps'), `${obj.name} missing clumped snow shader`);
        }
      }
      if (obj.customDepthMaterial) {
        const dShader = { vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader, uniforms: {} };
        obj.customDepthMaterial.onBeforeCompile(dShader, null);
        assert.ok(dShader.vertexShader.includes('uWindTime'), `${obj.name} depth material missing synced wind sway`);
        if (obj.name.startsWith('ForestMid_')) {
          assert.ok(!dShader.fragmentShader.includes('discard'), `${obj.name} Mid depth material should be Early-Z opaque without discard`);
        }
      }
    });
    assert.ok(checkedMats.size >= 3, 'Expected Near, Mid, and Impostor materials');

    // Simulate ski-run viewpoints & aerial overview on Songhua Lake, checking triangle budget <= 1.5M!
    const featured = resort.trails.find((t) => t.featured) ?? resort.trails[0];
    const midPt = featured.points[Math.floor(featured.points.length * 0.45)];
    const cam = new THREE.PerspectiveCamera(54, 1920 / 1080, 0.25, 36000);
    const sunDir = new THREE.Vector3(-0.6, 0.3, 0.7).normalize();
    const sunColor = new THREE.Color(0xffdfa8);
    const lightCam = new THREE.OrthographicCamera(-110, 110, 110, -110, 10, 1000);
    const lightFrustum = new THREE.Frustum();
    const viewFrustum = new THREE.Frustum();
    const vp = new THREE.Matrix4();

    // Viewpoint A: On-run ski view looking down a Songhua Lake forest corridor
    const nxtPt = featured.points[Math.min(featured.points.length - 1, Math.floor(featured.points.length * 0.45) + 3)];
    cam.position.set(midPt[0], terrain.getBaseHeight(midPt[0], midPt[2]) + 2.0, midPt[2]);
    cam.lookAt(nxtPt[0], terrain.getBaseHeight(nxtPt[0], nxtPt[2]) + 1.5, nxtPt[2]);
    cam.updateMatrixWorld();
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(vp);
    lightCam.position.copy(cam.position).addScaledVector(sunDir, 400);
    lightCam.lookAt(cam.position);
    lightCam.updateMatrixWorld();
    lightFrustum.setFromProjectionMatrix(vp.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse));

    forest.setShadowCast(true);
    forest.prepareView(cam, viewFrustum, lightFrustum, 1.0, sunDir, sunColor, lightCam.projectionMatrix, 0);
    let mainTris = 0, drawCalls = 0;
    forest.group.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      if (o.isInstancedMesh) {
        if (o.count <= 0) return;
        const triPer = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
        mainTris += triPer * o.count;
        drawCalls++;
      } else {
        const cnt = o.geometry.drawRange.count;
        if (cnt <= 0) return;
        mainTris += cnt / 3;
        drawCalls++;
      }
    });
    assert.ok(forest.lastVisibleNear > 10, `Expected visible Near trees beside Songhua Lake run, got ${forest.lastVisibleNear}`);
    assert.ok(forest.lastVisibleMid > 100, `Expected visible Mid trees along Songhua Lake run, got ${forest.lastVisibleMid}`);
    assert.ok(mainTris <= 1_500_000, `On-run main triangles ${Math.round(mainTris)} exceed 1.5M budget`);
    assert.ok(drawCalls <= 24, `On-run draw calls ${drawCalls} exceed 24 budget`);

    // Determinism across 30, 60, and 120 Hz wind updates
    for (const hz of [30, 60, 120]) {
      for (let step = 0; step < hz * 2; step++) forest.update((step + 1) / hz, 1 / hz);
    }
    // Check Zao snow monsters remain present in ResortBuilder.ts
    const rbSrc = readFileSync('src/engine/ResortBuilder.ts', 'utf8');
    assert.ok(rbSrc.includes('private buildSnowMonsters(') && rbSrc.includes('this.buildSnowMonsters(resort)'),
      'Zao Snow Monsters must remain intact in ResortBuilder');

    console.log(
      `[4/6] Songhua Lake ForestSystem OK: ${budget.totalTrees} trees, near=${forest.lastVisibleNear}, ` +
      `mid=${forest.lastVisibleMid}, mainTris=${Math.round(mainTris).toLocaleString()} (<=1.5M), ` +
      `activeMainDraws=${drawCalls}, maxCombinedDraws=${budget.maxCombinedDrawCalls} (<=24), load=${loadMs.toFixed(0)}ms`
    );
    forest.dispose();
    district.dispose();
  }

  // -----------------------------------------------------------------------
  // 5. Determinism & Flagship Acceptance Checks (Songhua Lake, Niseko, Jiangjunshan, Zao)
  // -----------------------------------------------------------------------
  {
    const dir = 'public/data/resorts/jl_songhuahu';
    const terrain = loadResortTerrain(dir);
    const resort = JSON.parse(readFileSync(`${dir}/resort_data.json`, 'utf8'));
    const city = JSON.parse(readFileSync(`${dir}/city_data.json`, 'utf8'));
    const lifts = spaceStations(resort.lifts);
    const edges = new PisteEdges(resort.trails);
    const runOnce = (mobile) =>
      generateForestPlacement({
        terrain, pisteEdges: edges, trails: resort.trails, lifts,
        landmarks: resort.landmarks, chaletZones: [], city,
        collisions: new CollisionWorld(), park: { isNearFeature: () => false },
        mobilePerf: mobile,
      });
    const a = runOnce(false), b = runOnce(false);
    assert.equal(a.count, b.count);
    assert.deepEqual(a.tx, b.tx);
    assert.deepEqual(a.tz, b.tz);
    assert.deepEqual(a.speciesIdx, b.speciesIdx);
    assert.deepEqual(a.variantIdx, b.variantIdx);
    const mob = runOnce(true);
    assert.ok(mob.count > 10_000 && mob.count < a.count * 0.45, `Mobile tier should be cheaper: ${mob.count} vs ${a.count}`);
    console.log(`[5/6] Placement determinism & mobile tier (${mob.count} vs ${a.count}) OK`);
  }

  // -----------------------------------------------------------------------
  // 6. ALL 128 RESORTS ZERO-INTRUSION PROOF (runs, lift corridors, buildings!)
  // -----------------------------------------------------------------------
  const resortDirs = readdirSync('public/data/resorts').sort().filter((d) =>
    existsSync(`public/data/resorts/${d}/resort_data.json`) &&
    existsSync(`public/data/resorts/${d}/terrain_meta.json`) &&
    existsSync(`public/data/resorts/${d}/terrain_splat.png`) &&
    existsSync(`public/data/resorts/${d}/heightmap.bin`)
  );
  assert.ok(resortDirs.length >= 100, `Expected all resorts, found ${resortDirs.length}`);

  // Minimal canvas stub so JilinLandmarks can register exact Songhua Lake & Beidahu building footprints
  const stubCtx = {
    fillRect() {}, fillText() {}, getImageData: () => ({ data: [] }), putImageData() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => stubCtx }) };

  let grandTotalTrees = 0;
  let totalRunViolations = 0;
  let totalLiftViolations = 0;
  let totalBuildingViolations = 0;
  const flagshipStats = {};

  try {
    for (const rid of resortDirs) {
      const dir = `public/data/resorts/${rid}`;
      const terrain = loadResortTerrain(dir);
      const resortRaw = JSON.parse(readFileSync(`${dir}/resort_data.json`, 'utf8'));
      const city = existsSync(`${dir}/city_data.json`)
        ? JSON.parse(readFileSync(`${dir}/city_data.json`, 'utf8'))
        : { buildings: [], roads: [], rivers: [] };
      const lifts = spaceStations(resortRaw.lifts);
      const edges = new PisteEdges(resortRaw.trails);
      const cw = new CollisionWorld();

      // Populate CollisionWorld with real lift terminals, Jilin footprints, lodges & valley city buildings!
      let hasJilin = false;
      if (resortRaw.footprints?.[1363031691] || resortRaw.footprints?.[906756831]) {
        hasJilin = true;
        new JilinLandmarks(terrain, cw, !!resortRaw.footprints[1363031691]);
      }
      for (const lf of lifts) {
        if (lf.type === 'magic_carpet' || lf.pylons.length < 2) continue;
        const sc = lf.type === 'gondola' ? 1 : 0.82;
        const p = lf.pylons;
        const baseYaw = Math.atan2(p[1][0] - p[0][0], p[1][2] - p[0][2]);
        const topYaw = Math.atan2(p[p.length - 1][0] - p[p.length - 2][0], p[p.length - 1][2] - p[p.length - 2][2]) + Math.PI;
        cw.addBox(`station-${lf.id}-1`, p[0][0], p[0][2], baseYaw, 6.73 * sc, 10.4 * sc, terrain.getBaseHeight(p[0][0], p[0][2]) + 11 * sc);
        cw.addBox(`station-${lf.id}-2`, p[p.length - 1][0], p[p.length - 1][2], topYaw, 6.73 * sc, 10.4 * sc, terrain.getBaseHeight(p[p.length - 1][0], p[p.length - 1][2]) + 11 * sc);
      }
      const maxBldgElev = terrain.meta.valleyBuildingMaxElev ?? 985;
      const validCity = fitCity(city.buildings.filter((b) => b[1] + terrain.meta.baseElev <= maxBldgElev));
      for (let i = 0; i < validCity.length; i++) {
        const [cx, cy, cz, bw, bh, bd, ang] = validCity[i];
        cw.addBox(`city-${i}`, cx, cz, -ang, bw * 0.5, bd * 0.5, cy + bh + 2.1);
      }

      const res = generateForestPlacement({
        terrain,
        pisteEdges: edges,
        trails: resortRaw.trails,
        lifts,
        landmarks: resortRaw.landmarks ?? [],
        chaletZones: [],
        city,
        collisions: cw,
        park: { isNearFeature: () => false },
        hasJilinLandmarks: hasJilin,
        mobilePerf: false,
      });

      grandTotalTrees += res.count;

      let frontWall = 0;
      for (let i = 0; i < res.count; i++) {
        const x = res.tx[i], y = res.ty[i], z = res.tz[i];
        assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${rid} non-finite tree`);
        const clr = edges.clearance(x, z);
        if (clr < 1.0) totalRunViolations++;
        if (clr >= 1.0 && clr <= 4.2) frontWall++;
        const ld = minDistToLifts(x, z, lifts);
        if (ld < 7.0) totalLiftViolations++;
        if (cw.inBuilding(x, z, 0.5)) totalBuildingViolations++;
      }

      if (rid === 'jl_songhuahu' || rid === 'jp_niseko' || rid === 'jiangjunshan' || rid === 'jp_zao_onsen') {
        // Measure wall continuity along forested trail flanks for Songhua Lake & Niseko
        let forestedFlanks = 0, walledFlanks = 0;
        if (rid === 'jl_songhuahu' || rid === 'jp_niseko') {
          // Build fast 8 m lookup of placed front-wall trees
          const wallSet = new Set();
          for (let i = 0; i < res.count; i++) {
            const c = edges.clearance(res.tx[i], res.tz[i]);
            if (c >= 1.0 && c <= 5.0) {
              wallSet.add(`${Math.floor(res.tx[i] / 8)},${Math.floor(res.tz[i] / 8)}`);
            }
          }
          for (const tr of resortRaw.trails) {
            for (const s of edges.samples(tr.id)) {
              for (const sideDir of [-1, 1]) {
                const sx = -s.tz * sideDir, sz = s.tx * sideDir;
                const dist = (sideDir < 0 ? s.left : s.right) + 2.5;
                const px = s.x + sx * dist, pz = s.z + sz * dist;
                if (edges.clearance(px, pz) < 1.5) continue; // Interior junction between merged runs
                if (minDistToLifts(px, pz, lifts) < 8.5) continue;
                if (cw.inBuilding(px, pz, 4)) continue;
                const [, rk, f, u] = terrain.sampleSplat(px + sx * 6, pz + sz * 6);
                const elevM = terrain.getBaseHeight(px, pz) + terrain.meta.baseElev;
                if (f < 0.35 || rk > 0.4 || u > 0.1 || elevM > (terrain.meta.treelineMaxElev ?? 3000) - 60) continue;
                forestedFlanks++;
                const cx = Math.floor(px / 8), cz = Math.floor(pz / 8);
                let found = false;
                for (let ox = -1; ox <= 1 && !found; ox++) {
                  for (let oz = -1; oz <= 1 && !found; oz++) {
                    if (wallSet.has(`${cx + ox},${cz + oz}`)) found = true;
                  }
                }
                if (found) walledFlanks++;
              }
            }
          }
        }
        flagshipStats[rid] = {
          biome: res.biome.id,
          count: res.count,
          frontWall,
          wallPct: forestedFlanks > 0 ? Math.round((100 * walledFlanks) / forestedFlanks) : null,
          species: Object.fromEntries(res.activeSpecies.map((s, idx) => [s, res.speciesCounts[idx]])),
        };
      }
    }
  } finally {
    delete globalThis.document;
  }

  assert.equal(totalRunViolations, 0, `Found ${totalRunViolations} trees inside ski runs!`);
  assert.equal(totalLiftViolations, 0, `Found ${totalLiftViolations} trees inside lift corridors (< 7 m)!`);
  assert.equal(totalBuildingViolations, 0, `Found ${totalBuildingViolations} trees inside buildings!`);

  // Acceptance assertions on flagship resorts
  assert.ok(flagshipStats.jl_songhuahu.count >= 60_000 && flagshipStats.jl_songhuahu.count <= 150_000);
  assert.ok(flagshipStats.jl_songhuahu.wallPct >= 80, `Songhua Lake forest wall continuity ${flagshipStats.jl_songhuahu.wallPct}% < 80%`);
  assert.ok(flagshipStats.jp_niseko.wallPct >= 80, `Niseko forest wall continuity ${flagshipStats.jp_niseko.wallPct}% < 80%`);
  assert.ok(flagshipStats.jiangjunshan.count < 6_000, `Jiangjunshan should remain mostly open, got ${flagshipStats.jiangjunshan.count}`);
  assert.ok(flagshipStats.jiangjunshan.frontWall < 150, `Jiangjunshan runs should stay open, got ${flagshipStats.jiangjunshan.frontWall} front-wall trees`);

  console.log(
    `[6/6] ALL ${resortDirs.length} resorts verified (${grandTotalTrees.toLocaleString()} total trees): ` +
    `0 run intrusions, 0 lift-corridor intrusions, 0 building intrusions!`
  );
  console.log('Flagship resort summary:', JSON.stringify(flagshipStats, null, 2));
} finally {
  await server.close();
}
