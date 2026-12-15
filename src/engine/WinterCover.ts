import * as THREE from 'three';

// Terrain and horizon sample one material field. Only the outer part of
// the wide survey uses variable spacing. Physics always uses the real DEM.
export const coverSize=(site:string)=>site==='jiangjunshan'?2048:1360;
export const coverSites = new Set([
  'jiangjunshan','silkroad','kunlun','baiyun','jikepulin','koktokay',
  'nalati','qinggeli','sayram','shennongjia','tianchi',
  'hl_yabuli','hl_jihua','jl_beidahu','jl_songhuahu','jl_wanfeng',
  'jl_changbaishan_wanda','jl_changbaishan_luneng','jl_miaoxiangshan','jl_lianhuashan','ln_dongbeiya',
]);
export class WinterCover {
  readonly texture=new THREE.DataTexture(new Uint8Array(1),1,1,THREE.RedFormat);
  constructor(mobile=false){
    this.texture.anisotropy=mobile?2:5;
    this.texture.magFilter=THREE.LinearFilter;
    this.texture.minFilter=THREE.LinearMipMapLinearFilter;
    this.texture.generateMipmaps=true;
    this.texture.needsUpdate=true;
  }
  async load(dir:string){
    const site=dir.split('/').pop()!;
    const size=coverSize(site);
    try{
      const response=await fetch(dir+'/winter_cover.bin'+(site==='jiangjunshan'?'?v=6':''));
      if(!response.ok)return;
      let raw=await response.arrayBuffer();
      if(raw.byteLength!==size*size){
        const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
        raw=await new Response(stream).arrayBuffer();
      }
      if(raw.byteLength!==size*size)return;
      this.texture.image={width:size,height:size,data:new Uint8Array(raw)};
      this.texture.needsUpdate=true;
    }catch{
      // Retain slope-based snow deposition on older browsers or partial caches.
    }
  }
}

// Project at the vertices on the horizon. The inner 8.4 km grid lies
// wholly inside the 10.24 km linear segment of the wide field.
export const winterProjection = /* glsl */`
  uniform sampler2D uWinterCover;
  varying vec2 vSurvey;
  vec2 projectSnow(vec2 xz) {
    if(textureSize(uWinterCover,0).x!=2048)return xz/13600.;
    vec2 d=max(abs(xz)-5120.,vec2(0.));
    return (xz+sign(xz)*(2.*d/(1.+sqrt(1.+d/1024.))-d))/20480.;
  }`;

export const winterGround = (horizon=false) => /* glsl */`
  ${horizon?'varying vec2 vSurvey;':''}
  uniform sampler2D uWinterCover;
  vec3 winterMask(vec2 xz,vec2 drift) {
    float width=float(textureSize(uWinterCover,0).x);
    vec2 uv=${horizon?'vSurvey':'xz*(.1/width)'};
    float edge=max(abs(uv.x),abs(uv.y));
    // Let the coarse snowline break against small local ridges.
    // Derivatives follow the ground, independent of the fine displacement.
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    vec2 local=uv+.5+drift/width;
    float s=textureGrad(uWinterCover,local,dx*.69,dy*.69).r;
    // Estimate the regional snow cover before remapping the spectral
    // samples. This retains narrow rock ribs in otherwise white valleys.
    // The reference follows the pixel footprint in the distance.
    // On a foreshortened hillside a large step along the slope can
    // coexist with a sub-texel step across it. Use the short axis
    // bounded by the anisotropic filter, not the full long axis,
    // when deciding how much spectral contrast is still resolved.
    vec2 spans=vec2(dot(dx,dx),dot(dy,dy))*width*width;
    float major=max(spans.x,spans.y);
    float footprint=max(min(spans.x,spans.y),major*.25);
    float mean=textureLod(uWinterCover,local,max(2.13,1.16+.5*log2(max(.01,footprint)))).r;
    float contrast=clamp(s-mean,-.115,.253)*smoothstep(.01,.028,mean);
    float valid=smoothstep(.001,.026,s)*(1.-smoothstep(.378,.492,edge));
    float bare=max(0.,s-.02745)*1.02823;
    if(width==2048.){
      // Redistribute the narrow reflectance range over Altay's snow,
      // retaining clean snow as well as the small, dark gullies.
      bare=mix(bare,smoothstep(.096,.526,bare),.36);
      ${horizon?`
        // Average snow and rock before applying contrast when a pixel
        // spans an entire slope. Avoid contour bands at grazing angles.
        valid*=1.-.69*smoothstep(6.,56.,footprint);`:''}
    }
    return vec3(bare,valid,contrast*valid);
  }`;
