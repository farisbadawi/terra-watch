import { HAZARDS, type HazardEvent } from '@terra/shared';
import { CalendarX2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useAllEvents, useEventDetail, useLiveEvents, useSelectedEvent } from '../../data/queries';
import { glyphFor } from '../../lib/hazardFormat';
import { useAppStore } from '../../state/store';
import { HazardBadge } from '../ui/HazardGlyph';
import { Skeleton } from '../ui/Skeleton';
import { EventDetail } from './detail/EventDetail';
import { findSuccessor, hazardFromId } from './detail/text';

/** Resolves the selection to an event (from the list, or fetched on its own) and renders it. */
export function DetailPanelContent() {
  const selectedId = useAppStore((s) => s.selectedId);
  const select = useAppStore((s) => s.select);
  const event = useSelectedEvent();
  const live = useLiveEvents();
  // Only earthquakes have a per event endpoint. Everything else lives in the live feed.
  const quake = selectedId?.startsWith('usgs:') ?? false;
  const detail = useEventDetail(quake ? selectedId : null);
  const close = () => select(null);

  // The last event shown: the panel keeps it while it animates closed, and it names an
  // event that leaves the feed while open.
  const [last, setLast] = useState<HazardEvent | null>(null);
  if (event && event !== last) setLast(event);

  const shown = event ?? (selectedId ? null : last);
  if (shown) return <EventDetail key={shown.id} event={shown} onClose={close} />;
  // The feed counts once fresh data has arrived (a cached copy may be older than the link).
  const settled = live.dataUpdatedAt > 0 || live.isError;
  if (selectedId && (detail.isError || (!quake && settled))) {
    return (
      <GoneCard
        id={selectedId}
        known={last?.id === selectedId ? last : null}
        error={quake ? (detail.error?.message ?? 'The USGS did not return it.') : null}
        onClose={close}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3 p-5" aria-busy>
      <Skeleton className="h-10 w-10 rounded-full" />
      <Skeleton className="mt-1 h-3 w-24" />
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="mt-4 h-14 w-28" />
      <Skeleton className="mt-4 h-24 w-full" />
    </div>
  );
}

/**
 * A link to an event that has left the live feed: a compact card that says
 * so, and offers the event that took over (warnings get a new id with every
 * update) when the feed has one of the same hazard and name.
 */
function GoneCard({
  id,
  known,
  error,
  onClose,
}: {
  id: string;
  known: HazardEvent | null;
  error: string | null;
  onClose: () => void;
}) {
  const select = useAppStore((s) => s.select);
  const events = useAllEvents();
  const ref = useRef<HTMLElement>(null);
  const params = new URLSearchParams(location.search);
  const title = known?.title ?? (params.get('event') === id ? params.get('title') : null);
  const hazardType = known?.hazardType ?? hazardFromId(id);
  const next = title ? findSuccessor(events, { id, title, hazardType }) : null;
  const badge = known ?? next;

  useLayoutEffect(() => {
    // The desktop panel is pinned to the top and bottom for event pages; let it hug this card.
    const panel = ref.current?.closest<HTMLElement>('aside');
    if (!panel) return;
    panel.style.bottom = 'auto';
    return () => {
      panel.style.bottom = '';
    };
  }, []);

  return (
    <section ref={ref} aria-labelledby="gone-title" className="p-5">
      <div className="flex items-start gap-3">
        {badge ? (
          <HazardBadge meta={HAZARDS[badge.hazardType]} glyph={glyphFor(badge)} size="md" muted />
        ) : (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-active text-ink-2">
            <CalendarX2 className="size-4" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 id="gone-title" className="text-md font-semibold text-ink">
            {error ? 'This event could not be loaded' : 'No longer in the live feed'}
          </h2>
          {title && <p className="mt-0.5 text-sm text-ink-2">{title}</p>}
          <p className="mt-2 text-xs leading-relaxed text-ink-3">
            {error ??
              (next
                ? 'It has ended or been updated. A current one covers the same place.'
                : 'Warnings drop off when they end or are updated, and other events when they leave the time window.')}
          </p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="duration-fast rounded-md px-3 py-1.5 text-sm font-medium text-ink-2 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
        >
          Close
        </button>
        {next && (
          <button
            type="button"
            onClick={() => select(next.id, { fly: true })}
            className="duration-fast rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            Open the current one
          </button>
        )}
      </div>
    </section>
  );
}
