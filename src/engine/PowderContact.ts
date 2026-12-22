import { MathUtils, Vector4, type Matrix4, type Object3D, type Vector3 } from 'three';
import type { TerrainField } from './TerrainField';

/** The live slot is a plane through the loaded rail. Store the actual
 * equipment frame so the pocket follows skids and rotating presses. */
export class PowderContact {
  readonly foot=new Vector4(); // centre xz and horizontal right axis
  readonly plane=new Vector4(); // floor Y, dY/dX, dY/dZ and half-width

  load(frame:Matrix4,origin:Vector3,normal:Vector3,hop:number,ski:boolean,mobile:boolean){
    const e=frame.elements,x=e[12],z=e[14],inv=1/Math.max(.001,Math.hypot(e[8],e[10]));
    const dx=-normal.x/normal.y,dz=-normal.z/normal.y;
    this.foot.set(x,z,e[10]*inv,-e[8]*inv);
    // Cover the binding overhang and one cell of the inner render grid.
    this.plane.set(origin.y-hop+(x-origin.x)*dx+(z-origin.z)*dz,dx,dz,
      (ski?.25:.17)+(mobile?.26:.09));
  }

  getHeight(x:number,z:number) {
    return this.plane.x+(x-this.foot.x)*this.plane.y+(z-this.foot.y)*this.plane.z;
  }

  // Non-player poses still settle against the visible surface.
  settle(terrain:TerrainField,body:Object3D,ski:boolean,speed:number,immersion:number,delta:number){
    const {x,z}=body.position;
    if(terrain.cover!.banks.at(Math.round(2*x),Math.round(2*z))>>8===255)return delta;
    const pack=Math.max(0,terrain.getHeight(x,z)-terrain.getBaseHeight(x,z));
    const weight=immersion*MathUtils.smoothstep(pack,.025,.18);
    if(!weight)return delta;
    const plane=MathUtils.smoothstep(speed,2.5,17);
    const sink=weight*Math.min(Math.max(0,pack-.018),MathUtils.lerp(.255,ski?.092:.073,plane));
    delta-=weight*Math.max(0,delta-.016);
    body.rotateX(weight*(.028+.068*plane));
    return delta-sink;
  }
}

// A rounded slot, flat under the running length. Its sides return to the
// untouched wind deposit with zero slope at both ends of the blend.
export const bootPocket=/* glsl */`
  uniform vec4 uFoot,uRidePlane;
  void settleBoots(vec2 xz,inout vec4 bed,inout float shape){
    vec2 p=xz-uFoot.xy;
    if(uRidePlane.w<=0. || dot(p,p)>2.89)return;
    vec2 right=uFoot.zw,forward=vec2(right.y,-right.x);
    vec2 local=vec2(dot(p,right),dot(p,forward));
    vec2 q=max(abs(local)-vec2(uRidePlane.w,1.04),vec2(0.));
    float t=min(1.,length(q)/.39);
    if(t>=1.)return;
    float h=uRidePlane.x+dot(uRidePlane.yz,p);
    // Draw displaced snow back into a low pocket, even on dry vertices
    // at the very edge of the piste (normally tucked 45 mm below grade).
    float fill=max(0.,h-bed.r-.045);
    float snow=smoothstep(.002,.018,max(bed.g,fill));
    float w=snow*(1.-t*t*(3.-2.*t));
    float delta=h-bed.r;
    vec2 d=sign(local)*q;
    vec2 gradient=-6.*snow*(1.-t)*(d.x*right+d.y*forward)/(.39*.39);
    bed.ba=mix(bed.ba,-uRidePlane.yz,w)-gradient*delta;
    bed.r+=w*delta;
    bed.g=max(bed.g,fill*w);
    shape=clamp(shape+w*delta*2.,-.94,.94);
  }
`;

/** Signed trench profile, in metres, for the existing world imprint.
 * Keep the loose lip much shallower than the cut. A cubic wall and a
 * quartic shoulder meet with a horizontal tangent. Store the derivative
 * in GB, as for the groomed steel print. */
export function slumpedCut(a:Uint32Array,id:number,pitch:number,d:number,ex:number,ez:number,
    radius:number,pressure:number,outer:number,ski:boolean,endCap:boolean,rideHeight:number){
  const span=MathUtils.clamp(radius*.72+(ski?.093:.135),ski?.16:.24,.44);
  const width=span+(ski?.008:.041);
  const x=d*pitch;
  // A rounded segment end may cut, but must never push a crosswise
  // wall into the following stamp or put a mound ahead of the board.
  if(x>=width+(endCap?0:.28))return;
  const t=MathUtils.clamp(1+(x-width)/span,0,1);
  const u=(x-width-.14)/.14;
  const cap=Math.max(0,1-u*u);
  const lip=.17+.102*outer;
  const value=pressure*(.95*(1-t*t*(3-2*t))-lip*cap*cap);
  const stored=(128-(a[id]&255))/121;
  if(value>0?stored>=value:stored>0||stored<=value)return;
  const g=.206*pressure*(-5.7*t*(1-t)/span+4*lip*u*cap/.14)/Math.max(.01,d);
  const shade=128-Math.round(value*121);
  // Alpha carries steel load on piste. In loose snow it holds the
  // residual floor above the DEM, premultiplied by the cut profile.
  const floor=Math.round(255*MathUtils.clamp(rideHeight,0,1)*MathUtils.clamp((128-shade)/112,0,1));
  a[id]=(floor<<24)|shade|((128-Math.round(MathUtils.clamp(g*ex,-1,1)*119))<<8)
             |((128-Math.round(MathUtils.clamp(g*ez,-1,1)*119))<<16);
}
