import React, { useMemo } from 'react';
import type { TrailData } from '../types';
import { DIFFICULTY_INFO } from '../types';

interface MinimapProps {
  trails: TrailData[];
  selectedTrailId: string | null;
  locationLabel?: string;
  playerX?: number;
  playerZ?: number;
  headingDeg?: number;
  showPlayer: boolean;
  onDropIn?: (worldX: number, worldZ: number) => void;
}

/** Minimalist monochrome topographic radar minimap (Click anywhere to Helicopter Drop-In!) */
export const Minimap: React.FC<MinimapProps> = ({
  trails,
  selectedTrailId,
  locationLabel = 'ALTAY · 1325M',
  playerX = 0,
  playerZ = 0,
  headingDeg = 0,
  showPlayer,
  onDropIn,
}) => {
  const bounds = useMemo(() => {
    let rawMinX = Infinity, rawMaxX = -Infinity, rawMinZ = Infinity, rawMaxZ = -Infinity;
    let peakY = -Infinity, peakX = 0, peakZ = 0;
    for (const t of trails) {
      for (const p of t.points) {
        if (p[0] < rawMinX) rawMinX = p[0];
        if (p[0] > rawMaxX) rawMaxX = p[0];
        if (p[2] < rawMinZ) rawMinZ = p[2];
        if (p[2] > rawMaxZ) rawMaxZ = p[2];
        if (p[1] > peakY) {
          peakY = p[1];
          peakX = p[0];
          peakZ = p[2];
        }
      }
    }
    if (!Number.isFinite(rawMinX)) {
      return { minX: -950, maxX: 1850, minZ: -1950, maxZ: 2400, spanX: 2800, spanZ: 4350, peakX: 1265, peakZ: 185 };
    }
    const cx = (rawMinX + rawMaxX) * 0.5;
    const cz = (rawMinZ + rawMaxZ) * 0.5;
    let sx = Math.max(800, (rawMaxX - rawMinX) * 1.24);
    let sz = Math.max(900, (rawMaxZ - rawMinZ) * 1.24);
    // Preserve aspect ratio with 148x168 SVG viewport so trail curves are undistorted
    const targetAspect = 148 / 168;
    if (sx / sz > targetAspect) {
      sz = sx / targetAspect;
    } else {
      sx = sz * targetAspect;
    }
    return {
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
      spanX: sx,
      spanZ: sz,
      peakX,
      peakZ,
    };
  }, [trails]);

  const { minX, minZ, spanX, spanZ, peakX, peakZ } = bounds;

  const toSvg = (x: number, z: number): [number, number] => {
    const sx = ((x - minX) / spanX) * 148 + 6;
    const sy = ((z - minZ) / spanZ) * 168 + 6;
    return [sx, sy];
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onDropIn) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * 160;
    const sy = ((e.clientY - rect.top) / rect.height) * 180;
    const wx = minX + ((sx - 6) / 148) * spanX;
    const wz = minZ + ((sy - 6) / 168) * spanZ;
    onDropIn(wx, wz);
  };

  const [px, py] = toSvg(playerX, playerZ);
  const [sumSx, sumSy] = toSvg(peakX, peakZ);

  return (
    <div className="fixed top-20 right-5 z-20 game-surface p-2 pointer-events-auto hidden md:block">
      <div className="flex items-center justify-between px-0.5 mb-1 text-[9px] font-mono tracking-[0.16em] text-white/60 uppercase">
        <span>TOPO MAP</span>
        <span className="text-white/45">点击空降 · N ↑</span>
      </div>
      <svg
        width="160"
        height="180"
        viewBox="0 0 160 180"
        onClick={handleMapClick}
        className="bg-black/45 border border-white/10 cursor-crosshair hover:border-white/30 transition-colors"
      >
        <text x="8" y="16" fill="rgba(255,255,255,0.48)" fontSize="6.8" fontFamily="monospace">
          {locationLabel}
        </text>

        {trails.map((t) => {
          if (t.points.length < 2) return null;
          const info = DIFFICULTY_INFO[t.difficulty] ?? DIFFICULTY_INFO.intermediate;
          const active = t.id === selectedTrailId;
          const d = t.points
            .filter((_, i) => i % 2 === 0 || i === t.points.length - 1)
            .map((p, idx) => {
              const [sx, sy] = toSvg(p[0], p[2]);
              return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
            })
            .join(' ');
          const isBlack = t.difficulty === 'expert';
          return (
            <g key={t.id}>
              {isBlack && !active && (
                <path
                  d={d}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={t.featured ? 2.6 : 1.9}
                  strokeOpacity={0.72}
                  strokeLinecap="round"
                />
              )}
              <path
                d={d}
                fill="none"
                stroke={active ? '#ffffff' : info.color}
                strokeWidth={active ? 2.2 : t.featured ? 1.35 : 0.9}
                strokeOpacity={active ? 1 : isBlack ? 0.95 : 0.65}
                strokeLinecap="round"
              />
            </g>
          );
        })}

        <circle cx={sumSx} cy={sumSy} r="2.6" fill="#ffffff" stroke="#e63b2e" strokeWidth="0.9" />

        {showPlayer && (
          <g transform={`translate(${px}, ${py}) rotate(${headingDeg})`}>
            <polygon points="0,-5 3.5,4 0,2 -3.5,4" fill="#e63b2e" stroke="#ffffff" strokeWidth="0.8" />
          </g>
        )}
      </svg>
    </div>
  );
};
