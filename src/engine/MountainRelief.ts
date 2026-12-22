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
  // Signed openness from the survey is positive at a crest and negative
  // in a gully. Break the slope along its contour, so adjacent aspects
  // respond to the actual sun instead of a painted light/dark texture.
  // Inferred strata and overhangs affect illumination only. Output is
  // (normal offset XZ, exposed ledge fraction, leeward occlusion).
  vec4 rockFace(vec2 grade,vec2 bend,float gap,float y,vec3 wall,vec3 debris,vec2 sun,float span){
    float slope2=dot(grade,grade);
    vec2 fall=grade*inversesqrt(.0025+slope2);
    vec2 contour=vec2(-fall.y,fall.x);
    float shoulder=smoothstep(.025,.26,gap);
    float groove=smoothstep(.026,.24,-gap);
    // Positive openness and an aspect into the inferred NW wind
    // favour scour. Narrow concavities hold snow even on steep slopes.
    float wind=dot(grade,vec2(-.86,-.51));
    float scour=shoulder*smoothstep(.017,.165,slope2+.18*wind);
    float steep=smoothstep(.039,.26,slope2+.068*scour);
    float bedding=0.;
    #ifndef SNOW_MOBILE
      bedding=sin(.263*y+5.6*wall.b+3.2*debris.b)*(1.-smoothstep(3.,11.,span));
    #endif
    float broken=.19*bedding+(.5-wall.b)+.46*(.5-debris.b);
    float ledge=steep*smoothstep(-.133,.245,broken+.21*scour-.27*groove);
    // High-pass the surveyed fall line against the coarser mesh.
    // Keep lateral deviations on drainage walls. Let the snow settle
    // over roughness in the thalweg without painting a black stripe.
    float bank=smoothstep(.015,.14,abs(gap));
    vec2 ribs=bend*(.26+.78*bank)+contour*dot(contour,bend)*bank;
    vec2 axial=contour*(wall.r-.5)+fall*(.5-wall.g);
    vec2 relief=grade*(.41*shoulder+.28*groove+.25*ledge)+ribs
      +(axial*(.12+.87*steep+.44*scour)+vec2(debris.r-.5,.5-debris.g)*(.13+.53*steep))*(1.-.74*groove);
    float lee=smoothstep(-.22,.61,-dot(fall,sun));
    float shade=lee*shoulder*(.29+.41*steep)*(.9-.39*bedding);
    return vec4(relief,max(ledge,.66*scour),shade);
  }
`;

// Z11 outer DEM. All offsets are shading normals, never vertex positions.
// Fold and fissure share their wall samples with the ridge response.
export const vistaSurface=/* glsl */`
  vec3 baseN = normalize(vNormalW);
  vec3 face = surveySlope(vWorldPos.xz,baseN);
  vec2 bend = clamp(face.xy-baseN.xz,-.19,.19);
  vec2 grade = mix(baseN.xz,face.xy,.966);
  float slope = length(grade);
  float ridgeLine=clamp(face.b,-.36,.34);
  vec3 sDir=normalize(uSunDir);
  float y=vWorldPos.y+uBaseElev;

  vec2 rockUV=vWorldPos.xz*.0013+vec2(.00034,.00073)*y;
  vec2 rx=dFdx(rockUV),ry=dFdy(rockUV);
  float nMacro=fbm(vWorldPos.xz*.0012+y*.0015);
  vec3 fold=texture2D(uRelief,mat2(.6,.8,-.8,.6)*rockUV*.28).rgb;
  vec3 detail=textureGrad(uRelief,rockUV+vec2(.081*nMacro,.064*fold.b),rx*.78,ry*.78).rgb;
  vec3 fissure=textureGrad(uRelief,rockUV*3.13+vec2(.033*detail.b,.061*nMacro),rx*2.63,ry*2.63).rgb;
  #ifdef SNOW_MOBILE
    vec3 chip=detail;
  #else
    vec3 chip=wallSample(uRelief,vWorldPos,baseN,vec2(.0047,.0097),.13*fold.rg);
  #endif
  vec4 facets=rockFace(grade,bend,face.b,vWorldPos.y,chip,fissure,sDir.xz,fwidth(y));
  float cornice=facets.w;
  float exposure=smoothstep(.092,.413,slope+.13*(nMacro-.51)+.094*(fold.b-.45));
  vec2 flutes=(detail.rg-.5)*.73+(fold.rg-.5)*.27;
  vec2 xy=grade+facets.xy+flutes*vec2(1.,-1.)*(.14+.75*exposure);
  vec3 n=normalize(vec3(xy.x,sqrt(max(.035,1.-dot(grade,grade))),xy.y));

  // Winter coverage anchors the bare rock. Favor contiguous exposed
  // faces over thin dark streaks along every drainage line.
  vec3 measured=winterMask(vWorldPos.xz,(bend+chip.rg-.5)*(.39*exposure));
  float branch=.49*ridgeLine+.26*dot(bend,vec2(.65,.76));
  float rubble=.67*(.49-detail.b)+.32*(fold.b-.5)+.36*(.51-fissure.b);
  float bare=clamp(measured.x+.24*measured.z+.17*rubble+.063*branch,0.,1.);
  float mantle=smoothstep(.184,.785,bare);
  float cliff=smoothstep(.317,.656,slope+.58*rubble+.38*branch)*(.18+.63*exposure);
  float stone=max(bare*(.12+.24*exposure),mantle*(.46+.41*exposure));
  float cliffMask=mix(cliff,max(stone,cliff*(.08+.47*mantle)),measured.y);
  cliffMask=max(cliffMask,facets.z*(.67+.24*bare));
  cliffMask*=1.-.81*smoothstep(.03,.24,-ridgeLine)*(1.-.52*measured.x);

  vec3 granite=mix(vec3(.106,.111,.119),vec3(.214,.173,.134),smoothstep(-.25,.27,branch+rubble));
  vec3 winterSnow=mix(vec3(.69,.79,.9),vec3(.95,.96,.99),.22+nMacro*.51+detail.b*.29);
  vec3 albedo=mix(winterSnow,granite*(.56+.92*detail.b),cliffMask);
  albedo*=1.-.22*measured.y*measured.x-.31*measured.z+.14*abs(ridgeLine)+.11*(detail.b-fold.b);
`;
