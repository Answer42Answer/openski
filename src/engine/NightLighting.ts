import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CollisionWorld } from './CollisionWorld';
import type { FloodlightMastPlacement } from './FacilityRules';
import { MastShadows } from './MastShadows';
import { MastDetail, mastRadius, paddedMast } from './PaddedMast';
import { StaticVisibility } from './StaticVisibility';
import type { TerrainField } from './TerrainField';
import { patchMaterialWithTerrainLight } from './TerrainLighting';

function createLightConeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(255, 248, 224, 0.46)');
  g.addColorStop(0.28, 'rgba(255, 236, 195, 0.20)');
  g.addColorStop(0.75, 'rgba(255, 224, 170, 0.05)');
  g.addColorStop(1.0, 'rgba(255, 215, 160, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const ILLUM_CELL = 96;

/**
 * Instanced, distance-LOD and shadow-culled 14 m alpine night-skiing floodlight masts.
 * Emits zero meshes, zero draw calls, and zero collisions on resorts without sourced night lighting.
 */
export class NightLightingSystem {
  public readonly mastCount: number;
  public mastShadows?: MastShadows;
  public mastDetail?: MastDetail;
  public nightConeMat: THREE.MeshBasicMaterial | null = null;
  public nightHeadMat: THREE.MeshStandardMaterial | null = null;

  /** Flat numeric cell map (`cx * 65536 + cz` -> `[x0, z0, x1, z1, ...]`) for zero-allocation queries */
  private readonly mastCells = new Map<number, Float32Array>();

  constructor(
    group: THREE.Group,
    nightLightsGroup: THREE.Group,
    staticBatches: StaticVisibility[],
    terrain: Pick<TerrainField, 'getBaseHeight'>,
    collisions: CollisionWorld,
    masts: readonly FloodlightMastPlacement[],
    mobilePerf = false
  ) {
    this.mastCount = masts.length;
    if (masts.length === 0) return;

    const { geometry: poleGeo, material: standMat } = paddedMast();
    patchMaterialWithTerrainLight(standMat);
    const poleMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ color: 0x2b3646, roughness: 0.48, metalness: 0.72 })
    );

    const headGeo = mergeGeometries([
      new THREE.BoxGeometry(2.27, 0.095, 0.13).translate(0, -0.34, 0),
      new THREE.BoxGeometry(0.21, 0.51, 0.22).translate(0, -0.38, -0.12),
      ...[-1, 1].flatMap((side) => [
        new THREE.BoxGeometry(0.96, 0.6, 0.39).translate(side * 0.52, 0, 0.05),
        new THREE.BoxGeometry(1.02, 0.064, 0.58).translate(side * 0.52, 0.316, 0.114),
        new THREE.BoxGeometry(0.13, 0.52, 0.12).translate(side * 1.041, -0.106, 0),
        new THREE.BoxGeometry(0.49, 0.34, 0.2).translate(side * 0.52, 0, -0.214),
        new THREE.CylinderGeometry(0.078, 0.078, 0.27, 6, 1, true)
          .rotateZ(Math.PI * 0.5)
          .translate(side * 1.006, 0, 0.014),
      ]),
    ]);

    const face = new THREE.BoxGeometry(0.84, 0.48, 0.045);
    face.translate(0, 0, 0.285);
    const headMat = patchMaterialWithTerrainLight(
      new THREE.MeshStandardMaterial({ color: 0xd6e1e7, emissive: 0xfff3d7, emissiveIntensity: 0 })
    );
    this.nightHeadMat = headMat;

    const coneGeo = new THREE.ConeGeometry(9.5, 19.0, mobilePerf ? 8 : 12, 1, true);
    coneGeo.translate(0, -9.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff0cc,
      map: createLightConeTexture(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.nightConeMat = coneMat;

    const poleTransforms: THREE.Matrix4[] = [];
    const headTransforms: THREE.Matrix4[] = [];
    const coneTransforms: THREE.Matrix4[] = [];
    const bulbPositions: number[] = [];
    const tempCells = new Map<number, number[]>();
    const dummy = new THREE.Object3D();

    for (let i = 0; i < masts.length; i++) {
      const m = masts[i];
      const py = terrain.getBaseHeight(m.x, m.z);
      collisions.addCircle(m.x, m.z, mastRadius, 'pylon');

      dummy.position.set(m.x, py - 0.3, m.z);
      dummy.rotation.set(0, m.inwardYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleTransforms.push(dummy.matrix.clone());

      dummy.position.set(m.x, py + 14.3, m.z);
      dummy.rotation.set(0.68, m.inwardYaw, 0, 'YXZ');
      dummy.updateMatrix();
      headTransforms.push(dummy.matrix.clone());

      dummy.position.set(m.x, py + 14.1, m.z);
      dummy.rotation.set(-0.76, m.inwardYaw, 0, 'YXZ');
      dummy.updateMatrix();
      coneTransforms.push(dummy.matrix.clone());

      bulbPositions.push(m.x, py + 14.3, m.z);

      const key = Math.floor(m.x / ILLUM_CELL) * 65536 + Math.floor(m.z / ILLUM_CELL);
      const list = tempCells.get(key);
      if (list) list.push(m.x, m.z);
      else tempCells.set(key, [m.x, m.z]);
    }

    for (const [k, coords] of tempCells.entries()) {
      this.mastCells.set(k, Float32Array.from(coords));
    }

    this.mastDetail = new MastDetail(group, poleTransforms, headTransforms, poleGeo, standMat, headGeo, poleMat);
    const lamps = new THREE.InstancedMesh(face, headMat, headTransforms.length * 2);
    const matrix = new THREE.Matrix4();
    const cInst = new THREE.InstancedMesh(coneGeo, coneMat, coneTransforms.length);
    for (let i = 0; i < poleTransforms.length; i++) {
      lamps.setMatrixAt(i * 2, matrix.makeTranslation(-0.52, 0, 0).premultiply(headTransforms[i]));
      lamps.setMatrixAt(i * 2 + 1, matrix.makeTranslation(0.52, 0, 0).premultiply(headTransforms[i]));
      cInst.setMatrixAt(i, coneTransforms[i]);
    }
    lamps.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;

    this.mastShadows = new MastShadows(terrain, bulbPositions);
    group.add(lamps, this.mastShadows.mesh);
    staticBatches.push(new StaticVisibility(lamps, 120, mobilePerf ? 540 : 980));
    nightLightsGroup.add(cInst);

    if (!mobilePerf) {
      // One emitter just in front of each tilted reflector. A source
      // at the mast centre is hidden by its own housing at most angles.
      const positions = new Float32Array(lamps.count * 3);
      const axes = new Float32Array(positions.length);
      const v = new THREE.Vector3();
      for (let i = 0; i < lamps.count; i++) {
        lamps.getMatrixAt(i, matrix);
        v.set(0, 0, .34).applyMatrix4(matrix).toArray(positions, i * 3);
        v.set(0, 0, 1).transformDirection(matrix).toArray(axes, i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('lampAxis', new THREE.BufferAttribute(axes, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xfff5db,
        size: 5.2,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mat.onBeforeCompile = shader => {
        const varying = 'varying float vBeam;\n';
        shader.vertexShader = varying+'attribute vec3 lampAxis;\n'+shader.vertexShader.replace(
          '#include <project_vertex>', `#include <project_vertex>
          float facing=dot(mat3(modelViewMatrix)*lampAxis,normalize(-mvPosition.xyz));
          vBeam=smoothstep(.015,.65,facing);
          if(vBeam==0.)gl_Position=vec4(2.,2.,2.,1.);`);
        shader.fragmentShader = varying+shader.fragmentShader.replace(
          '#include <map_particle_fragment>', `
          vec2 ray=gl_PointCoord*2.-1.;
          float r2=dot(ray,ray);
          float tail=max(0.,1.-r2);
          diffuseColor.a*=vBeam*tail*tail*(.26/(1.+16.*r2)+.74*exp2(-103.*r2));`);
      };
      nightLightsGroup.add(new THREE.Points(geo, mat));
    }
  }

  /**
   * Zero-allocation local night floodlight illumination factor (0.08 unlit moonlight floor .. 1.0 under floodlights).
   */
  public illuminationAt(x: number, z: number): number {
    if (this.mastCount === 0) return 0.08;
    const cx = Math.floor(x / ILLUM_CELL);
    const cz = Math.floor(z / ILLUM_CELL);
    let minD2 = Infinity;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const arr = this.mastCells.get((cx + ox) * 65536 + (cz + oz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 2) {
          const dx = arr[i] - x;
          const dz = arr[i + 1] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD2) minD2 = d2;
        }
      }
    }
    if (minD2 > 92 * 92) return 0.08;
    const d = Math.sqrt(minD2);
    return 0.08 + 0.92 * (1 - THREE.MathUtils.smoothstep(d, 38, 92));
  }
}
