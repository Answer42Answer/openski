import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {TerrainView} from './StaticVisibility';

// Anchor buried 30 cm under the groomed surface. The folded cover and
// the taper share one silhouette in both the main and sun passes.
export const mastRadius=.416;
export function paddedMast(){
  const profile=[
    [.379,-.21],[mastRadius,.46],[.399,.75],[.414,1.42],
    [.396,1.81],[.391,1.99],[.344,2.048],[.189,2.053],
  ];
  const n=10;
  const geometry=new THREE.LatheGeometry(
    [...profile,[.106,14.5]].map(([r,y])=>new THREE.Vector2(r,y)),n);
  // Small asymmetry in the seated collar. Keep all vertices inside
  // the same collision radius even on the downhill side of the post.
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
    if(h>1.86&&h<2.05)p.setY(i,h+.011*Math.sin(x*18+z*8)-.009);
  }
  geometry.computeVertexNormals();
  const normals=geometry.attributes.normal;
  const a=new THREE.Vector3(),b=a.clone();
  for(let i=0;i<=n;i++){
    // A hard normal break between the cap and galvanised pole.
    for(let j=7;j<=8;j++){
      const k=i*9+j;
      a.set(p.getX(k),.0012,p.getZ(k)).normalize();
      normals.setXYZ(k,a.x,a.y,a.z);
    }
  }
  for(let j=0;j<7;j++){
    const end=j+9*n;
    a.fromBufferAttribute(normals,j).add(b.fromBufferAttribute(normals,end)).normalize();
    for(const k of [j,end])normals.setXYZ(k,a.x,a.y,a.z);
  }

  const material=new THREE.MeshStandardMaterial({roughness:.52,metalness:.67});
  material.name='FloodlightPadding';
  material.onBeforeCompile=shader=>{
    const varying='varying vec4 vPad;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vPad=vec4(position,fract(dot(instanceMatrix[3].xz,vec2(.313,.476))));
    `);
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float h=vPad.y;
        vec2 panel=vPad.xz;
        float pad=1.-step(2.052,h);
        vec3 cover=mix(vec3(.61,.057,.012),vec3(.84,.121,.029),vPad.w);
        float band=min(abs(h-.748),abs(h-1.804));
        float aa=max(.002,fwidth(h));
        float tie=1.-smoothstep(.028,.029+aa,band);
        float reflector=1.-smoothstep(.027,.03+aa,abs(h-1.624));
        // Full-height overlap seam faces away from the piste.
        float edge=(1.-smoothstep(.004,.012+aa,abs(panel.x-.011)))*step(panel.y,0.);
        float fold=sin(27.*panel.x+panel.y*14.+h*6.+sin(9.*h+vPad.w));
        cover*=1.-.39*edge-.13*fold*(1.-smoothstep(.006,.32,band));
        cover=mix(cover,vec3(.55,.57,.53),.87*reflector);
        cover=mix(cover,vec3(.023,.026,.036),.94*tie);
        float snow=smoothstep(2.009,2.044,h+.014*fold);
        cover=mix(cover,vec3(.67,.74,.83),snow*.91);
        cover*=mix(.47,1.,smoothstep(.22,.61,h));
        vec3 steel=mix(vec3(.047,.062,.079),vec3(.149,.169,.18),.2+.51*vPad.w);
        diffuseColor.rgb=mix(steel,cover,pad);
      `)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor+=.24*pad;')
      .replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n metalnessFactor*=1.-pad;');
  };
  return {geometry,material};
}

/** All lamp components use the same distance decision. Keep the pole,
 * collar and both lamp housings at every range, including in the shadow
 * map. The distant head omits hinge screws and back covers. */
export class MastDetail {
  private guard=new TerrainView();
  private guardScale=0;
  private sphere=new THREE.Sphere(new THREE.Vector3(),8.1);
  private detailed:Uint8Array;
  private banks:THREE.InstancedMesh[][];
  constructor(parent:THREE.Object3D,private readonly poles:THREE.Matrix4[],private readonly heads:THREE.Matrix4[],
      pole:THREE.BufferGeometry,stand:THREE.Material,head:THREE.BufferGeometry,metal:THREE.Material){
    const column=new THREE.LatheGeometry(
      [[.397,-.21],[.407,1.99],[.189,2.053],[.106,14.5]].map(([x,y])=>new THREE.Vector2(x,y)),6);
    const housing=mergeGeometries([
      new THREE.BoxGeometry(2.25,.117,.158).translate(0,-.34,0),
      ...[-1,1].map(s=>new THREE.BoxGeometry(1.026,.632,.53).translate(.52*s,0,-.017))
    ]);
    this.detailed=new Uint8Array(poles.length);
    this.banks=[[column,housing],[pole,head]].map(pair=>pair.map((g,i)=>{
      const m=new THREE.InstancedMesh(g,i?metal:stand,poles.length);
      m.frustumCulled=false;
      m.castShadow=true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parent.add(m);
      return m;
    }));
  }
  update(view:THREE.Frustum,eye:THREE.Vector3,focal:number){
    // 12 cm is the depth of the fin. Hysteresis also covers the 21 m
    // travel permitted between cache refreshes at a stable focal length.
    const limit=Math.max(107,.151*focal);
    if(!this.guard.changed(view,eye,Math.abs(limit-this.guardScale)>limit*.075))return;
    this.guardScale=limit;
    let low=0,high=0;
    const sphere=this.sphere;
    sphere.radius=8.1+85; // include off-screen poles casting across the frame
    for(let i=0;i<this.poles.length;i++){
      sphere.center.setFromMatrixPosition(this.poles[i]).y+=7.2;
      if(!this.guard.intersectsSphere(sphere))continue;
      const cutoff=limit*(this.detailed[i]?1.17:1)+21;
      const level=this.detailed[i]=sphere.center.distanceToSquared(eye)<cutoff*cutoff?1:0;
      const pair=this.banks[level],k=level?high++:low++;
      pair[0].setMatrixAt(k,this.poles[i]);
      pair[1].setMatrixAt(k,this.heads[i]);
    }
    for(let i=0;i<2;i++)for(const mesh of this.banks[i]){
      mesh.count=i?high:low;
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
}
