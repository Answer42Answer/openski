import { MathUtils, Vector4, type Material, type Vector3 } from 'three';
import type { FenceSegment } from './CollisionWorld';

/** A single contact patch for the player. Adjacent bays share posts
 * and can occur in several grid cells. Integrate tension only once. */
export class NetContact {
  private gap = 0;
  private radius = 0;
  private nx = 0;
  private nz = 0;
  private elapsed = 0;
  private entry = 0;
  private direct = 0;
  private readonly bow = { value: new Vector4(0,0,0,0) };
  fallImpact = 0;
  load = 0;

  reset() {
    this.elapsed = this.entry = this.direct = this.fallImpact = this.load = 0;
    this.bow.value.set(0,0,0,0);
  }

  begin(radius: number) {
    this.gap = this.radius = radius + .35;
  }

  consider(seg: FenceSegment, pos: Vector3, v: Vector3) {
    const dx=seg.bx-seg.ax, dz=seg.bz-seg.az, length2=dx*dx+dz*dz;
    if(length2<1e-4)return;
    const x=pos.x-seg.ax, z=pos.z-seg.az;
    const u=MathUtils.clamp((x*dx+z*dz)/length2,0,1);
    const rx=x-u*dx, rz=z-u*dz, d2=rx*rx+rz*rz;
    if(d2>=this.gap*this.gap)return;
    this.gap=Math.sqrt(d2);
    if(this.gap>1e-6) {
      this.nx=rx/this.gap;
      this.nz=rz/this.gap;
    } else {
      const sign=(v.x*dz-v.z*dx>0 ? -1 : 1)/Math.sqrt(length2);
      this.nx=dz*sign;
      this.nz=-dx*sign;
    }
  }

  resolve(pos: Vector3, v: Vector3, dt: number) {
    const depth=this.radius-this.gap;
    const {nx,nz}=this;
    const incoming=-(v.x*nx+v.z*nz);
    if(!dt) {
      // Static clearance queries (guests and crowd separation) must not
      // integrate the player's spring or reset its impact history.
      if(depth<=0)return false;
      pos.x+=nx*depth;
      pos.z+=nz*depth;
      if(incoming>0) {
        v.x+=nx*incoming;
        v.z+=nz*incoming;
      }
      return incoming>0;
    }
    const bow=this.bow.value;
    if(depth<=0) {
      this.elapsed=this.entry=this.direct=this.load=0;
      const decay=Math.exp(-dt*13);
      bow.z*=decay;
      bow.w*=decay;
      return false;
    }

    // Store normal momentum as the mesh loads. Limit the actual excursion
    // so the rider cannot tunnel through the rest plane while it stretches.
    const strength=Math.max(0,incoming);
    const speed=Math.hypot(v.x,v.z);
    if(this.elapsed===0) {
      this.direct=MathUtils.smoothstep(strength/Math.max(.1,speed),.35,.9);
    }
    this.entry=Math.max(this.entry,strength);
    const before=this.elapsed;
    this.elapsed+=dt;
    const travel=Math.min(.52,this.radius*.58);
    const previous=Math.max(0,depth-strength*dt);
    // Near rest the heading is independent of velocity. Relax the
    // remaining deflection even if the skis still point into the net.
    const atRest=1-MathUtils.smoothstep(speed,1,2);
    // Increasing tension progressively reduces the travel of the mesh.
    // Integrate d(compression)/d(travelled) = (1-compression/travel)^2.
    const room=Math.max(0,1-previous/travel);
    const stride=depth-previous;
    const compression=Math.min(travel,previous+stride*room*room/(1+stride*room/travel))*Math.exp(-6*atRest*dt);
    const push=depth-compression;
    pos.x+=nx*push;
    pos.z+=nz*push;
    bow.set(pos.x-nx*(this.radius-compression),pos.z-nz*(this.radius-compression),
      -nx*compression,-nz*compression);

    // A shallow brush only needs to shed the cross-net component. Under
    // a direct hit the catch lasts longer, with tension building as the
    // webbing stretches. Give back a small amount of speed on release.
    const duration=.19+.26*this.direct;
    const ramp=MathUtils.smoothstep(this.elapsed,0,.08);
    const tension=(this.entry/(duration-.04)+3)*ramp;
    const outgoing=Math.min(1.5,compression*4)*(1-atRest);
    const change=Math.max(0,Math.min(incoming+outgoing,tension*dt));
    this.load=MathUtils.smoothstep(change/dt,5,55);
    const drag=1-Math.exp(-(.13+.65*this.direct)*compression/travel*dt);
    v.x+=nx*change-drag*(v.x+nx*incoming);
    v.z+=nz*change-drag*(v.z+nz*incoming);
    if(before<.25 && this.elapsed>=.25 && this.entry>13 && this.direct>.7)
      this.fallImpact=this.entry;
    return true;
  }

  /** Fence vertices are authored directly in resort metres. Share the
   * displacement between the terrain-lit mesh and its shadow caster. */
  patch(material: Material) {
    const prev=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-net-contact';
    material.onBeforeCompile=(shader,renderer)=>{
      prev.call(material,shader,renderer);
      shader.uniforms.uNetBow=this.bow;
      shader.vertexShader='uniform vec4 uNetBow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 offsetNet = position.xz - uNetBow.xy;
        transformed.xz += uNetBow.zw * mix(0.38, 1.2, uv.y) * (1.0 - smoothstep(0.0, 2.56, dot(offsetNet,offsetNet)));
      `);
    };
  }
}
