import { HAZARDS, HAZARD_GROUPS, type HazardGroup } from '@terra/shared';
import { GROUP_LABELS } from '../../lib/groups';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardBadge } from '../ui/HazardGlyph';
import { Tooltip } from '../ui/Tooltip';
import { useGroupCounts } from '../events/useVisibleEvents';
import { useEarthquakes, useLiveEvents } from '../../data/queries';

/**
 * The map's legend, and its filter: one line per hazard with its mark, its name, and how many
 * are on the map. Tap to show or hide.
 */
export function CategoryBar({ withOther = false }: { withOther?: boolean }) {
  const groups = useAppStore((s) => s.layers.groups);
  const toggle = useAppStore((s) => s.toggleGroup);
  const counts = useGroupCounts();
  // Quakes and the rest arrive separately: until the rest is in, their counts are unknown, not zero.
  const quakesPending = useEarthquakes().isPending;
  const livePending = useLiveEvents().isPending;
  const pending = (g: HazardGroup) => (g === 'earthquakes' ? quakesPending : livePending);
  const list: HazardGroup[] = withOther ? [...HAZARD_GROUPS, 'other'] : [...HAZARD_GROUPS];
  return (
    <div role="group" aria-label="Show hazards" className="grid grid-cols-2 gap-x-1 [&>*]:min-w-0">
      {list.map((g) => {
        const copy = GROUP_LABELS[g];
        const on = groups[g];
        return (
          <Tooltip
            key={g}
            content={`${on ? 'Hide' : 'Show'} ${copy.long.toLowerCase()}`}
            side="bottom"
            className="w-full"
          >
            <button
              type="button"
              aria-pressed={on}
              style={{ minWidth: 0 }}
              aria-label={`${copy.long}, ${pending(g) ? 'loading' : counts[g]}`}
              onClick={() => toggle(g)}
              className={cn(
                'duration-fast flex w-full items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-hover',
                withOther ? 'h-7' : 'h-8',
              )}
            >
              <HazardBadge meta={HAZARDS[copy.hazard]} size="sm" muted={!on} />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-left text-sm',
                  on ? 'font-medium text-ink' : 'text-ink-3 line-through decoration-line-strong',
                )}
              >
                {copy.short}
              </span>
              {pending(g) ? (
                <span className="h-2.5 w-5 animate-pulse rounded-full bg-hover" aria-hidden />
              ) : (
                <span className="num text-sm text-ink-3">
                  {on ? counts[g].toLocaleString('en-US') : 'Off'}
                </span>
              )}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
