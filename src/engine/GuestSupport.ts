import * as THREE from 'three';
import type { TerrainField } from './TerrainField';

// Adjacent vertices in the draw buffer may belong to a pole, a hand and
// the boot. Group spatial neighbours in a separate read-only contact copy.
const stride=18*32;
const count=16;
const span=stride*count;

function spread(x:number){
  let i=Math.max(0,Math.min(255,Math.floor(128+x*56)));
  i=(i|(i<<8))&0x00f00f;
  i=(i|(i<<4))&0x0c30c3;
  return (i|(i<<2))&0x249249;
}

type Probe={
  foot:boolean;pack:boolean;points:Float32Array;
  bounds:Float32Array;parents:Float32Array;tip:number;contact:number;
};

/** Bound the support function of a convex combination by the same
 * combination of supports. A negative rest weight reverses the corner.
 * No motion model or terrain samples are approximated here. */
function bound(b:Float32Array,t:number,w:Float32Array,k:number,rest:number,
               x:number,y:number,z:number){
  const ix=x>=0?0:3,iy=y>=0?1:4,iz=z>=0?2:5;
  const u=Math.abs(x),v=Math.abs(y),r=Math.abs(z);
  let cap=0;
  for(let j=0;j<6;j++,t+=6){
    const weight=j?w[k+j-1]:rest;
    if(weight>0)cap+=weight*(u*b[t+ix]+v*b[t+iy]+r*b[t+iz]);
    else if(weight<0)cap-=weight*(u*b[t+3-ix]+v*b[t+5-iy]+r*b[t+7-iz]);
  }
  return cap+.000002;
}

/**
 * On its side a guest may rest on a binding, a hip, or a bent elbow.
 * Evaluate the same five-pose blend as the GPU for the falling guest only.
 * Never shift the feet of upright guests or mutate the source buffers.
 */
export class GuestSupport {
  private readonly plane=new THREE.Vector3();
  private readonly probes:Probe[]=[];
  private radius=0;
  constructor(parts:ReadonlyArray<{geo:THREE.BufferGeometry}>){
    for(const {geo} of parts){
      const poses=[geo.attributes.position,...geo.morphAttributes.position];
      const base=poses[0],gear=geo.attributes._touring;
      const groups:number[][]=[[],[],[],[]];
      const keys=new Uint32Array(base.count);
      for(let i=0;i<base.count;i++){
        const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
        keys[i]=spread(x)|(spread(y)<<1)|(spread(z)<<2);
        groups[(y<.32?0:1)+(gear?.getX(i)>.5?2:0)].push(i);
      }
      // Separate the two supporting regions and the removable pack.
      // A low foot can no longer keep an entire arm in the search.
      for(const [group,ids] of groups.entries()){
        if(!ids.length)continue;
        ids.sort((a,b)=>keys[a]-keys[b]);
        const p=new Float32Array(ids.length*18);
        const bounds=new Float32Array(Math.ceil(p.length/stride)*36).fill(-Infinity);
        const parents=new Float32Array(Math.ceil(p.length/span)*36).fill(-Infinity);
        for(let n=0;n<ids.length;n++){
          const i=ids[n],o=n*18,b=Math.floor(o/stride)*36;
          for(let j=0;j<6;j++){
            const a=poses[j],k=o+j*3;
            p[k]=a.getX(i);p[k+1]=a.getY(i);p[k+2]=a.getZ(i);
            const x=p[k]+(j?p[o]:0),y=p[k+1]+(j?p[o+1]:0),z=p[k+2]+(j?p[o+2]:0);
            const t=b+6*j;
            bounds[t]=Math.max(bounds[t],x);bounds[t+3]=Math.max(bounds[t+3],-x);
            bounds[t+1]=Math.max(bounds[t+1],y);bounds[t+4]=Math.max(bounds[t+4],-y);
            bounds[t+2]=Math.max(bounds[t+2],z);bounds[t+5]=Math.max(bounds[t+5],-z);
            this.radius=Math.max(this.radius,x*x+y*y+z*z);
          }
        }
        for(let i=0;i<bounds.length;i++){
          const k=Math.floor(i/(count*36))*36+i%36;
          parents[k]=Math.max(parents[k],bounds[i]);
        }
        this.probes.push({foot:!(group&1),pack:group>=2,points:p,bounds,parents,tip:0,contact:0});
      }
    }
  }

