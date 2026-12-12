import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityData, LiftCategory, LiftData, ResortData, TrailData } from '../types';
import { gradeInfo, getLiftSpec } from '../types';
import type { TerrainField } from './TerrainField';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainParkSystem } from './TerrainParkSystem';
import { createSoftDiscTexture } from './AtmosphereSystem';
import { createAltayCityFacadeTextures, createTrailSignboardTexture } from './PBRTextures';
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
  curveUp: THREE.CatmullRomCurve3;
  curveDown: THREE.CatmullRomCurve3;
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
  private gondolaInstMeshes: THREE.InstancedMesh[] = [];
  private chairInstMeshes: THREE.InstancedMesh[] = [];
  private forestInstMeshes: THREE.InstancedMesh[] = [];
  private liftDummy = new THREE.Object3D();
  private liftPosTmp = new THREE.Vector3();
  private liftTanTmp = new THREE.Vector3();
  private carpetCorridors: THREE.Line3[] = [];
  private cityMaterial: THREE.MeshStandardMaterial | null = null;
  private nightLightsGroup = new THREE.Group();
  private flagUniforms = { uTime: { value: 0 } };
  private snowCannonEmitters: THREE.Vector3[] = [];
  private cannonMistGeo: THREE.BufferGeometry | null = null;
  private cannonMistPos: Float32Array | null = null;
  private cannonMistSeeds: Float32Array | null = null;
  private loader = new GLTFLoader();
  private jjLandmarks: JiangjunshanLandmarks | null = null;
  private mobileStepAcc = 0;
  private mobileFrameToggle = false;

  constructor(
    private terrain: TerrainField,
    private collisions: CollisionWorld,
    private park: TerrainParkSystem,
    private mobilePerf = false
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
      loadGltfWithProgress(this.loader, assetUrl('/models/gondola_pro.glb'), 60_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/chairlift_pro.glb'), 56_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/lift_pylon.glb'), 52_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/lift_terminal.glb'), 42_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/summit_lodge.glb'), 125_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/base_lodge.glb'), 192_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/resort_chalet.glb'), 56_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/pine_tree.glb'), 105_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/pine_larch.glb'), 160_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/snow_cannon.glb'), 10_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowcat.glb'), 38_000),
      loadGltfWithProgress(this.loader, assetUrl('/models/ski_jump_tower.glb'), 18_000),
    ]);

    this.carpetCorridors = resort.lifts
      .filter(l => l.type === 'magic_carpet' && l.followTerrain && l.pylons.length >= 2)
      .map(l => {
        const a = l.pylons[0], b = l.pylons[l.pylons.length - 1];
        return new THREE.Line3(new THREE.Vector3(a[0], 0, a[2]), new THREE.Vector3(b[0], 0, b[2]));
      });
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
    this.buildForest(pineGltf.scene, firGltf.scene, resort.trails, resort.lifts, resort.landmarks, chaletZones);
    this.buildAlpineRockOutcrops(resort.trails, resort.lifts);
    this.buildAltayCity(city, resort.trails, resort.landmarks);
    this.buildNightFloodlights(resort.trails);
    this.buildCannonSnowPlumes();
  }

  private nearCarpet(x: number, z: number): boolean {
    if (!this.carpetCorridors.length) return false;
    const point = new THREE.Vector3(x, 0, z);
    const nearest = new THREE.Vector3();
    return this.carpetCorridors.some(line => line.closestPointToPoint(point, true, nearest).distanceToSquared(point) < 49);
  }

  /** Procedural high-visibility Alpine B-Net safety fence mesh texture (orange diamond net + dark top tape) */
  private createSafetyNetTexture(colorHex: string): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    // Translucent mesh backing
    ctx.fillStyle = colorHex === '#e84518' ? 'rgba(232, 69, 24, 0.24)' : 'rgba(30, 128, 224, 0.22)';
    ctx.fillRect(0, 14, size, size - 20);

    // Crisp alpine diamond B-net grid strands
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3.2;
    const step = 16;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 12);
      ctx.lineTo(i + size, size + 12);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, size + 12);
      ctx.lineTo(i + size, 12);
      ctx.stroke();
    }

    // High-vis top & bottom reinforced vinyl guard bands
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 4, size, 12);
    ctx.fillStyle = '#11161f';
    ctx.fillRect(0, 14, size, 4);
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, size - 10, size, 8);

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
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      roughness: 0.65,
    });
    const blueNetMat = new THREE.MeshStandardMaterial({
      map: blueNetTex,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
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
    const cannonPrimitives: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[] = [];
    cannonScene.updateMatrixWorld(true);
    cannonScene.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        cannonPrimitives.push({ geo: m.geometry, mat: m.material });
      }
    });
    const cannonMatrices: THREE.Matrix4[] = [];

    // 4. Trailhead Gate Archway materials
    const archPillarGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
    const archBeamGeo = new THREE.BoxGeometry(10.5, 0.85, 0.55);
    const archMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.35, metalness: 0.65 });
    const archAccentMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.3 });

    const dummy = new THREE.Object3D();

    // Batched B-net guardrail geometry builders -> merges ~180 separate fence ribbons into JUST 2 draw calls!
    const orangeFenceBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };
    const blueFenceBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };

    const buildFenceRibbon = (pts: THREE.Vector3[], mat: THREE.MeshStandardMaterial) => {
      if (pts.length < 4) return; // Allow crisp ~24m+ S-bend guardrail runs while filtering tiny orphan scraps
      const height = 1.62;
      const buf = mat === orangeNetMat ? orangeFenceBuf : blueFenceBuf;
      const baseVert = buf.vertCount;
      let accDist = 0;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i > 0) accDist += p.distanceTo(pts[i - 1]);
        const u = accDist / 3.2;
        // Ground bottom skirt deeply (-0.55m) into snow so fence NEVER floats above convex snow crests!
        buf.pos.push(p.x, p.y - 0.55, p.z);
        buf.pos.push(p.x, p.y + height, p.z);
        buf.uv.push(u, 0, u, 1);

        if (i < pts.length - 1) {
          const a = baseVert + i * 2;
          buf.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      buf.vertCount += pts.length * 2;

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
      const r = Math.min(28, Math.max(tr.widthSamples ? 12 : 16, tr.width * 0.48)) + 5.0;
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

    // Helper 2: Ensure NO fence point EVER intrudes into ANY trail's skiable centerline (< 7.5m on self, < r on other trails)
    const crossesOtherTrail = (selfId: string, fx: number, fz: number): boolean => {
      const cx = Math.floor(fx / corrCell);
      const cz = Math.floor(fz / corrCell);
      const selfClear2 = 7.5 * 7.5;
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
              if (d2 < c.r2) return true;
            }
          }
        }
      }
      return false;
    };

    for (const trail of trails) {
      if (trail.points.length < 2) continue;
      const info = gradeInfo(trail.difficulty, trail.gradeScale);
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
        const halfW = Math.min(26, Math.max(trail.widthSamples ? 12 : 15, trail.width * 0.48));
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

          gate.add(leftP, rightP, beam, accent, signFront, signBack);
          this.group.add(gate);
        }

        // Sample points densely every 6.5m along both left and right flanks so fences hug terrain & S-bends cleanly!
        const fenceSteps = Math.max(16, Math.floor(trail.length / 6.5));
        for (const sideDir of [-1, 1]) {
          let currentSegment: THREE.Vector3[] = [];
          let currentPosts: { pos: THREE.Vector3; color: THREE.Color }[] = [];

          const flushFenceRun = () => {
            if (currentSegment.length >= 4) {
              buildFenceRibbon(currentSegment, netMat);
              for (let p = 0; p < currentPosts.length; p++) {
                postTransforms.push(currentPosts[p]);
              }
            }
            currentSegment = [];
            currentPosts = [];
          };

          for (let s = 1; s < fenceSteps; s++) {
            const t = s / fenceSteps;
            const pt = curve.getPointAt(t);
            const tan = curve.getTangentAt(t);
            const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

            const sx = side.x * sideDir;
            const sz = side.z * sideDir;
            // Suppress ONLY interior dividing fences between tightly folded switchback legs; keep outer flanks 100% intact!
            if (isInteriorSwitchbackFold(trail.id, t * trail.length, pt.x, pt.z, sx, sz, halfW)) {
              flushFenceRun();
              continue;
            }
            const fx = pt.x + sx * halfW;
            const fz = pt.z + sz * halfW;
            const fy = this.terrain.getBaseHeight(fx, fz);

            // Prevent sudden hairpin chord jumps across the inside apex of sharp 150° switchbacks!
            const prevPt = currentSegment.length > 0 ? currentSegment[currentSegment.length - 1] : null;
            const chordTooLong = prevPt ? Math.hypot(fx - prevPt.x, fz - prevPt.z) > 15.5 : false;
            const midCross = prevPt
              ? crossesOtherTrail(trail.id, (prevPt.x + fx) * 0.5, (prevPt.z + fz) * 0.5) ||
                crossesOtherTrail(trail.id, prevPt.x * 0.75 + fx * 0.25, prevPt.z * 0.75 + fz * 0.25) ||
                crossesOtherTrail(trail.id, prevPt.x * 0.25 + fx * 0.75, prevPt.z * 0.25 + fz * 0.75) ||
                this.park.isNearFeature((prevPt.x + fx) * 0.5, (prevPt.z + fz) * 0.5, 12.0)
              : false;
            const openJunction =
              crossesOtherTrail(trail.id, fx, fz) ||
              this.nearCarpet(fx, fz) ||
              this.park.isNearFeature(fx, fz, 12.0) ||
              midCross;

            if (openJunction) {
              flushFenceRun();
              continue;
            }
            if (chordTooLong) {
              flushFenceRun();
            }

            currentSegment.push(new THREE.Vector3(fx, fy, fz));

            // Guardrail support poles every ~13m (only emitted when fence segment passes minimum length check!)
            if (s % 2 === 0) {
              currentPosts.push({
                pos: new THREE.Vector3(fx, fy - 0.15, fz),
                color: s % 6 === 0 ? postColor : poleDark,
              });
            }

            // FIS Trail-Edge Marker Poles (left=Red, right=Blue) every ~26m just inside groomed piste shoulder
            if (s % 4 === 2) {
              const mx = pt.x + sx * Math.max(4.5, halfW - 1.35);
              const mz = pt.z + sz * Math.max(4.5, halfW - 1.35);
              const my = this.terrain.getBaseHeight(mx, mz);
              edgeMarkerTransforms.push({
                pos: new THREE.Vector3(mx, my, mz),
                color: new THREE.Color(sideDir < 0 ? 0xe63b2e : 0x1e80e0),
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
          }
          flushFenceRun();
        }
      }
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
      mesh.receiveShadow = !this.mobilePerf;
      this.group.add(mesh);
    }

    if (postTransforms.length > 0) {
      const inst = new THREE.InstancedMesh(postGeo, postMat, postTransforms.length);
      postTransforms.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, p.color);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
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
      this.group.add(mInst);
    }

    if (cannonMatrices.length > 0) {
      for (const prim of cannonPrimitives) {
        const inst = new THREE.InstancedMesh(prim.geo, prim.mat, cannonMatrices.length);
        inst.castShadow = !this.mobilePerf;
        cannonMatrices.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.instanceMatrix.needsUpdate = true;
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
    const steelCableMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.35, metalness: 0.85 });
    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x222d3a, roughness: 0.75 });
    const carpetCoverMat = new THREE.MeshStandardMaterial({
      color: 0x6ba7d6,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42,
    });

    const extractPrims = (scene: THREE.Group) => {
      const list: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[] = [];
      scene.updateMatrixWorld(true);
      scene.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const m = c as THREE.Mesh;
          list.push({ geo: m.geometry, mat: m.material });
        }
      });
      return list;
    };

    const termPrims = extractPrims(terminalScene);
    const pylonPrims = extractPrims(pylonScene);
    const gondolaPrims = extractPrims(gondolaScene);
    const chairs = lifts.filter(l => l.type === 'chair_lift');
    const openQuads = chairs.length > 0 && chairs.every(l => l.detachable?.seats === 4);
    // The shared chair model includes a separate six-seat orange bubble.
    const chairPrims = extractPrims(chairScene).filter(
      p => !openQuads || Array.isArray(p.mat) || p.mat.name !== 'OrangeBubble'
    );

    const termMatrices: THREE.Matrix4[] = [];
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
      const bRing = new THREE.Mesh(boardingRingGeo, boardingRingMat);
      bRing.position.set(basePos.x, basePos.y + 0.08, basePos.z);
      this.group.add(bRing);

      if (lift.type === 'magic_carpet') {
        const pts = lift.pylons.map((p) => new THREE.Vector3(p[0], this.terrain.getBaseHeight(p[0], p[2]) + 0.35, p[2]));
        const p0 = pts[0];
        const p1 = pts[pts.length - 1];
        const len = p0.distanceTo(p1);
        const rampPts: THREE.Vector3[] = [];
        const steps = Math.max(4, Math.floor(len / (lift.followTerrain ? 5 : 12)));
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const rx = THREE.MathUtils.lerp(p0.x, p1.x, u);
          const rz = THREE.MathUtils.lerp(p0.z, p1.z, u);
          rampPts.push(new THREE.Vector3(rx, this.terrain.getBaseHeight(rx, rz) + 0.55, rz));
        }
        const curveUp = new THREE.CatmullRomCurve3(rampPts);
        const curveDown = new THREE.CatmullRomCurve3([...rampPts].reverse());
        const mid = p0.clone().lerp(p1, 0.5);
        const segs = lift.followTerrain ? steps : 1;
        const depth = lift.followTerrain ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : len;
        const belt = new THREE.BoxGeometry(2.4, 0.5, depth, 1, 1, segs);
        const roof = new THREE.CylinderGeometry(1.5, 1.5, depth, 10, segs, true, 0, Math.PI);
        roof.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
        // Leave headroom above the standing rider's 1.55 m eye height.
        if (lift.followTerrain) roof.scale(1, 1.6, 1);
        const wrap = new THREE.Group();
        wrap.position.copy(mid);
        if (lift.followTerrain) {
          // Bend both meshes to the exact path sampled by the standing rider.
          wrap.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          for (const geo of [belt, roof]) {
            const pos = geo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
              const row = Math.round((pos.getZ(i) / depth + 0.5) * steps);
              pos.setY(i, pos.getY(i) + rampPts[row].y - mid.y - 0.25);
            }
            geo.computeVertexNormals();
          }
        } else {
          wrap.lookAt(p1);
        }
        wrap.add(new THREE.Mesh(belt, carpetMat), new THREE.Mesh(roof, carpetCoverMat));
        this.group.add(wrap);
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
          length: Math.max(30, lift.followTerrain ? curveUp.getLength() : len),
          speed: spec.speedMs,
          cabins: [],
        });
        continue;
      }

      const isGondola = lift.type === 'gondola';
      const cableHeight = isGondola ? 14.0 : 12.2;
      const trackHalfW = isGondola ? 3.3 : 2.7;
      const pylonScale = isGondola ? 1.04 : 0.88;
      // Long mapped spans can cross convex shoulders between towers. Estimate
      // support height from the graded terrain while preserving each mapped X/Z.
      const ground = lift.pylons.map(([x, y, z]) => lift.detachable ? this.terrain.getBaseHeight(x, z) : y);
      const heights: number[] = ground.map(() => cableHeight);
      if (lift.detachable) {
        for (let i = 1; i < lift.pylons.length; i++) {
          const [x, , z] = lift.pylons[i - 1];
          const [ex, , ez] = lift.pylons[i];
          const span = Math.hypot(ex - x, ez - z);
          const sag = Math.min(3.4, span * 0.018);
          for (let d = 5; d < span; d += 5) {
            const t = d / span;
            const y = this.terrain.getBaseHeight(x + t * (ex - x), z + t * (ez - z));
            const required = 9.5 + y - THREE.MathUtils.lerp(ground[i - 1], ground[i], t) + 4 * sag * t * (1 - t);
            heights[i - 1] = Math.max(heights[i - 1], required);
            heights[i] = Math.max(heights[i], required);
          }
        }
      }

      const upPts: THREE.Vector3[] = [];
      const downPts: THREE.Vector3[] = [];

      // Collect GPU-instanced Doppelmayr Lift Terminals at BOTH base (pylons[0]) and summit (pylons[last])!
      const pFirst = lift.pylons[0];
      const pSecond = lift.pylons[1];
      const pPrevLast = lift.pylons[lift.pylons.length - 2];
      const pLast = lift.pylons[lift.pylons.length - 1];
      const baseYaw = Math.atan2(pSecond[0] - pFirst[0], pSecond[2] - pFirst[2]);
      const topYaw = Math.atan2(pLast[0] - pPrevLast[0], pLast[2] - pPrevLast[2]);

      for (const [pt, yaw] of [
        [pFirst, baseYaw],
        [pLast, topYaw + Math.PI],
      ] as [number[], number][]) {
        dummy.position.set(pt[0], pt === pFirst ? ground[0] : ground[ground.length - 1], pt[2]);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(isGondola ? 1.0 : 0.72);
        dummy.updateMatrix();
        termMatrices.push(dummy.matrix.clone());
      }

      for (let i = 0; i < lift.pylons.length; i++) {
        const cur = lift.pylons[i];
        const prev = lift.pylons[Math.max(0, i - 1)];
        const next = lift.pylons[Math.min(lift.pylons.length - 1, i + 1)];
        const dir = new THREE.Vector3(next[0] - prev[0], 0, next[2] - prev[2]).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

        // Collect GPU-instanced steel pylon towers + collision circles!
        if (i > 0 && i < lift.pylons.length - 1) {
          dummy.position.set(cur[0], ground[i], cur[2]);
          dummy.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
          dummy.scale.set(pylonScale, pylonScale * heights[i] / cableHeight, pylonScale);
          dummy.updateMatrix();
          pylonMatrices.push(dummy.matrix.clone());
          this.collisions.addCircle(cur[0], cur[2], 1.55, 'pylon');
        }

        const topY = ground[i] + heights[i];
        upPts.push(new THREE.Vector3(cur[0] + right.x * trackHalfW, topY, cur[2] + right.z * trackHalfW));
        downPts.push(new THREE.Vector3(cur[0] - right.x * trackHalfW, topY, cur[2] - right.z * trackHalfW));

        if (i < lift.pylons.length - 1) {
          const nxt = lift.pylons[i + 1];
          const span = Math.hypot(nxt[0] - cur[0], nxt[2] - cur[2]);
          const sag = Math.min(3.4, span * 0.018);
          const mx = (cur[0] + nxt[0]) * 0.5;
          const mz = (cur[2] + nxt[2]) * 0.5;
          const groundM = this.terrain.getBaseHeight(mx, mz);
          const linY = (topY + ground[i + 1] + heights[i + 1]) * 0.5 - sag;
          const safeY = Math.max(linY, groundM + 10.2);
          upPts.push(new THREE.Vector3(mx + right.x * trackHalfW, safeY, mz + right.z * trackHalfW));
          downPts.push(new THREE.Vector3(mx - right.x * trackHalfW, safeY, mz - right.z * trackHalfW));
        }
      }

      const curveUp = new THREE.CatmullRomCurve3(upPts);
      const curveDown = new THREE.CatmullRomCurve3(downPts.reverse());

      const cableSegs = Math.min(120, Math.max(24, Math.floor(lift.length / 22)));
      const upCable = new THREE.Mesh(new THREE.TubeGeometry(curveUp, cableSegs, 0.11, 5, false), steelCableMat);
      const dnCable = new THREE.Mesh(new THREE.TubeGeometry(curveDown, cableSegs, 0.11, 5, false), steelCableMat);
      this.group.add(upCable, dnCable);

      // Register GPU-instanced moving gondolas & bubble chairlifts (drops ~2,100 draw calls down to 11!)
      const spacing = isGondola ? 62 : 46;
      const countPerSide = lift.detachable
        ? THREE.MathUtils.clamp(Math.round(lift.length * lift.detachable.capacityPph /
            (3600 * spec.speedMs * lift.detachable.seats)), 5, 48)
        : Math.max(5, Math.min(28, Math.floor(lift.length / spacing)));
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

    // Mount batched GPU InstancedMeshes for all terminals, pylons, gondolas & chairlifts!
    const mountStaticInst = (
      prims: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[],
      mats: THREE.Matrix4[]
    ) => {
      if (mats.length === 0) return;
      for (const p of prims) {
        const inst = new THREE.InstancedMesh(p.geo, p.mat, mats.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
        inst.instanceMatrix.needsUpdate = true;
        this.group.add(inst);
      }
    };
    mountStaticInst(termPrims, termMatrices);
    mountStaticInst(pylonPrims, pylonMatrices);

    if (totalGondolas > 0) {
      for (const p of gondolaPrims) {
        const inst = new THREE.InstancedMesh(p.geo, p.mat, totalGondolas);
        inst.castShadow = true;
        inst.frustumCulled = false;
        this.group.add(inst);
        this.gondolaInstMeshes.push(inst);
      }
    }
    if (totalChairs > 0) {
      for (const p of chairPrims) {
        const geo = openQuads ? p.geo.clone().scale(0.8, 1, 1) : p.geo;
        const inst = new THREE.InstancedMesh(geo, p.mat, totalChairs);
        inst.castShadow = true;
        inst.frustumCulled = false;
        this.group.add(inst);
        this.chairInstMeshes.push(inst);
      }
    }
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

    const spawnChaletVillage = (centerX: number, centerZ: number, offsets: [number, number, number][]) => {
      for (const [ox, oz, yaw] of offsets) {
        const cx = centerX + ox;
        const cz = centerZ + oz;
        if (this.isPointNearTrailOrLift(cx, cz, resort.trails, resort.lifts, 10.0)) continue;
        const cy = this.terrain.getBaseHeight(cx, cz);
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
        this.collisions.addCircle(cx, cz, 7.5, 'pylon');
        placedChalets.push([cx, cz]);
      }
    };

    const findSafeLodgeSpot = (prefX: number, prefZ: number, minClearance: number): [number, number] => {
      if (!this.isPointNearTrailOrLift(prefX, prefZ, resort.trails, resort.lifts, minClearance)) {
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
        if (foundInRing && bestSlope < 24) break;
      }
      return bestSpot;
    };

    const isJiangjunshan = resort.resort.name.includes('将军山');
    if (isJiangjunshan) {
      this.jjLandmarks = new JiangjunshanLandmarks(this.terrain, this.collisions, this.mobilePerf);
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
        const ly = this.terrain.getBaseHeight(lodgeX, lodgeZ);
        lodge.position.set(lodgeX, ly, lodgeZ);
        lodge.rotation.y = 0.25;
        lodge.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(lodge);
        this.collisions.addCircle(lodgeX, lodgeZ, 12.0, 'pylon');

        spawnChaletVillage(lodgeX, lodgeZ, [[-28, -22, 0.55]]);

        const cx = lodgeX - 24;
        const cz = lodgeZ + 12;
        if (!this.isPointNearTrailOrLift(cx, cz, resort.trails, resort.lifts, 4.0)) {
          const cat = snowcatGltf.clone(true);
          cat.position.set(cx, this.terrain.getBaseHeight(cx, cz), cz);
          cat.rotation.y = -0.7;
          cat.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          this.group.add(cat);
          this.collisions.addCircle(cx, cz, 2.8, 'pylon');
        }

        this.buildWindFlag(lodgeX - 18, this.terrain.getBaseHeight(lodgeX - 18, lodgeZ - 11), lodgeZ - 11, 0xe63b2e);
        this.buildWindFlag(lodgeX - 18, this.terrain.getBaseHeight(lodgeX - 18, lodgeZ + 11), lodgeZ + 11, 0x161c26);
      } else if (lm.kind === 'base_lodge') {
        const [baseX, baseZ] = findSafeLodgeSpot(lm.pos[0], lm.pos[2], 26.0);
        const lodge = baseGltf.clone(true);
        const ly = this.terrain.getBaseHeight(baseX, baseZ);
        lodge.position.set(baseX, ly, baseZ);
        const mainYaw = lm.id === 'base_a' ? 0.35 : -0.8;
        lodge.rotation.y = mainYaw;
        lodge.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(lodge);
        this.collisions.addCircle(baseX, baseZ, 22.0, 'pylon');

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
          const cx = baseX + ox;
          const cz = baseZ + oz;
          if (this.isPointNearTrailOrLift(cx, cz, resort.trails, resort.lifts, 4.0)) continue;
          const cat = snowcatGltf.clone(true);
          cat.position.set(cx, this.terrain.getBaseHeight(cx, cz), cz);
          cat.rotation.y = cyaw;
          cat.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          this.group.add(cat);
          this.collisions.addCircle(cx, cz, 2.8, 'pylon');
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

    // Elevated Olympic Ski Jump Towers (K95 / K70 / K37 / K18) are now built as 100% rideable architectural structures in SkiJumpSystem!
    void jumpTowerGltf;

    return placedChalets;
  }

  private buildForest(
    spruceScene: THREE.Group,
    firScene: THREE.Group,
    trails: TrailData[],
    lifts: LiftData[],
    landmarks: ResortData['landmarks'],
    chaletZones: [number, number][]
  ): void {
    if ((this.terrain.meta.forestDensity ?? 1.0) <= 0.01) return;
    const mappedForest = this.terrain.meta.mappedForest;
    const treelineMin = this.terrain.meta.treelineMinElev ?? 900;
    const treelineMax = this.terrain.meta.treelineMaxElev ?? 1275;

    const extractPrimitives = (scene: THREE.Group) => {
      const list: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[] = [];
      scene.updateMatrixWorld(true);
      scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          list.push({ geo: m.geometry, mat: m.material });
        }
      });
      return list;
    };

    const sprucePrims = extractPrimitives(spruceScene);
    const firPrims = extractPrimitives(firScene);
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
      const halfFenceW = Math.min(26, Math.max(tr.widthSamples ? 12 : 15, tr.width * 0.48));
      const clearRadius = mappedForest ? halfFenceW + 8 : Math.max(halfFenceW + 14.0, tr.width * 0.68 + 12.0);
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

    const isClearForTree = (tx: number, tz: number): boolean => {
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

      // 2. Keep resort ski halls & alpine village chalets clear!
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.kind === 'city' || lm.liftId) continue;
        if (Math.hypot(tx - lm.pos[0], tz - lm.pos[2]) < 58) return false;
      }
      for (let i = 0; i < chaletZones.length; i++) {
        if (Math.hypot(tx - chaletZones[i][0], tz - chaletZones[i][1]) < 20) return false;
      }

      // 3. Also check terrain splat piste & urban/river masks
      const buffer = mappedForest ? 7 : 18;
      const offsets = [
        [0, 0],
        [buffer, 0],
        [-buffer, 0],
        [0, buffer],
        [0, -buffer],
      ];
      for (const [ox, oz] of offsets) {
        const [piste, , , urban] = this.terrain.sampleSplat(tx + ox, tz + oz);
        if (piste > 0.02 || urban > 0.06) return false;
      }
      return true;
    };

    const treeCells = new Map<string, [number, number][]>();
    const canPlaceTree = (tx: number, tz: number): boolean => {
      if (!isClearForTree(tx, tz)) return false;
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
      this.collisions.addCircle(tx, tz, 0.72, 'tree');
      return true;
    };

    const pushTreeInstance = (tx: number, ty: number, tz: number) => {
      const s = 0.98 + rand() * 0.95;
      dummy.position.set(tx, ty - 0.85, tz);
      dummy.rotation.set((rand() - 0.5) * 0.07, rand() * Math.PI * 2, (rand() - 0.5) * 0.07);
      dummy.scale.set(s * (0.90 + rand() * 0.22), s, s * (0.90 + rand() * 0.22));
      dummy.updateMatrix();
      if (firPrims.length > 0 && rand() < 0.38) {
        firTransforms.push(dummy.matrix.clone());
      } else {
        spruceTransforms.push(dummy.matrix.clone());
      }
    };

    for (const tr of trails) {
      if (tr.pisteType !== 'downhill' || tr.points.length < 4) continue;
      // Concentrate the same instance budget along mapped forest edges.
      const step = mappedForest ? (this.mobilePerf ? 1 : 0.5) : tr.featured ? 2 : 4;
      for (let i = 1; i < tr.points.length - 1; i += step) {
        const p = tr.points[Math.floor(i)];
        const next = tr.points[Math.floor(i) + 1];
        const dx = next[0] - p[0];
        const dz = next[2] - p[2];
        const len = Math.max(1, Math.hypot(dx, dz));
        const sideX = -dz / len;
        const sideZ = dx / len;
        for (const dir of [-1, 1]) {
          if (!mappedForest && rand() > 0.65) continue;
          const dist = mappedForest ? tr.width * 0.5 + 11 + rand() * 23 : Math.max(25, tr.width * 0.65) + 16 + rand() * 38;
          const tx = p[0] + (i % 1) * dx + sideX * dist * dir + (rand() - 0.5) * 12;
          const tz = p[2] + (i % 1) * dz + sideZ * dist * dir + (rand() - 0.5) * 12;
          const [, rock, forest] = this.terrain.sampleSplat(tx, tz);
          if ((mappedForest && forest < 0.1) || rock > 0.58 || !canPlaceTree(tx, tz)) continue;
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
    const baseTreeBudget = this.mobilePerf ? 1680 : 5600;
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

    const mountInstancedSpecies = (
      prims: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[],
      matrices: THREE.Matrix4[]
    ) => {
      if (matrices.length === 0) return;
      for (const prim of prims) {
        const inst = new THREE.InstancedMesh(prim.geo, prim.mat, matrices.length);
        inst.castShadow = !this.mobilePerf;
        inst.receiveShadow = !this.mobilePerf;
        const tint = new THREE.Color();
        const matName = !Array.isArray(prim.mat) ? prim.mat.name : '';
        const isFoliage = matName.includes('Needle');
        matrices.forEach((m, i) => {
          inst.setMatrixAt(i, m);
          if (isFoliage) {
            const v = 0.78 + ((i * 53) % 36) / 100;
            tint.setRGB(v * 0.9, v, v * (0.9 + ((i * 17) % 20) / 100));
            inst.setColorAt(i, tint);
          }
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        this.group.add(inst);
        this.forestInstMeshes.push(inst);
      }
    };

    mountInstancedSpecies(sprucePrims, spruceTransforms);
    mountInstancedSpecies(firPrims, firTransforms);
  }

  /** Sculpted 3D Instanced Alpine Granite Crags & Snow-Dusted Cliff Outcrops across surrounding steep ridges (2 draw calls!) */
  private buildAlpineRockOutcrops(trails: TrailData[], lifts: LiftData[]): void {
    const createCragGeometry = (seed: number): THREE.BufferGeometry => {
      const geo = new THREE.DodecahedronGeometry(1.0, 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        // Angular stratified alpine granite displacement
        const n1 = Math.sin(vx * 3.7 + seed) * Math.cos(vz * 3.3 - seed) * 0.24;
        const n2 = Math.abs(Math.sin(vy * 5.2 + vx * 2.8 + seed * 1.7)) * 0.16;
        const scale = 0.84 + n1 + n2;
        const nx = vx * scale * 1.28;
        const ny = (vy < 0 ? vy * 0.65 : vy * 0.96) * scale;
        const nz = vz * scale * 1.15;
        pos.setXYZ(i, nx, ny, nz);

        // Snow cap on upward-facing granite ledges vs dark slate rock sides
        const snowDust = THREE.MathUtils.clamp((ny / Math.max(0.1, scale) - 0.18) * 1.85, 0, 1);
        colors[i * 3] = THREE.MathUtils.lerp(0.18, 0.88, snowDust);
        colors[i * 3 + 1] = THREE.MathUtils.lerp(0.20, 0.91, snowDust);
        colors[i * 3 + 2] = THREE.MathUtils.lerp(0.25, 0.96, snowDust);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      return geo;
    };

    const rockMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.04,
      flatShading: true,
    });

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
      const sx = 3.2 + rng(attempts * 4.13) * 11.5;
      const sy = 2.0 + rng(attempts * 5.71) * 7.8;
      const sz = 3.0 + rng(attempts * 6.83) * 10.5;
      dummy.position.set(rx, ry - sy * 0.28, rz);
      dummy.rotation.set(
        (rng(attempts * 7.19) - 0.5) * 0.35,
        rng(attempts * 8.41) * Math.PI * 2,
        (rng(attempts * 9.07) - 0.5) * 0.35
      );
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      if (attempts % 2 === 0) matricesA.push(dummy.matrix.clone());
      else matricesB.push(dummy.matrix.clone());
    }

    const addInstancedRocks = (geo: THREE.BufferGeometry, mats: THREE.Matrix4[]) => {
      if (mats.length === 0) {
        geo.dispose();
        return;
      }
      const inst = new THREE.InstancedMesh(geo, rockMat, mats.length);
      for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      this.group.add(inst);
    };

    addInstancedRocks(createCragGeometry(1.1), matricesA);
    addInstancedRocks(createCragGeometry(4.7), matricesB);
  }

  private buildAltayCity(city: CityData, trails: TrailData[], landmarks: ResortData['landmarks']): void {
    // Filter out OSM summit/slope building boxes that would collide with pistes or our bespoke Blender ski lodges!
    const maxBldgElev = this.terrain.meta.valleyBuildingMaxElev ?? 985;
    const validBuildings = city.buildings.filter((b) => {
      const [cx, cy, cz] = b;
      const realElev = cy + this.terrain.meta.baseElev;
      if (realElev > maxBldgElev) return false;
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.kind === 'city' || lm.liftId) continue;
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
    });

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
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xe2eaf3, // snow-capped winter rooftops!
      roughness: 0.58,
    });
    this.cityMaterial = wallMat;

    const inst = new THREE.InstancedMesh(bldgGeo, [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat], count);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    validBuildings.forEach((b, i) => {
      const [cx, cy, cz, bw, bh, bd, ang] = b;
      const hJitter = ((i * 19) % 17) * 0.035;
      dummy.position.set(cx, cy - 6.0, cz);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(bw, bh + 6.0 + hJitter, bd);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      const shade = 0.78 + ((i * 37) % 20) / 100;
      col.setRGB(shade * 0.96, shade * 0.98, shade);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.group.add(inst);

    const lampPositions: number[] = [];
    for (const rd of city.roads) {
      for (let i = 0; i < rd.pts.length; i += 2) {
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
  private nightHeadMat: THREE.MeshBasicMaterial | null = null;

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

  private buildNightFloodlights(trails: TrailData[]): void {
    // Jiangjunshan night skiing illuminates all primary groomed pistes & terrain parks!
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.24, 14.5, 6);
    poleGeo.translate(0, 7.25, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b3646, roughness: 0.48, metalness: 0.72 });

    // Twin-bar stadium LED floodlight crossbar tilted toward the piste
    const headGeo = new THREE.BoxGeometry(2.1, 0.62, 0.55);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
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
      const offset = Math.min(27, Math.max(tr.widthSamples ? 12.5 : 15, tr.width * 0.50));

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
        if (this.nearCarpet(px, pz) || this.park.isNearFeature(px, pz, 8.0)) continue;

        const py = this.terrain.getBaseHeight(px, pz);
        // Face inward toward the center of the ski piste
        const inwardYaw = Math.atan2(-rx * sideDir, -rz * sideDir);

        dummy.position.set(px, py - 0.3, pz);
        dummy.rotation.set(0, inwardYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleTransforms.push(dummy.matrix.clone());

        dummy.position.set(px, py + 14.3, pz);
        dummy.rotation.set(0.35, inwardYaw, 0, 'YXZ');
        dummy.updateMatrix();
        headTransforms.push(dummy.matrix.clone());

        // Angled volumetric light cone casting down onto the groomed snow corridor
        dummy.position.set(px, py + 14.1, pz);
        dummy.rotation.set(0.46, inwardYaw, 0, 'YXZ');
        dummy.updateMatrix();
        coneTransforms.push(dummy.matrix.clone());

        bulbPositions.push(px, py + 14.3, pz);
      }
    }

    if (poleTransforms.length > 0) {
      const pInst = new THREE.InstancedMesh(poleGeo, poleMat, poleTransforms.length);
      const hInst = new THREE.InstancedMesh(headGeo, headMat, headTransforms.length);
      const cInst = new THREE.InstancedMesh(coneGeo, coneMat, coneTransforms.length);
      for (let i = 0; i < poleTransforms.length; i++) {
        pInst.setMatrixAt(i, poleTransforms[i]);
        hInst.setMatrixAt(i, headTransforms[i]);
        cInst.setMatrixAt(i, coneTransforms[i]);
      }
      pInst.instanceMatrix.needsUpdate = true;
      hInst.instanceMatrix.needsUpdate = true;
      cInst.instanceMatrix.needsUpdate = true;
      this.group.add(pInst);
      this.nightLightsGroup.add(hInst);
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
      this.nightHeadMat.color.setHex(stadiumOn > 0.3 ? 0xfffaf0 : 0xffe4b0);
    }
    this.nightLightsGroup.traverse((c) => {
      if ((c as THREE.Points).isPoints) {
        ((c as THREE.Points).material as THREE.PointsMaterial).opacity = Math.min(0.98, 0.35 + nightFactor * 0.65);
      }
    });
  }

  /** Skip distant 44k-instance pine shadow rasterization in Overview mode (60%+ GPU shadow boost!); always off on mobile! */
  public setForestShadowCast(enabled: boolean): void {
    const allow = this.mobilePerf ? false : enabled;
    for (let i = 0; i < this.forestInstMeshes.length; i++) {
      this.forestInstMeshes[i].castShadow = allow;
    }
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

    // Batch-update all moving gondolas & chairlifts in 11 InstancedMesh draws total!
    for (const track of this.animatedLifts) {
      const dtNorm = (track.speed * stepDt) / track.length;
      const instList = track.isGondola ? this.gondolaInstMeshes : this.chairInstMeshes;
      // chairlift_pro.glb seat & rider skis face local -Z, so add PI to align seat forward with travel tangent!
      const yawOffset = track.isGondola ? 0 : Math.PI;
      for (const cab of track.cabins) {
        cab.t += dtNorm;
        if (cab.t >= 1.0) {
          cab.t -= 1.0;
          cab.goingUp = !cab.goingUp;
        }
        const curve = cab.goingUp ? track.curveUp : track.curveDown;
        if (this.mobilePerf) {
          curve.getPoint(cab.t, this.liftPosTmp);
          curve.getTangent(cab.t, this.liftTanTmp);
        } else {
          curve.getPointAt(cab.t, this.liftPosTmp);
          curve.getTangentAt(cab.t, this.liftTanTmp);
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

        for (let m = 0; m < instList.length; m++) {
          instList[m].setMatrixAt(cab.instanceIdx, this.liftDummy.matrix);
        }
      }
    }
    for (let m = 0; m < this.gondolaInstMeshes.length; m++) {
      this.gondolaInstMeshes[m].instanceMatrix.needsUpdate = true;
    }
    for (let m = 0; m < this.chairInstMeshes.length; m++) {
      this.chairInstMeshes[m].instanceMatrix.needsUpdate = true;
    }
  }

  /** Lock cabin #0 of the player's active lift to exact rideT so station accel/decel & speedup are 100% silky-smooth! */
  public syncPlayerCabin(track: AnimatedLiftTrack, t: number, elapsed: number): void {
    if (track.isMagicCarpet || track.cabins.length === 0) return;
    const cab = track.cabins[0];
    cab.goingUp = true;
    cab.t = t;
    track.curveUp.getPointAt(t, this.liftPosTmp);
    track.curveUp.getTangentAt(t, this.liftTanTmp);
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

    const instList = track.isGondola ? this.gondolaInstMeshes : this.chairInstMeshes;
    for (let m = 0; m < instList.length; m++) {
      instList[m].setMatrixAt(cab.instanceIdx, this.liftDummy.matrix);
      instList[m].instanceMatrix.needsUpdate = true;
    }
  }
}
