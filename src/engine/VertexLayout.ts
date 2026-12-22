import * as THREE from 'three';

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

export function vertexStride(a: Attribute) {
  const elements = 'data' in a ? a.data.stride : a.itemSize;
  return elements * a.array.BYTES_PER_ELEMENT;
}

// Imported and procedural meshes can have tightly packed static bytes or
// shorts. Pad once before upload, preserving arity (including RGB vs RGBA),
// normalized values and sharing between geometries. Never copy a live stream
// away from its producer. Dynamic buffers must be aligned at allocation.
export function prepareVertexLayout(root: THREE.Object3D) {
  const prepared = new Set<THREE.BufferGeometry>();
  const padded = new Map<THREE.BufferAttribute, THREE.InterleavedBufferAttribute>();
  root.traverse(obj => {
    const g = (obj as THREE.Mesh).geometry;
    if (!g || prepared.has(g)) return;
    prepared.add(g);
    for (const [key, a] of Object.entries(g.attributes)) {
      if ('data' in a || a.usage !== THREE.StaticDrawUsage || vertexStride(a) % 4 === 0) continue;
      let view = padded.get(a);
      if (!view) {
        const stride = 4 * Math.ceil(vertexStride(a) / 4) / a.array.BYTES_PER_ELEMENT;
        const ArrayType = a.array.constructor as new (n:number) => THREE.TypedArray;
        const bytes = new ArrayType(a.count * stride);
        for (let i=0; i<a.count; i++) {
          for (let j=0; j<a.itemSize; j++) bytes[i*stride+j] = a.array[i*a.itemSize+j];
        }
        const buffer = a instanceof THREE.InstancedBufferAttribute
          ? new THREE.InstancedInterleavedBuffer(bytes, stride, a.meshPerAttribute)
          : new THREE.InterleavedBuffer(bytes, stride);
        view = new THREE.InterleavedBufferAttribute(buffer, a.itemSize, 0, a.normalized);
        view.name = a.name;
        padded.set(a, view);
      }
      g.setAttribute(key, view);
    }
  });
}

// Include hidden LODs, instance streams and morph targets. A geometry's
// element index is not a vertex stream and may legitimately be Uint16.
export function assertVertexStrides(root: THREE.Object3D) {
  root.traverse(obj => {
    const { geometry: g, instanceMatrix, instanceColor } = obj as THREE.InstancedMesh;
    if (!g) return;
    const check = (key: string, a: Attribute) => {
      const stride = vertexStride(a);
      if (stride % 4) throw new Error(
        `${obj.name || g.name || obj.type}.${key} has a ${stride}-byte stride, expected a multiple of 4`);
    };
    for (const [key,a] of Object.entries(g.attributes)) check(key,a);
    for (const [key,list] of Object.entries(g.morphAttributes)) {
      list?.forEach((a,i) => check(`${key}[${i}]`,a));
    }
    if (instanceMatrix) check('instanceMatrix',instanceMatrix);
    if (instanceColor) check('instanceColor',instanceColor);
  });
}
