import * as THREE from 'three';
import type { LiftData } from '../types';
import type { TerrainField } from './TerrainField';

/** Sample the belt, canopy and ride camera along the same mapped route.
 * A single inclined box can float several metres above a concave slope. */
export function carpetGeometry(lift: LiftData, terrain: TerrainField) {
  const points: THREE.Vector3[] = [];
  for (let i = 1; i < lift.pylons.length; i++) {
    const [x,,z] = lift.pylons[i - 1], [endX,,endZ] = lift.pylons[i];
    const count = Math.max(1, Math.ceil(Math.hypot(endX - x, endZ - z) / 3));
    for (let j = points.length ? 1 : 0; j <= count; j++) {
      const u = THREE.MathUtils.lerp(x,endX,j/count), v = THREE.MathUtils.lerp(z,endZ,j/count);
      const level = Math.max(...[-1.1,1.1].flatMap(a=>[-1.1,1.1].map(b=>terrain.getBaseHeight(u+a,v+b))));
      points.push(new THREE.Vector3(u, Math.max(level+.13,terrain.getBaseHeight(u,v)+.5), v));
    }
  }
  const section = (shape: number[][]) => {
    const vertices: number[] = [], indices: number[] = [];
    const w = shape.length;
    points.forEach((p,i) => {
      const a=points[Math.max(0,i-1)], b=points[Math.min(i+1,points.length-1)];
      const dx=b.x-a.x, dz=b.z-a.z, len=Math.max(.001,Math.hypot(dx,dz));
      shape.forEach(([r,y],j)=>{
        vertices.push(p.x+r*dz/len,p.y+y,p.z-r*dx/len);
        if(i&&j){
          const k=i*w+j;
          indices.push(k-w-1,k-1,k-w, k-w,k-1,k);
        }
      });
    });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };
  const belt = section([[-1.2,-1.05],[-1.2,0],[1.2,0],[1.2,-1.05]]);
  const cover = section(Array.from({length:13},(_,i)=>{
    const t=Math.PI*i/12;
    return [-1.52*Math.cos(t),.53+1.91*Math.sin(t)];
  }));
  return {points,belt,cover};
}
