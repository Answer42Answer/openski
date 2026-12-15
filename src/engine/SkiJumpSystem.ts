import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrailData } from '../types';
import type { TerrainField } from './TerrainField';

export interface SkiJumpHill {
  trailId: string;
  name: string;
  kPoint: number;     // 95 | 70 | 37 | 18
  hillSize: number;   // 106 | 75 | 42 | 22
  lipX: number;       // world X of cantilevered takeoff lip (s = 0)
  lipZ: number;       // world Z of cantilevered takeoff lip (s = 0)
  lipY: number;       // world Y of cantilevered takeoff lip deck
  fx: number;         // unit downhill forward X
  fz: number;         // unit downhill forward Z
  rx: number;         // unit right X (-fz)
  rz: number;         // unit right Z (+fx)
  inrunLen: number;   // length of elevated inrun ramp (s in [-inrunLen .. 0])
  deckHalfW: number;  // rideable chute half-width (2.2m)
  steepTan: number;   // steep upper inrun slope tangent (~tan 35° = 0.70)
  lipTan: number;     // takeoff table slope tangent (~tan -5° = -0.087)
  startX: number;
  startY: number;
  startZ: number;
  targetSpeedMs: number;
}

/**
 * Authentic Olympic-Spec Rideable Ski Jumping Center (将军山跳台滑雪中心 K95 / K70 / K37 / K18)
 *
 * - Builds sweeping architectural steel/concrete elevated in-run towers (up to 32m high on K95!)
 *   with dual ice tracks, glass wind rails, illuminated start gate house, grounded piers & judges' tower.
 * - Paints FIS competition landing-hill distance markers (Blue P-line, Red K-Point line, Red HS-line).
 * - Exports exact analytic deck elevation evalInrunY(hill, s) so SkiPhysics rides smoothly down the
 *   35° elevated chute at 90+ km/h and launches straight off the cantilevered table for 80–110m flights!
 */
export class SkiJumpSystem {
  public group = new THREE.Group();
  public hills: SkiJumpHill[] = [];
  private hillByTrailId = new Map<string, SkiJumpHill>();
  private ledMat: THREE.MeshBasicMaterial | null = null;

  constructor(private terrain: TerrainField) {}

