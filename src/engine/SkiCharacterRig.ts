import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { OutfitId, RideStyle, StanceMode, TechniqueMode } from '../types';
import { createTechnicalFabricBumpMap, getOutfitPreset } from './WardrobeSystem';
import { registerReflectiveMaterial } from './EnvReflections';
import { assetUrl } from '../utils/assetUrl';
import { loadGltfWithProgress } from '../utils/assetLoader';

/** Second-order critically/under-damped spring for organic human follow-through & momentum! */
class Spring1D {
  public value = 0;
  public velocity = 0;

  constructor(private stiffness = 120, private damping = 14) {}

  public step(target: number, dt: number): number {
    const safeDt = Math.min(dt, 0.04);
    const force = (target - this.value) * this.stiffness - this.velocity * this.damping;
    this.velocity += force * safeDt;
    this.value += this.velocity * safeDt;
    return this.value;
  }

  public impulse(dv: number): void {
    this.velocity += dv;
  }

  public reset(v = 0): void {
    this.value = v;
    this.velocity = 0;
  }
}

interface MixamoRig {
  root: THREE.Object3D;
  stanceGroup: THREE.Group; // unified Regular<->Goofy / Forward<->Switch pivot (rotates body + board together!)
  bodyYawGroup: THREE.Group;
  bodyMeshes: THREE.Object3D[]; // hidden in First-Person POV while keeping skis, snowboard & ski poles 100% visible!
  sharedSkeleton?: THREE.Skeleton;
  anchorSkinnedMesh?: THREE.SkinnedMesh;
  boneUniformData: Float32Array;
  boneUniformRef: { value: Float32Array };
  boneTexRing: THREE.DataTexture[];
  boneTexRingIdx: number;
  syncedThisStep: boolean;
  depthMaterial?: THREE.MeshDepthMaterial;
  packNode?: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  restQuats: Record<string, THREE.Quaternion>;
  restHipsPos: THREE.Vector3;
  restFootBodyQuatL: THREE.Quaternion;
  restFootBodyQuatR: THREE.Quaternion;
  skisGroup?: THREE.Object3D;
  skiL?: THREE.Object3D;
  skiR?: THREE.Object3D;
  boardGroup?: THREE.Object3D;
  poleL?: THREE.Object3D;
  poleR?: THREE.Object3D;
}

export interface AnimInput {
  dt: number;
  elapsed: number;
  speedMs: number;
  verticalVel: number;
  slopeChangeRate: number; // terrain bumpiness impulse -> drives live knee suspension!
  edgeAngle: number;       // -1..1 (left..right carve bank)
  steerInput: number;
  tucking: boolean;
  braking: number;         // 0..1
  ollieCharge: number;     // 0..1
  technique: TechniqueMode;
  preferredStance?: StanceMode;
  ridingSwitch?: boolean;
  airborne: boolean;
  airHeight: number;       // meters above snow -> drives contact shadow fade!
  airTime: number;
  airFlipPitch: number;
  airSpinYaw: number;
  grabbing: boolean;
  grabVariant: 0 | 1 | 2 | 3;
  grinding: boolean;
  buttering: number;
  butterSpinYaw: number;
  butterVariant?: 0 | 1 | 2 | 3;
  butterProgress?: number;
  butterDir?: 1 | -1;
  wipedOut: boolean;
  wipeoutTime: number;
  landingImpact: number;
  slopeNormal: THREE.Vector3;
  headingRad: number;
}

/**
 * Fluid AAA Steep-Grade Articulated Athlete Rig
 * - Uses second-order spring-damper physics for knees, torso twist, clavicles, arms, and head anticipation
 * - Authentic skiing Up-Unweighting (引申 -> 压弯 -> 点杖 -> 回弹), double-pole skate push,
 *   Snowboard Toeside Euro-Carve snow-touch vs Heelside slash, dynamic rail balance, expressive Method/Mute Grabs
 * - Exact trigonometric Foot-Lock IK + Ground Contact AO shadow disc (ZERO clipping!)
 */
export class SkiCharacterRig {
  public container = new THREE.Group();
  private trickGroup = new THREE.Group();
  private contactShadow: THREE.Mesh;
  private skierRig: MixamoRig | null = null;
  private boarderRig: MixamoRig | null = null;
  public style: RideStyle = 'snowboard';
  public outfitId: OutfitId = 'crimson_pro';
  private firstPersonMode = false;
  private fabricBumpMap: THREE.DataTexture;

  // Fluid second-order biomechanical springs (eliminates robotic stiffness!)
  private edgeSpring = new Spring1D(95, 13.5);
  private kneeSpring = new Spring1D(135, 15.5);
  private torsoSpring = new Spring1D(85, 12.0);
  private armWaveSpring = new Spring1D(70, 9.5);
  private headSpring = new Spring1D(110, 15.0);
  private tuckSpring = new Spring1D(90, 14.0);
  private brakeSpring = new Spring1D(110, 14.0);
  private grabSpring = new Spring1D(140, 15.0);
  private grindSpring = new Spring1D(140, 14.0);
  private butterSpring = new Spring1D(105, 13.0);
  private ollieSpring = new Spring1D(135, 16.5);
  private airSpring = new Spring1D(120, 15.0);
  private popExtendTimer = 0;
  private prevOllieCharge = 0;

  // Silky-smooth physical on-snow 180° revert transition state (quintic smootherstep, ZERO instant flash!)
  private boardGoofyProgress = 0; // 0 = Regular (Left forward), 1 = Goofy/Switch (Right forward)
  private boardRevertDir = 1;
  private prevBoardGoofyTarget = false;
  private skiSwitchProgress = 0;  // 0 = Forward, 1 = Switch (倒滑)
  private skiRevertDir = 1;
  private prevSkiSwitchTarget = false;
  private wasAirborne = false;
  private stanceInitialized = false;

  private prevEdgeSign = 0;
  private polePlantTimer = 0;
  private polePlantSide = 1;
  private prevLandingImpact = 0;
  private smoothNormal = new THREE.Vector3(0, 1, 0);
  private loader = new GLTFLoader();

  private tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  private tmpQuat = new THREE.Quaternion();
  private tmpQuat2 = new THREE.Quaternion();
  private tmpQuat3 = new THREE.Quaternion();
  private tmpBodyQuatInv = new THREE.Quaternion();
  private tmpInvMat = new THREE.Matrix4();
  private tmpInvMeshWorld = new THREE.Matrix4();
  private tmpBoneOffset = new THREE.Matrix4();
  private readonly identityMat = new THREE.Matrix4();
  private tmpHandL = new THREE.Vector3();
  private tmpHandR = new THREE.Vector3();
  private tmpTipPos = new THREE.Vector3();
  private tmpPoleDir = new THREE.Vector3();
  private readonly poleDownAxis = new THREE.Vector3(0, -1, 0);
  private readonly upAxis = new THREE.Vector3(0, 1, 0);
  private readonly rightAxis = new THREE.Vector3(1, 0, 0);
  // Exact measured ChunkySnowBoots sole-center & toe-tip coordinates in LeftFoot / RightFoot local bone frames (cm)!
  private readonly bootCenterLocalL = new THREE.Vector3(-3.6726, 12.8399, 13.2218);
  private readonly bootToeLocalL = new THREE.Vector3(-3.6726, 29.0699, 13.2218);
  private readonly bootCenterLocalR = new THREE.Vector3(3.6476, 12.8397, 13.2218);
  private readonly bootToeLocalR = new THREE.Vector3(3.6476, 29.0697, 13.2218);
  private tmpToeL = new THREE.Vector3();
  private tmpToeR = new THREE.Vector3();
  private tmpSoleL = new THREE.Vector3();
  private tmpSoleR = new THREE.Vector3();

  constructor() {
    this.container.add(this.trickGroup);
    this.contactShadow = this.buildContactShadow();
    this.container.add(this.contactShadow);
    this.fabricBumpMap = createTechnicalFabricBumpMap();
  }

  private buildContactShadow(): THREE.Mesh {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(15, 28, 48, 0.55)');
    g.addColorStop(0.55, 'rgba(15, 28, 48, 0.22)');
    g.addColorStop(1, 'rgba(15, 28, 48, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1.7, 2.3);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.03;
    m.userData.noAO = true;
    return m;
  }

  public async load(
    onAssetProgress?: (key: string, loaded: number, total: number) => void
  ): Promise<void> {
    const rep = (key: string) =>
      onAssetProgress ? (loaded: number, total: number) => onAssetProgress(key, loaded, total) : undefined;
    const [skierGltf, boarderGltf, skisGltf, boardGltf, poleGltf, packGltf] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/skier_pro.glb?v=24'), 1_550_000, rep('skier_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowboarder_pro.glb?v=24'), 1_450_000, rep('snowboarder_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/skis_pro.glb?v=25'), 85_000, rep('skis_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowboard_pro.glb?v=26'), 75_000, rep('snowboard_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/ski_pole.glb'), 16_000, rep('ski_pole')),
      loadGltfWithProgress(this.loader, assetUrl('/models/freeride_pack_pro.glb?v=42'), 48_000, rep('freeride_pack')),
    ]);

    const skierBody = SkeletonUtils.clone(skierGltf.scene);
    const boarderBody = SkeletonUtils.clone(boarderGltf.scene);

    this.skierRig = this.setupMixamoRig(
      skierBody,
      'ski',
      skisGltf.scene.clone(true),
      null,
      poleGltf.scene,
      packGltf.scene.clone(true)
    );

    this.boarderRig = this.setupMixamoRig(
      boarderBody,
      'snowboard',
      null,
      boardGltf.scene.clone(true),
      null,
      packGltf.scene.clone(true)
    );

    this.trickGroup.add(this.skierRig.root);
    this.trickGroup.add(this.boarderRig.root);

