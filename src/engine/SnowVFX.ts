import * as THREE from 'three';
import type { LiveWeatherInfo, RideStyle } from '../types';
import { getTileableNoiseLUT } from './TerrainField';
import { terrainLightUniforms } from './TerrainLighting';
import { looseSnow } from './SnowImprint';
import { PressSnow } from './PressSnow';
import { CarveTracks } from './CarveTracks';
import type { TerrainField } from './TerrainField';
import { createSoftDiscTexture } from './AtmosphereSystem';

const MAX_SPRAY = 1800;
const FLURRY_COUNT = 2200;

// A powder cell can remain visible for .95 s. A fixed per-frame cap
// overwrote live cells at 90/120 Hz and made the plume pulse. Reserve
// some of the same ring for passing guests. Carry fractional births so
// frame rate cannot change the mass of snow kicked up in a metre.
export class SprayBudget {
  private fraction=0;
  private readonly balance=new Float64Array(4);
  private readonly edge=new Float64Array(8);
  reset(){this.fraction=0;this.balance.fill(0);this.edge.fill(0);}
  // Keep the missing fraction of each grain size from one frame to
  // the next. A random draw per birth left one ski with no powder for
  // several exposures, followed by an opaque patch in a single frame.
  grain(wake:number,fracture:number){
    const b=this.balance;
    b[0]+=fracture;
    b[1]+=.69-.22*wake-fracture;
    b[2]+=.17+.04*wake;
    b[3]+=.14+.18*wake;
    const a=b[0]>b[1]?0:1,c=b[2]>b[3]?2:3;
    const pick=b[a]>b[c]?a:c;
    b[pick]--;
    return pick;
  }
  // Stratify each family independently. Jitter the switching point
  // without allowing its cumulative error to wander.
  choose(lane:number,share:number,jitter:number){
    const w=this.edge[lane]+share;
    if(w>.19+.62*jitter){this.edge[lane]=w-1;return true;}
    this.edge[lane]=w;
    return false;
  }
  take(dt:number,rate:number,mobile:boolean){
    const want=Math.min(MAX_SPRAY-180,rate)*(mobile?.38:1);
    const n=this.fraction+Math.max(0,dt*want);
    const count=Math.floor(n);
    this.fraction=n-count;
    return count;
  }
}

// Keep the full reserve for a lone nearby rider. Additional guests
// split it in image-depth order, with a minimum for the farthest one.
export function guestQuota(rank:number,count:number){
  return count===1?180:count===2?(rank===0?117:63):(rank===0?101:rank===1?51:28);
}

export class SnowVFX {
  public group = new THREE.Group();

  // 1. Dynamic Powder Spray Particles
  // Immutable birth state. Integrate drag and gravity on the GPU so only
  // freshly discharged particles cross the CPU/GPU boundary.
  private spray=new THREE.InterleavedBuffer(new Float32Array(MAX_SPRAY*10),10)
    .setUsage(THREE.DynamicDrawUsage);
  private snowTime=0;
  private readonly lastView=new THREE.Matrix4();
  private lastExposure=-1;
  private guestCarry=new Float32Array(3);
  private gustSeed=42793;
  private gust(){
    this.gustSeed=(Math.imul(this.gustSeed,1664525)+1013904223)>>>0;
    return this.gustSeed/4294967296;
  }
  private lastExpiry=0;
  private sprayGeo: THREE.BufferGeometry;
  private sprayMat: THREE.ShaderMaterial;
  private sprayCursor = 0;
  private uploadStart=0;

  private tracks: CarveTracks;
  private readonly press = new PressSnow(this.spawnParticle.bind(this));
  private readonly right = new THREE.Vector3();
  private readonly emission = new THREE.Vector3();
  private readonly bedNormal = new THREE.Vector3();
  private wake=0;
  private readonly budget=new SprayBudget();
  private readonly velocity = new THREE.Vector3();

  // 3. Weather-Driven Drifting Snow Crystals & Blizzard Flurries around Camera
  private flurryPositions = new Float32Array(FLURRY_COUNT * 3);
  private flurryGeo: THREE.BufferGeometry;
  private flurryMat: THREE.PointsMaterial;
  private flurryPoints: THREE.Points;
  private activeFlurryCount = 650;
  private flurryWindX = -1.6;
  private flurryFallY = -2.2;
  private flurryWindZ = 0.8;
  private mobilePerf: boolean;

