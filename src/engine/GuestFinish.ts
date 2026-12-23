import type * as THREE from 'three';

// Inferred tailoring in the neutral body frame of build_crowd.py. Both
// styles share a pattern, but the snowboarder's hips turn .96 radians.
// Capture it before blending poses, then shape the cloth along the posed
// normal. Never move a glove joint, ski base, pole or binding.
export function finishGuest(s:THREE.WebGLProgramParametersWithUniforms,coat:boolean,board:boolean,mobile:boolean){
  const decl='varying vec4 vFit;\n';
  s.uniforms.uGuestCut={value:new Float32Array(board?[.57352,.81919,-.81919,.57352]:[1,0,0,1])};
  s.vertexShader='uniform mat2 uGuestCut; attribute float guestCurve;\n'+decl+s.vertexShader.replace('#include <project_vertex>',`
    float nearGuest=1.-smoothstep(${mobile?'6.25,8.45':'8.,11.85'},length((modelViewMatrix*instanceMatrix[3]).xyz));
    vec3 panelPoint=position;
    panelPoint.xz=uGuestCut*(position.xz-vec2(0.,.084));
    vFit=vec4(panelPoint,nearGuest);
    ${coat?'vGuest.xz=panelPoint.xz+vec2(0.,.084);':''}
    float tuckGuest=0.;
    if(nearGuest>0.){
      ${coat?`
        float sleeveFit=smoothstep(.245,.323,abs(panelPoint.x));
        float dartLine=panelPoint.y-.958+.38*(abs(panelPoint.x)-.38)+.237*panelPoint.z;
        float pleats=1.-smoothstep(.011,.101,abs(dartLine));
        float bunch=sin(94.*dartLine)*pleats*.009;
        float waistFit=(1.-smoothstep(.025,.118,abs(panelPoint.y-.937)));
        tuckGuest=sleeveFit*(.009+bunch)*smoothstep(.87,.956,panelPoint.y)+
          (1.-sleeveFit)*waistFit*(.011+.007*sin(112.*panelPoint.y+panelPoint.x*25.));
      `:`
        // The pants have a blue-grey base tint with baked occlusion.
        // Exclude the silver pole shafts sharing this draw.
        vec3 clothTag=color.rgb-vec3(.041,.053,.074);
        float bootTop=step(dot(clothTag,clothTag),.0018)*smoothstep(.22,.34,position.y)
          *(1.-smoothstep(.51,.61,position.y));
        tuckGuest=bootTop*(.009+.006*sin(position.y*88.+position.z*23.));
      `}
    }
    transformed-=objectNormal*(nearGuest*tuckGuest+(1.-nearGuest)*guestCurve);
    #include <project_vertex>`);
  s.fragmentShader=decl+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    if(vFit.w>0.){
      ${coat?`
        vec2 cut=vFit.xy+vFit.z*vec2(.35,.63);
        float stepWidth=clamp(.64*fwidth(vFit.x),.0009,.007);
        float frontChest=(1.-smoothstep(-.178,-.113,vFit.z))*(1.-smoothstep(.192,.234,abs(vFit.x)));
        float storm=1.-smoothstep(.006,.007+stepWidth,abs(vFit.x));
        float tooth=1.-smoothstep(.001,.002+stepWidth,abs(vFit.x));
        float pocketZip=abs(vFit.x-.086+.14*(vFit.y-1.08));
        float chestWelt=(1.-smoothstep(.007,.009+stepWidth,pocketZip))*
          (1.-smoothstep(.063,.069,abs(vFit.y-1.088)));
        float dart=abs(vFit.y-1.308+.64*abs(vFit.x)+.12*vFit.z);
        float stitch=1.-smoothstep(.001,.002+stepWidth,dart);
        float yokeLine=1.-smoothstep(.001,.002+stepWidth,abs(dart-.005));
        vec2 filterWidth=fwidth(cut);
        vec2 fabricGrid=(1.-smoothstep(vec2(.02),vec2(.145)+filterWidth*32.,abs(fract(cut*111.)-.5)))
          *(1.-smoothstep(vec2(.0015),vec2(.005),filterWidth));
        float panelShade=.24*stitch+.083*max(fabricGrid.x,fabricGrid.y);
        diffuseColor.rgb*=1.-vFit.w*(panelShade+frontChest*(.54*storm+.63*chestWelt));
        diffuseColor.rgb+=vFit.w*(.046*frontChest*tooth+.027*yokeLine);
        roughnessFactor=mix(roughnessFactor,.92,vFit.w);
      `:`
        // A bound lens and helmet rim, woven goggle strap, kneecap
        // reinforcement and an inset thigh pocket under the powder skirt.
        float rim=1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.);
        float gasket=smoothstep(.48,.92,rim);
        float shellMark=abs(vFit.y-1.508+.063*vFit.z);
        float piping=1.-smoothstep(.00085,.002+fwidth(shellMark),shellMark);
        diffuseColor.rgb*=1.-vFit.w*(lens*.52*gasket+hat*.38*piping);
        float seamBand=abs(vFit.y-.508-.18*vFit.z);
        float kneePatch=(1.-smoothstep(.069,.079,seamBand))*pants;
        float kneel=1.-smoothstep(.001,.004,abs(seamBand-.066));
        float zipLine=1.-smoothstep(.002,.005,abs(vFit.y-.637-.06*vFit.x));
        float knit=cos(vFit.y*825.)*(1.-smoothstep(.001,.004,fwidth(vFit.y)));
        diffuseColor.rgb*=1.+vFit.w*(hat*(.14*rim-.26*rim*rim)+band*.14*knit
          +pants*(.31*kneel-.63*zipLine)-.23*kneePatch);
        roughnessFactor=mix(roughnessFactor,.91,vFit.w*pants);
      `}
    }`);
}
