import { CalendarDays, Clock3, Timer } from 'lucide-react';
import { cn } from '../ui/cn';
import { TONE, tint } from './tone';
import { SPC_COLORS, type Rung } from './verdict';

const RUNGS = {
  days: { icon: CalendarDays, scale: 'Days ahead', product: 'Outlooks' },
  hours: { icon: Clock3, scale: 'Hours ahead', product: 'Watches' },
  minutes: { icon: Timer, scale: 'Minutes ahead', product: 'Warnings' },
} as const;

/**
 * How forecasters close in on a storm: outlooks days ahead, watches hours
 * ahead, warnings minutes ahead. Rungs in effect for the place light up;
 * each one jumps to its card.
 */
export function Ladder({ rungs, onJump }: { rungs: Rung[]; onJump: (id: Rung['id']) => void }) {
  return (
    <nav aria-label="From days to minutes" className="relative">
      {/* Connectors from node edge to node edge, so nothing has to mask the line. */}
      {[0, 1].map((i) => (
        <span
          key={i}
          aria-hidden
          className="absolute top-[15px] h-px bg-line-strong"
          style={{
            left: `calc(${16.67 + i * 33.33}% + 22px)`,
            width: 'calc(33.33% - 44px)',
          }}
        />
      ))}
      <ol className="relative grid grid-cols-3">
        {rungs.map((r) => {
          const meta = RUNGS[r.id];
          const Icon = meta.icon;
          const color =
            r.id === 'days' && r.lit && r.category ? SPC_COLORS[r.category] : TONE[r.tone].color;
          return (
            <li key={r.id} className="flex">
              <button
                type="button"
                onClick={() => onJump(r.id)}
                className="group flex w-full flex-col items-center gap-1 rounded-lg px-1 pb-1.5 text-center transition-colors hover:bg-hover"
                aria-label={`${meta.scale}, ${meta.product}: ${r.status}`}
              >
                <span
                  className={cn(
                    'relative flex size-[30px] items-center justify-center rounded-full transition-colors',
                    !r.lit && 'text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
                  )}
                  style={
                    r.lit
                      ? {
                          background: tint(color, 22),
                          boxShadow: `inset 0 0 0 1.5px ${color}`,
                          color: 'var(--color-ink)',
                        }
                      : undefined
                  }
                >
                  {r.lit && r.tone === 'danger' && (
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-full motion-safe:animate-ping"
                      style={{ background: color, opacity: 0.3 }}
                    />
                  )}
                  <Icon className="relative size-3.5" aria-hidden />
                </span>
                <span className="mt-1 text-2xs font-medium text-ink-3">{meta.scale}</span>
                <span className="text-sm leading-tight font-semibold text-ink">{meta.product}</span>
                <span
                  className={cn(
                    'num text-xs leading-snug text-balance',
                    r.lit ? 'font-medium text-ink-2' : 'text-ink-3',
                  )}
                >
                  {r.status}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
