/** Three cascaded poles with a velocity lead. On a steady descent the
 * offsets of stages two and three cancel (3*2 - 2*3 = 0). At a new
 * contact seed from the current motion, including any residual recovery
 * from a previous contact. All distances and velocities are world Y. */
export class VerticalTravel {
  private a=0;
  private b=0;
  private c=0;
  private y=NaN;
  private speed=0;
  private weight=0;
  private rate=0;

  follow(y:number,dt:number,rate:number,weight:number,reset=false) {
    if(reset || !Number.isFinite(this.y) || dt<=0 || Math.abs(y-this.y)>2) {
      this.speed=this.weight=0;
      return this.y=this.a=this.b=this.c=y;
    }
    const blend=1-Math.exp(-rate*dt);
    if(weight>this.weight || (weight>0 && rate!==this.rate)){
      const lag=this.speed*dt*(1/blend-1);
      this.a=this.y-lag;
      this.b=this.y-2*lag;
      this.c=this.y-3*lag;
    }
    this.rate=rate;
    this.weight=weight;
    this.a+=(y-this.a)*blend;
    this.b+=(this.a-this.b)*blend;
    this.c+=(this.b-this.c)*blend;
    const next=y+weight*(3*this.b-2*this.c-y);
    this.speed=(next-this.y)/dt;
    return this.y=next;
  }
}
