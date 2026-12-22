import { slumpedCut } from './PowderContact';
import * as THREE from 'three';
import { cutOffset, cutWidth, skidSpread } from './TrackContact';

/** Local yield of wind-packed snow. One bed, sampled by the blade, its
 * wake, and the residual cut. Vary per metre, never per animation frame. */
export function looseSnow(x:number,z:number){
  const drift=.51+.23*Math.sin(1.33*x+.79*z)+.14*Math.sin(5.4*z-1.22*x);
  const ripple=.09*Math.cos(4.7*x+2.31*z)+.075*Math.sin(11.6*x-7.1*z);
  return Math.min(1,Math.max(0,drift+ripple));
}

/** A world-locked height decal on the nearby snow. Only entering rows
 * and columns need clearing. Older, distant tracks use the ribbon LOD. */
export class SnowImprint{
  readonly field:THREE.DataTexture;
  readonly origin=new THREE.Vector3();
  private pixels:Uint32Array;
  private x0=NaN;
  private z0=NaN;
  private ends=new Float64Array(4);
  private previousPressure=new Float32Array(2);
  private previousRadius=0;
  private previousHeight=0;
  private pitch:number;
  private size:number;
  constructor(mobile=false){
    const n=this.size=mobile?128:256;
    this.pitch=mobile?.054:.041;
    this.pixels=new Uint32Array(n*n).fill(0x808080);
    const field=this.field=new THREE.DataTexture(new Uint8Array(this.pixels.buffer),n,n);
    field.minFilter=field.magFilter=THREE.LinearFilter;
    field.wrapS=field.wrapT=THREE.RepeatWrapping;
    field.needsUpdate=true;
    this.origin.set(1e6,1e6,1/(n*this.pitch));
  }
  clear(){
    this.x0=this.z0=NaN;
    this.pixels.fill(0x808080);
    this.field.needsUpdate=true;
  }
  stamp(x:number,z:number,rx:number,rz:number,ski:boolean,left:number,right:number,
      edge:number,slip:number,load:number,join:boolean,powderDepth=0,rideHeight=0){
    const n=this.size,mask=n-1,a=this.pixels,S=1/this.pitch;
    const X=Math.floor(x*S)-n/2,Z=Math.floor(z*S)-n/2;
    const dx=X-this.x0,dz=Z-this.z0;
    if(!(Math.abs(dx)<n&&Math.abs(dz)<n)){
      a.fill(0x808080);
    }else{
      const row=dz>0?this.z0+n:Z,column=dx>0?this.x0+n:X;
      for(let i=0;i<Math.abs(dz);i++){
        const start=((row+i)&mask)*n;
        a.fill(0x808080,start,start+n);
      }
      for(let j=0;j<n;j++)for(let i=0;i<Math.abs(dx);i++)a[j*n+((column+i)&mask)]=0x808080;
    }
    this.x0=X;this.z0=Z;
    this.origin.set((X+n/2)/S,(Z+n/2)/S,S/n);
    const pow=Math.min(1,Math.max(0,powderDepth));
    const bite=Math.tanh(edge*3.36);
    const shear=skidSpread(slip);
    // A truly flat base still loads both rails. Merge their pressure
    // onto a single groove as the runner rolls onto the engaged edge.
    const flat=1-THREE.MathUtils.smoothstep(Math.abs(edge),0,.19);
    const powder=looseSnow(x,z);
    // Fully weighted edges compress even wind-packed patches. Off-piste deep
    // powder yields much wider and deeper even when gliding flat!
    const packed=(powder-.5)*(1-.92*load);
    const spread=cutWidth(ski,edge,shear,pow)*(1+.82*packed);
    const radius=spread*S;
    for(let i=0;i<(ski?2:1);i++){
      const across=(ski?(i?right:left):0)+cutOffset(ski,edge);
      const u=(x+rx*across)*S-.5,v=(z+rz*across)*S-.5;
      const weight=Math.min(1,((.30+load*.58+Math.abs(bite)*.37+(ski?(i?-1:1)*bite*.32:0))*(1+.85*packed)+.42*pow));
      if(join){
        const wx=this.ends[i*2],wz=this.ends[i*2+1];
        const ax=u-wx,az=v-wz;
        const last=this.previousPressure[i],base=this.previousRadius;
        // A freshly engaged bank can precede the delayed spray signal.
        const soft=pow>.32 || rideHeight>.025;
        const dy=rideHeight-this.previousHeight;
        const r=soft ? .77*S : Math.max(radius,base)*(1.62+.45*pow)+2.2+3.4*Math.abs(bite);
        const lengthSq=Math.max(.00001,ax*ax+az*az);
        const x1=Math.ceil(Math.min(wx,u)-r),x2=Math.max(wx,u)+r;
        const z1=Math.ceil(Math.min(wz,v)-r),z2=Math.max(wz,v)+r;
        // Distance to a continuous segment. Store the analytic normal in
        // the other channels, avoiding a staircase from differentiating a
        // bilinearly filtered 4 cm grid in the terrain shader.
        for(let j=z1;j<=z2;j++)for(let k=x1;k<=x2;k++){
          const t=Math.min(1,Math.max(0,((k-wx)*ax+(j-wz)*az)/lengthSq));
          const ex=k-wx-ax*t,ez=j-wz-az*t;
          const d2=ex*ex+ez*ez;
          if(d2>=r*r)continue;
          const distance=Math.sqrt(d2);
          const outer=Math.max(0,-(ex*rx+ez*rz)*bite/Math.max(.1,distance));
          if(soft){
            slumpedCut(a,(j&mask)*n+(k&mask),this.pitch,distance,ex,ez,
              (base+(radius-base)*t)*this.pitch,last+(weight-last)*t,outer,ski,t===0||t===1,this.previousHeight+t*dy);
            continue;
          }
          const pack=.47*Math.sin(k*.87+j*.47)+.53*Math.sin(k*.12-j*.17);
          // Blend both ends. A turn loads one edge continuously, even
          // if the first sample of this segment was taken on firm snow.
          const pressure=last+(weight-last)*t;
          const w=(base+(radius-base)*t)*(1+.2*pack+.36*outer);

          // The downhill lip collapses in irregular chunks and covers
          // several ribs. Keep the steel mark on the original cut line.
          const swept=(outer*(.24+.62*shear+.41*load)+.38*pow);
          const tumble=(.94+.74*pack)*swept;
          const q=(distance-w)/(1.42+.55*pow);
          const shoulder=q/(1+tumble);
          if(shoulder>1.14)continue;
          const id=(j&mask)*n+(k&mask);
          const depth=1-THREE.MathUtils.smoothstep(q,-.83,.64);
          const ridge=THREE.MathUtils.smoothstep(shoulder,.09,.58)*(1-THREE.MathUtils.smoothstep(shoulder,.58,1.14));
          // Most of a flat base polishes the comb without cutting it.
          // Keep the narrow, loaded steel edge separate from displaced
          // snow. The fourth channel carries its load to the terrain.
          const lateral=ex*rx+ez*rz;
          const rail=Math.max(0,1-Math.abs(Math.abs(lateral)-flat*w*.78)/1.14)*(1-shear);
          const hold=rail*(.59+.41*pack)*(.65+.35*Math.abs(bite))*(1-.58*outer)*(1-.45*pow);
          const polish=ski?1:(.58+.38*pow)+(.30*Math.abs(bite)+.14*shear)*(.84+.45*pack);
          const ridgeBoost=1+1.15*pow;
          const zeta=(depth*(.88+.14*pack)*polish-(.24+.72*outer)*(.98+.23*pack)*ridge*ridgeBoost)*pressure;
          const stored=(128-(a[id]&255))/128;
          if(zeta>0?stored>=zeta:stored>0||stored<=zeta)continue;
          const bank=THREE.MathUtils.clamp((.57-shoulder)*4.7,-1,1);
          const g=(.72*(1+.35*pow)*Math.max(0,1-(q+.12)**2*1.92)+(.42+.32*outer)*ridgeBoost*bank*ridge)*pressure/Math.max(.17,distance);
          const shade=128-Math.round(THREE.MathUtils.clamp(zeta,-1,1)*121);
          const steel=Math.round(255*pressure*hold);
          a[id]=shade|((128+Math.round(THREE.MathUtils.clamp(g*ex,-1,1)*119))<<8)|((128+Math.round(THREE.MathUtils.clamp(g*ez,-1,1)*119))<<16)|(steel<<24);
        }
      }
      this.ends[2*i]=u;this.ends[2*i+1]=v;
      this.previousPressure[i]=weight;
    }
    this.previousHeight=rideHeight;
    this.previousRadius=radius;
    this.field.needsUpdate=true;
  }
}
