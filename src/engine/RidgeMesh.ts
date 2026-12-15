import * as THREE from 'three';

interface Bounds {
  innerWorldSize:number;
  outerWorldSize:number;
  baseElev:number;
}

/** Decode the two triangle trees from build_ridge_mesh.mjs. The shared vertex
 * cache is temporary. The light baker resamples the finished mesh below. */
export function ridgeMesh(bytes:ArrayBuffer, bounds:Bounds):THREE.BufferGeometry {
  const header=new DataView(bytes);
  const bits=header.getUint32(0,true), count=header.getUint32(4,true);
  const heightOffset=8+Math.ceil(bits/16)*2;
  if(count<4||count>65535||heightOffset+count*2!==bytes.byteLength) throw Error('Invalid ridge mesh');
  const flags=new Uint8Array(bytes,8,heightOffset-8);
  const elev=new Uint16Array(bytes,heightOffset);
  const positions=new Float32Array(count*3);
  const n=1024, step=n+1, end=step*step-1;
  const index=new Uint16Array(end+1);
  const pitch=bounds.outerWorldSize/n, half=bounds.outerWorldSize/2, inner=bounds.innerWorldSize/2;
  const faces:number[]=[];
  let cursor=0, vertex=0;
  function add(k:number) {
    if(index[k]) return index[k]-1;
    const x=k%step*pitch-half, z=Math.floor(k/step)*pitch-half;
    let y=elev[vertex]/8-bounds.baseElev;
    const edge=Math.max(Math.abs(x),Math.abs(z));
    y-=36*(1-THREE.MathUtils.smoothstep(edge,inner-380,inner+260));
    y-=180*THREE.MathUtils.smoothstep(Math.hypot(x,z),half*.88,half*1.15);
    const v=vertex++;
    positions[3*v]=x;
    positions[3*v+1]=y;
    positions[3*v+2]=z;
    index[k]=v+1;
    return v;
  }
  function visit(a:number,b:number,c:number,level:number){
    if(level<20){
      const bit=cursor++;
      if(flags[bit>>3]&(1<<(bit&7))){
        const m=(a+b)>>1;
        add(m);
        visit(c,a,m,level+1);
        visit(b,c,m,level+1);
        return;
      }
    }
    const i=index[a]-1,j=index[b]-1,k=index[c]-1;
    // Remove only faces entirely under the inner survey.
    const extent=Math.max(Math.abs(positions[i*3]),Math.abs(positions[i*3+2]),
      Math.abs(positions[j*3]),Math.abs(positions[j*3+2]),
      Math.abs(positions[k*3]),Math.abs(positions[k*3+2]));
    if(extent>=inner-340) faces.push(i,j,k);
  }
  add(0); add(end); add(n); add(end-n);
  visit(0,end,n,0);
  visit(end,0,end-n,0);
  if(cursor!==bits||vertex!==count) throw Error('Malformed ridge tree');
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setIndex(faces);
  geo.userData.adaptive=true;
  geo.computeVertexNormals();
  return geo;
}

/** Rasterise the final triangle tree once, before visibility reorders it.
 * The light field follows the same ridge crests, boundary triangles and
 * piste elevations as the visible surfaces. No new network resource. */
export function ridgeLightGrid(geo:THREE.BufferGeometry,ground:THREE.BufferGeometry,world:number,res:number){
  const h=new Float32Array(res*res).fill(NaN);
  const scale=(res-1)/world, mid=(res-1)/2;
  const pos=geo.attributes.position, ix=geo.index!.array;
  const u=new Float32Array(pos.count),v=new Float32Array(pos.count);
  for(let i=0;i<u.length;i++){
    u[i]=pos.getX(i)*scale+mid;
    v[i]=pos.getZ(i)*scale+mid;
  }
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2];
    const x=u[a],z=v[a],xu=u[b]-x,xv=v[b]-z,yu=u[c]-x,yv=v[c]-z;
    const inv=1/(xu*yv-xv*yu);
    const y=pos.getY(a),dy=pos.getY(b)-y,dz=pos.getY(c)-y;
    const left=Math.ceil(Math.min(x,u[b],u[c])),right=Math.floor(Math.max(x,u[b],u[c]));
    const bottom=Math.floor(Math.max(z,v[b],v[c]));
    for(let r=Math.ceil(Math.min(z,v[b],v[c]));r<=bottom;r++){
      for(let k=left;k<=right;k++){
        const s=((k-x)*yv-(r-z)*yu)*inv;
        const t=((r-z)*xu-(k-x)*xv)*inv;
        if(s>=-1e-6&&t>=-1e-6&&s+t<=1.000001)h[r*res+k]=y+s*dy+t*dz;
      }
    }
  }
  // Regular inner grid. Use the same diagonal as the piste's PlaneGeometry.
  const g=ground.attributes.position,stride=Math.sqrt(g.count);
  const width=2*Math.abs(g.getX(0))*scale;
  const start=mid-width/2,end=mid+width/2,ratio=(stride-1)/width;
  for(let r=Math.ceil(start);r<=end;r++){
    for(let k=Math.ceil(start);k<=end;k++){
      const x=(k-start)*ratio,z=(r-start)*ratio;
      const i=Math.min(stride-2,Math.floor(x)),j=Math.min(stride-2,Math.floor(z));
      const s=x-i,t=z-j,a=j*stride+i;
      const b=g.getY(a+1),c=g.getY(a+stride);
      h[r*res+k]=s+t<1?g.getY(a)*(1-s-t)+s*b+t*c:
        g.getY(a+stride+1)*(s+t-1)+(1-s)*c+(1-t)*b;
    }
  }
  return h.includes(NaN)?undefined:h;
}

