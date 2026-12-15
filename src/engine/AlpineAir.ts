import * as THREE from 'three';

// Direction and colour temperature of the solar aureole. Density and
// ambient colour are supplied by the active resort's weather preset.
export const alpineSun={value:new THREE.Vector4(0,1,0,0)};

/** Air between a camera and a point on a mountain. Both DEMs and the
 * objects planted on them use the same metric distance. One exponential
 * layer of aerosols follows the valley floor. Integrate its density along
 * the actual line of sight. This is an approximation to single scattering,
 * without multiple-scattering tables or additional texture fetches. */
export const alpineAir=/* glsl */`
  uniform vec4 uAlpineSun;
  vec3 throughAir(vec3 radiance,vec3 world,vec3 sky,float density) {
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    if(d<82.)return radiance;
    // Elevations are relative to the minimum DEM height at this resort.
    // Use the analytic limit on level rays, including nearly flat valleys.
    vec2 h=clamp(vec2(cameraPosition.y,world.y)*.00143,-.21,5.);
    float dh=h.y-h.x;
    float column=abs(dh)<.04?exp(-.5*(h.x+h.y)):(exp(-h.x)-exp(-h.y))/dh;
    float depth=density*d*(.48+1.21*column)*smoothstep(82.,590.,d);
    vec3 dir=ray/d;
    float cosine=clamp(dot(dir,uAlpineSun.xyz),-1.,1.);
    float forward=1./(1.+9.*(1.-cosine));
    float daylight=smoothstep(.02,.28,sky.b);
    float warm=uAlpineSun.w;
    // Blue skylight in shadow. At grazing solar angles finer dust
    // scatters more warm light towards an observer looking up-sun.
    vec3 air=mix(sky,vec3(.38,.552,.824),daylight*(.57-.47*warm));
    air*=.88+.14*cosine*cosine;
    air+=daylight*forward*mix(vec3(.43,.395,.29),vec3(.97,.43,.175),warm);
    vec3 extinction=mix(vec3(.78,.96,1.21),vec3(.94,1.,1.07),min(1.,.81*column));
    vec3 transmission=exp(-depth*extinction);
    vec3 colour=mix(air,radiance,transmission);
    // Dissolve only the open edge of the outer survey into the sky.
    float horizon=smoothstep(16500.,26800.,d);
    return mix(colour,mix(air,vec3(.65,.748,.86),daylight*.87),horizon);
  }
`;
