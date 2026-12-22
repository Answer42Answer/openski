#!/usr/bin/env node
/**
 * Procedural Botanical Atlas Generator for OpenSki Winter Forest (C1).
 *
 * Generates two 2048x2048 RGBA PNG textures under public/textures/:
 *   1. forest_atlas_albedo.png  — RGB albedo + A crisp foliage/twig alpha (dilated for clean mipmaps)
 *   2. forest_atlas_detail.png  — RG tangent normal, B snow-catch mask, A fine AO
 *
 * Layout (power-of-2 mipmap-safe 4x4 grid of 512x512 tiles; top row split into 8 256x512 bark strips):
 *   Row 0 (y=0..511, UV v=0.75..1.00): 8 seamless vertical bark strips (256x512 each)
 *     0: Spruce bark              1: Korean Pine bark
 *     2: Sakhalin/Maries' Fir     3: Siberian/Changbai Larch
 *     4: Asian White Birch        5: Erman's Birch (peeling creamy-pinkish)
 *     6: Mongolian Oak            7: Snow-frosted timber
 *   Row 1 (y=512..1023, UV v=0.50..0.75):
 *     (0,1) spruce_A    (1,1) spruce_B    (2,1) korean_pine_A    (3,1) korean_pine_B
 *   Row 2 (y=1024..1535, UV v=0.25..0.50):
 *     (0,2) fir_A       (1,2) fir_B       (2,2) larch_A          (3,2) larch_B
 *   Row 3 (y=1536..2047, UV v=0.00..0.25):
 *     (0,3) birch_A     (1,3) birch_B     (2,3) oak_A            (3,3) oak_B
 *
 * Zero external dependencies — pure Node.js typed arrays + built-in zlib PNG encoder.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 2048;

// Deterministic PRNG (Mulberry32)
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Periodic 2D value noise for seamless bark & organic textures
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

// Framebuffers: RGBA float buffers for crisp high-precision compositing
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
    heightBuf[idx] = Math.max(heightBuf[idx] * (1 - a * 0.5), h);
    snowBuf[idx] = snowBuf[idx] * (1 - a * 0.85) + snow * (a * 0.85);
    aoBuf[idx] = aoBuf[idx] * (1 - a * 0.7) + ao * (a * 0.7);
  }
}

// Draw anti-aliased tapered capsule segment with rounded ends and rich shading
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
  // Perpendicular pointing "upward" on the canvas (-Y is up toward branch top)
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
      // Subtle cylindrical lighting across twig/needle width
      const side = (ex * nx + ey * ny) / Math.max(0.5, rad);
      const shade = 0.82 + 0.18 * crown + 0.12 * clamp(side, -1, 1);
      const r = clamp(lerp(colA[0], colB[0], t) * shade, 0, 1);
      const g = clamp(lerp(colA[1], colB[1], t) * shade, 0, 1);
      const b = clamp(lerp(colA[2], colB[2], t) * shade, 0, 1);
      const localH = hVal * (0.55 + 0.45 * crown);
      const localSnow = clamp(snowVal + 0.18 * clamp(side, 0, 1), 0, 1);
      blendPixel(px, py, r, g, b, cov, localH, localSnow, aoVal * (0.78 + 0.22 * crown), xMin, xMax, yMin, yMax);
    }
  }
}

// Draw soft powdery snow puff cluster (feathered granular frost — NO hard white slab!)
function drawSnowPuff(cx, cy, rx, ry, intensity, rng, bounds) {
  const [xMin, xMax, yMin, yMax] = bounds;
  const minX = Math.max(xMin, Math.floor(cx - rx - 2));
  const maxX = Math.min(xMax - 1, Math.ceil(cx + rx + 2));
  const minY = Math.max(yMin, Math.floor(cy - ry - 2));
  const maxY = Math.min(yMax - 1, Math.ceil(cy + ry + 2));
  const phase = rng() * 100;
  for (let py = minY; py <= maxY; py++) {
    const ny = (py - cy) / Math.max(1, ry);
    for (let px = minX; px <= maxX; px++) {
      const nx = (px - cx) / Math.max(1, rx);
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.25) continue;
      const grain = 0.72 + 0.28 * Math.sin(px * 0.73 + phase) * Math.cos(py * 0.67 - phase * 0.6);
      const n2 = 0.8 + 0.2 * Math.sin(px * 1.9 - py * 1.4 + phase);
      const falloff = smoothstep(1.1, 0.12, Math.sqrt(r2) * (0.82 + 0.34 * (1 - grain)));
      const a = clamp(falloff * intensity * n2, 0, 0.96);
      if (a < 0.02) continue;
      // Cool glacier-blue shadow under lower edge, bright powdery white on upper crest
      const topness = clamp(0.55 - ny * 0.52, 0, 1);
      const r = lerp(0.74, 0.96, topness) * (0.94 + 0.06 * grain);
      const g = lerp(0.81, 0.98, topness) * (0.94 + 0.06 * grain);
      const b = lerp(0.90, 1.00, topness) * (0.95 + 0.05 * grain);
      blendPixel(px, py, r, g, b, a, 0.78 + 0.22 * topness, 0.92, 0.88 + 0.12 * topness, xMin, xMax, yMin, yMax);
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

      // Vertical bark fissures (stretched along V)
      const warp = pfbm(u, v, 4, 4, 3, cfg.seed + 3) * 0.14;
      const ridge = pfbm(u + warp, v, cfg.fx, cfg.fy, 5, cfg.seed);
      const crag = 1 - Math.abs(ridge * 2 - 1);
      const fine = pfbm(u, v, 32, 32, 3, cfg.seed + 71);

      let r, g, b, elev, snowCatch, ao;

      if (cfg.kind === 'birch' || cfg.kind === 'erman_birch') {
        // Papery birch bark: bright white or warm creamy-pinkish bands + dark horizontal lenticels + peeling curls
        const bands = pfbm(u * 0.5, v, 4, 18, 4, cfg.seed + 11);
        const lenticel = pnoise(u, v, 10, 84, cfg.seed + 29);
        const dash = smoothstep(0.73, 0.84, lenticel) * (0.65 + 0.35 * pnoise(u, v, 4, 24, cfg.seed + 41));
        const peel = smoothstep(0.64, 0.82, pfbm(u, v, 8, 14, 3, cfg.seed + 55));
        const knot = smoothstep(0.83, 0.92, pfbm(u, v, 6, 10, 4, cfg.seed + 89));

        const baseCol = cfg.kind === 'erman_birch'
          ? [0.68, 0.59, 0.50] // Warm creamy-ivory Erman's birch (linear)
          : [0.76, 0.77, 0.74]; // Crisp papery chalk-white birch (linear)
        const underCol = cfg.kind === 'erman_birch'
          ? [0.30, 0.15, 0.09] // Rich cinnamon peeling inner bark
          : [0.38, 0.32, 0.26];
        const darkCol = [0.026, 0.024, 0.024];

        r = lerp(baseCol[0], underCol[0], peel * (cfg.kind === 'erman_birch' ? 0.55 : 0.28));
        g = lerp(baseCol[1], underCol[1], peel * (cfg.kind === 'erman_birch' ? 0.55 : 0.28));
        b = lerp(baseCol[2], underCol[2], peel * (cfg.kind === 'erman_birch' ? 0.55 : 0.28));

        const mod = 0.86 + 0.20 * bands + 0.08 * (fine - 0.5);
        r *= mod; g *= mod; b *= mod;

        const darkMix = clamp(dash * 0.82 + knot * 0.90, 0, 0.94);
        r = lerp(r, darkCol[0], darkMix);
        g = lerp(g, darkCol[1], darkMix);
        b = lerp(b, darkCol[2], darkMix);

        elev = 0.58 + 0.22 * bands - 0.30 * dash - 0.35 * knot + 0.14 * peel;
        snowCatch = clamp(0.14 + 0.18 * peel, 0, 0.5);
        ao = clamp(0.95 - 0.32 * dash - 0.40 * knot, 0.45, 1.0);
      } else if (cfg.kind === 'fir') {
        // Smooth silvery-grey alpine fir bark with faint resin blisters & horizontal scales
        const plates = pfbm(u, v, 10, 20, 4, cfg.seed + 5);
        const blister = smoothstep(0.76, 0.88, pnoise(u, v, 14, 48, cfg.seed + 37));
        const lichen = smoothstep(0.70, 0.86, pfbm(u, v, 8, 12, 3, cfg.seed + 61));
        r = lerp(cfg.dark[0], cfg.light[0], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        g = lerp(cfg.dark[1], cfg.light[1], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        b = lerp(cfg.dark[2], cfg.light[2], clamp(plates * 0.8 + fine * 0.25, 0, 1));
        r = lerp(r, 0.48, lichen * 0.22) + blister * 0.06;
        g = lerp(g, 0.53, lichen * 0.22) + blister * 0.05;
        b = lerp(b, 0.49, lichen * 0.22) + blister * 0.04;
        elev = 0.45 + 0.30 * plates + 0.20 * blister;
        snowCatch = clamp(0.18 + 0.25 * blister, 0, 0.6);
        ao = clamp(0.72 + 0.28 * plates, 0.55, 1.0);
      } else {
        // Deeply furrowed scaly bark: Spruce, Korean Pine, Larch, Oak, Frosted Timber
        const plates = smoothstep(0.24, 0.78, crag * 0.72 + ridge * 0.28);
        const crack = smoothstep(0.32, 0.08, crag);
        const cross = pnoise(u, v, cfg.fx, cfg.fy * 4, cfg.seed + 43);
        const plateBreak = smoothstep(0.76, 0.90, cross) * 0.45;
        const hPlate = clamp(plates * (1 - plateBreak) - crack * 0.45 + (fine - 0.5) * 0.16, 0, 1);

        r = lerp(cfg.dark[0], cfg.light[0], hPlate);
        g = lerp(cfg.dark[1], cfg.light[1], hPlate);
        b = lerp(cfg.dark[2], cfg.light[2], hPlate);

        // Subtle warm/grey tonal patches & frost caught in deep crevices
        const warmPatch = pfbm(u, v, 6, 8, 3, cfg.seed + 97);
        r *= 0.88 + 0.24 * warmPatch;
        g *= 0.88 + 0.22 * warmPatch;
        b *= 0.88 + 0.20 * warmPatch;

        const frost = cfg.frostAmt * smoothstep(0.42, 0.84, crack * 0.65 + (1 - plates) * 0.35 + fine * 0.35);
        r = lerp(r, 0.80, frost);
        g = lerp(g, 0.86, frost);
        b = lerp(b, 0.94, frost);

        elev = clamp(0.15 + 0.78 * hPlate + 0.08 * fine, 0, 1);
        snowCatch = clamp(0.18 + 0.45 * crack + cfg.frostAmt * 0.35, 0, 0.95);
        ao = clamp(0.46 + 0.54 * hPlate, 0.42, 1.0);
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

// Generate all 8 bark strips (calibrated in linear light for rich dark alpine contrast against snow!)
const BARK_CONFIGS = [
  { kind: 'furrowed', seed: 101, fx: 18, fy: 6, dark: [0.032, 0.024, 0.020], light: [0.145, 0.105, 0.082], frostAmt: 0.10 }, // 0: Spruce (deep dark brown-grey)
  { kind: 'furrowed', seed: 202, fx: 13, fy: 5, dark: [0.042, 0.022, 0.016], light: [0.225, 0.115, 0.072], frostAmt: 0.09 }, // 1: Korean Pine (rich cinnamon-reddish scaly plates)
  { kind: 'fir',      seed: 303, fx: 11, fy: 8, dark: [0.065, 0.062, 0.060], light: [0.210, 0.198, 0.190], frostAmt: 0.14 }, // 2: Sakhalin/Maries Fir (cool silvery-ash grey)
  { kind: 'furrowed', seed: 404, fx: 20, fy: 5, dark: [0.036, 0.024, 0.021], light: [0.180, 0.112, 0.086], frostAmt: 0.12 }, // 3: Larch (deeply furrowed reddish-grey)
  { kind: 'birch',    seed: 505, fx: 10, fy: 16, dark: [0.030, 0.028, 0.028], light: [0.76, 0.77, 0.75], frostAmt: 0.06 },    // 4: Asian White Birch (crisp papery white)
  { kind: 'erman_birch', seed: 606, fx: 10, fy: 16, dark: [0.040, 0.030, 0.028], light: [0.68, 0.58, 0.49], frostAmt: 0.08 }, // 5: Erman's Birch (warm peeling ivory-ochre)
  { kind: 'furrowed', seed: 707, fx: 22, fy: 4, dark: [0.022, 0.020, 0.019], light: [0.120, 0.108, 0.098], frostAmt: 0.18 }, // 6: Mongolian Oak (dark rugged charcoal)
  { kind: 'furrowed', seed: 808, fx: 14, fy: 6, dark: [0.055, 0.048, 0.044], light: [0.34, 0.36, 0.40], frostAmt: 0.55 },    // 7: Snow-frosted upper bough
];
for (let i = 0; i < BARK_CONFIGS.length; i++) generateBarkStrip(i, BARK_CONFIGS[i]);

// =========================================================================
// 2. ROWS 1..3: 12 HIGH-RES (512x512) BOTANICAL FOLIAGE & WINTER TWIG CARDS
// =========================================================================

/** Paint a rich evergreen conifer bough spray (Spruce, Korean Pine, or Sakhalin/Maries' Fir) */
function paintConiferCard(col, row, opts) {
  const x0 = col * 512, y0 = row * 512;
  const bounds = [x0 + 6, x0 + 506, y0 + 6, y0 + 506];
  const rng = makeRng(opts.seed);

  // Build hierarchical woody shoots originating near bottom-center (x=256, y=492) radiating upward & outward
  const shoots = [];
  const rootX = x0 + 256, rootY = y0 + 492;

  function addShoot(sx, sy, angle, len, thick, depth) {
    const steps = depth === 0 ? 10 : 6;
    let cx = sx, cy = sy, a = angle;
    const pts = [[cx, cy]];
    for (let i = 1; i <= steps; i++) {
      a += (rng() - 0.5) * opts.curveJitter + (depth > 0 ? Math.sign(angle) * opts.droopBias : 0);
      const stepL = len / steps;
      cx += Math.sin(a) * stepL;
      cy -= Math.cos(a) * stepL;
      pts.push([cx, cy]);
    }
    shoots.push({ pts, thick, depth, angle });

    if (depth < opts.maxDepth) {
      const subCount = depth === 0 ? opts.primaryForks : opts.secondaryForks;
      for (let k = 0; k < subCount; k++) {
        const frac = 0.14 + (k / Math.max(1, subCount - 1)) * 0.78 + (rng() - 0.5) * 0.06;
        const idx = clamp(Math.floor(frac * (pts.length - 1)), 1, pts.length - 1);
        const [fx, fy] = pts[idx];
        const side = k % 2 === 0 ? -1 : 1;
        const spread = opts.forkAngle * (0.72 + 0.52 * rng()) * (1.12 - frac * 0.42);
        const subLen = len * (0.48 + 0.24 * rng()) * (1.05 - frac * 0.58);
        if (subLen > 24) {
          addShoot(fx, fy, angle + side * spread, subLen, thick * 0.58, depth + 1);
        }
      }
    }
  }

  // Main central stem + 2 flanking basal shoots for a full organic bough silhouette
  addShoot(rootX, rootY, (rng() - 0.5) * 0.08, 430, 8.5, 0);
  addShoot(rootX - 6, rootY - 36, -0.58 + (rng() - 0.5) * 0.14, 290, 5.2, 1);
  addShoot(rootX + 6, rootY - 36, 0.58 + (rng() - 0.5) * 0.14, 290, 5.2, 1);
  if (opts.denseCrown) {
    addShoot(rootX - 4, rootY - 95, -0.88 + (rng() - 0.5) * 0.15, 225, 4.4, 1);
    addShoot(rootX + 4, rootY - 95, 0.88 + (rng() - 0.5) * 0.15, 225, 4.4, 1);
  }

  // Pass 1: Recessed dark inner needle bed (creates lush 3D needle volume!)
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const [ax, ay] = sh.pts[i], [bx, by] = sh.pts[i + 1];
      const segAngle = Math.atan2(bx - ax, -(by - ay));
      const count = opts.needlesPerSeg;
      for (let n = 0; n < count; n++) {
        const u = (n + rng()) / count;
        const px = lerp(ax, bx, u), py = lerp(ay, by, u);
        for (const side of [-1, 1]) {
          const nAng = segAngle + side * (opts.needleSpread * (0.55 + 0.65 * rng())) + (rng() - 0.5) * 0.22;
          const nLen = opts.needleLen * (0.65 + 0.55 * rng()) * (sh.depth === 0 ? 1.05 : 0.86);
          const tx = px + Math.sin(nAng) * nLen;
          const ty = py - Math.cos(nAng) * nLen;
          const dShade = 0.62 + 0.25 * rng();
          const c0 = opts.needleDark.map(v => v * dShade);
          const c1 = opts.needleMid.map(v => v * (0.78 + 0.22 * rng()));
          drawStroke(px, py, tx, ty, opts.needleWidth * 1.15, opts.needleWidth * 0.45,
            c0, c1, 0.36, 0.25, 0.62, 0.92, bounds);
        }
      }
    }
  }

  // Pass 2: Woody brown shoots & branchlets showing naturally through the needles
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const t0 = i / (sh.pts.length - 1), t1 = (i + 1) / (sh.pts.length - 1);
      const r0 = Math.max(1.2, sh.thick * (1 - t0 * 0.65));
      const r1 = Math.max(0.9, sh.thick * (1 - t1 * 0.65));
      drawStroke(sh.pts[i][0], sh.pts[i][1], sh.pts[i + 1][0], sh.pts[i + 1][1],
        r0, r1, opts.woodDark, opts.woodLight, 0.55, 0.40, 0.74, 1.0, bounds);
    }
  }

  // Pass 3: Brighter upper/outer individual needles (or radiating Korean Pine star-tufts!)
  for (const sh of shoots) {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const [ax, ay] = sh.pts[i], [bx, by] = sh.pts[i + 1];
      const segAngle = Math.atan2(bx - ax, -(by - ay));
      const tipFrac = (i + 0.5) / sh.pts.length;
      if (opts.starTufts) {
        // Korean Pine: radiating 5-needle star tufts clustered near shoot tips
        const tufts = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < tufts; k++) {
          const u = (k + 0.5) / tufts;
          const px = lerp(ax, bx, u), py = lerp(ay, by, u);
          const blades = 9;
          for (let b = 0; b < blades; b++) {
            const ang = segAngle + ((b / (blades - 1)) - 0.5) * 2.35 + (rng() - 0.5) * 0.25;
            const nLen = opts.needleLen * (0.80 + 0.50 * rng());
            const tx = px + Math.sin(ang) * nLen;
            const ty = py - Math.cos(ang) * nLen;
            const br = 0.85 + 0.28 * tipFrac;
            drawStroke(px, py, tx, ty, opts.needleWidth * 0.9, opts.needleWidth * 0.32,
              opts.needleMid, opts.needleTip.map(v => v * br), 0.62, 0.68, 0.88, 0.94, bounds);
          }
        }
      } else {
        const count = Math.round(opts.needlesPerSeg * 1.15);
        for (let n = 0; n < count; n++) {
          const u = (n + rng()) / count;
          const px = lerp(ax, bx, u), py = lerp(ay, by, u);
          for (const side of [-1, 1]) {
            const nAng = segAngle + side * (opts.needleSpread * (0.32 + 0.58 * rng()));
            const nLen = opts.needleLen * (0.58 + 0.52 * rng()) * (1.0 - 0.15 * tipFrac);
            const tx = px + Math.sin(nAng) * nLen;
            const ty = py - Math.cos(nAng) * nLen;
            const br = 0.88 + 0.24 * tipFrac;
            drawStroke(px, py, tx, ty, opts.needleWidth, opts.needleWidth * 0.38,
              opts.needleMid, opts.needleTip.map(v => v * br), 0.64, 0.72, 0.90, 0.96, bounds);
          }
        }
      }
    }
  }

  // Pass 4: Organic soft powdery snow frosting perched on upper shoot clusters (subtle & natural;
  // heavy directional snow accumulation on upper bough faces is further driven in 3D by world normal.y!)
  if (opts.snowAmount > 0.01) {
    for (const sh of shoots) {
      for (let i = 2; i < sh.pts.length; i++) {
        const [px, py] = sh.pts[i];
        // Bias snow toward the upper-half and outer crests of the frond, never a solid uniform slab
        const tipBias = i / sh.pts.length;
        if (rng() > opts.snowCoverage * (0.45 + 0.55 * tipBias)) continue;
        const puffs = 1 + Math.floor(rng() * 2);
        for (let p = 0; p < puffs; p++) {
          const ox = (rng() - 0.5) * opts.needleLen * 0.75;
          const oy = -rng() * opts.needleLen * 0.38 - 1.5;
          const rx = (5.5 + rng() * 9.5) * opts.snowScale;
          const ry = (3.0 + rng() * 5.5) * opts.snowScale;
          drawSnowPuff(px + ox, py + oy, rx, ry, opts.snowAmount * (0.50 + 0.45 * rng()), rng, bounds);
        }
      }
    }
    // Gently interlace fine soft needle tips along the lower rim of snow patches
    for (const sh of shoots) {
      if (sh.depth === 0) continue;
      for (let i = 1; i < sh.pts.length; i++) {
        if (rng() > 0.30) continue;
        const [px, py] = sh.pts[i];
        const side = rng() < 0.5 ? -1 : 1;
        const ang = sh.angle + side * (0.65 + rng() * 0.45);
        const l = opts.needleLen * (0.48 + 0.32 * rng());
        drawStroke(px, py + 2, px + Math.sin(ang) * l, py + 2 - Math.cos(ang) * l,
          opts.needleWidth * 0.8, opts.needleWidth * 0.32,
          opts.needleDark, opts.needleMid, 0.70, 0.32, 0.90, 0.82, bounds);
      }
    }
  }
}

