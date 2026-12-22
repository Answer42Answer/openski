import * as THREE from 'three';

/**
 * Procedural 4×4 (16-tile) snow sprite atlas baked once on CPU (~1 ms, zero external assets).
 *
 * Layout (256×256 RGBA8, 64×64 per tile with 3 px zero-alpha border to prevent mip bleed):
 *   Row 0 (tiles  0.. 3): Powdery multi-grain spray clusters (2–7 cm) — 10–14 fine jagged snow
 *                         crystals & specks with a delicate dusty core & open gaps between grains
 *   Row 1 (tiles  4.. 7): Jagged powdery snow clumps (5–12 cm) — strongly FBM-eroded rough snow
 *                         chunks with torn crumbly edges & trailing spray flecks (zero round blobs!)
 *   Row 2 (tiles  8..11): Dense ragged sheet-body puffs (20–42 cm) — asymmetric textured cauliflower
 *                         snow bursts with opaque ridges, torn edges & internal holes
 *   Row 3 (tiles 12..15): Feathery torn rim wisps & pale mist (24–60 cm) — airy tattered snow curls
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

/** Pure-JS procedural pixel baker shared by the WebGL DataTexture and the offline chase-cam rasteriser. */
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
        // Row 0: Powdery multi-grain spray clusters (11–14 fine jagged snow grains + soft airy snow-dust haze)
        const specks: GrainSpeck[] = [];
        // 3–4 medium-fine jagged core grains
        const coreN = 3 + (tileId % 2);
        for (let m = 0; m < coreN; m++) {
          const ang = (m / coreN) * Math.PI * 2 + rand() * 1.1;
          const dist = 0.06 + rand() * 0.26;
          const r = 0.13 + rand() * 0.10;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.8 + 0.45 * rand()),
            ry: r * (0.62 + 0.40 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.90 + 0.10 * rand(),
            thick: 0.65 + 0.25 * rand(),
            seed: seed + m * 37,
          });
        }
        // 9–11 crisp tiny airborne snow crystal flecks around the cluster
        const fleckN = 9 + (tileId % 3);
        for (let s = 0; s < fleckN; s++) {
          const ang = (s / fleckN) * Math.PI * 2 + (rand() - 0.5) * 0.65;
          const dist = 0.26 + Math.pow(rand(), 0.72) * 0.56;
          const r = 0.055 + rand() * 0.075;
          specks.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.75 + 0.55 * rand()),
            ry: r * (0.55 + 0.45 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.65 + 0.33 * rand(),
            thick: 0.25 + 0.45 * rand(),
            seed: seed + 120 + s * 41,
          });
        }

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const r = Math.hypot(u, v);
            const edgeFade = 1 - smoothstep(0.82, 1.0, r);
            if (edgeFade <= 0) continue;

            // Delicate powdery snow-dust binder with natural holes so overlapping clusters knit into a sheet
            const dustN = fbm(u * 3.4 + 2.1, v * 3.4 + 5.7, seed + 7, 3);
            const dustMask = (1 - smoothstep(0.10, 0.80, r)) * smoothstep(0.38, 0.78, dustN) * 0.44;
            let bestA = dustMask;
            let bestH = dustMask * 0.35;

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
              const warp = (valueNoise(lx * 2.8 + 4.3, ly * 2.8 + 6.1, b.seed) - 0.5) * 0.55;
              const ed = d + warp;
              const mask = (1 - smoothstep(0.35, 1.02, ed)) * b.alpha;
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
        // Row 1: Jagged, craggy, powdery-edged snow chunks (strongly FBM-eroded, frayed margins + dust spray)
        const rot = (rand() - 0.5) * 1.4;
        const csR = Math.cos(rot);
        const snR = Math.sin(rot);
        const aspect = 0.72 + 0.35 * rand();

        // 5–7 jagged splinter crumbs flying off the frayed edge (never round polka-dots!)
        const crumbs: GrainSpeck[] = [];
        for (let c = 0; c < 6; c++) {
          const ang = (c / 6) * Math.PI * 2 + (rand() - 0.5) * 0.7;
          const dist = 0.44 + rand() * 0.36;
          const r = 0.055 + rand() * 0.075;
          crumbs.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: r * (0.9 + 0.5 * rand()),
            ry: r * (0.5 + 0.4 * rand()),
            rot: rand() * Math.PI,
            alpha: 0.62 + 0.34 * rand(),
            thick: 0.30 + 0.35 * rand(),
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
            const warpX = (fbm(lu * 2.5 + 3.1, lv * 2.5 + 1.9, seed + 11, 2) - 0.5) * 0.52;
            const warpY = (fbm(lu * 2.5 + 7.7, lv * 2.5 + 4.3, seed + 23, 2) - 0.5) * 0.52;
            const nCrag = fbm((lu + warpX) * 3.8 + 2.2, (lv + warpY) * 3.8 + 6.4, seed + 31, 4);
            const nGrain = valueNoise(u * 9.5 + 1.7, v * 9.5 + 4.2, seed + 59);

            // Asymmetric craggy snow chunk with torn eroded boundary and delicate powdery outer fringe
            const distChunk = Math.hypot(lu + warpX * 0.62, lv + warpY * 0.62);
            const eroded = distChunk + (0.52 - nCrag) * 0.72 + (0.5 - nGrain) * 0.22;
            const coreA = 1 - smoothstep(0.16, 0.56, eroded);
            const powderFringe = (1 - smoothstep(0.32, 0.78, eroded)) * smoothstep(0.34, 0.74, nCrag) * 0.58;
            let bestA = Math.max(coreA, powderFringe);
            let bestH = clamp01(coreA * (0.48 + 0.52 * nCrag) + powderFringe * 0.25);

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
        // Row 2: Dense ragged sheet-body snow bursts (opaque uneven cauliflower texture + torn edges & holes!)
        const puffLobes: GrainSpeck[] = [];
        for (let l = 0; l < 5; l++) {
          const ang = (l / 5) * Math.PI * 2 + rand() * 0.9;
          const dist = 0.08 + rand() * 0.30;
          puffLobes.push({
            cx: Math.cos(ang) * dist,
            cy: Math.sin(ang) * dist,
            rx: 0.38 + rand() * 0.24,
            ry: 0.32 + rand() * 0.22,
            rot: rand() * Math.PI,
            alpha: 0.84 + 0.16 * rand(),
            thick: 0.62 + 0.32 * rand(),
            seed: seed + l * 67,
          });
        }

        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const r = Math.hypot(u, v);
            const radialEnv = 1 - smoothstep(0.42, 0.98, r);
            if (radialEnv <= 0) continue;

            const wx = (fbm(u * 2.4 + 3.1, v * 2.4 + 1.7, seed + 11, 2) - 0.5) * 0.50;
            const wy = (fbm(u * 2.4 + 8.3, v * 2.4 + 5.4, seed + 23, 2) - 0.5) * 0.50;
            const nBillow = fbm((u + wx) * 3.0 + 2.4, (v + wy) * 3.0 + 6.1, seed + 37, 4);
            const nHoles = fbm(u * 5.2 + 9.1, v * 5.2 + 2.2, seed + 71, 3);
            const nSpark = valueNoise(u * 12.0 + 4.3, v * 12.0 + 7.9, seed + 109);

            let base = 0;
            for (let l = 0; l < puffLobes.length; l++) {
              const b = puffLobes[l];
              const dx = u + wx * 0.48 - b.cx;
              const dy = v + wy * 0.48 - b.cy;
              const d = Math.hypot(dx / b.rx, dy / b.ry);
              base = Math.max(base, (1 - smoothstep(0.14, 1.02, d)) * b.alpha);
            }
            // Carve torn rim & genuine holes so sheets look granular & tattered, never uniform smoke
            const wispMask = smoothstep(0.24, 0.74, nBillow * 0.62 + nHoles * 0.26 + nSpark * 0.12);
            const alpha = clamp01(base * radialEnv * (0.24 + 1.06 * wispMask));
            const thick = clamp01(alpha * (0.28 + 0.72 * nBillow));
            const idx = py * tilePx + px;
            alphaGrid[idx] = alpha;
            heightGrid[idx] = thick;
          }
        }
      } else {
        // Row 3: Feathery torn rim wisps & airy trailing mist curls (prominent holes & wispy tendrils)
        const stretchAng = (rand() - 0.5) * 0.8;
        const cs = Math.cos(stretchAng);
        const sn = Math.sin(stretchAng);
        for (let py = border; py < tilePx - border; py++) {
          const v = ((py - border + 0.5) / innerSpan) * 2 - 1;
          for (let px = border; px < tilePx - border; px++) {
            const u = ((px - border + 0.5) / innerSpan) * 2 - 1;
            const r = Math.hypot(u, v);
            const radialEnv = 1 - smoothstep(0.32, 0.98, r);
            if (radialEnv <= 0) continue;

            const lu = u * cs + v * sn;
            const lv = -u * sn + v * cs;
            const curlX = (fbm(lu * 2.2 + 4.5, lv * 2.2 + 2.3, seed + 13, 2) - 0.5) * 0.58;
            const curlY = (fbm(lu * 2.2 + 7.9, lv * 2.2 + 6.7, seed + 29, 2) - 0.5) * 0.58;
            const nA = fbm((lu + curlX) * 3.0 + 1.1, (lv + curlY) * 3.4 + 3.9, seed + 41, 3);
            const nB = fbm(lu * 5.8 + 6.4, lv * 5.8 + 1.8, seed + 83, 2);

            const body = 1 - smoothstep(0.10, 0.92, Math.hypot(lu * 0.86, lv * 1.10));
            const torn = smoothstep(0.32, 0.80, nA * 0.62 + nB * 0.38);
            const alpha = clamp01(body * radialEnv * torn * 1.15);
            const thick = clamp01(alpha * (0.16 + 0.50 * nA));
            const idx = py * tilePx + px;
            alphaGrid[idx] = alpha;
            heightGrid[idx] = thick;
          }
        }
      }

      // Convert heightfield into 3D micro-normals (B = nx, A = ny) and write into RGBA atlas
      const gradGain = row <= 1 ? 2.6 : 1.5;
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
