import * as THREE from 'three';
import { samplePisteSide } from './PisteEdges';
import { snowBounce, terrainLightUniforms } from './TerrainLighting';
import {RouteCurve} from './RouteCurve';
import {GuestRoute, GuestSpacing} from './GuestSpacing';
import type { SnowVFX } from './SnowVFX';
import { PassingGuest, helmetLandmark } from './GuestExposure';
import { GuestSupport } from './GuestSupport';
import { finishGuest } from './GuestFinish';
import { guestDepth, guestDetail, patchGuestPack, roundGuest } from './GuestCloseup';
import { winterGLSL,winterLight } from './EnvReflections';
import { GuestTracks } from './GuestTracks';
import { InstanceDetail, modelParts } from './SceneDetail';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CrowdLevel, LandmarkData, LiftData, TrailData } from '../types';
import type { CollisionWorld } from './CollisionWorld';
import type { TerrainField } from './TerrainField';
import { assetUrl } from '../utils/assetUrl';
import { loadGltfWithProgress } from '../utils/assetLoader';

// The impact frame starts with the incoming pose and velocity. Interpolate
// through knee compression before the shoulder meets the snow.
export function fallEnvelope(left:number,total:number) {
  return THREE.MathUtils.smootherstep(total-left,0,.57)*THREE.MathUtils.smootherstep(left,0,1.03);
}

export function fallMomentum(left:number,total:number) {
  const age=total-left;
  return Math.max(1-THREE.MathUtils.smoothstep(age,.04,.91),1-THREE.MathUtils.smoothstep(left,0,.63));
}

export function blendFall(weights:Float32Array,slot:number,down:number,sign:number) {
  const k=slot*5;
  // Throw both arms out first. Bring them in when the hips meet the snow.
  const brace=THREE.MathUtils.smoothstep(down,0,.25)*(1-THREE.MathUtils.smoothstep(down,.25,.89));
  const fold=THREE.MathUtils.smoothstep(down,.25,1);
  const bias=down*.146;
  const share=1-bias;
  weights[k+3]=share*brace;
  weights[k+4]=share*(1-brace)*fold;
  const free=share*(1-brace)*(1-fold);
  weights[k]=weights[k]*free+(sign>0?bias:0);
  weights[k+1]=weights[k+1]*free+(sign<0?bias:0);
  weights[k+2]*=free;
}

export function guestClearance(eye:THREE.Vector3,m:ArrayLike<number>,near:number) {
  let lift=0;
  for(const h of [0,.86,1.65]){
    const x=m[12]+h*m[4]-eye.x,z=m[14]+h*m[6]-eye.z;
    const crown=m[13]+h*m[5]+.46+near*.7;
    const weight=1-THREE.MathUtils.smootherstep(Math.sqrt(x*x+z*z),.88+near,3.66+near);
    lift=Math.max(lift,(crown-eye.y)*weight);
  }
  return lift;
}

/** Some early resort exports omit pisteType. Keep the authored centreline
 * and only admit identified, descending ski runs in that format. */
export function crowdTrail(t:TrailData){
  if(t.points.length<4||t.length<=(t.featured?120:320))return false;
  const downhill=t.pisteType==='downhill'||t.pisteType==='snow_park'||
    (!t.pisteType&&t.verticalDrop>20&&t.points[0][1]>t.points[t.points.length-1][1]);
  return downhill;
}

interface ActiveSkierAgent {
  route:GuestRoute;
  curve: RouteCurve;
  trailLen: number;
  trailWidth: number;
  t: number;
  speed: number;
  weaveAmp: number;
  weaveFreq: number;
  edgeLoad: number;
  phase: number;
  isSnowboard: boolean;
  jacketColor: THREE.Color;
  // Live world state for real skier-to-skier collisions
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vz: number;
  knockedTimer: number;
  fallSide:number;
  delay:number;
  hitCooldown: number;
}

// A short poling run on the flat part of a plaza. Each half of the
// circuit has two straights and a semicircle. The skis always follow
// the tangent, including while coasting into a stop on the straight.
const turnRadius=2.48;
export function plazaGlide(time:number,length:number,phase:number,out:THREE.Vector4) {
  const r=Math.min(turnRadius,length*.347);
  const straight=length*.5-r,curve=Math.PI*r;
  const leg=2*straight+curve;
  // Limit peak yaw rate on short circuits. The smoothstep distance
  // profile reaches 1.5 times the mean speed at the middle of the turn.
  const travel=leg/Math.min(1.09+.29*Math.cos(phase),.62*r);
  const end=travel+2.18+1.63*(1+Math.sin(phase*1.8));
  const t=(time+phase*4.87)%(2*end);
  const reverse=t>=end;
  const k=Math.min(1,(reverse?t-end:t)/travel);
  const d=k*k*(3-2*k)*leg;
  const angle=THREE.MathUtils.clamp((d-straight)/r,0,Math.PI);
  const x=length*.5+Math.min(d,straight)-Math.max(0,d-straight-curve)+r*Math.sin(angle);
  const offset=r*Math.cos(angle);
  const speed=4*k*(1-k);
  return out.set(reverse?length-x:x,angle+(reverse?Math.PI:0),speed,reverse?-offset:offset);
}

interface PrepSkierAgent {
  route:GuestRoute;
  wx: number;
  wy: number;
  wz: number;
  baseYaw: number;
  stagingX:number;
  stagingZ:number;
  slide:number;
  routeTime:number;
  idlePhase: number;
  zone: 'summit' | 'trailhead' | 'lift_queue';
  isSnowboard: boolean;
  jacketColor: THREE.Color;
  knockedTimer: number;
  knockedDirX: number;
  knockedDirZ: number;
  hitCooldown: number;
}

const ALPINE_JACKETS = [
  0xc6b392, 0x302632, 0xbe572c, 0xb5cac4, 0x1d252a, 0x346f97, 0x788250,
  0x243645, 0xeac939, 0x967984, 0x1e584a, 0xe6dfd6, 0x546080,
  0xdc2626, // Alpine red
  0x0284c7, // Glacier blue
  0xea580c, // Mountain orange
  0x059669, // Spruce green
  0xca8a04, // Gold ochre
  0xf1f5f9, // Glacier white
  0x4f46e5, // Deep cobalt
  0xbe123c, // Racing crimson
  0x0d9488, // Nordic teal
  0x334155, // Slate matte
];

// The trail cycle uses steps of 8. Use a different period for the outfits
// so a procession of visitors on one trail does not look like a team uniform.
function guestOutfit(index:number, board:boolean, pool:number){
  const t=index+(board?83:0)+pool*173;
  const season=(index>>3)+pool*3;
  const swatch=(index*7+season*11+(board?13:0))%ALPINE_JACKETS.length;
  return new THREE.Color(ALPINE_JACKETS[swatch]).offsetHSL(.046*Math.sin(t*3.76),
    -.14+.09*Math.cos(t*5.57),.092*Math.sin(t*8.95));
}

interface InstancedMultiPrim {
  poses: THREE.Matrix4[];
  jackets: THREE.Color[];
  batch: InstanceDetail;
  support: GuestSupport;
  marker: THREE.Vector3[];
  weights: Float32Array;
  reach: Float32Array;
}

export interface SkierCollisionResult {
  collided: boolean;
  impactSpeed: number;
  isPrepSkier: boolean;
}

