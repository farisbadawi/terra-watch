import {
  Ban,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Cloudy,
  Droplets,
  Flame,
  Layers,
  MountainSnow,
  Radar,
  RadioTower,
  Satellite,
  Thermometer,
  ThermometerSnowflake,
  Tornado,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { Fragment } from 'react';
import {
  OVERLAYS,
  type OverlayId,
  WEATHER_LAYERS,
  type WeatherLayerDef,
  type WeatherLayerId,
} from '../../map/weatherCatalog';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { Popover } from '../ui/Popover';
import { Switch } from '../ui/Switch';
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
  infrared: ThermometerSnowflake,
  radar: Radar,
  rain: Droplets,
  lightning: CloudLightning,
  snow: MountainSnow,
  smoke: Flame,
  sea: Waves,
  wind: Wind,
  temperature: Thermometer,
  'rain-forecast': CloudRain,
  'snow-depth': CloudSnow,
  'storm-reflectivity': RadioTower,
  'storm-velocity': Tornado,
};

const OVERLAY_ICONS: Record<OverlayId, LucideIcon> = {
  clouds: Cloudy,
  lightning: CloudLightning,
  wind: Wind,
};

const GROUPS: Array<{ title: string; match: (l: WeatherLayerDef) => boolean }> = [
  { title: 'Now', match: (l) => l.timeline === 'observed' && !l.site },
  { title: 'Storm radar, like forecasters use (US)', match: (l) => l.site != null },
  { title: 'Forecast, next 48 hours', match: (l) => l.timeline === 'forecast' },
  { title: 'Daily views', match: (l) => l.timeline === 'daily' },
];

function LayerOption({
  id,
  label,
  hint,
  icon: Icon,
  on,
  onSelect,
}: {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  on: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      data-layer={id}
      onClick={onSelect}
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
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-xs leading-snug text-ink-3">{hint}</span>
      </span>
    </button>
  );
}

/** Base map and weather layers for the flat map. */
export function MapLayersButton() {
  const base = useAppStore((s) => s.mapBase);
  const setBase = useAppStore((s) => s.setMapBase);
  const weather = useAppStore((s) => s.weather);
  const setWeather = useAppStore((s) => s.setWeather);
  const overlays = useAppStore((s) => s.overlays);
  const toggleOverlay = useAppStore((s) => s.toggleOverlay);
  return (
    <Popover
      label="Map layers"
      side="top"
      align="end"
      fitViewport
      className="w-[310px] overflow-y-auto overscroll-contain p-4"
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

      <h2 className="eyebrow mt-5">Add to the map</h2>
      <p className="mt-1 text-xs text-ink-3">Stack these with any weather layer below.</p>
      <div className="mt-2 flex flex-col">
        {(Object.keys(OVERLAYS) as OverlayId[]).map((id) => {
          const Icon = OVERLAY_ICONS[id];
          const on = overlays.includes(id);
          return (
            <label
              key={id}
              className="duration-fast flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-hover"
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg shadow-[inset_0_0_0_1px_var(--color-line)]',
                  on ? 'bg-accent text-accent-ink' : 'bg-surface-raised text-ink-2',
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{OVERLAYS[id].label}</span>
                <span className="block text-xs leading-snug text-ink-3">{OVERLAYS[id].hint}</span>
              </span>
              <Switch
                checked={on}
                onChange={() => toggleOverlay(id)}
                label={`${OVERLAYS[id].label} on the map`}
              />
            </label>
          );
        })}
      </div>

      <h2 className="eyebrow mt-5">Weather</h2>
      <div className="mt-2 flex flex-col" role="radiogroup" aria-label="Weather layer">
        <LayerOption
          id="none"
          label="None"
          hint="Just the map and hazards"
          icon={Ban}
          on={weather == null}
          onSelect={() => setWeather(null)}
        />
        {GROUPS.map((g) => (
          <Fragment key={g.title}>
            <p className="label px-2 pt-3 pb-1">{g.title}</p>
            {WEATHER_LAYERS.filter(g.match).map((l) => (
              <LayerOption
                key={l.id}
                id={l.id}
                label={l.label}
                hint={l.hint}
                icon={ICONS[l.id]}
                on={weather === l.id}
                onSelect={() => setWeather(l.id)}
              />
            ))}
          </Fragment>
        ))}
      </div>
    </Popover>
  );
}
