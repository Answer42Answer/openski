import { slumpedCut } from './PowderContact';
import * as THREE from 'three';
import { cutOffset, cutPressure, cutWidth, skidSpread } from './TrackContact';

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
      edge:number,slip:number,load:number,join:boolean,powderDepth=0,rideHeight=0,lipSide=-Math.tanh(edge*4)){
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
    // A gliding base loads both steel rails. As the board rolls over
    // or skids, pressure moves into the single loaded footprint.
    const flat=(1-shear)*(1-THREE.MathUtils.smoothstep(Math.abs(edge),0,.19));
    const powder=looseSnow(x,z);
    // Fully weighted edges compress even wind-packed patches. Off-piste deep
    // powder yields much wider and deeper even when gliding flat!
    const packed=(powder-.5)*(1-.92*load);
    const contact=cutPressure(edge,load,shear);
    const soft=pow>.32 || rideHeight>.025;
    const spread=cutWidth(ski,edge,shear,pow,contact)*(1+(.1+.72*pow)*packed);
    const radius=spread*S;
    for(let i=0;i<(ski?2:1);i++){
      const across=(ski?(i?right:left):0)+cutOffset(ski,edge);
      const u=(x+rx*across)*S-.5,v=(z+rz*across)*S-.5;
      const force=Math.min(1,((.30+load*.58+Math.abs(bite)*.37+(ski?(i?-1:1)*bite*.32:0))*(1+.85*packed)+.42*pow));
      const weight=soft ? force : force*THREE.MathUtils.smoothstep(contact,0,.56);
      if(join){
        const wx=this.ends[i*2],wz=this.ends[i*2+1];
        const ax=u-wx,az=v-wz;
        const last=this.previousPressure[i],base=this.previousRadius;
        // A freshly engaged bank can precede the delayed spray signal.
        const dy=rideHeight-this.previousHeight;
        const r=soft ? .77*S : Math.max(radius,base)*(1.62+.45*pow)+2.2+3.4*Math.abs(bite);
        const lengthSq=Math.max(.00001,ax*ax+az*az);
        const orientation=(az*rx-ax*rz<0?-1:1)*lipSide/Math.sqrt(lengthSq);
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
          if(soft){
            const outer=Math.max(0,-(ex*rx+ez*rz)*bite/Math.max(.1,distance));
            slumpedCut(a,(j&mask)*n+(k&mask),this.pitch,distance,ex,ez,
              (base+(radius-base)*t)*this.pitch,last+(weight-last)*t,outer,ski,t===0||t===1,this.previousHeight+t*dy);
            continue;
          }
          // The mesh resolves the two walls. This filtered footprint
          // presses down the comb and carries the polish through the
          // 4 cm texel grid, including cuts centred between texels.
          const pressure=last+(weight-last)*t;
          const q=distance-(base+(radius-base)*t);
          const depth=1-THREE.MathUtils.smoothstep(q,-.36,.99);
          const outer=Math.max(0,(ex*az-ez*ax)*orientation/Math.max(.1,distance));
          const shoulder=Math.max(0,1-Math.abs(q-1.1)/(.94+.76*shear));
          const ridge=shoulder*outer*(.27+.44*shear);
          const rail=flat*Math.max(0,1-Math.abs(Math.abs(ex*rx+ez*rz)-.78*(base+(radius-base)*t)));
          const zeta=(depth*(1-(ski?.21:.42)*flat+.19*rail)-ridge)*pressure;
          const id=(j&mask)*n+(k&mask);
          const stored=(128-(a[id]&255))/121;
          if(zeta>0?stored>=zeta:stored>0||stored<=zeta)continue;
          // The fine transverse shading lives on the strip. A second
          // steep wall on this coarse grid catches the sun twice.
          const wall=Math.max(0,1-q*q)*.047;
          const g=(wall+.34*ridge*(1.1-q))*pressure/Math.max(.17,distance);
          const shade=128-Math.round(THREE.MathUtils.clamp(zeta,-1,1)*121);
          const steel=Math.round(255*depth*pressure*(.28+.58*shear+.32*rail));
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
