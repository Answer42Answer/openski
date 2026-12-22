// All cut and finish details are inferred. Positions are metres.
// The belt constrains the top of each front panel. On flexion the
// distance to the thigh shortens first on the loaded side. Fan the
// displaced cloth diagonally towards the stiffer zipper. Apply the
// same radial displacement to the zip, webbing and both shadow maps.
export const waistDarts = /* glsl */ `
  float waistDart(vec3 p,vec4 motion,vec4 bend) {
    float belt=smoothstep(.942,1.013,p.y)*(1.-smoothstep(1.073,1.232,p.y));
    if(belt<=0.)return 0.;
    float load=smoothstep(.07,1.41,bend.x);
    // A clamped linear vent changes slope abruptly at the side seam.
    float side=sin(clamp(p.x*6.3,-1.57,1.57));
    float flank=side*side;
    float turn=clamp(motion.z*side,-.95,.95);
    float fold=p.y-1.052+.041*(load-.36)-.024*turn+.028*flank+.017*side;
    float vent=motion.y*(.011*sin(7.2*motion.x+3.8*side)+.006*cos(3.9*motion.x-6.4*side));
    float offset=fold+vent*flank+.017*motion.w;
    vec4 d=vec4(offset+.074-.029*side,offset+.034,offset-.006+.057*flank,offset-.088-.037*side);
    d*=mix(vec4(29.,42.,32.,31.),vec4(24.,32.,24.,28.),flank);
    float ridges=dot(exp(-d*d),vec4(.015,-.016,.019,-.009));
    float slack=(.59+.58*load+.35*turn)*(1.-.32*flank*flank);
    return belt*ridges*slack*(.34+.77*smoothstep(.008,.129,abs(p.x)))*(1.-.59*smoothstep(.05,.15,p.z));
  }
`;

export const gusset=/* glsl */`
      float gusset(float h,float flank,float give,float lag){
        float fold=h+.46*lag+.022*flank;
        vec2 root=vec2(fold+.043-.025*flank,fold-.038+.036*flank);
        vec4 k=vec4(root.x+.029,root.x-.005,root.y+.004,root.y-.023);
        k*=vec4(57.,89.,81.,54.);
        vec4 curve=exp(-k*k);
        return dot(curve,vec4(.010,-.012,-.011,.011))*give;
      }
`;

// The seam locations are in metres on the unposed pattern. Filter each
// thread separately. Subpixel ripstop must converge to the mean dye.
export const ripstop=/* glsl */`
  vec2 uvCloth=vec2(vTailor.x+vTailor.z*.63,vTailor.y-vTailor.z*.46);
  vec2 pitch=fwidth(uvCloth);
  vec2 fidelity=1.-smoothstep(vec2(.0021),vec2(.0067),pitch);
  float fade=max(fidelity.x,fidelity.y);
  vec2 cell=abs(fract(uvCloth*112.)-.5);
  vec2 tape=(1.-smoothstep(vec2(.016),vec2(.132)+pitch*39.,cell))*fidelity;
  float diagonal=uvCloth.x-.63*uvCloth.y;
  float twill=sin(1700.*diagonal)*(1.-smoothstep(.00065,.00192,fwidth(diagonal)));
  diffuseColor.rgb*=1.018-.095*max(tape.x,tape.y)+.062*twill;
`;

// Work before tone mapping, on coloured woven panels only. The highlight
// rolloff is proportional across RGB so dye retains hue under strong sun.
// Leave white panels, snow, metal and the visor on the normal light path.
export const dyedCloth=/* glsl */`
  float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
  float ink=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
  float chroma=ink-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
  float pigment=smoothstep(.075,.41,chroma);
  vec3 dye=clamp(diffuseColor.rgb/max(ink,.001),0.,1.);
  float lit=pigment*smoothstep(.19,1.26,peak);
  outgoingLight*=mix(vec3(1.),.59+.41*sqrt(dye),lit)/(1.+.36*lit*max(0.,peak-.57));
  #include <opaque_fragment>
`;

export const pockets=/* glsl */`
  // Left chest radio pocket, sealed tape and contrasting zipper garage.
  float torsoPanel=front*(1.-smoothstep(.187,.222,arm));
  float pocketH=vTailor.y-1.277;
  float placket=vTailor.x-.077+.14*pocketH;
  float zipAA=clamp(fwidth(placket)*.6,.00065,.005);
  float welt=1.-smoothstep(.008,.008+zipAA,abs(placket));
  float garage=1.-smoothstep(.014,.014+zipAA,abs(placket));
  float entry=1.-smoothstep(.074,.079,abs(pocketH));
  float tapeEdge=1.-smoothstep(.0009,.0009+zipAA,abs(abs(placket)-.012));
  diffuseColor.rgb*=1.-torsoPanel*(entry*(.78*welt+.24*tapeEdge)
    +.49*garage*(1.-smoothstep(.008,.011,abs(pocketH-.086))));
  float tab=torsoPanel*(1.-smoothstep(.0035,.0055,abs(placket+.004-.13*(pocketH-.06))))
    *(1.-smoothstep(.014,.016,abs(pocketH-.06)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.39,.403),tab);
  // Articulated front and back side panels terminate under the arm.
  float cut=arm-.159-.113*(vTailor.y-1.12)-.19*abs(vTailor.z);
  float lock=clamp(.68*fwidth(cut),.001,.005);
  float seam=1.-smoothstep(.0009,.0015+lock,abs(cut));
  float gusset=smoothstep(-lock,lock,cut);
  float flank=(1.-smoothstep(.247,.276,arm))*(1.-smoothstep(1.31,1.414,vTailor.y));
  diffuseColor.rgb*=1.-flank*(.36*seam+.17*gusset);
  diffuseColor.rgb+=.026*flank*(1.-smoothstep(.00081,.001+lock,abs(cut-.004)));
  // Back yoke below the shoulder blades. A folded rear vent and its
  // narrow reflective edge continue around the visible sides of the pack.
  float rearPanel=smoothstep(.079,.14,vTailor.z)*(1.-smoothstep(.201,.246,arm));
  float rearVent=vTailor.y-1.29+.31*arm;
  float rollAA=clamp(fwidth(rearVent),.001,.01);
  diffuseColor.rgb*=1.-rearPanel*(.13*smoothstep(-rollAA,rollAA,rearVent)
    +.38*(1.-smoothstep(.003,.004+rollAA,abs(rearVent))));
  diffuseColor.rgb+=rearPanel*.081*(1.-smoothstep(.001,.0015+rollAA,abs(rearVent-.008)));
`;

// Weight the turn-under towards vertical after skinning. The front still
// sits on the thighs. Use this same correction in both shadow passes.
export const hang=/* glsl */`
  #include <skinning_vertex>
  if(hem>0.){
    vec3 gravity=-normalize(vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y));
    float drop=hem*backPanel*(.036+.022*uFlex.y+.012*flex);
    transformed+=gravity*drop;
  }
`;
