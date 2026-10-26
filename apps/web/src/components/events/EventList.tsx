import { HAZARDS, type LiveWindow } from '@terra/shared';
import { useVirtualizer } from '@tanstack/react-virtual';
import { RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ease } from '../../design/motion';
import { useEarthquakes } from '../../data/queries';
import { magnitude } from '../../lib/format';
import { useNow, usePrefersReducedMotion } from '../../lib/hooks';
import { useAppStore, type SortKey } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardGlyph } from '../ui/HazardGlyph';
import { NumberTicker } from '../ui/NumberTicker';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';
import { Slider } from '../ui/Slider';
import { EventRow } from './EventRow';
import { summarize, useSortedEvents } from './useSortedEvents';

const WINDOWS = [
  { value: 'day', label: '24h', ariaLabel: 'Past 24 hours' },
  { value: 'week', label: '7d', ariaLabel: 'Past 7 days' },
  { value: 'month', label: '30d', ariaLabel: 'Past 30 days' },
] as const;

const WINDOW_COPY: Record<LiveWindow, string> = {
  day: 'past 24 hours',
  week: 'past 7 days',
  month: 'past 30 days',
};

const SORTS = [
  { value: 'time', label: 'Newest' },
  { value: 'magnitude', label: 'Strongest' },
] as const;

/** Rows past this index appear without the entrance stagger. */
const STAGGER_ROWS = 14;

