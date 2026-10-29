import {
  earthquakeScience as science,
  type EarthquakeEvent,
  type EarthquakeExtras,
} from '@terra/shared';
import { BookOpen, Waves } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEventDetail } from '../../../data/queries';
import { coordinate, depth, depthValue, integer, magnitude, utcTime } from '../../../lib/format';
import {
  FAULT_COPY,
  faultStyle,
  LEARN_MAGNITUDE,
  magTypeDescription,
  PAGER_COPY,
  placePhrase,
} from '../../../lib/quakeCopy';
import { useAppStore } from '../../../state/store';
import { cn } from '../../ui/cn';
import { Popover } from '../../ui/Popover';
import { Skeleton } from '../../ui/Skeleton';
import { DetailShell, Fact, LearnLinks, ProductLink, Section, Stats } from './parts';
import { keepTogether, SOURCE_NAMES } from './text';

/** Magnitude types in words, for Explorer (Meteorologist mode shows the code). */
const MAG_KIND: Record<string, string> = {
  mww: 'Moment magnitude',
  mwc: 'Moment magnitude',
  mwb: 'Moment magnitude',
  mwr: 'Moment magnitude',
  mw: 'Moment magnitude',
  mb: 'Body wave magnitude',
  ms: 'Surface wave magnitude',
  ml: 'Local magnitude',
  md: 'Duration magnitude',
  mh: 'Set by an analyst',
};

export function QuakeDetail({ event, onClose }: { event: EarthquakeEvent; onClose: () => void }) {
  const mode = useAppStore((s) => s.mode);
  const pro = mode === 'meteorologist';
  const detail = useEventDetail(event.id);
  const extras = detail.data?.extras ?? null;
  const d = event.details;
  const intensity = d.mmi ?? d.cdi;

  return (
    <DetailShell
      event={event}
      onClose={onClose}
      source={{ ...SOURCE_NAMES.usgs, linkLabel: 'View on USGS' }}
      place="water"
      hero={
        <Stats
          items={[
            {
              label: 'Magnitude',
              value: magnitude(event.magnitude),
              unit:
                pro && d.magType ? (
                  <span title={magTypeDescription(d.magType)}>{d.magType}</span>
                ) : undefined,
              sub: pro ? undefined : MAG_KIND[d.magType?.toLowerCase() ?? ''],
            },
            {
              label: 'Depth',
              value: depthValue(d.depthKm),
              unit: 'km',
              size: 'xl',
              sub: pro ? undefined : DEPTH_WORD[science.depthClass(d.depthKm)],
            },
          ]}
        />
      }
    >
      {d.alert && <PagerBanner alert={d.alert} />}
      {d.tsunamiFlag && <TsunamiNote />}
      {mode === 'explorer' ? (
        <ExplorerBody event={event} extras={extras} loading={detail.isPending} />
      ) : (
        <ProBody event={event} extras={extras} loading={detail.isPending} />
      )}
      <LearnLinks
        items={[
          {
            concept: 'magnitude',
            focus: magnitude(event.magnitude),
            label: 'Magnitude vs intensity',
          },
          ...(intensity != null
            ? [
                {
                  concept: 'mmi' as const,
                  focus: String(Math.round(intensity)),
                  label: `Shaking level ${science.toRoman(intensity)}`,
                },
              ]
            : []),
          { concept: 'plate-boundaries', label: 'Why the plates move' },
          ...(d.tsunamiFlag ? [{ concept: 'tsunami' as const, label: 'How tsunamis travel' }] : []),
        ]}
      />
    </DetailShell>
  );
}

const DEPTH_WORD = {
  shallow: 'Shallow',
  intermediate: 'Intermediate depth',
  deep: 'Deep',
} as const;

function PagerBanner({ alert }: { alert: NonNullable<EarthquakeEvent['details']['alert']> }) {
  const copy = PAGER_COPY[alert];
  const tone =
    alert === 'green'
      ? 'ok'
      : alert === 'yellow'
        ? 'warn'
        : alert === 'orange'
          ? 'serious'
          : 'critical';
  return (
    <div
      className="mt-4 flex items-start gap-2.5 rounded-md p-3 text-sm"
      style={{
        background: `color-mix(in oklab, var(--color-status-${tone}) 12%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(--color-status-${tone}) 35%, transparent)`,
      }}
    >
      <span
        className="mt-1 size-2.5 shrink-0 rounded-full"
        style={{ background: `var(--color-status-${tone})` }}
        aria-hidden
      />
      <span>
        <span className="font-semibold text-ink">{copy.title}.</span>{' '}
        <span className="text-ink-2">{copy.body}</span>
        <span className="mt-0.5 block text-xs text-ink-3">
          Estimated impact from the USGS PAGER system.
        </span>
      </span>
    </div>
  );
}

