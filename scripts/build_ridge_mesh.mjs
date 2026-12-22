// Recover Z11 terrain detail without altering any of the surveyed resort files.
// Run from the repo root with Node and FFmpeg. No downloads.
import { bakeSlopes } from './ridge_material.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = name => JSON.parse(readFileSync(name,'utf8'));
const N=1024, stride=N+1, length=stride*stride;
const tiles=new Map();
function tile(x,y) {
  const file='/11_'+x+'_'+y+'.png';
  const known=tiles.get(file);
  if(known)return known;
  const path=process.argv[3] && existsSync(process.argv[3]+file) ? process.argv[3]+file : 'raw_data/dem_tiles_z11'+file;
  const data=execFileSync('ffmpeg',['-loglevel','error','-i',path,'-pix_fmt','rgb24','-f','rawvideo','-']);
  if(data.length!==256*256*3) throw Error(path);
  tiles.set(file,data);
  return data;
}
function sample(x,y) {
  const b=tile(x>>8,y>>8);
  const i=((x&255)+(y&255)*256)*3;
  return b[i]*256+b[i+1]+b[i+2]/256-32768;
}

function survey(meta, area) {
  const lat=meta.originLat, lon=meta.originLon;
  const m=area.outerWorldSize/N/111320;
  const mercator=2048*256;
  const px=Float64Array.from({length:stride},(_,i)=>(lon+(i-N/2)*m/Math.cos(lat*Math.PI/180)+180)*mercator/360);
  const heights=new Float32Array(length);
  for(let y=0;y<=N;y++){
    const v=(1-Math.asinh(Math.tan((lat-(y-N/2)*m)*Math.PI/180))/Math.PI)*.5*mercator;
    const j=Math.floor(v), fy=v-j;
    for(let x=0;x<=N;x++){
      const i=Math.floor(px[x]), fx=px[x]-i;
      const a=sample(i,j)*(1-fx)+sample(i+1,j)*fx;
      const b=sample(i,j+1)*(1-fx)+sample(i+1,j+1)*fx;
      const h=a*(1-fy)+b*fy;
      if(!Number.isFinite(h)||h<100||h>8000) throw Error('Out-of-range terrain height '+h);
      heights[y*stride+x]=h;
    }
  }
  return heights;
}

// Bisect each right triangle along its hypotenuse. Error is shared by both
// adjacent faces, propagated from the smallest diamonds to both parents.
function build(h,area) {
  const score=new Float32Array(length);
  const pitch=area.outerWorldSize/N;
  for(let s=1;s<=N/2;s*=2){
    for(let pass=0;pass<=1;pass++){
      for(let y=0;y<=N;y+=s) for(let x=0;x<=N;x+=s){
        const oddX=x&s, oddY=y&s;
        if(pass ? !(oddX&&oddY) : !((oddX^oddY))) continue;
        const k=y*stride+x;
        const axis=pass ? s*(stride+(((x+y)/(s*2))%2?1:-1)) : oddX?s:s*stride;
        const dist=Math.hypot(x-N/2,y-N/2)*pitch;
        const r=Math.max(Math.abs(x-N/2),Math.abs(y-N/2))*pitch;
        // Force small cells at the overlap rim. No detail budget in the hole.
        let m=Math.abs(h[k]-(h[k-axis]+h[k+axis])*.5)/Math.max(3,dist*.001);
        if(r<area.innerWorldSize/2-700) m=0;
        else if((r<area.innerWorldSize/2+350 && s>=2) || s>=16) m=1e6;
        if(pass) {
          m=Math.max(m,score[k-s],score[k+s],score[k-s*stride],score[k+s*stride]);
        } else if(s>1) {
          const half=s/2;
          for(const dx of [-half,half])for(const dy of [-half,half]){
            if(x+dx>=0&&x+dx<=N&&y+dy>=0&&y+dy<=N) m=Math.max(m,score[k+dx+dy*stride]);
          }
        }
        score[k]=m;
      }
    }
  }

  // Retain at most the old 256² vertex budget. One flag for each split and
  // decimetre-accurate elevations in first-visit order, no index download.
  const sorted=score.slice().sort();
  const threshold=sorted[length-61800];
  const flags=Buffer.alloc(48000), heights=[], visited=new Uint8Array(length);
  let cursor=0;
  function emit(k) {
    if(visited[k]) return;
    visited[k]=1;
    heights.push(Math.round(h[k]*8));
  }
  function visit(a,b,c,level){
    if(level===20) return;
    const mid=(a+b)/2;
    const i=cursor++;
    if(score[mid]<threshold) return;
    flags[i>>3]|=1<<(i&7);
    emit(mid);
    visit(c,a,mid,level+1);
    visit(b,c,mid,level+1);
  }
  const end=length-1;
  for(const i of [0,end,N,end-N]) emit(i);
  visit(0,end,N,0);
  visit(end,0,end-N,0);
  if(cursor>flags.length*8||threshold<=0||heights.length>65535) throw Error('Invalid budget');
  const header=Buffer.alloc(8);
  header.writeUInt32LE(cursor,0);
  header.writeUInt32LE(heights.length,4);
  return Buffer.concat([header,flags.subarray(0,Math.ceil(cursor/16)*2),Buffer.from(new Uint16Array(heights).buffer)]);
}

const resortsDirIdx = process.argv.indexOf('--resorts-dir');
const resortsBase = (resortsDirIdx < 0 ? 'public/data/resorts' : process.argv[resortsDirIdx + 1]).replace(/\/+$/, '');
const allIds = new Set();
if (resortsDirIdx < 0) {
  for (const r of read('public/data/china_atlas.json').activeResorts) allIds.add(r.id);
  if (existsSync('public/data/japan_atlas.json')) {
    for (const r of read('public/data/japan_atlas.json').activeResorts) allIds.add(r.id);
  }
}
if (process.argv[2] && process.argv[2] !== 'all' && existsSync(resortsBase + '/' + process.argv[2] + '/terrain_meta.json')) {
  allIds.add(process.argv[2]);
}
for(const id of allIds){
  if(process.argv[2]&&process.argv[2]!=='all'&&id!==process.argv[2])continue;
  const root=resortsBase+'/'+id+'/';
  const meta=read(root+'terrain_meta.json'),area=read(root+'outer_vista_meta.json');
  // A local calibrated grid can retain low valley elevations while excluding
  // void pixels identified in the original Mercator tiles.
  const gridArg=process.argv.indexOf('--survey');
  const raw=gridArg<0?null:readFileSync(process.argv[gridArg+1]+'/'+id+'/horizon.f32');
  const result=raw?new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4):survey(meta,area);
  if(result.length!==length||result.some(h=>!Number.isFinite(h)||h<0||h>8000))throw Error('Invalid horizon grid '+id);
  if(process.argv.includes('--slopes')){
    const input=process.argv.indexOf('--detail');
    const slopeFile=input===-1 ? undefined : process.argv[input+1]+'/'+id+'/micro_slope.bin';
    const light=process.argv.indexOf('--altay-light');
    const local=id==='jiangjunshan'&&light>=0?process.argv[light+1]:undefined;
    if(light>=0&&id==='jiangjunshan'&&!local)throw Error('Missing Altay surface');
    const bytes=bakeSlopes(root,meta,area,result,slopeFile,local);
    console.log(id,bytes,'bytes of slope data');
    continue;
  }
  const bytes=build(result,area);
  writeFileSync(root+'ridge_mesh.bin',bytes);
  console.log(id,bytes.length,'bytes',bytes.readUInt32LE(4),'vertices');
}
