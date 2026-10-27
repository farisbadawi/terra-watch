import { Activity, Check, ChevronDown, Compass } from 'lucide-react';
import { useAppStore, type Mode } from '../../state/store';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { Popover } from '../ui/Popover';

const MODES: Array<{
  value: Mode;
  label: string;
  hint: string;
  icon: typeof Compass;
  key: string;
}> = [
  {
    value: 'explorer',
    label: 'Explorer',
    hint: 'Plain language, the events that matter',
    icon: Compass,
    key: '1',
  },
  {
    value: 'meteorologist',
    label: 'Meteorologist',
    hint: 'Every layer, raw values, UTC',
    icon: Activity,
    key: '2',
  },
];

/** The interface mode, as a compact menu that explains both options. */
export function ModeMenu() {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const current = MODES.find((m) => m.value === mode)!;
  const Icon = current.icon;
  return (
    <Popover
      label="Interface mode"
      align="end"
      className="w-72 p-1.5"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          aria-label={`Mode: ${current.label}. Change mode`}
          className="duration-fast flex h-8 items-center gap-1.5 rounded-md pr-2 pl-2.5 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          <Icon className="size-3.5" aria-hidden />
          {current.label}
          <ChevronDown className="size-3.5 text-ink-3" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <div role="menu" aria-label="Interface mode" className="flex flex-col">
          {MODES.map((m) => {
            const active = m.value === mode;
            const ItemIcon = m.icon;
            return (
              <button
                key={m.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setMode(m.value);
                  close();
                }}
                className={cn(
                  'duration-fast flex items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
                  active ? 'bg-active' : 'hover:bg-hover',
                )}
              >
                <ItemIcon className="mt-0.5 size-4 shrink-0 text-ink-2" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{m.label}</span>
                  <span className="block text-xs text-ink-3">{m.hint}</span>
                </span>
                {active ? (
                  <Check className="mt-0.5 size-4 text-ink" aria-hidden />
                ) : (
                  <Kbd className="mt-0.5">{m.key}</Kbd>
                )}
              </button>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
