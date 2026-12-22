import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CollisionWorld } from './CollisionWorld';
import type { NetColor, NetSection, NetVertex, ResortFacilityPlan } from './FacilityRules';
import { StaticVisibility } from './StaticVisibility';
import type { TerrainField } from './TerrainField';
import { patchMaterialWithTerrainLight } from './TerrainLighting';

export interface NetRenderContext {
  group: THREE.Group;
  staticBatches: StaticVisibility[];
  terrain: Pick<TerrainField, 'getBaseHeight'>;
  collisions: CollisionWorld;
  mobilePerf: boolean;
}

const NET_HEX: Record<NetColor, number> = {
  red: 0xdc2a1a,
  blue: 0x186cd8,
  orange: 0xe84816,
};

function paintVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Analytical anti-aliased alpine safety-net material:
 * - Crisp diamond mesh up close (8 cm B-net, 11 cm A-net, 6.5 cm C-net) with 10 mm reinforced border ropes
 * - Exact box-filtered strand coverage via `fwidth` so mid/far distances converge cleanly with zero moire
 * - Wind-packed snow frosting along the lower edge + smooth distance fade before `StaticVisibility` cutoff
 * - Joins the scene's baked macro terrain light (`patchMaterialWithTerrainLight`)
 */
export function createAnalyticalNetMaterial(fadeStartM: number, fadeEndM: number, keySuffix: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    roughness: 0.62,
    metalness: 0.04,
  });

  const fadeUniform = { value: new THREE.Vector2(fadeStartM, fadeEndM) };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNetFadeRange = fadeUniform;

    const vertDecl = /* glsl */ `
attribute vec3 aNetSpec;
varying vec2 vNetUv;
varying vec3 vNetSpec;
`;
    shader.vertexShader =
      vertDecl +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vNetUv = uv;
        vNetSpec = aNetSpec;`
      );

    const fragDecl = /* glsl */ `
uniform vec2 uNetFadeRange;
varying vec2 vNetUv;
varying vec3 vNetSpec;

float netStripeCov(float x, float w, float fw) {
  float f = max(fw, 1e-4);
  float a = x - 0.5 * f;
  float b = x + 0.5 * f;
  float ia = floor(a) * w + min(fract(a), w);
  float ib = floor(b) * w + min(fract(b), w);
  float exact = clamp((ib - ia) / f, 0.0, 1.0);
  return mix(exact, w, smoothstep(0.65, 1.45, f));
}
`;
    shader.fragmentShader =
      fragDecl +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float netH = max(0.5, vNetSpec.x);
          float pitch = max(0.03, vNetSpec.y);
          float duty = vNetSpec.z;
          float sM = vNetUv.x;
          float yN = vNetUv.y;
          float yM = yN * netH;

          float invCell = 0.70710678 / pitch;
          float uDiag = (sM + yM) * invCell;
          float vDiag = (sM - yM) * invCell;
          float fwU = length(vec2(dFdx(uDiag), dFdy(uDiag)));
          float fwV = length(vec2(dFdx(vDiag), dFdy(vDiag)));

          float cu = netStripeCov(uDiag, duty, fwU);
          float cv = netStripeCov(vDiag, duty, fwV);
          float meshCov = cu + cv - cu * cv;

          float fwMax = max(fwU, fwV);
          float farBlend = smoothstep(0.45, 1.5, fwMax);
          float farAlpha = clamp(duty * 3.15, 0.28, 0.44);
          float bodyAlpha = mix(meshCov, farAlpha, farBlend * 0.85);

          float knot = cu * cv * (1.0 - farBlend);
          diffuseColor.rgb *= (1.0 - 0.14 * knot);

          float fwY = max(fwidth(yM), 0.002);
          float topRope = 1.0 - smoothstep(0.024, 0.024 + fwY * 1.15, netH - yM);
          float botRope = 1.0 - smoothstep(0.020, 0.020 + fwY * 1.15, yM);
          float ropeMask = max(topRope, botRope);
          float trimLine = 1.0 - smoothstep(0.007, 0.007 + fwY, min(netH - yM, yM));
          vec3 ropeCol = mix(diffuseColor.rgb * 0.92, vec3(0.04, 0.05, 0.07), trimLine * 0.48);

          float driftH = 0.13 + 0.065 * sin(sM * 0.47) + 0.032 * cos(sM * 1.43);
          float snowFoot = (1.0 - smoothstep(0.0, driftH, yM)) * (0.72 + 0.28 * sin(sM * 2.9));

          float netAlpha = max(bodyAlpha, ropeMask * 0.95);
          vec3 col = mix(diffuseColor.rgb, ropeCol, ropeMask);
          col = mix(col, vec3(0.76, 0.83, 0.91), clamp(snowFoot * 0.78, 0.0, 0.82));

          float viewD = length(vViewPosition);
          float distFade = 1.0 - smoothstep(uNetFadeRange.x, uNetFadeRange.y, viewD);
          diffuseColor.rgb = col;
          diffuseColor.a = netAlpha * distFade;
        }`
      );
  };

  mat.customProgramCacheKey = () => `analytical-alpine-net-${keySuffix}`;
  return patchMaterialWithTerrainLight(mat);
}

