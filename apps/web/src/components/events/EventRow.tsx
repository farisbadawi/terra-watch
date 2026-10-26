import type { EarthquakeEvent } from '@terra/shared';
import { memo } from 'react';
import { depth, depthValue, magnitude, relativeTime, shortAge, utcTime } from '../../lib/format';
import { cn } from '../ui/cn';

interface EventRowProps {
  event: EarthquakeEvent;
  dense: boolean;
  selected: boolean;
  now: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  tabIndex: number;
}

/** Magnitude chip: tinted by severity so strong events stand out, number always readable. */
function MagChip({ event, dense }: { event: EarthquakeEvent; dense: boolean }) {
  return (
    <span
      className={cn(
        'num relative flex shrink-0 items-center justify-center rounded-sm font-semibold text-ink',
        dense ? 'h-6 w-10 text-xs' : 'h-9 w-11 text-sm',
      )}
      style={{
        background: `color-mix(in oklab, var(--color-severity-${event.severity}) ${event.severity >= 2 ? 34 : 18}%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(--color-severity-${event.severity}) 45%, transparent)`,
      }}
    >
      {magnitude(event.magnitude)}
    </span>
  );
}

export const EventRow = memo(function EventRow({
  event,
  dense,
  selected,
  now,
  onSelect,
  onHover,
  tabIndex,
}: EventRowProps) {
  const live = now - Date.parse(event.startTime) < 3_600_000;
  return (
    <button
      type="button"
      data-event-id={event.id}
      tabIndex={tabIndex}
      aria-current={selected || undefined}
      onClick={() => onSelect(event.id)}
      onPointerEnter={() => onHover(event.id)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(event.id)}
      onBlur={() => onHover(null)}
      className={cn(
        'group duration-fast relative flex w-full items-center gap-3 rounded-md text-left transition-colors',
        dense ? 'h-9 px-2' : 'h-14 px-2.5',
        selected ? 'bg-active' : 'hover:bg-hover',
      )}
    >
      {selected && (
        <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" aria-hidden />
      )}
      <MagChip event={event} dense={dense} />
      {dense ? (
        <>
          <span className="min-w-0 flex-1 truncate text-sm text-ink">{event.title}</span>
          <span className="num w-10 shrink-0 text-right text-xs text-ink-3">
            {depthValue(event.details.depthKm)}
          </span>
          <span
            className="num w-11 shrink-0 text-right text-xs text-ink-2"
            title={utcTime(event.startTime)}
          >
            {utcTime(event.startTime, false).slice(11, 16)}
          </span>
          <span className="num w-7 shrink-0 text-right text-xs text-ink-3">
            {shortAge(event.startTime, now)}
          </span>
        </>
      ) : (
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-ink">{event.title}</span>
            {live && (
              <span
                className="size-1.5 shrink-0 animate-pulse-dot rounded-full bg-accent"
                aria-label="In the last hour"
              />
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-ink-3 tabular-nums">
            {relativeTime(event.startTime, now)} · {depth(event.details.depthKm)} deep
            {event.details.felt ? ` · felt by ${event.details.felt.toLocaleString('en-US')}` : ''}
          </span>
        </span>
      )}
    </button>
  );
});
