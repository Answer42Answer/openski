import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import { frozenWater } from './FrozenWater';
import { winterGround } from './WinterCover';

// A cliff can rise on either axis. Cross-fade wall scans in world
// space, before the ridge mask, to keep a vertical face from stretching
// a single row of the horizontal scan over the entire slope.
export const wallScan = `
  // Same 16 m central projection as ridge_material.mjs. At the edges
  // solve d = q + q*q/1474.56 for q without subtracting similar numbers.
  // Fitted slope directions and signed openness replace a tiled sample.
  vec3 surveySlope(vec2 xz,vec3 n){
    if(textureSize(uErosion,0).x!=1280)return vec3(n.xz,0.);
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    vec2 uv=(xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/368.64))-d))/20480.+.5;
    vec3 e=textureGrad(uErosion,uv,dFdx(uv)*.79,dFdy(uv)*.79).rgb-.5;
    vec2 slope=clamp(e.rg*2.024,-.974,.974);
    vec2 sq=slope*slope;
    return vec3(slope*sqrt((1.-sq.yx)/(1.-sq.x*sq.y)),e.b);
  }
  vec3 wallSample(sampler2D relief, vec3 pos, vec3 n, vec2 scale, vec2 warp) {
    vec2 normal2=n.xz*n.xz;
    vec2 w=normal2*normal2;
    float xWeight=(w.x+.00085)/(w.x+w.y+.0017);
    vec2 yz=vec2(pos.z+.14*pos.x,pos.y-.164*pos.z);
    vec2 xy=vec2(pos.x-.23*pos.z,pos.y+.107*pos.x);
    // Estimate the pixel footprint on the wall before warping the UV.
    // Otherwise a small wrinkle selects a coarse mip over a whole ridge.
    vec3 a=textureGrad(relief,xy*scale+warp,dFdx(xy)*scale,dFdy(xy)*scale).rgb;
    vec3 b=textureGrad(relief,yz*scale+warp.yx+.25,dFdx(yz)*scale,dFdy(yz)*scale).rgb;
    return mix(a,b,xWeight);
  }
`;

// Inferred 32 mm pitch. EP2314773B1, figs 2 and 4, distinguishes the
// regular triangular teeth from the double-width flat-ended marker
// (20–30 mm flat only). This is a representative finish, not a site survey.
// https://patents.google.com/patent/EP2314773B1/en
const finisherPitch = .032;

const uniforms = /* glsl */ `
  uniform sampler2D uSplatMap, uTrailFlowMap, uNoiseTex, uDistrict;
  uniform sampler2D uCutMap, uWear, uTracked, uPowder;
  uniform sampler2D uRockRelief, uErosion;
  uniform vec4 uFlowBounds, uDoors[2];
  uniform vec3 uCutOrigin, uSunDir;
  uniform float uWorldSize, uHeatmapOpacity, uNightFactor, uSnowUse, uAlbedoScale;
  varying vec3 vWorldNorm;

  // Hardware bilinear weights may have only eight fractional bits.
  // At 4 m/texel a single step would move the finish by half a rib.
  // Reuse the same four taps for the whole flow field at close range.
  vec4 snowFlow(vec2 uv,float distanceM) {
    #ifdef SNOW_MOBILE
      return textureLod(uTrailFlowMap,uv,0.);
    #else
    if (distanceM>=16.) return textureLod(uTrailFlowMap,uv,0.);
    ivec2 size = textureSize(uTrailFlowMap,0);
    vec2 p = clamp(uv*vec2(size)-.5,vec2(0.),vec2(size-1));
    ivec2 i = ivec2(p), j = min(i+1,size-1);
    vec2 f = fract(p);
    vec4 a = texelFetch(uTrailFlowMap,i,0);
    vec4 b = texelFetch(uTrailFlowMap,ivec2(j.x,i.y),0);
    vec4 c = texelFetch(uTrailFlowMap,ivec2(i.x,j.y),0);
    vec4 d = texelFetch(uTrailFlowMap,j,0);
    return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    #endif
  }

  ${frozenWater}
  ${winterGround()}
  ${wallScan}
`;

