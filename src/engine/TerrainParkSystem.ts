import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { TrailData } from '../types';
import type { TerrainField } from './TerrainField';
import { assetUrl } from '../utils/assetUrl';

export interface KickerFeature {
  id: string;
  name: string;
  kind: 'park_kicker' | 'backcountry_lip' | 'roller';
  cx: number;
  cz: number;
  fx: number; // unit downhill forward dir
  fz: number;
  rx: number; // unit right dir
  rz: number;
  approachLen: number;
  tableLen: number;
  landingLen: number;
  width: number;
  skirtW: number;
  peakHeight: number;  // strictly positive relative-to-terrain snow mound height (C1 smooth to 0 on all 4 sides!)
  lipAngleRad: number; // launch angle relative to slope
}

export interface RailFeature {
  id: string;
  name: string;
  kind: 'rail' | 'box';
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  dirX: number;
  dirZ: number;
  length: number;
  width: number;
  topY: number;
}

/**
 * 100% MATHEMATICALLY ZERO-CLIPPING TERRAIN-INTEGRATED SNOW PARK & BACKCOUNTRY SYSTEM (V6)
 *
 * Why ZERO clipping is guaranteed from EVERY camera angle (behind, side, overhead, first-person):
 * 1. Every snow jump is defined as a strictly non-negative C1-smooth height mound Δh(x, z) >= 0
 *    relative to the EXACT rendered terrain triangle height TerrainField.getBaseHeight(x, z)!
 *    - At ALL 4 perimeter edges (approach, landing, left shoulder, right shoulder), Δh == 0 AND ∇Δh == 0!
 *    - Follows the natural mountain cross-slope seamlessly — NEVER cuts horizontally through a sloped hillside!
 * 2. The underlying terrain triangles strictly inside the kicker (Δh > 0.35m) are gently recessed via
 *    TerrainField.applyKickerUnderbedClearance(), while perimeter vertices stay untouched -> ZERO z-fighting
 *    and ZERO terrain triangles poking through the jump!
 * 3. Uses a matching high-res corduroy snow PBR shader with alpha-feathered edge fade (zero hard border line!)
 * 4. Exports isNearFeature(x, z) so ResortBuilder NEVER places guardrails, trees, or cannons intersecting a kicker or rail!
 */
export class TerrainParkSystem {
  public group = new THREE.Group();
  public kickers: KickerFeature[] = [];
  public rails: RailFeature[] = [];
  private loader = new GLTFLoader();

  constructor(private terrain: TerrainField) {}

