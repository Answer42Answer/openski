import * as THREE from 'three';
import type {CollisionWorld} from './CollisionWorld';

/** Keep the planned route separate from temporary avoidance. One record
 * per guest, reused across frames and shared between all crowd types. */
export class GuestRoute {
  x=0; z=0; vx=0; vz=0;
  goalX=0; goalZ=0; yaw=0; tilt=0;
  lastX=0; lastZ=0;
  down=0; radius=.82; mobility=1;
  frame=-1;
  constructor(readonly waiting=false){}
}

export class GuestSpacing {
  private group:GuestRoute[]=[];
  private size=0;
  private frame=0;
  private dt=0;
  private restore=0;
  private readonly scratch=new THREE.Vector3();
  private readonly velocity=new THREE.Vector3();

  begin(dt:number){
    this.size=0;
    this.frame++;
    this.dt=Math.min(dt,.06);
    this.restore=Math.exp(-1.63*this.dt);
  }

  plan(a:GuestRoute,x:number,z:number,yaw:number,tilt:number,down:number){
    const dx=x-a.goalX,dz=z-a.goalZ;
    const continuous=a.frame===this.frame-1 && dx*dx+dz*dz<16;
    const keep=continuous?this.restore:0;
    a.lastX=a.x;a.lastZ=a.z;
    a.x=x+(a.x-a.goalX)*keep;
    a.z=z+(a.z-a.goalZ)*keep;
    a.goalX=x;a.goalZ=z;
    const inv=continuous&&this.dt>.0001?1/this.dt:0;
    a.vx=dx*inv;a.vz=dz*inv;
    a.yaw=yaw;a.tilt=tilt;a.down=down;
    a.radius=(a.waiting?.735:.865)+.56*down;
    a.mobility=(a.waiting?.19:1)*(1-.81*down);
    a.frame=this.frame;
    this.group[this.size++]=a;
  }

  solve(world?:CollisionWorld){
    const g=this.group,n=this.size,dt=this.dt;
    g.length=n;
    // Sweep X. Limit the broad phase by maximum relative travel in 0.6 s.
    g.sort(byX);
    let tight=false;
    for(let i=0;i<n;i++){
      const a=g[i];
      for(let j=i+1;j<n;j++){
        const b=g[j],x=b.x-a.x,z=b.z-a.z;
        if(x>29)break;
        if(Math.abs(z)>29)continue;
        if(x*x+z*z<12)tight=true;
        const u=b.vx-a.vx,v=b.vz-a.vz;
        const t=-(x*u+z*v)/(.001+u*u+v*v);
        if(t<=0||t>.62)continue;
        let dx=x+t*u,dz=z+t*v;
        const gap=a.radius+b.radius+.63;
        if(dx*dx+dz*dz>gap*gap)continue;
        let dist=Math.hypot(dx,dz);
        if(dist<.025){
          // An exact head-on approach has no preferred separating normal.
          const len=Math.hypot(u,v)||1;
          dx=v/len;dz=-u/len;dist=1;
        }
        const delta=Math.min(dt*5.3,(gap-dist)*dt*2.25/Math.max(.19,t));
        split(a,b,dx*delta/dist,dz*delta/dist);
      }
    }
    // Enforce actual spacing even on spawn, recovery or a clipped frame.
    // Alternate with obstacle projection so nobody is pushed into a lodge.
    for(let pass=0;pass<10;pass++){
      let moved=false;
      if(tight){
        g.sort(byX);
        for(let i=0;i<n;i++){
          const a=g[i];
          for(let j=i+1;j<n;j++){
            const b=g[j],x=b.x-a.x,z=b.z-a.z;
            if(x>4.5)break;
            const dd=x*x+z*z,gap=a.radius+b.radius;
            if(dd>=(gap-.001)**2)continue;
            if(dd<1e-9)split(a,b,gap,0);
            else{
              const m=gap/Math.sqrt(dd)-1;
              split(a,b,x*m,z*m);
            }
            moved=true;
          }
        }
      }
      if(world)for(const a of g){
        if(!world.inBuilding(a.x,a.z,.69))continue;
        const p=this.scratch.set(a.x,0,a.z);
        world.resolve(p,this.velocity.setScalar(0),.71);
        a.x=p.x;a.z=p.z;
        tight=moved=true;
      }
      if(!moved)break;
    }
    // Rotate the stance towards the actual sidestep, also used for tracks.
    if(dt>.0001)for(const a of g){
      if(a.waiting||a.down>0)continue;
      const x=a.x-a.lastX,z=a.z-a.lastZ;
      if(x*x+z*z>16||x*x+z*z<.00004)continue;
      const angle=Math.atan2(-x,-z)-a.yaw;
      a.yaw+=THREE.MathUtils.clamp(Math.sin(angle)*.72,-.36,.36);
    }
  }
}

function byX(a:GuestRoute,b:GuestRoute){return a.x-b.x;}
function split(a:GuestRoute,b:GuestRoute,x:number,z:number){
  const w=a.mobility/(a.mobility+b.mobility);
  a.x-=w*x;a.z-=w*z;
  b.x+=(1-w)*x;b.z+=(1-w)*z;
}
