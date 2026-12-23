import * as THREE from 'three';

// xyz is the solar direction. w is the horizon tint of the sky dome.
export const alpineSun={value:new THREE.Vector4(0,1,0,0)};
export const alpineHorizon={value:new THREE.Color()};

/** Single scattering for both DEMs and the objects planted on them.
 * Heights in metres above the resort DEM minimum. The two inferred
 * aerosol layers integrate along the sight line, including when looking
 * down from an aircraft. No depth buffer or additional texture reads. */
export const alpineAir=/* glsl */`
  uniform vec4 uAlpineSun;
  vec3 throughAir(vec3 radiance,vec3 world,vec3 sky,float density) {
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    if(d<45.)return radiance;
    // Simpson quadrature over the two endpoints and the midpoint.
    // At dawn the shallow inversion has 1/4 the scale height.
    vec2 mass=exp2(-clamp(vec2(cameraPosition.y,world.y),-60.,5000.)*.00225);
    float mid=sqrt(mass.x*mass.y);
    float column=(mass.x+4.*mid+mass.y)*(1./6.);
    float warm=uAlpineSun.w;
    float mist=0.;
    if(warm>.15){
      vec2 low=mass*mass;
      mist=(dot(low,low)+4.*mid*mid*mid*mid)*mix(1./6.,.076,smoothstep(.31,1.,warm));
    }
    // The near valley occupies only part of a long ray across successive
    // ridges. Retain a thinner free-atmosphere component up to the skyline.
    float daylight=smoothstep(.02,.28,sky.b);
    float layers=(4.85*column+8.*mist)/(1.+d*.00017);
    // Fine aerosol above the inversion. Successive high ridges still
    // lose contrast even when the line of sight never enters a valley.
    float aerial=daylight*smoothstep(310.,2900.,d);
    float depth=density*d*(1.14+daylight*layers+.61*aerial)*smoothstep(45.,310.,d);
    float cosine=clamp(dot(ray,uAlpineSun.xyz)/d,-1.,1.);
    float forward=1./(1.+11.*(1.-cosine));
    vec3 horizon=mix(vec3(.42,.584,.815),vec3(.255,.365,.568),warm);
    vec3 air=mix(sky,horizon,daylight*.77)+vec3(.024,.047,.067)*aerial;
    air+=daylight*(forward*(.68+.64*forward))*mix(vec3(.64,.58,.47),vec3(1.69,.667,.191),warm);
    air+=vec3(.235,.204,.19)*mist;
    vec3 extinction=mix(vec3(.8,.96,1.22),vec3(.965,1.,1.04),min(1.,column+mist));
    return mix(air,radiance,exp(-depth*extinction));
  }
`;