export function EventList({ className }: { className?: string }) {
  const mode = useAppStore((s) => s.mode);
  const dense = mode === 'meteorologist';
  const liveWindow = useAppStore((s) => s.liveWindow);
  const setLiveWindow = useAppStore((s) => s.setLiveWindow);
  const minMagnitude = useAppStore((s) => s.minMagnitude);
  const setMinMagnitude = useAppStore((s) => s.setMinMagnitude);
  const sortBy = useAppStore((s) => s.sortBy);
  const setSortBy = useAppStore((s) => s.setSortBy);
  const selectedId = useAppStore((s) => s.selectedId);
  const select = useAppStore((s) => s.select);
  const highlight = useAppStore((s) => s.highlight);

  const query = useEarthquakes();
  const events = useSortedEvents();
  const now = useNow();
  const summary = useMemo(() => summarize(events, now), [events, now]);
  const loading = query.isPending;
  const meta = HAZARDS.earthquake;

  // Magnitude filter is applied on release so dragging does not refetch on every step.
  const [draftMin, setDraftMin] = useState(minMagnitude);
  useEffect(() => setDraftMin(minMagnitude), [minMagnitude]);
  useEffect(() => {
    if (draftMin === minMagnitude) return;
    const t = window.setTimeout(() => setMinMagnitude(draftMin), 350);
    return () => window.clearTimeout(t);
  }, [draftMin, minMagnitude, setMinMagnitude]);

  const scroller = useRef<HTMLDivElement>(null);
  const rowHeight = dense ? 36 : 56;
  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: 10,
  });
  useEffect(() => virtualizer.measure(), [rowHeight, virtualizer]);

  // Stagger once per data set (window, filter, sort, or mode change), not on every refetch.
  const datasetKey = `${liveWindow}:${minMagnitude}:${sortBy}:${mode}`;
  const animatedKey = useRef<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const stagger = !loading && !reducedMotion && animatedKey.current !== datasetKey;
  useEffect(() => {
    if (!loading) animatedKey.current = datasetKey;
  });

  const onSelect = useCallback((id: string) => select(id, { fly: true }), [select]);
  const onHover = useCallback((id: string | null) => highlight(id), [highlight]);

  const activeIndex = Math.max(
    0,
    events.findIndex((e) => e.id === selectedId),
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    )
      return;
    const rows = Array.from(
      scroller.current?.querySelectorAll<HTMLButtonElement>('[data-event-id]') ?? [],
    );
    const current = rows.findIndex((r) => r === document.activeElement);
    const currentId = rows[current]?.dataset.eventId;
    const index = Math.max(
      0,
      events.findIndex((e) => e.id === currentId),
    );
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? events.length - 1
          : index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0 || next >= events.length) return;
    event.preventDefault();
    virtualizer.scrollToIndex(next, { align: 'auto' });
    requestAnimationFrame(() => {
      scroller.current
        ?.querySelector<HTMLButtonElement>(`[data-event-id="${events[next]?.id}"]`)
        ?.focus();
    });
  };

  return (
    <section aria-labelledby="event-list-title" className={cn('flex min-h-0 flex-col', className)}>
      <header className="flex flex-col gap-3 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="event-list-title"
            className="flex items-center gap-2 text-md font-semibold tracking-tight text-ink"
          >
            <HazardGlyph glyph={meta.glyph} color={`var(${meta.colorToken})`} />
            {meta.plural}
          </h2>
          <SegmentedControl<LiveWindow>
            label="Time window"
            size="sm"
            value={liveWindow}
            options={WINDOWS}
            onChange={setLiveWindow}
          />
        </div>

        <dl className="grid grid-cols-3 gap-2">
          <Stat label="Total" loading={loading}>
            <NumberTicker value={summary.count} />
          </Stat>
          <Stat label="Largest" loading={loading}>
            <span className="num">M{magnitude(summary.largest?.magnitude ?? null)}</span>
          </Stat>
          <Stat label="M5 or more" loading={loading}>
            <NumberTicker value={summary.strongCount} />
          </Stat>
        </dl>

        {dense && (
          <div className="flex flex-col gap-2.5">
            <Slider
              label="Min mag"
              min={1}
              max={6}
              step={0.5}
              value={draftMin}
              onChange={setDraftMin}
              format={(v) => v.toFixed(1)}
            />
            <SegmentedControl<SortKey>
              label="Sort by"
              size="sm"
              stretch
              value={sortBy}
              options={SORTS}
              onChange={setSortBy}
            />
          </div>
        )}
        {!dense && (
          <p className="text-xs text-ink-3">
            Magnitude {minMagnitude.toFixed(1)} and above in the {WINDOW_COPY[liveWindow]}, from the
            USGS.
          </p>
        )}
      </header>

      {dense && (
        <div className="label hairline-b flex items-center gap-3 px-6 pb-2" aria-hidden>
          <span className="w-10">Mag</span>
          <span className="flex-1">Location</span>
          <span className="w-10 text-right">Km</span>
          <span className="w-11 text-right">UTC</span>
          <span className="w-7 text-right">Age</span>
        </div>
      )}

      <div
        ref={scroller}
        onKeyDown={onKeyDown}
        className={cn(
          'relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2',
          !dense && 'hairline-t pt-1',
        )}
        role="list"
        aria-label={`${summary.count} earthquakes, ${sortBy === 'time' ? 'newest first' : 'strongest first'}`}
      >
        {loading ? (
          <RowSkeletons dense={dense} />
        ) : query.isError && events.length === 0 ? (
          <ListMessage
            title="Earthquake data is unavailable"
            body="The USGS feed could not be reached. Terra Watch will keep trying."
            action={() => void query.refetch()}
          />
        ) : events.length === 0 ? (
          <ListMessage
            title="All quiet"
            body={`No earthquakes of magnitude ${minMagnitude.toFixed(1)} or more in the ${WINDOW_COPY[liveWindow]}.`}
          />
        ) : (
          <div style={{ height: virtualizer.getTotalSize() }} className="relative">
            {virtualizer.getVirtualItems().map((item) => {
              const event = events[item.index];
              if (!event) return null;
              const animate = stagger && item.index < STAGGER_ROWS;
              return (
                <motion.div
                  key={`${datasetKey}:${event.id}`}
                  role="listitem"
                  className="absolute inset-x-0"
                  style={{ top: item.start, height: item.size }}
                  initial={animate ? { opacity: 0, y: 6 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.38,
                    ease: ease.outExpo,
                    delay: animate ? 0.03 * item.index : 0,
                  }}
                >
                  <EventRow
                    event={event}
                    dense={dense}
                    selected={event.id === selectedId}
                    now={now}
                    onSelect={onSelect}
                    onHover={onHover}
                    tabIndex={item.index === activeIndex ? 0 : -1}
                  />
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function Stat({
  label,
  loading,
  children,
}: {
  label: string;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md bg-surface-raised px-2.5 py-2 shadow-hairline">
      <dt className="label">{label}</dt>
      <dd className="mt-0.5 h-6 text-md font-semibold text-ink">
        {loading ? <Skeleton className="mt-1 h-4 w-10" /> : children}
      </dd>
    </div>
  );
}

function RowSkeletons({ dense }: { dense: boolean }) {
  return (
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className={cn('flex items-center gap-3 px-2.5', dense ? 'h-9' : 'h-14')}>
          <Skeleton className={dense ? 'h-6 w-10' : 'h-9 w-11 rounded-sm'} />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-3/4" />
            {!dense && <Skeleton className="h-2.5 w-1/2" />}
          </div>
        </div>
      ))}
    </div>
  );
}

function ListMessage({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="text-xs text-ink-3">{body}</p>
      {action && (
        <button
          type="button"
          onClick={action}
          className="mt-2 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-ink-2 shadow-hairline hover:bg-hover hover:text-ink"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Try again
        </button>
      )}
    </div>
  );
}
