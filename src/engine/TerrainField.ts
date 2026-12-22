import { PisteSurface, ceiling } from './PisteSurface';
import { PisteEdges } from './PisteEdges';
import { WinterCover, winterGround } from './WinterCover';
import { LiftAprons } from './LiftAprons';
import { SnowImprint } from './SnowImprint';
import type { RiderShadow } from './RiderShadow';
import { DoorTraffic,pisteWearMap } from './PisteWear';
import { assetUrl } from '../utils/assetUrl';
import * as THREE from 'three';
import type { TerrainMeta, TrailData } from '../types';
import { createHighResSnowNormalMap } from './PBRTextures';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import type { HeightFieldSource } from './TerrainLightBaker';
import {
  fetchArrayBufferWithProgress,
  fetchImageWithProgress,
  fetchJsonWithProgress,
} from '../utils/assetLoader';

// A cliff can rise on either axis. Cross-fade wall scans in world
// space, before the ridge mask, to keep a vertical face from stretching
// a single row of the horizontal scan over the entire slope.
export const wallScan = `
  // Same 16 m central projection as ridge_material.mjs. At the edges
  // solve d = q + q*q/1474.56 for q without subtracting similar numbers.
  // Fitted slope directions and signed openness replace a tiled sample.
  vec3 surveySlope(vec2 xz,vec3 n){
    if(textureSize(uErosion,0).x!=1280)return vec3(n.xz,0.);
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    vec2 uv=(xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/368.64))-d))/20480.+.5;
    vec3 e=textureGrad(uErosion,uv,dFdx(uv)*.79,dFdy(uv)*.79).rgb-.5;
    vec2 slope=clamp(e.rg*2.024,-.974,.974);
    vec2 sq=slope*slope;
    return vec3(slope*sqrt((1.-sq.yx)/(1.-sq.x*sq.y)),e.b);
  }
  vec3 wallSample(sampler2D relief, vec3 pos, vec3 n, vec2 scale, vec2 warp) {
    vec2 normal2=n.xz*n.xz;
    vec2 w=normal2*normal2;
    float xWeight=(w.x+.00085)/(w.x+w.y+.0017);
    vec2 yz=vec2(pos.z+.14*pos.x,pos.y-.164*pos.z);
    vec2 xy=vec2(pos.x-.23*pos.z,pos.y+.107*pos.x);
    // Estimate the pixel footprint on the wall before warping the UV.
    // Otherwise a small wrinkle selects a coarse mip over a whole ridge.
    vec3 a=textureGrad(relief,xy*scale+warp,dFdx(xy)*scale,dFdy(xy)*scale).rgb;
    vec3 b=textureGrad(relief,yz*scale+warp.yx+.25,dFdx(yz)*scale,dFdy(yz)*scale).rgb;
    return mix(a,b,xWeight);
  }
`;

let cachedNoiseLUT: THREE.DataTexture | null = null;

/**
 * Pre-bakes a seamless tileable 256x256 RGBA procedural noise LUT once per session:
 *  R = smooth periodic value noise (period 16)
 *  G = 4-octave periodic FBM (periods 8, 16, 32, 64)
 *  B = billowy Altay powder snow-pillow heightfield (domain-warped + pow 0.78)
 *  A = ridged granite rock crag (1 - |fbm*2 - 1|)
 * Replaces 42 procedural vnoise() / 168 hash21() ALU calls per terrain pixel with
 * L1-cached hardware mipmapped texture fetches (~15x-25x faster on mobile GPUs, zero visual loss!).
 */