interface RibbonBuffers {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  spec: number[];
  idx: number[];
  vertCount: number;
}

function makeRibbonBuffers(): RibbonBuffers {
  return { pos: [], norm: [], uv: [], col: [], spec: [], idx: [], vertCount: 0 };
}

function finalizeRibbonMesh(
  buf: RibbonBuffers,
  mat: THREE.Material,
  cellSize: number,
  rangeM: number,
  ctx: NetRenderContext
): boolean {
  if (buf.vertCount === 0 || buf.idx.length === 0) return false;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setAttribute('aNetSpec', new THREE.Float32BufferAttribute(buf.spec, 3));
  geo.setIndex(buf.idx);
  // The webbing gives way where the rider loads it.
  ctx.collisions.net.patch(mat);
  const mesh = new THREE.Mesh(geo, mat);
  // Poles & heavy posts cast crisp ground shadows; keeping fine net ribbons shadow-free avoids dot-shimmer and saves GPU shadow pass time
  mesh.castShadow = false;
  mesh.receiveShadow = !ctx.mobilePerf;
  mesh.userData.noAO = true;
  ctx.staticBatches.push(new StaticVisibility(mesh, cellSize, rangeM));
  ctx.group.add(mesh);
  return true;
}

/**
 * Simplify a drawn net polyline into soft collision segments matching the drawn net to <= 5 cm
 * while keeping segment counts lean for both `CollisionWorld` and `VisorView`.
 */
function addSimplifiedFenceCollision(pts: readonly NetVertex[], collisions: CollisionWorld): void {
  const n = pts.length;
  if (n < 2) return;
  let anchor = 0;
  while (anchor < n - 1) {
    let far = anchor + 1;
    while (far + 1 < n) {
      const cand = far + 1;
      const ax = pts[anchor].x;
      const az = pts[anchor].z;
      const bx = pts[cand].x;
      const bz = pts[cand].z;
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen > 7.5) break;
      const invLen = 1 / Math.max(1e-5, segLen);
      const dx = (bx - ax) * invLen;
      const dz = (bz - az) * invLen;
      let maxDev = 0;
      for (let m = anchor + 1; m < cand; m++) {
        const px = pts[m].x - ax;
        const pz = pts[m].z - az;
        const cross = Math.abs(px * dz - pz * dx);
        if (cross > maxDev) maxDev = cross;
      }
      if (maxDev > 0.05) break;
      far = cand;
    }
    collisions.addFenceSegment(pts[anchor].x, pts[anchor].z, pts[far].x, pts[far].z);
    anchor = far;
  }
}

interface PoleInstanceSpec {
  x: number;
  y: number;
  z: number;
  leanX: number;
  leanZ: number;
  heightM: number;
  scaleY: number;
  scaleR: number;
  color: THREE.Color;
}

/**
 * Builds all A-net, B-net, and C-net ribbons, wind-packed snow foot berms, leaning polycarbonate poles,
 * heavy A-net steel posts (with lower orange pad sleeves), and matching soft fence collisions in <= 5 draw calls.
 */
