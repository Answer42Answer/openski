import * as THREE from 'three';

/** Bake the compact index sets of rigid panels skinned by the same
 * palette into one depth-only batch. Preserve every referenced position,
 * all four weights and the original triangle order within each panel.
 * Material displacement and morph targets require their own draw. */
export function shadowSkin(parts:THREE.SkinnedMesh[]){
  if(parts.length<2)return;
  const first=parts[0];
  let size=0;
  for(const mesh of parts){
    const g=mesh.geometry,a=g.attributes;
    if(mesh.skeleton!==first.skeleton||!mesh.bindMatrix.equals(first.bindMatrix)||
       !mesh.bindMatrixInverse.equals(first.bindMatrixInverse)||
       !mesh.matrixWorld.equals(first.matrixWorld)||!a.skinIndex||!a.skinWeight||
       !g.index||g.morphAttributes.position?.length||mesh.children.length)return;
    const {start,count}=g.drawRange;
    size+=Math.min(g.index.count-start,count);
  }
  if(size<3)return;
  const indices:number[]=[],xyz:number[]=[],ids:number[]=[],weights:number[]=[];
  for(const mesh of parts){
    const {attributes:a,index,drawRange:{start,count}}=mesh.geometry;
    const end=Math.min(index!.count,start+count);
    const remap=new Int32Array(a.position.count).fill(-1);
    for(let i=start;i<end;i++){
      const k=index!.getX(i);
      if(remap[k]<0){
        remap[k]=xyz.length/3;
        xyz.push(a.position.getX(k),a.position.getY(k),a.position.getZ(k));
        for(let j=0;j<4;j++){
          ids.push(a.skinIndex.getComponent(k,j));
          weights.push(a.skinWeight.getComponent(k,j));
        }
      }
      indices.push(remap[k]);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  g.setIndex(indices);
  const original=first.geometry;
  let active=false;
  return {
    parts,
    geometry:g,
    begin(){
      // The first-person mode hides most of these meshes. Skip the
      // batch whenever a preset or an attachment changes just one part.
      if(!first.visible||!parts.every(m=>m.visible&&m.matrixWorld.equals(first.matrixWorld)))return;
      active=true;
      first.geometry=g;
      for(let i=1;i<parts.length;i++)parts[i].visible=false;
    },
    end(){
      if(!active)return;
      active=false;
      first.geometry=original;
      for(let i=1;i<parts.length;i++)parts[i].visible=true;
    },
  };
}
