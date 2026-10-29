import { ChevronDown, ChevronUp, GraduationCap, LocateFixed, Pause, Play } from 'lucide-react';
import { useEffect } from 'react';
import { defaultFrame, useActiveWeather, useLayerFrames, useRadarSites } from '../../data/queries';
import { learnModule } from '../../learn/registry';
import { mapEngineRef } from '../../lib/switchSurface';
import { sitesNear, type RadarSite } from '../../map/radar';
import { IconButton } from '../ui/IconButton';
import { Popover } from '../ui/Popover';
import { relativeTime } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { weatherLayer } from '../../map/weatherCatalog';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';

const fmtTime = (iso: string, daily: boolean) =>
  daily
    ? new Date(iso).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const forecastTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric' });

/** "now", "in 6 hr", or "3 hr ago" for a forecast valid time. */
function forecastOffset(iso: string, now: number): string {
  const h = Math.round((Date.parse(iso) - now) / 3_600_000);
  if (Math.abs(h) < 2) return 'now';
  return h > 0 ? `in ${h} hr` : `${-h} hr ago`;
}

/** Play, pause, and scrub a weather layer's frames, with its legend. Shown on the map while a layer is on. */
export function WeatherTimeline({ className = '' }: { className?: string }) {
  const { base: def, def: bound, site } = useActiveWeather();
  const frame = useAppStore((s) => s.weatherFrame);
  const playing = useAppStore((s) => s.weatherPlaying);
  const setFrame = useAppStore((s) => s.setWeatherFrame);
  const setPlaying = useAppStore((s) => s.setWeatherPlaying);
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const frames = useLayerFrames(bound);
  const collapsed = useAppStore((s) => s.weatherBarCollapsed);
  const setCollapsed = useAppStore((s) => s.setWeatherBarCollapsed);
  const openLearn = useAppStore((s) => s.openLearn);
  const setWeather = useAppStore((s) => s.setWeather);
  const radarLesson = learnModule('radar');
  const now = useNow(30_000);
  const index = frame < 0 ? defaultFrame(frames, def) : Math.min(frame, frames.length - 1);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const t = window.setInterval(
      () => {
        const s = useAppStore.getState();
        const at =
          s.weatherFrame < 0 ? defaultFrame(frames, weatherLayer(s.weather)) : s.weatherFrame;
        // Hold on the newest frame for a beat before looping.
        s.setWeatherFrame(at >= frames.length - 1 ? 0 : at + 1);
      },
      def?.timeline === 'observed' ? 550 : 800,
    );
    return () => window.clearInterval(t);
  }, [playing, frames, def?.timeline]);

  if (!def) return null;
  const current = frames[index];
  const daily = def.timeline === 'daily';
  const forecast = def.timeline === 'forecast';
  const when = current
    ? forecast
      ? forecastTime(current.time)
      : fmtTime(current.time, daily)
    : null;

  if (collapsed) {
    // A small pill: the layer keeps playing on the map, one click brings the bar back.
    return (
      <div
        className={cn(
          'glass pointer-events-auto flex items-center gap-1 rounded-full p-1',
          className,
        )}
      >
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={frames.length < 2}
          onClick={() => setPlaying(!playing)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-transform active:scale-95 disabled:opacity-40"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="ml-0.5 size-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={`Show the ${def.label.toLowerCase()} timeline`}
          className="duration-fast flex items-center gap-2 rounded-full py-1.5 pr-2.5 pl-2 text-sm transition-colors hover:bg-hover"
        >
          <span className="font-semibold text-ink">{def.label}</span>
          {when && <span className="num text-xs text-ink-2">{when}</span>}
          <ChevronUp className="size-4 text-ink-3" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'glass pointer-events-auto flex w-[min(560px,calc(100vw-24px))] flex-col gap-2 rounded-xl px-3 py-2.5',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play the last frames'}
          disabled={frames.length < 2}
          onClick={() => setPlaying(!playing)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-transform active:scale-95 disabled:opacity-40"
        >
          {playing ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold text-ink">{def.label}</span>
              {def.site && <RadarPicker site={site} />}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <span className="num text-xs text-ink-2">
                {current ? (
                  <>
                    {forecast ? forecastTime(current.time) : fmtTime(current.time, daily)}
                    {!daily && (
                      <span className="text-ink-3">
                        {' '}
                        ·{' '}
                        {forecast
                          ? forecastOffset(current.time, now)
                          : relativeTime(current.time, now)}
                      </span>
                    )}
                  </>
                ) : def.site && !site ? (
                  'No radar here'
                ) : frames.length === 0 ? (
                  'Loading frames'
                ) : null}
              </span>
              <IconButton
                label="Collapse"
                onClick={() => setCollapsed(true)}
                size="sm"
                tooltipSide="top"
                className="-my-1 -mr-1.5"
              >
                <ChevronDown className="size-4" />
              </IconButton>
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={Math.max(0, index)}
            onChange={(e) => {
              setPlaying(false);
              setFrame(Number(e.target.value));
            }}
            aria-label={`${def.label} frame`}
            aria-valuetext={current ? fmtTime(current.time, daily) : undefined}
            className="tw-slider mt-1.5 w-full"
            style={{
              ['--fill' as string]: `${frames.length > 1 ? (index / (frames.length - 1)) * 100 : 100}%`,
            }}
          />
        </div>
      </div>
      {def.legend?.bands ? (
        // Several kinds in one layer (rain, snow, hail): one small ramp each, light to heavy.
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-11 text-[11px] text-ink-3">
          {def.legend.bands.map((band) => (
            <span key={band.label} className="flex items-center gap-1.5">
              <span className="font-medium text-ink-2">{band.label}</span>
              <span
                className="h-1.5 w-16 rounded-full sm:w-20"
                style={{ background: `linear-gradient(90deg, ${band.stops.join(', ')})` }}
                aria-hidden
              />
            </span>
          ))}
          <span className="ml-auto">
            {pro && def.legend.pro
              ? `${def.legend.pro.low} to ${def.legend.pro.high}`
              : `${def.legend.low} to ${def.legend.high.toLowerCase()}`}
          </span>
        </div>
      ) : (
        def.legend && (
          <div className="flex items-center gap-2 pl-11 text-[11px] text-ink-3">
            <span>{pro && def.legend.pro ? def.legend.pro.low : def.legend.low}</span>
            <span
              className="h-1.5 flex-1 rounded-full"
              style={{ background: `linear-gradient(90deg, ${def.legend.stops.join(', ')})` }}
              aria-hidden
            />
            <span>{pro && def.legend.pro ? def.legend.pro.high : def.legend.high}</span>
            {def.legend.alt && (
              <>
                <span className="ml-2">{def.legend.alt.label}</span>
                <span
                  className="h-1.5 w-20 rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${def.legend.alt.stops.join(', ')})`,
                  }}
                  aria-hidden
                />
              </>
            )}
          </div>
        )
      )}
      {def.legend?.note && <p className="pl-11 text-[11px] text-ink-3">{def.legend.note}</p>}
      {def.site && !site && (
        <p className="pl-11 text-xs text-ink-2">
          Storm radar covers the United States. Move the map over the US, or pick a radar.
        </p>
      )}
      {def.site && (
        <div className="flex flex-wrap items-center gap-2 pl-11">
          <div
            className="flex rounded-lg bg-surface-raised p-0.5 shadow-[inset_0_0_0_1px_var(--color-line)]"
            role="radiogroup"
            aria-label="Radar product"
          >
            {(
              [
                ['storm-reflectivity', 'Rain and hail'],
                ['storm-velocity', 'Rotation'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={def.id === id}
                onClick={() => setWeather(id)}
                className={cn(
                  'duration-fast rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  def.id === id ? 'bg-active text-ink' : 'text-ink-3 hover:text-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {radarLesson && (
            <button
              type="button"
              onClick={() =>
                openLearn('radar', def.id === 'storm-velocity' ? 'velocity' : 'reflectivity')
              }
              className="duration-fast ml-auto flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
            >
              <GraduationCap className="size-3.5" aria-hidden />
              How to read this
            </button>
          )}
        </div>
      )}
      <p className="pl-11 text-[11px] leading-tight text-ink-3">{def.credit}</p>
    </div>
  );
}

/** Which radar a storm radar layer shows: follows the map by default, or one you pick. */
function RadarPicker({ site }: { site: RadarSite | null }) {
  const sites = useRadarSites().data ?? [];
  const pinned = useAppStore((s) => s.radarPinned);
  const setRadarSite = useAppStore((s) => s.setRadarSite);
  const center = mapEngineRef.current?.view();
  const near = center ? sitesNear(sites, center.lat, center.lon, 8) : [];
  return (
    <Popover
      label="Choose a radar"
      side="top"
      align="start"
      className="w-[260px] p-2"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className="duration-fast flex shrink-0 items-center gap-1 rounded-md bg-surface-raised px-1.5 py-0.5 text-xs font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:text-ink"
        >
          {site ? `${site.id.toUpperCase()} ${site.name}` : 'Pick a radar'}
          <ChevronDown className="size-3" aria-hidden />
        </button>
      )}
    >
      <button
        type="button"
        onClick={() => {
          const v = mapEngineRef.current?.view();
          const nearest = v ? sitesNear(sites, v.lat, v.lon, 1)[0] : undefined;
          setRadarSite(nearest?.id ?? site?.id ?? null, false);
        }}
        className={cn(
          'duration-fast flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover',
          !pinned && 'text-ink',
        )}
      >
        <LocateFixed className="size-4 text-ink-3" aria-hidden />
        <span className="flex-1">Follow the map</span>
        {!pinned && <span className="text-xs text-ink-3">On</span>}
      </button>
      <p className="label px-2 pt-2 pb-1">Radars near the middle of the map</p>
      {near.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => setRadarSite(s.id, true)}
          className={cn(
            'duration-fast flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover',
            s.id === site?.id ? 'bg-active text-ink' : 'text-ink-2',
          )}
        >
          <span className="num w-12 shrink-0 font-medium">{s.id.toUpperCase()}</span>
          <span className="min-w-0 flex-1 truncate">{s.name}</span>
          <span className="num shrink-0 text-xs text-ink-3">{Math.round(s.km)} km</span>
        </button>
      ))}
    </Popover>
  );
}