const surface = /* glsl */ `
  vec2 xz = vTlWorldPos.xz;
  float camD = length(vViewPosition);
  vec2 uvLand = xz / uWorldSize + .5;
  vec4 land = texture2D(uSplatMap,uvLand);
  vec2 flowUV = (xz-uFlowBounds.xy)/uFlowBounds.zw;
  vec4 flow = snowFlow(flowUV,camD);
  float run = flow.r;
  float piste = max(.76*land.r,run);
  float groomed = smoothstep(.18,.72,piste);
  float powder = 1.-groomed;
  float traffic = length(flow.ba);
  vec2 across = flow.ba / max(traffic,.001);
  vec3 baseN = normalize(vWorldNorm);
  vec2 dx = dFdx(xz), dy = dFdy(xz);
  float span2 = max(dot(dx,dx),dot(dy,dy));
  float pitch = ${finisherPitch};
  float lateral = flow.g;
  // A diagonal pattern can still be resolved on *both* axes when the
  // sum of the two frequencies exceeds half a cycle per pixel.
  float footprint = max(abs(dFdx(lateral)),abs(dFdy(lateral)));
  float nearWeight = 1.-smoothstep(18.,94.,camD);

  // Two independent scales of the packed relief. B is the crest, A
  // controls patchy abrasion. RG remains continuous across mip levels.
  vec4 drift = texture2D(uNoiseTex,xz*.0093);
  vec4 roll = texture2D(uNoiseTex,xz*.038 + drift.ba*.057);
  vec2 wind = drift.rg - 128./255.;
  vec2 chop = roll.rg - 128./255.;
  float crest = .64*(roll.b-.58) + .36*(drift.b-.58);
  float slope = 1.-smoothstep(.79,.991,baseN.y);
  float lane = 1.-smoothstep(4.,31.,abs(flow.g));
  float useRate = uSnowUse*(.24+.87*traffic+.24*lane+.19*slope);
  float abrasion = .67*roll.a+.33*drift.a-.51*crest;
  float worn = groomed*smoothstep(.48,1.39,abrasion+.79*useRate);
  float polish = worn*smoothstep(.49,.88,abrasion+.21*slope);
  float broken = worn*(1.-polish);
  float lip = run*(1.-run)*4.*(1.-smoothstep(75.,205.,camD));
  float bank = lip*(.68+.59*crest+.34*land.b);
  vec2 relief = wind*(.12+.47*powder+.13*broken)
              + chop*(.092+.61*powder+.21*broken+.35*bank);
  relief += across*sign(flow.g)*bank*(.46-1.04*run);
  float hollow = crest*(.17+.45*powder+.35*broken+.32*lip);
  vec3 col = mix(vec3(.91,.94,.97),vec3(.882,.903,.927),groomed);
  col *= 1.+hollow+.089*(drift.a-.5)+bank*(.115-.26*smoothstep(.49,.84,run));
  col *= 1.-polish*vec3(.25,.19,.12);

  float ice = polish;
  float sparkle = 0.;
  // Inferred 4.5 m alternating tiller passes. The broad changes in nap
  // and sheen survive long after individual teeth have been filtered out.
  // Signed distance follows bends in the mapped run. Suppress the seam
  // where the nearest centreline switches at a junction.
  if (run>.15 && camD<215.) {
    float pass = smoothstep(.15,.86,run)*(1.-.78*worn)
      *(1.-smoothstep(116.,215.,camD))*(1.-smoothstep(.64,1.96,footprint));
    float nap = sin((PI/4.5)*lateral+.34*(drift.a-.5));
    float width = .19+.48*footprint;
    float overlap = (1.-smoothstep(.025,width,abs(nap)))*(.19/width);
    relief += across*(pass*(.021*nap+.023*overlap));
    col *= 1.+pass*(.043*nap+.058*overlap);
    ice += .063*pass*(1.+nap);
  }
  // The district layer also packs distant canopy into R (at most
  // 74/255) and crown height into G. Keep its tint without sampling
  // road ruts and packed snow under trees.
  vec2 district = texture2D(uDistrict,uvLand).rg;
  float outside = (1.-smoothstep(.06,.62,piste))*(1.-smoothstep(.10,.66,land.a));
  float canopy = smoothstep(.008,.026,district.g)*(1.-smoothstep(.291,.36,district.r))*outside;
  float trees = max(land.b*outside,canopy*smoothstep(.01,.19,district.r));
  float road = district.r*(1.-canopy);
  if (nearWeight>0.) {
    // The live cut already contains height, both slopes and polished
    // steel contact. Never shift the cut away from the rider's edges.
    vec2 rel = abs(xz-uCutOrigin.xy)*uCutOrigin.z;
    float edgeDist = max(rel.x,rel.y);
    vec4 cut = vec4(0.);
    if (edgeDist<.49) {
      vec4 field = textureLod(uCutMap,xz*uCutOrigin.z,0.);
      cut = vec4((128./255.-field.rgb)*2.,field.a)*(1.-smoothstep(.35,.49,edgeDist));
    }
    float crushed = smoothstep(.01,.39,abs(cut.x)+.42*cut.w);
    ice = max(ice,cut.w+.21*crushed);
    // One height offset for loose grains. The broad bank is real mesh.
    // Keep derivatives independent of relief and conditional control flow.
    vec3 eye = (cameraPosition-vTlWorldPos)/max(.001,camD);
    float nv = dot(eye,baseN);
    vec2 snow = xz+(eye.xz-baseN.xz*nv)*crest*(.009+.085*powder)
                   *nearWeight/max(.38,nv);
    mat2 rot = mat2(.882,.471,-.471,.882);
    vec2 rotated = rot*snow;
    vec3 grain = vec3(0.);
    if (groomed>0. || road>.01) {
      vec2 uv = rotated*.245+vec2(.156*roll.b,.28*drift.a);
      grain = textureGrad(uTracked,uv,rot*dx*.245,rot*dy*.245).rgb-.5;
      grain.rg = grain.rg*rot;
    }
    if (powder>0.) {
      vec3 loose = textureGrad(uPowder,snow*.332+drift.aa*.08,dx*.332,dy*.332).rgb-.5;
      grain = mix(grain,loose,powder);
    }
    float dust = grain.b;
    float scrape = max(cut.x,0.)*(.74+.48*powder+.7*dust)+cut.w*.46;
    col *= 1.-clamp(scrape,0.,1.13)*vec3(.36,.31,.245);
    col *= 1.+(.21+.14*broken+.16*powder)*dust*nearWeight+.13*max(0.,-cut.x);
    relief *= 1.-.65*crushed;
    relief += grain.rg*vec2(1.,-1.)*nearWeight*
              (.34+.34*broken+.76*powder)*(1.-.67*crushed-.32*polish);
    relief += cut.yz*(.75+.48*powder+.29*cut.a);

    if (run>.01 || road>.012) {
      float marks = 0.;
      vec2 tooth = vec2(0.);
      float detail = 1.-smoothstep(.0016,.036,span2);
      if (run>.01) {
        // Anchor the length coordinate to the dominant world axis.
        vec2 axis = abs(across.x)>.71 ? vec2(0.,1.) : vec2(1.,0.);
        vec2 path = vec2(flow.g,dot(xz,axis))/42.+.034*drift.ab;
        vec2 track = textureGrad(uWear,path,vec2(dot(across,dx),dot(axis,dx))/42.,
          vec2(dot(across,dy),dot(axis,dy))/42.).ga-128./255.;
        marks = track.x*run;
        tooth = across*track.y*run;
      }
      #ifndef SNOW_MOBILE
        vec3 crossCut = textureGrad(uWear,rotated*.024,rot*dx*.024,rot*dy*.024).rga-128./255.;
        float overlap = .68*run+2.12*road;
        marks += crossCut.y*overlap+crossCut.x*smoothstep(.025,.28,road);
        tooth += vec2(.882,-.471)*crossCut.z*overlap;
      #endif
      float aging = (.21+.69*min(1.25,useRate))*nearWeight*(1.-.86*crushed);
      col *= 1.+clamp(marks*aging,-.36,.21);
      relief -= tooth*(.32*aging*detail);

      // Band-limit the fundamental before Nyquist. No height march or
      // hard crest colour switch. Grooves disappear first on scraped lanes.
      float comb = smoothstep(.29,.84,run)*(1.-smoothstep(.27,.5,footprint/pitch))
        *(1.-smoothstep(9.,16.,camD))*(1.-crushed)*(1.-.91*worn*worn)
        *(1.-smoothstep(.025,.152,abs(marks)*aging));
      if (comb>.001) {
        float phase = (6.2831853/pitch)*lateral + .52*dust + .87*roll.a;
        relief += across*(.13*comb*cos(phase));
        col *= 1.-.096*comb*sin(phase);
      }
    }
    #ifndef SNOW_MOBILE
      // Subpixel crystals lose contrast as their projected area shrinks.
      // Their positions and distribution are fixed in the snowpack.
      if (camD<10. && span2<.00049) {
        vec2 p = xz*39.;
        vec2 cell = fract(floor(p)*vec2(.1031,.11369));
        cell += dot(cell,cell.yx+33.33);
        float seed = fract(cell.x*cell.y);
        vec2 f = fract(p)-.5;
        sparkle = smoothstep(.947,.992,seed)*(1.-smoothstep(.003,.076,dot(f,f)))
          *(1.-smoothstep(.000025,.00049,span2))*(1.-smoothstep(4.,10.,camD));
      }
    #endif
  }
`;