/**
 * Realistic Jiangjunshan Multi-Zone Crowd & Collision System (GPU-Instanced, ~8 Draw Calls!)
 * - Up to 160 active carving skiers/snowboarders weighted by real Jiangjunshan trail popularity
 * - Up to 80 stationary/prepping skiers at Guangmingding summit deck, trailhead staging areas & lift queues
 * - Real momentum-transfer skier-to-skier collision physics (bump deflection, NPC knockdown slide & recovery)
 */
export class CrowdSystem {
  public group = new THREE.Group();
  readonly riders=new THREE.Scene();
  private nearestSq=Infinity;
  private fromEye=Infinity;
  private portrait=new THREE.Vector3();
  readonly passing=new PassingGuest();
  private eye=new THREE.Vector3();
  private spraySeats=new Float32Array(3);
  private passers=new Int32Array(3);
  private wakeView=new THREE.Frustum();
  private guestBounds=new THREE.Sphere(new THREE.Vector3(),1.08);
  private skiInst!: InstancedMultiPrim;
  private boardInst!: InstancedMultiPrim;

  private activeSki: ActiveSkierAgent[] = [];
  private activeBoard: ActiveSkierAgent[] = [];
  private prepSki: PrepSkierAgent[] = [];
  private prepBoard: PrepSkierAgent[] = [];

  private readonly maxActivePerType = 80; // 160 total active carving skiers/boarders
  private readonly maxPrepPerType = 40;   // 80 total summit/trailhead/lift-queue prepping skiers
  private readonly maxInstPerType = 120;  // 240 total sculpted humans!

  private targetActivePerType = 28;
  private targetPrepPerType = 14;

  private dummy = new THREE.Object3D();
  private loader = new GLTFLoader();
  private fabric?:THREE.Texture;

