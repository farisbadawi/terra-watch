import { HAZARDS } from '@terra/shared';
import { ArrowUpRight } from 'lucide-react';
import { glyphFor } from '../../lib/hazardFormat';
import { useAppStore } from '../../state/store';
import { HazardBadge } from '../ui/HazardGlyph';
import { WEATHER_SERVICES, WMO_WARNINGS } from './copy';
import { Card, Empty, LearnLink, LearnRow } from './parts';
import { RadarButton } from './MinutesCard';
import type { NearbyLive } from './nearby';
import { compass } from './verdict';

/** Outside the US: who issues the official warnings, and what the app's feeds see nearby. */
export function OutsideCard({
  countryCode,
  country,
  nearby,
  lat,
  lon,
}: {
  countryCode: string | null;
  country: string | null;
  nearby: NearbyLive[];
  lat: number;
  lon: number;
}) {
  const select = useAppStore((s) => s.select);
  const service = countryCode ? WEATHER_SERVICES[countryCode] : undefined;
  return (
    <Card
      id="storm-official"
      scale="Official warnings"
      title={country ? `Storm warnings for ${country}` : 'Storm warnings here'}
    >
      <p className="text-sm leading-relaxed text-ink-2">
        The National Weather Service and the Storm Prediction Center cover the United States. Here,
        outlooks, watches, and warnings come from{' '}
        {service
          ? service.name
          : country
            ? `${country}'s national weather service`
            : 'the national weather service'}
        . Follow them, and your local authorities, for any safety decision.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {service && (
          <a
            href={service.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            Open {service.name.replace(/^the /, '')}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        )}
        <a
          href={WMO_WARNINGS}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-raised px-3 text-xs font-medium text-ink-2 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
        >
          Official warnings worldwide (WMO)
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>

      <div>
        <p className="label">Storms in Terra Watch's live feeds nearby</p>
        {nearby.length ? (
          <ul className="mt-1 flex flex-col">
            {nearby.map(({ event: e, distanceKm: d, bearingDeg: b }) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => select(e.id, { fly: true })}
                  className="flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left transition-colors hover:bg-hover"
                >
                  <HazardBadge meta={HAZARDS[e.hazardType]} glyph={glyphFor(e)} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{e.title}</span>
                  <span className="num shrink-0 text-xs text-ink-3">
                    {Math.round(d).toLocaleString()} km {compass(b)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No cyclones, severe storms, or floods in the live feeds near this place.</Empty>
        )}
      </div>

      <RadarButton lat={lat} lon={lon} rotation={false} us={false} />
      <LearnRow>
        <LearnLink moduleId="watch-warning" label="Watch vs warning" />
        {nearby.some((n) => n.event.hazardType === 'tropical-cyclone') && (
          <LearnLink moduleId="saffir-simpson" label="Hurricane categories" />
        )}
      </LearnRow>
    </Card>
  );
}
