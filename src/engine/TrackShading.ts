import type * as THREE from 'three';
import { getTileableNoiseLUT } from './PBRTextures';

/** Piste cuts veil the actual lit snow underneath. With normal alpha
 * blending, a black source with coverage A transmits (1-A) of the
 * receiver, including its exact sun, rider, city, sky and grain terms.
 * Only the displaced powder continuation needs a separate lit surface. */
export function shadeTrack(shader:THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uSnowBits={value:getTileableNoiseLUT()};
  const varying='varying vec3 vCutBed;\n';
  shader.vertexShader=varying+'attribute vec3 cutBed;\n'+shader.vertexShader
    .replace('#include <project_vertex>', 'vCutBed=cutBed;\n#include <project_vertex>');
  shader.fragmentShader=varying+'uniform sampler2D uSnowBits;\n'+shader.fragmentShader
    .replace('#include <color_fragment>', `
      #include <color_fragment>
      bool chip=vColor.a>1.;
      float polish=chip?0.:vColor.r;
      vec2 grain=texture2D(uSnowBits,vTlWorldPos.xz*1.93).rg;
      // Both fades reach exactly zero. Cull before the shadow and
      // standard material loops, keeping the full powder transition.
      float metres=length(vViewPosition);
      if(metres>=96. || (metres>=31. && vCutBed.z<=.05))discard;
      if(chip){
        diffuseColor.a=.95*smoothstep(1.01,1.64,vColor.a+.39*(grain.g-.5));
      }else{
        diffuseColor.rgb=vec3(.84,.897,.96)*vColor.g*(.963+.074*grain.r);
      }
      diffuseColor.a*=1.-smoothstep(32.,96.,metres);
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // Riding switch reverses the winding. Keep both walls skyward.
      normal*=faceDirection;
    `).replace('#include <lights_fragment_end>',`
      #if NUM_DIR_LIGHTS > 0
        float wall=dot(normal,directionalLights[0].direction);
        irradiance*=clamp(1.+.57*wall,.66,1.38);
        irradiance+=vec3(.24,.29,.38);
      #endif
      #include <lights_fragment_end>
    `).replace('#include <opaque_fragment>',`
      if(!all(greaterThanEqual(outgoingLight,vec3(0.))))discard;
      float loose=smoothstep(.05,1.,vCutBed.z);
      if(loose<1.){
        vec2 grade=vCutBed.xy;
        vec3 bed=vec3(grade.x,sqrt(max(0.,1.-dot(grade,grade))),grade.y);
        float face=0., beam=0., sheen=0.;
        #if NUM_DIR_LIGHTS > 0
          // The extra slope of each wall relative to the uncut bed.
          // Direct light here already includes both shadow maps.
          face=wall-dot(bed,uAlpineSun.xyz);
          beam=smoothstep(.18,5.,directLight.color.r);
          // Burnished skids lose less light towards the reflection.
          float mirror=dot(reflect(-geometryViewDir,normal),directLight.direction);
          sheen=beam*smoothstep(.76,1.,mirror);
        #endif
        float turn=clamp(face*2.25,-1.,1.);
        float cavity=chip?.11:.155+1.23*(1.-vColor.g);
        float shade=cavity*(1.+.46*beam)-turn*(.145+.22*beam);
        shade=mix(shade,.097+.085*grain.g-.08*sheen,polish);
        // Abrade the thin crest more than the floor. Use the same
        // world-locked grain at both ends of every appended segment.
        float crumble=smoothstep(.07,.82,grain.r+.34*(grain.g-.5));
        float broken=mix(.19+.96*crumble,.77+.34*crumble,smoothstep(.42,.98,diffuseColor.a));
        float fade=(1.-smoothstep(5.,31.,metres))/(1.+.004*metres*metres);
        float coverage=clamp(shade,.012,.6)*broken*fade;
        // Interpolate premultiplied contributions through the soft
        // boundary, keeping the existing powder colour and coverage.
        float weight=mix(coverage,1.,loose);
        outgoingLight*=loose/max(.0001,weight);
        diffuseColor.a*=weight;
      }
      #include <opaque_fragment>`);
}
