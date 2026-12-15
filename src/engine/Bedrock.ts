import * as THREE from 'three';

/** Three offset faces of one outcrop. The local +Z axis faces downhill.
 * Preserve the gaps between plates in the distant silhouette. */
export function bedrock(seed:number, distant:boolean) {
  const positions:number[]=[], colors:number[]=[], uv:number[]=[], indices:number[]=[];
  const n=distant?5:13;
  const rows=distant?[-.65,.63,1]:[-.65,.09,.22,.34,.55,.69,.78,.94,1];
  for(let j=-1;j<=1;j++){
    const start=positions.length/3;
    const phase=seed*8+j*3.7;
    const h=(j===0?1:.72)+.17*Math.cos(phase);
    const centre=j*.566, setback=Math.cos(phase*3)*.18;
    for(const [r,t] of rows.entries()){
      const dust=THREE.MathUtils.smoothstep(t,.66,1);
      for(let k=0;k<=n;k++){
        const a=2*Math.PI*(k%n)/n;
        const cut=.87+.13*Math.sin(a*4+phase)+.092*Math.sin(t*17+phase);
        const taper=(1-.19*t-.29*dust)*cut;
        const x=centre+.44*Math.cos(a)*taper;
        const y=t*h+.18*x+.067*Math.sin(phase+a*3+t);
        const z=setback+.78*Math.sin(a)*taper-.09*t;
        positions.push(x,y,z);
        uv.push(k/n+phase,t*.53);
        const sun=(.77+.17*Math.cos(a*3+phase)+.19*Math.sin(phase-t*19));
        colors.push(.125*sun+.62*dust,.105*sun+.68*dust,.101*sun+.77*dust);
        if(k&&r){
          const i=positions.length/3-1;
          indices.push(i-n-2,i-1,i,i-n-2,i,i-n-1);
        }
      }
    }
    const top=start+(rows.length-1)*(n+1);
    for(let k=1;k<n-1;k++)indices.push(top,top+k+1,top+k);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** The cap of a distant ledge can be narrower than one coverage sample.
 * Resolve it into the slope when its projected vertical relief disappears.
 * Projection is in framebuffer pixels, independent of DPR or zoom. */
export function distantLedge(height:THREE.IUniform<number>){
  const mat=new THREE.MeshLambertMaterial({vertexColors:true});
  mat.name='DistantLedge';
  mat.customProgramCacheKey=()=> 'projected-ledge';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uViewHeight=height;
    shader.vertexShader='uniform float uViewHeight;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 centre=modelViewMatrix*instanceMatrix[3];
        float halfHeight=length(instanceMatrix[1].xyz);
        float px=halfHeight*projectionMatrix[1][1]*.5*uViewHeight/max(.1,-centre.z);
        float resolved=smoothstep(.82,3.48,px);
        // The top curves down to match the footprint. Averaging the
        // surface colour first avoids a bright speck on the last facet.
        transformed*=smoothstep(.45,1.18,px);
        transformed.y-=1.74*(1.-resolved);
        vColor.rgb=mix(vec3(.213,.224,.233),vColor.rgb,resolved);
      `);
  };
  return mat;
}

export function ledgeMaterial(relief:THREE.Texture) {
  const rock=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,normalMap:relief});
  rock.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
      THREE.ShaderChunk.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        `vec3 face=texture2D(normalMap,vNormalMapUv).rgb;
         vec2 xy=(face.rg-.5)*1.44;
         vec3 mapN=vec3(xy,sqrt(max(.12,1.-dot(xy,xy))));
         diffuseColor.rgb*=.37+1.24*face.b;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.79,.81),
             smoothstep(.57,.77,face.b+face.g*.28)*.44);`));
  };
  return rock;
}
