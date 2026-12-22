import * as THREE from 'three';

/** compileAsync doesn't visit depth variants or allocate attributes, VAOs
 * and array textures. In particular r172 packs every morph target of a
 * guest LOD on the CPU the first time that exact geometry is drawn. */
export function warmRide(renderer:THREE.WebGLRenderer, scene:THREE.Scene, camera:THREE.Camera,
  target:THREE.WebGLRenderTarget|null) {
  const pass=new THREE.Scene();
  pass.environment=scene.environment;
  pass.environmentIntensity=scene.environmentIntensity;
  pass.environmentRotation.copy(scene.environmentRotation);
  pass.fog=scene.fog;
  // Borrow the actual objects without reparenting. Match the light count
  // and render target of the main pass, including the sun's depth pass.
  scene.updateMatrixWorld();
  scene.traverseVisible(o=>{if(o instanceof THREE.Light)pass.children.push(o);});
  scene.traverse(o=>{
    if(!(o instanceof THREE.Mesh || o instanceof THREE.Points) || o instanceof THREE.SkinnedMesh)return;
    // Distance-gated buildings and signs also have their own buffers
    // and canvas maps. Mobile only needs the dynamic batches.
    if(o instanceof THREE.InstancedMesh || o.customDepthMaterial || !o.frustumCulled ||
       (target && (o.castShadow || o.receiveShadow || o.material.map)))pass.children.push(o);
  });
  warmDraw(renderer,pass,camera,target);
}

export function warmDraw(renderer:THREE.WebGLRenderer, pass:THREE.Scene, camera:THREE.Camera,
  target:THREE.WebGLRenderTarget|null) {
  const previous=renderer.getRenderTarget(), sort=renderer.sortObjects;
  const shadow=renderer.shadowMap, update=shadow.needsUpdate;
  const ranges=new Map<THREE.BufferGeometry,{start:number;count:number}>();
  const restore:(()=>void)[]=[];
  pass.matrixWorldAutoUpdate=false;
  try {
    for(const o of pass.children){
      if(!(o instanceof THREE.Mesh || o instanceof THREE.Points))continue;
      const g=o.geometry;
      if(!ranges.has(g)){
        if(!g.boundingSphere && g.attributes.position)g.computeBoundingSphere();
        ranges.set(g,{...g.drawRange});
        g.setDrawRange(0,3);
      }
      const {visible,frustumCulled,castShadow,onBeforeShadow,onAfterShadow}=o;
      const instance=o instanceof THREE.InstancedMesh ? o : null;
      const count=instance?.count??0;
      restore.push(()=>{
        Object.assign(o,{visible,frustumCulled,castShadow,onBeforeShadow,onAfterShadow});
        if(instance)instance.count=count;
      });
      // Don't let shadow culling restore a full batch during this draw.
      o.onBeforeShadow=THREE.Object3D.prototype.onBeforeShadow;
      o.onAfterShadow=THREE.Object3D.prototype.onAfterShadow;
      o.visible=true;
      o.frustumCulled=false;
      o.castShadow=castShadow||!!o.customDepthMaterial;
      if(instance)instance.count=Math.min(1,instance.instanceMatrix.count);
    }
    // Sorting would cache incorrect bounds for the one-instance prefix.
    renderer.sortObjects=false;
    shadow.needsUpdate=!pass.overrideMaterial;
    renderer.setRenderTarget(target);
    renderer.render(pass,camera);
  } finally {
    for(const undo of restore)undo();
    for(const [g,r] of ranges)g.setDrawRange(r.start,r.count);
    renderer.sortObjects=sort;
    renderer.setRenderTarget(previous);
    shadow.needsUpdate=update||!pass.overrideMaterial;
  }
}
