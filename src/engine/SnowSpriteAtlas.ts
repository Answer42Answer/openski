import * as THREE from 'three';

/**
 * Procedural 4×4 (16-tile) snow sprite atlas baked once on CPU (~1 ms, zero external assets).
 *
 * Layout (256×256 RGBA8, 64×64 per tile with 3 px zero-alpha border to prevent mip bleed):
 *   Row 0 (tiles  0.. 3): Fine snow grains & sparkling crystal clusters (1.6–7 cm) — 12–15 sharp
 *                         varied crystals with minimal dust binder so fine spray reads crisp
 *   Row 1 (tiles  4.. 7): Jagged fractured snow clumps (5–12 cm) — strongly FBM-eroded asymmetric
 *                         rough snow chunks with trailing splinter crumbs (zero round blobs)
 *   Row 2 (tiles  8..11): Cohesive soft-edged sheet & powder-wave puffs — wide feathery FBM-warped
 *                         edges & low normal contrast so overlapping puffs merge into one breaking sheet
 *   Row 3 (tiles 12..15): Ultra-soft fluffy powder billows & lingering mist — silky Gaussian-like
 *                         feathered snow clouds with very gentle normal relief (zero cotton-ball edges)
 *
 * Channel encoding:
 *   R = alpha / density mask (0..1)
 *   G = optical thickness (0 = thin backlit rim, 1 = dense snow belly)
 *   B = baked 3D surface normal X (0..1 -> -1..+1)
 *   A = baked 3D surface normal Y (0..1 -> -1..+1)
 */

