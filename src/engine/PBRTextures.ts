import * as THREE from 'three';

/**
 * High-Resolution Procedural HTML5 Canvas PBR Texture Suite (WebGL2 Anisotropic 16x)
 * - 1024x1024 Groomed Alpine Corduroy + Wind-Drifted Sastrugi Normal Map
 * - 1024x1024 Altay City Architectural Facade Albedo & Warm Window Emissive Atlas
 * - High-DPI Trailhead Resort Signboard & Park Gantry Banner Textures
 */

export function createHighResSnowNormalMap(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Tileable periodic 2D gradient noise (aperiodic organic FBM — ZERO egg-carton fish-scale sine waves!)
  const hashGrad = (ix: number, iy: number, period: number, seed: number): [number, number] => {
    const px = ((ix % period) + period) % period;
    const py = ((iy % period) + period) % period;
    let h = Math.imul(px * 374761393 + py * 668265263 + seed * 1442695041, 1274126177);
    h = (h ^ (h >>> 16)) >>> 0;
    const ang = (h / 4294967296) * Math.PI * 2;
    return [Math.cos(ang), Math.sin(ang)];
  };

  const tilePerlin = (u: number, v: number, period: number, seed: number): number => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

    const [g00x, g00y] = hashGrad(x0, y0, period, seed);
    const [g10x, g10y] = hashGrad(x0 + 1, y0, period, seed);
    const [g01x, g01y] = hashGrad(x0, y0 + 1, period, seed);
    const [g11x, g11y] = hashGrad(x0 + 1, y0 + 1, period, seed);

    const n00 = g00x * fx + g00y * fy;
    const n10 = g10x * (fx - 1) + g10y * fy;
    const n01 = g01x * fx + g01y * (fy - 1);
    const n11 = g11x * (fx - 1) + g11y * (fy - 1);

    const nx0 = n00 + sx * (n10 - n00);
    const nx1 = n01 + sx * (n11 - n01);
    return nx0 + sy * (nx1 - nx0);
  };

  // Precompute seamless multi-octave wind-sculpted alpine snow heightfield
  const hField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Anisotropic wind-swept snow drifts + fine powder crystal grain (100% organic, zero regular grid!)
      const o1 = tilePerlin(u, v, 4, 11) * 0.44;
      const o2 = tilePerlin(u, v, 8, 29) * 0.27;
      const o3 = tilePerlin(u, v, 16, 53) * 0.17;
      const o4 = tilePerlin(u, v, 32, 97) * 0.12;
      hField[y * size + x] = o1 + o2 + o3 + o4;
    }
  }

  // Smooth central-difference normal derivation
  const strength = 7.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dhx = (hField[y * size + xp] - hField[y * size + xm]) * strength;
      const dhy = (hField[yp * size + x] - hField[ym * size + x]) * strength;
      const invLen = 1.0 / Math.sqrt(dhx * dhx + dhy * dhy + 1.0);
      const nx = -dhx * invLen;
      const ny = -dhy * invLen;
      const nz = invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 16;
  tex.repeat.set(320, 320); // ~26m organic wind-drift patch scale, faded cleanly with distance in TerrainField shader!
  tex.needsUpdate = true;
  return tex;
}

export function createAltayCityFacadeTextures(): { wallTex: THREE.CanvasTexture; emitTex: THREE.CanvasTexture } {
  const size = 512;
  const wCanvas = document.createElement('canvas');
  wCanvas.width = size;
  wCanvas.height = size;
  const wCtx = wCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size;
  eCanvas.height = size;
  const eCtx = eCanvas.getContext('2d')!;

  // Refined Altay snowy valley architectural concrete & light winter stucco
  wCtx.fillStyle = '#9aa6b4';
  wCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  let s = 9001;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const rows = 14;
  const cols = 14;
  const cw = size / cols;
  const ch = size / rows;

  for (let r = 0; r < rows; r++) {
    // Architectural precast floor slab & crisp shadow band
    wCtx.fillStyle = '#758292';
    wCtx.fillRect(0, r * ch, size, 4);
    wCtx.fillStyle = '#b4c0ce';
    wCtx.fillRect(0, r * ch + 4, size, 2);

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 6;
      const wy = r * ch + 9;
      const ww = cw - 12;
      const wh = ch - 14;

      // Cool alpine reflective glass pane with subtle frame
      const shutter=rnd();
      wCtx.fillStyle = shutter>.82?'#738590':shutter>.39?'#2c3c4f':'#40515c';
      wCtx.fillRect(wx, wy, ww, wh);
      if(shutter<.38){
        wCtx.fillStyle='#9a9894';
        wCtx.fillRect(wx+1,wy+1,ww-2,wh*(.24+shutter));
      }
      wCtx.fillStyle = '#475c74';
      wCtx.fillRect(wx + ww * 0.48, wy, 2, wh);

      // Subtle warm evening residential lighting (stays calm in daytime, glows warmly at dusk/night!)
      if (rnd() > 0.54) {
        const temp = rnd();
        eCtx.fillStyle = temp > 0.7 ? '#ffedd0' : temp > 0.25 ? '#ffc478' : '#ffa74f';
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  const wallTex = new THREE.CanvasTexture(wCanvas);
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.anisotropy = 8;

  const emitTex = new THREE.CanvasTexture(eCanvas);
  emitTex.wrapS = THREE.RepeatWrapping;
  emitTex.wrapT = THREE.RepeatWrapping;
  emitTex.colorSpace = THREE.SRGBColorSpace;
  emitTex.anisotropy = 8;

  return { wallTex, emitTex };
}

export function createTrailSignboardTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  stats: string,
  litByLabel?: string
): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte architectural charcoal signboard
  ctx.fillStyle = '#11151d';
  ctx.fillRect(0, 0, w, h);

  // Crisp left FIS color bar + subtle border
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 22, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // First-Lighter Contributor Easter-Egg Plaque (top-right corner of 3D summit start arch!)
  if (litByLabel) {
    ctx.font = '700 13px "JetBrains Mono", "Inter", monospace';
    const badgeText = `★ ${litByLabel}`;
    const textW = ctx.measureText(badgeText).width;
    const padX = 10;
    const bx = w - textW - padX * 2 - 14;
    const by = 14;
    const bw = textW + padX * 2;
    const bh = 24;
    ctx.fillStyle = 'rgba(230, 59, 46, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + padX, by + bh * 0.5 + 0.5);
  }

  // Chinese Main Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 48px "Noto Sans SC", "Inter", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 44, 68);

  // Technical English & Real Length/Slope Telemetry (sized cleanly to fit with generous right margin!)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(`${subtitle.toUpperCase()} · ${stats}`, 44, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
