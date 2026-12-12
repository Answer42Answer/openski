import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Layers, Play, Satellite, X } from 'lucide-react';
import type { ResortData, TrailData } from '../types';
import { assetUrl } from '../utils/assetUrl';

interface Props {
  satellite: NonNullable<ResortData['satellite']>;
  resort: ResortData;
  active: TrailData;
  onSelect: (trail: TrailData) => void;
  onClose: () => void;
  onSki: (trail: TrailData) => void;
}

// Both the raster and vector paths are in local meters, with north at -Z.
function path(points: number[][]) {
  return points.map(([x, , z]) => x + ',' + z).join(' ');
}

export function SatelliteCompare({ satellite, resort, active, onSelect, onClose, onSki }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [layer, setLayer] = useState(satellite.layers[0]);
  const [overlay, setOverlay] = useState(true);
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  const trails = useMemo(() => [...resort.trails].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })), [resort]);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  const half = satellite.sideM / 2;
  const xs = active.points.map(p => p[0]), zs = active.points.map(p => p[2]);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cz = (Math.max(...zs) + Math.min(...zs)) / 2;
  const span = zoom ? Math.max(650, Math.max(...xs) - Math.min(...xs) + 350, Math.max(...zs) - Math.min(...zs) + 350) : satellite.sideM;
  const origin = (c: number) => Math.max(-half, Math.min(half - span, c - span / 2));
  const left = origin(cx), top = origin(cz);
  const start = active.points[0], end = active.points[active.points.length - 1];
  const select = (t: TrailData) => { setOverlay(true); onSelect(t); };
  const button = (on: boolean) => 'px-2 py-2 text-xs font-medium transition ' + (on ? 'bg-white text-black' : 'bg-white/5 text-white/75 hover:bg-white/15');

  return (
    <dialog ref={dialog} aria-label="卫星对照" onCancel={onClose} onKeyDown={e => e.stopPropagation()}
      className="m-auto max-w-[96vw] max-h-[94dvh] border border-white/20 bg-[#10151d] text-white shadow-2xl backdrop:bg-black/75">
      <div className="flex" style={{ height: 'min(88dvh, 780px, 96vw - 252px)' }}>
        <div className="relative aspect-square h-full bg-[#0c1621] isolate">
          <svg className="w-full h-full" viewBox={[left, top, span, span].join(' ')} aria-label="雪场卫星影像与线路">
            <image key={layer.date} href={assetUrl(layer.path)} x={-half} y={-half} width={half * 2} height={half * 2}
              onError={() => setFailed(true)} opacity=".91" />
            {overlay && <>
              {trails.map(t => (
                <g key={t.id} className="cursor-pointer group" onClick={() => select(t)}>
                  <title>{t.name}</title>
                  <polyline points={path(t.points)} fill="none" vectorEffect="non-scaling-stroke"
                    className="stroke-sky-400 group-hover:stroke-white" strokeWidth="1.6" strokeLinejoin="round" />
                  <polyline points={path(t.points)} fill="none" stroke="transparent" vectorEffect="non-scaling-stroke" strokeWidth="10" />
                </g>
              ))}
              <g pointerEvents="none">
                {resort.lifts.map(lift => (
                  <g key={lift.id}>
                    <polyline points={path(lift.pylons)} fill="none" stroke="#ff6f48" strokeWidth="2"
                      strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
                    {[lift.pylons[0], lift.pylons[lift.pylons.length - 1]].map(([x, , z], i) => (
                      <rect key={i} x={x - span * .005} y={z - span * .005} width={span * .01} height={span * .01} fill="#ff6f48" />
                    ))}
                  </g>
                ))}
                <polyline points={path(active.points)} fill="none" stroke="#30240b" strokeWidth="5"
                  strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <polyline points={path(active.points)} fill="none" stroke="#ffda5e" strokeWidth="3"
                  strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                {[start, end].map(([x, , z], i) => (
                  <circle key={i} cx={x} cy={z} r={span * .009} fill={i ? '#111827' : '#ffda5e'}
                    stroke="white" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            </>}
            <g transform={`translate(${left + span * .05} ${top + span * .94})`} className="game-text-shadow">
              <path d="M0 -15 V0 H200 V-15" stroke="white" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              <text y={-span * .018} fill="white" fontSize={span * .023}>200 m</text>
            </g>
          </svg>
          <span className="absolute top-3 left-3 text-xs font-bold flex items-center game-text-shadow"><ArrowUp size={17}/> N</span>
          {failed && <span className="absolute top-1/2 left-3 bg-black/80 p-2 text-xs">影像未加载，请切换日期重试</span>}
          <div className="absolute right-3 bottom-3 bg-black/70 flex">
            <button className={button(!zoom)} aria-pressed={!zoom} onClick={() => setZoom(false)}>全山</button>
            <button className={button(zoom)} aria-pressed={zoom} onClick={() => setZoom(true)}>聚焦雪道</button>
          </div>
        </div>
        <div className="flex flex-col gap-4 w-[clamp(252px,23vw,302px)] overflow-y-auto touch-scroll-y px-4 py-4 sm:px-5 [@media(max-height:530px)]:gap-2 [@media(max-height:530px)]:py-2">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold flex items-center gap-2"><Satellite size={18} />卫星对照</h2>
            <button className="p-1 hover:bg-white/10" onClick={onClose} aria-label="关闭卫星对照"><X size={18}/></button>
          </div>
          <div className="text-xs text-white/65 [@media(max-height:530px)]:hidden">{resort.resort.name} · 北向上</div>
          <div>
            <div className="mb-2 text-xs text-white/60">Sentinel-2 · 10 米单波段影像</div>
            <div className="grid grid-cols-2 gap-1">
              {satellite.layers.map(l => <button key={l.date} className={button(layer === l)} aria-pressed={layer === l}
                onClick={() => { setLayer(l); setFailed(false); }}>{l.date}</button>)}
            </div>
          </div>
          <div>
            <button className="flex w-full items-center justify-between gap-2 text-sm" aria-pressed={overlay} onClick={() => setOverlay(v => !v)}>
              <span className="flex items-center gap-2"><Layers size={15} />叠加线路</span>
              <span className={`w-8 h-4 p-0.5 rounded-full ${overlay ? 'bg-[#e63b2e]' : 'bg-white/25'}`}>
                <span className={`block w-3 h-3 bg-white rounded-full transition-transform ${overlay ? 'translate-x-4' : ''}`}/>
              </span>
            </button>
            <div className="flex gap-3 mt-2 text-xs text-white/80">
              <span><b className="text-sky-400">━</b> 雪道</span><span><b className="text-[#ff6f48]">┄</b> 索道</span>
              <span><b className="text-[#ffda5e]">━</b> 已选</span>
            </div>
          </div>
          <div className="border-t border-white/15 pt-4 [@media(max-height:530px)]:pt-1">
            <select aria-label="选择雪道" value={active.id} className="bg-[#202935] text-white text-sm font-semibold w-full p-2"
              onChange={e => select(trails.find(t => t.id === e.target.value)!)}>
              {trails.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="mt-3 text-sm [@media(max-height:530px)]:mt-1">全长 {active.length} m · 落差 {active.verticalDrop} m</div>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65 [@media(max-height:530px)]:mt-0">
              {active.widthSamples ? `模型宽约 ${active.width} m · ${active.widthSamples} 个有效横截面` : `模型默认宽 ${active.width} m · 雪缘样本不足`}
            </p>
          </div>
          <button className="game-cta shrink-0 w-full flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold" onClick={() => onSki(active)}>
            <Play size={14} fill="currentColor" />开始滑降
          </button>
          <div className="mt-auto text-[11px] leading-relaxed text-white/55">
            <p>影像随积雪和阴影变化，不代表实时开放情况。雪道宽度为模拟估值。</p>
            <p className="mt-2">Contains modified Copernicus Sentinel data (2026) · © OpenStreetMap contributors</p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
