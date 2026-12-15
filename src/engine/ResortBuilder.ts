import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MastDetail, mastRadius, paddedMast } from './PaddedMast';
import { MastShadows } from './MastShadows';
import { winterGrove } from './WinterGrove';
import { altayWings,cityMasses,fitCity,snowRoof } from './CityBlocks';
import { bedrock, distantLedge, ledgeMaterial } from './Bedrock';
import { haulRope, haulSteel, terminalRails } from './HaulRope';
import { stationSetting } from './StationSetting';
import { StaticVisibility } from './StaticVisibility';
import * as THREE from 'three';
import { crownShade,groundWear,roadsideGroves } from './District';
import { terrainLightUniforms } from './TerrainLighting';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityData, LiftCategory, LiftData, ResortData, TrailData } from '../types';
import { DIFFICULTY_INFO, getLiftSpec } from '../types';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainParkSystem } from './TerrainParkSystem';
import { createSoftDiscTexture } from './AtmosphereSystem';
import { createAltayCityFacadeTextures, createTrailSignboardTexture } from './PBRTextures';
import { carpetGeometry } from './CarpetGeometry';
import { RouteCurve } from './RouteCurve';
import { fitSupports, spaceStations, stationTurn } from './LiftSupports';
import { Footprint } from './Footprint';
import { TerrainTiles } from './TerrainTiles';
import { InstanceDetail, firProxy, liftProxy, modelParts } from './SceneDetail';
import { foundation, ResortArchitecture, terminalFloor } from './Architecture';
import { JilinLandmarks } from './JilinLandmarks';
import { JiangjunshanLandmarks } from './JiangjunshanLandmarks';
import { assetUrl } from '../utils/assetUrl';
import { loadGltfWithProgress } from '../utils/assetLoader';

export interface AnimatedLiftTrack {
  lift: LiftData;
  category: LiftCategory;
  categoryLabel: string;
  detachable: boolean;
  isGondola: boolean;
  isMagicCarpet: boolean;
  basePos: THREE.Vector3;
  topPos: THREE.Vector3;
  curveUp: RouteCurve;
  curveDown: RouteCurve;
  length: number;
  speed: number;
  cabins: { pos: THREE.Vector3; t: number; goingUp: boolean; swayPhase: number; instanceIdx: number }[];
}

export class ResortBuilder {
  public group = new THREE.Group();
  public trailRibbonGroup = new THREE.Group();
  public trailHitMeshes: { mesh: THREE.Mesh; trail: TrailData }[] = [];
  private trailMaterials = new Map<string, THREE.MeshBasicMaterial>();
  public animatedLifts: AnimatedLiftTrack[] = [];
  private readonly gondolas: THREE.Matrix4[] = [];
  private readonly chairs: THREE.Matrix4[] = [];
  private readonly forest: InstanceDetail[] = [];
  private readonly details: InstanceDetail[] = [];
  private readonly view = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private tiles!: TerrainTiles;
  private readonly staticBatches: StaticVisibility[] = [];
  public detailRange = 1;
  private frameHeight={value:720};
  private stationDetails:StaticVisibility[]=[];
  private readonly architecture = new ResortArchitecture();
  get windowReflections(){ return this.architecture.reflections; }
  private liftDummy = new THREE.Object3D();
  private liftPosTmp = new THREE.Vector3();
  private liftTanTmp = new THREE.Vector3();
  private cityMaterial: THREE.MeshStandardMaterial | null = null;
  private nightLightsGroup = new THREE.Group();
  private flagUniforms = { uTime: { value: 0 } };
  private snowCannonEmitters: THREE.Vector3[] = [];
  private cannonMistGeo: THREE.BufferGeometry | null = null;
  private cannonMistPos: Float32Array | null = null;
  private cannonMistSeeds: Float32Array | null = null;
  private loader = new GLTFLoader();
  private jilin: JilinLandmarks | null = null;
  private jjLandmarks: JiangjunshanLandmarks | null = null;
  private mobileStepAcc = 0;
  private mobileFrameToggle = false;

  constructor(
    private terrain: TerrainField,
    private collisions: CollisionWorld,
    private park: TerrainParkSystem,
    private mobilePerf = false,
    private treeCoverage = false
  ) {
    this.group.add(this.trailRibbonGroup);
    this.group.add(this.nightLightsGroup);
  }

