/**
 * Detects phones and tablets that benefit from OpenSki's mobile WebGL performance tier
 * (direct rendering without multi-pass MSAA HalfFloat PostFX, 1024px shadow map,
 * DPR cap, and reduced triangle/tree/particle budgets) while preserving full desktop quality.
 */
export function isMobilePerformanceTier(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger/i.test(ua);
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = navigator.maxTouchPoints || 0;
  const shortSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  return isMobileUa || (coarsePointer && touchPoints > 0) || (touchPoints > 0 && shortSide <= 920);
}
