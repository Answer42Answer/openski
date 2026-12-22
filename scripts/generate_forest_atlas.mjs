#!/usr/bin/env node
/**
 * Procedural Botanical Atlas Generator for OpenSki Winter Forest (C2).
 *
 * Generates two 2048x2048 RGBA PNG textures under public/textures/ (converted to .webp):
 *   1. forest_atlas_albedo.png  — Deep-winter sRGB albedo + crisp foliage/twig alpha (dilated for mipmaps)
 *   2. forest_atlas_detail.png  — RG tangent normal, B snow-clump mask, A fine AO
 *
 * Layout (power-of-2 mipmap-safe 4x4 grid of 512x512 tiles; top row split into 8 256x512 bark strips):
 *   Row 0 (y=0..511, UV v=0.75..1.00): 8 seamless vertical bark strips (256x512 each)
 *     0: Spruce bark              1: Korean Pine bark (weathered winter grey-cinnamon)
 *     2: Sakhalin/Maries Fir      3: Siberian/Changbai Larch (cool ash-umber)
 *     4: Asian White Birch (shaded grey-cream, NOT flat pure white)
 *     5: Erman's Birch (muted warm buff-grey, peeling strips)
 *     6: Mongolian Oak (dark charcoal-ash)
 *     7: Dark rugged lower-birch / frosted timber bark
 *   Row 1 (y=512..1023, UV v=0.50..0.75):
 *     (0,1) spruce_A (drooping snow-pillowed bough)  (1,1) spruce_B (pointed conical spire/upper spray)
 *     (2,1) korean_pine_A (deep winter bough tuft)   (3,1) korean_pine_B (snow-clumped upper crown tuft)
 *   Row 2 (y=1024..1535, UV v=0.25..0.50):
 *     (0,2) fir_A (heavy-snow drooping fir bough)    (1,2) fir_B (pointed snow-capped fir spire/upper)
 *     (2,2) larch_A (desaturated bare larch twigs)   (3,2) larch_B (pointed fine winter larch spire)
 *   Row 3 (y=1536..2047, UV v=0.00..0.25):
 *     (0,3) birch_A (Asian white birch winter twigs) (1,3) birch_B (Erman birch winter twigs)
 *     (2,3) oak_A (bare rugged winter oak twigs)     (3,3) oak_B (sparse dull-brown dormant oak leaves)
 *
 * Zero external dependencies — pure Node.js typed arrays + built-in zlib PNG encoder.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 2048;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, px, py, seed) {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let h = Math.imul(x + seed * 37, 374761393) + Math.imul(y + seed * 101, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function pnoise(u, v, px, py, seed) {
  const x = u * px, y = v * py;
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, px, py, seed);
  const b = hash2(ix + 1, iy, px, py, seed);
  const c = hash2(ix, iy + 1, px, py, seed);
  const d = hash2(ix + 1, iy + 1, px, py, seed);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

function pfbm(u, v, px, py, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, fx = px, fy = py;
  for (let i = 0; i < octaves; i++) {
    sum += amp * pnoise(u, v, fx, fy, seed + i * 19);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Framebuffers: RGBA float buffers in linear light
const albR = new Float32Array(SIZE * SIZE);
const albG = new Float32Array(SIZE * SIZE);
const albB = new Float32Array(SIZE * SIZE);
const albA = new Float32Array(SIZE * SIZE);
const heightBuf = new Float32Array(SIZE * SIZE);
const snowBuf = new Float32Array(SIZE * SIZE);
const aoBuf = new Float32Array(SIZE * SIZE);
aoBuf.fill(1.0);

function blendPixel(x, y, r, g, b, a, h, snow, ao, xMin, xMax, yMin, yMax) {
  if (x < xMin || x >= xMax || y < yMin || y >= yMax || a <= 0.001) return;
  const idx = y * SIZE + x;
  const dstA = albA[idx];
  const outA = a + dstA * (1 - a);
  if (outA > 1e-5) {
    const wSrc = a / outA;
    const wDst = 1 - wSrc;
    albR[idx] = albR[idx] * wDst + r * wSrc;
    albG[idx] = albG[idx] * wDst + g * wSrc;
    albB[idx] = albB[idx] * wDst + b * wSrc;
    albA[idx] = outA;
    heightBuf[idx] = Math.max(heightBuf[idx] * (1 - a * 0.45), h);
    snowBuf[idx] = snowBuf[idx] * (1 - a * 0.88) + snow * (a * 0.88);
    aoBuf[idx] = aoBuf[idx] * (1 - a * 0.72) + ao * (a * 0.72);
  }
}

/** Draw anti-aliased tapered cylindrical capsule segment (twigs, needles, shoots). */
function drawStroke(
  x0, y0, x1, y1, r0, r1,
  colA, colB,
  hVal, snowVal, aoVal,
  alphaScale,
  bounds
) {
  const [xMin, xMax, yMin, yMax] = bounds;
  const maxR = Math.max(r0, r1) + 1.5;
  const minX = Math.max(xMin, Math.floor(Math.min(x0, x1) - maxR));
  const maxX = Math.min(xMax - 1, Math.ceil(Math.max(x0, x1) + maxR));
  const minY = Math.max(yMin, Math.floor(Math.min(y0, y1) - maxR));
  const maxY = Math.min(yMax - 1, Math.ceil(Math.max(y0, y1) + maxR));

  const dx = x1 - x0, dy = y1 - y0;
  const len2 = Math.max(1e-5, dx * dx + dy * dy);
  const invLen = 1 / Math.sqrt(len2);
  let nx = -dy * invLen, ny = dx * invLen;
  if (ny > 0) { nx = -nx; ny = -ny; }

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const vx = px - x0, vy = py - y0;
      const t = clamp((vx * dx + vy * dy) / len2, 0, 1);
      const cx = x0 + dx * t, cy = y0 + dy * t;
      const ex = px - cx, ey = py - cy;
      const d = Math.hypot(ex, ey);
      const rad = lerp(r0, r1, t);
      if (d > rad + 1.1) continue;
      const cov = clamp((rad + 0.85 - d) / 1.35, 0, 1) * alphaScale;
      if (cov <= 0.005) continue;
      const crown = Math.sqrt(Math.max(0, 1 - Math.min(1, (d / Math.max(0.5, rad)) ** 2)));
      const side = (ex * nx + ey * ny) / Math.max(0.5, rad);
      const shade = 0.80 + 0.20 * crown + 0.14 * clamp(side, -1, 1);
      const r = clamp(lerp(colA[0], colB[0], t) * shade, 0, 1);
      const g = clamp(lerp(colA[1], colB[1], t) * shade, 0, 1);
      const b = clamp(lerp(colA[2], colB[2], t) * shade, 0, 1);
      const localH = hVal * (0.52 + 0.48 * crown);
      const localSnow = clamp(snowVal + 0.12 * clamp(side, 0, 1), 0, 1);
      blendPixel(px, py, r, g, b, cov, localH, localSnow, aoVal * (0.76 + 0.24 * crown), xMin, xMax, yMin, yMax);
    }
  }
}