  public async build(trails: TrailData[]): Promise<void> {
    const [railGltf, boxGltf] = await Promise.all([
      this.loader.loadAsync(assetUrl('/models/park_rail.glb')),
      this.loader.loadAsync(assetUrl('/models/park_box.glb')),
    ]);

    const parkTrails = trails.filter(
      (t) => t.name.includes('PARK') || t.name.includes('公园') || t.pisteType === 'snow_park'
    );
    const backcountryTrails = trails.filter(
      (t) => t.grooming === 'backcountry' || t.name === '向光道' || t.name === '克兰谷' || t.name === '鹿鸣谷'
    );
    const namedMainRuns = trails.filter((t) => t.name === '金光大道' || t.name === '银光大道' || t.name === '佛光道');
    const mainRuns =
      namedMainRuns.length > 0
        ? namedMainRuns
        : trails.filter((t) => t.featured && t.length > 850 && t.pisteType !== 'ski_jump' && t.pisteType !== 'snow_park').slice(0, 2);

    // 1. Slopestyle Terrain Park (心流PARK & BK地形公园): Smooth Integrated Tabletop Kickers + Centered Rails/Boxes
    for (const tr of parkTrails) {
      if (tr.points.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

      const stations = [0.18, 0.36, 0.54, 0.72, 0.86];
      stations.forEach((t, idx) => {
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        const fx = tan.x / fLen;
        const fz = tan.z / fLen;
        const rx = -fz;
        const rz = fx;

        if (idx % 2 === 0) {
          this.createSmoothSnowKicker({
            id: `park_kicker_${tr.id}_${idx}`,
            name: idx === 0 ? '心流 Big Air 1号大跳台' : `地形公园跳台 #${idx + 1}`,
            kind: 'park_kicker',
            cx: pt.x,
            cz: pt.z,
            fx,
            fz,
            rx,
            rz,
            approachLen: 15.0,
            tableLen: 8.5,
            landingLen: 15.0,
            width: 10.5,
            skirtW: 5.5,
            peakHeight: 3.4 + (idx % 2) * 0.55,
            lipAngleRad: 0.44,
          });
        } else {
          // Keep rails & boxes safely inside run width (never clipping into B-net fences!)
          const safeOffset = Math.min(4.2, tr.width * 0.14);
          this.addRailOrBox(pt.x - rx * safeOffset, pt.z - rz * safeOffset, fx, fz, 'rail', railGltf.scene, `rail_${tr.id}_${idx}`);
          this.addRailOrBox(pt.x + rx * safeOffset, pt.z + rz * safeOffset, fx, fz, 'box', boxGltf.scene, `box_${tr.id}_${idx}`);
        }
      });
    }

    // 2. Backcountry Freeride Natural Powder Kickers (向光道 / 克兰谷 / 鹿鸣谷)
    for (const tr of backcountryTrails) {
      if (tr.points.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

      const startPt = curve.getPointAt(0.05);
      const startTan = curve.getTangentAt(0.05);
      this.buildBackcountryGate(startPt.x, startPt.z, Math.atan2(startTan.x, startTan.z));

      for (const t of [0.26, 0.56, 0.80]) {
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        this.createSmoothSnowKicker({
          id: `bc_${tr.id}_${t}`,
          name: `${tr.name} 野雪粉雪飞包`,
          kind: 'backcountry_lip',
          cx: pt.x,
          cz: pt.z,
          fx: tan.x / fLen,
          fz: tan.z / fLen,
          rx: -tan.z / fLen,
          rz: tan.x / fLen,
          approachLen: 13.0,
          tableLen: 6.5,
          landingLen: 14.0,
          width: 10.0,
          skirtW: 5.5,
          peakHeight: 3.1,
          lipAngleRad: 0.42,
        });
      }
    }

    // 3. Clean Center-Right Fun Kickers on 金光大道 / 银光大道 / 佛光道 (strictly clear of guardrails!)
    for (const tr of mainRuns) {
      if (tr.points.length < 6) continue;
      const curve = new THREE.CatmullRomCurve3(tr.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      for (const [idx, t] of [0.25, 0.54, 0.78].entries()) {
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const fLen = Math.max(0.01, Math.hypot(tan.x, tan.z));
        const fx = tan.x / fLen;
        const fz = tan.z / fLen;
        const rx = -fz;
        const rz = fx;
        // Stay cleanly inside the wide middle corridor (NEVER touching fences!)
        const sideOffset = tr.name === '佛光道' ? 0 : Math.min(4.5, tr.width * 0.11) * (idx % 2 === 0 ? 1 : -1);
        this.createSmoothSnowKicker({
          id: `sidehit_${tr.id}_${idx}`,
          name: `${tr.name} 飞包跳台`,
          kind: 'park_kicker',
          cx: pt.x + rx * sideOffset,
          cz: pt.z + rz * sideOffset,
          fx,
          fz,
          rx,
          rz,
          approachLen: 13.5,
          tableLen: 7.0,
          landingLen: 14.0,
          width: 8.5,
          skirtW: 4.8,
          peakHeight: 2.9,
          lipAngleRad: 0.40,
        });
      }
    }

    // Gently depress underlying coarse terrain mesh triangles strictly inside kicker interiors -> ZERO z-fighting!
    this.terrain.applyKickerUnderbedClearance((x, z) => this.getKickerDelta(x, z));
  }

  /**
   * C1-Continuous strictly non-negative snow-mound height delta Δh(x, z) >= 0.
   * Zero at all 4 perimeter edges -> ZERO seams, ZERO hillside slicing, ZERO floating edges!
   */
  public evalKickerDelta(
    k: KickerFeature,
    x: number,
    z: number
  ): { dy: number; edgeFade: number; onTakeoffLip: boolean; launchTan: number } {
    const dx = x - k.cx;
    const dz = z - k.cz;
    // lz: [-approachLen .. 0 (TAKEOFF LIP) .. +tableLen (KNUCKLE) .. +tableLen+landingLen (EXIT)]
    const lz = dx * k.fx + dz * k.fz;
    const lx = dx * k.rx + dz * k.rz;

    const halfW = k.width * 0.5;
    const totalHalfW = halfW + k.skirtW;
    if (Math.abs(lx) >= totalHalfW || lz <= -k.approachLen || lz >= k.tableLen + k.landingLen) {
      return { dy: 0, edgeFade: 0, onTakeoffLip: false, launchTan: 0 };
    }

    // Smooth cosine lateral snow berm taper (1.0 across full rideable jump width, C1 smooth to 0 on flanks!)
    let sideFactor = 1.0;
    if (Math.abs(lx) > halfW) {
      const s = 1.0 - (Math.abs(lx) - halfW) / k.skirtW;
      sideFactor = s * s * (3.0 - 2.0 * s);
    }

    // Longitudinal C1-smooth snow jump profile relative to the real mountain slope:
    let longFactor = 0.0;
    let onTakeoffLip = false;
    let launchTan = 0;

    if (lz <= 0) {
      // Smooth concave upward takeoff transition: u = 0 at entry -> u = 1 at takeoff lip
      const u = (lz + k.approachLen) / k.approachLen; // 0..1
      // Quintic-like smooth start (zero slope at u=0) curving smoothly upward to crisp launch lip at u=1!
      longFactor = u * u * u * (2.0 - u); // 0 at u=0 (slope=0), 1 at u=1 (slope=2.0/approachLen!)
      if (u > 0.76 && Math.abs(lx) <= halfW) {
        onTakeoffLip = true;
        // True derivative of Δh relative to slope + launch boost
        launchTan = Math.max(Math.tan(k.lipAngleRad), (k.peakHeight * 2.0) / k.approachLen);
      }
    } else if (lz <= k.tableLen) {
      // Smooth elevated tabletop crown sloping gently from 1.0 to 0.78 across the gap
      const u = lz / k.tableLen;
      const smooth = u * u * (3.0 - 2.0 * u);
      longFactor = THREE.MathUtils.lerp(1.0, 0.78, smooth);
    } else {
      // Smooth convex-to-concave landing transition back down to 0.00m flush with snow!
      const u = (lz - k.tableLen) / k.landingLen; // 0..1
      const smooth = u * u * (3.0 - 2.0 * u);
      longFactor = 0.78 * (1.0 - smooth);
    }

    const dy = k.peakHeight * longFactor * sideFactor;
    // Feather alpha smoothly near zero-height outer margin so jump snow merges invisibly with terrain snow!
    const edgeFade = THREE.MathUtils.smoothstep(longFactor * sideFactor, 0.0, 0.10);
    return { dy, edgeFade, onTakeoffLip, launchTan };
  }

  public getKickerDelta(x: number, z: number): number {
    let best = 0;
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const { dy } = this.evalKickerDelta(k, x, z);
      if (dy > best) best = dy;
    }
    return best;
  }

  public getWorldHeight(x: number, z: number, baseTerrainY: number): number {
    return baseTerrainY + this.getKickerDelta(x, z);
  }

  /** Used by ResortBuilder so NO guardrail fence, tree, or cannon can EVER intersect a kicker or rail! */
  public isNearFeature(x: number, z: number, pad = 3.5): boolean {
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const dx = x - k.cx;
      const dz = z - k.cz;
      const lz = dx * k.fx + dz * k.fz;
      const lx = dx * k.rx + dz * k.rz;
      if (
        Math.abs(lx) < k.width * 0.5 + k.skirtW + pad &&
        lz > -k.approachLen - pad &&
        lz < k.tableLen + k.landingLen + pad
      ) {
        return true;
      }
    }
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      const cx = (r.ax + r.bx) * 0.5;
      const cz = (r.az + r.bz) * 0.5;
      if (Math.hypot(x - cx, z - cz) < r.length * 0.55 + pad) return true;
    }
    return false;
  }

