import type { StormCheckResponse } from '@terra/shared';
import { RefreshCw } from 'lucide-react';
import { useMemo } from 'react';
import { useReverseGeocode } from '../../data/queries';
import { relativeTime } from '../../lib/format';
import { useNow, usePrefersReducedMotion } from '../../lib/hooks';
import { Disclaimer } from '../sidebar/Sidebar';
import { WEATHER_SERVICES } from './copy';
import { useStormCheckData } from './data';
import { DaysCard } from './DaysCard';
import { HoursCard, ModelCard } from './HoursCard';
import { Ladder } from './Ladder';
import { MinutesCard } from './MinutesCard';
import { useNearbyLive } from './nearby';
import { OutsideCard } from './OutsideCard';
import { Card, Empty } from './parts';
import { TONE, tint } from './tone';
import type { StormPlace } from './store';
import { isStormAlert, ladder, verdict, type RungId, type Verdict } from './verdict';

function VerdictBlock({ v }: { v: Verdict }) {
  const { color, icon: Icon, label } = TONE[v.tone];
  return (
    <section
      aria-live="polite"
      aria-labelledby="storm-verdict"
      className="rounded-xl p-4"
      style={{ background: tint(color, 11), boxShadow: `inset 0 0 0 1px ${tint(color, 42)}` }}
    >
      <p className="flex items-center gap-2 text-xs font-semibold" style={{ color }}>
        <span
          className="relative flex size-6 items-center justify-center rounded-full"
          style={{ background: tint(color, 22) }}
        >
          {v.tone === 'danger' && (
            <span
              aria-hidden
              className="absolute inset-0 rounded-full motion-safe:animate-ping"
              style={{ background: color, opacity: 0.3 }}
            />
          )}
          <Icon className="relative size-3.5" aria-hidden />
        </span>
        {label}
      </p>
      <h3
        id="storm-verdict"
        className="mt-2.5 text-lg leading-snug font-semibold tracking-tight text-balance text-ink"
      >
        {v.title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-pretty text-ink-2">{v.detail}</p>
    </section>
  );
}

function ReportSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy aria-label="Checking this place">
      <span className="skeleton block h-32 w-full rounded-xl" />
      <span className="skeleton block h-20 w-full rounded-lg" />
      <span className="skeleton block h-56 w-full rounded-xl" />
    </div>
  );
}

const SOURCE_NAMES = { nws: 'NWS', spc: 'SPC', iem: 'SPC discussions' } as Record<string, string>;

function Freshness({
  check,
  fetching,
  now,
}: {
  check: StormCheckResponse;
  fetching: boolean;
  now: number;
}) {
  const troubled = check.sources.filter((s) => !s.ok || s.stale);
  return (
    <p className="num flex items-center gap-1.5 text-xs text-ink-3">
      <RefreshCw className={fetching ? 'size-3 animate-spin' : 'size-3'} aria-hidden />
      Checked {relativeTime(check.checkedAt, now)}, every minute
      {troubled.length > 0 &&
        `. ${troubled.map((s) => `${SOURCE_NAMES[s.id] ?? s.id} ${s.ok ? 'delayed' : 'unavailable'}`).join(', ')}`}
    </p>
  );
}

/** Everything for one place, in the order forecasters work: days, hours, minutes. */
export function Report({ place }: { place: StormPlace }) {
  const q = useStormCheckData(place);
  const r = useReverseGeocode(place.lat, place.lon);
  const now = useNow(30_000);
  const reduced = usePrefersReducedMotion();
  const nearby = useNearbyLive(place.lat, place.lon);
  const countryCode = r.data?.place?.countryCode ?? null;
  const country = r.data?.place?.country ?? null;
  const check = q.data;

  const v = useMemo(
    () =>
      check &&
      verdict(check, {
        now,
        service: countryCode ? (WEATHER_SERVICES[countryCode]?.name ?? null) : null,
        country,
        nearbyLive: nearby.map((n) => ({
          title: n.event.title,
          distanceKm: n.distanceKm,
          cyclone: n.event.hazardType === 'tropical-cyclone',
        })),
      }),
    [check, now, countryCode, country, nearby],
  );

  if (!check || !v) {
    if (q.isError)
      return (
        <Empty>
          The storm check could not be loaded just now. It will try again in a moment; for safety
          decisions, follow your local authorities.
        </Empty>
      );
    return <ReportSkeleton />;
  }

  const rungs = ladder(check);
  const jump = (id: RungId) => {
    const target = check.coverage.nws
      ? `storm-${id}`
      : id === 'hours'
        ? 'storm-model'
        : 'storm-official';
    document
      .getElementById(target)
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };
  const storms = check.alerts.filter(isStormAlert);
  const others = check.alerts.filter((a) => !isStormAlert(a));

  return (
    <div className="flex flex-col gap-4">
      <VerdictBlock v={v} />
      <Disclaimer className="-mt-1 px-1" />
      <div className="rounded-xl bg-surface-raised px-2 pt-3 pb-1 shadow-hairline">
        <Ladder rungs={rungs} onJump={jump} />
        <p className="px-2 pt-1 pb-2 text-center text-xs text-ink-3">
          {check.coverage.nws
            ? 'Forecasters close in on a storm in three steps. Lit steps are in effect here.'
            : 'The US system, step by step. Other countries run their own.'}
        </p>
      </div>

      {check.coverage.nws ? (
        <>
          {check.coverage.spc ? (
            <DaysCard outlooks={check.outlooks} lat={check.lat} lon={check.lon} />
          ) : (
            <Card id="storm-days" step={1} scale="Days ahead" title="Convective outlooks">
              <Empty>
                SPC outlooks cover the lower 48 states. Here, the forecast from your local NWS
                office covers storms days ahead.
              </Empty>
            </Card>
          )}
          <HoursCard
            watches={storms.filter((a) => a.tier === 'watch')}
            discussions={check.discussions}
            spc={check.coverage.spc}
          />
          <ModelCard lat={check.lat} lon={check.lon} />
          <MinutesCard
            warnings={storms.filter((a) => a.tier === 'warning')}
            storms={check.storms}
            others={others}
            lat={check.lat}
            lon={check.lon}
          />
        </>
      ) : (
        <>
          <OutsideCard
            countryCode={countryCode}
            country={country}
            nearby={nearby}
            lat={check.lat}
            lon={check.lon}
          />
          <ModelCard lat={check.lat} lon={check.lon} />
        </>
      )}

      <Freshness check={check} fetching={q.isFetching} now={now} />
      <p className="text-xs leading-relaxed text-ink-3">
        Sources:{' '}
        {check.coverage.spc ? 'NOAA Storm Prediction Center outlooks and discussions, ' : ''}
        {check.coverage.nws ? 'NOAA National Weather Service alerts, ' : ''}NOAA GFS model. Public
        domain. Terra Watch only shows what these agencies publish; it makes no forecasts of its
        own.
      </p>
    </div>
  );
}
