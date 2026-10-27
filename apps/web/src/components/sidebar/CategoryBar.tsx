import { HAZARDS, HAZARD_GROUPS, type HazardGroup } from '@terra/shared';
import { GROUP_LABELS } from '../../lib/groups';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardBadge } from '../ui/HazardGlyph';
import { Tooltip } from '../ui/Tooltip';
import { useGroupCounts } from '../events/useVisibleEvents';

/** One tile per hazard: its badge, a short name, and how many are on the map. Tap to show or hide. */
export function CategoryBar({ withOther = false }: { withOther?: boolean }) {
  const groups = useAppStore((s) => s.layers.groups);
  const toggle = useAppStore((s) => s.toggleGroup);
  const counts = useGroupCounts();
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
          >
            <button
              type="button"
              aria-pressed={on}
              style={{ minWidth: 0 }}
              aria-label={`${copy.long}, ${counts[g]}`}
              onClick={() => toggle(g)}
              className={cn(
                'duration-fast flex flex-col items-center gap-1 rounded-lg pt-2 pb-1.5 transition-colors',
                on ? 'hover:bg-hover' : 'opacity-70 hover:bg-hover hover:opacity-100',
              )}
            >
              <HazardBadge meta={HAZARDS[copy.hazard]} size="md" muted={!on} />
              <span
                className={cn(
                  'w-full truncate text-center text-[11px] leading-tight font-medium tracking-[-0.025em]',
                  on ? 'text-ink' : 'text-ink-3',
                )}
              >
                {withOther ? copy.tiny : copy.short}
              </span>
              <span className="num text-[11px] leading-none text-ink-3">
                {counts[g].toLocaleString('en-US')}
              </span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
