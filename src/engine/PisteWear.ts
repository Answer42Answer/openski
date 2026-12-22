import * as THREE from 'three';

/** Own half of the blue channel for each public doorway. 24 m wide,
 * 12 m deep. Boot tracks start at the door and fan out towards the
 * plaza. Negative relief is a packed sole, positive is its kicked lip. */
export function doorTracks(data:Uint8ClampedArray,n:number,slot:number){
  let state=slot?55293:30417;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const px=n/24;
  const base=slot*n/2;
  const density=new Float32Array(n*n/2);
  const relief=new Float32Array(density.length);
  const smooth=THREE.MathUtils.smoothstep;
  for(let track=0;track<56;track++){
    const direction=rand()>.43?1:-1;
    const bearing=[-.97,-.63,-.19,.24,1.17][track%5]*(slot?-1:1)+(rand()-.5)*.49;
    let x=(rand()-.5)*1.47,y=.21+.41*rand();
    const stride=.35+.206*rand(),splay=.093+.074*rand(),weight=.54+.45*rand();
    let course=(rand()-.5)*1.13;
    const size=.81+rand()*.28,drift=(rand()-.5)*.17;
    for(let k=0;k<31;k++){
      course+=(bearing+drift-course)*.19+(rand()-.5)*.258;
      x+=Math.sin(course)*stride;
      y+=Math.cos(course)*stride;
      const sign=k%2===0?1:-1, angle=course+sign*(.087+.24*rand())+(rand()-.5)*.24;
      const a=Math.sin(angle),b=Math.cos(angle);
      const u=n*.5+(x+sign*splay*b)*px,v=(y-sign*splay*a)*px;
      const intensity=weight*smooth(y,0,.68)*(1-smooth(Math.max(Math.abs(x),y),7.58,11.3));
      if(!intensity)continue;
      const t=Math.ceil(.27*px);
      const heelLoad=.42+rand()*.67, toeLoad=.27+rand()*.78;
      for(let j=Math.round(v)-t;j<=Math.round(v)+t;j++){
        if(j<0||j>=n/2)continue;
        for(let i=Math.round(u)-t;i<=Math.round(u)+t;i++){
          if(i<0||i>=n)continue;
          const dx=(i-u)/px,dz=(j-v)/px;
          const lateral=Math.abs(dx*b-dz*a)/size;
          const run=(dx*a+dz*b)*direction/size;
          const shape=Math.hypot(Math.max(0,Math.abs(run)-.113),lateral)-.069
            +.012*smooth(-run,-.02,.09)+.009*(rand()-.5);
          if(shape>.041)continue;
          const heel=smooth(Math.abs(run+.038),.012,.027);
          const sole=(1-smooth(shape,-.018,.008))*(.29+.71*heel);
          const lip=1-smooth(Math.abs(shape-.015),.004,.029);
          const tread=.77+.16*Math.cos(171*run)+.19*rand();
          const idx=j*n+i;
          density[idx]+=intensity*(1-smooth(shape,-.026,.041));
          const depth=109*sole*tread*(run<-.04?heelLoad:toeLoad);
          relief[idx]=relief[idx]*(1-.7*sole)+intensity*(51*lip-depth);
        }
      }
    }
  }
  // Where a dozen guests have stepped, only the last shallow print
  // disturbs the compressed path. Estimate neighbourhood traffic on a
  // half-metre grid, separately from the contact of an individual boot.
  const cells=48,scale=cells/n,load=new Float32Array(cells*cells/2);
  for(let j=0;j<n/2;j++)for(let i=0;i<n;i++)
    load[Math.floor(j*scale)*cells+Math.floor(i*scale)]+=density[j*n+i]*scale*scale;
  for(let j=0;j<n/2;j++)for(let i=0;i<n;i++){
    const u=Math.max(0,i*scale-.5),v=Math.max(0,j*scale-.5);
    const x=Math.floor(u),y=Math.floor(v),a=y*cells+x;
    const b=x<cells-1?a+1:a,r=y<cells/2-1?cells:0;
    const surface=(load[a]*(1-u+x)+load[b]*(u-x))*(1-v+y)
                +(load[a+r]*(1-u+x)+load[b+r]*(u-x))*(v-y);
    const compact=smooth(surface,.106,1.21);
    const h=relief[j*n+i]*(1-.87*compact)-compact*17;
    data[4*((n-1-base-j)*n+i)+2]=128+Math.max(-97,Math.min(46,h));
  }
}

export class DoorTraffic {
  readonly entries=[new THREE.Vector4(1e6,1e6,0,1),new THREE.Vector4(1e6,1e6,0,1)];

  set(map:THREE.DataTexture,slot:number,wing:THREE.Group,z:number){
    const c=Math.cos(wing.rotation.y),s=Math.sin(wing.rotation.y);
    this.entries[slot].set(wing.position.x+s*z,wing.position.z+c*z,s,c);
    const {data,width}=map.image;
    doorTracks(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),width,slot);
    map.needsUpdate=true;
  }
}

/** Encode the cross-track finite difference at the source texel pitch.
 * Wrap each row independently. Alpha is data, never coverage. */
