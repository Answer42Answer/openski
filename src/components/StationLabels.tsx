import { memo } from 'react';
import type { ScreenPin } from '../engine/SkiEngine';

interface Props {
  pins: ScreenPin[];
  width: number;
  height: number;
  compact: boolean;
  focusedLift: string | null;
}

interface Label {
  pin: ScreenPin;
  x: number;
  y: number;
  w: number;
}

// The four short conveyors at the beginner area share almost the same pixels.
// Keep the individual termini available when inspecting a row in the lift list.
function visiblePins(pins: ScreenPin[], focusedLift: string | null) {
  const visible = pins.filter(p => p.visible);
  const result = visible.filter(p => p.kind !== 'carpet_station');
  const carpets = visible.filter(p => p.kind === 'carpet_station');
  const focused = carpets.filter(p => p.liftId === focusedLift);
  if (focused.length) return [...focused, ...result];
  if (carpets.length) {
    const codes = [...new Set(carpets.map(p => p.name.split(' ')[0]))];
    result.push({
      id: 'carpets', kind: 'carpets', name: '魔毯 ' + codes.join(' · '), sub: '', visible: true,
      x: carpets.reduce((n, p) => n + p.x, 0) / carpets.length,
      y: carpets.reduce((n, p) => n + p.y, 0) / carpets.length,
    });
  }
  return result;
}

// Check a leader against a label on the horizontal, vertical and line-normal axes.
function crossesLabel(line: Label, box: Label, h: number) {
  const { pin, x, y } = line;
  const dx = x - pin.x, dy = y - pin.y;
  return Math.abs(x + pin.x - 2 * box.x) <= Math.abs(dx) + box.w &&
    Math.abs(y + pin.y - 2 * box.y) <= Math.abs(dy) + h &&
    2 * Math.abs(dx * (box.y - pin.y) - dy * (box.x - pin.x)) <= Math.abs(dx) * h + Math.abs(dy) * box.w;
}

// Move only the labels, leaving the projected station markers in place.
function place(pins: ScreenPin[], width: number, height: number, compact: boolean, h: number) {
  const labels: Label[] = [];
  const left = compact ? 8 : 340;
  const top = compact ? 54 : 106;
  const bottom = height - (compact ? 58 : 82);
  const gap = compact ? 3 : 6;
  for (const pin of pins) {
    const w = pin.kind === 'carpets' ? 126 : pin.kind === 'carpet_station' ? (compact ? 76 : 116)
      : pin.liftId ? (compact ? 56 : 96) : (compact ? 98 : 144);
    const direction = pin.name.endsWith('下站') ? 1 : -1;
    let best: Label | undefined;
    let score = Infinity;
    // Prefer a short vertical leader, then fan adjacent labels to either side.
    for (const row of [1, -1, 0, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      const y = Math.round(Math.max(top + h / 2, Math.min(bottom - h / 2, pin.y + row * (h + gap))));
      const right = width - (!compact && y < 314 ? 206 : 10);
      for (const column of [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2]) {
        const x = Math.round(Math.max(left + w / 2, Math.min(right - w / 2, pin.x + column * (w + gap))));
        // Clear the weather strip and collapsed panels on landscape phones.
        if (compact && y < 100 && (x - w / 2 < 145 || x + w / 2 > width - 100 ||
          Math.abs(x - width / 2) < 98 + w / 2)) continue;
        let cost = Math.hypot(x - pin.x, y - pin.y) + (row * direction > 0 ? 0 : 12);
        if (cost >= score || labels.some(l => Math.abs(l.x - x) < (w + l.w) / 2 + gap && Math.abs(l.y - y) < h + gap)) continue;
        if (pins.some(p => Math.abs(p.x - x) < w / 2 + 6 && Math.abs(p.y - y) < h / 2 + 6)) continue;
        const candidate = { pin, x, y, w };
        // Only route through a label when all clear placements are occupied.
        if (labels.some(l => crossesLabel(candidate, l, h) || crossesLabel(l, candidate, h))) cost += width;
        if (cost >= score) continue;
        best = candidate;
        score = cost;
      }
    }
    if (best) labels.push(best);
  }
  return labels;
}

export const StationLabels = memo(function StationLabels({ pins, width, height, compact, focusedLift }: Props) {
  const points = visiblePins(pins, focusedLift);
  const h = compact ? 20 : 24;
  const labels = place(points, width, height, compact, h);
  const ends = points.filter(p => p.liftId === focusedLift);
  return (
    <svg className="fixed inset-0 w-full h-full pointer-events-none z-10" aria-label="沙盘索道站点">
      {ends.length === 2 && (
        <line x1={ends[0].x} y1={ends[0].y} x2={ends[1].x} y2={ends[1].y}
          stroke="#ffda5e" strokeDasharray="6 3" strokeWidth="3" />
      )}
      {labels.map(({ pin, x, y }) => (
        <g key={pin.id}>
          <line x1={pin.x} y1={pin.y} x2={x} y2={y} stroke="#10151d" strokeWidth="2.5" opacity=".6" />
          <line x1={pin.x} y1={pin.y} x2={x} y2={y} stroke="white" strokeWidth="1" />
          <rect x="-3" y="-3" width="6" height="6" transform={`translate(${pin.x} ${pin.y}) rotate(45)`}
            fill={pin.liftId === focusedLift ? '#ffda5e' : '#e63b2e'} stroke="white" />
        </g>
      ))}
      {labels.map(({ pin, x, y, w }) => {
        const active = pin.liftId === focusedLift;
        return (
          <g key={pin.id} transform={`translate(${x} ${y})`}>
            <rect x={-w/2} y={-h/2} width={w} height={h} stroke={active ? '#ffda5e' : '#ffffff55'}
              fill={active ? '#ffda5e' : '#0a0c10ed'} />
            <text textAnchor="middle" dy=".35em" fontSize={compact ? 10 : 11} fontWeight="600" fill={active ? '#17130a' : 'white'}>
              {pin.name}
              {!compact && pin.sub && <tspan dx="6" opacity=".72" className="font-mono" fontSize="10">{pin.sub}</tspan>}
            </text>
          </g>
        );
      })}
    </svg>
  );
});
