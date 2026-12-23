import { PisteSurface, ceiling } from './PisteSurface';
import { PisteEdges } from './PisteEdges';
import { WinterCover } from './WinterCover';
import { LiftAprons } from './LiftAprons';
import { SnowCover, powderSupport } from './SnowCover';
import { bakeGroomerCells, corduroyStrength } from './Grooming';
import { SnowImprint } from './SnowImprint';
import type { RiderShadow } from './RiderShadow';
import { DoorTraffic,pisteWearMap } from './PisteWear';
import { assetUrl } from '../utils/assetUrl';
import * as THREE from 'three';
import type { TerrainMeta, TrailData } from '../types';
import { snowRelief } from './PBRTextures';
import { timberBelt } from './MountainRelief';
import { terrainMaterial } from './TerrainMaterial';
import type { HeightFieldSource } from './TerrainLightBaker';
import {
  fetchArrayBufferWithProgress,
  fetchImageWithProgress,
  fetchJsonWithProgress,
} from '../utils/assetLoader';

export { getTileableNoiseLUT } from './PBRTextures';

export class TerrainField {
  public meta!: TerrainMeta;
  private heights!: Float32Array;
  private splatData!: Uint8ClampedArray;
  private splatSize = 1024;
  cover?: SnowCover;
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
  readonly timber = new THREE.Vector4();
  public readonly scree = new THREE.Texture();
  public readonly ruttedSnow = new THREE.Texture();
  public readonly powderRelief = new THREE.Texture();
  private snow?: THREE.MeshLambertMaterial;
  private paintedSnow?: THREE.MeshLambertMaterial;
  get snowMaterial() {
    return this.snow ??= terrainMaterial(this, this.mobilePerf);
  }
  // The park shares the terrain's world-space relief, imprints and light.
  // Its per-vertex colours carry only the dye at lips and guide lines.
  get parkSnow() {
    return this.paintedSnow ??= terrainMaterial(this, this.mobilePerf, 'park');
  }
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
    uSnowUse: { value: number };
    uAlbedoScale: { value: number };
  };

  riderShadow?: RiderShadow;
  snowDepth?:THREE.DepthTexture;

  constructor(private readonly mobilePerf = false) {
    this.winterCover=new WinterCover(mobilePerf);
    this.imprint=new SnowImprint(mobilePerf);
    this.meshSegs = mobilePerf ? 384 : 640;
    // Square field plus its matching cell table, populated by gradeTrails().
    const dummyFlow = new THREE.DataTexture(new Uint16Array(8), 1, 2, THREE.RGBAFormat, THREE.HalfFloatType);
    dummyFlow.needsUpdate = true;

    this.shaderUniforms = {
      uSplatMap: { value: null },
      uTrailFlowMap: { value: dummyFlow },
      uNoiseTex: { value: snowRelief() },
      uFlowBounds: { value: new THREE.Vector4(-2000, -2000, 4000, 4000) },
      uWorldSize: { value: 8400 },
      uHeatmapOpacity: { value: 0.0 },
      uNightFactor: { value: 0.42 },
      uSunDir: { value: new THREE.Vector3(-0.9, 0.16, 0.15).normalize() },
      uSunColor: { value: new THREE.Color(0xff9b48) },
      uSnowUse: { value: .52 },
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
      map.anisotropy = this.mobilePerf ? 1 : 2;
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
    this.timber.copy(timberBelt(metaRes));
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
    tex.anisotropy = 1;
    tex.flipY = false;
    tex.needsUpdate = true;
    this.splatTexture = tex;
    this.shaderUniforms.uSplatMap.value = tex;

    this.buildTerrainMesh();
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
       (this.cover && !this.cover.planeClear(x,z,r)) ||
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

  getPreparedHeight(x:number,z:number,base:number) {
    return this.heightOverride?this.heightOverride(x,z,base):
      this.heightModifier ? base + this.heightModifier(x, z) : base;
  }

  /** Combined Exact Terrain + Analytic Terrain Park Kicker Height (0.0mm clipping!) */
  public getHeight(x: number, z: number): number {
    const base = this.getBaseHeight(x, z);
    const surface=this.getPreparedHeight(x,z,base);
    const snow=this.cover && surface===base ? powderSupport(this,x,z,base) : surface;
    return this.aprons?this.aprons.height(x,z,snow):snow;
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

  /** Share the maintained boundary with the displaced snow. An older
   * splat alone can extend several metres beyond the groomer's cut. */
  public samplePisteMask(x: number, z: number): number {
    // Equipment drag uses the soft transition at the cut. A bare cliff
    // or frozen lake must never score as a maintained run.
    if (!this.cover) return this.sampleSplat(x,z)[0];
    return THREE.MathUtils.smoothstep(this.cover.groomed(x,z),.505,.735);
  }

  /** World-space fraction of intact grooming for motion and audio. */
  public corduroyAt(x:number,z:number): number {
    return corduroyStrength(this,x,z);
  }

  public sampleSplat(
    x: number,
    z: number,
    out?: [number, number, number, number]
  ): [number, number, number, number] {
    const half = this.meta.worldSize * 0.5;
    const px = Math.floor(
      THREE.MathUtils.clamp(((x + half) / this.meta.worldSize) * (this.splatSize - 1), 0, this.splatSize - 1)
    );
    const py = Math.floor(
      THREE.MathUtils.clamp(((z + half) / this.meta.worldSize) * (this.splatSize - 1), 0, this.splatSize - 1)
    );
    const idx = (py * this.splatSize + px) * 4;
    const r = this.splatData[idx] / 255;
    const g = this.splatData[idx + 1] / 255;
    const b = this.splatData[idx + 2] / 255;
    const a = this.splatData[idx + 3] / 255;
    if (out) {
      out[0] = r;
      out[1] = g;
      out[2] = b;
      out[3] = a;
      return out;
    }
    return [r, g, b, a];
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
        const sample = {
          x: ps.x,
          z: ps.z,
          y: cy,
          tx: ps.tx,
          tz: ps.tz,
          left: ps.left,
          right: ps.right,
        };
        // A wide run plus shoulder can extend past the neighbouring
        // 48 m bucket. Index the full influence radius to avoid cutting
        // the bank and the grade at an arbitrary grid boundary.
        const r = Math.max(ps.left, ps.right) + 16;
        const x1 = Math.floor((ps.x + r) / cellSize);
        const z1 = Math.floor((ps.z + r) / cellSize);
        for (let x = Math.floor((ps.x - r) / cellSize); x <= x1; x++) {
          for (let z = Math.floor((ps.z - r) / cellSize); z <= z1; z++) {
            const key = `${x},${z}`;
            const list = grid.get(key);
            if (list) list.push(sample);
            else grid.set(key, [sample]);
          }
        }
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
      const list = grid.get(`${cx},${cz}`);
      if (!list) continue;

      let wSum = 0;
      let ySum = 0;
      let maxFlat = 0;
      let bestDistNorm = 99;
      let edgeDistance = Infinity;

      for (let k = 0; k < list.length; k++) {
        const sp = list[k];
        const dx = vx - sp.x;
        const dz = vz - sp.z;
        const side = -dx * sp.tz + dz * sp.tx;
        const halfW = side < 0 ? sp.left : sp.right;
        const d = Math.hypot(dx, dz);
        if (d > halfW + 16) continue;

        bestDistNorm = Math.min(bestDistNorm, d / halfW);
        edgeDistance = Math.min(edgeDistance, d - halfW);
        if (d < halfW + 8) {
          const t = 1 - THREE.MathUtils.smoothstep(d, halfW * .25, halfW + 8);
          const w = t / (d + 3);
          wSum += w;
          ySum += sp.y * w;
          if (t > maxFlat) maxFlat = t;
        }
      }

      if(bestDistNorm<1.52)marked[i]=1;
      let newY = rawY;
      if (wSum > 0) {
        const delta = THREE.MathUtils.clamp(ySum / wSum - rawY, -3.5, 3.5);
        newY = rawY + delta * maxFlat * 0.48;
      }
      // Inferred wind deposit along the union of maintained runs. A
      // distance envelope keeps junctions clear even when several adjacent
      // samples describe the same run. Keep the broad part on the DEM grid
      // shared with contact. The upper lip is displaced by PowderLayer.
      if (edgeDistance > -3 && edgeDistance < 16) {
        const rise = THREE.MathUtils.smoothstep(edgeDistance, -3, 5);
        const fall = 1 - THREE.MathUtils.smoothstep(edgeDistance, 5, 16);
        const drift = .14 + .052 * Math.sin(.06 * vx - .087 * vz);
        newY += rise * fall * drift;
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

    this.pisteSurface=new PisteSurface(this.meshSegs+1,this.mobilePerf?4:5,this.meshVertexHeights,marked);
    this.buildTrailFlowMap(trails);
    this.cover?.wind.inferExposure(this.heights,this.meta.gridSize,this.meta.worldSize);
  }

  /**
   * Generates a 768x768 HalfFloat DataTexture covering all groomed ski runs:
   *  R = crisp groomed piste mask (0..1)
   *  G = exact signed lateral meters from trail centerline (continuous beyond edge -> zero seam!)
   *  B = trail right-perp X (-fz) times inferred traffic
   *  A = trail right-perp Z (+fx) times inferred traffic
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
      traffic: number;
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
      // Inferred relative use, not a surveyed skier count. Wide,
      // accessible and featured runs tend to carry more traffic.
      const accessible = tr.difficulty === 'easy' || tr.difficulty === 'novice';
      const traffic = .39 + (tr.featured ? .21 : 0) + (accessible ? .18 : 0)
        + .22 * THREE.MathUtils.smoothstep(tr.width, 14, 60);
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
            maxHalfW, traffic,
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

    if (!isFinite(minX)) {
      this.cover=new SnowCover(this.flowBoundsCpu,new Float32Array(1),1,this.splatData,this.splatSize,this.meta.worldSize);
      return;
    }
    minX -= 40;
    minZ -= 40;
    const spanX = Math.max(200, maxX - minX + 80);
    const spanZ = Math.max(200, maxZ - minZ + 80);

    const texSize = 768;
    const data = new Uint16Array(texSize * texSize * 8);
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
            bestRx = seg.rx * seg.traffic;
            bestRz = seg.rz * seg.traffic;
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

    this.flowBoundsCpu.set(minX, minZ, spanX, spanZ);
    this.cover=new SnowCover(this.flowBoundsCpu,cpuMask,texSize,this.splatData,this.splatSize,this.meta.worldSize);

    bakeGroomerCells(data,texSize,spanX,spanZ);
    const flowTex = new THREE.DataTexture(data, texSize, 2 * texSize, THREE.RGBAFormat, THREE.HalfFloatType);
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

    const mesh = new THREE.Mesh(geom, this.snowMaterial);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'JiangjunshanTerrain';
    this.mesh = mesh;
  }
}
