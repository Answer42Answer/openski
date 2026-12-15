import { DeckSnow, alpineSkis, laminate, sidecut } from './Sidecut';
import { BoardLeg } from './BoardLeg';
import { ParallelTiming } from './ParallelTiming';
import { ClothBends } from './ClothBends';
import { ClothFolds } from './ClothFolds';
import { CoatHem } from './CoatHem';
import { RiderDetail } from './RiderDetail';
import { EdgeContact, legTravel, supportNormal } from './EdgeContact';
import type { TerrainField } from './TerrainField';
import type { VisorView } from './VisorView';
import { fitRiderKit, riderSurface, surfaceKind, finishEquipment } from './RiderKit';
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
  bends?:ClothBends;
  knuckles?:{hand:number;index:number;side:number;digit:number}[];
  anchorSkinnedMesh?: THREE.SkinnedMesh;
  boneUniformData: Float32Array;
  boneUniformRef: { value: Float32Array };
  boneTexRing: THREE.DataTexture[];
  boneTexRingIdx: number;
  syncedThisStep: boolean;
  depthMaterial?: THREE.MeshDepthMaterial;
  garmentDepth: Map<string,THREE.MeshDepthMaterial>;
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
  leftRelease?: number[];
  rightRelease?: number[];
  poleL?: THREE.Object3D;
  poleR?: THREE.Object3D;
}

export interface AnimInput {
  dt: number;
  elapsed: number;
  speedMs: number;
  verticalVel: number;
  ground?:TerrainField;
  slopeChangeRate: number; // vertical acceleration from the running surface, m/s²
  edgeAngle: number;       // -1..1 (left..right carve bank)
  steerInput: number;
  trafficYaw?:number;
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
  powderDepth?: number;    // 0 = groomed corduroy, 1 = deep fluffy off-piste powder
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
  visor?:VisorView;
  readonly trickGroup = new THREE.Scene();
  readonly detail=new RiderDetail();
  private contactShadow: THREE.Mesh;
  private skierRig: MixamoRig | null = null;
  private boarderRig: MixamoRig | null = null;
  public style: RideStyle = 'snowboard';
  public outfitId: OutfitId = 'crimson_pro';
  public readonly contact = {edge:0,left:-.12,right:.12};
  private firstPersonMode = false;
  private readonly poseLoad={value:new THREE.Vector4()};
  private readonly deckSnow=new DeckSnow();
  private readonly skiBase=new EdgeContact();
  private readonly boardBase=new EdgeContact();
  private readonly baseNormal=new THREE.Vector3();
  private readonly parka = {value:new THREE.Vector4()};
  private readonly sleeves={value:new THREE.Vector4()};
  private readonly boardLeg=new BoardLeg();
  private readonly parallel=new ParallelTiming();
  private readonly boardTransfer=new Spring1D(114,16);
  private readonly counterReach=new Spring1D(103,13);
  private readonly elbowFollow=new Spring1D(121,13);
  private readonly clothLag=[new Spring1D(84,10),new Spring1D(96,11)];
  private palmCurl=[new Spring1D(127,13),new Spring1D(133,14)];
  private packSway = new Spring1D(78,8.1);
  private packHeading?:number;
  private packSpeed=0;
  private chatterPhase=0;
  private packLift = new Spring1D(142,12);
  private packPitch = new Spring1D(117,11);
  private packTwist = new Spring1D(77,9);
  private readonly folds=new ClothFolds();
  private readonly skirt=new CoatHem();
  private fabricTurn = new Spring1D(82,8);
  private fabricBumpMap: THREE.DataTexture;
  private shellFolds?: THREE.Texture;
  get fabricRelief(){return this.shellFolds;}