/**
 * Paint a lumpy 3D snow-pillow clump into the detail/height/snow-mask buffers (plus subtle frost tint
 * on albedo when albedoMix > 0). Because the primary snow color is driven in 3D via `detail.b` + world
 * normal.y in ForestShading.ts, upper bough faces build thick unbroken snow cushions while drooping
 * undersides stay 100% deep dark evergreen!
 */
function drawSnowPillow(cx, cy, rx, ry, intensity, rng, bounds, albedoMix = 0.22) {
  const [xMin, xMax, yMin, yMax] = bounds;
  const lobes = 3 + Math.floor(rng() * 3);
  const lobeData = [];
  for (let l = 0; l < lobes; l++) {
    const f = lobes === 1 ? 0 : (l / (lobes - 1) - 0.5) * 2;
    const lx = cx + f * rx * 0.50 + (rng() - 0.5) * rx * 0.22;
    const ly = cy + Math.abs(f) * ry * 0.18 + (rng() - 0.5) * ry * 0.20;
    const lrx = rx * (0.46 + 0.34 * rng()) * (1.0 - Math.abs(f) * 0.22);
    const lry = ry * (0.50 + 0.36 * rng()) * (1.0 - Math.abs(f) * 0.18);
    lobeData.push([lx, ly, lrx, lry, rng() * 100]);
  }

  const padX = rx * 1.4 + 4;
  const padY = ry * 1.4 + 4;
  const minX = Math.max(xMin, Math.floor(cx - padX));
  const maxX = Math.min(xMax - 1, Math.ceil(cx + padX));
  const minY = Math.max(yMin, Math.floor(cy - padY));
  const maxY = Math.min(yMax - 1, Math.ceil(cy + padY));

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const idx = py * SIZE + px;
      const baseA = albA[idx];
      if (baseA < 0.20) continue;

      let bestDome = 0;
      let bestNy = 0;
      for (let l = 0; l < lobeData.length; l++) {
        const [lx, ly, lrx, lry, ph] = lobeData[l];
        const dx = (px - lx) / Math.max(2, lrx);
        const dy = (py - ly) / Math.max(2, lry);
        const r = Math.hypot(dx, dy);
        if (r > 1.28) continue;
        const warp =
          0.15 * Math.sin(px * 0.27 + py * 0.19 + ph) +
          0.10 * Math.cos(px * 0.58 - py * 0.51 + ph * 1.6) +
          0.06 * Math.sin(px * 1.18 + py * 1.07 - ph * 0.8);
        const effR = r + warp;
        if (effR < 1.0) {
          const dome = Math.sqrt(Math.max(0, 1.0 - effR * effR));
          if (dome > bestDome) {
            bestDome = dome;
            bestNy = dy;
          }
        }
      }
      if (bestDome <= 0.04) continue;

      const foliageGate = smoothstep(0.20, 0.65, baseA);
      const clump = smoothstep(0.06, 0.42, bestDome) * intensity * foliageGate;
      if (clump < 0.02) continue;

      // Always write full lumpy 3D snow-pillow height & clump mask into detail channels!
      const targetMask = clamp(0.55 + 0.45 * bestDome, 0, 1);
      snowBuf[idx] = Math.max(snowBuf[idx], lerp(snowBuf[idx], targetMask, clump));
      const pillowH = clamp(0.62 + 0.38 * bestDome, 0, 1);
      heightBuf[idx] = Math.max(heightBuf[idx], lerp(heightBuf[idx], pillowH, clump * 0.88));
      aoBuf[idx] = lerp(aoBuf[idx], clamp(0.84 - bestNy * 0.14 + bestDome * 0.16, 0.72, 1.0), clump * 0.5);

      // Subtle cool rime-frost hint in albedo (keeps undersides dark evergreen when shader snowMask=0!)
      if (albedoMix > 0.005) {
        const a = clamp(clump * albedoMix, 0, 0.45);
        const topCrest = clamp(0.56 - bestNy * 0.42 + bestDome * 0.24, 0, 1);
        const sr = lerp(0.28, 0.54, topCrest);
        const sg = lerp(0.36, 0.60, topCrest);
        const sb = lerp(0.46, 0.68, topCrest);
        albR[idx] = lerp(albR[idx], sr, a);
        albG[idx] = lerp(albG[idx], sg, a);
        albB[idx] = lerp(albB[idx], sb, a);
      }
    }
  }
}

