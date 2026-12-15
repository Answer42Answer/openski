import * as THREE from 'three';

import type { PisteSurface } from './PisteSurface';
import { TerrainView } from './StaticVisibility';

const SIDE = 32;

/**
 * Adjacent tiles always retain the full DEM boundary. On coarse tiles, fan
 * the outer cells to their centres so unlike resolutions share every edge.
 * Interior triangles use PlaneGeometry's diagonal, as does getBaseHeight.
 */
export function tilePattern(stride: number, step: 1 | 2 | 4): Uint32Array {
  const indices: number[] = [];
  for (let z = 0; z < SIDE; z += step) {
    for (let x = 0; x < SIDE; x += step) {
      const a = z * stride + x;
      const b = a + step * stride;
      const c = b + step;
      const d = a + step;
      if (step === 1 || (x > 0 && z > 0 && x + step < SIDE && z + step < SIDE)) {
        indices.push(a, b, d, b, c, d);
        continue;
      }
      const mid = (a + c) / 2;
      const fan = (from: number, to: number, boundary: boolean) => {
        const count = boundary ? step : 1;
        const increment = (to - from) / count;
        for (let i = 0; i < count; i++, from += increment) indices.push(from, from + increment, mid);
      };
      fan(a, b, x === 0);
      fan(b, c, z + step === SIDE);
      fan(c, d, x + step === SIDE);
      fan(d, a, z === 0);
    }
  }
  return new Uint32Array(indices);
}

interface Tile {
  bounds: THREE.Box3;
  levels: Uint32Array[];
  selected: number;
}

/** Keep a single draw call, share all vertex buffers, and leave the full mesh intact for picking. */
export class TerrainTiles {
  public readonly mesh: THREE.Mesh;
  private readonly guard=new TerrainView();
  private previousRange=0;
  private readonly tiles: Tile[] = [];
  private readonly index: THREE.BufferAttribute;

  private readonly cols: number;
  private readonly pitch: number;

