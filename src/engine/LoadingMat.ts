import * as THREE from 'three';

// Negative station Z is the public entrance, positive Z the lift corridor.
// One texture covers both the packed apron and the recessed rubber mat.
// Heights and triangle diagonals on the apron come from the collision mesh.
function bootPrints(){
  const n=512;
  const rgba=new Uint8Array(n*n*4), pressure=new Uint8Array(n*n);
  let seed=37302;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let trail=0;trail<77;trail++){
    const foot=trail%2?-1:1;
    const start=foot*(2.09+rand()*2.23);
    const speed=.34+rand()*.24;
    const turn=(rand()-.48)*.084;
    const curve=(rand()-.5)*.077;
    const approach=9.17+rand()*1.3;
    const phase=rand()*6.28;
    const dir=rand()>.53?1:-1;
    for(let i=-10;i<=24;i++){
      const f=i%2===0?dir:-dir, k=i*speed;
      const v=approach+k+.11*rand();
      const x=start+k*turn+Math.max(k,0)**2*curve+f*(.08+.069*rand())+.12*Math.sin(k*1.5+phase);
      const yaw=turn+Math.max(0,k)*curve*2+f*(.15+rand()*.23);
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const X=(.5+x/16)*n,Y=(v-3)/16*n;
      for(let y=Math.max(0,Math.floor(Y)-6);y<=Math.min(n-1,Y+6);y++){
        for(let j=Math.max(0,Math.floor(X)-6);j<=Math.min(n-1,X+6);j++){
          const dx=(j-X)*c-(y-Y)*s,dz=dir*((j-X)*s+(y-Y)*c);
          const length=Math.abs(dz), w=Math.abs(dx);
          if(length>5.6||w>2.15-.026*length*length||Math.abs(dz+1.2)<.71)continue;
          const block=Math.abs(Math.sin(dz*1.84))>.43&&w>.4;
          const a=y*n+j;
          pressure[a]=Math.min(255,pressure[a]+(block?69:24)+rand()*47);
        }
      }
    }
  }
  for(let row=0;row<n;row++){
    const d=3+(row+.5)*16/n;
    for(let j=0;j<n;j++){
      const x=(j+.5)*16/n-8;
      const id=row*n+j;
      const track=pressure[id]/255;
      const line=THREE.MathUtils.smoothstep(Math.abs(Math.abs(x)-3.27),.4,2.03);
      const roll=.42*Math.cos(x*3.47+d*1.587)+.21*Math.sin(6.41*x-4.03*d)
        +.23*Math.cos(13.22*d+12.61*x)+.26*Math.sin(x*1.27-d*1.72);
      const salt=rand()-.5;
      const rim=1-THREE.MathUtils.smoothstep(Math.abs(x),5.66,6.68);
      const edge=THREE.MathUtils.smoothstep(d,3.25,6.8)*
        (1-THREE.MathUtils.smoothstep(d+.63*roll+Math.sin(x)*.68,10.36,15.7))*rim;
      const lip=d-10.24;
      // A boot carries snow in and compresses the loose surface going out.
      const outside=THREE.MathUtils.smoothstep(lip+.27*roll+.13*salt,-.31,.24);
      const wind=THREE.MathUtils.smoothstep(lip*.23+.34*line+.44*roll+.51*salt,-.46,.12);
      const opacity=THREE.MathUtils.lerp((.68*wind+.58*track)*(.74+.26*salt),
        (.11+.42*track+.116*roll+.08*salt)*(1-.63*line),outside);
      const shade=THREE.MathUtils.lerp(.57+.15*roll+.2*salt-.14*track,.29+.12*roll+.13*salt-.18*track,outside);
      const value=255*THREE.MathUtils.clamp(shade,.07,.88);
      rgba.set([value*.88,value*.92,value,255*edge*THREE.MathUtils.clamp(opacity,0,1)],id*4);
    }
  }
  const map=new THREE.DataTexture(rgba,n,n);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

export class LoadingMat{
  private p:number[]=[];
  private uv:number[]=[];
  private ix:number[]=[];
  add(m:THREE.Matrix4,vertices:number[],faces:number[],start:number,first:number,mirror:boolean){
    const origin=this.p.length/3;
    const inv=m.clone().invert(),p=new THREE.Vector3();
    const vertex=(x:number,y:number,z:number)=>{
      this.uv.push(.5+(mirror?-1:1)*x/16,(-z-3)/16);
      p.set(x,y,z).applyMatrix4(m);
      this.p.push(p.x,p.y,p.z);
    };
    for(let i=start;i<vertices.length;i+=3){
      p.fromArray(vertices,i).applyMatrix4(inv);
      vertex(p.x,p.y,p.z);
    }
    for(let j=first;j<faces.length;j++)this.ix.push(origin+faces[j]-start/3);
    const k=this.p.length/3;
    for(const z of [-3,-10.17])for(const x of [-6.67,6.67])vertex(x,.383,z);
    this.ix.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  mesh(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geo.setIndex(this.ix);
    geo.computeVertexNormals();
    const mat=new THREE.MeshLambertMaterial({map:bootPrints(),transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
    const tread=new THREE.Mesh(geo,mat);
    tread.receiveShadow=true;
    return tread;
  }
}
