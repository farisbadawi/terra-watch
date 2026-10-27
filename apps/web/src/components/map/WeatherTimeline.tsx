import { Pause, Play } from 'lucide-react';
import { useEffect } from 'react';
import { defaultFrame, useLayerFrames } from '../../data/queries';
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
  const def = weatherLayer(useAppStore((s) => s.weather));
  const frame = useAppStore((s) => s.weatherFrame);
  const playing = useAppStore((s) => s.weatherPlaying);
  const setFrame = useAppStore((s) => s.setWeatherFrame);
  const setPlaying = useAppStore((s) => s.setWeatherPlaying);
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const frames = useLayerFrames(def);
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
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-semibold text-ink">{def.label}</span>
            <span className="num shrink-0 text-xs text-ink-2">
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
              ) : frames.length === 0 ? (
                'Loading frames'
              ) : null}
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
      {def.legend && (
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
                style={{ background: `linear-gradient(90deg, ${def.legend.alt.stops.join(', ')})` }}
                aria-hidden
              />
            </>
          )}
        </div>
      )}
      <p className="pl-11 text-[11px] leading-tight text-ink-3">{def.credit}</p>
    </div>
  );
}