export function getTileableNoiseLUT(): THREE.DataTexture {
  if (cachedNoiseLUT) return cachedNoiseLUT;
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  const hashPeriodic = (ix: number, iy: number, period: number, seed: number): number => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    let h = Math.imul(x + seed * 37, 374761393) + Math.imul(y + seed * 101, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  const vnoisePeriodic = (u: number, v: number, period: number, seed: number): number => {
    const px = u * period;
    const py = v * period;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    let fx = px - ix;
    let fy = py - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hashPeriodic(ix, iy, period, seed);
    const b = hashPeriodic(ix + 1, iy, period, seed);
    const c = hashPeriodic(ix, iy + 1, period, seed);
    const d = hashPeriodic(ix + 1, iy + 1, period, seed);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const vn = vnoisePeriodic(u, v, 16, 1);

      const fbm =
        0.5 * vnoisePeriodic(u, v, 8, 3) +
        0.25 * vnoisePeriodic(u, v, 16, 7) +
        0.125 * vnoisePeriodic(u, v, 32, 13) +
        0.0625 * vnoisePeriodic(u, v, 64, 29);

      const m1 = vnoisePeriodic(u, v, 8, 41);
      const m2 = vnoisePeriodic(u + m1 * 0.14, v - m1 * 0.09, 16, 53);
      const m3 = vnoisePeriodic(u + m2 * 0.06, v + m2 * 0.06, 32, 67);
      const pillow = Math.pow(Math.max(0.001, Math.min(1, m1 * 0.56 + m2 * 0.32 + m3 * 0.12)), 0.78);

      const crag = 1.0 - Math.abs(fbm * 2.0 - 1.0);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(vn * 255);
      data[idx + 1] = Math.round(Math.min(1, fbm * 1.06) * 255);
      data[idx + 2] = Math.round(pillow * 255);
      data[idx + 3] = Math.round(Math.max(0, Math.min(1, crag)) * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedNoiseLUT = tex;
  return tex;
}

export class TerrainField {
  public meta!: TerrainMeta;
  private heights!: Float32Array;
  private splatData!: Uint8ClampedArray;
  private splatSize = 1024;
  private flowMaskCpu: Float32Array | null = null;
  private flowMaskSize = 0;
  private flowBoundsCpu = new THREE.Vector4(-2000, -2000, 4000, 4000);
  private meshSegs = 640; // High-density 640x640 alpine terrain mesh (~13m vertex spacing -> razor-sharp ridges & couloirs!)
  pisteSurface?:PisteSurface;
  public pisteEdges?: PisteEdges;
  private meshVertexHeights!: Float32Array;
  private heightModifier: ((x: number, z: number) => number) | null = null;
  private heightOverride: ((x: number, z: number, baseH: number) => number) | null = null;
  public splatTexture!: THREE.Texture;
  readonly winterCover:WinterCover;
  public readonly traffic = pisteWearMap();
  readonly doors=new DoorTraffic();
  public district?:THREE.DataTexture;
  readonly imprint:SnowImprint;
  readonly aprons=new LiftAprons();
  public readonly rockRelief = new THREE.Texture();
  public readonly scree = new THREE.Texture();
  public readonly ruttedSnow = new THREE.Texture();
  public readonly powderRelief = new THREE.Texture();
  public snowNormalMap!: THREE.Texture;
  public mesh!: THREE.Mesh;
  public shaderUniforms: {
    uSplatMap: { value: THREE.Texture | null };
    uTrailFlowMap: { value: THREE.DataTexture };
    uNoiseTex: { value: THREE.DataTexture };
    uFlowBounds: { value: THREE.Vector4 };
    uWorldSize: { value: number };
    uHeatmapOpacity: { value: number };
    uNightFactor: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSnowSparkleTime: { value: number };
    uAlbedoScale: { value: number };
  };

  riderShadow?: RiderShadow;
  snowDepth?:THREE.DepthTexture;

  constructor(private readonly mobilePerf = false) {
    this.winterCover=new WinterCover(mobilePerf);
    this.imprint=new SnowImprint(mobilePerf);
    this.meshSegs = mobilePerf ? 384 : 640;
    // 1x1 HalfFloat placeholder until gradeTrails() populates the 768x768 curve-aligned trail flow map
    const dummyFlow = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    dummyFlow.needsUpdate = true;

    this.shaderUniforms = {
      uSplatMap: { value: null },
      uTrailFlowMap: { value: dummyFlow },
      uNoiseTex: { value: getTileableNoiseLUT() },
      uFlowBounds: { value: new THREE.Vector4(-2000, -2000, 4000, 4000) },
      uWorldSize: { value: 8400 },
      uHeatmapOpacity: { value: 0.0 },
      uNightFactor: { value: 0.42 },
      uSunDir: { value: new THREE.Vector3(-0.9, 0.16, 0.15).normalize() },
      uSunColor: { value: new THREE.Color(0xff9b48) },
      uSnowSparkleTime: { value: 0.0 },
      // Snow albedo calibration: real fresh snow is ~0.9, but games keep it lower so sunlit pistes keep
      // their corduroy detail and leave headroom for sparkle, specular glints and shadow contrast.
      uAlbedoScale: { value: 0.88 },
    };
  }

  public async load(
    dataDir = '/data',
    reporters?: {
      onMeta?: (loaded: number, total: number) => void;
      onHeightmap?: (loaded: number, total: number) => void;
      onSplat?: (loaded: number, total: number) => void;
    }
  ): Promise<void> {
    const cleanDir = dataDir.replace(/\/$/, '');
    const loadRelief = async (map: THREE.Texture, url: string) => {
      map.image = await new THREE.ImageLoader().loadAsync(url);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = map === this.rockRelief ? (this.mobilePerf?1:2) : this.mobilePerf ? 2 : 4;
      map.needsUpdate = true;
    };
    const [metaRes, binRes, splatImg] = await Promise.all([
      fetchJsonWithProgress<TerrainMeta>(`${cleanDir}/terrain_meta.json`, 400, reporters?.onMeta),
      fetchArrayBufferWithProgress(`${cleanDir}/heightmap.bin`, 2_100_000, reporters?.onHeightmap),
      fetchImageWithProgress(`${cleanDir}/terrain_splat.png?v=ne2`, 860_000, reporters?.onSplat),
      this.winterCover.load(cleanDir),
      loadRelief(this.scree, cleanDir+'/slopes.jpg?v=3')
        .catch(()=>loadRelief(this.scree, assetUrl('/textures/scree.jpg'))),
      loadRelief(this.rockRelief, assetUrl('/textures/aerial_rocks_02.jpg')),
      loadRelief(this.ruttedSnow, assetUrl('/textures/snow_01.jpg')),
      loadRelief(this.powderRelief, assetUrl('/textures/snow_02.jpg')),
    ]);

    this.meta = metaRes;
    this.shaderUniforms.uWorldSize.value = metaRes.worldSize;

    const u16 = new Uint16Array(binRes);
    const total = metaRes.gridSize * metaRes.gridSize;
    const rawH = new Float32Array(total);
    const span = metaRes.maxElev - metaRes.minElev;
    for (let i = 0; i < total; i++) {
      const elev = metaRes.minElev + (u16[i] / 65535.0) * span;
      rawH[i] = elev - metaRes.baseElev;
    }
    // Gentle 1-pass separable [1, 6, 1]/8 filter preserves sharp satellite mountain ridges & crags while removing uint16 step banding
    const gs = metaRes.gridSize;
    const tmpH = new Float32Array(total);
    const smoothH = new Float32Array(total);
    for (let y = 0; y < gs; y++) {
      const row = y * gs;
      for (let x = 0; x < gs; x++) {
        const xm1 = Math.max(0, x - 1);
        const xp1 = Math.min(gs - 1, x + 1);
        tmpH[row + x] = (rawH[row + xm1] + 6 * rawH[row + x] + rawH[row + xp1]) * 0.125;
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
    this.heights = smoothH;

    this.splatSize = splatImg.width;
    const canvas = document.createElement('canvas');
    canvas.width = splatImg.width;
    canvas.height = splatImg.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(splatImg, 0, 0);
    this.splatData = ctx.getImageData(0, 0, splatImg.width, splatImg.height).data;

    const tex = new THREE.Texture(splatImg);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    // The splat channels describe metre-scale land use. Fine corduroy
    // and cut edges come from separate maps and keep their own filtering.
    tex.anisotropy = this.mobilePerf ? 1 : 8;
    tex.flipY = false;
    tex.needsUpdate = true;
    this.splatTexture = tex;
    this.shaderUniforms.uSplatMap.value = tex;

    this.buildTerrainMesh();
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  public setHeightModifier(fn: (x: number, z: number) => number): void {
    this.heightModifier = fn;
  }

  private parkIntersects?: (x:number,z:number,r:number)=>boolean;

  public setHeightOverride(fn: (x: number, z: number, baseH: number) => number,
    intersects?: (x:number,z:number,r:number)=>boolean): void {
    this.heightOverride = fn;
    this.parkIntersects = intersects;
  }

  /** Tight upper plane over the square enclosing a guest. Clip every
   * crossed terrain triangle to the square in its own sample coordinates. */
  upperPlane(x:number,z:number,r:number,result:THREE.Vector3){
    if(!this.meshVertexHeights || this.heightModifier || r>3 || this.aprons?.nearby(x,z) ||
       (this.heightOverride && (!this.parkIntersects||this.parkIntersects(x,z,r))))return false;
    const n=this.meshSegs,unit=n/this.meta.worldSize,cols=n+1;
    const u=x*unit+n*.5,v=z*unit+n*.5,b=r*unit;
    if(u-b<0||v-b<0||u+b>=n-.001||v+b>=n-.001)return false;
    const i0=Math.floor(u-b),i1=Math.floor(u+b),j0=Math.floor(v-b),j1=Math.floor(v+b);
    const h=this.meshVertexHeights;
    const step=Math.max(.25,r);
    const dx=(this.getBaseHeight(x+step,z)-this.getBaseHeight(x-step,z))/(step*2);
    const dz=(this.getBaseHeight(x,z+step)-this.getBaseHeight(x,z-step))/(step*2);
    let high=-Infinity;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const k=j*cols+i;
      const patch=this.pisteSurface?.offset[k]??-1;
      const top=patch>=0?this.pisteSurface!.ceiling(patch,u-i,v-j,b,unit,dx,dz):
        ceiling(h,k,cols,u-i,v-j,b,dx/unit,dz/unit);
      high=Math.max(high,top);
    }
    result.set(dx,high+.0001,dz);
    return true;
  }

  /**
   * Raw DEM heights as a heightfield source for the GPU light baker
   * (soft sun shadows + sky-visibility ambient occlusion over the whole mountain).
   */
  public getHeightFieldSource(): HeightFieldSource {
    const half = this.meta.worldSize * 0.5;
    return {
      heights: this.heights,
      gridSize: this.meta.gridSize,
      worldSize: this.meta.worldSize,
      minX: -half,
      minZ: -half,
    };
  }

  /** Raw 1025x1025 DEM height sample */
  public getRawDemHeight(x: number, z: number): number {
    const { worldSize, gridSize } = this.meta;
    const half = worldSize * 0.5;
    const u = THREE.MathUtils.clamp(((x + half) / worldSize) * (gridSize - 1), 0, gridSize - 1.001);
    const v = THREE.MathUtils.clamp(((z + half) / worldSize) * (gridSize - 1), 0, gridSize - 1.001);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const dx = u - x0;
    const dy = v - y0;
    const row0 = y0 * gridSize;
    const row1 = (y0 + 1) * gridSize;
    const h00 = this.heights[row0 + x0];
    const h10 = this.heights[row0 + x0 + 1];
    const h01 = this.heights[row1 + x0];
    const h11 = this.heights[row1 + x0 + 1];
    return h00 * (1 - dx) * (1 - dy) + h10 * dx * (1 - dy) + h01 * (1 - dx) * dy + h11 * dx * dy;
  }

  /**
   * EXACT height of the rendered Three.js PlaneGeometry triangle at (x, z)!
   * Eliminates ALL terrain-triangle vs heightmap mismatch clipping on skis, boots, kickers, and rails!
   */
  public getBaseHeight(x: number, z: number): number {
    if (!this.meshVertexHeights) return this.getRawDemHeight(x, z);
    const segs = this.meshSegs;
    const cols = segs + 1;
    const half = this.meta.worldSize * 0.5;
    const fx = THREE.MathUtils.clamp(((x + half) / this.meta.worldSize) * segs, 0, segs);
    const fz = THREE.MathUtils.clamp(((z + half) / this.meta.worldSize) * segs, 0, segs);
    const ix = Math.min(segs - 1, Math.floor(fx));
    const iz = Math.min(segs - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;

    // PlaneGeometry rotated -PI/2 around X triangulates each quad along diagonal (0,1)-(1,0):
    // Upper-left tri (tx + tz <= 1): (0,0), (1,0), (0,1)
    // Lower-right tri (tx + tz > 1): (1,1), (0,1), (1,0)
    const r0 = iz * cols;
    const r1 = (iz + 1) * cols;
    const patch=this.pisteSurface?.offset[r0+ix]??-1;
    if(patch>=0)return this.pisteSurface!.sample(patch,tx,tz);
    const h00 = this.meshVertexHeights[r0 + ix];
    const h10 = this.meshVertexHeights[r0 + ix + 1];
    const h01 = this.meshVertexHeights[r1 + ix];
    const h11 = this.meshVertexHeights[r1 + ix + 1];

    if (tx + tz <= 1.0) {
      return h00 + tx * (h10 - h00) + tz * (h01 - h00);
    }
    return h11 + (1.0 - tx) * (h01 - h11) + (1.0 - tz) * (h10 - h11);
  }

  /** Combined Exact Terrain + Analytic Terrain Park Kicker Height (0.0mm clipping!) */
  public getHeight(x: number, z: number): number {
    const base = this.getBaseHeight(x, z);
    const surface=this.heightOverride?this.heightOverride(x,z,base):
      this.heightModifier ? base + this.heightModifier(x, z) : base;
    return this.aprons?this.aprons.height(x,z,surface):surface;
  }

  public getElevationMeters(x: number, z: number): number {
    return this.getHeight(x, z) + this.meta.baseElev;
  }

  public getNormal(x: number, z: number, out = new THREE.Vector3(), eps = 2.2): THREE.Vector3 {
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hU = this.getHeight(x, z - eps);
    const hD = this.getHeight(x, z + eps);
    out.set(hL - hR, 2.0 * eps, hU - hD).normalize();
    return out;
  }

  public getSlopeDeg(x: number, z: number): number {
    const n = this.getNormal(x, z);
    return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)));
  }

  /** Unified groomed-piste check combining terrain_splat.png AND the exact 768x768 curve-aligned flow map (includes ski_jump & snow_park!) */
  public samplePisteMask(x: number, z: number): number {
    const splatR = this.sampleSplat(x, z)[0];
    if (!this.flowMaskCpu || this.flowMaskSize === 0) return splatR;
    const u = (x - this.flowBoundsCpu.x) / this.flowBoundsCpu.z;
    const v = (z - this.flowBoundsCpu.y) / this.flowBoundsCpu.w;
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return splatR;
    const px = Math.min(this.flowMaskSize - 1, Math.max(0, Math.floor(u * this.flowMaskSize)));
    const py = Math.min(this.flowMaskSize - 1, Math.max(0, Math.floor(v * this.flowMaskSize)));
    return Math.max(splatR, this.flowMaskCpu[py * this.flowMaskSize + px]);
  }

  public sampleSplat(x: number, z: number): [number, number, number, number] {
    const half = this.meta.worldSize * 0.5;
    const px = Math.floor(
      THREE.MathUtils.clamp(((x + half) / this.meta.worldSize) * (this.splatSize - 1), 0, this.splatSize - 1)
    );
    const py = Math.floor(
      THREE.MathUtils.clamp(((z + half) / this.meta.worldSize) * (this.splatSize - 1), 0, this.splatSize - 1)
    );
    const idx = (py * this.splatSize + px) * 4;
    return [
      this.splatData[idx] / 255,
      this.splatData[idx + 1] / 255,
      this.splatData[idx + 2] / 255,
      this.splatData[idx + 3] / 255,
    ];
  }

  public sampleWinterCover(x: number, z: number): number | null {
    const img = this.winterCover.texture.image as { width?: number; height?: number; data?: Uint8Array } | undefined;
    if (!img || !img.data || !img.width || img.width <= 1) return null;
    const size = img.width;
    let ux: number;
    let uz: number;
    if (size === 2048) {
      const dx = Math.max(0, Math.abs(x) - 5120);
      const dz = Math.max(0, Math.abs(z) - 5120);
      ux = (x + Math.sign(x) * ((2 * dx) / (1 + Math.sqrt(1 + dx / 1024)) - dx)) / 20480 + 0.5;
      uz = (z + Math.sign(z) * ((2 * dz) / (1 + Math.sqrt(1 + dz / 1024)) - dz)) / 20480 + 0.5;
    } else {
      ux = x / (size * 10) + 0.5;
      uz = z / (size * 10) + 0.5;
    }
    if (ux <= 0.002 || ux >= 0.998 || uz <= 0.002 || uz >= 0.998) return null;
    const px = Math.min(size - 1, Math.max(0, Math.floor(ux * size)));
    const pz = Math.min(size - 1, Math.max(0, Math.floor(uz * size)));
    return img.data[pz * size + px] / 255;
  }

  private createSnowNormalTexture(): THREE.DataTexture {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        // Seamless multi-frequency alpine corduroy + soft wind-packed sastrugi ripples
        const dx =
          Math.cos(u * 4 + Math.sin(v * 2) * 0.65) * 0.34 +
          Math.cos(u * 12 + v * 4) * 0.18 +
          Math.cos(u * 24 - v * 12) * 0.08;
        const dy =
          Math.sin(v * 3 + Math.cos(u * 3) * 0.6) * 0.30 +
          Math.sin(v * 10 - u * 8) * 0.16 +
          Math.sin(v * 20 + u * 14) * 0.08;
        const nx = dx * 0.68;
        const ny = dy * 0.68;
        const nz = Math.sqrt(Math.max(0.08, 1.0 - nx * nx - ny * ny));
        const idx = (y * size + x) * 4;
        data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.repeat.set(680, 680);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Sculpt & grade real alpine ski piste beds into the terrain mesh!
   * - Gently flattens excessive sideways cross-slope inside groomed runs (preserving 100% real longitudinal slope!)
   * - Raises subtle snowcat-piled snow berms along outer piste shoulders (never inside trail junctions!)
   * - Updates meshVertexHeights & smooth vertex normals BEFORE kickers, fences, and lifts are placed -> 0.0mm clipping!
   */
  public gradeTrails(trails: TrailData[], edges?: PisteEdges): void {
    this.pisteEdges =
      edges ??
      new PisteEdges(trails, {
        terrain: {
          getHeight: (x, z) => this.getRawDemHeight(x, z),
          sampleSplat: this.splatData ? (x, z) => this.sampleSplat(x, z) : undefined,
          sampleWinterCover: (x, z) => this.sampleWinterCover(x, z),
        },
      });
    const geom = this.mesh.geometry as THREE.PlaneGeometry;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const cellSize = 48;
    type Sample = {
      x: number;
      z: number;
      y: number;
      tx: number;
      tz: number;
      left: number;
      right: number;
      trailId: string;
    };
    const grid = new Map<string, Sample[]>();

    for (const tr of trails) {
      if (tr.grooming === 'backcountry' || tr.points.length < 2) continue;
      if (tr.pisteType !== 'downhill' && tr.pisteType !== 'snow_park' && tr.pisteType !== 'ski_jump') {
        continue;
      }
      const runSamples = this.pisteEdges.samples(tr.id);
      if (runSamples.length === 0) continue;
      const curve = tr.osmWays
        ? new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])))
        : null;
      const totalDist = Math.max(1, runSamples[runSamples.length - 1].dist);
      for (let s = 0; s < runSamples.length; s++) {
        const ps = runSamples[s];
        const cy = curve ? curve.getPointAt(THREE.MathUtils.clamp(ps.dist / totalDist, 0, 1)).y : this.getRawDemHeight(ps.x, ps.z);
        const cx = Math.floor(ps.x / cellSize);
        const cz = Math.floor(ps.z / cellSize);
        const key = `${cx},${cz}`;
        let list = grid.get(key);
        if (!list) {
          list = [];
          grid.set(key, list);
        }
        list.push({
          x: ps.x,
          z: ps.z,
          y: cy,
          tx: ps.tx,
          tz: ps.tz,
          left: ps.left,
          right: ps.right,
          trailId: tr.id,
        });
      }
    }

    const marked=new Uint8Array(pos.count);
    let modified = false;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const rawY = this.meshVertexHeights[i];

      const cx = Math.floor(vx / cellSize);
      const cz = Math.floor(vz / cellSize);

      let wSum = 0;
      let ySum = 0;
      let maxFlat = 0;
      let bestDistNorm = 99;
      let trailsInside = 0;

      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = grid.get(`${cx + ox},${cz + oz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const sp = list[k];
            const dx = vx - sp.x;
            const dz = vz - sp.z;
            const side = -dx * sp.tz + dz * sp.tx;
            const halfW = side < 0 ? sp.left : sp.right;
            const d = Math.hypot(dx, dz);
            const outerR = halfW + 16.0;
            if (d > outerR) continue;

            const dNorm = d / halfW;
            if (dNorm < bestDistNorm) bestDistNorm = dNorm;
            if (dNorm < 1.05) trailsInside++;

            if (d < halfW + 8.0) {
              const t = 1 - THREE.MathUtils.smoothstep(d, halfW * 0.25, halfW + 8.0);
              // Weight by proximity so intersecting trails blend C1-smoothly!
              const w = (1.0 / (d + 3.0)) * t;
              wSum += w;
              ySum += sp.y * w;
              if (t > maxFlat) maxFlat = t;
            }
          }
        }
      }

      if(bestDistNorm<1.52)marked[i]=1;
      let newY = rawY;
      if (wSum > 0 || bestDistNorm < 1.65) {
        if (wSum > 0) {
          const targetCenterY = ySum / wSum;
          // Gently level excessive sideways roll (48%) without creating sharp cliffs
          const delta = THREE.MathUtils.clamp(targetCenterY - rawY, -3.5, 3.5);
          newY = rawY + delta * maxFlat * 0.48;
        }
        // Sculpted 0.68m snowcat-piled snowbank berm strictly along outer piste borders (suppressed inside multi-trail junctions!)
        if (trailsInside <= 1 && bestDistNorm > 0.86 && bestDistNorm < 1.58) {
          const b = 1.0 - Math.abs(bestDistNorm - 1.18) / 0.38;
          if (b > 0) {
            const smoothB = b * b * (3.0 - 2.0 * b);
            newY += smoothB * 0.68;
          }
        }
      }
      if (Math.abs(newY - rawY) > 0.002) {
        pos.setY(i, newY);
        this.meshVertexHeights[i] = newY;
        modified = true;
      }
    }

    if (modified) {
      pos.needsUpdate = true;
      geom.computeVertexNormals();
    }

    // Build 768x768 WebGL2 HalfFloat curve-aligned Trail Flow Map for razor-sharp 3D directional "面条雪" corduroy!
    this.pisteSurface=new PisteSurface(this.meshSegs+1,this.mobilePerf?4:5,this.meshVertexHeights,marked);
    this.buildTrailFlowMap(trails);
  }

  /**
   * Generates a 768x768 HalfFloat DataTexture covering all groomed ski runs:
   *  R = crisp groomed piste mask (0..1)
   *  G = exact signed lateral meters from trail centerline (continuous beyond edge -> zero seam!)
   *  B = trail right-perp X (-fz)
   *  A = trail right-perp Z (+fx)
   */
  private buildTrailFlowMap(trails: TrailData[]): void {
    type Seg = {
      ax: number;
      az: number;
      dx: number;
      dz: number;
      len2: number;
      rx: number;
      rz: number;
      left0: number;
      left1: number;
      right0: number;
      right1: number;
      maxHalfW: number;
    };
    const cellSize = 64;
    const segGrid = new Map<string, Seg[]>();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const tr of trails) {
      if (tr.grooming === 'backcountry' || tr.points.length < 2) continue;
      if (tr.pisteType !== 'downhill' && tr.pisteType !== 'snow_park' && tr.pisteType !== 'ski_jump') {
        continue;
      }
      const runSamples = this.pisteEdges?.samples(tr.id) ?? [];
      if (runSamples.length < 2) continue;
      for (let s = 1; s < runSamples.length; s++) {
        const prev = runSamples[s - 1];
        const cur = runSamples[s];
        const dx = cur.x - prev.x;
        const dz = cur.z - prev.z;
        const len2 = dx * dx + dz * dz;
        if (len2 > 0.25) {
          const invLen = 1.0 / Math.sqrt(len2);
          const maxHalfW = Math.max(prev.left, prev.right, cur.left, cur.right);
          const seg: Seg = {
            ax: prev.x,
            az: prev.z,
            dx,
            dz,
            len2,
            rx: -dz * invLen,
            rz: dx * invLen,
            left0: prev.left,
            left1: cur.left,
            right0: prev.right,
            right1: cur.right,
            maxHalfW,
          };
          const pad = maxHalfW + 22;
          const x0 = Math.min(prev.x, cur.x) - pad;
          const x1 = Math.max(prev.x, cur.x) + pad;
          const z0 = Math.min(prev.z, cur.z) - pad;
          const z1 = Math.max(prev.z, cur.z) + pad;
          if (x0 < minX) minX = x0;
          if (x1 > maxX) maxX = x1;
          if (z0 < minZ) minZ = z0;
          if (z1 > maxZ) maxZ = z1;

          const cx0 = Math.floor(x0 / cellSize);
          const cx1 = Math.floor(x1 / cellSize);
          const cz0 = Math.floor(z0 / cellSize);
          const cz1 = Math.floor(z1 / cellSize);
          for (let cx = cx0; cx <= cx1; cx++) {
            for (let cz = cz0; cz <= cz1; cz++) {
              const key = `${cx},${cz}`;
              let list = segGrid.get(key);
              if (!list) {
                list = [];
                segGrid.set(key, list);
              }
              list.push(seg);
            }
          }
        }
      }
    }

    if (!isFinite(minX)) return;
    minX -= 40;
    minZ -= 40;
    const spanX = Math.max(200, maxX - minX + 80);
    const spanZ = Math.max(200, maxZ - minZ + 80);

    const texSize = 768;
    const data = new Uint16Array(texSize * texSize * 4);
    const cpuMask = new Float32Array(texSize * texSize);
    const toHalf = THREE.DataUtils.toHalfFloat;
    const zeroH = toHalf(0);

    for (let py = 0; py < texSize; py++) {
      const wz = minZ + ((py + 0.5) / texSize) * spanZ;
      const cz = Math.floor(wz / cellSize);
      for (let px = 0; px < texSize; px++) {
        const wx = minX + ((px + 0.5) / texSize) * spanX;
        const cx = Math.floor(wx / cellSize);
        const list = segGrid.get(`${cx},${cz}`);
        const idx = (py * texSize + px) * 4;
        if (!list) {
          data[idx] = zeroH;
          data[idx + 1] = zeroH;
          data[idx + 2] = zeroH;
          data[idx + 3] = zeroH;
          continue;
        }

        let bestAbsLat = 9999;
        let bestSignedLat = 0;
        let bestRx = 1;
        let bestRz = 0;
        let bestMask = 0;

        for (let k = 0; k < list.length; k++) {
          const seg = list[k];
          const t = THREE.MathUtils.clamp(((wx - seg.ax) * seg.dx + (wz - seg.az) * seg.dz) / seg.len2, 0, 1);
          const projX = seg.ax + seg.dx * t;
          const projZ = seg.az + seg.dz * t;
          const vx = wx - projX;
          const vz = wz - projZ;
          const dist = Math.hypot(vx, vz);
          if (dist > seg.maxHalfW + 18.0) continue;

          const signedLat = vx * seg.rx + vz * seg.rz;
          const edgeW =
            signedLat < 0
              ? seg.left0 + (seg.left1 - seg.left0) * t
              : seg.right0 + (seg.right1 - seg.right0) * t;

          // Keep closest groomed centerline so signedLat stays smooth & continuous past trail borders
          if (dist < bestAbsLat) {
            bestAbsLat = dist;
            bestSignedLat = signedLat;
            bestRx = seg.rx;
            bestRz = seg.rz;
          }
          const m = 1 - THREE.MathUtils.smoothstep(dist, edgeW - 2.0, edgeW + 4.0);
          if (m > bestMask) bestMask = m;
        }

        data[idx] = toHalf(bestMask);
        cpuMask[py * texSize + px] = bestMask;
        data[idx + 1] = toHalf(bestAbsLat < 999 ? bestSignedLat : 0);
        data[idx + 2] = toHalf(bestAbsLat < 999 ? bestRx : 0);
        data[idx + 3] = toHalf(bestAbsLat < 999 ? bestRz : 0);
      }
    }

    this.flowMaskCpu = cpuMask;
    this.flowMaskSize = texSize;
    this.flowBoundsCpu.set(minX, minZ, spanX, spanZ);

    const flowTex = new THREE.DataTexture(data, texSize, texSize, THREE.RGBAFormat, THREE.HalfFloatType);
    flowTex.wrapS = THREE.ClampToEdgeWrapping;
    flowTex.wrapT = THREE.ClampToEdgeWrapping;
    flowTex.minFilter = THREE.LinearFilter;
    flowTex.magFilter = THREE.LinearFilter;
    flowTex.generateMipmaps = false;
    flowTex.flipY = false;
    flowTex.needsUpdate = true;

    this.shaderUniforms.uTrailFlowMap.value.dispose();
    this.shaderUniforms.uTrailFlowMap.value = flowTex;
    this.shaderUniforms.uFlowBounds.value.set(minX, minZ, spanX, spanZ);
  }

  /**
   * Depress terrain vertices strictly underneath the deep interior of high-res terrain-integrated snow kickers
   * so there is ZERO z-fighting and ZERO terrain-triangle poke-through while outer skirts stay 100% flush!
   */
  public applyKickerUnderbedClearance(queryDelta: (x: number, z: number) => number): void {
    const geom = this.mesh.geometry as THREE.PlaneGeometry;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dy = queryDelta(x, z);
      if (dy > 1.15) {
        // Strictly inside deep solid kicker interior only (never depresses perimeter skirt triangles!)
        const sink = Math.min(0.28, (dy - 1.15) * 0.25);
        pos.setY(i, this.meshVertexHeights[i] - sink);
        changed = true;
      }
    }
    if (changed) {
      pos.needsUpdate = true;
    }
  }

  /**
   * Depress base terrain mesh triangles strictly underneath carved 3D U-shaped halfpipe interiors
   * so hillside cross-slopes NEVER poke through the flat bottom or transition walls of a halfpipe!
   */
  public applyHalfpipeUnderbedClearance(
    queryPipeUnderbed: (x: number, z: number, baseH: number) => number | null
  ): void {
    const geom = this.mesh.geometry as THREE.PlaneGeometry;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const curY = pos.getY(i);
      const sinkY = queryPipeUnderbed(x, z, this.meshVertexHeights[i]);
      if (sinkY !== null && sinkY < curY) {
        pos.setY(i, sinkY);
        changed = true;
      }
    }
    if (changed) {
      pos.needsUpdate = true;
      geom.computeVertexNormals();
    }
  }

  private buildTerrainMesh(): void {
    const segs = this.meshSegs;
    const geom = new THREE.PlaneGeometry(this.meta.worldSize, this.meta.worldSize, segs, segs);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    this.meshVertexHeights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.getRawDemHeight(x, z);
      pos.setY(i, h);
      this.meshVertexHeights[i] = h;
    }
    geom.computeVertexNormals();

    const normalMap = createHighResSnowNormalMap();
    this.snowNormalMap = normalMap;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.90,
      metalness: 0.0,
      // The measured snow RG channels already encode the fine-scale normal.
      // Avoid a second normal-map lookup and per-pixel tangent reconstruction.
    });

    mat.onBeforeCompile = (shader) => {
      // A roughness of .9 puts reflected light near the last PMREM mip.
      // On tile GPUs reuse that irradiance for the broad snow reflection.
      if(this.mobilePerf)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',THREE.ShaderChunk.lights_fragment_maps.replace(
          'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )',
          '(iblIrradiance * RECIPROCAL_PI)'));
      shader.uniforms.uWinterCover={value:this.winterCover.texture};
      shader.uniforms.uCutMap={value:this.imprint.field};
      shader.uniforms.uCutOrigin={value:this.imprint.origin};
      shader.uniforms.uDistrict = {value:this.district};
      shader.uniforms.uWear = {value:this.traffic};
      shader.uniforms.uDoors={value:this.doors.entries};
      shader.uniforms.uErosion = {value:this.scree};
      shader.uniforms.uRockRelief = {value:this.rockRelief};
      shader.uniforms.uTracked = {value:this.ruttedSnow};
      shader.uniforms.uPowder = {value:this.powderRelief};
      shader.uniforms.uSplatMap = this.shaderUniforms.uSplatMap;
      shader.uniforms.uTrailFlowMap = this.shaderUniforms.uTrailFlowMap;
      shader.uniforms.uNoiseTex = this.shaderUniforms.uNoiseTex;
      shader.uniforms.uFlowBounds = this.shaderUniforms.uFlowBounds;
      shader.uniforms.uWorldSize = this.shaderUniforms.uWorldSize;
      shader.uniforms.uHeatmapOpacity = this.shaderUniforms.uHeatmapOpacity;
      shader.uniforms.uNightFactor = this.shaderUniforms.uNightFactor;
      shader.uniforms.uSunDir = this.shaderUniforms.uSunDir;
      shader.uniforms.uSunColor = this.shaderUniforms.uSunColor;
      shader.uniforms.uSnowSparkleTime = this.shaderUniforms.uSnowSparkleTime;
      shader.uniforms.uAlbedoScale = this.shaderUniforms.uAlbedoScale;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          ${winterGround()}
          uniform sampler2D uSplatMap;
          uniform sampler2D uTrailFlowMap;
          uniform sampler2D uNoiseTex;
          uniform sampler2D uDistrict;
          uniform sampler2D uCutMap;
          uniform vec3 uCutOrigin;
          uniform sampler2D uWear;
          uniform vec4 uDoors[2];
          uniform sampler2D uRockRelief;
          uniform sampler2D uErosion;
          ${wallScan}
          uniform sampler2D uTracked;
          uniform sampler2D uPowder;
          uniform vec4 uFlowBounds;
          uniform float uWorldSize;
          uniform float uHeatmapOpacity;
          uniform float uNightFactor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSnowSparkleTime;
          uniform float uAlbedoScale;
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;

          float hash21(vec2 p) {
            p = fract(p * vec2(234.34, 435.345));
            p += dot(p, p + 34.23);
            return fract(p.x * p.y);
          }

          // Translate each sample independently on a triangular lattice.
          // Derivatives are taken before the jumps to keep mip selection smooth.
          vec3 packedCell(vec2 p, vec2 id, vec2 dx, vec2 dy) {
            vec2 shift = vec2(hash21(id+9.71), hash21(id.yx+29.31));
            vec2 flip = sign(shift-.5);
            vec3 s = textureGrad(uTracked, p*flip+shift, dx*flip, dy*flip).rgb;
            s.rg = (s.rg-.5)*flip+.5;
            return s;
          }
          vec3 trackedSnow(vec2 p) {
            vec2 grid = mat2(1.,0.,-.57735,1.1547)*p*1.42;
            vec2 base = floor(grid);
            vec2 f = fract(grid);
            float reverse = step(1., f.x+f.y);
            vec2 a = mix(f, 1.-f, reverse);
            vec3 w = vec3(1.-a.x-a.y,a.x,a.y);
            w *= w;
            w /= max(dot(w,vec3(1.)),.001);
            vec2 dx = dFdx(p), dy = dFdy(p);
            return packedCell(p,base+reverse,dx,dy)*w.x
              + packedCell(p,base+vec2(1.-reverse,reverse),dx,dy)*w.y
              + packedCell(p,base+vec2(reverse,1.-reverse),dx,dy)*w.z;
          }

          // Hardware-accelerated tileable RGBA Noise LUT lookups (replaces 168 per-pixel hashes!)
          float vnoise(vec2 p) {
            return texture2D(uNoiseTex, p * 0.0625).r;
          }

          float fbm(vec2 p) {
            return texture2D(uNoiseTex, p * 0.125).g;
          }

          float powderPillowH(vec2 p) {
            return texture2D(uNoiseTex, p * 0.0425).b;
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 splatUV = (vWorldPos.xz + uWorldSize * 0.5) / uWorldSize;
          vec4 splat = texture2D(uSplatMap, clamp(splatUV, 0.001, 0.999));

          // Sample curve-aligned Trail Flow Map for razor-sharp groomed piste boundaries & true trail-parallel corduroy!
          vec2 flowUV = (vWorldPos.xz - uFlowBounds.xy) / uFlowBounds.zw;
          vec4 flowData = vec4(0.0);
          if (flowUV.x > 0.002 && flowUV.x < 0.998 && flowUV.y > 0.002 && flowUV.y < 0.998) {
            flowData = texture2D(uTrailFlowMap, flowUV);
          }
          float flowPiste = flowData.r;
          float signedLat = flowData.g;
          vec2 trailPerp = length(flowData.ba) > 0.1 ? normalize(flowData.ba) : vec2(1.0, 0.0);

          float trailCoverage = max(splat.r * .55, flowPiste);
          float trafficZone=texture2D(uDistrict,splatUV,-.52).r;
          float rockMask = splat.g;
          float forestMask = splat.b;
          float urbanMask = splat.a;

          // The angular value is needed only for bare rock and the slope overlay.
          float camD = length(cameraPosition - vWorldPos);

          // Multi-scale aperiodic rotated FBM snow detail (ZERO distant fish-scale Moiré!)
          float nMacro = fbm(vWorldPos.xz * 0.0045);
          float nMid = fbm(vWorldPos.xz * 0.028 + vec2(nMacro * 1.4));
          // The survey covers the entire maintained run, including its
          // windblown shoulders. Only the narrower groomer footprint can
          // deposit a berm. Treating 55% coverage as a ridge painted a
          // solid grey strip even in the middle of a cleared slope.
          float deposit = clamp((nMid-.5)*.62+(nMacro-.5)*.31,-.16,.16);
          float shoulder = splat.r*(.76+deposit*(1.-splat.r));
          float pisteMask = max(shoulder,flowPiste);
          float nFineFade = 1.0 - smoothstep(35.0, 140.0, camD);
          vec2 flakeField = camD<140.?texture2D(uNoiseTex,vWorldPos.xz*.0425).rb:vec2(.5);
          float nFine = mix(0.5, flakeField.r, nFineFade);

          // Macro alpine aspect shading: north-facing slopes read cooler glacier-blue
          float northAspect = clamp(dot(vWorldNorm, normalize(vec3(0.25, 0.15, -0.95))), 0.0, 1.0);

          // =========================================================================
          // TRUE 3D SNOW THICKNESS: RAYMARCHED PARALLAX OCCLUSION MAPPING (POM)
          // + DIRECTIONAL SUN MICRO SELF-SHADOWING (Groomed Corduroy + Deep Powder + Carve Trench!)
          // =========================================================================
          float pomFade = (1.0 - smoothstep(26.0, 54.0, camD)) * (1.0 - smoothstep(0.14, 0.55, urbanMask)) * (1.0 - smoothstep(0.22, 0.65, rockMask));
          vec2 snowXZ = vWorldPos.xz;
          float hitLat = signedLat;
          float snowSelfShadow = 1.0;
          float pomCavity = 0.0;
          if (pomFade > 0.01) {
            vec3 surfN = normalize(vWorldNorm);
            vec3 vToCam = (cameraPosition - vWorldPos) / max(camD, 0.001);
            float nDotV = max(dot(surfN, vToCam), 0.28);
            // Tangent-plane ray direction going INTO the snowpack away from camera (smoothly capped for zero grazing tearing!)
            vec2 rayDirXZ = (-vToCam.xz + surfN.xz * dot(vToCam, surfN)) / nDotV;
            float rayLen = length(rayDirXZ);
            if (rayLen > 1.85) rayDirXZ *= 1.85 / rayLen;

            float pomPiste = smoothstep(0.18, 0.62, pisteMask);
            float pomPow = 1.0 - pomPiste;
            float pomCordW = smoothstep(0.18, 0.68, flowPiste) * (1.0 - smoothstep(14.0, 44.0, camD));
            // Check whether pixel is near the live rider imprint window
            vec2 cDistV = abs(vWorldPos.xz - uCutOrigin.xy) * uCutOrigin.z;
            float nearCut = 1.0 - smoothstep(0.36, 0.49, max(cDistV.x, cDistV.y));

            // Physical snow relief thickness:
            // - Groomed corduroy: 6.5 cm corrugated ridges + 13 cm carved trench depth
            // - Off-piste deep powder: 20 cm silky rounded billowy snow cushions + 26 cm deep powder trench!
            float reliefDepth = (mix(0.20, 0.065, pomPiste) + nearCut * mix(0.08, 0.075, pomPiste)) * pomFade;
            vec2 driftShift1 = vec2(nMacro * 0.9, -nMacro * 0.7);
            vec2 driftShift2 = vec2(nMid * 0.6, nMacro * 0.5);
            vec2 maxOff = rayDirXZ * reliefDepth;

            const int POM_STEPS = ${this.mobilePerf ? 5 : 8};
            float layerStep = 1.0 / float(POM_STEPS);
            float curLayer = 1.0;
            float prevLayer = 1.0;
            float prevH = 1.0;
            float hitH = 0.5;
            vec2 curOff = vec2(0.0);
            vec2 prevOff = vec2(0.0);

            for (int stepIdx = 0; stepIdx <= POM_STEPS; stepIdx++) {
              float frac = float(stepIdx) * layerStep;
              curLayer = 1.0 - frac;
              curOff = maxOff * frac;
              vec2 pXZ = vWorldPos.xz + curOff;
              // Evaluate smooth rounded 3D snow heightfield (0 = trough bottom, 1 = snow crest)
              float hPow = 0.68 * powderPillowH(pXZ * 0.34 + driftShift1)
                         + 0.32 * powderPillowH(pXZ * 0.78 - driftShift2);
              float sLat = signedLat + dot(curOff, trailPerp);
              float cWave = sin(sLat * 58.0);
              float hCord = 0.5 + 0.5 * sign(cWave) * pow(max(abs(cWave), 0.0001), 0.78);
              float hSnow = mix(hPow, mix(0.55, hCord, pomCordW), pomPiste);
              if (nearCut > 0.01) {
                vec4 cf = texture2D(uCutMap, pXZ * uCutOrigin.z);
                float gCut = (0.50196 - cf.r) * 2.0 * nearCut;
                // Carve deeply DOWN into the snowpack where gCut > 0, and pile snow UP on lips where gCut < 0!
                hSnow = clamp(hSnow - max(0.0, gCut) * mix(0.75, 0.62, pomPiste) + max(0.0, -gCut) * 0.28, 0.0, 1.0);
              }
              if (hSnow >= curLayer || stepIdx == POM_STEPS) {
                float dAfter = hSnow - curLayer;
                float dBefore = prevLayer - prevH;
                float denom = dAfter + dBefore;
                float w = denom > 0.0001 ? clamp(dAfter / denom, 0.0, 1.0) : 0.0;
                vec2 finalOff = mix(curOff, prevOff, w);
                snowXZ = vWorldPos.xz + finalOff;
                hitLat = signedLat + dot(finalOff, trailPerp);
                hitH = mix(hSnow, prevH, w);
                break;
              }
              prevOff = curOff;
              prevH = hSnow;
              prevLayer = curLayer;
            }
            pomCavity = (1.0 - hitH) * pomFade;

            // 2-Tap Directional Sun Micro Self-Shadowing: snow ribs, powder pillows & trench walls cast real 3D shadows!
            if (uSunDir.y > 0.04 && uNightFactor < 0.85) {
              vec2 sunRayXZ = uSunDir.xz / max(uSunDir.y, 0.26);
              float sLen = length(sunRayXZ);
              if (sLen > 3.0) sunRayXZ *= 3.0 / sLen;
              float occ = 0.0;
              for (int sh = 1; sh <= 2; sh++) {
                float sf = float(sh) * 0.44;
                vec2 sOff = sunRayXZ * reliefDepth * sf;
                vec2 spXZ = snowXZ + sOff;
                float shPow = 0.68 * powderPillowH(spXZ * 0.34 + driftShift1)
                            + 0.32 * powderPillowH(spXZ * 0.78 - driftShift2);
                float shLat = hitLat + dot(sOff, trailPerp);
                float shWave = sin(shLat * 58.0);
                float shCord = 0.5 + 0.5 * sign(shWave) * pow(max(abs(shWave), 0.0001), 0.78);
                float shH = mix(shPow, mix(0.55, shCord, pomCordW), pomPiste);
                if (nearCut > 0.01) {
                  vec4 scf = texture2D(uCutMap, spXZ * uCutOrigin.z);
                  float sg = (0.50196 - scf.r) * 2.0 * nearCut;
                  shH = clamp(shH - max(0.0, sg) * mix(0.75, 0.62, pomPiste) + max(0.0, -sg) * 0.28, 0.0, 1.0);
                }
                occ = max(occ, (shH - (hitH + sf * 0.62)) * (1.75 / float(sh)));
              }
              snowSelfShadow = 1.0 - clamp(occ, 0.0, 1.0) * pomFade * (0.46 + 0.14 * pomPow) * (1.0 - uNightFactor * 0.85);
            }
          }

          // 1. OFF-PISTE FLUFFY ALTAY POWDER ("蓬松厚实野雪"): deep 2-octave billowy snow cushions & soft drifted pillows!
          float pNearFade = 1.0 - smoothstep(18.0, 96.0, camD);
          float pPillowBroad = powderPillowH(snowXZ * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
          float pPillowSmall = powderPillowH(snowXZ * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
          float pPillowMid = mix(0.5, flakeField.y, pNearFade);
          float pPillow = mix(pPillowBroad, pPillowSmall * 0.6 + pPillowMid * 0.4, 0.58 * pNearFade);
          float pMicroGrain = mix(.5, pPillowMid, 1. - smoothstep(8., 38., camD));
          vec3 powderHollow = mix(vec3(0.47, 0.61, 0.82), vec3(0.39, 0.54, 0.77), northAspect * 0.55);
          vec3 powderPuff = vec3(0.96, 0.98, 1.00);
          float pillowDome = smoothstep(0.14, 0.84, pPillow * 0.58 + pPillowBroad * 0.42);
          float puffMix = clamp(nMacro * 0.16 + nMid * 0.14 + pillowDome * 0.62 + (pMicroGrain - 0.5) * 0.16, 0.0, 1.0);
          vec3 powderSnow = mix(powderHollow, powderPuff, puffMix);

          // 2. GROOMED PISTE CORDUROY ("机压面条雪"): pure, uniform curve-aligned combed ribs (100% fwidth AA, ZERO coarse zebra lane bands!)
          // Narrow ribs with an irregular dusting of wind-blown grains. Reduce
          // grazing contrast where flow texels disagree at trail junctions.
          // The two snow scans have different grain and footprints. Orient the
          // packed layer diagonally, varying coverage independently of the comb.
          vec2 driftUV = mat2(.882,.471,-.471,.882) * snowXZ;
          vec3 packedScan = vec3(.5);
          vec3 powderScan = vec3(.5);
          if (camD<112.) {
            vec2 packedUV=driftUV*.245+vec2(.09*nFine,.24*nMid);
            ${this.mobilePerf?`
            // Blend windblown powder into the groomer scan. Rotate its
            // tangent-space slope into the track frame before blending.
            powderScan=texture2D(uPowder,snowXZ*.332+vec2(.08*nMid)).rgb;
            vec3 under=texture2D(uTracked,packedUV).rgb;
            vec3 wind=vec3(mat2(.882,.471,-.471,.882)*(powderScan.rg-.5)+.5,powderScan.b);
            packedScan=mix(under,wind,.68*smoothstep(.29,.76,nMid*.69+nFine*.31));`
            :`packedScan=trackedSnow(packedUV);
              powderScan=texture2D(uPowder,snowXZ*.332+vec2(.08*nMid)).rgb;`}
          }

          float wear = smoothstep(.16,.81,nFine*.44+nMid*.28+(.90-packedScan.b)*.54);
          float nearSnow = 1.-smoothstep(19.,110.,camD);
          float traffic = max(trafficZone,clamp(.06+wear*.68,0.,1.)*smoothstep(.09,.64,pisteMask));
          vec3 surfaceScan = mix(powderScan,packedScan,traffic);
          float dust = surfaceScan.b-.5;
          // Reuse measured lateral distance. Pick the uphill axis from
          // the direction field without multiplying world coordinates by its gradient.
          float wearLine = 0.;
          vec2 tooth=vec2(0.);
          if (camD<100.) {
            float along = abs(trailPerp.x)>.71 ? vWorldPos.z : vWorldPos.x;
            vec2 tUv = vec2(signedLat,along)/42. + vec2(.031*nMid,.048*nMacro);
            vec2 cutBank=texture2D(uWear,tUv).ga-128./255.;
            float prior=cutBank.x;
            vec3 trafficMark=texture2D(uWear,driftUV*.024).rga-128./255.;
            float crossmark = trafficMark.g;
            float trafficMask = smoothstep(.13,.8,flowPiste);
            float passes=prior*trafficMask+crossmark*(.79*max(trafficMask,pisteMask)+2.33*trafficZone);
            wearLine=(passes+trafficMark.r*smoothstep(.025,.28,trafficZone)*1.16)*nearSnow;
            // The signed cut slope shares the mip chain with its height.
            // Screen derivatives of filtered height produce alternating
            // two-pixel columns as long grooves move past the camera.
            vec2 sx=dFdx(vWorldPos.xz),sy=dFdy(vWorldPos.xz);
            float reach=max(dot(sx,sx),dot(sy,sy));
            float grains=1.-smoothstep(.0016,.036,reach);
            vec2 crossAxis=vec2(.882,-.471);
            tooth=(trailPerp*cutBank.y*trafficMask+crossAxis*trafficMark.z*
                   (.79*max(trafficMask,pisteMask)+2.33*trafficZone))*(.293*grains);
            tooth*=inversesqrt(1.+33.*dot(tooth,tooth));
            wearLine-=.052*grains*abs(prior)*trafficMask;
          }
          // The other channels retain the original piste scratches and
          // lift traffic. Only fetch tread relief near a registered hall.
          float sole=0.;
          vec2 lipSlope=vec2(0.);
          for(int i=0;i<2;i++){
            vec4 door=uDoors[i];
            if(distance(cameraPosition.xz,door.xy)<122.){
              mat2 axis=mat2(door.w,door.z,-door.z,door.w);
              vec2 path=axis*(vWorldPos.xz-door.xy);
              vec2 dx=axis*dFdx(vWorldPos.xz)/24.,dy=axis*dFdy(vWorldPos.xz)/24.;
              if(abs(path.x)<11.62&&path.y>0.&&path.y<11.62){
                vec2 tc=vec2(.5,float(i)*.5)+path/24.;
                float p=textureGrad(uWear,tc,dx,dy).b;
                sole=(.502-p)*nearSnow;
                if(camD<41.){
                  vec2 q=vec2(textureGrad(uWear,tc+vec2(.0016,0.),dx,dy).b,
                              textureGrad(uWear,tc+vec2(0.,.0016),dx,dy).b);
                  lipSlope=(vec2(p)-q)*axis*(1.-smoothstep(13.,41.,camD));
                }
              }
            }
          }
          vec2 cutPos=abs(snowXZ-uCutOrigin.xy)*uCutOrigin.z;
          float cutDistance=max(cutPos.x,cutPos.y);
          vec3 imprint=vec3(0.);
          float steel=0.;
          if(cutDistance<.49){
            vec4 cutField=texture2D(uCutMap,snowXZ*uCutOrigin.z);
            float inside=1.-smoothstep(.35,.49,cutDistance);
            imprint=(.50196-cutField.rgb)*2.*inside;
            steel=cutField.a*inside;
          }
          float groove=imprint.x;
          float compress=smoothstep(.014,.46,abs(groove)+.35*steel);
          // Crisp PistenBully 10.8cm combed "面条雪" corduroy ribs + 4.6m snowcat pass seams (evaluated at POM-displaced hitLat!)
          float cordPhase = hitLat * 58.0 + 1.35*dust + .45*(nFine-.5);
          float passBand = sin(floor(hitLat / 4.6) * 2.13) * 0.5 + 0.5;
          float seam = 1. - smoothstep(.012,.095,abs(fract(hitLat / 4.6 + .5) - .5)*4.6);
          seam *= (1.-smoothstep(10.,58.,camD)) * flowPiste;
          float cordAA = (1.-smoothstep(.55,2.55,fwidth(signedLat * 58.0))) * (1.-smoothstep(16.,64.,camD))
            * smoothstep(.18,.68,flowPiste) * (1.-.38*wear);
          cordAA*=1.-compress;
          float cordWave = sin(cordPhase);
          // Sharper combed ridge profile: crisp sunlit crests with distinct V-troughs (100% NaN-safe!)
          float cordRib = sign(cordWave) * pow(max(abs(cordWave), 0.0001), 0.78);
          float cordSlope = cos(cordPhase);

          // Tactile combed corduroy rib highlight vs cool recessed groove shadow (unmistakable fresh "面条雪"!)
          float cordTone = mix(0.5, cordRib * 0.5 + 0.5, cordAA);
          vec3 cordGrooveCol = vec3(0.75, 0.81, 0.90);
          vec3 cordCrestCol = vec3(0.97, 0.98, 1.00);
          vec3 pisteBase = mix(cordGrooveCol, cordCrestCol, clamp(0.26 + 0.74 * cordTone, 0.0, 1.0));
          // Subtle alternating snowcat grooming-pass reflectance band visible down the whole run
          float passFade = (1. - smoothstep(22., 120., camD)) * smoothstep(.24, .72, flowPiste);
          pisteBase *= 1.0 + (passBand - 0.5) * 0.036 * passFade;
          // Only subtle scraped blue-snow tint on extreme >32 deg black-diamond steeps
          float steepScrape = (1.-smoothstep(.743145,.857167,vWorldNorm.y))*pisteMask;
          vec3 pisteSnow = mix(pisteBase, vec3(0.76, 0.84, 0.94), steepScrape * 0.22);

          pisteSnow *= 1.0 + .048 * (nFine - .5) + .062 * (pMicroGrain - .5) - .095 * seam;
          // Distinct cool-shaded snowcat shoulder berm where crisp groomed corduroy meets thick off-piste powder!
          float pisteEdge = smoothstep(.07,.43,flowPiste)*(1.-smoothstep(.43,.9,flowPiste))*nearSnow;
          vec3 col = mix(powderSnow, pisteSnow, smoothstep(0.20, 0.62, pisteMask));
          col = mix(col, vec3(.55,.66,.82), pisteEdge*(.28+.34*nFine));
          // Snow remains mottled beyond the range of individual grooves.
          col *= 1.+(.58*deposit-.033)*pisteMask*(1.-nearSnow);

          col *= 1.+nearSnow*(.244*dust+.07*(nFine-.5)) + wearLine*.97;
          col *= 1.-sole*vec3(.52,.47,.39);
          // 3. Detailed Altay/Tianshan/Kunlun granite & slate alpine cliff strata + couloir crevices!
          vec2 erosionSlope=vec2(0.);
          float cliffMix=0.;
          vec3 rockSample=vec3(.5),strataSample=vec3(.5);
          float outside = (1.-smoothstep(.06,.62,pisteMask))*(1.-smoothstep(.10,.66,urbanMask));
          // At a groomed pixel every rock contribution is exactly zero.
          // Mobile GPUs can skip the filtered samples in entire tiles.
          if (pisteMask < .62 && urbanMask < .66) {
          // Evaluate the ledge thresholds on the cosine directly.
          // Keep the angle in degrees in the separate grade overlay.
          float gradeCos=vWorldNorm.y;
          vec3 ridge=surveySlope(vWorldPos.xz,vWorldNorm);
          vec3 channel=vec3(clamp(ridge.rg-vWorldNorm.xz,-.18,.18),ridge.b);
          float surveyFade=smoothstep(90.,270.,camD);
          vec2 grade=mix(vWorldNorm.xz,ridge.rg,surveyFade*.89);
          float scarp=smoothstep(.063,.38,length(grade)+.127*ridge.b);
          erosionSlope=(grade-vWorldNorm.xz)+channel.rg*(.12+.19*scarp);
          float cut=mix(channel.b,clamp(ridge.b*1.7,-.5,.5),.68*surveyFade);
          float rockN = fbm(vWorldPos.xz * 0.036 + vec2(vWorldPos.y * 0.085));
          float rockCrag = 1.0 - abs(fbm(vWorldPos.xz * 0.016 - vec2(vWorldPos.y * 0.04)) * 2.0 - 1.0);
          float strataPhase = vWorldPos.y * 0.48 + rockN * 5.2;
          float strataAA = 1.0 - smoothstep(0.75, 2.8, fwidth(strataPhase));
          float strata = mix(0.5, sin(strataPhase) * 0.5 + 0.5, strataAA);
          vec3 darkGranite = vec3(0.08, 0.10, 0.14);
          vec3 lightSlate = vec3(0.30, 0.30, 0.32);
          vec3 rockCol = mix(darkGranite, lightSlate, clamp(rockN * 0.52 + strata * 0.28 + rockCrag * 0.26, 0.0, 1.0));
          // Snow-dusted ledges clinging to horizontal rock strata
          float snowLedge = smoothstep(0.66, 0.88, strata) * smoothstep(.788011,.927184,gradeCos);
          rockCol = mix(rockCol, vec3(0.84, 0.88, 0.94), snowLedge * 0.55);
          cliffMix = clamp(rockMask * 1.18 + (1.-smoothstep(.819152,.927184,gradeCos)) * (1.0 - pisteMask * 0.94) * 0.98, 0.0, 1.0);
          cliffMix *= smoothstep(0.20, 0.64, rockN + rockCrag * 0.28 + 0.18);
          vec2 fault = vec2(dot(vWorldPos.xz, vec2(.86,.51)), vWorldPos.y + .21*vWorldPos.z);
          vec2 rockUV = vWorldPos.xz*.0044 + vec2(.00062,.003)*vWorldPos.y;
          rockSample = textureGrad(uRockRelief,rockUV+vec2(.054*nMid,.118*nMacro),
            dFdx(rockUV)*.78,dFdy(rockUV)*.78).rgb;
          strataSample = wallSample(uRockRelief,vWorldPos,vWorldNorm,vec2(.011,.019),vec2(rockN,nMid)*.051);
          // Fine talus along the exposed ledges. Keep the underlying DEM and pistes intact.
          float seams = dot(rockSample.rg-.5,vec2(.38,-.52))+dot(strataSample.rg-.5,vec2(.61,.37));
          float broken = .73*(.52-rockSample.b)+.74*(.48-strataSample.b)+.37*(.5-rockN)+.42*seams;
          float bare = smoothstep(.27,.62,length(vWorldNorm.xz+.72*erosionSlope)+broken+.23*(nMacro-.5));
          vec2 talusUV=fault*vec2(.027,.058);
          vec3 talus=textureGrad(uRockRelief,talusUV+.021*rockSample.rg,dFdx(talusUV),dFdy(talusUV)).rgb;
          float chip=.93*(talus.b-.5)+dot(talus.rg-.5,vec2(.42,-.55));
          float exposure=.21*cliffMix+.49*bare+.64*broken+.25*seams+
            scarp*(.64*cut+.54*erosionSlope.x+.27*erosionSlope.y);
          // Break up isolated splat-map marks, exposing ledges at different
          // heights within each DEM cell while keeping groomed trails clear.
          // Bare rock follows the actual fall line. Small, isolated albedo
          // patches on snow flats are covered by deposition.
          float deposition=smoothstep(.075,.36,length(vWorldNorm.xz)+.118*cut);
          float scour=dot(grade,vec2(-.43,.68))*.16;
          float fracture=dot(channel.rg,vec2(.61,.47))+.61*channel.b;
          cliffMix=smoothstep(.238,.475,exposure+chip*.93+fracture*.26+scour)*outside*
            (.09+.91*deposition);
          col*=1.+outside*deposition*(fracture*.21+.18*cut);
          col*=1.+outside*scarp*(cut*.38-.18*abs(cut));
          col *= 1.+outside*(chip*(.082+.33*bare)+.21*seams);
          rockCol *= vec3(.89,.78,.69)*(.22+.95*rockSample.b+.46*strataSample.b);
          col *= 1.-outside*(.20*(.58-rockSample.b)+.36*max(broken,0.)+.19*forestMask);
          vec3 survey=winterMask(vWorldPos.xz,
            (channel.rg+strataSample.rg-.5)*(.39*scarp));
          // Thin snow reveals bands of earth. Wind-scoured shoulders can
          // still break through on the scale of individual ledges.
          float exposureMap=clamp(survey.x*(.82+.36*deposition)+.14*chip+.07*fracture+.38*survey.z,0.,1.);
          float ledges=cliffMix*(.11+.56*exposureMap+.23*scarp);
          float outcrop=smoothstep(.18,.565,exposureMap+scarp*(.23*chip+.16*fracture));
          float mapped=max(ledges, mix(exposureMap,outcrop,.59*scarp)*outside*(.45+.39*scarp));
          col*=1.-survey.y*outside*survey.x*vec3(.41,.46,.51);
          col*=1.+clamp((rockSample.b-strataSample.b)*(.52+.51*scarp),-.34,.19)*outside;
          cliffMix=mix(cliffMix,mapped,survey.y);
          col = mix(col, rockCol, cliffMix);
          col *= 1.-outside*surveyFade*survey.z*1.21;
          }

          // 4. Deep conifer shade under Siberian alpine forest
          col = mix(col, vec3(0.32, 0.40, 0.46), forestMask * 0.54 * (1.0 - pisteMask));

          // 5. Valley urban winter ground & icy Kran River / Sapphire Frozen Sayram Lake ("赛里木湖蓝冰")
          float isUrban = smoothstep(0.14, 0.60, urbanMask) * (1.0 - smoothstep(0.75, 0.92, urbanMask));
          float isRiver = smoothstep(0.76, 0.94, urbanMask);
          vec3 urbanCol = mix(vec3(0.23, 0.27, 0.33), vec3(0.49, 0.54, 0.61), nFine * 0.5 + 0.25);
          vec3 riverCol=vec3(0.);
          if (isRiver > .0) {
          float iceCrack = pow(1.0 - abs(sin(vWorldPos.x * 0.016 + nMid * 4.2) * cos(vWorldPos.z * 0.014 - nMacro * 3.8)), 16.0);
          riverCol = mix(vec3(0.06, 0.22, 0.42), vec3(0.24, 0.54, 0.78), nMid * 0.58 + 0.22) + vec3(0.62, 0.78, 0.92) * iceCrack * 0.32;
          }
          col = mix(col, urbanCol, isUrban * 0.82);
          float districtContrast=1.+.24*smoothstep(160.,1310.,camD);
          col *= 1.-min(.69,trafficZone*(.99+.13*(nMid-.5)+.20*dust)*districtContrast)*(1.-.73*flowPiste);
          // Roads continue across the ice at mapped crossings. GroundWear
          // already stores both snow shoulders and the ploughed wheel beds.
          if(isRiver>.0){
            float deck=smoothstep(.108,.33,trafficZone);
            vec3 road=mix(vec3(.34,.39,.46),vec3(.082,.107,.137),smoothstep(.21,.69,trafficZone));
            riverCol=mix(riverCol,road,deck);
          }
          col = mix(col, riverCol, isRiver * 0.95);
          float crust=smoothstep(.26,.69,nFine*.49+flakeField.y*.51+1.27*dust);
          // Crisp ski/board carve tracks: deep blue-shaded concave groove + bright pushed-up snow rim!
          // Even deeper, darker trough contrast in soft off-piste powder vs crisp sliced rails on corduroy!
          float offPisteImprint = 1.0 - smoothstep(0.18, 0.60, pisteMask);
          float cutTrough = max(0., groove);
          float cutBankLip = max(0., -groove);
          float scuff = cutTrough*(.34+.46*crust+.42*offPisteImprint) + steel*(.14+.78*crust);
          col *= 1. - clamp(scuff, 0., 1.15) * vec3(.34, .29, .21);
          col += cutBankLip * (.08 + .11 * offPisteImprint) * vec3(.94, .97, 1.03);
          col *= 1. + compress * clamp(dust*.65 + wearLine*.8, -.14, .12);
          // Apply 3D POM micro self-shadowing + cavity ambient occlusion (cool glacier-blue in deep snow hollows & grooves!)
          vec3 microShadeTint = mix(vec3(0.68, 0.78, 0.95), vec3(1.0), snowSelfShadow);
          col *= microShadeTint * (1.0 - pomCavity * vec3(0.14, 0.11, 0.06));

          // 6. Optional interactive Slope Steepness Heatmap
          if (uHeatmapOpacity > 0.01) {
            float slopeDeg=degrees(acos(clamp(vWorldNorm.y,-1.,1.)));
            vec3 heat = vec3(0.14, 0.72, 0.42);
            heat = mix(heat, vec3(0.16, 0.60, 0.94), smoothstep(10.0, 18.0, slopeDeg));
            heat = mix(heat, vec3(0.94, 0.44, 0.10), smoothstep(18.0, 26.0, slopeDeg));
            heat = mix(heat, vec3(0.86, 0.10, 0.34), smoothstep(26.0, 35.0, slopeDeg));
            col = mix(col, heat, uHeatmapOpacity * (0.48 + 0.36 * trailCoverage));
          }

          diffuseColor.rgb = col * uAlbedoScale;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `// Tactile 3D Snow Relief:
          // - Groomed Piste: real 3D combed "面条雪" corduroy rib normals + snowcat pass seams!
          // - Off-Piste Backcountry: soft billowy fluffy snow-pillow 3D normals (zero distant tiling!)
          // 1) 3D Combed "面条雪" Corduroy Rib Normal Perturbation along exact curve-aligned trailPerp!
          vec2 snowN = mix(powderScan.rg-.5,mat2(.882,-.471,.471,.882)*(packedScan.rg-.5),traffic);
          vec3 worldBump = vec3(snowN.x,0.,-snowN.y)*nearSnow*(.53+.42*traffic);
          worldBump*=1.-.58*compress;
          float powderMask = (1.0 - smoothstep(0.15, 0.60, pisteMask)) * (1.0 - cliffMix);
          worldBump.xz+=imprint.yz*(.64+.38*powderMask+.24*steel+.16*crust)+.45*lipSlope-tooth*(1.-.85*compress);
          vec2 fissures = (rockSample.rg-.5)*.79+(strataSample.rg-.5)*.48;
          worldBump += vec3(fissures.x,0.,-fissures.y)*outside*(.32+.74*cliffMix);
          worldBump += vec3(erosionSlope.x,0.,erosionSlope.y)*outside;
          if (cordAA > 0.01) {
            float ribGrad = cordSlope * cordAA * .34 + (pMicroGrain - .5) * .058;
            worldBump += vec3(trailPerp.x, 0.0, trailPerp.y) * ribGrad;
          }

          // 2) Off-Piste Thick Billowy Snow-Pillow 3D Normal Perturbation (smooth rounded cushions at POM snowXZ!)
          if (powderMask > 0.02 && pNearFade > 0.01) {
            float pH0 = pPillowBroad;
            float pHx = powderPillowH((snowXZ + vec2(0.85, 0.0)) * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
            float pHz = powderPillowH((snowXZ + vec2(0.0, 0.85)) * 0.34 + vec2(nMacro * 0.9, -nMacro * 0.7));
            float pSx = powderPillowH((snowXZ + vec2(0.42, 0.0)) * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
            float pSz = powderPillowH((snowXZ + vec2(0.0, 0.42)) * 0.78 - vec2(nMid * 0.6, nMacro * 0.5));
            vec2 pillowGrad = vec2(pH0 - pHx, pH0 - pHz) * 3.1 + vec2(pPillowSmall - pSx, pPillowSmall - pSz) * 1.35;
            worldBump += vec3(pillowGrad.x, 0.0, pillowGrad.y) * powderMask * pNearFade * (1.0 - 0.65 * compress);
            worldBump += vec3(powderScan.r-.5,0.,.5-powderScan.g)*powderMask*pNearFade*.88*(1.0 - 0.5 * compress);
          }

          // 3) Mid-to-Far Surrounding Mountain Crag, Couloir & Wind-Sculpted Ridge Normal Relief (40m..6500m!)
          // Eliminates blurry smooth surrounding hills by chiseling granite rock faces & alpine snow ridges at every distance!
          float macroFade = smoothstep(24.0, 120.0, camD) * (1.0 - smoothstep(4200.0, 7800.0, camD));
          float offPisteMacro = (1.0 - smoothstep(0.18, 0.65, pisteMask)) * macroFade;
          worldBump += vec3(rockSample.r-.5,0.,.5-rockSample.g)*offPisteMacro*.56;

          if (dot(worldBump, worldBump) > 0.0001) {
            vec3 viewBump = (viewMatrix * vec4(worldBump, 0.0)).xyz;
            vec3 nSum = normal + viewBump;
            if (dot(nSum, nSum) > 0.001) {
              normal = normalize(nSum);
            }
          }`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // In shadow, tilted faces see nearby sunlit snow as well as
          // sky. The broad return uses the terrain occlusion and grade.
          // Keep the local rider shadow and marked pistes unchanged.
          float bankView=(.152+.67*min(.66,length(vWorldNorm.xz))+.28*max(0.,1.-tlSkyVis));
          float bankFlux=bankView*(1.-tlSunVis)*smoothstep(.01,.22,uSunDir.y)
            *(1.-uNightFactor)*outside*(1.-.74*cliffMix)*smoothstep(65.,195.,camD);
          reflectedLight.indirectDiffuse*=vec3(1.)+vec3(1.13,1.03,.91)*bankFlux;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          // AUTHENTIC MATTE SNOW ROUGHNESS (ZERO GLOSSY ICE LOOK!):
          // - Off-piste fluffy Altay powder: 0.96 ultra-matte velvety diffuse!
          // - Groomed dry corduroy piste: 0.85 crisp matte packed snow (slight groove variation)!
          float pisteRough = 0.85 + (0.5 - cordTone) * 0.06 - steepScrape * 0.16;
          roughnessFactor = mix(0.96, pisteRough, smoothstep(0.20, 0.65, pisteMask));
          roughnessFactor = mix(roughnessFactor, 0.95, cliffMix)-.41*max(0.,sole);
          roughnessFactor = mix(roughnessFactor, .42, min(1.,steel+.26*compress));
          roughnessFactor = mix(roughnessFactor, 0.16, isRiver);`
        )
        .replace(
          '#include <dithering_fragment>',
          `// Fluffy Powder Velvety Rim Scatter + Pinpoint Circular Dry-Snow Micro-Sparkles (100% NaN-safe!)
          vec3 toCamW = cameraPosition - vWorldPos;
          float camDist = camD;
          vec3 viewDirW = toCamW / max(camDist, 0.001);

          // 1) Soft velvety powder sheen (Oren-Nayar / fuzzy snow edge transmission on thick fluffy off-piste pillows!)
          vec3 surfaceN=normalize(vWorldNorm);
          float rimFresnel = pow(max(1.0 - max(dot(surfaceN, viewDirW), 0.0), 0.0001), 2.0);
          float fluffyPowderRim = (1.0 - smoothstep(0.20, 0.65, pisteMask)) * (1.0 - cliffMix) * rimFresnel * (1.0 - uNightFactor * 0.78);
          gl_FragColor.rgb += mix(vec3(0.84, 0.91, 1.00), uSunColor, 0.28) * fluffyPowderRim * 0.22 * tlSunVis;

          // 2) Golden-Hour Grazing Sheen & Subsurface Scatter on 3D Corduroy & Powder Crests (Altay "橘子海夕阳" snow glow!)
          float lowSun = (1.0 - smoothstep(0.03, 0.30, uSunDir.y)) * (1.0 - smoothstep(0.50, 0.92, uNightFactor));
          float sunBacklit = pow(max(dot(-viewDirW, uSunDir), 0.0001), 4.2);
          float snowSSS = sunBacklit * (0.24 + 0.72 * rimFresnel) * (1.0 - uNightFactor * 0.85);
          // Warm champagne-gold grazing reflection along 3D combed corduroy ribs when skiing toward the setting sun
          vec3 reflSun = reflect(-uSunDir, surfaceN);
          float grazeSpec = 0.;
          if(lowSun>0.)grazeSpec=pow(clamp(dot(reflSun,viewDirW),.0001,1.),5.0)*lowSun*(.24+.86*cordTone);
          vec3 sunsetGold = mix(uSunColor, vec3(1.0, 0.62, 0.32), lowSun * 0.42);
          gl_FragColor.rgb += sunsetGold * (snowSSS * (0.10 + lowSun * 0.11) + grazeSpec * 0.15 * (1.0 - cliffMix)) * tlSunVis;

          // 3) Tiny circular pinpoint dry-snow crystal micro-sparkles (~1.9cm, richer in untracked fluffy powder!)
          if (camDist < 44.0 && tlSunVis>.001 && uNightFactor<.999) {
            vec2 spCoord = vWorldPos.xz * 52.0;
            vec2 cell = floor(spCoord);
            vec2 localF = fract(spCoord) - 0.5;
            float dotShape = 1. - smoothstep(.02, .32, length(localF));
            float rnd = hash21(cell);
            vec3 halfRaw = uSunDir + viewDirW;
            vec3 halfVec = halfRaw / max(length(halfRaw), 0.001);
            float specAlign = pow(clamp(dot(surfaceN, halfVec), 0.0001,1.), 10.0);
            float sparkleThresh = mix(0.962, 0.986, smoothstep(0.2, 0.7, pisteMask));
            float sparkle = step(sparkleThresh, rnd) * dotShape * (0.38 + 0.62 * specAlign) * (1.0 - camDist / 44.0) * (1.0 - uNightFactor * 0.78);
            gl_FragColor.rgb += vec3(1.0, 0.98, 0.94) * sparkle * 0.74 * tlSunVis *
              smoothstep(.02,.26,dot(surfaceN,uSunDir)) * (1. - uNightFactor);
          }

          // Blazing Jiangjunshan Night Skiing Stadium Floodlight Corridors (bright groomed pistes vs dark midnight backcountry!)
          float stadiumOn = smoothstep(0.48, 0.95, uNightFactor);
          if (stadiumOn > 0.01) {
            // Crisp periodic 54m stadium light pools along groomed runs + soft 6m spill onto snowcat shoulder berms
            float poolWave = 0.5 + 0.5 * sin(vWorldPos.x * 0.115 + vWorldPos.z * 0.085);
            float lampPool = 0.78 + 0.30 * poolWave;
            float pisteLit = smoothstep(0.10, 0.58, trailCoverage);
            float bermSpill = smoothstep(0.01, 0.36, trailCoverage) * (1.0 - pisteLit);
            // Modulate floodlight brightness gently by 3D combed corduroy ribs so "面条雪" pops crisply at night without zebra banding!
            float nightCord = 0.80 + 0.36 * cordTone;
            vec3 stadiumCol = vec3(0.95, 0.90, 0.80) * lampPool * nightCord;
            // Bright crisp floodlit piste + gentle warm spill on shoulder; off-piste stays deep dark midnight blue!
            gl_FragColor.rgb += stadiumCol * (pisteLit * 0.44 + bermSpill * 0.14) * stadiumOn;
          }
          // True IEEE-754 finite sanitizer (unlike clamp(NaN), negation of finite range catches NaN & +-Inf on ALL Metal/ANGLE GPUs!)
          vec3 rawRgb = gl_FragColor.rgb;
          gl_FragColor.rgb = vec3(
            (rawRgb.r >= 0.0 && rawRgb.r < 6.0) ? rawRgb.r : (rawRgb.r >= 6.0 ? 6.0 : 0.0),
            (rawRgb.g >= 0.0 && rawRgb.g < 6.0) ? rawRgb.g : (rawRgb.g >= 6.0 ? 6.0 : 0.0),
            (rawRgb.b >= 0.0 && rawRgb.b < 6.0) ? rawRgb.b : (rawRgb.b >= 6.0 ? 6.0 : 0.0)
          );
          #include <dithering_fragment>`
        );
    };

    // Compose the shared baked macro terrain lighting (soft sun shadows + sky-visibility AO) on top.
    patchMaterialWithTerrainLight(mat,{receiveCity:true,snowDepth:this.snowDepth,shadowFootprint:!this.mobilePerf});
    this.riderShadow?.patch(mat);

    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'JiangjunshanTerrain';
    this.mesh = mesh;
  }
}
