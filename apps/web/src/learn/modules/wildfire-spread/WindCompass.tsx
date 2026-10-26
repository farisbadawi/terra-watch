import { ArrowUp } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { cn } from '../../../components/ui/cn';
import { COMPASS } from './science';

/** Grid slots for the eight directions around a center readout (row by row). */
const LAYOUT = [315, 0, 45, 270, null, 90, 225, 180, 135] as const;

/**
 * Pick where the wind comes from. Each button sits on its side of the compass
 * and its arrow points the way that wind blows, toward the middle.
 * Works as a radio group: arrow keys turn the wind one step.
 */
export function WindCompass({
  value,
  onChange,
  speed,
}: {
  value: number;
  onChange: (deg: number) => void;
  speed: number;
}) {
  const refs = useRef<Record<number, HTMLButtonElement | null>>({});

  const onKeyDown = (e: KeyboardEvent) => {
    const turn =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 45
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -45
          : 0;
    if (!turn) return;
    e.preventDefault();
    const next = (value + turn + 360) % 360;
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Wind blows from"
      className="grid size-[124px] shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-full bg-surface-raised p-1.5 shadow-hairline"
    >
      {LAYOUT.map((deg) => {
        if (deg == null)
          return (
            <span
              key="center"
              aria-hidden
              className="flex flex-col items-center justify-center rounded-full bg-active text-center leading-none"
            >
              <span className="num text-sm font-semibold text-ink">{speed}</span>
              <span className="mt-0.5 text-[9px] font-medium tracking-wide text-ink-3 uppercase">
                mph
              </span>
            </span>
          );
        const dir = COMPASS.find((c) => c.deg === deg)!;
        const active = value === deg;
        return (
          <button
            key={deg}
            ref={(el) => {
              refs.current[deg] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`From the ${dir.name}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(deg)}
            onKeyDown={onKeyDown}
            className={cn(
              'duration-fast relative flex items-center justify-center rounded-full transition-colors',
              active
                ? 'bg-hazard-wildfire/20 text-ink'
                : 'text-ink-3 hover:bg-hover hover:text-ink-2',
            )}
          >
            {/* The arrow points where the wind goes: away from its source, so rotate by deg + 180. */}
            <ArrowUp
              aria-hidden
              className={cn('size-3.5', active && 'text-hazard-wildfire')}
              style={{ transform: `rotate(${deg + 180}deg)` }}
              strokeWidth={active ? 2.6 : 2}
            />
          </button>
        );
      })}
    </div>
  );
}
