import { useEventDetail, useSelectedEvent } from '../../data/queries';
import { useAppStore } from '../../state/store';
import { Skeleton } from '../ui/Skeleton';
import { EventDetail } from './detail/EventDetail';

/** Resolves the selection to an event (from the list, or fetched on its own) and renders it. */
export function DetailPanelContent() {
  const selectedId = useAppStore((s) => s.selectedId);
  const select = useAppStore((s) => s.select);
  const event = useSelectedEvent();
  const detail = useEventDetail(selectedId);
  const close = () => select(null);

  if (event) return <EventDetail event={event} onClose={close} />;
  if (detail.isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-sm font-medium text-ink">This event could not be loaded</p>
        <p className="text-xs text-ink-3">{detail.error.message}</p>
        <button
          type="button"
          onClick={close}
          className="mt-2 rounded-md px-3 py-1.5 text-xs font-medium text-ink-2 shadow-hairline hover:bg-hover"
        >
          Close
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 p-5" aria-busy>
      <Skeleton className="h-6 w-24 rounded-full" />
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="mt-4 h-14 w-28" />
      <Skeleton className="mt-4 h-24 w-full" />
    </div>
  );
}
