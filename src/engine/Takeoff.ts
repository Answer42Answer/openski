import { MathUtils, type Vector3 } from 'three';
import type { SkiJumpHill } from './SkiJumpSystem';
import type { KickerFeature } from './TerrainParkSystem';
import type { TerrainField } from './TerrainField';
import { G } from './CarveModel';

const { clamp } = MathUtils;

/** Infer an achievable V-style lift at nominal speed from the hill profile.
 * A late push, braking in the chute and wind still affect flight distance. */
export function hillLift(terrain: TerrainField, h: SkiJumpHill) {
  const run = h.kPoint*.85;
  const drop = h.lipY-terrain.getHeight(h.lipX+run*h.fx,h.lipZ+run*h.fz);
  const t = run/h.targetSpeedMs;
  return clamp(G-2*(drop + (h.targetSpeedMs*h.lipTan+.55)*t)/(t*t),1.75,3.85);
}

/** Shape the push at the lip using the real knuckle and landing grade.
 * Solve the ballistic equation once at takeoff. Bound the leg impulse,
 * then let the flight integrator determine the actual landing. */
export function kickerPop(ground: TerrainField, k: KickerFeature, p: Vector3, v: Vector3,
                          slopeVy: number, impulse: number, dt: number) {
  const forward = v.x*k.fx+v.z*k.fz;
  if (forward<6 || k.kind==='roller') return slopeVy + .65*impulse;
  const s = (p.x-k.cx)*k.fx + (p.z-k.cz)*k.fz;
  // A tick straddling the breakover spends only its remainder airborne.
  // Carry the rider along the ramp to the crest before releasing pressure.
  const toLip = clamp(-s/forward,0,dt);
  const x = p.x+v.x*toLip, z = p.z+v.z*toLip;
  const y = ground.getHeight(x,z);
  const run = k.tableLen + k.landingLen*clamp(.20+.023*(forward-10)+.064*impulse,.16,.72) - s - forward*toLip;
  const time = run/forward;
  const height = ground.getHeight(x+v.x*time,z+v.z*time)-y;
  const vy = height/time + G*time*.5;
  const t = k.tableLen/forward;
  const knuckle = ground.getHeight(x+v.x*t,z+v.z*t)-y;
  const clear = knuckle/t + G*t*.5 + .16;
  const release = clamp(Math.max(clear,vy),-7,Math.max(5.3,slopeVy+1.6)+.62*impulse);
  p.y = y - release*toLip;
  return release;
}
