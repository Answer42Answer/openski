import React, { useEffect, useMemo, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, CableCar, Eye, Play, Satellite } from 'lucide-react';
import type { Difficulty, LiftData, ResortData, TrailData } from '../types';
import { gradeInfo, getLiftSpec } from '../types';

interface TrailSidebarProps {
  onFocusLift?: (liftId: string | null) => void;
  onSatellite?: () => void;
  season?: string;
  attribution?: ResortData['attribution'];
  trails: TrailData[];
  lifts: LiftData[];
  selectedTrail: TrailData | null;
  compact?: boolean;
  onSelectTrail: (t: TrailData) => void;
  onPreviewTrail: (t: TrailData) => void;
  onSkiTrail: (t: TrailData, autoCruise?: boolean) => void;
  onRideLift: (liftId: string) => void;
}

const FILTER_TABS: { id: 'all' | Difficulty; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'novice', label: '绿' },
  { id: 'intermediate', label: '蓝' },
  { id: 'advanced', label: '红' },
  { id: 'expert', label: '黑' },
];
const THREE_LEVEL_TABS: typeof FILTER_TABS = [
  { id: 'all', label: '全部' },
  { id: 'novice', label: '初级' },
  { id: 'intermediate', label: '中级' },
  { id: 'advanced', label: '高级' },
];