const surroundings = /* glsl */ `
  float rock = 0.;
  col *= 1.-trees*vec3(.39,.36,.33)-canopy*district.r*smoothstep(90.,890.,camD);
  // Keep the survey projection and spectral contrast shared with the
  // vista. Skip the wall scans on pistes, in town and under dense trees.
  float scarp = outside*(1.-smoothstep(.48,.89,trees));
  if (scarp>.001) {
    vec3 ridge = surveySlope(xz,baseN);
    float farGrade = smoothstep(68.,245.,camD);
    vec2 channel = clamp(ridge.xy-baseN.xz,vec2(-.22),vec2(.22));
    vec2 grade = mix(baseN.xz,ridge.xy,.88*farGrade);
    float incline = length(grade);
    float exposed = smoothstep(.061,.38,incline+.127*ridge.z);
    vec3 survey = winterMask(xz,channel*.35);
    float cut = ridge.z*(1.+.64*farGrade);
    float fracture = dot(channel,vec2(.61,.47))+.61*cut;
    vec3 wall = vec3(.5);
    vec3 talus = vec3(.5);
    float cliff = max(exposed,max(land.g,survey.x));
    if (cliff>.012) {
      vec2 warp = vec2(.054*roll.a,.118*drift.a);
      vec2 uv = xz*.0044 + vec2(.00062,.003)*vTlWorldPos.y;
      talus = textureGrad(uRockRelief,uv+warp,dx*.0044,dy*.0044).rgb;
      wall = talus;
      #ifndef SNOW_MOBILE
        if (cliff>.22 && camD<4300.) {
          vec3 vertical = wallSample(uRockRelief,vTlWorldPos,baseN,vec2(.011,.019),warp*.52);
          wall = mix(talus,vertical,smoothstep(.22,.65,cliff)*(1.-smoothstep(3200.,4300.,camD)));
        }
      #endif
    }
    float ledge = dot(wall.rg-.5,vec2(.61,.37)) + dot(talus.rg-.5,vec2(.38,-.52));
    float chips = .77*(.51-talus.b)+.78*(.49-wall.b)+.43*ledge;
    float bare = smoothstep(.27,.62,incline+chips+.23*(drift.a-.5));
    float deposit = smoothstep(.075,.36,incline+.118*cut);
    float exposure = land.g*.23+.47*bare+.66*chips+.28*ledge+exposed*(.67*cut+.52*fracture);
    float local = smoothstep(.232,.47,exposure)*(.09+.91*deposit);
    float mapped = clamp(survey.x*(.82+.36*deposit)+.14*chips+.07*fracture+.38*survey.z,0.,1.);
    float outcrop = smoothstep(.18,.565,mapped+exposed*(.23*chips+.16*fracture));
    rock = scarp*mix(local,max(local*(.11+.56*mapped+.23*exposed),
      mix(mapped,outcrop,.59*exposed)*(.45+.39*exposed)),survey.y);
    vec3 granite = mix(vec3(.085,.084,.081),vec3(.32,.29,.26),clamp(.61*wall.b+.45*talus.b,0.,1.));
    col *= 1.+scarp*(exposed*(.38*cut-.18*abs(cut))+.23*fracture*deposit
      +.23*ledge-.36*max(chips,0.)-1.21*survey.z*farGrade);
    col *= 1.-scarp*survey.y*survey.x*vec3(.41,.46,.51);
    col = mix(col,granite,rock);
    vec2 fissures = (talus.rg-.5)*.85+(wall.rg-.5)*.48;
    relief += scarp*(grade-baseN.xz+channel*.18+fissures*vec2(1.,-1.)*(.32+.71*rock));
  }

  if (land.a>.14 || road>.001) {
    float town = smoothstep(.14,.60,land.a)*(1.-smoothstep(.75,.92,land.a));
    col = mix(col,mix(vec3(.23,.27,.33),vec3(.49,.54,.61),roll.a),town*.82);
    col *= 1.-min(.69,road*(.99+.13*(roll.a-.5))*(1.+.24*smoothstep(160.,1310.,camD)))*(1.-.73*run);
    if (land.a>.76) {
      float lake = smoothstep(.76,.94,land.a);
      float crack = 1.-abs(sin(xz.x*.016+roll.a*4.2)*cos(xz.y*.014-drift.a*3.8));
      vec3 water = frostAlbedo(roll.a*.58+.22,pow(crack,16.));
      vec3 deck = mix(vec3(.34,.39,.46),vec3(.082,.107,.137),smoothstep(.21,.69,road));
      col = mix(col,mix(water,deck,smoothstep(.108,.33,road)),lake*.95);
      ice = max(ice,lake*(.46-.28*roll.a));
      relief *= 1.-lake*.92;
    }
  }

  // The snow at the two lodge doors carries a separate boot-print atlas.
  for (int i=0;i<2;i++) {
    vec4 door = uDoors[i];
    if (distance(cameraPosition.xz,door.xy)<122.) {
      mat2 axis = mat2(door.w,door.z,-door.z,door.w);
      vec2 path = axis*(xz-door.xy);
      if (abs(path.x)<11.62 && path.y>0. && path.y<11.62) {
        vec2 tc = vec2(.5,float(i)*.5)+path/24.;
        vec2 a = axis*dx/24., b = axis*dy/24.;
        float p = textureGrad(uWear,tc,a,b).b;
        col *= 1.-(.502-p)*nearWeight*vec3(.52,.47,.39);
        vec2 q = vec2(textureGrad(uWear,tc+vec2(.0016,0.),a,b).b,
                      textureGrad(uWear,tc+vec2(0.,.0016),a,b).b);
        relief += .45*(vec2(p)-q)*axis*(1.-smoothstep(13.,41.,camD));
      }
    }
  }

  if (uHeatmapOpacity>.01) {
    float angle = degrees(acos(clamp(baseN.y,-1.,1.)));
    vec3 heat = mix(vec3(.14,.72,.42),vec3(.16,.60,.94),smoothstep(10.,18.,angle));
    heat = mix(heat,vec3(.94,.44,.10),smoothstep(18.,26.,angle));
    heat = mix(heat,vec3(.86,.10,.34),smoothstep(26.,35.,angle));
    col = mix(col,heat,uHeatmapOpacity*(.48+.36*piste));
  }
  ice = clamp(ice,0.,1.);
  diffuseColor.rgb = clamp(col*uAlbedoScale,0.,.98)*(1.-.035-.075*ice);
`;

