import * as THREE from 'three';
import { shadeTrack } from './TrackShading';
import type { TerrainField } from './TerrainField';
import { cutOffset, cutPressure, cutWidth, skidSpread } from './TrackContact';
import { PowderTracks } from './PowderLayer';
import { looseSnow } from './SnowImprint';
import type { RideStyle } from '../types';

// Signed width, 3D snowbank ridge height (m), 3D normal tilt, linear tint, volumetric coverage.
// Distant continuation of the displaced powder trench.
const PROFILE = [
  [-1.78, .002, -.24, .94, 0],
  [-1.24, .034, -.16, 1.03, .88],
  [-.92,  .036,  .12, .98, .90],
  [-.56,  .005,  .42, .56, .74],
  [ .48,  .005, -.42, .58, .72],
  [ .92,  .036, -.12, .98, .90],
  [ 1.24, .034,  .16, 1.03, .88],
  [ 1.78, .002,  .24, .94, 0],
];
// The lip above grade is geometry. Below grade the channel is a normal
// profile on the snow, leaving the DEM and the loaded steel position intact.
const CUT = [
  [-1.42, 0, -.24, 1, 0],
  [-1.08, 1,   0, 1, .54],
  [-.78, .12, .63, .97, .90],
  [-.24, 0, .19, .91, .98],
  [ .24, 0,-.19, .91, .98],
  [ .78, .12,-.63, .97, .90],
  [1.08, 1,    0, 1, .54],
  [1.42, 0,  .24, 1, 0],
];
const SEGMENTS = 384;
const ROW = PROFILE.length * 2;
const LUMPS = 3;
const STRIDE = ROW * 2 + LUMPS * 5;
const INDICES = (PROFILE.length - 1) * 12 + LUMPS * 12;
// Integer avalanche, independent of gameplay, particle and crowd RNG.
function variation(seed:number){
  let n=Math.imul(seed^(seed>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
const RIM_X=[1,.16,-.83,-.31,.14],RIM_Z=[.12,-.92,-.28,1,-.23];

// The renderer clears updateRanges after upload. Coalesce any extra
// simulation steps before that draw, with a second span for ring wrap.
class TrackAttribute extends THREE.BufferAttribute {
  private readonly spans=[{start:0,count:0},{start:0,count:0}];
  mark(start:number){
    const ranges=this.updateRanges;
    const first=start*this.itemSize, end=first+STRIDE*this.itemSize;
    if(!ranges.length || (ranges.length===1 && first<ranges[0].start)){
      const span=this.spans[ranges.length];
      span.start=first;
      span.count=end-first;
      ranges.push(span);
    }else{
      const span=ranges[ranges.length-1];
      const last=Math.max(span.start+span.count,end);
      span.start=Math.min(first,span.start);
      span.count=last-span.start;
    }
    this.needsUpdate=true;
  }
}

/** One independent strip per sample. No degenerate connectors between jumps,
 * teleports or equipment changes. Only the appended segment goes to the GPU. */
export class CarveTracks {
  public readonly mesh: THREE.Mesh;
  private readonly last = new THREE.Vector3();
  private readonly slope = new THREE.Vector3();
  private readonly edge = new Float32Array(ROW*6);
  private readonly pigment = new Float32Array(ROW*3);
  private readonly tint = new TrackAttribute(new Float32Array(SEGMENTS*STRIDE*4), 4);
  private readonly position = new TrackAttribute(new Float32Array(SEGMENTS*STRIDE*3), 3);
  private readonly normal = new TrackAttribute(new Float32Array(SEGMENTS*STRIDE*3), 3);
  // Undisturbed normal XZ, loose layer fraction and padding. Metal needs a
  // 4-byte aligned stride: at six bytes ANGLE converts the whole buffer
  // after every append, which cost over 1 ms per frame on an M1 Max.
  private readonly bed = new TrackAttribute(new Int16Array(SEGMENTS*STRIDE*4), 4, true);
  private readonly lastBed = new THREE.Vector3();
  private cursor = 0;
  private count = 0;
  private connected = false;
  private runLength = 0;
  private lastAcrossX = 0;
  private lastAcrossZ = 0;
  private style?: RideStyle;
  private powder:PowderTracks;

  constructor(private terrain: TerrainField) {
    const geo = new THREE.BufferGeometry();
    const color = this.tint.array;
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
      if (i%STRIDE < ROW && j < PROFILE.length-1) {
        indices.push(i,i+1,i+ROW,i+ROW,i+1,i+ROW+1);
      }
    }
    geo.setIndex(indices);
    geo.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', this.normal.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('cutBed', this.bed.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', this.tint.setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0,0);
    this.powder=new PowderTracks(terrain,geo);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors:true, transparent:true, roughness:.97, depthWrite:false,
      side:THREE.DoubleSide, forceSinglePass:true, polygonOffset:true, polygonOffsetFactor:-1,
    }));
    (this.mesh.material as THREE.MeshStandardMaterial).onBeforeCompile = shader => {
      this.powder.patch(shader);
      shadeTrack(shader);
    };
    // Modulate the receiver before airborne particles blend over it.
    this.mesh.renderOrder = -1;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.userData.noAO = true;
  }

  public break() { this.connected = false; this.runLength = 0; }

  public clear() {
    this.terrain.imprint?.clear();
    if(this.terrain.cover)this.terrain.cover.contact.plane.w=0;
    this.break();
    this.count = this.cursor = 0;
    this.mesh.geometry.setDrawRange(0,0);
  }

  public stamp(p: THREE.Vector3, heading: number, style: RideStyle, load: number, edge = 0, left = -.12, right = .12, powderDepth = 0, pressSlip?: number) {
    if (this.style !== style) this.break();
    this.style = style;
    const travel = this.last.distanceToSquared(p);
    if (this.connected && travel < (pressSlip===undefined ? .04 : .005625)) return;
    const append = this.connected && travel < 25;
    const start = this.cursor * STRIDE;
    const stride = Math.sqrt(travel);
    const ramp = this.runLength;
    this.runLength = append ? ramp+stride : 0;
    const tint = this.tint;
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const ski = style === 'ski';
    const pow = THREE.MathUtils.clamp(powderDepth, 0, 1);
    const carve = Math.tanh(Math.abs(edge)*3.6);
    // A sideslip scuffs a wider patch than an edge following its own cut.
    // A press stroke follows the path of the tip. Its heading alone
    // loses the rotation of the deck across the stroke.
    const slip=pressSlip===undefined
      ? (append ? Math.abs((p.x-this.last.x)*rx+(p.z-this.last.z)*rz)/stride : 0)
      : .13+.19*pressSlip;
    // Use the settled floor even when the contact patch moves relative
    // to the rider in a press. Don't bake a takeoff or a rail into snow.
    const pocket=this.terrain.cover?.contact;
    const floor=pocket && pocket.plane.w>0 ?
      Math.max(0,pocket.getHeight(p.x,p.z)-this.terrain.getBaseHeight(p.x,p.z)) : 0;
    const shear = skidSpread(slip);
    const n = this.terrain.getNormal(p.x,p.z,this.slope,.34);
    // At full sideslip a strip along the axle would have zero area.
    // Sweep perpendicular to travel, keeping the centre under the steel.
    let ux=rx,uz=rz;
    if(shear>0 && pow<1){
      const tx=p.z-this.last.z,tz=this.last.x-p.x;
      const sign=tx*rx+tz*rz<0?-1:1;
      const k=sign/Math.max(.001,Math.hypot(tx,tz));
      const blend=shear*(1-pow);
      ux+=(tx*k-rx)*blend;
      uz+=(tz*k-rz)*blend;
      const inv=1/Math.max(.01,Math.hypot(ux,uz));
      ux*=inv; uz*=inv;
    }
    // Passing through a fully sideways skid reverses the choice of
    // transverse axis. Keep the two rims connected without a bow tie.
    const reverse=append && ux*this.lastAcrossX+uz*this.lastAcrossZ<0;
    this.lastAcrossX=reverse?-ux:ux;
    this.lastAcrossZ=reverse?-uz:uz;
    const crossSlope=n.x*ux+n.z*uz;
    const downhill=Math.abs(crossSlope)>.025?Math.sign(crossSlope):edge<0?1:-1;
    const side=THREE.MathUtils.lerp(-Math.tanh(edge*4),downhill,shear);
    this.terrain.imprint?.stamp(p.x,p.z,rx,rz,ski,left,right,edge,slip,load,append,pow,floor,side);
    const yieldFactor=looseSnow(p.x,p.z);
    const scrape = .39*Math.sin(p.x*13.7 + p.z*21.3) + 1.22*(yieldFactor-.5);
    const contact=cutPressure(edge,load,shear);
    const width = cutWidth(ski,edge,shear,pow,contact)*(1+(.16-.1*pow)*scrape);
    const groove = cutOffset(ski,edge);
    const bite=contact*(.76+.3*yieldFactor+.14*scrape);
    const startFade=THREE.MathUtils.smoothstep(this.runLength,0,.44);
    const centre = this.terrain.getHeight(p.x,p.z);
    const followsSnow = Math.abs(centre - p.y) < .25;
    for (let j=0; j<ROW; j++) {
      const lane=j<PROFILE.length;
      const column=j%PROFILE.length;
      const index=!ski&&!lane?0:reverse?PROFILE.length-1-column:column;
      const section=PROFILE[index],cut=CUT[index];
      const fraction=THREE.MathUtils.lerp(cut[0],section[0],pow);
      const pressure=Math.tanh(edge*4)*(ski ? lane ? 1 : -1 : 0);
      const outside=Math.max(0,Math.sign(fraction)*side);
      const swell=Math.sin(p.z*1.65+p.x*1.35+fraction*1.1+(lane?0:2.1));
      const plough=outside*(.023*shear+.045*pow)*(.55+.75*yieldFactor)*(1+.18*swell);
      const across=fraction*(width*(1+.034*pressure+.035*swell)+plough);
      const offset=(ski ? lane ? left : right : 0)+groove;
      const x=p.x+rx*offset+ux*across,z=p.z+rz*offset+uz*across;
      const bed = followsSnow ? this.terrain.getHeight(x,z) :
        p.y - (n.x*(x-p.x)+n.z*(z-p.z))/Math.max(.25,n.y);
      const lip=(.0015*bite+outside*(.011*bite+.019*shear))*(1+.33*swell+.42*scrape);
      const bank=section[1]*(1+.36*load+.14*scrape+.4*outside)*.76;
      const height=bed+THREE.MathUtils.lerp(.003+cut[1]*lip,bank,pow);
      const tilt=THREE.MathUtils.lerp(cut[2]*bite*(1+.13*pressure)*(1-.84*shear),
        section[2]*1.3,pow);
      const a=start+j,b=a+ROW,k=j*6,c=j*3;
      const polish=(.13+.82*shear)*(1-pow);
      const light=THREE.MathUtils.lerp(cut[3]+.03*shear,section[3],pow);
      const alpha=THREE.MathUtils.lerp(cut[4]*Math.min(1,bite*1.21),section[4],pow)*startFade;
      if (append) {
        tint.setXYZW(a,this.pigment[c],this.pigment[c+1],1,this.pigment[c+2]);
        tint.setXYZW(b,polish,light,1,alpha);
        this.bed.setXYZ(a,this.lastBed.x,this.lastBed.y,this.lastBed.z);
        this.bed.setXYZ(b,n.x,n.z,pow);
        this.position.setXYZ(a,this.edge[k],this.edge[k+1],this.edge[k+2]);
        this.normal.setXYZ(a,this.edge[k+3],this.edge[k+4],this.edge[k+5]);
      }
      this.pigment[c]=polish; this.pigment[c+1]=light; this.pigment[c+2]=alpha;
      this.edge[k] = x;
      this.edge[k+1] = height;
      this.edge[k+2] = z;
      const nx=n.x+ux*tilt,nz=n.z+uz*tilt;
      const nInv = 1 / Math.hypot(nx, n.y, nz);
      this.edge[k+3] = nx * nInv;
      this.edge[k+4] = n.y * nInv;
      this.edge[k+5] = nz * nInv;
      if (append) {
        this.position.setXYZ(b,x,height,z);
        this.normal.setXYZ(b,this.edge[k+3],this.edge[k+4],this.edge[k+5]);
      }
    }
    this.lastBed.set(n.x,n.z,pow);
    // Soft, low-profile tumbled snow crumbs along the cut (rounded, never sharp pointed pyramids!)
    if(append){
      const side=shear>.5 ? downhill : edge<0?1:-1;
      const outer=ski?(side<0?left:right):0;
      const bed=outer+groove;
      const bite=Math.min(1,load*.45+slip*1.41+carve*.69+.35*pow);
      const weight=THREE.MathUtils.smoothstep(bite,.08,.80)*THREE.MathUtils.lerp(contact,1,pow);
      const base=Math.imul(Math.floor(p.x*53),2654435761)^Math.imul(Math.floor(p.z*53),1597334677);
      for(let m=0;m<LUMPS;m++){
        const seed=base+11*m;
        const pack=variation(seed),scatter=variation(seed+1);
        const t=variation(seed+2);
        const theta=variation(seed+3)*6.283185;
        const cx=Math.cos(theta),cz=Math.sin(theta);
        const offset=side*(width*(.82+.72*variation(seed+4))+(.010+.18*scatter*scatter)*bite);
        const x=THREE.MathUtils.lerp(this.last.x,p.x,t)+rx*bed+ux*offset;
        const z=THREE.MathUtils.lerp(this.last.z,p.z,t)+rz*bed+uz*offset;
        const h=this.terrain.getHeight(x,z);
        // Retain occasional large clumps while biasing most of the
        // crumbled groomer lip towards fine grains.
        const size=THREE.MathUtils.lerp(.006+.048*pack*pack*pack,.012+.042*pack*pack,pow);
        const radius=weight*size*(.54+.32*yieldFactor+.36*variation(seed+5))*(1+.28*pow);
        for(let j=0;j<5;j++){
          const k=start+ROW*2+5*m+j;
          const sx=RIM_X[j]*cx-RIM_Z[j]*cz,sz=RIM_Z[j]*cx+RIM_X[j]*cz;
          const dx=sx*rx-sz*rz*(1+.45*scatter),dz=sx*rz+sz*rx*(1+.45*scatter);
          const depth=j===4 ? .34+(.17+.23*bite)*variation(seed+6) : -.04;
          const dh=depth-(n.x*dx+n.z*dz)/Math.max(.25,n.y);
          this.bed.setXYZ(k,n.x,n.z,pow);
          this.position.setXYZ(k,x+dx*radius,h+dh*radius,z+dz*radius);
          this.normal.setXYZ(k,n.x+.38*dx,n.y,n.z+.38*dz);
        }
      }
    }
    this.last.copy(p);
    this.connected = true;
    if (!append) return;
    this.powder.sync(this.position,start,STRIDE);
    tint.mark(start);
    this.position.mark(start);
    this.normal.mark(start);
    this.bed.mark(start);
    this.cursor = (this.cursor+1)%SEGMENTS;
    this.count = Math.min(SEGMENTS,this.count+1);
    this.mesh.geometry.setDrawRange(0,this.count*INDICES);
  }
}
