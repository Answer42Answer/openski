const count=12;
const unit=(x:number)=>Math.max(0,Math.min(1,x));

/** Closed rings of fabric running from a fixed upper seam to each cuff.
 * One vec4 describes a whole cross-section. Each material only needs the
 * two limbs it covers, including on devices with a small uniform limit. */
export class ClothFolds {
  readonly pack={value:0};
  readonly elbowPlane={value:new Float32Array([0,-1,0,-1])};
  readonly kneePlane={value:new Float32Array([0,1,0,1])};
  readonly knee={value:new Float32Array(2)};
  // Longitudinal slip in metres, independent of radial flutter. A bent
  // joint shortens the inside run. A cuff and a waist release at different
  // rates, so the wrinkle does not stay glued to the same bone.
  readonly slip={value:new Float32Array(4)};
  private slideRate=new Float32Array(4);
  private offsets=new Float32Array(16*count);
  readonly sleeves={value:this.offsets.subarray(0,8*count)};
  readonly legs={value:this.offsets.subarray(8*count)};
  readonly tabs={value:new Float32Array(4)};
  private tabSpeed=new Float32Array(4);
  private velocity=new Float32Array(16*count);
  private rest=new Float32Array(16*count);
  private force=new Float32Array(16*count);
  private span=new Float32Array(16*count);
  private compression=new Float32Array(16*count);
  private phase=0;

  constructor(){
    for(let lane=0;lane<4;lane++)for(let j=1;j<count-1;j++)for(let panel=0;panel<4;panel++){
      const k=(lane*count+j)*4+panel;
      const bias=panel*.92+j*.31+lane;
      this.rest[k]=this.offsets[k]=.0028*Math.sin(j*1.92+bias)+.0017*Math.cos(j*1.43-bias*1.16);
    }
  }

  step(dt:number,left:number,right:number,knee:number,wind:number,turn:number,landing:number,rightKnee=knee,strain?:Float32Array){
    dt=Math.min(.05,Math.max(0,dt));
    if(!dt)return;
    const follow=1-Math.exp(-16*dt),press=1-Math.exp(-24*dt),release=1-Math.exp(-11*dt);
    this.knee.value[0]+=(knee-this.knee.value[0])*follow;
    this.knee.value[1]+=(rightKnee-this.knee.value[1])*follow;
    const steps=Math.ceil(dt*180),h=dt/steps;
    const q=this.offsets,v=this.velocity;
    this.phase+=dt*(4+wind*9);
    // The two free strap ends have different lengths. Resolve lateral
    // swing and wind lift as damped angular motion, with the buckle fixed.
    for(let i=0;i<4;i++){
      const u=this.tabs.value,side=i<2?-1:1;
      const w=unit(wind);
      const target=i%2===0?
        -.27*turn+side*.24*landing+w*(.35*Math.sin(this.phase*1.32+side)+side*.14+.16*Math.sin(this.phase*.65)):
        w*(.41+.34*Math.cos(this.phase*1.79+.97*side))+.39*landing;
      for(let j=0;j<steps;j++){
        this.tabSpeed[i]+=h*((target-u[i])*(side<0?208:151)-8.3*this.tabSpeed[i]);
        const a=u[i]+h*this.tabSpeed[i];
        u[i]=Math.min(.87,Math.max(i%2?0:-.68,a));
        if(a< (i%2?0:-.68)||a>.87)this.tabSpeed[i]=0;
      }
    }
    // Four seam directions around each limb. The signal at one node
    // propagates both along the weave and around the sleeve. Apply all
    // impulses before moving the nodes to avoid a preferred direction.
    for(let lane=0;lane<4;lane++){
      const arm=lane<2,side=lane%2?1:-1;
      const angle=arm?(lane?right:left):this.knee.value[lane-2]+.1*turn*side+.24*landing;
      const load=unit((angle-.14)*.79);
      const length=arm?.031:.043;
      const first=lane*count*4;
      const phase=this.phase*(arm?1:.79)+lane*1.93;
      const travel=this.slip.value;
      const shorten=(arm?.033:.052)*load+side*.008*turn+.013*landing;
      for(let i=0;i<steps;i++){
        const drag=(shorten-travel[lane])*(arm?118:92);
        this.slideRate[lane]+=h*(drag-(arm?13.3:11.4)*this.slideRate[lane]);
        const x=travel[lane]+h*this.slideRate[lane];
        travel[lane]=Math.max(-.018,Math.min(.068,x));
        if(x<-.018||x>.068)this.slideRate[lane]=0;
      }
      const gust=unit(wind)*(2.41+.85*Math.sin(this.phase*1.6+lane));
      for(let panel=0;panel<4;panel++){
        // The inside of the joint is shortened as the opposite panel
        // is put under tension. Either side can fill with air on a turn.
        const flank=panel===1?side:panel===3?-side:0;
        const compression=panel===0?1:panel===2?-.21:.52+turn*flank*.13;
        // One completed skinning pass supplies the next solve's strain.
        // Sample each length in the current crease frame, then retain the
        // previous compression long enough for the fold to travel.
        for(let j=0;j<count-1;j++){
          const k=first+j*4+panel;
          const t=Math.max(0,Math.min(3,((j+.5)/(count-1)-(arm?.5:.675))*(arm?4.2:4.8)+1.5));
          const lo=Math.min(2,Math.floor(t)),idx=lane*16+lo*4+panel;
          const raw=strain?strain[idx]+(strain[idx+4]-strain[idx])*(t-lo):0;
          const rate=raw-this.compression[k];
          this.compression[k]+=rate*(rate>0?press:release);
          const local=this.compression[k];
          const shortening=strain ? .064*load*compression+.61*local : .152*load*compression;
          this.span[k]=length*Math.max(.73,Math.min(1.12,.967-shortening));
          // A loading panel buckles first. Redirect the impulse from
          // the pinched seam to the two sides where cloth can expand.
          const pulse=Math.sin(j*1.44+.68*panel+lane*.93+this.phase*.37);
          this.force[k]=rate*(panel%2?75:35)*pulse+Math.max(0,local)*pulse*7.4;
        }
        const pulse=phase+panel*1.57;
        const pressure=gust*Math.cos(pulse)+flank*turn*1.28;
        for(let j=1;j<count-1;j++){
          const k=first+j*4+panel;
          const travelling=gust*(1.47*Math.sin(pulse-1.13*j)+.63*Math.cos(pulse*.72+1.39*j));
          this.force[k]+=pressure+travelling+this.rest[k]*(428+gust*127);
        }
      }
      for(let n=0;n<steps;n++){
        for(let panel=0;panel<4;panel++){
          let tension=0;
          for(let j=0;j<count-1;j++){
            const root=first+j*4,k=root+panel;
            const span=this.span[k],delta=q[k+4]-q[k];
            const next=delta*(1-length/Math.sqrt(span*span+delta*delta))*5870;
            if(j){
              const curve=q[k-4]+q[k+4]-2*q[k];
              const hoop=q[root+(panel+1)%4]+q[root+(panel+3)%4]-2*q[k];
              const force=next-tension+curve*158+hoop*103+this.force[k]-428*q[k];
              v[k]+=(force-21*v[k])*h;
            }
            tension=next;
          }
        }
        for(let k=first+4;k<first+(count-1)*4;k++){
          const next=q[k]+h*v[k];
          q[k]=Math.max(-.008,Math.min(arm?.017:.021,next));
          if(q[k]!==Math.fround(next))v[k]=0;
        }
      }
    }
  }
}
