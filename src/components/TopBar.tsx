import React from 'react';
import { SlidersHorizontal, Volume2, VolumeX, CableCar, Shirt, Music, Globe } from 'lucide-react';
import type { OutfitId, ResortContributor, RideStyle, SimMode, StanceMode } from '../types';
import { getOutfitPreset } from '../engine/WardrobeSystem';
import { BGM_TRACKS, type BgmTrackId } from '../engine/AlpineAudio';
import { OpenSkiMark } from './OpenSkiLogo';

interface TopBarProps {
  resortTitle?: string;
  resortSub?: string;
  litBy?: ResortContributor;
  compact?: boolean;
  mode: SimMode;
  rideStyle: RideStyle;
  stance: StanceMode;
  ridingSwitch: boolean;
  effectiveStance: StanceMode;
  outfitId: OutfitId;
  wardrobeOpen: boolean;
  bgmTrackId: BgmTrackId;
  muted: boolean;
  drawerOpen: boolean;
  onOpenAtlas?: () => void;
  onModeChange: (m: SimMode) => void;
  onRideStyleChange: (s: RideStyle) => void;
  onToggleStance: () => void;
  onToggleWardrobe: () => void;
  onCycleBgm: () => void;
  onToggleMute: () => void;
  onToggleDrawer: () => void;
  onCycleGondola: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  resortTitle = '将军山 · JIANGJUNSHAN',
  resortSub = 'ALTAY 47.83°N · 1325M',
  litBy,
  compact = false,
  mode,
  rideStyle,
  stance,
  ridingSwitch,
  effectiveStance,
  outfitId,
  wardrobeOpen,
  bgmTrackId,
  muted,
  drawerOpen,
  onOpenAtlas,
  onModeChange,
  onRideStyleChange,
  onToggleStance,
  onToggleWardrobe,
  onCycleBgm,
  onToggleMute,
  onToggleDrawer,
  onCycleGondola,
}) => {
  const curOutfit = getOutfitPreset(outfitId);
  const curBgm = BGM_TRACKS.find((t) => t.id === bgmTrackId) ?? BGM_TRACKS[0];
  return (
    <header
      style={{
        top: compact ? 'max(8px, env(safe-area-inset-top, 8px))' : undefined,
        left: compact ? 'max(10px, env(safe-area-inset-left, 10px))' : '20px',
        right: compact ? 'max(10px, env(safe-area-inset-right, 10px))' : '20px',
      }}
      className={`fixed ${compact ? 'gap-1.5' : 'top-4 gap-2'} z-40 flex items-center justify-between pointer-events-none`}
    >
      {/* Left: 3D China Atlas Switcher + Active Resort Identity */}
      <div className="flex items-stretch gap-1 pointer-events-auto shrink-0">
        {onOpenAtlas && (
          <button
            type="button"
            onClick={onOpenAtlas}
            title="返回 3D 全国滑雪场版图 · 切换滑雪场"
            className={`game-surface ${compact ? 'min-h-[34px] px-2.5 py-1.5 text-[10.5px]' : 'px-3 py-1.5 text-[11px]'} flex items-center gap-1 font-bold tracking-[0.08em] text-white/90 hover:text-white hover:bg-[#e63b2e]/90 hover:border-[#e63b2e] transition-colors shadow-lg whitespace-nowrap`}
          >
            <Globe className="w-3.5 h-3.5 text-[#e63b2e] shrink-0" />
            <span>{compact ? '版图' : '全国版图'}</span>
          </button>
        )}
        <div
          className={`game-surface border-l-[3px] border-l-[#e63b2e] ${compact ? 'min-h-[34px] px-2 py-1' : 'px-3 py-1.5'} flex items-center gap-2 shadow-lg`}
        >
          <OpenSkiMark className={compact ? 'w-5 h-5 shrink-0' : 'w-6 h-6 shrink-0'} />
          <div>
            <div className={`${compact ? 'text-[11px] tracking-[0.06em] max-w-[76px] truncate' : 'text-[13px] tracking-[0.14em]'} font-bold text-white uppercase leading-none whitespace-nowrap`}>
              {compact ? resortTitle.split('·')[0].trim() : resortTitle}
            </div>
            {!compact && (
              <div className="text-[10px] font-mono tracking-[0.14em] text-white/75 mt-1 flex items-center gap-2">
                <span>{resortSub}</span>
                {litBy && (
                  <a
                    href={`https://github.com/${litBy.github}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`该雪场由 GitHub @${litBy.github} 首次点亮`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#e63b2e]/20 border border-[#e63b2e]/45 text-[9px] text-white/95 hover:bg-[#e63b2e] transition-colors tracking-wider normal-case"
                  >
                    <span className="text-[#ff7b70]">★</span>
                    <span>@{litBy.name || litBy.github}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center: Sleek Tactical Mode Bar */}
      <nav className="game-panel flex items-center pointer-events-auto shrink-0 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'overview', label: compact ? '沙盘' : '雪场沙盘' },
            { id: 'preview', label: compact ? '视角' : '实地视角' },
            { id: 'gondola', label: compact ? '缆车' : '乘坐缆车' },
            { id: 'ski', label: compact ? '滑降' : '自由滑降' },
          ] as const
        ).map((item, idx) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (item.id === 'gondola' && mode === 'gondola' ? onCycleGondola() : onModeChange(item.id))}
              className={`relative ${compact ? 'min-h-[34px] px-2 py-1.5 text-[10.5px] tracking-[0.04em]' : 'px-4 py-2 text-[11px] tracking-[0.12em]'} font-semibold uppercase whitespace-nowrap transition-colors ${
                idx > 0 ? 'border-l border-white/10' : ''
              } ${active ? 'bg-white text-[#0a0c10]' : 'text-white/75 hover:text-white hover:bg-white/5'}`}
            >
              {!compact && item.id === 'gondola' && <CableCar className="w-3 h-3 inline-block mr-1.5 -mt-0.5" />}
              {item.label}
              {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
            </button>
          );
        })}
      </nav>

      {/* Right: Synced Ski/Board Equipment Switch + Live Outfit Wardrobe Trigger + Tactical Menu Drawer */}
      <div className={`flex items-center ${compact ? 'gap-1' : 'gap-2'} pointer-events-auto shrink-0`}>
        <div className={`game-panel flex items-center ${compact ? 'text-[10.5px]' : 'text-[11px]'} font-semibold tracking-wider`}>
          <button
            type="button"
            aria-pressed={rideStyle === 'snowboard'}
            onClick={() => onRideStyleChange('snowboard')}
            className={`relative ${compact ? 'min-h-[34px] px-2.5 py-1.5' : 'px-3 py-2'} whitespace-nowrap transition-colors ${
              rideStyle === 'snowboard' ? 'bg-white text-[#0a0c10] font-bold' : 'text-white/70 hover:text-white hover:bg-white/5'
            }`}
          >
            {compact ? '单板' : '单板 BOARD'}
            {rideStyle === 'snowboard' && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
          </button>
          <button
            type="button"
            aria-pressed={rideStyle === 'ski'}
            onClick={() => onRideStyleChange('ski')}
            className={`relative ${compact ? 'min-h-[34px] px-2.5 py-1.5' : 'px-3 py-2'} border-l border-white/10 whitespace-nowrap transition-colors ${
              rideStyle === 'ski' ? 'bg-white text-[#0a0c10] font-bold' : 'text-white/70 hover:text-white hover:bg-white/5'
            }`}
          >
            {compact ? '双板' : '双板 SKI'}
            {rideStyle === 'ski' && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e63b2e]" />}
          </button>
          {!compact && (
            <button
              type="button"
              onClick={onToggleStance}
              title={
                rideStyle === 'snowboard'
                  ? `切换单板前向脚 [T] · 当前：${effectiveStance === 'regular' ? '左脚在前 (Regular)' : '右脚在前 (Goofy)'}${ridingSwitch ? ' · 反脚倒滑中' : ''}`
                  : `切换双板正滑/倒滑 [T] · 当前：${ridingSwitch ? '倒滑 Switch' : '正滑 Forward'}`
              }
              className={`relative px-2.5 py-2 border-l border-white/10 whitespace-nowrap transition-colors ${
                ridingSwitch
                  ? 'bg-[#e63b2e] text-white font-bold'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              {rideStyle === 'snowboard'
                ? effectiveStance === 'regular'
                  ? ridingSwitch
                    ? '左脚 SW'
                    : '左脚 REG'
                  : ridingSwitch
                    ? '右脚 SW'
                    : '右脚 GFY'
                : ridingSwitch
                  ? '倒滑 SW'
                  : '正滑'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleWardrobe}
          title="角色穿搭换装 [O]"
          className={`game-panel ${compact ? 'min-h-[34px] px-2.5 py-1.5 text-[10.5px]' : 'px-2.5 py-2 text-[11px]'} flex items-center gap-1 font-semibold tracking-wider whitespace-nowrap transition-colors ${
            wardrobeOpen ? 'bg-white text-[#0a0c10]' : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <Shirt className="w-3.5 h-3.5 shrink-0" />
          <span>穿搭</span>
          <span
            className="w-2.5 h-2.5 border border-white/30 shrink-0"
            style={{ backgroundColor: curOutfit.swatchPrimary }}
          />
        </button>

        <button
          type="button"
          onClick={onToggleDrawer}
          className={`game-panel ${compact ? 'min-h-[34px] px-2.5 py-1.5 text-[10.5px]' : 'px-3 py-2 text-[11px]'} flex items-center gap-1 font-semibold tracking-wider whitespace-nowrap transition-colors ${
            drawerOpen ? 'bg-white text-[#0a0c10]' : 'text-white/80 hover:text-white hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? '设置' : '环境 / 设置'}</span>
        </button>

        {!compact && (
          <>
            <button
              type="button"
              onClick={onCycleBgm}
              title={`切换背景音乐 [N] · 当前：${curBgm.subtitle}`}
              className={`game-panel px-2.5 py-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider whitespace-nowrap transition-colors ${
                bgmTrackId === 'off' ? 'text-white/45 hover:text-white/80' : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>{curBgm.label}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? '开启音乐与滑雪音效' : '全局静音'}
              className="game-panel p-2 text-white/75 hover:text-white transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-white/40" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </>
        )}
      </div>
    </header>
  );
});