/** Paint a bare winter deciduous twig spray card (Winter Larch, Birch, Erman's Birch, or Mongolian Oak) */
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
      const r0 = Math.max(0.75, thick * (1 - (i / steps) * 0.35));
      const r1 = Math.max(0.65, thick * (1 - ((i + 1) / steps) * 0.35));
      const colA = depth <= 1 ? opts.barkMain : opts.twigDark;
      const colB = depth <= 1 ? opts.barkMid : opts.twigTip;
      drawStroke(cx, cy, nx, ny, r0, r1, colA, colB, 0.52 - depth * 0.05, 0.38, 0.82 - depth * 0.04, 0.98, bounds);
      twigSegments.push([cx, cy, nx, ny, r0, depth]);

      // Larch knobby winter brachyblast spurs & tiny cones!
      if (opts.larchSpurs && depth >= 1) {
        const spurs = 1 + (rng() < 0.65 ? 1 : 0);
        for (let sp = 0; sp < spurs; sp++) {
          const u = rng();
          const ux = lerp(cx, nx, u), uy = lerp(cy, ny, u);
          const side = rng() < 0.5 ? -1 : 1;
          const sAng = a + side * (1.05 + rng() * 0.55);
          drawStroke(ux, uy, ux + Math.sin(sAng) * 4.2, uy - Math.cos(sAng) * 4.2,
            1.15, 0.65, opts.twigDark, opts.twigTip, 0.45, 0.35, 0.78, 0.92, bounds);
          if (rng() < 0.055) {
            // Tiny woody larch winter cone
            drawStroke(ux, uy, ux + Math.sin(sAng) * 6.2, uy - Math.cos(sAng) * 6.2,
              2.6, 1.8, [0.10, 0.06, 0.04], [0.18, 0.11, 0.07], 0.65, 0.45, 0.72, 1.0, bounds);
          }
        }
      }

      // Subtle lateral fork along segment
      if (depth < opts.maxDepth && (i > 0 || depth === 0) && rng() < opts.branchChance) {
        const side = (i + depth) % 2 === 0 ? -1 : 1;
        const forkA = a + side * (opts.forkAngle * (0.65 + 0.65 * rng()));
        const subLen = len * (0.56 + 0.26 * rng());
        if (subLen > 14) {
          growTwig(nx, ny, forkA, subLen, Math.max(0.85, r1 * 0.72), depth + 1);
        }
      }
      cx = nx; cy = ny;
    }
    if (depth < opts.maxDepth && len > 18) {
      const spread = opts.forkAngle * (0.55 + 0.5 * rng());
      growTwig(cx, cy, a - spread, len * (0.62 + 0.18 * rng()), Math.max(0.8, thick * 0.68), depth + 1);
      growTwig(cx, cy, a + spread * (0.7 + 0.5 * rng()), len * (0.55 + 0.22 * rng()), Math.max(0.8, thick * 0.64), depth + 1);
    }
  }

  // Paint 3 primary branching shoots so the card has rich layered winter silhouette
  growTwig(rootX, rootY, (rng() - 0.5) * 0.12, opts.baseLen, opts.baseThick, 0);
  growTwig(rootX - 5, rootY - 22, -0.46 + (rng() - 0.5) * 0.15, opts.baseLen * 0.78, opts.baseThick * 0.76, 1);
  growTwig(rootX + 5, rootY - 22, 0.46 + (rng() - 0.5) * 0.15, opts.baseLen * 0.78, opts.baseThick * 0.76, 1);

  // Mongolian Oak: sparse persistent marcescent dry russet-umber winter leaves clinging in small tufts!
  if (opts.marcescentLeaves) {
    for (const [ax, ay, bx, by, , depth] of twigSegments) {
      if (depth < 2 || rng() > 0.11) continue;
      const leaves = 1 + Math.floor(rng() * 3);
      for (let l = 0; l < leaves; l++) {
        const lx = lerp(ax, bx, rng()), ly = lerp(ay, by, rng());
        const lAng = 2.55 + (rng() - 0.5) * 1.4; // Drooping dry winter oak leaves
        const lLen = 11 + rng() * 9;
        const tx = lx + Math.sin(lAng) * lLen;
        const ty = ly - Math.cos(lAng) * lLen;
        const tone = 0.75 + 0.38 * rng();
        const c0 = [0.16 * tone, 0.075 * tone, 0.032 * tone];
        const c1 = [0.28 * tone, 0.135 * tone, 0.058 * tone];
        // Lobed oak leaf silhouette via 3 overlapping strokes
        drawStroke(lx, ly, tx, ty, 3.0, 4.1, c0, c1, 0.56, 0.52, 0.84, 0.96, bounds);
        const mx = lerp(lx, tx, 0.52), my = lerp(ly, ty, 0.52);
        drawStroke(mx, my, mx + Math.cos(lAng) * 4.2, my + Math.sin(lAng) * 4.2, 2.2, 1.4, c0, c1, 0.54, 0.48, 0.82, 0.92, bounds);
        drawStroke(mx, my, mx - Math.cos(lAng) * 4.2, my - Math.sin(lAng) * 4.2, 2.2, 1.4, c0, c1, 0.54, 0.48, 0.82, 0.92, bounds);
      }
    }
  }

  // Delicate frost & snow crust resting ONLY along the upper edge of stouter forks
  for (const [ax, ay, bx, by, rad, depth] of twigSegments) {
    if (depth > 2 || rad < 1.3 || rng() > opts.frostChance) continue;
    const dx = bx - ax, dy = by - ay;
    // More frost catches on more horizontal twigs
    const horiz = Math.abs(dx) / Math.max(1, Math.hypot(dx, dy));
    if (horiz < 0.25) continue;
    drawStroke(ax, ay - rad * 0.55, bx, by - rad * 0.55,
      rad * 0.52, rad * 0.42,
      [0.82, 0.88, 0.95], [0.92, 0.95, 0.99],
      0.78, 0.90, 0.95, 0.72 * horiz, bounds);
  }
}