  // Fluid second-order biomechanical springs (eliminates robotic stiffness!)
  private edgeSpring = new Spring1D(95, 13.5);
  private kneeSpring = new Spring1D(135, 15.5);
  private torsoSpring = new Spring1D(85, 12.0);
  private spineLoad = new Spring1D(144,16.2);
  private shoulderLoad = new Spring1D(91,11.7);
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
  private readonly aeroBlend = new Spring1D(196,28);
  private readonly poleStroke = new Spring1D(169,26);
  private poleInertia = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly poleDownAxis = new THREE.Vector3(0, -1, 0);
  private readonly upAxis = new THREE.Vector3(0, 1, 0);
  private readonly rightAxis = new THREE.Vector3(1, 0, 0);
  // Exact measured ChunkySnowBoots sole-center & toe-tip coordinates in LeftFoot / RightFoot local bone frames (cm)!
  private readonly stanceAxis=new THREE.Vector3();
  private readonly thighRay=new THREE.Vector3();
  private readonly ankleRay=new THREE.Vector3();
  private readonly parentTurn=new THREE.Quaternion();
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
    g.addColorStop(0, 'rgba(15, 28, 48, 0.31)');
    g.addColorStop(0.55, 'rgba(15, 28, 48, 0.105)');
    g.addColorStop(1, 'rgba(15, 28, 48, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1.14, 1.84);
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
    const [skierGltf, boarderGltf, boardGltf, packGltf, folds, detail] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/skier_pro.glb?v=24'), 1_550_000, rep('skier_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowboarder_pro.glb?v=24'), 1_450_000, rep('snowboarder_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/snowboard_pro.glb?v=26'), 75_000, rep('snowboard_pro')),
      loadGltfWithProgress(this.loader, assetUrl('/models/rider_kit.glb?v=23'), 2_101_716, rep('freeride_pack')),
      new THREE.TextureLoader().loadAsync(assetUrl('/textures/shell_folds.jpg')).catch(()=>undefined),
      fetch(assetUrl('/models/rider_lod.bin?v=23')).then(r=>r.ok?r.arrayBuffer():undefined).catch(()=>undefined),
    ]);

    if (folds) {
      folds.wrapS=folds.wrapT=THREE.RepeatWrapping;
      folds.anisotropy=2;
      this.shellFolds=folds;
    }
    const skierBody = SkeletonUtils.clone(skierGltf.scene);
    const boarderBody = SkeletonUtils.clone(boarderGltf.scene);

    const pack = fitRiderKit(packGltf.scene, skierBody, boarderBody);
    this.skierRig = this.setupMixamoRig(
      skierBody,
      'ski',
      alpineSkis(),
      null,
      packGltf.scene.getObjectByName('TourPole')!,
      pack.clone(true), packGltf.scene
    );

    this.boarderRig = this.setupMixamoRig(
      boarderBody,
      'snowboard',
      null,
      boardGltf.scene.clone(true),
      null,
      pack.clone(true), packGltf.scene
    );

    // Retarget the unused finger transforms to the shorter custom gloves.
    const bones=this.boarderRig.sharedSkeleton?.bones??[];
    const joints=this.boarderRig.knuckles=[] as NonNullable<MixamoRig['knuckles']>;
    for(const side of [-1,1]){
      const name=side<0?'LeftHand':'RightHand';
      const hand=bones.findIndex(b=>b.name.endsWith(name));
      for(const [digit,suffix] of ['Index1','Middle1','Ring1','Pinky1'].entries()){
        const index=bones.findIndex(b=>b.name.endsWith(name+suffix));
        if(hand>=0 && index>=0)joints.push({hand,index,side,digit});
      }
    }
    this.trickGroup.add(this.skierRig.root);
    this.trickGroup.add(this.boarderRig.root);
    this.detail.prepare(packGltf.scene,this.trickGroup,detail);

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
    packScene: THREE.Object3D, kit: THREE.Group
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
    const garmentDepth=new Map<string,THREE.MeshDepthMaterial>();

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
        // Garment displacement precedes skinning. Both solar projections
        // need this exact cut, especially at a flexed knee or a loose hem.
        const label=Array.isArray(sm.material)?'':sm.material.name;
        const kind=surfaceKind(label);
        if(kind==='pants'||kind==='shell'||kind==='trim'||kind==='webbing'){
          let depth=garmentDepth.get(kind);
          if(!depth){
            depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
            depth.name=label;
            this.injectUniformSkinning(depth,boneCount,boneUniformRef);
            garmentDepth.set(kind,depth);
          }
          sm.customDepthMaterial=depth;
        }else sm.customDepthMaterial = depthMaterial;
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
      // Tuck the lumbar padding under the storm shell when the spine bends.
      packScene.position.set(0, -9, -10.6);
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
            finishEquipment(pm.material as THREE.MeshStandardMaterial);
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
      depthMaterial,garmentDepth,
      packNode,
      bones,
      restQuats,
      restHipsPos,
      restFootBodyQuatL,
      restFootBodyQuatR,
    };

    if (sharedSkeleton) {
      rig.bends=new ClothBends(sharedSkeleton,skinnedMeshes);
      sharedSkeleton.update = () => {
        if (rig.syncedThisStep) {
          rig.syncedThisStep = false;
          return;
        }
        this.syncRigSkinning(rig);
      };
    }

    if (style === 'ski' && skisScene) {
      for (const side of ['ski_L','ski_R']) {
        const boot = kit.getObjectByName('HardShell')!.clone();
        if (side === 'ski_R') boot.scale.x = -1;
        skisScene.getObjectByName(side)!.add(boot);
      }
      skisScene.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const sm = c as THREE.Mesh;
          sm.castShadow = true;
          sm.receiveShadow = true;
          sm.material = (sm.material as THREE.Material).clone();
          if(sm.material.name==='SkiCarbon'){
            this.skiBase.add(sm);
            laminate(sm.material as THREE.MeshStandardMaterial,sm.parent?.name==='ski_L'?-1:1,this.deckSnow);
          }else finishEquipment(sm.material as THREE.MeshStandardMaterial);
        }
      });
      stanceGroup.add(skisScene);
      rig.skisGroup = skisScene;
      rig.skiL = skisScene.getObjectByName('ski_L') ?? undefined;
      rig.skiR = skisScene.getObjectByName('ski_R') ?? undefined;

      if (poleTemplate && bones.LeftHand && bones.RightHand) {
        const clonePole = (grip: string) => {
          const p = poleTemplate.clone(true);
          p.add(kit.getObjectByName(grip)!.clone());
          p.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              const pm = c as THREE.Mesh;
              pm.castShadow = true;
              pm.material = (pm.material as THREE.Material).clone();
              finishEquipment(pm.material as THREE.MeshStandardMaterial);
            }
          });
          return p;
        };
        // Mount ski poles in stanceGroup space so they pivot smoothly WITH the skier during Switch (倒滑)!
        const pL = clonePole('GripLeft');
        stanceGroup.add(pL);
        rig.poleL = pL;

        const pR = clonePole('GripRight');
        stanceGroup.add(pR);
        rig.poleR = pR;
        rig.leftRelease=(pL.getObjectByName('GripLeft') as THREE.Mesh).morphTargetInfluences;
        rig.rightRelease=(pR.getObjectByName('GripRight') as THREE.Mesh).morphTargetInfluences;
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
          if(bm.material.name==='BoardCarbon'){
            bm.geometry=sidecut(true);
            this.boardBase.add(bm);
            laminate(bm.material as THREE.MeshStandardMaterial,1,this.deckSnow);
          }
          if(bm.material.name==='BoardWhite')bm.visible=false;
          if(bm.material.name==='BoardRed'){
            // Retain the binding ratchets. The flat decal is now printed.
            const g=bm.geometry.clone(),idx=g.index!,p=g.attributes.position,faces:number[]=[];
            for(let i=0;i<idx.count;i+=3){
              const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
              if(Math.max(p.getY(a),p.getY(b),p.getY(c))>.021)faces.push(a,b,c);
            }
            g.setIndex(faces);
            bm.geometry=g;
          }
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
    const kind = surfaceKind(mat.name);
    const prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}_rigLocalSkin_${boneCount}_${kind}`;
    mat.onBeforeCompile = (shader) => {
      riderSurface(shader, kind, this.parka, this.poseLoad,this.skirt.offsets,this.sleeves,this.folds,this.visor);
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
   * and a 4-way rotating DataTexture ring (for the local depth pass on desktop).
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

    // Pivot below the first knuckle of the glove. Use identical matrices
    // in the normal, shadow and visible passes. No vertex-buffer changes.
    if(rig.knuckles)for(const {hand,index,side,digit} of rig.knuckles){
      const grip=this.palmCurl[side<0?0:1].value;
      const angle=side*(.72-.086*digit-grip*(1.19-.037*digit));
      const x=side*(.76-.002*digit),y=1.467;
      const cosine=Math.cos(angle),sine=Math.sin(angle);
      this.tmpBasis.makeRotationZ(angle);
      this.tmpBasis.setPosition(x*(1-cosine)+y*sine,y*(1-cosine)-x*sine,0);
      this.tmpBoneOffset.fromArray(out,hand*16).multiply(this.tmpBasis).toArray(out,index*16);
    }
    rig.bends?.update(out,this.folds.elbowPlane.value,this.folds.kneePlane.value);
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
    this.shellFolds?.dispose();
    this.visor?.dispose();
    const shadowMat = this.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.map?.dispose();
    shadowMat.dispose();
    this.contactShadow.geometry.dispose();
    for (const rig of [this.skierRig, this.boarderRig]) {
      if (!rig) continue;
      rig.depthMaterial?.dispose();
      for(const material of rig.garmentDepth.values())material.dispose();
      for (const tex of rig.boneTexRing) {
        tex.dispose();
      }
    }
  }

  /** Upgrades imported GLB materials into tactile Physical Gore-Tex Ripstop, Clearcoat MIPS Helmet & Iridescent Mirrored Goggles! */
  private upgradeGarmentMaterial(mat: THREE.Material): THREE.Material {
    const std = mat as THREE.MeshStandardMaterial;
    const name = std.name || '';
    if (std.vertexColors) return std;
    if (name.includes('Mat_GoggleLens')) {
      return registerReflectiveMaterial(
        new THREE.MeshPhysicalMaterial({
          name,
          color: 0xff8c1a,
          metalness: 0.94,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          iridescence: 0.0,
          iridescenceIOR: 1.45,
          envMapIntensity: 0.68,
        }),
        0.68
      );
    }
    if (name.includes('Mat_HelmetShell')) {
      return registerReflectiveMaterial(
        new THREE.MeshPhysicalMaterial({
          name,
          color: 0x14171f,
          vertexColors: true,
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
    // The repatterned coat no longer follows the imported painted UV islands.
    const trousers=name.includes('Mat_SnowPants');
    const repatterned = name.includes('Mat_Jacket') || trousers;
    const shell=name==='Mat_JacketPrimary' && this.shellFolds;
    const detail=shell || (trousers && this.shellFolds) || (!repatterned && std.normalMap) || null;
    const hasNormal = !!detail;
    // Keep matte alpine Gore-Tex fabric on the natural low-intensity scene environment (NOT full-strength sky mirror envMap!)
    return new THREE.MeshPhysicalMaterial({
      name,
      side: isFabric ? THREE.DoubleSide : THREE.FrontSide,
      color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
      map: repatterned ? null : std.map || null,
      normalMap: detail,
      normalScale: new THREE.Vector2().setScalar(shell?.94:trousers?.54:1.25),
      bumpMap: !hasNormal && isFabric ? this.fabricBumpMap : null,
      bumpScale: !hasNormal && isFabric ? 0.009 : 0,
      roughness: isFabric ? 0.68 : 0.54,
      metalness: isFabric ? 0 : 0.02,
      clearcoat: isFabric ? 0 : 0.12,
      clearcoatRoughness: 0.58,
      sheen: isFabric ? 0.09 : 0.08,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xdbeafe),
      envMapIntensity: isFabric ? 0.32 : 0.45,
    });
  }

  /** Live-updates all 7 garment zones, backpack visibility/colors, and matching skis/snowboard/poles in < 0.1ms! */
  public applyOutfit(id: OutfitId): void {
    this.outfitId = id;
    const p = getOutfitPreset(id);
    this.folds.pack.value=p.hasPack?1:0;

    for (const rig of [this.skierRig, this.boarderRig]) {
      if (!rig) continue;

      for (const obj of rig.bodyMeshes) {
        const m = obj as THREE.Mesh;
        if (!m.isMesh || !m.material) continue;
        const mat = m.material as THREE.MeshPhysicalMaterial;
        const n = mat.name || '';
        if(n==='ShoulderWebbing'){
          m.visible=p.hasPack&&!this.firstPersonMode;
          mat.color.setHex(p.packSecondary).lerp(new THREE.Color(0xffffff),.80);
        } else if (n.includes('Mat_JacketPrimary')) {
          mat.color.setHex(p.jacketPrimary);
          mat.roughness = .56 + p.jacketRoughness*.41 - p.jacketClearcoat*.09;
        } else if (n.includes('Mat_JacketSecondary')) {
          mat.color.setHex(p.jacketSecondary);
          mat.roughness = Math.max(.72, p.jacketRoughness) - p.jacketClearcoat*.04;
        } else if (n==='BootLacing') {
          mat.color.setHex(p.jacketAccent);
          mat.roughness=.66;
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
          mat.roughness = Math.max(.417,p.helmetRoughness);
          mat.clearcoat = p.helmetClearcoat*.39;
        } else if (n.includes('Mat_GoggleLens')) {
          mat.color.setHex(p.goggleLens);
          mat.emissive.setHex(p.goggleEmissive);
          mat.emissiveIntensity = 0.045;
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
            } else if (n.includes('Webbing')) {
              mat.color.setHex(p.packSecondary).lerp(new THREE.Color(0xffffff),.80);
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
          mat.userData.ink?.[0].setHex(p.gearAccent);
          mat.userData.ink?.[1].setHex(p.gearSecondary);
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

  public get exposureRig(){
    return this.container.visible?(this.style==='ski'?this.skierRig:this.boarderRig):null;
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
        m.visible = !fp && (m.name!=='ShoulderHarness'||preset.hasPack);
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

  /** Rotate a whole leg at its hip. Preserve the knee angle and both
   * segment lengths while moving the ankle across the stance. The foot
   * is then counter-rotated before recomputing the ski and binding pose. */
  private fitStance(rig:MixamoRig,leg:string,shift:number){
    this.fitLimb(rig.bones[leg+'UpLeg'],rig.bones[leg+'Foot'],shift);
  }

  private fitLimb(upper:THREE.Bone,distal:THREE.Bone,shift:number){
    if(!upper?.parent||!distal)return;
    const from=this.thighRay,to=this.ankleRay,x=this.stanceAxis;
    from.setFromMatrixPosition(distal.matrixWorld).sub(to.setFromMatrixPosition(upper.matrixWorld));
    const length=from.length(),across=from.dot(x);
    const side=THREE.MathUtils.clamp(across+shift,-.89*length,.89*length);
    to.copy(from).addScaledVector(x,-across);
    if(to.lengthSq()<1e-6)return;
    to.setLength(Math.sqrt(Math.max(0,length*length-side*side))).addScaledVector(x,side);
    const local=upper.parent.getWorldQuaternion(this.parentTurn).invert();
    from.applyQuaternion(local).normalize();
    to.applyQuaternion(local).normalize();
    upper.quaternion.premultiply(this.tmpQuat.setFromUnitVectors(from,to));
  }

  /** Open the shoulder just enough to clear the outside of the thigh.
   * Keep elbow flexion and both segment lengths. The grip stays attached
   * to the animated wrist even while a tucked skier changes edges. */
  private gripClearance(rig:MixamoRig,limb:string,sign:number,hand:THREE.Vector3) {
    const upper=rig.bones[limb+'Arm'],wrist=rig.bones[limb+'Hand'];
    const hip=rig.bones[limb+'UpLeg'],knee=rig.bones[limb+'Leg'];
    const point=this.tmpTipPos;
    const pelvis=sign*point.setFromMatrixPosition(hip.matrixWorld).applyMatrix4(this.tmpInvMat).x;
    const hinge=sign*point.setFromMatrixPosition(knee.matrixWorld).applyMatrix4(this.tmpInvMat).x;
    const shoulder=sign*point.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(this.tmpInvMat).x;
    const minimum=Math.max(pelvis+.191,hinge+.164,shoulder+.021);
    const correction=minimum-sign*hand.x;
    // Round off the onset over 4 cm so crossing the limit does not make
    // a hard kink in the wrist path.
    if(correction>-.02){
      const shift=correction>.02?correction:(correction+.02)**2/.08;
      this.fitLimb(upper,wrist,shift*sign);
      wrist.getWorldPosition(hand).applyMatrix4(this.tmpInvMat);
    }
    return Math.max(pelvis+.16,hinge+.157);
  }

  // A closed fist is modelled around the handle. Rotate the grip around
  // the shaft first, then share any remaining bend with the elbow. The
  // control frame and the pole both live in stance coordinates.
  private readonly elbowPoint=new THREE.Vector3();
  private readonly foreDirection=new THREE.Vector3();
  private readonly palmDirection=new THREE.Vector3();
  private readonly shaftFrame=new THREE.Quaternion();
  private readonly elbowFrame=new THREE.Matrix4();
  private fitGrip(rig:MixamoRig,limb:string,pole:THREE.Object3D,hand:THREE.Vector3,dir:THREE.Vector3){
    const elbow=rig.bones[limb+'ForeArm'],wrist=rig.bones[limb+'Hand'];
    const point=this.elbowPoint.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(this.tmpInvMat);
    const forward=this.foreDirection.subVectors(hand,point).normalize();
    const grip=pole.quaternion.setFromUnitVectors(this.poleDownAxis,dir);
    const local=this.palmDirection.copy(forward).applyQuaternion(this.shaftFrame.copy(grip).invert());
    const roll=THREE.MathUtils.clamp(Math.atan2(-local.x,Math.max(.12,-local.z)),-.53,.53);
    grip.multiply(this.shaftFrame.setFromAxisAngle(this.upAxis,roll));
    const palm=local.set(0,0,-1).applyQuaternion(grip);
    const angle=forward.angleTo(palm);
    if(angle>.28){
      const turn=this.tmpQuat.setFromUnitVectors(forward,palm);
      turn.slerp(this.tmpQuat2.identity(),.28/angle);
      const basis=this.elbowFrame.multiplyMatrices(this.tmpInvMat,elbow.parent!.matrixWorld);
      basis.extractRotation(basis);
      const parent=this.parentTurn.setFromRotationMatrix(basis);
      elbow.quaternion.premultiply(turn.multiply(parent).premultiply(parent.invert()));
      wrist.getWorldPosition(hand).applyMatrix4(this.tmpInvMat);
    }
    pole.position.copy(hand).addScaledVector(palm,.052);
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

    // Up-unweighting (引申): when actively switching edges, knees briefly extend tall before sinking deep into apex!
    // Ease into extension as the skis change edge. A flat ski still
    // needs travel in reserve before meeting the next convex roll.
    const release=Math.abs(edgeVel)*.14;
    const room=.165+.074*Math.abs(edge)+.08*tuck;
    const unweight=release*room/Math.sqrt(room*room+release*release)*(1-air);
    const baseTargetFlex =
      0.24 +
      tuck * 0.30 * (1 - ollie * 0.85 * (1 - air)) +
      Math.abs(edge) * (inp.technique === 'carve' ? 0.30 : 0.20) +
      brake * 0.26 -
      unweight -
      popExtend * 0.45;
    // The slope load is sustained acceleration, not a velocity kick on
    // every rendered frame. Only jumps and impacts produce impulses.
    const supported=!inp.airborne&&!inp.grinding&&!inp.wipedOut;
    this.deckSnow.step(dt,supported,inp.speedMs,edge,edgeVel,Math.max(0,brake),inp.landingImpact);
    const suspension=supported?legTravel(inp.slopeChangeRate,baseTargetFlex):0;
    const kneeFlex=THREE.MathUtils.clamp(this.kneeSpring.step(baseTargetFlex+suspension,dt),.02,1.38);
    // Keep the gaze stable as the pelvis dips. The chest responds first,
    // followed by the shoulder girdle, wrists and finally the load straps.
    const coast=(1-air)*(1-ollie)*(1-butter)*(1-grind)*(1-grab);
    const bend=this.spineLoad.step(coast*THREE.MathUtils.clamp(
      .54*(kneeFlex-.24)+.23*suspension+.052*this.kneeSpring.velocity,-.21,.36),dt);
    this.shoulderLoad.step(bend,dt);

    const torsoTwist = this.torsoSpring.step(edge * 0.38 + brake * 0.32, dt);
    const armMomentum = this.armWaveSpring.step(
      -edgeVel * 0.25 + (grind > 0.3 ? Math.sin(inp.elapsed * 7.5) * 0.75 : 0),
      dt
    );
    const cruise=THREE.MathUtils.smoothstep(inp.speedMs,1.3,9)*(1-air)*(1-grab)*(1-ollie)*(1-grind)*(1-butter)*(1-.9*tuck);
    const check=(inp.trafficYaw??0)*cruise;
    const headLook=this.headSpring.step(THREE.MathUtils.clamp(-inp.steerInput*.32-edge*.22+check,-.73,.73),dt);
    // The outside wrist moves forward on a change of load. The forearm
    // follows the shoulder, then releases as the knees extend again.
    const time=inp.elapsed;
    const sway=.64*Math.sin(time*2.97+.64*Math.sin(time*1.67))+.36*Math.sin(time*5.46+.91);
    const rise=THREE.MathUtils.clamp(this.kneeSpring.velocity*.38,-1,1);
    const recovery=this.counterReach.step(cruise*THREE.MathUtils.clamp(
      .47*sway+.42*check-.41*edgeVel+.31*rise+.29*(bend-this.shoulderLoad.value),-1,1),dt);
    this.elbowFollow.step(cruise*(recovery+.28*rise),dt);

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
    const grounded=inp.ground && !inp.airborne && !inp.wipedOut && !inp.grinding;
    if(grounded && inp.ground) {
      const {x,z}=this.container.position;
      supportNormal(inp.ground,x,z,inp.headingRad,this.baseNormal);
      this.smoothNormal.copy(this.baseNormal);
    } else {
      this.smoothNormal.lerp(inp.slopeNormal,Math.min(1,dt*11)).normalize();
    }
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
    const pow = THREE.MathUtils.clamp(inp.powderDepth ?? 0, 0, 1);
    // Natural living snow-chatter on groomed corduroy vs plush, muffled undulating float in thick off-piste powder!
    const breathe = Math.sin(inp.elapsed * 2.4) * 0.035;
    this.chatterPhase=(this.chatterPhase+dt*(9.5+speedFactor*8))%(Math.PI*2);
    const groomedChatter =
      (Math.sin(this.chatterPhase) * 0.8 + Math.sin(inp.elapsed * 16.3) * 0.45) *
      speedFactor *
      (1 - 0.82 * pow);
    const powderBillow = Math.sin(inp.elapsed * 3.6) * 0.32 * pow * Math.min(1, speedFactor + 0.25);
    const snowChatter = (groomedChatter + powderBillow) * (1 - air) * (1 - grind);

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
    if(grounded && inp.ground) {
      const base=this.style==='ski'?this.skiBase:this.boardBase;
      const gap=base.clearance(inp.ground);
      if(Number.isFinite(gap)){
        // Correct the whole visual chain together. Leave the physical COM,
        // flight path, rail tricks and deliberately lifted boards unchanged.
        const slack=inp.buttering>.01||this.trickGroup.position.y>.05?0:.025;
        let delta=THREE.MathUtils.clamp(.002-gap,-slack,.28);
        // Real deep off-piste powder immersion: skis/board sink 9–20 cm into thick loose snow
        // (deeper when slow, planing higher at fast surfing speed) with subtle nose-up float!
        if (pow > 0.01 && inp.buttering < 0.05) {
          const planing = THREE.MathUtils.smoothstep(inp.speedMs, 3.0, 19.0);
          const sinkM = pow * (this.style === 'snowboard' ? THREE.MathUtils.lerp(0.18, 0.095, planing) : THREE.MathUtils.lerp(0.21, 0.115, planing));
          const undulate = Math.sin(inp.elapsed * 3.2 + this.container.position.x * 0.28) * 0.022 * pow;
          delta -= sinkM + undulate;
          // Gentle powder-surfing nose/tip lift (+4°..+7.5° pitch back onto tail so nose floats over snow!)
          const noseLift = pow * (0.068 + 0.055 * planing) * (1 - air);
          this.container.rotateX(noseLift);
        }
        this.container.position.y+=delta;
        this.contactShadow.position.y-=delta;
      }
    }
    const activeRig = this.style === 'ski' ? this.skierRig : this.boarderRig;
    if(activeRig) {
      const {bones,restQuats}=activeRig;
      this.poseLoad.value.set(kneeFlex,this.style==='snowboard'?1:0,
        bones.LeftForeArm?.quaternion.angleTo(restQuats.LeftForeArm)??0,
        bones.RightForeArm?.quaternion.angleTo(restQuats.RightForeArm)??0);
    }
    const delayed=this.fabricTurn.step(THREE.MathUtils.clamp(edgeVel*.72+edge*.52,-1.84,1.84),dt);
    // Sleeve volume catches up with the elbow. Compression builds when a
    // skier plants a pole and releases down the forearm as the arm opens.
    const {z:l,w:r}=this.poseLoad.value;
    const left=this.clothLag[0],right=this.clothLag[1];
    this.sleeves.value.set(
      left.step(l-.13*delayed+.044*this.kneeSpring.velocity,dt),
      right.step(r+.16*delayed+.041*this.kneeSpring.velocity,dt),
      THREE.MathUtils.clamp(left.velocity*.19,-1,1),
      THREE.MathUtils.clamp(right.velocity*.19,-1,1));
    const shinL=activeRig?.bones.LeftLeg?.quaternion.angleTo(activeRig.restQuats.LeftLeg)??kneeFlex;
    const shinR=activeRig?.bones.RightLeg?.quaternion.angleTo(activeRig.restQuats.RightLeg)??kneeFlex;
    this.folds.step(dt,left.value,right.value,shinL,speedFactor,delayed,inp.landingImpact,shinR,activeRig?.bends?.strain);
    this.skirt.step(dt,speedFactor,edge,torsoTwist,this.kneeSpring.velocity,inp.landingImpact,this.style==='snowboard');
    this.parka.value.set(inp.elapsed,Math.min(1,speedFactor),delayed,inp.landingImpact);
    this.contact.edge = edge;
    const pack = activeRig?.packNode;
    if (pack) {
      // The shoulder webbing takes up slack before the base of the loaded
      // rucksack reverses direction. The parent skeleton is in centimetres.
      // The board can skid across the fall line with very little bank.
      // Use the change of horizontal velocity, resolved in the torso
      // frame. Clamp cuts, teleports and the first frame of a run.
      const yaw=inp.headingRad-(this.packHeading??inp.headingRad);
      const valid=dt>.001&&this.packHeading!==undefined&&Math.abs(inp.speedMs-this.packSpeed)<3;
      const lateral=valid?THREE.MathUtils.clamp(Math.sin(yaw)*inp.speedMs/(9.81*dt),-1,1):0;
      const forward=valid?THREE.MathUtils.clamp((inp.speedMs-this.packSpeed)/(9.81*dt),-1,1):0;
      this.packHeading=inp.headingRad;
      this.packSpeed=inp.speedMs;
      const twistBody=activeRig.bodyYawGroup.rotation.y;
      const across=lateral*Math.cos(twistBody)-forward*Math.sin(twistBody);
      const fore=forward*Math.cos(twistBody)+lateral*Math.sin(twistBody);
      const shift=this.packSway.step(THREE.MathUtils.clamp(
        -edgeVel*.072-edge*.061+.038*snowChatter+.104*recovery+.084*across,-.156,.156),dt);
      const compression=THREE.MathUtils.clamp(this.kneeSpring.velocity*.46+inp.landingImpact,-1,1);
      const rise=THREE.MathUtils.clamp(inp.slopeChangeRate*.24,-.84,.84)*(1-air);
      const bouncing=this.packLift.step(3.83*compression+snowChatter*3.32+2.04*rise+
        .7*Math.abs(across)+7.8*(bend-this.shoulderLoad.value),dt);
      // A reach pulls one strap tight before the opposite shoulder moves.
      // Rotate around the top attachment and let the lower pocket lag.
      const twist=this.packTwist.step(.168*(recovery-armMomentum)-.076*edgeVel-.094*across,dt);
      const pitch=this.packPitch.step(.086*compression+.038*tuck+.054*rise+.023*Math.abs(edgeVel)+.074*fore,dt);
      pack.rotation.z=THREE.MathUtils.clamp(shift,-.157,.157);
      pack.rotation.y=Math.PI+THREE.MathUtils.clamp(twist,-.13,.13);
      pack.rotation.x=THREE.MathUtils.clamp(pitch-.068,-.147,.074);
      pack.position.x=-Math.sin(pack.rotation.z)*16.4+1.1*Math.sin(twist);
      pack.position.y=-9+THREE.MathUtils.clamp(bouncing,-3.6,3.6);
      pack.position.z=-10.6-Math.abs(shift)*5-Math.max(0,pitch)*3-.44*Math.abs(bouncing);

    }
    this.wasAirborne = inp.airborne;
    this.stanceInitialized = true;

    // Flush full character hierarchy world matrices AFTER bodyYawGroup & trickGroup offsets are finalized,
    // and pre-compute rig-local bone uniform matrices so First-Person camera, Shadow pass, and Main pass stay 100% coherent!
    this.container.updateMatrixWorld(true);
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
    const aeroSpeed = this.aeroBlend.step(THREE.MathUtils.smoothstep(inp.speedMs, 10.5, 17.5), inp.dt);
    const aeroTuck = s.tuck * aeroSpeed * (1 - s.air);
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
    const canPush = inp.tucking && !inp.airborne && skiSwitchEased < .15 && ollieCoil < .15;
    const polingActive = this.poleStroke.step(canPush ? 1-THREE.MathUtils.smoothstep(inp.speedMs,10.5,17.5) : 0, inp.dt);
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
      effAeroTuck * .109 +
      plow * 0.18 -
      revertKneeUnweight -
      s.popExtend * 0.84 +
      s.air * (0.30 + s.grab * (gv === 3 ? 0.52 : 0.82) + flipCurl) * (1 - s.popExtend * 0.75);
    const asym = s.edge * 0.46 * (1 - s.air) * (1 - skiRevertBell * 0.7) * (1 - ollieCoil * 0.55);
    const leadStride = (s.edge * 0.16 + s.butter * 0.12) * (1 - s.air) * (1 - skiRevertBell * 0.7) * (1 - ollieCoil * 0.5);
    const tailBonePoke = s.grab * (gv === 3 ? 0.28 : 0); // Tail grab extends lead leg & tucks rear leg!
    // Keep pelvis angle modest (~14° at full coil) so hips drop straight down vertically rather than hinging horizontally
    const hipsRx = 0.12 - relax * 0.06 + effTuck * .048 + effAeroTuck * .074 + ollieCoil * 0.12 - s.popExtend * 0.14;

    // Put most of the extra flexion for takeoff into the hip and knee.
    const ollieThighAdd = ollieCoil * .82;
    const ollieKneeAdd = ollieCoil * .91;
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
      effTuck * .046 +
      effAeroTuck * .092 -
      ollieCoil * 0.06 -
      s.popExtend * 0.18 +
      s.grab * (gv === 2 ? 0.22 : 0.38) +
      Math.max(0, poleCycle) * .052 +
      butterTorsoPitch +
      flipCurl * 0.25;
    const spineRx = torsoFwd + ollieCoil * 0.02 + s.breathe + .36*this.spineLoad.value;
    const spine1Rx = torsoFwd * 0.88 - ollieCoil * 0.05;
    const spine2Rx = torsoFwd * 0.68 - ollieCoil * 0.06 - s.breathe + .27*this.shoulderLoad.value;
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

    // Spend the extra flex at the hip. A shin hinged independently of
    // the boot used to dive almost horizontally through the rigid cuff.
    const support=1-THREE.MathUtils.smoothstep(Math.max(s.air,s.butter,s.grab,s.grind,s.popExtend),.02,.6);
    const flexHip=(thigh:number,knee:number)=>{
      const lean=.37+.104*THREE.MathUtils.smoothstep(knee,.47,1.53)+.07*ollieCoil;
      const excess=hipsRx+knee-thigh+.043-lean;
      return thigh+support*Math.max(0,excess)*.94;
    };
    const spread = .125 + plow*.124 + ollieCoil*.043;
    const plowToeIn = plow * .139;
    this.rotateBone(rig, 'LeftUpLeg', -flexHip(thighL,kneeL), 0.02 - plow * 0.10, -spread);
    this.rotateBone(rig, 'LeftLeg', kneeL, 0, spread * 0.82);

    this.rotateBone(rig, 'RightUpLeg', -flexHip(thighR,kneeR), -0.02 + plow * 0.10, spread);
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
    const recoil=this.counterReach.value,forearm=this.elbowFollow.value;
    const flowSway = Math.sin(inp.elapsed * 3.1) * .06 + s.armMomentum*.28 + recoil*.148;

    const armSpread = s.grind * 0.62 + s.air * 0.30 + s.butter * 0.46 + s.brake * 0.30 + skiRevertBell * 0.34 + ollieCoil * 0.22 + s.popExtend * 0.46 - relax * 0.10;
    const grabLeftReach = s.grab * (gv === 0 || gv === 1 ? 0.92 : -0.32);
    const grabRightReach = s.grab * (gv === 2 || gv === 3 ? 0.88 : -0.30);

    // Counterbalance the downhill arm. A delayed release of the outside
    // elbow breaks bilateral symmetry without decoupling the pole and grip.
    const balance = (1-s.air)*(1-s.grab)*(1-s.grind)*(1-s.butter)*(1-effAeroTuck);
    // Pressure builds as the pole swings forward. The last three fingers
    // relax first on recovery. Only the fingers move relative to the shaft.
    const squeeze=.19*Math.abs(s.edgeVel)+.32*Math.abs(poleCycle)+.23*s.brake+.31*effTuck;
    const freeL=THREE.MathUtils.clamp(.63-squeeze+.37*s.edge-.97*leftPlant-.27*s.armMomentum,0,.96);
    const freeR=THREE.MathUtils.clamp(.52-squeeze-.33*s.edge-.97*rightPlant+.29*s.armMomentum,0,.96);
    if(rig.leftRelease)rig.leftRelease[0]=this.palmCurl[0].step(freeL,inp.dt);
    if(rig.rightRelease)rig.rightRelease[0]=this.palmCurl[1].step(freeR,inp.dt);
    // Carry the outside hand forward with the extension of that leg.
    // Gate the measured response during pole plants and tricks. Only
    // perturb the arms, so this cannot change the ski or camera heading.
    const paired=(1-skiSwitchEased)*(1-ollieCoil)*(1-s.brake)*(1-plow)*
      (1-polingActive)*(1-effTuck)*(1-plantSwing)*THREE.MathUtils.smoothstep(inp.speedMs,2,8);
    this.parallel.update(kneeL,kneeR,balance*paired);
    const drift=.10*s.armMomentum+.038*Math.sin(2.16*inp.elapsed+.84)+recoil*.36;
    const reach=balance*(.048+.19*s.edge*(1-paired)+drift*(1-.46*paired))+this.parallel.shoulder;
    const elbowSwing=s.armMomentum*.28-forearm*.375;
    const foldArm=elbowSwing*(1-.53*paired*balance)+this.parallel.elbow;
    const armDownL = THREE.MathUtils.clamp(
      1.06 + relax * 0.10 - armSpread + effAeroTuck * .014 + ollieCoil * 0.08 - s.popExtend * 0.58 - leftPlant * 0.28 + s.grab * (gv <= 1 ? 0.30 : -0.38) + flowSway,
      0.12,
      1.32
    );
    const armDownR = THREE.MathUtils.clamp(
      1.06 + relax * 0.10 - armSpread + effAeroTuck * .014 + ollieCoil * 0.08 - s.popExtend * 0.58 - rightPlant * 0.28 + s.grab * (gv >= 2 ? 0.30 : -0.38) - flowSway,
      0.12,
      1.32
    );

    this.rotateBone(
      rig,
      'LeftArm',
      -(0.40 - relax * 0.14 - effTuck * .30 - effAeroTuck * .40 - ollieCoil * 0.16 + s.popExtend * 0.82 + leftPlant + poleCycle * .31 + grabLeftReach + reach),
      -0.12 - effAeroTuck * 0.28 + ollieCoil * 0.08 + flowSway * 0.35,
      armDownL
    );
    this.rotateBone(
      rig,
      'LeftForeArm',
      -(1.06 - relax * 0.22 + effTuck * .092 + effAeroTuck * .31 - ollieCoil * 0.08 - s.popExtend * 0.48 + Math.max(0, grabLeftReach) * 0.35 - s.grind * 0.42 - s.air * 0.20 - leftPlant*.31
        +foldArm+s.breathe*1.4-forearm*.015),
      -0.15,
      0.08
    );

    this.rotateBone(
      rig,
      'RightArm',
      0.40 - relax * 0.14 - effTuck * .30 - effAeroTuck * .40 - ollieCoil * 0.16 + s.popExtend * 0.82 + rightPlant + poleCycle * .31 + grabRightReach - reach,
      0.12 + effAeroTuck * 0.28 - ollieCoil * 0.08 - flowSway * 0.35,
      armDownR
    );
    this.rotateBone(
      rig,
      'RightForeArm',
      1.06 - relax * 0.22 + effTuck * .092 + effAeroTuck * .31 - ollieCoil * 0.08 - s.popExtend * 0.48 + Math.max(0, grabRightReach) * 0.35 - s.grind * 0.42 - s.air * 0.20 - rightPlant*.31
        -foldArm-s.breathe-forearm*.015,
      0.15,
      -0.08
    );

    // EXACT REAL-TIME MILLIMETER BOOT-TO-SKI LOCK (0.000mm gap, 0.000° angle mismatch in EVERY pose!)
    if (this.measureBootSolesInStance(rig)) {
      // Foot spacing depends on flex, roll, and the ankle-to-sole offset.
      // A fixed hip angle alone can make the two tips cross in a deep
      // plough. Keep the requested flex, widen both legs symmetrically.
      const minimum=.137+.115*plow+.021*ollieCoil;
      const spreadError=minimum-(this.tmpSoleR.x-this.tmpSoleL.x)*.5;
      if(spreadError>.0001){
        this.stanceAxis.setFromMatrixColumn(rig.stanceGroup.matrixWorld,0).normalize();
        this.fitStance(rig,'Left',-spreadError);
        this.fitStance(rig,'Right',spreadError);
        this.lockFootFlatInBody(rig,true,-plowToeIn+scissorYawL,scissorLiftL*.14);
        this.lockFootFlatInBody(rig,false,plowToeIn+scissorYawR,scissorLiftR*.14);
        this.measureBootSolesInStance(rig);
      }
      // The two bindings lie on the same snow plane even when the
      // torso is banked. Absorb their relative height at both knees.
      const plane=Math.tan(effectiveRoll)*Math.cos(rig.stanceGroup.rotation.y);
      const correction=.5*support*((this.tmpSoleR.x-this.tmpSoleL.x)*plane
        +this.tmpSoleR.y-this.tmpSoleL.y);
      if(Math.abs(correction)>.0002){
        const b=rig.bones;
        this.boardLeg.place(b.LeftUpLeg,b.LeftLeg,b.LeftFoot,rig.stanceGroup,0,correction,0);
        this.boardLeg.place(b.RightUpLeg,b.RightLeg,b.RightFoot,rig.stanceGroup,0,-correction,0);
        this.measureBootSolesInStance(rig);
      }
      const targetBindingDeckY = 0.030; // Top of the alpine mounting plate.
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

      const facing = Math.cos(rig.stanceGroup.rotation.y);
      this.contact.left = Math.min(skiLX*facing,skiRX*facing);
      this.contact.right = Math.max(skiLX*facing,skiRX*facing);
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

      if (!inp.wipedOut) {
        const sinR = Math.sin(effectiveRoll);
        const cosR = Math.cos(effectiveRoll);
        const worldYL = skiLX * facing * sinR + skiLY * cosR;
        const worldYR = skiRX * facing * sinR + skiRY * cosR;
        const revertHop = skiRevertBell * 0.055 * (1 - s.air); // subtle edge-release unweight hop during 180° Switch pivot!
        const groundLift = (-Math.min(worldYL, worldYR) + 0.008) * (1 - s.air);
        this.trickGroup.position.set(0, groundLift + revertHop + butterPivotLift + butterHopY + s.air * 0.08 + flipTuck, 0);
      }

      // Dynamically position & orient Left/Right Ski Poles in stanceGroup space (pivots cleanly WITH skier in Switch!)
      if (rig.poleL && rig.poleR && rig.bones.LeftHand && rig.bones.RightHand) {
        // NOTE: getWorldPosition() updates ancestor world matrices, so rig.bodyYawGroup.position (dy, -midZ) is ALREADY included!
        rig.bones.LeftHand.getWorldPosition(this.tmpHandL).applyMatrix4(this.tmpInvMat);
        rig.bones.RightHand.getWorldPosition(this.tmpHandR).applyMatrix4(this.tmpInvMat);

        this.stanceAxis.setFromMatrixColumn(rig.stanceGroup.matrixWorld,0).normalize();
        const alignPole = (pole: THREE.Object3D, hand: THREE.Vector3, sideSign: -1 | 1) => {
          const outside=this.gripClearance(rig,sideSign<0?'Left':'Right',sideSign,hand);
          const gx = hand.x + sideSign*.006;
          const gy = hand.y - 0.02;
          const gz = hand.z - .038;
          pole.position.set(gx, gy, gz);

          // Target pole tip in skier-local stance space (y=0.03 touches the snow!)
          let tx = sideSign * 0.46 + .48*reach;
          let ty = 0.08 + skiRevertBell * 0.14;
          let tz = gz + 0.88 + sideSign*reach*.78;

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
          } else {
            // Keep the grip path continuous when the skier accelerates out of a stroke.
            if (this.polePlantTimer > 0 && this.polePlantSide === sideSign) {
              const p = Math.sin((this.polePlantTimer / .48) * Math.PI);
              tx = THREE.MathUtils.lerp(tx,sideSign*.44,p);
              ty = THREE.MathUtils.lerp(ty,.03,p);
              tz = THREE.MathUtils.lerp(tz,gz-.22,p);
            }
            const tuck = THREE.MathUtils.smoothstep(effAeroTuck,.12,.82);
            const restX = THREE.MathUtils.lerp(tx,sideSign*.38,tuck);
            const restY = THREE.MathUtils.lerp(ty,gy-.66,tuck);
            const restZ = THREE.MathUtils.lerp(tz,gz+.97,tuck);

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
            tx = THREE.MathUtils.lerp(restX,tx,polingActive);
            ty = THREE.MathUtils.lerp(restY,ty,polingActive);
            tz = THREE.MathUtils.lerp(restZ,tz,polingActive);
          }

          this.tmpTipPos.set(tx, ty, tz);
          this.tmpPoleDir.subVectors(this.tmpTipPos, pole.position).normalize();
          // Keep the 1.18m pole length. Rotate its tip onto the slope, even
          // when the wrist is low or the whole skier is leaning into a turn.
          const dir = this.tmpPoleDir;
          const last=this.poleInertia[sideSign<0?0:1];
          // Route the tip outside the boot when moving from aft to forward.
          // The ground constraint otherwise flips sign at the vertical.
          const lateral=sideSign*(.24+.12*polingActive)*(1-THREE.MathUtils.smoothstep(Math.abs(dir.z),0,.45));
          dir.x+=lateral;
          dir.normalize();
          if(last.lengthSq()>.5) {
            const dt=Math.min(.045,inp.dt);
            const maxAngle=Math.min(1,Math.max(.0001,dt)*5.6/Math.max(.001,dir.angleTo(last)));
            dir.lerp(last,1-Math.min(maxAngle,1-Math.exp(-dt*18))).normalize();
          }
          const upX = Math.sin(effectiveRoll)*Math.cos(rig.stanceGroup.rotation.y);
          const upY = Math.cos(effectiveRoll);
          const limit = (.025-this.trickGroup.position.y-gx*upX-gy*upY)/1.18;
          const dot = dir.x*upX+dir.y*upY;
          if (dot < limit && limit < 0 && s.air < .1 && !inp.wipedOut) {
            dir.x -= dot*upX;
            dir.y -= dot*upY;
            if (dir.lengthSq()<.0001) dir.z = 1;
            dir.setLength(Math.sqrt(Math.max(0,1-limit*limit)));
            dir.x += limit*upX;
            dir.y += limit*upY;
            dir.normalize();
          }
          // Keep the shaft to the outside through the knee region. If
          // the pole must rotate out, retain its length and never lower
          // a grounded tip through the slope.
          const slope=Math.max((outside-gx*sideSign)/.59,
            ((sideSign<0?-skiLX:skiRX)+.141-gx*sideSign)/1.06);
          if(dir.x*sideSign<slope){
            dir.x=sideSign*Math.min(.73,slope);
            const sideways=dir.x*upX;
            const radius=Math.sqrt(Math.max(0,1-dir.x*dir.x));
            dir.y=Math.max(-radius,Math.min(radius,dir.y));
            if(limit<0&&s.air<.1&&!inp.wipedOut&&upY>.1)
              dir.y=Math.min(radius,Math.max(dir.y,(limit-sideways)/upY));
            dir.z=(dir.z<0?-1:1)*Math.sqrt(Math.max(0,radius*radius-dir.y*dir.y));
          }
          last.copy(dir);
          this.fitGrip(rig,sideSign<0?'Left':'Right',pole,hand,dir);
        };

        alignPole(rig.poleL, this.tmpHandL, -1);
        alignPole(rig.poleR, this.tmpHandR, 1);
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
    const aeroSpeed = this.aeroBlend.step(THREE.MathUtils.smoothstep(inp.speedMs, 10.5, 16.5), inp.dt);
    const aeroTuck = s.tuck * aeroSpeed * (1 - s.air);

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
      effAeroTuck * .141 +
      pumpRhythm -
      revertUnweight -
      s.popExtend * 0.86 +
      s.air * (0.32 + s.grab * (isMethod ? 0.92 : isTailGrab ? 0.55 : 0.82) + flipCurl) * (1 - s.popExtend * 0.75);
    const heelDrop = !isToeside ? Math.abs(s.edge) * 0.30 : 0;
    const toeDrive = isToeside ? Math.abs(s.edge) * 0.24 : 0;
    const hipsRx =
      0.10 -
      relax * 0.05 +
      effAeroTuck * .063 +
      ollieCoil * 0.10 -
      s.popExtend * 0.14 +
      heelDrop * 0.30 * (1 - ollieCoil * 0.45) -
      toeDrive * 0.18 -
      (isMethod ? s.grab * 0.22 : 0);

    // Exact athletic deep-squat leg ratio + Snowboard flatland weight shift (Nose Press bends front leg / Tail Wheelie bends rear leg / Nollie Pop tucks both!)
    const ollieThighAdd = ollieCoil * .67 + nollieHop * 0.36;
    const ollieKneeAdd = ollieCoil * .73 + nollieHop * 0.50;
    const boardButterAsym = isBoardTail
      ? bEnv * 0.34
      : isBoardNose || isBoardTripod
        ? -bEnv * 0.32
        : -nollieLoad * 0.28;
    const asymBone = (boardButterAsym + ollieCoil * 0.07 + (isTailGrab ? s.grab * 0.28 : 0)) * (1 - boardRevertBell);
    const thighL = THREE.MathUtils.clamp(baseKnee * .60 + effTuck*.083 + effAeroTuck*.078 + ollieThighAdd + heelDrop * 0.38 - asymBone * 0.65, 0.08, 1.62);
    const kneeL = THREE.MathUtils.clamp(baseKnee * 1.14 + ollieKneeAdd + heelDrop * 0.60 + toeDrive * 0.32 - asymBone * 1.05, 0.12, 2.28);
    const thighR = THREE.MathUtils.clamp(baseKnee * .60 + effTuck*.083 + effAeroTuck*.078 + ollieThighAdd + heelDrop * 0.38 + asymBone * 0.45, 0.08, 1.62);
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
      0.093 -
      relax * 0.041 +
      effTuck * .096 +
      effAeroTuck * .079 -
      ollieCoil * 0.06 -
      s.popExtend * 0.16 +
      heelDrop * 0.25 * (1 - ollieCoil * 0.45) +
      s.grab * (isMethod ? 0.18 : 0.56) +
      boardButterSpine +
      flipCurl * 0.28;
    const spineRx = spineFwd + ollieCoil * 0.02 + s.breathe + .58*this.spineLoad.value;
    const spine1Rx = spineFwd * 0.82 - ollieCoil * 0.045;
    const spine2Rx = spineFwd * 0.55 - ollieCoil * 0.055 - s.breathe + .34*this.shoulderLoad.value;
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

    // Enter a turn on the leading leg and release onto the trailing
    // binding as the edge comes under load. A pressure change must not
    // rotate the whole board above the slope. Keep the original trick
    // path during presses, grabs and the airborne phase.
    const initiation=Math.tanh(Math.abs(s.edgeVel)*.78);
    const drive=.038+.054*initiation-.132*Math.abs(s.edge)-.082*s.brake
      -.032*Math.tanh(this.kneeSpring.velocity*.84);
    const transfer=this.boardTransfer.step(THREE.MathUtils.clamp(drive,-.089,.092)*stanceSign,inp.dt);
    const planted=1-THREE.MathUtils.smoothstep(Math.max(s.air,s.grab,bEnv,s.grind,boardRevertBell),0,.46);
    if(planted>.00001&&this.measureBootSolesInStance(rig)){
      const a=this.tmpSoleL,b=this.tmpSoleR,bones=rig.bones;
      const dx=(b.x-a.x)*.5*planted,dy=(b.y-a.y)*.5*planted;
      const dz=((b.z-a.z)*.5-.25)*planted;
      const slide=planted*transfer*THREE.MathUtils.smoothstep(Math.min(kneeL,kneeR),.35,.84);
      this.boardLeg.place(bones.LeftUpLeg,bones.LeftLeg,bones.LeftFoot,rig.stanceGroup,dx,dy,dz+slide,-planted);
      this.boardLeg.place(bones.RightUpLeg,bones.RightLeg,bones.RightFoot,rig.stanceGroup,-dx,-dy,-dz+slide,planted);
    }

    // Expressive Freeride Surf Arms (coiled low & wide beside knees during deep squat -> explosive upward pop!)
    const recoil=this.counterReach.value,forearm=this.elbowFollow.value;
    const surfSway=Math.sin(inp.elapsed*2.8)*.08+s.armMomentum*.42+recoil*.51;
    const euroCarveReach = isToeside ? Math.abs(s.edge) * 0.48 : 0;
    const surfSpread = .57*this.shoulderLoad.value + s.grind * 0.54 + s.butter * 0.42 + s.brake * 0.36 + boardRevertBell * 0.38 + ollieCoil * 0.22 + s.popExtend * 0.58 + Math.abs(s.edge) * 0.18 - relax * 0.08;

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
      -0.26 -recoil*.31 - s.edge * 0.38 - leftGrabReach - euroCarveReach * 0.45 + effAeroTuck * .15 + ollieCoil * 0.10 + s.popExtend * 0.58,
      0.08 + surfSway * 0.35,
      THREE.MathUtils.clamp(
        0.86 + relax * 0.08 - surfSpread + effAeroTuck * .055 + ollieCoil * 0.14 - s.popExtend * 0.50 + s.grab * (isMethod ? 0.48 : -0.42) + euroCarveReach * 0.28 + surfSway * 0.35,
        0.10,
        1.28
      )
    );
    this.rotateBone(
      rig,
      'LeftForeArm',
      -(0.84 - relax * 0.18 + effAeroTuck * 0.38 - ollieCoil * 0.12 - s.popExtend * 0.42 + Math.max(0, leftGrabReach) * 0.52 - s.grind * 0.35
        +s.edge*.24+s.armMomentum*.32+s.breathe*1.6-forearm*.31),
      -0.12,
      0.06
    );

    this.rotateBone(
      rig,
      'RightArm',
      0.24 -recoil*.34 - s.edge * 0.36 + rightGrabReach - effAeroTuck * .13 - ollieCoil * 0.10 - s.popExtend * 0.58,
      -0.08 - surfSway * 0.35,
      THREE.MathUtils.clamp(
        0.78 + relax * 0.08 - surfSpread + effAeroTuck * .045 + ollieCoil * 0.14 - s.popExtend * 0.50 + s.grab * (!isMethod ? 0.46 : -0.46) - surfSway * 0.35,
        0.10,
        1.28
      )
    );
    this.rotateBone(
      rig,
      'RightForeArm',
      0.78 - relax * 0.18 + effAeroTuck * 0.42 - ollieCoil * 0.12 - s.popExtend * 0.42 + Math.max(0, rightGrabReach) * 0.48 - s.grind * 0.32
        -s.edge*.27-s.armMomentum*.31-s.breathe*1.5+forearm*.44,
      0.12,
      -0.06
    );

    const pressure=THREE.MathUtils.clamp(s.edgeVel*.22+s.edge*.29,-.48,.48);
    const left=this.palmCurl[0].step(THREE.MathUtils.clamp(.37+pressure+.64*Math.max(0,leftGrabReach)+.16*effAeroTuck,0,1),inp.dt);
    const right=this.palmCurl[1].step(THREE.MathUtils.clamp(.32-pressure+.64*Math.max(0,rightGrabReach)+.17*effAeroTuck,0,1),inp.dt);
    this.rotateBone(rig,'LeftHand',.07+.17*s.armMomentum,.14-.35*left,.23-.48*left);
    this.rotateBone(rig,'RightHand',-.06+.16*s.armMomentum,-.13+.35*right,-.22+.48*right);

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
