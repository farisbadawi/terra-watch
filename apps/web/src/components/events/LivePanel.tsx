import type { LiveWindow } from '@terra/shared';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ease } from '../../design/motion';
import { useEarthquakes, useLiveEvents } from '../../data/queries';
import { useNow, usePrefersReducedMotion } from '../../lib/hooks';
import { useAppStore, type SortKey } from '../../state/store';
import { cn } from '../ui/cn';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';
import { Digest } from './Digest';
import { HazardChips } from './HazardChips';
import { LayerToggles } from './LayerToggles';
import { LiveRow } from './LiveRow';
import { useVisibleEvents } from './useVisibleEvents';

const WINDOWS = [
  { value: 'day', label: '24h', ariaLabel: 'Past 24 hours' },
  { value: 'week', label: '7d', ariaLabel: 'Past 7 days' },
  { value: 'month', label: '30d', ariaLabel: 'Past 30 days' },
] as const;

const SORTS = [
  { value: 'significance', label: 'Significant' },
  { value: 'time', label: 'Newest' },
] as const;

const STAGGER_ROWS = 14;
const LAYERS_KEY = 'terra-watch:layers-open';

function readLayersOpen(): boolean {
  try {
    return localStorage.getItem(LAYERS_KEY) !== '0';
  } catch {
    return true;
  }
}

export function LivePanel({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const mode = useAppStore((s) => s.mode);
  const dense = mode === 'meteorologist';
  const liveWindow = useAppStore((s) => s.liveWindow);
  const setLiveWindow = useAppStore((s) => s.setLiveWindow);
  const sortBy = useAppStore((s) => s.sortBy);
  const setSortBy = useAppStore((s) => s.setSortBy);
  const selectedId = useAppStore((s) => s.selectedId);
  const select = useAppStore((s) => s.select);
  const highlight = useAppStore((s) => s.highlight);
  const reducedMotion = usePrefersReducedMotion();

  const quakes = useEarthquakes();
  const live = useLiveEvents();
  const events = useVisibleEvents();
  const now = useNow();
  const loading = quakes.isPending && live.isPending;
  const failed = quakes.isError && live.isError;
  const [layersOpen, setLayersOpen] = useState(() => readLayersOpen());
  const toggleLayers = () =>
    setLayersOpen((o) => {
      try {
        localStorage.setItem(LAYERS_KEY, o ? '0' : '1');
      } catch {
        /* not remembered */
      }
      return !o;
    });

  const scroller = useRef<HTMLDivElement>(null);
  const rowHeight = dense ? 36 : 56;
  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: 10,
  });
  useEffect(() => virtualizer.measure(), [rowHeight, virtualizer]);

  // Stagger once per data set (window, sort, or mode change), not on every refetch.
  const datasetKey = `${liveWindow}:${sortBy}:${mode}`;
  const animatedKey = useRef<string | null>(null);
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
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rows = Array.from(
      scroller.current?.querySelectorAll<HTMLButtonElement>('[data-event-id]') ?? [],
    );
    const currentId = rows.find((r) => r === document.activeElement)?.dataset.eventId;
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
    <section aria-labelledby="live-title" className={cn('flex min-h-0 flex-col', className)}>
      <header className="flex flex-col gap-3.5 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="live-title"
            className="flex items-center gap-2 text-md font-semibold tracking-tight text-ink"
          >
            <span className="size-2 animate-pulse-dot rounded-full bg-accent" aria-hidden />
            Live on Earth
          </h2>
          <SegmentedControl<LiveWindow>
            label="Time window"
            size="sm"
            value={liveWindow}
            options={WINDOWS}
            onChange={setLiveWindow}
          />
        </div>
        {!compact && !dense && (loading ? <DigestSkeleton /> : <Digest events={events} />)}
        <HazardChips dense={dense} />
        {dense && (
          <div className="rounded-lg bg-surface-raised px-3 py-2 shadow-hairline">
            <button
              type="button"
              aria-expanded={layersOpen}
              onClick={toggleLayers}
              className="flex w-full items-center justify-between py-1 text-left"
            >
              <span className="label">Layers and filters</span>
              <ChevronDown
                className={cn(
                  'duration-base size-3.5 text-ink-3 transition-transform',
                  !layersOpen && '-rotate-90',
                )}
                aria-hidden
              />
            </button>
            <AnimatePresence initial={false}>
              {layersOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.26, ease: ease.outExpo }}
                  className="overflow-hidden pt-1 pb-1"
                >
                  <LayerToggles />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </header>

      <div className="hairline-t flex items-center justify-between gap-2 px-4 py-2">
        <p className="text-xs text-ink-3" aria-live="polite">
          <span className="num font-medium text-ink-2">
            {events.length.toLocaleString('en-US')}
          </span>{' '}
          events
        </p>
        <SegmentedControl<SortKey>
          label="Sort by"
          size="sm"
          value={sortBy === 'magnitude' ? 'significance' : sortBy}
          options={SORTS}
          onChange={setSortBy}
        />
      </div>

      <div
        ref={scroller}
        onKeyDown={onKeyDown}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2"
        role="list"
        aria-label={`${events.length} events, ${sortBy === 'time' ? 'newest first' : 'most significant first'}`}
      >
        {loading ? (
          <RowSkeletons dense={dense} />
        ) : failed && events.length === 0 ? (
          <ListMessage
            title="Live data is unavailable"
            body="The monitoring agencies could not be reached. Terra Watch will keep trying."
            action={() => {
              void quakes.refetch();
              void live.refetch();
            }}
          />
        ) : events.length === 0 ? (
          <ListMessage
            title="All quiet"
            body="Nothing matches the hazards you have switched on for this time window."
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
                  <LiveRow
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

function DigestSkeleton() {
  return (
    <div className="flex flex-col gap-1.5" aria-hidden>
      <Skeleton className="h-3 w-32" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-12 w-full rounded-md" />
      ))}
    </div>
  );
}

function RowSkeletons({ dense }: { dense: boolean }) {
  return (
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className={cn('flex items-center gap-3 px-2.5', dense ? 'h-9' : 'h-14')}>
          <Skeleton className={dense ? 'h-6 w-11' : 'h-9 w-12 rounded-sm'} />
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
