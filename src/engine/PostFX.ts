import * as THREE from 'three';
import type { WindowNeighbours } from './Architecture';
import { GuestExposure,type PassingGuest } from './GuestExposure';
import { RiderExposure, type ExposureRig } from './RiderExposure';
import { warmRider } from './RiderWarmup';
import type { RiderShadow } from './RiderShadow';
import { addContactShadows, scaleDepth, sceneUv, SceneViewport } from './SceneViewport';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Resolve the denoised occlusion in the same draw that transfers the
 * scene into the single-sample target. OUTPUT.Off still runs the depth
 * and denoising stages. Keep the native debug outputs available. */
export class SnowOcclusionPass extends GTAOPass {
  constructor(scene:THREE.Scene,camera:THREE.Camera,width:number,height:number,red=true,rect={value:new THREE.Vector4(1,1,1,1)}){
    super(scene,camera,width,height);
    // AO and its Poisson average are scalar. Preserve the same 16-bit
    // precision, including the 1.0 cleared for sky pixels. The resolved
    // scene depth remains separate and is read in both passes.
    for(const target of [this.gtaoRenderTarget,this.pdRenderTarget]){
      target.depthBuffer=false;
      if(red)target.texture.format=THREE.RedFormat;
    }
    this.pdMaterial.defines.SAMPLE_LUMINANCE='a.r';
    scaleDepth(this.gtaoMaterial,rect);
    scaleDepth(this.pdMaterial,rect);
    addContactShadows(this.pdMaterial);
    const m=this.blendMaterial;
    m.uniforms.uSceneRect=rect;
    m.blending=THREE.NoBlending;
    m.uniforms.tScene={value:null};
    m.fragmentShader=sceneUv+`
      uniform sampler2D tScene,tDiffuse;
      uniform float intensity;
      varying vec2 vUv;
      void main(){
        float ao=texture2D(tDiffuse,vUv).r;
        // A non-finite texel must not reach the HDR bloom chain or temporal history.
        float safeAo=ao>=0. && ao<=1.?ao:1.;
        vec4 sc=texture2D(tScene,sceneUv(vUv));
        sc.rgb=vec3(
          (sc.r>=0. && sc.r<32.)?sc.r:(sc.r>=32.?32.:0.),
          (sc.g>=0. && sc.g<32.)?sc.g:(sc.g>=32.?32.:0.),
          (sc.b>=0. && sc.b<32.)?sc.b:(sc.b>=32.?32.:0.)
        );
        gl_FragColor=sc*vec4(vec3(mix(1.,safeAo,intensity)),1.);
      }`;
  }

  override render(renderer:THREE.WebGLRenderer,dst:THREE.WebGLRenderTarget,
    src:THREE.WebGLRenderTarget,dt:number,mask:boolean){
    if(this.output!==GTAOPass.OUTPUT.Default)return super.render(renderer,dst,src,dt,mask);
    this.output=GTAOPass.OUTPUT.Off;
    try{
      super.render(renderer,dst,src,dt,mask);
    }finally{
      this.output=GTAOPass.OUTPUT.Default;
    }
    const m=this.blendMaterial;
    m.uniforms.tScene.value=src.texture;
    m.uniforms.tDiffuse.value=this.pdRenderTarget.texture;
    m.uniforms.intensity.value=this.blendIntensity;
    this.renderPass(renderer,m,this.renderToScreen?null:dst);
  }

  override dispose(){
    this.blendMaterial.dispose();
    this.gtaoMaterial.dispose();
    super.dispose();
  }
}

/**
 * WebGL2 AAA Cinematic Post-Processing Pipeline:
 * 1. Hardware WebGL2 4x MSAA HalfFloat RenderTarget (razor-sharp cables, B-nets, poles & spruce boughs!)
 * 2. HDR Selective UnrealBloomPass (sun glints, Altay city windows, night floodlights)
 * 3. Custom GLSL AlpineCinemaPass:
 *    - Depth-aware camera shutter with a separate subject mask
 *    - UE5-style Filmic S-Curve Contrast & Cool-Shadow / Warm-Highlight Color Grading + Vignette
 */
const AlpineCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    tPrevious: { value:null },
    uTemporal: { value:0 },
    uSpeedBlur: { value: 0.0 },
    uDepth: {value:null},
    uClipToLast: {value:new THREE.Matrix4()},
    uToRider: {value:new THREE.Matrix4()},
    uShutter: {value:0},
    uPassing: {value:false},
    uToGuest: {value:new THREE.Matrix4()},
    uGuestLast: {value:new THREE.Matrix4()},
    uGuestFlex: {value:new THREE.Vector3()},
    uMoving: {value:false},
    uJoint: {value:new Float32Array(4*RiderExposure.count)},
    uSweep: {value:new Float32Array(2*RiderExposure.count)},
    uPoleNow: {value:new Float32Array(8)},
    uPoleLast: {value:new Float32Array(8)},
    uPoleScale: {value:new THREE.Vector2()},
    uFrame: {value:new THREE.Vector2()},
    uTime: { value: 0.0 },
    uNightFactor: { value: 0.35 },
    // Tunable display-referred grading (ultra-gentle filmic polish on top of ACESFilmic — zero shadow crushing!)
    uContrast: { value: 0.02 },
    uSaturation: { value: .925 },
    uVignette: { value: 0.08 },
    uGrain: { value: 0.013 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: sceneUv+`
    uniform sampler2D tDiffuse;
    uniform sampler2D tPrevious;
    uniform float uTemporal;
    uniform float uSpeedBlur;
    uniform sampler2D uDepth;
    uniform mat4 uClipToLast;
    uniform mat4 uToRider;
    uniform float uShutter;
    uniform bool uPassing;
    uniform mat4 uToGuest,uGuestLast;
    uniform vec3 uGuestFlex;
    uniform bool uMoving;
    uniform vec4 uJoint[${RiderExposure.count}];
    uniform vec2 uSweep[${RiderExposure.count}];
    uniform vec4 uPoleNow[2],uPoleLast[2];
    uniform vec2 uPoleScale;
    uniform vec2 uFrame;
    uniform float uTime;
    uniform float uNightFactor;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // True IEEE-754 finite sanitizer: prevents NaN/Inf from turning into black boxes on Apple Metal / ANGLE GPUs
    vec3 sanitizeColor(vec3 c) {
      return vec3(
        (c.r >= 0.0 && c.r < 8.0) ? c.r : (c.r >= 8.0 ? 8.0 : 0.0),
        (c.g >= 0.0 && c.g < 8.0) ? c.g : (c.g >= 8.0 ? 8.0 : 0.0),
        (c.b >= 0.0 && c.b < 8.0) ? c.b : (c.b >= 8.0 ? 8.0 : 0.0)
      );
    }

    void main() {
      vec2 center = vec2(0.5, 0.46);
      vec2 toEdge = vUv - center;
      float distFromCenter = length(vec2(toEdge.x * 1.12, toEdge.y));

      // Camera shutter in scene-linear space. Reproject a point at its
      // recorded depth into the last view. The moving rider has a separate
      // frame of reference and must not inherit the ground's velocity.
      vec3 col=sanitizeColor(texture2D(tDiffuse,vUv).rgb);
      // Four coverage samples still leave steps along a moving, high
      // contrast seam. Integrate those edges along their screen tangent.
      // The rider must never borrow the previous pose to smooth a contour.
      const vec3 luma=vec3(.22,.7,.08);
      float level=dot(col,luma);
      vec2 slope=vec2(dFdx(level),dFdy(level));
      if(uShutter>.0001) {
        float depth=texture2D(uDepth,sceneUv(vUv)).r;
        float depthBreak=fwidth(depth)/max(1.-depth,.0003);
        // Sky pixels (far plane) need neither depth reprojection, temporal AA nor shutter blur (~35-45% of screen!)
        if(depth<.9999) {
        vec4 clip=vec4(vUv*2.-1.,depth*2.-1.,1.);
        vec4 previous=uClipToLast*clip;
        vec4 relative=uToRider*clip;
        vec2 offset=.5*(previous.xy/max(previous.w,.001)-clip.xy);
        vec3 pos=relative.xyz/max(relative.w,.000001);
        float separation=length(vec3(pos.x,pos.y-.91,pos.z));
        // Spend the shutter on nearby snow in the lower periphery.
        // Reuse the reprojection derivatives: trunks, nets and cutouts
        // either stand upright or have a depth/colour discontinuity.
        vec3 face=cross(dFdx(pos),dFdy(pos));
        float up=abs(face.y)*inversesqrt(max(1.e-18,dot(face,face)));
        float floorMask=smoothstep(.62,.85,up)*smoothstep(.08,.18,relative.w)
            *(1.-smoothstep(.19,.47,vUv.y))*smoothstep(1.46,2.04,separation);
        float rim=smoothstep(.27,.55,distFromCenter);
        float snow=floorMask*rim*smoothstep(.035,.22,level)
            *(1.-smoothstep(.024,.095,depthBreak))
            *(1.-smoothstep(.08,.21,length(slope)/(.14+level)));
        vec2 motion=offset*(uShutter*snow*4.6*uSpeedBlur);
        float actor=0.;
        if(uMoving && separation<1.54){
          // Reconstruct local image velocity with a compact kernel in
          // rider space. Depth separates a crossing glove from the chest.
          // Nearly coplanar snow keeps the camera's own velocity.
          vec2 sum=vec2(0.);
          float norm=0.;
          for(int k=0;k<${RiderExposure.count};k++){
            vec3 v=pos-uJoint[k].xyz;
            float w=max(0.,1.-dot(v,v)*5.2)*uJoint[k].w;
            w=w*w*w;
            sum+=uSweep[k]*w;
            norm+=w;
          }
          actor=smoothstep(.018,.24,norm)*smoothstep(.015,.17,pos.y);
          // Keep even the fastest moving hand within a single pixel.
          vec2 hand=sum*(uShutter/max(.0001,norm));
          motion=mix(motion,.35*hand/max(1.,length(hand*uFrame)),actor);
        }
        float pass=0.;
        if(uPassing && relative.w>.092){
          vec4 g=uToGuest*clip;
          vec3 local=g.xyz/max(.00001,g.w);
          float len=length(local.xz);
          pass=(1.-smoothstep(.62,.87,len))*smoothstep(.055,.23,local.y)
            *(1.-smoothstep(1.82,1.98,local.y));
          if(pass>.001){
            vec4 prior=uGuestLast*vec4(local+uGuestFlex*smoothstep(.22,1.52,local.y),1.);
            if(prior.w>.16){
              vec2 sweep=.5*(prior.xy/prior.w-clip.xy)*uShutter;
              motion=mix(motion,sweep,pass);
            }else pass=0.;
          }
        }
        // Camera motion supplies a second, independent subpixel sample of
        // rails, fences, treelines and window frames. Clip old samples to
        // the current neighbourhood, particularly at disocclusions. The
        // athlete moves independently of the view and never uses history.
        float edgeContrast=length(slope)/(.14+level);
        // Thin foreground branches and the gaps between them have unrelated
        // velocities. Protect high contrast and depth breaks during a turn,
        // using the current samples so smooth snow keeps its existing shutter.
        float foliage=max(smoothstep(.075,.32,depthBreak),smoothstep(.11,.46,edgeContrast))
          *smoothstep(3.,5.,separation)*(1.-pass)*(1.-actor);
        if(separation<2.8 && edgeContrast>.11){
          vec2 crossEdge=vec2(slope.y,-slope.x)/max(length(slope),.0001);
          vec2 d=crossEdge*.82/uFrame;
          vec3 sides=sanitizeColor(.5*(texture2D(tDiffuse,vUv-d).rgb+texture2D(tDiffuse,vUv+d).rgb));
          // Limit along-edge filtering at corners and thin dark markings.
          float delta=abs(dot(sides-col,luma))/(.1+level);
          float subpixel=.43*smoothstep(.11,.39,edgeContrast)*(1.-smoothstep(.29,.98,delta));
          col=mix(col,sides,subpixel*(1.-smoothstep(1.8,2.8,separation)));
        }
        vec2 lastUV=vUv+offset;
        float travel=length(offset*uFrame);
        if(uTemporal>.0 && pass<.05 && separation>3.1 && previous.w>0. && travel<24. &&
           all(greaterThan(lastUV,vec2(0.))) && all(lessThan(lastUV,vec2(1.)))){
          vec2 d=.79/uFrame;
          vec3 a=sanitizeColor(texture2D(tDiffuse,vUv+vec2(d.x,0.)).rgb);
          vec3 b=sanitizeColor(texture2D(tDiffuse,vUv-vec2(d.x,0.)).rgb);
          vec3 c=sanitizeColor(texture2D(tDiffuse,vUv+vec2(0.,d.y)).rgb);
          vec3 e=sanitizeColor(texture2D(tDiffuse,vUv-vec2(0.,d.y)).rgb);
          vec3 lo=min(min(a,b),min(c,e)), hi=max(max(a,b),max(c,e));
          vec3 former=sanitizeColor(texture2D(tPrevious,lastUV).rgb);
          vec3 safe=clamp(former,min(lo,col),max(hi,col));
          float miss=length(former-safe)/(.14+length(col));
          float match=(1.-smoothstep(.035,.29,miss))*(1.-smoothstep(9.,24.,travel));
          float distanceGate=smoothstep(3.1,7.,separation);
          // Both sides of a thin metal edge have the same contrast sign.
          // Reuse the clamp neighbourhood to give the line fractional
          // coverage, leaving single steps such as wall boundaries alone.
          vec2 pair=vec2(dot(a-col,luma)*dot(b-col,luma),dot(c-col,luma)*dot(e-col,luma));
          float crossing=smoothstep(.013,.175,max(pair.x,pair.y)/((.14+level)*(.14+level)));
          float moving=distanceGate*smoothstep(.04,.48,travel);
          float amount=(.43+.19*crossing)*match*moving;
          amount*=1.-.80*foliage*smoothstep(2.,9.,travel);
          // Recover low-contrast terrain detail lost in reconstruction.
          // Never enhance thin silhouettes, highlights or disocclusions.
          vec3 detail=col-.25*(a+b+c+e);
          float range=dot(hi-lo,luma)/(.17+level);
          float textureGain=.52*smoothstep(125.,540.,separation)*
            (1.-smoothstep(.14,.47,range))*smoothstep(.012,.051,range);
          vec3 line=pair.x>pair.y?.5*(a+b):.5*(c+e);
          vec3 covered=mix(col,line,.22*crossing*moving);
          col=sanitizeColor(mix(covered,safe,amount)+clamp(detail,-.05,.05)*textureGain*(1.-crossing));
        }
        // The tip moves much faster than the hand in a pole plant. Use
        // the projected rigid segment to recover its own velocity, even
        // when the shaft is thinner than the half-resolution depth sample.
        float poleWeight=0.;
        if(uPoleScale.x+uPoleScale.y>0.){
          vec2 screen=vUv*uFrame;
          for(int j=0;j<2;j++){
            float scale=uPoleScale[j];
            if(scale<=0.)continue;
            vec4 line=uPoleNow[j];
            vec2 delta=line.zw-line.xy;
            float t=clamp(dot(screen-line.xy,delta)/max(.01,dot(delta,delta)),0.,1.);
            vec2 onLine=line.xy+t*delta;
            float width=1.+scale*(.009+.024*(1.-smoothstep(.012,.063,abs(t-.881))));
            float d=distance(onLine,screen);
            if(d<width+5.){
              vec2 sweep=(mix(uPoleLast[j].xy,uPoleLast[j].zw,t)-onLine)*uShutter;
              float radius=width+min(4.8,length(sweep)*.45);
              float strength=smoothstep(.026,.132,t)*(1.-smoothstep(width*.43,radius+1.,d));
              if(strength>poleWeight){
                motion=mix(motion,.35*sweep/(uFrame*max(1.,length(sweep))),strength);
                poleWeight=strength;
              }
            }
          }
        }
        float span=length(motion*uFrame);
        if(span>.4 && previous.w>0.) {
          // Spend additional samples only on the longer scenery streaks.
          float limit=3.+3.5*uSpeedBlur+5.8*pass;
          float thin=foliage*(1.-poleWeight);
          limit=mix(limit,1.9,thin);
          motion*=min(1.,limit/span);
          vec3 acc=col;
          float weight=1.;
          for(int i=-4;i<=4;i++){
            if(i==0 || (min(span,limit)<5. && i%2!=0))continue;
            vec2 at=clamp(vUv+float(i)*.125*motion,.0001,.9999);
            float z=texture2D(uDepth,sceneUv(at)).r;
            float relativeDepth=(z-depth)/max(1.-depth,.0003);
            float confidence=1.-smoothstep(.07,.42,abs(relativeDepth));
            vec3 tap=sanitizeColor(texture2D(tDiffuse,at).rgb);
            // Transparent netting can share the depth of the snow behind
            // it. Reject those taps on colour as well as geometry.
            float sameSnow=1.-smoothstep(.10,.25,length(tap-col)/(.14+level));
            confidence*=mix(sameSnow,1.,pass);
            confidence=max(confidence,max(.58*actor,.87*pass)*smoothstep(.1,.41,relativeDepth));
            confidence=mix(confidence,1.,poleWeight);
            acc+=tap*confidence;
            weight+=confidence;
          }
          col=mix(col,acc/weight,smoothstep(.4,1.2,span));
        }
        }
      }

      // Resolve exposure and output space in the final pass. Velocity samples
      // are averaged in scene-linear light, before the camera response curve.
      gl_FragColor = vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      col = gl_FragColor.rgb;

      // 3. Gentle toe-safe filmic grading (even softer at dusk/sunset so shadows stay luminous & breathable!)
      vec3 sCurve = smoothstep(vec3(0.0), vec3(1.0), col);
      float effContrast = clamp(uContrast * (1.0 - uNightFactor * 0.45), 0.0, 0.5);
      vec3 graded = mix(col, sCurve, effContrast);
      // The tone mapper already rolls off highlights in linear light.
      graded = clamp(graded, 0.0, 1.0);
      float gLuma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
      graded = mix(vec3(gLuma), graded, uSaturation);
      // Subtle cool alpine shadow tint vs warm sunlit peak highlight tint
      vec3 shadowTint = mix(vec3(.997,1.,1.004), vec3(.971,.984,1.016), uNightFactor);
      vec3 highTint = mix(vec3(1.02, 1.00, 0.98), vec3(0.99, 1.00, 1.02), uNightFactor);
      graded *= mix(shadowTint, highTint, smoothstep(0.18, 0.78, gLuma));

      // 4. Subtle Cinema Optical Vignette & Micro Film Grain (anti-banding)
      float vig = 1.0 - smoothstep(0.55, 1.18, distFromCenter) * (uVignette + uSpeedBlur * 0.12);
      graded *= vig;
      // Sparse, short wind streaks outside the riding line. Fixed angular
      // positions and travelling envelopes keep each streak coherent.
      if (uSpeedBlur>.08 && distFromCenter>.39) {
        float lane=atan(toEdge.y,toEdge.x)*92.;
        float seed=hash12(vec2(floor(lane),.45));
        float ray=1.-smoothstep(.018,.18,abs(fract(lane)-.5));
        float travel=fract(distFromCenter*1.8+seed*17.-uTime*(1.+seed));
        float gust=1.-smoothstep(0.,.13,abs(travel-.5));
        float rim=smoothstep(.39,.57,distFromCenter)*smoothstep(.18,.43,abs(toEdge.x));
        graded+=vec3(.12*rim*ray*gust*smoothstep(.65,.97,seed)*uSpeedBlur);
      }
      float grain = (hash12(vUv * 1200.0 + fract(uTime)) - 0.5) * uGrain;
      graded += grain;

      gl_FragColor = vec4(max(vec3(0.0), graded), 1.0);
    }
  `,
};

