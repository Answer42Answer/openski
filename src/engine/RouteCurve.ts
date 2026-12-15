import * as THREE from 'three';

/** Cable and ski paths stay fixed after layout. Each span of the
 * Catmull-Rom curve is exactly cubic in its local parameter. Recover its
 * coefficients from four points once, preserving Three's knot choice,
 * end conditions and arc-length map even beside the short station guides.
 * The terrain, cable meshes and player camera use the original Three curve. */
export class RouteCurve extends THREE.CatmullRomCurve3 {
  private readonly coeff:Float64Array;
  private readonly before=new THREE.Vector3();

  constructor(points:THREE.Vector3[]){
    super(points);
    const n=points.length-1;
    this.coeff=new Float64Array(12*n);
    const b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let i=0;i<n;i++){
      this.getPoint((i+1/3)/n,b);
      this.getPoint((i+2/3)/n,c);
      for(let axis=0;axis<3;axis++){
        const a=points[i].getComponent(axis),d=points[i+1].getComponent(axis);
        const first=b.getComponent(axis)-a;
        const second=c.getComponent(axis)-b.getComponent(axis)-first;
        const third=d-c.getComponent(axis)-first-2*second;
        const k=12*i+4*axis;
        this.coeff[k]=a;
        this.coeff[k+1]=3*first-1.5*second+third;
        this.coeff[k+2]=4.5*(second-third);
        this.coeff[k+3]=4.5*third;
      }
    }
  }

  private sample(t:number,out:THREE.Vector3){
    const c=this.coeff,n=c.length/12,p=t*n;
    const i=Math.min(n-1,Math.floor(p)),u=p-i,k=12*i;
    return out.set(
      c[k]+u*(c[k+1]+u*(c[k+2]+u*c[k+3])),
      c[k+4]+u*(c[k+5]+u*(c[k+6]+u*c[k+7])),
      c[k+8]+u*(c[k+9]+u*(c[k+10]+u*c[k+11])));
  }

  frameAt(u:number,position:THREE.Vector3,tangent:THREE.Vector3){
    const t=this.getUtoTmapping(u,0);
    this.sample(t,position);
    // Use Three's centred difference, including across knot boundaries.
    this.sample(Math.max(0,t-.0001),this.before);
    this.sample(Math.min(1,t+.0001),tangent).sub(this.before).normalize();
  }
}