  constructor(private readonly terrain: TerrainField, mobilePerf = false) {
    this.mobilePerf = mobilePerf;
    if (mobilePerf) this.activeFlurryCount = 260;
    this.sprayGeo = new THREE.BufferGeometry();
    for (const [name,width,offset] of [
      ['position',3,0],['aVelocity',3,3],['aSize',1,6],['aBirth',1,7],['aLife',1,8],['aSlope',1,9],
    ] as const)this.sprayGeo.setAttribute(name,new THREE.InterleavedBufferAttribute(this.spray,width,offset));

    this.sprayMat = new THREE.ShaderMaterial({
      uniforms: {
        uSnowTime:{value:0},
        uSunVis:terrainLightUniforms.uTlSunVis,
        uBounds:terrainLightUniforms.uTlBounds,
        uSunStrength:terrainLightUniforms.uTlSunStrength,
        uPreviousView:{value:new THREE.Matrix4()},
        uInterval:{value:0},
        uBufferHeight:{value:720},
        uTurbulence: { value:getTileableNoiseLUT() },
        uColor: { value: new THREE.Color(0xfff1e4) },
        uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.25).normalize() },
        uSunColor: { value: new THREE.Color(0xff8e3c) },
        uNightFactor: { value: 0.36 },
      },
      vertexShader: `
        attribute vec3 aVelocity;
        attribute float aSize;
        uniform float uSnowTime,uBufferHeight,uInterval;
        uniform sampler2D uSunVis;
        uniform vec4 uBounds;
        uniform float uSunStrength;
        uniform mat4 uPreviousView;
        uniform vec3 uSunDir;
        uniform float uNightFactor;
        attribute float aBirth;
        attribute float aSlope;
        attribute float aLife;
        varying vec3 vAxis;
        varying vec2 vSwirl;
        varying vec4 vIce;
        varying float vAlpha;
        varying float vScatter;
        void main() {
          float age=max(0.,uSnowTime-aBirth);
          if(age>=aLife){
            gl_Position=vec4(2.,2.,2.,1.);
            gl_PointSize=1.;
            vAlpha=0.;
            vSwirl=vec2(0.);
            vIce=vec4(0.);
            vAxis=vec3(0.);
            vScatter=0.;
            return;
          }
          float t=age/aLife;
          // Diameter distinguishes crisp groomed ice/snow chips, directional edge-shave sheets, and thick buoyant powder clouds.
          float grain=1.-step(.092,aSize);
          float sheet=step(.092,aSize)-step(.14,aSize);
          float clump=step(.05,aSize)*grain;
          float billow=smoothstep(.24,.38,aSize);
          // A suspended cloud takes longer to form than a broken chip.
          // Fade near the base before the cloud crosses the ski silhouette.
          float formation=smoothstep(.001,.084-.065*grain-.052*sheet-.025*billow,age);
          vAlpha=(1.-smoothstep(.095+.08*billow,.97,t))*formation*(.112+.415*grain+.147*sheet+.115*billow);
          vSwirl = vec2(aLife*9.17+t*.043,aSize*10.31+t*.14);
          float seed=fract(127.33*aLife+159.2*aSize);
          vIce=vec4(grain,seed,clump,smoothstep(.012,.29,age));
          vAlpha*=mix(1.,mix(.34+.61*seed,.94,clump),grain);
          // Integrate in a local tangent plane. Thick off-piste powder clouds stay cohesive and
          // cascade in a dense waist-high billowing wave (never detaching into stray cotton balls),
          // while groomed chips fly crisp, low & ballistic!
          float drag=mix(mix(2.81,2.25,billow),1.21,grain)+.54*fract(73.*aLife)+2.32*sheet;
          float g=mix(mix(3.21,2.45,billow),9.81,grain)+2.55*sheet;
          float att=exp(-drag*age);
          float run=(1.-att)/drag;
          vec3 travel=aVelocity*vec3(run,age,run);
          float flight=max(.01,2.*aVelocity.y/g);
          float lift=age*(aVelocity.y-.5*g*age);
          float sink=max(0.,age-flight);
          float rebound=max(0.,sink*(.28*aVelocity.y-.5*g*sink));
          float volume=(1.-grain-.54*sheet)*min(age*3.,1.);
          // Adjacent suspended crystals share a turbulent eddy.
          // Its phase is tied to the snow bed at the point of release.
          float swirl=sin(9.2*age+dot(position.xz,vec2(2.81,-1.35))+.49*seed);
          float eddyScale=1.+.28*billow;
          travel.xz+=volume*age*eddyScale*vec2(.39+.94*swirl,-.27+.87*cos(8.*age+dot(position.xz,vec2(1.71,2.39))));
          travel.y=aSlope*run+max(lift,rebound)+volume*(.043+.091*t+.047*swirl+.11*billow*smoothstep(0.,.65,t));
          vAlpha*=1.-smoothstep(.015,mix(.18+.10*billow,.073,grain)+.25*flight,sink);
          vAlpha*=mix(.85+.20*billow,1.25,grain);
          vec4 wp = modelMatrix * vec4(position+travel, 1.0);
          // Directional scattering is constant over a single point.
          vec3 eye=wp.xyz-cameraPosition;
          float d2=dot(eye,eye);
          float phase=max(0.,dot(eye,uSunDir))*inversesqrt(max(.00001,d2*dot(uSunDir,uSunDir)));
          float sun=mix(1.,textureLod(uSunVis,(wp.xz-uBounds.xy)/uBounds.zw,0.).r,uSunStrength);
          vScatter=phase*phase*phase*(1.-uNightFactor*.85)*sun;
          vAlpha*=smoothstep(.1225,.42,d2);
          vec4 mvPos = viewMatrix * wp;
          vec3 velocity=aVelocity*vec3(att,1.,att)+vec3(0.,aSlope*att-g*age,0.);
          gl_Position = projectionMatrix * mvPos;
          // Measure travel relative to the camera. A settling chip can
          // cross more pixels than one moving alongside the lens.
          vec2 sweep=vec2(0.);
          if(uInterval>0. && gl_Position.w>.3){
            vec4 prior=uPreviousView*vec4(wp.xyz-velocity*uInterval,1.);
            if(prior.w>.3){
              vec2 delta=gl_Position.xy/gl_Position.w-prior.xy/prior.w;
              delta.x*=projectionMatrix[1][1]/projectionMatrix[0][0];
              sweep=.5*uBufferHeight*delta*min(.44,.005/uInterval);
            }
          }
          // Project metres with this camera's focal length. Small groomed grains
          // pick up sharp glints while deep off-piste powder clouds billow into a cohesive soft wave!
          float grow = mix(.56+.37*sheet+(1.61-.49*sheet+.45*billow)*smoothstep(0.,.78,t),1.-.21*t+.33*clump*vIce.w,grain);
          float focal=.5*uBufferHeight*projectionMatrix[1][1];
          float diameter=aSize*grow*focal/max(1.65,-mvPos.z);
          float trail=min(length(sweep),mix(4.,9.,grain));
          float span=min(74.+26.*billow,diameter+trail);
          float spanRatio=max(1.,span/max(1.12,diameter))+
            smoothstep(.43,3.,trail)*(.54*sheet+.19*(1.-grain));
          vAxis=vec3(sweep/max(.0001,length(sweep)),spanRatio);
          if(trail<.0001)vAxis.xy=vec2(1.,0.);
          gl_PointSize=max(1.,span);
          // The same mass now covers a longer exposure.
          vAlpha*=smoothstep(.1,1.08,diameter)*inversesqrt(spanRatio);
        }
      `,
      fragmentShader: `
        uniform sampler2D uTurbulence;
        uniform vec3 uColor;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        varying vec3 vAxis;
        varying vec2 vSwirl;
        varying vec4 vIce;
        varying float vAlpha;
        varying float vScatter;
        void main() {
          if (vAlpha <= 0.001) discard;
          vec2 c = gl_PointCoord - 0.5;
          c=vec2(dot(c,vAxis.xy*vec2(1.,-1.)),dot(c,vAxis.yx)*vAxis.z);
          float d=length(c);
          if (d > 0.5) discard;
          vec3 puff = texture2D(uTurbulence,c*.49+vSwirl).rgb;
          vec2 filament=vec2(c.x,.73*c.y+.23*(puff.b-.5));
          float soft = 1.-smoothstep(.021,.484,d+.24*(puff.r-.5));
          float plume=smoothstep(.26,.73,puff.g*.72+.28*puff.b-.21*abs(filament.y));
          soft *= .43+plume*1.04;
          float crystals=vIce.x;
          // A few facets catch the sun. Most are in shadow and break
          // into smaller grains as the clump tumbles out of the track.
          float face=.39+.94*vIce.y;
          vec2 facet=abs(c+vec2(.12,-.18)*(puff.gb-.5));
          float ice=max(max(facet.x*.87,facet.y),abs(c.x*.57+c.y*.71));
          float frost=1.-smoothstep(.045,.41,ice+(puff.r-.5)*.29);
          if(vIce.z>.5){
            // One ballistic centre, several fragments peeling away.
            // Fracture follows the flight axis and opens after release.
            vec4 crack=fract(vIce.y*vec4(13.71,39.31,21.87,6.57));
            vec2 r=c+(puff.rg-.5)*.24;
            vec2 seam=vec2(.21*crack.x+.08,.49*(crack.y-.5));
            vec2 slip=vec2(seam.y,-seam.x)*(crack.z-.5);
            vec2 a=r+seam*vIce.w+slip,b=r-.74*seam*vIce.w+slip;
            float chip=dot(r-slip,r-slip)*(18.+32.*crack.z);
            float fleck=min(dot(a,a)*(41.+81.*crack.w)+1.34*crack.x,
                            dot(b,b)*(44.+141.*crack.x)+1.48*crack.y);
            float bits=min(chip,fleck)+.86*(puff.b-.5);
            frost=1.-smoothstep(.02,1.13,bits);
            face=.36+.38*puff.g+.24*vIce.y+.35*smoothstep(-.06,.13,r.y-.53*r.x);
          }
          soft=mix(soft,frost*(.68+.42*puff.b),crystals);

          float mie=vScatter;
          // Forward scattering peaks on the thin, frayed edge of a puff.
          // Use its density to avoid drawing circular rims on every point.
          float edgeTrans = 1.-smoothstep(.12,.72,soft);
          vec3 shadedBase = mix(vec3(0.76, 0.84, 0.95), uColor, 0.68);
          vec3 finalCol = shadedBase + uSunColor*mie*(.32+2.7*edgeTrans);
          // The lee side of the plume occludes the snow under it.
          // Larger chips scatter more light than the suspended powder.
          // The top edge is sunlit. Preserve a blue, self-shadowed core
          // where the churning blade ejects more powder than can disperse.
          float scatter=.38+.64*plume+.15*puff.b+.46*(.5-gl_PointCoord.y)+.29*mie;
          float facetLight=.24+1.18*smoothstep(.6,1.32,face-.56*c.y+.21*(puff.g-.5));
          finalCol*=mix(vec3(.84,.93,1.06)*scatter,vec3(1.19,1.26,1.34)*facetLight,crystals)
            *mix(1.21,.32,uNightFactor);
          gl_FragColor = vec4(finalCol, clamp(soft * vAlpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    const sprayPts = new THREE.Points(this.sprayGeo, this.sprayMat);
    sprayPts.frustumCulled = false;
    this.group.add(sprayPts);

    this.tracks = new CarveTracks(terrain);
    this.group.add(this.tracks.mesh);

    // Soft circular drifting snowflakes (never squares!)
    for (let i = 0; i < FLURRY_COUNT; i++) {
      this.flurryPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.flurryPositions[i * 3 + 1] = Math.random() * 44;
      this.flurryPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.flurryGeo = new THREE.BufferGeometry();
    this.flurryGeo.setAttribute('position', new THREE.BufferAttribute(this.flurryPositions, 3));
    const flakeTex = createSoftDiscTexture('#ffffff', 'rgba(235,245,255,0.5)');
    const flurryMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: flakeTex,
      size: 0.22,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    // A flake crossing the near plane must not become a lens-sized disc.
    flurryMat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>',
        '#include <fog_vertex>\n gl_PointSize = min(gl_PointSize, 12.);');
    };
    this.flurryMat = flurryMat;
    this.flurryGeo.setDrawRange(0, this.activeFlurryCount);
    this.flurryPoints = new THREE.Points(this.flurryGeo, flurryMat);
    this.flurryPoints.frustumCulled = false;
    this.group.add(this.flurryPoints);
  }

  /** Drive 3D snowfall density, crystal size & wind-angled streaks from live Altay weather! */
  public setWeather(weather: LiveWeatherInfo): void {
    const rad = THREE.MathUtils.degToRad(weather.windDirDeg);
    const windMs = Math.max(1.5, weather.windKmh / 3.6);
    if (weather.condition === 'clear') {
      this.activeFlurryCount = 240;
      this.flurryMat.size = 0.17;
      this.flurryMat.opacity = 0.36;
      this.flurryFallY = -1.3;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.45;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.45;
    } else if (weather.condition === 'light_snow') {
      this.activeFlurryCount = 1150;
      this.flurryMat.size = 0.24;
      this.flurryMat.opacity = 0.62;
      this.flurryFallY = -2.5;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.65;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.65;
    } else if (weather.condition === 'heavy_snow') {
      this.activeFlurryCount = FLURRY_COUNT;
      this.flurryMat.size = 0.34;
      this.flurryMat.opacity = 0.82;
      this.flurryFallY = -4.2;
      this.flurryWindX = -Math.sin(rad) * windMs * 0.85;
      this.flurryWindZ = -Math.cos(rad) * windMs * 0.85;
    } else {
      // windy ridge blowing snow
      this.activeFlurryCount = 1650;
      this.flurryMat.size = 0.26;
      this.flurryMat.opacity = 0.68;
      this.flurryFallY = -1.9;
      this.flurryWindX = -Math.sin(rad) * Math.max(9.5, windMs * 1.15);
      this.flurryWindZ = -Math.cos(rad) * Math.max(9.5, windMs * 1.15);
    }
    this.flurryGeo.setDrawRange(0, this.activeFlurryCount);
  }

  public expose(camera:THREE.PerspectiveCamera, height:number, time:number){
    const u=this.sprayMat.uniforms,dt=time-this.lastExposure;
    u.uBufferHeight.value=height;
    u.uInterval.value=dt>0&&dt<.08?dt:0;
    u.uPreviousView.value.copy(this.lastView);
    this.lastView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.lastExposure=time;
  }

  public clearTracks() {
    this.budget.reset();
    this.guestCarry.fill(0);
    this.wake=this.lastExpiry=this.snowTime=0;
    this.sprayCursor=this.uploadStart=0;
    this.spray.array.fill(0);
    this.spray.clearUpdateRanges();
    this.spray.addUpdateRange(0,this.spray.array.length);
    this.spray.needsUpdate=true;
    this.sprayGeo.setDrawRange(0,0);
    this.press.end(this.tracks);
    this.tracks.clear();
  }

  public breakTrack() { this.wake=0; this.press.end(this.tracks); this.tracks.break(); }

  public setTint(colorHex: number, sunDir?: THREE.Vector3, sunColor?: THREE.Color, nightFactor?: number): void {
    this.sprayMat.uniforms.uColor.value.setHex(colorHex);
    if (sunDir) this.sprayMat.uniforms.uSunDir.value.copy(sunDir);
    if (sunColor) this.sprayMat.uniforms.uSunColor.value.copy(sunColor);
    if (nightFactor !== undefined) this.sprayMat.uniforms.uNightFactor.value = nightFactor;
  }

  private spawnParticle(pos:THREE.Vector3,vel:THREE.Vector3,size:number,life:number,age:number,slope=0) {
    const a=this.spray.array,i=this.sprayCursor*10;
    this.sprayCursor=(this.sprayCursor+1)%MAX_SPRAY;
    pos.toArray(a,i);
    vel.toArray(a,i+3);
    a[i+6]=size;
    a[i+7]=this.snowTime-age;
    a[i+8]=life;
    a[i+9]=slope;
    this.lastExpiry=Math.max(this.lastExpiry,this.snowTime+life-age);
  }

  /** Three slots share the 180 births/s left by SprayBudget. Follow
   * the contact through the frame, not a stationary burst at each pose.
   * Called just before the main snow update advances the simulation. */
  guestWake(slot:number,dt:number,pose:THREE.Matrix4,vx:number,vz:number,edge:number,board:boolean,count:number){
    dt=Math.min(.05,dt);
    const m=pose.elements,speed=Math.min(31,Math.hypot(vx,vz));
    const slip=Math.min(1,Math.abs(vx*m[0]+vz*m[2])*.29);
    const load=Math.min(1,Math.abs(edge)+slip*.56);
    const bed=looseSnow(m[12],m[14]);
    const rate=speed*(8+14*load)*(.58+.84*bed);
    const want=this.guestCarry[slot]+dt*Math.min(guestQuota(slot,count),rate)*(this.mobilePerf?.42:1);
    const n=Math.floor(want);
    this.guestCarry[slot]=want-n;
    for(let i=0;i<n;i++){
      const past=dt*(i+.5)/n;
      const side=this.gust()<.5+.47*load?(edge>0?-1:1):(edge>0?1:-1);
      const dx=side*(board?.112:.178);
      const dz=(board?.32:.43)+.39*this.gust();
      const x=m[12]+dx*m[0]+dz*m[8]-vx*past,z=m[14]+dx*m[2]+dz*m[10]-vz*past;
      this.emission.set(x,this.terrain.getHeight(x,z)+.031,z);
      const grade=this.gust(),sheet=grade<.36,powder=grade>.68;
      const across=side*(.38+this.gust())*(.88+speed*load*.39)*(sheet?.57:1);
      const ahead=-speed*((sheet?.41:.1)+.25*this.gust());
      const slope=across*m[1]+ahead*m[9];
      this.velocity.set(across*m[0]+ahead*m[8],.33+(.61+load*1.34)*this.gust()*(.63+.75*bed),
        across*m[2]+ahead*m[10]);
      this.spawnParticle(this.emission,this.velocity,
        sheet?.097+.04*this.gust():powder?.204+.26*this.gust():.014+.057*this.gust(),
        sheet?.28+.112*this.gust():.41+.31*this.gust(),past-dt,slope);
    }
  }

  /** The binding, hips and outside sleeve plough a widening fan. Reuse
   * the player's particles and decay with residual sliding velocity. */
  public fallSpray(pose:THREE.Matrix4,vx:number,vz:number,down:number,dt:number,side:number){
    if(down<.01)return;
    const speed=Math.hypot(vx,vz);
    if(speed<.21)return;
    const m=pose.elements;
    const x=m[12]+m[4]*.39*down,z=m[14]+m[6]*.39*down;
    const y=this.terrain.getHeight(x,z);
    const count=Math.min(this.mobilePerf?9:24,Math.floor(dt*speed*(42+78*down)+Math.random()));
    for(let k=0;k<count;k++){
      const width=(Math.random()-.5)*(.3+.84*down),age=dt*(k+.5)/count;
      const push=(Math.random()-.46-side*.12)*(1.74+.37*speed);
      const fine=Math.random()<.42;
      this.emission.set(x+m[10]*width-vx*age,y+.066+Math.random()*.072,z-m[8]*width-vz*age);
      this.velocity.set(vx*.23+m[10]*push,.22+Math.random()**1.78*(1.05+.18*speed),vz*.23-m[8]*push);
      this.spawnParticle(this.emission,this.velocity,fine?.18+Math.random()*.29:.014+Math.random()*.035,
        fine?.39+Math.random()*.28:.26+Math.random()*.11,age);
    }
  }

  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    riderPos: THREE.Vector3,
    riderVel: THREE.Vector3,
    headingRad: number,
    edgeAngle: number,
    braking: number,
    airborne: boolean,
    landingImpact: number,
    style: RideStyle,
    skiModeActive: boolean,
    grinding = false, leftSki = -.12, rightSki = .12,
    powderDepth = 0, pressContact?: THREE.Vector3
  ): void {
    const safeDt = Math.min(dt, 0.05);

    this.snowTime+=safeDt;
    this.sprayMat.uniforms.uSnowTime.value=this.snowTime;
    const start=this.uploadStart;
    if (!pressContact || airborne) this.press.end(this.tracks);
    if (pressContact && !airborne) {
      const grains = this.budget.take(safeDt,56*Math.hypot(riderVel.x,riderVel.z),this.mobilePerf);
      this.press.stamp(this.terrain,this.tracks,pressContact,grains,safeDt);
      this.wake = 0;
    } else if (skiModeActive && (!airborne || grinding)) {
      const speed = Math.hypot(riderVel.x, riderVel.z);
      const pow = grinding ? 0 : THREE.MathUtils.clamp(powderDepth, 0, 1);
      const intensity = Math.abs(edgeAngle) * 1.35 + braking * 2.8 + landingImpact * 3.4 + (grinding ? 2.0 : 0);
      // Discharge per metre travelled:
      // - Groomed corduroy (pow=0): crisp directional ice/snow chips + tight edge-shave fan tied to edge bite & braking.
      // - Deep off-piste powder (pow=1): lush, billowing bow-wave & towering face-shot powder clouds even at steady surf speeds!
      const slip = Math.abs(riderVel.x*Math.cos(headingRad)-riderVel.z*Math.sin(headingRad));
      const scuff = Math.min(1, .19*slip+intensity*1.14+Math.min(.108,speed*.007)+.22*pow);
      const load=Math.min(1,scuff*.74+landingImpact+braking*.45+.26*pow);
      this.wake+=(load-this.wake)*(1-Math.exp(-safeDt*(load>this.wake?17:5.2)));
      const loose=looseSnow(riderPos.x,riderPos.z);
      const bed=(.37+.89*loose)*(1.0 + 0.55*pow);
      const backwash=THREE.MathUtils.clamp(.47*this.wake+.41*scuff+.13*bed,.055,1);
      // Groomed corduroy emits brisk crisp fans; deep powder erupts ~1.85x denser cohesive billowing snow waves!
      const rateScale = 1.12 + 0.80 * pow;
      const emitCount=this.budget.take(safeDt,speed>1.8?speed*(22+backwash*164)*bed*rateScale:0,this.mobilePerf);

      const right = this.right.set(Math.cos(headingRad), 0, -Math.sin(headingRad));
      const sprayDir = -Math.tanh(6.2*edgeAngle);
      const pPos = this.emission;
      const pVel = this.velocity;

      const tailX = Math.sin(headingRad)*.61;
      const tailZ = Math.cos(headingRad)*.61;
      const behindY = this.terrain.getHeight(riderPos.x+tailX,riderPos.z+tailZ);
      const chips = Math.min(1, scuff+.19+.29*this.wake);
      const normal=this.terrain.getNormal(riderPos.x,riderPos.z,this.bedNormal,.72);
      const crossSlope=-(normal.x*right.x+normal.z*right.z)/Math.max(normal.y,.37);
      const along=-(normal.x*riderVel.x+normal.z*riderVel.z)/Math.max(normal.y,.37);
      const fracture=.013+.082*scuff+.023*loose+.045*pow;
      const ridge=Math.tanh(edgeAngle*3.7);
      // Groomed piste ejects faster sideways at a sharper low arc; deep powder cascades higher & fuller!
      const fanSpeed=((.84+.48*speed)*(.32+.70*chips)+.66*slip)*(1.0 - 0.14*pow);
      const shearHeight=(.26+1.46*scuff+.92*braking+1.52*landingImpact)*(1.0 + 0.36*pow);
      const pulse=.86+.22*Math.sin(5.21*riderPos.x+2.17*riderPos.z)+.37*loose;
      // Fast, loose grains skim the piste just outside the runners.
      // Spend part of the existing spray budget here. Low world-space
      // velocity carries them rapidly through the foreground in chase.
      const stream=grinding ? 0 : THREE.MathUtils.smoothstep(speed,10,26)*(1-.75*scuff)*(1-pow);
      for (let k = 0; k < emitCount; k++) {
        let grade=this.budget.grain(this.wake,fracture);
        // Surface-driven particle personality:
        // - In deep off-piste powder: convert most fine groomed ice-chips into dense billowing powder clouds (grade=3) & soft clumps (grade=0)!
        // - On groomed corduroy: keep crisp sparkling ice-chips (grade=1) & tight directional edge-shave ribbons (grade=2)!
        let bowWave = false;
        if (pow > 0.15) {
          const rPow = Math.random();
          if (grade === 1 && rPow < pow * 0.80) {
            grade = rPow < pow * 0.18 ? 0 : 3;
          } else if (grade === 2 && rPow < pow * 0.52) {
            grade = 3;
          }
          if (grade === 3 && Math.random() < 0.30 * pow) {
            bowWave = true;
          }
        } else if (grade === 3 && Math.random() < 0.45) {
          // On hard groomed corduroy, favor crisp fine spray & sharp directional ribbons over fluffy clouds!
          grade = Math.random() < 0.58 ? 1 : 2;
        }
        const chip=grade<2,clump=grade===0;
        const ribbon=grade===2;
        const isPowderCloud = grade === 3 && pow > 0.15;
        // Bow waves split symmetrically off both sides of the board nose / ski tips!
        const side = bowWave
          ? (Math.random() < 0.5 ? 1 : -1)
          : (this.budget.choose(grade,.5+.455*scuff*sprayDir,Math.random())?1:-1);
        const track = style === 'ski' ?
          (this.budget.choose(4+grade,.5+.38*scuff*sprayDir,Math.random()) ? rightSki : leftSki)+.036*ridge :
          .106*ridge+side*(.1*(1.-Math.abs(ridge)) + (bowWave ? .14 : 0));
        const age=safeDt*(k+.5)/emitCount;
        const run=Math.random();
        const tail = bowWave
          ? THREE.MathUtils.lerp(-0.85, -0.15, run)
          : THREE.MathUtils.lerp(chip?-.5:ribbon?.04:.45,style==='ski'?1.35:1.22,
              run*(1.+(.76*scuff+.22)*(1.-run)));
        pPos.set(riderPos.x + tailX*tail + track*right.x-age*riderVel.x,
          riderPos.y + (behindY-riderPos.y)*Math.max(-0.4, tail) + crossSlope*track + .026 + (isPowderCloud ? .06*Math.random() : Math.random()*.038) - age*along,
          riderPos.z + tailZ*tail + track*right.z-age*riderVel.z);
        const speedFraction=Math.random();
        const sheet=.48+.21*loose+.16*Math.sin(5.28*pPos.z+3.16*pPos.x);
        const outSpeed=fanSpeed*pulse*(
          bowWave ? (.52 + speedFraction * .58)
          : chip ? (.38+speedFraction*1.22)*(clump?.68:1.)
          : ribbon ? .46*sheet+.38*speedFraction
          : isPowderCloud ? (.44 + speedFraction*(.34+.38*scuff))
          : sheet+speedFraction*(.17+.37*scuff)
        );
        const momentum=(ribbon?.52:isPowderCloud?.30:.17)+Math.random()*(chip?.32:isPowderCloud?.24:.144);
        const tangent=along*momentum+crossSlope*side*outSpeed;
        const vertBoost = isPowderCloud
          ? (bowWave ? 0.96 : 1.06)
          : (clump ? (.86 + .25*pow) : chip ? 1.38 : ribbon ? .62 : .72);
        pVel.set(
          riderVel.x*momentum + right.x*side*outSpeed,
          .18 + (.16+Math.random()**1.72)*(.58+shearHeight)*(.65+.50*speedFraction)*bed*vertBoost,
          riderVel.z*momentum + right.z*side*outSpeed
        );
        if(chip && stream>0 && this.gust()<stream*.39) {
          const outward=side*(1.8+this.gust()*3.4);
          const drift=.04+.085*this.gust();
          pVel.set(right.x*outward+riderVel.x*drift,.55+this.gust()*.91,right.z*outward+riderVel.z*drift);
          this.spawnParticle(pPos,pVel,.014+.023*this.gust(),.31+.12*this.gust(),age,
            along*drift+crossSlope*outward);
          continue;
        }
        const diameter = clump
          ? (.052 + Math.random()**2.2 * (.032 + .026*pow))
          : chip
          ? (.0050 + Math.random()**1.75 * .024)
          : ribbon
          ? (.096 + Math.random() * .042)
          : isPowderCloud
          ? (.24 + Math.random()**1.2 * (.18 + .16*backwash*pow))
          : (.142 + Math.random()**1.4 * (.13 + .18*backwash));
        const life = chip
          ? (.24 + Math.random()*.32)
          : ribbon
          ? (.24 + Math.random()*.16)
          : isPowderCloud
          ? (.56 + Math.random()*.48)
          : (.42 + Math.random()*.38);
        this.spawnParticle(pPos,pVel,diameter,life,age,tangent);
      }

      if (grinding) this.tracks.break();
      else this.tracks.stamp(riderPos, headingRad, style, Math.min(1, intensity + 0.35 * pow), edgeAngle, leftSki, rightSki, pow);
    } else {
      this.tracks.break();
    }

    if(start!==this.sprayCursor){
      if(this.sprayCursor<start){
        this.spray.addUpdateRange(start*10,(MAX_SPRAY-start)*10);
        if(this.sprayCursor)this.spray.addUpdateRange(0,this.sprayCursor*10);
      } else this.spray.addUpdateRange(start*10,(this.sprayCursor-start)*10);
      this.spray.needsUpdate=true;
      this.uploadStart=this.sprayCursor;
    }
    this.sprayGeo.setDrawRange(0,this.snowTime<this.lastExpiry?MAX_SPRAY:0);

    if (!this.activeFlurryCount) return;
    const box = 90;
    const half = box * 0.5;
    for (let i = 0; i < this.activeFlurryCount; i++) {
      const i3 = i * 3;
      this.flurryPositions[i3] += this.flurryWindX * safeDt;
      this.flurryPositions[i3 + 1] += this.flurryFallY * safeDt;
      this.flurryPositions[i3 + 2] += this.flurryWindZ * safeDt;

      let dx = this.flurryPositions[i3] - cameraPos.x;
      let dy = this.flurryPositions[i3 + 1] - cameraPos.y;
      let dz = this.flurryPositions[i3 + 2] - cameraPos.z;
      if (Math.abs(dx) > half) dx -= box * Math.round(dx/box);
      if (Math.abs(dy) > 24) dy -= 48 * Math.round(dy/48);
      if (Math.abs(dz) > half) dz -= box * Math.round(dz/box);

      this.flurryPositions[i3] = cameraPos.x + dx;
      this.flurryPositions[i3 + 1] = cameraPos.y + dy;
      this.flurryPositions[i3 + 2] = cameraPos.z + dz;
    }
    (this.flurryGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