export class AlpinePostFX {
  public composer: EffectComposer | null = null;
  public bloomPass: UnrealBloomPass | null = null;
  public cinemaPass: ShaderPass | null = null;
  public gtaoPass: GTAOPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private previous:THREE.WebGLRenderTarget|null=null;
  private canReuse=false;
  private viewport?:SceneViewport;
  private bypass: boolean;
  riderShadow?: RiderShadow;
  panes?: WindowNeighbours;
  private reusePanes=false;
  private width = 1;
  private height = 1;
  /** Resolution scale of the AO buffers (0.5 = half-res AO, upsampled when composited). */
  private aoScale = 0.5;
  private pixelRatio = 0;
  private exposure=new RiderExposure();
  private passing=new GuestExposure();
  private poleProjection=new THREE.Matrix4();
  private polePoint=new THREE.Vector4();
  private priorPoleMask=0;
  private lastTime=-1;
  private lastPosition=new THREE.Vector3();
  private lastRotation=new THREE.Quaternion();
  private lastProjection=new THREE.Matrix4();
  private lastFov=0;
  private invViewProjection=new THREE.Matrix4();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    bypass = false
  ) {
    this.bypass = bypass;
    this.width = width;
    this.height = height;
    if (bypass) {
      // Mobile fast-path: skip HalfFloat 4x MSAA FBO, multi-pass Bloom & camera shutter!
      return;
    }

    // Hardware WebGL2 4x MSAA HDR Offscreen Target!
    const isWebGL2 = renderer.capabilities.isWebGL2;
    this.renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: isWebGL2 ? 4 : 0,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    // Keep the sampling control on the scene attachment, not the
    // ping-pong buffer that rotates with temporal history.
    this.renderTarget = this.composer.renderTarget2;
    // Only the scene needs multisampling. The AO composite writes one colour
    // per resolved pixel and the final pass writes straight to the canvas.
    this.composer.renderTarget1.samples = 0;
    this.composer.renderTarget1.depthBuffer = false;
    this.composer.addPass(new RenderPass(scene, camera));

    // Ground-Truth Ambient Occlusion: subtle natural contact shadows under skis, lodges & trees (never heavy black halos)
    this.viewport = new SceneViewport();
    this.composer.addPass(this.viewport.resolve);
    this.gtaoPass = new SnowOcclusionPass(scene, camera, width, height,
      renderer.extensions.has('EXT_color_buffer_float'),this.viewport.rect);
    // Reuse the resolved MSAA depth from the *same* pose and projection.
    // GTAO reconstructs view normals across the more continuous side of
    // each edge. Transparent spray, halos and tracks do not write depth.
    const depth=new THREE.DepthTexture(width,height,THREE.UnsignedIntType);
    this.composer.renderTarget2.depthTexture=depth;
    this.gtaoPass.setGBuffer(depth);
    this.gtaoPass.updateGtaoMaterial({
      radius: 1.5,
      distanceExponent: 1.7,
      thickness: 1.0,
      scale: 0.9,
      samples: 8,
      distanceFallOff: 1.0,
      screenSpaceRadius: false,
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      radiusExponent: 1.5,
      rings: 2,
      samples: 8,
    });
    this.gtaoPass.blendIntensity = 0.24;
    this.composer.addPass(this.gtaoPass);
    this.applyAoSize();

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(256, Math.floor(width * 0.5)), Math.max(256, Math.floor(height * 0.5))),
      0.16,
      0.45,
      0.94
    );
    // These targets contain only full-screen quads, never scene depth.
    const bloom=this.bloomPass;
    for(const target of [bloom.renderTargetBright,...bloom.renderTargetsHorizontal,...bloom.renderTargetsVertical])
      target.depthBuffer=false;
    // CRITICAL GPU NaN/Inf FIREWALL: A single NaN pixel in an RGBA16F HDR target spreads through UnrealBloomPass's
    // 5-level Gaussian mip pyramid into a giant stair-stepped black rectangle on Apple Metal / Intel / AMD ANGLE GPUs!
    // Sanitizing texel.rgb with an IEEE-754 finite range check right before the high-pass filter makes bloom-box corruption impossible.
    const hpMat = this.bloomPass.materialHighPassFilter;
    if (hpMat?.fragmentShader?.includes('vec4 texel = texture2D( tDiffuse, vUv );')) {
      hpMat.fragmentShader = hpMat.fragmentShader.replace(
        'vec4 texel = texture2D( tDiffuse, vUv );',
        `vec4 texel = texture2D( tDiffuse, vUv );
        texel.rgb = vec3(
          (texel.r >= 0.0 && texel.r < 32.0) ? texel.r : (texel.r >= 32.0 ? 32.0 : 0.0),
          (texel.g >= 0.0 && texel.g < 32.0) ? texel.g : (texel.g >= 32.0 ? 32.0 : 0.0),
          (texel.b >= 0.0 && texel.b < 32.0) ? texel.b : (texel.b >= 32.0 ? 32.0 : 0.0)
        );`
      );
      hpMat.needsUpdate = true;
    }
    this.composer.addPass(this.bloomPass);

    this.bloomPass.setSize(Math.max(256,width >> 1),Math.max(256,height >> 1));

    this.cinemaPass = new ShaderPass(AlpineCinemaShader);
    this.cinemaPass.uniforms.uSceneRect=this.viewport.rect;
    this.composer.addPass(this.cinemaPass);
  }

  /** Called before culling so line coverage and flake sizes use scene pixels. */
  public setSceneScale(scale:number):number {
    if(!this.viewport || !this.composer) return this.renderer.domElement.height;
    return this.viewport.set(this.composer.renderTarget2,scale,!!this.gtaoPass?.enabled);
  }

  private applyAoSize(): void {
    if (!this.gtaoPass) return;
    const pr = this.renderer.getPixelRatio();
    this.gtaoPass.setSize(
      Math.max(64, Math.floor(this.width * pr * this.aoScale)),
      Math.max(64, Math.floor(this.height * pr * this.aoScale))
    );
  }

  /** QA / quality switches for the ambient-occlusion pass. */
  public setAmbientOcclusion(enabled: boolean, intensity = 0.24, resolutionScale = 0.5): void {
    if (!this.gtaoPass) return;
    if(this.gtaoPass.enabled!==enabled)this.canReuse=false;
    this.gtaoPass.enabled = enabled;
    this.gtaoPass.blendIntensity = intensity;
    if (resolutionScale !== this.aoScale) {
      this.aoScale = resolutionScale;
      this.applyAoSize();
    }
  }

  public setSize(width: number, height: number): void {
    const ratio = this.renderer.getPixelRatio();
    if (this.width === width && this.height === height && this.pixelRatio === ratio) return;
    this.width = width;
    this.height = height;
    this.pixelRatio = ratio;
    if (this.bypass || !this.composer || !this.bloomPass) return;

    // Allocate exact integer backing dimensions ONCE (never fractional floats, never double-resizing via setPixelRatio+setSize!)
    const effW = Math.max(1, Math.floor(width * ratio));
    const effH = Math.max(1, Math.floor(height * ratio));
    const comp = this.composer as EffectComposer & { _width: number; _height: number; _pixelRatio: number };
    comp._width = width;
    comp._height = height;
    comp._pixelRatio = ratio;
    this.composer.renderTarget1.setSize(effW, effH);
    this.composer.renderTarget2.setSize(effW, effH);
    this.canReuse = false;
    if (effW*effH<=3200000) {
      if (this.previous) this.previous.setSize(effW,effH);
      else this.previous=this.composer.renderTarget1.clone();
      this.renderer.initRenderTarget(this.previous);
    } else if (this.previous) {
      this.previous.dispose();
      this.previous=null;
    }
    if (this.cinemaPass) {
      this.cinemaPass.uniforms.tPrevious.value = null;
      this.cinemaPass.uniforms.uTemporal.value = 0;
    }
    if (this.panes) {
      this.panes.previous.value = null;
      this.panes.valid.value = 0;
    }
    this.bloomPass.setSize(Math.max(256, Math.floor(width * 0.5)), Math.max(256, Math.floor(height * 0.5)));
    this.applyAoSize();
  }

  /** compileAsync traverses hidden LODs too. Restore the renderer
   * immediately after submission while parallel compiles are pending. */
  public precompile(rider?: THREE.Group) {
    const prevTarget = this.renderer.getRenderTarget();
    try {
      if (rider) warmRider(this.renderer, this.camera, rider, this.gtaoPass?.enabled ? this.riderShadow : undefined);
      if(this.composer && this.viewport) {
        const {renderTarget1,renderTarget2}=this.composer;
        this.renderer.setRenderTarget(renderTarget2);
        this.renderer.clear();
        this.viewport.resolve.render(this.renderer,renderTarget1,renderTarget2,0,false);
        this.renderer.setRenderTarget(renderTarget2);
      }
      return this.renderer.compileAsync(this.scene,this.camera);
    } finally {
      this.renderer.setRenderTarget(prevTarget);
    }
  }

  public configureMood(strength: number, threshold: number, _sunColor: THREE.Color, nightFactor: number): void {
    if (this.bypass || !this.bloomPass || !this.cinemaPass) return;
    this.bloomPass.strength = strength;
    this.bloomPass.threshold = threshold;
    this.cinemaPass.uniforms.uNightFactor.value = nightFactor;
  }

  /** Live grading controls (used by time-of-day presets and by QA A/B comparisons). */
  public setGrading(params: { contrast?: number; saturation?: number; vignette?: number; grain?: number }): void {
    if (!this.cinemaPass) return;
    const u = this.cinemaPass.uniforms;
    if (params.contrast !== undefined) u.uContrast.value = params.contrast;
    if (params.saturation !== undefined) u.uSaturation.value = params.saturation;
    if (params.vignette !== undefined) u.uVignette.value = params.vignette;
    if (params.grain !== undefined) u.uGrain.value = params.grain;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    nightFactor: number,
    speedKmh: number,
    airborne: boolean,
    elapsed: number,
    rider?:THREE.Vector3,
    rig?:ExposureRig|null,
    guest?:PassingGuest,
    cameraMotion = .35
  ): void {
    if (this.bypass || !this.cinemaPass) return;
    const u=this.cinemaPass.uniforms;
    u.uTime.value = elapsed;
    if(this.gtaoPass?.enabled){
      this.gtaoPass.pdMaterial.uniforms.uSunStep.value.set(sunDir.x,sunDir.y,sunDir.z,0)
        .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    }
    const dt=elapsed-this.lastTime;
    const continuous=dt>0 && dt<.08 && this.lastPosition.distanceToSquared(camera.position)<16 &&
      this.lastRotation.angleTo(camera.quaternion)<.12 && Math.abs(camera.fov-this.lastFov)<3;
    this.reusePanes=continuous||(dt===0 && this.lastPosition.distanceToSquared(camera.position)<.01 &&
      this.lastRotation.angleTo(camera.quaternion)<.01 && camera.fov===this.lastFov);
    u.uShutter.value=continuous && rider && this.gtaoPass?.enabled ?
      Math.min(1.6,(.006+nightFactor*.002)*cameraMotion/dt) : 0;
    u.uDepth.value=this.gtaoPass?.depthTexture??null;
    this.renderer.getDrawingBufferSize(u.uFrame.value);
    if(rider && u.uShutter.value>0){
      this.invViewProjection.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      u.uClipToLast.value.multiplyMatrices(this.lastProjection,this.invViewProjection);
      u.uToRider.value.makeTranslation(-rider.x,-rider.y,-rider.z).multiply(this.invViewProjection);
    }
    u.uPassing.value=this.passing.project(u.uShutter.value>0?guest:undefined,
      this.invViewProjection,this.lastProjection,u.uToGuest.value,u.uGuestLast.value,u.uGuestFlex.value);
    this.lastTime=elapsed;
    this.lastFov=camera.fov;
    this.lastPosition.copy(camera.position);
    this.lastRotation.copy(camera.quaternion);
    this.lastProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);

    const scales=u.uPoleScale.value as THREE.Vector2;
    scales.set(0,0);
    let poleMask=0;
    u.uMoving.value=this.exposure.project(rig,rider,this.lastProjection,u.uFrame.value,
      u.uShutter.value,u.uJoint.value,u.uSweep.value);
    if(rig?.poleL&&u.uShutter.value>0){
      const frame=u.uFrame.value as THREE.Vector2;
      const last=u.uPoleLast.value as Float32Array;
      const curr=u.uPoleNow.value as Float32Array;
      last.set(curr);
      for(let j=0;j<2;j++){
        const part=j?rig.poleR:rig.poleL;
        if(!part?.visible)continue;
        this.poleProjection.multiplyMatrices(this.lastProjection,part.matrixWorld);
        const a=this.polePoint.set(0,0,0,1).applyMatrix4(this.poleProjection);
        if(a.w<.21||a.w>16)continue;
        const k=4*j;
        curr[k]=(.5+.5*a.x/a.w)*frame.x;
        curr[k+1]=(.5+.5*a.y/a.w)*frame.y;
        a.set(0,-1.18,0,1).applyMatrix4(this.poleProjection);
        if(a.w<.21)continue;
        curr[k+2]=(.5+.5*a.x/a.w)*frame.x;
        curr[k+3]=(.5+.5*a.y/a.w)*frame.y;
        poleMask|=1<<j;
        if(this.priorPoleMask&(1<<j))scales.setComponent(j,.5*frame.y*camera.projectionMatrix.elements[5]/a.w);
      }
    }
    this.priorPoleMask=poleMask;

    const speedNorm = THREE.MathUtils.smoothstep(speedKmh,50,90);
    const targetBlur = Math.sqrt(cameraMotion)*speedNorm*(airborne ? 1.12 : 1);
    u.uSpeedBlur.value = !rider || cameraMotion===0 || speedKmh<=50 ? 0 : THREE.MathUtils.lerp(
      u.uSpeedBlur.value,
      targetBlur,
      1-Math.exp(-9.05*Math.max(0,Math.min(.08,dt)))
    );
  }

  public render(): void {
    if (this.bypass || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.riderShadow?.render(this.renderer, this.camera, !!this.gtaoPass?.enabled);
    // Reuse last frame's AO colour attachment without a blit. The first
    // pass writes the 4x target. The composite writes the single-sample one.
    const resolved=this.composer.renderTarget1;
    const u=this.cinemaPass!.uniforms;
    const temporal=!!this.gtaoPass?.enabled && !!this.previous;
    u.uTemporal.value=temporal&&this.canReuse&&this.previous?1:0;
    u.tPrevious.value=u.uTemporal.value?this.previous!.texture:null;
    if(this.panes){
      this.panes.previous.value=u.tPrevious.value;
      this.panes.valid.value=this.reusePanes?u.uTemporal.value:0;
    }
    this.composer.readBuffer=this.composer.renderTarget2;
    this.composer.writeBuffer=resolved;
    this.composer.render();
    this.panes?.viewProjection.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    if(temporal){
      this.composer.renderTarget1=this.previous!;
      this.previous=resolved;
    }
    this.canReuse=temporal;
  }

  public dispose(): void {
    for (const pass of this.composer?.passes ?? []) pass.dispose();
    this.riderShadow?.dispose();
    this.previous?.dispose();
    this.composer?.dispose();
  }
}
