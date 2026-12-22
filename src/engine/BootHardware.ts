import * as THREE from 'three';
import { LiftKit } from './LiftKit';

// Inferred binding in the boot frame. The sole centre is 32 mm above the
// board base. +X points at the toes, Z across the boot, Y up. Build two
// mirrored sets before the existing deck mounts separate the two feet.
const base=0x212734, eva=0x10151f, nylon=0x394457, edge=0x596371;
export function boardHardware(duck:number,compact:boolean){
  const assembled={BindingDark:new LiftKit(),BindingMetal:new LiftKit(),BoardRed:new LiftKit()};
  for(const side of [-1,1]){
    const dark=new LiftKit(compact),metal=new LiftKit(compact),signal=new LiftKit(compact);
    const offset=new THREE.Matrix4().makeRotationY(-side*duck).setPosition(0,0,side*.25+.006);
    // A curved ribbon with independent inner/outer surfaces. Use real
    // thickness on the silhouette, including the two edges of each vent.
    function ribbon(kit:LiftKit,tint:number,lo:number,hi:number,across:number,along:number,
      point:(u:number,v:number)=>THREE.Vector3){
      const g=new THREE.PlaneGeometry(1,1,across,along);
      const p=g.attributes.position;
      for(let j=0,i=0;j<=along;j++)for(let k=0;k<=across;k++,i++){
        const q=point(lo+(hi-lo)*k/across,j/along);
        p.setXYZ(i,q.x,q.y,q.z);
      }
      g.computeVertexNormals();
      const thick=.0035,back=g.clone(),normal=g.attributes.normal;
      for(let i=0;i<p.count;i++)for(let k=0;k<3;k++){
        const h=normal.getComponent(i,k)*thick,x=p.getComponent(i,k);
        back.attributes.position.setComponent(i,k,x-h);
        p.setComponent(i,k,x+h);
      }
      const index=back.index!.array;
      for(let j=0;j<index.length;j+=3)[index[j],index[j+1]]=[index[j+1],index[j]];
      back.computeVertexNormals();
      const rim:number[]=[];
      const vertex=(src:typeof p,i:number)=>rim.push(src.getX(i),src.getY(i),src.getZ(i));
      function join(a:number,b:number){
        const q=back.attributes.position;
        vertex(p,a);vertex(p,b);vertex(q,b);
        vertex(p,a);vertex(q,b);vertex(q,a);
      }
      const stride=across+1;
      for(let i=0;i<across;i++){
        join(i,i+1);
        join(along*stride+i+1,along*stride+i);
      }
      for(let i=0;i<along*stride;i+=stride){
        join(i+stride,i);
        join(i+across,i+stride+across);
      }
      const wall=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(rim,3));
      wall.computeVertexNormals();
      kit.append(g,tint);kit.append(back,tint);kit.append(wall,tint);
    }
    dark.box(base,0,.021,0,.292,.012,.144);
    dark.box(eva,-.072,.029,0,.154,.006,.131);
    dark.box(nylon,.099,.035,0,.105,.016,.128,0,0,.119);
    for(const s of [-1,1]){
      const z=s*.076;
      dark.box(base,-.009,.038,z,.269,.035,.009);
      dark.box(nylon,-.09,.064,z,.098,.026,.011,0,0,-.32);
      dark.rod(nylon,-.093,.051,z,-.156,.118,.07*s,.009);
      dark.rod(base,-.157,.116,.07*s,-.174,.12,.026*s,.01);
      metal.rod(0xffffff,-.102,.079,z,-.102,.079,.087*s,.009);
      dark.rod(eva,-.102,.079,.087*s,-.102,.079,.089*s,.005, .003);
    }
    dark.rod(base,-.174,.12,-.031,-.174,.12,.031,.01);
    // Lateral cable dial beside the existing crossed tongue laces.
    dark.rod(eva,-.061,.161,.048*side,-.061,.161,.073*side,.023,.019);
    metal.rod(0xffffff,-.061,.161,.073*side,-.061,.161,.076*side,.016);
    dark.rod(base,-.061,.161,.076*side,-.061,.161,.079*side,.012);
    if(!compact)for(const s of [-1,1]){
      metal.rod(0xffffff,-.047,.161+.011*s,.064*side,.035,.128+.009*s,.051*side,.00125);
    }
    const spine=(u:number,v:number)=>{
      const h=.077+.196*v+.009*Math.sin(v*Math.PI)-.018*u*u;
      return new THREE.Vector3(-.187+.056*u*u+.026*v,h,u*(.073+.008*Math.sin(4*v)));
    };
    const n=compact?4:8;
    for(const s of [-1,1]){
      ribbon(dark,nylon,s*.42,s,3,n,spine);
      ribbon(signal,0xffffff,s*.81,s*.94,1,n,(u,v)=>spine(u,v*.74+.17).add(new THREE.Vector3(-.007,0,0)));
    }
    ribbon(dark,base,-.43,.43,4,2,(u,v)=>spine(u,v*.43));
    ribbon(dark,edge,-.43,.43,4,2,(u,v)=>spine(u,.79+.21*v));
    dark.box(eva,-.166,.246,0,.018,.026,.084,0,0,-.15);
    dark.box(nylon,-.188,.166,0,.019,.059,.036,0,0,-.14);
    metal.box(0xffffff,-.199,.165,0,.006,.019,.023);
    for(const toe of [false,true]){
      const x=toe?.117:.011,y=toe?.119:.196;
      const band=(u:number,v:number)=>{
        const a=u*1.44;
        const d=(v-.5)*(toe?.047:.074)*(1-.44*u*u);
        return new THREE.Vector3(x+d+(toe?.009:-.054)*u*u,y+(toe?-.21:-.90)*d-
          (toe?.065:.135)*(1-Math.cos(a)),(toe?.077:.079)*Math.sin(a));
      };
      ribbon(dark,base,-1,1,n*2,2,band);
      ribbon(dark,edge,-.63,.63,n,1,(u,v)=>band(u,.14+.68*v).add(new THREE.Vector3(.002,.005,0)));
      ribbon(signal,0xffffff,-.68,.68,n,1,(u,v)=>band(u,.38+.17*v).add(new THREE.Vector3(.004,.009,0)));
      // Ladder, teeth, hinged lever and the steel release bail.
      const p=band(.72*side,.5),z=side*.083;
      dark.box(eva,p.x,p.y-.017,z,.026,.085,.008,0,0,toe?0:-.37);
      for(let i=0;i<5;i++)dark.box(edge,p.x-(toe?0:i*.0022),p.y-i*.006,z+side*.006,.023,.0026,.004);
      metal.box(0xffffff,p.x,p.y+.009,z+side*.009,.034,.029,.009);
      dark.box(base,p.x,p.y+.01,z+side*.015,.022,.019,.005);
      signal.box(0xffffff,p.x+.005,p.y+.022,z+side*.017,.014,.031,.005,0,0,-.37);
      metal.rod(0xffffff,p.x-.019,p.y+.003,z+.018*side,p.x+.019,p.y+.003,z+.018*side,.003);
    }
    for(const [out,k] of [[assembled.BindingDark,dark],[assembled.BindingMetal,metal],[assembled.BoardRed,signal]]){
      out.append(k.mesh('Binding').geometry.applyMatrix4(offset),0xffffff,true);
    }
  }
  return (mesh:THREE.Mesh)=>{
    const mat=mesh.material as THREE.MeshStandardMaterial;
    const key=mat.name as keyof typeof assembled;
    if(!Object.prototype.hasOwnProperty.call(assembled,key))return;
    mesh.geometry=assembled[key].mesh(key).geometry;
    mat.vertexColors=true;
    mat.color.setHex(key==='BindingMetal'?0xb3bdc8:0xffffff);
    mat.roughness=key==='BindingMetal'?.39:.74;
    mat.metalness=key==='BindingMetal'?.66:.042;
  };
}