export const SNOW_ATLAS_GRID = 4;
export const SNOW_ATLAS_SIZE = 256;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.12;
  }
  return sum / norm;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface GrainSpeck {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  alpha: number;
  thick: number;
  seed: number;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Pure-JS procedural pixel baker shared by the WebGL DataTexture and offline verification. */
export function buildSnowSpriteAtlasPixels(size = SNOW_ATLAS_SIZE): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const tilePx = size / SNOW_ATLAS_GRID;
  const border = Math.max(2, Math.round(tilePx * 0.05));
  const innerSpan = tilePx - border * 2;

  const alphaGrid = new Float32Array(tilePx * tilePx);
  const heightGrid = new Float32Array(tilePx * tilePx);

  for (let row = 0; row < SNOW_ATLAS_GRID; row++) {
    for (let col = 0; col < SNOW_ATLAS_GRID; col++) {
      const tileId = row * SNOW_ATLAS_GRID + col;
      const seed = 2029 + tileId * 7919;
      const rand = makeRng(seed);

      alphaGrid.fill(0);
      heightGrid.fill(0);

      if (row === 0) {
        // Row 0: Crisp fine snow grains & sparkling crystal micro-clusters (minimal hazy binder)
        const specks: GrainSpeck[] = [];
        const coreN = 3 + (tileId % 2);
        for (let m = 0; m < coreN; m++) {
          const ang = (m / coreN) * Math.PI * 2 + rand() * 1.15;
          const dist = 0.05 + rand() * 0.28;
          const r = 0.095 + rand() * 0.085;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.78 + 0.48 * rand()),
            ry: r * (0.58 + 0.40 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.88 + 0.12 * rand(),
            thick: 0.52 + 0.30 * rand(),
            seed: seed + m * 37,
          });
        }
        const fleckN = 10 + (tileId % 3);
        for (let s = 0; s < fleckN; s++) {
          const ang = (s / fleckN) * Math.PI * 2 + (rand() - 0.5) * 0.72;
          const dist = 0.24 + Math.pow(rand(), 0.72) * 0.60;
          const r = 0.042 + rand() * 0.062;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.72 + 0.56 * rand()),
            ry: r * (0.50 + 0.44 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.60 + 0.36 * rand(),
            thick: 0.18 + 0.42 * rand(),
            seed: seed + 120 + s * 41,
          });
        }

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const r = Math.hypot(u, v);
            const edgeFade = 1 - smoothstep(0.84, 1.0, r);
            if (edgeFade <= 0) continue;

            // Very delicate irregular snow-dust veil (keeps fine grains crisp, never cottony)
            const dustN = fbm(u * 3.8 + 2.1, v * 3.8 + 5.7, seed + 7, 3);
            const dustMask = (1 - smoothstep(0.08, 0.72, r)) * smoothstep(0.44, 0.80, dustN) * 0.20;
            let bestA = dustMask;
            let bestH = dustMask * 0.30;

            for (let g = 0; g < specks.length; g++) {
              const b = specks[g];
              const dx = u - b.cx;
              const dy = v - b.cy;
              const cs = Math.cos(b.rot);
              const sn = Math.sin(b.rot);
              const lx = (dx * cs + dy * sn) / b.rx;
              const ly = (-dx * sn + dy * cs) / b.ry;
              const d = Math.hypot(lx, ly);
              if (d > 1.42) continue;
              const warp = (valueNoise(lx * 2.9 + 4.3, ly * 2.9 + 6.1, b.seed) - 0.5) * 0.58;
              const ed = d + warp;
              const mask = (1 - smoothstep(0.32, 1.0, ed)) * b.alpha;
              if (mask > bestA) {
                bestA = mask;
                const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, ed * ed)));
                bestH = Math.max(bestH, dome * b.thick);
              }
            }
            const idx = py * tilePx + px;
            alphaGrid[idx] = clamp01(bestA) * edgeFade;
            heightGrid[idx] = clamp01(bestH) * edgeFade;
          }
        }
      } else if (row === 1) {
        // Row 1: Jagged, craggy, powdery-edged snow chunks (strongly FBM-eroded, frayed margins)
        const rot = (rand() - 0.5) * 1.4;
        const csR = Math.cos(rot);
        const snR = Math.sin(rot);
        const aspect = 0.70 + 0.36 * rand();

        const crumbs: GrainSpeck[] = [];
        for (let c = 0; c < 6; c++) {
          const ang = (c / 6) * Math.PI * 2 + (rand() - 0.5) * 0.7;
          const dist = 0.44 + rand() * 0.36;
          const r = 0.048 + rand() * 0.068;
          crumbs.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.9 + 0.5 * rand()),
            ry: r * (0.5 + 0.4 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.58 + 0.36 * rand(),
            thick: 0.28 + 0.34 * rand(),
            seed: seed + 250 + c * 53,
          });
        }

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const r = Math.hypot(u, v);
            const edgeFade = 1 - smoothstep(0.84, 1.0, r);
            if (edgeFade <= 0) continue;

            const lu = (u * csR + v * snR) * aspect;
            const lv = (-u * snR + v * csR) / Math.sqrt(aspect);
            const warpX = (fbm(lu * 2.5 + 3.1, lv * 2.5 + 1.9, seed + 11, 2) - 0.5) * 0.54;
            const warpY = (fbm(lu * 2.5 + 7.7, lv * 2.5 + 4.3, seed + 23, 2) - 0.5) * 0.54;
            const nCrag = fbm((lu + warpX) * 3.8 + 2.2, (lv + warpY) * 3.8 + 6.4, seed + 31, 4);
            const nGrain = valueNoise(u * 9.5 + 1.7, v * 9.5 + 4.2, seed + 59);

            const distChunk = Math.hypot(lu + warpX * 0.62, lv + warpY * 0.62);
            const eroded = distChunk + (0.52 - nCrag) * 0.74 + (0.5 - nGrain) * 0.22;
            const coreA = 1 - smoothstep(0.16, 0.55, eroded);
            const powderFringe = (1 - smoothstep(0.30, 0.78, eroded)) * smoothstep(0.34, 0.74, nCrag) * 0.52;
            let bestA = Math.max(coreA, powderFringe);
            let bestH = clamp01(coreA * (0.46 + 0.52 * nCrag) + powderFringe * 0.22);

            for (let c = 0; c < crumbs.length; c++) {
              const b = crumbs[c];
              const dx = u - b.cx;
              const dy = v - b.cy;
              const cs = Math.cos(b.rot);
              const sn = Math.sin(b.rot);
              const lx = (dx * cs + dy * sn) / b.rx;
              const ly = (-dx * sn + dy * cs) / b.ry;
              const d = Math.hypot(lx, ly);
              if (d > 1.4) continue;
              const w = (valueNoise(lx * 3.0 + 2.1, ly * 3.0 + 3.8, b.seed) - 0.5) * 0.6;
              const m = (1 - smoothstep(0.32, 1.0, d + w)) * b.alpha;
              if (m > bestA) {
                bestA = m;
                bestH = Math.max(bestH, m * b.thick);
              }
            }

            const idx = py * tilePx + px;
            alphaGrid[idx] = clamp01(bestA) * edgeFade;
            heightGrid[idx] = clamp01(bestH) * edgeFade;
          }
        }
      } else if (row === 2) {
        // Row 2: Dense opaque-core sculpted sheet & powder-wave billows with feathery FBM-warped
        // outer margins (opaque solid white core inside r < 0.50, zero cotton-ball hard rim!)
        const rot = (rand() - 0.5) * 1.8;
        const cs = Math.cos(rot);
        const sn = Math.sin(rot);
        const aspX = 0.80 + 0.16 * rand();
        const aspY = 0.94 + 0.20 * rand();
        const offX = (rand() - 0.5) * 0.10;
        const offY = (rand() - 0.5) * 0.10;

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const rRaw = Math.hypot(u, v);
            const guard = 1 - smoothstep(0.84, 1.0, rRaw);
            if (guard <= 0) continue;

            const lu = (u - offX) * cs + (v - offY) * sn;
            const lv = -(u - offX) * sn + (v - offY) * cs;

            // Multi-scale curl warp breaks circular silhouettes into billowing turbulent snow plumes
            const wx = (fbm(lu * 2.1 + 3.1, lv * 2.1 + 1.7, seed + 11, 2) - 0.5) * 0.62;
            const wy = (fbm(lu * 2.1 + 8.3, lv * 2.1 + 5.4, seed + 23, 2) - 0.5) * 0.62;
            const warpedR = Math.hypot((lu + wx * 0.58) * aspX, (lv + wy * 0.58) * aspY);

            // Solid opaque interior core (r < 0.52) transitioning to feathery turbulent fringe
            const coreEnv = 1 - smoothstep(0.24, 0.84, warpedR);
            const softEnv = Math.pow(1 - smoothstep(0.12, 0.98, warpedR), 1.25);
            const nBillow = fbm((lu + wx) * 2.8 + 2.4, (lv + wy) * 2.8 + 6.1, seed + 37, 4);
            const nBreak = fbm(u * 5.0 + 9.1, v * 5.0 + 2.2, seed + 71, 3);
            const nGrain = valueNoise(u * 14.0 + 4.3, v * 14.0 + 7.9, seed + 109);

            const wisp = smoothstep(0.14, 0.74, nBillow * 0.64 + nBreak * 0.26 + nGrain * 0.10);
            const fringeA = softEnv * (0.36 + 0.82 * wisp) * smoothstep(0.10, 0.62, softEnv + (nBreak - 0.44) * 0.40);
            const coreA = coreEnv * (0.82 + 0.24 * nBillow);
            const alpha = clamp01(Math.max(coreA, fringeA) * guard);
            // Sculpted dome + billowing cauliflower relief for crisp top-lit vs shaded-belly contrast
            const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, warpedR * warpedR * 1.05)));
            const thick = clamp01(alpha * (0.34 * dome + 0.66 * nBillow));
            const idx = py * tilePx + px;
            alphaGrid[idx] = alpha;
            heightGrid[idx] = thick;
          }
        }
      } else {
        // Row 3: Lush fluffy volumetric powder billows & soft trailing snow clouds
        const stretchAng = (rand() - 0.5) * 1.6;
        const cs = Math.cos(stretchAng);
        const sn = Math.sin(stretchAng);
        const aspX = 0.78 + 0.20 * rand();
        const aspY = 0.90 + 0.20 * rand();

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const rRaw = Math.hypot(u, v);
            const guard = 1 - smoothstep(0.84, 1.0, rRaw);
            if (guard <= 0) continue;

            const lu = u * cs + v * sn;
            const lv = -u * sn + v * cs;
            const curlX = (fbm(lu * 1.9 + 4.5, lv * 1.9 + 2.3, seed + 13, 2) - 0.5) * 0.60;
            const curlY = (fbm(lu * 1.9 + 7.9, lv * 1.9 + 6.7, seed + 29, 2) - 0.5) * 0.60;
            const warpedR = Math.hypot((lu + curlX * 0.54) * aspX, (lv + curlY * 0.54) * aspY);

            // Velvety dense interior with broad feathered rim (fluffy powder cloud, never thin grey haze)
            const softCloud = Math.pow(1 - smoothstep(0.06, 0.99, warpedR), 1.32);
            const nSoft = fbm((lu + curlX) * 2.4 + 1.1, (lv + curlY) * 2.5 + 3.9, seed + 41, 3);
            const nFine = fbm(lu * 5.0 + 6.4, lv * 5.0 + 1.8, seed + 83, 2);

            const density = 0.58 + 0.64 * smoothstep(0.14, 0.76, nSoft * 0.72 + nFine * 0.28);
            const alpha = clamp01(softCloud * guard * density);
            const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, warpedR * warpedR * 0.95)));
            const thick = clamp01(alpha * (0.28 * dome + 0.54 * nSoft));
            const idx = py * tilePx + px;
            alphaGrid[idx] = alpha;
            heightGrid[idx] = thick;
          }
        }
      }

      // Convert heightfield into 3D micro-normals (B = nx, A = ny) and write into RGBA atlas.
      // Grains/clumps keep crisp facet normals (2.4); Row 2 sculpted powder-wave billows keep clear
      // cumulus self-shadow relief (1.05); Row 3 trailing clouds use gentle volume gradients (0.55).
      const gradGain = row <= 1 ? 2.4 : row === 2 ? 1.05 : 0.55;
      for (let py = 0; py < tilePx; py++) {
        const y0 = Math.max(0, py - 1);
        const y1 = Math.min(tilePx - 1, py + 1);
        for (let px = 0; px < tilePx; px++) {
          const x0 = Math.max(0, px - 1);
          const x1 = Math.min(tilePx - 1, px + 1);

          const idx = py * tilePx + px;
          const a = alphaGrid[idx];
          const h = heightGrid[idx];

          const dhdx = (heightGrid[py * tilePx + x1] - heightGrid[py * tilePx + x0]) * gradGain;
          const dhdy = (heightGrid[y1 * tilePx + px] - heightGrid[y0 * tilePx + px]) * gradGain;
          // DataTexture has flipY=false so py increases along +V (upward on quad)
          let nx = -dhdx;
          let ny = -dhdy;
          const nz = 1.0;
          const invLen = 1 / Math.hypot(nx, ny, nz);
          nx *= invLen;
          ny *= invLen;

          const gx = col * tilePx + px;
          const gy = row * tilePx + py;
          const out = (gy * size + gx) * 4;
          data[out] = Math.round(clamp01(a) * 255);
          data[out + 1] = Math.round(clamp01(h) * 255);
          data[out + 2] = Math.round(clamp01(nx * 0.5 + 0.5) * 255);
          data[out + 3] = Math.round(clamp01(ny * 0.5 + 0.5) * 255);
        }
      }
    }
  }

  return data;
}

let cachedAtlas: THREE.DataTexture | null = null;

/** Returns the shared 256×256 procedural snow sprite atlas (baked once, zero allocations thereafter). */
export function getSnowSpriteAtlas(): THREE.DataTexture {
  if (cachedAtlas) return cachedAtlas;
  const pixels = buildSnowSpriteAtlasPixels(SNOW_ATLAS_SIZE);
  const tex = new THREE.DataTexture(pixels, SNOW_ATLAS_SIZE, SNOW_ATLAS_SIZE, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.flipY = false;
  tex.needsUpdate = true;
  cachedAtlas = tex;
  return tex;
}
