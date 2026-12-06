import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { OpenSkiMark } from './OpenSkiLogo';

export interface DeviceViewport {
  width: number;
  height: number;
  isPortrait: boolean;
  /** True whenever a phone/tablet/compact screen is in portrait and must show ONLY the rotate mask */
  isPortraitBlocked: boolean;
  /** True only on genuine touch-first phones/tablets or phone-sized small screens (NEVER desktop PCs!) */
  isTouchDevice: boolean;
  /** Compact phone landscape (e.g. 667x375, 844x390, 915x412) */
  isCompactLandscape: boolean;
  /** Tablet landscape (e.g. iPad 1024x768, 1180x820) */
  isTabletLandscape: boolean;
}

function measureViewport(): DeviceViewport {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const primaryCoarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasFineMouse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
  const mobileUA = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent || '');
  const phoneSized = (!isPortrait && width <= 920 && height <= 500) || (isPortrait && width <= 500);

  const isTouchDevice = mobileUA || (primaryCoarse && !hasFineMouse) || phoneSized;
  // Block portrait on all touch devices and any portrait viewport <= 1024px wide
  const isPortraitBlocked = isPortrait && (isTouchDevice || width <= 1024);
  const isCompactLandscape = !isPortrait && (height <= 500 || (isTouchDevice && width <= 940));
  const isTabletLandscape = !isPortrait && !isCompactLandscape && isTouchDevice && width <= 1366;

  return {
    width,
    height,
    isPortrait,
    isPortraitBlocked,
    isTouchDevice,
    isCompactLandscape,
    isTabletLandscape,
  };
}

export function useDeviceViewport(): DeviceViewport {
  const [vp, setVp] = useState<DeviceViewport>(() => measureViewport());

  useEffect(() => {
    // Hand off seamlessly from index.html's pre-React portrait boot mask once React mounts
    document.documentElement.classList.add('app-mounted');
    document.getElementById('portrait-boot-guard')?.remove();
    document.documentElement.classList.remove('force-landscape');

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

interface LandscapeGuardProps {
  viewport: DeviceViewport;
}

/**
 * Pure, Button-Free Mandatory Landscape Mask:
 * Whenever a mobile/tablet viewport is in portrait — at ANY loading stage or screen —
 * displays ONLY a clean solid mask prompting the user to physically rotate their device.
 */
export const LandscapeGuard: React.FC<LandscapeGuardProps> = ({ viewport }) => {
  if (!viewport.isPortraitBlocked) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="横屏进入游戏"
      className="fixed -inset-4 z-[9999] bg-[#06090f] flex flex-col items-center justify-center px-8 text-center select-none pointer-events-auto"
    >
      <div className="flex items-center gap-2 mb-6 opacity-90">
        <OpenSkiMark className="w-6 h-6" />
        <span className="text-[13px] font-extrabold tracking-[0.18em] text-white uppercase">
          OPEN<span className="text-[#e63b2e]">SKI</span>
        </span>
      </div>

      <div className="relative w-20 h-20 flex items-center justify-center mb-5">
        <div className="w-14 h-14 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-center">
          <Smartphone className="w-7 h-7 text-white/90 -rotate-90 animate-pulse" />
        </div>
      </div>

      <h2 className="text-base font-bold tracking-[0.22em] text-white">
        横屏进入游戏
      </h2>
      <p className="mt-2 text-xs text-white/50 tracking-wider">
        请将手机或屏幕横置开始体验
      </p>
    </div>
  );
};