// =========================================================================
// 1. ROW 0 (y = 0..511): 8 SEAMLESS BARK STRIPS (256x512 each)
// =========================================================================
function generateBarkStrip(stripIdx, cfg) {
  const x0 = stripIdx * 256;
  const w = 256, h = 512;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = y * SIZE + (x0 + x);

      const warp = pfbm(u, v, 4, 4, 3, cfg.seed + 3) * 0.14;
      const ridge = pfbm(u + warp, v, cfg.fx, cfg.fy, 5, cfg.seed);
      const crag = 1 - Math.abs(ridge * 2 - 1);
      const fine = pfbm(u, v, 32, 32, 3, cfg.seed + 71);

      let r, g, b, elev, snowCatch, ao;

      if (cfg.kind === 'birch' || cfg.kind === 'erman_birch') {
        // Shaded grey-cream papery birch bark (NEVER blinding pure white!) with crisp lenticels & fissures
        const bands = pfbm(u * 0.5, v, 4, 18, 4, cfg.seed + 11);
        const shadePatch = pfbm(u, v, 4, 6, 3, cfg.seed + 17);
        const lenticel = pnoise(u, v, 10, 86, cfg.seed + 29);
        const dash = smoothstep(0.69, 0.82, lenticel) * (0.65 + 0.35 * pnoise(u, v, 4, 24, cfg.seed + 41));
        const peel = smoothstep(0.60, 0.80, pfbm(u, v, 8, 14, 3, cfg.seed + 55));
        const knot = smoothstep(0.80, 0.90, pfbm(u, v, 6, 10, 4, cfg.seed + 89));

        // Calibrated in linear light so under noon sun (intensity 3.6 + hemi 1.78) bark shows clear
        // 3D cylindrical tonal roll-off from cool-warm grey-cream (~0.62 sRGB) to slate-grey shadow!
        const baseCol = cfg.kind === 'erman_birch'
          ? [0.29, 0.24, 0.20] // Muted warm creamy-taupe Erman's birch (linear)
          : [0.33, 0.32, 0.29]; // Realistic silvery grey-cream Asian white birch (linear)
        const underCol = cfg.kind === 'erman_birch'
          ? [0.135, 0.082, 0.056] // Muted peeling cinnamon-umber inner bark
          : [0.165, 0.148, 0.130]; // Weathered grey-tan papery curls
        const darkCol = [0.018, 0.017, 0.018];

        r = lerp(baseCol[0], underCol[0], peel * (cfg.kind === 'erman_birch' ? 0.58 : 0.34));
        g = lerp(baseCol[1], underCol[1], peel * (cfg.kind === 'erman_birch' ? 0.58 : 0.34));
        b = lerp(baseCol[2], underCol[2], peel * (cfg.kind === 'erman_birch' ? 0.58 : 0.34));

        const mod = (0.76 + 0.28 * bands) * (0.86 + 0.24 * shadePatch) + 0.06 * (fine - 0.5);
        r *= mod; g *= mod; b *= mod;

        const darkMix = clamp(dash * 0.86 + knot * 0.92, 0, 0.95);
        r = lerp(r, darkCol[0], darkMix);
        g = lerp(g, darkCol[1], darkMix);
        b = lerp(b, darkCol[2], darkMix);

        elev = clamp(0.56 + 0.24 * bands - 0.36 * dash - 0.42 * knot + 0.18 * peel, 0.05, 1.0);
        snowCatch = clamp(0.08 + 0.14 * peel, 0, 0.35);
        ao = clamp(0.90 - 0.38 * dash - 0.46 * knot - 0.10 * peel, 0.38, 0.96);
      } else if (cfg.kind === 'fir') {
        const plates = pfbm(u, v, 10, 20, 4, cfg.seed + 5);
        const blister = smoothstep(0.75, 0.88, pnoise(u, v, 14, 48, cfg.seed + 37));
        const lichen = smoothstep(0.72, 0.86, pfbm(u, v, 8, 12, 3, cfg.seed + 61));
        r = lerp(cfg.dark[0], cfg.light[0], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        g = lerp(cfg.dark[1], cfg.light[1], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        b = lerp(cfg.dark[2], cfg.light[2], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        r = lerp(r, 0.28, lichen * 0.18) + blister * 0.03;
        g = lerp(g, 0.30, lichen * 0.18) + blister * 0.03;
        b = lerp(b, 0.29, lichen * 0.18) + blister * 0.03;
        elev = 0.45 + 0.32 * plates + 0.20 * blister;
        snowCatch = clamp(0.14 + 0.22 * blister, 0, 0.5);
        ao = clamp(0.70 + 0.28 * plates, 0.50, 1.0);
      } else {
        const plates = smoothstep(0.24, 0.78, crag * 0.72 + ridge * 0.28);
        const crack = smoothstep(0.32, 0.08, crag);
        const cross = pnoise(u, v, cfg.fx, cfg.fy * 4, cfg.seed + 43);
        const plateBreak = smoothstep(0.76, 0.90, cross) * 0.45;
        const hPlate = clamp(plates * (1 - plateBreak) - crack * 0.45 + (fine - 0.5) * 0.16, 0, 1);

        r = lerp(cfg.dark[0], cfg.light[0], hPlate);
        g = lerp(cfg.dark[1], cfg.light[1], hPlate);
        b = lerp(cfg.dark[2], cfg.light[2], hPlate);

        const warmPatch = pfbm(u, v, 6, 8, 3, cfg.seed + 97);
        r *= 0.88 + 0.22 * warmPatch;
        g *= 0.88 + 0.22 * warmPatch;
        b *= 0.88 + 0.20 * warmPatch;

        const frost = cfg.frostAmt * smoothstep(0.46, 0.86, crack * 0.65 + (1 - plates) * 0.35 + fine * 0.35);
        r = lerp(r, 0.68, frost);
        g = lerp(g, 0.75, frost);
        b = lerp(b, 0.84, frost);

        elev = clamp(0.14 + 0.78 * hPlate + 0.08 * fine, 0, 1);
        snowCatch = clamp(0.14 + 0.42 * crack + cfg.frostAmt * 0.30, 0, 0.88);
        ao = clamp(0.44 + 0.54 * hPlate, 0.40, 1.0);
      }

      albR[idx] = clamp(r, 0, 1);
      albG[idx] = clamp(g, 0, 1);
      albB[idx] = clamp(b, 0, 1);
      albA[idx] = 1.0;
      heightBuf[idx] = elev;
      snowBuf[idx] = snowCatch;
      aoBuf[idx] = ao;
    }
  }
}

const BARK_CONFIGS = [
  { kind: 'furrowed', seed: 101, fx: 18, fy: 6, dark: [0.020, 0.017, 0.016], light: [0.092, 0.072, 0.060], frostAmt: 0.10 }, // 0: Spruce (deep dark alpine brown-grey)
  { kind: 'furrowed', seed: 202, fx: 13, fy: 5, dark: [0.024, 0.017, 0.014], light: [0.118, 0.078, 0.056], frostAmt: 0.10 }, // 1: Korean Pine (weathered grey-cinnamon)
  { kind: 'fir',      seed: 303, fx: 11, fy: 8, dark: [0.044, 0.045, 0.047], light: [0.145, 0.146, 0.148], frostAmt: 0.14 }, // 2: Sakhalin/Maries Fir (cool ash grey)
  { kind: 'furrowed', seed: 404, fx: 20, fy: 5, dark: [0.022, 0.019, 0.018], light: [0.104, 0.082, 0.068], frostAmt: 0.12 }, // 3: Larch (cool weathered ash-umber)
  { kind: 'birch',    seed: 505, fx: 10, fy: 16, dark: [0.018, 0.017, 0.017], light: [0.33, 0.32, 0.29], frostAmt: 0.05 },    // 4: Asian White Birch (shaded grey-cream!)
  { kind: 'erman_birch', seed: 606, fx: 10, fy: 16, dark: [0.024, 0.020, 0.019], light: [0.29, 0.24, 0.20], frostAmt: 0.06 }, // 5: Erman's Birch (warm buff-grey!)
  { kind: 'furrowed', seed: 707, fx: 22, fy: 4, dark: [0.016, 0.015, 0.015], light: [0.080, 0.074, 0.068], frostAmt: 0.14 }, // 6: Mongolian Oak (dark charcoal-ash)
  { kind: 'furrowed', seed: 808, fx: 18, fy: 6, dark: [0.018, 0.018, 0.019], light: [0.095, 0.092, 0.088], frostAmt: 0.18 }, // 7: Dark fissured lower birch / frosted bough
];
for (let i = 0; i < BARK_CONFIGS.length; i++) generateBarkStrip(i, BARK_CONFIGS[i]);

// =========================================================================
// 2. ROWS 1..3: 12 HIGH-RES (512x512) DEEP-WINTER BOTANICAL CARDS
// =========================================================================

/**
 * Paint a dense winter conifer bough spray (or tapered pointed conical spire tip when opts.spireTip = true).
 * Designed to tightly fill our trimmed 6/9-vertex kite bough geometry (minimizing transparent overdraw!)
 * with deep desaturated alpine evergreen needles and cohesive clumped snow pillows on upper ridges.
 */
function paintConiferCard(col, row, opts) {
  const x0 = col * 512, y0 = row * 512;
  const bounds = [x0 + 4, x0 + 508, y0 + 4, y0 + 508];
  const rng = makeRng(opts.seed);

  const shoots = [];
  const rootX = x0 + 256;
  const rootY = y0 + (opts.spireTip ? 496 : 492);

  function addShoot(sx, sy, angle, len, thick, depth) {
    const steps = depth === 0 ? 11 : 6;
    let cx = sx, cy = sy, a = angle;
    const pts = [[cx, cy]];
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      a += (rng() - 0.5) * opts.curveJitter + (depth > 0 ? Math.sign(angle) * opts.droopBias * (0.6 + 0.8 * f) : 0);
      const stepL = len / steps;
      cx += Math.sin(a) * stepL;
      cy -= Math.cos(a) * stepL;
      pts.push([cx, cy]);
    }
    shoots.push({ pts, thick, depth, angle });

    if (depth < opts.maxDepth) {
      const subCount = depth === 0 ? opts.primaryForks : opts.secondaryForks;
      for (let k = 0; k < subCount; k++) {
        const frac = opts.spireTip
          ? (0.06 + (k / Math.max(1, subCount - 1)) * 0.84)
          : (0.10 + (k / Math.max(1, subCount - 1)) * 0.80 + (rng() - 0.5) * 0.04);
        const idx = clamp(Math.floor(frac * (pts.length - 1)), 1, pts.length - 1);
        const [fx, fy] = pts[idx];
        const side = k % 2 === 0 ? -1 : 1;
        // Spire tip narrows steadily to a sharp feathery alpine needle point at the apex!
        const taper = opts.spireTip
          ? Math.pow(Math.max(0.05, 1.0 - frac * 0.94), 0.95)
          : Math.sin(Math.pow(clamp(frac, 0.05, 0.98), 0.72) * Math.PI * 0.92);
        const spread = opts.forkAngle * (0.78 + 0.36 * rng()) * (opts.spireTip ? (1.08 - frac * 0.48) : (1.12 - frac * 0.42));
        const subLen = len * (opts.spireTip ? 0.56 : 0.62) * (0.82 + 0.34 * rng()) * taper;
        if (subLen > 18) {
          addShoot(fx, fy, angle + side * spread, subLen, thick * 0.58, depth + 1);
        }
      }
    }
  }

  // Primary spine + dense flanking basal/shoulder boughs cleanly framed inside [22..490] with feathery tips!
  addShoot(rootX, rootY, (rng() - 0.5) * 0.04, opts.spireTip ? 452 : 438, 8.8, 0);
  if (opts.spireTip) {
    // Broad lower skirt tapering cleanly into a narrow feathery spire point at top (y=24)!
    addShoot(rootX - 5, rootY - 24, -0.76 + (rng() - 0.5) * 0.08, 212, 5.4, 1);
    addShoot(rootX + 5, rootY - 24,  0.76 + (rng() - 0.5) * 0.08, 212, 5.4, 1);
    addShoot(rootX - 5, rootY - 82, -0.70 + (rng() - 0.5) * 0.08, 200, 4.8, 1);
    addShoot(rootX + 5, rootY - 82,  0.70 + (rng() - 0.5) * 0.08, 200, 4.8, 1);
    addShoot(rootX - 4, rootY - 152, -0.58 + (rng() - 0.5) * 0.08, 160, 4.2, 1);
    addShoot(rootX + 4, rootY - 152,  0.58 + (rng() - 0.5) * 0.08, 160, 4.2, 1);
    addShoot(rootX - 3, rootY - 232, -0.44 + (rng() - 0.5) * 0.08, 110, 3.4, 1);
    addShoot(rootX + 3, rootY - 232,  0.44 + (rng() - 0.5) * 0.08, 110, 3.4, 1);
  } else {
    // Full drooping bough hood cleanly tapered to a feathery point at top & margins (zero flat cropped borders!)
    addShoot(rootX - 5, rootY - 38, -0.56 + (rng() - 0.5) * 0.08, 215, 5.4, 1);
    addShoot(rootX + 5, rootY - 38,  0.56 + (rng() - 0.5) * 0.08, 215, 5.4, 1);
    addShoot(rootX - 5, rootY - 112, -0.76 + (rng() - 0.5) * 0.08, 212, 4.9, 1);
    addShoot(rootX + 5, rootY - 112,  0.76 + (rng() - 0.5) * 0.08, 212, 4.9, 1);
    addShoot(rootX - 4, rootY - 196, -0.64 + (rng() - 0.5) * 0.08, 168, 4.2, 1);
    addShoot(rootX + 4, rootY - 196,  0.64 + (rng() - 0.5) * 0.08, 168, 4.2, 1);
    addShoot(rootX - 3, rootY - 282, -0.46 + (rng() - 0.5) * 0.08, 112, 3.5, 1);
    addShoot(rootX + 3, rootY - 282,  0.46 + (rng() - 0.5) * 0.08, 112, 3.5, 1);
  }

  // Pass 1: Dense shadowed deep-winter inner needle bed (eliminates holes & transparent overdraw!)
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const [ax, ay] = sh.pts[i], [bx, by] = sh.pts[i + 1];
      const segAngle = Math.atan2(bx - ax, -(by - ay));
      const count = opts.needlesPerSeg + 2;
      for (let n = 0; n < count; n++) {
        const u = (n + rng()) / count;
        const px = lerp(ax, bx, u), py = lerp(ay, by, u);
        for (const side of [-1, 1]) {
          const nAng = segAngle + side * (opts.needleSpread * (0.52 + 0.62 * rng())) + (rng() - 0.5) * 0.22;
          const nLen = opts.needleLen * (0.74 + 0.52 * rng()) * (sh.depth === 0 ? 1.12 : 0.90);
          const tx = px + Math.sin(nAng) * nLen;
          const ty = py - Math.cos(nAng) * nLen;
          const dShade = 0.58 + 0.28 * rng();
          const c0 = opts.needleDark.map(v => v * dShade);
          const c1 = opts.needleMid.map(v => v * (0.76 + 0.24 * rng()));
          // Lower hanging needles carry low snow-mask (0.14) so dark evergreen rims always peek out cleanly
          drawStroke(px, py, tx, ty, opts.needleWidth * 1.32, opts.needleWidth * 0.52,
            c0, c1, 0.34, 0.16, 0.54, 0.96, bounds);
        }
      }
    }
  }

  // Pass 2: Dark woody shoots & inner branchlets
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const t0 = i / (sh.pts.length - 1), t1 = (i + 1) / (sh.pts.length - 1);
      const r0 = Math.max(1.3, sh.thick * (1 - t0 * 0.68));
      const r1 = Math.max(0.9, sh.thick * (1 - t1 * 0.68));
      drawStroke(sh.pts[i][0], sh.pts[i][1], sh.pts[i + 1][0], sh.pts[i + 1][1],
        r0, r1, opts.woodDark, opts.woodLight, 0.52, 0.48, 0.70, 1.0, bounds);
    }
  }

  // Pass 3: Outer textured winter needles (or Korean Pine radiating 5-needle star tufts)
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const [ax, ay] = sh.pts[i], [bx, by] = sh.pts[i + 1];
      const segAngle = Math.atan2(bx - ax, -(by - ay));
      const tipFrac = (i + 0.5) / sh.pts.length;
      if (opts.starTufts) {
        const tufts = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < tufts; k++) {
          const u = (k + 0.5) / tufts;
          const px = lerp(ax, bx, u), py = lerp(ay, by, u);
          const blades = 10;
          for (let b = 0; b < blades; b++) {
            const ang = segAngle + ((b / (blades - 1)) - 0.5) * 2.45 + (rng() - 0.5) * 0.24;
            const nLen = opts.needleLen * (0.82 + 0.48 * rng());
            const tx = px + Math.sin(ang) * nLen;
            const ty = py - Math.cos(ang) * nLen;
            const br = 0.86 + 0.26 * tipFrac;
          // Outer tips stay lower snow-mask (0.38) so lumpy pillows in Pass 4 stand out as cohesive snow cushions!
          drawStroke(px, py, tx, ty, opts.needleWidth * 1.02, opts.needleWidth * 0.36,
              opts.needleMid, opts.needleTip.map(v => v * br), 0.54, 0.36, 0.86, 0.96, bounds);
          }
        }
      } else {
        const count = Math.round(opts.needlesPerSeg * 1.25);
        for (let n = 0; n < count; n++) {
          const u = (n + rng()) / count;
          const px = lerp(ax, bx, u), py = lerp(ay, by, u);
          for (const side of [-1, 1]) {
            const nAng = segAngle + side * (opts.needleSpread * (0.28 + 0.56 * rng()));
            const nLen = opts.needleLen * (0.62 + 0.48 * rng()) * (1.0 - 0.14 * tipFrac);
            const tx = px + Math.sin(nAng) * nLen;
            const ty = py - Math.cos(nAng) * nLen;
            const br = 0.86 + 0.24 * tipFrac;
            drawStroke(px, py, tx, ty, opts.needleWidth * 1.08, opts.needleWidth * 0.40,
              opts.needleMid, opts.needleTip.map(v => v * br), 0.54, 0.36, 0.88, 0.98, bounds);
          }
        }
      }
    }
  }

  // Pass 4: Lumpy 3D snow-pillow clump masks + dome height (drives crisp unbroken snow cushions on upper
  // faces in ForestShading.ts while keeping undersides 100% pure deep dark evergreen needles!)
  if (opts.snowAmount > 0.01) {
    for (const sh of shoots) {
      if (sh.depth > 1 && rng() > 0.55) continue;
      for (let i = 1; i < sh.pts.length; i++) {
        const frac = i / Math.max(1, sh.pts.length - 1);
        const clumpChance = opts.snowCoverage * (0.42 + 0.58 * Math.sin(frac * Math.PI * 0.92));
        if (rng() > clumpChance) continue;
        const [px, py] = sh.pts[i];
        const rx = (22 + rng() * 26) * opts.snowScale * (sh.depth === 0 ? 1.15 : 0.88) * (opts.spireTip ? (1.08 - frac * 0.52) : (1.06 - frac * 0.35));
        const ry = (14 + rng() * 18) * opts.snowScale * (sh.depth === 0 ? 1.10 : 0.84) * (opts.spireTip ? (1.08 - frac * 0.48) : (1.04 - frac * 0.30));
        drawSnowPillow(
          px + (rng() - 0.5) * 8,
          py - 3 - rng() * 6,
          rx,
          ry,
          opts.snowAmount * (0.78 + 0.22 * rng()),
          rng,
          bounds,
          opts.albedoFrost ?? 0.14
        );
      }
    }
  }
}

