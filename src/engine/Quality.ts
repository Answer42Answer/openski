export const QUALITY_LABELS = {
  auto: '自动',
  low: '流畅',
  medium: '均衡',
  high: '高清',
  ultra: '极致',
} as const;

export type QualityMode = keyof typeof QUALITY_LABELS;
type Tier = Exclude<QualityMode, 'auto'>;
const tiers: Tier[] = ['low', 'medium', 'high', 'ultra'];
const storageKey = 'openski.quality.v1';

export function loadQuality(): QualityMode {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && Object.hasOwn(QUALITY_LABELS, saved)) return saved as QualityMode;
  } catch { /* Storage may be disabled in embedded browsers. */ }
  return 'auto';
}

export function saveQuality(mode: QualityMode) {
  try { localStorage.setItem(storageKey, mode); } catch { /* Session-only setting. */ }
}

/** Frame pacing is sampled separately from the simulation's clamped timestep. */
export class QualityController {
  private index = 2;
  private frames = 0;
  private duration = 0;
  private slowWindows = 0;
  private fastWindows = 0;
  private cooldown = 2;
  private readonly initial: number;
  public mode: QualityMode = 'auto';
  public fps = 0;

  constructor(private mobile: boolean, cores: number, memoryGiB?: number) {
    this.initial = (cores > 0 && cores <= 4) || (memoryGiB && memoryGiB <= 4) ? 1 : 2;
    this.select(loadQuality());
  }

  select(mode: QualityMode) {
    this.mode = mode;
    this.index = mode === 'auto' ? this.initial : tiers.indexOf(mode);
    this.reset(2);
  }

  private reset(cooldown: number) {
    this.cooldown = cooldown;
    this.frames = this.duration = this.slowWindows = this.fastWindows = 0;
  }

  /** Require sustained load for downgrade and a much longer recovery. Ignore tab resumes & isolated spikes. */
  sample(seconds: number): boolean {
    if (seconds <= 0 || seconds > .12) return false;
    const cooling = this.cooldown > 0;
    if (cooling) this.cooldown -= seconds;
    this.frames++;
    this.duration += seconds;
    if (this.duration < 1) return false;
    const average = this.duration / this.frames;
    this.frames = this.duration = 0;
    this.fps = Math.round(1 / average);
    if (this.mode !== 'auto' || cooling) return false;
    this.slowWindows = average > .022 ? this.slowWindows + 1 : 0;
    this.fastWindows = average < .0175 ? this.fastWindows + 1 : 0;
    if (this.slowWindows >= 3 && this.index > 0) {
      this.index--;
      this.reset(4);
      return true;
    }
    if (this.fastWindows >= 10 && this.index < this.initial) {
      this.index++;
      this.reset(4);
      return true;
    }
    return false;
  }

  get tier() { return tiers[this.index]; }
  get distance() { return [.55, .78, 1, 1.48][this.index]; }
  get shadowSize() { return (this.mobile ? [1024, 1536, 2048, 2048] : [1024, 2048, 4096, 4096])[this.index]; }
  get ao() { return !this.mobile && this.index > 0; }
  get aoScale() { return this.index === 1 ? .35 : .5; }

  pixelRatio(w: number, h: number, native: number) {
    const ratio = (this.mobile ? [1, 1.4, 1.85, 2] : [1, 1.2, 1.5, 2])[this.index];
    // Cap physical pixels too, including high-DPI tablets in split view.
    const pixels = (this.mobile ? [.65, 1, 1.45, 2.1] : [1.2, 1.9, 3, 5])[this.index] * 1e6;
    return Math.min(native, ratio, Math.sqrt(pixels / (w*h)));
  }
}
