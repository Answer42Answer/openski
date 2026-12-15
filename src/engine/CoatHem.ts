const count=12;
const clamp=(x:number,max:number)=>Math.min(max,Math.max(-max,x));

/** A damped ring along the storm skirt. Each node can move radially and
 * vertically in the jacket frame. Neighbour tension propagates a gust away
 * from the windward hip, with a firmer constraint at the zipper. */
export class CoatHem {
  readonly offsets={value:new Float32Array(count*2)};
  private speed=new Float32Array(count*2);
  private force=new Float32Array(count*2);
  private phase=0;
  private previous=0;

  step(dt:number,wind:number,edge:number,twist:number,kneeRate:number,landing:number,board:boolean){
    dt=Math.min(.05,Math.max(0,dt));
    const steps=Math.max(1,Math.ceil(dt*120)), h=dt/steps;
    const across=board?.8:-.08;
    this.phase+=dt*(1.9+wind*6.1);
    const turn=clamp((edge-this.previous)/Math.max(dt,.004),3.2);
    this.previous=edge;
    for(let j=0;j<count;j++){
      const a=Math.PI*j/6;
      const side=Math.sin(a), rear=-Math.cos(a);
      const lee=Math.max(0,rear*Math.cos(across)+side*Math.sin(across));
      const flow=.19+lee*.81;
      // Air spills around the side vents before reaching the back.
      // The zipper and belt constrain the front, leaving the lee panel
      // free to lift as the board changes edge.
      const wave=this.phase-.63*a+.52*twist;
      const gust=wind*(.52+.57*wind)*(Math.sin(1.71*wave-a)+.65*Math.cos(2.43*wave+3*a));
      const arrival=clamp(kneeRate,.9)+.6*landing;
      const hold=j===0?.23:1;
      this.force[j*2]=hold*(flow*(wind*2.1+gust*6.9)-side*turn*1.35+rear*arrival*2.1+twist*side);
      this.force[j*2+1]=hold*(flow*(gust*7.6+wind*1.7)+3.7*arrival+side*(edge*4.7+turn*1.43));
    }
    const q=this.offsets.value,v=this.speed;
    for(let n=0;n<steps;n++){
      for(let k=0;k<q.length;k++){
        const l=(k+q.length-2)%q.length,r=(k+2)%q.length;
        v[k]+=(this.force[k]-q[k]*(k<2?330:158)-v[k]*10+(q[l]+q[r]-2*q[k])*92)*h;
      }
      for(let k=0;k<q.length;k++){
        const x=q[k]+v[k]*h;
        const y=k%2?clamp(x,.054):Math.max(-.009,Math.min(.041,x));
        q[k]=y;
        if(x!==y)v[k]*=.2;
      }
    }
  }
}