// Reuse three's shadowed light and hemi loops. The hemispherical
// integral of max(0, N.L+w) is pi*(1+w)^2. Reserve energy for the
// forward lobe and a broad, polished reflection before diffuse lighting.
const snowBRDF = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = max(0.,dot(geometryNormal,directLight.direction)+.105)/1.221025;'
);

const lighting = /* glsl */ `
  // Directional sky and snow return give form to a locally shadowed
  // slope without opening a second path for direct sunlight.
  float daylight = 1.-smoothstep(.28,.94,uNightFactor);
  float aspect = dot(snowNormal.xz,uSunDir.xz);
  float skyShape = clamp(1.+.54*aspect+.23*(tlExposure-.5),.69,1.29);
  irradiance *= mix(1.,skyShape,daylight);
  // Diffuse return from the surrounding snow persists in hollows
  // where the zenith light is partly occluded.
  float valley = max(0.,1.-tlSkyVis)*(1.-rock);
  irradiance += daylight*vec3(.284,.332,.398)*(.78+.22*baseN.y)*(1.+1.21*valley)/tlSkyVis;
  if (uAlpineSun.w>.0) {
    // The warm sky above the setting sun is visible even with the
    // disc behind a ridge. Integrate a narrow horizon band over the
    // sun-facing sides of small wind rolls. Keep the lee sides cool.
    float facing = dot(relief,uSunDir.xz)+.10*aspect+.049*crest;
    float horizon = smoothstep(-.046,.092,facing)*uAlpineSun.w;
    horizon *= (.38+.62*tlSkySample.b)*(1.-trees*.74)*(1.-rock*.75);
    irradiance += vec3(1.97,.91,.26)*horizon;
  }
  #include <lights_fragment_end>

  #if NUM_DIR_LIGHTS > 0
    // The directional light is last in r172's light loop. Its colour
    // already includes mountain, rider, city and tree visibility.
    float mu = saturate(dot(normal,geometryViewDir));
    float rim = (1.-mu)*(1.-mu);
    float forward = saturate(-dot(geometryViewDir,directLight.direction));
    float phase = forward*forward;
    float lightCos = saturate(dot(normal,directLight.direction));
    float transmission = phase*phase*rim*(.037+.059*powder)*(1.-rock);
    float mirror = saturate(2.*lightCos*mu-dot(geometryViewDir,directLight.direction));
    float reflection = pow(mirror,24.)*(.014+.29*ice)*(.19+.81*rim);
    float glint = sparkle*(.36+.64*mirror)*smoothstep(.01,.23,lightCos);
    reflectedLight.directDiffuse += directLight.color*daylight*(transmission+reflection+.89*glint);
  #endif

  if (uNightFactor>.48) {
    float wave = .5+.5*sin(xz.x*.115+xz.y*.085);
    float lit = smoothstep(.10,.58,piste);
    float spill = smoothstep(.01,.36,piste)*(1.-lit);
    totalEmissiveRadiance += vec3(.95,.90,.80)*(.78+.30*wave)
      *(.44*lit+.14*spill)*smoothstep(.48,.95,uNightFactor);
  }
`;

