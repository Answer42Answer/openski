import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { imprintAt } from './SnowCover';

// Inferred from the desired chase view, not a measurement at these
// resorts. Eighty teeth per 4.48 m pass, with a final overlapping strip.
const pitch=.056;
const smooth=THREE.MathUtils.smoothstep;

/** CPU contact signal at blade scale. Use the same run envelope,
 * inferred traffic, packed abrasion maps and live imprint as the shader.
 * Never sample the oscillating ridge phase or a screen-space LOD here. */
function channel(map:THREE.DataTexture,u:number,v:number,c:number){
  const n=map.image.width,data=map.image.data as Uint8Array;
  const x=u*n-.5,z=(map.flipY?1-v:v)*n-.5,i=Math.floor(x),j=Math.floor(z);
  const k=j&(n-1),l=(j+1)&(n-1),a=i&(n-1),b=(i+1)&(n-1);
  const f=x-i,g=z-j;
  return ((data[(k*n+a)*4+c]*(1-f)+data[(k*n+b)*4+c]*f)*(1-g)
         +(data[(l*n+a)*4+c]*(1-f)+data[(l*n+b)*4+c]*f)*g)/255;
}

function flowAt(map:THREE.DataTexture,u:number,v:number,c:number){
  const n=map.image.width,data=map.image.data as Uint16Array;
  const x=u*n-.5,z=v*n-.5,i=Math.floor(x),j=Math.floor(z);
  const k=(j*n+i)*4+c,l=k+4*n,f=x-i,g=z-j;
  const read=THREE.DataUtils.fromHalfFloat;
  return (read(data[k])*(1-f)+read(data[k+4])*f)*(1-g)+(read(data[l])*(1-f)+read(data[l+4])*f)*g;
}

export function corduroyStrength(t:TerrainField,x:number,z:number){
  const run=t.cover?.runMask(x,z)??0;
  if(run<.29)return 0;
  const uniforms=t.shaderUniforms,bounds=uniforms.uFlowBounds.value;
  const flow=uniforms.uTrailFlowMap.value,noise=uniforms.uNoiseTex.value;
  const u=(x-bounds.x)/bounds.z,v=(z-bounds.y)/bounds.w;
  const lateral=flowAt(flow,u,v,1),rx=flowAt(flow,u,v,2),rz=flowAt(flow,u,v,3);
  const traffic=Math.sqrt(rx*rx+rz*rz);
  const lane=1-smooth(Math.abs(lateral),4,31);
  const time=uniforms.uSnowUse.value;
  const dx=t.getBaseHeight(x+.5,z)-t.getBaseHeight(x-.5,z);
  const dz=t.getBaseHeight(x,z+.5)-t.getBaseHeight(x,z-.5);
  const slope=1-smooth(1/Math.sqrt(1+dx*dx+dz*dz),.79,.991);
  const rate=time*(.24+.87*traffic+.24*lane+.19*slope);
  const h=channel(noise,x*.0046,z*.0097,2),a=channel(noise,x*.0046,z*.0097,3);
  const s=x*.029+h*.053,p=z*.029+a*.053;
  const crest=.64*(channel(noise,s,p,2)-.58)+.36*(h-.58);
  const abrasion=.54*channel(noise,s,p,3)+.46*a-.22*crest;
  const worn=smooth(abrasion+.79*rate,.48,1.39);
  const bearing=Math.abs(rx)/Math.max(.001,traffic);
  const dents=t.traffic?(channel(t.traffic,lateral/42+.034*a,
    (bearing>.71?z:x)/42+.034*h,1)-128/255)*smooth(Math.abs(bearing-.71),0,.11):0;
  const marks=Math.abs(dents*run)*(.21+.69*Math.min(1.25,rate));
  const intact=1-.46*worn*worn;
  return (1-smooth(t.cover?.apron?.at(x,z)??0,.55,1))*smooth(run,.29,.84)*intact*(1-smooth(marks,.033,.19))
    *(1-smooth(Math.abs(imprintAt(t,x,z)),.01,.39));
}

