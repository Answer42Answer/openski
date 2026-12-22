import * as THREE from 'three';
import type { TerrainField } from './TerrainField';
import { SnowBanks } from './SnowBanks';

// Inferred centimetre-scale deposits on a half-metre lattice. Each
// pillow is the compact, smooth cap of a wind-stretched ellipsoid.
// Two non-aligned repeats prevent recognisable rows of identical bumps.
const size=256, mask=size-1;
let pillow:Float32Array;
function makePillows(){
  const field=new Float32Array(size*size);
  let seed=19771;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<1550;i++){
    const x=size*rand(),z=size*rand(),width=2.6+rand()*6.4;
    const length=width*(.45+.44*rand()),lean=rand()-.5;
    const depth=.075+.275*rand();
    for(let j=Math.floor(z-length);j<=z+length;j++){
      const b=(j-z)/length;
      const centre=x+lean*(j-z);
      for(let k=Math.floor(centre-width);k<=centre+width;k++){
        const a=(k-centre)/width;
        // Steeper on the lee side. Both height and tangent reach zero
        // at the skirt so overlapping shoulders have no hard seam.
        const f=1-a*a-b*b;
        if(f<=0)continue;
        field[(j&mask)*size+(k&mask)]+=depth*f*f*(1+.69*b);
      }
    }
  }
  for(let i=0;i<field.length;i++)field[i]=.397*Math.tanh(field[i]*2.76);
  return field;
}

const smooth=THREE.MathUtils.smoothstep;

/** CPU side of the snow material. Both the local render grid and the
 * collision sampler call depthAtNode in the same world coordinate frame. */
export class SnowCover {
  readonly banks=new SnowBanks();
  // x,z and inverse squared radius of the visible powder surface.
  readonly window=new THREE.Vector3(0,0,-1);
  constructor(private bounds:THREE.Vector4,private run:Float32Array,private width:number,
    private land:Uint8ClampedArray|undefined, private resolution:number, private world:number){
    pillow??=makePillows();
  }

  groomed(x:number,z:number){
    const b=this.bounds,n=this.width;
    const u=(x-b.x)*n/b.z-.5,v=(z-b.y)*n/b.w-.5;
    if(u<0||v<0||u>=n-1||v>=n-1)return 0;
    const i=Math.floor(u),j=Math.floor(v),k=j*n+i,a=u-i,c=v-j,m=this.run;
    return (m[k]*(1-a)+m[k+1]*a)*(1-c)+(m[k+n]*(1-a)+m[k+n+1]*a)*c;
  }

  // Keep mapped urban footprints, lakes and exposed cliff faces
  // clear. Sample register matches the unflipped WebGL splat texture.
  amount(x:number,z:number,run=this.groomed(x,z)){
    if(run>=.735)return 0;
    const loose=1-smooth(run,.505,.735);
    const land=this.land;
    if(!land)return loose;
    const n=this.resolution;
    const u=(x/this.world+.5)*n-.5,v=(z/this.world+.5)*n-.5;
    if(u<0||v<0||u>=n-1||v>=n-1)return 0;
    const i=Math.floor(u),j=Math.floor(v),k=(j*n+i)*4,l=k+n*4,a=u-i,c=v-j;
    const town=(land[k+3]*(1-a)+land[k+7]*a)*(1-c)+(land[l+3]*(1-a)+land[l+7]*a)*c;
    const rock=(land[k+1]*(1-a)+land[k+5]*a)*(1-c)+(land[l+1]*(1-a)+land[l+5]*a)*c;
    return loose*(1-smooth(town,15,105))*(1-smooth(rock,111,225));
  }

  planeClear(x:number,z:number,r:number) {
    // Only a fully groomed, unobstructed patch can use the guest's
    // fast plane solver. Banks and cut edges need the normal sampler.
    if(this.groomed(x,z)<.99 || this.groomed(x-r,z-r)<.94 || this.groomed(x+r,z-r)<.94 ||
       this.groomed(x-r,z+r)<.94 || this.groomed(x+r,z+r)<.94)return false;
    return this.banks.clear(x,z,r);
  }