  /** Solve for the support line in the rolling plane. The last contact
   * vertex is just a search seed, evaluated anew in each pose. */
  tip(weights:Float32Array,slot:number,sign:number,phase:number) {
    const k=slot*5;
    const a=weights[k],b=weights[k+1],c=weights[k+2],d=weights[k+3],e=weights[k+4];
    const rest=1-a-b-c-d-e;
    const width=.99+.088*Math.cos(phase*13.81),height=.965+.091*Math.sin(phase*21.37);
    const light=Math.sin(phase*6.13)<=.56;
    let angle=1.08;
    for(let pass=0;pass<4;pass++){
      const X=Math.sin(angle),Y=Math.cos(angle);
      let foot=Infinity,torso=Infinity,fx=0,fy=0,tx=0,ty=0;
      for(const probe of this.probes){
        if(light&&probe.pack)continue;
        const {points:p,bounds,parents}=probe;
        const u=-X*width*sign,v=-Y*height;
        let best=probe.foot?foot:torso;
        // Visit the previous winner first. It may no longer win after a
        // turn, so still consider every other box that can beat it.
        for(let start=-stride,t=-36;start<p.length;start+=stride,t+=36){
          if(start>=0){
            if(start%span===0&&-bound(parents,t/count,weights,k,rest,u,v,0)>best){
              start+=span-stride;t+=36*(count-1);continue;
            }
            if(-bound(bounds,t,weights,k,rest,u,v,0)>best)continue;
          }
          const end=start<0?probe.tip+18:Math.min(start+stride,p.length);
          for(let i=start<0?probe.tip:start;i<end;i+=18){
            const x=sign*width*(p[i]+a*p[i+3]+b*p[i+6]+c*p[i+9]+d*p[i+12]+e*p[i+15]);
            const y=height*(p[i+1]+a*p[i+4]+b*p[i+7]+c*p[i+10]+d*p[i+13]+e*p[i+16]);
            const level=X*x+Y*y;
            if(level>=best)continue;
            best=level;probe.tip=i;
            if(probe.foot){foot=level;fx=x;fy=y;}
            else{torso=level;tx=x;ty=y;}
          }
        }
      }
      if(Math.abs(torso-foot)<.0006||ty<=fy+.001)break;
      angle=Math.min(1.69,Math.max(.53,Math.atan2(ty-fy,fx-tx)));
    }
    return angle;
  }

  settle(pose:THREE.Matrix4,weights:Float32Array,index:number,ground:Pick<TerrainField,'getHeight'> & Partial<Pick<TerrainField,'upperPlane'>>){
    const k=index*5,m=pose.elements;
    const a=weights[k],b=weights[k+1],c=weights[k+2],d=weights[k+3],e=weights[k+4];
    let y=-Infinity;
    const radius=Math.sqrt(this.radius*Math.max(
      m[0]**2+m[1]**2+m[2]**2,m[4]**2+m[5]**2+m[6]**2,m[8]**2+m[9]**2+m[10]**2));
    const plane=this.plane,rest=1-a-b-c-d-e;
    const cull=rest>=-1e-6&&ground.upperPlane?.(m[12],m[14],radius+.001,plane);
    const X=plane.x*m[0]+plane.z*m[2]-m[1],Y=plane.x*m[4]+plane.z*m[6]-m[5],Z=plane.x*m[8]+plane.z*m[10]-m[9];
    const light=m[8]*m[8]+m[9]*m[9]+m[10]*m[10]<1;
    for(const probe of this.probes){
      if(light&&probe.pack)continue;
      const {points:p,bounds,parents}=probe;
      for(let start=cull?-stride:0,t=cull?-36:0;start<p.length;start+=stride,t+=36){
        if(cull&&start>=0){
          if(start%span===0&&plane.y+bound(parents,t/count,weights,k,rest,X,Y,Z)<y){
            start+=span-stride;t+=36*(count-1);continue;
          }
          if(plane.y+bound(bounds,t,weights,k,rest,X,Y,Z)<y)continue;
        }
        const end=start<0?probe.contact+18:Math.min(start+stride,p.length);
        for(let i=start<0?probe.contact:start;i<end;i+=18){
          const u=p[i]+a*p[i+3]+b*p[i+6]+c*p[i+9]+d*p[i+12]+e*p[i+15];
          const v=p[i+1]+a*p[i+4]+b*p[i+7]+c*p[i+10]+d*p[i+13]+e*p[i+16];
          const w=p[i+2]+a*p[i+5]+b*p[i+8]+c*p[i+11]+d*p[i+14]+e*p[i+17];
          if(cull&&plane.y+X*u+Y*v+Z*w<y)continue;
          const x=m[12]+m[0]*u+m[4]*v+m[8]*w;
          const z=m[14]+m[2]*u+m[6]*v+m[10]*w;
          const elevation=ground.getHeight(x,z)-(m[1]*u+m[5]*v+m[9]*w);
          if(elevation>y){y=elevation;probe.contact=i;}
        }
      }
    }
    m[13]=y+.002;
  }
}
