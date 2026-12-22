import { MathUtils, type Vector3 } from 'three';
import type { SkiJumpHill } from './SkiJumpSystem';
import type { KickerFeature } from './TerrainParkSystem';
import type { TerrainField } from './TerrainField';
import { G } from './CarveModel';

const { clamp } = MathUtils;

/** Infer an achievable V-style lift at nominal speed from the hill profile.
 * A late push, braking in the chute and wind still affect flight distance. */
export function hillLift(terrain: Pick<TerrainField,'getHeight'>, h: SkiJumpHill) {
  const run = h.kPoint*.85;
  const drop = h.lipY-terrain.getHeight(h.lipX+run*h.fx,h.lipZ+run*h.fz);
  const t = run/h.targetSpeedMs;
  return clamp(G-2*(drop + (h.targetSpeedMs*h.lipTan+.55)*t)/(t*t),1.75,3.85);
}

/** Open the tuck gradually on a fast approach to a short park table.
 * Starting before the ramp entrance avoids having to clip speed at takeoff. */
export function approachDrag(features: KickerFeature[], p: Vector3, v: Vector3, dt: number) {
  for (let i=0;i<features.length;i++) {
    const k = features[i];
    if (k.kind!=='park_kicker') continue;
    const dx = k.cx-p.x, dz = k.cz-p.z;
    const along = dx*k.fx+dz*k.fz;
    if (along<=0 || along>=k.approachLen+6) continue;
    const lateral = Math.abs(dx*k.rx+dz*k.rz);
    const width = 1-MathUtils.smoothstep(lateral,k.width*.4,k.width*.5);
    const forward = v.x*k.fx+v.z*k.fz;
    const excess = forward-Math.sqrt(2*G*(k.tableLen+k.landingLen));
    if (excess<=0 || width<=0) continue;
    const open = width*MathUtils.smoothstep(along,0,2)*MathUtils.smoothstep(k.approachLen+6-along,0,6);
    const factor = Math.exp(-open*dt*.41*Math.tanh(excess*.55));
    v.x *= factor;
    v.z *= factor;
    break;
  }
}

/** Shape the push at the lip using the real knuckle and landing grade.
 * Solve the ballistic equation once at takeoff. Bound the leg impulse,
 * then let the flight integrator determine the actual landing. */
export function kickerPop(ground: Pick<TerrainField,'getHeight'>, k: KickerFeature, p: Vector3, v: Vector3,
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
  // A fast approach on a steep table can aim through the first few
  // centimetres of the lip. Clear the breakover as well as the knuckle.
  const first = .35/forward;
  const lip = (ground.getHeight(x+v.x*first,z+v.z*first)-y)/first + G*first*.5 + .35;
  const release = clamp(Math.max(lip,clear,vy),-7,Math.max(5.3,slopeVy+1.6)+.62*impulse);
  p.y = y - release*toLip;
  return release;
}
