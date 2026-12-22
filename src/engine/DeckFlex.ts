import * as THREE from 'three';

export interface DeckSample {
  x: number;
  y: number;
  z: number;
  ski: 0 | 1;
  s: number;
}

// The integral of a linear change in tangent is quadratic over the
// flexible span, then linear. Between spans the tangent is constant:
// each binding gets a rigid transform even on a fully loaded deck.
const inner = .136, outer = .365, boot = .172;
const shoulder = .563, shovel = .452;

function ramp(x:number,length:number){
  const span=Math.min(length,Math.max(0,x));
  return span*(x-.5*span)/length;
}

const flexShader = `
  uniform vec4 uFlex, uBend;
  uniform vec2 uRide;
  uniform vec2 uPlateTurn;
  attribute vec2 aRocker;
  vec2 beamSpan(float x,float len){
    float t=clamp(x/len,0.,1.);
    return vec2(t*(x-.5*len*t),t);
  }
  vec4 deckWarp(float z) {
    float d=uFlex.x, s=d*z, a=abs(z);
    #ifdef BOARD_BEAM
      vec2 firstSpan=beamSpan(s+${shoulder},${shoulder-outer});
      vec2 middle=beamSpan(s+${inner},${2*inner});
      float h=min(a,${inner}), end=max(0.,a-${outer});
      vec2 camber=vec2(h*(2.*a-h)+end*end,2.*(h+end));
    #else
      vec2 firstSpan=beamSpan(s+${shovel},${shovel-boot});
      vec2 middle=vec2(0.);
      float end=max(0.,a-${boot});
      vec2 camber=vec2(2.*end*end,4.*end);
    #endif
    vec2 shift=uFlex.yz*firstSpan.x+uBend.xy*middle.x;
    vec2 tangent=uFlex.yz*firstSpan.y+uBend.xy*middle.y;
    vec2 rocker=((s<0.?uRide.y:uFlex.w)-1.)*aRocker;
    return vec4(shift.x+uRide.x*camber.x+rocker.x,d*shift.y,
      d*tangent.x+sign(z)*uRide.x*camber.y+rocker.y,1.+tangent.y);
  }
`;

/** One per runner. All distances in the mesh's binding frame, nose at -Z. */
export class DeckFlex {
  private readonly flex = {value: new THREE.Vector4(1, 0, 0, 1)};
  private readonly bend = {value: new THREE.Vector4(0,0,0,0)};
  readonly mount = new THREE.Group();
  readonly sole = new THREE.Vector3(0,.03,0);
  private readonly plateTurn = {value:new THREE.Vector2(1,0)};
  private readonly ride = {value: new THREE.Vector2(0,1)};
  private readonly point = new THREE.Vector3();
  private part?: THREE.Mesh;
  readonly nose: number;
  readonly tail: number;

  constructor(readonly board: boolean) {
    this.nose = board ? .83 : .9964;
    this.tail = board ? .83 : .8836;
  }

  set(load: number, tailPress: boolean, carve: number, pressure = 1, press = true, vibration = 0) {
    const direction = tailPress ? -1 : 1;
    const free = pressure < 1;
    const angle = load * (press
      ? this.board ? .514 : free ? .407 : .388
      : (this.board ? .29 : .245)*pressure);
    // Rotate the first plate a little, then take the remaining load
    // between the feet. On skis the whole boot and tail share one slope.
    const first = this.board ? angle*.25 : angle;
    const rise=Math.sin(first),draw=Math.cos(first);
    this.flex.value.set(direction,rise,draw-1,1-.985*load);
    this.bend.value.set(Math.sin(angle)-rise,Math.cos(angle)-draw,0,0);
    this.ride.value.set(.019 * carve * (1-THREE.MathUtils.smoothstep(load,0,.5)),
      1-.90*THREE.MathUtils.smoothstep(load,0,.48));
    // Flex only the manufactured rockers (aRocker is zero between
    // contacts). No displacement reaches boots, body, or camera.
    this.flex.value.w+=vibration;
    this.ride.value.y-=vibration*.72;
    if (!this.board) {
      this.base(0,this.mount.position);
      this.mount.rotation.x = this.pitch(0);
      this.sole.set(0,.03,0).applyQuaternion(this.mount.quaternion).add(this.mount.position);
      this.plateTurn.value.set(Math.cos(this.mount.rotation.x),Math.sin(this.mount.rotation.x));
      this.bend.value.z = this.mount.position.y;
      this.bend.value.w = this.mount.position.z;
    }
  }

  // Match the tip rocker baked by Sidecut.sidecut, including the asymmetric ski.
  private rocker(z: number, derivative = false) {
    const front = z < 0;
    const contact = this.board ? .601 : front ? .627 : .694;
    const run = Math.abs(z) - contact;
    if (run <= 0) return 0;
    const rise = this.board ? .098 : front ? .125 : .062;
    const y = rise * (run / ((front ? this.nose : this.tail) - contact)) ** 2.13;
    return derivative ? Math.sign(z) * 2.13 * y / run : y;
  }

  /** Same position function as deckWarp, applied to an undeformed vertex.
   * At a rail station p.y already contains the original tip rocker. */
  deform(p: THREE.Vector3, rocker = this.rocker(p.z)) {
    const q = this.flex.value, z = p.z;
    const b = this.bend.value;
    const s=q.x*z, a=Math.abs(z);
    const first=this.board ? ramp(s+shoulder,shoulder-outer) : ramp(s+shovel,shovel-boot);
    const middle=this.board ? ramp(s+inner,2*inner) : 0;
    const h=Math.min(a,inner);
    const camber=this.board ? h*(2*a-h)+Math.max(0,a-outer)**2 : 2*Math.max(0,a-boot)**2;
    p.y += q.y*first+b.x*middle+this.ride.value.x*camber+((s<0 ? this.ride.value.y : q.w)-1)*rocker;
    p.z += q.x*(q.z*first+b.y*middle);
    return p;
  }

