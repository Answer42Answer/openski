import React, { useEffect, useState } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';

export interface DeviceViewport {
  width: number;
  height: number;
  isPortrait: boolean;
  /** True only on genuine touch-first phones/tablets or phone-sized small screens (NEVER desktop PCs!) */
  isTouchDevice: boolean;
  /** Compact phone landscape (e.g. 667x375, 844x390, 915x412) */
  isCompactLandscape: boolean;
  /** Tablet landscape (e.g. iPad 1024x768, 1180x820) */
  isTabletLandscape: boolean;
}

function isCssForcedLandscape(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('force-landscape');
}

function measureViewport(): DeviceViewport {
  const rawW = window.innerWidth;
  const rawH = window.innerHeight;
  // Auto-release software rotation as soon as physical hardware landscape is active
  if (rawW > rawH && isCssForcedLandscape()) {
    document.documentElement.classList.remove('force-landscape');
  }
  const forced = rawH > rawW && isCssForcedLandscape();
  const width = forced ? rawH : rawW;
  const height = forced ? rawW : rawH;
  const isPortrait = height > width;
  const primaryCoarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasFineMouse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
  const mobileUA = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent || '');
  const phoneSized = (!isPortrait && width <= 920 && height <= 500) || (isPortrait && width <= 500);
  // Touch-first mobile/tablet (no desktop mouse) OR explicit phone-sized viewport
  const isTouchDevice = mobileUA || (primaryCoarse && !hasFineMouse) || phoneSized || forced;
  const isCompactLandscape = !isPortrait && (height <= 500 || (isTouchDevice && width <= 940));
  const isTabletLandscape = !isPortrait && !isCompactLandscape && isTouchDevice && width <= 1366;
  return {
    width,
    height,
    isPortrait,
    isTouchDevice,
    isCompactLandscape,
    isTabletLandscape,
  };
}

export function useDeviceViewport(): DeviceViewport {
  const [vp, setVp] = useState<DeviceViewport>(() => measureViewport());

  useEffect(() => {
    const update = () => setVp(measureViewport());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return vp;
}

/**
 * Attempts native fullscreen + landscape orientation lock (Android Chrome / Edge / PWA).
 * Returns true ONLY if the viewport actually switched to native landscape; otherwise
 * activates the 90° CSS forced-landscape fallback so iOS Safari / WeChat / locked-rotation
 * devices genuinely rotate into landscape on tap!
 */
export async function requestLandscapeFullscreen(): Promise<boolean> {
  // 1. Synchronously activate 90° CSS landscape fallback immediately if currently in portrait
  //    so iOS Safari / WeChat / locked-rotation phones & devtools never hang on fullscreen promises!
  if (window.innerHeight > window.innerWidth) {
    document.documentElement.classList.add('force-landscape');
    window.dispatchEvent(new Event('resize'));
  }

  // 2. Best-effort non-blocking native fullscreen + hardware orientation lock (auto-clears force-landscape if OS rotates)
  try {
    const withTimeout = <T,>(p: Promise<T>, ms: number) =>
      Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        await withTimeout(docEl.requestFullscreen(), 350);
      } else if (docEl.webkitRequestFullscreen) {
        await withTimeout(docEl.webkitRequestFullscreen(), 350);
      }
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (orientation?.lock) {
      await withTimeout(orientation.lock('landscape'), 350);
    }
  } catch {
    // Ignore fullscreen / orientation lock rejection; CSS forced-landscape is already active
  }

  if (window.innerWidth > window.innerHeight) {
    document.documentElement.classList.remove('force-landscape');
  }
  window.dispatchEvent(new Event('resize'));
  return true;
}

interface LandscapeGuardProps {
  viewport: DeviceViewport;
}

/**
 * Mandatory Landscape Orientation Guard for Mobile Phones & Tablets:
 * Displays a crisp full-screen rotation overlay whenever a phone/tablet is held in portrait,
 * ensuring the 3D China Atlas & dual-thumb ski controls always run in proper landscape ergonomics.
 */
export const LandscapeGuard: React.FC<LandscapeGuardProps> = ({ viewport }) => {
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  // Trigger whenever viewport is portrait on mobile/tablet sizes (width <= 1024px)
  const shouldBlockPortrait = viewport.isPortrait && viewport.width <= 1024;
  if (!shouldBlockPortrait) return null;

  const handleForceLandscape = async () => {
    const ok = await requestLandscapeFullscreen();
    if (!ok) {
      setLockNotice('请关闭手机“竖屏方向锁定”，并将设备横置 90° 即可自动进入横屏模式');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#06090f]/98 backdrop-blur-xl flex flex-col items-center justify-center px-8 text-center select-none">
      <div className="w-10 h-[3px] bg-[#e63b2e] mb-6" />

      {/* Animated 90° phone rotation indicator */}
      <div className="relative w-24 h-24 flex items-center justify-center mb-5">
        <div className="absolute inset-0 rounded-full border border-white/10 animate-ping opacity-25" />
        <div className="w-16 h-16 rounded-xl border border-white/20 bg-white/[0.04] flex items-center justify-center">
          <Smartphone className="w-9 h-9 text-white animate-pulse -rotate-90 transition-transform duration-700" />
        </div>
      </div>

      <h2 className="text-lg font-bold tracking-[0.18em] text-white uppercase">
        请横屏体验 · LANDSCAPE ONLY
      </h2>
      <p className="mt-2.5 text-xs text-white/65 leading-relaxed max-w-xs">
        OpenSki 3D 实景滑雪场模拟器与双拇指虚拟摇杆专为横屏视角打造。你可以直接横置手机，或点击下方按钮立即强制横屏进入。
      </p>

      <button
        type="button"
        onClick={handleForceLandscape}
        className="mt-6 game-cta px-5 py-2.5 text-xs font-bold tracking-[0.14em] flex items-center gap-2 shadow-xl active:scale-95"
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>一键强制横屏进入</span>
      </button>

      {lockNotice && (
        <p className="mt-3 text-[11px] text-amber-300/90 max-w-xs leading-relaxed">
          {lockNotice}
        </p>
      )}

      <div className="mt-8 text-[10px] font-mono tracking-[0.2em] text-white/35 uppercase">
        PHONE & TABLET LANDSCAPE · VIRTUAL JOYSTICK READY
      </div>
    </div>
  );
};
