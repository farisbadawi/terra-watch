import { HAZARDS, type NaturalEvent, type StormReportEvent } from '@terra/shared';
import { utcTime } from '../../../lib/format';
import { formatMeasure } from '../../../lib/hazardFormat';
import { ConceptChip } from '../../../learn/ConceptChip';
import type { ConceptKey } from '../../../learn/types';
import { useAppStore } from '../../../state/store';
import { DataRows, DetailShell, Fact, LearnLinks, Section, Tag } from './parts';

export function StormReportDetail({
  event,
  onClose,
}: {
  event: StormReportEvent;
  onClose: () => void;
}) {
  const d = event.details;
  const kind =
    d.reportType === 'tornado'
      ? 'Tornado report'
      : d.reportType === 'hail'
        ? 'Hail report'
        : 'Wind report';
  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={kind}
      source={{ label: 'NOAA Storm Prediction Center (preliminary)', linkLabel: "Today's reports" }}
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
                  {d.hailIn.toFixed(2)}
                </ConceptChip>
              }
              hint="inches"
            />
          )}
          {d.windMph != null && <Fact label="Wind" value={d.windMph} hint="mph" />}
          <Fact label="County" value={`${d.county}, ${d.state}`} />
        </div>
      }
    >
      <Section title="Report">
        <p>{d.comments || 'No comments were included with this report.'}</p>
        <p className="mt-2 text-xs text-ink-3">
          {d.location}, {d.state}
          {d.office ? ` · NWS ${d.office}` : ''} · {utcTime(event.startTime, false)}
        </p>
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

export function NaturalEventDetail({
  event,
  onClose,
}: {
  event: NaturalEvent;
  onClose: () => void;
}) {
  const mode = useAppStore((s) => s.mode);
  const d = event.details;
  const meta = HAZARDS[event.hazardType];
  const sourceLabel = event.source === 'gdacs' ? 'GDACS' : 'NASA EONET';
  const measured = d.history.filter((h) => h.value != null);
  return (
    <DetailShell
      event={event}
      onClose={onClose}
      source={{
        label: sourceLabel,
        linkLabel: event.source === 'gdacs' ? 'GDACS report' : 'Source',
      }}
      hero={
        event.magnitude != null && event.magnitudeUnit ? (
          <div className="mt-5">
            <p className="label">
              {event.magnitudeUnit === 'ha' || event.magnitudeUnit === 'acres'
                ? 'Area burned'
                : 'Size'}
            </p>
            <p className="num mt-1 text-2xl font-semibold tracking-tight text-ink">
              {formatMeasure(event.magnitude, event.magnitudeUnit)}
            </p>
            {event.magnitudeUnit === 'ha' && (
              <p className="num mt-0.5 text-xs text-ink-3">
                about {Math.round(event.magnitude * 2.4710538).toLocaleString('en-US')} acres
              </p>
            )}
          </div>
        ) : undefined
      }
    >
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
        {d.agency && <Tag>{d.agency}</Tag>}
        {d.categories.map((c) => (
          <Tag key={c}>{c.length <= 3 ? meta.label : c}</Tag>
        ))}
      </div>
      {d.severityText && (
        <Section title="Assessment">
          <p>{d.severityText}</p>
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
      {mode === 'meteorologist' && (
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
