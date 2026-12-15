import * as THREE from 'three';
import { getTileableNoiseLUT } from './TerrainField';
import type { TerrainField } from './TerrainField';
import { looseSnow } from './SnowImprint';
import type { RideStyle } from '../types';

// Signed width, 3D snowbank ridge height (m), 3D normal tilt, linear tint, volumetric coverage.
// Sculpted 3D cross-section: seamless skirt -> thick sunlit snow wall crest -> steep inner trench cliff -> concave trough!
const PROFILE = [
  [-1.65, .002, -.38, .92, 0],
  [-1.06, .048, -.28, 1.04, .92],
  [-.62,  .006,  .58, .54, .74],
  [ .52,  .006, -.58, .56, .72],
  [ 1.06, .048,  .28, 1.04, .92],
  [ 1.65, .002,  .38, .92, 0],
];
const SEGMENTS = 384;
const ROW = PROFILE.length * 2;
const LUMPS = 5;
const STRIDE = ROW * 2 + LUMPS * 5;
const INDICES = (PROFILE.length - 1) * 12 + LUMPS * 12;
// Integer avalanche, independent of gameplay, particle and crowd RNG.
function variation(seed:number){
  let n=Math.imul(seed^(seed>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
const RIM_X=[1,.16,-.83,-.31,.14],RIM_Z=[.12,-.92,-.28,1,-.23];

/** One independent strip per sample. No degenerate connectors between jumps,
 * teleports or equipment changes. Only the appended segment goes to the GPU. */
export class CarveTracks {
  public readonly mesh: THREE.Mesh;
  private readonly last = new THREE.Vector3();
  private readonly slope = new THREE.Vector3();
  private readonly edge = new Float32Array(ROW*6);
  private readonly coverage = new Float32Array(ROW);
  private readonly position = new THREE.BufferAttribute(new Float32Array(SEGMENTS*STRIDE*3), 3);
  private readonly normal = new THREE.BufferAttribute(new Float32Array(SEGMENTS*STRIDE*3), 3);
  private cursor = 0;
  private count = 0;
  private connected = false;
  private runLength = 0;
  private style?: RideStyle;

  constructor(private terrain: TerrainField) {
    const geo = new THREE.BufferGeometry();
    const color = new Float32Array(SEGMENTS*STRIDE*4);
    const indices: number[] = [];
    for (let i = 0; i < SEGMENTS*STRIDE; i++) {
      const slot=i%STRIDE;
      if(slot>=2*ROW){
        const corner=(slot-2*ROW)%5;
        // Alpha above one distinguishes loose snow from translucent compression.
        if(corner===0)indices.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
        if(corner===4)color.set([.974,.98,1,2],i*4);
        else color.set([.69,.76,.87,1.012],i*4);
        continue;
      }
      const j = slot % PROFILE.length;
      const [,,,c,alpha] = PROFILE[j];
      color.set([c*.77,c*.84,c*.88,alpha],i*4);
      if (i%STRIDE < ROW && j < PROFILE.length-1) {
        indices.push(i,i+1,i+ROW,i+ROW,i+1,i+ROW+1);
      }
    }
    geo.setIndex(indices);
    geo.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', this.normal.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(color,4));
    geo.setDrawRange(0,0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors:true, transparent:true, roughness:.97, depthWrite:false,
      side:THREE.DoubleSide, forceSinglePass:true, polygonOffset:true, polygonOffsetFactor:-1,
    }));
    (this.mesh.material as THREE.MeshStandardMaterial).onBeforeCompile = shader => {
      shader.uniforms.uSnowBits={value:getTileableNoiseLUT()};
      shader.fragmentShader = 'uniform sampler2D uSnowBits;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 flake = texture2D(uSnowBits,vTlWorldPos.xz*.69).rgb;
        float patchWear = texture2D(uSnowBits,vTlWorldPos.xz*.056).g;
        float crumble = smoothstep(.31,.66,flake.g*.54+patchWear*.46);
        float grains = texture2D(uSnowBits,vTlWorldPos.xz*1.93).g;
        diffuseColor.rgb *= .76+.26*flake.r+.26*grains;
        float breakup=smoothstep(.19,.64,grains*.55+crumble*.45);
        float crumbs=smoothstep(.36,.68,patchWear*.5+grains*.29+flake.r*.21);
        float compact=diffuseColor.a*(.34+.62*crumbs)*(.54+.66*breakup);
        float loose=smoothstep(1.01,1.62,diffuseColor.a+.25*(crumble-.5)+.48*(grains-.51));
        loose*=.72+.30*flake.r;
        diffuseColor.a=mix(min(compact,.88),min(loose,.96),step(1.,diffuseColor.a))
          *(1.-smoothstep(24.,96.,length(vViewPosition)));
      `).replace('#include <opaque_fragment>',`
        // Narrow triangles may nearly graze the camera at a high edge
        // angle. Reject non-finite samples before alpha compositing.
        if(!all(greaterThanEqual(outgoingLight,vec3(0.))))discard;
        #include <opaque_fragment>`);
    };
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.userData.noAO = true;
  }

  public break() { this.connected = false; this.runLength = 0; }

  public clear() {
    this.terrain.imprint?.clear();
    this.break();
    this.count = this.cursor = 0;
    this.mesh.geometry.setDrawRange(0,0);
  }

  public stamp(p: THREE.Vector3, heading: number, style: RideStyle, load: number, edge = 0, left = -.12, right = .12, powderDepth = 0) {
    if (this.style !== style) this.break();
    this.style = style;
    const travel = this.last.distanceToSquared(p);
    if (this.connected && travel < .04) return;
    const append = this.connected && travel < 25;
    const start = this.cursor * STRIDE;
    const stride = Math.sqrt(travel);
    const ramp = this.runLength;
    this.runLength = append ? ramp+stride : 0;
    const tint = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const ski = style === 'ski';
    const pow = THREE.MathUtils.clamp(powderDepth, 0, 1);
    const carve = Math.tanh(Math.abs(edge)*3.6);
    // A sideslip scuffs a wider patch than an edge following its own cut.
    const slip=append? Math.abs((p.x-this.last.x)*rx+(p.z-this.last.z)*rz)/stride : 0;
    this.terrain.imprint?.stamp(p.x,p.z,rx,rz,ski,left,right,edge,slip,load,append,pow);
    const yieldFactor=looseSnow(p.x,p.z);
    const scrape = .39*Math.sin(p.x*13.7 + p.z*21.3) + 1.22*(yieldFactor-.5);
    const width = ((ski ? .044 : .086) * (1-.74*carve) * (1+.40*scrape)
      + Math.min(ski?.088:.185,slip*(ski?.24:.42))) * (1 + .88 * pow);
    const groove = (ski ? .038 : .113) * Math.tanh(edge*4.2);
    const n = this.terrain.getNormal(p.x,p.z,this.slope,.34);
    const centre = this.terrain.getHeight(p.x,p.z);
    const followsSnow = Math.abs(centre - p.y) < .25;
    for (let j=0; j<ROW; j++) {
      const [fraction, ridge, tilt] = PROFILE[!ski && j >= PROFILE.length ? 0 : j % PROFILE.length];
      const pressure = Math.tanh(edge*4)*(ski ? j<PROFILE.length ? 1 : -1 : 0);
      const outside = Math.max(0,-fraction*Math.tanh(edge*3.1));
      const scatter = Math.sin(p.z*12.65+p.x*8.41+fraction*5.5+(j<PROFILE.length?0:4.03));
      const plough = outside*(.014+.068*load+.082*slip+.065*pow)*(.42+1.15*yieldFactor)*(1+.65*scatter);
      const across = fraction*(width*(1+.29*pressure+.23*scatter)+plough);
      const offset = ski ? (j < PROFILE.length ? left : right) + groove*.65 + across :
        j < PROFILE.length ? groove + across : 0;
      const x = p.x + rx*offset, z = p.z + rz*offset;
      // A tangent through the binding can dive into the convex lip
      // under the outside ski, leaving a broken stroke behind the rider.
      const bed = followsSnow ? this.terrain.getHeight(x,z) :
        p.y - (n.x*rx + n.z*rz)*offset / Math.max(.25,n.y);
      // True 3D sculpted snowbank walls: crisp 5–8 cm snow-shave ridges on groomed corduroy,
      // and thick 13–19 cm silky rounded pillowy snow walls flanking deep off-piste powder trenches (zero sawtooth spikes!).
      const smoothSwell = Math.sin(p.z * 2.3 + p.x * 1.9 + fraction * 1.7);
      const wallScale = Math.min(3.2, (1 + .42*load + .20*scrape + .48*outside) * (1 + 1.85*pow));
      const height = bed + ridge * wallScale * (1 + .07*smoothSwell);
      const a = start+j, b = a+ROW, k = j*6;
      // Solid volumetric snow banks on crests & bold dark concave trough!
      const alpha=PROFILE[j%PROFILE.length][4]*(ski?.92:.90)*THREE.MathUtils.clamp(
        .74+.42*pressure+.26*scatter+.44*scrape+.32*load+.46*outside+.58*slip+.55*pow,.24,1.55)*THREE.MathUtils.smoothstep(this.runLength,0,1.8);
      if (append) {
        tint.setW(a,this.coverage[j]);
        tint.setW(b,alpha);
        this.position.setXYZ(a,this.edge[k],this.edge[k+1],this.edge[k+2]);
        this.normal.setXYZ(a,this.edge[k+3],this.edge[k+4],this.edge[k+5]);
      }
      this.coverage[j]=alpha;
      this.edge[k] = x;
      this.edge[k+1] = height;
      this.edge[k+2] = z;
      const tiltBoost = 1 + .45*pow;
      const nx = n.x + rx*tilt*tiltBoost, nz = n.z + rz*tilt*tiltBoost;
      const nInv = 1 / Math.hypot(nx, n.y, nz);
      this.edge[k+3] = nx * nInv;
      this.edge[k+4] = n.y * nInv;
      this.edge[k+5] = nz * nInv;
      if (append) {
        this.position.setXYZ(b,x,height,z);
        this.normal.setXYZ(b,this.edge[k+3],this.edge[k+4],this.edge[k+5]);
      }
    }
    // The edge throws chunks up and away from the cut. Soft rounded 3D snow clods settle
    // along the weighted edge — larger pillowy snowballs in thick off-piste powder!
    if(append){
      const side=edge<0?1:-1;
      const outer=ski?(side<0?left:right):0;
      const bed=outer+groove*(ski?.65:1);
      const bite=Math.min(1,load*.45+slip*1.41+carve*.69+.55*pow);
      const weight=THREE.MathUtils.smoothstep(bite,.06,.75);
      const base=Math.imul(Math.floor(p.x*53),2654435761)^Math.imul(Math.floor(p.z*53),1597334677);
      for(let m=0;m<LUMPS;m++){
        const seed=base+11*m;
        const pack=variation(seed),scatter=variation(seed+1);
        const t=variation(seed+2);
        const theta=variation(seed+3)*6.283185;
        const cx=Math.cos(theta),cz=Math.sin(theta);
        const offset=bed+side*(width*(.72+.82*variation(seed+4))+(.012+.24*scatter*scatter)*bite);
        const x=THREE.MathUtils.lerp(this.last.x,p.x,t)+rx*offset;
        const z=THREE.MathUtils.lerp(this.last.z,p.z,t)+rz*offset;
        const h=this.terrain.getHeight(x,z);
        const radius=weight*(.018+.068*pack*pack)*(.54+.34*yieldFactor+.42*variation(seed+5))*(1+.65*pow);
        for(let j=0;j<5;j++){
          const k=start+ROW*2+5*m+j;
          const sx=RIM_X[j]*cx-RIM_Z[j]*cz,sz=RIM_Z[j]*cx+RIM_X[j]*cz;
          const dx=sx*rx-sz*rz*(1+scatter),dz=sx*rz+sz*rx*(1+scatter);
          const depth=j===4?.44+.32*variation(seed+6):-.06;
          const dh=depth-(n.x*dx+n.z*dz)/Math.max(.25,n.y);
          this.position.setXYZ(k,x+dx*radius,h+dh*radius,z+dz*radius);
          this.normal.setXYZ(k,n.x+.75*dx,n.y,n.z+.75*dz);
        }
      }
    }
    this.last.copy(p);
    this.connected = true;
    if (!append) return;
    tint.addUpdateRange(start*4,STRIDE*4);
    tint.needsUpdate=true;
    for (const attr of [this.position,this.normal]) {
      attr.addUpdateRange(start*3,STRIDE*3);
      attr.needsUpdate = true;
    }
    this.cursor = (this.cursor+1)%SEGMENTS;
    this.count = Math.min(SEGMENTS,this.count+1);
    this.mesh.geometry.setDrawRange(0,this.count*INDICES);
  }
}
