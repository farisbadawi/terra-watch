import { HAZARDS, type HazardEvent } from '@terra/shared';
import { memo } from 'react';
import { shortAge, utcTime } from '../../lib/format';
import { chipFor, subtitleFor } from '../../lib/hazardFormat';
import { cn } from '../ui/cn';
import { HazardGlyph } from '../ui/HazardGlyph';

interface LiveRowProps {
  event: HazardEvent;
  dense: boolean;
  selected: boolean;
  now: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  tabIndex: number;
}

/** One list row for any hazard: a severity tinted badge, the hazard glyph, title, and context. */
export const LiveRow = memo(function LiveRow({
  event,
  dense,
  selected,
  now,
  onSelect,
  onHover,
  tabIndex,
}: LiveRowProps) {
  const chip = chipFor(event);
  const meta = HAZARDS[event.hazardType];
  const live =
    now - Date.parse(event.startTime) < 3_600_000 ||
    event.details.kind === 'alert' ||
    event.details.kind === 'cyclone';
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
      <span
        aria-label={chip.label}
        className={cn(
          'num relative flex shrink-0 items-center justify-center rounded-sm font-semibold text-ink',
          dense ? 'h-6 w-11 text-xs' : 'h-9 w-12 text-sm',
        )}
        style={{
          background: `color-mix(in oklab, var(--color-severity-${event.severity}) ${event.severity >= 2 ? 34 : 18}%, transparent)`,
          boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(--color-severity-${event.severity}) 45%, transparent)`,
        }}
      >
        {chip.text}
      </span>
      {dense ? (
        <>
          <HazardGlyph glyph={meta.glyph} color={`var(${meta.colorToken})`} className="size-3.5" />
          <span className="min-w-0 flex-1 truncate text-sm text-ink">{event.title}</span>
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
            <HazardGlyph
              glyph={meta.glyph}
              color={`var(${meta.colorToken})`}
              className="size-3.5"
            />
            <span className="truncate text-sm font-medium text-ink">{event.title}</span>
            {live && (
              <span
                className="size-1.5 shrink-0 animate-pulse-dot rounded-full bg-accent"
                aria-label="Ongoing or recent"
              />
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-ink-3 tabular-nums">
            {subtitleFor(event, now)}
          </span>
        </span>
      )}
    </button>
  );
});
