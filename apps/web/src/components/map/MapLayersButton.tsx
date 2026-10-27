import {
  Ban,
  CloudLightning,
  Cloudy,
  Droplets,
  Flame,
  Layers,
  Radar,
  Satellite,
  Snowflake,
  Thermometer,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { WEATHER_LAYERS, type WeatherLayerId } from '../../map/weatherCatalog';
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

const ICONS: Record<WeatherLayerId, LucideIcon> = {
  satellite: Satellite,
  clouds: Cloudy,
  infrared: Thermometer,
  radar: Radar,
  rain: Droplets,
  lightning: CloudLightning,
  snow: Snowflake,
  smoke: Flame,
  sea: Waves,
  wind: Wind,
  temperature: Wind,
};

/** Base map and weather layers for the flat map. */
export function MapLayersButton() {
  const base = useAppStore((s) => s.mapBase);
  const setBase = useAppStore((s) => s.setMapBase);
  const weather = useAppStore((s) => s.weather);
  const setWeather = useAppStore((s) => s.setWeather);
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

      <h2 className="eyebrow mt-5">Weather</h2>
      <div className="mt-2 flex flex-col" role="radiogroup" aria-label="Weather layer">
        {[{ id: null, label: 'None', hint: 'Just the map and hazards' }, ...WEATHER_LAYERS].map(
          (l) => {
            const on = weather === l.id;
            const Icon = l.id ? ICONS[l.id] : Ban;
            return (
              <button
                key={l.id ?? 'none'}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setWeather(l.id)}
                className={cn(
                  'duration-fast flex items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors',
                  on ? 'bg-active' : 'hover:bg-hover',
                )}
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg shadow-[inset_0_0_0_1px_var(--color-line)]',
                    on ? 'bg-accent text-accent-ink' : 'bg-surface-raised text-ink-2',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{l.label}</span>
                  <span className="block text-xs leading-snug text-ink-3">{l.hint}</span>
                </span>
              </button>
            );
          },
        )}
      </div>
    </Popover>
  );
}
