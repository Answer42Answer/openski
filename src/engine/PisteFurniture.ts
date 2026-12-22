import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LiftData, TrailData } from '../types';
import { DIFFICULTY_INFO } from '../types';
import type { CollisionWorld } from './CollisionWorld';
import type {
  EdgePolePlacement,
  MapBoardPlacement,
  NetSection,
  ResortFacilityPlan,
  StartArchPlacement,
} from './FacilityRules';
import { modelParts } from './SceneDetail';
import { StaticVisibility } from './StaticVisibility';
import type { TerrainField } from './TerrainField';
import { patchMaterialWithTerrainLight } from './TerrainLighting';

export interface PisteFurnitureContext {
  group: THREE.Group;
  staticBatches: StaticVisibility[];
  terrain: Pick<TerrainField, 'getBaseHeight'>;
  collisions: CollisionWorld;
  snowCannonEmitters: THREE.Vector3[];
  cannonScene: THREE.Group;
  trails: TrailData[];
  lifts: LiftData[];
  litByLabel?: string;
  mobilePerf: boolean;
}

/**
 * Procedural 2 m alpine B-net texture (~60 mm diamond mesh, reinforced top/bottom binding cords,
 * and windblown powder dusting along the snow-contact toe).
 */
function createSafetyNetTexture(colorHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colorHex;
  ctx.globalAlpha = 0.022;
  ctx.fillRect(0, 8, c.width, c.height - 8);

  const knot = (i: number, j: number): [number, number] => {
    const phase = (i * Math.PI) / 32;
    const tension = Math.sin(j * 0.13);
    return [
      i * 12 + 2.8 * Math.sin(3 * phase + 0.22 * j) + tension * 2.3 * Math.sin(11 * phase - j),
      8 + 10.2 * j + tension * (3.1 * Math.sin(phase * 6 + 0.41 * j) + 1.7 * Math.cos(phase * 13 - j * 0.32)),
    ];
  };

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const sign of [1, -1]) {
    for (let i = -26; i < 92; i += 2) {
      ctx.beginPath();
      for (let j = 0; j < 25; j++) {
        const [x, y] = knot(i + sign * j, j);
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x - 2.1, y - 2.2, 4.2, 4.4);
      }
      ctx.globalAlpha = sign === 1 ? 0.92 : 0.76;
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 2.25 + 0.28 * Math.sin(i * 2.61);
      ctx.stroke();
    }
  }

  for (const y of [5, 241]) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, y, 768, y === 5 ? 11 : 7);
    ctx.fillStyle = '#1e242d';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, y === 5 ? y : y + 4, 768, 3);
    ctx.fillStyle = '#ffd598';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, y + 2, 768, 1.5);
  }

  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 768; i++) {
    const phase = (i * Math.PI) / 384;
    const drift = 22 + 11 * Math.cos(phase * 2) + 5 * Math.sin(phase * 9) + 3.5 * Math.cos(phase * 31);
    const gradient = ctx.createLinearGradient(0, 256 - drift, 0, 256);
    gradient.addColorStop(0, 'rgba(226,235,245,0)');
    gradient.addColorStop(1, 'rgba(226,235,245,0.95)');
    ctx.fillStyle = gradient;
    ctx.globalAlpha = 1;
    ctx.fillRect(i, 256 - drift, 1, drift);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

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

function setQuadAtlasUv(
  geo: THREE.BufferGeometry,
  u0: number,
  v0: number,
  u1: number,
  v1: number
): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  return geo;
}

/**
 * Builds all instanced and spatially-culled slope facilities in <= 10 draw calls:
 * - B-net sections (2 m high, 15–20 m sections overlapping 0.5 m, sagging top cord, snow-flush bottom, staggered 2nd row)
 * - Ø 34 mm 2.5 m polycarbonate B-net poles every 2 m on the hazard side + queue lane poles
 * - Ø 45 mm 2.0 m piste edge poles coloured by difficulty with European 80 cm (right) / 30 cm (left) orange bands
 * - Single signage atlas mesh: 200 m & junction trail-name discs, merge SLOW banners, base/summit trail map boards, and <= 1 start arch sign
 * - Single structural mesh: start arch frame, map board timber/roof stands, slow banner poles, queue ribbons, and tower crash pads
 * - Instanced snow guns and paired water/air hydrants along one side of snowmaking runs
 */