export function buildSafetyNets(plan: ResortFacilityPlan, ctx: NetRenderContext): number {
  let drawCalls = 0;
  const bcBuf = makeRibbonBuffers();
  const aBuf = makeRibbonBuffers();
  const bermPos: number[] = [];
  const bermNorm: number[] = [];
  const bermIdx: number[] = [];
  let bermVerts = 0;

  const polyPoles: PoleInstanceSpec[] = [];
  const aPostsUnpadded: { x: number; y: number; z: number; leanX: number; leanZ: number; hx: number; hz: number; heightM: number }[] = [];
  const aPostsPadded: { x: number; y: number; z: number; leanX: number; leanZ: number; hx: number; hz: number; heightM: number }[] = [];

  const colorRed = new THREE.Color(NET_HEX.red);
  const colorBlue = new THREE.Color(NET_HEX.blue);
  const colorOrange = new THREE.Color(NET_HEX.orange);
  const colorTensionEnd = new THREE.Color(0x1b212a);
  const colorOf = (c: NetColor) => (c === 'blue' ? colorBlue : c === 'orange' ? colorOrange : colorRed);

  const subdivisions = ctx.mobilePerf ? 1 : 2;
  const hw = plan.fencingProfile.hardware;

  const appendSection = (sec: NetSection, includeSnowBerm: boolean) => {
    const pts = sec.points;
    if (pts.length < 2) return;
    const isANet = sec.kind === 'A';
    const isCNet = sec.kind === 'C';
    const buf = isANet ? aBuf : bcBuf;
    const c = colorOf(sec.color);
    const duty = isANet ? 0.135 : isCNet ? 0.13 : 0.115;
    const baySagAmp = isANet ? 0.065 : isCNet ? 0.032 : 0.048;
    const macroSagAmp = isANet ? 0.055 : isCNet ? 0.025 : 0.036;
    const totalSecLen = Math.max(2.0, sec.length);

    // Collect poles / posts
    const aPostHasPad = isANet && sec.protectedByBNet === false && sec.paddedPosts === true;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (isANet) {
        const rec = {
          x: p.poleX,
          y: p.poleY,
          z: p.poleZ,
          leanX: p.leanX,
          leanZ: p.leanZ,
          hx: p.hx,
          hz: p.hz,
          heightM: sec.heightM,
        };
        if (aPostHasPad) aPostsPadded.push(rec);
        else aPostsUnpadded.push(rec);
      } else {
        const isEnd = i === 0 || i === pts.length - 1;
        polyPoles.push({
          x: p.poleX,
          y: p.poleY,
          z: p.poleZ,
          leanX: p.leanX,
          leanZ: p.leanZ,
          heightM: sec.heightM,
          scaleY: isCNet ? sec.heightM / Math.max(1.5, hw.bNetHeightM) : 1.0,
          scaleR: isCNet ? 0.82 : 1.0,
          color: isEnd && !isCNet ? colorTensionEnd : c,
        });
      }
    }

    // Build ribbon geometry with realistic bay sag, bottom gap (2–5 cm), and leaned pole tops
    let accDist = 0;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const segLen = Math.max(0.05, Math.hypot(dx, dz));

      for (let j = i === 1 ? 0 : 1; j <= subdivisions; j++) {
        const f = j / subdivisions;
        const localBayBow = 4 * f * (1 - f);
        const sHere = accDist + segLen * f;
        const secProg = THREE.MathUtils.clamp(sHere / totalSecLen, 0, 1);
        const macroBow = 4 * secProg * (1 - secProg);

        const bx = p.x + dx * f;
        const bz = p.z + dz * f;
        const hx = p.hx + (q.hx - p.hx) * f;
        const hz = p.hz + (q.hz - p.hz) * f;
        const hLen = Math.hypot(hx, hz) || 1;
        const nx = hx / hLen;
        const nz = hz / hLen;

        const leanX = p.leanX + (q.leanX - p.leanX) * f;
        const leanZ = p.leanZ + (q.leanZ - p.leanZ) * f;
        const groundY = ctx.terrain.getBaseHeight(bx, bz);

        // Bottom rope obeys GB/T 43701-2024 2–5 cm snow clearance; top rope stays >= 2.0 m on B-net
        const bottomY = groundY + sec.bottomGapM;
        const sag = localBayBow * baySagAmp + macroBow * macroSagAmp;
        const topY = groundY + sec.heightM - sag;
        const windBelly = (localBayBow * 0.024 + macroBow * 0.028) * Math.sin(bx * 0.37 + bz * 0.29);

        const tx = bx + leanX + nx * windBelly;
        const tz = bz + leanZ + nz * windBelly;

        // A load-bearing band at chest height lets the web cup around
        // the rider independently of the anchored foot and top rope.
        const vIdx = buf.vertCount;
        for(let row=0;row<3;row++){
          const v=row===2?1:row===1?Math.min(.68,1/sec.heightM):0;
          buf.pos.push(bx+(tx-bx)*v,bottomY+(topY-bottomY)*v,bz+(tz-bz)*v);
          buf.norm.push(-nx,.06,-nz);
          buf.uv.push(sHere,v);
          buf.col.push(c.r,c.g,c.b);
          buf.spec.push(sec.heightM,sec.meshPitchM,duty);
          if(row && (j>0 || i>1)){
            const r=vIdx+row;
            buf.idx.push(r-4,r-1,r-3,r-3,r-1,r);
          }
        }
        buf.vertCount+=3;
      }

      accDist += segLen;
    }

    // Wind-packed snow drift berm banking smoothly along the foot of B-nets and A-nets (3-vertex cross section)
    if (includeSnowBerm && !ctx.mobilePerf && pts.length >= 2) {
      const startVert = bermVerts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const endTaper = i === 0 || i === pts.length - 1 ? 0 : i === 1 || i === pts.length - 2 ? 0.65 : 1.0;
        const driftH = (0.14 + 0.06 * Math.sin(p.x * 0.31 + p.z * 0.27)) * endTaper;

        const inX = p.x - p.hx * 0.44;
        const inZ = p.z - p.hz * 0.44;
        const outX = p.x + p.hx * 0.40;
        const outZ = p.z + p.hz * 0.40;

        const inY = ctx.terrain.getBaseHeight(inX, inZ) - 0.035;
        const midY = ctx.terrain.getBaseHeight(p.x, p.z) + (endTaper > 0 ? driftH : -0.035);
        const outY = ctx.terrain.getBaseHeight(outX, outZ) - 0.035;

        bermPos.push(inX, inY, inZ, p.x, midY, p.z, outX, outY, outZ);
        bermNorm.push(-p.hx * 0.32, 0.947, -p.hz * 0.32, 0, 1, 0, p.hx * 0.32, 0.947, p.hz * 0.32);
        if (i > 0) {
          const r0 = startVert + (i - 1) * 3;
          const r1 = startVert + i * 3;
          // Left (run-facing) slope quad + right (hazard-facing) slope quad
          bermIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
          bermIdx.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
        }
        bermVerts += 3;
      }
    }

    // Soft collision matching the drawn net
    addSimplifiedFenceCollision(pts, ctx.collisions);
  };

  for (const net of plan.nets) {
    for (const sec of net.sections) appendSection(sec, true);
    for (const aSec of net.secondRow) appendSection(aSec, true);
  }
  for (const cn of plan.cNets) {
    for (const sec of cn.sections) appendSection(sec, false);
  }

  // Draw call 1: B-net & C-net analytical anti-aliased ribbons (red, orange & blue in one batch!)
  const bcRange = ctx.mobilePerf ? 360 : 580;
  const bcMat = createAnalyticalNetMaterial(bcRange * 0.72, bcRange, ctx.mobilePerf ? 'bc-m' : 'bc-d');
  if (finalizeRibbonMesh(bcBuf, bcMat, 96, bcRange, ctx)) drawCalls++;

  // Draw call 2: A-net drop-off catch ribbons (taller 3.2 m heavy mesh behind B-net)
  const aRange = ctx.mobilePerf ? 400 : 680;
  const aMat = createAnalyticalNetMaterial(aRange * 0.74, aRange, ctx.mobilePerf ? 'a-m' : 'a-d');
  if (finalizeRibbonMesh(aBuf, aMat, 112, aRange, ctx)) drawCalls++;

  // Draw call 3: Wind-packed snow berm along net foot
  if (bermVerts > 0 && bermIdx.length > 0) {
    const bermGeo = new THREE.BufferGeometry();
    bermGeo.setAttribute('position', new THREE.Float32BufferAttribute(bermPos, 3));
    bermGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bermNorm, 3));
    bermGeo.setIndex(bermIdx);
    const bermMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.78, metalness: 0.0 })
    );
    const bermMesh = new THREE.Mesh(bermGeo, bermMat);
    bermMesh.castShadow = false;
    bermMesh.receiveShadow = true;
    bermMesh.userData.noAO = true;
    ctx.staticBatches.push(new StaticVisibility(bermMesh, 84, 190));
    ctx.group.add(bermMesh);
    drawCalls++;
  }

  // Draw call 4: 3.0 m x 35 mm leaning polycarbonate B-net & C-net poles
  if (polyPoles.length > 0) {
    const r = hw.bNetPoleDiameterM * 0.5;
    const poleGeo = new THREE.CylinderGeometry(r, r * 1.05, 3.0, 5);
    // 0.84 m buried in snow, 2.16 m standing above snow
    poleGeo.translate(0, 0.66, 0);
    const poleMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.14 })
    );
    const inst = new THREE.InstancedMesh(poleGeo, poleMat, polyPoles.length);
    ctx.collisions.net.patch(poleMat,true);
    if (!ctx.mobilePerf) {
      inst.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      ctx.collisions.net.patch(inst.customDepthMaterial,true);
    }
    inst.castShadow = !ctx.mobilePerf;
    inst.receiveShadow = !ctx.mobilePerf;

    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < polyPoles.length; i++) {
      const p = polyPoles[i];
      dir.set(p.leanX, p.heightM, p.leanZ).normalize();
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.scale.set(p.scaleR, p.scaleY, p.scaleR);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, p.color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    ctx.staticBatches.push(new StaticVisibility(inst, 80, ctx.mobilePerf ? 190 : 340));
    ctx.group.add(inst);
    drawCalls++;
  }

  // Draw call 5: Slender, near-vertical evenly-aligned A-net steel posts (NO pads when a B-net stands in front;
  // slim run-facing pad ONLY when an A-net post is directly exposed to the run without a B-net in front)
  const emitAPostBatch = (
    list: typeof aPostsUnpadded,
    withRunSidePad: boolean
  ) => {
    if (list.length === 0) return;
    const postR = hw.aNetPostDiameterM * 0.5;
    const postH = hw.aNetHeightM + 0.14;
    const parts: THREE.BufferGeometry[] = [
      // Galvanized steel post (-0.55 m buried to +3.34 m above snow)
      paintVertexColor(
        new THREE.CylinderGeometry(postR, postR * 1.04, postH + 0.55, 6).translate(0, (postH - 0.55) * 0.5, 0),
        0x5a6878
      ),
      // Compact top cable-sheave cap
      paintVertexColor(
        new THREE.CylinderGeometry(postR * 1.32, postR * 1.32, 0.11, 6).translate(0, postH - 0.08, 0),
        0x222934
      ),
      // Compact mid tension-cable eye collar
      paintVertexColor(
        new THREE.CylinderGeometry(postR * 1.24, postR * 1.24, 0.06, 6).translate(0, postH * 0.52, 0),
        0x222934
      ),
    ];

    if (withRunSidePad) {
      // Half-cylinder run-facing crash pad strictly on the run side (-Z in local frame where +Z is outward hazard),
      // never bloating the untouched hazard side behind the post!
      parts.push(
        paintVertexColor(
          new THREE.CylinderGeometry(postR + 0.065, postR + 0.072, 1.75, 6, 1, false, Math.PI * 0.5, Math.PI).translate(
            0,
            0.90,
            -0.015
          ),
          0xf05212
        ),
        paintVertexColor(
          new THREE.CylinderGeometry(postR + 0.074, postR + 0.074, 0.05, 6, 1, false, Math.PI * 0.5, Math.PI).translate(
            0,
            0.46,
            -0.015
          ),
          0x18181b
        ),
        paintVertexColor(
          new THREE.CylinderGeometry(postR + 0.072, postR + 0.072, 0.05, 6, 1, false, Math.PI * 0.5, Math.PI).translate(
            0,
            1.48,
            -0.015
          ),
          0x18181b
        )
      );
    }

    const aPostGeo = mergeGeometries(parts);
    const aPostMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.36 })
    );
    const aInst = new THREE.InstancedMesh(aPostGeo, aPostMat, list.length);
    aInst.castShadow = !ctx.mobilePerf;
    aInst.receiveShadow = !ctx.mobilePerf;

    const dummy = new THREE.Object3D();
    const tiltQ = new THREE.Quaternion();
    const yawQ = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const yaw = Math.atan2(p.hx, p.hz);
      // Keep A-net posts near-vertical & evenly aligned (clamped <= 1.5 deg outward rake)
      const leanAngle = Math.min(0.026, Math.atan2(Math.hypot(p.leanX, p.leanZ), p.heightM));
      yawQ.setFromAxisAngle(yAxis, yaw);
      tiltQ.setFromAxisAngle(xAxis, leanAngle);
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(yawQ).multiply(tiltQ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      aInst.setMatrixAt(i, dummy.matrix);
    }
    aInst.instanceMatrix.needsUpdate = true;
    ctx.staticBatches.push(new StaticVisibility(aInst, 100, ctx.mobilePerf ? 260 : 440));
    ctx.group.add(aInst);
    drawCalls++;
  };

  emitAPostBatch(aPostsUnpadded, false);
  emitAPostBatch(aPostsPadded, true);

  return drawCalls;
}
