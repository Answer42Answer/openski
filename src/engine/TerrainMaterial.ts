import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { patchMaterialWithTerrainLight } from './TerrainLighting';
import { frozenWater } from './FrozenWater';
import { winterGround } from './WinterCover';
import { wallScan } from './MountainRelief';
import { combRelief, groomerFlow } from './Grooming';

const uniforms = /* glsl */ `
  uniform sampler2D uSplatMap, uTrailFlowMap, uNoiseTex, uDistrict;
  uniform sampler2D uCutMap, uWear, uTracked, uPowder;
  uniform sampler2D uRockRelief, uErosion;
  uniform vec4 uFlowBounds, uDoors[2];
  uniform vec3 uCutOrigin, uSunDir;
  uniform float uBaseElev, uWorldSize, uHeatmapOpacity, uNightFactor, uSnowUse, uAlbedoScale;
  varying vec3 vWorldNorm;
  #ifdef SNOW_BANK
    varying vec3 vDeposit;
  #endif

  ${groomerFlow}
  ${frozenWater}
  ${winterGround()}
  ${wallScan}
`;

const surface = /* glsl */ `
  vec2 xz = vTlWorldPos.xz;
  float camD = length(vViewPosition);
  vec2 uvLand = xz / uWorldSize + .5;
  vec2 shift=vec2(0.);
  #ifdef SNOW_BANK
  // The coarse park underbed can sit below the DEM. Never draw a dry
  // overlay across a pipe, ramp or the piste, even inside that excavation.
  if(vDeposit.z<.003)discard;
  float vLoose=vDeposit.x*smoothstep(.004,.15,vDeposit.z);
  // At the feathered perimeter, converge to the same underlying snow
  // masks before the triangles disappear below the base surface.
  vec4 land=texture2D(uSplatMap,uvLand);
  land.ra*=1.-vLoose;
  vec4 flow=vec4(0.);
  if(vLoose<1.){
    flow=filteredFlow((xz-uFlowBounds.xy)/uFlowBounds.zw);
    flow.r*=1.-vLoose;
  }
  #else
  vec4 land = texture2D(uSplatMap,uvLand);
  vec2 flowUV = (xz-uFlowBounds.xy)/uFlowBounds.zw;
  vec2 grid;
  vec4 flow=snowFlow(flowUV,camD,grid,shift);
  #endif
  // Two independent scales of the packed relief. B is the crest, A
  // controls patchy abrasion. RG remains continuous across mip levels.
  // Elongate the 8–32 cycle relief along the prevailing wind (inferred).
  // Transform the gradient with the same anisotropy as the height.
  vec4 drift = texture2D(uNoiseTex,xz*vec2(.0046,.0097));
  vec4 roll = texture2D(uNoiseTex,xz*.029 + drift.ba*.053);
  vec3 seam=vec3(0.);
  #ifndef SNOW_BANK
    if(flow.r>=3.){
      float windOffset=.16*(drift.b-.58)+.055*(roll.a-.5);
      flow=refineFlow(grid,flow,true,windOffset,seam,shift);
    }
  #endif
  float joinLip=seam.z;
  float run = flow.r;
  vec4 district = texture2D(uDistrict,uvLand);
  float apron = district.b;
  float tread = apron*district.a;
  float piste = max(max(.76*land.r,run),apron);
  float groomed = smoothstep(.18,.72,piste);
  float powder = 1.-groomed;
  float traffic = length(flow.ba);
  vec2 across = flow.ba / max(traffic,.001);
  vec3 baseN = normalize(vWorldNorm);
  vec2 dx = dFdx(xz), dy = dFdy(xz);
  float span2 = max(dot(dx,dx),dot(dy,dy));
  flow.g += dot(shift,across);
  float lateral = flow.g;
  vec2 freq = abs(vec2(dFdx(lateral),dFdy(lateral)));
  float footprint = max(freq.x,freq.y)+.3*min(freq.x,freq.y);
  float nearWeight = 1.-smoothstep(18.,94.,camD);

  vec2 wind = (drift.rg - 128./255.)*vec2(.62,1.3);
  vec2 chop = roll.rg - 128./255.;
  float crest = .64*(roll.b-.58) + .36*(drift.b-.58);
  float slope = 1.-smoothstep(.79,.991,baseN.y);
  float lane = 1.-smoothstep(4.,31.,abs(flow.g));
  float useRate = uSnowUse*(.24+.87*traffic+.24*lane+.19*slope);
  float abrasion = .54*roll.a+.46*drift.a-.22*crest;
  float worn = groomed*smoothstep(.48,1.39,abrasion+.79*useRate);
  float polish = worn*smoothstep(.49,.88,abrasion+.21*slope);
  float broken = worn*(1.-polish);
  float lip = run*(1.-run)*4.*(1.-smoothstep(75.,205.,camD));
  float bank = lip*(.78+.85*crest+.42*land.b);
  vec2 relief = wind*(.43+.33*powder+.14*broken)
              + chop*(.24+.44*powder+.14*broken+.32*bank);
  relief += across*sign(flow.g)*bank*(.58-1.32*run+.32*crest);
  float hollow = crest*(.096+.28*powder+.11*broken+.13*lip);
  vec3 col = mix(vec3(.91,.94,.97),vec3(.882,.903,.927),groomed);
  // Polished snow mostly changes the specular lobe. Darkening by
  // trough depth and again by wear produced round charcoal spots.
  col *= 1.+hollow+.055*(drift.a-.5)+bank*.067;
  col *= 1.-polish*vec3(.064,.05,.032);

  float ice = polish;
  float sparkle = 0.;
  float passDepth = 1.;
  // Inferred 4.48 m alternating tiller passes. The broad changes in nap
  // and sheen survive long after individual teeth have been filtered out.
  // The two flanks of the overlap catch opposite directions of light.
  if (run>.15 && camD<215.) {
    float pass = smoothstep(.15,.86,run)*(1.-.49*worn)
      *(1.-smoothstep(116.,215.,camD))*(1.-smoothstep(.64,1.96,footprint));
    float phase = (PI/4.48)*lateral+.13*(drift.a-.5);
    float nap = sin(phase);
    passDepth += .087*pass*smoothstep(.0,.52,abs(nap))*sign(nap);
    float width = .081+.51*footprint;
    float flank = nap/width;
    float overlap = (1.-smoothstep(.02,1.,abs(flank)))*(.081/width);
    relief += seam.xy*pass + across*(pass*(.021*nap+.132*flank*sign(cos(phase))*overlap));
    col *= 1.+pass*(.037*nap+.061*overlap)+.046*joinLip;
    ice += .063*pass*(1.+nap);
  }
  // The district layer also packs distant canopy into R (at most
  // 74/255) and crown height into G. Keep its tint without sampling
  // road ruts and packed snow under trees.
  float outside = (1.-smoothstep(.06,.62,piste))*(1.-smoothstep(.10,.66,land.a));
  float crown = (1.-smoothstep(.291,.36,district.r))*smoothstep(.0,.024,district.g);
  float canopy = crown*outside;
  float trees = canopy*smoothstep(.0,.214,district.r);
  float road = district.r*(1.-crown);
  #ifdef SNOW_BANK
    road*=1.-vLoose;
    outside*=1.-vLoose;
    // Broad, soft shapes own the bed. Preserve the shallow grains on
    // the crest without imposing the groomed texture on the powder.
    relief*=1.-.52*vLoose;
    col*=1.+min(0.,vDeposit.y)*vec3(.079,.064,.042)*vLoose;
  #endif
  // Ploughed snow follows the DEM. The tiller margin is brighter than the
  // grey, polished queue and transfer paths. Preserve live steel cuts.
  relief *= 1.-.84*apron;
  col *= 1.-apron*vec3(.055,.049,.041)-tread*vec3(.142,.133,.116)*(.69+.61*roll.a);
  ice=max(ice,.47*tread);
  road*=1.-.83*apron;
  vec2 packSlope = relief;
  float ribTilt=0., ribShade=0.;
  if (nearWeight>0.) {
    // The live cut already contains height, both slopes and polished
    // steel contact. Never shift the cut away from the rider's edges.
    vec2 rel = abs(xz-uCutOrigin.xy)*uCutOrigin.z;
    float edgeDist = max(rel.x,rel.y);
    vec4 cut = vec4(0.);
    if (edgeDist<.49) {
      vec4 field = textureLod(uCutMap,xz*uCutOrigin.z,0.);
      #ifdef SNOW_BANK
        // The loose layer uses alpha for the track floor, not steel polish.
        field.a=0.;
      #endif
      cut = vec4((128./255.-field.rgb)*2.,field.a)*(1.-smoothstep(.35,.49,edgeDist));
    }
    float crushed = smoothstep(.01,.39,abs(cut.x)+.42*cut.w);
    // Polishing the edge must not add a second specular stripe.
    // Resolve piste sheen by reducing absorption on the scraped wall.
    ice = max(ice,powder*(cut.w+.21*crushed));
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
    col *= 1.-clamp(scrape,0.,1.13)*vec3(.36,.31,.245)*(.18+.82*powder);
    col *= 1.+(.21+.14*broken-.025*powder)*dust*nearWeight+.13*powder*max(0.,-cut.x);
    relief *= 1.-.65*crushed;
    relief += grain.rg*vec2(1.,-1.)*nearWeight*
              (.34+.34*broken+.235*powder)*(1.-.67*crushed-.32*polish);
    relief += cut.yz*(.75+.48*powder+.29*cut.a);

    if(apron>.015){
      // Red carries paired boot soles, green the single-board scrapes and
      // twin ski tracks. Two crossing directions break up the repeated pass.
      vec2 uv=rot*xz/27.+.027*drift.ab;
      vec4 printWear=textureGrad(uWear,uv,rot*dx/27.,rot*dy/27.)-128./255.;
      float load=nearWeight*(1.-crushed)*(.48*apron+1.23*tread);
      float mark=printWear.r+1.15*printWear.g;
      #ifndef SNOW_MOBILE
        vec2 second=textureGrad(uWear,xz/36.+.04*roll.ab,dx/36.,dy/36.).rg-128./255.;
        mark+=.64*second.r+.8*second.g;
      #endif
      col*=1.+clamp(mark*load,-.37,.19);
      relief-=vec2(.882,-.471)*(.34*printWear.a*load);
      // Parallel finish on the lightly walked margins beyond the run spline.
      float pitch=max(abs(dot(dx,vec2(.882,-.471))),abs(dot(dy,vec2(.882,-.471))));
      float comb=nearWeight*apron*(1.-run)*(1.-district.a)*(1.-crushed)*(1.-smoothstep(.009,.027,pitch));
      float phase=112.1997*rotated.x+.33*roll.a;
      relief+=vec2(.882,-.471)*.23*comb*sin(phase);
      col*=1.+.124*comb*cos(phase);
    }
    if (run>.01 || road>.012) {
      float marks = 0.;
      vec2 tooth = vec2(0.);
      float detail = 1.-smoothstep(.0016,.036,span2);
      if (run>.01) {
        // Fade the lengthwise wear into the continuous cross-trail
        // scuffs at a change of projection, keeping one wear lookup.
        float bearing=abs(across.x);
        vec2 axis = bearing>.71 ? vec2(0.,1.) : vec2(1.,0.);
        vec2 path = vec2(flow.g,dot(xz,axis))/42.+.034*drift.ab;
        vec2 track = textureGrad(uWear,path,vec2(dot(across,dx),dot(axis,dx))/42.,
          vec2(dot(across,dy),dot(axis,dy))/42.).ga-128./255.;
        track*=smoothstep(0.,.11,abs(bearing-.71))*(1.-joinLip);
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
      relief -= tooth*(.36*aging*detail);
      // Follow actual swept arcs, including the paired ski cuts.
      // Compression interrupts the comb and polishes the floor.
      float swept = smoothstep(.012,.104,aging*(abs(marks)+.28*dot(abs(tooth),vec2(1.))));
      ice += swept*run*max(0.,.58-3.*marks);

      ${combRelief}
    }
    #ifndef SNOW_MOBILE
      // Subpixel crystals lose contrast as their projected area shrinks.
      // Their positions and distribution are fixed in the snowpack.
      if (camD<10. && span2<.00049 && uAlpineSun.w<.5) {
        vec2 p = xz*(powder>.5 ? 15. : 39.);
        vec2 cell = fract(floor(p)*vec2(.1031,.11369));
        cell += dot(cell,cell.yx+33.33);
        float seed = fract(cell.x*cell.y);
        vec2 f = fract(p)-.5;
        sparkle = (1.-groomed*crushed)*smoothstep(.96+.017*powder+.012*uAlpineSun.w,.998,seed)*(1.-smoothstep(.003,.051,dot(f,f)))
          *(1.-smoothstep(.000025,.00049,span2))*(1.-smoothstep(4.,10.,camD));
      }
    #endif
    // Forward scattering through the top layer averages sub-centimetre
    // facets at grazing incidence. Keep the full drift and bank normal.
    // Keep the resolved ribs separate from the grazing grain filter.
    relief=mix(relief,packSlope,.64*uAlpineSun.w*nearWeight)+across*ribTilt;
  }
`;