  // A single packed scan is shared with the player. Anchor the fabric to
  // each rest pose so the pressure creases follow the moving sleeve.
  private cloth(shader:THREE.WebGLProgramParametersWithUniforms,coat:boolean){
    snowBounce(shader);
    if(!this.fabric)return;
    shader.uniforms.uGuestFabric={value:this.fabric};
    const varying='varying vec3 vThread;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vThread=position;');
    shader.fragmentShader=varying+'uniform sampler2D uGuestFabric;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float nearFold=1.-smoothstep(7.,22.,length(vViewPosition));
        float garment=${coat?'1.':'smoothstep(.198,.24,vThread.y)*(1.-smoothstep(1.15,1.31,vThread.y))'};
        if(nearFold*garment>.005){
          vec2 fibre=vThread.xy+vec2(.71,.24)*vThread.z;
          fibre.y+=.042*sin(vThread.x*13.+vThread.y*7.);
          vec3 textureFold=texture2D(uGuestFabric,fibre*vec2(1.74,1.31)).rgb;
          vec3 ux=dFdx(-vViewPosition),uy=dFdy(-vViewPosition);
          vec3 ax=cross(uy,normal),ay=cross(normal,ux);
          vec2 slope=textureFold.xy-.5;
          vec3 perturb=ax*dot(slope,dFdx(fibre))+ay*dot(slope,dFdy(fibre));
          float area=dot(ux,ax);
          normal=normalize(normal-perturb*sign(area)*nearFold*garment*1.51/max(.0000001,abs(area)));
          diffuseColor.rgb*=1.-nearFold*garment*.88*(1.-textureFold.b);
        }
      `);
  }
  private ready = false;

  private readonly normal = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly pt = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly contactVelocity = new THREE.Vector3();
  private collisions?: CollisionWorld;
  private readonly contact = this.buildContacts();
  private readonly tracks = new GuestTracks();
  private readonly spacing=new GuestSpacing();

  private buildContacts() {
    // One shared draw, including waiting guests. The instance matrix follows
    // the ski bases and local DEM tangent, independently of the torso lean.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(32,32,1,32,32,32);
    gradient.addColorStop(0,'rgba(19,32,52,.58)');
    gradient.addColorStop(.53,'rgba(19,32,52,.26)');
    gradient.addColorStop(1,'rgba(19,32,52,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,64,64);
    const geo = new THREE.PlaneGeometry(1.32,2.2).rotateX(-Math.PI/2).translate(0,.031,0);
    const mat = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas), transparent:true,
      depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2});
    const projected = new THREE.InstancedMesh(geo,mat,2*this.maxInstPerType);
    projected.count = 0;
    projected.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    projected.frustumCulled = false;
    projected.userData.noAO = true;
    this.group.add(projected);
    return projected;
  }

  constructor(private terrain: TerrainField, private mobilePerf = false,private powder?:SnowVFX) {
    this.group.add(this.tracks.mesh,this.riders);
  }

  // Called after asynchronous scenery generation, once station and wall colliders exist.
  private readonly glide=new THREE.Vector4();
  public setObstacles(world: CollisionWorld) {
    this.collisions = world;
    const guests=[...this.prepSki,...this.prepBoard];
    for (const a of guests) {
      const p=world.freePoint(a.wx,a.wz,this.terrain.meta.worldSize*.465,1.1);
      a.wx=a.stagingX=p.x; a.wz=a.stagingZ=p.z;
      a.wy=this.terrain.getHeight(p.x,p.z);
      a.slide=0;
    }
    for(const a of guests){
      const walk=a.zone==='summit'&&!a.isSnowboard;
      const desired=walk?11.8+2.3*Math.cos(a.idlePhase):a.zone==='lift_queue'?.8:2.1;
      let circuit=0,course=0;
      let heading=a.baseYaw;
      for(const offset of walk?[0,.76,-.76,1.49,-1.49,2.34,-2.34,Math.PI]:[0]){
        const yaw=a.baseYaw+offset,fx=-Math.sin(yaw),fz=-Math.cos(yaw);
        let clear=walk;
        const room=1.26+turnRadius,limit=this.terrain.meta.worldSize*.465;
        clear=clear&&!world.isBlocked(a.wx,a.wz,room)&&!world.nearFence(a.wx,a.wz,room)
          &&Math.max(Math.abs(a.wx),Math.abs(a.wz))+room<=limit;
        for(let d=.28;d<=desired;d+=.28){
          const x=a.wx+d*fx,z=a.wz+d*fz;
          if(Math.max(Math.abs(x),Math.abs(z))>this.terrain.meta.worldSize*.465||
            world.isBlocked(x,z,1.18)||Math.abs(this.terrain.getHeight(x,z)-a.wy)>d*(walk?.128:.22))break;
          if(guests.some(b=>{
            if(b===a)return false;
            const dx=x-b.wx,dz=z-b.wz;
            const k=THREE.MathUtils.clamp(-dx*Math.sin(b.baseYaw)-dz*Math.cos(b.baseYaw),0,b.slide);
            return (dx+k*Math.sin(b.baseYaw))**2+(dz+k*Math.cos(b.baseYaw))**2<2.72;
          }))break;
          if(d>a.slide){a.slide=d;heading=yaw;}
          // Evaluate a complete turning envelope for each candidate heading.
          // A wall near the end only shortens this route. It no longer
          // cancels an earlier safe arc on the other side of the plaza.
          if(clear){
            if(world.isBlocked(x,z,room)||world.nearFence(x,z,room)||Math.max(Math.abs(x),Math.abs(z))+room>limit)clear=false;
            else if(d>6.4&&d>circuit){circuit=d;course=yaw;}
          }
        }
      }
      a.baseYaw=circuit?course:heading;
      a.slide=circuit||Math.min(a.slide,2.1);
      this.tracks.stage(this.terrain,a);
    }
  }

  private align(x: number,y: number,z: number,yaw: number,tilt: number) {
    // A planar binding frame keeps both tips on the same local tangent.
    const up=this.terrain.getNormal(x,z,this.normal,.85);
    this.back.set(Math.sin(yaw),0,Math.cos(yaw));
    this.across.crossVectors(up,this.back).normalize();
    this.back.crossVectors(this.across,up);
    this.dummy.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across,up,this.back));
    if (tilt) this.dummy.rotateZ(tilt);
    this.dummy.position.set(x,y,z);
  }


  private fitGuest(matrix:THREE.Matrix4,phase:number) {
    // The root remains at the binding. Ratios are stable across GPU batch
    // reordering and the LOD switch, unlike a gl_InstanceID-based variation.
    const h=.965+.091*Math.sin(phase*21.37);
    const w=.99+.088*Math.cos(phase*13.81);
    const load=Math.sin(phase*6.13);
    const depth=load>.56?1.005+(load-.56)*.103:.972+.031*load;
    this.dummy.scale.set(w,h,depth);
    this.dummy.updateMatrix();
    matrix.copy(this.dummy.matrix);
    this.dummy.scale.setScalar(1);
  }

  private buildInstancedGroup(scene: THREE.Group, maxCount: number,lod?:ArrayBuffer,board=false): InstancedMultiPrim {
    const parts = modelParts(scene);
    const jacket = parts.findIndex(p => !Array.isArray(p.mat) && p.mat.name.includes('Jacket'));
    if (jacket > 0) [parts[0], parts[jacket]] = [parts[jacket], parts[0]];
    const jacketMat=parts[0].mat;
    if(!Array.isArray(jacketMat)){
      jacketMat.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec4 vGuest;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vGuest=vec4(position,fract(length(instanceMatrix[1].xyz)*32.73));
        `);
        shader.fragmentShader='varying vec4 vGuest;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          // Use the cut of the relaxed coat, before any gesture, to
          // wrap the contrasting panel around the welded shoulder.
          float side=abs(vGuest.x);
          float crown=smoothstep(.12,.29,side);
          float chest=vGuest.y+.038*crown+.12*max(0.,side-.28)
            -.024*smoothstep(.07,.20,-vGuest.z)+.011*vGuest.x;
          float seam=max(.001,fwidth(chest));
          float yoke=smoothstep(1.14,1.16,chest)*step(.42,vGuest.w);
          float hem=(1.-smoothstep(.79,.805,chest))*(1.-step(.38,vGuest.w));
          float forearm=smoothstep(.29,.31,abs(vGuest.x))*(1.-step(.25,vGuest.w));
          float shade=max(max(yoke,hem),forearm);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.035,.055),shade*.77);
          float vent=abs(side-.156-.38*(vGuest.y-.91));
          // Reflective piping just inside the yoke and a bound hem.
          float trim=min(1.,.008/seam);
          float piping=(1.-smoothstep(.002,.003+.56*seam,abs(chest-1.143)))*step(.42,vGuest.w)*trim;
          float binding=1.-smoothstep(.001,.004+seam,abs(chest-.747));
          diffuseColor.rgb*=1.-.36*binding;
          diffuseColor.rgb+=piping*vec3(.124,.138,.15);
          float chestSide=smoothstep(.06,.14,-vGuest.z);
          float pocket=(1.-smoothstep(.077,.089,abs(vGuest.y-.914)))*chestSide;
          float flap=1.-smoothstep(.007,.011+.57*seam,vent);
          float tape=1.-smoothstep(.002,.004+.52*seam,vent);
          float guard=(1.-smoothstep(.009,.018+.42*seam,side))*chestSide;
          diffuseColor.rgb*=1.-trim*(.22*guard+pocket*(.27*flap+.49*tape));
        `);
        this.cloth(shader,true);
        finishGuest(shader,true,board,this.mobilePerf);
      };
    }
    const gear=parts.find(p=>!Array.isArray(p.mat)&&p.mat.name.includes('DarkGear'))?.mat;
    if(gear&&!Array.isArray(gear)){
      gear.onBeforeCompile=shader=>{
        patchGuestPack(shader);
        shader.vertexShader='varying vec3 vKit;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vKit=vec3(position.y,fract(length(instanceMatrix[0].xyz)*13.71),
                    fract(length(instanceMatrix[1].xyz)*27.43));
        `);
        shader.uniforms.uWinter={value:winterLight()};
        shader.uniforms.uGuestDEM=terrainLightUniforms.uTlHeight;
        shader.uniforms.uGuestBounds=terrainLightUniforms.uTlBounds;
        shader.uniforms.uGuestSun=terrainLightUniforms.uTlSunVis;
        shader.fragmentShader=winterGLSL+`
          varying vec3 vKit;
          uniform sampler2D uGuestDEM,uGuestSun;
          uniform vec4 uGuestBounds;
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float bright=step(.76,vKit.y);
          // Keep the strap, foam rim, ear pads and vents independent of
          // the shell even on a white helmet. CROWN in build_crowd.py.
          vec3 pigment=vColor.rgb-vec3(.323,.429,.503);
          float hat=step(dot(pigment,pigment),.0016);
          float pants=step(.215,vKit.x)*(1.-step(.71,vKit.x));
          // Identify the gold coating from the authored pigment before the
          // glTF material factor (0.80 linear) darkens it.
          float lens=step(.87,vColor.r)*step(.31,vColor.g)*step(vColor.b,.16)*step(1.26,vKit.x);
          vec3 shell=mix(vec3(.26,.30,.33),vec3(.72,.70,.59),step(.88,vKit.y));
          vec3 cloth=mix(vec3(.10,.084,.078),vec3(.35,.31,.224),step(.84,vKit.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,cloth,step(.56,vKit.y)*pants*.76);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.025,.032,.049),shell,bright),hat);
          // Elastic is a dyed piece, separate from the visor and shell.
          // The depth and visible rigs use the same seven baked poses.
          vec3 tag=vColor.rgb-vec3(.125,.159,.283);
          float band=step(dot(tag,tag),.0008);
          vec3 strap=mix(vec3(.031,.038,.043),vec3(.261,.073,.046),step(.48,vKit.z));
          strap=mix(strap,vec3(.48,.47,.391),step(.71,vKit.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,strap,band);
          vec3 tint=mix(vec3(.038,.139,.248),vec3(.214,.046,.115),step(.31,vKit.z));
          tint=mix(tint,vec3(.087,.289,.199),step(.535,vKit.z));
          tint=mix(tint,diffuseColor.rgb,step(.76,vKit.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,tint,lens);
        `).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.34,hat);
          roughnessFactor=mix(roughnessFactor,.125,lens);
        `).replace('#include <opaque_fragment>',`
          if(lens>.5 && length(vViewPosition)<64.){
            vec3 eye=normalize(vViewPosition);
            vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
            // The optical surface itself supplies both principal
            // curvatures. Thin-film colour depends on incidence, not
            // screen height or an artificial band at the horizon.
            vec3 origin=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
            vec2 dir=normalize(ray.xz+.0001);
            float slope=ray.y/max(.025,length(ray.xz));
            float horizon=-.56,range=21.,landing=24.;
            // Read the actual valley skyline only on the small mirror
            // surface. The sun mask distinguishes lit snow from a bowl.
            for(int k=0;k<9;k++){
              vec2 p=(origin.xz+dir*range-uGuestBounds.xy)/uGuestBounds.zw;
              if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))break;
              float grade=(textureLod(uGuestDEM,p,0.).r-origin.y)/range;
              if(k==0||grade>horizon&&slope>horizon)landing=range;
              horizon=max(horizon,grade);
              range*=1.87;
            }
            float light=textureLod(uGuestSun,(origin.xz+dir*landing-uGuestBounds.xy)/uGuestBounds.zw,0.).r;
            float angle=slope-horizon;
            vec3 field=winterRadiance(vec3(dir.x,clamp(angle,-.99,.99),dir.y));
            vec3 snow=mix(vec3(.12,.18,.29),vec3(.65,.73,.81),light)*(.36+field*.92);
            vec3 ridge=mix(snow,vec3(.044,.062,.094),smoothstep(-.29,0.,angle));
            vec3 sky=mix(ridge,vec3(.12,.29,.49)*(.46+1.22*field),smoothstep(-.01,.033,angle));
            float exposure=clamp(dot(outgoingLight,vec3(.49,.58,.19))+.27,.092,1.16);
            float grazing=1.-max(0.,dot(eye,normal));
            vec3 coating=mix(diffuseColor.rgb+.024,vec3(.082,.128,.21),grazing*grazing);
            outgoingLight=exposure*(coating*(.067+2.05*sky.g)+sky*(.29+.71*pow(grazing,4.)));
          }
          #include <opaque_fragment>`);
        this.cloth(shader,false);
        finishGuest(shader,false,board,this.mobilePerf);
      };
    }
    const poses = Array.from({length:maxCount}, () => new THREE.Matrix4());
    const jackets: THREE.Color[] = [];
    // Beyond a few hundred metres a skier occupies only a handful of pixels.
    // Keep the coloured jacket, darker trousers and the same pose on the slope.
    const geo = new THREE.CylinderGeometry(.22, .13, 1.58, 5, 3).translate(0,.81,0);
    const pos = geo.attributes.position;
    const tint = new Float32Array(pos.count*3);
    for (let i=0; i<pos.count; i++) {
      const y = pos.getY(i);
      tint.fill(y < .7 ? .09 : y > 1.5 ? .28 : 1, i*3, i*3+3);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(tint,3));
    const proxy = {geo, mat:new THREE.MeshLambertMaterial({vertexColors:true})};
    const weights = new Float32Array(maxCount*5),reach=new Float32Array(maxCount*2);
    const close=parts.map(({geo,mat})=>({geo:roundGuest(geo),mat}));
    const compact=guestDetail(parts,lod);
    const batch = new InstanceDetail(this.riders, compact??parts, proxy, poses, this.mobilePerf ? 168 : 246, 2.5, true, jackets, weights,
      close,this.mobilePerf?8.5:12,compact?parts:undefined,this.mobilePerf?26:35,reach);
    batch.count = 0;
    for (const m of this.riders.children) {
      m.receiveShadow=false;
      if(m instanceof THREE.InstancedMesh&&m.material===gear&&m.castShadow)
        m.customDepthMaterial=guestDepth();
    }
    return { poses, jackets, batch, weights, reach, support:new GuestSupport(close),marker:helmetLandmark(parts[1].geo) };
  }

  writeReflections(mesh:THREE.InstancedMesh,eye:THREE.Vector3) {
    let n=0;
    if(this.ready && this.group.visible)for(const pool of [this.skiInst,this.boardInst]) {
      for(let i=0;i<pool.batch.count && n<mesh.instanceMatrix.count;i++){
        const m=pool.poses[i];
        if(this.pt.setFromMatrixPosition(m).distanceToSquared(eye)>96*96)continue;
        mesh.setMatrixAt(n,m);
        mesh.setColorAt(n++,pool.jackets[i]);
      }
    }
    mesh.count=n;
    if(n){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor!.needsUpdate=true;
    }
  }

  /** Angular cue for a rider scanning traffic just ahead. Limit both
   * the sector and the weight behind the lower shoulder. */
  glance(position:THREE.Vector3,yaw:number){
    if(!this.ready||!this.group.visible)return 0;
    const u=Math.sin(yaw),v=Math.cos(yaw);
    let target=0,best=0;
    for(const group of [this.skiInst,this.boardInst]){
      for(let i=0;i<group.batch.count;i++){
        const m=group.poses[i].elements;
        const x=m[12]-position.x,z=m[14]-position.z;
        const d2=x*x+z*z;
        if(d2>196||Math.abs(m[13]-position.y)>6)continue;
        const along=-x*u-z*v,across=-x*v+z*u;
        if(along<-.6||Math.abs(across)>7)continue;
        const weight=(1-THREE.MathUtils.smoothstep(d2,9,196))*THREE.MathUtils.smoothstep(along,-.6,1.9);
        if(weight<=best)continue;
        best=weight;
        target=weight*THREE.MathUtils.clamp(Math.atan2(across,Math.max(.84,along)),-.62,.62);
      }
    }
    return target;
  }

  /** Clearance above a passing helmet or a fallen board. Approach over a
   * few metres, before a shoulder can intersect the lens near plane. */
  cameraRise(eye:THREE.Vector3,near:number){
    if(!this.ready||!this.group.visible)return 0;
    let height=0;
    for(const pool of [this.skiInst,this.boardInst]){
      for(let i=0;i<pool.batch.count;i++){
        const m=pool.poses[i].elements;
        const dx=m[12]-eye.x,dz=m[14]-eye.z;
        if(dx*dx+dz*dz>36)continue;
        height=Math.max(height,guestClearance(eye,m,near));
      }
    }
    return height;
  }

  prepareShadow(pass:THREE.Scene){
    if(!this.ready)return;
    for(const pool of [this.skiInst,this.boardInst]){
      const meshes=pool.batch.prepareShadow();
      if(meshes)pass.children.push(...meshes);
    }
  }

  guestPass(mode:'colour'|'shadow',light?:THREE.Frustum){
    if(!this.ready||!this.group.visible)return;
    this.skiInst.batch.guestPass(mode,light);
    this.boardInst.batch.guestPass(mode,light);
  }

  get nearGuest(){ return this.group.visible && this.nearestSq<7.4*7.4; }
  get guestFocus(){return this.group.visible&&this.fromEye<11*11?this.portrait:null;}

  public prepareView(position: THREE.Vector3, frustum: THREE.Frustum, range: number,lightView:THREE.Frustum, rider?:THREE.Vector3, focalPixels=0) {
    this.eye.copy(position);
    this.wakeView.copy(frustum);
    this.nearestSq=this.fromEye=Infinity;
    this.passing.transform=undefined;
    let nearest=8.4*8.4;
    if (!this.ready || !this.group.visible) return;
    this.skiInst.batch.update(position,frustum,range,lightView,focalPixels);
    this.boardInst.batch.update(position,frustum,range,lightView,focalPixels);
    const shadows = this.contact;
    let n = 0;
    for (const pool of [this.skiInst, this.boardInst]) {
      for (let i=0; i<pool.batch.count; i++) {
        const matrix = pool.poses[i];
        if (this.pt.setFromMatrixPosition(matrix).distanceToSquared(position) > 110*110) continue;
        if(rider){
          this.nearestSq=Math.min(this.nearestSq,this.pt.distanceToSquared(rider));
          const dist=this.pt.distanceToSquared(position);
          // The feet can leave the frame before the head and shoulders.
          if(dist<nearest){
            this.guestBounds.center.copy(this.pt).y+=.91;
            if(frustum.intersectsSphere(this.guestBounds)){
              this.passing.set(matrix,pool.marker,pool.weights,pool.reach,i);
              nearest=dist;
            }
          }
          if(dist<this.fromEye&&frustum.containsPoint(this.pt)){
            this.fromEye=dist;this.portrait.copy(this.pt);
          }
        }
        // A lean towards local -X loads the +X ski. Share the actual
        // pose blend with the cut rather than fitting an independent arc.
        const outside=pool.weights[i*5]-pool.weights[i*5+1];
        if(i<this.targetActivePerType) {
          const board=pool===this.boardInst;
          const agent=(board?this.activeBoard:this.activeSki)[i];
          const down=fallEnvelope(agent.knockedTimer,3.2);
          this.tracks.sample(i+(board?this.maxActivePerType:0),matrix,board,this.terrain,down,false,outside);
        }else{
          const board=pool===this.boardInst,slot=i-this.targetActivePerType;
          const guest=(board?this.prepBoard:this.prepSki)[slot];
          if(guest.slide>.6){
            const offset=this.maxActivePerType*2+(board?this.maxPrepPerType:0);
            this.tracks.sample(offset+slot,matrix,board,this.terrain,fallEnvelope(guest.knockedTimer,3.4),true,outside);
          }
        }
        if(matrix.elements[5]>.69) shadows.setMatrixAt(n++,matrix);
      }
    }
    this.tracks.flush();
    shadows.visible = n > 0;
    shadows.count = n;
    if (n) {
      shadows.instanceMatrix.clearUpdateRanges();
      shadows.instanceMatrix.addUpdateRange(0,n*16);
      shadows.instanceMatrix.needsUpdate = true;
    }
  }

  public async init(trails: TrailData[], lifts: LiftData[] = [], landmarks: LandmarkData[] = [],fabric?:THREE.Texture): Promise<void> {
    this.fabric=fabric;
    const [skiGltf, boardGltf,lod] = await Promise.all([
      loadGltfWithProgress(this.loader, assetUrl('/models/npc_ski.glb?v=23'), 1_276_848),
      loadGltfWithProgress(this.loader, assetUrl('/models/npc_snowboard.glb?v=23'), 1_405_432),
      fetch(assetUrl('/models/guest_lod.bin?v=17')).then(r=>r.ok?r.arrayBuffer():undefined).catch(()=>undefined),
    ]);

    this.skiInst = this.buildInstancedGroup(skiGltf.scene, this.maxInstPerType,lod);
    this.boardInst = this.buildInstancedGroup(boardGltf.scene, this.maxInstPerType,lod,true);

    const validTrails = trails.filter(crowdTrail);
    if (validTrails.length === 0) return;

    // Prioritize flagship Jiangjunshan runs (金光大道, 银光大道, 云海大道, 阳光大道, 心流PARK) like real visitor traffic!
    const sorted = [...validTrails].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    const curves = sorted.map((t) => ({
      trail: t,
      curve: new RouteCurve(t.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))),
    }));

    const makeActive = (isBoard: boolean): ActiveSkierAgent[] => {
      const list: ActiveSkierAgent[] = [];
      for (let i = 0; i < this.maxActivePerType; i++) {
        // ~65% traffic on flagship runs, ~35% distributed across secondary runs
        const pickIdx = i < 52 ? i % Math.min(8, curves.length) : i % curves.length;
        const { trail, curve } = curves[pickIdx];
        const isBeginner = trail.difficulty === 'novice' || trail.difficulty === 'easy';
        const speed = isBeginner ? 6.2 + Math.random() * 3.8 : 10.2 + Math.random() * 9.0;
        const col = guestOutfit(i,isBoard,1);

        const edgeSamples = this.terrain.pisteEdges?.samples(trail.id);
        let minWidth = trail.width;
        if (edgeSamples && edgeSamples.length > 0) {
          minWidth = Infinity;
          for (let s = 0; s < edgeSamples.length; s++) {
            const w = edgeSamples[s].left + edgeSamples[s].right;
            if (w < minWidth) minWidth = w;
          }
        }

        list.push({
          route:new GuestRoute(),
          curve,
          trailLen: Math.max(100, trail.length),
          trailWidth: minWidth,
          t: i<4 ? .012+Math.random()*.033 : .04+Math.random()*.92,
          speed,
          weaveAmp: Math.min(speed*.48, minWidth * (.10 + Math.random() * .16)),
          weaveFreq: .76 + Math.random() * .57,
          edgeLoad: 0,
          phase: Math.random() * Math.PI * 2,
          isSnowboard: isBoard,
          jacketColor: col,
          wx: 0,
          wy: 0,
          wz: 0,
          vx: 0,
          vz: 0,
          knockedTimer: 0,
          fallSide:1, delay:0,
          hitCooldown: 0,
        });
      }
      return list;
    };

    // Build realistic stationary/prepping skier clusters at Summit Guangmingding, Trailhead Prep Zones & Lift Base Queues!
    const prepSpots: { x: number; z: number; yaw: number; zone: PrepSkierAgent['zone'] }[] = [];

    // 1) Summit Guangmingding Lounge & Top Prep Staging Plaza
    const summitLm = landmarks.find((l) => l.kind === 'summit_lodge');
    if (summitLm) {
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2 + Math.random() * 0.3;
        const rad = 11 + Math.random() * 24;
        prepSpots.push({
          x: summitLm.pos[0] + Math.cos(ang) * rad,
          z: summitLm.pos[2] + Math.sin(ang) * rad,
          yaw: Math.random() * Math.PI * 2,
          zone: 'summit',
        });
      }
    }

    // 2) Trailhead Strapping-In & Staging Flanks (standing off to the left/right edges ~5–11m from centerline so they look real!)
    const stagingTrails = sorted.slice(0, Math.min(8, sorted.length));
    for (const tr of stagingTrails) {
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      for (let k = 0; k < 4; k++) {
        const pt = curve.getPointAt(0.015 + k * 0.012);
        const tan = curve.getTangentAt(0.015 + k * 0.012);
        const sideX = -tan.z;
        const sideZ = tan.x;
        const sLen = Math.max(0.01, Math.hypot(sideX, sideZ));
        const lr = (k % 2 === 0 ? 1 : -1) as -1 | 1;
        const edgeHalf = samplePisteSide(this.terrain.pisteEdges, tr, 0.015 + k * 0.012, lr);
        const lat = Math.max(5.5, edgeHalf - 2.2 - Math.random() * 2.4) * lr;
        prepSpots.push({
          x: pt.x + (sideX / sLen) * lat,
          z: pt.z + (sideZ / sLen) * lat,
          yaw: Math.atan2(-tan.x, -tan.z) + (Math.random() - 0.5) * 0.7,
          zone: 'trailhead',
        });
      }
    }

    // 3) Lift Base Terminal Queues (3索, 2索, 5索, 6索, 7索, 1索)
    const majorLifts = lifts.filter((l) => l.type !== 'magic_carpet' && l.pylons.length >= 2);
    for (const lf of majorLifts) {
      const p0 = lf.pylons[0];
      const p1 = lf.pylons[1];
      const dx = p1[0] - p0[0];
      const dz = p1[2] - p0[2];
      const len = Math.max(1, Math.hypot(dx, dz));
      const fx = dx / len;
      const fz = dz / len;
      const rx = -fz;
      const rz = fx;
      for (let q = 0; q < 5; q++) {
        const back = 7.5 + q * 2.4 + Math.random() * 0.6;
        const lane = ((q % 2) - 0.5) * 2.2 + (Math.random() - 0.5) * 0.6;
        prepSpots.push({
          x: p0[0] - fx * back + rx * lane,
          z: p0[2] - fz * back + rz * lane,
          yaw: Math.atan2(-fx, -fz) + (Math.random() - 0.5) * 0.3,
          zone: 'lift_queue',
        });
      }
    }

    const makePrep = (isBoard: boolean): PrepSkierAgent[] => {
      const list: PrepSkierAgent[] = [];
      for (let i = 0; i < this.maxPrepPerType; i++) {
        const sp = prepSpots[(i * 2 + (isBoard ? 1 : 0)) % Math.max(1, prepSpots.length)];
        const wx = sp ? sp.x : 1260 + (Math.random() - 0.5) * 30;
        const wz = sp ? sp.z : 175 + (Math.random() - 0.5) * 30;
        const wy = this.terrain.getHeight(wx, wz);
        const col = guestOutfit(i,isBoard,2);
        list.push({
          route:new GuestRoute(true),
          wx,
          wy,
          wz,
          stagingX:wx, stagingZ:wz,slide:0,routeTime:0,
          baseYaw: sp ? sp.yaw : Math.random() * Math.PI * 2,
          idlePhase: Math.random() * Math.PI * 2,
          zone: sp ? sp.zone : 'summit',
          isSnowboard: isBoard,
          jacketColor: col,
          knockedTimer: 0,
          knockedDirX: 0,
          knockedDirZ: 0,
          hitCooldown: 0,
        });
      }
      return list;
    };

    this.activeSki = makeActive(false);
    this.activeBoard = makeActive(true);
    this.prepSki = makePrep(false);
    this.prepBoard = makePrep(true);
    this.ready = true;
    this.setDynamicCounts(56, 28);
  }

  /** Set rendered active & prep NPC totals directly from the live Jiangjunshan crowd flow report! */
  public setDynamicCounts(totalActive: number, totalPrep: number): void {
    const scale = this.mobilePerf ? 0.38 : 1.0;
    this.targetActivePerType = Math.min(this.maxActivePerType, Math.max(0, Math.round(totalActive * 0.5 * scale)));
    this.targetPrepPerType = Math.min(this.maxPrepPerType, Math.max(0, Math.round(totalPrep * 0.5 * scale)));
    this.group.visible = this.ready && this.targetActivePerType + this.targetPrepPerType > 0;
  }

  public setLevel(level: CrowdLevel): void {
    if (level === 'empty') this.setDynamicCounts(14, 8);
    else if (level === 'normal' || level === 'auto') this.setDynamicCounts(58, 28);
    else if (level === 'peak') this.setDynamicCounts(112, 54);
    else this.setDynamicCounts(160, 80); // holiday peak!
  }

  /**
   * Real Skier-to-Skier Momentum Collision Solver (Active Slope Riders + Summit/Trailhead/Queue Prepping Skiers!)
   */
  public resolvePlayerCollision(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    airborneHeight: number
  ): SkierCollisionResult {
    const res: SkierCollisionResult = { collided: false, impactSpeed: 0, isPrepSkier: false };
    if (!this.ready || airborneHeight > 1.85) return res;

    const minDist = 1.18;
    const minDist2 = minDist * minDist;

    const testActive = (list: ActiveSkierAgent[]) => {
      for (let i = 0; i < this.targetActivePerType; i++) {
        const a = list[i];
        if (a.hitCooldown > 0) continue;
        const dx = pos.x - a.wx;
        const dz = pos.z - a.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist2 && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          // Push player cleanly outside NPC capsule
          pos.x = a.wx + nx * (minDist + 0.06);
          pos.z = a.wz + nz * (minDist + 0.06);

          const relVx = vel.x - a.vx;
          const relVz = vel.z - a.vz;
          const vn = relVx * nx + relVz * nz;
          const impact = Math.max(2.5, Math.abs(vn));

          // Momentum deflection
          if (vn < 0) {
            vel.x -= nx * vn * 0.92;
            vel.z -= nz * vn * 0.92;
          } else {
            vel.x += nx * 3.0;
            vel.z += nz * 3.0;
          }
          vel.x *= 0.76;
          vel.z *= 0.76;

          // Knock NPC tumbling onto the snow!
          a.knockedTimer = 3.2;
          a.fallSide = a.vx*nz-a.vz*nx>=0 ? 1:-1;
          a.hitCooldown = 3.25;

          res.collided = true;
          res.impactSpeed = Math.max(res.impactSpeed, impact);
          res.isPrepSkier = false;
        }
      }
    };

    const testPrep = (list: PrepSkierAgent[]) => {
      for (let i = 0; i < this.targetPrepPerType; i++) {
        const p = list[i];
        if (p.hitCooldown > 0) continue;
        const dx = pos.x - p.wx;
        const dz = pos.z - p.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist2 && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          pos.x = p.wx + nx * (minDist + 0.06);
          pos.z = p.wz + nz * (minDist + 0.06);

          const vn = vel.x * nx + vel.z * nz;
          const impact = Math.max(2.5, Math.hypot(vel.x, vel.z));
          if (vn < 0) {
            vel.x -= nx * vn * 1.05;
            vel.z -= nz * vn * 1.05;
          }
          vel.x *= 0.70;
          vel.z *= 0.70;

          p.knockedTimer = 3.4;
          p.knockedDirX = -nx;
          p.knockedDirZ = -nz;
          p.hitCooldown = 3.45;

          res.collided = true;
          res.impactSpeed = Math.max(res.impactSpeed, impact);
          res.isPrepSkier = true;
        }
      }
    };

    testActive(this.activeSki);
    testActive(this.activeBoard);
    testPrep(this.prepSki);
    testPrep(this.prepBoard);
    return res;
  }

  private updatePool(
    activeArr: ActiveSkierAgent[],
    prepArr: PrepSkierAgent[],
    grp: InstancedMultiPrim,
    dt: number,
    elapsed: number
  ): void {
    const pt = this.pt, tan = this.tangent, side = this.side;
    const weights = grp.weights;

    // 1) Active Carving Riders
    for (let i = 0; i < this.targetActivePerType; i++) {
      const a = activeArr[i];
      if (a.hitCooldown > 0) a.hitCooldown = Math.max(0, a.hitCooldown - dt);

      a.knockedTimer=Math.max(0,a.knockedTimer-dt);
      const down=fallEnvelope(a.knockedTimer,3.2);
      const travel=fallMomentum(a.knockedTimer,3.2);
      // Advance both distance and carve phase by the same dragged time.
      // This keeps the board on its original arc at impact and recovery.
      a.delay+=dt*(1-travel);
      {
        const progress=THREE.MathUtils.smoothstep(a.t*a.trailLen,14,88);
        const cruise=a.speed*(.24+.76*progress);
        a.t += (cruise * dt*travel) / a.trailLen;
        if (a.t >= 0.985) a.t = 0.015;

        a.curve.frameAt(a.t,pt,tan);
        side.set(-tan.z, 0, tan.x).normalize();

        const weave = Math.sin((elapsed-a.delay) * a.weaveFreq + a.phase);
        const weaveDeriv = Math.cos((elapsed-a.delay) * a.weaveFreq + a.phase);
        const offset=weave*a.weaveAmp*(.26+.74*progress);
        let wx=pt.x+side.x*offset, wz=pt.z+side.z*offset;
        if (this.collisions?.inBuilding(wx,wz,1.1)) {
          const p=this.dummy.position.set(wx,this.terrain.getHeight(wx,wz),wz);
          this.collisions.resolve(p,this.contactVelocity,.72);
          wx=p.x; wz=p.z;
        }
        const crossing=weaveDeriv*a.weaveAmp*(.26+.74*progress)*a.weaveFreq/cruise;
        const travelX = tan.x + side.x*crossing;
        const travelZ = tan.z + side.z*crossing;
        const tLen = Math.max(0.01, Math.hypot(travelX, travelZ));
        a.vx = (travelX / tLen) * cruise*travel;
        a.vz = (travelZ / tLen) * cruise*travel;

        const yaw = Math.atan2(-travelX, -travelZ);
        // Flex under load at each apex. The boot and ski vertices are identical
        // across all poses, so changing edge does not rotate the feet through snow.
        // Cruising upright and carving from a low stance use the same
        // footprint. Alternate the leading hand with each change of edge.
        const upright=.5+.5*Math.sin(7.83*a.phase);
        const rhythm=.5+.5*Math.cos(3.65*a.phase);
        const recover=elapsed*(2.12+1.46*rhythm+.054*a.speed)+a.phase*1.73;
        const settle=Math.sin(recover)*.18+.074*Math.sin(1.74*recover+a.phase);
        // The surveyed line can turn even at the neutral phase of
        // a weave. Load the new edge with lateral acceleration and let
        // the upper body follow the change after the board.
        const active=dt>.0001&&a.route.frame>=0&&down<.01&&
          (a.route.goalX-wx)**2+(a.route.goalZ-wz)**2<16;
        const lateral=active?THREE.MathUtils.clamp(Math.sin(a.route.yaw-yaw)*cruise/(9.81*dt),-1.22,1.22):0;
        const change=lateral-a.edgeLoad;
        a.edgeLoad+=change*(1-Math.exp(-dt*(6.9+4*rhythm)));
        const bias=-weave*Math.min(.94,.59-.32*upright+a.speed*.028);
        const turn=THREE.MathUtils.clamp(.42*bias+.83*a.edgeLoad+
          settle*(1.-Math.abs(weave)*.52),-.96,.96);
        weights[i*5]=Math.max(0,-turn);
        weights[i*5+1]=Math.max(0,turn);
        const unweight=THREE.MathUtils.clamp(.18+.47*upright+
          .29*Math.sin(recover+.94)+.14*Math.cos(recover*.61),0,.96);
        weights[i*5+2]=unweight*(1-Math.abs(turn))*(1-.57*Math.min(1,Math.abs(change)));
        // Let the upper body follow the edge change with a short delay.
        // The lower hand leads the edge change. Swap reach continuously
        // through neutral even when the skier is holding a long traverse.
        const cycle=(.37+.35*rhythm)*Math.sin(1.37*recover+a.phase)+.19*Math.sin(.52*recover)
          -.43*turn+.25*Math.sin(recover*2.07+a.phase*.71)+.32*Math.cos(a.phase*1.57)
          +.46*change-.29*weaveDeriv;
        const motion=down>0?0:(1-.36*Math.abs(turn))*(1-THREE.MathUtils.smoothstep(a.knockedTimer,3.09,3.2));
        grp.reach[i*2]=THREE.MathUtils.clamp(-cycle,0,1)*motion;
        grp.reach[i*2+1]=THREE.MathUtils.clamp(cycle,0,1)*motion;
        const age=3.2-a.knockedTimer;
        const sign=a.fallSide;
        let roll=0,spin=0;
        if(down>0){
          const ageAfter=Math.max(0,age-.53);
          const recoil=Math.sin(ageAfter*14.7)*Math.exp(-ageAfter*4.7);
          // Slide across the fall line. The first attempt to rise loads
          // the outside arm, then the rider draws their legs underneath.
          const push=THREE.MathUtils.smootherstep(age,.98,1.51)*(1-THREE.MathUtils.smootherstep(age,1.51,1.94));
          const brace=THREE.MathUtils.smootherstep(age,1.79,2.56);
          const sit=THREE.MathUtils.clamp(.988-.2*push-.076*brace-.062*recoil,.68,1);
          blendFall(weights,i,down*sit,sign);
          const depth=THREE.MathUtils.smoothstep(down,.02,1);
          const rest=down>.42?grp.support.tip(weights,i,sign,a.phase):1.19;
          const touch=THREE.MathUtils.smoothstep(down,.42,.94);
          const lean=THREE.MathUtils.lerp(1.19,rest,touch);
          roll=sign*depth*(lean+.148*recoil-.063*push-.042*brace);
          spin=sign*down*(.31+.32*THREE.MathUtils.smoothstep(age,.36,1.19)-.17*push-.32*brace);
        }else{
          weights[i*5+3]=weights[i*5+4]=0;
        }
        this.spacing.plan(a.route,wx,wz,yaw+spin,roll,down);
      }

      grp.jackets[i] = a.jacketColor;
    }

    // 2) Stationary / Prepping Skiers (Summit Deck, Trailhead Strapping-In, Lift Queues)
    for (let j = 0; j < this.targetPrepPerType; j++) {
      const p = prepArr[j];
      if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);

      const slot = this.targetActivePerType + j;
      p.knockedTimer=Math.max(0,p.knockedTimer-dt);
      const sway=fallEnvelope(p.knockedTimer,3.4);
      {
        const phase = elapsed*(1.46+.55*Math.sin(p.idlePhase))+p.idlePhase;
        // A short slide out of a group, then a smaller weight shift while
        // waiting. The collision and draw positions move together.
        let face=0,push=0,offset=0,shove=0;
        p.wx=p.stagingX;p.wz=p.stagingZ;
        if(p.slide>0){
          // Short shuffles repeat with a pause at either end. Riders on a
          // board can slide back on the opposite edge without turning.
          const rhythm=elapsed*(p.isSnowboard?.48:.34)+p.idlePhase*1.67;
          const move=THREE.MathUtils.smoothstep(Math.sin(rhythm),-.76,.83);
          let distance=p.slide*(.96*move+.02*(1+Math.sin(phase*.67)));
          if(p.slide<=3.4){
            // Velocity of the short glide, including a reverse edge.
            // The arms recover at rest. Do not rotate the waiting board.
            shove=Math.cos(rhythm)*4*move*(1-move)*Math.min(1,p.slide*.69);
          }else{
            p.routeTime+=dt*(1-sway);
            const path=plazaGlide(p.routeTime,p.slide,p.idlePhase,this.glide);
            distance=path.x;
            face=path.y;
            push=path.z;
            offset=path.w;
          }
          p.wx=p.stagingX-Math.sin(p.baseYaw)*distance+Math.cos(p.baseYaw)*offset;
          p.wz=p.stagingZ-Math.cos(p.baseYaw)*distance-Math.sin(p.baseYaw)*offset;
        }
        const shift = Math.sin(phase);
        const check = Math.max(0,Math.cos(phase*.67+p.idlePhase));
        const flex = check*check*(p.zone==='lift_queue' ? .56 : .84);
        // The arc has fixed radius, so the load grows with speed
        // squared. Enter on a bent outside leg and release after the apex.
        // Transfer pressure to the outside ski before the fall line.
        // Let it go at the exit instead of rotating a neutral pose in place.
        const sweep=Math.abs(Math.sin(face+.048*push));
        const corner=push*push*THREE.MathUtils.smoothstep(sweep,.0,.56);
        // The outside shoulder continues to lead as the skis rotate.
        // Unload the inside leg near the exit before the next pole push.
        const release=corner*Math.sin(face*2);
        const stride=Math.sin(phase*3.1);
        const glide=Math.abs(shove);
        const drive=push*stride*(1-.89*corner);
        const lean=THREE.MathUtils.clamp((shift*(.154+flex*.34)+.32*drive+.41*shove)
          *(1-.94*corner)-.86*corner-.086*release,-.92,.92);
        const swivel = face+(.034+.042*check)*shift*(1.-.93*push);
        const sign=p.knockedDirZ*Math.sin(p.baseYaw)-p.knockedDirX*Math.cos(p.baseYaw)>0?1:-1;
        const x=p.wx+p.knockedDirX*.64*sway,z=p.wz+p.knockedDirZ*.64*sway;

        weights[slot*5] = Math.max(0,-lean);
        weights[slot*5+1] = Math.max(0,lean);
        weights[slot*5+2] = Math.max(0,Math.min(1-Math.abs(lean),.83-flex+.17*Math.sin(phase*1.82)-push*.21-.48*drive-.37*corner-.44*glide));
        // Take turns bending to check a binding, shifting weight with
        // open arms and resting upright. Reserve the downhill pose blend
        // for guests who are actually in motion.
        const habit=Math.sin(p.idlePhase*17.54);
        const cycle=elapsed*(.51+.18*habit)+p.idlePhase*7.71;
        const stretch=THREE.MathUtils.smootherstep(Math.sin(cycle),.21,.934);
        const rest=(1-push)*(1-.86*glide)*(p.zone==='lift_queue'?.37:1);
        const crouch=p.isSnowboard && habit<.23?stretch*rest*.86:0;
        const brace=habit>=.23?rest*stretch*(p.isSnowboard?.83:.43):0;
        const tall=habit<-.16?.46*rest*(1-stretch):0;
        const free=1-crouch-brace;
        const k=slot*5;
        const neutral=1-weights[k]-weights[k+1];
        weights[k+2]=THREE.MathUtils.lerp(weights[k+2],neutral,tall);
        for(let j=0;j<3;j++)weights[k+j]*=free;
        // Forearms finish the poling stroke a fraction later than
        // the unloading knee. Carry the downhill hand through a turn.
        const pole=push*Math.sin(phase*3.1-.84)*(1-.79*corner);
        const wave=(Math.sin(phase*1.35+p.idlePhase)*(.28+.55*check+.09*push)
          +.51*rest*Math.sin(cycle*2.13)-.59*corner-.32*release+.68*pole-.48*shove)*(sway>0?0:1)*(1-.73*crouch-.69*brace);
        grp.reach[slot*2]=THREE.MathUtils.clamp(wave,0,1);
        grp.reach[slot*2+1]=THREE.MathUtils.clamp(-wave,0,1);
        blendFall(weights,slot,sway,sign);
        const idle=(1-weights[k+3]-weights[k+4])*(1-sway);
        weights[k+3]+=idle*brace;
        weights[k+4]+=idle*crouch;
        const tipped=sway>.42?grp.support.tip(weights,slot,sign,p.idlePhase):1.24;
        const seat=THREE.MathUtils.lerp(1.24,tipped,THREE.MathUtils.smoothstep(sway,.42,.97));
        this.spacing.plan(p.route,x,z,p.baseYaw+swivel,.021*shift*(1-sway)+sign*seat*sway,sway);
      }
      grp.jackets[slot] = p.jacketColor;
    }
    grp.batch.count = this.targetActivePerType + this.targetPrepPerType;
  }

  private place(active:ActiveSkierAgent[],prep:PrepSkierAgent[],grp:InstancedMultiPrim,dt:number){
    for(let i=0;i<grp.batch.count;i++){
      const a=i<this.targetActivePerType?active[i]:prep[i-this.targetActivePerType];
      const {x,z,yaw,tilt,down}=a.route;
      a.wx=x; a.wz=z;
      a.wy=this.terrain.getHeight(x,z);
      this.align(x,a.wy,z,yaw,tilt);
      this.fitGuest(grp.poses[i],'phase' in a?a.phase:a.idlePhase);
      if(down>0)grp.support.settle(grp.poses[i],grp.weights,i,this.terrain);
      if('fallSide' in a&&this.powder&&a.knockedTimer<=0){
        const d2=(x-this.eye.x)**2+(z-this.eye.z)**2+(a.wy-this.eye.y)**2;
        const seats=this.spraySeats;
        if(d2<seats[2]){
          // A guest behind the camera must not take a plume away from
          // a passing rider. Allow room for a tail just outside the frame.
          this.guestBounds.center.set(x,a.wy+.28,z);
          if(!this.wakeView.intersectsSphere(this.guestBounds))continue;
          let j=2;
          while(j>0&&d2<seats[j-1]){
            seats[j]=seats[j-1];this.passers[j]=this.passers[j-1];j--;
          }
          seats[j]=d2;
          this.passers[j]=a.isSnowboard?~i:i;
        }
      }
      if('fallSide' in a && a.knockedTimer>2.12)
        this.powder?.fallSpray(grp.poses[i],a.vx,a.vz,down,dt,a.fallSide);
    }
  }

  public update(dt: number, elapsed: number, _runScheduledStep?: boolean): void {
    if (!this.ready || this.targetActivePerType + this.targetPrepPerType === 0) return;
    // Update NPC instanced transforms every frame (60Hz) on both mobile & desktop so NPCs glide smoothly without 20Hz strobe/flicker
    this.tracks.tick(dt);
    this.spacing.begin(dt);
    this.updatePool(this.activeSki, this.prepSki, this.skiInst, dt, elapsed);
    this.updatePool(this.activeBoard, this.prepBoard, this.boardInst, dt, elapsed);
    this.spacing.solve(this.collisions);
    this.spraySeats.fill(24*24);
    this.place(this.activeSki,this.prepSki,this.skiInst,dt);
    this.place(this.activeBoard,this.prepBoard,this.boardInst,dt);
    if(this.powder&&this.group.visible)for(let j=0;j<3&&this.spraySeats[j]<24*24;j++){
      const key=this.passers[j],board=key<0,i=board?~key:key;
      const pool=board?this.boardInst:this.skiInst,agent=(board?this.activeBoard:this.activeSki)[i];
      const edge=pool.weights[i*5+1]-pool.weights[i*5];
      const {x,z,lastX,lastZ}=agent.route;
      const dx=x-lastX,dz=z-lastZ;
      if(dt<.00001||dx*dx+dz*dz>4)continue;
      const occupants=this.spraySeats[2]<576?3:this.spraySeats[1]<576?2:1;
      this.powder.guestWake(j,dt,pool.poses[i],dx/dt,dz/dt,edge,board,occupants);
    }
  }
}