// Row 1: Spruce (A, B) & Korean Pine (A, B) — rich dark linear alpine evergreen needles!
paintConiferCard(0, 1, {
  seed: 1101, maxDepth: 2, primaryForks: 11, secondaryForks: 5, forkAngle: 0.82,
  curveJitter: 0.08, droopBias: 0.04, denseCrown: false, starTufts: false,
  needlesPerSeg: 8, needleSpread: 0.88, needleLen: 24, needleWidth: 1.85,
  woodDark: [0.055, 0.036, 0.026], woodLight: [0.135, 0.088, 0.062],
  needleDark: [0.012, 0.034, 0.027], needleMid: [0.026, 0.068, 0.048], needleTip: [0.048, 0.112, 0.072],
  snowAmount: 0.32, snowCoverage: 0.34, snowScale: 0.82,
});
paintConiferCard(1, 1, {
  seed: 1102, maxDepth: 2, primaryForks: 12, secondaryForks: 6, forkAngle: 0.90,
  curveJitter: 0.10, droopBias: 0.03, denseCrown: true, starTufts: false,
  needlesPerSeg: 9, needleSpread: 0.94, needleLen: 22, needleWidth: 1.95,
  woodDark: [0.050, 0.034, 0.025], woodLight: [0.125, 0.082, 0.058],
  needleDark: [0.014, 0.038, 0.030], needleMid: [0.030, 0.076, 0.054], needleTip: [0.054, 0.124, 0.080],
  snowAmount: 0.64, snowCoverage: 0.56, snowScale: 1.05,
});
paintConiferCard(2, 1, {
  seed: 1201, maxDepth: 2, primaryForks: 9, secondaryForks: 5, forkAngle: 0.95,
  curveJitter: 0.12, droopBias: -0.02, denseCrown: true, starTufts: true,
  needlesPerSeg: 7, needleSpread: 1.05, needleLen: 34, needleWidth: 1.48,
  woodDark: [0.072, 0.040, 0.026], woodLight: [0.180, 0.098, 0.062],
  needleDark: [0.014, 0.038, 0.024], needleMid: [0.032, 0.078, 0.044], needleTip: [0.062, 0.126, 0.066],
  snowAmount: 0.38, snowCoverage: 0.38, snowScale: 0.95,
});
paintConiferCard(3, 1, {
  seed: 1202, maxDepth: 2, primaryForks: 9, secondaryForks: 6, forkAngle: 1.02,
  curveJitter: 0.14, droopBias: -0.03, denseCrown: true, starTufts: true,
  needlesPerSeg: 8, needleSpread: 1.12, needleLen: 31, needleWidth: 1.52,
  woodDark: [0.076, 0.042, 0.028], woodLight: [0.188, 0.102, 0.066],
  needleDark: [0.013, 0.035, 0.022], needleMid: [0.030, 0.074, 0.042], needleTip: [0.058, 0.120, 0.062],
  snowAmount: 0.62, snowCoverage: 0.52, snowScale: 1.08,
});

