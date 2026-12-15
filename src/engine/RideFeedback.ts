import type { SkiTelemetry } from '../types';

const key = 'openski.touch.feedback';
export function vibrationAvailable() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0;
}
export function vibrationEnabled() {
  try { return vibrationAvailable() && localStorage.getItem(key) === 'on'; }
  catch { return false; }
}

/** Brief, edge-triggered cues. Never keep the motor running through a turn. */
export class RideFeedback {
  private enabled = vibrationEnabled();
  private cooldown = 0;
  private air = false;
  private fall = false;
  private rail = false;
  private pressure = false;

  setEnabled(value: boolean) {
    this.enabled = value && vibrationAvailable();
    try { localStorage.setItem(key, this.enabled ? 'on' : 'off'); } catch { /* session only */ }
    if (vibrationAvailable()) navigator.vibrate(this.enabled ? 11 : 0);
  }

  step(dt: number, t: SkiTelemetry, impact: number, edge: number) {
    if (!this.enabled) return;
    this.cooldown = Math.max(0,this.cooldown-dt);
    const load = Math.max(Math.abs(edge),t.brakingIntensity);
    let pulse = 0;
    if (t.wipedOut && !this.fall) pulse = 42;
    else if (!t.airborne && this.air && impact>.12) pulse = Math.round(11+24*Math.min(1,impact));
    else if (t.grinding && !this.rail) pulse = 16;
    else if (!this.pressure && load>.72 && t.speedKmh>22 && !t.airborne && !t.wipedOut) pulse = 8;
    if (load>.72 || load<.4) this.pressure = load>.72;
    this.fall = t.wipedOut;
    this.air = t.airborne;
    this.rail = t.grinding;
    if (pulse && (!this.cooldown || pulse>=28) && !document.hidden && navigator.userActivation?.hasBeenActive !== false) {
      navigator.vibrate(pulse);
      this.cooldown = .32;
    }
  }
}
