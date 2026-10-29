import type { GfsPoint } from '@terra/shared';
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '../ui/cn';
import { compass } from './verdict';
import { fmt, rainWord, type Units } from './units';

/** Where the wind comes from, as the eight compass points. */
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const timeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

interface Row {
  key: 'temp' | 'rain' | 'wind' | 'snow';
  label: string;
  height: number;
  values: number[];
  kind: 'line' | 'bars';
  color: string;
  /** Lowest top of the scale, so a drizzle never fills the row. */
  floorMax: number;
  zeroBased: boolean;
  text: (v: number) => string;
}

/**
 * The next 48 hours of GFS at a point: temperature, precipitation, and wind
 * (and snow on the ground, when there is any), each on its own scale, one
 * time axis under all of them. The crosshair snaps to the 3 hourly steps.
 */
export function GfsChart({
  points,
  units,
  now,
}: {
  points: GfsPoint[];
  units: Units;
  now: number;
}) {
  const { ref, width } = useWidth();
  const times = points.map((p) => Date.parse(p.valid));
  const nearestNow = times.reduce(
    (best, t, i) => (Math.abs(t - now) < Math.abs(times[best]! - now) ? i : best),
    0,
  );
  const [active, setActive] = useState<number | null>(null);
  const index = active ?? nearestNow;
  const [table, setTable] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [
      {
        key: 'temp',
        label: 'Temperature',
        height: 60,
        values: points.map((p) => p.tempC),
        kind: 'line',
        color: 'var(--color-ink)',
        floorMax: -Infinity,
        zeroBased: false,
        text: (v) => fmt.temp(v, units),
      },
      {
        key: 'rain',
        label: 'Precipitation',
        height: 48,
        values: points.map((p) => p.precipMmH),
        kind: 'bars',
        color: 'var(--color-hazard-flood)',
        floorMax: 2.5,
        zeroBased: true,
        text: (v) => fmt.rain(v, units),
      },
      {
        key: 'wind',
        label: 'Wind',
        height: 48,
        values: points.map((p) => p.windMs),
        kind: 'line',
        color: 'var(--color-ink-2)',
        floorMax: 8,
        zeroBased: true,
        text: (v) => fmt.wind(v, units),
      },
    ];
    if (points.some((p) => p.snowDepthCm >= 1))
      list.push({
        key: 'snow',
        label: 'Snow on the ground',
        height: 36,
        values: points.map((p) => p.snowDepthCm),
        kind: 'bars',
        color: 'var(--color-ink-3)',
        floorMax: 5,
        zeroBased: true,
        text: (v) => fmt.snow(v, units),
      });
    return list;
  }, [points, units]);

  if (points.length < 2) return null;
  const pad = { left: 2, right: 2 };
  const t0 = times[0]!;
  const t1 = times.at(-1)!;
  const x = (t: number) => pad.left + ((t - t0) / (t1 - t0)) * (width - pad.left - pad.right);
  const step = x(times[1]!) - x(times[0]!);
  const rowGap = 26;
  const axis = 20;
  const height = rows.reduce((h, r) => h + r.height + rowGap, 0) + axis;

  // Midnights in the viewer's time zone, for day labels.
  const days: number[] = [];
  const d = new Date(t0);
  d.setHours(24, 0, 0, 0);
  for (let t = d.getTime(); t < t1; t = new Date(t).setDate(new Date(t).getDate() + 1))
    days.push(t);

  const showNow = now > t0 && now < t1;
  const labels = [
    ...(showNow ? [{ t: now, text: 'Now' }] : []),
    ...days
      .filter((t) => !showNow || Math.abs(x(t) - x(now)) > 34)
      .map((t) => ({ t, text: dayFmt.format(t) })),
  ];

  const pick = (clientX: number, rect: DOMRect) => {
    const px = clientX - rect.left;
    let best = 0;
    times.forEach((t, i) => {
      if (Math.abs(x(t) - px) < Math.abs(x(times[best]!) - px)) best = i;
    });
    setActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(points.length - 1);
    else if (delta) setActive(Math.min(points.length - 1, Math.max(0, index + delta)));
    else return;
    e.preventDefault();
  };

  const p = points[index]!;
  const readout = `${timeFmt.format(times[index]!)}: ${fmt.temp(p.tempC, units)}, ${
    p.precipMmH < 0.1 ? 'dry' : `${rainWord(p.precipMmH)} ${fmt.rain(p.precipMmH, units)}`
  }, wind ${fmt.wind(p.windMs, units)} from the ${compass(p.windFromDeg)}`;

  let top = 0;
  return (
    <div ref={ref} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="num min-h-5 text-sm text-ink" aria-live="polite">
          {readout}
        </p>
        <button
          type="button"
          onClick={() => setTable((t) => !t)}
          aria-pressed={table}
          className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          {table ? 'Chart' : 'Table'}
        </button>
      </div>
      {table ? (
        <ForecastTable points={points} units={units} />
      ) : (
        <svg
          width={width}
          height={height}
          role="group"
          tabIndex={0}
          aria-label="GFS forecast chart. Use the left and right arrow keys to step through the hours."
          onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKey}
          className="block touch-pan-y overflow-visible rounded-md outline-offset-4"
        >
          {rows.map((row) => {
            const y0 = top + 16;
            top += row.height + rowGap;
            const lo = row.zeroBased ? 0 : Math.min(...row.values);
            const hi = Math.max(row.floorMax, ...row.values, lo + (row.zeroBased ? 0 : 4));
            const y = (v: number) => y0 + row.height - ((v - lo) / (hi - lo || 1)) * row.height;
            const max = Math.max(...row.values);
            const min = Math.min(...row.values);
            // The range rides the row's title, so no label ever sits on the marks.
            const range =
              row.key === 'temp'
                ? `${row.text(min)} to ${row.text(max)}`
                : row.key === 'rain' && max < 0.1
                  ? 'Dry'
                  : `Up to ${row.text(max)}`;
            const line = row.values
              .map((v, i) => `${i ? 'L' : 'M'}${x(times[i]!)},${y(v)}`)
              .join('');
            return (
              <g key={row.key}>
                <text x={0} y={y0 - 7} className="fill-ink-3 text-2xs font-medium">
                  {row.label}
                </text>
                <text x={width} y={y0 - 7} textAnchor="end" className="num fill-ink-2 text-2xs">
                  {range}
                </text>
                <line
                  x1={0}
                  x2={width}
                  y1={y0 + row.height + 0.5}
                  y2={y0 + row.height + 0.5}
                  stroke="var(--color-line-strong)"
                />
                {row.kind === 'bars' ? (
                  row.values.map((v, i) => {
                    const h = Math.max(0, y0 + row.height - y(v));
                    const w = Math.min(14, Math.max(3, step - 2));
                    if (h < 0.5) return null;
                    return (
                      <path
                        key={i}
                        d={roundedTop(
                          x(times[i]!) - w / 2,
                          y0 + row.height - h,
                          w,
                          h,
                          Math.min(3, h),
                        )}
                        fill={row.color}
                        opacity={i === index ? 1 : 0.8}
                      />
                    );
                  })
                ) : (
                  <path
                    d={line}
                    fill="none"
                    stroke={row.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {/* The crosshair, inside each plot so it never crosses a title. */}
                <line
                  x1={x(times[index]!)}
                  x2={x(times[index]!)}
                  y1={y0 - 2}
                  y2={y0 + row.height}
                  stroke="var(--color-ink-3)"
                />
                {row.kind === 'line' && (
                  <circle
                    cx={x(times[index]!)}
                    cy={y(row.values[index]!)}
                    r={4}
                    fill={row.color}
                    stroke="var(--color-surface-solid)"
                    strokeWidth={2}
                  />
                )}
              </g>
            );
          })}
          {labels.map(({ t, text }) => (
            <g key={t}>
              <line
                x1={x(t)}
                x2={x(t)}
                y1={height - axis}
                y2={height - axis + 4}
                stroke="var(--color-line-strong)"
              />
              <text
                x={x(t) + 3}
                y={height - 4}
                className={cn('text-2xs', text === 'Now' ? 'fill-ink-2 font-medium' : 'fill-ink-3')}
              >
                {text}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

/** A bar with a rounded top and a square base. */
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function ForecastTable({ points, units }: { points: GfsPoint[]; units: Units }) {
  return (
    <div className="max-h-64 overflow-y-auto rounded-md shadow-hairline">
      <table className="num w-full text-left text-xs">
        <caption className="sr-only">GFS forecast, every 3 hours</caption>
        <thead className="sticky top-0 bg-surface-solid text-ink-3">
          <tr>
            {['Time', 'Temp', 'Precip', 'Wind'].map((h) => (
              <th key={h} scope="col" className="px-2 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.hour} className={cn('border-t border-line text-ink-2')}>
              <td className="px-2 py-1.5 text-ink">{timeFmt.format(Date.parse(p.valid))}</td>
              <td className="px-2 py-1.5">{fmt.temp(p.tempC, units)}</td>
              <td className="px-2 py-1.5">
                {p.precipMmH < 0.1 ? 'Dry' : fmt.rain(p.precipMmH, units)}
              </td>
              <td className="px-2 py-1.5">
                {fmt.wind(p.windMs, units)} {POINTS[Math.round(p.windFromDeg / 45) % 8]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