/** Paint a bare winter deciduous twig spray card (Winter Larch, Birch, or Mongolian Oak). */
function paintWinterTwigCard(col, row, opts) {
  const x0 = col * 512, y0 = row * 512;
  const bounds = [x0 + 6, x0 + 506, y0 + 6, y0 + 506];
  const rng = makeRng(opts.seed);
  const rootX = x0 + 256, rootY = y0 + 494;
  const twigSegments = [];

  function growTwig(sx, sy, angle, len, thick, depth) {
    const steps = depth <= 1 ? 5 : 3;
    let cx = sx, cy = sy, a = angle;
    for (let i = 0; i < steps; i++) {
      a += (rng() - 0.5) * opts.crookedness + opts.droop * depth * Math.sign(angle || 1);
      const sl = len / steps;
      const nx = cx + Math.sin(a) * sl;
      const ny = cy - Math.cos(a) * sl;
      const r0 = Math.max(0.8, thick * (1 - (i / steps) * 0.35));
      const r1 = Math.max(0.7, thick * (1 - ((i + 1) / steps) * 0.35));
      const colA = depth <= 1 ? opts.barkMain : opts.twigDark;
      const colB = depth <= 1 ? opts.barkMid : opts.twigTip;
      drawStroke(cx, cy, nx, ny, r0, r1, colA, colB, 0.52 - depth * 0.05, 0.22, 0.82 - depth * 0.04, 0.98, bounds);
      twigSegments.push([cx, cy, nx, ny, r0, depth]);

      if (opts.larchSpurs && depth >= 1) {
        const spurs = 1 + (rng() < 0.62 ? 1 : 0);
        for (let sp = 0; sp < spurs; sp++) {
          const u = rng();
          const ux = lerp(cx, nx, u), uy = lerp(cy, ny, u);
          const side = rng() < 0.5 ? -1 : 1;
          const sAng = a + side * (1.05 + rng() * 0.55);
          drawStroke(ux, uy, ux + Math.sin(sAng) * 4.0, uy - Math.cos(sAng) * 4.0,
            1.1, 0.65, opts.twigDark, opts.twigTip, 0.45, 0.24, 0.78, 0.92, bounds);
          if (rng() < 0.05) {
            drawStroke(ux, uy, ux + Math.sin(sAng) * 6.0, uy - Math.cos(sAng) * 6.0,
              2.5, 1.7, [0.055, 0.044, 0.036], [0.095, 0.076, 0.062], 0.65, 0.32, 0.72, 1.0, bounds);
          }
        }
      }

      if (depth < opts.maxDepth && (i > 0 || depth === 0) && rng() < opts.branchChance) {
        const side = (i + depth) % 2 === 0 ? -1 : 1;
        const forkA = a + side * (opts.forkAngle * (0.65 + 0.58 * rng()));
        const subLen = len * (0.55 + 0.24 * rng());
        if (subLen > 14) {
          growTwig(nx, ny, forkA, subLen, Math.max(0.85, r1 * 0.72), depth + 1);
        }
      }
      cx = nx; cy = ny;
    }
    if (depth < opts.maxDepth && len > 18) {
      const spread = opts.forkAngle * (0.52 + 0.45 * rng());
      growTwig(cx, cy, a - spread, len * (0.60 + 0.18 * rng()), Math.max(0.8, thick * 0.68), depth + 1);
      growTwig(cx, cy, a + spread * (0.68 + 0.45 * rng()), len * (0.54 + 0.20 * rng()), Math.max(0.8, thick * 0.64), depth + 1);
    }
  }

  if (opts.spireTip) {
    // Tapered delicate winter larch leader spire (narrow conical twigs, ZERO rectangular brush!)
    growTwig(rootX, rootY, (rng() - 0.5) * 0.06, opts.baseLen * 1.12, opts.baseThick, 0);
    growTwig(rootX - 4, rootY - 26, -0.52, opts.baseLen * 0.66, opts.baseThick * 0.72, 1);
    growTwig(rootX + 4, rootY - 26,  0.52, opts.baseLen * 0.66, opts.baseThick * 0.72, 1);
    growTwig(rootX - 3, rootY - 96, -0.44, opts.baseLen * 0.50, opts.baseThick * 0.60, 1);
    growTwig(rootX + 3, rootY - 96,  0.44, opts.baseLen * 0.50, opts.baseThick * 0.60, 1);
  } else {
    growTwig(rootX, rootY, (rng() - 0.5) * 0.12, opts.baseLen, opts.baseThick, 0);
    growTwig(rootX - 5, rootY - 22, -0.48 + (rng() - 0.5) * 0.12, opts.baseLen * 0.78, opts.baseThick * 0.76, 1);
    growTwig(rootX + 5, rootY - 22,  0.48 + (rng() - 0.5) * 0.12, opts.baseLen * 0.78, opts.baseThick * 0.76, 1);
  }

  // Mongolian Oak: VERY SPARSE, small, desaturated dull grey-brown dormant winter leaves!
  if (opts.marcescentLeaves) {
    for (const [ax, ay, bx, by, , depth] of twigSegments) {
      if (depth < 2 || rng() > 0.055) continue;
      const leaves = 1 + (rng() < 0.45 ? 1 : 0);
      for (let l = 0; l < leaves; l++) {
        const lx = lerp(ax, bx, rng()), ly = lerp(ay, by, rng());
        const lAng = 2.60 + (rng() - 0.5) * 1.25;
        const lLen = 8.5 + rng() * 6.5;
        const tx = lx + Math.sin(lAng) * lLen;
        const ty = ly - Math.cos(lAng) * lLen;
        const tone = 0.76 + 0.34 * rng();
        // Low-saturation weathered dull winter brown-taupe (NO saturated autumn orange/red!)
        const c0 = [0.055 * tone, 0.046 * tone, 0.036 * tone];
        const c1 = [0.094 * tone, 0.079 * tone, 0.062 * tone];
        drawStroke(lx, ly, tx, ty, 2.3, 3.1, c0, c1, 0.54, 0.28, 0.80, 0.94, bounds);
        const mx = lerp(lx, tx, 0.52), my = lerp(ly, ty, 0.52);
        drawStroke(mx, my, mx + Math.cos(lAng) * 3.1, my + Math.sin(lAng) * 3.1, 1.7, 1.1, c0, c1, 0.52, 0.24, 0.78, 0.88, bounds);
        drawStroke(mx, my, mx - Math.cos(lAng) * 3.1, my - Math.sin(lAng) * 3.1, 1.7, 1.1, c0, c1, 0.52, 0.24, 0.78, 0.88, bounds);
      }
    }
  }

  // Delicate frost & thin snow crust resting ONLY along the upper edge of stouter horizontal forks
  for (const [ax, ay, bx, by, rad, depth] of twigSegments) {
    if (depth > 2 || rad < 1.5 || rng() > opts.frostChance) continue;
    const dx = bx - ax, dy = by - ay;
    const horiz = Math.abs(dx) / Math.max(1, Math.hypot(dx, dy));
    if (horiz < 0.35) continue;
    drawStroke(ax, ay - rad * 0.55, bx, by - rad * 0.55,
      rad * 0.45, rad * 0.36,
      [0.70, 0.77, 0.85], [0.82, 0.86, 0.92],
      0.76, 0.78, 0.92, 0.62 * horiz, bounds);
  }
}

