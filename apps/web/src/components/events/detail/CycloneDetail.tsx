import type { CycloneEvent } from '@terra/shared';
import { heading, ktToKmh, trackMotion } from '../../../lib/hazardFormat';
import { friendlyDate, relativeTime, utcDate, utcTime } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { useAppStore } from '../../../state/store';
import { ConceptChip } from '../../../learn/ConceptChip';
import { IntensityChart } from './IntensityChart';
import { DataRows, DetailShell, Fact, LearnLinks, Section, Stats, Tag } from './parts';
import { agencyName, basinName, SOURCE_NAMES, windSub } from './text';

export function CycloneDetail({ event, onClose }: { event: CycloneEvent; onClose: () => void }) {
  const mode = useAppStore((s) => s.mode);
  const pro = mode === 'meteorologist';
  const d = event.details;
  const cat = d.category ?? 0;
  const catLabel = cat > 0 ? `Category ${cat}` : d.classLabel;
  const movement = d.movement ?? trackMotion(d.pastTrack);
  const windPoints = [...d.pastTrack, ...d.forecast].filter((p) => p.windKt != null).length;
  const agency = agencyName(d.agency, false);
  const base =
    event.source === 'nhc'
      ? SOURCE_NAMES.nhc
      : event.source === 'gdacs'
        ? SOURCE_NAMES.gdacs
        : SOURCE_NAMES.eonet;
  const source = {
    name: base.name,
    full: event.source === 'nhc' || !agency ? base.full : `${base.full}, from ${agency} data`,
    linkLabel:
      event.source === 'nhc'
        ? 'NHC graphics'
        : event.source === 'gdacs'
          ? 'GDACS report'
          : /jtwc/i.test(event.sourceUrl)
            ? 'JTWC warning'
            : 'Original report',
  };
  const plainAgency = pro ? d.agency : agencyName(d.agency, true);

  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={d.classLabel}
      when={<CycloneWhen event={event} />}
      source={source}
      hero={
        <Stats
          items={[
            {
              label: 'Sustained wind',
              value: d.windKt == null ? '?' : ktToKmh(d.windKt),
              unit: 'km/h',
              sub: d.windKt != null ? windSub(d.windKt, pro) : undefined,
            },
            {
              label: 'Strength',
              size: 'xl',
              value: (
                <ConceptChip
                  concept="saffir-simpson"
                  focus={cat > 0 ? String(cat) : d.classification === 'TD' ? 'TD' : 'TS'}
                  question={`What does ${catLabel.toLowerCase()} mean?`}
                >
                  {catLabel}
                </ConceptChip>
              ),
            },
          ]}
        />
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
        {d.basin && <Tag>{pro ? `${d.basin} basin` : basinName(d.basin)}</Tag>}
        {plainAgency && (
          <Tag>
            <span title={pro ? (agency ?? undefined) : undefined}>{plainAgency}</span>
          </Tag>
        )}
      </div>

      {(d.pressureMb != null || movement) && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {movement && (
            <Fact
              label="Moving"
              value={heading(movement.dirDeg)}
              hint={`${ktToKmh(movement.speedKt)} km/h`}
              sub={windSub(movement.speedKt, pro)}
            />
          )}
          {d.pressureMb != null && (
            <Fact
              label="Pressure"
              value={d.pressureMb}
              hint="mb"
              sub={pro ? `${(d.pressureMb * 0.02953).toFixed(2)} inHg` : 'Lower means stronger'}
            />
          )}
        </div>
      )}

      {windPoints >= 2 && (
        <Section title="Intensity">
          <IntensityChart past={d.pastTrack} forecast={d.forecast} pro={pro} />
        </Section>
      )}

      {d.cone && (
        <Section title="The cone on the globe">
          <p>
            {d.agency === 'NHC'
              ? 'The cone shows the probable track of the storm\u2019s center. NHC sizes it so that two thirds of its past forecast errors fall inside.'
              : 'The cone shows where forecasters expect the storm\u2019s center to travel, widening as the forecast gets less certain.'}{' '}
            It does not show how big the storm is: wind, surge, and rain can reach far outside it.
          </p>
        </Section>
      )}

      {d.countries.length > 0 && (
        <Section title="Areas at risk">
          <p>{d.countries.join(', ')}</p>
        </Section>
      )}

      {pro && d.forecast.length > 0 && (
        <Section title="Forecast">
          <DataRows
            rows={d.forecast.map((p) => [
              `${utcTime(p.time, false)}${p.stage ? ` · ${p.stage}` : ''}`,
              p.windKt != null ? `${ktToKmh(p.windKt)} km/h · ${windSub(p.windKt, true)}` : 'n/a',
            ])}
          />
          {d.advisory && (
            <p className="mt-2 text-xs text-ink-3">
              Advisory {d.advisory.number}, issued {utcTime(d.advisory.issued, false)}. {agency}.
            </p>
          )}
        </Section>
      )}

      <LearnLinks
        items={[
          {
            concept: 'saffir-simpson',
            focus: cat > 0 ? String(cat) : 'TS',
            label: 'The hurricane wind scale',
          },
          { concept: 'storm-surge', focus: 'surge', label: 'Why water is the bigger danger' },
        ]}
      />
    </DetailShell>
  );
}

/** Cyclones are ongoing: lead with when the position was last fixed, then when the storm formed. */
function CycloneWhen({ event }: { event: CycloneEvent }) {
  const now = useNow();
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const fixes = [
    ...event.details.pastTrack.map((p) => p.time),
    event.updatedTime,
    event.details.advisory?.issued,
  ].filter((t): t is string => !!t);
  const last = fixes.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a), event.startTime);
  return (
    <>
      Position {relativeTime(last, now)}
      {pro && <> ({utcTime(last, false)})</>} · formed{'\u00a0'}
      {pro ? utcDate(event.startTime) : friendlyDate(event.startTime, now)}
    </>
  );
}
