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

// Classify once, using the quantized samples the shader actually reads.
// The lower half keeps the original bilinear field for distance and banks.
// The upper half replaces corner A in a normal cell. Its R is either the
// original mask [0,1], -1 for empty, 2 for a straight interior, 3 for
// a fork at a bank, or 8 + a three-bit B/C/D split for an interior fork.
// Only at a fork touching a bank do we need both a split and four masks.
export function bakeGroomerCells(data:Uint16Array,n:number,width:number,height:number) {
  const read=THREE.DataUtils.fromHalfFloat, half=THREE.DataUtils.toHalfFloat;
  const empty=half(-1),one=half(1),straight=half(2),fork=half(3);
  const dx=width/n,dz=height/n,limit=.47*Math.min(dx,dz);
  const row=4*n,offset=row*n;
  const vacant=(i:number)=>!(data[i]|data[i+1]|data[i+2]|data[i+3]);
  data.set(data.subarray(0,offset),offset);
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const a=z*row+x*4,b=x+1<n?a+4:a,c=z+1<n?a+row:a,d=c+b-a;
    if(!(data[a]|data[b]|data[c]|data[d])){
      // Outside a trail there can still be lateral and traffic data
      // used by adjacent groomed aprons. Only skip genuinely empty cells.
      if(vacant(a)&&vacant(b)&&vacant(c)&&vacant(d))data[a+offset]=empty;
      continue;
    }
    const rx=read(data[a+2]),rz=read(data[a+3]);
    const scale=1/Math.max(.001,Math.sqrt(rx*rx+rz*rz));
    const ax=rx*scale,az=rz*scale,lat=read(data[a+1]);
    const different=(i:number,step:number)=>Math.abs(read(data[i+1])-lat-step)>=limit
      || ax*read(data[i+2])+az*read(data[i+3])<=.05;
    const ab=different(b,ax*dx),ac=different(c,az*dz),ad=different(d,ax*dx+az*dz);
    const p=a+offset;
    const full=data[a]===one && data[b]===one && data[c]===one && data[d]===one;
    if(ab||ac||ad){
      if(full){
        data[p]=half(8+Number(ab)+2*Number(ac)+4*Number(ad));
        continue;
      }
      data[p]=fork;
      data[p+1]=ab?one:0;
      data[p+2]=ac?one:0;
      data[p+3]=ad?one:0;
    }else if(full &&
      data[a+2]===data[b+2] && data[a+2]===data[c+2] && data[a+2]===data[d+2] &&
      data[a+3]===data[b+3] && data[a+3]===data[c+3] && data[a+3]===data[d+3]){
      data[p]=straight;
      data[p+1]=data[b+1];
      data[p+2]=data[c+1];
      data[p+3]=data[d+1];
    }
  }
}

export const groomerFlow=/* glsl */`
  vec4 filteredFlow(vec2 uv){
    // Keep the bilinear footprint inside the original square.
    uv.y=min(uv.y,1.-.5/float(textureSize(uTrailFlowMap,0).x));
    return textureLod(uTrailFlowMap,uv*vec2(1.,.5),0.);
  }
  // Manual weights keep the comb phase continuous below the subtexel
  // precision of hardware bilinear interpolation. Do the bank mask
  // bilinearly and the lateral coordinate in the local tangent frame.
  vec4 refineFlow(vec2 p,vec4 a,bool fork,float drift,out vec3 seam,out vec2 shift){
    seam=vec3(0.);
    shift=vec2(0.);
    ivec2 size=textureSize(uTrailFlowMap,0).xx;
    ivec2 i=ivec2(p),j=min(i+1,size-1);
    vec2 f=fract(p);
    vec2 cell=uFlowBounds.zw/vec2(size);
    vec2 basis=f*f*(3.-2.*f);
    vec4 w=vec4(1.-basis.x,basis.x,1.-basis.x,basis.x)
          *vec4(1.-basis.y,1.-basis.y,basis.y,basis.y);
    if(!fork && a.r==2.){
      vec4 origin=texelFetch(uTrailFlowMap,i,0);
      shift=(f-basis)*cell;
      return vec4(1.,dot(vec4(origin.g,a.gba),w),origin.ba);
    }
    ivec2 ib=ivec2(j.x,i.y),ic=ivec2(i.x,j.y);
    if(fork){
      bool full=a.r>=8.;
      vec3 split=full?vec3(min(ivec3(1),ivec3(int(a.r)) & ivec3(1,2,4))):a.gba;
      float share=dot(w.yzw,split);
      float cut=share-.5-clamp(drift,-.12,.12);
      vec4 side=vec4(0.,split);
      w*=cut>0.?side:1.-side;
      w/=cut>0.?share:1.-share;
      vec2 slope=mix(split.xy,split.zz-split.yx,basis.yx);
      seam.z=1.-smoothstep(.009,.047,abs(cut));
      seam.xy=slope*(cut*3.3*seam.z);
      if(full){
        // A fork can fill the foreground. No mask interpolation here,
        // so never fetch a corner excluded by the overlap.
        vec3 value=a.gba*w.x;
        if(w.y>0.)value+=texelFetch(uTrailFlowMap,ib,0).gba*w.y;
        if(w.z>0.)value+=texelFetch(uTrailFlowMap,ic,0).gba*w.z;
        if(w.w>0.)value+=texelFetch(uTrailFlowMap,j,0).gba*w.w;
        shift=(f-vec2(w.y+w.w,w.z+w.w))*cell;
        return vec4(1.,value);
      }
      a=texelFetch(uTrailFlowMap,i,0);
    }
    vec4 b=texelFetch(uTrailFlowMap,ib,0);
    vec4 c=texelFetch(uTrailFlowMap,ic,0);
    vec4 d=texelFetch(uTrailFlowMap,j,0);
    float run=mix(mix(a.r,b.r,f.x),mix(c.r,d.r,f.x),f.y);
    if(run<=.01){
      seam=vec3(0.);
      return vec4(run,mix(mix(a.gba,b.gba,f.x),mix(c.gba,d.gba,f.x),f.y));
    }
    shift=(f-vec2(w.y+w.w,w.z+w.w))*cell;
    return vec4(run,a.gba*w.x+b.gba*w.y+c.gba*w.z+d.gba*w.w);
  }

  vec4 snowFlow(vec2 uv,float distanceM,out vec2 grid,out vec2 shift) {
    grid=vec2(0.);
    shift=vec2(0.);
    #ifdef SNOW_MOBILE
      if (distanceM>=38.) return filteredFlow(uv);
    #else
      if (distanceM>=86.) return filteredFlow(uv);
    #endif
    int n=textureSize(uTrailFlowMap,0).x;
    grid=clamp(uv*float(n)-.5,vec2(0.),vec2(n-1));
    vec4 a=texelFetch(uTrailFlowMap,ivec2(grid)+ivec2(0,n),0);
    if(a.r<0.)return vec4(0.);
    // Defer just the fork cells until the wind samples are available.
    if(a.r>=3.)return a;
    vec3 unused;
    return refineFlow(grid,a,false,0.,unused,shift);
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
  if(comb>.001 && footprint<4.*.458*${pitch}){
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