// Row 2: Sakhalin/Maries' Fir (A, B) & Bare Winter Larch (A, B)
paintConiferCard(0, 2, {
  seed: 2101, maxDepth: 2, primaryForks: 11, secondaryForks: 6, forkAngle: 0.88,
  curveJitter: 0.08, droopBias: 0.02, denseCrown: true, starTufts: false,
  needlesPerSeg: 10, needleSpread: 0.98, needleLen: 25, needleWidth: 2.15,
  woodDark: [0.060, 0.052, 0.046], woodLight: [0.145, 0.128, 0.114],
  needleDark: [0.010, 0.032, 0.022], needleMid: [0.022, 0.066, 0.042], needleTip: [0.044, 0.108, 0.062],
  snowAmount: 0.52, snowCoverage: 0.48, snowScale: 1.04,
});
paintConiferCard(1, 2, {
  seed: 2102, maxDepth: 2, primaryForks: 12, secondaryForks: 6, forkAngle: 0.94,
  curveJitter: 0.09, droopBias: 0.03, denseCrown: true, starTufts: false,
  needlesPerSeg: 10, needleSpread: 1.02, needleLen: 24, needleWidth: 2.25,
  woodDark: [0.060, 0.052, 0.046], woodLight: [0.150, 0.132, 0.118],
  needleDark: [0.010, 0.030, 0.021], needleMid: [0.021, 0.062, 0.039], needleTip: [0.042, 0.102, 0.058],
  snowAmount: 0.78, snowCoverage: 0.66, snowScale: 1.22,
});
paintWinterTwigCard(2, 2, {
  seed: 2201, maxDepth: 4, baseLen: 165, baseThick: 5.4, forkAngle: 0.72,
  crookedness: 0.18, droop: 0.06, branchChance: 0.76, larchSpurs: true, marcescentLeaves: false,
  barkMain: [0.088, 0.060, 0.046], barkMid: [0.145, 0.098, 0.072],
  twigDark: [0.125, 0.082, 0.058], twigTip: [0.215, 0.145, 0.102],
  frostChance: 0.42,
});
paintWinterTwigCard(3, 2, {
  seed: 2202, maxDepth: 4, baseLen: 155, baseThick: 4.8, forkAngle: 0.78,
  crookedness: 0.22, droop: 0.07, branchChance: 0.80, larchSpurs: true, marcescentLeaves: false,
  barkMain: [0.082, 0.056, 0.044], barkMid: [0.148, 0.102, 0.076],
  twigDark: [0.135, 0.088, 0.064], twigTip: [0.230, 0.158, 0.112],
  frostChance: 0.52,
});

