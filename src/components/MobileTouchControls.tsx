import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, RotateCw, RotateCcw, Sparkles } from 'lucide-react';
import type { ControlInput } from '../engine/SkiPhysics';

interface MobileTouchControlsProps {
  compact: boolean;
  airborne: boolean;
  ollieCharge: number;
  onVirtualInput: (partial: Partial<ControlInput>) => void;
}

/**
 * Ergonomic Dual-Thumb Mobile & Tablet Landscape Ski Controller:
 * - Left Thumb: Continuous Analog 360° Virtual Joystick (smooth progressive carving + up=tuck + down=brake)
 * - Right Thumb: Dedicated Ollie Jump (hold & release), Trick/Butter/Grab, and Airborne Frontflip / Backflip triggers
 * - Uses isolated Pointer Capture per control so simultaneous steering + jumping works with zero conflicts!
 */
export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  compact,
  airborne,
  ollieCharge,
  onVirtualInput,
}) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const [jumpHeld, setJumpHeld] = useState(false);
  const [trickHeld, setTrickHeld] = useState(false);
  const [flipFwdHeld, setFlipFwdHeld] = useState(false);
  const [flipBackHeld, setFlipBackHeld] = useState(false);

  const baseSize = compact ? 114 : 138;
  const knobSize = compact ? 44 : 52;
  const maxRadius = (baseSize - knobSize) * 0.5 + 8;

  // Release all virtual inputs cleanly on unmount
  useEffect(() => {
    return () => {
      onVirtualInput({
        analogSteer: 0,
        analogThrottle: 0,
        left: false,
        right: false,
        tuck: false,
        brake: false,
        jump: false,
        trick: false,
        flipFwd: false,
        flipBack: false,
      });
    };
  }, [onVirtualInput]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    // Remap pointer deltas when software 90° CSS landscape rotation is active
    const cssRotated = document.documentElement.classList.contains('force-landscape');
    let dx = cssRotated ? rawDy : rawDx;
    let dy = cssRotated ? -rawDx : rawDy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });

    const nx = dx / maxRadius; // -1 left .. +1 right
    const ny = dy / maxRadius; // -1 up (tuck) .. +1 down (brake)

    // 12% deadzone + gentle power curve for silky micro-carving precision
    const deadzone = 0.12;
    const applyCurve = (v: number) => {
      const a = Math.abs(v);
      if (a < deadzone) return 0;
      const norm = (a - deadzone) / (1 - deadzone);
      return Math.sign(v) * Math.pow(norm, 1.35);
    };

    const steerAxis = -applyCurve(nx); // +1 left, -1 right
    const throttleAxis = -applyCurve(ny); // +1 tuck (up), -1 brake (down)

    onVirtualInput({
      analogSteer: steerAxis,
      analogThrottle: throttleAxis,
      left: steerAxis > 0.35,
      right: steerAxis < -0.35,
      tuck: throttleAxis > 0.40,
      brake: throttleAxis < -0.35,
    });
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onVirtualInput({
      analogSteer: 0,
      analogThrottle: 0,
      left: false,
      right: false,
      tuck: false,
      brake: false,
    });
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyActive(true);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    resetJoystick();
  };

  const bindHoldButton = (
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    key: 'jump' | 'trick' | 'flipFwd' | 'flipBack'
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setter(true);
      onVirtualInput({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setter(false);
      onVirtualInput({ [key]: false });
    },
    onPointerCancel: () => {
      setter(false);
      onVirtualInput({ [key]: false });
    },
    onLostPointerCapture: () => {
      setter(false);
      onVirtualInput({ [key]: false });
    },
  });

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none">
      {/* LEFT THUMB: Continuous Analog Virtual Steering & Speed Joystick */}
      <div
        style={{
          left: 'max(18px, env(safe-area-inset-left, 18px))',
          bottom: compact ? '14px' : '26px',
        }}
        className="fixed pointer-events-auto"
      >
        <div
          ref={baseRef}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          onLostPointerCapture={resetJoystick}
          style={{ width: baseSize, height: baseSize }}
          className={`relative rounded-full border transition-colors touch-none flex items-center justify-center ${
            joyActive
              ? 'bg-[#0a0d14]/72 border-white/40 shadow-[0_0_24px_rgba(230,59,46,0.28)]'
              : 'bg-[#0a0d14]/48 border-white/20'
          } backdrop-blur-md`}
        >
          {/* Directional tactical guide hints */}
          <span className="absolute top-1.5 text-[8px] font-mono tracking-wider text-white/45">冲刺</span>
          <span className="absolute bottom-1.5 text-[8px] font-mono tracking-wider text-white/45">刹车</span>
          <span className="absolute left-2 text-[8px] font-mono text-white/45">左</span>
          <span className="absolute right-2 text-[8px] font-mono text-white/45">右</span>

          {/* Inner concentric reticle */}
          <div className="w-[54%] h-[54%] rounded-full border border-white/10 pointer-events-none" />

          {/* Tactile Floating Thumbstick Knob */}
          <div
            style={{
              width: knobSize,
              height: knobSize,
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
            className={`absolute rounded-full border flex items-center justify-center pointer-events-none transition-shadow ${
              joyActive
                ? 'bg-[#e63b2e]/90 border-white shadow-[0_0_16px_rgba(230,59,46,0.75)]'
                : 'bg-white/20 border-white/45'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-white/90" />
          </div>
        </div>
      </div>

      {/* RIGHT THUMB: Ergonomic Action Arc (Jump, Trick/Butter, Airborne Flips) */}
      <div
        style={{
          right: 'max(18px, env(safe-area-inset-right, 18px))',
          bottom: compact ? '14px' : '26px',
        }}
        className="fixed pointer-events-auto flex flex-col items-end gap-2"
      >
        {/* Upper Flip Row (cleanly highlighted when airborne, always reachable without accidental triggers) */}
        <div className={`flex items-center gap-2 transition-opacity ${airborne ? 'opacity-100' : 'opacity-60'}`}>
          <button
            type="button"
            {...bindHoldButton(setFlipFwdHeld, 'flipFwd')}
            className={`${
              compact ? 'w-11 h-11 text-[9px]' : 'w-12 h-12 text-[10px]'
            } rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-bold tracking-wider touch-none transition ${
              flipFwdHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95'
                : 'bg-[#0a0d14]/60 text-white/80 border-white/25'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5 mb-0.5" />
            <span>前翻</span>
          </button>
          <button
            type="button"
            {...bindHoldButton(setFlipBackHeld, 'flipBack')}
            className={`${
              compact ? 'w-11 h-11 text-[9px]' : 'w-12 h-12 text-[10px]'
            } rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-bold tracking-wider touch-none transition ${
              flipBackHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95'
                : 'bg-[#0a0d14]/60 text-white/80 border-white/25'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 mb-0.5" />
            <span>后翻</span>
          </button>
        </div>

        {/* Lower Primary Action Row: Trick/Butter + Large Ollie Jump */}
        <div className="flex items-end gap-3">
          <button
            type="button"
            {...bindHoldButton(setTrickHeld, 'trick')}
            className={`${
              compact ? 'w-14 h-14 text-[10px]' : 'w-16 h-16 text-[11px]'
            } rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-bold tracking-wider touch-none transition ${
              trickHeld
                ? 'bg-white text-[#0a0c10] border-white scale-95'
                : 'bg-[#0a0d14]/65 text-white border-white/30'
            }`}
          >
            <Sparkles className="w-4 h-4 mb-0.5 text-[#e63b2e]" />
            <span>{airborne ? '抓板' : '平花'}</span>
          </button>

          <button
            type="button"
            {...bindHoldButton(setJumpHeld, 'jump')}
            className={`${
              compact ? 'w-[68px] h-[68px] text-[11px]' : 'w-[78px] h-[78px] text-xs'
            } relative rounded-full border-2 backdrop-blur-md flex flex-col items-center justify-center font-black tracking-wider touch-none transition overflow-hidden ${
              jumpHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95 shadow-[0_0_22px_rgba(230,59,46,0.75)]'
                : 'bg-[#e63b2e]/82 text-white border-white/60 shadow-lg'
            }`}
          >
            {/* Live Ollie Charge Fill */}
            {ollieCharge > 0.02 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-white/30 pointer-events-none"
                style={{ height: `${Math.round(ollieCharge * 100)}%` }}
              />
            )}
            <ArrowUp className="w-5 h-5 relative z-10" />
            <span className="relative z-10">{jumpHeld ? '蓄力' : '起跳'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