// Row 1: Deep-winter Spruce (A = drooping snow-laden bough, B = pointed conical spire/upper) & Korean Pine (A, B)
paintConiferCard(0, 1, {
  seed: 1101, maxDepth: 2, primaryForks: 12, secondaryForks: 6, forkAngle: 0.84,
  curveJitter: 0.08, droopBias: 0.06, spireTip: false, starTufts: false,
  needlesPerSeg: 9, needleSpread: 0.90, needleLen: 26, needleWidth: 2.05,
  woodDark: [0.036, 0.028, 0.024], woodLight: [0.085, 0.066, 0.054],
  needleDark: [0.007, 0.016, 0.015], needleMid: [0.015, 0.032, 0.026], needleTip: [0.028, 0.052, 0.041],
  snowAmount: 0.90, snowCoverage: 0.60, snowScale: 1.12, albedoFrost: 0.14,
});
paintConiferCard(1, 1, {
  seed: 1102, maxDepth: 2, primaryForks: 13, secondaryForks: 5, forkAngle: 0.76,
  curveJitter: 0.07, droopBias: 0.05, spireTip: true, starTufts: false,
  needlesPerSeg: 9, needleSpread: 0.86, needleLen: 23, needleWidth: 2.0,
  woodDark: [0.034, 0.026, 0.022], woodLight: [0.080, 0.062, 0.050],
  needleDark: [0.008, 0.017, 0.016], needleMid: [0.016, 0.035, 0.028], needleTip: [0.030, 0.056, 0.044],
  snowAmount: 0.95, snowCoverage: 0.68, snowScale: 1.15, albedoFrost: 0.18,
});
paintConiferCard(2, 1, {
  seed: 1201, maxDepth: 2, primaryForks: 10, secondaryForks: 5, forkAngle: 0.90,
  curveJitter: 0.11, droopBias: 0.02, spireTip: false, starTufts: true,
  needlesPerSeg: 8, needleSpread: 1.02, needleLen: 32, needleWidth: 1.62,
  woodDark: [0.046, 0.030, 0.022], woodLight: [0.105, 0.068, 0.048],
  needleDark: [0.008, 0.018, 0.013], needleMid: [0.017, 0.036, 0.024], needleTip: [0.034, 0.060, 0.038],
  snowAmount: 0.86, snowCoverage: 0.56, snowScale: 1.10, albedoFrost: 0.12,
});
paintConiferCard(3, 1, {
  seed: 1202, maxDepth: 2, primaryForks: 10, secondaryForks: 6, forkAngle: 0.84,
  curveJitter: 0.11, droopBias: 0.01, spireTip: true, starTufts: true,
  needlesPerSeg: 8, needleSpread: 1.02, needleLen: 30, needleWidth: 1.65,
  woodDark: [0.046, 0.030, 0.022], woodLight: [0.108, 0.070, 0.050],
  needleDark: [0.008, 0.017, 0.012], needleMid: [0.016, 0.034, 0.023], needleTip: [0.032, 0.057, 0.036],
  snowAmount: 0.94, snowCoverage: 0.66, snowScale: 1.16, albedoFrost: 0.16,
});