export function buildPisteFurniture(plan: ResortFacilityPlan, ctx: PisteFurnitureContext): number {
  let drawCalls = 0;
  const dummy = new THREE.Object3D();

  // ---------------------------------------------------------------------------
  // 1. B-Net Ribbons (Orange & Alpine Blue) + Ø 34 mm 2.5 m Hazard-Side Poles
  // ---------------------------------------------------------------------------
  const orangeNetTex = createSafetyNetTexture('#e84518');
  const blueNetTex = createSafetyNetTexture('#1e80e0');
  const makeNetMat = (tex: THREE.CanvasTexture) =>
    patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.105,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        roughness: 0.65,
      })
    );
  const orangeNetMat = makeNetMat(orangeNetTex);
  const blueNetMat = makeNetMat(blueNetTex);

  const orangeBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };
  const blueBuf = { pos: [] as number[], uv: [] as number[], idx: [] as number[], vertCount: 0 };
  const netPoleTransforms: { x: number; y: number; z: number; color: THREE.Color }[] = [];

  const colorOrangePole = new THREE.Color(0xe84518);
  const colorBluePole = new THREE.Color(0x1e80e0);
  const colorTensionEnd = new THREE.Color(0x1d232c);
  const subdivisions = ctx.mobilePerf ? 2 : 5;

  const appendNetSection = (sec: NetSection, isBlue: boolean) => {
    const pts = sec.points;
    if (pts.length < 2) return;
    const buf = isBlue ? blueBuf : orangeBuf;
    const poleTint = isBlue ? colorBluePole : colorOrangePole;
    const totalSecLen = Math.max(2.0, sec.length);
    let accDist = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const isEnd = i === 0 || i === pts.length - 1;
      netPoleTransforms.push({
        x: p.poleX,
        y: p.poleY,
        z: p.poleZ,
        color: isEnd ? colorTensionEnd : poleTint,
      });
    }

    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const segLen = Math.max(0.05, Math.hypot(dx, dz));

      for (let j = i === 1 ? 0 : 1; j <= subdivisions; j++) {
        const f = j / subdivisions;
        const localBayBow = 4 * f * (1 - f); // Sag between 2 m poles (~6.5 cm)
        const secProgress = THREE.MathUtils.clamp((accDist + segLen * f) / totalSecLen, 0, 1);
        const macroSecBow = 4 * secProgress * (1 - secProgress); // Macro section catenary sag (~9 cm)

        const x = p.x + dx * f;
        const z = p.z + dz * f;
        const groundY = ctx.terrain.getBaseHeight(x, z);

        // Bottom edge touches snow continuously; top cord stands 2.0 m high at poles and sags between supports
        const bottomY = groundY - 0.014 + localBayBow * 0.016;
        const sag = localBayBow * (0.068 + 0.016 * Math.sin(x * 0.9 + z * 0.5)) + macroSecBow * 0.088;
        const topY = groundY + 1.99 - sag;
        const windDrift = (localBayBow * 0.032 + macroSecBow * 0.045) * Math.sin(x * 0.43 + z * 0.37);

        const u = (accDist + segLen * f) / 4.2;
        const vIdx = buf.vertCount;
        buf.pos.push(x, bottomY, z, x + p.hx * windDrift, topY, z + p.hz * windDrift);
        buf.uv.push(u, 0, u + 0.014 * localBayBow, 1);
        if (j > 0 || i > 1) {
          buf.idx.push(vIdx - 2, vIdx, vIdx - 1, vIdx - 1, vIdx, vIdx + 1);
        }
        buf.vertCount += 2;
      }

      accDist += segLen;
      ctx.collisions.addFenceSegment(p.x, p.z, q.x, q.z);
    }
  };

  for (const net of plan.nets) {
    const isBlue = net.color === 'blue';
    for (const sec of net.sections) appendNetSection(sec, isBlue);
    for (const sec2 of net.secondRow) appendNetSection(sec2, isBlue);
  }

  // Queue corral posts also share the Ø 34 mm polycarbonate pole batch
  for (const ql of plan.queueLanes) {
    const qColor = ql.color === 'orange' ? colorOrangePole : colorBluePole;
    for (const line of ql.barriers) {
      for (let i = 0; i < line.length; i++) {
        netPoleTransforms.push({ x: line[i].x, y: line[i].y, z: line[i].z, color: qColor });
        if (i > 0) {
          ctx.collisions.addFenceSegment(line[i - 1].x, line[i - 1].z, line[i].x, line[i].z);
        }
      }
    }
  }

  for (const [buf, mat] of [
    [orangeBuf, orangeNetMat],
    [blueBuf, blueNetMat],
  ] as const) {
    if (buf.vertCount === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    geo.setIndex(buf.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !ctx.mobilePerf;
    if (!ctx.mobilePerf) {
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: mat.map,
        alphaTest: 0.64,
        side: THREE.DoubleSide,
      });
    }
    ctx.collisions.net.patch(mat);
    if (mesh.customDepthMaterial) ctx.collisions.net.patch(mesh.customDepthMaterial);
    mesh.receiveShadow = !ctx.mobilePerf;
    mesh.userData.noAO = true;
    ctx.staticBatches.push(new StaticVisibility(mesh, 126, ctx.mobilePerf ? 560 : 880));
    ctx.group.add(mesh);
    drawCalls++;
  }

  // 2.5 m polycarbonate poles Ø 34 mm (0.45 m buried in snow, 2.05 m above snow)
  if (netPoleTransforms.length > 0) {
    const bPoleGeo = new THREE.CylinderGeometry(0.017, 0.0175, 2.5, 6);
    bPoleGeo.translate(0, 0.8, 0); // [-0.45 m, +2.05 m]
    const bPoleMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.14 })
    );
    const inst = new THREE.InstancedMesh(bPoleGeo, bPoleMat, netPoleTransforms.length);
    inst.castShadow = !ctx.mobilePerf;
    inst.receiveShadow = !ctx.mobilePerf;
    for (let i = 0; i < netPoleTransforms.length; i++) {
      const p = netPoleTransforms[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0.012 * Math.sin(i * 19.7), 0, 0.016 * Math.cos(i * 11.3));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, p.color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    ctx.staticBatches.push(new StaticVisibility(inst, 96, ctx.mobilePerf ? 340 : 540));
    ctx.group.add(inst);
    drawCalls++;
  }

  // ---------------------------------------------------------------------------
  // 2. Piste Edge Marker Poles (Ø 45 mm <= 50 mm, 2.0 m above snow, difficulty colour
  //    + European orange band: 80 cm on right side, 30 cm on left side)
  // ---------------------------------------------------------------------------
  if (plan.edgePoles.length > 0) {
    const edgeGeo = new THREE.CylinderGeometry(0.022, 0.023, 2.3, 6);
    edgeGeo.translate(0, 0.85, 0); // [-0.30 m buried, +2.00 m above snow]
    const edgeMat = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.08 });
    edgeMat.onBeforeCompile = (shader) => {
      // Encode side (+1 right => rotation 0 => m[0].x > 0 => 80 cm orange band [1.20..2.00 m];
      // -1 left => rotation PI => m[0].x < 0 => 30 cm orange band [1.70..2.00 m]).
      // Stored inside instanceMatrix so StaticVisibility repacking preserves side automatically!
      const decl = 'varying float vPoleY;\nvarying float vBandStart;\n';
      shader.vertexShader =
        decl +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPoleY = position.y;
          #ifdef USE_INSTANCING
            vBandStart = instanceMatrix[0].x >= 0.0 ? 1.20 : 1.70;
          #else
            vBandStart = 1.20;
          #endif`
        );
      shader.fragmentShader =
        decl +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float band = smoothstep(vBandStart - 0.012, vBandStart + 0.012, vPoleY);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.32, 0.07), band);`
        );
    };
    patchMaterialWithTerrainLight(edgeMat);

    const eInst = new THREE.InstancedMesh(edgeGeo, edgeMat, plan.edgePoles.length);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < plan.edgePoles.length; i++) {
      const p = plan.edgePoles[i];
      const diff = DIFFICULTY_INFO[p.difficulty] ?? DIFFICULTY_INFO.intermediate;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.side > 0 ? 0 : Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      eInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(diff.hex);
      eInst.setColorAt(i, tmpColor);
    }
    eInst.instanceMatrix.needsUpdate = true;
    if (eInst.instanceColor) eInst.instanceColor.needsUpdate = true;
    ctx.staticBatches.push(new StaticVisibility(eInst, 96, ctx.mobilePerf ? 280 : 460));
    ctx.group.add(eInst);
    drawCalls++;
  }

  // ---------------------------------------------------------------------------
  // 3. Unified Resort Signage Atlas + Unified Structural Frames & Crash Pads
  // ---------------------------------------------------------------------------
  const signPanels: THREE.BufferGeometry[] = [];
  const structParts: THREE.BufferGeometry[] = [];

  const atlasMesh = buildSignageAndStructures(
    plan,
    ctx,
    signPanels,
    structParts
  );
  if (atlasMesh) {
    ctx.staticBatches.push(new StaticVisibility(atlasMesh, 112, ctx.mobilePerf ? 440 : 760));
    ctx.group.add(atlasMesh);
    drawCalls++;
  }

  if (structParts.length > 0) {
    const structMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.24 })
    );
    const structMesh = new THREE.Mesh(mergeGeometries(structParts, false), structMat);
    structMesh.castShadow = !ctx.mobilePerf;
    structMesh.receiveShadow = true;
    ctx.staticBatches.push(new StaticVisibility(structMesh, 120, ctx.mobilePerf ? 460 : 780));
    ctx.group.add(structMesh);
    drawCalls++;
  }

  // ---------------------------------------------------------------------------
  // 4. Snowmaking Guns & Paired Hydrants Along One Consistent Side
  // ---------------------------------------------------------------------------
  if (plan.snowGuns.length > 0) {
    const cannonPrimitives = modelParts(ctx.cannonScene);
    const cannonMatrices: THREE.Matrix4[] = [];
    const hydrantMatrices: THREE.Matrix4[] = [];

    for (const sg of plan.snowGuns) {
      dummy.position.set(sg.x, sg.y, sg.z);
      dummy.rotation.set(0, sg.yaw, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      cannonMatrices.push(dummy.matrix.clone());
      ctx.collisions.addCircle(sg.x, sg.z, 0.95, 'cannon');
      ctx.snowCannonEmitters.push(new THREE.Vector3(sg.x, sg.y + 3.8, sg.z));

      dummy.position.set(sg.hydrantX, sg.hydrantY, sg.hydrantZ);
      dummy.rotation.set(0, sg.hydrantYaw, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      hydrantMatrices.push(dummy.matrix.clone());
      ctx.collisions.addCircle(sg.hydrantX, sg.hydrantZ, 0.32, 'cannon');
    }

    for (const prim of cannonPrimitives) {
      if (Array.isArray(prim.mat)) prim.mat.forEach((m) => patchMaterialWithTerrainLight(m));
      else patchMaterialWithTerrainLight(prim.mat);
      const inst = new THREE.InstancedMesh(prim.geo, prim.mat, cannonMatrices.length);
      inst.castShadow = !ctx.mobilePerf;
      for (let i = 0; i < cannonMatrices.length; i++) inst.setMatrixAt(i, cannonMatrices[i]);
      inst.instanceMatrix.needsUpdate = true;
      ctx.staticBatches.push(new StaticVisibility(inst, 108, ctx.mobilePerf ? 520 : 1040));
      ctx.group.add(inst);
      drawCalls++;
    }

    // Insulated alpine snowmaking hydrant (blue padded riser sleeve + galvanized valve head + red wheel)
    const hydrantGeo = mergeGeometries([
      paintVertexColor(new THREE.CylinderGeometry(0.105, 0.115, 0.92, 8).translate(0, 0.42, 0), 0x1d6fd6),
      paintVertexColor(new THREE.CylinderGeometry(0.048, 0.048, 0.38, 6).translate(0, 1.04, 0), 0x94a3b8),
      paintVertexColor(
        new THREE.CylinderGeometry(0.036, 0.036, 0.24, 6).rotateX(Math.PI * 0.38).translate(0, 1.1, 0.1),
        0xcbd5e1
      ),
      paintVertexColor(new THREE.CylinderGeometry(0.095, 0.095, 0.028, 8).translate(0, 1.24, 0), 0xdc2626),
    ]);
    const hydrantMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.32 })
    );
    const hInst = new THREE.InstancedMesh(hydrantGeo, hydrantMat, hydrantMatrices.length);
    hInst.castShadow = !ctx.mobilePerf;
    for (let i = 0; i < hydrantMatrices.length; i++) hInst.setMatrixAt(i, hydrantMatrices[i]);
    hInst.instanceMatrix.needsUpdate = true;
    ctx.staticBatches.push(new StaticVisibility(hInst, 108, ctx.mobilePerf ? 340 : 620));
    ctx.group.add(hInst);
    drawCalls++;
  }

  return drawCalls;
}

function buildSignageAndStructures(
  plan: ResortFacilityPlan,
  ctx: PisteFurnitureContext,
  signPanels: THREE.BufferGeometry[],
  structParts: THREE.BufferGeometry[]
): THREE.Mesh | null {
  const scale = ctx.mobilePerf ? 0.5 : 1;
  const W = 2048 * scale;
  const H = 1024 * scale;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#11151d';
  g.fillRect(0, 0, W, H);

  // Canvas Y=0 is top (V=1 in Three.js flipY=true default)
  const uvRect = (px: number, py: number, pw: number, ph: number): [number, number, number, number] => [
    (px + 2) / W,
    1 - (py + ph - 2) / H,
    (px + pw - 2) / W,
    1 - (py + 2) / H,
  ];

  // 1) Top Half Left (0..1024, 0..384): Up to 24 Trail-Name / Number Discs (128x128 each -> 8x3 grid)
  const discSlot = new Map<string, [number, number, number, number]>();
  const discPoles: EdgePolePlacement[] = plan.edgePoles.filter((p) => Boolean(p.discLabel));
  let nextSlot = 0;
  for (const dp of discPoles) {
    const key = `${dp.difficulty}:${dp.discLabel}`;
    if (discSlot.has(key) || nextSlot >= 24) continue;
    const col = nextSlot % 8;
    const row = Math.floor(nextSlot / 8);
    const cell = 128 * scale;
    const x0 = col * cell;
    const y0 = row * cell;
    const info = DIFFICULTY_INFO[dp.difficulty] ?? DIFFICULTY_INFO.intermediate;

    g.fillStyle = info.color;
    g.fillRect(x0, y0, cell, cell);
    g.strokeStyle = '#f8fafc';
    g.lineWidth = 7 * scale;
    g.beginPath();
    g.arc(x0 + cell * 0.5, y0 + cell * 0.5, cell * 0.42, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ffffff';
    const label = dp.discLabel!;
    const fontPx = Math.round((label.length <= 2 ? 48 : label.length === 3 ? 38 : 30) * scale);
    g.font = `900 ${fontPx}px system-ui, "PingFang SC", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x0 + cell * 0.5, y0 + cell * 0.52);

    discSlot.set(key, uvRect(x0, y0, cell, cell));
    nextSlot++;
  }

  // 2) Top Half Right (1024..1536, 0..384): Merge SLOW Banner
  {
    const sx = 1024 * scale;
    const sy = 0;
    const sw = 512 * scale;
    const sh = 384 * scale;
    g.fillStyle = '#facc15';
    g.fillRect(sx, sy, sw, sh);
    g.strokeStyle = '#111827';
    g.lineWidth = 16 * scale;
    g.strokeRect(sx + 12 * scale, sy + 12 * scale, sw - 24 * scale, sh - 24 * scale);
    g.beginPath();
    g.moveTo(sx + sw * 0.5, sy + 38 * scale);
    g.lineTo(sx + sw * 0.62, sy + 132 * scale);
    g.lineTo(sx + sw * 0.38, sy + 132 * scale);
    g.closePath();
    g.fillStyle = '#dc2626';
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = `bold ${Math.round(56 * scale)}px system-ui`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText('!', sx + sw * 0.5, sy + 120 * scale);
    g.fillStyle = '#111827';
    g.font = `900 ${Math.round(74 * scale)}px system-ui`;
    g.fillText('SLOW', sx + sw * 0.5, sy + 224 * scale);
    g.font = `bold ${Math.round(42 * scale)}px system-ui, "PingFang SC", sans-serif`;
    g.fillText('雪道合流 · 减速慢行', sx + sw * 0.5, sy + 302 * scale);
  }
  const slowUv = uvRect(1024 * scale, 0, 512 * scale, 384 * scale);

  // 3) Middle Strip (0..1024, 384..640): Single Resort Start Arch Signboard
  const archUv = uvRect(0, 384 * scale, 1024 * scale, 256 * scale);
  if (plan.startArch) {
    const ax = 0;
    const ay = 384 * scale;
    const aw = 1024 * scale;
    const ah = 256 * scale;
    const info = DIFFICULTY_INFO[plan.startArch.difficulty] ?? DIFFICULTY_INFO.intermediate;
    g.fillStyle = '#11151d';
    g.fillRect(ax, ay, aw, ah);
    g.fillStyle = info.color;
    g.fillRect(ax, ay, 36 * scale, ah);
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 6 * scale;
    g.strokeRect(ax + 4 * scale, ay + 4 * scale, aw - 8 * scale, ah - 8 * scale);

    if (ctx.litByLabel) {
      g.font = `700 ${Math.round(22 * scale)}px monospace`;
      const badge = `★ ${ctx.litByLabel}`;
      const tw = g.measureText(badge).width;
      const bw = tw + 28 * scale;
      const bh = 38 * scale;
      const bx = ax + aw - bw - 22 * scale;
      const by = ay + 20 * scale;
      g.fillStyle = 'rgba(230,59,46,0.92)';
      g.fillRect(bx, by, bw, bh);
      g.fillStyle = '#ffffff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(badge, bx + 14 * scale, by + bh * 0.5);
    }

    g.fillStyle = '#f8fafc';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(74 * scale)}px system-ui, "PingFang SC", sans-serif`;
    g.fillText(plan.startArch.trailName, ax + 68 * scale, ay + 104 * scale);
    g.fillStyle = '#cbd5e1';
    g.font = `600 ${Math.round(28 * scale)}px monospace`;
    g.fillText(`${plan.startArch.trailEn.toUpperCase()} · ${plan.startArch.statsLabel}`, ax + 68 * scale, ay + 196 * scale);
  }

  // 4) Bottom Strip (0..2048, 640..1024): Up to 4 Base/Summit Resort Trail Map Boards (512x384 each)
  const mapUvs: [number, number, number, number][] = [];
  if (plan.mapBoards.length > 0) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const tr of ctx.trails) {
      for (const p of tr.points) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[2] < minZ) minZ = p[2];
        if (p[2] > maxZ) maxZ = p[2];
      }
    }
    if (!Number.isFinite(minX)) {
      minX = -1000; maxX = 1000; minZ = -1000; maxZ = 1000;
    }
    const spanX = Math.max(200, maxX - minX);
    const spanZ = Math.max(200, maxZ - minZ);

    plan.mapBoards.slice(0, 4).forEach((mb, idx) => {
      const mx = idx * 512 * scale;
      const my = 640 * scale;
      const mw = 512 * scale;
      const mh = 384 * scale;

      // Crisp snowy alpine map background + dark header banner
      g.fillStyle = '#e6eff8';
      g.fillRect(mx, my, mw, mh);
      g.fillStyle = '#132030';
      g.fillRect(mx, my, mw, 72 * scale);
      g.fillStyle = '#f8fafc';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = `bold ${Math.round(28 * scale)}px system-ui, "PingFang SC", sans-serif`;
      g.fillText(mb.title.slice(0, 14), mx + 18 * scale, my + 28 * scale);
      g.fillStyle = '#93c5fd';
      g.font = `600 ${Math.round(16 * scale)}px monospace`;
      g.fillText(mb.subtitle, mx + 18 * scale, my + 54 * scale);

      const pad = 26 * scale;
      const plotW = mw - pad * 2;
      const plotH = mh - 86 * scale - pad;
      const toMapX = (wx: number) => mx + pad + ((wx - minX) / spanX) * plotW;
      const toMapY = (wz: number) => my + 82 * scale + ((wz - minZ) / spanZ) * plotH;

      // Draw lift lines (dashed dark slate)
      g.save();
      g.setLineDash([6 * scale, 4 * scale]);
      g.strokeStyle = '#475569';
      g.lineWidth = 2 * scale;
      for (const lf of ctx.lifts) {
        if (lf.pylons.length < 2) continue;
        g.beginPath();
        lf.pylons.forEach((p, pi) => {
          if (pi === 0) g.moveTo(toMapX(p[0]), toMapY(p[2]));
          else g.lineTo(toMapX(p[0]), toMapY(p[2]));
        });
        g.stroke();
      }
      g.restore();

      // Draw trail network coloured by difficulty
      g.lineCap = 'round';
      for (const tr of ctx.trails) {
        if (tr.points.length < 2) continue;
        const info = DIFFICULTY_INFO[tr.difficulty] ?? DIFFICULTY_INFO.intermediate;
        g.strokeStyle = info.color;
        g.lineWidth = (tr.featured ? 3.4 : 2.2) * scale;
        g.beginPath();
        for (let i = 0; i < tr.points.length; i += 3) {
          const p = tr.points[i];
          if (i === 0) g.moveTo(toMapX(p[0]), toMapY(p[2]));
          else g.lineTo(toMapX(p[0]), toMapY(p[2]));
        }
        const last = tr.points[tr.points.length - 1];
        g.lineTo(toMapX(last[0]), toMapY(last[2]));
        g.stroke();
      }

      // Red "YOU ARE HERE" locator marker
      const hx = THREE.MathUtils.clamp(toMapX(mb.x), mx + pad, mx + mw - pad);
      const hy = THREE.MathUtils.clamp(toMapY(mb.z), my + 84 * scale, my + mh - pad);
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.arc(hx, hy, 7 * scale, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5 * scale;
      g.stroke();

      mapUvs.push(uvRect(mx, my, mw, mh));
    });
  }

  // --- Emit Geometries ---
  const m4 = new THREE.Matrix4();
  const rotY = new THREE.Matrix4();

  // A) Trail-name / number discs mounted on edge poles at y = 1.56 m
  const baseDiscFront = new THREE.CircleGeometry(0.17, 10);
  const baseDiscBack = new THREE.CircleGeometry(0.17, 10).rotateY(Math.PI);
  for (const dp of discPoles) {
    const uv = discSlot.get(`${dp.difficulty}:${dp.discLabel}`);
    if (!uv) continue;
    rotY.makeRotationY(dp.yaw);
    m4.copy(rotY).setPosition(dp.x, dp.y + 1.56, dp.z);
    signPanels.push(
      setQuadAtlasUv(baseDiscFront.clone(), uv[0], uv[1], uv[2], uv[3]).applyMatrix4(m4),
      setQuadAtlasUv(baseDiscBack.clone(), uv[0], uv[1], uv[2], uv[3]).applyMatrix4(m4)
    );
  }

  // B) Slow banners at merges + twin flexible side poles
  for (const sb of plan.slowBanners) {
    rotY.makeRotationY(sb.yaw);
    m4.copy(rotY).setPosition(sb.x, sb.y, sb.z);

    const front = setQuadAtlasUv(
      new THREE.PlaneGeometry(1.38, 0.92).translate(0, 1.56, 0.015),
      slowUv[0],
      slowUv[1],
      slowUv[2],
      slowUv[3]
    ).applyMatrix4(m4);
    const back = setQuadAtlasUv(
      new THREE.PlaneGeometry(1.38, 0.92).rotateY(Math.PI).translate(0, 1.56, -0.015),
      slowUv[0],
      slowUv[1],
      slowUv[2],
      slowUv[3]
    ).applyMatrix4(m4);
    signPanels.push(front, back);

    for (const px of [-0.73, 0.73]) {
      structParts.push(
        paintVertexColor(
          new THREE.CylinderGeometry(0.022, 0.025, 2.35, 6).translate(px, 1.08, 0).applyMatrix4(m4),
          0x1e2530
        )
      );
    }
  }

  // C) Small base / summit trail map boards + timber/steel stands & snow-capped rooflets
  plan.mapBoards.slice(0, 4).forEach((mb: MapBoardPlacement, idx: number) => {
    const uv = mapUvs[idx];
    if (!uv) return;
    rotY.makeRotationY(mb.yaw);
    m4.copy(rotY).setPosition(mb.x, mb.y, mb.z);

    signPanels.push(
      setQuadAtlasUv(new THREE.PlaneGeometry(2.04, 1.24).translate(0, 1.48, 0.06), uv[0], uv[1], uv[2], uv[3]).applyMatrix4(m4),
      setQuadAtlasUv(
        new THREE.PlaneGeometry(2.04, 1.24).rotateY(Math.PI).translate(0, 1.48, -0.06),
        uv[0],
        uv[1],
        uv[2],
        uv[3]
      ).applyMatrix4(m4)
    );

    // Twin timber/steel posts, backing cabinet, and pitched snow-capped rooflet
    structParts.push(
      paintVertexColor(new THREE.BoxGeometry(2.14, 1.32, 0.1).translate(0, 1.48, 0).applyMatrix4(m4), 0x2c221e),
      paintVertexColor(new THREE.CylinderGeometry(0.065, 0.07, 2.35, 6).translate(-1.02, 1.05, 0).applyMatrix4(m4), 0x262c36),
      paintVertexColor(new THREE.CylinderGeometry(0.065, 0.07, 2.35, 6).translate(1.02, 1.05, 0).applyMatrix4(m4), 0x262c36),
      paintVertexColor(new THREE.BoxGeometry(2.46, 0.1, 0.68).translate(0, 2.22, 0).applyMatrix4(m4), 0x3b2a22),
      paintVertexColor(new THREE.BoxGeometry(2.5, 0.08, 0.72).translate(0, 2.3, 0).applyMatrix4(m4), 0xeef4fa)
    );
    ctx.collisions.addBox(`map-board-${mb.id}`, mb.x, mb.z, mb.yaw, 1.25, 0.4, mb.y + 2.38);
  });

  // D) At most ONE start arch per resort (every pillar outside PisteEdges)
  if (plan.startArch) {
    const sa: StartArchPlacement = plan.startArch;
    rotY.makeRotationY(sa.yaw);
    m4.copy(rotY).setPosition(sa.x, sa.y - 0.2, sa.z);

    if (sa.style === 'span') {
      const half = sa.spanWidth * 0.5;
      structParts.push(
        paintVertexColor(new THREE.BoxGeometry(0.42, 5.2, 0.42).translate(-half, 2.5, 0).applyMatrix4(m4), 0x161a22),
        paintVertexColor(new THREE.BoxGeometry(0.42, 5.2, 0.42).translate(half, 2.5, 0).applyMatrix4(m4), 0x161a22),
        paintVertexColor(
          new THREE.BoxGeometry(sa.spanWidth + 0.8, 0.82, 0.52).translate(0, 5.0, 0).applyMatrix4(m4),
          0x161a22
        ),
        paintVertexColor(
          new THREE.BoxGeometry(sa.spanWidth + 0.9, 0.2, 0.56).translate(0, 4.56, 0).applyMatrix4(m4),
          0xe63b2e
        )
      );
      signPanels.push(
        setQuadAtlasUv(
          new THREE.PlaneGeometry(7.2, 1.85).translate(0, 5.1, 0.29),
          archUv[0],
          archUv[1],
          archUv[2],
          archUv[3]
        ).applyMatrix4(m4),
        setQuadAtlasUv(
          new THREE.PlaneGeometry(7.2, 1.85).rotateY(Math.PI).translate(0, 5.1, -0.29),
          archUv[0],
          archUv[1],
          archUv[2],
          archUv[3]
        ).applyMatrix4(m4)
      );
    } else {
      // Shoulder-mounted twin-column cantilevered portal (zero pillars inside run)
      const p0 = sa.pillars[0];
      const p1 = sa.pillars[1];
      const dx = p0.x - p1.x;
      const dz = p0.z - p1.z;
      const armYaw = Math.atan2(dx, dz);
      const armM = new THREE.Matrix4().makeRotationY(armYaw).setPosition(p1.x, Math.min(p0.y, p1.y) - 0.2, p1.z);
      const colSep = Math.hypot(dx, dz);

      structParts.push(
        paintVertexColor(new THREE.BoxGeometry(0.36, 5.1, 0.36).translate(0, 2.5, 0).applyMatrix4(armM), 0x161a22),
        paintVertexColor(new THREE.BoxGeometry(0.36, 5.1, 0.36).translate(0, 2.5, colSep).applyMatrix4(armM), 0x161a22),
        paintVertexColor(new THREE.BoxGeometry(0.42, 0.62, 5.2).translate(0, 4.85, 2.3).applyMatrix4(armM), 0x161a22),
        paintVertexColor(new THREE.BoxGeometry(0.46, 0.16, 5.25).translate(0, 4.5, 2.3).applyMatrix4(armM), 0xe63b2e)
      );
      signPanels.push(
        setQuadAtlasUv(
          new THREE.PlaneGeometry(4.1, 1.15).rotateY(Math.PI * 0.5).translate(0.24, 4.88, 2.55),
          archUv[0],
          archUv[1],
          archUv[2],
          archUv[3]
        ).applyMatrix4(armM),
        setQuadAtlasUv(
          new THREE.PlaneGeometry(4.1, 1.15).rotateY(-Math.PI * 0.5).translate(-0.24, 4.88, 2.55),
          archUv[0],
          archUv[1],
          archUv[2],
          archUv[3]
        ).applyMatrix4(armM)
      );
    }

    for (const pil of sa.pillars) {
      ctx.collisions.addCircle(pil.x, pil.z, 0.35, 'pylon');
    }
  }

  // E) Lift queue lane corral divider ribbons
  for (const ql of plan.queueLanes) {
    const hex = ql.color === 'orange' ? 0xe84518 : 0x1e80e0;
    for (const line of ql.barriers) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1];
        const b = line[i];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.2) continue;
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const qm = new THREE.Matrix4()
          .makeRotationY(yaw)
          .setPosition((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + 0.92, (a.z + b.z) * 0.5);
        structParts.push(paintVertexColor(new THREE.BoxGeometry(0.03, 0.24, len).applyMatrix4(qm), hex));
      }
    }
  }

  // F) Tower crash pads (octagonal safety-orange vinyl foam mattresses with dark Velcro straps)
  for (const tp of plan.towerPads) {
    rotY.makeRotationY(tp.yaw);
    m4.copy(rotY).setPosition(tp.x, tp.y, tp.z);
    structParts.push(
      paintVertexColor(new THREE.CylinderGeometry(1.03, 1.08, 2.24, 8).translate(0, 1.1, 0).applyMatrix4(m4), 0xea580c),
      paintVertexColor(new THREE.CylinderGeometry(1.06, 1.06, 0.09, 8).translate(0, 0.52, 0).applyMatrix4(m4), 0x18181b),
      paintVertexColor(new THREE.CylinderGeometry(1.05, 1.05, 0.09, 8).translate(0, 1.72, 0).applyMatrix4(m4), 0x18181b)
    );
  }

  if (signPanels.length === 0) return null;

  const atlasTex = new THREE.CanvasTexture(canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  const signMat = patchMaterialWithTerrainLight(
    new THREE.MeshStandardMaterial({
      map: atlasTex,
      roughness: 0.45,
      metalness: 0.08,
    })
  );
  const signMesh = new THREE.Mesh(mergeGeometries(signPanels, false), signMat);
  signMesh.castShadow = !ctx.mobilePerf;
  signMesh.receiveShadow = true;
  return signMesh;
}
