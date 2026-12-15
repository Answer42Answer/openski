import * as THREE from 'three';
import type {TerrainTiles} from './TerrainTiles';

/** Cache index lists while a view stays inside a conservative guard band.
 * For each point, dot(n,point-eye) changes by at most the eye movement plus
 * the normal difference times the initial range. The farthest AABB corner
 * bounds that range. Plane offsets also cover camera near/far changes. */
export class TerrainView {
  private readonly frustum=new THREE.Frustum();
  private readonly eye=new THREE.Vector3();
  private readonly offsets=new Float64Array(6);
  private readonly box=new THREE.Box3();
  private initialized=false;
  private readonly angular=.06;
  private readonly travel=21;

  changed(view:THREE.Frustum,eye:THREE.Vector3,force=false) {
    let update=force||!this.initialized||this.eye.distanceToSquared(eye)>this.travel*this.travel;
    for(let i=0;i<6&&!update;i++) {
      const plane=view.planes[i];
      update = plane.normal.distanceToSquared(this.frustum.planes[i].normal)>this.angular*this.angular ||
        Math.abs(plane.distanceToPoint(eye)-this.offsets[i])>1;
    }
    if(!update)return false;
    this.initialized=true;
    this.eye.copy(eye);
    this.frustum.copy(view);
    for(let i=0;i<6;i++)this.offsets[i]=view.planes[i].distanceToPoint(eye);
    return true;
  }

  // Conservative far-card visibility until the next view update.
  intersectsSphere(s:THREE.Sphere){
    const radius=s.radius;
    s.radius+=this.travel+1+this.angular*this.eye.distanceTo(s.center);
    const visible=this.frustum.intersectsSphere(s);
    s.radius=radius;
    return visible;
  }

  intersects(bounds:THREE.Box3) {
    const {min,max}=bounds,p=this.eye;
    const x=Math.max(Math.abs(p.x-min.x),Math.abs(p.x-max.x));
    const y=Math.max(Math.abs(p.y-min.y),Math.abs(p.y-max.y));
    const z=Math.max(Math.abs(p.z-min.z),Math.abs(p.z-max.z));
    const far=Math.sqrt(x*x+y*y+z*z);
    return this.frustum.intersectsBox(this.box.copy(bounds).expandByScalar(this.travel+1+this.angular*far));
  }
}

interface Cell {
  box: THREE.Box3;
  ids: number[];
  active?: boolean;
  bounds?: THREE.Box3;
  mask?: number;
}

/** Repack the visible prefix only when the camera crosses a cell boundary.
 * Keep the original instance order within cells and the original DEM triangles,
 * including the irregular hole where the inner survey overlaps the horizon. */
export class StaticVisibility {
  private readonly cells: Cell[] = [];
  private readonly guard = new TerrainView();
  private readonly pack: (cells: Cell[]) => void;
  private previousRange=0;

  private readonly candidates:Cell[]=[];
  private readonly ordered:Cell[]=[];
  private readonly casts:boolean;
  private cameraCount=0;
  private lightCount=0;