/** Join the two surveys once both are loaded. The older sunlit overlap
 * could cut through a shaded slope even with the 36 m vertical offset.
 * Replace it with a ring of triangles sharing the exact piste perimeter.
 * The outer tree guarantees a two-sample grid in the transition zone. */
export function stitchHorizon(geo:THREE.BufferGeometry,ground:THREE.BufferGeometry,world:number){
  const p=geo.attributes.position,g=ground.attributes.position;
  const n=Math.sqrt(g.count)-1,inner=Math.abs(g.getX(0));
  const grid=geo.userData.adaptive?1024:Math.sqrt(p.count)-1;
  const stride=geo.userData.adaptive?2:1;
  const pitch=world/grid;
  const radius=Math.fround((Math.ceil(((inner+pitch*.12)/pitch+grid*.5)/stride)*stride-grid*.5)*pitch);
  const xyz=new Float32Array((p.count+4*n)*3);
  const rim:number[][]=[[],[],[],[]], edge:number[]=[];
  const along=(v:number,k:number)=>k===0?p.getX(v):k===1?p.getZ(v):k===2?-p.getX(v):-p.getZ(v);
  const dist=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),d=Math.max(Math.abs(x),Math.abs(z));
    dist[i]=d;
    xyz[3*i]=x;
    // Undo the overlap drop outside the new cut. Keep the horizon fade.
    xyz[3*i+1]=p.getY(i)+36*(1-THREE.MathUtils.smoothstep(d,inner-380,inner+260));
    xyz[3*i+2]=z;
    if(d!==radius)continue;
    if(z===-radius)rim[0].push(i);
    if(x===radius)rim[1].push(i);
    if(z===radius)rim[2].push(i);
    if(x===-radius)rim[3].push(i);
  }
  const ix=geo.index!.array,faces:number[]=[];
  for(let j=0;j<ix.length;j+=3){
    const a=ix[j],b=ix[j+1],c=ix[j+2];
    if(Math.max(dist[a],dist[b],dist[c])<=radius)continue;
    // A future mesh without a forced border keeps the intact fallback.
    if(Math.min(dist[a],dist[b],dist[c])<radius)return false;
    faces.push(a,b,c);
  }
  for(let side=0;side<4;side++){
    const row=rim[side].sort((a,b)=>along(a,side)-along(b,side));
    if(row.length<2||along(row[0],side)!==-radius||along(row[row.length-1],side)!==radius)return false;
    const col=n+1;
    for(let j=0;j<n;j++){
      const id=side===0?j:side===1?n+j*col:side===2?g.count-1-j:(n-j)*col;
      const v=p.count+edge.length;
      edge.push(id);
      xyz[v*3]=g.getX(id);
      xyz[v*3+1]=g.getY(id);
      xyz[v*3+2]=g.getZ(id);
    }
    let i=0,j=0;
    const border=(i:number)=>p.count+(side*n+i)%(4*n);
    while(i<n||j+1<row.length){
      if(j+1===row.length||(i<n&&(i+1)/n<=(along(row[j+1],side)/radius+1)*.5)){
        faces.push(border(i),border(i+1),row[j]);
        i++;
      }else{
        faces.push(border(i),row[j+1],row[j]);
        j++;
      }
    }
  }
  geo.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  geo.setIndex(faces);
  geo.deleteAttribute('normal');
  geo.computeVertexNormals();
  const normal=geo.attributes.normal,ng=ground.attributes.normal;
  for(let i=0;i<edge.length;i++){
    const j=edge[i];
    normal.setXYZ(p.count+i,ng.getX(j),ng.getY(j),ng.getZ(j));
  }
  return true;
}