export const groomerFlow=/* glsl */`
  // Hardware bilinear weights may have only eight fractional bits.
  // At 4 m/texel a single step would move the finish by half a rib.
  // Reuse the same four taps for the whole flow field at close range.
  vec4 snowFlow(vec2 uv,float distanceM,float drift,out vec3 seam) {
    seam=vec3(0.);
    #ifdef SNOW_MOBILE
      if (distanceM>=38.) return textureLod(uTrailFlowMap,uv,0.);
    #else
      if (distanceM>=86.) return textureLod(uTrailFlowMap,uv,0.);
    #endif
    ivec2 size = textureSize(uTrailFlowMap,0);
    vec2 p = clamp(uv*vec2(size)-.5,vec2(0.),vec2(size-1));
    ivec2 i = ivec2(p), j = min(i+1,size-1);
    vec2 f = fract(p);
    vec4 a = texelFetch(uTrailFlowMap,i,0);
    vec4 b = texelFetch(uTrailFlowMap,ivec2(j.x,i.y),0);
    vec4 c = texelFetch(uTrailFlowMap,ivec2(i.x,j.y),0);
    vec4 d = texelFetch(uTrailFlowMap,j,0);
    vec4 flow=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    if(flow.r<=.01)return flow;

    // Across a switchback or fork the two lateral origins can differ
    // by tens of metres, sometimes with opposite signs. Detect cells
    // that cannot be one local distance field. This test is constant
    // throughout a cell, unlike a confidence test on the pixel gradient.
    vec2 cell=uFlowBounds.zw/vec2(size);
    vec2 axis=a.ba/max(.001,length(a.ba));
    vec2 stepM=cell*axis;
    vec3 miss=vec3(b.g,c.g,d.g)-a.g-vec3(stepM,stepM.x+stepM.y);
    vec3 turn=vec3(dot(axis,b.ba),dot(axis,c.ba),dot(axis,d.ba));
    vec3 split=max(step(vec3(.47*min(cell.x,cell.y)),abs(miss)),step(turn,vec3(.05)));
    // Cubic weights and a local tangent at the weighted centre give
    // matching gradients at cell edges and reproduce straight runs
    // exactly. Keep the original bilinear run mask for the snowbank.
    vec2 basis=f*f*(3.-2.*f);
    vec4 w=vec4(1.-basis.x,basis.x,1.-basis.x,basis.x)
          *vec4(1.-basis.y,1.-basis.y,basis.y,basis.y);
    float share=dot(w.yzw,split);
    if(share>0.){
      // Continue only the dominant pass up to a narrow overlap.
      // Follow the existing wind drift to avoid a perfectly straight
      // grid boundary. Slope the lip along the local change in share.
      float cut=share-.5-clamp(drift,-.12,.12);
      vec4 side=vec4(0.,split);
      w*=cut>0.?side:1.-side;
      w/=cut>0.?share:1.-share;
      vec2 slope=mix(split.xy,split.zz-split.yx,basis.yx);
      seam.z=1.-smoothstep(.009,.047,abs(cut));
      seam.xy=slope*(cut*3.3*seam.z);
    }
    flow.gba=a.gba*w.x+b.gba*w.y+c.gba*w.z+d.gba*w.w;
    vec2 centre=vec2(w.y+w.w,w.z+w.w);
    vec2 right=flow.ba/max(.001,length(flow.ba));
    flow.g+=dot((f-centre)*cell,right);
    return flow;
  }
`;

// Only the physical pitch drives the near normal. At subpixel sizes
// retain the low-frequency modulation of pairs and sets of four teeth,
// never the unresolved carrier. Filter each frequency before Nyquist.
export const combRelief=/* glsl */`
  float comb=(1.-smoothstep(.55,1.,apron))*(1.-.74*joinLip)*smoothstep(.29,.84,run)*(1.-crushed)
    *(1.-.46*worn*worn)
    *(1.-smoothstep(.033,.19,abs(marks)*aging));
  #ifdef SNOW_MOBILE
    comb*=1.-smoothstep(26.,38.,camD);
  #else
    comb*=1.-smoothstep(58.,86.,camD);
  #endif
  if(comb>.001){
    float frequency=footprint/${pitch};
    vec3 keep=1.-smoothstep(vec3(.205),vec3(.458),frequency*vec3(1.,.5,.25));
    vec3 weights=vec3(keep.x,(1.-keep.x)*keep.y,(1.-keep.y)*keep.z);
    float teeth=(6.2831853/${pitch})*lateral+.53*roll.a+.28*dust;
    // A rounded ~5.6 mm peak-to-valley finish. One analytical view
    // offset across the ribs, capped for shallow rays. The derivative
    // supplies the signed normal for raking sun from either side.
    float phase=teeth;
    if(keep.x>.0){
      float side=clamp(dot(eye.xz,across)/max(.32,nv),-1.4,1.4);
      phase+=.29*side*cos(teeth)*keep.x;
    }
    float crumbs=smoothstep(.08,.32,dust+.26*(roll.a-.5));
    comb*=clamp(1.+.56*crest+.42*dust-.76*crumbs,.13,1.15);
    float ridge=cos(phase);
    float rake=uAlpineSun.w*dot(across,uSunDir.xz);
    float flank=sin(phase);
    float group=0.;
    if(keep.x<1.)group=dot(weights.yz,vec2(.123+.052*abs(rake),.08)*cos(vec2(.5,.25)*teeth));
    ribTilt=.314*comb*weights.x*flank*(1.-.23*uAlpineSun.w);
    ribShade=comb*(weights.x*(.168*ridge-.046+.105*rake*flank)+group);
    col*=1.+ribShade;
  }
`;
