import { HAZARDS, HAZARD_GROUPS, type HazardGroup } from '@terra/shared';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { HazardGlyph } from '../ui/HazardGlyph';
import { useGroupCounts } from './useVisibleEvents';

const LABELS: Record<HazardGroup, { label: string; hazard: keyof typeof HAZARDS }> = {
  earthquakes: { label: 'Earthquakes', hazard: 'earthquake' },
  tornadoes: { label: 'Severe storms', hazard: 'tornado' },
  fires: { label: 'Fires', hazard: 'wildfire' },
  storms: { label: 'Cyclones', hazard: 'tropical-cyclone' },
  volcanoes: { label: 'Volcanoes', hazard: 'volcano' },
  floods: { label: 'Floods', hazard: 'flood' },
  other: { label: 'Other', hazard: 'other' },
};

/**
 * The hazard toggles. Explorer gets six roomy cards; Meteorologist mode gets a
 * single row of compact pills (plus Other) so the event list keeps its room.
 */
export function HazardChips({ dense = false }: { dense?: boolean }) {
  const groups = useAppStore((s) => s.layers.groups);
  const toggle = useAppStore((s) => s.toggleGroup);
  const counts = useGroupCounts();
  const list: HazardGroup[] = dense ? [...HAZARD_GROUPS, 'other'] : [...HAZARD_GROUPS];
  return (
    <div
      role="group"
      aria-label="Show hazards"
      className={dense ? 'flex flex-wrap gap-1' : 'grid grid-cols-3 gap-1.5'}
    >
      {list.map((g) => {
        const meta = HAZARDS[LABELS[g].hazard];
        const on = groups[g];
        const ring = on
          ? {
              boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(${meta.colorToken}) 40%, transparent)`,
            }
          : undefined;
        const glyph = (
          <HazardGlyph
            glyph={meta.glyph}
            color={on ? `var(${meta.colorToken})` : 'var(--color-ink-3)'}
            className="size-3.5"
          />
        );
        const count = (
          <span className={cn('num text-xs font-semibold', on ? 'text-ink' : 'text-ink-3')}>
            {counts[g].toLocaleString('en-US')}
          </span>
        );
        if (dense) {
          return (
            <button
              key={g}
              type="button"
              aria-pressed={on}
              aria-label={`${LABELS[g].label}, ${counts[g]}`}
              title={LABELS[g].label}
              onClick={() => toggle(g)}
              className={cn(
                'duration-fast flex h-7 items-center gap-1.5 rounded-full px-2.5 transition-[background-color,box-shadow]',
                on ? 'bg-surface-raised shadow-hairline' : 'hover:bg-hover',
              )}
              style={ring}
            >
              {glyph}
              {count}
            </button>
          );
        }
        return (
          <button
            key={g}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(g)}
            className={cn(
              'duration-fast flex flex-col gap-0.5 rounded-md px-2.5 py-2 text-left transition-[background-color,color,box-shadow]',
              on
                ? 'bg-surface-raised text-ink shadow-hairline'
                : 'text-ink-3 hover:bg-hover hover:text-ink-2',
            )}
            style={ring}
          >
            <span className="flex items-center justify-between">
              {glyph}
              {count}
            </span>
            <span className="truncate text-xs font-medium">{LABELS[g].label}</span>
          </button>
        );
      })}
    </div>
  );
}
