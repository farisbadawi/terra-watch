import { HAZARDS, type GdacsAlert, type NaturalEvent, type StormReportEvent } from '@terra/shared';
import { utcTime } from '../../../lib/format';
import { formatMeasure, MPH_PER_KT, mphToKmh } from '../../../lib/hazardFormat';
import { ConceptChip } from '../../../learn/ConceptChip';
import type { ConceptKey } from '../../../learn/types';
import { useAppStore } from '../../../state/store';
import { DataRows, DetailShell, Fact, LearnLinks, Section, Tag } from './parts';
import {
  agencyName,
  hailCm,
  keepTogether,
  reportPlace,
  SOURCE_NAMES,
  splitTitle,
  tidyName,
  windSub,
} from './text';

export function StormReportDetail({
  event,
  onClose,
}: {
  event: StormReportEvent;
  onClose: () => void;
}) {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const d = event.details;
  const kind =
    d.reportType === 'tornado'
      ? 'Tornado report'
      : d.reportType === 'hail'
        ? 'Hail report'
        : 'Wind report';
  // "3.00 inch hail: 2 SW Grove City, MN": the panel leads with the place, written out in Explorer.
  const colon = event.title.indexOf(': ');
  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={kind}
      title={{
        hidden: colon > 0 ? event.title.slice(0, colon + 2) : '',
        shown: `${reportPlace(d.location, !pro)}, ${d.state}`,
      }}
      source={{ ...SOURCE_NAMES.spc, linkLabel: 'Reports that day' }}
      place="water"
      hero={
        <div className="mt-5 grid grid-cols-2 gap-2">
          {d.reportType === 'tornado' && (
            <Fact
              label="Rating"
              value={
                d.rating ? (
                  <ConceptChip
                    concept="ef"
                    focus={d.rating}
                    question={`What does ${d.rating} mean?`}
                  >
                    {d.rating}
                  </ConceptChip>
                ) : (
                  'Not yet rated'
                )
              }
            />
          )}
          {d.hailIn != null && (
            <Fact
              label="Hail"
              value={
                <ConceptChip
                  concept="hail-size"
                  focus={String(d.hailIn)}
                  question="How big is that?"
                >
                  {d.hailIn.toFixed(2)} in
                </ConceptChip>
              }
              sub={hailCm(d.hailIn)}
            />
          )}
          {d.windMph != null && (
            <Fact
              label="Wind"
              value={mphToKmh(d.windMph)}
              hint="km/h"
              sub={windSub(d.windMph / MPH_PER_KT, pro)}
            />
          )}
          <Fact label="County" value={`${tidyName(d.county)}, ${d.state}`} />
        </div>
      }
    >
      <Section title="Report">
        <p>{d.comments || 'No comments were included with this report.'}</p>
        {pro && (
          <p className="num mt-2 text-xs text-ink-3">
            {keepTogether(d.location)}, {d.state}
            {d.office ? ` · NWS ${d.office}` : ''} · {utcTime(event.startTime, false)}
          </p>
        )}
      </Section>
      <Section title="Good to know">
        <p>
          Storm reports come from spotters, emergency managers, and the public. They are
          preliminary: tornado ratings are assigned later by damage surveys, and some reports are
          corrected or removed.
        </p>
      </Section>
      <LearnLinks
        items={
          d.reportType === 'tornado'
            ? [
                { concept: 'ef', focus: d.rating ?? 'EF2', label: 'The EF scale' },
                { concept: 'supercell', label: 'How tornadoes form' },
              ]
            : d.reportType === 'hail'
              ? [{ concept: 'hail-size', focus: String(d.hailIn ?? 1), label: 'Hail sizes' }]
              : [{ concept: 'supercell', label: 'How severe storms work' }]
        }
      />
    </DetailShell>
  );
}

const LEARN_FOR: Partial<Record<string, Array<{ concept: ConceptKey; label: string }>>> = {
  wildfire: [
    { concept: 'wildfire-spread', label: 'How fire spreads' },
    { concept: 'frp', label: 'Reading satellite fire data' },
  ],
  volcano: [{ concept: 'vei', label: 'The explosivity index' }],
  flood: [{ concept: 'flood-depth', label: 'Why floodwater is deadly' }],
  tsunami: [{ concept: 'tsunami', label: 'How tsunamis travel' }],
};

/** GDACS alert levels in words, for Explorer (Meteorologist mode reads GDACS's own line). */
const GDACS_LEVEL: Record<GdacsAlert, string> = {
  green: 'low (green), the first of its three alert levels',
  orange: 'medium (orange), the second of its three alert levels',
  red: 'high (red), the highest of its three alert levels',
};

const HA_PER_ACRE = 0.40468564;
const KM2_PER_SQ_NMI = 3.4299;
const SQ_MI_PER_KM2 = 0.3861022;

const areaNumber = (v: number) =>
  v >= 100 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 10) / 10);
/** A converted figure: whole numbers once they are big enough that decimals are noise. */
const about = (v: number) =>
  `about ${v >= 10 ? Math.round(v).toLocaleString('en-US') : areaNumber(v)}`;

