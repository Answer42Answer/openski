import React from 'react';
import { Play, Compass, Sparkles, Camera } from 'lucide-react';
import type { TrailData } from '../types';
import { DIFFICULTY_INFO } from '../types';
import type { PreviewPointInfo } from '../engine/SkiEngine';

interface PreviewControlsProps {
  trail: TrailData;
  info: PreviewPointInfo;
  focalMm: 24 | 35 | 50;
  compact?: boolean;
  onProgressChange: (p: number) => void;
  onFocalChange: (mm: 24 | 35 | 50) => void;
  onStartSkiHere: (autoCruise: boolean) => void;
  onBackOverview: () => void;
}

export const PreviewControls: React.FC<PreviewControlsProps> = ({
  trail,
  info,
  focalMm,
  compact = false,
  onProgressChange,
  onFocalChange,
  onStartSkiHere,
  onBackOverview,
}) => {
  const diff = DIFFICULTY_INFO[trail.difficulty] ?? DIFFICULTY_INFO.intermediate;

  return (
    <div className={`fixed ${compact ? 'bottom-2.5' : 'bottom-6'} left-1/2 -translate-x-1/2 z-30 w-[min(94vw,740px)] pointer-events-auto`}>
      <div className={`game-panel ${compact ? 'p-2.5 space-y-2' : 'p-4 space-y-3'}`}>
        {/* Header Row */}
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-white/10 ${compact ? 'pb-1.5' : 'pb-2.5'}`}>
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rotate-45 ${
                trail.difficulty === 'expert' ? 'border border-white/85' : ''
              }`}
              style={{ backgroundColor: diff.color }}
            />
            <h2 className={`${compact ? 'text-xs' : 'text-sm'} font-bold tracking-wider text-white uppercase`}>{trail.name}</h2>
            {!compact && (
              <span className="text-[10px] font-mono text-white/45 tracking-widest">
                拖拽画面 360° 勘察雪道坡度与周边山谷
              </span>
            )}
          </div>

          <div className={`flex items-center ${compact ? 'gap-3' : 'gap-5'} font-mono`}>
            <div className="text-right">
              <div className="text-[8.5px] tracking-widest text-white/45 uppercase">GRADIENT</div>
              <div className={`${compact ? 'text-xs' : 'text-base'} font-bold ${info.slopeDeg >= 26 ? 'text-[#e63b2e]' : 'text-white'}`}>
                {info.slopeDeg.toFixed(1)}°
              </div>
            </div>
            <div className="w-px h-5 bg-white/10" />
            <div className="text-right">
              <div className="text-[8.5px] tracking-widest text-white/45 uppercase">ALTITUDE</div>
              <div className={`${compact ? 'text-xs' : 'text-base'} font-bold text-white`}>{info.elevationM}M</div>
            </div>
            <div className="w-px h-5 bg-white/10" />
            <div className="text-right">
              <div className="text-[8.5px] tracking-widest text-white/45 uppercase">REMAINING</div>
              <div className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-white/85`}>
                {info.remainingLengthM}M / -{info.remainingDropM}M
              </div>
            </div>
          </div>
        </div>

        {/* Trail Point Scrubber */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono text-white/55 tracking-wider">
            <span>雪道点位勘探 · 站姿眼高 1.72M</span>
            <span className="text-white">{Math.round(info.progress * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.95}
            step={0.01}
            value={info.progress}
            onChange={(e) => onProgressChange(parseFloat(e.target.value))}
            className="w-full accent-[#e63b2e] cursor-pointer h-1 bg-white/15"
          />
          <div className="flex justify-between text-[9px] font-mono text-white/40">
            <span>SUMMIT {trail.startElevation}M</span>
            <span>MID SECTION</span>
            <span>BASE {trail.endElevation}M</span>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            <Camera className="w-3.5 h-3.5 text-white/45 mr-1" />
            {([24, 35, 50] as const).map((mm) => (
              <button
                key={mm}
                onClick={() => onFocalChange(mm)}
                className={`px-2.5 py-1 text-[10px] font-mono font-semibold transition ${
                  focalMm === mm ? 'game-btn-active' : 'game-btn'
                }`}
              >
                {mm}MM
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onBackOverview}
              className="game-btn px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5"
            >
              <Compass className="w-3.5 h-3.5" />
              返回沙盘
            </button>
            <button
              onClick={() => onStartSkiHere(true)}
              className="game-btn px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              自动巡航
            </button>
            <button
              onClick={() => onStartSkiHere(false)}
              className="game-cta px-5 py-1.5 text-[11px] font-bold tracking-wider flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              从此处开滑
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
