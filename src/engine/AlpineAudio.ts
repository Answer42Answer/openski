/**
 * AAA Hiss-Free Ski Resort BGM Radio + Granular Snow-Edge Friction Engine (V24):
 * - ZERO background static / wind-noise floor (eliminated continuous white/pink noise loop!)
 * - 4 curated studio-mastered CC0-1.0 BGM tracks (100% free of vinyl crackle & tape hiss) with auto-advance radio
 * - Organic granular snow-crystal edge-carve, hockey-stop spray, deep powder whoosh, park rail slide & landing thump
 */

import { assetUrl } from '../utils/assetUrl';

export type BgmTrackId = 'sunset_dreams' | 'alpine_groove' | 'horizon_daydream' | 'sunny_slope' | 'off';

export interface BgmTrackMeta {
  id: BgmTrackId;
  label: string;
  subtitle: string;
  src: string | null;
}

export const BGM_TRACKS: BgmTrackMeta[] = [
  {
    id: 'sunset_dreams',
    label: '落日橘海',
    subtitle: 'Sunset Dreams · 舒缓落日氛围',
    src: assetUrl('/audio/bgm/sunset_dreams.mp3'),
  },
  {
    id: 'alpine_groove',
    label: '雪域律动',
    subtitle: 'Alpine Groove · 轻快刻滑律动',
    src: assetUrl('/audio/bgm/alpine_groove.mp3'),
  },
  {
    id: 'horizon_daydream',
    label: '心流电音',
    subtitle: 'Horizon Daydream · 公园飞跃合成波',
    src: assetUrl('/audio/bgm/horizon_daydream.mp3'),
  },
  {
    id: 'sunny_slope',
    label: '晴雪漫游',
    subtitle: 'Sunny Slope · 晴空暖阳节拍',
    src: assetUrl('/audio/bgm/sunny_slope.mp3'),
  },
  {
    id: 'off',
    label: '关闭音乐',
    subtitle: 'Pure Snow SFX · 仅保留滑雪摩擦声',
    src: null,
  },
];

