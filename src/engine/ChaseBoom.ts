import { MathUtils, type Vector3 } from 'three';
import type { TerrainField } from './TerrainField';

// Ease into the clearance limits. Leave normal pursuit completely free.
function limit(value: number, low: number, high: number, margin: number) {
  const a=low+margin, b=high-margin;
  if(value<a)return a-margin*Math.tanh((a-value)/margin);
  if(value>b)return b+margin*Math.tanh((value-b)/margin);
  return value;
}

/** Intersect a fixed-length boom with the snow clearance surface. On a
 * plane of angle a, the boom rises by a + asin(height*cos(a)/radius).
 * Refit the chord at the resulting eye to follow curved terrain. */
function elevation(terrain: Pick<TerrainField,'getHeight'>, pos: Vector3, x: number, z: number,
                   radius: number, height: number, slope: number, passes: number) {
  let angle=slope+Math.asin(height*Math.cos(slope)/radius);
  for(let i=0;i<passes;i++) {
    const run=radius*Math.cos(angle);
    const snow=terrain.getHeight(pos.x+run*x,pos.z+run*z);
    slope=Math.atan2(snow-pos.y,run);
    angle=slope+Math.asin(height*Math.cos(slope)/radius);
  }
  return angle;
}

export function chaseBoom(terrain: Pick<TerrainField,'getHeight'>, pos: Vector3, eye: Vector3, aim: Vector3,
                          yaw: number, radius: number, height: number, grade: number,
                          show: number, fall: number, elevated: boolean, width=0) {
  const x=Math.sin(yaw), z=Math.cos(yaw);
  const angle=elevation(terrain,pos,x,z,radius,height,-Math.atan(grade),elevated ? 0 : 2);
  const run=radius*Math.cos(angle);
  eye.set(pos.x+x*run,pos.y+radius*Math.sin(angle),pos.z+z*run);
  // Frame the feet at 81% of the view. On flats and steeps the
  // horizon and feet compete, so ease the pitch toward the skyline.
  const lens=Math.tan(MathUtils.degToRad(27+6*width));
  const foot=angle-Math.atan(.62*lens);
  const level=Math.atan(.23*lens);
  const view=foot+.028*Math.tanh((level-foot)/.074);
  const pitch=MathUtils.lerp(view,angle-.253,show)+.055*fall;
  const span=16*Math.cos(pitch);
  aim.set(eye.x-x*span,eye.y-16*Math.sin(pitch),eye.z-z*span);
}

/** The damped eye can lag the desired arc on a convex roll or a sudden
 * stop. Move both ends of the sight line together to avoid a yaw kick. */
export function constrainBoom(terrain: Pick<TerrainField,'getHeight'>, pos: Vector3, eye: Vector3, aim: Vector3) {
  const distance=eye.distanceTo(pos);
  const floor=terrain.getHeight(eye.x,eye.z);
  const clearance=eye.y-floor;
  const radius=limit(distance,5,6.1,.08);
  const height=limit(clearance,1.20,2.32,.16);
  if(radius===distance && height===clearance)return;
  const run=Math.hypot(eye.x-pos.x,eye.z-pos.z);
  if(run<.01)return;
  const x=(eye.x-pos.x)/run, z=(eye.z-pos.z)/run;
  const angle=elevation(terrain,pos,x,z,radius,height,Math.atan2(floor-pos.y,run),2);
  aim.sub(eye);
  const reach=radius*Math.cos(angle);
  eye.set(pos.x+x*reach,pos.y+radius*Math.sin(angle),pos.z+z*reach);
  aim.add(eye);
}
