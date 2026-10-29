import { isAlert, type Place } from '@terra/shared';
import { CalendarDays, Clock3, Crosshair, LocateFixed, MapPin, Search, Timer } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAllEvents, usePlaces } from '../../data/queries';
import { globeController } from '../../globe/controller';
import { mapEngineRef } from '../../lib/switchSurface';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import { useStormCheck, type StormPlace } from './store';

const regionOf = (p: Pick<Place, 'countryCode' | 'admin1' | 'country' | 'kind'>) =>
  p.kind === 'country' ? null : p.countryCode === 'US' ? p.admin1 : p.country;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Three ways to pick a place: search, the device's location, or wherever the map is looking. */
export function PlacePicker({ autoFocus = true }: { autoFocus?: boolean }) {
  const setPlace = useStormCheck((s) => s.setPlace);
  const current = useStormCheck((s) => s.place);
  const setPicking = useStormCheck((s) => s.setPicking);
  const surface = useAppStore((s) => s.surface);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const debounced = useDebounced(query, 160);
  const places = usePlaces(debounced);
  const results = query.trim().length >= 2 ? (places.data?.places ?? []).slice(0, 6) : [];

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  const choose = (p: StormPlace) => setPlace(p);
  const choosePlace = (p: Place) =>
    choose({ lat: p.lat, lon: p.lon, name: p.name, region: regionOf(p) });

  const locate = () => {
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('This browser cannot share its location. Search for a place instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        choose({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: null, region: null });
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location is blocked for this site. Allow it in your browser, or search for a place.'
            : 'Your location could not be found just now. Search for a place instead.',
        );
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 10 * 60_000 },
    );
  };

  const useCenter = () => {
    const c =
      surface === 'map' ? mapEngineRef.current?.view() : globeController.current?.centerState();
    if (c) choose({ lat: c.lat, lon: c.lon, name: null, region: null });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const p = results[Math.min(active, results.length - 1)];
      if (p) choosePlace(p);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search a town or city"
          aria-label="Search a town or city"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full rounded-lg bg-surface-raised pr-3 pl-9 text-base text-ink shadow-[inset_0_0_0_1px_var(--color-line)] outline-none placeholder:text-ink-3 focus:shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
        />
        {places.isFetching && query.trim().length >= 2 && (
          <span
            className="absolute top-1/2 right-3 size-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-line-strong border-t-ink-2"
            aria-hidden
          />
        )}
      </div>

      {query.trim().length >= 2 && (
        <ul id={listId} role="listbox" aria-label="Places" className="-mt-1 flex flex-col">
          {results.length === 0 && !places.isFetching && (
            <li className="px-3 py-2 text-sm text-ink-3">No place matches “{query.trim()}”.</li>
          )}
          {results.map((p, i) => (
            <li
              key={`${p.kind}-${p.countryCode}-${p.name}-${p.lat}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              onClick={() => choosePlace(p)}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 transition-colors',
                i === active ? 'bg-active' : 'hover:bg-hover',
              )}
            >
              <MapPin className="size-4 shrink-0 text-ink-3" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.name}</span>
              <span className="truncate text-xs text-ink-3">
                {p.kind === 'country'
                  ? 'Country'
                  : [p.admin1, p.country].filter(Boolean).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-surface-raised px-3 text-sm font-medium text-ink shadow-hairline transition-colors hover:bg-hover disabled:opacity-60"
        >
          <LocateFixed className={cn('size-4', locating && 'animate-pulse')} aria-hidden />
          {locating ? 'Finding you…' : 'Use my location'}
        </button>
        <button
          type="button"
          onClick={useCenter}
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-surface-raised px-3 text-sm font-medium text-ink shadow-hairline transition-colors hover:bg-hover"
        >
          <Crosshair className="size-4" aria-hidden />
          {surface === 'map' ? 'Center of the map' : 'Center of the globe'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-status-warn">
          {error}
        </p>
      )}
      <p className="text-xs text-ink-3">
        Your place stays in this browser. Your location is only used to look up this check.
      </p>

      <LiveExamples onPick={choose} />

      {current && (
        <button
          type="button"
          onClick={() => setPicking(false)}
          className="self-start text-sm font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline"
        >
          Keep {current.name ?? 'the current place'}
        </button>
      )}
    </div>
  );
}

/** Places under a watch or warning right now: a live example to learn from. */
function LiveExamples({ onPick }: { onPick: (p: StormPlace) => void }) {
  const events = useAllEvents();
  const examples = useMemo(() => {
    const seen = new Set<string>();
    return events
      .filter(isAlert)
      .sort(
        (a, b) =>
          Number(b.details.alertType === 'warning') - Number(a.details.alertType === 'warning') ||
          b.severity - a.severity,
      )
      .flatMap((e) => {
        const county = e.details.areaDesc.split(';')[0]?.trim() ?? '';
        if (!county || seen.has(county)) return [];
        seen.add(county);
        const [lon, lat] =
          e.details.motion?.lon != null && e.details.motion.lat != null
            ? [e.details.motion.lon, e.details.motion.lat]
            : e.anchor;
        return [{ county, event: e.details.event, lat, lon }];
      })
      .slice(0, 3);
  }, [events]);
  if (!examples.length) return null;
  return (
    <div className="border-t border-line pt-3">
      <p className="label">Storms in effect right now, to see a live example</p>
      <div className="mt-2 flex flex-col gap-1">
        {examples.map((x) => (
          <button
            key={x.county}
            type="button"
            onClick={() => onPick({ lat: x.lat, lon: x.lon, name: x.county, region: null })}
            className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-hover"
          >
            <span className="truncate text-sm text-ink">{x.county}</span>
            <span className="shrink-0 text-xs text-ink-3">{x.event}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  {
    icon: CalendarDays,
    scale: 'Days ahead',
    product: 'Outlooks',
    text: 'The Storm Prediction Center maps where severe storms could form, up to three days out.',
  },
  {
    icon: Clock3,
    scale: 'Hours ahead',
    product: 'Watches',
    text: 'When the ingredients come together, a watch covers a large area for a few hours.',
  },
  {
    icon: Timer,
    scale: 'Minutes ahead',
    product: 'Warnings',
    text: 'When radar or spotters see a storm turn dangerous, the local NWS office warns the area in its path.',
  },
];

/** The three steps the check walks through, before a place is chosen. */
export function HowItWorks() {
  return (
    <section
      aria-labelledby="storm-how"
      className="rounded-xl bg-surface-raised p-4 shadow-hairline"
    >
      <h3 id="storm-how" className="text-sm font-semibold text-ink">
        How forecasters see a storm coming
      </h3>
      <ol className="mt-3 flex flex-col gap-3">
        {STEPS.map(({ icon: Icon, scale, product, text }) => (
          <li key={scale} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
              <Icon className="size-3.5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-ink">
                <span className="font-semibold">{product}</span>
                <span className="text-ink-3"> · {scale}</span>
              </span>
              <span className="block text-sm leading-relaxed text-ink-2">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
