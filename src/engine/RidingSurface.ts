import { MathUtils, type Vector3 } from 'three';
import { deposit, type SnowCover } from './SnowCover';
import type { TerrainField } from './TerrainField';

const weights = [1, 3, 5, 6, 5, 3, 1];

// Uniform cubic B-spline. Reproduce a constant grade exactly and keep
// both derivatives continuous across the edges of the sampling grid.
function cubic(t:number, a:number, b:number, c:number, d:number) {
  return (a+4*b+c+t*(3*(c-a)+t*(3*(a-2*b+c)+t*(d-a+3*(b-c)))))/6;
}

/** The player's load-bearing surface, independent of the moving imprint.
 * Cache two metres per knot in world space. A ski spans DEM triangle
 * seams, while loose snow redistributes over a much broader footprint. */
export class RidingSurface {
  private readonly tags = new Float64Array(1024).fill(NaN);
  private readonly bed = new Float64Array(1024);
  private readonly pack = new Float32Array(1024);
  private cover?: SnowCover;
  private lift = .34;

  constructor(private readonly terrain:TerrainField) {}

  // Inferred flotation. The camera follows the same broad deposit without
  // the rider's penetration, so stopping doesn't pull it down into snow.
  readonly camera = {getHeight:(x:number,z:number)=>this.height(x,z,1)};

  update(speed:number, dt:number) {
    const support=.34+.4*MathUtils.smoothstep(speed,2.5,18);
    this.lift+=(support-this.lift)*(dt ? 1-Math.exp(-dt*7) : 1);
  }

  private knot(i:number,j:number,lift:number) {
    const k=(i&31)+32*(j&31),tag=i+65536*j;
    if(this.tags[k]!==tag) {
      this.tags[k]=tag;
      const t=this.terrain;
      this.bed[k]=t.getBaseHeight(2*i,2*j);
      // Average the actual wind/edge deposits (including tree banks).
      // 1.5 m spacing on the half-metre relief lattice, sigma ~2.5 m
      // after reconstruction. Never sample a previous track as support.
      let depth=0;
      for(let v=0;v<7;v++){
        let row=0;
        for(let u=0;u<7;u++)row+=weights[u]*deposit(t,4*i+3*(u-3),4*j+3*(v-3));
        depth+=weights[v]*row;
      }
      this.pack[k]=depth/(24*24);
    }
    return this.bed[k]+lift*this.pack[k];
  }

  private row(i:number,j:number,t:number,lift:number) {
    return cubic(t,this.knot(i-1,j,lift),this.knot(i,j,lift),this.knot(i+1,j,lift),this.knot(i+2,j,lift));
  }

  // SnowBanks stores a separate prepared-snow mask with a 2.35 m
  // feather around jumps and pipe walls. Restore exact terrain there
  // before adding the analytic feature, including the takeoff lip.
  prepared(x:number,z:number) {
    const banks=this.terrain.cover!.banks;
    if(banks.clear(x,z,0))return 0;
    const i=Math.floor(2*x),j=Math.floor(2*z),u=2*x-i,v=2*z-j;
    const a=(banks.at(i,j)>>8)*(1-u)+(banks.at(i+1,j)>>8)*u;
    const b=(banks.at(i,j+1)>>8)*(1-u)+(banks.at(i+1,j+1)>>8)*u;
    return MathUtils.smoothstep(a*(1-v)+b*v,0,250);
  }

  private height(x:number,z:number,lift:number) {
    const g=this.terrain;
    if(!g.cover)return g.getHeight(x,z);
    if(this.cover!==g.cover){
      this.tags.fill(NaN);
      this.cover=g.cover;
    }
    const i=Math.floor(x*.5),j=Math.floor(z*.5),u=x*.5-i;
    const h=cubic(z*.5-j,this.row(i,j-1,u,lift),this.row(i,j,u,lift),
      this.row(i,j+1,u,lift),this.row(i,j+2,u,lift));
    // Sculpted features are evaluated analytically AFTER filtering.
    // A bank mask is sampled on half-metre voxels. Blend its outer
    // shoulder across the same two-metre footprint as the deck so a
    // skier leaving a roller doesn't take off a second time on its seam.
    const banks=g.cover.banks;
    const park=banks.clear(x,z,1.55) ? 0 :
      .36*this.prepared(x,z)+.16*(this.prepared(x-1.55,z)+this.prepared(x+1.55,z)
        +this.prepared(x,z-1.55)+this.prepared(x,z+1.55));
    const y=g.getPreparedHeight(x,z,park ? MathUtils.lerp(h,g.getBaseHeight(x,z),park) : h);
    return g.aprons ? g.aprons.height(x,z,y) : y;
  }

  getHeight(x:number,z:number) {
    return this.height(x,z,this.lift);
  }

  getNormal(x:number,z:number,out:Vector3,eps=2.2) {
    if(!this.terrain.cover)return this.terrain.getNormal(x,z,out,eps);
    return out.set(this.getHeight(x-eps,z)-this.getHeight(x+eps,z),2*eps,
      this.getHeight(x,z-eps)-this.getHeight(x,z+eps)).normalize();
  }
}
