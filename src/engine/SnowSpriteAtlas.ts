import * as THREE from 'three';

/**
 * Procedural 4×4 (16-tile) snow sprite atlas baked once on CPU (~1 ms, zero external assets).
 *
 * Layout (256×256 RGBA8, 64×64 per tile with 3 px zero-alpha border to prevent mip bleed):
 *   Row 0 (tiles  0.. 3): Fine snow grains & sparkling crystal clusters (1.6–7 cm) — 14–18 sharp
 *                         varied crystals readable at 5.5 m chase camera without cottony halo
 *   Row 1 (tiles  4.. 7): Jagged fractured snow clumps (5–12 cm) — strongly FBM-eroded asymmetric
 *                         rough snow chunks with trailing splinter crumbs (zero round blobs)
 *   Row 2 (tiles  8..11): Torn asymmetric breaking snow sheet & powder-wave shapes — multi-lobe
 *                         curled silhouettes with FBM-notched ragged margins & detached edge flecks
 *                         (dense interior core with ZERO round cotton-ball outlines or sphere domes)
 *   Row 3 (tiles 12..15): Shredded wispy powder veils, trailing clouds & ground spindrift tendrils —
 *                         directionally streaked FBM filaments with ragged margins & gentle relief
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

interface TornLobe {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  weight: number;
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
        // Row 0: Crisp fine snow grains & sparkling crystal clusters (readable at 5.5 m chase cam)
        const specks: GrainSpeck[] = [];
        const coreN = 4 + (tileId % 2);
        for (let m = 0; m < coreN; m++) {
          const ang = (m / coreN) * Math.PI * 2 + rand() * 1.15;
          const dist = 0.06 + rand() * 0.30;
          const r = 0.125 + rand() * 0.095;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.80 + 0.50 * rand()),
            ry: r * (0.58 + 0.42 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.92 + 0.08 * rand(),
            thick: 0.50 + 0.32 * rand(),
            seed: seed + m * 37,
          });
        }
        const fleckN = 12 + (tileId % 3);
        for (let s = 0; s < fleckN; s++) {
          const ang = (s / fleckN) * Math.PI * 2 + (rand() - 0.5) * 0.72;
          const dist = 0.24 + Math.pow(rand(), 0.72) * 0.60;
          const r = 0.055 + rand() * 0.072;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.74 + 0.56 * rand()),
            ry: r * (0.50 + 0.44 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.68 + 0.32 * rand(),
            thick: 0.20 + 0.42 * rand(),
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

            // Delicate irregular snow-dust binder keeps fine clusters visible without looking blobby
            const dustN = fbm(u * 4.0 + 2.1, v * 4.0 + 5.7, seed + 7, 3);
            const dustMask = (1 - smoothstep(0.10, 0.76, r)) * smoothstep(0.42, 0.78, dustN) * 0.24;
            let bestA = dustMask;
            let bestH = dustMask * 0.32;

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
        // Row 2: Torn, multi-lobed, asymmetric breaking snow sheet & powder-wave shapes.
        // Multiple offset elongated sub-lobes + deep FBM edge notches + torn outer powder flecks
        // eliminate circular cotton-ball outlines while preserving thick interior snow density!
        const mainAng = (rand() - 0.5) * 0.55;
        const lobes: TornLobe[] = [
          // Swept main body lobe (anisotropic, offset from center)
          {
            cx: (rand() - 0.5) * 0.16,
            cy: (rand() - 0.5) * 0.12,
            rx: 0.56 + 0.14 * rand(),
            ry: 0.30 + 0.10 * rand(),
            rot: mainAng,
            weight: 1.0,
          },
          // Curling forward-upper shoulder lobe
          {
            cx: 0.24 + 0.14 * rand(),
            cy: 0.14 + 0.14 * rand(),
            rx: 0.36 + 0.10 * rand(),
            ry: 0.20 + 0.08 * rand(),
            rot: mainAng + 0.35 + (rand() - 0.5) * 0.3,
            weight: 0.88,
          },
          // Torn trailing streamer lobe
          {
            cx: -0.28 - 0.14 * rand(),
            cy: -0.10 + 0.20 * (rand() - 0.5),
            rx: 0.40 + 0.12 * rand(),
            ry: 0.18 + 0.07 * rand(),
            rot: mainAng - 0.28 + (rand() - 0.5) * 0.35,
            weight: 0.82,
          },
          // Asymmetric side tear lobe
          {
            cx: (rand() - 0.5) * 0.32,
            cy: -0.24 - 0.10 * rand(),
            rx: 0.30 + 0.12 * rand(),
            ry: 0.16 + 0.07 * rand(),
            rot: mainAng + (rand() - 0.5) * 0.9,
            weight: 0.72,
          },
        ];

        // Detached fine powder flecks torn off the breaking silhouette
        const flecks: GrainSpeck[] = [];
        for (let f = 0; f < 9; f++) {
          const ang = (f / 9) * Math.PI * 2 + (rand() - 0.5) * 0.65;
          const dist = 0.42 + rand() * 0.38;
          const r = 0.042 + rand() * 0.068;
          flecks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (1.1 + 0.5 * rand()),
            ry: r * (0.55 + 0.45 * rand()),
            rot: mainAng + (rand() - 0.5) * 1.1,
            alpha: 0.42 + 0.42 * rand(),
            thick: 0.24 + 0.30 * rand(),
            seed: seed + 340 + f * 47,
          });
        }

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const rRaw = Math.hypot(u, v);
            const guard = 1 - smoothstep(0.84, 1.0, rRaw);
            if (guard <= 0) continue;

            // Strong multi-scale turbulent curl warp tears lobes into organic breaking snow
            const wx = (fbm(u * 2.4 + 3.1, v * 2.4 + 1.7, seed + 11, 3) - 0.5) * 0.72;
            const wy = (fbm(u * 2.4 + 8.3, v * 2.4 + 5.4, seed + 23, 3) - 0.5) * 0.72;
            const wu = u + wx * 0.52;
            const wv = v + wy * 0.52;

            let shapeField = 0;
            for (let l = 0; l < lobes.length; l++) {
              const lb = lobes[l];
              const dx = wu - lb.cx;
              const dy = wv - lb.cy;
              const cs = Math.cos(lb.rot);
              const sn = Math.sin(lb.rot);
              const lx = (dx * cs + dy * sn) / lb.rx;
              const ly = (-dx * sn + dy * cs) / lb.ry;
              const d = Math.hypot(lx, ly);
              const val = (1 - smoothstep(0.18, 1.06, d)) * lb.weight;
              if (val > shapeField) shapeField = val;
            }

            const nBillow = fbm((u + wx * 0.8) * 3.1 + 2.4, (v + wy * 0.8) * 3.1 + 6.1, seed + 37, 4);
            const nNotch = fbm(u * 5.6 + 9.1, v * 5.6 + 2.2, seed + 71, 3);
            const nFine = valueNoise(u * 13.5 + 4.3, v * 13.5 + 7.9, seed + 109);

            // Bite ragged turbulent notches into the outer perimeter while keeping dense snow body solid
            const tornField = shapeField - (0.56 - nNotch) * 0.54 * (1 - shapeField * 0.58) + (nFine - 0.5) * 0.14;
            const bodyA = smoothstep(0.08, 0.58, tornField) * (0.76 + 0.30 * nBillow);
            const wispA = smoothstep(0.02, 0.36, tornField + (nBillow - 0.42) * 0.32) * 0.44 * nBillow;
            let bestA = Math.max(bodyA, wispA);
            // Turbulent multi-lobe thickness (NO spherical dome -> sprites knit without reading as balls!)
            let bestH = clamp01(bestA * (0.28 * shapeField + 0.58 * nBillow + 0.14 * nFine));

            for (let f = 0; f < flecks.length; f++) {
              const b = flecks[f];
              const dx = u - b.cx;
              const dy = v - b.cy;
              const cs = Math.cos(b.rot);
              const sn = Math.sin(b.rot);
              const lx = (dx * cs + dy * sn) / b.rx;
              const ly = (-dx * sn + dy * cs) / b.ry;
              const d = Math.hypot(lx, ly);
              if (d > 1.35) continue;
              const w = (valueNoise(lx * 3.0 + 1.9, ly * 3.0 + 4.2, b.seed) - 0.5) * 0.55;
              const m = (1 - smoothstep(0.28, 1.0, d + w)) * b.alpha;
              if (m > bestA) {
                bestA = m;
                bestH = Math.max(bestH, m * b.thick);
              }
            }

            const idx = py * tilePx + px;
            alphaGrid[idx] = clamp01(bestA * guard);
            heightGrid[idx] = clamp01(bestH * guard);
          }
        }
      } else {
        // Row 3: Shredded wispy powder veils & streaky ground-spindrift tendrils (ZERO round blobs!)
        const streakAng = (rand() - 0.5) * 0.32;
        const cs = Math.cos(streakAng);
        const sn = Math.sin(streakAng);
        const waveOff = rand() * Math.PI * 2;
        const waveAmp = 0.12 + 0.10 * rand();

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const rRaw = Math.hypot(u, v);
            const guard = 1 - smoothstep(0.84, 1.0, rRaw);
            if (guard <= 0) continue;

            const lu = u * cs + v * sn;
            const lv = -u * sn + v * cs;

            // Sinuous ribbon curvature + anisotropic wind-sheared curl warp
            const snakeBend = Math.sin(lu * 3.1 + waveOff) * waveAmp;
            const curlX = (fbm(lu * 1.8 + 4.5, lv * 2.6 + 2.3, seed + 13, 3) - 0.5) * 0.55;
            const curlY = (fbm(lu * 2.2 + 7.9, lv * 3.2 + 6.7, seed + 29, 3) - 0.5) * 0.52;

            // Elongated wavy streamer core + secondary torn wispy filament
            const dMain = Math.hypot((lu + curlX * 0.42) * 0.88, (lv - snakeBend + curlY * 0.46) * 1.65);
            const dSub = Math.hypot((lu - 0.18 + curlX * 0.5) * 1.05, (lv + 0.24 + snakeBend * 0.6 + curlY * 0.5) * 1.95);
            const envMain = 1 - smoothstep(0.10, 0.96, dMain);
            const envSub = (1 - smoothstep(0.08, 0.90, dSub)) * 0.78;
            const env = Math.max(envMain, envSub);

            // Directionally stretched FBM creates delicate wind-shredded strands & lacy edges
            const nStreak = fbm((lu + curlX * 0.6) * 1.9 + 1.1, (lv + curlY * 0.6) * 4.4 + 3.9, seed + 41, 3);
            const nBreak = fbm(lu * 4.2 + 6.4, lv * 6.0 + 1.8, seed + 83, 3);

            const strand = smoothstep(0.22, 0.78, nStreak * 0.66 + nBreak * 0.34);
            const alpha = clamp01(env * (0.34 + 0.88 * strand) * smoothstep(0.10, 0.55, env + (nStreak - 0.44) * 0.38) * guard);
            const thick = clamp01(alpha * (0.20 * env + 0.55 * nStreak));
            const idx = py * tilePx + px;
            alphaGrid[idx] = alpha;
            heightGrid[idx] = thick;
          }
        }
      }

      // Convert heightfield into 3D micro-normals (B = nx, A = ny) and write into RGBA atlas.
      // Grains/clumps keep crisp facet normals (2.4); Row 2 torn wave shapes keep organic relief (0.85)
      // without spherical ball shading; Row 3 wispy veils/spindrift stay silky smooth (0.42).
      const gradGain = row <= 1 ? 2.4 : row === 2 ? 0.85 : 0.42;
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
