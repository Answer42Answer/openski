import * as THREE from 'three';

/** Cubic interpolation between two measured samples. Only change the
 * tangent, never the elevation at a survey vertex. */
function bend(a:number,b:number,c:number,d:number,t:number){
  const slope=c-b, left=.5*(c-a)-slope, right=.5*(d-b)-slope;
  return t*(1-t)*((1-t)*left-t*right);
}

const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

// Surface height minus a reference plane is affine on each of the
// two triangles. In the clipped cell the maximum must occur at one of
// the four corners or at an endpoint of the clipped diagonal u+v=1.
function corner(a:number,b:number,c:number,d:number,u:number,v:number){
  return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
export function ceiling(h:Float32Array,k:number,p:number,x:number,z:number,r:number,dx:number,dz:number){
  const x0=Math.max(0,x-r),x1=Math.min(1,x+r);
  const z0=Math.max(0,z-r),z1=Math.min(1,z+r);
  const a=h[k],b=h[k+1]-dx,c=h[k+p]-dz,d=h[k+p+1]-dx-dz;
  let high=Math.max(corner(a,b,c,d,x0,z0),corner(a,b,c,d,x0,z1),
                    corner(a,b,c,d,x1,z0),corner(a,b,c,d,x1,z1));
  const lo=Math.max(x0,1-z1),hi=Math.min(x1,1-z0);
  if(lo<=hi)high=Math.max(high,c+(b-c)*(b>c?hi:lo));
  return high+x*dx+z*dz;
}

/** Refine only cells touching a groomed bed. The collision sampler and
 * the near index buffer both use the same floats and the same diagonal.
 * Unrefined neighbours and the perimeter of each 32-cell tile must keep
 * a straight edge so a different detail level can meet it. */
export class PisteSurface {
  readonly offset:Int32Array;
  readonly heights:Float32Array;
  readonly stride:number;

  constructor(readonly cols:number,readonly split:number,private raw:Float32Array,marked:Uint8Array){
    const n=cols-1,p=this.stride=split+1;
    const ids=this.offset=new Int32Array(cols*cols).fill(-1);
    let total=0;
    for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
      const k=j*cols+i;
      if(marked[k]||marked[k+1]||marked[k+cols]||marked[k+cols+1]){
        ids[k]=total;
        total+=p*p;
      }
    }
    const h=this.heights=new Float32Array(total);
    for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
      const k=j*cols+i,start=ids[k];
      if(start<0)continue;
      const top=j%32!==0&&ids[k-cols]>=0, bottom=(j+1)%32!==0&&ids[k+cols]>=0;
      const left=i%32!==0&&ids[k-1]>=0, right=(i+1)%32!==0&&ids[k+1]>=0;
      const l=k+cols;
      for(let z=0;z<p;z++){
        const v=z/split;
        const a=mix(raw[k],raw[l],v)+(left?bend(raw[k-cols],raw[k],raw[l],raw[l+cols],v):0);
        const b=mix(raw[k+1],raw[l+1],v)+(right?bend(raw[k-cols+1],raw[k+1],raw[l+1],raw[l+cols+1],v):0);
        for(let x=0;x<p;x++){
          const u=x/split;
          const c=top?bend(raw[k-1],raw[k],raw[k+1],raw[k+2],u):0;
          const d=bottom?bend(raw[l-1],raw[l],raw[l+1],raw[l+2],u):0;
          h[start+p*z+x]=mix(a,b,u)+mix(c,d,v);
        }
      }
    }
  }

  sample(start:number,u:number,v:number){
    const x=u*this.split,z=v*this.split;
    const i=Math.min(this.split-1,Math.floor(x)),j=Math.min(this.split-1,Math.floor(z));
    const k=start+j*this.stride+i,l=k+this.stride,tx=x-i,tz=z-j,h=this.heights;
    return tx+tz<=1?h[k]+tx*(h[k+1]-h[k])+tz*(h[l]-h[k]):
      h[l+1]+(1-tx)*(h[l]-h[l+1])+(1-tz)*(h[k+1]-h[l+1]);
  }

  ceiling(start:number,x:number,z:number,r:number,unit:number,dx:number,dz:number){
    const s=this.split,p=this.stride,h=this.heights;
    const minX=Math.max(0,Math.floor((x-r)*s)),maxX=Math.min(s-1,Math.floor((x+r)*s));
    const minZ=Math.max(0,Math.floor((z-r)*s)),maxZ=Math.min(s-1,Math.floor((z+r)*s));
    let high=-Infinity;
    for(let j=minZ;j<=maxZ;j++)for(let i=minX;i<=maxX;i++){
      high=Math.max(high,ceiling(h,start+j*p+i,p,x*s-i,z*s-j,r*s,dx/(unit*s),dz/(unit*s)));
    }
    return high;
  }

  /** Append render vertices after the park has cut the underbed. Apply
   * its lowering only to the draw mesh. The park supplies its own contact. */
  extend(geometry:THREE.BufferGeometry){
    const raw=this.raw;
    const src=geometry.attributes;
    const n=raw.length+this.heights.length;
    const pos=new THREE.BufferAttribute(new Float32Array(n*3),3);
    const normal=new THREE.BufferAttribute(new Float32Array(n*3),3);
    const uv=new THREE.BufferAttribute(new Float32Array(n*2),2);
    pos.array.set(src.position.array);
    normal.array.set(src.normal.array);
    uv.array.set(src.uv.array);
    const interp=(a:ArrayLike<number>,k:number,stride:number,u:number,v:number)=>{
      const b=k+stride,c=k+this.cols*stride;
      return mix(mix(a[k],a[b],u),mix(a[c],a[c+stride],u),v);
    };
    const norm=new THREE.Vector3();
    for(let k=0;k<this.offset.length;k++){
      const start=this.offset[k];
      if(start<0)continue;
      const l=k+this.cols;
      const a=pos.getY(k)-raw[k],b=pos.getY(k+1)-raw[k+1];
      const c=pos.getY(l)-raw[l],d=pos.getY(l+1)-raw[l+1];
      for(let z=0;z<=this.split;z++)for(let x=0;x<=this.split;x++){
        const u=x/this.split,v=z/this.split;
        const i=start+z*this.stride+x,id=i+raw.length;
        const sink=mix(mix(a,b,u),mix(c,d,u),v);
        pos.setXYZ(id,mix(pos.getX(k),pos.getX(k+1),u),this.heights[i]+sink,mix(pos.getZ(k),pos.getZ(l),v));
        uv.setXY(id,mix(uv.getX(k),uv.getX(k+1),u),mix(uv.getY(k),uv.getY(l),v));
        norm.set(interp(normal.array,k*3,3,u,v),interp(normal.array,k*3+1,3,u,v),
          interp(normal.array,k*3+2,3,u,v)).normalize();
        normal.setXYZ(id,norm.x,norm.y,norm.z);
      }
    }
    geometry.setAttribute('position',pos).setAttribute('normal',normal).setAttribute('uv',uv);
  }

  tile(base:Uint32Array){
    const s=this.split;
    let count=0;
    for(let j=0;j<base.length;j+=6)if(this.offset[base[j]]>=0)count++;
    if(!count)return base;
    const result=new Uint32Array(base.length+count*(s*s-1)*6);
    let at=0;
    for(let j=0;j<base.length;j+=6){
      const k=base[j],first=this.offset[k],size=first<0?1:s;
      const step=first<0?this.cols:this.stride;
      const index=first<0?k:this.offset.length+first;
      for(let z=0;z<size;z++)for(let x=0;x<size;x++){
        const a=index+z*step+x,b=a+step;
        result[at++]=a;result[at++]=b;result[at++]=a+1;
        result[at++]=b;result[at++]=b+1;result[at++]=a+1;
      }
    }
    return result;
  }
}
