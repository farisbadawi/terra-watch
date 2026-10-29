import { HAZARDS, HAZARD_GROUPS, type HazardGroup } from '@terra/shared';
import { GROUP_LABELS } from '../../lib/groups';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardBadge } from '../ui/HazardGlyph';
import { Tooltip } from '../ui/Tooltip';
import { useGroupCounts } from '../events/useVisibleEvents';
import { useEarthquakes, useLiveEvents } from '../../data/queries';

/** One tile per hazard: its badge, a short name, and how many are on the map. Tap to show or hide. */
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
    <div
      role="group"
      aria-label="Show hazards"
      className="grid gap-0.5 [&>*]:min-w-0"
      style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
    >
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
                'duration-fast flex w-full flex-col items-center gap-1 rounded-lg pt-2 pb-1.5 transition-colors hover:bg-hover',
              )}
            >
              <HazardBadge meta={HAZARDS[copy.hazard]} size="md" muted={!on} />
              <span
                className={cn(
                  'w-full truncate text-center text-[11px] leading-tight font-medium tracking-[-0.025em]',
                  on ? 'text-ink' : 'text-ink-2',
                )}
              >
                {withOther ? copy.tiny : copy.short}
              </span>
              {pending(g) ? (
                <span className="h-[11px] w-5 animate-pulse rounded-full bg-hover" aria-hidden />
              ) : (
                <span className="num text-[11px] leading-none text-ink-3">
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
