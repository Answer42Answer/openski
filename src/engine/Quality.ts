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

const distance = [.55,.78,1,1.48];
const desktopShadow = [1024,2048,4096,4096];
const mobileShadow = [1024,1536,2048,2048];

function initialTier(gl: WebGLRenderingContext | WebGL2RenderingContext | undefined,
  mobile: boolean, cores: number, memory?: number) {
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|software rasterizer|adreno.*[45]\d\d|mali-[tg]5[12]/i.test(gpu)) return 0;
  if (memory && memory <= 4) return 1;
  if (/intel.*(?:hd graphics|uhd)|adreno.*6[01]\d|mali-g5[27]/i.test(gpu)) return 1;
  if (!mobile && /apple m[1-9]|geforce (?:rtx|gtx 1[06])|radeon (?:pro|rx)/i.test(gpu)) return 2;
  return cores > 0 && cores <= 4 ? 1 : 2;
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
  private smoothed = 1/60;
  private stable = 0;
  private scale = 1;

  get sceneScale() { return this.scale; }

  constructor(private mobile: boolean, cores: number, memoryGiB?: number,
    gl?: WebGLRenderingContext | WebGL2RenderingContext) {
    this.initial = initialTier(gl, mobile, cores, memoryGiB);
    this.select(loadQuality());
  }

  select(mode: QualityMode) {
    this.mode = mode;
    this.smoothed = 1/60;
    this.stable = 0;
    this.scale = 1;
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
    // Desktop auto scales the scene viewport, never the canvas or FBO.
    // Smooth in seconds and require headroom before recovering. The
    // manual tiers stay at their advertised pixel count for benchmarks.
    if (!this.mobile && this.mode === 'auto' && !cooling) {
      const dt = Math.min(seconds,.05);
      this.smoothed += (Math.min(seconds,.04)-this.smoothed)*(1-Math.exp(-dt/.45));
      if (this.smoothed > .0186) {
        this.scale = Math.max(.67,this.scale-dt*Math.min(.19,(this.smoothed-.017)*24));
        this.stable = 0;
      } else if (this.smoothed < .01725) {
        this.stable += dt;
        if (this.stable > 2) this.scale = Math.min(1,this.scale+dt*.035);
      } else this.stable = 0;
    }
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
  get distance() { return distance[this.index]; }
  // Keep auto backing stores at their startup dimensions. Sustained
  // overload can still reduce distance and suspend AO on top of scaling.
  private get backing() { return !this.mobile && this.mode==='auto' ? this.initial : this.index; }
  get shadowSize() { return (this.mobile ? mobileShadow : desktopShadow)[this.backing]; }
  get ao() { return !this.mobile && this.index > 0; }
  get aoScale() { return this.backing === 1 ? .35 : .5; }

  pixelRatio(w: number, h: number, native: number) {
    const ratio = (this.mobile ? [1, 1.4, 1.85, 2] : [1, 1.2, 1.5, 2])[this.backing];
    // Cap physical pixels too, including high-DPI tablets in split view.
    const pixels = (this.mobile ? [.65, 1, 1.45, 2.1] : [1.2, 1.9, 3, 5])[this.backing] * 1e6;
    return Math.min(native, ratio, Math.sqrt(pixels / (w*h)));
  }
}