// Row 2: Heavy-snow Sakhalin/Maries Fir (A = bough, B = pointed spire) & Desaturated Winter Larch (A, B)
paintConiferCard(0, 2, {
  seed: 2101, maxDepth: 2, primaryForks: 12, secondaryForks: 6, forkAngle: 0.84,
  curveJitter: 0.07, droopBias: 0.06, spireTip: false, starTufts: false,
  needlesPerSeg: 10, needleSpread: 0.92, needleLen: 25, needleWidth: 2.25,
  woodDark: [0.042, 0.040, 0.039], woodLight: [0.102, 0.096, 0.092],
  needleDark: [0.006, 0.015, 0.014], needleMid: [0.013, 0.029, 0.023], needleTip: [0.025, 0.048, 0.037],
  snowAmount: 0.95, snowCoverage: 0.70, snowScale: 1.24, albedoFrost: 0.18,
});
paintConiferCard(1, 2, {
  seed: 2102, maxDepth: 2, primaryForks: 13, secondaryForks: 5, forkAngle: 0.78,
  curveJitter: 0.07, droopBias: 0.05, spireTip: true, starTufts: false,
  needlesPerSeg: 10, needleSpread: 0.88, needleLen: 23, needleWidth: 2.20,
  woodDark: [0.042, 0.040, 0.039], woodLight: [0.105, 0.098, 0.094],
  needleDark: [0.006, 0.014, 0.013], needleMid: [0.013, 0.028, 0.022], needleTip: [0.024, 0.046, 0.035],
  snowAmount: 0.98, snowCoverage: 0.76, snowScale: 1.28, albedoFrost: 0.22,
});
paintWinterTwigCard(2, 2, {
  seed: 2201, maxDepth: 4, baseLen: 165, baseThick: 5.2, forkAngle: 0.70,
  crookedness: 0.18, droop: 0.06, branchChance: 0.74, larchSpurs: true, marcescentLeaves: false, spireTip: false,
  barkMain: [0.056, 0.047, 0.041], barkMid: [0.094, 0.080, 0.070],
  twigDark: [0.074, 0.062, 0.054], twigTip: [0.122, 0.104, 0.090],
  frostChance: 0.34,
});
paintWinterTwigCard(3, 2, {
  seed: 2202, maxDepth: 4, baseLen: 158, baseThick: 4.5, forkAngle: 0.62,
  crookedness: 0.16, droop: 0.05, branchChance: 0.76, larchSpurs: true, marcescentLeaves: false, spireTip: true,
  barkMain: [0.052, 0.044, 0.039], barkMid: [0.090, 0.076, 0.067],
  twigDark: [0.072, 0.060, 0.052], twigTip: [0.118, 0.100, 0.088],
  frostChance: 0.38,
});

