// node scripts/build_ridge_mesh.mjs all /path/to/extra/tiles --slopes
// Normal and signed terrain openness from the two surveys, *before*
// simplification. Positive R and G point downhill along east and south.
// The origin of a loaded WebGL image is at the bottom left.
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const size=1280;
export const slopeCoordinate=i=>{
  const d=(i+.5-size*.5)*16;
  return d+Math.sign(d)*Math.max(0,Math.abs(d)-5120)**2/1474.56;
};
const sat=f=>Math.max(0,Math.min(1,f));
function grid(field,width){
  const n=Math.sqrt(field.length),scale=(n-1)/width;
  return (x,z)=>{
    const u=Math.max(0,Math.min(n-1,x*scale+(n-1)/2));
    const v=Math.max(0,Math.min(n-1,z*scale+(n-1)/2));
    const a=Math.min(n-2,Math.floor(u)),b=Math.min(n-2,Math.floor(v));
    const k=a+n*b,fx=u-a,fz=v-b;
    return (field[k]+fx*(field[k+1]-field[k]))*(1-fz)+
      (field[k+n]+fx*(field[k+n+1]-field[k+n]))*fz;
  };
}

export function bakeSlopes(root,meta,area,heights,slopeFile,local){
  const detail=slopeFile?readFileSync(slopeFile):null;
  if(detail&&detail.length!==8*size*size)throw Error('Wrong slope field dimensions');
  const correction=detail?new Float32Array(detail.buffer,detail.byteOffset,2*size*size):null;
  const raw=readFileSync(root+'heightmap.bin');
  const inner=Float32Array.from(new Uint16Array(raw.buffer,raw.byteOffset,meta.gridSize**2),
    v=>meta.minElev+v*(meta.maxElev-meta.minElev)/65535);
  const near=grid(inner,meta.worldSize), far=grid(heights,area.outerWorldSize);
  const fine=local?readFileSync(local):null;
  if(fine&&fine.length!==2801*2801*4)throw Error('Unexpected Altay light grid');
  const slope=fine?grid(new Float32Array(fine.buffer,fine.byteOffset,2801**2),area.outerWorldSize):null;
  const data=Buffer.alloc(size*size*3);
  const normal=v=>Math.round(127.5+126*v/Math.sqrt(1+v*v));
  // For a linear slope the opposite horizon angles cancel. The residual
  // gives shelter in drainage basins, exposure on shoulders and crests.
  function relief(h,x,z,r){
    const l=h(x-r,z),q=h(x+r,z),t=h(x,z-r),b=h(x,z+r);
    const center=h(x,z),s=3.4*r;
    const a=4*center-l-q-t-b;
    const w=4*center-h(x-s,z)-h(x+s,z)-h(x,z-s)-h(x,z+s);
    return [(l-q)*.5/r,(t-b)*.5/r,.64*a/r+.36*w/s];
  }
  const axis=Array.from({length:size},(_,i)=>slopeCoordinate(i));
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=axis[i],z=axis[j],edge=Math.max(Math.abs(x),Math.abs(z));
    // Blend *gradients*, never differences of absolute heights from
    // mismatched grids at the join. Taper the repeat boundary to neutral.
    const s=sat((meta.worldSize*.5-edge-56)/290),f=s*s*(3-2*s);
    const a=f>0?relief(near,x,z,16):[0,0,0];
    const radial=Math.max(i,size-1-i,j,size-1-j);
    const footprint=slopeCoordinate(radial+1)-edge;
    const b=f<1?relief(far,x,z,Math.max(49,16+footprint*.63)):[0,0,0];
    if(f<1&&slope){
      // Retain the broad orientation from the mesh survey. Resolve finer
      // features only up to the local spacing of the material atlas.
      const micro=relief(slope,x,z,Math.max(21,footprint*.7));
      const mix=.86-.29*sat((footprint-35)/75);
      b[0]+=(micro[0]-b[0])*mix;
      b[1]+=(micro[1]-b[1])*mix;
      // The second difference enters both occlusion and bare rock.
      // Break up the concentric bands of the old 55 m sampling grid.
      b[2]=b[2]*.21+micro[2]*.63;
    }
    const fade=sat((28000-edge)/1250);
    let dx=fade*(a[0]*f+b[0]*(1-f)),dz=fade*(a[1]*f+b[1]*(1-f));
    let gap=a[2]*f+b[2]*(1-f);
    if(correction && i>0 && i<size-1 && j>0 && j<size-1){
      // Snow detail is a gradient in the same east/south frame. On the
      // inner grid retain more of the surveyed grade. A local divergence
      // signals whether a rib is convex or sheltered on the two sides.
      const p=2*(i+size*j);
      const strength=(1.29-.71*f)*sat((Math.hypot(dx,dz)-.018)*13);
      dx+=strength*correction[p];
      dz+=strength*correction[p+1];
      const divergence=correction[p+2]-correction[p-2]
        +correction[p+size*2+1]-correction[p-size*2+1];
      gap+=.55*strength*divergence;
    }
    const k=((size-1-j)*size+i)*3;
    data[k]=normal(dx);
    data[k+1]=normal(dz);
    data[k+2]=Math.round(127.5+125*Math.tanh(gap*1.94)*fade);
  }
  const dest=root+'slopes.jpg';
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-s',size+'x'+size,
    '-pix_fmt','rgb24','-i','-','-frames:v','1','-pix_fmt','yuvj444p','-q:v','3',dest],{input:data});
  return statSync(dest).size;
}
