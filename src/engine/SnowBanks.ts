import type { Matrix4 } from 'three';
import type { Footprint } from './Footprint';
import type { ForestPlacementResult } from './ForestPlacement';
import type { TerrainParkSystem } from './TerrainParkSystem';

/** Sparse 8 m tiles of inferred, centimetre-quantised wind deposits.
 * Build once from the same placements as collisions. Joining the support
 * grid avoids a second batch of non-rideable, sometimes floating caps. */
export class SnowBanks {
  private tiles=new Map<number,Uint16Array>();

  private tile(i:number,j:number){
    const key=(j>>4)*65536+(i>>4);
    let tile=this.tiles.get(key);
    if(!tile){
      tile=new Uint16Array(256);
      this.tiles.set(key,tile);
    }
    return tile;
  }

  clear(x:number,z:number,r:number){
    const right=Math.ceil(2*(x+r))>>4,bottom=Math.ceil(2*(z+r))>>4;
    for(let j=Math.floor(2*(z-r))>>4;j<=bottom;j++)for(let i=Math.floor(2*(x-r))>>4;i<=right;i++){
      if(this.tiles.has(j*65536+i))return false;
    }
    return true;
  }

  at(i:number,j:number){
    return this.tiles.get((j>>4)*65536+(i>>4))?.[(j&15)*16+(i&15)]??0;
  }

  // Asymmetric, wind-stretched shoulder with a steeper lee face.
  private drift(x:number,z:number,r:number,height:number){
    for(let j=Math.ceil(2*(z-r));j<=2*(z+r);j++)for(let i=Math.ceil(2*(x-r));i<=2*(x+r);i++){
      const a=(i*.5-x)/r,b=(j*.5-z)/r;
      const f=1-a*a-1.45*b*b;
      if(f<=0)continue;
      const tile=this.tile(i,j),k=(j&15)*16+(i&15);
      tile[k]=Math.max(tile[k],Math.round(height*f*f*(1+.73*a)));
    }
  }

  // The low byte stores centimetres. The upper byte smoothly masks
  // loose deposits around prepared park surfaces. Union overlapping
  // rollers by maximum occupancy, without excavating the powder mesh.
  private prepare(i:number,j:number,distance:number){
    if(distance>=2.65)return;
    const tile=this.tile(i,j),k=(j&15)*16+(i&15);
    const f=Math.max(0,(distance-.3)/2.35);
    const occupancy=Math.round(255*(1-f*f*(3-2*f)));
    tile[k]=Math.max(tile[k],(occupancy<<8)|(tile[k]&255));
  }

  outcrop(m:Matrix4){
    const e=m.elements;
    // Cover the three ribs of the actual bedrock instance. The upper
    // parts of tall faces remain exposed above the sloping cap.
    const span=Math.hypot(e[0],e[2]);
    const rise=Math.min(126,98*e[5]);
    this.drift(e[12]+2.06,e[14]+1.16,2.4+.52*span,Math.min(49,rise*.63));
    for(let rib=-1;rib<=1;rib++){
      this.drift(e[12]+.56*rib*e[0],e[14]+.56*rib*e[2],1.4+.45*span,rib?rise*.74:rise);
    }
  }

  build(buildings:readonly Footprint[],pylons:readonly Matrix4[],lamps:readonly {x:number,z:number}[],
      forest:ForestPlacementResult|undefined,park:TerrainParkSystem){
    for(const m of pylons)this.drift(m.elements[12],m.elements[14],2.36,55);
    for(const m of lamps)this.drift(m.x,m.z,1.48,34);
    for(const tree of forest?.edgeShadowTrees??[]){
      this.drift(tree.x,tree.z,Math.min(3.2,1.22+.63*tree.crownRadius),Math.min(46,16+2.8*tree.height));
    }
    // Low woody cover is inferred, never surveyed. A narrow buried
    // stump or a wider low bush forms a second lobe by a sapling.
    if(forest)for(let i=0;i<forest.count;i++){
      if(forest.scaleY[i]>.55)continue;
      const x=forest.tx[i],z=forest.tz[i],phase=Math.sin(.67*x+z);
      this.drift(x,z,1.35,25);
      if(phase>.28)this.drift(x+1.54,z+.82*phase,phase>.72?2.32:1.48,24+13*phase);
    }
    for(const box of buildings){
      if(box.d<3||box.w<3||box.owner.startsWith('snowcat-')||box.owner.endsWith('入口'))continue;
      // Leave entrances and station approaches clear.
      const length=Math.min(26,box.d*.86);
      for(const side of [-1,1])for(let d=-length;d<=length;d+=.86){
        const x=box.x+side*box.w*box.c+d*box.s,z=box.z-side*box.w*box.s+d*box.c;
        this.drift(x,z,1.82,41+14*Math.sin(x+z*.83));
      }
    }
    // Follow each halfpipe spine and its flared exit. The enclosing
    // axis-aligned box previously erased whole swathes of open slope.
    for(const h of park.halfpipes){
      const first=h.spine[0],last=h.spine[h.spine.length-1];
      for(let p=1;p<h.spine.length;p++){
        const a=h.spine[p-1],b=h.spine[p];
        const dx=b.x-a.x,dz=b.z-a.z,len=Math.max(.001,Math.hypot(dx,dz));
        const f=Math.max(0,Math.min(1,(b.s-h.totalLen+32)/32));
        const width=h.flatHalfW+h.wallRadius+h.deckW+h.outerBermW+6.5*f*f*(3-2*f);
        const r=width+2.65;
        for(let j=Math.ceil(2*(Math.min(a.z,b.z)-r));j<=2*(Math.max(a.z,b.z)+r);j++){
          for(let i=Math.ceil(2*(Math.min(a.x,b.x)-r));i<=2*(Math.max(a.x,b.x)+r);i++){
            const x=i*.5-a.x,z=j*.5-a.z;
            const u=(x*dx+z*dz)/len;
            // Rounded segment joins close the outside of a bend.
            // The two end planes follow the park floor's entry/exit blend.
            const past=Math.max(0,-u,u-len);
            const side=(x*dz-z*dx)/len;
            if(side*side+past*past>=r*r)continue;
            const entry=(first.x-i*.5)*first.fx+(first.z-j*.5)*first.fz-8;
            const exit=(i*.5-last.x)*last.fx+(j*.5-last.z)*last.fz-12;
            this.prepare(i,j,Math.max(Math.sqrt(side*side+past*past)-width,entry,exit));
          }
        }
      }
    }
    for(const k of park.kickers){
      const half=k.width*.5+k.skirtW;
      const alongMax=k.tableLen+k.landingLen;
      const r=Math.ceil(2*(Math.max(k.approachLen,alongMax)+half+4));
      for(let j=Math.floor(k.cz*2)-r;j<=k.cz*2+r;j++)for(let i=Math.floor(k.cx*2)-r;i<=k.cx*2+r;i++){
        const dx=i*.5-k.cx,dz=j*.5-k.cz,along=dx*k.fx+dz*k.fz;
        const side=Math.abs(dx*k.rx+dz*k.rz)-half;
        this.prepare(i,j,Math.max(side,-k.approachLen-along,along-alongMax));
      }
    }
  }
}
