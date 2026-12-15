import * as THREE from 'three';
import type { TerrainField } from './TerrainField';

const slots=512, prepCap=80, approach=14, seconds=17;

/** Ground-only contact ribbons. Keep one ring, not one draw per guest.
 * Station approaches are pre-stamped. Travel, age and distance reject joins
 * across a teleport, the loop at the bottom of a run or a crowd level change. */
export class GuestTracks {
  readonly mesh:THREE.Mesh;
  private readonly position=new THREE.BufferAttribute(new Float32Array((slots+prepCap*approach)*12),3);
  private readonly stamp=new THREE.BufferAttribute(new Float32Array((slots+prepCap*approach)*4),1);
  private readonly pressure=new THREE.BufferAttribute(new Float32Array((slots+prepCap*approach)*8),2);
  private readonly transfer=new Float32Array(240);
  private readonly now={value:0};
  private readonly head={value:new THREE.Vector2()};
  private readonly previous=new Float32Array(240*6);
  private readonly imprint=new Float32Array(240);
  private count=0;
  private cursor=0;
  private start=-1;
  private end=0;

  constructor() {
    const geo=new THREE.BufferGeometry();
    const idx:number[]=[],uv:number[]=[];
    for(let i=0;i<slots+prepCap*approach;i++) {
      const a=i*4;
      idx.push(a,a+1,a+2,a+1,a+3,a+2);
      uv.push(-1,0,1,0,-1,1,1,1);
    }
    geo.setAttribute('position',this.position.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('born',this.stamp.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pressure',this.pressure.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);
    geo.setDrawRange(0,0);
    this.mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
      blending:THREE.CustomBlending,blendSrc:THREE.DstColorFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
      polygonOffset:true,polygonOffsetFactor:-1,uniforms:{now:this.now,ring:this.head},
      vertexShader:`
        attribute float born;
        attribute vec2 pressure;
        uniform float now;
        uniform vec2 ring;
        varying vec4 vCut;
        varying vec2 vGround;
        void main(){
          float age = now-abs(born);
          float visible = (1.-smoothstep(66.,109.,distance(cameraPosition,position)))
            * (1.-smoothstep(5.,${seconds}.,age));
          // Let the oldest cuts trail out before the ring overwrites
          // them. Keep permanent approaches separate from moving guests.
          float slot=float(gl_VertexID/4)-ring.x;
          float lag=mod(ring.y-slot,512.);
          if(slot>=0.)visible*=1.-smoothstep(423.,512.,lag);
          vGround=position.xz;
          vCut=vec4(uv.x,sign(born),visible*pressure.x,pressure.y);
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec4 vCut;
        varying vec2 vGround;
        // Average each rail over the pixel area before summing the pair.
        // Preserve the independent loads when both fit in one pixel.
        vec2 groove(float x,float radius,float halfWidth,float footprint,float load,float pack){
          float w=halfWidth*(1.+.34*load);
          float a=x-radius;
          float width=abs(a)/w;
          float covered=max(0.,min(a+.5*footprint,w)-max(a-.5*footprint,-w))/footprint;
          float raised=smoothstep(.4,.91,width)*(1.-smoothstep(1.06,1.61,width))*
            (1.-smoothstep(.07,.42,footprint));
          float base=mix(1.-smoothstep(.05,1.46,width),covered,smoothstep(.09,.37,footprint));
          float pressure=(1.+.71*load)*(.83+.36*pack);
          return vec2(.52*base,.31*raised)*pressure;
        }
        void main(){
          float footprint=max(.001,fwidth(vCut.x));
          float skid=smoothstep(.69,1.26,vCut.z);
          // Fixed snow structure in world space. The inner ski sheds
          // weight and wanders slightly while the loaded edge stays put.
          float drift=sin(dot(vGround,vec2(3.9,1.7)));
          float pack=cos(dot(vGround,vec2(-1.49,3.73)));
          float crust=.46*drift+.32*pack+.22*drift*pack;
          vec2 mark;
          if(vCut.y>0.){
            float w=(.139+.096*skid)*(1.+.33*crust);
            float r=.659-.021*skid;
            float tilt=vCut.w;
            float chatter=.062*drift-.047*pack;
            mark=groove(vCut.x,r+chatter*(.56-.45*tilt),w,footprint,tilt,.71*crust+.29*pack)
                +groove(-vCut.x,r-chatter*(.56+.45*tilt),w,footprint,-tilt,.68*crust-.32*pack);
          }else{
            mark=groove(vCut.x,0.,(.38+.26*skid)*(1.+.43*crust),footprint,0.,crust);
          }
          mark*=vCut.z;
          // Multiply the existing snow illumination, including shadows.
          // Raised crystals can be brighter than the undisturbed bed.
          float opacity=min(.92,mark.x+mark.y);
          vec3 contact=vec3(.61,.68,.77)*mark.x+vec3(1.14)*mark.y;
          gl_FragColor=vec4(contact*(opacity/max(.00001,mark.x+mark.y)),opacity);
        }`
    }));
    this.mesh.frustumCulled=false;
    this.mesh.userData.noAO=true;
  }

  private segment(i:number,x:number,y:number,z:number,sx:number,sz:number,
    X:number,Y:number,Z:number,SX:number,SZ:number,time:number,
    ground?:TerrainField,from=1,to=1,before=0,after=0) {
    const j=i*4,p=this.position;
    const h=(x:number,y:number,z:number)=>(ground?ground.getHeight(x,z):y)+.026;
    p.setXYZ(j,x-sx,h(x-sx,y,z-sz),z-sz);
    p.setXYZ(j+1,x+sx,h(x+sx,y,z+sz),z+sz);
    p.setXYZ(j+2,X-SX,h(X-SX,Y,Z-SZ),Z-SZ);
    p.setXYZ(j+3,X+SX,h(X+SX,Y,Z+SZ),Z+SZ);
    this.pressure.setXY(j,from,before).setXY(j+1,from,before);
    this.pressure.setXY(j+2,to,after).setXY(j+3,to,after);
    this.stamp.array.fill(time,j,j+4);
    this.start=this.start<0?i:Math.min(this.start,i);
    this.end=Math.max(this.end,i+1);
  }

  stage(terrain:TerrainField,p:{wx:number,wz:number,baseYaw:number,idlePhase:number,isSnowboard:boolean}) {
    let x=p.wx,z=p.wz,y=terrain.getHeight(x,z),yaw=p.baseYaw;
    const width=p.isSnowboard?.23:.26;
    const length=.67+.29*Math.cos(p.idlePhase*8.12);
    const weight=(j:number)=>(1-THREE.MathUtils.smoothstep(j,approach*.46,approach))*
      (.6+.27*Math.sin(.93*j+p.idlePhase));
    const transfer=(j:number)=>p.isSnowboard?0:.48*Math.sin(p.idlePhase-.63*j);
    for(let j=0;j<approach && this.count<prepCap*approach;j++){
      const next=yaw+.081*Math.sin(j*.34+p.idlePhase);
      const X=x+Math.sin(next)*length,Z=z+Math.cos(next)*length,Y=terrain.getHeight(X,Z);
      this.segment(this.count++,x,y,z,width*Math.cos(yaw),-width*Math.sin(yaw),
        X,Y,Z,width*Math.cos(next),-width*Math.sin(next),p.isSnowboard?-1e7:1e7,terrain,weight(j),weight(j+1),transfer(j),transfer(j+1));
      x=X;y=Y;z=Z;yaw=next;
    }
  }

  sample(i:number,pose:THREE.Matrix4,board:boolean,ground?:TerrainField,down=0,plaza=false,outside=0) {
    const p=this.previous, k=i*6, m=pose.elements;
    // When the rider goes over, their hip is offset from the binding and
    // local X turns upright. Project along the snowboard's long axis.
    const x=m[12]+m[4]*.39*down,z=m[14]+m[6]*.39*down;
    const y=down&&ground?ground.getHeight(x,z):m[13],dist=(p[k]-x)**2+(p[k+2]-z)**2;
    if(p[k+5]>0 && dist<(down?.0225:plaza?.064:.3844) && this.now.value-p[k+5]<.5)return;
    const load=board||down>.1?0:THREE.MathUtils.clamp(outside,-.96,.96);
    const w=(board?.16:.233)+down*(.31+.052*Math.sin(7*x+z*12));
    const sx=w*(down?m[10]:m[0]),sz=w*(down?-m[8]:m[2]);
    if(dist<5 && p[k+5]>0 && this.now.value-p[k+5]<.5 &&
      (!plaza||dist>.008&&(sx*p[k+3]+sz*p[k+4])>0)){
      // Angular change per metre approximates curvature. Slide a
      // slightly wider patch through the apex and fade its scuffed lip
      // into the following straight. Share endpoint pressure between quads.
      const area=Math.abs(sx*p[k+4]-sz*p[k+3]);
      const span=Math.sqrt((sx*sx+sz*sz)*(p[k+3]**2+p[k+4]**2)*dist);
      const turn=Math.min(1,area/Math.max(.0001,span));
      const packed=.68+.19*Math.sin(x*2.85+z*1.36+i)+.118*Math.sin(x*4.71-z*5.19);
      const dx=x-p[k],dz=z-p[k+2];
      const slip=Math.min(1,Math.abs(dx*sx+dz*sz)/Math.max(.0001,w*Math.sqrt(dist)));
      const depth=down>.1?1:packed+Math.min(.65,turn*.82+slip*.75);
      const from=this.imprint[i]||depth;
      const to=from+.73*(depth-from);
      this.imprint[i]=to;
      const old=this.transfer[i];
      this.transfer[i]=old+.79*(load-old);
      this.segment(this.count+this.cursor,p[k],p[k+1],p[k+2],p[k+3],p[k+4],
        x,y,z,sx,sz,board||down>.1?-this.now.value:this.now.value,ground,from,to,old,this.transfer[i]);
      this.cursor=(this.cursor+1)%slots;
    }else{
      this.imprint[i]=0;
      this.transfer[i]=load;
    }
    p[k]=x;p[k+1]=y;p[k+2]=z;p[k+3]=sx;p[k+4]=sz;p[k+5]=this.now.value;
  }

  tick(dt:number) {this.now.value+=dt;}

  flush() {
    if(this.start<0)return;
    this.head.value.set(this.count,this.cursor);
    const g=this.mesh.geometry;
    g.setDrawRange(0,Math.max(g.drawRange.count,this.end*6));
    for(const a of [this.position,this.stamp,this.pressure]) {
      const stride=a.itemSize*4;
      a.clearUpdateRanges();
      a.addUpdateRange(this.start*stride,(this.end-this.start)*stride);
      a.needsUpdate=true;
    }
    this.start=-1;this.end=0;
  }
}
