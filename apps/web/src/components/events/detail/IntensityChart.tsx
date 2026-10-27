import type { TrackPoint } from '@terra/shared';
import { useMemo, useState } from 'react';
import { ktToKmh } from '../../../lib/hazardFormat';

/** Saffir-Simpson thresholds in knots, drawn as faint reference lines. */
const BANDS = [
  { kt: 34, label: 'TS' },
  { kt: 64, label: 'C1' },
  { kt: 96, label: 'C3' },
  { kt: 137, label: 'C5' },
];

/**
 * Wind over time: the observed track (solid) and the official forecast
 * (dashed). One series, one axis, hover for each point.
 */
export function IntensityChart({
  past,
  forecast,
  units,
}: {
  past: TrackPoint[];
  forecast: TrackPoint[];
  units: 'kmh' | 'kt';
}) {
  const [hover, setHover] = useState<number | null>(null);
  const points = useMemo(
    () => [...past, ...forecast].filter((p) => p.windKt != null),
    [past, forecast],
  );
  if (points.length < 2) return null;

  const W = 340;
  const H = 120;
  const pad = { l: 26, r: 8, t: 8, b: 18 };
  const t0 = Date.parse(points[0]!.time);
  const t1 = Date.parse(points[points.length - 1]!.time);
  const maxKt = Math.max(70, ...points.map((p) => p.windKt ?? 0)) * 1.08;
  const x = (t: string) =>
    pad.l + ((Date.parse(t) - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
  const y = (kt: number) => H - pad.b - (kt / maxKt) * (H - pad.t - pad.b);
  const line = (list: TrackPoint[]) =>
    list
      .filter((p) => p.windKt != null)
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(1)},${y(p.windKt!).toFixed(1)}`)
      .join(' ');
  const lastPast = past.filter((p) => p.windKt != null).at(-1);
  const forecastPath = line(lastPast ? [lastPast, ...forecast] : forecast);
  const nowX = lastPast ? x(lastPast.time) : null;
  const fmt = (kt: number) => (units === 'kmh' ? `${ktToKmh(kt)} km/h` : `${kt} kt`);
  const h = hover != null ? points[hover] : null;

  return (
    <figure className="relative m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Wind speed over time, observed and forecast"
      >
        {BANDS.filter((b) => b.kt < maxKt).map((b) => (
          <g key={b.kt}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(b.kt)}
              y2={y(b.kt)}
              stroke="var(--color-line)"
              strokeDasharray="2 4"
            />
            <text x={pad.l - 4} y={y(b.kt) + 3} textAnchor="end" className="fill-ink-3 text-[9px]">
              {b.label}
            </text>
          </g>
        ))}
        {nowX != null && (
          <line x1={nowX} x2={nowX} y1={pad.t} y2={H - pad.b} stroke="var(--color-line-strong)" />
        )}
        {nowX != null && (
          // Inside the plot: to the left of the line when the line is near the right edge.
          <text
            x={nowX > W - 40 ? nowX - 4 : nowX + 4}
            y={pad.t + 8}
            textAnchor={nowX > W - 40 ? 'end' : 'start'}
            className="fill-ink-3 text-[9px]"
          >
            Now
          </text>
        )}
        <path
          d={line(past)}
          fill="none"
          stroke="var(--color-hazard-cyclone)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d={forecastPath}
          fill="none"
          stroke="var(--color-hazard-cyclone)"
          strokeWidth="2"
          strokeDasharray="4 4"
          strokeLinejoin="round"
        />
        {points.map((p, i) => (
          <circle
            key={p.time}
            cx={x(p.time)}
            cy={y(p.windKt!)}
            r={hover === i ? 4 : 2.5}
            fill={hover === i ? 'var(--color-ink)' : 'var(--color-hazard-cyclone)'}
            stroke="var(--color-surface-solid)"
            strokeWidth="1.5"
          />
        ))}
        {points.map((p, i) => (
          <rect
            key={`hit-${p.time}`}
            x={x(p.time) - 8}
            y={pad.t}
            width={16}
            height={H - pad.t - pad.b}
            fill="transparent"
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {h && (
        <div className="glass-strong pointer-events-none absolute top-0 right-0 rounded-sm px-2 py-1 text-xs">
          <span className="num font-semibold text-ink">{fmt(h.windKt!)}</span>{' '}
          <span className="text-ink-3">
            {new Date(h.time).toLocaleString(undefined, { weekday: 'short', hour: 'numeric' })}
          </span>
        </div>
      )}
      <figcaption className="mt-1 flex justify-between text-2xs text-ink-3">
        <span>Observed (solid) and forecast (dashed)</span>
        <span>{units === 'kmh' ? 'Sustained wind' : 'Max sustained wind, kt'}</span>
      </figcaption>
    </figure>
  );
}
