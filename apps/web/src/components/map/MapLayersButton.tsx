import { Layers } from 'lucide-react';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { Popover } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';

const BASES = [
  {
    value: 'streets',
    label: 'Streets',
    hint: 'OpenStreetMap',
    swatch: 'linear-gradient(135deg,#2b3446,#3d4a63 45%,#e9c46a 46%,#e9c46a 52%,#3d4a63 53%)',
  },
  {
    value: 'satellite',
    label: 'Satellite',
    hint: 'Sentinel-2, with names',
    swatch: 'linear-gradient(135deg,#3e5a2e,#6b7d3f 40%,#c9b27a 60%,#2f5d7a)',
  },
] as const;

/** Base map and weather layers for the flat map. */
export function MapLayersButton() {
  const base = useAppStore((s) => s.mapBase);
  const setBase = useAppStore((s) => s.setMapBase);
  return (
    <Popover
      label="Map layers"
      side="top"
      align="end"
      fitViewport
      className="w-[300px] overflow-y-auto p-4"
      trigger={(props) => (
        <Tooltip content="Map layers" side="left">
          <button
            type="button"
            {...props}
            aria-label="Map layers"
            className="glass duration-fast flex size-10 items-center justify-center rounded-xl text-ink-2 transition-colors hover:text-ink"
          >
            <Layers className="size-[18px]" aria-hidden />
          </button>
        </Tooltip>
      )}
    >
      <h2 className="eyebrow">Base map</h2>
      <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Base map">
        {BASES.map((b) => {
          const on = base === b.value;
          return (
            <button
              key={b.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setBase(b.value)}
              className={cn(
                'group duration-fast flex flex-col gap-2 rounded-lg p-1.5 text-left transition-colors',
                on
                  ? 'bg-active shadow-[inset_0_0_0_1.5px_var(--color-accent-line)]'
                  : 'hover:bg-hover',
              )}
            >
              <span
                className="h-14 rounded-md shadow-[inset_0_0_0_1px_var(--color-line)]"
                style={{ background: b.swatch }}
                aria-hidden
              />
              <span className="px-1 pb-0.5">
                <span className="block text-sm font-medium text-ink">{b.label}</span>
                <span className="block text-xs text-ink-3">{b.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Popover>
  );
}
