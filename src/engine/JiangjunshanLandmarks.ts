import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { eaveIce,roofLight,sillSnow,windPocket } from './SummitRoof';
import { batchBuildings, foundation, terminalFloor, type ResortArchitecture } from './Architecture';
import type { ResortData } from '../types';
import type { TerrainTiles } from './TerrainTiles';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';

/**
 * Photo-Accurate 3D Architectural Reconstruction of 阿勒泰将军山国际滑雪度假区
 * Grounded directly in the 19-scene 720yun 360° real-world VR panoramic survey (`6f6j5zyfsw4`):
 *  - 光明顶 (1307m Summit Plaza): 2-story cedar timber sunset lodge with central glass cross-gable atrium,
 *    flanking 1-story timber cafe annex, opposite gable hall, red-brick utility cabin, sunset plaza tables
 *    & orange "夕阳" barrier flags, beige canopy tent, red photo frame, multi-head circular floodlight mast,
 *    and curved black/red gondola upper-station signage (#3 with ice-blue nose, #5, #7).
 *  - A区基地 (North Base): 2-story stone/glass A区雪具大厅 with central timber triangular gable,
 *    long chocolate-brown "阿勒泰 人类滑雪起源地博物馆" with 2-story timber rooftop annex,
 *    4 uniform dark-timber pitched-roof resort hotels, and the iconic striped Hot Air Balloon.
 *  - B区露台 (South Base): Modern 2-story teal-glass curtain-wall B区雪具大厅 with giant 3D red rooftop
 *    letters "将军山滑雪场", warm wood "将军山 ALTAY SKI" centerpiece, wide elevated wooden terrace,
 *    adjacent dark-timber lodge, and circular orange-netted base snow island.
 */
export class JiangjunshanLandmarks {
  public group = new THREE.Group();
  private readonly fixed: {root:THREE.Object3D; bounds:THREE.Box3}[]=[];
  private hotAirBalloon: THREE.Group | null = null;
  private balloonBaseY = 0;
  private elapsed = 0;
  private detailPropGroups: { obj: THREE.Object3D; x: number; z: number }[] = [];

  constructor(
    private terrain: TerrainField,
    private collisions: CollisionWorld,
    private architecture: ResortArchitecture,
    private summitTemplate: THREE.Group,
    private baseTemplate: THREE.Group,
    private mobilePerf = false
  ) {}

