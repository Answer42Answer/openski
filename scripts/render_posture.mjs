// CPU contact sheets of the live game skeleton. No GL context or browser.
// Columns = entry / apex / exit, rows = side / rear / front, relative
// to the running surface. Skins use the actual rig-local uniform palette.
import * as T from 'three';
import {createServer} from 'vite';
import {createServer as offlineServer} from 'node:http';
import {mkdirSync,writeFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {ridePoses} from './verify_posture.mjs';
import {offlineRider} from './verify_butter.mjs';
const out=process.argv[2]??'raw_data/a10';
const sheets=[];
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:{server:offlineServer()},watch:null},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const load=name=>server.ssrLoadModule('/src/engine/'+name+'.ts');
const rider=await offlineRider(load);
const V=T.Vector3;
const size=Number(process.env.SIZE)||360,w=size*3,rgba=Buffer.alloc((4*w+1)*w),zbuf=new Float32Array(size*size);
const palette={Mat_SnowPants:0x3a4453,Mat_JacketPrimary:0xf04430,Mat_JacketSecondary:0x9b231c,
  Mat_JacketAccent:0xff9064,BoardRed:0xfa4523,Mat_GoggleLens:0xffb351,Mat_FaceSkin:0xe1ab82,
  PoleAccent:0xdd5229,BootLacing:0xc95a37,BindingMetal:0xaab2c2,PackPrimary:0x303a47};
let col;
try {
  await ridePoses(load,rider,(name,frame,column)=>{
    if(column<0)return;
    if(!column)begin();
    rider.container.updateMatrixWorld(true);
    draw(rider.container.matrixWorld.clone().invert(),rider.exposureRig);
    if(column===2)save(name);
  },true);
  writeFileSync(out+'/index.html',`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>OpenSki · Posture and press contact</title>
    <style>
      body{background:#122032;color:#f3f6fb;margin:3vw;font:16px system-ui}
      main{display:grid;gap:2vw;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr))}
      figure{margin:0}h2{font-size:19px;font-weight:600;text-transform:capitalize}
      p{color:#c0d2e5;max-width:76ch}img{width:100%;display:block}
      figcaption{display:flex;padding:.6rem 0}span{width:33.33%;text-align:center}
    </style>
    <h1>OpenSki · Posture and press contact</h1>
    <p>Rows show the side, rear and front views. Turns run at 54 km/h and presses at 26 km/h.
    These offline renders use the game skeleton and deck flex with simplified materials and lighting.</p>
    <main>${sheets.join('')}</main></html>`);
}finally{rider.dispose();await server.close()}

function begin(){
  col=0;
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    const k=(4*w+1)*y+x*4+1,light=(y%size)/size;
    const c=(x%size===0||y%size===0)?125:198+36*light;
    rgba.set([c,c+8,c+17,255],k);
  }
}
function draw(inv,rig){
  const v=new V(),b=new V(),mat=new T.Matrix4();
  const parts=[];
  rig.root.traverseVisible(o=>{
    if(!o.isMesh||!o.material.visible)return;
    const g=o.geometry,a=g.attributes,points=[];
    const basis=inv.clone().multiply(o.matrixWorld);
    const beam=[rider.press.left,rider.press.right,rider.press.board].find(d=>d.part===o);
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i);
      if(o.isSkinnedMesh){
        v.setScalar(0);
        for(let j=0;j<4;j++){
          const weight=a.skinWeight.getComponent(i,j);
          if(!weight)continue;
          mat.fromArray(rig.boneUniformData,16*a.skinIndex.getComponent(i,j));
          v.addScaledVector(b.fromBufferAttribute(a.position,i).applyMatrix4(mat),weight);
        }
      }else if(beam){
        if(a.aRocker.getX(i)<0)v.applyQuaternion(beam.mount.quaternion).add(beam.mount.position);
        else beam.deform(v,a.aRocker.getX(i));
      }
      points.push(v.clone().applyMatrix4(basis));
    }
    parts.push({points,g,color:palette[o.material.name]??0x232c39});
  });
  for(let row=0;row<3;row++){
    zbuf.fill(-Infinity);
    const yaw=[Math.PI/2,0,Math.PI][row];
    const screen=new T.Matrix4().makeRotationX(.09).multiply(new T.Matrix4().makeRotationY(-yaw));
    for(const {points,g,color} of parts){
      const vertices=points.map(p=>{
        const a=p.clone();a.y-=.91;
        a.applyMatrix4(screen).multiplyScalar(size*.413);
        a.x+=size*.5;a.y=size*.5-a.y;
        return a;
      });
      for(let i=0;i<(g.index?.count??points.length);i+=3){
        const a=vertices[g.index?.getX(i)??i],b=vertices[g.index?.getX(i+1)??i+1],c=vertices[g.index?.getX(i+2)??i+2];
        const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,d=c.z-a.z;
        const nz=x*v-y*u,nx=y*d-z*v,ny=z*u-x*d;
        if(Math.abs(nz)<1e-6)continue;
        const f=.63+.66*Math.max(0,Math.sign(nz)*(-.41*nx-.70*ny+.58*nz)/Math.hypot(nx,ny,nz));
        const l=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),r=Math.min(size-1,Math.max(a.x,b.x,c.x));
        const t=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),bottom=Math.min(size-1,Math.max(a.y,b.y,c.y));
        for(let j=t;j<=bottom;j++)for(let k=l;k<=r;k++){
          const h=((k-a.x)*v-(j-a.y)*u)/nz,m=((j-a.y)*x-(k-a.x)*y)/nz;
          if(h<0||m<0||m+h>1)continue;
          const depth=a.z+h*z+m*d,key=j*size+k;
          if(depth<zbuf[key])continue;
          zbuf[key]=depth;
          const at=(j+size*row)*(4*w+1)+4*(k+col*size)+1;
          for(let channel=0;channel<3;channel++)rgba[at+channel]=Math.min(255,((color>>(16-8*channel))&255)*f);
        }
      }
    }
  }
  col++;
}
function save(name){
  const chunk=(id,data)=>{
    const b=Buffer.alloc(data.length+12);
    b.writeUInt32BE(data.length);b.write(id,4);data.copy(b,8);
    b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);
    return b;
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w);header.writeUInt32BE(w,4);header[8]=8;header[9]=6;
  mkdirSync(out,{recursive:true});
  const bytes=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',header),chunk('IDAT',deflateSync(rgba)),chunk('IEND',Buffer.alloc(0))]);
  writeFileSync(out+'/'+name+'.png',bytes);
  const stages=name.endsWith('butter')?['Press','Release','Ride out']:['Entry','Apex','Exit'];
  const title=name.replace('-',' · ').replace('heel','heelside').replace('toe','toeside');
  sheets.push(`<figure><h2>${title}</h2><figcaption>${stages.map(label=>'<span>'+label+'</span>').join('')}</figcaption>
    <img alt="${title}" src="data:image/png;base64,${bytes.toString('base64')}"></figure>`);
}
