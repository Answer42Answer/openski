import React from 'react';
import type { ResortContributor } from '../types';
import type { LoadingProgress } from '../utils/assetLoader';
import { OpenSkiMark } from './OpenSkiLogo';

interface LoadingOverlayProps {
  title: string;
  subtitle: string;
  progress: LoadingProgress;
  hint?: string;
  litBy?: ResortContributor;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  title,
  subtitle,
  progress,
  hint,
  litBy,
}) => {
  const pct = Math.max(0, Math.min(100, Math.round(progress.percent)));

  return (
    <div className="fixed inset-0 z-50 bg-[#060a10] flex flex-col items-center justify-center px-6 select-none">
      <div className="w-full max-w-[440px] flex flex-col items-center gap-4">
        <div className="flex flex-col items-center gap-2.5">
          <OpenSkiMark className="w-12 h-12 shadow-lg" />
          <div className="text-xs font-extrabold tracking-[0.26em] text-white/90 uppercase">
            OPEN<span className="text-[#e63b2e]">SKI</span>
          </div>
        </div>

        <div className="text-center space-y-1.5">
          <h1 className="text-xl font-bold tracking-[0.22em] text-white uppercase">{title}</h1>
          <p className="text-[10px] font-mono text-white/45 tracking-[0.18em] uppercase">{subtitle}</p>
          {litBy && (
            <div className="pt-1.5 flex items-center justify-center">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#e63b2e]/15 border border-[#e63b2e]/45 text-[10px] font-mono text-white/90 tracking-wider">
                <span className="text-[#e63b2e]">★</span>
                <span>首亮贡献者 @{litBy.name || litBy.github}</span>
                {litBy.pr && <span className="text-white/55">· PR #{litBy.pr}</span>}
              </span>
            </div>
          )}
        </div>

        {/* Real determinate progress bar + percentage */}
        <div className="w-full space-y-2 mt-2">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e63b2e] animate-pulse shrink-0" />
              <span className="text-[11px] font-medium text-white/85 truncate">{progress.stage}</span>
            </div>
            <span className="text-sm font-mono font-bold text-white tabular-nums shrink-0">{pct}%</span>
          </div>

          <div className="w-full h-[5px] bg-white/15 overflow-hidden relative">
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-[#e63b2e] via-[#ff6a4d] to-white transition-transform duration-75 ease-out"
              style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-white/45">
            <span className="truncate">{progress.detail || '准备中...'}</span>
            {hint && <span className="shrink-0 ml-2 text-white/35">{hint}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};