  constructor(source: THREE.Mesh, private readonly piste?:PisteSurface) {
    const original = source.geometry;
    const position = original.attributes.position;
    const stride = this.cols = Math.sqrt(position.count);
    this.pitch = (position.getX(stride-1)-position.getX(0))/(stride-1);
    const patterns = [tilePattern(stride, 1), tilePattern(stride, 2), tilePattern(stride, 4)];
    const point = new THREE.Vector3();
    let count=0;
    for (let z = 0; z < stride - 1; z += SIDE) {
      for (let x = 0; x < stride - 1; x += SIDE) {
        const start = z * stride + x;
        const bounds = new THREE.Box3();
        for (let row = 0; row <= SIDE; row++) {
          for (let col = 0; col <= SIDE; col++) {
            bounds.expandByPoint(point.fromBufferAttribute(position, start + row * stride + col));
          }
        }
        const levels:Uint32Array[]=patterns.map(pattern=>pattern.map(i=>i+start));
        levels.push(piste?.tile(levels[0])??levels[0]);
        count+=levels[3].length;
        this.tiles.push({bounds:bounds.expandByScalar(2),levels,selected:-2});
      }
    }
    if(piste){
      piste.extend(original);
      const picking=new Uint32Array(count);
      let at=0;
      for(const tile of this.tiles){
        picking.set(tile.levels[3],at);
        at+=tile.levels[3].length;
      }
      original.setIndex(new THREE.BufferAttribute(picking,1));
      original.boundingBox=null;
      original.boundingSphere=null;
    }
    const geo = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(original.attributes)) geo.setAttribute(name, attribute);
    this.index = new THREE.BufferAttribute(new Uint32Array(original.index!.count), 1);
    this.index.setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(this.index);
    this.mesh = new THREE.Mesh(geo, source.material);
    this.mesh.name = 'TerrainTiles';
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Test a whole box against a cross section of the indexed snow mesh.
   * All sight lines pass through this strip. Only reject if every piece
   * of its upper edge clears the highest ray, including piste sub-cells.
   * Coarse fans, clipped tiles and the outer DEM border fail open. */
  public hiddenBySlope(eye: THREE.Vector3, box: THREE.Box3): boolean {
    const {min, max} = box;
    const acrossX = Math.abs(min.x+max.x-2*eye.x) > Math.abs(min.z+max.z-2*eye.z);
    const axis = acrossX ? 'x' : 'z', other = acrossX ? 'z' : 'x';
    const sign = min[axis] > eye[axis] ? 1 : -1;
    const near = sign > 0 ? min[axis]-eye[axis] : eye[axis]-max[axis];
    if (near < 36 || !this.mesh.visible) return false;
    const far = near+max[axis]-min[axis];
    const cols = this.cols, n = cols-1, step = this.pitch, half = n*step*.5;
    if (Math.max(Math.abs(eye.x), Math.abs(eye.z)) >= half) return false;
    const p = this.mesh.geometry.attributes.position, piste = this.piste;
    const start = (eye[axis]+half)/step;
    const stop = Math.min(225,near-2);
    section: for (let i = Math.round(start); i > 0 && i < n; i += sign) {
      const d = sign*(i-start)*step;
      if (d < 7) continue;
      if (d > stop) break;
      const a = d/near, b = d/far;
      const ceiling = eye.y+(max.y-eye.y)*(max.y > eye.y ? a : b)+.18;
      const left = min[other]-eye[other], right = max[other]-eye[other];
      const lo = (half+eye[other]+Math.min(a*left,b*left)-.03)/step;
      const hi = (half+eye[other]+Math.max(a*right,b*right)+.03)/step;
      if (lo < 0 || hi >= n) continue;
      for (let j = Math.floor(lo); j <= hi; j++) {
        const x = acrossX ? i : j, z = acrossX ? j : i;
        const level = this.tiles[Math.floor(z/SIDE)*(n/SIDE)+Math.floor(x/SIDE)].selected;
        if (level !== 0 && level !== 3) continue section;
        const k = x+cols*z;
        const offset = level === 3 && piste ? piste.offset[k] : -1;
        const sub = offset >= 0 && piste ? piste.split : 1;
        const first = offset >= 0 ? cols*cols+offset : k;
        const stride = acrossX ? (offset >= 0 && piste ? piste.stride : cols) : 1;
        const u = Math.max(0,(lo-j)*sub), v = Math.min(sub,(hi-j)*sub);
        for (let q = Math.floor(u); q < v; q++) {
          const h = p.getY(first+q*stride), dy = p.getY(first+(q+1)*stride)-h;
          const fraction = dy > 0 ? Math.max(0,u-q) : Math.min(1,v-q);
          if (h+dy*fraction < ceiling) continue section;
        }
      }
      return true;
    }
    return false;
  }

  public update(camera: THREE.Vector3, frustum: THREE.Frustum, range: number) {
    if(!this.guard.changed(frustum,camera,this.previousRange!==range))return;
    this.previousRange=range;
    let changed = false;
    for (const tile of this.tiles) {
      let next = -1;
      if (this.guard.intersects(tile.bounds)) {
        const dist = tile.bounds.distanceToPoint(camera)-21;
        const near = (tile.selected === 0||tile.selected===3 ? 920 : 840) * range;
        const mid = (tile.selected === 1 ? 2850 : 2650) * range;
        const contact=tile.selected===3?196:145;
        next = dist < contact&&tile.levels[3]!==tile.levels[0]?3:dist < near ? 0 : dist < mid ? 1 : 2;
      }
      changed ||= next !== tile.selected;
      tile.selected = next;
    }
    if (!changed) return;
    let count = 0;
    for (const tile of this.tiles) {
      if (tile.selected < 0) continue;
      const indices = tile.levels[tile.selected];
      this.index.array.set(indices, count);
      count += indices.length;
    }
    this.mesh.geometry.setDrawRange(0, count);
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, count);
    this.index.needsUpdate = true;
  }
}
