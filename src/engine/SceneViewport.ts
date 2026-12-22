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

/** At half resolution vUv lands exactly *between* four depth texels.
 * A normalized nearest fetch and the integer stencil can pick different
 * rows as the rasterizer rounds vUv. Reconstruct the ray through the
 * chosen texel centre, including every off-axis tap on a grazing slope. */
export function scaleDepth(material: THREE.ShaderMaterial, rect: THREE.IUniform<THREE.Vector4>) {
  material.uniforms.uSceneRect = rect;
  material.fragmentShader = sceneUv + material.fragmentShader
    .replace('uniform sampler2D tDepth;', 'uniform highp sampler2D tDepth;')
    .replace('vec3 getViewPosition(', /* glsl */ `
      vec2 depthSize() { return round(uSceneRect.xy*vec2(textureSize(tDepth,0))); }
      vec2 depthCentre(vec2 pixel) {
        vec2 size = depthSize();
        // Leave the two neighbouring texels on each side for the normal.
        return (clamp(floor(pixel),vec2(2.),size-3.)+.5)/size;
      }
      vec3 getViewPosition(`)
    .replaceAll('textureLod(tDepth, uv.xy, 0.0)', 'texelFetch(tDepth, ivec2(uv*depthSize()), 0)')
    .replace('vec2 size = vec2(textureSize(tDepth, 0));', 'vec2 size = depthSize();')
    .replace('float depth = getDepth(vUv.xy);', `
      vec2 depthUv = depthCentre(gl_FragCoord.xy*(depthSize()/resolution));
      float depth = getDepth(depthUv);`)
    .replace('getViewNormal(vUv)', 'getViewNormal(depthUv)')
    .replace('getViewPosition(vUv, depth)', 'getViewPosition(depthUv, depth)')
    // GTAO: a subpixel step can now resolve to the centre itself.
    .replace('float sampleSceneDepth =', 'sampleUv = depthCentre(sampleUv*depthSize()); float sampleSceneDepth =')
    .replaceAll('abs(viewDelta.z) < thickness', 'abs(viewDelta.z) < thickness && dot(viewDelta,viewDelta)>1.e-10')
    // Poisson: keep the AO tap continuous, snap only its depth and normal.
    .replace('float sampleDepth =', 'sampleUv = depthCentre(sampleUv*depthSize()); float sampleDepth =');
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
      vec4 start = vec4(vec3(depthUv,depth)*2.-1.,1.)*(-viewPos.z);
      float bias = .0035-.0011*viewPos.z;
      float hit = 0.;
      for (int i=0;i<5;i++) {
        float stepM = .014+float(i)*(.014+.004*float(i));
        vec4 ray = start+stepM*uSunStep;
        vec2 uv = .5+.5*ray.xy/ray.w;
        if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) break;
        vec2 tap = depthCentre(uv*depthSize());
        vec3 surface = getViewPosition(tap,getDepth(tap));
        float gap = surface.z+ray.w;
        // A half-pixel rounding error can span centimetres in Z. A
        // blocker also has to rise above the receiver's tangent plane.
        float lift = dot(viewNormal,surface-viewPos);
        float blocker = smoothstep(bias,2.*bias,min(lift,gap))*(1.-smoothstep(.071,.15,gap));
        hit = max(hit,blocker*(1.-3.4*stepM));
      }
      denoised *= 1.-.65*hit*smoothstep(0.,.11,incidence)*(1.-smoothstep(13.,26.,-viewPos.z));
    }
    gl_FragColor = FRAGMENT_OUTPUT;`);
}