export class AlpineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private carveGain: GainNode | null = null;
  private carveFilter: BiquadFilterNode | null = null;
  private powderGain: GainNode | null = null;
  private powderFilter: BiquadFilterNode | null = null;
  private grindGain: GainNode | null = null;
  private snowBuf: AudioBuffer | null = null;

  private bgmEl: HTMLAudioElement | null = null;
  private bgmBaseVolume = 0.34;
  public currentTrackId: BgmTrackId = 'sunset_dreams';
  public muted = false;
  private started = false;
  private gestureBound = false;
  public onTrackChange?: (trackId: BgmTrackId) => void;

  constructor() {
    this.bindFirstGestureUnlock();
  }

  private bindFirstGestureUnlock(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    const handler = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('touchstart', handler, { passive: true });
    window.addEventListener('click', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
  }

  private ensureBgmElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmEl) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = false;
      el.volume = this.muted ? 0 : this.bgmBaseVolume;
      el.addEventListener('ended', () => {
        // Seamless Mountain Radio: auto-advance through the 4 musical tracks!
        if (this.currentTrackId !== 'off') {
          this.nextMusicOnly();
        }
      });
      this.bgmEl = el;
      const meta = BGM_TRACKS.find((t) => t.id === this.currentTrackId) ?? BGM_TRACKS[0];
      if (meta.src) {
        el.src = meta.src;
      }
    }
    return this.bgmEl;
  }

  public unlock(): void {
    const el = this.ensureBgmElement();
    if (el && this.currentTrackId !== 'off' && !this.muted && el.paused && el.src) {
      el.play().catch(() => {
        // Waiting for active user gesture
      });
    }

    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AC =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.46;
      this.masterGain.connect(this.ctx.destination);

      // Synthesize a 4-second HISS-FREE Organic Granular Snow-Crystal Buffer
      // (brownian snow body + soft ice-crystal micro-grains + subtle corduroy texture, zero harsh white-noise static!)
      const sr = this.ctx.sampleRate;
      const len = sr * 4;
      const buf = this.ctx.createBuffer(1, len, sr);
      const out = buf.getChannelData(0);
      let brown = 0;
      let lp1 = 0;
      let lp2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // Seamless periodic corduroy micro-rib envelope (exact integer cycles over 4.0s!)
        const ribMod =
          0.78 +
          0.14 * Math.sin(2 * Math.PI * 13 * t) +
          0.08 * Math.sin(2 * Math.PI * 29 * t + 1.1);

        const rnd = Math.random() * 2 - 1;
        brown = (brown + 0.035 * rnd) / 1.035;
        // Sparse soft snow-crystal micro-grains instead of dense white-noise static
        const grain = Math.random() < 0.18 ? (Math.random() * 2 - 1) * 0.55 : 0;
        const raw = (brown * 1.65 + grain * 0.42) * ribMod;

        // Warm 2-pole lowpass smoothing (~3.2 kHz cutoff) removes harsh high-frequency hiss
        lp1 += 0.34 * (raw - lp1);
        lp2 += 0.34 * (lp1 - lp2);
        out[i] = lp2 * 0.85;
      }
      this.snowBuf = buf;

      // 1. Groomed corduroy snow-edge carve & hockey-stop scrape channel (0.0 gain when not carving/gliding!)
      const carveSrc = this.ctx.createBufferSource();
      carveSrc.buffer = buf;
      carveSrc.loop = true;
      const carveHp = this.ctx.createBiquadFilter();
      carveHp.type = 'highpass';
      carveHp.frequency.value = 320;
      this.carveFilter = this.ctx.createBiquadFilter();
      this.carveFilter.type = 'bandpass';
      this.carveFilter.frequency.value = 1150;
      this.carveFilter.Q.value = 1.15;
      this.carveGain = this.ctx.createGain();
      this.carveGain.gain.value = 0.0;
      carveSrc.connect(carveHp).connect(this.carveFilter).connect(this.carveGain).connect(this.masterGain);
      carveSrc.start();

      // 2. Soft deep powder displacement / brake spray body channel (0.0 gain at rest!)
      const powSrc = this.ctx.createBufferSource();
      powSrc.buffer = buf;
      powSrc.loop = true;
      this.powderFilter = this.ctx.createBiquadFilter();
      this.powderFilter.type = 'bandpass';
      this.powderFilter.frequency.value = 420;
      this.powderFilter.Q.value = 0.9;
      this.powderGain = this.ctx.createGain();
      this.powderGain.gain.value = 0.0;
      powSrc.connect(this.powderFilter).connect(this.powderGain).connect(this.masterGain);
      powSrc.start();

      // 3. Metallic Park Rail / Box slide resonance channel (0.0 gain unless grinding!)
      const grindSrc = this.ctx.createBufferSource();
      grindSrc.buffer = buf;
      grindSrc.loop = true;
      const grindFilter = this.ctx.createBiquadFilter();
      grindFilter.type = 'bandpass';
      grindFilter.frequency.value = 1950;
      grindFilter.Q.value = 7.5;
      this.grindGain = this.ctx.createGain();
      this.grindGain.gain.value = 0.0;
      grindSrc.connect(grindFilter).connect(this.grindGain).connect(this.masterGain);
      grindSrc.start();

      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  public setBgmTrack(trackId: BgmTrackId): void {
    this.currentTrackId = trackId;
    const meta = BGM_TRACKS.find((t) => t.id === trackId) ?? BGM_TRACKS[0];
    const el = this.ensureBgmElement();
    if (el) {
      if (!meta.src) {
        el.pause();
        el.removeAttribute('src');
      } else {
        const targetPath = meta.src;
        if (!el.src.endsWith(targetPath)) {
          el.src = targetPath;
          el.currentTime = 0;
        }
        el.volume = this.muted ? 0 : this.bgmBaseVolume;
        if (!this.muted) {
          el.play().catch(() => {});
        }
      }
    }
    this.onTrackChange?.(trackId);
  }

  public cycleBgmTrack(): BgmTrackId {
    const idx = BGM_TRACKS.findIndex((t) => t.id === this.currentTrackId);
    const next = BGM_TRACKS[(idx + 1) % BGM_TRACKS.length];
    this.setBgmTrack(next.id);
    return next.id;
  }

  private nextMusicOnly(): void {
    const musical = BGM_TRACKS.filter((t) => t.src !== null);
    const idx = musical.findIndex((t) => t.id === this.currentTrackId);
    const next = musical[(idx + 1) % musical.length];
    this.setBgmTrack(next.id);
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.46, this.ctx.currentTime, 0.06);
    }
    if (this.bgmEl) {
      this.bgmEl.volume = m ? 0 : this.bgmBaseVolume;
      if (m) {
        this.bgmEl.pause();
      } else if (this.currentTrackId !== 'off' && this.bgmEl.src) {
        this.bgmEl.play().catch(() => {});
      }
    }
  }

  /** Crisp snow thump on big-air landing */
  public playLandingThump(intensity: number): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.snowBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.snowBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    lp.frequency.exponentialRampToValueAtTime(70, now + 0.18);
    const g = this.ctx.createGain();
    const amp = Math.min(0.62, 0.20 + intensity * 0.42);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(lp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  /** Crisp FIS slalom / finish gate timing chime */
  public playGateChime(isFinish = false): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isFinish ? 1046.5 : 880, now);
    if (isFinish) {
      osc.frequency.setValueAtTime(1318.5, now + 0.09);
    }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isFinish ? 0.34 : 0.16));
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isFinish ? 0.36 : 0.18));
  }

  public update(
    speedKmh: number,
    carveIntensity: number,
    brakeIntensity: number,
    airborne: boolean,
    skiActive: boolean,
    offPiste = false,
    grinding = false
  ): void {
    if (
      !this.started ||
      !this.ctx ||
      !this.carveGain ||
      !this.carveFilter ||
      !this.powderGain ||
      !this.powderFilter ||
      !this.grindGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    // 100% SILENT SFX FLOOR when in Overview, Preview, Gondola, Airborne, or Stationary (< 3.2 km/h)!
    if (!skiActive || speedKmh < 3.2) {
      this.carveGain.gain.setTargetAtTime(0.0, now, 0.06);
      this.powderGain.gain.setTargetAtTime(0.0, now, 0.06);
      this.grindGain.gain.setTargetAtTime(0.0, now, 0.05);
      return;
    }

    if (airborne && !grinding) {
      this.carveGain.gain.setTargetAtTime(0.0, now, 0.04);
      this.powderGain.gain.setTargetAtTime(0.0, now, 0.04);
      this.grindGain.gain.setTargetAtTime(0.0, now, 0.04);
      return;
    }

    const sNorm = Math.min(1.0, Math.max(0, (speedKmh - 3.2) / 68));
    // Straight flat-base glide stays ultra-subtle (0.035 max) so there is NEVER a constant static hiss;
    // carving an edge ([A/D]) or braking ([S]) brings out crisp tactile snow-edge scrape!
    const activeEdge = Math.min(1.0, carveIntensity * 0.72 + brakeIntensity * 1.15);
    const baseGlide = sNorm * 0.045;
    const dynamicScrape = sNorm * activeEdge * 0.44;

    const groomedShare = offPiste ? 0.22 : 1.0;
    const powderShare = offPiste ? 0.95 : 0.22 + brakeIntensity * 0.45;

    const targetCarve = grinding ? 0.0 : (baseGlide + dynamicScrape) * groomedShare;
    const targetPowder = grinding ? 0.0 : (baseGlide * 0.6 + dynamicScrape * 0.85) * powderShare;

    this.carveGain.gain.setTargetAtTime(targetCarve, now, 0.045);
    this.carveFilter.frequency.setTargetAtTime(920 + carveIntensity * 720 + brakeIntensity * 1150, now, 0.05);

    this.powderGain.gain.setTargetAtTime(targetPowder, now, 0.055);
    this.powderFilter.frequency.setTargetAtTime(offPiste ? 360 + sNorm * 180 : 440 + brakeIntensity * 260, now, 0.06);

    this.grindGain.gain.setTargetAtTime(grinding ? 0.36 * Math.max(0.35, sNorm) : 0.0, now, 0.03);
  }

  public dispose(): void {
    if (this.bgmEl) {
      this.bgmEl.pause();
      this.bgmEl.removeAttribute('src');
      this.bgmEl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