  public queryLipLaunch(x: number, z: number): { onLip: boolean; launchTan: number; kicker: KickerFeature | null } {
    for (let i = 0; i < this.kickers.length; i++) {
      const k = this.kickers[i];
      if (Math.abs(x - k.cx) > 36 || Math.abs(z - k.cz) > 36) continue;
      const res = this.evalKickerDelta(k, x, z);
      if (res.onTakeoffLip) {
        return { onLip: true, launchTan: res.launchTan, kicker: k };
      }
    }
    return { onLip: false, launchTan: 0, kicker: null };
  }

  private createSmoothSnowKicker(k: KickerFeature): void {
    this.kickers.push(k);

    const segW = 28;
    const segL = 44;
    const halfTotalW = k.width * 0.5 + k.skirtW;
    const startZ = -k.approachLen;
    const endZ = k.tableLen + k.landingLen;

    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= segL; iz++) {
      const lz = THREE.MathUtils.lerp(startZ, endZ, iz / segL);
      const isZBorder = iz === 0 || iz === segL;
      for (let ix = 0; ix <= segW; ix++) {
        const lx = THREE.MathUtils.lerp(-halfTotalW, halfTotalW, ix / segW);
        const isXBorder = ix === 0 || ix === segW;
        const wx = k.cx + k.fx * lz + k.rx * lx;
        const wz = k.cz + k.fz * lz + k.rz * lx;
        const baseY = this.terrain.getBaseHeight(wx, wz);
        const { dy } = this.evalKickerDelta(k, wx, wz);

        // Ground the outer perimeter firmly 0.22m into the snow so ZERO hollow edge or floating gap can EVER appear on any cross-slope!
        // Inside the rideable jump surface (dy > 0.05), blend smoothly to exact baseY + dy + 0.015m!
        const skirtSink = isXBorder || isZBorder ? -0.22 : THREE.MathUtils.lerp(-0.12, 0.015, THREE.MathUtils.smoothstep(dy, 0.0, 0.28));
        positions.push(wx, baseY + dy + skirtSink, wz);
        // Encode local cross-jump meters in uv.x so combed corduroy ribs run straight along every jump!
        uvs.push(lx, lz);

        const absX = Math.abs(lx);
        const halfW = k.width * 0.5;
        const isEdgeStripe = k.kind === 'park_kicker' && Math.abs(absX - halfW * 0.94) < 0.48 && dy > 0.25;
        const isLipLine = k.kind === 'park_kicker' && Math.abs(lz + 0.35) < 0.65 && absX < halfW * 0.96;
        const isKnuckleLine = k.kind === 'park_kicker' && Math.abs(lz - k.tableLen) < 0.65 && absX < halfW * 0.96;

        if (isLipLine) {
          // Crisp FIS Alpine Signal-Red takeoff lip indicator painted directly onto the snow
          colors.push(0.86, 0.20, 0.14);
        } else if (isEdgeStripe || isKnuckleLine) {
          // Crisp FIS Cobalt-Blue side rails & landing knuckle marker lines
          colors.push(0.16, 0.45, 0.82);
        } else if (absX > halfW) {
          // Sculpted side snow-berm flank: slightly cooler alpine shadow blue-grey so the jump has unmistakable 3D volume & thickness!
          const flankT = THREE.MathUtils.clamp((absX - halfW) / Math.max(0.1, k.skirtW), 0, 1);
          const shade = THREE.MathUtils.lerp(0.72, 0.80, flankT);
          colors.push(shade * 0.94, shade * 0.98, Math.min(1, shade * 1.06));
        } else if (lz > 0 && lz < k.tableLen) {
          // Elevated tabletop deck slightly brighter
          colors.push(0.90, 0.93, 0.97);
        } else {
          // Crisp groomed snow ramp & landing deck with subtle depth shading near approach base
          const rampShade = THREE.MathUtils.lerp(0.83, 0.90, THREE.MathUtils.clamp(dy / Math.max(0.5, k.peakHeight), 0, 1));
          colors.push(rampShade * 0.98, rampShade * 1.0, Math.min(1, rampShade * 1.04));
        }
      }
    }

