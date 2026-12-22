import { MathUtils, Vector4, type Object3D } from 'three';
import type { TerrainField } from './TerrainField';

/** Inferred penetration below the uncompressed support point. The rider
 * displaces loose snow locally. Never add the boot depression back into
 * the support sampler on the next tick. */
export class PowderContact {
  readonly foot=new Vector4(); // centre xz and unit right axis
  readonly pressure=new Vector4(0,0,0,0); // load, planing, ski, penetration

  settle(terrain:TerrainField,body:Object3D,heading:number,ski:boolean,speed:number,
         immersion:number,delta:number,player:boolean){
    const {x,z}=body.position;
    // A sculpted kicker can also stand above the DEM.
    if(terrain.cover!.banks.at(Math.round(2*x),Math.round(2*z))>>8===255)return delta;
    const pack=Math.max(0,terrain.getHeight(x,z)-terrain.getBaseHeight(x,z));
    const weight=immersion*MathUtils.smoothstep(pack,.025,.18);
    if(!weight)return delta;
    const plane=MathUtils.smoothstep(speed,2.5,17);
    const sink=weight*Math.min(Math.max(0,pack-.018),MathUtils.lerp(.255,ski?.092:.073,plane));
    // A soft mound under a tip yields instead of jacking up both feet.
    delta-=weight*Math.max(0,delta-.016);
    body.rotateX(weight*(.028+.068*plane));
    if(player){
      this.foot.set(x,z,Math.cos(heading),-Math.sin(heading));
      this.pressure.set(weight,plane,ski?1:0,sink);
    }
    return delta-sink;
  }
}

// Compact polynomial humps have zero slope at the perimeter. Their
// analytic gradients light the pocket even when no sun reaches it.
export const bootPocket=/* glsl */`
  uniform vec4 uFoot,uPressure;
  void settleBoots(vec2 xz,inout vec4 bed,inout float shape){
    vec2 p=xz-uFoot.xy;
    if(uPressure.x<=0. || dot(p,p)>1.45)return;
    vec2 right=uFoot.zw,forward=vec2(right.y,-right.x);
    float side=dot(p,right),along=dot(p,forward);
    float radius=.278+.135*uPressure.z;
    float u=side/radius, v=along*.99;
    float weight=uPressure.x*smoothstep(.02,.16,bed.g);
    // Slump into the binding, with a soft lip wrapping each side.
    float f=max(0.,1.-u*u-v*v);
    float a=abs(u)-1.,g=max(0.,1.-1.55*a*a-1.34*v*v);
    float sink=.006+.40*uPressure.w;
    float lip=.024+.018*(1.-uPressure.y);
    // Open a connected slot from front binding to nose as it planes.
    float b=(along-.46)*1.82;
    float n=max(0.,1.-u*u-b*b);
    float tip=.068*uPressure.y;
    float h=lip*g*g-sink*f*f-tip*n*n;
    float du=4.*(u*(sink*f+tip*n)-lip*g*1.55*a*sign(u))/radius;
    float dv=4.*(.99*v*(sink*f-1.34*lip*g)+1.82*b*tip*n);
    bed.r+=weight*h;
    bed.ba-=weight*(du*right+dv*forward);
    shape=clamp(shape+weight*h*3.,-.94,.94);
  }
`;

/** Signed trench profile, in metres, for the existing world imprint.
 * Keep the loose lip much shallower than the cut. A cubic wall and a
 * quartic shoulder meet with a horizontal tangent. Store the derivative
 * in GB, as for the groomed steel print. */
export function slumpedCut(a:Uint32Array,id:number,pitch:number,d:number,ex:number,ez:number,
    radius:number,pressure:number,outer:number,ski:boolean,endCap:boolean){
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
  a[id]=shade|((128-Math.round(MathUtils.clamp(g*ex,-1,1)*119))<<8)
             |((128-Math.round(MathUtils.clamp(g*ez,-1,1)*119))<<16);
}
