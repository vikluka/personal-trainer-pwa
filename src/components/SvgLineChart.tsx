import { formatWeightRu } from '../engine/numberParser';

export interface ChartPoint {
  label: string;
  value: number;
}

interface SvgLineChartProps {
  points: ChartPoint[];
  unit: string;
  color?: 'gold' | 'sky' | 'success';
  emptyText?: string;
}

export function SvgLineChart({
  points,
  unit,
  color = 'gold',
  emptyText = 'Нужно хотя бы 2 тренировки для графика',
}: SvgLineChartProps) {
  if (points.length < 2) {
    return (
      <div className="chart-empty">
        <p className="card-text" style={{ fontSize: 14 }}>{emptyText}</p>
      </div>
    );
  }

  const width = 320;
  const height = 148;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const vals = points.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = rawMax - rawMin || Math.max(1, rawMax * 0.2);
  const minVal = Math.max(0, rawMin - span * 0.12);
  const maxVal = rawMax + span * 0.12;
  const range = maxVal - minVal || 1;

  const coords = points.map((p, i) => ({
    x: padL + (i / (points.length - 1)) * innerW,
    y: padT + innerH - ((p.value - minVal) / range) * innerH,
    ...p,
  }));

  const pathD = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaD = `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const strokeVar =
    color === 'sky' ? 'var(--sky)' : color === 'success' ? 'var(--success)' : 'var(--gold)';
  const fillVar =
    color === 'sky'
      ? 'var(--sky-soft)'
      : color === 'success'
        ? 'var(--success-soft)'
        : 'var(--gold-soft)';

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img">
        {/* Horizontal guides */}
        <line x1={padL} y1={padT} x2={width - padR} y2={padT} stroke="var(--line)" strokeDasharray="3 3" />
        <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="var(--line)" />
        <text x={padL - 6} y={padT + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
          {formatWeightRu(rawMax)}
        </text>
        <text x={padL - 6} y={padT + innerH + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
          {formatWeightRu(rawMin)}
        </text>

        <path d={areaD} fill={fillVar} />
        <path d={pathD} fill="none" stroke={strokeVar} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r="3.6" fill="var(--surface-100)" stroke={strokeVar} strokeWidth="2.2" />
        ))}

        {/* First & last x labels */}
        <text x={coords[0].x} y={height - 8} textAnchor="start" fontSize="10" fill="var(--ink-muted)">
          {coords[0].label}
        </text>
        <text x={coords[coords.length - 1].x} y={height - 8} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
          {coords[coords.length - 1].label}
        </text>
      </svg>
      <div className="chart-summary">
        <span>Старт: <strong>{formatWeightRu(vals[0])} {unit}</strong></span>
        <span>Последний: <strong style={{ color: strokeVar }}>{formatWeightRu(vals[vals.length - 1])} {unit}</strong></span>
      </div>
    </div>
  );
}