  constructor(private readonly mesh: THREE.InstancedMesh | THREE.Mesh, size: number, private readonly range=Infinity) {
    const geometry = mesh.geometry;
    this.casts=mesh.castShadow;
    const cells = new Map<number, Cell>();
    const cellAt = (p: THREE.Vector3) => {
      const key = Math.floor(p.x / size) + Math.floor(p.z / size) * 65536;
      let cell = cells.get(key);
      if (!cell) {
        cell = {box:new THREE.Box3(), ids:[]};
        cells.set(key,cell);
        this.cells.push(cell);
      }
      return cell;
    };
    const point = new THREE.Vector3();
    mesh.frustumCulled = false;
    if (mesh instanceof THREE.InstancedMesh) {
      geometry.computeBoundingBox();
      const box = new THREE.Box3(), transform = new THREE.Matrix4();
      const matrices = mesh.instanceMatrix.array.slice();
      const rgb = mesh.instanceColor?.array.slice();
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      for (let i=0; i<mesh.count; i++) {
        mesh.getMatrixAt(i,transform);
        box.copy(geometry.boundingBox!).applyMatrix4(transform);
        const cell = cellAt(box.getCenter(point));
        cell.box.union(box);
        cell.ids.push(i);
      }
      this.pack = cells => {
        let n = 0;
        const out = mesh.instanceMatrix.array;
        const tint = mesh.instanceColor?.array;
        for (const cell of cells) if (cell.active) {
          for (const id of cell.ids) {
            for (let k=0; k<16; k++) out[n*16+k] = matrices[id*16+k];
            if (rgb && tint) for (let k=0; k<3; k++) tint[n*3+k] = rgb[id*3+k];
            n++;
          }
        }
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) {
          // Only the visible and shadow-casting prefix was written.
          // Never upload the entire resort when one nearby cell moves.
          const m=mesh.instanceMatrix,c=mesh.instanceColor;
          m.clearUpdateRanges();
          m.addUpdateRange(0,n*16);
          m.needsUpdate=true;
          if(c){
            c.clearUpdateRanges();
            c.addUpdateRange(0,n*3);
            c.needsUpdate=true;
          }
        }
      };
    } else {
      const index = geometry.index!, p = geometry.attributes.position;
      index.setUsage(THREE.DynamicDrawUsage);
      for (let i=0; i<index.count; i+=3) {
        const cell = cellAt(point.fromBufferAttribute(p,index.getX(i)));
        for (let k=i; k<i+3; k++) {
          const id = index.getX(k);
          cell.ids.push(id);
          cell.box.expandByPoint(point.fromBufferAttribute(p,id));
        }
      }
      this.pack = cells => {
        let n = 0;
        for (const cell of cells) if (cell.active) {
          index.array.set(cell.ids,n);
          n += cell.ids.length;
        }
        geometry.setDrawRange(0,n);
        mesh.visible = n>0;
        if (n) {
          index.clearUpdateRanges();
          index.addUpdateRange(0,n);
          index.needsUpdate = true;
        }
      };
    }
    for (const cell of this.cells){
      // Keep the old, padded admission bounds for the range transition.
      // Only actual world-space vertices matter in the two render passes.
      cell.bounds=cell.box.clone().expandByScalar(.14);
      cell.box.expandByScalar(this.casts ? 85 : 2);
    }
    if(this.casts){
      mesh.onBeforeShadow=()=>this.limit(this.lightCount);
      mesh.onAfterShadow=()=>this.limit(this.cameraCount);
    }
  }

  private limit(n:number){
    if(this.mesh instanceof THREE.InstancedMesh)this.mesh.count=n;
    else this.mesh.geometry.setDrawRange(0,n);
  }

  /** The cache protects the next 21 m and every off-screen shadow caster.
   * A close lens can otherwise draw a whole terminal behind the camera.
   * Keep the original order for translucent surfaces. Offscreen casters
   * follow the colour prefix and use the same indices and instance data. */
  refine(view:THREE.Frustum,sun:THREE.Frustum,eye:THREE.Vector3,terrain?:TerrainTiles){
    if(!this.candidates.length)return;
    let changed=false,shadow=false;
    for(const c of this.candidates){
      const box=c.bounds!;
      const lit=this.casts&&sun.intersectsBox(box);
      const visible=view.intersectsBox(box)&&!terrain?.hiddenBySlope(eye,box);
      const mask=visible?2:lit?1:0;
      if(mask!==c.mask)changed=true;
      c.mask=mask;
      shadow ||= lit;
    }
    this.mesh.castShadow=shadow;
    if(!changed)return;
    const order=this.ordered;
    order.length=0;
    let n=0;
    for(const c of this.candidates)if(c.mask===2){order.push(c);n+=c.ids.length;}
    this.cameraCount=n;
    for(const c of this.candidates)if(c.mask===1){order.push(c);n+=c.ids.length;}
    this.lightCount=n;
    this.pack(order);
    if(this.cameraCount!==n)this.limit(this.cameraCount);
  }

  update(frustum: THREE.Frustum, eye?: THREE.Vector3,scale=1) {
    if(eye&&!this.guard.changed(frustum,eye,scale!==this.previousRange))return;
    this.previousRange=scale;
    let changed = false;
    for (const cell of this.cells) {
      const visible = eye ?
        (this.range===Infinity||cell.box.distanceToPoint(eye)<=this.range*scale+21)&&this.guard.intersects(cell.box)
        : frustum.intersectsBox(cell.box);
      if (visible !== cell.active) changed = true;
      cell.active = visible;
    }
    if(changed){
      this.candidates.length=0;
      this.cameraCount=0;
      for(const c of this.cells)if(c.active){
        c.mask=undefined;
        this.candidates.push(c);
        this.cameraCount+=c.ids.length;
      }
      this.lightCount=this.cameraCount;
      this.mesh.castShadow=this.casts;
      this.pack(this.candidates);
    }
  }
}
