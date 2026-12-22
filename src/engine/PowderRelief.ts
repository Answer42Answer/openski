import { MathUtils } from 'three';

// Inferred wind from the NW. The long, shallow stoss slope curls into a
// short lee lip. Stamp smooth heights in metres, never alter DEM samples.
const size=512, mask=size-1;
let snow:Float32Array;
function windField(){
  const field=new Float32Array(size*size);
  let state=19771;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;

  // Wind coordinates in half-metre nodes. The bent cross section follows
  // a crescent, and has a continuous tangent at the toe on either side.
  function lobe(x:number,z:number,angle:number,r:number,width:number,h:number,bow:number){
    const c=Math.cos(angle),s=Math.sin(angle);
    const m=Math.ceil(width+r*(1+Math.abs(bow)));
    for(let j=Math.floor(z-m);j<=z+m;j++)for(let i=Math.floor(x-m);i<=x+m;i++){
      const cross=((j-z)*c-(i-x)*s)/width;
      if(Math.abs(cross)>=1)continue;
      let down=((i-x)*c+(j-z)*s)/r+bow*cross*cross;
      down*=down>0?1.34:.84;
      const f=1-cross*cross-down*down;
      if(f<=0)continue;
      const k=(j&mask)*size+(i&mask);
      const relief=h*f*f;
      // Merge overlapping caps without a plateau at their intersection.
      field[k]+=relief*(h>0 ? 1-Math.min(.94,field[k]*1.53) : 1);
    }
  }

  // Broad settled rollers first (inferred 5–20 m). Most of the bed
  // only has this low relief. Short lee lips collect in pockets.
  for(let n=0;n<540;n++){
    lobe(size*rand(),size*rand(),Math.PI*rand(),6+13*rand(),7+13*rand(),
      .055+.125*rand(),.04+.39*rand());
  }
  for(let n=0;n<535;n++){
    const x=rand()*size,z=rand()*size,angle=.54+2.84*(rand()-.5);
    const c=Math.cos(angle),s=Math.sin(angle);
    const width=2.8+5.4*rand(),r=2.6+4.7*rand(),h=.32+.29*rand();
    const bow=.11+.68*rand();
    lobe(x,z,angle,r,width,h,bow);
    // Partial blowout immediately behind a ridge. Link some shoulders
    // into larger drifts, but leave quiet scoured patches between them.
    lobe(x+.65*r*c,z+.65*r*s,angle,.58*r,width*.89,-.044,bow);
    const count=1+Math.floor(rand()*4);
    for(let k=0;k<count;k++){
      const along=(rand()-.52)*r*3.2,across=(rand()-.5)*width*3.6;
      lobe(x+along*c-across*s,z+along*s+across*c,angle+rand()-.5,
        1.85+rand()*2.75,1.68+rand()*3.27,h*(.58+.42*rand()),rand()*.77);
    }
  }
  // Short fans of sluffed powder and narrow, wind-parallel tails.
  for(let i=0;i<915;i++){
    const x=size*rand(),z=size*rand(),angle=-.46+2*rand();
    lobe(x,z,angle,2.74+5*rand(),1.42+rand()*1.28,.075+.12*rand(),.13);
  }
  // Integrate over a cell footprint before sampling the wind field
  // on a half-metre grid. Avoid single-node peaks on a narrow lee lip.
  const line=new Float32Array(size*size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=j*size+i;
    line[k]=.64*field[k]+.18*(field[j*size+((i-1)&mask)]+field[j*size+((i+1)&mask)]);
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=j*size+i;
    field[k]=1.09*(.64*line[k]+.18*(line[((j-1)&mask)*size+i]+line[((j+1)&mask)*size+i]));
  }
  return field;
}

/** A metre-scale deposit, modulated by the real terrain's openness
 * and orientation to the inferred wind. Store only a coarse exposure
 * field per mountain. No terrain queries during streaming for this. */
export class PowderRelief {
  private exposure?:Float32Array;
  private scale=0;
  private n=0;
  private centre=0;

  constructor(){
    snow??=windField();
  }

  inferExposure(h:Float32Array,grid:number,world:number){
    const stride=Math.max(1,Math.round((grid-1)*21/world));
    const n=this.n=Math.ceil((grid-1)/stride)+1;
    const a=this.exposure=new Float32Array(n*n);
    const pitch=stride*world/(grid-1);
    this.scale=.5/pitch;
    this.centre=world*this.scale;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=Math.min(grid-1,i*stride),z=Math.min(grid-1,j*stride);
      const west=h[z*grid+Math.max(0,x-stride)],east=h[z*grid+Math.min(grid-1,x+stride)];
      const north=h[Math.max(0,z-stride)*grid+x],south=h[Math.min(grid-1,z+stride)*grid+x];
      const lee=(.86*(west-east)+.51*(north-south))/(2*pitch);
      const basin=((west+east+north+south)*.25-h[z*grid+x])/pitch;
      a[j*n+i]=1+.25*Math.tanh(3.6*lee)+.29*Math.tanh(14*basin);
    }
  }

  load(i:number,j:number){
    const a=this.exposure,n=this.n;
    if(!a)return 1;
    const x=MathUtils.clamp(i*this.scale+this.centre,0,n-1.001);
    const z=MathUtils.clamp(j*this.scale+this.centre,0,n-1.001);
    const u=Math.floor(x),v=Math.floor(z),k=u+n*v,fx=x-u,fz=z-v;
    return (a[k]*(1-fx)+a[k+1]*fx)*(1-fz)+(a[k+n]*(1-fx)+a[k+n+1]*fx)*fz;
  }

  depth(i:number,j:number,run:number){
    const h=snow[(j&mask)*size+(i&mask)];
    // Maintain the compressed cut at the edge. Full wind relief starts
    // beyond the last tiller pass and fades out on exposed ridges.
    const open=1-MathUtils.smoothstep(run,.12,.51);
    const load=this.load(i,j);
    const base=.206+.145*open+.122*(load-1);
    // Overlapping pillows settle under their own weight. Preserve the
    // rounded crest without growing metre-high spikes in deep basins.
    // On exposed shoulders the wind strips tall, loose crests faster
    // than it depletes the consolidated layer beneath them.
    const pile=h*(.275+.725*open*load*Math.min(1,load*load));
    const extra=Math.max(0,pile-.475);
    return Math.max(.13,base+pile-extra*extra/(.145+extra));
  }
}