// Row 3: Birch (A = Asian White, B = Erman's) & Mongolian Oak (A = Bare, B = Sparse Dull-Brown Winter Leaves)
paintWinterTwigCard(0, 3, {
  seed: 3101, maxDepth: 4, baseLen: 168, baseThick: 5.0, forkAngle: 0.54,
  crookedness: 0.20, droop: 0.04, branchChance: 0.80, larchSpurs: false, marcescentLeaves: false, spireTip: false,
  barkMain: [0.24, 0.23, 0.21], barkMid: [0.135, 0.118, 0.112],
  twigDark: [0.050, 0.040, 0.040], twigTip: [0.096, 0.078, 0.074],
  frostChance: 0.28,
});
paintWinterTwigCard(1, 3, {
  seed: 3102, maxDepth: 4, baseLen: 160, baseThick: 5.4, forkAngle: 0.62,
  crookedness: 0.32, droop: 0.03, branchChance: 0.82, larchSpurs: false, marcescentLeaves: false, spireTip: false,
  barkMain: [0.24, 0.20, 0.17], barkMid: [0.145, 0.112, 0.096],
  twigDark: [0.056, 0.044, 0.041], twigTip: [0.104, 0.084, 0.076],
  frostChance: 0.34,
});
paintWinterTwigCard(2, 3, {
  seed: 3201, maxDepth: 4, baseLen: 158, baseThick: 6.4, forkAngle: 0.74,
  crookedness: 0.40, droop: 0.01, branchChance: 0.78, larchSpurs: false, marcescentLeaves: false, spireTip: false,
  barkMain: [0.036, 0.033, 0.031], barkMid: [0.068, 0.062, 0.057],
  twigDark: [0.058, 0.052, 0.048], twigTip: [0.096, 0.086, 0.078],
  frostChance: 0.30,
});
paintWinterTwigCard(3, 3, {
  seed: 3202, maxDepth: 4, baseLen: 156, baseThick: 6.0, forkAngle: 0.76,
  crookedness: 0.42, droop: 0.01, branchChance: 0.76, larchSpurs: false, marcescentLeaves: true, spireTip: false,
  barkMain: [0.036, 0.033, 0.031], barkMid: [0.068, 0.062, 0.057],
  twigDark: [0.058, 0.052, 0.048], twigTip: [0.096, 0.086, 0.078],
  frostChance: 0.26,
});