  pitch(z: number) {
    const q=this.flex.value,b=this.bend.value;
    const s=q.x*z,a=Math.abs(z);
    const first=THREE.MathUtils.clamp(this.board ? (s+shoulder)/(shoulder-outer) : (s+shovel)/(shovel-boot),0,1);
    const middle=this.board ? THREE.MathUtils.clamp((s+inner)/(2*inner),0,1) : 0;
    const camber=this.board ? 2*(Math.min(a,inner)+Math.max(0,a-outer)) : 4*Math.max(0,a-boot);
    const dy=q.x*(q.y*first+b.x*middle)+Math.sign(z)*this.ride.value.x*camber
      +(s<0 ? this.ride.value.y : q.w)*this.rocker(z,true);
    return -Math.atan2(dy,1+q.z*first+b.y*middle);
  }

  base(z: number, out: THREE.Vector3) {
    const y = this.rocker(z);
    return this.deform(out.set(0,y,z),y);
  }

  world(z: number, out: THREE.Vector3) {
    return this.base(z, out).applyMatrix4(this.part!.matrixWorld);
  }

  sample(out: DeckSample[], ski: 0 | 1) {
    if (!this.part) return;
    this.part.updateWorldMatrix(true, false);
    for (let i=0; i<=48; i++) {
      const s = i/48;
      const {x,y,z} = this.world((this.tail+this.nose)*s - this.nose, this.point);
      out.push({x,y,z,ski,s});
    }
  }

  attach(mesh: THREE.Mesh) {
    this.part = mesh;
    const g = mesh.geometry, p = g.attributes.position;
    if (!g.hasAttribute('aRocker')) {
      const rocker = new THREE.BufferAttribute(new Float32Array(2*p.count),2);
      for (let i=0; i<p.count; i++) {
        const z = p.getZ(i);
        // The rigid alpine plate shares the ski primitive. Its vertices
        // are above the laminate and carry a separate surface UV.
        const plate = !this.board && g.attributes.uv.getY(i)===8 && Math.abs(z)<.17;
        rocker.setXY(i,plate ? -1 : this.rocker(z),this.rocker(z,true));
      }
      g.setAttribute('aRocker',rocker);
      g.computeBoundingSphere();
      g.boundingSphere!.radius += .65;
    }
    // RiderShadow selects named depth cuts for the close sun pass.
    const depth = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking});
    depth.name = 'FlexDepth';
    mesh.customDepthMaterial = depth;
    this.patch(mesh.material as THREE.Material);
    this.patch(depth);
  }

  private patch(material: THREE.Material) {
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + (this.board ? '|boardFlex' : '|deckFlex');
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material,shader,renderer);
      shader.uniforms.uFlex = this.flex;
      shader.uniforms.uRide = this.ride;
      shader.uniforms.uBend = this.bend;
      shader.uniforms.uPlateTurn = this.plateTurn;
      // Inverse transpose of the yz shear and longitudinal contraction.
      shader.vertexShader = (this.board ? '#define BOARD_BEAM\n' : '') + flexShader + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          vec4 deckJacobian = deckWarp(position.z);
          if (aRocker.x < 0.) objectNormal.yz = mat2(uPlateTurn,-uPlateTurn.y,uPlateTurn.x)*objectNormal.yz;
          else objectNormal.z = (objectNormal.z - deckJacobian.z*objectNormal.y) / deckJacobian.w;
        `)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          if (aRocker.x < 0.) transformed.yz = mat2(uPlateTurn,-uPlateTurn.y,uPlateTurn.x)*position.yz+uBend.zw;
          else transformed.yz += deckWarp(position.z).xy;
        `);
    };
  }
}

/** The glTF packs both binding assemblies into one primitive per colour.
 * Split indices once so the ratchets and footbeds stay rigid and share
 * the same tangent frames as the IK targets, including in shadow passes. */
export class BoardBindings {
  readonly front = new THREE.Group();
  readonly rear = new THREE.Group();
  readonly left = new THREE.Vector3();
  readonly right = new THREE.Vector3();

  mount(board: THREE.Object3D) {
    const parts: THREE.Mesh[] = [];
    board.traverse(m => {
      if (m instanceof THREE.Mesh && m.visible && m.material.name !== 'BoardCarbon') parts.push(m);
    });
    for (const m of parts) {
      const g = m.geometry, idx = g.index!, pos = g.attributes.position;
      for (const side of [-1,1]) {
        const faces: number[] = [];
        for (let i=0; i<idx.count; i+=3) {
          const a = idx.getX(i), b = idx.getX(i+1), c = idx.getX(i+2);
          if (pos.getZ(a)*side > 0) faces.push(a,b,c);
        }
        const part = m.clone(false);
        part.geometry = g.clone().setIndex(faces);
        part.position.z = -side*.25;
        (side < 0 ? this.front : this.rear).add(part);
      }
      m.removeFromParent();
    }
    board.add(this.front,this.rear);
  }

  update(deck: DeckFlex) {
    this.place(deck, this.front, this.left, -.25);
    this.place(deck, this.rear, this.right, .25);
  }

  private place(deck: DeckFlex, frame: THREE.Group, sole: THREE.Vector3, z: number) {
    deck.base(z,frame.position);
    frame.rotation.x = deck.pitch(z);
    sole.set(0,.032,0).applyQuaternion(frame.quaternion).add(frame.position);
  }
}