// Row 3: Birch (A = Asian White, B = Erman's) & Mongolian Oak (A = Bare, B = Marcescent Winter Leaves)
paintWinterTwigCard(0, 3, {
  seed: 3101, maxDepth: 4, baseLen: 170, baseThick: 5.2, forkAngle: 0.54,
  crookedness: 0.20, droop: 0.04, branchChance: 0.82, larchSpurs: false, marcescentLeaves: false,
  barkMain: [0.60, 0.59, 0.57], barkMid: [0.28, 0.22, 0.20],
  twigDark: [0.095, 0.058, 0.056], twigTip: [0.165, 0.105, 0.096],
  frostChance: 0.42,
});
paintWinterTwigCard(1, 3, {
  seed: 3102, maxDepth: 4, baseLen: 162, baseThick: 5.8, forkAngle: 0.64,
  crookedness: 0.34, droop: 0.03, branchChance: 0.84, larchSpurs: false, marcescentLeaves: false,
  barkMain: [0.58, 0.50, 0.43], barkMid: [0.30, 0.21, 0.17],
  twigDark: [0.105, 0.066, 0.058], twigTip: [0.185, 0.118, 0.098],
  frostChance: 0.52,
});
paintWinterTwigCard(2, 3, {
  seed: 3201, maxDepth: 4, baseLen: 160, baseThick: 6.8, forkAngle: 0.76,
  crookedness: 0.42, droop: 0.01, branchChance: 0.80, larchSpurs: false, marcescentLeaves: false,
  barkMain: [0.055, 0.048, 0.044], barkMid: [0.098, 0.086, 0.076],
  twigDark: [0.088, 0.074, 0.064], twigTip: [0.155, 0.128, 0.108],
  frostChance: 0.48,
});
paintWinterTwigCard(3, 3, {
  seed: 3202, maxDepth: 4, baseLen: 158, baseThick: 6.4, forkAngle: 0.78,
  crookedness: 0.44, droop: 0.01, branchChance: 0.78, larchSpurs: false, marcescentLeaves: true,
  barkMain: [0.055, 0.048, 0.044], barkMid: [0.102, 0.086, 0.074],
  twigDark: [0.092, 0.074, 0.062], twigTip: [0.160, 0.128, 0.104],
  frostChance: 0.42,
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

  for (let pass = 0; pass < 10; pass++) {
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
    // Albedo stored as sRGB for crisp Three.js SRGBColorSpace sampling
    albedoBytes[o]     = Math.round(clamp(toSrgb(albR[i]), 0, 1) * 255);
    albedoBytes[o + 1] = Math.round(clamp(toSrgb(albG[i]), 0, 1) * 255);
    albedoBytes[o + 2] = Math.round(clamp(toSrgb(albB[i]), 0, 1) * 255);
    albedoBytes[o + 3] = Math.round(clamp(albA[i], 0, 1) * 255);

    // Clamp neighbor lookup within tile/strip boundaries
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
    const strength = isBark ? 3.2 : 2.2;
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.allocUnsafe(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    const rowIn = y * stride;
    raw[rowOut] = 1; // Sub filter compresses horizontal runs cleanly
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
  `Generated forest atlas in ${((performance.now() - t0) / 1000).toFixed(2)}s:\n` +
  `  public/textures/forest_atlas_albedo.png: ${(albPng.length / 1024).toFixed(1)} KB\n` +
  `  public/textures/forest_atlas_detail.png: ${(detPng.length / 1024).toFixed(1)} KB\n` +
  `  Total: ${((albPng.length + detPng.length) / 1024 / 1024).toFixed(2)} MB`
);
