// node scripts/build_scree.mjs (uses the game's existing terrain and FFmpeg)
// Sample only small-scale *gradients*, not elevation, from a patch of
// eroded terrain. Blend the borders after high-pass filtering so no wall
// appears across the repeat seam. This is a material, never a displacement
// of the resort DEM, ski surface, silhouette or physics mesh.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root='public/data/resorts/jikepulin/';
const {gridSize:n,worldSize,minElev,maxElev}=JSON.parse(readFileSync(root+'terrain_meta.json'));
const field=readFileSync(root+'heightmap.bin'),h=new Uint16Array(field.buffer,field.byteOffset,n*n);
const px=worldSize/(n-1), scale=(maxElev-minElev)/65535;
const dim=896, out=Buffer.alloc(dim*dim*3);
// A light prefilter removes sampling noise in the source survey.
const smooth=new Float32Array(n*n);
for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
  const k=x+n*z;
  smooth[k]=scale/16*(4*h[k]+2*(h[k-1]+h[k+1]+h[k+n]+h[k-n])+
    h[k-n-1]+h[k-n+1]+h[k+n-1]+h[k+n+1]);
}
const read=(x,z)=>smooth[x+n*z];
function lowPass(x,z,r){
  let sum=read(x,z)*4;
  for(const k of [-1,1])sum+=2*read(x+r*k,z)+2*read(x,z+r*k)
    +read(x+r*k,z+r)+read(x+r*k,z-r);
  return sum/16;
}
function detail(x,z){
  return (read(x,z)-.61*lowPass(x,z,13)-.39*lowPass(x,z,27))/px;
}
const wrap=i=>i<32||i>=dim-32?(i<32?dim:-dim):0;
const mix=i=>.5+.5*Math.sin(Math.min(Math.min(i,dim-i),32)*Math.PI/64);
const channel=f=>Math.round(127.5+126.5*Math.tanh(f));
for(let z=0;z<dim;z++)for(let x=0;x<dim;x++){
  const idx=((dim-1-z)*dim+x)*3;
  let dx=0,dz=0,tpi=0;
  for(let j=0;j<=Number(!!wrap(z));j++)for(let i=0;i<=Number(!!wrap(x));i++){
    const sx=x+i*wrap(x)+64,sz=z+j*wrap(z)+64;
    const w=(i?1-mix(x):mix(x))*(j?1-mix(z):mix(z));
    dx+=w*(detail(sx-1,sz)-detail(sx+1,sz))*.5;
    dz+=w*(detail(sx,sz-1)-detail(sx,sz+1))*.5;
    tpi+=w*(.31*detail(sx,sz)+1.22*(read(sx,sz)-lowPass(sx,sz,5))/px);
  }
  out[idx]=channel(dx*3.86);
  out[idx+1]=channel(dz*3.86);
  out[idx+2]=channel(tpi*1.45);
}
execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-s',dim+'x'+dim,
  '-pix_fmt','rgb24','-i','-','-frames:v','1','-pix_fmt','yuvj444p','-q:v','3','public/textures/scree.jpg'],{input:out});