  public build(trails: TrailData[]): void {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.72, metalness: 0.08 });
    const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2632, roughness: 0.42, metalness: 0.78 });
    const trackSnowMat = new THREE.MeshStandardMaterial({ color: 0xf1f6fc, roughness: 0.78, metalness: 0.0 });
    const grooveMat = new THREE.MeshStandardMaterial({ color: 0x8eb3d9, roughness: 0.48, metalness: 0.08 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9ac6e8,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      roughness: 0.14,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const accentRedMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.38 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
    this.ledMat = ledMat;

    for (const tr of trails) {
      if (tr.pisteType !== 'ski_jump' || tr.points.length < 4) continue;

      const kPoint = tr.name.includes('K95') ? 95 : tr.name.includes('K70') ? 70 : tr.name.includes('K37') ? 37 : 18;
      const hillSize = kPoint === 95 ? 106 : kPoint === 70 ? 75 : kPoint === 37 ? 42 : 22;
      const inrunLen = kPoint === 95 ? 84 : kPoint === 70 ? 64 : kPoint === 37 ? 42 : 24;
      const lipClearance = kPoint === 95 ? 5.8 : kPoint === 70 ? 4.4 : kPoint === 37 ? 2.8 : 1.6;
      const steepTan = kPoint === 95 ? 0.68 : kPoint === 70 ? 0.62 : kPoint === 37 ? 0.54 : 0.44;
      const lipTan = kPoint === 95 ? -0.075 : kPoint === 70 ? -0.07 : -0.06;
      const targetSpeedMs = kPoint === 95 ? 26.8 : kPoint === 70 ? 22.8 : kPoint === 37 ? 17.8 : 13.4;

      // Align takeoff lip cleanly with the real GPS trail start p0 and downhill direction p0 -> p4!
      const p0 = tr.points[0];
      const pDir = tr.points[Math.min(tr.points.length - 1, 4)];
      const dx = pDir[0] - p0[0];
      const dz = pDir[2] - p0[2];
      const len = Math.max(0.1, Math.hypot(dx, dz));
      const fx = dx / len;
      const fz = dz / len;
      const rx = -fz;
      const rz = fx;

      const lipX = p0[0];
      const lipZ = p0[2];
      const lipY = this.terrain.getBaseHeight(lipX, lipZ) + lipClearance;

      const hill: SkiJumpHill = {
        trailId: tr.id,
        name: tr.name,
        kPoint,
        hillSize,
        lipX,
        lipZ,
        lipY,
        fx,
        fz,
        rx,
        rz,
        inrunLen,
        deckHalfW: 2.35,
        steepTan,
        lipTan,
        startX: 0,
        startY: 0,
        startZ: 0,
        targetSpeedMs,
      };

      const startS = -inrunLen + 3.5;
      hill.startX = lipX + fx * startS;
      hill.startZ = lipZ + fz * startS;
      hill.startY = this.evalInrunY(hill, startS);

      this.hills.push(hill);
      this.hillByTrailId.set(tr.id, hill);

      this.buildElevatedTowerMesh(hill, concreteMat, steelDarkMat, trackSnowMat, grooveMat, glassMat, accentRedMat, ledMat);
      this.buildLandingDistanceLines(hill, tr);
    }
    this.batchStatic();
  }

  /** Landing markings, identical piers and start houses used to issue a
   * separate draw per stripe/beam. Keep opaque and transparent passes apart. */
  private batchStatic() {
    const parts=new Map<string,THREE.Mesh[]>();
    this.group.updateMatrixWorld(true);
    this.group.traverse(o=>{
      if(!(o instanceof THREE.Mesh)||Array.isArray(o.material))return;
      const m=o.material as THREE.MeshStandardMaterial;
      const key=[m.type,m.color.getHex(),m.metalness,m.roughness,m.opacity,m.side,
        o.material===this.ledMat,o.castShadow,o.receiveShadow,!!o.geometry.attributes.uv].join('/');
      const list=parts.get(key)??[];
      list.push(o);
      parts.set(key,list);
    });
    const inverse=new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    for(const list of parts.values()){
      if(list.length<2)continue;
      const geos=list.map(p=>{
        const g=(p.geometry as THREE.BufferGeometry).clone();
        if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,p.matrixWorld));
        return g;
      });
      const merged=mergeGeometries(geos);
      if(!merged)continue;
      const first=list[0];
      const item=new THREE.Mesh(merged,first.material);
      item.castShadow=first.castShadow;
      item.receiveShadow=first.receiveShadow;
      for(const o of list)o.removeFromParent();
      this.group.add(item);
    }
  }

  /**
   * Smooth C2-continuous architectural in-run deck height for s in [-inrunLen .. 0]:
   * - Upper 55% of inrun: steep straight 30°–35° acceleration ramp
   * - Lower 45% of inrun: smooth circular-like parabolic transition flattening to takeoff table angle lipTan (-4.3°) at s = 0!
   */
  public evalInrunY(h: SkiJumpHill, s: number): number {
    const d = Math.max(0, -s); // distance uphill from lip (0 at lip, inrunLen at start gate)
    const transLen = h.inrunLen * 0.48;
    const slopeLip = -h.lipTan; // positive uphill rise rate right at lip (tiny ~0.075)
    const slopeTop = h.steepTan; // steep uphill rise rate (~0.68)
    if (d <= transLen) {
      // Smooth integral of linear slope ramp from slopeLip to slopeTop -> C1/C2 smooth radius curve!
      const u = d / transLen;
      return h.lipY + slopeLip * d + 0.5 * (slopeTop - slopeLip) * transLen * u * u;
    }
    const yAtTrans = h.lipY + slopeLip * transLen + 0.5 * (slopeTop - slopeLip) * transLen;
    return yAtTrans + slopeTop * (d - transLen);
  }

  /** Exact downhill slope tangent dy/ds (< 0 going downhill) at position s along inrun */
  public evalInrunSlope(h: SkiJumpHill, s: number): number {
    const d = Math.max(0, -s);
    const transLen = h.inrunLen * 0.48;
    const slopeLip = -h.lipTan;
    const slopeTop = h.steepTan;
    if (d <= transLen) {
      const u = d / transLen;
      return -(slopeLip + (slopeTop - slopeLip) * u);
    }
    return -slopeTop;
  }

  public getHillForTrail(trailId: string): SkiJumpHill | null {
    return this.hillByTrailId.get(trailId) ?? null;
  }

  /** Query if rider (x, z) is on an elevated ski-jump in-run chute */
  public queryInrun(
    x: number,
    z: number,
    trailIdHint?: string | null
  ): { hill: SkiJumpHill; s: number; lat: number; deckY: number; slopeDyDs: number } | null {
    const checkHill = (h: SkiJumpHill) => {
      const dx = x - h.lipX;
      const dz = z - h.lipZ;
      const s = dx * h.fx + dz * h.fz;
      if (s < -h.inrunLen - 2.0 || s > 0.35) return null;
      const lat = dx * h.rx + dz * h.rz;
      if (Math.abs(lat) > h.deckHalfW + 1.4) return null;
      const deckY = this.evalInrunY(h, Math.min(0, s));
      const slopeDyDs = this.evalInrunSlope(h, Math.min(0, s));
      return { hill: h, s, lat, deckY, slopeDyDs };
    };

    if (trailIdHint) {
      const h = this.hillByTrailId.get(trailIdHint);
      if (h) {
        const res = checkHill(h);
        if (res) return res;
      }
    }
    for (let i = 0; i < this.hills.length; i++) {
      const res = checkHill(this.hills[i]);
      if (res) return res;
    }
    return null;
  }

  private buildElevatedTowerMesh(
    h: SkiJumpHill,
    concreteMat: THREE.Material,
    steelDarkMat: THREE.Material,
    trackSnowMat: THREE.Material,
    grooveMat: THREE.Material,
    glassMat: THREE.Material,
    accentRedMat: THREE.Material,
    ledMat: THREE.Material
  ): void {
    const segs = 36;
    const hw = h.deckHalfW;
    const thick = h.kPoint >= 70 ? 2.4 : 1.7;

    // 1. Extruded Architectural Box-Girder Spine (Top Snow Deck + Dark Steel Underside + White Concrete Flanks)
    const deckPos: number[] = [];
    const deckIdx: number[] = [];
    const bodyPos: number[] = [];
    const bodyIdx: number[] = [];
    const railPos: number[] = [];
    const railIdx: number[] = [];
    const groovePos: number[] = [];
    const grooveIdx: number[] = [];

    const pushQuad = (posArr: number[], idxArr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      const base = posArr.length / 3;
      posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const ptsL: THREE.Vector3[] = [];
    const ptsR: THREE.Vector3[] = [];
    const botL: THREE.Vector3[] = [];
    const botR: THREE.Vector3[] = [];
    const railTopL: THREE.Vector3[] = [];
    const railTopR: THREE.Vector3[] = [];

    for (let i = 0; i <= segs; i++) {
      const s = THREE.MathUtils.lerp(-h.inrunLen, 0, i / segs);
      const y = this.evalInrunY(h, s);
      const cx = h.lipX + h.fx * s;
      const cz = h.lipZ + h.fz * s;
      ptsL.push(new THREE.Vector3(cx - h.rx * hw, y, cz - h.rz * hw));
      ptsR.push(new THREE.Vector3(cx + h.rx * hw, y, cz + h.rz * hw));
      botL.push(new THREE.Vector3(cx - h.rx * (hw + 0.35), y - thick, cz - h.rz * (hw + 0.35)));
      botR.push(new THREE.Vector3(cx + h.rx * (hw + 0.35), y - thick, cz + h.rz * (hw + 0.35)));
      railTopL.push(new THREE.Vector3(cx - h.rx * (hw + 0.06), y + 0.88, cz - h.rz * (hw + 0.06)));
      railTopR.push(new THREE.Vector3(cx + h.rx * (hw + 0.06), y + 0.88, cz + h.rz * (hw + 0.06)));
    }

    for (let i = 0; i < segs; i++) {
      // Top rideable snow/porcelain deck (upward-facing CCW!)
      pushQuad(deckPos, deckIdx, ptsL[i], ptsR[i], ptsR[i + 1], ptsL[i + 1]);
      // Side concrete walls + bottom soffit
      pushQuad(bodyPos, bodyIdx, botL[i], ptsL[i], ptsL[i + 1], botL[i + 1]);
      pushQuad(bodyPos, bodyIdx, ptsR[i], botR[i], botR[i + 1], ptsR[i + 1]);
      pushQuad(bodyPos, bodyIdx, botR[i], botL[i], botL[i + 1], botR[i + 1]);
      // Side wind-glass safety rails
      pushQuad(railPos, railIdx, ptsL[i], railTopL[i], railTopL[i + 1], ptsL[i + 1]);
      pushQuad(railPos, railIdx, railTopR[i], ptsR[i], ptsR[i + 1], railTopR[i + 1]);

      // Dual iconic porcelain ski-jumping ice tracks along center (-0.28m and +0.28m)
      for (const gx of [-0.30, 0.30]) {
        const s0 = THREE.MathUtils.lerp(-h.inrunLen, 0, i / segs);
        const s1 = THREE.MathUtils.lerp(-h.inrunLen, 0, (i + 1) / segs);
        const y0 = this.evalInrunY(h, s0) + 0.025;
        const y1 = this.evalInrunY(h, s1) + 0.025;
        const x0 = h.lipX + h.fx * s0 + h.rx * gx;
        const z0 = h.lipZ + h.fz * s0 + h.rz * gx;
        const x1 = h.lipX + h.fx * s1 + h.rx * gx;
        const z1 = h.lipZ + h.fz * s1 + h.rz * gx;
        const gw = 0.09;
        pushQuad(
          groovePos,
          grooveIdx,
          new THREE.Vector3(x0 - h.rx * gw, y0, z0 - h.rz * gw),
          new THREE.Vector3(x0 + h.rx * gw, y0, z0 + h.rz * gw),
          new THREE.Vector3(x1 + h.rx * gw, y1, z1 + h.rz * gw),
          new THREE.Vector3(x1 - h.rx * gw, y1, z1 - h.rz * gw)
        );
      }
    }
    // End cap at cantilevered takeoff lip (s = 0)
    pushQuad(bodyPos, bodyIdx, ptsL[segs], ptsR[segs], botR[segs], botL[segs]);

    const mkMesh = (p: number[], idx: number[], mat: THREE.Material, cast = true) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      this.group.add(m);
    };

    mkMesh(deckPos, deckIdx, trackSnowMat, true);
    mkMesh(bodyPos, bodyIdx, concreteMat, true);
    mkMesh(groovePos, grooveIdx, grooveMat, false);
    mkMesh(railPos, railIdx, glassMat, false);

    // 2. Red Takeoff Table Lip Strip right at s = 0 (unmistakable jump trigger marker!)
    const yaw = Math.atan2(h.fx, h.fz);
    const lipBar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.5, 0.35, 1.1), accentRedMat);
    lipBar.position.set(h.lipX - h.fx * 0.4, h.lipY + 0.02, h.lipZ - h.fz * 0.4);
    lipBar.rotation.y = yaw;
    this.group.add(lipBar);

    // 3. Architectural Concrete Support Piers grounded deeply (-5m) into mountain bedrock!
    const pierCount = h.kPoint >= 70 ? 4 : h.kPoint >= 37 ? 3 : 2;
    for (let p = 0; p < pierCount; p++) {
      const frac = 0.08 + (p / Math.max(1, pierCount - 1)) * 0.86;
      const s = -h.inrunLen * frac;
      const px = h.lipX + h.fx * s;
      const pz = h.lipZ + h.fz * s;
      const deckY = this.evalInrunY(h, s);
      const groundY = this.terrain.getBaseHeight(px, pz);
      const pierH = Math.max(4.0, deckY - thick * 0.5 - (groundY - 5.0));
      const pierW = h.kPoint >= 70 ? 3.8 : 2.8;
      const pierD = h.kPoint >= 70 ? 2.8 : 2.0;

      const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, pierH, pierD), concreteMat);
      pier.position.set(px, groundY - 5.0 + pierH * 0.5, pz);
      pier.rotation.y = yaw;
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.group.add(pier);
    }

    // 4. Iconic Top Start Gate House & Illuminated Canopy (offset behind startS so 3rd-person chase cam NEVER clips walls/roof!)
    const topX = h.lipX - h.fx * (h.inrunLen + 1.2);
    const topZ = h.lipZ - h.fz * (h.inrunLen + 1.2);
    const topY = this.evalInrunY(h, -h.inrunLen) + 0.8;
    const house = new THREE.Group();
    house.position.set(topX, topY, topZ);
    house.rotation.y = yaw;

    const houseW = hw * 2 + 3.2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(houseW, 0.75, 6.2), steelDarkMat);
    roof.position.set(0, 5.4, -0.4);
    roof.castShadow = true;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.12, 0.28, 6.3), accentRedMat);
    fascia.position.set(0, 4.95, -0.4);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(houseW, 5.4, 1.1), concreteMat);
    backWall.position.set(0, 2.6, -3.4);
    backWall.castShadow = true;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.3, 5.8), steelDarkMat);
    sideL.position.set(-houseW * 0.5 + 0.21, 2.6, -0.4);
    const sideR = sideL.clone();
    sideR.position.x = houseW * 0.5 - 0.21;
    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(houseW - 1.2, 0.22, 0.22), ledMat);
    glowStrip.position.set(0, 4.82, 2.75);

    house.add(roof, fascia, backWall, sideL, sideR, glowStrip);
    this.group.add(house);

    // 5. Signature Multi-Tier Olympic Judges' Tower cleanly set in the median between K95 and K70 (zero piste/chairlift overlap!)
    if (h.kPoint >= 90) {
      const jDist = h.kPoint * 0.48;
      const jx = h.lipX + h.fx * jDist + h.rx * 20.5;
      const jz = h.lipZ + h.fz * jDist + h.rz * 20.5;
      const jy = this.terrain.getBaseHeight(jx, jz);
      const jTower = new THREE.Group();
      jTower.position.set(jx, jy - 2.5, jz);
      jTower.rotation.y = yaw - Math.PI * 0.5;
      const jShaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 16.5, 3.8), concreteMat);
      jShaft.position.set(0, 8.25, 0);
      jShaft.castShadow = true;
      const jLowerDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 4.8), steelDarkMat);
      jLowerDeck.position.set(0, 14.8, 0.3);
      jLowerDeck.castShadow = true;
      const jCab = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.6, 5.2), steelDarkMat);
      jCab.position.set(0, 18.2, 0.5);
      jCab.castShadow = true;
      const jRedBand = new THREE.Mesh(new THREE.BoxGeometry(8.15, 0.35, 5.35), accentRedMat);
      jRedBand.position.set(0, 19.9, 0.5);
      const jGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.0, 5.35), glassMat);
      jGlass.position.set(0, 18.3, 0.5);
      jTower.add(jShaft, jLowerDeck, jCab, jRedBand, jGlass);
      this.group.add(jTower);

      // 6. Authentic 720yun (`step_38_shot_3.png`) Stepped Snow Retaining Terraces along K95 right flank,
      //    Concrete Chute Retaining Walls, & Outrun Base Utility/Green Shelter Buildings!
      const retainMat = new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.88 });
      const terraceSnowMat = new THREE.MeshStandardMaterial({ color: 0xedf2f9, roughness: 0.90 });
      for (let stepIdx = 0; stepIdx < 7; stepIdx++) {
        const sDist = 18 + stepIdx * 17;
        const latOff = -17.5 - stepIdx * 1.1;
        const tx = h.lipX + h.fx * sDist + h.rx * latOff;
        const tz = h.lipZ + h.fz * sDist + h.rz * latOff;
        const ty = this.terrain.getBaseHeight(tx, tz);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.4, 15.5), terraceSnowMat);
        bench.position.set(tx, ty + 0.6, tz);
        bench.rotation.y = yaw;
        bench.receiveShadow = true;
        this.group.add(bench);
      }
      // Concrete/timber retaining divider wall along landing chute shoulder
      for (let wIdx = 0; wIdx < 6; wIdx++) {
        const sDist = 20 + wIdx * 18;
        const wx = h.lipX + h.fx * sDist + h.rx * 13.8;
        const wz = h.lipZ + h.fz * sDist + h.rz * 13.8;
        const wy = this.terrain.getBaseHeight(wx, wz);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 17.5), retainMat);
        wall.position.set(wx, wy + 1.2, wz);
        wall.rotation.y = yaw;
        wall.castShadow = true;
        this.group.add(wall);
      }
      // Outrun lower-left white boxy timing building + green elongated shelter (`step_38_shot_3.png` bottom-left!)
      const outS = h.hillSize + 52;
      const ux = h.lipX + h.fx * outS + h.rx * 32;
      const uz = h.lipZ + h.fz * outS + h.rz * 32;
      const uy = this.terrain.getBaseHeight(ux, uz);
      const utilBox = new THREE.Mesh(
        new THREE.BoxGeometry(14.0, 5.4, 10.5),
        new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.72 })
      );
      utilBox.position.set(ux, uy + 2.2, uz);
      utilBox.rotation.y = yaw;
      utilBox.castShadow = true;
      const greenShelter = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 3.2, 19.5),
        new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.76 })
      );
      greenShelter.position.set(ux - h.rx * 11, uy + 1.3, uz - h.rz * 11);
      greenShelter.rotation.y = yaw;
      greenShelter.castShadow = true;
      this.group.add(utilBox, greenShelter);
    }
  }

  /** Paint FIS Competition Landing-Hill Lines directly onto the groomed snow (Blue P-line, Red K-Point, Red HS-Line!) */
  private buildLandingDistanceLines(h: SkiJumpHill, tr: TrailData): void {
    const halfW = Math.min(13.5, tr.width * 0.52);
    const lines: { dist: number; color: number; width: number }[] = [
      { dist: Math.round(h.kPoint * 0.65), color: 0x1e80e0, width: 0.65 }, // Blue P-Line (landing zone entry)
      { dist: h.kPoint, color: 0xe63b2e, width: 1.15 },                     // Bold Red K-Point Line!
      { dist: h.hillSize, color: 0xb91c1c, width: 0.85 },                   // Red Hill Size (HS) Line!
    ];
    // Add transverse spruce-bough visual reference strips every 15m on big hills
    for (let d = 25; d < h.hillSize + 20; d += 15) {
      if (Math.abs(d - h.kPoint) > 6 && Math.abs(d - h.hillSize) > 5) {
        lines.push({ dist: d, color: 0x2d5a3c, width: 0.32 });
      }
    }

    for (const ln of lines) {
      const segs = 14;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const lat = THREE.MathUtils.lerp(-halfW, halfW, i / segs);
        for (const ds of [-ln.width * 0.5, ln.width * 0.5]) {
          const s = ln.dist + ds;
          const wx = h.lipX + h.fx * s + h.rx * lat;
          const wz = h.lipZ + h.fz * s + h.rz * lat;
          const wy = this.terrain.getBaseHeight(wx, wz) + 0.08;
          pos.push(wx, wy, wz);
        }
        if (i < segs) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({
        color: ln.color,
        transparent: true,
        opacity: ln.color === 0x2d5a3c ? 0.55 : 0.88,
        forceSinglePass:true,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      this.group.add(new THREE.Mesh(g, mat));

      // Pair of crisp red K-Point distance poles on left & right borders of the K-Point line!
      if (ln.dist === h.kPoint) {
        const poleMat = new THREE.MeshStandardMaterial({ color: 0xe63b2e, roughness: 0.35 });
        const poleGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8);
        for (const side of [-1, 1]) {
          const px = h.lipX + h.fx * ln.dist + h.rx * (halfW + 0.8) * side;
          const pz = h.lipZ + h.fz * ln.dist + h.rz * (halfW + 0.8) * side;
          const py = this.terrain.getBaseHeight(px, pz);
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.set(px, py + 1.8, pz);
          pole.castShadow = true;
          this.group.add(pole);
        }
      }
    }
  }

  public setNightFactor(nightFactor: number): void {
    if (this.ledMat) {
      this.ledMat.color.setHex(nightFactor > 0.45 ? 0xfff8e2 : 0xd8e0eb);
    }
  }
}