  depthAtNode(i:number,j:number){
    const cm=this.banks.at(i,j);
    if(cm===255)return 0;
    const run=this.groomed(i*.5,j*.5);
    const amount=this.amount(i*.5,j*.5,run);
    if(amount===0)return cm*.01;
    const a=pillow[(j&mask)*size+(i&mask)];
    const b=pillow[((i+j)&mask)*size+((j-i)&mask)];
    // A groomer's vertical cut exposes the lower, compacted layer.
    // The taller, round pillows form a little beyond the cut.
    const shoulder=1-.56*smooth(run,.14,.505);
    return cm*.01+amount*(.20+(.77*a+.23*b)*shoulder);
  }
}

// One triangular surface definition for the streaming grid and support.
// Dry vertices tuck just below the immutable ground. This avoids coplanar
// triangles, including at the seam with the groomed track.

export function deposit(t:TerrainField,i:number,j:number){
  const h=t.cover!.depthAtNode(i,j);
  if(!h)return 0;
  const x=i*.5,z=j*.5;
  if(t.aprons?.nearby(x,z))return 0;
  const map=t.district;
  if(map){
    // Roads and building apron traffic exceed the 74/255 canopy cap.
    const n=map.image.width,s=n/t.meta.worldSize;
    const ix=Math.floor(x*s+n*.5),iz=Math.floor(z*s+n*.5);
    const wear=(map.image.data as Uint8Array)[(iz*n+ix)*2];
    if(wear>74 && !t.cover!.banks.at(i,j))return h*(1-smooth(wear,74,136));
  }
  return h;
}

export function snowTop(t:TerrainField,i:number,j:number,depth:number){
  const top=t.getBaseHeight(i*.5,j*.5);
  // An excavated halfpipe has a deliberately sunken render underbed.
  if(depth===0 && t.cover!.banks.at(i,j)===255)return top-18;
  return top+(depth>0?depth:-.09);
}

// Read the same toroidal imprint and half-texel centres as WebGL. No
// wheel or camera state enters the undisturbed height calculation.
export function imprintAt(t:TerrainField,x:number,z:number){
  const stamp=t.imprint;
  if(!stamp)return 0;
  const o=stamp.origin;
  const edge=Math.max(Math.abs(x-o.x),Math.abs(z-o.y))*o.z;
  if(edge>=.49)return 0;
  const n=stamp.field.image.width,data=stamp.field.image.data as Uint8Array;
  const u=x*o.z*n-.5,v=z*o.z*n-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const row=(j&(n-1))*n,next=((j+1)&(n-1))*n,left=i&(n-1),right=(i+1)&(n-1);
  const h=(data[4*(row+left)]*(1-a)+data[4*(row+right)]*a)*(1-b)
          +(data[4*(next+left)]*(1-a)+data[4*(next+right)]*a)*b;
  return (128-h)*(2/255)*(1-smooth(edge,.35,.49));
}

export function powderSupport(t:TerrainField,x:number,z:number,base:number){
  if(t.cover!.groomed(x,z)>.94 && t.cover!.banks.clear(x,z,0))return base;
  const u=x*2,v=z*2,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const flip=a+b>1;
  const p=flip?i+1:i,q=flip?j+1:j;
  const d0=deposit(t,p,q),d1=deposit(t,i+1,j),d2=deposit(t,i,j+1);
  if(d0+d1+d2===0)return base;
  const w1=flip?1-b:a,w2=flip?1-a:b,w0=1-w1-w2;
  const h=w0*snowTop(t,p,q,d0)+w1*snowTop(t,i+1,j,d1)+w2*snowTop(t,i,j+1,d2);
  const depth=w0*d0+w1*d1+w2*d2;
  const cut=imprintAt(t,x,z);
  // The rig supplies the initial 9–21 cm of immersion. Collapse the
  // trailing wall as the binding moves clear, avoiding a second sink.
  const o=t.imprint?.origin;
  if(!o||!cut)return Math.max(base,h);
  const lag=smooth((x-o.x)**2+(z-o.y)**2,.38,1.42);
  return Math.max(base,h-Math.min(.206,.83*depth)*cut*lag);
}
