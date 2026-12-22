import * as THREE from 'three';

/** Recover the tailored shell UVs inside the vertex-colour batch. Work on
 * the seated neighbour alone, leaving the cabin and active rider untouched. */
export function chairJacket(guest:THREE.Mesh,pattern:THREE.BufferGeometry,fabric?:THREE.Texture){
  const {start,end}=guest.userData.tints.find((t:{key:string})=>t.key==='jacketPrimary');
  const {position,normal}=guest.geometry.attributes;
  const source=pattern.attributes.uv,firstSleeve=pattern.userData.seamRuns[0][0];
  if(end-start!==source.count)return;
  const uv=new THREE.BufferAttribute(new Float32Array(position.count*2).fill(-1),2);
  const p=position.clone();
  const smooth=THREE.MathUtils.smoothstep;
  for(let i=start;i<end;i++){
    const j=i-start,u=source.getX(j),v=source.getY(j);
    const sleeve=j>=firstSleeve,theta=2*Math.PI*u;
    // Shortening at the elbow traps diagonal folds above the cuff. Close
    // each duplicated seam with exactly the same wavelength and amplitude.
    const load=sleeve?Math.exp(-(((v-.59)/.23)**2)):.5*(1-smooth(v,.12,.76));
    const fold=v*47+2.3*Math.sin(theta+v*5)+.81*Math.cos(3*theta-8*v);
    const lift=load*(.0056*Math.sin(fold)+.0032*Math.cos(1.78*fold));
    p.setXYZ(i,p.getX(i)+normal.getX(i)*lift,p.getY(i)+normal.getY(i)*lift,p.getZ(i)+normal.getZ(i)*lift);
    uv.setXY(i,u+(sleeve?2:0),v);
  }
  guest.geometry.setAttribute('position',p);
  guest.geometry.setAttribute('normal',normal.clone());
  guest.geometry.computeVertexNormals();
  if(!fabric)return;
  guest.geometry.setAttribute('uv',uv);
  const mat=(guest.material as THREE.MeshStandardMaterial).clone();
  guest.material=mat;
  mat.normalMap=fabric;
  mat.normalScale.setScalar(.88);
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
      THREE.ShaderChunk.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',`
        vec2 panel=vNormalMapUv;
        vec3 cloth=texture2D(normalMap,panel).rgb;
        vec3 mapN=vec3(0.,0.,1.);
        if(panel.x>=0.){
          float arm=step(1.5,panel.x);
          float y=panel.y+.023*sin(panel.x*6.2831853);
          float hem=mix(.72,.34,arm);
          float piping=min(abs(y-hem),abs(fract(panel.x)-.25)*.85);
          float line=1.-smoothstep(.003,.007,piping);
          float stitch=1.-smoothstep(.001,.0026,abs(piping-.011));
          float weave=sin(panel.x*1055.)*sin(panel.y*912.);
          float shade=mix(smoothstep(.71,.73,y),1.-smoothstep(.33,.35,y),arm);
          diffuseColor.rgb*=vec3(1.-.39*shade)*( .55+.56*cloth.b+.049*weave-.41*line);
          diffuseColor.rgb+=stitch*vec3(.039,.041,.032)*(.6+.4*weave);
          vec2 tilt=cloth.xy*2.-1.;
          tilt.y+=.16*line*sign(y-hem);
          mapN=vec3(tilt,sqrt(max(.15,1.-dot(tilt,tilt))));
        }`));
  };
}
