import type {WebGLRenderer} from 'three';

type Kind='program'|'texture'|'buffer';
type Event={frame:number; ms:number; kind:Kind; detail:string; handle?:WebGLProgram};
type Frame={frame:number; ms:number; cpuMs:number};

/** Opt-in diagnostics. Record actual WebGL creations (including shadow
 * and post passes), not just the net change of Three's live counters. */
export class RideAudit {
  private readonly start=performance.now();
  private frame=0;
  private begin=this.start;
  private readonly events:Event[]=[];
  private readonly hitches:Frame[]=[];
  private readonly restore:(()=>void)[]=[];

  constructor(private renderer:WebGLRenderer){
    const gl=renderer.getContext() as unknown as Record<string,(...args:any[])=>any>;
    const hook=(name:string, after:(result:any,args:any[])=>void)=>{
      const fn=gl[name];
      if(!fn)return;
      const own=Object.hasOwn(gl,name);
      gl[name]=(...args)=>{
        const result=fn.apply(gl,args);
        after(result,args);
        return result;
      };
      this.restore.push(()=>{if(own)gl[name]=fn;else delete gl[name];});
    };
    // r172 allocates storage immediately after createBuffer/createTexture.
    let texture:Event|undefined, buffer:Event|undefined;
    for(const kind of ['buffer','texture','program'] as const){
      hook('create'+kind[0].toUpperCase()+kind.slice(1),handle=>{
        if(!handle)return;
        const e:Event={frame:this.frame,ms:performance.now()-this.start,kind,detail:''};
        if(kind==='program')e.handle=handle;
        if(kind==='texture')texture=e;
        if(kind==='buffer')buffer=e;
        this.events.push(e);
      });
    }
    hook('bufferData',(_,a)=>{
      if(buffer)buffer.detail=(a[1].byteLength??a[1])+' bytes';
      buffer=undefined;
    });
    for(const name of ['texStorage2D','texStorage3D'])hook(name,(_,a)=>{
      if(texture)texture.detail=a.slice(3).join('x');
      texture=undefined;
    });
  }

  beginFrame(){
    this.frame++;
    this.begin=performance.now();
  }

  endFrame(){
    const cpuMs=performance.now()-this.begin;
    if(cpuMs>16.7)this.hitches.push({frame:this.frame,ms:this.begin-this.start,cpuMs});
  }

  report(){
    const resources=this.events.map(({handle,...event})=>{
      if(handle){
        const program=this.renderer.info.programs?.find(p=>p.program===handle);
        event.detail=program?.cacheKey??'released';
      }
      return event;
    });
    return {frames:this.frame,resources,hitches:this.hitches.slice()};
  }

  dispose(){
    for(const restore of this.restore)restore();
  }
}
