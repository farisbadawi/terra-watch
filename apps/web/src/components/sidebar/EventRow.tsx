import { HAZARDS, SEVERITY_LABELS, type HazardEvent } from '@terra/shared';
import { memo } from 'react';
import { shortAge, utcTime } from '../../lib/format';
import { glyphFor, rowMetric, subtitleFor, rowTitle } from '../../lib/hazardFormat';
import { cn } from '../ui/cn';
import { HazardBadge } from '../ui/HazardGlyph';

interface EventRowProps {
  event: HazardEvent;
  dense: boolean;
  selected: boolean;
  now: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  tabIndex: number;
}

function SeverityTag({ severity }: { severity: HazardEvent['severity'] }) {
  return (
    <span className="flex items-center justify-end gap-1 text-[11px] leading-none text-ink-3">
      <span
        className="size-1.5 rounded-full"
        style={{ background: `var(--color-severity-${severity})` }}
        aria-hidden
      />
      {SEVERITY_LABELS[severity]}
    </span>
  );
}

/** One row for any hazard: its badge, what and where, and the number that matters. */
export const EventRow = memo(function EventRow({
  event,
  dense,
  selected,
  now,
  onSelect,
  onHover,
  tabIndex,
}: EventRowProps) {
  const meta = HAZARDS[event.hazardType];
  const metric = rowMetric(event, now);
  const ongoing =
    event.details.kind === 'alert' ||
    event.details.kind === 'cyclone' ||
    now - Date.parse(event.startTime) < 3_600_000;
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
        'group duration-fast flex w-full items-center rounded-md text-left transition-colors',
        dense ? 'h-9 gap-2.5 px-2' : 'h-[60px] gap-3 px-2.5',
        selected ? 'bg-active' : 'hover:bg-hover',
      )}
    >
      <HazardBadge meta={meta} glyph={glyphFor(event)} size={dense ? 'xs' : 'md'} />
      {dense ? (
        <>
          <span className="min-w-0 flex-1 truncate text-sm text-ink" title={event.title}>
            {rowTitle(event)}
          </span>
          <span className="num w-14 shrink-0 text-right text-xs font-medium text-ink">
            {metric.value}
          </span>
          <span
            className="num w-11 shrink-0 text-right text-xs text-ink-3"
            title={utcTime(event.startTime)}
          >
            {utcTime(event.startTime, false).slice(11, 16)}
          </span>
          <span className="num w-7 shrink-0 text-right text-xs text-ink-3">
            {shortAge(event.startTime, now)}
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-base leading-5 font-medium text-ink"
              title={event.title}
            >
              {rowTitle(event)}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
              {ongoing && (
                <span
                  role="img"
                  className="size-1.5 shrink-0 rounded-full bg-status-ok"
                  aria-label="Ongoing or under an hour old"
                />
              )}
              <span className="truncate">{subtitleFor(event, now)}</span>
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1.5 pl-1">
            {metric.value && (
              <span className="num text-base leading-none font-semibold tracking-tight text-ink">
                {metric.value}
                {metric.caption && (
                  <span className="ml-1 text-[11px] font-normal text-ink-3">{metric.caption}</span>
                )}
              </span>
            )}
            <SeverityTag severity={event.severity} />
          </span>
        </>
      )}
    </button>
  );
});