  public build(
    resort: ResortData,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number]
  ): [number, number][] {
    const occupiedZones: [number, number][] = [];

    // Shared authentic alpine architectural materials
    const timberWarm = new THREE.MeshStandardMaterial({ color: 0xb88147, roughness: 0.78, metalness: 0.04 });
    const timberDark = new THREE.MeshStandardMaterial({ color: 0x5c402c, roughness: 0.82, metalness: 0.05 });
    const brickRed = new THREE.MeshStandardMaterial({ color: 0x8d4736, roughness: 0.86, metalness: 0.02 });
    const stonePlinth = new THREE.MeshStandardMaterial({ color: 0x454c57, roughness: 0.90, metalness: 0.04 });
    const museumBrown = new THREE.MeshStandardMaterial({ color: 0x6f4a36, roughness: 0.76, metalness: 0.06 });
    const roofSlate = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.72, metalness: 0.14 });
    const snowCap = new THREE.MeshStandardMaterial({ color: 0xf1f5fb, roughness: 0.92, metalness: 0.0,vertexColors:true });
    // Snow blankets are open surfaces. Rendering their back faces alone
    // loses the overhang and the uphill edge of the rooflights.
    snowCap.shadowSide=THREE.DoubleSide;
    const glassWarm = new THREE.MeshStandardMaterial({
      color: 0x3b4d63,
      emissive: new THREE.Color(0xffb45c),
      emissiveIntensity: 0.36,
      roughness: 0.18,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const glassTeal = new THREE.MeshStandardMaterial({
      color: 0x2f606e,
      emissive: new THREE.Color(0x9be2e8),
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const accentRed = new THREE.MeshStandardMaterial({ color: 0xd93226, roughness: 0.42, metalness: 0.08 });
    const steelWhite = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.42, metalness: 0.45 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.46, metalness: 0.65 });
    steelDark.shadowSide=roofSlate.shadowSide=timberDark.shadowSide=THREE.DoubleSide;
    const woodDeck = new THREE.MeshStandardMaterial({ color: 0x9b7047, roughness: 0.84, metalness: 0.02 });

    const mats = {
      timberWarm,
      timberDark,
      brickRed,
      stonePlinth,
      museumBrown,
      roofSlate,
      snowCap,
      glassWarm,
      glassTeal,
      accentRed,
      steelWhite,
      steelDark,
      woodDeck,
    };

    for (const lm of resort.landmarks) {
      if (lm.kind === 'summit_lodge') {
        this.buildSummitPlazaComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      } else if (lm.id === 'base_a') {
        this.buildZoneABaseComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      } else if (lm.id === 'base_b') {
        this.buildZoneBBaseComplex(lm.pos[0], lm.pos[2], mats, isSafeSpot, findSafeSpot, occupiedZones);
      }
    }

    // Add authentic curved black-and-red gondola signage banners on Jiangjunshan #3 / #5 / #7 upper terminals
    this.buildGondolaTerminalSignage(resort, mats);

    // Iconic North Slope hillside landmark lettering ("将军山 ALTAY SKI") visible from A区/B区/North runs
    this.buildHillsideLandmarkSign(760, -760, 0.42, '将军山 · ALTAY SKI');

    this.group.traverse(part=>{
      if(!(part instanceof THREE.Mesh)||part.material!==snowCap||part.geometry.hasAttribute('color'))return;
      const color=new Float32Array(part.geometry.attributes.position.count*3).fill(1);
      part.geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
    });
    this.architecture.decorate(this.group, mats);
    for (const child of this.group.children) {
      if (child === this.hotAirBalloon) continue;
      if (child instanceof THREE.Group) batchBuildings(child);
      if (this.detailPropGroups.some(item => item.obj === child)) continue;
      const bounds = new THREE.Box3().setFromObject(child,true);
      if (!bounds.isEmpty()) this.fixed.push({root:child,bounds:bounds.expandByScalar(.1)});
    }
    return occupiedZones;
  }

  public prepareView(tiles: TerrainTiles, eye: THREE.Vector3, view: THREE.Frustum, light: THREE.Frustum) {
    for (const {root,bounds} of this.fixed) {
      root.visible = light.intersectsBox(bounds) ||
        (view.intersectsBox(bounds) && !tiles.hiddenBySlope(eye,bounds));
    }
  }

  public update(dt: number, camPos?: THREE.Vector3): void {
    this.elapsed += dt;
    if (this.hotAirBalloon) {
      this.hotAirBalloon.position.y = this.balloonBaseY + Math.sin(this.elapsed * 0.72) * 1.15;
      this.hotAirBalloon.rotation.y = Math.sin(this.elapsed * 0.28) * 0.14;
    }
    if (this.mobilePerf && camPos && this.detailPropGroups.length > 0) {
      const maxDistSq = 380 * 380;
      for (let i = 0; i < this.detailPropGroups.length; i++) {
        const item = this.detailPropGroups[i];
        const dx = camPos.x - item.x;
        const dz = camPos.z - item.z;
        item.obj.visible = dx * dx + dz * dz <= maxDistSq;
      }
    }
  }

  private readonly signs: THREE.MeshStandardMaterial[] = [];

  public setNightFactor(value: number) {
    for (const mat of this.signs) mat.emissiveIntensity = .035 + .93 * value * value;
  }

  private createSignMaterial(tex: THREE.Texture, roughness = 0.4): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffe6be, emissiveIntensity: .035,
      roughness,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.signs.push(mat);
    return mat;
  }

  private createCanvasSignTexture(
    title: string,
    subtitle: string,
    bgHex: string,
    fgHex: string,
    accentHex?: string
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    if (accentHex) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, c.width, 18);
      ctx.fillRect(0, c.height - 18, c.width, 18);
    }
    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 92px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(title, c.width * 0.5, subtitle ? 104 : 128);
    if (subtitle) {
      ctx.font = '600 44px "Inter", "PingFang SC", sans-serif';
      ctx.globalAlpha = 0.88;
      ctx.fillText(subtitle, c.width * 0.5, 192);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** Helper: build a snow-draped pitched gable roof over a rectangular footprint */
  private addPitchedSnowRoof(
    parent: THREE.Group,
    w: number,
    d: number,
    eaveY: number,
    ridgeH: number,
    roofMat: THREE.Material,
    snowMat: THREE.Material,
    detailed=false
  ): void {
    const shape = new THREE.Shape();
    const hw = d * 0.5 + 0.9;
    shape.moveTo(-hw, 0);
    shape.lineTo(0, ridgeH);
    shape.lineTo(hw, 0);
    shape.closePath();

    // The roof projects past the outermost timber truss. Terminate
    // the opaque gable behind the boards, not out on the drip edge.
    const depth=detailed?w-.28:w+1.6;
    const extrude = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    extrude.translate(0, 0, -depth*.5);
    extrude.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(extrude, roofMat);
    roof.position.y = eaveY;
    roof.castShadow = true;
    roof.receiveShadow = true;
    parent.add(roof);

    // Sculpted white snow blanket clinging to both pitched roof slopes
    const slopeLen = Math.hypot(hw, ridgeH);
    const slopeAng = Math.atan2(ridgeH, hw);
    for (const side of [-1, 1]) {
      // Roll the snow over a scalloped eave, then return underneath
      // the blanket. The outline, surface normals and shadow agree.
      const start=-slopeLen*.5;
      const lip=[[0,.178],[.052,.154],[.096,.094],[.117,.027],
        [.108,-.036],[.069,-.093],[-.032,-.127],[-.167,-.156]];
      const summit=detailed;
      const columns=Math.ceil(w*(summit?(this.mobilePerf?2.53:4.87):1.16)),steps=summit?(this.mobilePerf?12:17):5;
      if(!summit){
        lip.splice(1,2);
        lip.splice(3,1);
      }
      const snowGeo=new THREE.PlaneGeometry(1,1,columns+4,steps+lip.length-1);
      const p=snowGeo.attributes.position;
      const end=slopeLen*.5;
      const frames=detailed?[-1,1].map(k=>roofLight(w-.4,hw,side,k)):[];
      const edgeBands=Array.from({length:columns+1},(_,i)=>{
        const a=side*(i/columns-.5)*(w+1.52);
        const load=.51*windPocket(a,3.77,d*side)+.35*windPocket(a,1.35,w*side)+.14*windPocket(a,.54,w+.471);
        const notch=windPocket(a,.73,side*d+.173);
        const runoff=THREE.MathUtils.smoothstep(.72*notch+.28*load,.52,.91);
        return {load,runoff,tooth:windPocket(a,.38,d*side+2.13)-.5};
      });
      const shade=new THREE.BufferAttribute(new Float32Array(3*p.count),3);
      snowGeo.setAttribute('color',shade);
      for(let j=0;j<=(steps+lip.length-1);j++)for(let i=-2;i<=columns+2;i++){
        const u=side*(THREE.MathUtils.clamp(i/columns,0,1)-.5);
        const turn=Math.max(-i,i-columns,0);
        const x=u*(w+1.52);
        const t=Math.min(j/steps,1);
        const [out,h]=j<steps?[0,.19]:lip[j-steps];
        const z=side*(THREE.MathUtils.lerp(start,end,t)+out);
        const drift=.051*Math.cos(x*.67+z*.76)+.023*Math.cos(x*2.02+z*1.36);
        const corner=THREE.MathUtils.smoothstep(Math.abs(u),.394,.497);
        const {load:crest,runoff:slump,tooth}=edgeBands[Math.max(0,Math.min(columns,i))];
        const rim=THREE.MathUtils.smoothstep(t,.69,1);
        const dent=(.058*crest+.039*slump)*tooth;
        // Scoured sill, a wind lip on the high side of the glass and
        // blue contact darkening on the metal curb. All distances use
        // the same frame as the timber and steel below the snow.
        const onSlope=side*hw*.48+z*Math.cos(slopeAng)-side*h*Math.sin(slopeAng);
        let shadow=0,cornice=0;
        for(const frame of frames){
          const dx=Math.max(0,Math.abs(x-frame.x)-.77);
          const q=(onSlope-frame.z)*side;
          const dz=Math.max(0,Math.abs(q)-.94);
          shadow+=.57*Math.exp(-5.4*(dx*dx+dz*dz));
          cornice+=(.089+.052*Math.cos(x*4.1+q))*Math.exp(-3.75*(dx*dx+(q+1.08)**2));
        }
        const strip=side*onSlope-(hw-1.01);
        const bracket=detailed?.19*Math.exp(-11.8*strip*strip):0;
        const contact=Math.max(.43,1-shadow-bracket-.17*slump*rim);
        shade.setXYZ(j*(columns+5)+i+2,contact,Math.pow(contact,.87),Math.pow(contact,.64));
        const cap=h+drift+cornice+rim*(.262*crest-.097-.126*slump+dent)-corner*.064
          +THREE.MathUtils.smoothstep(x,-w*.4,w*.42)*.094*(1.-rim);
        const spill=.36*crest-.095+.12*slump-.13*corner+.58*dent;
        // Roll under along the two gables as well. The last row ends
        // inside the solid roof, including the high windward side.
        const overhang=turn===1?.093:turn===2?-.029:0;
        const gable=turn===1?cap-.095:turn===2?-.28:cap;
        p.setXYZ(j*(columns+5)+i+2,x+Math.sign(u)*overhang+corner*.042*Math.sin(4*z+d),
          gable,z+side*rim*spill);
      }
      snowGeo.computeVertexNormals();
      const snow = new THREE.Mesh(snowGeo, snowMat);
      snow.position.set(0, eaveY + ridgeH * 0.52 + 0.16, side * hw * 0.48);
      snow.rotation.x = side * slopeAng;
      snow.castShadow=snow.receiveShadow=true;
      parent.add(snow);
    }
  }

  /** Timber posts, door recess, roof battens and snow stops. Geometry
   * stays inside the surveyed wing and is batched by finish after assembly. */
  private hallDetails(root:THREE.Group,m:Record<string,THREE.Material>,
    w:number,d:number,eave:number,rise:number,bays:number) {
    const part=(mat:string,x:number,y:number,z:number,width:number,height:number,depth:number)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),m[mat]);
      mesh.position.set(x,y,z);
      mesh.castShadow=mesh.receiveShadow=true;
      root.add(mesh);
      return mesh;
    };
    const pitch=Math.atan2(rise,d*.5+1.2);
    const bay=(w-.84)/bays;
    for(const dir of [-1,1]) {
      const z=dir*(d*.5+.07);
      part('timberDark',0,eave-.32,z,w,.29,.34);
      for(let i=0;i<=bays;i++) {
        const x=(i-bays*.5)*bay;
        part('timberDark',x,eave*.49,z+dir*.042,.21,eave,.32);
        part('stonePlinth',x,.57,z+dir*.07,.29,.98,.34);
        part('timberWarm',x,eave-.05,z+dir*.36,.115,.19,1.66).rotation.x=dir*pitch;
        if(i===bays)continue;
        const door=i===Math.floor(bays*.5)&&dir>0;
        const mid=x+bay*.5;
        const y=door?2.09:2.52;
        const h=door?3.24:2.65;
        part('timberDark',mid,y,z,bay-.14,h+.31,.18);
        const cafe=w<18&&dir>0;
        if(cafe&&!m.coffeeRoom){
          m.coffeeRoom=m.glassWarm.clone();
          m.coffeeRoom.name='CoffeeRoom';
        }
        const pane=part(cafe?'coffeeRoom':'glassWarm',mid,y,z+dir*.105,bay-.33,h,.078);
        if(cafe){
          // Keep window coordinates continuous across all seven bays
          // even after rigid siblings are merged in batchBuildings.
          const {position,uv}=pane.geometry.attributes;
          for(let k=0;k<position.count;k++)
            uv.setXY(k,mid+position.getX(k),y+position.getY(k)-2.65);
        }
        part('steelDark',mid,y,z+dir*.17,.072,h,.12);
        part('steelDark',mid,y+h*.254,z+dir*.17,bay-.25,.072,.12);
        part('roofSlate',mid,y-h*.5,z+dir*.19,bay-.21,.08,.36);
        // Individual exterior shades, alternately furled, dropped or
        // closed. Recess the slats just behind the timber frame.
        const shade=.5+.33*Math.sin(3.61*i+w*dir)+.17*Math.cos(11.83*i+d);
        if(!door&&shade>.31){
          const drop=.23+1.97*shade*shade;
          const top=y+h*.5;
          const fabric=i%3===1?'steelWhite':'woodDeck';
          const fabricWidth=bay-.38;
          const midX=mid+.038*Math.sin(8*i);
          part(fabric,midX,top-drop*.5,z+dir*.154,fabricWidth,drop,.018);
          part('steelDark',midX,top-drop,z+dir*.184,fabricWidth,.046,.066);
          for(let j=1;j<drop/.18;j++)
            part('timberDark',midX,top-.18*j,z+dir*.167,fabricWidth,.016,.021);
        }
        if(!door&&(i===0||i===bays-1)){
          // Narrow louvred end bay. Remains inside the building footprint.
          for(let s=0;s<6;s++){
            const xx=mid+Math.sign(mid)*(bay*.5-.18-.129*s);
            part('timberWarm',xx,y,z+dir*.23,.063,h+.23,.118).rotation.y=dir*.48;
          }
        }
        if(door) {
          part('roofSlate',mid,3.92,z+dir*.45,bay+.52,.17,1.47);
          part('snowCap',mid,4.054,z+dir*.45,bay+.48,.138,1.52);
          for(const k of [-1,1])part('steelWhite',mid+k*.19,1.67,z+dir*.23,.047,.66,.06);
        }
      }
      for(let j=-1;j<=1;j++) {
        part('timberDark',dir*(w*.5+.032),2.54,j*d*.27,.21,2.86,d*.22);
        part('glassWarm',dir*(w*.5+.15),2.57,j*d*.27,.07,2.53,d*.19);
        part('timberDark',dir*(w*.5+.21),2.54,j*d*.27,.06,2.72,.095);
      }
      // Close the gable with horizontal cedar laps and two projecting
      // bargeboards. Keep every lap inside the sloping snow envelope.
      const endX=dir*(w*.5+.149);
      const halfRun=d*.5+1.2;
      const rows=Math.ceil(rise/.187);
      for(let j=0;j<rows;j++){
        const h=rise/rows,span=halfRun*(1-(j+.66)/rows);
        const colour=j%7===4||j===0?'timberDark':'timberWarm';
        part(colour,endX+dir*.007*Math.sin(7*j),eave+h*(j+.48),0,.121,.958*h,2*span);
      }
      part('timberDark',endX+.063*dir,eave+.02,0,.236,.261,d+.24);
      const length=Math.hypot(halfRun,rise);
      for(const k of [-1,1]){
        part('roofSlate',0,eave+rise*.5+.021,k*halfRun*.5,
          w+1.926,.126,length+.06).rotation.x=k*pitch;
        part('timberDark',dir*(w*.5+.956),eave+rise*.5-.065,k*halfRun*.5,
          .126,.292,length+.06).rotation.x=k*pitch;
        part('timberWarm',dir*(w*.5+1.026),eave+rise*.5-.032,k*halfRun*.5,
          .026,.122,length+.06).rotation.x=k*pitch;
      }
      for(let k=-2;k<=2;k++){
        const z=k*d*.225;
        const height=rise*(1-Math.abs(z)/halfRun);
        if(k)part('timberDark',endX+dir*.102,eave+height*.5-.11,z,.156,height,.185);
        part('timberDark',dir*(w*.5+.525),eave+height-.197,z,.986,.253,.221);
      }
      const vent=eave+rise*.545;
      part('timberDark',endX+dir*.133,vent,0,.189,1.16,1.64);
      part('steelDark',endX+dir*.235,vent,0,.038,.919,1.406);
      for(let k=-3;k<=3;k++)
        part('woodDeck',endX+dir*.287,vent+k*.121,0,.127,.057,1.43).rotation.z=-dir*.38;
      part('timberDark',endX+dir*.265,vent+.608,0,.376,.11,1.81);
      // Raised curbs are aligned to the actual pitch, including the
      // underside. Stagger the two openings to clear the chimney.
      for(const k of [-1,1]){
        const {x,z}=roofLight(w,d*.5+1.2,dir,k);
        const surface=eave+rise-Math.abs(z)*Math.tan(pitch);
        const roofPart=(mat:string,dx:number,dz:number,y:number,width:number,h:number,len:number)=>{
          const off=dz*Math.cos(pitch);
          const strip=part(mat,x+dx,surface+y-Math.sin(pitch)*dz,z+dir*off,width,h,len);
          strip.rotation.x=dir*pitch;
        };
        roofPart('roofSlate',0,0,.369,1.41,.52,2.08);
        roofPart('steelDark',0,0,.659,1.52,.139,2.17);
        roofPart('glassTeal',0,0,.742,1.34,.069,1.91);
        roofPart('steelDark',0,.03,.79,1.4,.046,.062);
        // Two ridges where spindrift packs against the uphill flashing.
        // The inner profile tapers onto the glass, the outer one runs
        // down to the roof blanket. Both are batched with the roof snow.
        for(const uphill of [true,false]){
          if(k===-1&&!uphill)continue;
          const bank=new THREE.PlaneGeometry(1,1,this.mobilePerf?14:24,this.mobilePerf?9:17);
          const p=bank.attributes.position;
          const spread=k<0?.12:.58;
          const shade=new THREE.Float32BufferAttribute(new Float32Array(3*p.count),3);
          bank.setAttribute('color',shade);
          for(let i=0;i<p.count;i++){
            const t=2*p.getX(i),r=.5-p.getY(i);
            const seed=x*dir+(uphill?2.45:-1.);
            const loose=.67*windPocket(t,.71,seed)+.33*windPocket(t,.28,seed-.42);
            const outward=(uphill?1.04:.78)+r*(1.19+spread*loose)-(.22+spread*loose)
              +.046*Math.cos(5.2*t+x);
            // Flatten into the snow sheet around all three free edges.
            // A sloping windward pillow abuts the flashing, leaving the
            // downhill face of the glass exposed.
            const edge=1-THREE.MathUtils.smoothstep(Math.abs(t),.39,.99);
            const toe=1-THREE.MathUtils.smoothstep(r,.38,.995);
            const hump=Math.exp(-(((r-.232-.141*loose)/(.32+.13*loose))**2));
            const h=.176+(.69+.17*spread+.103*loose)*hump*edge*toe;
            const along=t*(uphill?1.25:1.53)+.093*r*Math.sin(x);
            const ao=1.-.38*edge*Math.exp(-r*6.9)-.079*(1-loose);
            shade.setXYZ(i,ao,ao**.81,ao**.56);
            // Local vertices in the same roof frame as the window unit.
            // Reverse the traversal on the opposite slope to keep normals up.
            const dx=uphill?-dir*along:-outward;
            const dz=uphill?-outward:dir*along;
            p.setXYZ(i,dx,h-Math.sin(pitch)*dz,dir*Math.cos(pitch)*dz);
          }
          bank.computeVertexNormals();
          const bankMesh=new THREE.Mesh(bank,m.snowCap);
          bankMesh.position.set(x,surface,z);
          bankMesh.castShadow=bankMesh.receiveShadow=true;
          root.add(bankMesh);
        }
      }
      const stopZ=dir*(d*.5+.19);
      for(const r of [0,.18])part('steelDark',0,eave+1.16+r,stopZ,w+.27,.064,.096);
      for(let i=0;i<=bays;i++)part('steelDark',(i-bays*.5)*bay,eave+1.04,stopZ,.065,.68,.078);
      part('timberDark',0,eave-.046,dir*(d*.5+1.04),w+1.8,.28,.17);
      // Refrozen runoff clusters beneath the eave at low points.
      for(const {x,drop,r,lean} of eaveIce(w,dir)){
        const ice=new THREE.Mesh(new THREE.ConeGeometry(r,drop,5),m.snowCap);
        ice.rotation.z=Math.PI+lean;
        ice.position.set(x,eave+.058-drop*.5,dir*(d*.5+1.108));
        ice.receiveShadow=true;
        root.add(ice);
      }
      const land=(x:number,z:number)=>this.terrain.getBaseHeight(x,z);
      const toe=mergeGeometries([
        sillSnow(w,d,bays,dir,root,land),sillSnow(w,d,bays,dir,root,land,true),
      ]);
      // The thin foot bank is part of the snowpack. Match its lighting
      // and dirt to the piste where the two surfaces meet.
      const packed=new THREE.Mesh(toe,this.terrain.mesh.material);
      packed.castShadow=packed.receiveShadow=true;
      root.add(packed);
      part('steelDark',dir*(w*.5-.24),eave*.5,dir*(d*.5+.26),.12,eave,.13);
    }
    // The noticeboard is mounted against the wall, flush with the
    // stone plinth. Only the projecting canopy is above head height.
    const cafe=w<19;
    this.terrain.doors.set(this.terrain.traffic,cafe?0:1,root,.5*d+.24);
    const sign=this.createCanvasSignTexture(cafe?'山顶咖啡':'雪友休息厅',cafe?'SUMMIT COFFEE':'MOUNTAIN LOUNGE',
      cafe?'#243936':'#45322a','#f3ead6',cafe?'#bd703c':'#93765a');
    const board=new THREE.Mesh(new THREE.PlaneGeometry(3.48,.87),this.createSignMaterial(sign));
    const sx=-w*.246,sy=3.28,sz=.5*d+.357;
    part('timberDark',sx,sy,sz-.037,3.63,1.014,.069);
    board.position.set(sx,sy,sz+.006);
    root.add(board);
    const x=-w*.31,z=-d*.2,top=eave+rise+.52;
    part('brickRed',x,top-1.45,z,1.19,2.9,1.34);
    part('steelDark',x,top+.17,z,1.03,.43,1.1);
    part('roofSlate',x,top+.38,z,1.5,.14,1.61);
    part('snowCap',x,top+.51,z,1.49,.16,1.6);
  }

  /**
   * 1. 光明顶 Summit Plaza Complex (`step_25_shot_1.png`, `step_20_shot_1.png`)
   */
  private buildSummitPlazaComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    // 1A. Main 2-Story Timber Sunset Lodge (光明顶夕阳观景大厅 — warm cedar, central triangular cross-gable glass atrium, 2F timber deck)
    const [lx, lz] = findSafeSpot(cx - 28, cz - 24, 15.0);
    const ly = foundation(this.terrain, lx, lz, .62, 15, 9.65);
    const mainLodge = this.summitTemplate.clone(true);
    mainLodge.position.set(lx, ly, lz);
    mainLodge.rotation.y = 0.62;
    mainLodge.traverse(child => {
      if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true;
    });

    // Crisp signboard on central atrium fascia
    const sumSignTex = this.createCanvasSignTexture('光明顶 · 夕阳观景大厅', 'JIANGJUNSHAN SUMMIT', '#231f20', '#fff7e8', '#e63b2e');
    const sumSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.6),
      this.createSignMaterial(sumSignTex, 0.4)
    );
    sumSign.position.set(0, 8.95, 9.05);
    mainLodge.add(sumSign);

    this.group.add(mainLodge);
    this.collisions.addLodge(mainLodge,30,12);
    occupied.push([lx, lz]);

    // 1B. Right-Flank 1-Story Timber Cafe Annex (angled beside main lodge)
    // Keep adjacent wings out of each other's roof envelopes when trails constrain the plaza.
    const safeWing = (x: number, z: number, radius: number, pad: number) => {
      const free = (px: number, pz: number) =>
        occupied.every(([ox, oz], i) => Math.hypot(px - ox, pz - oz) > radius + (i === 0 ? 20 : 13));
      const preferred = findSafeSpot(x, z, pad);
      if (free(...preferred) && isSafeSpot(...preferred, pad)) return preferred;
      let best: [number, number] | null = null;
      let score = Infinity;
      for (let d = 10; d <= 90; d += 10) {
        for (let i = 0; i < 24; i++) {
          const px = x + d * Math.cos(i * Math.PI / 12), pz = z + d * Math.sin(i * Math.PI / 12);
          if (!free(px, pz) || !isSafeSpot(px, pz, pad)) continue;
          const cost = d + 3 * this.terrain.getSlopeDeg(px, pz);
          if (cost < score) { score = cost; best = [px, pz]; }
        }
      }
      return best;
    };
    const annexSpot = safeWing(lx + 24, lz - 18, 12, 11);
    if (annexSpot) {
      const [ax, az] = annexSpot;
      const ay = this.terrain.getBaseHeight(ax, az);
      const annex = new THREE.Group();
      annex.position.set(ax, ay, az);
      annex.rotation.y = 0.28;
      const aPlinth = new THREE.Mesh(new THREE.BoxGeometry(18.0, 3.6, 10.6), m.stonePlinth);
      aPlinth.position.y = -1.3;
      const aBody = new THREE.Mesh(new THREE.BoxGeometry(17.4, 4.4, 10.0), m.timberWarm);
      aBody.position.y = 2.6;
      aBody.castShadow = true;
      annex.add(aPlinth, aBody);
      this.hallDetails(annex,m,17.4,10,4.75,3.4,7);
      this.addPitchedSnowRoof(annex, 17.8, 10.6, 4.75, 3.4, m.roofSlate, m.snowCap,true);
      this.group.add(annex);
      this.collisions.addBox('cafe',ax,az,annex.rotation.y,9,5.45,ay+9.28);
      occupied.push([ax, az]);
    }

    // 1C. Left-Rear Timber Summit Hall (opposite side of plaza)
    const hallSpot = safeWing(cx - 28, cz + 28, 13, 12);
    if (hallSpot) {
      const [wx, wz] = hallSpot;
      const wy = this.terrain.getBaseHeight(wx, wz);
      const westHall = new THREE.Group();
      westHall.position.set(wx, wy, wz);
      westHall.rotation.y = 2.25;
      const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(21.0, 3.8, 11.4), m.stonePlinth);
      wPlinth.position.y = -1.4;
      const wBody = new THREE.Mesh(new THREE.BoxGeometry(20.4, 5.2, 10.8), m.timberWarm);
      wBody.position.y = 3.0;
      wBody.castShadow = true;
      westHall.add(wPlinth, wBody);
      this.hallDetails(westHall,m,20.4,10.8,5.55,4.0,9);
      this.addPitchedSnowRoof(westHall, 20.8, 11.4, 5.55, 4.0, m.roofSlate, m.snowCap,true);
      this.group.add(westHall);
      this.collisions.addBox('west',wx,wz,westHall.rotation.y,10.5,5.85,wy+10.7);
      occupied.push([wx, wz]);
    }

    // 1D. Center-Left Red-Brick Utility Cabin (`step_25_shot_1.png` foreground cabin beside #3 gondola!)
    const cabinSpot = safeWing(cx - 10, cz - 8, 6, 6);
    if (cabinSpot) {
      const [bx, bz] = cabinSpot;
      const by = this.terrain.getBaseHeight(bx, bz);
      const cabin = new THREE.Group();
      cabin.position.set(bx, by, bz);
      cabin.rotation.y = 0.55;
      const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.6, 6.2), m.stonePlinth);
      cPlinth.position.y = -0.8;
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.4, 5.8), m.brickRed);
      cBody.position.y = 2.0;
      cBody.castShadow = true;
      const cDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.16), m.timberDark);
      cDoor.position.set(0, 1.4, 2.94);
      cabin.add(cPlinth, cBody, cDoor);
      this.addPitchedSnowRoof(cabin, 8.0, 6.2, 3.65, 2.2, m.roofSlate, m.snowCap);
      this.group.add(cabin);
      this.collisions.addBox('cabin',bx,bz,cabin.rotation.y,4.1,3.1,by+6);
      occupied.push([bx, bz]);
    }

    // 1E. Summit Plaza Iconic Furniture: Sunset Picnic Tables, Orange "夕阳" Barrier Flags, Red Photo Frame, Circular Floodlight Mast
    const px = lx + 14;
    const pz = lz + 15;
    if (isSafeSpot(px, pz, 5.0)) {
      const py = this.terrain.getBaseHeight(px, pz);
      const furnGroup = new THREE.Group();
      // Iconic Red Rectangular Photo Frame ("阿勒泰 · 将军山 1325M")
      const frameG = new THREE.Group();
      frameG.position.set(px - 6, py, pz - 4);
      frameG.rotation.y = 0.6;
      const fL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), m.accentRed);
      fL.position.set(-2.2, 1.8, 0);
      const fR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), m.accentRed);
      fR.position.set(2.2, 1.8, 0);
      const fT = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.42, 0.34), m.accentRed);
      fT.position.set(0, 3.5, 0);
      const fB = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.36, 0.45), m.accentRed);
      fB.position.set(0, 0.25, 0);
      frameG.add(fL, fR, fT, fB);
      furnGroup.add(frameG);

      // Sunset wooden picnic table cluster + orange "夕阳" barrier banners
      for (const [txOff, tzOff] of [
        [0, 0],
        [4.2, 1.5],
        [-3.5, 3.8],
        [1.8, 5.2],
      ]) {
        const tx = px + txOff;
        const tz = pz + tzOff;
        const ty = this.terrain.getBaseHeight(tx, tz);
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.82, 1.0), m.woodDeck);
        tbl.position.set(tx, ty + 0.41, tz);
        tbl.castShadow = !this.mobilePerf;
        furnGroup.add(tbl);
      }
      // Tall white circular-head stadium floodlight mast (`step_25_shot_1.png` center plaza pole!)
      const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 17.5, 10), m.steelWhite);
      mastPole.position.set(px - 9, py + 8.7, pz + 7);
      mastPole.castShadow = !this.mobilePerf;
      const lampRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.16, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff3cf })
      );
      lampRing.rotation.x = Math.PI / 2;
      lampRing.position.set(px - 9, py + 17.4, pz + 7);
      furnGroup.add(mastPole, lampRing);
      this.group.add(furnGroup);
      this.detailPropGroups.push({ obj: furnGroup, x: px, z: pz });
    }
  }

  /**
   * 2. A区基地 Complex (`step_48_shot_2.png`, `step_53.png`):
   *    A区雪具大厅 + 阿勒泰人类滑雪起源地博物馆 + 4栋木石坡顶酒店 + 经典彩色热气球!
   */
  private buildZoneABaseComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    const [ax, az] = findSafeSpot(cx, cz, 22.0);
    const yaw = 0.35;
    const ay = foundation(this.terrain, ax, az, yaw, 21.5, 12.5);

    // 2A. A区雪具大厅 (2-story stone & glass hall + prominent central timber triangular gable)
    const hall = this.baseTemplate.clone(true);
    hall.position.set(ax, ay, az);
    hall.rotation.y = yaw;
    hall.traverse(child => {
      if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true;
    });

    const aSignTex = this.createCanvasSignTexture('将军山 A区雪具大厅', 'ZONE A SKI SERVICE HALL', '#1e2430', '#ffffff', '#e63b2e');
    const aSign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.8, 2.2),
      this.createSignMaterial(aSignTex, 0.4)
    );
    aSign.position.set(0, 8.95, 12.04);
    hall.add(aSign);

    this.group.add(hall);
    this.collisions.addLodge(hall,43,18);
    occupied.push([ax, az]);

    // 2B. 阿勒泰 人类滑雪起源地博物馆 (Long low chocolate-brown museum + 2-story warm timber rooftop pavilion!)
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const mx = ax + cosY * 56 - sinY * 8;
    const mz = az - sinY * 56 - cosY * 8;
    if (isSafeSpot(mx, mz, 14.0)) {
      const my = this.terrain.getBaseHeight(mx, mz);
      const mus = new THREE.Group();
      mus.position.set(mx, my, mz);
      mus.rotation.y = yaw + 0.12;
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(46.0, 8.4, 18.0), m.museumBrown);
      mBody.position.y = 3.8;
      mBody.castShadow = true;
      const mSnow = new THREE.Mesh(new THREE.BoxGeometry(45.4, 0.5, 17.4), m.snowCap);
      mSnow.position.y = 8.2;
      // 2-story warm timber rooftop pavilion on the far right end
      const mTop = new THREE.Mesh(new THREE.BoxGeometry(15.0, 5.2, 11.0), m.timberWarm);
      mTop.position.set(13.5, 10.6, 0);
      mTop.castShadow = true;
      const mTopGlass = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.6, 0.25), m.glassWarm);
      mTopGlass.position.set(13.5, 10.6, 5.55);
      mus.add(mBody, mSnow, mTop, mTopGlass);
      const pavilionRoof = new THREE.Group();
      pavilionRoof.position.x = 13.5;
      this.addPitchedSnowRoof(pavilionRoof, 15.6, 11.6, 13.1, 2.2, m.roofSlate, m.snowCap);
      mus.add(pavilionRoof);
      // Facade lettering: 阿勒泰 人类滑雪起源地博物馆
      const musTex = this.createCanvasSignTexture('阿勒泰 人类滑雪起源地博物馆', 'MUSEUM OF THE ORIGIN OF SKIING', '#6f4a36', '#f7ede2');
      const musSign = new THREE.Mesh(
        new THREE.PlaneGeometry(24.0, 4.2),
        this.createSignMaterial(musTex, 0.65)
      );
      musSign.position.set(-4.0, 5.4, 9.08);
      mus.add(musSign);
      this.group.add(mus);
      this.collisions.addBox('museum',mx,mz,mus.rotation.y,23,9,my+15.7);
      occupied.push([mx, mz]);
    }

    // 2C. Left Hotel Row (4 uniform 3-story dark-timber & stone pitched-roof lodges from `step_48_shot_2.png`)
    for (let i = 1; i <= 4; i++) {
      const hx = ax - cosY * (34 + i * 24) - sinY * (i * 4);
      const hz = az + sinY * (34 + i * 24) - cosY * (i * 4);
      if (!isSafeSpot(hx, hz, 11.0)) continue;
      const hy = this.terrain.getBaseHeight(hx, hz);
      const hotel = new THREE.Group();
      hotel.position.set(hx, hy, hz);
      hotel.rotation.y = yaw - 0.08 * i;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(19.0, 11.8, 12.6), m.timberDark);
      hb.position.y = 5.4;
      hb.castShadow = !this.mobilePerf;
      const hg = new THREE.Mesh(new THREE.BoxGeometry(15.4, 8.8, 0.22), m.glassWarm);
      hg.position.set(0, 5.6, 6.35);
      hotel.add(hb, hg);
      this.addPitchedSnowRoof(hotel, 19.4, 13.0, 11.2, 3.6, m.roofSlate, m.snowCap);
      this.group.add(hotel);
      this.collisions.addBox('hotel-'+i,hx,hz,hotel.rotation.y,9.5,6.5,hy+15);
      occupied.push([hx, hz]);
    }

    // 2D. Iconic Jiangjunshan Colorful Striped Hot Air Balloon hovering above A区 base plaza (`step_48_shot_2.png`, `step_53.png`)!
    const blx = ax - 42;
    const blz = az + 46;
    if (isSafeSpot(blx, blz, 10.0)) {
      const bly = this.terrain.getBaseHeight(blx, blz);
      const balloon = this.createHotAirBalloon();
      this.balloonBaseY = bly + 14.5;
      balloon.position.set(blx, this.balloonBaseY, blz);
      this.group.add(balloon);
      this.hotAirBalloon = balloon;
    }
  }

  /**
   * 3. B区露台 Complex (`step_43_shot_3.png`):
   *    Modern 2-story teal-glass curtain-wall B区雪具大厅 + giant red rooftop sign "将军山滑雪场" + elevated terrace + circular red-net snow island!
   */
  private buildZoneBBaseComplex(
    cx: number,
    cz: number,
    m: Record<string, THREE.Material>,
    isSafeSpot: (x: number, z: number, minPad: number) => boolean,
    findSafeSpot: (prefX: number, prefZ: number, minPad: number) => [number, number],
    occupied: [number, number][]
  ): void {
    const [bx, bz] = findSafeSpot(cx, cz, 22.0);
    const by = this.terrain.getBaseHeight(bx, bz);
    const yaw = -0.8;

    const hall = new THREE.Group();
    hall.position.set(bx, by, bz);
    hall.rotation.y = yaw;

    // 2-story sleek modern teal-glass curtain-wall hall
    const bPlinth = new THREE.Mesh(new THREE.BoxGeometry(52.0, 4.0, 20.0), m.stonePlinth);
    bPlinth.position.y = -1.4;
    const bGlassBody = new THREE.Mesh(new THREE.BoxGeometry(50.0, 9.6, 18.6), m.glassTeal);
    bGlassBody.position.y = 5.2;
    bGlassBody.castShadow = true;
    // Flat snow-covered modern roof + steel parapet trim
    const bRoofFrame = new THREE.Mesh(new THREE.BoxGeometry(51.4, 0.9, 19.6), m.steelWhite);
    bRoofFrame.position.y = 10.2;
    const bRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(50.2, 0.45, 18.4), m.snowCap);
    bRoofSnow.position.y = 10.8;
    // Central warm wood accent panel ("将军山 ALTAY SKI")
    const woodCenter = new THREE.Mesh(new THREE.BoxGeometry(8.8, 9.8, 19.2), m.timberWarm);
    woodCenter.position.set(0, 5.2, 0.15);
    const centerTex = this.createCanvasSignTexture('将军山', 'ALTAY SKI', '#b88147', '#ffffff');
    const centerSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 3.2),
      this.createSignMaterial(centerTex, 0.48)
    );
    centerSign.position.set(0, 7.2, 9.88);

    // GIANT RED ROOFTOP SIGNAGE ("将军山滑雪场" — unmistakable landmark in `step_43_shot_3.png`!)
    const roofSignTex = this.createCanvasSignTexture('将  军  山  滑  雪  场', '', '#d93226', '#ffffff');
    const roofSign = new THREE.Mesh(
      new THREE.BoxGeometry(38.0, 4.2, 0.55),
      this.createSignMaterial(roofSignTex, 0.35)
    );
    roofSign.position.set(0, 12.8, 8.8);
    roofSign.castShadow = !this.mobilePerf;

    // Wide raised outdoor B区露台 wooden terrace deck!
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(56.0, 1.2, 12.5), m.woodDeck);
    terrace.position.set(0, 0.4, 15.2);
    terrace.receiveShadow = true;

    hall.add(bPlinth, bGlassBody, bRoofFrame, bRoofSnow, woodCenter, centerSign, roofSign, terrace);
    this.group.add(hall);
    this.collisions.addBox('B',bx,bz,yaw,26,10,by+15);
    this.collisions.addBox('B',bx,bz,yaw,28,6.25,by+1,15.2);
    occupied.push([bx, bz]);

    // Adjacent 3-story dark-timber & stone pitched-roof hotel right beside B区雪具大厅
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const hx = bx + cosY * 42;
    const hz = bz - sinY * 42;
    if (isSafeSpot(hx, hz, 12.0)) {
      const hy = this.terrain.getBaseHeight(hx, hz);
      const hotel = new THREE.Group();
      hotel.position.set(hx, hy, hz);
      hotel.rotation.y = yaw + 0.15;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(24.0, 12.6, 14.0), m.timberDark);
      hb.position.y = 5.8;
      hb.castShadow = !this.mobilePerf;
      const hg = new THREE.Mesh(new THREE.BoxGeometry(20.0, 9.6, 0.22), m.glassWarm);
      hg.position.set(0, 6.0, 7.05);
      hotel.add(hb, hg);
      this.addPitchedSnowRoof(hotel, 24.4, 14.4, 12.0, 3.8, m.roofSlate, m.snowCap);
      this.group.add(hotel);
      this.collisions.addBox('hotel-b',hx,hz,hotel.rotation.y,12,7.2,hy+16);
      occupied.push([hx, hz]);
    }
  }

  /**
   * 4. Curved Black-and-Red Gondola Terminal Branding Overlays (`step_20_shot_1.png`, `step_25_shot_1.png`)
   */
  private buildGondolaTerminalSignage(resort: ResortData, m: Record<string, THREE.Material>): void {
    const iceBlueNose = new THREE.MeshStandardMaterial({ color: 0x8fd3f4, roughness: 0.32, metalness: 0.15 });
    for (const lift of resort.lifts) {
      if (lift.type !== 'gondola' || lift.pylons.length < 2) continue;
      const is3 = lift.name.includes('3号');
      const is5 = lift.name.includes('5号');
      const is7 = lift.name.includes('7号');
      if (!is3 && !is5 && !is7) continue;

      const numStr = is3 ? '3号索道' : is5 ? '5号索道' : '7号索道';
      const subStr = `L=${lift.length}m · ΔH=${lift.topElevation - lift.baseElevation}m`;
      const signTex = this.createCanvasSignTexture(numStr, subStr, '#141923', '#ffffff', '#e63b2e');
      const signMat = this.createSignMaterial(signTex, 0.35);

      const pPrev = lift.pylons[lift.pylons.length - 2];
      const pTop = lift.pylons[lift.pylons.length - 1];
      const topYaw = Math.atan2(pTop[0] - pPrev[0], pTop[2] - pPrev[2]) + Math.PI;

      const g = new THREE.Group();
      g.position.set(pTop[0], terminalFloor(this.terrain, pTop[0], pTop[2], topYaw, 1), pTop[2]);
      g.rotation.y = topYaw;
      // Red trim band + bold curved side signboard along the gondola shroud
      const trim = new THREE.Mesh(new THREE.BoxGeometry(12.92, 0.12, 20.8), m.accentRed);
      trim.position.set(0, 6.65, 0);
      const sideL = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.74), signMat);
      sideL.position.set(-6.52, 7.92, 0);
      sideL.rotation.y = -Math.PI / 2;
      const sideR = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.74), signMat);
      sideR.position.set(6.52, 7.92, 0);
      sideR.rotation.y = Math.PI / 2;
      g.add(trim, sideL, sideR);

      // #3 Gondola's iconic ice-blue rounded front nose (`step_25_shot_1.png` bottom-left!)
      if (is3) {
        const nose = new THREE.Mesh(new THREE.BoxGeometry(11.6, .28, .14), iceBlueNose);
        nose.position.set(0, 6.72, 10.43);
        g.add(nose);
      }
      this.group.add(g);
    }
  }

  /**
   * 5. North Slope Hillside Landmark Lettering ("将军山 · ALTAY SKI", `step_53.png`)
   */
  private buildHillsideLandmarkSign(x: number, z: number, yaw: number, text: string): void {
    const y = this.terrain.getBaseHeight(x, z);
    const tex = this.createCanvasSignTexture(text, '中国雪都 · 阿勒泰', '#162030', '#ffffff', '#e63b2e');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(30.0, 6.2, 0.45),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.set(x, y + 3.4, z);
    board.rotation.y = yaw;
    board.castShadow = !this.mobilePerf;
    this.group.add(board);
  }

  private createHotAirBalloon(): THREE.Group {
    const g = new THREE.Group();
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const palette = ['#e63b2e', '#f59e0b', '#facc15', '#22c55e', '#0ea5e9', '#6366f1'];
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect((i / stripes) * c.width, 0, c.width / stripes + 1, c.height);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const envGeo = new THREE.SphereGeometry(5.6, 20, 14);
    envGeo.scale(1.0, 1.22, 1.0);
    const env = new THREE.Mesh(envGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 }));
    env.position.y = 7.4;
    env.castShadow = !this.mobilePerf;

    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 1.3, 2.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.65 })
    );
    skirt.position.y = 1.6;

    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.35, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.88 })
    );
    basket.position.y = -1.6;

    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    for (const [rx, rz] of [
      [-0.75, -0.75],
      [0.75, -0.75],
      [-0.75, 0.75],
      [0.75, 0.75],
    ]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 4), ropeMat);
      rope.position.set(rx, -0.2, rz);
      g.add(rope);
    }
    g.add(env, skirt, basket);
    return g;
  }
}
