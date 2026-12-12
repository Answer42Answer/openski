import React from 'react';
import { CableCar, Camera, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import type { CameraMode, NearbyLiftInfo, RideStyle, SkiTelemetry, TechniqueMode, TrailData } from '../types';
import type { ChallengeStatus } from '../engine/ChallengeSystem';
import { gradeInfo } from '../types';

interface SkiHUDProps {
  telemetry: SkiTelemetry;
  gradeScale?: TrailData['gradeScale'];
  cameraMode: CameraMode;
  rideStyle: RideStyle;
  technique: TechniqueMode;
  autoCruise: boolean;
  touchControlsActive?: boolean;
  compact?: boolean;
  challenge: ChallengeStatus | null;
  nearbyLift: NearbyLiftInfo | null;
  onCameraModeChange: (m: CameraMode) => void;
  onTechniqueChange: (t: TechniqueMode) => void;
  onToggleAutoCruise: () => void;
  onRespawn: () => void;
  onStopChallenge: () => void;
  onBoardLift: (liftId: string) => void;
}

/**
 * Steep-Grade Minimalist AAA Alpine Game HUD
 * - Live Trick Score, Combo Multiplier, Midair/Grind/Butter Live Indicator, and Trick Completion Banner
 * - Carve vs Freestyle (刻滑 / 平花) Technique Switcher
 * - Clean Ollie Jump Charge Gauge + Frameless Speedometer
 */
export const SkiHUD: React.FC<SkiHUDProps> = ({
  telemetry,
  gradeScale,
  cameraMode,
  rideStyle,
  technique,
  autoCruise,
  touchControlsActive = false,
  compact = false,
  challenge,
  nearbyLift,
  onCameraModeChange,
  onTechniqueChange,
  onToggleAutoCruise,
  onRespawn,
  onStopChallenge,
  onBoardLift,
}) => {
  const formatEta = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}分${s.toString().padStart(2, '0')}秒` : `${s}秒`;
  };
  const diffInfo = telemetry.currentTrailDiff ? gradeInfo(telemetry.currentTrailDiff, gradeScale) : null;
  const speedRatio = Math.min(1, telemetry.speedKmh / 100);
  const compassDirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirLabel = compassDirs[Math.round(telemetry.headingDeg / 45) % 8];

  const cameraLabels: Record<CameraMode, string> = {
    third: '追随',
    filmer: '跟拍',
    first: compact ? '第一' : '第一人称',
    cinema: '航拍',
  };
  const cycleCameraMode = () => {
    const order: CameraMode[] = ['third', 'filmer', 'first', 'cinema'];
    const next = order[(order.indexOf(cameraMode) + 1) % order.length];
    onCameraModeChange(next);
  };

  return (
    <>
      {/* Top-Center: High-Contrast Tactical Compass + Run & Zone Tag + Live Trick Score */}
      <div className={`fixed ${compact ? 'top-12' : 'top-16'} left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none`}>
        {compact ? (
          <div className="bg-[#0a0d14]/78 border border-white/15 px-2.5 py-1 flex items-center gap-2 shadow-lg whitespace-nowrap">
            <span className="text-[9.5px] font-mono font-bold text-white/85">
              {dirLabel} {String(telemetry.headingDeg).padStart(3, '0')}°
            </span>
            <span className="text-white/30">|</span>
            {diffInfo && (
              <span
                className={`w-2 h-2 rotate-45 shrink-0 ${
                  diffInfo.outline ? 'border border-white/85' : ''
                }`}
                style={{ backgroundColor: diffInfo.color }}
              />
            )}
            <span className="text-[11px] font-bold tracking-wider text-white max-w-[110px] truncate">
              {telemetry.currentTrailName}
            </span>
            <span className={`text-[10px] font-mono font-semibold ${telemetry.slopeDeg >= 26 ? 'text-[#ff594d]' : 'text-white/90'}`}>
              {telemetry.slopeDeg.toFixed(1)}°
            </span>
            {telemetry.inPark && (
              <span className="px-1 py-0.5 bg-white text-[#0a0c10] font-mono font-bold text-[8px]">PARK</span>
            )}
            {telemetry.inBackcountry && !telemetry.inPark && (
              <span className="px-1 py-0.5 bg-[#e63b2e] text-white font-mono font-bold text-[8px]">野雪</span>
            )}
            {telemetry.totalScore > 0 && (
              <>
                <span className="text-white/30">|</span>
                <span className="font-mono text-[10px] font-bold text-white">
                  {telemetry.totalScore.toLocaleString()}
                </span>
                {telemetry.comboMultiplier > 1 && (
                  <span className="px-1 py-0.2 bg-[#e63b2e] text-[9px] font-mono font-black text-white">
                    ×{telemetry.comboMultiplier}
                  </span>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="bg-[#0a0d14]/65 backdrop-blur-md border border-white/12 px-3.5 py-1.5 flex flex-col items-center shadow-lg">
            <div className="flex items-center gap-3 text-[10px] font-mono tracking-[0.2em] text-white/85">
              <span className="w-6 h-px bg-white/35" />
              <span className="font-bold text-white">
                {dirLabel} {String(telemetry.headingDeg).padStart(3, '0')}°
              </span>
              <span className="w-6 h-px bg-white/35" />
            </div>

            <div className="mt-0.5 flex items-center gap-2 text-xs">
              {diffInfo && (
                <span
                  className={`w-2 h-2 rotate-45 ${
                    diffInfo.outline ? 'border border-white/85' : ''
                  }`}
                  style={{ backgroundColor: diffInfo.color }}
                />
              )}
              <span className="font-bold tracking-[0.14em] text-white uppercase">{telemetry.currentTrailName}</span>
              <span className="text-white/40">·</span>
              <span className={`font-mono font-semibold ${telemetry.slopeDeg >= 26 ? 'text-[#ff594d]' : 'text-white/95'}`}>
                {telemetry.slopeDeg.toFixed(1)}°
              </span>
              {telemetry.inPark && (
                <span className="px-1.5 py-0.5 bg-white text-[#0a0c10] font-mono font-bold text-[9px] tracking-widest">
                  SNOW PARK
                </span>
              )}
              {telemetry.inBackcountry && !telemetry.inPark && (
                <span className="px-1.5 py-0.5 bg-[#e63b2e] text-white font-mono font-bold text-[9px] tracking-widest">
                  野雪 BACKCOUNTRY
                </span>
              )}
            </div>

            {/* Score & Combo Strip (Only shown once player starts scoring tricks) */}
            {telemetry.totalScore > 0 && (
              <div className="mt-1 flex items-center gap-2 font-mono text-[11px] tracking-wider text-white border-t border-white/10 pt-1">
                <span className="text-white/60 text-[9px]">SCORE</span>
                <span className="font-bold">{telemetry.totalScore.toLocaleString()}</span>
                {telemetry.comboMultiplier > 1 && (
                  <span className="px-1.5 py-0.5 bg-[#e63b2e] text-[10px] font-black">
                    ×{telemetry.comboMultiplier}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Active Alpine Challenge Strip (Slalom Timer / Slopestyle Score / Speed Challenge) */}
        {challenge?.active && (
          <div className="mt-1.5 game-surface border-l-[3px] border-l-[#e63b2e] px-3.5 py-1.5 flex items-center gap-3 pointer-events-auto shadow-lg">
            <Trophy className="w-3.5 h-3.5 text-[#e63b2e] shrink-0" />
            <div className="text-[11px] font-bold tracking-wider text-white">{challenge.title}</div>
            <div className="font-mono text-xs text-white/95 flex items-center gap-2.5">
              <span>{challenge.elapsedSec.toFixed(1)}S</span>
              {challenge.mode !== 'jump' && (
                <>
                  <span className="text-white/40">|</span>
                  <span>
                    GATE {challenge.gatesPassed}/{challenge.gatesTotal}
                  </span>
                </>
              )}
              {challenge.mode === 'score' && (
                <>
                  <span className="text-white/40">|</span>
                  <span className="text-[#ff6a5e]">{challenge.runScore.toLocaleString()} PTS</span>
                </>
              )}
              {challenge.mode === 'speed' && (
                <>
                  <span className="text-white/40">|</span>
                  <span>MAX {challenge.peakSpeedKmh} KM/H</span>
                </>
              )}
              {challenge.mode === 'jump' && (
                <>
                  <span className="text-white/40">|</span>
                  <span className="text-[#ff6a5e]">
                    {challenge.jumpDistM > 0 ? `${challenge.jumpDistM.toFixed(1)}M` : '目标 98M 金牌'}
                  </span>
                </>
              )}
            </div>
            {challenge.finished && (
              <span className="px-1.5 py-0.5 bg-white text-[#0a0c10] font-mono text-[10px] font-black tracking-widest uppercase">
                {challenge.medal === 'gold'
                  ? 'GOLD 金牌'
                  : challenge.medal === 'silver'
                  ? 'SILVER 银牌'
                  : challenge.medal === 'bronze'
                  ? 'BRONZE 铜牌'
                  : 'FINISHED 完赛'}
              </span>
            )}
            <button onClick={onStopChallenge} title="退出挑战" className="text-white/50 hover:text-white ml-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Flow-positioned Live Trick Execution / Completion Banner (NEVER overlaps Compass or Challenge Strip!) */}
        {(telemetry.liveTrickText || telemetry.lastBanner) && (
          <div className="mt-2.5 pointer-events-none flex flex-col items-center game-text-shadow">
            {telemetry.liveTrickText ? (
              <div className="flex flex-col items-center">
                <div className="text-sm font-black italic tracking-[0.18em] text-white uppercase">
                  {telemetry.liveTrickText}
                </div>
                <div className="text-[11px] font-mono font-bold text-[#e63b2e] tracking-widest mt-0.5 flex items-center gap-2">
                  <span>+{telemetry.liveTrickPoints} PTS</span>
                  {telemetry.airborne && telemetry.airFlipDeg > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[9px] not-italic tracking-wider ${
                        telemetry.stompReady ? 'bg-white text-[#0a0c10]' : 'bg-[#e63b2e] text-white'
                      }`}
                    >
                      {telemetry.stompReady ? `可稳落 ${telemetry.airFlipDeg}°` : `空翻 ${telemetry.airFlipDeg}° · 松键回正`}
                    </span>
                  )}
                </div>
              </div>
            ) : telemetry.lastBanner ? (
              <div className="flex flex-col items-center">
                <div
                  className={`text-sm font-black italic tracking-[0.16em] uppercase ${
                    telemetry.lastBanner.failed ? 'text-[#e63b2e]' : 'text-white'
                  }`}
                >
                  {telemetry.lastBanner.title}
                </div>
                <div className="text-[10px] font-mono tracking-widest text-white/80 mt-0.5">
                  {telemetry.lastBanner.failed
                    ? telemetry.lastBanner.subtitle
                    : `+${telemetry.lastBanner.points.toLocaleString()} PTS · ${telemetry.lastBanner.subtitle}`}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Bottom-Center Proximity Lift Boarding Prompt (appears automatically when skiing near ANY of the 15 lift base stations!) */}
      {nearbyLift && (
        <div
          className={`fixed ${
            touchControlsActive ? 'bottom-3.5 max-w-[60vw] px-3 py-2 gap-2.5' : 'bottom-20 px-4 py-2.5 gap-4'
          } left-1/2 -translate-x-1/2 z-30 game-panel border-l-[3px] border-l-[#e63b2e] flex items-center pointer-events-auto shadow-2xl`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CableCar className="w-4 h-4 text-[#e63b2e] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold tracking-wider text-white truncate">{nearbyLift.name}</span>
                {!compact && (
                  <span className="px-1.5 py-0.5 bg-white/10 text-[9px] font-mono text-white/80">
                    {nearbyLift.categoryLabel}
                  </span>
                )}
              </div>
              {!compact && (
                <div className="mt-0.5 text-[10px] font-mono text-white/60 flex items-center gap-2">
                  <span>{nearbyLift.speedMs.toFixed(nearbyLift.speedMs < 1 ? 2 : 1)} M/S</span>
                  <span>·</span>
                  <span>
                    {nearbyLift.baseElev}M → {nearbyLift.topElev}M
                  </span>
                  <span>·</span>
                  <span>约 {formatEta(nearbyLift.estDurationSec)}</span>
                  <span>·</span>
                  <span>距上站 {nearbyLift.distanceM}M</span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onBoardLift(nearbyLift.liftId)}
            className={`game-cta ${compact ? 'px-3 py-1.5 text-[10.5px]' : 'px-4 py-2 text-[11px]'} font-bold tracking-wider flex items-center gap-1.5 shrink-0`}
          >
            <CableCar className="w-3.5 h-3.5" />
            {compact
              ? nearbyLift.category === 'magic_carpet'
                ? '乘魔毯'
                : '坐缆车'
              : nearbyLift.category === 'magic_carpet'
              ? '乘魔毯上山 [G]'
              : '坐缆车上山 [G]'}
          </button>
        </div>
      )}

      {/* Technique & Camera Controls:
          - Desktop: Full Bottom-Left tactical bar + keyboard hints (100% unchanged)
          - Mobile Touch: Decluttered compact quick-pills tucked cleanly at Top-Left below the weather pill
            so the bottom runway between Left Joystick & Right Jump stays 100% open! */}
      {touchControlsActive ? (
        <div
          style={{ left: 'max(12px, env(safe-area-inset-left, 12px))' }}
          className="fixed top-[84px] z-20 flex items-center gap-1 pointer-events-auto"
        >
          <div className="game-surface flex items-center">
            <button
              type="button"
              onClick={() => onTechniqueChange('carve')}
              className={`min-h-[30px] px-2 py-1 text-[10px] font-bold tracking-wider transition ${
                technique === 'carve' ? 'bg-white text-[#0a0c10]' : 'text-white/70'
              }`}
            >
              刻滑
            </button>
            <button
              type="button"
              onClick={() => onTechniqueChange('freestyle')}
              className={`min-h-[30px] px-2 py-1 text-[10px] font-bold tracking-wider border-l border-white/10 transition ${
                technique === 'freestyle' ? 'bg-[#e63b2e] text-white' : 'text-white/70'
              }`}
            >
              平花
            </button>
          </div>

          <button
            type="button"
            onClick={cycleCameraMode}
            title="点击切换机位（追随 / 跟拍 / 第一人称 / 航拍）"
            className="min-h-[30px] game-surface px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white/90 flex items-center gap-1"
          >
            <Camera className="w-3 h-3 text-[#e63b2e]" />
            <span>{cameraLabels[cameraMode]}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoCruise}
            className={`min-h-[30px] px-2 py-1 text-[10px] font-semibold tracking-wider flex items-center gap-1 transition ${
              autoCruise ? 'bg-[#e63b2e] text-white border border-[#e63b2e]' : 'game-surface text-white/80'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{autoCruise ? '巡航中' : '巡航'}</span>
          </button>

          <button
            type="button"
            onClick={onRespawn}
            title="回到当前雪道起点"
            className="min-h-[30px] game-surface px-2 py-1 text-[10px] font-semibold text-white/80 flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>重置</span>
          </button>
        </div>
      ) : (
        <div className="fixed bottom-5 left-5 z-20 flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1 flex-wrap justify-center">
            {/* Technique Toggle: 刻滑 CARVE vs 平花 FREESTYLE */}
            <div className="game-surface flex items-center mr-0.5">
              <button
                onClick={() => onTechniqueChange('carve')}
                className={`px-2.5 py-1 text-[10px] font-bold tracking-wider transition ${
                  technique === 'carve' ? 'bg-white text-[#0a0c10]' : 'text-white/65 hover:text-white'
                }`}
              >
                刻滑 CARVE
              </button>
              <button
                onClick={() => onTechniqueChange('freestyle')}
                className={`px-2.5 py-1 text-[10px] font-bold tracking-wider border-l border-white/10 transition ${
                  technique === 'freestyle' ? 'bg-[#e63b2e] text-white' : 'text-white/65 hover:text-white'
                }`}
              >
                平花 FREESTYLE [F]
              </button>
            </div>

            {(
              [
                { id: 'third', label: '追随' },
                { id: 'filmer', label: '跟拍' },
                { id: 'first', label: '第一人称' },
                { id: 'cinema', label: '航拍' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                onClick={() => onCameraModeChange(c.id)}
                className={`px-2.5 py-1 text-[10px] font-semibold tracking-wider flex items-center gap-1 transition ${
                  cameraMode === c.id ? 'game-btn-active' : 'game-surface text-white/75 hover:text-white'
                }`}
              >
                <Camera className="w-3 h-3" />
                {c.label}
              </button>
            ))}
            <button
              onClick={onToggleAutoCruise}
              className={`px-2.5 py-1 text-[10px] font-semibold tracking-wider flex items-center gap-1 transition ${
                autoCruise
                  ? 'bg-[#e63b2e] text-white border border-[#e63b2e]'
                  : 'game-surface text-white/75 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              {autoCruise ? '巡航中' : '巡航 [E]'}
            </button>
            <button
              onClick={onRespawn}
              className="game-surface px-2.5 py-1 text-[10px] font-semibold text-white/75 hover:text-white flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              重置 [R]
            </button>
          </div>

          <div className="game-surface px-3 py-1.5 text-[10px] font-mono tracking-wider text-white/85 flex items-center gap-3 flex-wrap w-fit shadow-lg">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">W/S</kbd>
              <span className="text-white/75">冲刺/刹车</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">A/D</kbd>
              <kbd className="px-1 py-0.5 bg-white/10 border border-white/20 text-white/80 text-[9px]">←→</kbd>
              <span className="text-white/75">换刃/转体</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">SPACE</kbd>
              <span className="text-white/75">蓄力起跳</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">Q</kbd>
              <span className="text-white/75">平花/抓板</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">Z/X</kbd>
              <span className="text-white/75">前后空翻</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">B/T</kbd>
              <span className="text-white/75">单双板/换脚倒滑</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">V</kbd>
              <span className="text-white/75">视角</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/15 border border-white/25 text-white font-bold text-[9px]">O/N</kbd>
              <span className="text-white/75">换装/切歌</span>
            </span>
          </div>
        </div>
      )}

      {/* Speedometer: Top-Right on Touch Landscape (clear of Right-Thumb Action Buttons!) / Bottom-Right on Desktop */}
      <div
        style={
          touchControlsActive
            ? { right: 'max(14px, env(safe-area-inset-right, 14px))' }
            : undefined
        }
        className={`fixed z-20 pointer-events-none flex flex-col items-end bg-[#0a0d14]/65 backdrop-blur-md border border-white/12 shadow-xl ${
          touchControlsActive
            ? compact
              ? 'top-12 px-2.5 py-1.5'
              : 'top-20 px-3.5 py-2'
            : 'bottom-5 right-5 px-4 py-2.5'
        }`}
      >
        {telemetry.ollieCharge > 0.03 && (
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[9px] font-mono tracking-widest text-white uppercase">OLLIE POP</span>
            <div className="w-20 h-[3px] bg-white/25">
              <div className="h-full bg-[#e63b2e]" style={{ width: `${telemetry.ollieCharge * 100}%` }} />
            </div>
          </div>
        )}

        {!compact && (
          <div className="text-[10px] font-mono tracking-[0.22em] text-white/80 uppercase flex items-center gap-1.5">
            <span>
              {rideStyle === 'ski' ? 'ALPINE SKI' : 'SNOWBOARD'} ·{' '}
              {rideStyle === 'snowboard'
                ? telemetry.effectiveStance === 'regular'
                  ? 'REGULAR'
                  : 'GOOFY'
                : telemetry.ridingSwitch
                  ? 'SWITCH'
                  : 'FWD'}
            </span>
            {telemetry.ridingSwitch && (
              <span className="px-1 py-0.2 bg-[#e63b2e] text-white text-[8.5px] font-bold tracking-wider">
                倒滑
              </span>
            )}
          </div>
        )}

        <div className="flex items-baseline gap-1.5 mt-0.5">
          <span
            className={`${
              compact ? 'text-3xl' : 'text-5xl'
            } font-black italic font-mono tracking-tighter text-white tabular-nums leading-none`}
          >
            {telemetry.speedKmh}
          </span>
          <span className={`${compact ? 'text-[10px]' : 'text-xs'} font-mono font-bold tracking-widest text-white/80`}>
            KM/H
          </span>
        </div>

        <div className={`${compact ? 'w-32 mt-1' : 'w-48 mt-2'} h-[3px] bg-white/20 overflow-hidden`}>
          <div
            className="h-full transition-all duration-75"
            style={{
              width: `${Math.max(3, speedRatio * 100)}%`,
              backgroundColor: telemetry.speedKmh > 72 ? '#e63b2e' : '#ffffff',
            }}
          />
        </div>

        <div className={`${compact ? 'mt-1 gap-2.5 text-[9.5px]' : 'mt-2 gap-4 text-[11px]'} flex items-center font-mono text-white`}>
          <span>
            <span className="text-white/60 text-[8.5px] mr-0.5">ALT</span>
            {telemetry.elevationM}M
          </span>
          <span>
            <span className="text-white/60 text-[8.5px] mr-0.5">EDGE</span>
            {telemetry.edgeAngleDeg}°
          </span>
        </div>
      </div>
    </>
  );
};
