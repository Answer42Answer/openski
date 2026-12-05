import React, { memo, useEffect, useRef, useState } from 'react';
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
 * - Left Thumb (Fixed Position): Continuous Analog 360° Virtual Joystick
 *   (sustained left/right carving + sustained push-up aero sprint + pull-down brake, diagonal sprint+carve friendly)
 * - Right Thumb: Hold-to-Charge / Release-to-Pop Ollie Jump (matching desktop Space),
 *   sustained Butter/Grab hold, and sustained Airborne Frontflip / Backflip hold triggers.
 * - Uses isolated per-control Pointer Capture + stable callback ref so 10Hz HUD telemetry
 *   re-renders NEVER interrupt an active thumb hold.
 */
const MobileTouchControlsInner: React.FC<MobileTouchControlsProps> = ({
  compact,
  airborne,
  ollieCharge,
  onVirtualInput,
}) => {
  const onVirtualInputRef = useRef(onVirtualInput);
  onVirtualInputRef.current = onVirtualInput;

  const baseRef = useRef<HTMLDivElement>(null);
  const joyPointerId = useRef<number | null>(null);
  const jumpPointerId = useRef<number | null>(null);
  const trickPointerId = useRef<number | null>(null);
  const flipFwdPointerId = useRef<number | null>(null);
  const flipBackPointerId = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [joyZone, setJoyZone] = useState<{ tuck: boolean; brake: boolean; steer: 'left' | 'right' | null }>({
    tuck: false,
    brake: false,
    steer: null,
  });

  const [jumpHeld, setJumpHeld] = useState(false);
  const [visualCharge, setVisualCharge] = useState(0);
  const [trickHeld, setTrickHeld] = useState(false);
  const [flipFwdHeld, setFlipFwdHeld] = useState(false);
  const [flipBackHeld, setFlipBackHeld] = useState(false);

  const baseSize = compact ? 120 : 140;
  const knobSize = compact ? 46 : 52;
  const maxRadius = (baseSize - knobSize) * 0.5 + 8;

  // Release all virtual inputs ONLY when MobileTouchControls actually unmounts (leaving ski mode)
  useEffect(() => {
    return () => {
      onVirtualInputRef.current({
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
  }, []);

  // Smooth 60fps local Ollie Charge ring interpolation while holding Jump on snow
  useEffect(() => {
    if (!jumpHeld || airborne) {
      setVisualCharge(0);
      return;
    }
    let raf = 0;
    let lastTs = performance.now();
    let localCharge = Math.max(0.04, ollieCharge);
    setVisualCharge(localCharge);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      localCharge = Math.min(1.0, localCharge + dt * 1.95);
      setVisualCharge(localCharge);
      if (localCharge < 1.0) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [jumpHeld, airborne]);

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

    // 10% deadzone + responsive curve for silky micro-carving & sustained full-edge turns
    const deadzone = 0.10;
    const applyCurve = (v: number) => {
      const a = Math.abs(v);
      if (a < deadzone) return 0;
      const norm = (a - deadzone) / (1 - deadzone);
      return Math.sign(v) * Math.pow(norm, 1.25);
    };

    const steerAxis = -applyCurve(nx); // +1 left, -1 right
    const throttleAxis = -applyCurve(ny); // +1 tuck (up), -1 brake (down)
    // Allow upper-quadrant diagonal carving while keeping aero tuck sprint engaged
    const isTuck = throttleAxis > 0.28;
    const isBrake = throttleAxis < -0.30;

    setJoyZone({
      tuck: isTuck,
      brake: isBrake,
      steer: steerAxis > 0.22 ? 'left' : steerAxis < -0.22 ? 'right' : null,
    });

    onVirtualInputRef.current({
      analogSteer: steerAxis,
      analogThrottle: throttleAxis,
      left: steerAxis > 0.30,
      right: steerAxis < -0.30,
      tuck: isTuck,
      brake: isBrake,
    });
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    setJoyZone({ tuck: false, brake: false, steer: null });
    onVirtualInputRef.current({
      analogSteer: 0,
      analogThrottle: 0,
      left: false,
      right: false,
      tuck: false,
      brake: false,
    });
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointer edge cases
    }
    setJoyActive(true);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetJoystick();
  };

  const bindIsolatedHold = (
    pointerRef: React.MutableRefObject<number | null>,
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    key: 'jump' | 'trick' | 'flipFwd' | 'flipBack'
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (pointerRef.current !== null) return;
      pointerRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer edge cases
      }
      setter(true);
      onVirtualInputRef.current({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (pointerRef.current !== null && pointerRef.current !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      pointerRef.current = null;
      setter(false);
      onVirtualInputRef.current({ [key]: false });
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (pointerRef.current !== null && pointerRef.current !== e.pointerId) return;
      pointerRef.current = null;
      setter(false);
      onVirtualInputRef.current({ [key]: false });
    },
    onLostPointerCapture: () => {
      if (pointerRef.current === null) return;
      pointerRef.current = null;
      setter(false);
      onVirtualInputRef.current({ [key]: false });
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const activeCharge = jumpHeld && !airborne ? Math.max(visualCharge, ollieCharge) : ollieCharge;
  const jumpBtnSize = compact ? 70 : 80;
  const ringStroke = 3.5;
  const ringRadius = (jumpBtnSize - ringStroke * 2) * 0.5 - 1;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.min(1, activeCharge));

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-30 pointer-events-none select-none"
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
    >
      {/* LEFT THUMB: Fixed-Position Continuous Analog Steering & Sprint/Brake Joystick */}
      <div
        style={{
          left: 'max(16px, env(safe-area-inset-left, 16px))',
          bottom: compact ? '12px' : '24px',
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
          onContextMenu={(e) => e.preventDefault()}
          style={{ width: baseSize, height: baseSize }}
          className={`relative rounded-full border transition-colors touch-none flex items-center justify-center ${
            joyActive
              ? 'bg-[#0a0d14]/78 border-white/45 shadow-[0_0_24px_rgba(230,59,46,0.30)]'
              : 'bg-[#0a0d14]/52 border-white/22'
          }`}
        >
          {/* Directional tactical guide hints with live hold feedback */}
          <span
            className={`absolute top-1.5 px-1.5 py-0.5 rounded-full text-[8.5px] font-mono font-bold tracking-wider transition-colors ${
              joyZone.tuck ? 'bg-[#e63b2e] text-white shadow' : 'text-white/50'
            }`}
          >
            {joyZone.tuck ? '冲刺中' : '上推冲刺'}
          </span>
          <span
            className={`absolute bottom-1.5 px-1.5 py-0.5 rounded-full text-[8.5px] font-mono font-bold tracking-wider transition-colors ${
              joyZone.brake ? 'bg-amber-500 text-[#0a0c10]' : 'text-white/45'
            }`}
          >
            刹车
          </span>
          <span
            className={`absolute left-2 text-[9px] font-mono font-bold transition-colors ${
              joyZone.steer === 'left' ? 'text-white' : 'text-white/45'
            }`}
          >
            左
          </span>
          <span
            className={`absolute right-2 text-[9px] font-mono font-bold transition-colors ${
              joyZone.steer === 'right' ? 'text-white' : 'text-white/45'
            }`}
          >
            右
          </span>

          {/* Inner concentric reticle */}
          <div className="w-[52%] h-[52%] rounded-full border border-white/12 pointer-events-none" />

          {/* Tactile Thumbstick Knob */}
          <div
            style={{
              width: knobSize,
              height: knobSize,
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className={`absolute rounded-full border flex items-center justify-center pointer-events-none ${
              joyActive
                ? 'bg-[#e63b2e] border-white shadow-[0_0_16px_rgba(230,59,46,0.8)]'
                : 'bg-white/22 border-white/50'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-white/95" />
          </div>
        </div>
      </div>

      {/* RIGHT THUMB: Ergonomic Action Arc (Hold-to-Charge Ollie Jump, Hold Trick/Grab, Hold Airborne Flips) */}
      <div
        style={{
          right: 'max(16px, env(safe-area-inset-right, 16px))',
          bottom: compact ? '12px' : '24px',
        }}
        className="fixed pointer-events-auto flex flex-col items-end gap-2"
      >
        {/* Upper Flip Row (sustained hold in air for single/double frontflip or backflip) */}
        <div className={`flex items-center gap-2 transition-opacity ${airborne ? 'opacity-100' : 'opacity-70'}`}>
          <button
            type="button"
            aria-label="前翻"
            {...bindIsolatedHold(flipFwdPointerId, setFlipFwdHeld, 'flipFwd')}
            className={`${
              compact ? 'w-11 h-11 text-[9px]' : 'w-12 h-12 text-[10px]'
            } rounded-full border flex flex-col items-center justify-center font-bold tracking-wider touch-none transition-transform ${
              flipFwdHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95 shadow-[0_0_16px_rgba(230,59,46,0.7)]'
                : airborne
                ? 'bg-[#0a0d14]/82 text-white border-white/45'
                : 'bg-[#0a0d14]/62 text-white/80 border-white/25'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5 mb-0.5" />
            <span>前翻</span>
          </button>
          <button
            type="button"
            aria-label="后翻"
            {...bindIsolatedHold(flipBackPointerId, setFlipBackHeld, 'flipBack')}
            className={`${
              compact ? 'w-11 h-11 text-[9px]' : 'w-12 h-12 text-[10px]'
            } rounded-full border flex flex-col items-center justify-center font-bold tracking-wider touch-none transition-transform ${
              flipBackHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95 shadow-[0_0_16px_rgba(230,59,46,0.7)]'
                : airborne
                ? 'bg-[#0a0d14]/82 text-white border-white/45'
                : 'bg-[#0a0d14]/62 text-white/80 border-white/25'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 mb-0.5" />
            <span>后翻</span>
          </button>
        </div>

        {/* Lower Primary Action Row: Hold Trick/Butter/Grab + Hold-to-Charge / Release-to-Jump */}
        <div className="flex items-end gap-2.5">
          <button
            type="button"
            aria-label={airborne ? '抓板' : '平花'}
            {...bindIsolatedHold(trickPointerId, setTrickHeld, 'trick')}
            className={`${
              compact ? 'w-[54px] h-[54px] text-[10px]' : 'w-16 h-16 text-[11px]'
            } rounded-full border flex flex-col items-center justify-center font-bold tracking-wider touch-none transition-transform ${
              trickHeld
                ? 'bg-white text-[#0a0c10] border-white scale-95 shadow-[0_0_18px_rgba(255,255,255,0.65)]'
                : 'bg-[#0a0d14]/75 text-white border-white/32'
            }`}
          >
            <Sparkles className={`w-4 h-4 mb-0.5 ${trickHeld ? 'text-[#e63b2e]' : 'text-[#ff6457]'}`} />
            <span>{airborne ? '抓板' : '平花'}</span>
          </button>

          <button
            type="button"
            aria-label="蓄力跳"
            {...bindIsolatedHold(jumpPointerId, setJumpHeld, 'jump')}
            style={{ width: jumpBtnSize, height: jumpBtnSize }}
            className={`relative rounded-full border-2 flex flex-col items-center justify-center font-black tracking-wider touch-none transition-transform overflow-hidden ${
              jumpHeld
                ? 'bg-[#e63b2e] text-white border-white scale-95 shadow-[0_0_26px_rgba(230,59,46,0.88)]'
                : 'bg-[#e63b2e]/88 text-white border-white/65 shadow-lg'
            } ${compact ? 'text-[10.5px]' : 'text-xs'}`}
          >
            {/* Vertical charge fill */}
            {activeCharge > 0.02 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-white/28 pointer-events-none"
                style={{ height: `${Math.round(Math.min(1, activeCharge) * 100)}%` }}
              />
            )}
            {/* Crisp 60fps Circular Charge Progress Ring */}
            {activeCharge > 0.02 && (
              <svg
                width={jumpBtnSize}
                height={jumpBtnSize}
                className="absolute inset-0 -rotate-90 pointer-events-none"
              >
                <circle
                  cx={jumpBtnSize * 0.5}
                  cy={jumpBtnSize * 0.5}
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.95)"
                  strokeWidth={ringStroke}
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  strokeLinecap="round"
                />
              </svg>
            )}
            <ArrowUp className="w-5 h-5 relative z-10" />
            <span className="relative z-10 leading-tight">
              {jumpHeld && !airborne
                ? activeCharge >= 0.96
                  ? '松手跳'
                  : `${Math.round(activeCharge * 100)}%`
                : airborne
                ? '腾空'
                : '蓄力跳'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const MobileTouchControls = memo(MobileTouchControlsInner);