function TsunamiNote() {
  return (
    <div className="mt-3 flex items-start gap-2.5 rounded-md bg-surface-raised p-3 text-xs text-ink-2 shadow-hairline">
      <Waves className="mt-0.5 size-4 shrink-0 text-hazard-flood" aria-hidden />
      <span>
        This quake was large and in an ocean region. That alone does not mean a tsunami formed.
        Check{' '}
        <a
          href="https://www.tsunami.gov"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-accent-text"
        >
          tsunami.gov
        </a>{' '}
        and local authorities for official alerts.
      </span>
    </div>
  );
}

function ExplorerBody({
  event,
  extras,
  loading,
}: {
  event: EarthquakeEvent;
  extras: EarthquakeExtras | null;
  loading: boolean;
}) {
  const d = event.details;
  const m = event.magnitude;
  const intensity = d.mmi ?? d.cdi;
  const comparison = m != null ? science.familiarComparison(m) : null;
  const depthKind = science.depthClass(d.depthKm);

  return (
    <>
      <Section title="What happened">
        <p>
          A magnitude {magnitude(m)} earthquake struck{' '}
          {d.place ? keepTogether(placePhrase(d.place)) : 'here'}, at a depth of{' '}
          {keepTogether(depth(d.depthKm))}.
          {d.felt
            ? ` ${integer(d.felt)} ${d.felt === 1 ? 'person' : 'people'} reported feeling it.`
            : ''}
        </p>
      </Section>

      {m != null && (
        <Section title="How strong" aside={<LearnMagnitude />}>
          <div className="grid grid-cols-2 gap-2">
            <Fact
              label="Energy released"
              value={science.formatTnt(m).replace(' of TNT', '')}
              hint="of TNT"
            />
            <Fact
              label="Compared to M5.0"
              value={`${science.friendlyNumber(science.energyRatio(m, 5))}×`}
              hint="the energy"
            />
          </div>
          {comparison && <p className="mt-3">That is {comparison}.</p>}
          <p className="mt-2">
            Seismologists class this as a{' '}
            <span className="font-medium text-ink">{science.magnitudeClass(m).toLowerCase()}</span>{' '}
            earthquake.
          </p>
          <p className="mt-2 text-xs text-ink-3">{science.energyStepSentence(m)}</p>
        </Section>
      )}

      {intensity != null && (
        <Section title="Shaking">
          <div className="flex items-start gap-3">
            <span className="num flex h-10 min-w-10 items-center justify-center rounded-md bg-surface-raised px-2 text-md font-semibold text-ink shadow-hairline">
              {science.toRoman(intensity)}
            </span>
            <p>
              <span className="font-medium text-ink">
                {science.intensityDescription(intensity).label}.
              </span>{' '}
              {science.intensityDescription(intensity).effect}
              <span className="mt-0.5 block text-xs text-ink-3">
                Strongest {d.mmi != null ? 'estimated' : 'reported'} shaking on the Modified
                Mercalli scale.
              </span>
            </p>
          </div>
        </Section>
      )}

      <Section title="Why it happens">
        <p>{science.WHY_EARTHQUAKES_HAPPEN}</p>
        <p className="mt-2">{science.DEPTH_EXPLANATIONS[depthKind]}</p>
      </Section>

      {(loading || (extras && extras.keyPoints.length > 0)) && (
        <Section title="From the USGS">
          {loading ? (
            <div className="flex flex-col gap-2" aria-hidden>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {extras?.keyPoints.map((point) => (
                <li
                  key={point}
                  className="relative pl-3.5 before:absolute before:top-[0.6em] before:left-0 before:size-1 before:rounded-full before:bg-ink-3"
                >
                  {point}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </>
  );
}

function ProBody({
  event,
  extras,
  loading,
}: {
  event: EarthquakeEvent;
  extras: EarthquakeExtras | null;
  loading: boolean;
}) {
  const d = event.details;
  const [lon, lat] = event.anchor;
  const mech = extras?.focalMechanism;
  const pending = loading ? <Skeleton className="inline-block h-3 w-12 align-middle" /> : null;
  const pm = (value: number | null | undefined, unit: string) =>
    value != null ? ` ± ${value} ${unit}` : '';

  const rows: Array<[string, ReactNode, string?]> = [
    ['Origin time', utcTime(event.startTime)],
    ['Location', coordinate(lat, lon, 3)],
    [
      'Depth',
      <>
        {depth(d.depthKm)}
        {pending ?? pm(extras?.depthErrorKm, 'km')}
      </>,
    ],
    [
      'Magnitude',
      <>
        {magnitude(event.magnitude)} {d.magType}
        {pending ?? pm(extras?.magnitudeError, '')}
      </>,
      magTypeDescription(d.magType),
    ],
    [
      'Horizontal error',
      pending ?? (extras?.horizontalErrorKm != null ? `${extras.horizontalErrorKm} km` : 'n/a'),
    ],
    ['Review status', d.reviewStatus],
    ['Network', d.network.toUpperCase()],
    ['Stations used', d.stationCount ?? 'n/a'],
    [
      'Azimuthal gap',
      d.azimuthalGapDeg != null ? `${d.azimuthalGapDeg}°` : 'n/a',
      'Largest angle between stations around the epicenter. Under 180° means a well constrained location.',
    ],
    ['RMS residual', d.rmsSec != null ? `${d.rmsSec} s` : 'n/a'],
    [
      'Nearest station',
      d.minDistanceDeg != null
        ? `${d.minDistanceDeg}° (${Math.round(d.minDistanceDeg * 111.2)} km)`
        : 'n/a',
    ],
    ['Significance', d.significance],
    ['DYFI reports', d.felt != null ? integer(d.felt) : 'none'],
    ['Max CDI', d.cdi != null ? `${d.cdi} (${science.toRoman(d.cdi)})` : 'n/a'],
    ['Max MMI', d.mmi != null ? `${d.mmi} (${science.toRoman(d.mmi)})` : 'n/a'],
    ['PAGER', d.alert ?? 'none'],
    ['Tsunami flag', d.tsunamiFlag ? 'yes' : 'no'],
  ];

  return (
    <>
      <Section title="Origin">
        <dl className="num grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 text-xs">
          {rows.map(([label, value, hint]) => (
            <div key={label} className="hairline-b contents">
              <dt className="py-1.5 font-sans text-ink-3" title={hint}>
                {label}
              </dt>
              <dd className="py-1.5 text-right text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Focal mechanism">
        {loading ? (
          <Skeleton className="h-10 w-full" />
        ) : mech ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Fact label="Strike" value={`${Math.round(mech.strike)}°`} />
              <Fact label="Dip" value={`${Math.round(mech.dip)}°`} />
              <Fact label="Rake" value={`${Math.round(mech.rake)}°`} />
            </div>
            <p className="mt-2 text-xs text-ink-3">
              Nodal plane 1. {FAULT_COPY[faultStyle(mech.rake)]}
            </p>
          </>
        ) : (
          <p className="text-xs text-ink-3">
            No moment tensor or focal mechanism has been published for this event.
          </p>
        )}
      </Section>

      <Section title="Products">
        <div className="flex flex-wrap gap-1.5">
          {d.products.map((p) => (
            <span
              key={p}
              className="num rounded-[5px] bg-surface-raised px-1.5 py-0.5 text-2xs text-ink-2 shadow-hairline"
            >
              {p}
            </span>
          ))}
        </div>
        {extras && (
          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            {extras.shakemapUrl && <ProductLink href={extras.shakemapUrl}>ShakeMap</ProductLink>}
            {extras.pagerUrl && <ProductLink href={extras.pagerUrl}>PAGER</ProductLink>}
            {extras.dyfiUrl && <ProductLink href={extras.dyfiUrl}>Did You Feel It?</ProductLink>}
          </div>
        )}
      </Section>
    </>
  );
}

function LearnMagnitude() {
  return (
    <Popover
      label={LEARN_MAGNITUDE.title}
      align="end"
      className="w-[min(86vw,340px)] p-4"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className={cn(
            'inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium text-accent-text transition-colors',
            'hover:bg-accent-soft',
          )}
        >
          <BookOpen className="size-3.5" aria-hidden />
          Learn
        </button>
      )}
    >
      <h4 className="text-sm font-semibold text-ink">{LEARN_MAGNITUDE.title}</h4>
      {LEARN_MAGNITUDE.paragraphs.map((p) => (
        <p key={p} className="mt-2 text-sm leading-relaxed text-ink-2">
          {p}
        </p>
      ))}
    </Popover>
  );
}
