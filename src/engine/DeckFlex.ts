import * as THREE from 'three';

export interface DeckSample {
  x: number;
  y: number;
  z: number;
  ski: 0 | 1;
  s: number;
}

// Integrate a smoothstep tangent through a finite bending zone. Curvature
// peaks near the loaded binding and vanishes at both ends. Beyond that
// zone the whole free section follows one tangent, including its binding.
// uFlex contains direction, start offset, inverse length and tip rocker.
// uBend contains sin(angle), cos(angle)-1 and the two plate offsets.
const flexShader = `
  uniform vec4 uFlex, uBend;
  uniform vec2 uRide;
  uniform vec2 uPlateTurn;
  attribute vec2 aRocker;
  vec4 deckWarp(float z) {
    float d = uFlex.x;
    float u = max(0.,d*z+uFlex.y);
    float t = min(1.,u*uFlex.z);
    float run = u*t*t*(1.-.5*t) + .5*max(0.,u-1./uFlex.z);
    float slope = t*t*(3.-2.*t);
    vec2 rocker = ((d*z < 0. ? uRide.y : uFlex.w)-1.) * aRocker;
    float dy = uBend.x*run + uRide.x*z*z + rocker.x;
    float dz = d*uBend.y*run;
    return vec4(dy,dz,d*uBend.x*slope+2.*uRide.x*z+rocker.y,1.+uBend.y*slope);
  }
`;

/** One per runner. All distances in the mesh's binding frame, nose at -Z. */
export class DeckFlex {
  private readonly flex = {value: new THREE.Vector4(1, 0, 1, 1)};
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
    const centre = this.board ? .115 : free ? .29 : .145;
    const length = this.board ? .44 : free ? .32 : .46;
    const angle = load * (press
      ? this.board ? .535 : (tailPress ? .45 : .50)*(free ? .98 : 1.04)
      : (this.board ? .29 : .245)*pressure);
    // A manufactured shovel relaxes under sustained load. Neither end
    // should curl back up independently of the beam.
    this.flex.value.set(direction,centre+length*.5,1/length,1-.985*load);
    this.bend.value.set(Math.sin(angle),Math.cos(angle)-1,0,0);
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
    const u = Math.max(0,q.x*z+q.y), t = Math.min(1,u*q.z);
    const run = u*t*t*(1-.5*t)+.5*Math.max(0,u-1/q.z);
    p.y += b.x*run + this.ride.value.x*z*z + ((q.x*z < 0 ? this.ride.value.y : q.w)-1)*rocker;
    p.z += q.x*b.y*run;
    return p;
  }

  pitch(z: number) {
    const q = this.flex.value, b = this.bend.value;
    const t = THREE.MathUtils.clamp((q.x*z+q.y)*q.z,0,1);
    const slope = t*t*(3-2*t);
    const dy = q.x*b.x*slope + 2*this.ride.value.x*z + (q.x*z < 0 ? this.ride.value.y : q.w)*this.rocker(z,true);
    return -Math.atan2(dy,1+b.y*slope);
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
    material.customProgramCacheKey = () => key + '|deckFlex';
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material,shader,renderer);
      shader.uniforms.uFlex = this.flex;
      shader.uniforms.uRide = this.ride;
      shader.uniforms.uBend = this.bend;
      shader.uniforms.uPlateTurn = this.plateTurn;
      // Inverse transpose of the yz shear and longitudinal contraction.
      shader.vertexShader = flexShader + shader.vertexShader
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