export const TrailSidebar: React.FC<TrailSidebarProps> = ({
  onFocusLift,
  onSatellite,
  season,
  attribution,
  trails,
  lifts,
  selectedTrail,
  compact = false,
  onSelectTrail,
  onPreviewTrail,
  onSkiTrail,
  onRideLift,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => compact);
  const [filter, setFilter] = useState<'all' | Difficulty>('all');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'trails' | 'lifts'>('trails');
  const threeLevels = trails[0]?.gradeScale === 'green-blue-navy';

  useEffect(() => {
    setCollapsed(compact);
  }, [compact]);

  useEffect(() => () => onFocusLift?.(null), [onFocusLift, tab, collapsed]);

  const filteredTrails = useMemo(() => {
    return trails.filter((t) => {
      if (filter !== 'all') {
        if (filter === 'novice' && t.difficulty !== 'novice' && t.difficulty !== 'easy') return false;
        if (filter !== 'novice' && t.difficulty !== filter) return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return t.name.toLowerCase().includes(q) || t.en.toLowerCase().includes(q);
      }
      return true;
    });
  }, [trails, filter, query]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
        className={`fixed ${compact ? 'top-12 min-h-[34px]' : 'top-20'} z-20 game-panel px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-white hover:bg-white/10 transition shadow-lg`}
      >
        <ChevronRight className="w-3.5 h-3.5 text-[#e63b2e]" />
        <span>{compact ? `雪道 · 索道 (${trails.length})` : `雪道目录 (${trails.length})`}</span>
      </button>
    );
  }

  return (
      <aside
      style={{ left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px' }}
      className={`fixed ${compact ? 'top-12 bottom-2.5 w-[258px] z-30' : 'top-20 bottom-5 w-[312px] z-20'} flex flex-col pointer-events-none`}
    >
      <div className="game-panel flex flex-col flex-1 min-h-0 overflow-hidden pointer-events-auto">
        {/* Sharp Minimal Tab Header */}
        <div className="flex items-center justify-between border-b border-white/10">
          <div className="flex flex-1">
            <button
              onClick={() => setTab('trails')}
              className={`flex-1 py-2.5 text-[11px] font-semibold tracking-[0.12em] uppercase transition-colors border-b-2 ${
                tab === 'trails'
                  ? 'text-white border-[#e63b2e] bg-white/[0.04]'
                  : 'text-white/50 border-transparent hover:text-white/80'
              }`}
            >
              雪道 · {trails.length}
            </button>
            <button
              onClick={() => setTab('lifts')}
              className={`flex-1 py-2.5 text-[11px] font-semibold tracking-[0.12em] uppercase transition-colors border-b-2 border-l border-white/10 ${
                tab === 'lifts'
                  ? 'text-white border-[#e63b2e] bg-white/[0.04]'
                  : 'text-white/50 border-transparent hover:text-white/80'
              }`}
            >
              索道 · {lifts.length}
            </button>
            {onSatellite && (
              <button onClick={onSatellite} className="flex items-center justify-center gap-1 px-2 text-[11px] border-l border-white/10 hover:bg-white/10 text-white/85">
                <Satellite size={14} />卫星对照
              </button>
            )}
          </div>
          <button
            onClick={() => setCollapsed(true)}
            className="px-2.5 py-2.5 text-white/50 hover:text-white border-l border-white/10 transition"
            title="收起"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {tab === 'trails' ? (
          <>
            {/* Search + Minimal Difficulty Filter */}
            <div className="p-2.5 space-y-2 border-b border-white/10">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="检索雪道名称..."
                  className="w-full bg-white/[0.04] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
                />
              </div>
              <div className={`grid gap-1 ${threeLevels ? 'grid-cols-4' : 'grid-cols-5'}`}>
                {(threeLevels ? THREE_LEVEL_TABS : FILTER_TABS).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id)}
                    className={`py-1 text-[10px] font-semibold tracking-wider uppercase transition ${
                      filter === f.id
                        ? 'bg-white text-[#0a0c10]'
                        : 'bg-white/[0.04] text-white/60 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Typographic Trail List */}
            <div className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/[0.06]">
              {filteredTrails.map((t) => {
                const info = gradeInfo(t.difficulty, t.gradeScale);
                const active = selectedTrail?.id === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => onSelectTrail(t)}
                    className={`px-3 py-2.5 cursor-pointer transition-colors relative ${
                      active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    {active && <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#e63b2e]" />}

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Subtle FIS difficulty geometric diamond (Black diamond gets crisp white outline on dark UI) */}
                        <span
                          className={`w-2 h-2 rotate-45 shrink-0 ${
                            info.outline ? 'border border-white/85' : ''
                          }`}
                          style={{ backgroundColor: info.color }}
                        />
                        <span className="text-[12px] font-semibold text-white truncate">{t.name}</span>
                      </div>
                      <span className="text-[10px] font-mono text-white/55 shrink-0">
                        {t.maxSlope}°
                      </span>
                    </div>

                    <div className="mt-1 pl-4 flex items-center gap-2.5 text-[10px] font-mono text-white/55 whitespace-nowrap overflow-hidden">
                      <span>{t.length}m</span>
                      <span>落差{t.verticalDrop}m</span>
                      {!compact && <span>{t.startElevation}→{t.endElevation}m</span>}
                    </div>

                    {active && (
                      <div className="mt-2 pl-4 space-y-2">
                        <p className={`text-[10.5px] text-white/70 leading-snug ${compact ? 'line-clamp-2' : 'leading-relaxed'}`}>
                          {t.desc}{t.widthSamples ? ` · 模型宽约 ${t.width} 米` : ''}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (compact) setCollapsed(true);
                              onPreviewTrail(t);
                            }}
                            className="game-btn py-1.5 text-[10.5px] font-semibold tracking-wider flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3 shrink-0" />
                            实地视角
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (compact) setCollapsed(true);
                              onSkiTrail(t, false);
                            }}
                            className="game-cta py-1.5 text-[10.5px] font-bold tracking-wider flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Play className="w-3 h-3 fill-current shrink-0" />
                            开始滑降
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto touch-scroll-y divide-y divide-white/[0.06]">
            {lifts.map((lf) => {
              const spec = getLiftSpec(lf);
              return (
                <div key={lf.id} className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.04]"
                  onPointerEnter={() => onFocusLift?.(lf.id)} onPointerLeave={() => onFocusLift?.(null)}
                  onFocus={() => onFocusLift?.(lf.id)} onBlur={() => onFocusLift?.(null)}>
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-white truncate">{lf.name}</div>
                    <div className={`mt-0.5 text-[10px] font-mono text-white/50 flex items-center gap-1.5 ${compact ? 'whitespace-nowrap truncate' : 'flex-wrap'}`}>
                      <span className="text-white/75">{spec.shortTag}</span>
                      <span>·</span>
                      <span>{lf.length}m</span>
                      {!compact && (
                        <>
                          <span>·</span>
                          <span>{lf.detachable ? `爬升${lf.detachable.riseM}m` : `${lf.baseElevation}→${lf.topElevation}m`}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (compact) setCollapsed(true);
                      onRideLift(lf.id);
                    }}
                    className="game-btn px-2.5 py-1 text-[10px] font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <CableCar className="w-3 h-3" />
                    {lf.type === 'magic_carpet' ? '乘魔毯' : '坐缆车'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {attribution && (
          <footer className="flex flex-wrap shrink-0 justify-center gap-x-2 gap-y-0.5 border-t border-white/10 px-2 py-1.5 text-[10px] text-white/70">
            {season && <span>{season} 雪季</span>}
            {attribution.map(({ label, url }) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">
                {label}
              </a>
            ))}
          </footer>
        )}
      </div>
    </aside>
  );
};