/** An area in metric first, with the other system under it. */
function areaReadout(value: number, unit: string, pro: boolean) {
  if (unit === 'ha')
    return { value: areaNumber(value), unit: 'ha', sub: `${about(value / HA_PER_ACRE)} acres` };
  if (unit === 'acres')
    return {
      value: areaNumber(value * HA_PER_ACRE),
      unit: 'ha',
      sub: `${areaNumber(value)} acres`,
    };
  if (unit === 'NM^2') {
    const km2 = value * KM2_PER_SQ_NMI;
    return {
      value: areaNumber(km2),
      unit: 'km²',
      sub: pro ? `${areaNumber(value)} sq nmi` : `${about(km2 * SQ_MI_PER_KM2)} sq mi`,
    };
  }
  return { value: formatMeasure(value, unit), unit: null, sub: null };
}

export function NaturalEventDetail({
  event,
  onClose,
}: {
  event: NaturalEvent;
  onClose: () => void;
}) {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const d = event.details;
  const meta = HAZARDS[event.hazardType];
  const prescribed = /^prescribed fire\b/i.test(event.title);
  const kicker = prescribed ? 'Prescribed fire' : meta.label;
  const split = splitTitle(event.title, [kicker, meta.label]);
  // "RX" marks a prescribed burn in the incident name, which the kicker already says.
  const shown = keepTogether(
    tidyName(prescribed && !pro ? split.rest.replace(/ RX\b/, '') : split.rest),
  );
  const agency = d.agency ? agencyName(d.agency, false) : null;
  const base = event.source === 'gdacs' ? SOURCE_NAMES.gdacs : SOURCE_NAMES.eonet;
  const tagAgency = d.agency ? (pro ? d.agency : agencyName(d.agency, true)) : null;
  // Category tags that only repeat the kicker ("Wildfires" under "Wildfire") say nothing new.
  const categories = d.categories
    .map((c) => (c.length <= 3 ? meta.label : c))
    .filter((c) => ![meta.label, meta.plural].some((l) => l.toLowerCase() === c.toLowerCase()));
  const area =
    event.magnitude != null && event.magnitudeUnit
      ? areaReadout(event.magnitude, event.magnitudeUnit, pro)
      : null;
  const measured = d.history.filter((h) => h.value != null);
  const level = d.gdacsAlert
    ? `GDACS rates the expected humanitarian impact as ${GDACS_LEVEL[d.gdacsAlert]}.`
    : null;
  const assessment = pro ? (d.severityText ?? level) : (level ?? d.severityText);

  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={kicker}
      title={{ hidden: split.prefix, shown }}
      source={{
        name: base.name,
        full: agency && agency !== base.full ? `${base.full}, from ${agency} data` : base.full,
        linkLabel:
          event.source === 'gdacs'
            ? 'GDACS report'
            : /usicecenter/.test(event.sourceUrl)
              ? 'Iceberg data'
              : 'Original report',
      }}
      hero={
        area ? (
          <div className="mt-5">
            <p className="label">
              {event.magnitudeUnit === 'ha' || event.magnitudeUnit === 'acres'
                ? prescribed
                  ? 'Area'
                  : 'Area burned'
                : 'Size'}
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="num text-2xl font-semibold tracking-tight text-ink">
                {area.value}
              </span>
              {area.unit && <span className="num text-sm text-ink-3">{area.unit}</span>}
            </p>
            {area.sub && <p className="num mt-1 text-xs text-ink-3">{area.sub}</p>}
          </div>
        ) : undefined
      }
    >
      {(d.gdacsAlert || tagAgency || categories.length > 0) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {d.gdacsAlert && (
            <Tag
              tone={
                d.gdacsAlert === 'red' ? 'critical' : d.gdacsAlert === 'orange' ? 'warn' : 'neutral'
              }
            >
              GDACS {d.gdacsAlert} alert
            </Tag>
          )}
          {tagAgency && (
            <Tag>
              <span title={pro ? (agency ?? undefined) : undefined}>{tagAgency}</span>
            </Tag>
          )}
          {categories.map((c) => (
            <Tag key={c}>{c}</Tag>
          ))}
        </div>
      )}
      {assessment && (
        <Section title="Assessment">
          <p>{assessment}</p>
          {event.source === 'gdacs' && (
            <p className="mt-2 text-xs text-ink-3">
              GDACS alerts are automatic estimates and are not reviewed.
            </p>
          )}
        </Section>
      )}
      {d.countries.length > 0 && (
        <Section title="Countries">
          <p>{d.countries.join(', ')}</p>
        </Section>
      )}
      {pro && (
        <Section title="Record">
          <DataRows
            rows={[
              ['First reported', utcTime(event.startTime)],
              ['Last update', event.updatedTime ? utcTime(event.updatedTime) : 'n/a'],
              ['Measurements', String(measured.length)],
              ['Source id', event.sourceEventId],
            ]}
          />
        </Section>
      )}
      <LearnLinks items={LEARN_FOR[event.hazardType] ?? []} />
    </DetailShell>
  );
}
