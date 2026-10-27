import { Globe2, Map as MapIcon } from 'lucide-react';
import { switchSurface } from '../../lib/switchSurface';
import { useAppStore, type Surface } from '../../state/store';
import { cn } from '../ui/cn';

const OPTIONS: Array<{ value: Surface; label: string; icon: typeof Globe2 }> = [
  { value: 'globe', label: 'Globe', icon: Globe2 },
  { value: 'map', label: 'Map', icon: MapIcon },
];

/** Globe or flat map. Both keep the same view when you switch. */
export function SurfaceSwitch({ compact = false }: { compact?: boolean }) {
  const surface = useAppStore((s) => s.surface);
  return (
    <div
      role="radiogroup"
      aria-label="View"
      className="glass pointer-events-auto flex h-11 items-center gap-0.5 rounded-xl p-1"
    >
      {OPTIONS.map((o) => {
        const on = surface === o.value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-keyshortcuts={o.value === 'map' ? 'M' : 'G'}
            onClick={() => switchSurface(o.value)}
            className={cn(
              'duration-fast flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors',
              on
                ? 'bg-active text-ink shadow-[inset_0_0_0_1px_var(--color-line)]'
                : 'text-ink-3 hover:bg-hover hover:text-ink-2',
              compact && 'px-2.5',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {compact ? <span className="sr-only">{o.label}</span> : o.label}
          </button>
        );
      })}
    </div>
  );
}