const surroundings = /* glsl */ `
  float rock = 0., cornice = 0.;
  // District R is a radial stamp at each actual trunk. Retain the snow
  // between the wells. The splat defines stands, never floor pigment.
  float well=trees*trees*(1.-smoothstep(80.,360.,camD));
  col*=1.-vec3(.22,.183,.132)*trees-vec3(.17,.14,.10)*well;
  // Project the gradient of each depression onto the ground. The
  // derivatives stay outside divergent control flow, even at the rim.
  vec2 depthSlope=vec2(dFdx(well),dFdy(well));
  if(well>0.) {
    float det=dx.x*dy.y-dx.y*dy.x;
    vec2 tilt=(depthSlope.x*dy.yx-depthSlope.y*dx.yx)*vec2(1.,-1.);
    relief+=clamp(tilt*(.21*det/max(1.e-12,det*det)),vec2(-.17),vec2(.17));
  }
  float beltFade=smoothstep(265.,1220.,camD);
  float farStand=uTimber.z*beltFade;
  // Dark winter reflectance under a closed canopy is wood, not an
  // outcrop. Keep the snow floor between trunks and skip the wall scans.
  float understory=max(trees,uTimber.z*land.b*(1.-slope));
  float scarp=outside*(1.-smoothstep(.48,.89,understory)*(1.-farStand));
  if (scarp>.001) {
    vec3 ridge = surveySlope(xz,baseN);
    float farGrade = smoothstep(68.,245.,camD);
    vec2 channel = clamp(ridge.xy-baseN.xz,vec2(-.22),vec2(.22));
    vec2 grade = mix(baseN.xz,ridge.xy,.88*farGrade);
    float incline = length(grade);
    float exposed = smoothstep(.061,.38,incline+.127*ridge.z);
    vec3 survey = winterMask(xz,channel*.35);
    float wood=0., grove=.5;
    if(farStand>0.){
      // Match the horizon projection on both sides of the stitched DEM.
      vec2 p=groveUV(xz,vTlWorldPos.y+uBaseElev);
      grove=textureGrad(uNoiseTex,p,dx*.00058,dy*.00058).a;
      wood=winterStand(vTlWorldPos,ridge,survey,land.b,grove)*beltFade*outside;
    }
    float cut = ridge.z*(1.+.64*farGrade);
    float fracture = dot(channel,vec2(.61,.47))+.61*cut;
    vec3 wall = vec3(.5);
    vec3 talus = vec3(.5);
    float cliff = max(exposed,max(land.g,survey.x));
    if (cliff>.012 && wood<.92) {
      vec2 warp = vec2(.054*roll.a,.118*drift.a);
      vec2 uv = xz*.0044 + vec2(.00062,.003)*vTlWorldPos.y;
      talus = textureGrad(uRockRelief,uv+warp,dx*.0044,dy*.0044).rgb;
      wall = talus;
      #ifndef SNOW_MOBILE
        if (cliff>.22 && wood<.38 && camD<4300.) {
          vec3 vertical = wallSample(uRockRelief,vTlWorldPos,baseN,vec2(.011,.019),warp*.52);
          wall = mix(talus,vertical,smoothstep(.22,.65,cliff)*(1.-smoothstep(3200.,4300.,camD)));
        }
      #endif
    }
    vec4 facets = rockFace(grade,channel*farGrade,ridge.z,vTlWorldPos.y,wall,talus,uSunDir.xz,sqrt(span2));
    float chips = .71*(.51-talus.b)+.6*(.49-wall.b);
    float bare = smoothstep(.27,.62,incline+chips+.18*(drift.a-.5));
    float deposit = smoothstep(.12,.43,incline+.118*cut);
    float exposure = land.g*.29+.47*bare+.55*chips+exposed*(.58*cut+.37*fracture);
    float local = smoothstep(.232,.47,exposure)*(.05+.95*deposit);
    float mapped = clamp(survey.x+.16*chips+.07*fracture+.26*survey.z,0.,1.);
    float outcrop = smoothstep(.184,.785,mapped);
    float stone = max(mapped*(.12+.24*exposed),outcrop*(.46+.41*exposed));
    float bed = mix(local,max(local*(.09+.43*mapped),stone),survey.y);
    float fillGully=farGrade*smoothstep(.03,.24,-ridge.z)*(1.-.52*mapped);
    rock = scarp*max(bed,facets.z*(.47+.2*farGrade+.24*mapped))*(1.-.81*fillGully);
    cornice = scarp*facets.w;
    vec3 granite = mix(vec3(.09,.089,.087),vec3(.315,.284,.257),clamp(.61*wall.b+.45*talus.b,0.,1.));
    col *= 1.+scarp*(.12*cut*exposed-.22*survey.x*survey.y-.31*survey.z*farGrade);
    rock*=1.-max(wood,understory*(1.-beltFade));
    col = mix(col,granite,rock);
    // The lee face and the bed of a drainage see less sky, even
    // when the neighbouring shoulder has already blocked the sun.
    col*=1.-.255*fillGully*scarp-.33*cornice*farGrade;
    if(wood>0.){
      col=canopySnow(col,wood,grove,.32*talus.b+.68*drift.a);
      trees=max(trees,wood);
    }
    relief += scarp*(grade-baseN.xz+channel*(.38-.38*farGrade)+facets.xy);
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

  #ifndef SNOW_BANK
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

  #endif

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
  #ifdef SNOW_BANK
    // Relative height over a 1.5 m footprint is signed openness at
    // pillow scale. A hollow sees less sky even in full mountain shade.
    // A convex edge transmits broad sky light at grazing angles.
    float pillow=vDeposit.y;
    float graze=1.-saturate(dot(baseN,(cameraPosition-vTlWorldPos)/max(.01,camD)));
    float diffuseSky=.31*min(pillow,0.)+(.54+.22*graze)*max(pillow,0.);
    irradiance*=1.+daylight*vLoose*diffuseSky;
  #endif
  if (uAlpineSun.w>.0) {
    // The warm sky above the setting sun is visible even with the
    // disc behind a ridge. Integrate the projected area of metre-scale
    // rolls against a broad source. No threshold on individual grains.
    float facing = dot(.77*packSlope+.82*baseN.xz,uSunDir.xz)+.054*crest;
    float horizon = .36+.356*facing*inversesqrt(.015+facing*facing);
    horizon *= uAlpineSun.w*(.09+.91*tlLocalSun)*(.4+.6*tlSkySample.b)*(.52+.48*tlSnowSun)
               *(1.-trees*.74)*(1.-rock*.75);
    irradiance += vec3(2.02,.934,.283)*horizon;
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
    float transmission = phase*phase*rim*(.037+.168*powder)*(1.-rock);
    #ifdef SNOW_BANK
      transmission+=vLoose*max(pillow,0.)*rim*(.017+.124*phase);
      reflectedLight.directDiffuse*=1.+vLoose*(.16*min(pillow,0.)+.064*max(pillow,0.));
    #endif
    float mirror = saturate(2.*lightCos*mu-dot(geometryViewDir,directLight.direction));
    float reflection = pow(mirror,16.)*(.012+.152*ice)*(.19+.81*rim)*(1.-.72*uAlpineSun.w);
    // Broad grazing reflection on compressed ice only. The same
    // shadowed sun term as the snow keeps this out of unlit troughs.
    reflection+=ice*ice*phase*phase*rim*mirror*.064*(1.-uAlpineSun.w)*groomed;
    float glint = sparkle*(.36+.64*mirror)*smoothstep(.01,.23,lightCos);
    // Round the diffuse shoulder in linear light, preserving hue. Let
    // a few crystals reach the camera's full highlight range.
    float excess = max(0.,reflectedLight.directDiffuse.g-.54);
    reflectedLight.directDiffuse *= (1.-cornice)*(1.-.195*excess/(.79+excess));
    reflectedLight.directDiffuse += directLight.color*daylight*(transmission+reflection+.89*glint);
  #endif

  if (uNightFactor>.48) {
    float wave = .5+.5*sin(xz.x*.115+xz.y*.085);
    float lit = smoothstep(.10,.58,piste);
    float spill = smoothstep(.01,.36,piste)*(1.-lit);
    totalEmissiveRadiance += vec3(.95,.90,.80)*(.78+.30*wave)
      *(.44*lit+.14*spill)*(1.+ribShade)*smoothstep(.48,.95,uNightFactor);
  }
`;

export function terrainMaterial(t: TerrainField, mobile: boolean, kind: 'ground' | 'park' | 'bank' = 'ground') {
  const mat = new THREE.MeshLambertMaterial({vertexColors:kind==='park'});
  if (kind==='bank') mat.defines = {SNOW_BANK:1};
  mat.customProgramCacheKey = () => 'snow-'+kind+(mobile?'-mobile':'-desktop');
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, t.shaderUniforms, {
      uWinterCover: {value:t.winterCover.texture},
      uCutMap: {value:t.imprint.field},
      uCutOrigin: {value:t.imprint.origin},
      uDistrict: {value:t.district},
      uWear: {value:t.traffic},
      uDoors: {value:t.doors.entries},
      uErosion: {value:t.scree},
      uTimber: {value:t.timber},
      uBaseElev: {value:t.meta?.baseElev ?? 0},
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