// =========================================================================
// 3. MORPHOLOGICAL COLOR DILATE ON TRANSPARENT PIXELS (ZERO DARK HALOS!)
// =========================================================================
{
  const srcR = new Float32Array(albR);
  const srcG = new Float32Array(albG);
  const srcB = new Float32Array(albB);
  const srcH = new Float32Array(heightBuf);
  const srcS = new Float32Array(snowBuf);
  const mask = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) mask[i] = albA[i] > 0.04 ? 1 : 0;

  const nextR = new Float32Array(srcR);
  const nextG = new Float32Array(srcG);
  const nextB = new Float32Array(srcB);
  const nextH = new Float32Array(srcH);
  const nextS = new Float32Array(srcS);
  const nextMask = new Uint8Array(mask);

  for (let pass = 0; pass < 12; pass++) {
    for (let y = 512; y < SIZE; y++) {
      const tileY0 = Math.floor(y / 512) * 512;
      const tileY1 = tileY0 + 511;
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x;
        if (mask[i]) continue;
        const tileX0 = Math.floor(x / 512) * 512;
        const tileX1 = tileX0 + 511;
        let sr = 0, sg = 0, sb = 0, sh = 0, ss = 0, cnt = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = y + oy;
          if (ny < tileY0 || ny > tileY1) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            if (nx < tileX0 || nx > tileX1) continue;
            const j = ny * SIZE + nx;
            if (mask[j]) {
              sr += srcR[j]; sg += srcG[j]; sb += srcB[j];
              sh += srcH[j]; ss += srcS[j]; cnt++;
            }
          }
        }
        if (cnt > 0) {
          nextR[i] = sr / cnt; nextG[i] = sg / cnt; nextB[i] = sb / cnt;
          nextH[i] = sh / cnt; nextS[i] = ss / cnt;
          nextMask[i] = 1;
        }
      }
    }
    srcR.set(nextR); srcG.set(nextG); srcB.set(nextB);
    srcH.set(nextH); srcS.set(nextS); mask.set(nextMask);
  }
  albR.set(srcR); albG.set(srcG); albB.set(srcB);
  heightBuf.set(srcH); snowBuf.set(srcS);
}

// =========================================================================
// 4. PACK RGBA BYTES & SOBEL TANGENT-SPACE NORMAL + SNOW + AO DETAIL MAP
// =========================================================================
const albedoBytes = new Uint8Array(SIZE * SIZE * 4);
const detailBytes = new Uint8Array(SIZE * SIZE * 4);

const toSrgb = (c) => {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
};

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x;
    const o = i * 4;
    albedoBytes[o]     = Math.round(clamp(toSrgb(albR[i]), 0, 1) * 255);
    albedoBytes[o + 1] = Math.round(clamp(toSrgb(albG[i]), 0, 1) * 255);
    albedoBytes[o + 2] = Math.round(clamp(toSrgb(albB[i]), 0, 1) * 255);
    albedoBytes[o + 3] = Math.round(clamp(albA[i], 0, 1) * 255);

    const isBark = y < 512;
    const tx0 = isBark ? Math.floor(x / 256) * 256 : Math.floor(x / 512) * 512;
    const tx1 = tx0 + (isBark ? 255 : 511);
    const ty0 = Math.floor(y / 512) * 512;
    const ty1 = ty0 + 511;

    const xm = isBark ? (x === tx0 ? tx1 : x - 1) : Math.max(tx0, x - 1);
    const xp = isBark ? (x === tx1 ? tx0 : x + 1) : Math.min(tx1, x + 1);
    const ym = isBark ? (y === ty0 ? ty1 : y - 1) : Math.max(ty0, y - 1);
    const yp = isBark ? (y === ty1 ? ty0 : y + 1) : Math.min(ty1, y + 1);

    const hL = heightBuf[y * SIZE + xm], hR = heightBuf[y * SIZE + xp];
    const hU = heightBuf[ym * SIZE + x], hD = heightBuf[yp * SIZE + x];
    const strength = isBark ? 3.5 : 2.6;
    let nx = (hL - hR) * strength;
    let ny = (hD - hU) * strength;
    const nz = 1.0;
    const inv = 1 / Math.hypot(nx, ny, nz);
    nx *= inv; ny *= inv;

    detailBytes[o]     = Math.round((nx * 0.5 + 0.5) * 255);
    detailBytes[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    detailBytes[o + 2] = Math.round(clamp(snowBuf[i], 0, 1) * 255);
    detailBytes[o + 3] = Math.round(clamp(aoBuf[i], 0, 1) * 255);
  }
}

// =========================================================================
// 5. MINIMAL STANDARDS-COMPLIANT PNG ENCODER (RGBA8, Sub filter, level 9)
// =========================================================================
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const out = Buffer.allocUnsafe(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.allocUnsafe(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    const rowIn = y * stride;
    raw[rowOut] = 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? rgba[rowIn + x - 4] : 0;
      raw[rowOut + 1 + x] = (rgba[rowIn + x] - a) & 0xff;
    }
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/textures', { recursive: true });
const t0 = performance.now();
const albPng = encodePngRgba(SIZE, SIZE, albedoBytes);
const detPng = encodePngRgba(SIZE, SIZE, detailBytes);
writeFileSync('public/textures/forest_atlas_albedo.png', albPng);
writeFileSync('public/textures/forest_atlas_detail.png', detPng);
console.log(
  `Generated C2 forest atlas in ${((performance.now() - t0) / 1000).toFixed(2)}s:\n` +
  `  public/textures/forest_atlas_albedo.png: ${(albPng.length / 1024).toFixed(1)} KB\n` +
  `  public/textures/forest_atlas_detail.png: ${(detPng.length / 1024).toFixed(1)} KB\n` +
  `  Total PNG: ${((albPng.length + detPng.length) / 1024 / 1024).toFixed(2)} MB`
);