export function terrainMaterial(t: TerrainField, mobile: boolean, painted = false) {
  const mat = new THREE.MeshLambertMaterial({vertexColors:painted});
  mat.customProgramCacheKey = () => mobile ? 'snow-mobile' : 'snow-desktop';
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, t.shaderUniforms, {
      uWinterCover: {value:t.winterCover.texture},
      uCutMap: {value:t.imprint.field},
      uCutOrigin: {value:t.imprint.origin},
      uDistrict: {value:t.district},
      uWear: {value:t.traffic},
      uDoors: {value:t.doors.entries},
      uErosion: {value:t.scree},
      uRockRelief: {value:t.rockRelief},
      uTracked: {value:t.ruttedSnow},
      uPowder: {value:t.powderRelief},
    });
    shader.vertexShader = 'varying vec3 vWorldNorm;\n'+shader.vertexShader.replace(
      '#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      vWorldNorm = inverseTransformDirection(transformedNormal,viewMatrix);`);
    shader.fragmentShader = (mobile ? '#define SNOW_MOBILE\n' : '') + shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+uniforms)
      .replace('#include <color_fragment>', surface+surroundings+'\n#include <color_fragment>')
      .replace('#include <normal_fragment_maps>', `
        vec3 snowNormal = normalize(baseN+vec3(relief.x,0.,relief.y));
        normal = mat3(viewMatrix)*snowNormal;`)
      .replace('#include <lights_lambert_pars_fragment>', snowBRDF)
      .replace('#include <lights_fragment_end>', lighting);
  };
  patchMaterialWithTerrainLight(mat, {
    snow:true, receiveCity:true, snowDepth:t.snowDepth, shadowFootprint:!mobile,
  });
  t.riderShadow?.patch(mat);
  return mat;
}