  public async buildAll(resort: ResortData, city: CityData, litByLabel?: string): Promise<void> {
    const [
      gondolaGltf,
      chairGltf,
      pylonGltf,
      terminalGltf,
      summitGltf,
      baseGltf,
      chaletGltf,
      pineGltf,
      firGltf,
      cannonGltf,
      snowcatGltf,
      jumpTowerGltf,
    ] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/gondola_pro.glb?v=2'), 164_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/chairlift_pro.glb'), 56_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/lift_pylon.glb?v=2'), 153_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/lift_terminal.glb?v=4'), 253_456),
      loadGltfWithProgress(this.loader, assetUrl('/models/summit_lodge.glb?v=5'), 782_216),
      loadGltfWithProgress(this.loader, assetUrl('/models/base_lodge.glb?v=5'), 1_042_336),
      loadGltfWithProgress(this.loader, assetUrl('/models/resort_chalet.glb?v=5'), 319_532),
      loadGltfWithProgress(this.loader, assetUrl('/models/pine_tree.glb'), 105_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/pine_larch.glb'), 160_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/snow_cannon.glb'), 10_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowcat.glb'), 38_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/ski_jump_tower.glb'), 18_000),
    ]);

    resort = {...resort, lifts: spaceStations(resort.lifts)};
    this.tiles = new TerrainTiles(this.terrain.mesh,this.terrain.pisteSurface);
    this.group.add(this.tiles.mesh);
    this.architecture.prepare(baseGltf.scene, summitGltf.scene, chaletGltf.scene, terminalGltf.scene);
    if (resort.footprints?.[1363031691] || resort.footprints?.[906756831]) {
      this.jilin = new JilinLandmarks(this.terrain, this.collisions, !!resort.footprints[1363031691]);
      this.group.add(this.jilin.group);
    }
    this.buildTrailsGuardrailsAndProps(resort.trails, cannonGltf.scene, litByLabel);
    this.buildLifts(resort.lifts, gondolaGltf.scene, chairGltf.scene, pylonGltf.scene, terminalGltf.scene);
    const chaletZones = this.buildLandmarks(
      resort,
      summitGltf.scene,
      baseGltf.scene,
      chaletGltf.scene,
      snowcatGltf.scene,
      jumpTowerGltf.scene
    );
    this.buildAltayCity(city, resort.trails, resort.landmarks);
    this.buildForest(pineGltf.scene, firGltf.scene, resort.trails, resort.lifts, resort.landmarks, chaletZones, city);
    this.buildSnowMonsters(resort);
    this.buildSignatureResortLandmarks(resort);
    this.buildAlpineRockOutcrops(resort.trails, resort.lifts);
    this.buildNightFloodlights(resort.trails);
    this.buildCannonSnowPlumes();
  }

  /** Procedural high-visibility Alpine B-Net safety fence mesh texture (orange diamond net + dark top tape) */
  private createSafetyNetTexture(colorHex: string): THREE.CanvasTexture {
    const c=document.createElement('canvas');
    c.width=768;c.height=256;
    const ctx=c.getContext('2d')!;
    ctx.fillStyle=colorHex;
    ctx.globalAlpha=.022;
    ctx.fillRect(0,8,c.width,c.height-8);
    // Knit the two families of strands through the same distorted knot
    // grid, so the openings stretch along the tension of the top cord.
    const knot=(i:number,j:number)=>{
      const phase=i*Math.PI/24;
      const tension=Math.sin(j*.182);
      return [i*16+3.9*Math.sin(3*phase+.25*j)+tension*3.1*Math.sin(11*phase-j),
        9+14*j+tension*(4.1*Math.sin(phase*6+.43*j)+2.2*Math.cos(phase*13-j*.34))];
    };
    ctx.lineJoin='round';
    ctx.lineCap='round';
    for(const sign of [1,-1])for(let i=-18;i<68;i+=2){
      ctx.beginPath();
      for(let j=0;j<18;j++){
        const [x,y]=knot(i+sign*j,j);
        ctx.lineTo(x,y);
        ctx.globalAlpha=.91;
        ctx.fillRect(x-2.4,y-2.65,4.8,5.3);
      }
      ctx.globalAlpha=sign===1?.92:.76;
      ctx.strokeStyle=colorHex;
      ctx.lineWidth=2.53+.32*Math.sin(i*2.61);
      ctx.stroke();
    }
    for(const y of [6,239]){
      ctx.globalAlpha=1;
      ctx.fillStyle=colorHex;
      ctx.fillRect(0,y,768,y===6?12:6);
      ctx.fillStyle='#792f25';
      ctx.globalAlpha=.47;
      ctx.fillRect(0,y+11,768,3);
      ctx.fillStyle='#ffd598';
      ctx.fillRect(0,y+1,768,1.7);
      for(let x=0;x<768;x+=8)ctx.fillRect(x,y+9,4,1.05);
    }

    // Powder coats the bottom loops. Vary the height of the dusting
    // across a repeat and preserve the actual alpha of each thread.
    ctx.globalCompositeOperation='source-atop';
    for(let i=0;i<768;i++){
      const phase=i*Math.PI/384;
      const drift=24+12*Math.cos(phase*2)+6*Math.sin(phase*9)+4*Math.cos(phase*31);
      const gradient=ctx.createLinearGradient(0,256-drift,0,256);
      gradient.addColorStop(0,'rgba(226,235,245,0)');
      gradient.addColorStop(1,'rgba(226,235,245,.95)');
      ctx.fillStyle=gradient;ctx.globalAlpha=1;
      ctx.fillRect(i,256-drift,1,drift);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildTrailsGuardrailsAndProps(trails: TrailData[], cannonScene: THREE.Group, litByLabel?: string): void {
    // 1. Continuous alpine B-net guardrail ribbon materials (Orange for Red/Black steep runs, Alpine Blue for Green/Blue runs)
    const orangeNetTex = this.createSafetyNetTexture('#e84518');
    const blueNetTex = this.createSafetyNetTexture('#1e80e0');
    const orangeNetMat = new THREE.MeshStandardMaterial({
      map: orangeNetTex,
      transparent: true,
      alphaTest: 0.105,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      roughness: 0.65,
    });
    const blueNetMat = new THREE.MeshStandardMaterial({
      map: blueNetTex,
      transparent: true,
      alphaTest: 0.105,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      roughness: 0.65,
    });

    // 2. Instanced guardrail fence posts + FIS flexible trail-edge slalom marker poles
    const postGeo = new THREE.CylinderGeometry(0.065, 0.075, 2.25, 6);
    postGeo.translate(0, 1.05, 0);
    const postMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
    const postTransforms: { pos: THREE.Vector3; color: THREE.Color }[] = [];

    const edgeMarkerGeo = new THREE.CylinderGeometry(0.042, 0.048, 1.95, 6);
    edgeMarkerGeo.translate(0, 0.92, 0);
    const edgeMarkerTransforms: { pos: THREE.Vector3; color: THREE.Color }[] = [];

    // 3. Instanced Yellow TechnoAlpin Snow Cannons along featured pistes
    const cannonPrimitives = modelParts(cannonScene);
    const cannonMatrices: THREE.Matrix4[] = [];

    // 3b. Trailside Alpine Caution / SLOW Signposts along featured pistes
    const cautionSignMatrices: THREE.Matrix4[] = [];

    // 4. Trailhead Gate Archway materials
    const archFrames: THREE.BufferGeometry[] = [];
    const archPillarGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
    const archBeamGeo = new THREE.BoxGeometry(10.5, 0.85, 0.55);
    const archMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.35, metalness: 0.65 });
    const archAccentMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.3 });

    const dummy = new THREE.Object3D();

    // Batched B-net guardrail geometry builders -> merges ~180 separate fence ribbons into JUST 2 draw calls!
    const orangeFenceBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };
    const blueFenceBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };

    const buildFenceRibbon = (pts: THREE.Vector3[], mat: THREE.MeshStandardMaterial) => {
      if (pts.length < 3) return; // Keep crisp ~18m+ curve & outer-flank guardrail runs intact while filtering tiny scraps
      const buf = mat === orangeNetMat ? orangeFenceBuf : blueFenceBuf;
      let accDist = 0;
      // The top cord droops between supports. Follow the actual bank along
      // the buried edge and allow a few cm of lateral deflection under load.
      const subdivisions = this.mobilePerf ? 3 : 7;
      const upper=(p:THREE.Vector3)=>p.y+1.67+.139*Math.sin(p.x*.85+p.z*.31);
      for(let i=1;i<pts.length;i++) {
        const p=pts[i-1],q=pts[i];
        const dx=q.x-p.x,dz=q.z-p.z,len=Math.max(.01,Math.hypot(dx,dz));
        const section=pts[Math.floor((i-1)/2)*2];
        const drop=.315+.131*Math.sin(section.x*1.43+section.z*.59);
        const span=i===pts.length-1&&i%2===1?1:2;
        const right=pts[Math.floor((i-1)/2)*2+span];
        const topA=upper(section),topB=upper(right);
        for(let j=(i===1?0:1);j<=subdivisions;j++){
          const f=j/subdivisions,t=((i-1)%2+f)/span;
          const bow=4*t*(1-t);
          const x=p.x+dx*f,z=p.z+dz*f;
          const drift=bow*(.123+.042*Math.sin(x*.93+z*.52));
          const y=this.terrain.getBaseHeight(x,z);
          const height=THREE.MathUtils.clamp(topA+(topB-topA)*t-drop*bow+
            bow*.026*Math.sin(x*1.14+z*.42),y+1.084,y+1.97);
          const upperX=THREE.MathUtils.clamp(section.x+(right.x-section.x)*t,x-.12,x+.12);
          const upperZ=THREE.MathUtils.clamp(section.z+(right.z-section.z)*t,z-.12,z+.12);
          const toe=bow*(.063+.042*Math.cos(2.6*x+.81*z)+.026*Math.sin(z*4.34-x));
          const edge=y-.016+toe;
          const u=(accDist+len*f)/6.124;
          const a=buf.vertCount;
          buf.pos.push(x,edge,z,upperX+dz*drift/len,height,upperZ-dx*drift/len);
          buf.uv.push(u,0,u+.022*bow,1);
          if(j)buf.idx.push(a-2,a,a-1,a-1,a,a+1);
          buf.vertCount+=2;
        }
        accDist+=len;
      }

      // Register soft elastic B-net guardrail segments into spatial CollisionWorld
      for (let i = 0; i < pts.length - 1; i++) {
        this.collisions.addFenceSegment(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
      }
    };

    // Dense 6m spatial corridor index covering ALL trails (including snow_park & backcountry!)
    // Tracks exact curve distance `distM` so tight S-bend switchbacks (like Silk Road Maimaiti) keep realistic
    // side guardrails along BOTH flanks without EVER cutting across the skiable lane or boxing the skier in!
    const corrCell = 48;
    type CorrPt = { trailId: string; x: number; z: number; r2: number; distM: number };
    const corrGrid = new Map<string, CorrPt[]>();
    for (const tr of trails) {
      if (tr.points.length < 2) continue;
      const tCurve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const steps = Math.max(10, Math.floor(tr.length / 6.0));
      // Tight skiable center-lane clearance so dense multi-trail resorts (e.g. Niseko/Hakuba 55 runs)
      // keep realistic outer-edge guardrails instead of erasing fences 25m away from neighboring trails!
      const r = Math.min(18, Math.max(10.5, tr.width * 0.36));
      const r2 = r * r;
      for (let s = 0; s <= steps; s++) {
        const frac = s / steps;
        const pt = tCurve.getPointAt(frac);
        const cx = Math.floor(pt.x / corrCell);
        const cz = Math.floor(pt.z / corrCell);
        const key = `${cx},${cz}`;
        let list = corrGrid.get(key);
        if (!list) {
          list = [];
          corrGrid.set(key, list);
        }
        list.push({ trailId: tr.id, x: pt.x, z: pt.z, r2, distM: frac * tr.length });
      }
    }

    // Helper 1: Detect when a trail folds tightly back onto itself on THIS side (interior of a switchback/S-bend)
    // -> Suppress ONLY interior dividing fences between adjacent switchback legs, while keeping 100% of the
    // real outer-flank B-net guardrails curving cleanly along both outer sides of the S-bend!
    const isInteriorSwitchbackFold = (
      selfId: string,
      selfDistM: number,
      px: number,
      pz: number,
      sx: number,
      sz: number,
      baseHalfW: number
    ): boolean => {
      const cx = Math.floor(px / corrCell);
      const cz = Math.floor(pz / corrCell);
      const maxFoldDist = baseHalfW * 2.15;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = corrGrid.get(`${cx + ox},${cz + oz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const c = list[k];
            if (c.trailId !== selfId) continue;
            if (Math.abs(c.distM - selfDistM) < 26.0) continue;
            const vx = c.x - px;
            const vz = c.z - pz;
            // Only suppress if the other fold lies strictly on THIS side of the trail
            if (vx * sx + vz * sz <= 0) continue;
            if (Math.hypot(vx, vz) < maxFoldDist) return true;
          }
        }
      }
      return false;
    };

    // Helper 2: Ensure NO fence point EVER intrudes into ANY trail's skiable centerline
    const crossesOtherTrail = (selfId: string, fx: number, fz: number, radiusScale = 1.0): boolean => {
      const cx = Math.floor(fx / corrCell);
      const cz = Math.floor(fz / corrCell);
      const selfClear2 = 7.0 * 7.0;
      const scale2 = radiusScale * radiusScale;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = corrGrid.get(`${cx + ox},${cz + oz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const c = list[k];
            const dx = c.x - fx;
            const dz = c.z - fz;
            const d2 = dx * dx + dz * dz;
            if (c.trailId === selfId) {
              if (d2 < selfClear2) return true;
            } else {
              if (d2 < c.r2 * scale2) return true;
            }
          }
        }
      }
      return false;
    };

    for (const trail of trails) {
      if (trail.points.length < 2) continue;
      const info = DIFFICULTY_INFO[trail.difficulty] ?? DIFFICULTY_INFO.intermediate;
      const pts = trail.points.map((p) => new THREE.Vector3(p[0], p[1] + 2.5, p[2]));
      const curve = new THREE.CatmullRomCurve3(pts);

      // Overview 3D trail line ribbon
      const segs = Math.min(180, Math.max(24, Math.floor(trail.length / 18)));
      const tubeRadius = trail.featured ? 2.8 : 1.7;
      const tubeGeo = new THREE.TubeGeometry(curve, segs, tubeRadius, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: info.hex,
        transparent: true,
        opacity: trail.featured ? 0.9 : 0.58,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.userData.noAO = true;
      tubeMesh.userData.trailId = trail.id;
      this.trailRibbonGroup.add(tubeMesh);
      this.trailMaterials.set(trail.id, tubeMat);
      this.trailHitMeshes.push({ mesh: tubeMesh, trail });

      // Build REAL continuous alpine safety guardrails & B-net fencing along groomed downhill, park & competition ski-jump runs!
      const isJiangjunshan = trails.some((t) => t.name === '金光大道' || t.name === '将军山跳台 K95');
      if (
        trail.grooming !== 'backcountry' &&
        (trail.pisteType === 'downhill' || trail.pisteType === 'snow_park' || trail.pisteType === 'ski_jump') &&
        trail.length > 140
      ) {
        const halfW = Math.min(26, Math.max(15, trail.width * 0.48));
        // Real 720yun VR survey: Jiangjunshan mountain runs (>965m) use continuous orange-red B-netting; lower base runs use alpine blue!
        const isSteep = isJiangjunshan
          ? trail.startElevation > 965
          : trail.difficulty === 'advanced' || trail.difficulty === 'expert';
        const netMat = isSteep ? orangeNetMat : blueNetMat;
        const postColor = new THREE.Color(isSteep ? 0xe84518 : 0x1e80e0);
        const poleDark = new THREE.Color(0x1f252e);

        // Place iconic starting gate archway WITH high-DPI readable Canvas signboard cleanly downhill ahead of spawn!
        const hasAnyFeatured = trails.some((t) => t.featured);
        if ((trail.featured || (!hasAnyFeatured && trail === trails[0])) && trail.points.length >= 5) {
          // Find first clean downhill segment matching SkiPhysics.spawnOnTrail(), then place arch ~18m directly ahead!
          let spawnIdx = Math.min(trail.points.length - 3, Math.max(0, Math.floor(0.02 * (trail.points.length - 1))));
          while (
            spawnIdx < trail.points.length - 5 &&
            (trail.points[spawnIdx + 1][1] >= trail.points[spawnIdx][1] - 0.12 ||
              (trail.name === '1号道' && spawnIdx < 6))
          ) {
            spawnIdx++;
          }
          const sp0 = trail.points[spawnIdx];
          const sp1 = trail.points[Math.min(trail.points.length - 1, spawnIdx + 1)];
          const sdx = sp1[0] - sp0[0];
          const sdz = sp1[2] - sp0[2];
          const sLen = Math.max(0.01, Math.hypot(sdx, sdz));
          const ax = sp0[0] + (sdx / sLen) * 18.0;
          const az = sp0[2] + (sdz / sLen) * 18.0;

          const gate = new THREE.Group();
          const gy = this.terrain.getBaseHeight(ax, az);
          gate.position.set(ax, gy - 0.25, az);
          gate.rotation.y = Math.atan2(sdx, sdz);

          const leftP = new THREE.Mesh(archPillarGeo, archMat);
          leftP.position.set(-5.6, 2.5, 0);
          leftP.castShadow = true;
          const rightP = new THREE.Mesh(archPillarGeo, archMat);
          rightP.position.set(5.6, 2.5, 0);
          rightP.castShadow = true;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.85, 0.55), archMat);
          beam.position.set(0, 5.0, 0);
          beam.castShadow = true;
          const accent = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.22, 0.6), archAccentMat);
          accent.position.set(0, 4.55, 0);

          // Crisp high-DPI HTML5 Canvas trailhead signage mounted on BOTH faces of the arch!
          const signTex = createTrailSignboardTexture(
            trail.name,
            trail.en,
            info.color,
            `${trail.length}M · MAX ${trail.maxSlope}°`,
            litByLabel
          );
          const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, metalness: 0.1 });
          const signBack = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.3), signMat);
          signBack.position.set(0, 5.2, -0.32);
          signBack.rotation.y = Math.PI;
          const signFront = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.3), signMat);
          signFront.position.set(0, 5.2, 0.32);

          gate.add(leftP,rightP,beam,accent,signFront,signBack);
          gate.updateMatrixWorld(true);
          for (const piece of [leftP,rightP,beam,accent]) {
            const geo = piece.geometry.clone().applyMatrix4(piece.matrixWorld);
            const rgb = new Float32Array(geo.attributes.position.count*3);
            for (let i=0;i<rgb.length;i+=3) piece.material.color.toArray(rgb,i);
            geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));
            archFrames.push(geo);
            if (piece === leftP || piece === rightP) {
              const m = piece.matrixWorld.elements;
              this.collisions.addCircle(m[12],m[14],.3,'pylon');
            }
            gate.remove(piece);
          }
          this.group.add(gate);
        }

        // Sample points densely every 6.5m along both left and right flanks so fences hug terrain & S-bends cleanly!
        const fenceSteps = Math.max(16, Math.floor(trail.length / 6.5));
        for (const sideDir of [-1, 1]) {
          let currentSegment: THREE.Vector3[] = [];
          let currentPosts: { pos: THREE.Vector3; color: THREE.Color }[] = [];
          let segmentHasDropoff = false;

          const flushFenceRun = () => {
            if (currentSegment.length >= 3) {
              buildFenceRibbon(currentSegment, isSteep || segmentHasDropoff ? orangeNetMat : netMat);
              if(currentSegment.length%2===0){
                const last=currentSegment[currentSegment.length-1].clone();
                last.y-=.15;
                currentPosts.push({pos:last,color:poleDark});
              }
              for (let p = 0; p < currentPosts.length; p++) {
                postTransforms.push(currentPosts[p]);
              }
            }
            currentSegment = [];
            currentPosts = [];
            segmentHasDropoff = false;
          };

          for (let s = 1; s < fenceSteps; s++) {
            const t = s / fenceSteps;
            const pt = curve.getPointAt(t);
            const tan = curve.getTangentAt(t);
            const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

            const sx = side.x * sideDir;
            const sz = side.z * sideDir;
            const fx = pt.x + sx * halfW;
            const fz = pt.z + sz * halfW;
            const fy = this.terrain.getBaseHeight(fx, fz);

            // Always emit iconic FIS Trail-Edge Marker Poles (left=Orange-Red, right=Alpine Blue) every ~20m
            // along groomed piste shoulders even across wide open junctions, provided the pole stays clear of center lanes!
            if (s % 3 === 1) {
              const mx = pt.x + sx * Math.max(4.5, halfW - 1.2);
              const mz = pt.z + sz * Math.max(4.5, halfW - 1.2);
              if (!crossesOtherTrail(trail.id, mx, mz, 0.72) && !this.park.isNearFeature(mx, mz, 9.5)) {
                const my = this.terrain.getBaseHeight(mx, mz);
                edgeMarkerTransforms.push({
                  pos: new THREE.Vector3(mx, my, mz),
                  color: new THREE.Color(sideDir < 0 ? 0xe63b2e : 0x1e80e0),
                });
              }
            }

            // Suppress ONLY interior dividing fences between tightly folded switchback legs; keep outer flanks 100% intact!
            if (isInteriorSwitchbackFold(trail.id, t * trail.length, pt.x, pt.z, sx, sz, halfW)) {
              flushFenceRun();
              continue;
            }

            // Prevent sudden hairpin chord jumps across the inside apex of sharp 150° switchbacks!
            const prevPt = currentSegment.length > 0 ? currentSegment[currentSegment.length - 1] : null;
            const chordTooLong = prevPt ? Math.hypot(fx - prevPt.x, fz - prevPt.z) > 15.5 : false;
            const midCross = prevPt
              ? crossesOtherTrail(trail.id, (prevPt.x + fx) * 0.5, (prevPt.z + fz) * 0.5) ||
                crossesOtherTrail(trail.id, prevPt.x * 0.75 + fx * 0.25, prevPt.z * 0.75 + fz * 0.25) ||
                crossesOtherTrail(trail.id, prevPt.x * 0.25 + fx * 0.75, prevPt.z * 0.25 + fz * 0.75) ||
                this.park.isNearFeature((prevPt.x + fx) * 0.5, (prevPt.z + fz) * 0.5, 11.0)
              : false;
            const openJunction =
              crossesOtherTrail(trail.id, fx, fz) ||
              this.park.isNearFeature(fx, fz, 11.0) ||
              midCross;

            if (openJunction) {
              flushFenceRun();
              continue;
            }
            if (chordTooLong) {
              flushFenceRun();
            }

            // Detect steep downhill drop-off right outside this trail flank (>11° cross-slope) -> highlight with Orange B-Net!
            const outY = this.terrain.getBaseHeight(fx + sx * 6.0, fz + sz * 6.0);
            if (fy - outY > 1.25) {
              segmentHasDropoff = true;
            }

            currentSegment.push(new THREE.Vector3(fx, fy, fz));

            // Guardrail support poles every ~13m (only emitted when fence segment passes minimum length check!)
            if (currentSegment.length % 2 === 1) {
              currentPosts.push({
                pos: new THREE.Vector3(fx, fy - 0.15, fz),
                color: s % 6 === 0 ? postColor : poleDark,
              });
            }

            // Place yellow TechnoAlpin snow cannons every ~160m along one flank of featured pistes
            if (trail.featured && sideDir === 1 && s % 24 === 6) {
              const cx = pt.x + side.x * (halfW + 3.8);
              const cz = pt.z + side.z * (halfW + 3.8);
              const cy = this.terrain.getBaseHeight(cx, cz);
              dummy.position.set(cx, cy, cz);
              dummy.rotation.set(0, Math.atan2(-side.x, -side.z), 0);
              dummy.scale.setScalar(1.0);
              dummy.updateMatrix();
              cannonMatrices.push(dummy.matrix.clone());
              this.collisions.addCircle(cx, cz, 1.0, 'cannon');
              this.snowCannonEmitters.push(new THREE.Vector3(cx, cy + 3.8, cz));
            }

            // Place crisp alpine SLOW / CAUTION signposts every ~230m on the opposite flank of featured trails
            if (trail.featured && sideDir === -1 && s % 34 === 14) {
              const sgx = pt.x - side.x * (halfW + 2.2);
              const sgz = pt.z - side.z * (halfW + 2.2);
              if (!crossesOtherTrail(trail.id, sgx, sgz)) {
                const sgy = this.terrain.getBaseHeight(sgx, sgz);
                dummy.position.set(sgx, sgy, sgz);
                // Face uphill towards incoming skiers!
                dummy.rotation.set(0, Math.atan2(-tan.x, -tan.z), 0);
                dummy.scale.setScalar(1.0);
                dummy.updateMatrix();
                cautionSignMatrices.push(dummy.matrix.clone());
              }
            }
          }
          flushFenceRun();
        }
      }
    }

    if (archFrames.length) {
      const frame = new THREE.Mesh(mergeGeometries(archFrames),
        new THREE.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:.37}));
      frame.castShadow = frame.receiveShadow = true;
      this.staticBatches.push(new StaticVisibility(frame,160));
      this.group.add(frame);
    }
    // Emit the 2 globally merged B-net guardrail meshes (orange steep runs + alpine blue runs)
    for (const [buf, mat] of [
      [orangeFenceBuf, orangeNetMat],
      [blueFenceBuf, blueNetMat],
    ] as const) {
      if (buf.vertCount === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
      geo.setIndex(buf.idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !this.mobilePerf;
      // At low mip levels an averaged open net is only partly opaque.
      // Using its colour cut-off for the depth pass made the whole panel
      // block direct light. Only knots, net bands and resolved yarn cast.
      if(!this.mobilePerf)mesh.customDepthMaterial=new THREE.MeshDepthMaterial({
        depthPacking:THREE.RGBADepthPacking, map:mat.map, alphaTest:.64,side:THREE.DoubleSide,
      });
      mesh.receiveShadow = !this.mobilePerf;
      mesh.userData.noAO = true;
      this.staticBatches.push(new StaticVisibility(mesh,126,this.mobilePerf?615:910));
      this.group.add(mesh);
    }

    if (postTransforms.length > 0) {
      const inst = new THREE.InstancedMesh(postGeo, postMat, postTransforms.length);
      inst.castShadow=inst.receiveShadow=true;
      postTransforms.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(.013*Math.sin(i*36.9),0,.021*Math.cos(i*7.01));
        dummy.scale.set(1, .968+.061*Math.sin(p.pos.x*.85+p.pos.z*.31), 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, p.color);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.staticBatches.push(new StaticVisibility(inst,96,this.mobilePerf?385:570));
      this.group.add(inst);
    }

    if (edgeMarkerTransforms.length > 0) {
      const mInst = new THREE.InstancedMesh(edgeMarkerGeo, postMat, edgeMarkerTransforms.length);
      edgeMarkerTransforms.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mInst.setMatrixAt(i, dummy.matrix);
        mInst.setColorAt(i, p.color);
      });
      mInst.instanceMatrix.needsUpdate = true;
      if (mInst.instanceColor) mInst.instanceColor.needsUpdate = true;
      this.staticBatches.push(new StaticVisibility(mInst,96,this.mobilePerf?285:450));
      this.group.add(mInst);
    }

    if (cautionSignMatrices.length > 0) {
      // High-DPI alpine safety signboard ("SLOW · 减速慢行") on twin steel posts (2 draw calls total)
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 512;
      signCanvas.height = 384;
      const sctx = signCanvas.getContext('2d')!;
      sctx.fillStyle = '#facc15';
      sctx.fillRect(0, 0, 512, 384);
      sctx.strokeStyle = '#111827';
      sctx.lineWidth = 18;
      sctx.strokeRect(14, 14, 484, 356);
      // Red alpine caution triangle
      sctx.beginPath();
      sctx.moveTo(256, 42);
      sctx.lineTo(318, 142);
      sctx.lineTo(194, 142);
      sctx.closePath();
      sctx.fillStyle = '#dc2626';
      sctx.fill();
      sctx.fillStyle = '#ffffff';
      sctx.font = 'bold 62px system-ui';
      sctx.textAlign = 'center';
      sctx.fillText('!', 256, 130);
      // Bold SLOW + Chinese bilingual safety text
      sctx.fillStyle = '#111827';
      sctx.font = '900 76px system-ui';
      sctx.fillText('SLOW', 256, 232);
      sctx.font = 'bold 46px system-ui, "PingFang SC", sans-serif';
      sctx.fillText('减速慢行 · 注意道口', 256, 306);
      const signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      signTex.anisotropy = 4;

      const boardGeo = new THREE.BoxGeometry(1.55, 1.15, 0.08);
      boardGeo.translate(0, 2.35, 0);
      const boardMats = [
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 }),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
      ];
      const boardInst = new THREE.InstancedMesh(boardGeo, boardMats, cautionSignMatrices.length);
      boardInst.castShadow = !this.mobilePerf;
      const polePairGeo = mergeGeometries([
        new THREE.CylinderGeometry(0.055, 0.06, 2.85, 6).translate(-0.52, 1.38, 0),
        new THREE.CylinderGeometry(0.055, 0.06, 2.85, 6).translate(0.52, 1.38, 0),
      ]);
      const poleInst = new THREE.InstancedMesh(
        polePairGeo,
        new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.45, metalness: 0.4 }),
        cautionSignMatrices.length
      );
      cautionSignMatrices.forEach((m, i) => {
        boardInst.setMatrixAt(i, m);
        poleInst.setMatrixAt(i, m);
      });
      boardInst.instanceMatrix.needsUpdate = true;
      poleInst.instanceMatrix.needsUpdate = true;
      this.staticBatches.push(
        new StaticVisibility(boardInst, 84, this.mobilePerf ? 260 : 420),
        new StaticVisibility(poleInst, 84, this.mobilePerf ? 260 : 420)
      );
      this.group.add(boardInst, poleInst);
    }

    if (cannonMatrices.length > 0) {
      for (const prim of cannonPrimitives) {
        const inst = new THREE.InstancedMesh(prim.geo, prim.mat, cannonMatrices.length);
        inst.castShadow = !this.mobilePerf;
        cannonMatrices.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.instanceMatrix.needsUpdate = true;
        this.staticBatches.push(new StaticVisibility(inst,108,this.mobilePerf?580:1120));
        this.group.add(inst);
      }
    }
  }

  public highlightTrail(selectedId: string | null, visible: boolean): void {
    this.trailRibbonGroup.visible = visible;
    for (const [id, mat] of this.trailMaterials.entries()) {
      if (!selectedId) {
        mat.opacity = 0.72;
      } else if (id === selectedId) {
        mat.opacity = 1.0;
      } else {
        mat.opacity = 0.2;
      }
    }
  }

  private buildLifts(
    lifts: LiftData[],
    gondolaScene: THREE.Group,
    chairScene: THREE.Group,
    pylonScene: THREE.Group,
    terminalScene: THREE.Group
  ): void {
    // One atlas and one draw for both ends of every line. Keep surveyed names
    // and elevations legible when approaching either end.
    const faces: THREE.BufferGeometry[] = [];
    const board = document.createElement('canvas');
    board.width = 1024;
    board.height = 64*Math.max(1,2*lifts.length);
    const ctx = board.getContext('2d')!;
    const steelCableMat = haulSteel(this.frameHeight);
    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x222d3a, roughness: 0.75 });
    const carpetCoverMat = new THREE.MeshStandardMaterial({
      color: 0x6ba7d6,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42,
    });

    const termPrims = modelParts(terminalScene);
    const pylonPrims = modelParts(pylonScene);
    const gondolaPrims = modelParts(gondolaScene);
    const chairPrims = modelParts(chairScene);
    for (const p of [...gondolaPrims, ...chairPrims]) {
      const mat = p.mat as THREE.MeshStandardMaterial;
      if (mat.name === 'OmegaGlass' || mat.name === 'OrangeBubble') {
        mat.roughness = .14;
        mat.metalness = .41;
        if (mat.name === 'OrangeBubble') mat.name = 'OrangeBubbleGlass';
      }
    }

    const termMatrices: THREE.Matrix4[] = [];
    const stationStyles:number[]=[];
    const cables:THREE.BufferGeometry[]=[];
    const boarding:THREE.BufferGeometry[]=[];
    const pylonMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let totalGondolas = 0;
    let totalChairs = 0;

    const boardingRingGeo = new THREE.RingGeometry(4.2, 5.1, 32);
    boardingRingGeo.rotateX(-Math.PI / 2);
    const boardingRingMat = new THREE.MeshBasicMaterial({
      color: 0xe63b2e,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    for (const lift of lifts) {
      if (lift.pylons.length < 2) continue;
      const spec = getLiftSpec(lift);

      const pStartRaw = lift.pylons[0];
      const pEndRaw = lift.pylons[lift.pylons.length - 1];
      const basePos = new THREE.Vector3(pStartRaw[0], this.terrain.getBaseHeight(pStartRaw[0], pStartRaw[2]), pStartRaw[2]);
      const topPos = new THREE.Vector3(pEndRaw[0], this.terrain.getBaseHeight(pEndRaw[0], pEndRaw[2]), pEndRaw[2]);

      // Subtle alpine signal-red boarding plaza ring on snow at base station so skiers spot lift boarding zones!
      const ring=boardingRingGeo.clone();
      ring.translate(basePos.x,0,basePos.z);
      const pos=ring.attributes.position;
      for(let j=0;j<pos.count;j++)pos.setY(j,this.terrain.getBaseHeight(pos.getX(j),pos.getZ(j))+.043);
      boarding.push(ring);

      if (lift.type === 'magic_carpet') {
        const {points:rampPts,belt,cover}=carpetGeometry(lift,this.terrain);
        this.group.add(new THREE.Mesh(belt,carpetMat),new THREE.Mesh(cover,carpetCoverMat));
        const curveUp = new RouteCurve(rampPts);
        const curveDown = new RouteCurve([...rampPts].reverse());
        this.animatedLifts.push({
          lift,
          category: spec.category,
          categoryLabel: spec.categoryLabel,
          detachable: spec.detachable,
          isGondola: false,
          isMagicCarpet: true,
          basePos,
          topPos,
          curveUp,
          curveDown,
          length: Math.max(30, curveUp.getLength()),
          speed: spec.speedMs,
          cabins: [],
        });
        continue;
      }

      const isGondola = lift.type === 'gondola';
      const cableHeight = isGondola ? 14.0 : 12.2;
      const trackHalfW = isGondola ? 3.3 : 2.7;
      const stationScale = isGondola ? 1 : .82;
      const pylons = fitSupports(lift, this.terrain, trackHalfW, cableHeight);
      const floors: number[] = [];
      const gripHeight = (i: number) => {
        const p = pylons[i];
        if (i === 0 || i === pylons.length - 1) {
          return floors[i === 0 ? 0 : 1] + stationScale * 6.2;
        }
        return p[1] + cableHeight;
      };

      const upPts: THREE.Vector3[] = [];
      const downPts: THREE.Vector3[] = [];

      // Fit the station platforms and support wheels to the same cable as the moving cabins.
      const pFirst = pylons[0];
      const pSecond = pylons[1];
      const pPrevLast = pylons[pylons.length - 2];
      const pLast = pylons[pylons.length - 1];
      const baseYaw = Math.atan2(pSecond[0] - pFirst[0], pSecond[2] - pFirst[2]);
      const topYaw = Math.atan2(pLast[0] - pPrevLast[0], pLast[2] - pPrevLast[2]);

      for (const [pt, yaw] of [
        [pFirst, baseYaw],
        [pLast, topYaw + Math.PI],
      ] as [number[], number][]) {
        const floor = terminalFloor(this.terrain, pt[0], pt[2], yaw, stationScale);
        this.jilin?.terminal(lift.name, floors.length===0, pt[0],floor,pt[2],yaw,stationScale);
        floors.push(floor);
        dummy.position.set(pt[0], floor, pt[2]);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(stationScale);
        dummy.updateMatrix();
        const site=termMatrices.length;
        const nearby=new Set<number>();
        termMatrices.forEach((m,j)=>{
          if((m.elements[12]-pt[0])**2+(m.elements[14]-pt[2])**2<100*100)nearby.add(stationStyles[j]);
        });
        let style=(Math.floor(site/2)+(site%2)*3)%4;
        while(nearby.size<4&&nearby.has(style))style=(style+1)%4;
        stationStyles.push(style);
        termMatrices.push(dummy.matrix.clone());
        const y = site*64;
        ctx.fillStyle = ['#351f1e','#152f41','#412d19','#112e34'][style];
        ctx.fillRect(0,y,1024,64);
        ctx.fillStyle = lift.type === 'gondola' ? '#d74825' : '#278296';
        ctx.fillRect(0,y+3,72,58);
        ctx.fillStyle = '#f5f5eb';
        ctx.font = 'bold 41px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(floors.length===1?'↑':'↓',36,y+47);
        ctx.textAlign = 'left';
        ctx.fillText(lift.name,95,y+47,410);
        ctx.font = '600 26px system-ui';
        ctx.fillStyle = '#bfced7';
        ctx.fillText(lift.en,521,y+43,312);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 32px system-ui';
        ctx.fillText(Math.round(floors.length===1 ? lift.baseElevation : lift.topElevation)+' m',996,y+45);
        const panel = new THREE.PlaneGeometry(10.95,.69);
        const uv = panel.attributes.uv;
        for (let k=0;k<uv.count;k++) uv.setY(k,1-(y+62-uv.getY(k)*60)/board.height);
        const inbound=panel.clone().translate(0,6.59,10.415).applyMatrix4(dummy.matrix);
        panel.rotateY(Math.PI).translate(0,6.59,-10.415).applyMatrix4(dummy.matrix);
        faces.push(panel,inbound);
        this.collisions.addBox('station-'+lift.id+'-'+floors.length,pt[0],pt[2],yaw,
          6.73*stationScale,10.4*stationScale,floor+(style===3?11.69:10.62)*stationScale);
      }

      for (let i = 0; i < pylons.length; i++) {
        const cur = pylons[i];
        const prev = pylons[Math.max(0, i - 1)];
        const next = pylons[Math.min(pylons.length - 1, i + 1)];
        const dir = new THREE.Vector3(next[0] - prev[0], 0, next[2] - prev[2]).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

        // Collect GPU-instanced steel pylon towers + collision circles!
        if (i > 0 && i < pylons.length - 1) {
          dummy.position.set(cur[0], cur[1], cur[2]);
          dummy.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
          dummy.scale.set(trackHalfW / 3.25, cableHeight / 14.22, 1);
          dummy.updateMatrix();
          pylonMatrices.push(dummy.matrix.clone());
          this.collisions.addCircle(cur[0], cur[2], 1.55, 'pylon');
        }

        const topY = gripHeight(i);
        upPts.push(new THREE.Vector3(cur[0] + right.x * trackHalfW, topY, cur[2] + right.z * trackHalfW));
        downPts.push(new THREE.Vector3(cur[0] - right.x * trackHalfW, topY, cur[2] - right.z * trackHalfW));

        if (i < pylons.length - 1) {
          const nxt = pylons[i + 1];
          const span = Math.hypot(nxt[0] - cur[0], nxt[2] - cur[2]);
          const sag = Math.min(3.4, span * 0.018);
          const mx = (cur[0] + nxt[0]) * 0.5;
          const mz = (cur[2] + nxt[2]) * 0.5;
          const groundM = this.terrain.getBaseHeight(mx, mz);
          const linY = (topY + gripHeight(i + 1)) * 0.5 - sag;
          const safeY = Math.max(linY, groundM + 10.2);
          upPts.push(new THREE.Vector3(mx + right.x * trackHalfW, safeY, mz + right.z * trackHalfW));
          downPts.push(new THREE.Vector3(mx - right.x * trackHalfW, safeY, mz - right.z * trackHalfW));
        }
      }

      // Keep the grip horizontal under each canopy, then climb towards the first sheave.
      for (const line of [upPts, downPts]) {
        for (const end of [line.length - 1, 0]) {
          const next = end === 0 ? 1 : end - 1;
          const a = line[end], b = line[next];
          const run = Math.hypot(a.x - b.x, a.z - b.z);
          if (run < 16) continue;
          const guide = a.clone().lerp(b, 10.4 * stationScale / run);
          guide.y = a.y;
          line.splice(end === 0 ? 1 : end, 0, guide);
        }
      }
      const curveUp = new RouteCurve(upPts);
      const curveDown = new RouteCurve(downPts.reverse());

      const cableSegs = Math.min(280, Math.max(48, Math.ceil(lift.length / 11)));
      for (const path of [curveUp,curveDown]) cables.push(haulRope(path,cableSegs));

      // Register GPU-instanced moving gondolas & bubble chairlifts (drops ~2,100 draw calls down to 11!)
      // Rated headway in seconds = seats per carrier / hourly throughput * 3600.
      const spacing = lift.capacityHr && lift.seats && lift.ratedSpeed
        ? 3600 * lift.seats * lift.ratedSpeed / lift.capacityHr : (isGondola ? 62 : 46);
      const countPerSide = lift.carriersPerSide ?? Math.max(5, Math.min(28, Math.floor(lift.length / spacing)));
      const cabins: AnimatedLiftTrack['cabins'] = [];

      for (let c = 0; c < countPerSide; c++) {
        for (const goingUp of [true, false]) {
          const instanceIdx = isGondola ? totalGondolas++ : totalChairs++;
          const initT = (c + (goingUp ? 0 : 0.5)) / countPerSide;
          const initPos = (goingUp ? curveUp : curveDown).getPointAt(initT);
          cabins.push({
            pos: initPos,
            t: initT,
            goingUp,
            swayPhase: Math.random() * Math.PI * 2,
            instanceIdx,
          });
        }
      }

      this.animatedLifts.push({
        lift,
        category: spec.category,
        categoryLabel: spec.categoryLabel,
        detachable: spec.detachable,
        isGondola,
        isMagicCarpet: false,
        basePos,
        topPos,
        curveUp,
        curveDown,
        length: Math.max(100, lift.length),
        speed: spec.speedMs,
        cabins,
      });
    }

    const rails=terminalRails(termPrims,termMatrices,stationStyles);
    if(rails)cables.push(rails);
    for(const [parts,material] of [[cables,steelCableMat],[boarding,boardingRingMat]] as const){
      if(!parts.length)continue;
      const item=new THREE.Mesh(mergeGeometries(parts),material);
      item.userData.noAO=true;
      this.staticBatches.push(new StaticVisibility(item,190));
      this.group.add(item);
    }
    if(termMatrices.length) {
      for(const setting of stationSetting(this.terrain,termMatrices,stationStyles,!!rails)){
        // Suppress detailed ducts, snow lip and mat once the complete
        // terminal has already been replaced by the distant proxy.
        this.stationDetails.push(new StaticVisibility(setting,64,this.mobilePerf?434:596));
        this.group.add(setting);
      }
    }
    if (faces.length) {
      const atlas = new THREE.CanvasTexture(board);
      atlas.anisotropy = 4;
      atlas.colorSpace = THREE.SRGBColorSpace;
      const signs = new THREE.Mesh(mergeGeometries(faces),new THREE.MeshStandardMaterial({map:atlas,roughness:.61}));
      signs.receiveShadow = true;
      this.staticBatches.push(new StaticVisibility(signs,110));
      this.group.add(signs);
    }
    for (let i = 0; i < totalGondolas; i++) this.gondolas.push(new THREE.Matrix4());
    for (let i = 0; i < totalChairs; i++) this.chairs.push(new THREE.Matrix4());
    const scale = this.mobilePerf ? .72 : 1;
    for (const [kind, parts, transforms, range, radius] of [
      ['station', termPrims, termMatrices, 530, 22],
      ['pylon', pylonPrims, pylonMatrices, 260, 18],
      ['gondola', gondolaPrims, this.gondolas, 225, 8],
      ['chair', chairPrims, this.chairs, 200, 7],
    ] as const) {
      if (transforms.length) {
        this.details.push(new InstanceDetail(this.group, parts, liftProxy(kind), transforms, range * scale, radius));
      }
    }

    // High-visibility padded alpine foam impact mats wrapped around lift pylon bases (1 draw call!)
    if (pylonMatrices.length > 0) {
      const padCanvas = document.createElement('canvas');
      padCanvas.width = 256;
      padCanvas.height = 256;
      const pctx = padCanvas.getContext('2d')!;
      pctx.fillStyle = '#f59e0b';
      pctx.fillRect(0, 0, 256, 256);
      // Bold diagonal alpine safety hazard bands & black strap seams
      pctx.fillStyle = '#ea580c';
      pctx.fillRect(0, 0, 256, 36);
      pctx.fillRect(0, 220, 256, 36);
      pctx.fillStyle = '#18181b';
      pctx.fillRect(0, 36, 256, 12);
      pctx.fillRect(0, 208, 256, 12);
      pctx.fillStyle = '#fef08a';
      for (let i = -256; i < 512; i += 64) {
        pctx.beginPath();
        pctx.moveTo(i, 48);
        pctx.lineTo(i + 26, 48);
        pctx.lineTo(i - 22, 208);
        pctx.lineTo(i - 48, 208);
        pctx.closePath();
        pctx.fill();
      }
      const padTex = new THREE.CanvasTexture(padCanvas);
      padTex.wrapS = THREE.RepeatWrapping;
      padTex.colorSpace = THREE.SRGBColorSpace;
      const padGeo = new THREE.CylinderGeometry(0.88, 0.96, 2.85, 10);
      padGeo.translate(0, 1.38, 0);
      const padMat = new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.72, metalness: 0.04 });
      const padInst = new THREE.InstancedMesh(padGeo, padMat, pylonMatrices.length);
      padInst.castShadow = !this.mobilePerf;
      padInst.receiveShadow = true;
      const pPos = new THREE.Vector3();
      const pQuat = new THREE.Quaternion();
      const pScale = new THREE.Vector3();
      for (let i = 0; i < pylonMatrices.length; i++) {
        pylonMatrices[i].decompose(pPos, pQuat, pScale);
        dummy.position.copy(pPos);
        dummy.quaternion.copy(pQuat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        padInst.setMatrixAt(i, dummy.matrix);
      }
      padInst.instanceMatrix.needsUpdate = true;
      this.staticBatches.push(new StaticVisibility(padInst, 90, this.mobilePerf ? 300 : 480));
      this.group.add(padInst);
    }

    this.updateCabins(0, 0);
  }

  private buildWindFlag(x: number, y: number, z: number, colorHex: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 5.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.4, metalness: 0.7 })
    );
    pole.position.y = 2.6;
    pole.castShadow = true;

    const flagGeo = new THREE.PlaneGeometry(1.15, 2.8, 4, 8);
    flagGeo.translate(0.6, 3.6, 0);
    const flagMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.flagUniforms.uTime,
        uColor: { value: new THREE.Color(colorHex) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float flutter = sin(uTime * 5.8 + p.y * 2.2 + p.x * 3.5) * 0.18 * uv.x;
          p.z += flutter;
          p.x -= abs(flutter) * 0.15;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          // Crisp alpine white stripe detail on red/black feather banner
          float stripe = step(0.42, vUv.y) * step(vUv.y, 0.56);
          vec3 col = mix(uColor, vec3(0.96, 0.97, 0.99), stripe * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    grp.add(pole, flag);
    this.group.add(grp);
  }

  private buildCannonSnowPlumes(): void {
    if (this.snowCannonEmitters.length === 0) return;
    const perCannon = 12;
    const total = Math.min(240, this.snowCannonEmitters.length * perCannon);
    const pos = new Float32Array(total * 3);
    const seeds = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      seeds[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = createSoftDiscTexture('rgba(255,255,255,0.65)', 'rgba(225,238,255,0.22)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 6.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
    this.cannonMistGeo = geo;
    this.cannonMistPos = pos;
    this.cannonMistSeeds = seeds;
  }

  private isPointNearTrailOrLift(
    x: number,
    z: number,
    trails: TrailData[],
    lifts: LiftData[],
    extraTrailPad = 14.0
  ): boolean {
    for (let t = 0; t < trails.length; t++) {
      const tr = trails[t];
      const rad = Math.max(22, tr.width * 0.58) + extraTrailPad;
      const r2 = rad * rad;
      const pts = tr.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0];
        const az = pts[i][2];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][2];
        const abx = bx - ax;
        const abz = bz - az;
        const len2 = abx * abx + abz * abz;
        const u = len2 > 0.01 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
        const dx = x - (ax + abx * u);
        const dz = z - (az + abz * u);
        if (dx * dx + dz * dz < r2) return true;
      }
    }
    for (let l = 0; l < lifts.length; l++) {
      const pyl = lifts[l].pylons;
      const r2 = 16 * 16;
      for (let i = 0; i < pyl.length - 1; i++) {
        const ax = pyl[i][0];
        const az = pyl[i][2];
        const bx = pyl[i + 1][0];
        const bz = pyl[i + 1][2];
        const abx = bx - ax;
        const abz = bz - az;
        const len2 = abx * abx + abz * abz;
        const u = len2 > 0.01 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
        const dx = x - (ax + abx * u);
        const dz = z - (az + abz * u);
        if (dx * dx + dz * dz < r2) return true;
      }
    }
    return false;
  }

  private buildLandmarks(
    resort: ResortData,
    summitGltf: THREE.Group,
    baseGltf: THREE.Group,
    chaletGltf: THREE.Group,
    snowcatGltf: THREE.Group,
    jumpTowerGltf: THREE.Group
  ): [number, number][] {
    const placedChalets: [number, number][] = [];

    // Park clear of the whole building, including steps and porches.
    const parkSnowcat = (x:number,z:number,yaw:number) => {
      for (const distance of [0,6,11,16,22]) {
        for (let i=0;i<(distance ? 12 : 1);i++) {
          const cx=x+distance*Math.sin(i*Math.PI/6), cz=z+distance*Math.cos(i*Math.PI/6);
          if (this.isPointNearTrailOrLift(cx,cz,resort.trails,resort.lifts,4)) continue;
          const y=this.terrain.getBaseHeight(cx,cz);
          const shape=new Footprint('cat',cx,cz,yaw,2.4,3.75,y+3.8);
          if (this.collisions.structures.some(box=>box.overlaps(shape,1.5))) continue;
          if (this.terrain.getSlopeDeg(cx,cz)>15) continue;
          const cat=snowcatGltf.clone(true);
          cat.position.set(cx,y,cz);
          cat.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),this.terrain.getNormal(cx,cz));
          cat.rotateY(yaw);
          cat.traverse(c=>{ if(c instanceof THREE.Mesh) c.castShadow=c.receiveShadow=true; });
          this.group.add(cat);
          this.collisions.addBox('snowcat-'+cx,cx,cz,yaw,2.4,3.75,y+3.82);
          return;
        }
      }
    };

    const spawnChaletVillage = (centerX: number, centerZ: number, offsets: [number, number, number][]) => {
      for (const [ox, oz, yaw] of offsets) {
        const cx = centerX + ox;
        const cz = centerZ + oz;
        if (this.isPointNearTrailOrLift(cx, cz, resort.trails, resort.lifts, 10.0)) continue;
        const plot = new Footprint('chalet',cx+3.5*Math.sin(yaw),cz+3.5*Math.cos(yaw),yaw,7.3,10.7,Infinity);
        if (this.collisions.structures.some(box => box.overlaps(plot,1.2))) continue;
        const cy = foundation(this.terrain, cx, cz, yaw, 6, 7.6);
        const ch = chaletGltf.clone(true);
        ch.position.set(cx, cy, cz);
        ch.rotation.y = yaw;
        ch.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(ch);
        this.collisions.addLodge(ch,12,8);
        placedChalets.push([cx, cz]);
      }
    };

    // Preserve the relative offsets used by the custom summit plaza.
    const isJiangjunshan = resort.resort.name.includes('将军山');
    const findSafeLodgeSpot = (prefX: number, prefZ: number, minClearance: number): [number, number] => {
      if ((isJiangjunshan || this.terrain.getSlopeDeg(prefX, prefZ) < 10) && !this.isPointNearTrailOrLift(prefX, prefZ, resort.trails, resort.lifts, minClearance)) {
        return [prefX, prefZ];
      }
      const half = Math.max(1500, this.terrain.meta.worldSize * 0.46);
      let bestSpot: [number, number] = [prefX + minClearance + 22, prefZ - minClearance - 18];
      let bestSlope = 999;
      for (const dist of [34, 48, 64, 82, 104]) {
        let foundInRing = false;
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2 + 0.35;
          const tx = THREE.MathUtils.clamp(prefX + Math.cos(ang) * dist, -half, half);
          const tz = THREE.MathUtils.clamp(prefZ + Math.sin(ang) * dist, -half, half);
          if (this.isPointNearTrailOrLift(tx, tz, resort.trails, resort.lifts, minClearance)) continue;
          const sl = this.terrain.getSlopeDeg(tx, tz);
          if (sl < bestSlope) {
            bestSlope = sl;
            bestSpot = [tx, tz];
            foundInRing = true;
          }
        }
        if (foundInRing && bestSlope < (isJiangjunshan ? 24 : 8)) break;
      }
      return bestSpot;
    };

    if (isJiangjunshan) {
      this.jjLandmarks = new JiangjunshanLandmarks(this.terrain, this.collisions, this.architecture, summitGltf, baseGltf, this.mobilePerf);
      const jjOccupied = this.jjLandmarks.build(
        resort,
        (x, z, pad) => !this.isPointNearTrailOrLift(x, z, resort.trails, resort.lifts, pad),
        findSafeLodgeSpot
      );
      this.group.add(this.jjLandmarks.group);
      for (const spot of jjOccupied) {
        placedChalets.push(spot);
      }
    }

    for (const lm of resort.landmarks) {
      if (isJiangjunshan && (lm.kind === 'summit_lodge' || lm.kind === 'base_lodge')) {
        // Handled by photo-accurate JiangjunshanLandmarks (光明顶 4-building plaza, A区雪具大厅+起源地博物馆+热气球, B区露台玻璃大厅!)
        continue;
      }
      if (lm.kind === 'summit_lodge') {
        // Position summit lounge cleanly on a safe panoramic terrace beside summit runs (never blocking trail starts!)
        const [lodgeX, lodgeZ] = findSafeLodgeSpot(lm.pos[0] - 8.5, lm.pos[2] - 26.0, 16.5);
        const lodge = summitGltf.clone(true);
        const ly = foundation(this.terrain, lodgeX, lodgeZ, .25, 15, 9.65);
        lodge.position.set(lodgeX, ly, lodgeZ);
        lodge.rotation.y = 0.25;
        lodge.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(lodge);
        placedChalets.push([lodgeX, lodgeZ]);
        this.collisions.addLodge(lodge,30,12);

        spawnChaletVillage(lodgeX, lodgeZ, [[-28, -22, 0.55]]);

        parkSnowcat(lodgeX-24,lodgeZ+12,-.7);
        this.buildWindFlag(lodgeX - 18, this.terrain.getBaseHeight(lodgeX - 18, lodgeZ - 11), lodgeZ - 11, 0xe63b2e);
        this.buildWindFlag(lodgeX - 18, this.terrain.getBaseHeight(lodgeX - 18, lodgeZ + 11), lodgeZ + 11, 0x161c26);
      } else if (lm.kind === 'base_lodge') {
        const [baseX, baseZ] = findSafeLodgeSpot(lm.pos[0], lm.pos[2], 26.0);
        const lodge = baseGltf.clone(true);
        const mainYaw = lm.id === 'base_a' ? 0.35 : -0.8;
        const ly = foundation(this.terrain, baseX, baseZ, mainYaw, 21.5, 12.5);
        lodge.position.set(baseX, ly, baseZ);
        lodge.rotation.y = mainYaw;
        lodge.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(lodge);
        placedChalets.push([baseX, baseZ], [baseX-9, baseZ], [baseX+9, baseZ]);
        this.collisions.addLodge(lodge,43,18);

        // Surrounding Alpine Resort Village Chalets (Ski School, Rental Center, Cafe, VIP Lounge)
        spawnChaletVillage(baseX, baseZ, [
          [-46, 14, mainYaw + 0.32],
          [46, 16, mainYaw - 0.35],
          [-38, -24, mainYaw + 0.15],
          [42, -22, mainYaw - 0.20],
        ]);

        for (const [ox, oz, cyaw] of [
          [34, 18, mainYaw + 0.6],
          [-34, 20, mainYaw - 0.5],
        ] as [number, number, number][]) {
          parkSnowcat(baseX+ox,baseZ+oz,cyaw);
        }

        for (const fxOff of [-26, -18, 18, 26]) {
          const fx = baseX + fxOff;
          const fz = baseZ + 18;
          if (this.isPointNearTrailOrLift(fx, fz, resort.trails, resort.lifts, 3.5)) continue;
          this.buildWindFlag(fx, this.terrain.getBaseHeight(fx, fz), fz, fxOff % 16 === 0 ? 0x161c26 : 0xe63b2e);
        }
      } else if (lm.id.includes('sayram') || lm.name.includes('赛里木湖')) {
        // Authentic 2073m Frozen Sapphire Sayram Lake ("大西洋最后一滴眼泪 · 蓝冰湖面") stretching across the NW basin!
        const lakeElevY = 2073.5 - this.terrain.meta.baseElev;
        const lakeGeo = new THREE.PlaneGeometry(13500, 11500, 1, 1);
        lakeGeo.rotateX(-Math.PI / 2);
        const lakeMat = new THREE.ShaderMaterial({
          uniforms: {
            uSunColor: this.terrain.shaderUniforms.uSunColor,
          },
          vertexShader: `
            varying vec3 vWPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uSunColor;
            varying vec3 vWPos;
            void main() {
              float dShore = smoothstep(-2100.0, -3400.0, vWPos.x) * smoothstep(-1350.0, -2450.0, vWPos.z);
              float dOuter = 1.0 - smoothstep(4200.0, 6600.0, length(vWPos.xz - vec2(-6800.0, -5600.0)));
              float alpha = dShore * dOuter * 0.94;
              if (alpha < 0.01) discard;
              float wave = sin(vWPos.x * 0.0045 + cos(vWPos.z * 0.0038) * 2.2) * 0.5 + 0.5;
              float crack = pow(max(1.0 - abs(sin(vWPos.x * 0.012 + wave * 2.4) * cos(vWPos.z * 0.011 - wave * 1.9)), 0.0), 18.0);
              vec3 deepSapphire = vec3(0.04, 0.19, 0.42);
              vec3 glacierCyan = vec3(0.18, 0.48, 0.78);
              vec3 iceCol = mix(deepSapphire, glacierCyan, wave * 0.65 + 0.2) + vec3(0.75, 0.88, 0.98) * crack * 0.42;
              iceCol += uSunColor * 0.10;
              gl_FragColor = vec4(iceCol, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
        });
        const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
        lakeMesh.position.set(-7200, lakeElevY, -5800);
        lakeMesh.renderOrder = -1;
        this.group.add(lakeMesh);
      }
    }

    // Place bespoke high-detail GLB alpine chalets at real OSM hotel/facility landmarks near ski slopes
    // so ski-in/ski-out resort villages (e.g. Niseko Hirafu, Hakuba, Nozawa, Chongli) feature detailed timber lodges!
    let extraChaletsPlaced = 0;
    for (const lm of resort.landmarks) {
      if (extraChaletsPlaced >= 8) break;
      if (lm.kind !== 'hotel' && lm.kind !== 'facility') continue;
      if (placedChalets.some(([px, pz]) => Math.hypot(px - lm.pos[0], pz - lm.pos[2]) < 26)) continue;
      const [cx, cz] = findSafeLodgeSpot(lm.pos[0], lm.pos[2], 14.0);
      if (placedChalets.some(([px, pz]) => Math.hypot(px - cx, pz - cz) < 22)) continue;
      const yaw = ((extraChaletsPlaced * 1.13) % (Math.PI * 2)) - Math.PI;
      const plot = new Footprint('chalet', cx + 3.5 * Math.sin(yaw), cz + 3.5 * Math.cos(yaw), yaw, 7.3, 10.7, Infinity);
      if (this.collisions.structures.some((box) => box.overlaps(plot, 3))) continue;
      const ch = chaletGltf.clone(true);
      const cy = foundation(this.terrain, cx, cz, yaw, 7.3, 10.7);
      ch.position.set(cx, cy, cz);
      ch.rotation.y = yaw;
      ch.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.group.add(ch);
      placedChalets.push([cx, cz]);
      this.collisions.addLodge(ch, 16, 12);
      extraChaletsPlaced++;
    }

    // Elevated Olympic Ski Jump Towers (K95 / K70 / K37 / K18) are now built as 100% rideable architectural structures in SkiJumpSystem!
    void jumpTowerGltf;

    return placedChalets;
  }

  /**
   * Authentic Japanese Snow Monsters ("树冰 / Juhyo") for Zao Onsen & Shiga Kogen high-elevation slopes.
   * Built as a single GPU-instanced sculpted wind-swept rime-ice monolith geometry (1 draw call!).
   */
  private buildSnowMonsters(resort: ResortData): void {
    const rName = resort.resort?.name ?? '';
    const isZao = rName.includes('藏王');
    const isShiga = rName.includes('志贺');
    if (!isZao && !isShiga) return;

    const minElev = isZao ? 1320 : 1740;
    const baseElev = this.terrain.meta.baseElev;
    const maxCount = this.mobilePerf ? 280 : 520;

    // Sculpt a wind-swept organic rime-ice monolith ("Juhyo" snow monster) leaning slightly SE downwind
    const parts: THREE.BufferGeometry[] = [];
    const tiers: [number, number, number, number, number][] = [
      // [y, rx, ry, rz, leanX]
      [1.1, 1.55, 1.35, 1.45, 0.0],
      [2.6, 1.38, 1.45, 1.28, 0.22],
      [4.2, 1.15, 1.35, 1.05, 0.52],
      [5.6, 0.85, 1.10, 0.80, 0.84],
      [6.7, 0.52, 0.78, 0.50, 1.12],
      // Asymmetric wind-crust side shoulder lobes (classic shrimp-tail rime growth!)
      [2.9, 0.92, 0.85, 0.85, -0.78],
      [4.5, 0.72, 0.78, 0.68, -0.42],
    ];
    for (const [ty, rx, ry, rz, lx] of tiers) {
      const g = new THREE.IcosahedronGeometry(1.0, 1);
      const pos = g.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const jitter = 0.86 + 0.24 * Math.sin(vx * 4.3 + ty * 1.9 + vz * 3.7);
        pos.setXYZ(i, vx * rx * jitter + lx, vy * ry * jitter + ty, vz * rz * jitter);
        // Bright frosted ice-white top, cool glacier-blue shadowed base
        const hNorm = Math.min(1, Math.max(0, (vy * ry + ty) / 7.5));
        colors[i * 3] = 0.84 + 0.15 * hNorm;
        colors[i * 3 + 1] = 0.90 + 0.09 * hNorm;
        colors[i * 3 + 2] = 0.97 + 0.03 * hNorm;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
    const juhyoGeo = mergeGeometries(parts);
    const juhyoMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.02,
    });

    const matrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let seed = 884217;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Place Snow Monster groves flanking high-altitude ski runs cleanly outside the groomed ribbon!
    for (const tr of resort.trails) {
      if (matrices.length >= maxCount) break;
      if (tr.startElevation < minElev) continue;
      for (let i = 0; i < tr.points.length; i += 2) {
        if (matrices.length >= maxCount) break;
        const pt = tr.points[i];
        const absElev = pt[1] + baseElev;
        if (absElev < minElev) continue;
        const next = tr.points[Math.min(tr.points.length - 1, i + 1)];
        const prev = tr.points[Math.max(0, i - 1)];
        const tx = next[0] - prev[0];
        const tz = next[2] - prev[2];
        const len = Math.hypot(tx, tz) || 1;
        const sx = -tz / len;
        const sz = tx / len;
        const halfW = Math.max(14, tr.width * 0.54);

        for (const side of [-1, 1]) {
          // 2 depth layers of Juhyo monoliths on each side of the ridge trail
          for (let layer = 0; layer < 2; layer++) {
            if (matrices.length >= maxCount) break;
            const dist = halfW + 7.5 + layer * 13.5 + rand() * 9.0;
            const mx = pt[0] + side * sx * dist + (rand() - 0.5) * 8.0;
            const mz = pt[2] + side * sz * dist + (rand() - 0.5) * 8.0;
            if (this.isPointNearTrailOrLift(mx, mz, resort.trails, resort.lifts, 4.5)) continue;
            const my = this.terrain.getBaseHeight(mx, mz);
            if (my + baseElev < minElev - 15) continue;
            const sc = 0.68 + rand() * 0.65;
            dummy.position.set(mx, my - 0.35, mz);
            // Prevailing NW Siberian winter wind sculpts all Snow Monsters in a coherent directional lean!
            dummy.rotation.set((rand() - 0.5) * 0.08, -0.55 + (rand() - 0.5) * 0.45, (rand() - 0.5) * 0.08);
            dummy.scale.set(sc * (0.88 + rand() * 0.25), sc * (0.92 + rand() * 0.35), sc * (0.88 + rand() * 0.25));
            dummy.updateMatrix();
            matrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(juhyoGeo, juhyoMat, matrices.length);
    inst.castShadow = !this.mobilePerf;
    inst.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.staticBatches.push(new StaticVisibility(inst, 180, this.mobilePerf ? 820 : 1450));
    this.group.add(inst);
  }

  /**
   * Iconic signature architectural landmarks for flagship Japan & China resorts:
   * - Hoshino Resorts Tomamu: "The Tower" twin 36-story modernist ski towers
   * - Appi Kogen: Sunlit yellow-white landmark resort hotel tower
   * - Chongli Yunding (Secret Garden): "金花阁" octagonal golden-eaved summit pavilion
   * - Chongli Snow Ruyi: 2022 Winter Olympics "雪如意" circular crown & sweeping S-curve ski jump silhouette
   */
  private buildSignatureResortLandmarks(resort: ResortData): void {
    const rName = resort.resort?.name ?? '';
    const baseLm = resort.landmarks.find((l) => l.kind === 'base_lodge');
    const summitLm = resort.landmarks.find((l) => l.kind === 'summit_lodge');

    // 1. Hoshino Tomamu — "The Tower" Twin 36-Story Iconic Ski Towers
    if (rName.includes('TOMAMU') && baseLm) {
      const facadeCanvas = document.createElement('canvas');
      facadeCanvas.width = 256;
      facadeCanvas.height = 512;
      const ctx = facadeCanvas.getContext('2d')!;
      ctx.fillStyle = '#e8ecf0';
      ctx.fillRect(0, 0, 256, 512);
      // Tomamu The Tower's famous pixelated green/ochre/rust-orange winter color mosaic!
      const palette = ['#f1f5f9', '#e2e8f0', '#cbd5e1', '#15803d', '#166534', '#d97706', '#c2410c', '#92400e', '#f59e0b'];
      for (let row = 0; row < 32; row++) {
        for (let col = 0; col < 16; col++) {
          const h = ((row * 37 + col * 73) % 100);
          ctx.fillStyle = h < 54 ? palette[h % 3] : palette[3 + (h % 6)];
          ctx.fillRect(col * 16 + 1, row * 16 + 2, 14, 10);
          // Warm lit hotel windows on lower/mid floors
          if (h % 7 === 0) {
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(col * 16 + 3, row * 16 + 4, 10, 6);
          }
        }
      }
      const towerTex = new THREE.CanvasTexture(facadeCanvas);
      towerTex.colorSpace = THREE.SRGBColorSpace;
      const towerMat = new THREE.MeshStandardMaterial({ map: towerTex, roughness: 0.55, metalness: 0.12 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.82 });

      const grp = new THREE.Group();
      for (const [ox, oz, h, yaw] of [
        [72, 46, 98, 0.28],
        [106, 22, 108, -0.32],
      ] as [number, number, number, number][]) {
        const tx = baseLm.pos[0] + ox;
        const tz = baseLm.pos[2] + oz;
        const ty = this.terrain.getBaseHeight(tx, tz) - 2.0;
        const body = new THREE.Mesh(new THREE.BoxGeometry(24, h, 14), towerMat);
        body.position.set(tx, ty + h * 0.5, tz);
        body.rotation.y = yaw;
        body.castShadow = !this.mobilePerf;
        body.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(24.6, 2.2, 14.6), roofMat);
        cap.position.set(tx, ty + h + 1.1, tz);
        cap.rotation.y = yaw;
        grp.add(body, cap);
        this.collisions.addBox(`tomamu-tower-${ox}`, tx, tz, yaw, 13, 8, ty + h);
      }
      this.group.add(grp);
    }

    // 2. Appi Kogen — Iconic Yellow-White Landmark Resort Hotel Tower
    if (rName.includes('安比') && baseLm) {
      const tx = baseLm.pos[0] + 68;
      const tz = baseLm.pos[2] + 38;
      const ty = this.terrain.getBaseHeight(tx, tz) - 2.0;
      const grp = new THREE.Group();
      const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.52, metalness: 0.08 });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(26, 68, 16), yellowMat);
      tower.position.set(tx, ty + 34, tz);
      tower.rotation.y = 0.2;
      tower.castShadow = !this.mobilePerf;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(44, 22, 18), creamMat);
      wing.position.set(tx - 18, ty + 11, tz + 10);
      wing.rotation.y = 0.2;
      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(27, 2.4, 17), creamMat);
      snowCap.position.set(tx, ty + 69.2, tz);
      snowCap.rotation.y = 0.2;
      grp.add(tower, wing, snowCap);
      this.group.add(grp);
    }

    // 3. Chongli Yunding (密苑云顶) — Iconic "金花阁" Octagonal Golden-Eaved Summit Pavilion (2100m)
    if (rName.includes('云顶') && summitLm) {
      const px = summitLm.pos[0] + 24;
      const pz = summitLm.pos[2] + 18;
      const py = this.terrain.getBaseHeight(px, pz) - 0.8;
      const grp = new THREE.Group();
      grp.position.set(px, py, pz);
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.78 });
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.62 });
      const goldRoofMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.36, metalness: 0.42 });
      const snowTrimMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 14.0, 3.2, 8), stoneMat);
      plinth.position.y = 1.6;
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.2, 6.4, 8), timberMat);
      tier1.position.y = 6.4;
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(13.6, 3.8, 8), goldRoofMat);
      roof1.position.y = 11.2;
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.0, 5.2, 8), timberMat);
      tier2.position.y = 14.2;
      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(10.2, 4.4, 8), goldRoofMat);
      roof2.position.y = 18.6;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), goldRoofMat);
      finial.position.y = 21.4;
      const snowRim = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.55, 6, 8), snowTrimMat);
      snowRim.rotation.x = Math.PI / 2;
      snowRim.position.y = 10.1;
      grp.add(plinth, tier1, roof1, tier2, roof2, finial, snowRim);
      grp.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = !this.mobilePerf;
          c.receiveShadow = true;
        }
      });
      this.group.add(grp);
      this.collisions.addBox('yunding-jinhuage', px, pz, 0, 14, 14, py + 22);
    }

    // 4. Chongli Snow Ruyi (雪如意) — Iconic 2022 Olympic National Ski Jumping Center "Ruyi Ring" Silhouette
    if (rName.includes('雪如意') && summitLm) {
      const px = summitLm.pos[0] + 45;
      const pz = summitLm.pos[2] - 32;
      const py = this.terrain.getBaseHeight(px, pz) - 1.0;
      const grp = new THREE.Group();
      grp.position.set(px, py, pz);
      grp.rotation.y = 0.45;
      const whiteSteel = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.32 });
      const glassBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.55 });
      const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, 26, 10), whiteSteel);
      pillarL.position.set(-10, 13, 0);
      const pillarR = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, 26, 10), whiteSteel);
      pillarR.position.set(10, 13, 0);
      // Iconic horizontal circular "Ruyi Top Ring" cantilevered above the ridge!
      const ring = new THREE.Mesh(new THREE.TorusGeometry(19, 3.2, 12, 32), whiteSteel);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 27, 4);
      const glassRing = new THREE.Mesh(new THREE.TorusGeometry(19, 1.4, 8, 32), glassBlue);
      glassRing.rotation.x = Math.PI / 2;
      glassRing.position.set(0, 27, 4);
      // Sweeping inrun ski-jump ramp descending along the mountain
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 58), whiteSteel);
      ramp.position.set(0, 14, 34);
      ramp.rotation.x = 0.48;
      grp.add(pillarL, pillarR, ring, glassRing, ramp);
      this.group.add(grp);
    }
  }

  private buildForest(
    spruceScene: THREE.Group,
    firScene: THREE.Group,
    trails: TrailData[],
    lifts: LiftData[],
    landmarks: ResortData['landmarks'],
    chaletZones: [number, number][],
    city: CityData
  ): void {
    if ((this.terrain.meta.forestDensity ?? 1.0) <= 0.01) return;
    const mappedForest = trails.some(t => t.osmWays);
    const treelineMin = this.terrain.meta.treelineMinElev ?? 900;
    const treelineMax = this.terrain.meta.treelineMaxElev ?? 1275;

    const sprucePrims = modelParts(spruceScene);
    const firPrims = modelParts(firScene);
    if (sprucePrims.length === 0) return;

    // Build fast 2D spatial segment grid (48m cells) for 100% MATHEMATICAL ZERO-TREES-ON-TRAILS & LIFTS!
    interface Seg {
      ax: number;
      az: number;
      bx: number;
      bz: number;
      r2: number;
    }
    const cellSize = 48;
    const segGrid = new Map<string, Seg[]>();
    const addSeg = (ax: number, az: number, bx: number, bz: number, radius: number) => {
      const seg: Seg = { ax, az, bx, bz, r2: radius * radius };
      const minCx = Math.floor((Math.min(ax, bx) - radius) / cellSize);
      const maxCx = Math.floor((Math.max(ax, bx) + radius) / cellSize);
      const minCz = Math.floor((Math.min(az, bz) - radius) / cellSize);
      const maxCz = Math.floor((Math.max(az, bz) + radius) / cellSize);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = `${cx},${cz}`;
          let arr = segGrid.get(key);
          if (!arr) {
            arr = [];
            segGrid.set(key, arr);
          }
          arr.push(seg);
        }
      }
    };

    // Index EVERY 10m spline sample of ALL 32 ski trails (using exact CatmullRomCurve3 matching B-net fences + 14m buffer!)
    for (const tr of trails) {
      if (tr.points.length < 2) continue;
      const halfFenceW = Math.min(26, Math.max(15, tr.width * 0.48));
      const clearRadius = mappedForest ? Math.max(halfFenceW,tr.width*.5)+8 : Math.max(halfFenceW + 14.0, tr.width * 0.68 + 12.0);
      const curvePts = tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(curvePts);
      const steps = Math.max(12, Math.floor(tr.length / 10.0));
      let prev = curve.getPointAt(0);
      for (let s = 1; s <= steps; s++) {
        const cur = curve.getPointAt(s / steps);
        addSeg(prev.x, prev.z, cur.x, cur.z, clearRadius);
        prev = cur;
      }
    }
    // Index ALL 15 lift cable corridors so trees NEVER clip through moving gondolas/chairlifts!
    for (const lf of lifts) {
      for (let i = 0; i < lf.pylons.length - 1; i++) {
        addSeg(lf.pylons[i][0], lf.pylons[i][2], lf.pylons[i + 1][0], lf.pylons[i + 1][2], 14.5);
      }
    }

    const spruceTransforms: THREE.Matrix4[] = [];
    const firTransforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let seed = 133791;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isClearForTree = (tx: number, tz: number, street = false): boolean => {
      if (this.collisions.inBuilding(tx,tz,4)) return false;
      if (this.park.isNearFeature(tx, tz, 11.0)) return false;

      // 1. Exact geometric exclusion against ALL ski runs & lift corridors!
      const gcx = Math.floor(tx / cellSize);
      const gcz = Math.floor(tz / cellSize);
      const segs = segGrid.get(`${gcx},${gcz}`);
      if (segs) {
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          const abx = s.bx - s.ax;
          const abz = s.bz - s.az;
          const len2 = abx * abx + abz * abz;
          const u = len2 > 0.01 ? THREE.MathUtils.clamp(((tx - s.ax) * abx + (tz - s.az) * abz) / len2, 0, 1) : 0;
          const dx = tx - (s.ax + abx * u);
          const dz = tz - (s.az + abz * u);
          if (dx * dx + dz * dz < s.r2) return false;
        }
      }

      if (this.jilin && landmarks.some(lm => lm.kind === 'facility' &&
          Math.hypot(tx-lm.pos[0],tz-lm.pos[2]) < 23)) return false;
      // 2. Keep resort ski halls & alpine village chalets clear!
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.kind === 'city' || lm.kind === 'peak' || lm.kind === 'hotel' || lm.kind === 'facility') continue;
        if (Math.hypot(tx - lm.pos[0], tz - lm.pos[2]) < 58) return false;
      }
      for (let i = 0; i < chaletZones.length; i++) {
        if (Math.hypot(tx - chaletZones[i][0], tz - chaletZones[i][1]) < 20) return false;
      }

      // 3. Also check terrain splat piste & urban/river masks
      // WorldCover marks the forest edge. Keep clear of buildings, the lift
      // corridor and the full piste plus a buffer at every planted site.
      if(mappedForest){
        const [piste,rock,forest,urban]=this.terrain.sampleSplat(tx,tz);
        return piste<.08 && rock<.54 && forest>.28 && urban<.1;
      }
      const offsets = [
        [0, 0],
        [18, 0],
        [-18, 0],
        [0, 18],
        [0, -18],
      ];
      for (const [ox, oz] of offsets) {
        const [piste, , , urban] = this.terrain.sampleSplat(tx + ox, tz + oz);
        if (piste > 0.02 || urban > (street ? .74 : .06)) return false;
      }
      return true;
    };

    const treeCells = new Map<string, [number, number][]>();
    const canPlaceTree = (tx: number, tz: number, street = false): boolean => {
      if (!isClearForTree(tx, tz, street)) return false;
      const cx = Math.floor(tx / 8);
      const cz = Math.floor(tz / 8);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = treeCells.get(`${cx + dx},${cz + dz}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const ddx = list[i][0] - tx;
            const ddz = list[i][1] - tz;
            if (ddx * ddx + ddz * ddz < 49) return false;
          }
        }
      }
      const k = `${cx},${cz}`;
      let list = treeCells.get(k);
      if (!list) {
        list = [];
        treeCells.set(k, list);
      }
      list.push([tx, tz]);
      return true;
    };

    const pushTreeInstance = (tx: number, ty: number, tz: number) => {
      this.collisions.addCircle(tx, tz, 0.72, 'tree');
      const s = (mappedForest ? .94 : .67) + rand() * 1.17;
      dummy.position.set(tx, ty - 0.85, tz);
      dummy.rotation.set((rand() - 0.5) * 0.07, rand() * Math.PI * 2, (rand() - 0.5) * 0.07);
      dummy.scale.set(s * (.71 + rand()*.55), s, s * (.79 + rand()*.49));
      dummy.updateMatrix();
      if (firPrims.length > 0 && rand() < 0.38) {
        firTransforms.push(dummy.matrix.clone());
      } else {
        spruceTransforms.push(dummy.matrix.clone());
      }
    };

    for (const tr of trails) {
      if (tr.pisteType !== 'downhill' || tr.points.length < 4) continue;
      const step = mappedForest ? 1 : tr.featured ? 2 : 4;
      for (let i = 1; i < tr.points.length - 1; i += step) {
        const p = tr.points[i];
        const next = tr.points[i + 1];
        const dx = next[0] - p[0];
        const dz = next[2] - p[2];
        const len = Math.max(1, Math.hypot(dx, dz));
        const sideX = -dz / len;
        const sideZ = dx / len;
        for (const dir of [-1, 1]) {
          if (rand() > (mappedForest ? (this.mobilePerf && !tr.featured ? .36 : .86) : .65)) continue;
          const dist = mappedForest ? Math.max(15,tr.width*.5) + 10 + rand()*18 :
            Math.max(25, tr.width * 0.65) + 16 + rand() * 38;
          const tx = p[0] + sideX * dist * dir + (rand() - 0.5) * 12;
          const tz = p[2] + sideZ * dist * dir + (rand() - 0.5) * 12;
          const [, rock] = this.terrain.sampleSplat(tx, tz);
          if (rock > 0.58 || !canPlaceTree(tx, tz)) continue;
          const ty = this.terrain.getBaseHeight(tx, tz);
          const realElev = ty + this.terrain.meta.baseElev;
          if (realElev > treelineMax || realElev < treelineMin) continue;
          pushTreeInstance(tx, ty, tz);
        }
      }
    }

    // Compute active ski area bounds dynamically so forest concentrates around every resort's real pistes!
    let tMinX = Infinity, tMaxX = -Infinity, tMinZ = Infinity, tMaxZ = -Infinity;
    for (const tr of trails) {
      for (const p of tr.points) {
        if (p[0] < tMinX) tMinX = p[0];
        if (p[0] > tMaxX) tMaxX = p[0];
        if (p[2] < tMinZ) tMinZ = p[2];
        if (p[2] > tMaxZ) tMaxZ = p[2];
      }
    }
    if (!Number.isFinite(tMinX)) {
      tMinX = -1200; tMaxX = 2400; tMinZ = -2400; tMaxZ = 2400;
    }
    const padF = 650;
    const fSpanX = Math.max(1200, tMaxX - tMinX + padF * 2);
    const fSpanZ = Math.max(1200, tMaxZ - tMinZ + padF * 2);
    const baseTreeBudget = mappedForest ? (this.mobilePerf ? 3300 : 9200) : this.mobilePerf ? 1680 : 5600;
    const targetTrees = Math.round(baseTreeBudget * Math.min(1.25, this.terrain.meta.forestDensity ?? 1.0));

    let attempts = 0;
    while (spruceTransforms.length + firTransforms.length < targetTrees && attempts < 80000) {
      attempts++;
      let x: number;
      let z: number;
      if (spruceTransforms.length + firTransforms.length < targetTrees * 0.72) {
        x = tMinX - padF + rand() * fSpanX;
        z = tMinZ - padF + rand() * fSpanZ;
      } else {
        const half = this.terrain.meta.worldSize * 0.47;
        x = (rand() * 2 - 1) * half;
        z = (rand() * 2 - 1) * half;
      }

      const [, rock, forest] = this.terrain.sampleSplat(x, z);
      if (rock > 0.52 || forest < 0.1 || rand() > forest * 1.45 || !canPlaceTree(x, z)) continue;

      const y = this.terrain.getBaseHeight(x, z);
      const realElev = y + this.terrain.meta.baseElev;
      if (realElev > treelineMax || realElev < treelineMin) continue;
      pushTreeInstance(x, y, z);
    }

    // Break up the uniform evergreen outline along the lower slopes.
    // Reuse existing tree sites, including their clearances and collisions.
    const bare:THREE.Matrix4[]=[];
    let retained=0;
    for(const m of firTransforms){
      const x=m.elements[12],z=m.elements[14];
      const patch=Math.sin(x*.027+z*.011)+Math.cos(z*.064-x*.007);
      if(patch+.59*Math.sin(x+z)>.11)bare.push(m);
      else firTransforms[retained++]=m;
    }
    firTransforms.length=retained;
    const meta=this.terrain.meta;
    if(meta.originLat===47.83&&meta.originLon===88.15){
      roadsideGroves(city.roads,(x,z,scale,yaw)=>{
        const y=this.terrain.getBaseHeight(x,z);
        if(y+meta.baseElev>(meta.valleyBuildingMaxElev??985)||!canPlaceTree(x,z,true))return false;
        this.collisions.addCircle(x,z,.23*scale,'tree');
        dummy.position.set(x,y-.28,z);
        dummy.rotation.set(.021*Math.cos(z),yaw,.026*Math.sin(x));
        dummy.scale.set(scale*.93,scale,scale);
        dummy.updateMatrix();
        bare.push(dummy.matrix.clone());
        return true;
      });
    }
    const shade=this.terrain.district;
    if(shade){
      crownShade(shade,meta.worldSize,bare,10.35,2.57,.47);
      crownShade(shade,meta.worldSize,spruceTransforms,10,2.27,.78);
      crownShade(shade,meta.worldSize,firTransforms,9,2.81,.84);
    }
    if(bare.length){
      const winter=winterGrove(this.treeCoverage);
      const mixed=new InstanceDetail(this.group,[winter.close],winter.far,bare,
        this.mobilePerf?74:123,24);
      mixed.cachePlantings();
      this.forest.push(mixed);this.details.push(mixed);
    }
    for (const [prims, matrices, wide] of [
      [sprucePrims, spruceTransforms, false], [firPrims, firTransforms, true],
    ] as const) {
      if (!matrices.length) continue;
      const batch = new InstanceDetail(this.group, prims, firProxy(wide,this.treeCoverage), matrices,
        this.mobilePerf ? 105 : 165, 24);
      batch.cachePlantings();
      this.forest.push(batch);
      this.details.push(batch);
    }
  }

  /** Align the broken bands of bedrock with the contours of the hill. */
  private buildAlpineRockOutcrops(trails: TrailData[], lifts: LiftData[]): void {
    const rockMat=ledgeMaterial(this.terrain.rockRelief);
    const half = this.terrain.meta.worldSize * 0.44;
    const rng = (s: number) => {
      const v = Math.sin(s * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };

    const matricesA: THREE.Matrix4[] = [];
    const matricesB: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    let attempts = 0;
    const maxRocks = 580;
    while (matricesA.length + matricesB.length < maxRocks && attempts < 7500) {
      attempts++;
      const rx = (rng(attempts * 1.37) * 2 - 1) * half;
      const rz = (rng(attempts * 2.91) * 2 - 1) * half;
      const slope = this.terrain.getSlopeDeg(rx, rz);
      if (slope < 21.5 || slope > 62) continue;
      const splat = this.terrain.sampleSplat(rx, rz);
      // Skip groomed pistes & valley lakes/rivers
      if (splat[0] > 0.08 || splat[3] > 0.35) continue;
      if (this.isPointNearTrailOrLift(rx, rz, trails, lifts, 16.0)) continue;
      if (this.park.isNearFeature(rx, rz, 16.0)) continue;

      const ry = this.terrain.getBaseHeight(rx, rz);
      const width = 1.9 + rng(attempts*4.13)**2 * 5.2;
      const relief = .68 + rng(attempts*5.71)*1.38;
      const depth = Math.min(width*.74,1.18+rng(attempts*6.83)*1.42);
      const n = this.terrain.getNormal(rx,rz,undefined,4);
      const yaw = Math.atan2(n.x,n.z) + (rng(attempts*8.41)-.5)*.42;
      const pitch = Math.min(1.04,Math.acos(n.y))*.91;
      if (this.collisions.inBuilding(rx,rz,5)) continue;
      // Overlapping disks approximate the footprint of the three rock ribs.
      for(const t of [-.64,0,.64]) {
        const radius = Math.hypot(width*.34,depth*(t===0?.82:.61));
        this.collisions.addCircle(rx+t*width*Math.cos(yaw),rz-t*width*Math.sin(yaw),radius,'rock');
      }
      dummy.position.set(rx, ry-.24*relief, rz);
      dummy.rotation.set(pitch,yaw,0,'YXZ');
      dummy.scale.set(width, relief, depth);
      dummy.updateMatrix();
      if (attempts % 2 === 0) matricesA.push(dummy.matrix.clone());
      else matricesB.push(dummy.matrix.clone());
    }

    for (const [seed, matrices] of [[1.1, matricesA], [4.7, matricesB]] as const) {
      if (!matrices.length) continue;
      const distant = distantLedge(this.frameHeight);
      this.details.push(new InstanceDetail(this.group, [{geo:bedrock(seed,false), mat:rockMat}],
        {geo:bedrock(seed,true), mat:distant}, matrices, this.mobilePerf ? 150 : 300, 24));
    }
  }

  private buildAltayCity(city: CityData, trails: TrailData[], landmarks: ResortData['landmarks']): void {
    // Filter out OSM summit/slope building boxes that would collide with pistes or our bespoke Blender ski lodges!
    const maxBldgElev = this.terrain.meta.valleyBuildingMaxElev ?? 985;
    const surface=(x:number,z:number)=>this.terrain.getBaseHeight(x,z);
    const {originLat,originLon}=this.terrain.meta;
    const footprints=originLat===47.83&&originLon===88.15?
      altayWings(city.buildings,surface):city.buildings;
    const validBuildings = fitCity(footprints.filter((b) => {
      const [cx, cy, cz, bw,,bd,ang] = b;
      const footprint = new Footprint('city',cx,cz,-ang,bw*.5,bd*.5,cy);
      if (this.collisions.structures.some(box => box.overlaps(footprint,2))) return false;
      const realElev = cy + this.terrain.meta.baseElev;
      if (realElev > maxBldgElev) return false;
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.kind === 'city' || lm.kind === 'peak' || lm.kind === 'hotel' || lm.kind === 'facility') continue;
        if (Math.hypot(cx - lm.pos[0], cz - lm.pos[2]) < 65) return false;
      }
      for (let t = 0; t < trails.length; t++) {
        const pts = trails[t].points;
        for (let k = 0; k < pts.length; k += 2) {
          const dx = cx - pts[k][0];
          const dz = cz - pts[k][2];
          if (dx * dx + dz * dz < 42 * 42) return false;
        }
      }
      return true;
    }));

    this.architecture.reflections.set(this.collisions.structures,(x,z)=>this.terrain.getBaseHeight(x,z));
    this.terrain.district=groundWear(this.terrain.meta.worldSize,this.mobilePerf,
      {...city, buildings:validBuildings},this.collisions.structures);
    const count = validBuildings.length;
    if (count === 0) return;

    const { wallTex, emitTex } = createAltayCityFacadeTextures();

    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    bldgGeo.translate(0, 0.5, 0);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      emissiveMap: emitTex,
      emissive: new THREE.Color(0xffb45a),
      emissiveIntensity: 0.14,
      roughness: 0.72,
      metalness: 0.16,
    });
    // Each atlas repeat contains 14 by 14 rooms. Use the actual width of
    // this face and physical storey height, even on narrow side elevations.
    wallMat.onBeforeCompile = shader => {
      shader.uniforms.uTlHeight=terrainLightUniforms.uTlHeight;
      shader.vertexShader=`
        uniform sampler2D uTlHeight;
        uniform vec4 uTlBounds;
        varying float vWallHeight; varying vec3 vElevation;
        float grade(vec2 xz){
          ivec2 end=textureSize(uTlHeight,0)-1;
          vec2 p=clamp((xz-uTlBounds.xy)/uTlBounds.zw,0.,.99999)*vec2(end);
          ivec2 t=ivec2(p);
          vec2 f=fract(p);
          return mix(mix(texelFetch(uTlHeight,t,0).r,texelFetch(uTlHeight,t+ivec2(1,0),0).r,f.x),
                     mix(texelFetch(uTlHeight,t+ivec2(0,1),0).r,texelFetch(uTlHeight,t+ivec2(1),0).r,f.x),f.y);
        }
      ` + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vec3 corner=(instanceMatrix*vec4(position,1.)).xyz;
        vWallHeight=corner.y-grade(corner.xz);
        float faceWidth = abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        float floors = max(1., floor(length(instanceMatrix[1].xyz) / 3.2 + .5));
        vec2 units = vec2(max(1.,floor(faceWidth / 3.05 + .5)),floors);
        vec2 offset = mod(floor(instanceMatrix[3].xz), vec2(14.));
        // Storeys below the downhill facade do not count as upper windows.
        vElevation=vec3(uv.x*units.x,(1.-uv.y)*units.y,fract(dot(instanceMatrix[3].xz,vec2(.0173,.0311))));
        vMapUv = (uv * units + offset) / 14.;
        vEmissiveMapUv = vMapUv;`);
      shader.fragmentShader='varying float vWallHeight; varying vec3 vElevation;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          float wall=smoothstep(1.08,1.28,vWallHeight);
          vec3 stone=vec3(.118,.115,.113)*vColor.rgb;
          // Broad stair bays and coloured spandrels remain readable
          // after the individual room windows have entered their mip tail.
          float bay=vElevation.x+floor(vElevation.z*4.);
          float width=max(.04,.57*fwidth(bay));
          float column=abs(mod(bay,5.)-2.5);
          float core=1.-smoothstep(.54-width,.54+width,column);
          float top=1.-smoothstep(.25,.25+max(.09,fwidth(vElevation.y)),vElevation.y);
          float sill=smoothstep(.8,1.9,vWallHeight)*(1.-smoothstep(2.6,3.4,vWallHeight));
          float band=mix(.31,.57,vElevation.z)*core;
          diffuseColor.rgb=mix(stone,diffuseColor.rgb,wall)*(.61+.39*smoothstep(.1,2.1,vWallHeight));
          diffuseColor.rgb*=1.-min(.63,band+.28*sill+.39*top);
        `)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          totalEmissiveRadiance*=wall;
        `);
    };
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xe2eaf3, vertexColors:true,
      roughness: 0.58,
    });
    this.cityMaterial = wallMat;

    // Pack the four wall faces together. Omit the buried bottom and give the
    // snow cornice its own overhanging slab. Two draws across the whole city.
    const indices = bldgGeo.index!.array;
    bldgGeo.setIndex([...indices.slice(0, 12), ...indices.slice(24)]);
    bldgGeo.clearGroups();
    const masses=cityMasses(validBuildings,surface);
    const inst = new THREE.InstancedMesh(bldgGeo, wallMat, masses.walls.length);
    const roofs = new THREE.InstancedMesh(snowRoof(), roofMat, masses.roofs.length);
    roofs.receiveShadow = true;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    validBuildings.forEach((b, i) => {
      const [cx, cy, cz, bw, bh, bd, ang] = b;
      this.collisions.addBox('city-'+i,cx,cz,-ang,bw*.5,bd*.5,cy+bh+2.1);
    });
    const palette=[0xf7edd6,0xc6c8bc,0xc38968,0xb7bcca,0xdbb598,0x9a7370,0x809aa8,0xe9dfcf];
    masses.walls.forEach(([cx,cy,cz,bw,bh,bd,ang],i)=>{
      dummy.position.set(cx,cy,cz);
      dummy.rotation.set(0,-ang,0);
      dummy.scale.set(bw,bh,bd);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      const [x,y,z,w,h,d]=masses.roofs[i];
      dummy.position.set(x,y,z);
      dummy.scale.set(w,h,d);
      dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);
      const tone=masses.pitch[i];
      const variation=.5+.5*Math.cos(3.76*x+.31*z);
      const drift=.55+.17*Math.cos(.019*x-.027*z)+.29*variation;
      const thaw=tone>.46?(tone-.46)*1.29:0;
      col.setRGB(drift*(1.-.5*thaw),drift*(1.-.87*thaw),drift*(1.-.74*thaw));
      roofs.setColorAt(i,col);
      const shade=.58+.44*variation;
      // Painted plaster, local brick, weathered concrete and blue glass.
      const block=Math.floor((.5+.5*Math.sin(.119*cx+.048*cz))*7.999);
      col.setHex(palette[bh<2?6:block]).multiplyScalar(shade);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    inst.userData.noAO = roofs.userData.noAO = true;
    this.staticBatches.push(new StaticVisibility(inst,270),new StaticVisibility(roofs,270));
    this.group.add(inst, roofs);

    const lampPositions: number[] = [];
    for (const rd of city.roads) {
      if(rd.kind==='service')continue;
      for (let i = 0; i < rd.pts.length; i += rd.kind==='residential'?5:2) {
        const p = rd.pts[i];
        lampPositions.push(p[0], p[1] + 5.5, p[2]);
      }
    }
    if (lampPositions.length > 0) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lampPositions, 3));
      const glowTex = createSoftDiscTexture('#ffe5b4', 'rgba(255,175,70,0.45)');
      const lm = new THREE.PointsMaterial({
        color: 0xffbf66,
        map: glowTex,
        size: 14,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.nightLightsGroup.add(new THREE.Points(lg, lm));
    }
  }

  private nightConeMat: THREE.MeshBasicMaterial | null = null;
  private nightHeadMat: THREE.MeshStandardMaterial | null = null;

  private createLightConeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, 'rgba(255, 248, 224, 0.46)');
    g.addColorStop(0.28, 'rgba(255, 236, 195, 0.20)');
    g.addColorStop(0.75, 'rgba(255, 224, 170, 0.05)');
    g.addColorStop(1.0, 'rgba(255, 215, 160, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  mastShadows?:MastShadows;
  private mastDetail?:MastDetail;
  private buildNightFloodlights(trails: TrailData[]): void {
    // Jiangjunshan night skiing illuminates all primary groomed pistes & terrain parks!
    const {geometry:poleGeo,material:standMat}=paddedMast();
    const poleMat = new THREE.MeshStandardMaterial({color:0x2b3646,roughness:.48,metalness:.72});

    // Twin-bar stadium LED floodlight crossbar tilted toward the piste
    const headGeo = mergeGeometries([
      new THREE.BoxGeometry(2.27,.095,.13).translate(0,-.34,0),
      new THREE.BoxGeometry(.21,.51,.22).translate(0,-.38,-.12),
      ...[-1,1].flatMap(side=>[
        new THREE.BoxGeometry(.96,.60,.39).translate(side*.52,0,.05),
        new THREE.BoxGeometry(1.02,.064,.58).translate(side*.52,.316,.114),
        new THREE.BoxGeometry(.13,.52,.12).translate(side*1.041,-.106,0),
        new THREE.BoxGeometry(.49,.34,.20).translate(side*.52,0,-.214),
        new THREE.CylinderGeometry(.078,.078,.27,6,1,true).rotateZ(Math.PI*.5).translate(side*1.006,0,.014)
      ])
    ]);
    // The housing remains visible during daylight. Only the inset faces emit at night.
    const face = new THREE.BoxGeometry(.84, .48, .045);
    face.translate(0,0,.285);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd6e1e7, emissive: 0xfff3d7, emissiveIntensity: 0 });
    this.nightHeadMat = headMat;

    // Subtle volumetric stadium light beam cone aimed down onto the ski run (1 instanced draw call!)
    const coneGeo = new THREE.ConeGeometry(9.5, 19.0, 12, 1, true);
    coneGeo.translate(0, -9.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff0cc,
      map: this.createLightConeTexture(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.nightConeMat = coneMat;

    const poleTransforms: THREE.Matrix4[] = [];
    const headTransforms: THREE.Matrix4[] = [];
    const coneTransforms: THREE.Matrix4[] = [];
    const bulbPositions: number[] = [];
    const dummy = new THREE.Object3D();

    for (const tr of trails) {
      if (tr.grooming === 'backcountry' || tr.points.length < 4) continue;
      if (tr.pisteType !== 'downhill' && tr.pisteType !== 'snow_park') continue;
      if (!tr.featured && tr.pisteType !== 'snow_park' && tr.length < 700) continue;

      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const spacing = tr.featured || tr.pisteType === 'snow_park' ? 54 : 78;
      const count = Math.max(3, Math.floor(tr.length / spacing));
      const offset = Math.min(27, Math.max(15, tr.width * 0.50));

      for (let s = 1; s < count; s++) {
        const t = s / count;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        const fx = tan.x / fLen;
        const fz = tan.z / fLen;
        const rx = -fz;
        const rz = fx;
        const sideDir = s % 2 === 0 ? 1 : -1;

        const px = pt.x + rx * offset * sideDir;
        const pz = pt.z + rz * offset * sideDir;
        if (this.park.isNearFeature(px, pz, 8.0)) continue;
        if (this.jilin && this.collisions.structures.some(b => b.owner.startsWith('jilin-') &&
            b.contains(px,pz,b.owner==='jilin-lookout'?22:4))) continue;

        if (this.collisions.inBuilding(px,pz,1.3)) continue;
        const py = this.terrain.getBaseHeight(px,pz);
        this.collisions.addCircle(px,pz,mastRadius,'pylon');
        // Face inward toward the center of the ski piste
        const inwardYaw = Math.atan2(-rx * sideDir, -rz * sideDir);

        dummy.position.set(px, py - 0.3, pz);
        dummy.rotation.set(0, inwardYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleTransforms.push(dummy.matrix.clone());

        dummy.position.set(px, py + 14.3, pz);
        dummy.rotation.set(.68, inwardYaw, 0, 'YXZ');
        dummy.updateMatrix();
        headTransforms.push(dummy.matrix.clone());

        // Angled volumetric light cone casting down onto the groomed snow corridor
        dummy.position.set(px, py + 14.1, pz);
        dummy.rotation.set(-.76, inwardYaw, 0, 'YXZ');
        dummy.updateMatrix();
        coneTransforms.push(dummy.matrix.clone());

        bulbPositions.push(px, py + 14.3, pz);
      }
    }

    if (poleTransforms.length > 0) {
      this.mastDetail=new MastDetail(this.group,poleTransforms,headTransforms,poleGeo,standMat,headGeo,poleMat);
      const lamps = new THREE.InstancedMesh(face, headMat, headTransforms.length * 2);
      const matrix = new THREE.Matrix4();
      const cInst = new THREE.InstancedMesh(coneGeo, coneMat, coneTransforms.length);
      for (let i = 0; i < poleTransforms.length; i++) {
        lamps.setMatrixAt(i*2, matrix.makeTranslation(-.52,0,0).premultiply(headTransforms[i]));
        lamps.setMatrixAt(i*2+1, matrix.makeTranslation(.52,0,0).premultiply(headTransforms[i]));
        cInst.setMatrixAt(i, coneTransforms[i]);
      }
      cInst.instanceMatrix.needsUpdate = true;
      this.mastShadows=new MastShadows(this.terrain,bulbPositions);
      this.group.add(lamps,this.mastShadows.mesh);
      this.staticBatches.push(new StaticVisibility(lamps,120));
      this.nightLightsGroup.add(cInst);

      const haloTex = createSoftDiscTexture('#fffdf5', 'rgba(255,232,175,0.42)');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPositions, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xfff5db,
        map: haloTex,
        size: 11.5,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.nightLightsGroup.add(new THREE.Points(geo, mat));
    }
  }

  public setNightFactor(nightFactor: number): void {
    this.architecture.setNightFactor(nightFactor);
    if (this.jilin) this.jilin.glazing.emissiveIntensity = nightFactor * 2.6;
    this.jjLandmarks?.setNightFactor(nightFactor);
    if (this.cityMaterial) {
      // Keep daylight/sunset buildings clean alpine architecture; glow warm golden windows dramatically at dusk & night!
      this.cityMaterial.emissiveIntensity = 0.02 + Math.pow(nightFactor, 2.2) * 2.15;
    }
    this.nightLightsGroup.visible = nightFactor > 0.15;
    const stadiumOn = THREE.MathUtils.smoothstep(nightFactor, 0.50, 0.95);
    if (this.nightConeMat) {
      this.nightConeMat.opacity = stadiumOn * 0.22;
    }
    if (this.nightHeadMat) {
      this.nightHeadMat.emissiveIntensity = 3.2 * stadiumOn;
    }
    this.nightLightsGroup.traverse((c) => {
      if ((c as THREE.Points).isPoints) {
        ((c as THREE.Points).material as THREE.PointsMaterial).opacity = Math.min(0.98, 0.35 + nightFactor * 0.65);
      }
    });
  }

  public setForestShadowCast(enabled: boolean): void {
    for (const batch of this.forest) batch.setShadows(enabled);
  }

  public prepareView(camera: THREE.PerspectiveCamera,lightView:THREE.Frustum,height=720) {
    this.frameHeight.value=height;
    camera.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.view);
    this.architecture.reflections.focus(camera.position);
    this.mastDetail?.update(this.frustum,camera.position,height*camera.projectionMatrix.elements[5]*.5);
    this.tiles.update(camera.position, this.frustum, this.detailRange);
    for(const batch of this.staticBatches){
      batch.update(this.frustum,camera.position);
      if(!this.mobilePerf)batch.refine(this.frustum,lightView,camera.position);
    }
    for(const batch of this.stationDetails){
      batch.update(this.frustum,camera.position,this.detailRange);
      if(!this.mobilePerf)batch.refine(this.frustum,lightView,camera.position,this.tiles);
    }
    this.park.ramps?.update(this.frustum,lightView);
    this.jilin?.prepareView(camera.position);
    this.jjLandmarks?.prepareView(this.tiles,camera.position,this.frustum,lightView);
    for (const batch of this.details) batch.update(camera.position, this.frustum, this.detailRange,lightView);
    return this.frustum;
  }

  public update(dt: number, elapsed: number, runScheduledStep?: boolean, camPos?: THREE.Vector3): void {
    this.flagUniforms.uTime.value = elapsed;

    // On mobile, stagger lift cabins & cannon mist onto dedicated scheduler frames (accumulating dt for identical smooth speed)
    let stepDt = dt;
    if (this.mobilePerf) {
      this.mobileStepAcc += dt;
      if (runScheduledStep !== undefined) {
        if (!runScheduledStep) return;
      } else {
        this.mobileFrameToggle = !this.mobileFrameToggle;
        if (this.mobileFrameToggle) return;
      }
      stepDt = this.mobileStepAcc;
      this.mobileStepAcc = 0;
    }

    // Animate gentle snow-making mist drifting from yellow snow cannons
    if (this.cannonMistGeo && this.cannonMistPos && this.cannonMistSeeds && this.snowCannonEmitters.length > 0) {
      const total = this.cannonMistSeeds.length;
      const perCannon = Math.max(1, Math.floor(total / this.snowCannonEmitters.length));
      for (let i = 0; i < total; i++) {
        const em = this.snowCannonEmitters[Math.floor(i / perCannon) % this.snowCannonEmitters.length];
        const age = (elapsed * 0.42 + this.cannonMistSeeds[i]) % 1.0;
        this.cannonMistPos[i * 3] = em.x - age * 14.0 + Math.sin(elapsed + i) * 1.4;
        this.cannonMistPos[i * 3 + 1] = em.y + age * 4.5 - age * age * 3.8;
        this.cannonMistPos[i * 3 + 2] = em.z + age * 7.5 + Math.cos(elapsed * 0.8 + i) * 1.2;
      }
      (this.cannonMistGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.jjLandmarks) {
      this.jjLandmarks.update(stepDt, camPos);
    }

    this.updateCabins(stepDt, elapsed);
  }

  private updateCabins(stepDt: number, elapsed: number): void {
    for (const track of this.animatedLifts) {
      const dtNorm = (track.speed * stepDt) / track.length;
      const instList = track.isGondola ? this.gondolas : this.chairs;
      // chairlift_pro.glb seat & rider skis face local -Z, so add PI to align seat forward with travel tangent!
      const yawOffset = track.isGondola ? 0 : Math.PI;
      for (const cab of track.cabins) {
        cab.t += dtNorm;
        const curve = cab.goingUp ? track.curveUp : track.curveDown;
        if (cab.t < 1) {
          curve.frameAt(cab.t, this.liftPosTmp, this.liftTanTmp);
        } else {
          const reverse = cab.goingUp ? track.curveDown : track.curveUp;
          const end = curve.points.length-1;
          const a = curve.points[end], b = reverse.points[0];
          const arc = Math.max(.001, Math.PI*.5*a.distanceTo(b));
          // Detachable cabins detach from the haul rope and slow at the platform.
          const duration = arc/track.length * (track.detachable ? 2.1 : 1);
          if (cab.t >= 1+duration) {
            cab.t -= 1+duration;
            cab.goingUp = !cab.goingUp;
            reverse.frameAt(cab.t, this.liftPosTmp, this.liftTanTmp);
          } else {
            stationTurn(a,b,curve.points[end-1],(cab.t-1)/duration,this.liftPosTmp,this.liftTanTmp);
          }
        }
        cab.pos.copy(this.liftPosTmp);

        this.liftDummy.position.copy(this.liftPosTmp);
        this.liftDummy.rotation.set(
          0,
          Math.atan2(this.liftTanTmp.x, this.liftTanTmp.z) + yawOffset,
          Math.sin(elapsed * 1.3 + cab.swayPhase) * 0.032
        );
        this.liftDummy.scale.setScalar(1);
        this.liftDummy.updateMatrix();

        instList[cab.instanceIdx].copy(this.liftDummy.matrix);
      }
    }
  }

  /** Lock cabin #0 of the player's active lift to exact rideT so station accel/decel & speedup are 100% silky-smooth! */
  public syncPlayerCabin(track: AnimatedLiftTrack, t: number, elapsed: number): void {
    if (track.isMagicCarpet || track.cabins.length === 0) return;
    const cab = track.cabins[0];
    cab.goingUp = true;
    cab.t = t;
    track.curveUp.frameAt(t, this.liftPosTmp, this.liftTanTmp);
    cab.pos.copy(this.liftPosTmp);

    const yawOffset = track.isGondola ? 0 : Math.PI;
    this.liftDummy.position.copy(this.liftPosTmp);
    this.liftDummy.rotation.set(
      0,
      Math.atan2(this.liftTanTmp.x, this.liftTanTmp.z) + yawOffset,
      Math.sin(elapsed * 1.3 + cab.swayPhase) * 0.032
    );
    this.liftDummy.scale.setScalar(1);
    this.liftDummy.updateMatrix();

    const instList = track.isGondola ? this.gondolas : this.chairs;
    instList[cab.instanceIdx].copy(this.liftDummy.matrix);
  }
}