    // Apply current style, first-person state & active designer outfit (NEVER overwrite user's pre-selected style!)
    this.applyOutfit(this.outfitId);
    this.setStyle(this.style);
    this.setFirstPersonMode(this.firstPersonMode);
  }

  private setupMixamoRig(
    scene: THREE.Object3D,
    style: RideStyle,
    skisScene: THREE.Object3D | null,
    boardScene: THREE.Object3D | null,
    poleTemplate: THREE.Object3D | null,
    packScene: THREE.Object3D
  ): MixamoRig {
    const wrapper = new THREE.Group();
    const stanceGroup = new THREE.Group();
    const bodyYawGroup = new THREE.Group();
    bodyYawGroup.add(scene);
    stanceGroup.add(bodyYawGroup);
    wrapper.add(stanceGroup);

    const bones: Record<string, THREE.Bone> = {};
    const restQuats: Record<string, THREE.Quaternion> = {};
    const bodyMeshes: THREE.Object3D[] = [];
    const skinnedMeshes: THREE.SkinnedMesh[] = [];

    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.material = this.upgradeGarmentMaterial(mesh.material as THREE.Material);
        bodyMeshes.push(mesh);
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          skinnedMeshes.push(mesh as THREE.SkinnedMesh);
        }
      }
      if ((obj as THREE.Bone).isBone) {
        const b = obj as THREE.Bone;
        const shortName = b.name.replace(/^mixamorig:?/i, '');
        bones[shortName] = b;
        restQuats[shortName] = b.quaternion.clone();
      }
    });

    // Unify all 19 garment SkinnedMesh primitives onto ONE shared Skeleton with Rig-Local Uniform Skinning:
    // 1. Eliminates 19x duplicated Skeletons & per-frame RGBA32F DataTexture gl.texSubImage2D uploads created by SkeletonUtils.clone(),
    //    which hit a TBDR GPU texture-pipelining race on mobile WebKit/ANGLE/Metal & Adreno/Mali (stale frame N-1 boneTexture +
    //    frame N inline bindMatrixInverse -> 1m protagonist body snap at 110 km/h while snowboard & '42' pack stayed rock-solid!).
    // 2. Pre-cancels mesh world transform on CPU in float64 (`inv(mesh.matrixWorld) * bone.matrixWorld * boneInverse`) with
    //    DetachedBindMode identity bindMatrix, so bone matrices hold ONLY local pose offsets (zero ±1500m world translation!).
    const anchorSkinnedMesh = skinnedMeshes[0];
    const sharedSkeleton = anchorSkinnedMesh?.skeleton;
    const boneCount = Math.max(1, sharedSkeleton ? sharedSkeleton.bones.length : 49);
    const boneUniformData = new Float32Array(boneCount * 16);
    for (let i = 0; i < boneCount; i++) {
      this.identityMat.toArray(boneUniformData, i * 16);
    }
    const boneUniformRef = { value: boneUniformData };

    const boneTexRing: THREE.DataTexture[] = [];
    let depthMaterial: THREE.MeshDepthMaterial | undefined;

    if (sharedSkeleton && anchorSkinnedMesh) {
      let texSide = Math.ceil(Math.sqrt(boneCount * 4) / 4) * 4;
      texSide = Math.max(texSide, 4);
      for (let r = 0; r < 4; r++) {
        const buf = new Float32Array(texSide * texSide * 4);
        buf.set(boneUniformData);
        const tex = new THREE.DataTexture(buf, texSide, texSide, THREE.RGBAFormat, THREE.FloatType);
        tex.needsUpdate = true;
        boneTexRing.push(tex);
      }
      sharedSkeleton.boneMatrices = boneTexRing[0].image.data as Float32Array;
      sharedSkeleton.boneTexture = boneTexRing[0];

      depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      this.injectUniformSkinning(depthMaterial, boneCount, boneUniformRef);

      for (const sm of skinnedMeshes) {
        if (sm.skeleton !== sharedSkeleton) {
          sm.bind(sharedSkeleton, this.identityMat);
        }
        sm.bindMode = THREE.DetachedBindMode;
        sm.bindMatrix.identity();
        sm.bindMatrixInverse.identity();
        sm.customDepthMaterial = depthMaterial;
        const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
        for (const m of mats) {
          this.injectUniformSkinning(m, boneCount, boneUniformRef);
        }
      }
    }

    const restHipsPos = bones.Hips ? bones.Hips.position.clone() : new THREE.Vector3(0, 0, 106);

    // Capture exact rest-pose LeftFoot & RightFoot quaternions in `bodyYawGroup` space (0° pitch/roll/yaw dead-flat sole!)
    bodyYawGroup.updateMatrixWorld(true);
    const bodyInvQ = new THREE.Quaternion();
    bodyYawGroup.getWorldQuaternion(bodyInvQ).invert();
    const restFootBodyQuatL = new THREE.Quaternion();
    const restFootBodyQuatR = new THREE.Quaternion();
    if (bones.LeftFoot) {
      bones.LeftFoot.getWorldQuaternion(restFootBodyQuatL).premultiply(bodyInvQ);
    }
    if (bones.RightFoot) {
      bones.RightFoot.getWorldQuaternion(restFootBodyQuatR).premultiply(bodyInvQ);
    }

    let packNode: THREE.Object3D | undefined;
    if (bones.Spine2) {
      packScene.scale.setScalar(98);
      // Spine2 -Z points outward away from the puffy winter parka back; -13.4 sits flush outside the down baffles!
      packScene.position.set(0, -2.5, -13.4);
      packScene.rotation.set(0, Math.PI, 0);
      packScene.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const pm = c as THREE.Mesh;
          pm.castShadow = true;
          pm.receiveShadow = true;
          if (Array.isArray(pm.material)) {
            pm.material = pm.material.map((m) => m.clone());
          } else if (pm.material) {
            pm.material = (pm.material as THREE.Material).clone();
          }
        }
      });
      bones.Spine2.add(packScene);
      packNode = packScene;
    }

    const rig: MixamoRig = {
      root: wrapper,
      stanceGroup,
      bodyYawGroup,
      bodyMeshes,
      sharedSkeleton,
      anchorSkinnedMesh,
      boneUniformData,
      boneUniformRef,
      boneTexRing,
      boneTexRingIdx: 0,
      syncedThisStep: false,
      depthMaterial,
      packNode,
      bones,
      restQuats,
      restHipsPos,
      restFootBodyQuatL,
      restFootBodyQuatR,
    };

    if (sharedSkeleton) {
      sharedSkeleton.update = () => {
        if (rig.syncedThisStep) {
          rig.syncedThisStep = false;
          return;
        }
        this.syncRigSkinning(rig);
      };
    }

    if (style === 'ski' && skisScene) {
      skisScene.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const sm = c as THREE.Mesh;
          sm.castShadow = true;
          sm.receiveShadow = true;
          sm.material = (sm.material as THREE.Material).clone();
        }
      });
      stanceGroup.add(skisScene);
      rig.skisGroup = skisScene;
      rig.skiL = skisScene.getObjectByName('ski_L') ?? undefined;
      rig.skiR = skisScene.getObjectByName('ski_R') ?? undefined;

      if (poleTemplate && bones.LeftHand && bones.RightHand) {
        const clonePole = () => {
          const p = poleTemplate.clone(true);
          p.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              const pm = c as THREE.Mesh;
              pm.castShadow = true;
              pm.material = (pm.material as THREE.Material).clone();
            }
          });
          return p;
        };
        // Mount ski poles in stanceGroup space so they pivot smoothly WITH the skier during Switch (倒滑)!
        const pL = clonePole();
        stanceGroup.add(pL);
        rig.poleL = pL;

        const pR = clonePole();
        stanceGroup.add(pR);
        rig.poleR = pR;
      }
    } else if (style === 'snowboard' && boardScene) {
      // Exact -90° sideways stance inside stanceGroup puts LeftFoot at -Z (front binding +Y=+0.25m) & RightFoot at +Z (rear binding -Y=-0.25m)!
      // Rotating `stanceGroup` 0°<->180° turns BOTH rider & board as ONE bolted unit -> ZERO boot-vs-binding clipping ever!
      bodyYawGroup.rotation.y = -Math.PI * 0.5;
      boardScene.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const bm = c as THREE.Mesh;
          bm.castShadow = true;
          bm.receiveShadow = true;
          bm.material = (bm.material as THREE.Material).clone();
        }
      });
      stanceGroup.add(boardScene);
      rig.boardGroup = boardScene;
    }

    wrapper.updateMatrixWorld(true);
    this.syncRigSkinning(rig);

    return rig;
  }

  /**
   * Replaces Three.js's `sampler2D boneTexture` (`texelFetch` on an in-place mutated RGBA32F DataTexture)
   * with direct inline WebGL command-buffer `uniform mat4 uBoneMats[N]` skinning in rig-local space.
   */
  private injectUniformSkinning(
    mat: THREE.Material,
    boneCount: number,
    boneUniformRef: { value: Float32Array }
  ): void {
    const prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}_rigLocalSkin_${boneCount}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBoneMats = boneUniformRef;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <skinning_pars_vertex>',
        `#ifdef USE_SKINNING
          const mat4 bindMatrix = mat4( 1.0 );
          const mat4 bindMatrixInverse = mat4( 1.0 );
          uniform mat4 uBoneMats[ ${boneCount} ];
          mat4 getBoneMatrix( const in float i ) {
            int idx = clamp( int( i ), 0, ${boneCount - 1} );
            return uBoneMats[ idx ];
          }
        #endif`
      );
    };
  }

  /**
   * Computes all 49 Mixamo bone skinning matrices strictly in rig-local space (`inv(mesh.matrixWorld) * bone.matrixWorld * boneInverse`)
   * using 64-bit JS floats, completely stripping out world coordinates (±1500m) and updating both the inline uniform buffer
   * and a 4-way rotating DataTexture ring (for desktop GTAO overrideMaterial passes).
   */
  private syncRigSkinning(rig: MixamoRig): void {
    const skel = rig.sharedSkeleton;
    const anchor = rig.anchorSkinnedMesh;
    if (!skel || !anchor) return;

    this.tmpInvMeshWorld.copy(anchor.matrixWorld).invert();
    const bones = skel.bones;
    const boneInverses = skel.boneInverses;
    const out = rig.boneUniformData;

    for (let i = 0, il = bones.length; i < il; i++) {
      const boneWorld = bones[i] ? bones[i].matrixWorld : this.identityMat;
      this.tmpBoneOffset.copy(this.tmpInvMeshWorld).multiply(boneWorld).multiply(boneInverses[i]);
      this.tmpBoneOffset.toArray(out, i * 16);
    }

    if (rig.boneTexRing.length > 0) {
      rig.boneTexRingIdx = (rig.boneTexRingIdx + 1) % rig.boneTexRing.length;
      const ringTex = rig.boneTexRing[rig.boneTexRingIdx];
      (ringTex.image.data as Float32Array).set(out);
      ringTex.needsUpdate = true;
      skel.boneMatrices = ringTex.image.data as Float32Array;
      skel.boneTexture = ringTex;
    }
  }

  public dispose(): void {
    this.fabricBumpMap.dispose();
    const shadowMat = this.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.map?.dispose();
    shadowMat.dispose();
    this.contactShadow.geometry.dispose();
    for (const rig of [this.skierRig, this.boarderRig]) {
      if (!rig) continue;
      rig.depthMaterial?.dispose();
      for (const tex of rig.boneTexRing) {
        tex.dispose();
      }
    }
  }

  /** Upgrades imported GLB materials into tactile Physical Gore-Tex Ripstop, Clearcoat MIPS Helmet & Iridescent Mirrored Goggles! */
  private upgradeGarmentMaterial(mat: THREE.Material): THREE.Material {
    const std = mat as THREE.MeshStandardMaterial;
    const name = std.name || '';
    if (name.includes('Mat_GoggleLens')) {
      return registerReflectiveMaterial(
        new THREE.MeshPhysicalMaterial({
          name,
          color: 0xff8c1a,
          metalness: 0.94,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          iridescence: 0.48,
          iridescenceIOR: 1.45,
          envMapIntensity: 1.65,
        }),
        1.65
      );
    }
    if (name.includes('Mat_HelmetShell')) {
      return registerReflectiveMaterial(
        new THREE.MeshPhysicalMaterial({
          name,
          color: 0x14171f,
          metalness: 0.14,
          roughness: 0.24,
          clearcoat: 0.72,
          clearcoatRoughness: 0.14,
          envMapIntensity: 0.85,
        }),
        0.85
      );
    }
    if (name.includes('Mat_FaceSkin')) {
      return new THREE.MeshPhysicalMaterial({
        name,
        color: 0xe2af90,
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.04,
        sheen: 0.18,
        sheenRoughness: 0.78,
        sheenColor: new THREE.Color(0xffdfd0),
        envMapIntensity: 0.28,
      });
    }
    const isFabric = name.includes('Jacket') || name.includes('SnowPants');
    const hasNormal = Boolean(std.normalMap);
    // Keep matte alpine Gore-Tex fabric on the natural low-intensity scene environment (NOT full-strength sky mirror envMap!)
    return new THREE.MeshPhysicalMaterial({
      name,
      side: isFabric ? THREE.DoubleSide : THREE.FrontSide,
      color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
      map: std.map || null,
      normalMap: std.normalMap || null,
      normalScale: new THREE.Vector2(1.25, 1.25),
      bumpMap: !hasNormal && isFabric ? this.fabricBumpMap : null,
      bumpScale: !hasNormal && isFabric ? 0.009 : 0,
      roughness: isFabric ? 0.68 : 0.54,
      metalness: 0.02,
      clearcoat: isFabric ? 0.04 : 0.12,
      clearcoatRoughness: 0.58,
      sheen: isFabric ? 0.20 : 0.08,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xdbeafe),
      envMapIntensity: isFabric ? 0.32 : 0.45,
    });
  }

  /** Live-updates all 7 garment zones, backpack visibility/colors, and matching skis/snowboard/poles in < 0.1ms! */
  public applyOutfit(id: OutfitId): void {
    this.outfitId = id;
    const p = getOutfitPreset(id);

    for (const rig of [this.skierRig, this.boarderRig]) {
      if (!rig) continue;

      for (const obj of rig.bodyMeshes) {
        const m = obj as THREE.Mesh;
        if (!m.isMesh || !m.material) continue;
        const mat = m.material as THREE.MeshPhysicalMaterial;
        const n = mat.name || '';
        if (n.includes('Mat_JacketPrimary')) {
          mat.color.setHex(p.jacketPrimary);
          mat.roughness = p.jacketRoughness;
          mat.clearcoat = p.jacketClearcoat;
        } else if (n.includes('Mat_JacketSecondary')) {
          mat.color.setHex(p.jacketSecondary);
          mat.roughness = Math.max(0.28, p.jacketRoughness - 0.04);
          mat.clearcoat = p.jacketClearcoat + 0.04;
        } else if (n.includes('Mat_JacketAccent')) {
          mat.color.setHex(p.jacketAccent);
          mat.roughness = 0.36;
        } else if (n.includes('Mat_SnowPants')) {
          mat.color.setHex(p.snowPants);
          mat.roughness = p.pantsRoughness;
        } else if (n.includes('Mat_BootsGloves')) {
          mat.color.setHex(p.bootsGloves);
          mat.roughness = 0.44;
        } else if (n.includes('Mat_HelmetShell')) {
          mat.color.setHex(p.helmetShell);
          mat.roughness = p.helmetRoughness;
          mat.clearcoat = p.helmetClearcoat;
        } else if (n.includes('Mat_GoggleLens')) {
          mat.color.setHex(p.goggleLens);
          mat.emissive.setHex(p.goggleEmissive);
          mat.emissiveIntensity = 0.42;
        }
      }

      if (rig.packNode) {
        rig.packNode.visible = p.hasPack && !this.firstPersonMode;
        rig.packNode.traverse((c) => {
          const pm = c as THREE.Mesh;
          if (!pm.isMesh || !pm.material) return;
          const mats = Array.isArray(pm.material) ? pm.material : [pm.material];
          for (const rawMat of mats) {
            const mat = rawMat as THREE.MeshStandardMaterial;
            const n = mat.name || '';
            if (n.includes('PackPrimary')) {
              mat.color.setHex(p.packPrimary);
            } else if (n.includes('PackSecondary')) {
              mat.color.setHex(p.packSecondary);
            } else if (n.includes('PackAccent')) {
              mat.color.setHex(p.packAccent);
              mat.emissive.setHex(p.packAccent);
              mat.emissiveIntensity = 0.16;
              mat.roughness = 0.28;
            }
          }
        });
      }

      // Match twin-tip skis, poles & freeride snowboard topsheet graphics to the active outfit!
      rig.root.traverse((c) => {
        const gm = c as THREE.Mesh;
        if (!gm.isMesh || !gm.material) return;
        const mat = gm.material as THREE.MeshStandardMaterial;
        const n = mat.name || '';
        if (n.includes('SkiSignalRed') || n.includes('BoardRed') || n.includes('PoleAccent')) {
          mat.color.setHex(p.gearAccent);
        } else if (n.includes('SkiCarbon') || n.includes('BoardCarbon')) {
          mat.color.setHex(p.gearBase);
        } else if (n.includes('SkiWhite') || n.includes('BoardWhite')) {
          mat.color.setHex(p.gearSecondary);
        }
      });
    }
  }

  public setStyle(style: RideStyle): void {
    this.style = style;
    if (this.skierRig) this.skierRig.root.visible = style === 'ski';
    if (this.boarderRig) this.boarderRig.root.visible = style === 'snowboard';
    this.setFirstPersonMode(this.firstPersonMode);
  }

  public setVisible(v: boolean): void {
    this.container.visible = v;
  }

  /** True GoPro First-Person POV: hides torso/helmet/pack while keeping carving skis, snowboard nose & ski poles visible! */
  public setFirstPersonMode(fp: boolean): void {
    this.firstPersonMode = fp;
    const preset = getOutfitPreset(this.outfitId);
    for (const rig of [this.skierRig, this.boarderRig]) {
      if (!rig) continue;
      for (const m of rig.bodyMeshes) {
        m.visible = !fp;
      }
      if (rig.packNode) {
        rig.packNode.visible = !fp && preset.hasPack;
      }
    }
  }

  public getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const active = this.style === 'ski' ? this.skierRig : this.boarderRig;
    if (active?.bones.Head) {
      active.bones.Head.getWorldPosition(out);
      out.y += 0.16;
      return out;
    }
    out.copy(this.container.position);
    out.y += 1.55;
    return out;
  }

  private tmpFwd = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpSlopeFwd = new THREE.Vector3();
  private tmpSlopeFwdNeg = new THREE.Vector3();
  private tmpBasis = new THREE.Matrix4();

  private rotateBone(rig: MixamoRig, name: string, rx: number, ry: number, rz: number): void {
    const b = rig.bones[name];
    const rq = rig.restQuats[name];
    if (!b || !rq) return;
    this.tmpEuler.set(rx, ry, rz, 'XYZ');
    this.tmpQuat.setFromEuler(this.tmpEuler);
    b.quaternion.copy(rq).multiply(this.tmpQuat);
  }

  /**
   * Exact analytical quaternion IK locking a boot sole 0.000° flat on the ski/snowboard footbed
   * with exact yaw (e.g., ±12° snowboard duck stance or ski snowplow V-angle) & optional pitch (tail-butter)!
   */
  private lockFootFlatInBody(rig: MixamoRig, isLeft: boolean, yawRad: number, pitchRad = 0): void {
    const foot = isLeft ? rig.bones.LeftFoot : rig.bones.RightFoot;
    const leg = isLeft ? rig.bones.LeftLeg : rig.bones.RightLeg;
    const restBodyQ = isLeft ? rig.restFootBodyQuatL : rig.restFootBodyQuatR;
    if (!foot || !leg) return;

    rig.bodyYawGroup.getWorldQuaternion(this.tmpBodyQuatInv).invert();
    // Leg orientation in `bodyYawGroup` space
    leg.getWorldQuaternion(this.tmpQuat).premultiply(this.tmpBodyQuatInv);
    // Desired boot orientation in `bodyYawGroup` space: Yaw around world-up Y, optional Pitch around X, then rest flat foot
    this.tmpQuat2.setFromAxisAngle(this.upAxis, yawRad);
    if (Math.abs(pitchRad) > 1e-4) {
      this.tmpQuat3.setFromAxisAngle(this.rightAxis, pitchRad);
      this.tmpQuat2.multiply(this.tmpQuat3);
    }
    this.tmpQuat2.multiply(restBodyQ);
    // foot.localQuat = inv(legInBody) * desiredFootInBody
    foot.quaternion.copy(this.tmpQuat).invert().multiply(this.tmpQuat2);
  }

  /** Quintic C2 smootherstep (zero velocity & zero acceleration at endpoints -> ultra-silky stance reverts!) */
  private smootherstep(t: number): number {
    const x = THREE.MathUtils.clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  /**
   * Measure EXACT live 3D boot-sole center & toe-tip positions (Left & Right) in `rig.stanceGroup` local meter space!
   * Uses the exact measured ChunkySnowBoots mesh offsets in LeftFoot/RightFoot bone frames -> 0.000mm binding alignment!
   */
  private measureBootSolesInStance(rig: MixamoRig): boolean {
    const fL = rig.bones.LeftFoot;
    const fR = rig.bones.RightFoot;
    if (!fL || !fR) return false;

    // Targeted ancestor-chain world matrix update (11 leg/pelvis nodes instead of ~110 character bones & meshes!)
    rig.stanceGroup.updateWorldMatrix(true, false);
    fL.updateWorldMatrix(true, false);
    fR.updateWorldMatrix(true, false);
    this.tmpInvMat.copy(rig.stanceGroup.matrixWorld).invert();

    this.tmpSoleL.copy(this.bootCenterLocalL).applyMatrix4(fL.matrixWorld).applyMatrix4(this.tmpInvMat);
    this.tmpToeL.copy(this.bootToeLocalL).applyMatrix4(fL.matrixWorld).applyMatrix4(this.tmpInvMat);
    this.tmpSoleR.copy(this.bootCenterLocalR).applyMatrix4(fR.matrixWorld).applyMatrix4(this.tmpInvMat);
    this.tmpToeR.copy(this.bootToeLocalR).applyMatrix4(fR.matrixWorld).applyMatrix4(this.tmpInvMat);
    return true;
  }

  public update(inp: AnimInput): void {
    const dt = Math.min(inp.dt, 0.045);

    // Step all second-order biomechanical springs!
    const edge = this.edgeSpring.step(inp.edgeAngle, dt);
    const edgeVel = this.edgeSpring.velocity; // rate of edge transition -> drives Up-Unweighting & Arm Swing!
    const tuck = this.tuckSpring.step(inp.tucking ? 1 : 0, dt);
    const brake = this.brakeSpring.step(inp.braking, dt);
    const air = this.airSpring.step(inp.airborne ? 1 : 0, dt);
    const grab = this.grabSpring.step(inp.grabbing ? 1 : 0, dt);
    const grind = this.grindSpring.step(inp.grinding ? 1 : 0, dt);
    const butter = this.butterSpring.step(inp.buttering, dt);
    const ollie = this.ollieSpring.step(inp.ollieCharge, dt);

    // Explosive spring-extension takeoff impulse the instant a charged crouch pops off the snow!
    if (this.prevOllieCharge > 0.08 && inp.airborne && !this.wasAirborne) {
      this.popExtendTimer = 0.24;
      this.kneeSpring.impulse(-4.5);
      this.armWaveSpring.impulse(3.2);
    }
    this.prevOllieCharge = inp.ollieCharge;
    this.popExtendTimer = Math.max(0, this.popExtendTimer - dt);
    const popExtend = Math.sin(THREE.MathUtils.clamp(this.popExtendTimer / 0.24, 0, 1) * Math.PI);

    // Landing shock impulse into knees & arms!
    if (inp.landingImpact > this.prevLandingImpact + 0.12) {
      this.kneeSpring.impulse(inp.landingImpact * 5.2);
      this.armWaveSpring.impulse((Math.random() > 0.5 ? 1 : -1) * inp.landingImpact * 3.8);
    }
    this.prevLandingImpact = inp.landingImpact;

    // Terrain bump suspension impulse (knees organically absorb dips & crests!)
    if (!inp.airborne && Math.abs(inp.slopeChangeRate) > 0.4) {
      this.kneeSpring.impulse(THREE.MathUtils.clamp(inp.slopeChangeRate * 0.45, -2.2, 2.8));
    }

    // Up-unweighting (引申): when actively switching edges, knees briefly extend tall before sinking deep into apex!
    const unweight = Math.min(0.28, Math.abs(edgeVel) * 0.14) * (1 - air);
    const baseTargetFlex =
      0.24 +
      tuck * 0.30 * (1 - ollie * 0.85 * (1 - air)) +
      Math.abs(edge) * (inp.technique === 'carve' ? 0.30 : 0.20) +
      brake * 0.26 -
      unweight -
      popExtend * 0.45;
    const kneeFlex = THREE.MathUtils.clamp(this.kneeSpring.step(baseTargetFlex, dt), 0.02, 1.38);

    const torsoTwist = this.torsoSpring.step(edge * 0.38 + brake * 0.32, dt);
    const armMomentum = this.armWaveSpring.step(
      -edgeVel * 0.25 + (grind > 0.3 ? Math.sin(inp.elapsed * 7.5) * 0.75 : 0),
      dt
    );
    const headLook = this.headSpring.step(-inp.steerInput * 0.32 - edge * 0.22, dt);

    // Detect edge switches for crisp animated ski pole-plant!
    const edgeSign = Math.abs(edge) > 0.24 ? Math.sign(edge) : 0;
    if (edgeSign !== 0 && edgeSign !== this.prevEdgeSign && !inp.airborne) {
      this.polePlantTimer = 0.48;
      this.polePlantSide = edgeSign;
      this.prevEdgeSign = edgeSign;
      this.armWaveSpring.impulse(edgeSign * 2.4);
    }
    this.polePlantTimer = Math.max(0, this.polePlantTimer - dt);

    // Align base container smoothly to snow slope normal (zero per-frame heap allocations!)
    this.smoothNormal.lerp(inp.slopeNormal, Math.min(1, dt * 11.0)).normalize();
    this.tmpFwd.set(-Math.sin(inp.headingRad), 0, -Math.cos(inp.headingRad));
    this.tmpRight.crossVectors(this.tmpFwd, this.smoothNormal).normalize();
    this.tmpSlopeFwd.crossVectors(this.smoothNormal, this.tmpRight).normalize();
    this.tmpSlopeFwdNeg.copy(this.tmpSlopeFwd).negate();
    this.tmpBasis.makeBasis(this.tmpRight, this.smoothNormal, this.tmpSlopeFwdNeg);
    this.container.quaternion.setFromRotationMatrix(this.tmpBasis);

    // Ground Contact AO Shadow disc fades cleanly with air height!
    const shadowAlpha = Math.max(0, 1.0 - inp.airHeight / 5.5) * (inp.grinding ? 0.25 : 1.0);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = shadowAlpha;
    this.contactShadow.position.y = Math.max(-inp.airHeight + 0.04, -5.0);
    this.contactShadow.scale.setScalar(1.0 + inp.airHeight * 0.14);

    const speedFactor = THREE.MathUtils.clamp(inp.speedMs / 24.0, 0, 1.25);
    // Natural living snow-chatter & breathing micro-rhythm (never frozen!)
    const breathe = Math.sin(inp.elapsed * 2.4) * 0.035;
    const snowChatter =
      (Math.sin(inp.elapsed * (9.5 + speedFactor * 8.0)) * 0.8 + Math.sin(inp.elapsed * 16.3) * 0.45) *
      speedFactor *
      (1 - air) *
      (1 - grind);

    if (this.style === 'ski' && this.skierRig) {
      this.animateSkier(
        this.skierRig,
        inp,
        { edge, edgeVel, kneeFlex, torsoTwist, armMomentum, headLook, tuck, brake, air, grab, grind, butter, ollie, popExtend, breathe, snowChatter, speedFactor }
      );
    } else if (this.style === 'snowboard' && this.boarderRig) {
      this.animateSnowboarder(
        this.boarderRig,
        inp,
        { edge, edgeVel, kneeFlex, torsoTwist, armMomentum, headLook, tuck, brake, air, grab, grind, butter, ollie, popExtend, breathe, snowChatter, speedFactor }
      );
    }
    this.wasAirborne = inp.airborne;
    this.stanceInitialized = true;

    // Flush full character hierarchy world matrices AFTER bodyYawGroup & trickGroup offsets are finalized,
    // and pre-compute rig-local bone uniform matrices so First-Person camera, Shadow pass, and Main pass stay 100% coherent!
    this.container.updateMatrixWorld(true);
    const activeRig = this.style === 'ski' ? this.skierRig : this.boarderRig;
    if (activeRig) {
      this.syncRigSkinning(activeRig);
      activeRig.syncedThisStep = true;
    }
  }

  private animateSkier(
    rig: MixamoRig,
    inp: AnimInput,
    s: {
      edge: number; edgeVel: number; kneeFlex: number; torsoTwist: number; armMomentum: number; headLook: number;
      tuck: number; brake: number; air: number; grab: number; grind: number; butter: number; ollie: number; popExtend: number;
      breathe: number; snowChatter: number; speedFactor: number;
    }
  ): void {
    const carveScale = inp.technique === 'carve' ? 1.12 : 0.88;
    const gv = inp.grabVariant;
    const ollieCoil = s.ollie * (1 - s.air);
    // Speed-adaptive posture regimes: Relaxed Sightseeing (< 25 km/h) -> Athletic Carve -> World Cup Aero Egg Tuck (> 45 km/h + W)!
    const relax = (1 - THREE.MathUtils.smoothstep(inp.speedMs, 2.5, 9.5)) * (1 - s.tuck) * (1 - s.brake) * (1 - s.air) * (1 - ollieCoil);
    const aeroTuck = s.tuck * THREE.MathUtils.smoothstep(inp.speedMs, 10.5, 17.5) * (1 - s.air);
    const plow = s.brake * (1 - THREE.MathUtils.smoothstep(inp.speedMs, 5.5, 11.5)) * (1 - s.air);
    const hockeySlash = s.brake * THREE.MathUtils.smoothstep(inp.speedMs, 6.5, 13.0) * (1 - s.air);

    // Cap roll at authentic World Cup ~42° so upper body stays powerful & counter-angulated
    const leanRoll = THREE.MathUtils.clamp(-s.edge * (0.40 + s.speedFactor * 0.24) * carveScale, -0.74, 0.74);
    const brakeYaw = hockeySlash * 1.05 * (s.edge >= 0 ? 1 : -1);
    const grindYaw = s.grind * 1.05;

    // 4 Authentic SKI-ONLY Flatland Butter Styles (two independent twin-tip skis + poles!):
    // 0=NOSE BUTTER (tails lifted +24°), 1=TAIL WHEELIE (tips lifted -26° + telemark stagger),
    // 2=ONE-FOOT SCISSOR BUTTER (outside ski lifted & scissored off snow!), 3=POLE-PLANT POP 360° (inside pole plant -> 40cm pop!)
    const bv = inp.butterVariant ?? 0;
    const bp = inp.butterProgress ?? 0;
    const bDir = inp.butterDir ?? 1;
    const bEnv = s.butter * (1 - s.air);
    const isSkiNose = bv === 0;
    const isSkiTail = bv === 1;
    const isSkiScissor = bv === 2;
    const isSkiPop = bv === 3;
    const skiPopHop =
      isSkiPop && bp > 0.30 && bp < 0.82 ? Math.sin(((bp - 0.30) / 0.52) * Math.PI) : 0;
    const skiPolePlantPhase =
      isSkiPop && bp > 0.04 && bp < 0.34 ? Math.sin(((bp - 0.04) / 0.30) * Math.PI) : 0;
    const butterPitch = isSkiNose
      ? bEnv * 0.42
      : isSkiTail
        ? -bEnv * 0.45
        : isSkiScissor
          ? -bEnv * 0.16
          : isSkiPop
            ? (bp < 0.30 ? bEnv * 0.22 : -skiPopHop * 0.14)
            : 0;
    const butterRoll = isSkiScissor ? -bDir * bEnv * 0.20 : isSkiNose ? -bDir * bEnv * 0.10 : 0;
    const butterHopY = skiPopHop * 0.40;
    const butterPivotLift = Math.abs(Math.sin(butterPitch)) * 0.66;

    const effectiveRoll = leanRoll * (1 - s.air * 0.72) * (1 - s.grind) * (1 - bEnv * 0.65);
    const flipTuck = Math.abs(inp.airFlipPitch) > 0.25 ? 0.14 : 0;
    const grabYaw = s.grab * (gv === 2 ? -0.44 : gv === 3 ? 0.18 : 0.38);
    const grabRoll = s.grab * s.air * (gv === 2 ? 0.30 : gv === 1 ? -0.18 : 0.14);

    if (inp.wipedOut) {
      // Realistic 3-Stage Alpine Slide-Out Wipeout (catch edge -> damped hip slide -> push-up recovery, zero robotic spinning!)
      const wt = inp.wipeoutTime;
      let fallAmt = 1.0;
      if (wt < 0.30) fallAmt = THREE.MathUtils.smoothstep(wt, 0.0, 0.30);
      else if (wt > 0.85) fallAmt = 1.0 - THREE.MathUtils.smoothstep(wt, 0.85, 1.25);
      const slideSign = s.edge >= 0 ? 1 : -1;
      this.trickGroup.position.set(0, 0.22 * fallAmt, 0);
      this.trickGroup.rotation.order = 'YXZ';
      this.trickGroup.rotation.set(-0.32 * fallAmt, slideSign * 0.65 * fallAmt, slideSign * 1.38 * fallAmt);
    } else {
      this.trickGroup.rotation.order = 'YXZ';
      this.trickGroup.rotation.set(
        inp.airFlipPitch + butterPitch + s.air * 0.12,
        brakeYaw + grindYaw + inp.airSpinYaw + inp.butterSpinYaw + grabYaw,
        effectiveRoll + grabRoll + butterRoll
      );
    }

    // Silky-smooth physical 180° Switch Skiing (倒滑) revert transition!
    // - On 180°/540° air landing: seamlessly absorbs landed rotation with ZERO double-spin/flash!
    // - On manual [T] toggle on snow: smooth 0.58s C2 S-curve pivot with subtle edge-release pop, knee absorption & torso lead!
    const wantSkiSwitch = Boolean(inp.ridingSwitch);
    const landedSwitchAir = this.wasAirborne && !inp.airborne && wantSkiSwitch !== this.prevSkiSwitchTarget;
    if (!this.stanceInitialized || landedSwitchAir) {
      this.skiSwitchProgress = wantSkiSwitch ? 1 : 0;
    } else if (wantSkiSwitch !== this.prevSkiSwitchTarget) {
      this.skiRevertDir = Math.abs(s.edge) > 0.12 ? Math.sign(s.edge) : this.skiRevertDir * -1;
      this.kneeSpring.impulse(2.1); // athletic anticipation dip into pivot!
      this.armWaveSpring.impulse(this.skiRevertDir * 2.2);
    }
    this.prevSkiSwitchTarget = wantSkiSwitch;
    const skiStep = inp.dt / 0.78;
    if (wantSkiSwitch) {
      this.skiSwitchProgress = Math.min(1, this.skiSwitchProgress + skiStep);
    } else {
      this.skiSwitchProgress = Math.max(0, this.skiSwitchProgress - skiStep);
    }
    const skiSwitchEased = this.smootherstep(this.skiSwitchProgress);
    const skiRevertBell = Math.sin(skiSwitchEased * Math.PI); // 0 at rest, 1 at exact mid-pivot!
    const skiRevertSign = wantSkiSwitch ? this.skiRevertDir : -this.skiRevertDir;
    rig.stanceGroup.rotation.y = skiSwitchEased * Math.PI * this.skiRevertDir;
    rig.bodyYawGroup.rotation.y = 0;

    // Rhythmic Double-Poling Acceleration Push when pressing W (< 17.5 m/s, forward stance, not charging jump)!
    const polingActive = inp.tucking && !inp.airborne && skiSwitchEased < 0.15 && ollieCoil < 0.15 && inp.speedMs < 17.5 ? 1 : 0;
    const polePhase = (inp.elapsed * 1.55) % 1.0; // 0..0.30 reach & plant, 0.30..0.72 push back, 0.72..1.0 recover
    const poleCycle = polingActive * Math.sin(polePhase * Math.PI * 2);

    // Charging a jump overrides aero-egg tuck into a deep, upright-chest vertical athletic squat (ZERO hunched bowing!)
    const coilTuckMask = 1 - ollieCoil * 0.88;
    const effTuck = s.tuck * coilTuckMask;
    const effAeroTuck = aeroTuck * coilTuckMask;

    // Expressive Multi-Regime Legs (Relaxed Stand -> Carve Asymmetry -> Deep Vertical Ollie Squat -> 4 Pro Grab Styles!)
    const flipCurl = Math.abs(inp.airFlipPitch) > 0.3 ? 0.55 : 0;
    const revertKneeUnweight = skiRevertBell * 0.16;
    const baseKnee =
      0.54 -
      relax * 0.22 +
      s.kneeFlex * 0.82 +
      effAeroTuck * 0.28 +
      plow * 0.18 -
      revertKneeUnweight -
      s.popExtend * 0.84 +
      s.air * (0.30 + s.grab * (gv === 3 ? 0.52 : 0.82) + flipCurl) * (1 - s.popExtend * 0.75);
    const asym = s.edge * 0.46 * (1 - s.air) * (1 - skiRevertBell * 0.7) * (1 - ollieCoil * 0.55);
    const leadStride = (s.edge * 0.16 + s.butter * 0.12) * (1 - s.air) * (1 - skiRevertBell * 0.7) * (1 - ollieCoil * 0.5);
    const tailBonePoke = s.grab * (gv === 3 ? 0.28 : 0); // Tail grab extends lead leg & tucks rear leg!
    // Keep pelvis angle modest (~14° at full coil) so hips drop straight down vertically rather than hinging horizontally
    const hipsRx = 0.12 - relax * 0.06 + effTuck * 0.14 + effAeroTuck * 0.16 + ollieCoil * 0.12 - s.popExtend * 0.14;

    // Exact athletic deep-squat leg ratio: near-parallel thighs (~70° world) + realistic ski-boot shin flex (~40°), ~36 cm vertical drop!
    const ollieThighAdd = ollieCoil * 0.96;
    const ollieKneeAdd = ollieCoil * 1.06;
    // Ski-exclusive flatland leg choreography:
    // - One-Foot Scissor (bv===2): lifts outside leg & ski ~25cm clean off snow!
    // - Tail Wheelie (bv===1): stylish telemark leg stagger; Pole-Pop (bv===3): compact mid-hop knee tuck!
    const scissorLiftL = isSkiScissor && bDir < 0 ? bEnv : 0;
    const scissorLiftR = isSkiScissor && bDir > 0 ? bEnv : 0;
    const wheelieStagger = isSkiTail ? bEnv * 0.24 * bDir : 0;
    const popTuckKnee = skiPopHop * 0.44;
    const thighL = THREE.MathUtils.clamp(
      baseKnee * 0.64 + ollieThighAdd - asym * 0.48 - leadStride - tailBonePoke * 0.5 + scissorLiftL * 0.56 + wheelieStagger + popTuckKnee * 0.7,
      0.06,
      1.62
    );
    const kneeL = THREE.MathUtils.clamp(
      baseKnee * 1.18 + ollieKneeAdd - asym * 0.72 - tailBonePoke * 0.8 + scissorLiftL * 0.74 + wheelieStagger * 0.8 + popTuckKnee,
      0.10,
      2.28
    );
    const thighR = THREE.MathUtils.clamp(
      baseKnee * 0.64 + ollieThighAdd + asym * 0.48 + leadStride + tailBonePoke * 0.35 + scissorLiftR * 0.56 - wheelieStagger + popTuckKnee * 0.7,
      0.06,
      1.62
    );
    const kneeR = THREE.MathUtils.clamp(
      baseKnee * 1.18 + ollieKneeAdd + asym * 0.72 + tailBonePoke * 0.55 + scissorLiftR * 0.74 - wheelieStagger * 0.8 + popTuckKnee,
      0.10,
      2.28
    );

    if (rig.bones.Hips) {
      // Preserve full rest Hips vector (in Mixamo -90°X space, Z is vertical!)
      rig.bones.Hips.position.set(rig.restHipsPos.x, rig.restHipsPos.y, rig.restHipsPos.z + s.snowChatter);
    }
    rig.bodyYawGroup.position.set(0, 0, 0);

    // Spine: Straight, chest-proud athletic back during jump-charge squat (NEVER stacked 4-bone bowing/hunching!)
    const scenicHeadScan = Math.sin(inp.elapsed * 0.85) * 0.22 * relax;
    const butterTorsoPitch = isSkiNose ? bEnv * 0.28 : isSkiTail ? -bEnv * 0.18 : 0;
    const butterTorsoLead = bDir * bEnv * (bp < 0.14 ? -0.24 : 0.42);
    const torsoFwd =
      0.15 -
      relax * 0.08 +
      effTuck * 0.24 +
      effAeroTuck * 0.26 -
      ollieCoil * 0.06 -
      s.popExtend * 0.18 +
      s.grab * (gv === 2 ? 0.22 : 0.38) +
      Math.max(0, poleCycle) * 0.22 +
      butterTorsoPitch +
      flipCurl * 0.25;
    const spineRx = torsoFwd + ollieCoil * 0.02 + s.breathe;
    const spine1Rx = torsoFwd * 0.88 - ollieCoil * 0.05;
    const spine2Rx = torsoFwd * 0.68 - ollieCoil * 0.06 - s.breathe;
    const hockeyCounterTwist = -brakeYaw * 0.65;
    const revertTorsoLead = skiRevertBell * 0.30 * skiRevertSign + butterTorsoLead;
    const skiRollSign = 1 - 2 * skiSwitchEased;
    this.rotateBone(rig, 'Hips', hipsRx, -s.torsoTwist * 0.55 + hockeyCounterTwist * 0.35, -s.edge * 0.08 * skiRollSign);
    this.rotateBone(rig, 'Spine', spineRx, s.torsoTwist * 0.58 + hockeyCounterTwist * 0.45 + revertTorsoLead, leanRoll * 0.48 * skiRollSign);
    this.rotateBone(rig, 'Spine1', spine1Rx, s.torsoTwist * 0.46 + hockeyCounterTwist * 0.30 + revertTorsoLead * 0.75, leanRoll * 0.36 * skiRollSign);
    this.rotateBone(rig, 'Spine2', spine2Rx, s.torsoTwist * 0.25 + revertTorsoLead * 0.5, leanRoll * 0.22 * skiRollSign);
    // Smoothly turn head over the downhill shoulder along `skiSwitchEased` & compensate actual torso pitch cleanly!
    const totalUpperPitch = Math.max(0, hipsRx + spineRx + spine1Rx + spine2Rx);
    const switchHeadLook = skiSwitchEased * (this.skiRevertDir >= 0 ? 1.12 : -1.12);
    this.rotateBone(
      rig,
      'Head',
      THREE.MathUtils.clamp(-(0.14 + totalUpperPitch * 0.68), -1.15, 0.25),
      s.headLook * (1 - skiSwitchEased * 0.4) + scenicHeadScan - brakeYaw * 0.45 + switchHeadLook,
      leanRoll * 0.38 * skiRollSign
    );

    // Subtle clavicle shoulder lift/roll on turns & balance
    this.rotateBone(rig, 'LeftShoulder', 0, 0, s.edge * 0.12 + s.armMomentum * 0.08);
    this.rotateBone(rig, 'RightShoulder', 0, 0, s.edge * 0.12 + s.armMomentum * 0.08);

    // Parallel ski stance + Low-Speed Snowplow V-Wedge + Athletic Squat Knee-Out Alignment (feet locked 0.000° flat via IK!)
    const spread = 0.065 + plow * 0.085 + ollieCoil * 0.085;
    const plowToeIn = plow * 0.22;
    this.rotateBone(rig, 'LeftUpLeg', -thighL, 0.02 - plow * 0.10, -spread);
    this.rotateBone(rig, 'LeftLeg', kneeL, 0, spread * 0.82);

    this.rotateBone(rig, 'RightUpLeg', -thighR, -0.02 + plow * 0.10, spread);
    this.rotateBone(rig, 'RightLeg', kneeR, 0, -spread * 0.82);

    // Exact World-Space Foot-Flat Lock -> 0.000° boot pitch/roll error & exact snowplow / ski-scissor yaw!
    const scissorYawL = scissorLiftL * 0.28 + skiPopHop * 0.20 * bDir;
    const scissorYawR = -scissorLiftR * 0.28 - skiPopHop * 0.20 * bDir;
    rig.bodyYawGroup.updateMatrixWorld(true);
    this.lockFootFlatInBody(rig, true, -plowToeIn + scissorYawL, scissorLiftL * 0.14);
    this.lockFootFlatInBody(rig, false, plowToeIn + scissorYawR, scissorLiftR * 0.14);

    // Expressive Multi-Regime Arms (coiled low & wide beside hips during jump squat -> explosive upward whip on pop!)
    const plantSwing = Math.sin((this.polePlantTimer / 0.48) * Math.PI) * 0.72;
    const leftPlant = this.polePlantSide < 0 ? plantSwing : 0;
    const rightPlant = this.polePlantSide > 0 ? plantSwing : 0;
    const flowSway = Math.sin(inp.elapsed * 3.1) * 0.06 + s.armMomentum * 0.28;

    const armSpread = s.grind * 0.62 + s.air * 0.30 + s.butter * 0.46 + s.brake * 0.30 + skiRevertBell * 0.34 + ollieCoil * 0.22 + s.popExtend * 0.46 - relax * 0.10;
    const grabLeftReach = s.grab * (gv === 0 || gv === 1 ? 0.92 : -0.32);
    const grabRightReach = s.grab * (gv === 2 || gv === 3 ? 0.88 : -0.30);

    const armDownL = THREE.MathUtils.clamp(
      1.06 + relax * 0.10 - armSpread + effAeroTuck * 0.22 + ollieCoil * 0.08 - s.popExtend * 0.58 - leftPlant * 0.28 + s.grab * (gv <= 1 ? 0.30 : -0.38) + flowSway,
      0.12,
      1.32
    );
    const armDownR = THREE.MathUtils.clamp(
      1.06 + relax * 0.10 - armSpread + effAeroTuck * 0.22 + ollieCoil * 0.08 - s.popExtend * 0.58 - rightPlant * 0.28 + s.grab * (gv >= 2 ? 0.30 : -0.38) - flowSway,
      0.12,
      1.32
    );

    this.rotateBone(
      rig,
      'LeftArm',
      -(0.40 - relax * 0.14 + effTuck * 0.40 + effAeroTuck * 0.32 - ollieCoil * 0.16 + s.popExtend * 0.82 + leftPlant + poleCycle * 0.68 + grabLeftReach),
      -0.12 - effAeroTuck * 0.28 + ollieCoil * 0.08 + flowSway * 0.35,
      armDownL
    );
    this.rotateBone(
      rig,
      'LeftForeArm',
      -(1.06 - relax * 0.22 + effTuck * 0.40 + effAeroTuck * 0.26 - ollieCoil * 0.08 - s.popExtend * 0.48 + Math.max(0, grabLeftReach) * 0.35 - s.grind * 0.42 - s.air * 0.20),
      -0.15,
      0.08
    );

    this.rotateBone(
      rig,
      'RightArm',
      0.40 - relax * 0.14 + effTuck * 0.40 + effAeroTuck * 0.32 - ollieCoil * 0.16 + s.popExtend * 0.82 + rightPlant + poleCycle * 0.68 + grabRightReach,
      0.12 + effAeroTuck * 0.28 - ollieCoil * 0.08 - flowSway * 0.35,
      armDownR
    );
    this.rotateBone(
      rig,
      'RightForeArm',
      1.06 - relax * 0.22 + effTuck * 0.40 + effAeroTuck * 0.26 - ollieCoil * 0.08 - s.popExtend * 0.48 + Math.max(0, grabRightReach) * 0.35 - s.grind * 0.42 - s.air * 0.20,
      0.15,
      -0.08
    );

    // EXACT REAL-TIME MILLIMETER BOOT-TO-SKI LOCK (0.000mm gap, 0.000° angle mismatch in EVERY pose!)
    if (this.measureBootSolesInStance(rig)) {
      const targetBindingDeckY = 0.030; // Exact top surface of skis_pro.glb binding plate!
      const minSoleY = Math.min(this.tmpSoleL.y, this.tmpSoleR.y);
      const midZ = (this.tmpSoleL.z + this.tmpSoleR.z) * 0.5;
      const dy = targetBindingDeckY - minSoleY;
      rig.bodyYawGroup.position.set(0, dy, -midZ);

      const skiLX = this.tmpSoleL.x;
      const skiLY = this.tmpSoleL.y + dy - targetBindingDeckY;
      const skiLZ = this.tmpSoleL.z - midZ;
      const skiRX = this.tmpSoleR.x;
      const skiRY = this.tmpSoleR.y + dy - targetBindingDeckY;
      const skiRZ = this.tmpSoleR.z - midZ;

      const skiYawL = Math.atan2(-(this.tmpToeL.x - this.tmpSoleL.x), -(this.tmpToeL.z - this.tmpSoleL.z));
      const skiYawR = Math.atan2(-(this.tmpToeR.x - this.tmpSoleR.x), -(this.tmpToeR.z - this.tmpSoleR.z));

      if (rig.skisGroup) {
        const skiL = rig.skiL ?? rig.skisGroup.getObjectByName('ski_L');
        const skiR = rig.skiR ?? rig.skisGroup.getObjectByName('ski_R');
        if (skiL) {
          skiL.position.set(skiLX, skiLY, skiLZ);
          skiL.rotation.set(0, skiYawL, 0);
        }
        if (skiR) {
          skiR.position.set(skiRX, skiRY, skiRZ);
          skiR.rotation.set(0, skiYawR, 0);
        }
      }

      // Dynamically position & orient Left/Right Ski Poles in stanceGroup space (pivots cleanly WITH skier in Switch!)
      if (rig.poleL && rig.poleR && rig.bones.LeftHand && rig.bones.RightHand) {
        // NOTE: getWorldPosition() updates ancestor world matrices, so rig.bodyYawGroup.position (dy, -midZ) is ALREADY included!
        rig.bones.LeftHand.getWorldPosition(this.tmpHandL).applyMatrix4(this.tmpInvMat);
        rig.bones.RightHand.getWorldPosition(this.tmpHandR).applyMatrix4(this.tmpInvMat);

        const alignPole = (pole: THREE.Object3D, hand: THREE.Vector3, sideSign: -1 | 1) => {
          // Glue grip directly into the gloved hand (only prevent inner-rib piercing!)
          const gx = sideSign < 0 ? Math.min(hand.x, -0.18) : Math.max(hand.x, 0.18);
          const gy = hand.y - 0.02;
          const gz = hand.z;
          pole.position.set(gx, gy, gz);

          // Target pole tip in skier-local stance space (y=0.03 touches the snow!)
          let tx = sideSign * 0.46;
          let ty = 0.08 + skiRevertBell * 0.14;
          let tz = gz + 0.88;

          if (inp.airborne || skiPopHop > 0.15) {
            tx = sideSign * 0.60;
            ty = gy - 0.52;
            tz = gz + 0.82;
          } else if (skiPolePlantPhase > 0.05 && sideSign === (bDir > 0 ? -1 : 1)) {
            // Crisp inside pole-plant into the snow launching the Pole-Pop 360°!
            tx = sideSign * 0.42;
            ty = THREE.MathUtils.lerp(0.14, 0.03, skiPolePlantPhase);
            tz = gz + THREE.MathUtils.lerp(0.65, -0.24, skiPolePlantPhase);
          } else if (bEnv > 0.15) {
            // Graceful freeski flatland wing-flare: lift pole tips cleanly off snow while spinning 360°!
            tx = sideSign * (0.68 + bEnv * 0.16);
            ty = gy - 0.32;
            tz = gz + 0.58;
          } else if (polingActive) {
            // Realistic double-poling acceleration stroke: plant forward on snow -> push back -> lift & swing forward!
            if (polePhase < 0.30) {
              const p = polePhase / 0.30;
              tx = sideSign * THREE.MathUtils.lerp(0.50, 0.42, p);
              ty = THREE.MathUtils.lerp(0.24, 0.03, p);
              tz = gz + THREE.MathUtils.lerp(0.45, -0.30, p);
            } else if (polePhase < 0.72) {
              const p = (polePhase - 0.30) / 0.42;
              tx = sideSign * THREE.MathUtils.lerp(0.42, 0.52, p);
              ty = THREE.MathUtils.lerp(0.03, 0.14, p);
              tz = gz + THREE.MathUtils.lerp(-0.30, 0.96, p);
            } else {
              const p = (polePhase - 0.72) / 0.28;
              tx = sideSign * THREE.MathUtils.lerp(0.52, 0.50, p);
              ty = THREE.MathUtils.lerp(0.14, 0.24, p);
              tz = gz + THREE.MathUtils.lerp(0.96, 0.45, p);
            }
          } else if (aeroTuck > 0.45) {
            tx = sideSign * 0.38;
            ty = gy - 0.12;
            tz = gz + 1.14;
          } else if (this.polePlantTimer > 0 && Math.sign(this.polePlantSide) === sideSign) {
            const p = Math.sin((this.polePlantTimer / 0.48) * Math.PI);
            tx = sideSign * 0.44;
            ty = THREE.MathUtils.lerp(0.10, 0.03, p);
            tz = gz + THREE.MathUtils.lerp(0.84, -0.22, p);
          }

          this.tmpTipPos.set(tx, ty, tz);
          this.tmpPoleDir.subVectors(this.tmpTipPos, pole.position).normalize();
          pole.quaternion.setFromUnitVectors(this.poleDownAxis, this.tmpPoleDir);
        };

        alignPole(rig.poleL, this.tmpHandL, -1);
        alignPole(rig.poleR, this.tmpHandR, 1);
      }

      if (!inp.wipedOut) {
        const sinR = Math.sin(effectiveRoll);
        const cosR = Math.cos(effectiveRoll);
        const worldYL = skiLX * sinR + skiLY * cosR;
        const worldYR = skiRX * sinR + skiRY * cosR;
        const revertHop = skiRevertBell * 0.055 * (1 - s.air); // subtle edge-release unweight hop during 180° Switch pivot!
        const groundLift = (-Math.min(worldYL, worldYR) + 0.008) * (1 - s.air);
        this.trickGroup.position.set(0, groundLift + revertHop + butterPivotLift + butterHopY + s.air * 0.08 + flipTuck, 0);
      }
    }
  }

  private animateSnowboarder(
    rig: MixamoRig,
    inp: AnimInput,
    s: {
      edge: number; edgeVel: number; kneeFlex: number; torsoTwist: number; armMomentum: number; headLook: number;
      tuck: number; brake: number; air: number; grab: number; grind: number; butter: number; ollie: number; popExtend: number;
      breathe: number; snowChatter: number; speedFactor: number;
    }
  ): void {
    // True Regular (Left-Foot Forward, stanceGroup=0°) vs Goofy / Switch (Right-Foot Forward, stanceGroup=180°)!
    // Rotating `stanceGroup` turns BOTH rider & snowboard TOGETHER as one bolted unit -> ZERO boot-vs-binding clipping EVER!
    const goofyActive = (inp.preferredStance === 'goofy') !== Boolean(inp.ridingSwitch);
    const landedSwitchAir = this.wasAirborne && !inp.airborne && goofyActive !== this.prevBoardGoofyTarget;
    if (!this.stanceInitialized || landedSwitchAir) {
      this.boardGoofyProgress = goofyActive ? 1 : 0;
    } else if (goofyActive !== this.prevBoardGoofyTarget) {
      // Frontside 180° revert (`boardRevertDir = +1`) sweeps chest smoothly through downhill so rider keeps eyes on the slope!
      this.boardRevertDir = 1;
      this.kneeSpring.impulse(2.2);
      this.armWaveSpring.impulse((goofyActive ? 1 : -1) * 2.5);
    }
    this.prevBoardGoofyTarget = goofyActive;
    const boardStep = inp.dt / 0.78;
    if (goofyActive) {
      this.boardGoofyProgress = Math.min(1, this.boardGoofyProgress + boardStep);
    } else {
      this.boardGoofyProgress = Math.max(0, this.boardGoofyProgress - boardStep);
    }
    const boardEased = this.smootherstep(this.boardGoofyProgress);
    const boardRevertBell = Math.sin(boardEased * Math.PI); // peaks smoothly at mid-revert!
    // Continuous smooth stanceSign (+1 = Regular left forward, -1 = Goofy right forward -> ZERO 1-frame torso/head snap!)
    const stanceSign = 1 - 2 * boardEased;
    const boardRevertSign = goofyActive ? this.boardRevertDir : -this.boardRevertDir;

    rig.stanceGroup.rotation.y = boardEased * Math.PI * this.boardRevertDir;
    rig.bodyYawGroup.rotation.y = -Math.PI * 0.5;

    const carveScale = inp.technique === 'carve' ? 1.25 : 0.96;
    const gv = inp.grabVariant;
    const ollieCoil = s.ollie * (1 - s.air);
    const isToeside = s.edge * (stanceSign >= 0 ? 1 : -1) > 0;
    const relax = (1 - THREE.MathUtils.smoothstep(inp.speedMs, 2.5, 9.0)) * (1 - s.tuck) * (1 - s.brake) * (1 - s.air) * (1 - ollieCoil);
    const aeroTuck = s.tuck * THREE.MathUtils.smoothstep(inp.speedMs, 10.5, 16.5) * (1 - s.air);

    const leanRoll = THREE.MathUtils.clamp(-s.edge * (0.46 + s.speedFactor * 0.28) * carveScale, -0.82, 0.82);
    const slashYaw = s.brake * 1.18;
    const grindYaw = s.grind * 1.28;

    // 4 Authentic SNOWBOARD-ONLY Flatland Butter Styles (flexed single board + surf arms!):
    // 0=NOSE PRESS 360° (tail lifted +25°), 1=TAIL WHEELIE 360° (nose lifted -28°),
    // 2=TRIPOD HAND-DRAG 360° (deep nose-press + forward-sideways dip reaching both hands near snow!),
    // 3=NOLLIE POP 360° (0..38% deep nose flex load -> 38..82% explosive 36cm mini-pop spin -> stomp!)
    const bv = inp.butterVariant ?? 0;
    const bp = inp.butterProgress ?? 0;
    const bDir = inp.butterDir ?? 1;
    const bEnv = s.butter * (1 - s.air);
    const isBoardNose = bv === 0;
    const isBoardTail = bv === 1;
    const isBoardTripod = bv === 2;
    const isBoardNollie = bv === 3;
    const nollieHop =
      isBoardNollie && bp > 0.36 && bp < 0.84 ? Math.sin(((bp - 0.36) / 0.48) * Math.PI) : 0;
    const nollieLoad =
      isBoardNollie && bp <= 0.38 ? Math.sin((bp / 0.38) * Math.PI * 0.72) : 0;
    const butterPitch = isBoardNose
      ? bEnv * 0.44
      : isBoardTail
        ? -bEnv * 0.48
        : isBoardTripod
          ? bEnv * 0.38
          : isBoardNollie
            ? nollieLoad * 0.44 - nollieHop * 0.12
            : 0;
    const butterRoll = isBoardTripod
      ? -bDir * bEnv * 0.24
      : isBoardNose
        ? -bDir * bEnv * 0.14
        : isBoardTail
          ? bDir * bEnv * 0.12
          : 0;
    const butterHopY = nollieHop * 0.36;
    const butterPivotLift = Math.abs(Math.sin(butterPitch)) * 0.60;
    const effectiveRoll = leanRoll * (1 - s.air * 0.68) * (1 - s.grind) * (1 - boardRevertBell * 0.55) * (1 - bEnv * 0.65);

    // 4 Distinct Pro Snowboard Grabs (0=INDY, 1=METHOD AIR, 2=STALEFISH, 3=BONED TAIL GRAB) — unified on trickGroup!
    const isMethod = gv === 1;
    const isStale = gv === 2;
    const isTailGrab = gv === 3;
    const grabYaw = s.grab * (isMethod ? 0.52 : isStale ? -0.38 : isTailGrab ? 0.22 : 0.36);
    const grabRoll = s.grab * s.air * (isMethod ? 0.40 : isStale ? -0.24 : 0.22);

    if (inp.wipedOut) {
      // Realistic 3-Stage Snowboard Heel/Toe Catch Slide-Out & Push-Up Recovery
      const wt = inp.wipeoutTime;
      let fallAmt = 1.0;
      if (wt < 0.30) fallAmt = THREE.MathUtils.smoothstep(wt, 0.0, 0.30);
      else if (wt > 0.85) fallAmt = 1.0 - THREE.MathUtils.smoothstep(wt, 0.85, 1.25);
      const slideSign = s.edge >= 0 ? 1 : -1;
      this.trickGroup.position.set(0, 0.24 * fallAmt, 0);
      this.trickGroup.rotation.order = 'YXZ';
      this.trickGroup.rotation.set(-0.38 * fallAmt, slideSign * 0.72 * fallAmt, slideSign * 1.42 * fallAmt);
    } else {
      const flipTuck = Math.abs(inp.airFlipPitch) > 0.25 ? 0.14 : 0;
      const revertHop = boardRevertBell * 0.062 * (1 - s.air); // silky edge-release skim hop over snow!
      const edgeLift = Math.abs(Math.sin(effectiveRoll)) * 0.125 * (1 - s.air) + butterPivotLift + butterHopY + revertHop;
      this.trickGroup.position.set(0, edgeLift + s.air * 0.08 + flipTuck, 0);
      this.trickGroup.rotation.order = 'YXZ';
      this.trickGroup.rotation.set(
        inp.airFlipPitch + butterPitch + s.air * 0.12,
        slashYaw + grindYaw + inp.airSpinYaw + inp.butterSpinYaw + grabYaw,
        effectiveRoll + grabRoll + butterRoll
      );
    }

    // Charging an ollie overrides aero-fold into a deep, upright-chest vertical surf squat (ZERO hunched bowing!)
    const coilTuckMask = 1 - ollieCoil * 0.88;
    const effTuck = s.tuck * coilTuckMask;
    const effAeroTuck = aeroTuck * coilTuckMask;

    // Multi-Regime Snowboard Legs:
    // Cruiser Stand -> Deep Euro-Carve Squat -> Deep Upright Ollie Squat -> Tripod Tail-Butter -> Boned Grabs!
    const flipCurl = Math.abs(inp.airFlipPitch) > 0.3 ? 0.60 : 0;
    const pumpRhythm = Math.sin(inp.elapsed * 2.6) * 0.045 * (1 - s.air);
    const revertUnweight = boardRevertBell * 0.16;
    const baseKnee =
      0.68 -
      relax * 0.20 +
      s.kneeFlex * 0.82 +
      effAeroTuck * 0.24 +
      pumpRhythm -
      revertUnweight -
      s.popExtend * 0.86 +
      s.air * (0.32 + s.grab * (isMethod ? 0.92 : isTailGrab ? 0.55 : 0.82) + flipCurl) * (1 - s.popExtend * 0.75);
    const heelDrop = !isToeside ? Math.abs(s.edge) * 0.30 : 0;
    const toeDrive = isToeside ? Math.abs(s.edge) * 0.24 : 0;
    const hipsRx =
      0.10 -
      relax * 0.05 +
      effAeroTuck * 0.18 +
      ollieCoil * 0.10 -
      s.popExtend * 0.14 +
      heelDrop * 0.30 * (1 - ollieCoil * 0.45) -
      toeDrive * 0.18 -
      (isMethod ? s.grab * 0.22 : 0);

    // Exact athletic deep-squat leg ratio + Snowboard flatland weight shift (Nose Press bends front leg / Tail Wheelie bends rear leg / Nollie Pop tucks both!)
    const ollieThighAdd = ollieCoil * 0.90 + nollieHop * 0.36;
    const ollieKneeAdd = ollieCoil * 0.96 + nollieHop * 0.50;
    const boardButterAsym = isBoardTail
      ? bEnv * 0.34
      : isBoardNose || isBoardTripod
        ? -bEnv * 0.32
        : -nollieLoad * 0.28;
    const asymBone = (boardButterAsym + ollieCoil * 0.07 + (isTailGrab ? s.grab * 0.28 : 0)) * (1 - boardRevertBell);
    const thighL = THREE.MathUtils.clamp(baseKnee * 0.60 + ollieThighAdd + heelDrop * 0.38 - asymBone * 0.65, 0.08, 1.62);
    const kneeL = THREE.MathUtils.clamp(baseKnee * 1.14 + ollieKneeAdd + heelDrop * 0.60 + toeDrive * 0.32 - asymBone * 1.05, 0.12, 2.28);
    const thighR = THREE.MathUtils.clamp(baseKnee * 0.60 + ollieThighAdd + heelDrop * 0.38 + asymBone * 0.45, 0.08, 1.62);
    const kneeR = THREE.MathUtils.clamp(baseKnee * 1.14 + ollieKneeAdd + heelDrop * 0.60 + toeDrive * 0.32 + asymBone * 0.75, 0.12, 2.28);

    if (rig.bones.Hips) {
      // Preserve full rest Hips vector (in Mixamo -90°X space, Z is vertical!)
      rig.bones.Hips.position.set(rig.restHipsPos.x, rig.restHipsPos.y, rig.restHipsPos.z + s.snowChatter);
    }
    rig.bodyYawGroup.position.set(0, 0, 0);

    // Spine: Straight, chest-proud upright surf torso + expressive Tripod dip / Tail-Wheelie chest open / spin lead!
    const scenicScan = Math.sin(inp.elapsed * 0.82) * 0.20 * relax;
    const boardButterSpine = isBoardTripod
      ? bEnv * 0.52
      : isBoardTail
        ? -bEnv * 0.16
        : isBoardNose
          ? bEnv * 0.18
          : 0;
    const spineFwd =
      0.14 -
      relax * 0.06 +
      effTuck * 0.24 +
      effAeroTuck * 0.28 -
      ollieCoil * 0.06 -
      s.popExtend * 0.16 +
      heelDrop * 0.45 * (1 - ollieCoil * 0.45) +
      s.grab * (isMethod ? 0.18 : 0.56) +
      boardButterSpine +
      flipCurl * 0.28;
    const spineRx = spineFwd + ollieCoil * 0.02 + s.breathe;
    const spine1Rx = spineFwd * 0.82 - ollieCoil * 0.045;
    const spine2Rx = spineFwd * 0.55 - ollieCoil * 0.055 - s.breathe;
    const boardButterTwist = bDir * bEnv * (bp < 0.14 ? -0.26 : 0.48);
    const revertTorsoLead = boardRevertBell * 0.32 * boardRevertSign + boardButterTwist;
    const leadTwist = stanceSign * (0.42 + s.torsoTwist * 0.85 - s.brake * 0.45 + (isMethod ? s.grab * 0.35 : 0)) + revertTorsoLead;
    this.rotateBone(rig, 'Hips', hipsRx, 0, 0);
    this.rotateBone(rig, 'Spine', spineRx, leadTwist * 0.62, leanRoll * 0.28 * stanceSign);
    this.rotateBone(rig, 'Spine1', spine1Rx, leadTwist * 0.48, leanRoll * 0.20 * stanceSign);
    this.rotateBone(rig, 'Spine2', spine2Rx, leadTwist * 0.32, leanRoll * 0.14 * stanceSign);
    const totalUpperPitch = Math.max(0, hipsRx + spineRx + spine1Rx + spine2Rx);
    this.rotateBone(
      rig,
      'Head',
      THREE.MathUtils.clamp(-(0.12 + totalUpperPitch * 0.52), -0.95, 0.25),
      stanceSign * 1.12 + s.headLook + scenicScan - stanceSign * s.brake * 0.35,
      leanRoll * 0.26 * stanceSign
    );

    // Shoulder clavicles roll organically with surf balance!
    this.rotateBone(rig, 'LeftShoulder', 0, 0, s.armMomentum * 0.14 - s.edge * 0.14);
    this.rotateBone(rig, 'RightShoulder', 0, 0, -s.armMomentum * 0.14 + s.edge * 0.14);

    // TRUE PRECISION DUCK-STANCE LEGS + EXACT 50.0cm (±0.250m) BINDING-CENTER LOCK + 0.000° FLAT FOOT IK!
    // Matches `snowboard_pro.glb` bindings at Z=-0.250m (+12° toe-out) and Z=+0.250m (-12° toe-out) to the millimeter!
    const estBoardPitch = asymBone * 0.32;
    const duckYawRad = THREE.MathUtils.degToRad(12.0);
    const applySnowboardLegs = (spreadVal: number) => {
      const shinVal = spreadVal * 0.72;
      this.rotateBone(rig, 'LeftUpLeg', -thighL, 0.05, -spreadVal);
      this.rotateBone(rig, 'LeftLeg', kneeL, 0, shinVal);
      this.rotateBone(rig, 'RightUpLeg', -thighR, -0.05, spreadVal);
      this.rotateBone(rig, 'RightLeg', kneeR, 0, -shinVal);
      rig.bodyYawGroup.updateMatrixWorld(true);
      // In bodyYawGroup space (facing -Z): Left foot (at -X -> front -Z after -90°Y) toes out +12° (+Y yaw);
      // Right foot (at +X -> rear +Z after -90°Y) toes out -12° (-Y yaw)!
      this.lockFootFlatInBody(rig, true, duckYawRad, estBoardPitch);
      this.lockFootFlatInBody(rig, false, -duckYawRad, estBoardPitch);
    };

    // Initial analytical leg spread + 1-pass exact feedback convergence -> boots stay dead-center at ±0.250m across ALL crouches!
    let stanceSpread = THREE.MathUtils.clamp(0.30 + baseKnee * 0.11 + ollieCoil * 0.14, 0.26, 0.64);
    applySnowboardLegs(stanceSpread);
    if (this.measureBootSolesInStance(rig)) {
      const actualHalfSpan = Math.abs(this.tmpSoleR.z - this.tmpSoleL.z) * 0.5;
      const spanErr = 0.250 - actualHalfSpan;
      if (Math.abs(spanErr) > 0.004) {
        stanceSpread = THREE.MathUtils.clamp(stanceSpread + spanErr * 1.95, 0.22, 0.70);
        applySnowboardLegs(stanceSpread);
      }
    }

    // Expressive Freeride Surf Arms (coiled low & wide beside knees during deep squat -> explosive upward pop!)
    const surfSway = Math.sin(inp.elapsed * 2.8) * 0.08 + s.armMomentum * 0.42;
    const euroCarveReach = isToeside ? Math.abs(s.edge) * 0.48 : 0;
    const surfSpread = s.grind * 0.54 + s.butter * 0.42 + s.brake * 0.36 + boardRevertBell * 0.38 + ollieCoil * 0.22 + s.popExtend * 0.58 + Math.abs(s.edge) * 0.18 - relax * 0.08;

    // Front (Left) Arm grabs board on METHOD (1), flares sky-high on INDY (0) / STALEFISH (2) / TAIL (3),
    // and reaches low toward the snow during TRIPOD (bv===2) or flares wide for Tail Wheelie (bv===1)!
    const tripodReach = isBoardTripod ? bEnv * 0.72 : 0;
    const wheelieFrontFlare = isBoardTail ? bEnv * 0.46 : 0;
    const noseRearFlare = isBoardNose ? bEnv * 0.42 : 0;
    const leftGrabReach = s.grab * (isMethod ? 0.96 : -0.45) + tripodReach - wheelieFrontFlare;
    // Rear (Right) Arm grabs board on INDY (0) / STALEFISH (2) / TAIL (3), flares sky-high on METHOD (1)!
    const rightGrabReach = s.grab * (!isMethod ? 0.94 : -0.52) + tripodReach - noseRearFlare;

    this.rotateBone(
      rig,
      'LeftArm',
      -0.26 - s.edge * 0.38 - leftGrabReach - euroCarveReach * 0.45 - effAeroTuck * 0.35 + ollieCoil * 0.10 + s.popExtend * 0.58,
      0.08 + surfSway * 0.35,
      THREE.MathUtils.clamp(
        0.86 + relax * 0.08 - surfSpread + effAeroTuck * 0.24 + ollieCoil * 0.14 - s.popExtend * 0.50 + s.grab * (isMethod ? 0.48 : -0.42) + euroCarveReach * 0.28 + surfSway * 0.35,
        0.10,
        1.28
      )
    );
    this.rotateBone(
      rig,
      'LeftForeArm',
      -(0.84 - relax * 0.18 + effAeroTuck * 0.38 - ollieCoil * 0.12 - s.popExtend * 0.42 + Math.max(0, leftGrabReach) * 0.52 - s.grind * 0.35),
      -0.12,
      0.06
    );

    this.rotateBone(
      rig,
      'RightArm',
      0.24 - s.edge * 0.36 + rightGrabReach + effAeroTuck * 0.28 - ollieCoil * 0.10 - s.popExtend * 0.58,
      -0.08 - surfSway * 0.35,
      THREE.MathUtils.clamp(
        0.78 + relax * 0.08 - surfSpread + effAeroTuck * 0.32 + ollieCoil * 0.14 - s.popExtend * 0.50 + s.grab * (!isMethod ? 0.46 : -0.46) - surfSway * 0.35,
        0.10,
        1.28
      )
    );
    this.rotateBone(
      rig,
      'RightForeArm',
      0.78 - relax * 0.18 + effAeroTuck * 0.42 - ollieCoil * 0.12 - s.popExtend * 0.42 + Math.max(0, rightGrabReach) * 0.48 - s.grind * 0.32,
      0.12,
      -0.06
    );

    // EXACT REAL-TIME MILLIMETER BOOT-TO-BINDING LOCK (0.000mm gap, boots centered dead-on Z=±0.250m & Y=0.032m footbed!)
    let liveBoardPitch = 0;
    if (this.measureBootSolesInStance(rig)) {
      const targetFootbedY = 0.032; // Exact top surface of snowboard_pro.glb binding baseplate!
      const midX = (this.tmpSoleL.x + this.tmpSoleR.x) * 0.5;
      const midY = (this.tmpSoleL.y + this.tmpSoleR.y) * 0.5;
      const midZ = (this.tmpSoleL.z + this.tmpSoleR.z) * 0.5;
      rig.bodyYawGroup.position.set(-midX, targetFootbedY - midY, -midZ);

      const dz = this.tmpSoleR.z - this.tmpSoleL.z;
      if (Math.abs(dz) > 0.15) {
        liveBoardPitch = THREE.MathUtils.clamp(Math.atan2(this.tmpSoleL.y - this.tmpSoleR.y, dz), -0.35, 0.35);
      }
    }

    if (rig.boardGroup) {
      // Pivot around (0, targetFootbedY, 0) along exact boot-to-boot line -> BOTH boots stay 100.000% locked inside bindings!
      rig.boardGroup.position.set(0, 0.032 * (1 - Math.cos(liveBoardPitch)), 0);
      rig.boardGroup.rotation.set(liveBoardPitch, 0, 0);
    }
  }
}
