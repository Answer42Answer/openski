import { MathUtils } from 'three';

// Width is a half-width in metres. The track mesh resolves the thin cut,
// the coarser terrain texture stores compression on the same centreline.
export function skidSpread(slip: number) {
  return MathUtils.smoothstep(slip,.105,.48);
}

export function cutOffset(ski: boolean, edge: number) {
  const bank = Math.min(1,Math.abs(edge))*1.06;
  return Math.sign(edge)*(ski ? .059 : .131)*Math.cos(bank)*MathUtils.smoothstep(bank,0,.19);
}

export function cutWidth(ski: boolean, edge: number, shear: number, pow: number) {
  const bank = Math.min(1,Math.abs(edge));
  const base = ski ? .046 : .096;
  // The displaced powder trench has its own contact width.
  const steel = (ski ? .007 : .011) + (1-bank)*.012;
  const groove = MathUtils.lerp(base,steel,MathUtils.smoothstep(bank,0,.42));
  // Inferred steel groove, 34–75 mm across on a set edge. Ease out
  // to the full footprint of the base on release.
  const bite=(ski ? .017 : .019)+.013*(1-bank);
  const prepared=MathUtils.lerp(base,bite,MathUtils.smoothstep(bank,.13,.53));
  const skid=ski ? MathUtils.lerp(.235,.155,pow) : .32;
  return MathUtils.lerp(MathUtils.lerp(prepared,groove,pow),skid,shear)*(1+.75*pow);
}
