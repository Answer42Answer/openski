import * as THREE from 'three';

// Use rest coordinates so the crystals stay on the fabric as the cuff
// gathers. Bindings share materials across the two feet.
export function fitGearFrost(root: THREE.Object3D, frost: THREE.IUniform<number>, compact: boolean) {
  const seen = new Set<THREE.Material>();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat: THREE.Material = o.material;
    if (seen.has(mat) || !/^(Mat_JacketPrimary|Mat_JacketSecondary|WinterMitten|Mat_SnowPants|Mat_BootsGloves|BootLacing|BootShell|BoardRed|BindingDark|BindingMetal)$/.test(mat.name)) return;
    seen.add(mat);
    const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    const upper=mat.name.startsWith('Mat_Jacket')||mat.name==='WinterMitten';
    const trousers=mat.name==='Mat_SnowPants';
    const area=upper?`smoothstep(1.23,1.43,position.y)*smoothstep(.096,.219,abs(position.x))
            *(.21+.63*smoothstep(-.23,.88,normal.y))`
      :trousers?`max((.57+.43*normal.y)*(1.-smoothstep(.19,.42,position.y)),
          (1.-smoothstep(.052,.164,abs(position.y-.575)))*(.2+.62*smoothstep(.0,.76,-normal.z)))`
      :'(.57+.43*normal.y)*(1.-smoothstep(.19,.42,position.y))';
    mat.customProgramCacheKey = () => key+(compact?'|frostLite':'|frost')+(upper?'Top':trousers?'Knee':'Boot');
    mat.onBeforeCompile = function(s, renderer) {
      previous.call(this,s,renderer);
      s.uniforms.uGearFrost = frost;
      s.vertexShader = 'varying vec4 vCrust;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vCrust = vec4(position, ${area});
        #include <project_vertex>`);
      s.fragmentShader = 'varying vec4 vCrust; uniform float uGearFrost;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float crust = uGearFrost*vCrust.w;
        ${upper||trousers?'crust*=.13+.87*smoothstep(.08,.74,uGearFrost);':''}
        ${compact?'float ice = .29*crust;':`
        vec3 iceCell = fract(floor(vCrust.xyz*93.)*.1031);
        iceCell += dot(iceCell,iceCell.zxy+33.33);
        float fleck = fract((iceCell.x+iceCell.y)*iceCell.z);
        float detail = 1.-smoothstep(.004,.014,length(fwidth(vCrust.xyz)));
        float ice = crust*mix(.29,.1+.65*smoothstep(.55,.96,fleck),detail);`}
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.78,.89),ice);
        roughnessFactor = mix(roughnessFactor,.89,ice);`);
    };
  });
}
