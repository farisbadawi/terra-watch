import type { TrackPoint } from '@terra/shared';
import { useMemo, useState, type PointerEvent } from 'react';
import { ktToKmh } from '../../../lib/hazardFormat';
import { useNow } from '../../../lib/hooks';
import { useTimeFormat } from './useTimeFormat';
import { windSub } from './text';

/** Saffir-Simpson thresholds in knots, drawn as faint reference lines. */
const BANDS = [
  { kt: 34, code: 'TS', words: 'Storm' },
  { kt: 64, code: 'C1', words: 'Cat 1' },
  { kt: 96, code: 'C3', words: 'Cat 3' },
  { kt: 137, code: 'C5', words: 'Cat 5' },
];

const W = 340;
const H = 132;
const DAY = 86_400_000;

/**
 * Wind over time: the observed track (solid) and the official forecast
 * (dashed). One series, one axis. Only the latest fix carries a marker, so
 * the lines read as lines; hovering marks any point and reads it out.
 */
export function IntensityChart({
  past,
  forecast,
  pro,
}: {
  past: TrackPoint[];
  forecast: TrackPoint[];
  pro: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const time = useTimeFormat();
  const now = useNow(60_000);
  const pad = { l: pro ? 28 : 40, r: 8, t: 10, b: 22 };
  // One point per time: NHC repeats the latest fix as the first forecast point.
  const points = useMemo(() => {
    const seen = new Set<number>();
    return [...past, ...forecast].filter((p) => {
      const t = Date.parse(p.time);
      if (p.windKt == null || seen.has(t)) return false;
      seen.add(t);
      return true;
    });
  }, [past, forecast]);
  if (points.length < 2) return null;

  const t0 = Date.parse(points[0]!.time);
  const t1 = Date.parse(points[points.length - 1]!.time);
  const maxKt = Math.max(70, ...points.map((p) => p.windKt ?? 0)) * 1.08;
  const xAt = (ms: number) => pad.l + ((ms - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
  const x = (t: string) => xAt(Date.parse(t));
  const y = (kt: number) => H - pad.b - (kt / maxKt) * (H - pad.t - pad.b);
  const line = (list: TrackPoint[]) =>
    list
      .filter((p) => p.windKt != null)
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(1)},${y(p.windKt!).toFixed(1)}`)
      .join(' ');
  const lastPast = past.filter((p) => p.windKt != null).at(-1);
  const forecastPath = line(lastPast ? [lastPast, ...forecast] : forecast);
  const nowX = lastPast ? x(lastPast.time) : null;
  // The line marks the latest fix; it only says "Now" while that fix is recent.
  const nowLabel = lastPast && now - Date.parse(lastPast.time) < 12 * 3_600_000 ? 'Now' : 'Latest';
  const hasForecast = forecast.some((p) => p.windKt != null);
  const h = hover != null ? points[hover] : null;

  // Day ticks along the bottom, at most five, at midnight (UTC for forecasters).
  const ticks: number[] = [];
  const stepDays = Math.max(1, Math.ceil((t1 - t0) / DAY / 5));
  const day = new Date(t0);
  if (pro) day.setUTCHours(24, 0, 0, 0);
  else day.setHours(24, 0, 0, 0);
  while (day.getTime() <= t1) {
    const tx = xAt(day.getTime());
    if (tx > pad.l + 14 && tx < W - pad.r - 14) ticks.push(day.getTime());
    // Until the first tick fits, try the next day rather than skipping a whole step.
    const n = ticks.length ? stepDays : 1;
    if (pro) day.setUTCDate(day.getUTCDate() + n);
    else day.setDate(day.getDate() + n);
  }
  const tickLabel = (t: number) =>
    new Date(t).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(pro ? { timeZone: 'UTC' } : {}),
    });

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.time) - px) < Math.abs(x(points[best]!.time) - px)) best = i;
    });
    setHover(best);
  };
  const hx = h ? x(h.time) : 0;

  return (
    <figure className="relative m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible"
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
              stroke="var(--color-line-strong)"
              strokeDasharray="2 4"
            />
            <text
              x={pad.l - 6}
              y={y(b.kt) + 4}
              textAnchor="end"
              className="num fill-ink-3 text-[11px]"
            >
              {pro ? b.code : b.words}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <text
            key={t}
            x={xAt(t)}
            y={H - 5}
            textAnchor="middle"
            className="num fill-ink-3 text-[11px]"
          >
            {tickLabel(t)}
          </text>
        ))}
        {nowX != null && (
          <>
            <line x1={nowX} x2={nowX} y1={pad.t} y2={H - pad.b} stroke="var(--color-line-strong)" />
            {/* Inside the plot: to the left of the line when the line is near the right edge. */}
            <text
              x={nowX > W - 40 ? nowX - 5 : nowX + 5}
              y={pad.t + 9}
              textAnchor={nowX > W - 40 ? 'end' : 'start'}
              className="fill-ink-3 text-[11px]"
            >
              {nowLabel}
            </text>
          </>
        )}
        <path
          d={line(past)}
          fill="none"
          stroke="var(--color-hazard-cyclone)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={forecastPath}
          fill="none"
          stroke="var(--color-hazard-cyclone)"
          strokeWidth="2"
          strokeDasharray="4 4"
          strokeLinejoin="round"
        />
        {h && (
          <line
            x1={hx}
            x2={hx}
            y1={pad.t}
            y2={H - pad.b}
            stroke="var(--color-ink-3)"
            strokeOpacity="0.5"
          />
        )}
        {lastPast && (
          <circle
            cx={x(lastPast.time)}
            cy={y(lastPast.windKt!)}
            r={3.5}
            fill="var(--color-hazard-cyclone)"
            stroke="var(--color-surface-solid)"
            strokeWidth="1.5"
          />
        )}
        {h && (
          <circle
            cx={hx}
            cy={y(h.windKt!)}
            r={4}
            fill="var(--color-ink)"
            stroke="var(--color-surface-solid)"
            strokeWidth="1.5"
          />
        )}
        <rect
          x={pad.l}
          y={pad.t}
          width={W - pad.l - pad.r}
          height={H - pad.t - pad.b}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {/* Hovering reads the point out where the legend sits, so nothing covers the plot. */}
      <figcaption className="mt-2 flex h-4 items-center justify-between gap-3 text-2xs text-ink-3">
        {h ? (
          <>
            <span className="num">{time(h.time)}</span>
            <span className="num">
              <span className="text-xs font-semibold text-ink">{ktToKmh(h.windKt!)} km/h</span>{' '}
              {windSub(h.windKt!, pro)}
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-3">
              <LegendSwatch label="Observed" />
              {hasForecast && <LegendSwatch label="Forecast" dashed />}
            </span>
            <span>Sustained wind</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}

function LegendSwatch({ label, dashed = false }: { label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg viewBox="0 0 16 2" className="h-0.5 w-4" aria-hidden>
        <line
          x1="0"
          x2="16"
          y1="1"
          y2="1"
          stroke="var(--color-hazard-cyclone)"
          strokeWidth="2"
          strokeDasharray={dashed ? '4 4' : undefined}
        />
      </svg>
      {label}
    </span>
  );
}