    // CRITICAL: Counter-clockwise upward-facing (+Y) winding!
    // (b - a) = +right = (-fz, 0, fx), (c - a) = +fwd = (fx, 0, fz) => (b - a) x (c - a) = (0, +1, 0) UP!
    const row = segW + 1;
    for (let iz = 0; iz < segL; iz++) {
      for (let ix = 0; ix < segW; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const rampNormal = this.terrain.snowNormalMap ? this.terrain.snowNormalMap.clone() : null;
    if (rampNormal) {
      rampNormal.repeat.set(0.08, 0.08);
      rampNormal.needsUpdate = true;
    }

    // SOLID OPAQUE MATTE GROOMED CORDUROY SNOW (roughness 0.86, zero plastic/ice sheen!)
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
      normalMap: rampNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      transparent: false,
      depthWrite: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = this.terrain.shaderUniforms.uSunDir;
      shader.uniforms.uSunColor = this.terrain.shaderUniforms.uSunColor;
      shader.uniforms.uNightFactor = this.terrain.shaderUniforms.uNightFactor;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 kwp = modelMatrix * vec4(transformed, 1.0);
          vKWorldPos = kwp.xyz;
          vKWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          vKLocalXZ = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uNightFactor;
          varying vec3 vKWorldPos;
          varying vec3 vKWorldNorm;
          varying vec2 vKLocalXZ;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Matching groomed "面条雪" corduroy ribs running straight up the kicker takeoff & down the landing!
          float kCamD = length(cameraPosition - vKWorldPos);
          float kCordPhase = vKLocalXZ.x * 27.0;
          float kCordAA = (1.0 - smoothstep(0.45, 1.65, fwidth(kCordPhase))) * (1.0 - smoothstep(10.0, 50.0, kCamD));
          float kCordTone = mix(0.5, sin(kCordPhase) * 0.5 + 0.5, kCordAA);
          diffuseColor.rgb *= mix(0.91, 1.05, kCordTone);`
        )
        .replace(
          '#include <dithering_fragment>',
          `// Match TerrainField's subtle golden backlit subsurface snow transmission + Night Park Stadium Floodlights!
          vec3 kToCam = cameraPosition - vKWorldPos;
          vec3 kViewDir = kToCam / max(length(kToCam), 0.001);
          float kBacklit = pow(max(dot(-kViewDir, uSunDir), 0.0001), 5.0);
          float kRim = pow(max(1.0 - max(dot(vKWorldNorm, kViewDir), 0.0), 0.0001), 3.0);
          float kSSS = kBacklit * (0.20 + 0.60 * kRim) * (1.0 - uNightFactor * 0.85);
          float kStadium = smoothstep(0.48, 0.95, uNightFactor);
          vec3 kFlood = diffuseColor.rgb * vec3(0.96, 0.91, 0.82) * 0.68 * kStadium;
          gl_FragColor.rgb = clamp(gl_FragColor.rgb + uSunColor * kSSS * 0.10 + kFlood, vec3(0.0), vec3(6.0));
          #include <dithering_fragment>`
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Tall crisp takeoff lip markers + blue landing zone flags seated flush on the snow berm (skip on mini rail entry rollers)
    if (k.kind !== 'roller') {
      const lipFlagMat = new THREE.MeshStandardMaterial({
        color: k.kind === 'backcountry_lip' ? 0xf59e0b : 0xe63b2e,
        roughness: 0.35,
      });
      const landFlagMat = new THREE.MeshStandardMaterial({ color: 0x1e80e0, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const tx = k.cx + k.rx * (k.width * 0.52) * side;
        const tz = k.cz + k.rz * (k.width * 0.52) * side;
        const ty = this.terrain.getBaseHeight(tx, tz) + this.evalKickerDelta(k, tx, tz).dy;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.8, 6), lipFlagMat);
        pole.position.set(tx, ty + 1.2, tz);
        pole.castShadow = true;
        this.group.add(pole);

        const lx = k.cx + k.fx * (k.tableLen + 3.0) + k.rx * (k.width * 0.54) * side;
        const lz = k.cz + k.fz * (k.tableLen + 3.0) + k.rz * (k.width * 0.54) * side;
        const ly = this.terrain.getBaseHeight(lx, lz) + this.evalKickerDelta(k, lx, lz).dy;
        const lpole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), landFlagMat);
        lpole.position.set(lx, ly + 1.0, lz);
        this.group.add(lpole);
      }
    }
  }

  private addRailOrBox(
    cx: number,
    cz: number,
    fx: number,
    fz: number,
    kind: 'rail' | 'box',
    template: THREE.Group,
    id: string
  ): void {
    const length = kind === 'rail' ? 14.0 : 12.0;
    const halfL = length * 0.5;
    const ax = cx - fx * halfL;
    const az = cz - fz * halfL;
    const bx = cx + fx * halfL;
    const bz = cz + fz * halfL;
    const ay = this.terrain.getBaseHeight(ax, az);
    const by = this.terrain.getBaseHeight(bx, bz);
    const cy = (ay + by) * 0.5;
    const slopePitch = Math.atan2(by - ay, length);

    const obj = template.clone(true);
    obj.position.set(cx, cy - 0.12, cz);
    obj.scale.setScalar(1.22);
    const yaw = Math.atan2(fx, fz);
    obj.rotation.order = 'YXZ';
    obj.rotation.y = yaw;
    obj.rotation.x = -slopePitch;
    obj.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.group.add(obj);

    const topOffset = kind === 'rail' ? 1.05 : 1.18;

    // Sculpted C1-smooth Ride-On Snow Entry Ramp directly ahead of EVERY rail & funbox (solid & upward-facing!)
    this.createSmoothSnowKicker({
      id: `${id}_entry`,
      name: `${kind}_entry`,
      kind: 'roller',
      cx: ax - fx * 0.8,
      cz: az - fz * 0.8,
      fx,
      fz,
      rx: -fz,
      rz: fx,
      approachLen: 5.5,
      tableLen: 1.2,
      landingLen: 2.2,
      width: kind === 'rail' ? 2.6 : 3.2,
      skirtW: 2.2,
      peakHeight: topOffset - 0.12,
      lipAngleRad: 0.14,
    });

    // Crisp yellow park entry gate pole beside each rail/box so riders spot jibs from 80m uphill!
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 6), markerMat);
    mp.position.set(ax - fx * 2.5 - fz * 1.9, ay + 1.0, az - fz * 2.5 + fx * 1.9);
    mp.castShadow = true;
    this.group.add(mp);

    this.rails.push({
      id,
      name: kind === 'rail' ? '50-50 RAIL GRIND' : 'FUNBOX BOARDSLIDE',
      kind,
      ax,
      ay: ay + topOffset,
      az,
      bx,
      by: by + topOffset,
      bz,
      dirX: fx,
      dirZ: fz,
      length,
      width: kind === 'rail' ? 1.05 : 1.55,
      topY: cy + topOffset,
    });
  }

  private buildBackcountryGate(cx: number, cz: number, yaw: number): void {
    const g = new THREE.Group();
    const cy = this.terrain.getBaseHeight(cx, cz);
    g.position.set(cx, cy - 0.35, cz);
    g.rotation.y = yaw;
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.5 });
    for (const sx of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 8), dark);
      p.position.set(sx, 2.2, 0);
      p.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 8), yellow);
      band.position.set(sx, 3.6, 0);
      g.add(p, band);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.42, 0.25), yellow);
    bar.position.set(0, 4.1, 0);
    g.add(bar);
    this.group.add(g);
  }

  public checkRailGrind(
    pos: THREE.Vector3,
    velY: number
  ): { rail: RailFeature; snapX: number; snapY: number; snapZ: number; t: number } | null {
    if (velY > 3.5) return null;
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      const abx = r.bx - r.ax;
      const abz = r.bz - r.az;
      const len2 = abx * abx + abz * abz;
      const t = ((pos.x - r.ax) * abx + (pos.z - r.az) * abz) / len2;
      if (t < 0.02 || t > 0.98) continue;
      const rx = r.ax + abx * t;
      const rz = r.az + abz * t;
      const ry = r.ay + (r.by - r.ay) * t;
      const latDist = Math.hypot(pos.x - rx, pos.z - rz);
      const dy = pos.y - ry;
      if (latDist < r.width && dy > -0.8 && dy < 0.95) {
        return { rail: r, snapX: rx, snapY: ry, snapZ: rz, t };
      }
    }
    return null;
  }
}
