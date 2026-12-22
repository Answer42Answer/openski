import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';

/** Render a variable rectangle in fixed-size MSAA storage. AO and
 * history always cover the full output. Only scene colour and depth
 * are addressed in the smaller rectangle, including depth derivatives.
 * Clamp the last bilinear tap to the last *rendered* pixel centre. */
export const sceneUv = /* glsl */ `
  uniform vec4 uSceneRect;
  vec2 sceneUv(vec2 uv) {
    return min(uv*uSceneRect.xy,uSceneRect.zw);
  }
`;

export class SceneViewport {
  readonly rect = {value:new THREE.Vector4(1,1,1,1)};
  // With AO enabled the existing AO resolve does this for free.
  readonly resolve = new ShaderPass({
    ...CopyShader,
    fragmentShader: sceneUv + CopyShader.fragmentShader.replace('tDiffuse, vUv','tDiffuse, sceneUv(vUv)'),
  });

  constructor() {
    this.resolve.enabled = false;
    this.resolve.uniforms.uSceneRect = this.rect;
  }

  set(target: THREE.WebGLRenderTarget, scale: number, ao: boolean) {
    const w = Math.max(1,Math.round(target.width*scale));
    const h = Math.max(1,Math.round(target.height*scale));
    target.viewport.set(0,0,w,h);
    this.rect.value.set(w/target.width,h/target.height,(w-.5)/target.width,(h-.5)/target.height);
    this.resolve.enabled = !ao && (w!==target.width || h!==target.height);
    return h;
  }
}

/** Both r172 depth reconstruction shaders take normalized coordinates
 * for the central sample and integer texels for the normal stencil. */
export function scaleDepth(material: THREE.ShaderMaterial, rect: THREE.IUniform<THREE.Vector4>) {
  material.uniforms.uSceneRect = rect;
  material.fragmentShader = sceneUv + material.fragmentShader
    .replaceAll('textureLod(tDepth, uv.xy,', 'textureLod(tDepth, sceneUv(uv.xy),')
    .replace('vec2 size = vec2(textureSize(tDepth, 0));',
      'vec2 size = round(uSceneRect.xy*vec2(textureSize(tDepth,0)));')
    // Keep the whole five-texel stencil inside the rendered region,
    // including Poisson neighbours outside the viewport.
    .replace('ivec2 p = ivec2(uv * size);',
      'ivec2 p = clamp(ivec2(uv*size),ivec2(2),ivec2(size)-3);');
}

// Short contact shadows use the same view position as the denoiser.
// March in projected metres towards the sun, after spatial smoothing
// so a ski, thin pole or a strand of net can still cast a narrow line.
export function addContactShadows(material: THREE.ShaderMaterial) {
  material.uniforms.uSunStep = {value:new THREE.Vector4()};
  material.fragmentShader = 'uniform vec4 uSunStep;\n'+material.fragmentShader.replace(
    'gl_FragColor = FRAGMENT_OUTPUT;', /* glsl */ `
    float incidence = dot(viewNormal,(cameraProjectionMatrixInverse*uSunStep).xyz);
    if (viewPos.z> -26. && viewPos.z< -.28 && incidence>0.) {
      vec4 start = vec4(vec3(vUv,depth)*2.-1.,1.)*(-viewPos.z);
      float bias = .0035-.0011*viewPos.z;
      float hit = 0.;
      for (int i=0;i<5;i++) {
        float stepM = .014+float(i)*(.014+.004*float(i));
        vec4 ray = start+stepM*uSunStep;
        vec2 uv = .5+.5*ray.xy/ray.w;
        if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) break;
        float gap = getViewPosition(uv,getDepth(uv)).z+ray.w;
        float blocker = smoothstep(bias,2.*bias,gap)*(1.-smoothstep(.071,.15,gap));
        hit = max(hit,blocker*(1.-3.4*stepM));
      }
      denoised *= 1.-.65*hit*smoothstep(0.,.11,incidence)*(1.-smoothstep(13.,26.,-viewPos.z));
    }
    gl_FragColor = FRAGMENT_OUTPUT;`);
}
