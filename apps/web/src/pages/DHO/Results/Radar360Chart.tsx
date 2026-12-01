import React, { useState } from 'react';

export interface RadarPillarDatum {
  pillar: string;
  pillar_label: string;
  SELF: number | null;
  LEADER_TO_SUBORDINATE: number | null;
  SUBORDINATE_TO_LEADER: number | null;
  PEER: number | null;
  OVERALL: number | null;
}

interface Radar360ChartProps {
  data: RadarPillarDatum[];
  size?: number;
}

type SeriesKey = 'OVERALL' | 'SELF' | 'LEADER_TO_SUBORDINATE' | 'SUBORDINATE_TO_LEADER' | 'PEER';

const SERIES_META: Array<{
  key: SeriesKey;
  label: string;
  stroke: string;
  fill: string;
  dashed?: boolean;
}> = [
  { key: 'OVERALL', label: 'Média Geral', stroke: '#1a44f5', fill: 'rgba(26, 68, 245, 0.14)' },
  { key: 'SELF', label: 'Autoavaliação', stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.10)', dashed: true },
  { key: 'LEADER_TO_SUBORDINATE', label: 'Líderes', stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.10)' },
  { key: 'SUBORDINATE_TO_LEADER', label: 'Liderados', stroke: '#8b5cf6', fill: 'rgba(139, 92, 246, 0.10)' },
  { key: 'PEER', label: 'Pares', stroke: '#0284c7', fill: 'rgba(2, 132, 199, 0.10)' },
];

export const Radar360Chart: React.FC<Radar360ChartProps> = ({ data, size = 340 }) => {
  const [visibleSeries, setVisibleSeries] = useState<Set<SeriesKey>>(
    () => new Set<SeriesKey>(['OVERALL', 'SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER'])
  );

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const count = Math.max(3, data.length);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const levels = [1, 2, 3, 4, 5];

  const polarToXY = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (Math.max(0, Math.min(5, value)) / 5) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = (values: number[]) =>
    values
      .map((v, i) => {
        const pt = polarToXY(i, v);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="w-full flex justify-center overflow-x-auto">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="max-w-full h-auto select-none"
          role="img"
          aria-label="Gráfico Radar 360º por pilar de competência"
        >
          {/* Anéis concêntricos (1 a 5) */}
          {levels.map((lvl) => (
            <polygon
              key={lvl}
              points={polygonPoints(Array(count).fill(lvl))}
              fill={lvl === 5 ? '#f8fafc' : 'none'}
              stroke="#e2e8f0"
              strokeWidth={lvl === 5 ? 1.5 : 1}
            />
          ))}

          {/* Números dos anéis no eixo superior */}
          {levels.map((lvl) => {
            const pt = polarToXY(0, lvl);
            return (
              <text
                key={`lbl-${lvl}`}
                x={pt.x + 6}
                y={pt.y + 3}
                fontSize="9"
                fontWeight="600"
                fill="#94a3b8"
              >
                {lvl}
              </text>
            );
          })}

          {/* Eixos radiais + Rótulos dos Pilares */}
          {data.map((d, idx) => {
            const outer = polarToXY(idx, 5);
            const labelPt = polarToXY(idx, 6.05);
            const anchor =
              Math.abs(labelPt.x - cx) < 12 ? 'middle' : labelPt.x > cx ? 'start' : 'end';
            const shortLabel = d.pillar_label.split('&')[0].trim();

            return (
              <g key={d.pillar}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="#cbd5e1"
                  strokeWidth={1}
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#334155"
                >
                  {shortLabel}
                </text>
              </g>
            );
          })}

          {/* Polígonos das séries ativas */}
          {SERIES_META.map((s) => {
            if (!visibleSeries.has(s.key)) return null;
            const rawVals = data.map((d) => d[s.key]);
            if (rawVals.every((v) => v === null || v === undefined)) return null;
            const numericVals = rawVals.map((v) => (v !== null && v !== undefined ? Number(v) : 0));

            return (
              <g key={s.key}>
                <polygon
                  points={polygonPoints(numericVals)}
                  fill={s.fill}
                  stroke={s.stroke}
                  strokeWidth={s.key === 'OVERALL' ? 2.5 : 1.8}
                  strokeDasharray={s.dashed ? '5 3' : undefined}
                />
                {numericVals.map((v, i) => {
                  if (rawVals[i] === null || rawVals[i] === undefined) return null;
                  const pt = polarToXY(i, v);
                  return (
                    <circle
                      key={`${s.key}-${i}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={s.key === 'OVERALL' ? 3.5 : 2.8}
                      fill={s.stroke}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    >
                      <title>{`${s.label} — ${data[i].pillar_label}: ${v.toFixed(2)}`}</title>
                    </circle>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legenda interativa */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SERIES_META.map((s) => {
          const active = visibleSeries.has(s.key);
          const hasAnyData = data.some((d) => d[s.key] !== null && d[s.key] !== undefined);
          return (
            <button
              key={s.key}
              type="button"
              disabled={!hasAnyData}
              onClick={() => toggleSeries(s.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                active
                  ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                  : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.stroke }}
              />
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