export function cutSlopes(data:Uint8ClampedArray,n:number){
  for(let k=0;k<data.length;k+=4*n)for(let i=0;i<n;i++){
    const left=k+4*(i===0?n-1:i-1),right=k+4*(i===n-1?0:i+1);
    data[k+4*i+3]=128+data[right+1]-data[left+1];
  }
}

/** A 42 m seamless relief tile. Conserve the bright lip when a cut overlaps an
 * earlier track. Sample in trail coordinates so long arcs follow the piste. */
export function pisteWearMap() {
  const c = document.createElement('canvas'), n = 1024;
  c.width = c.height = n;
  const ctx = c.getContext('2d',{willReadFrequently:true})!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0,0,n,n);
  let seed = 60032;
  const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  ctx.lineCap = 'round';
  for (let i=0; i<31; i++) {
    const base = random()*n;
    const start = random()*n;
    const phi = random()*Math.PI*2;
    const size = .55+random()*.61;
    const radius = 30+random()*130;
    const frequency = (1+Math.floor(random()*2))*Math.PI*2/n;
    const double = random()>.6;
    const w = (double ? 2 : 4.5)*size;
    const alpha = .22+random()*.51;
    const bank = random()<.5?1:-1;
    for (const offset of double ? [-3.8,3.8] : [0]) {
      for (const side of [-1,0,1]) {
        const path = new Path2D();
        for (let y=0;y<=n;y+=3) {
          const x = base + Math.sin(phi+y*frequency)*radius + offset +
            .49*(random()-.5)+Math.sin(y*.069+phi)*.84;
          path.lineTo(x+side*n,y);
        }
        const grad = ctx.createLinearGradient(0,0,0,n);
        for (let k=0;k<=24;k++) {
          const t=k/24;
          const fade = .46+.42*Math.sin(2*Math.PI*(t+start/n));
          grad.addColorStop(t,'rgba(17,29,46,'+(alpha*fade)+')');
        }
        const lip=ctx.createLinearGradient(0,0,0,n);
        for(let k=0;k<=72;k++){
          const t=k/72;
          const cut=.35+.32*Math.cos(t*n*frequency+phi)+.22*Math.sin(30*Math.PI*t+phi);
          const h=alpha*(.08+Math.max(0,cut)*.87);
          lip.addColorStop(t,'rgba(255,255,255,'+h+')');
        }
        // The board sweeps a broader, shallow polished bed before
        // the loaded edge forms the narrow lip. Reuse the same arc
        // and pressure gradient, including its periodic boundary.
        if (!double) {
          ctx.save();
          ctx.lineWidth=w*2.6;
          ctx.globalAlpha=.29;
          ctx.strokeStyle=grad;
          ctx.stroke(path);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(bank*w*.43,0);
        ctx.lineWidth=w*(double?1.89:1.74);
        ctx.strokeStyle=lip;
        ctx.stroke(path);
        ctx.restore();
        ctx.lineWidth=w;
        ctx.strokeStyle=grad;
        ctx.stroke(path);
      }
    }
  }
  // Use a separate channel for traffic at the lifts. Left and right boot
  // treads are staggered and turn together. Pack without adding a sampler.
  const wear=ctx.getImageData(0,0,n,n);
  ctx.fillStyle='#808080';
  ctx.fillRect(0,0,n,n);
  for(let path=0;path<78;path++){
    let x=random()*n,y=random()*n,angle=random()*Math.PI*2;
    const steps=12+random()*39, bend=(random()-.5)*.076, stride=11+random()*5;
    for(let j=0;j<steps;j++){
      const side=j%2?1:-1;
      angle+=bend+(random()-.5)*.17;
      x+=Math.cos(angle)*stride;
      y+=Math.sin(angle)*stride;
      const u=x+Math.sin(angle)*side*3.5, v=y-Math.cos(angle)*side*3.5;
      ctx.save();
      ctx.translate((u+2*n)%n,(v+2*n)%n);
      ctx.rotate(angle-side*.17);
      ctx.globalAlpha=.29+random()*.49;
      ctx.fillStyle='#efefef';
      ctx.fillRect(-4,-2.5,10,4.8);
      ctx.fillStyle='#303030';
      ctx.fillRect(-4.2,-1.65,3,3.5);
      ctx.fillRect(-.6,-1.7,5,3.6);
      ctx.fillStyle='#777777';
      ctx.fillRect(1,-1.7,.84,3.6);
      ctx.restore();
    }
  }
  const boots=ctx.getImageData(0,0,n,n).data;
  for(let i=0;i<boots.length;i+=4)wear.data[i]=boots[i];
  // Loose clusters just beyond the churned lips. Wrap the 4 cm
  // grains in the same height tile so the normal and mips agree.
  for(let y=0;y<n;y+=2)for(let x=0;x<n;x+=2){
    const lip=wear.data[(y*n+x)*4+1]-128;
    if(lip<9 || random()>.064)continue;
    const side=random()<.5?-1:1;
    for(let i=0;i<5;i++){
      const u=(x+side*(2+Math.floor(5*random())))&(n-1);
      const v=(y+Math.floor(8*random())-4)&(n-1);
      wear.data[(v*n+u)*4+1]+=Math.min(45,lip)*(.29+.64*random());
    }
  }
  cutSlopes(wear.data,n);
  const texture = new THREE.DataTexture(new Uint8Array(wear.data.buffer),n,n);
  texture.flipY = texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 2;
  return texture;
}
