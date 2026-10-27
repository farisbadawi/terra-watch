import type { CycloneEvent } from '@terra/shared';
import { heading, ktToKmh, ktToMph, trackMotion } from '../../../lib/hazardFormat';
import { relativeTime, utcTime } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { useAppStore } from '../../../state/store';
import { ConceptChip } from '../../../learn/ConceptChip';
import { IntensityChart } from './IntensityChart';
import { DataRows, DetailShell, Fact, LearnLinks, Section, Tag } from './parts';

const AGENCY: Record<string, string> = {
  NHC: 'NOAA National Hurricane Center',
  JTWC: 'Joint Typhoon Warning Center (via GDACS)',
  NOAA: 'NOAA (via GDACS)',
};

export function CycloneDetail({ event, onClose }: { event: CycloneEvent; onClose: () => void }) {
  const mode = useAppStore((s) => s.mode);
  const pro = mode === 'meteorologist';
  const d = event.details;
  const cat = d.category ?? 0;
  const catLabel = cat > 0 ? `Category ${cat}` : d.classLabel;
  const movement = d.movement ?? trackMotion(d.pastTrack);
  const windPoints = [...d.pastTrack, ...d.forecast].filter((p) => p.windKt != null).length;
  const sourceLabel =
    event.source === 'nhc'
      ? 'NOAA National Hurricane Center'
      : event.source === 'gdacs'
        ? 'GDACS'
        : 'NASA EONET';

  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={d.classLabel}
      when={<CycloneWhen event={event} />}
      source={{
        label: sourceLabel,
        linkLabel: event.source === 'nhc' ? 'NHC graphics' : 'Event report',
      }}
      hero={
        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <p className="label">Sustained wind</p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="num text-hero font-semibold tracking-tightest text-ink">
                {d.windKt == null ? '?' : pro ? d.windKt : ktToKmh(d.windKt)}
              </span>
              <span className="num text-sm text-ink-3">{pro ? 'kt' : 'km/h'}</span>
            </p>
            {d.windKt != null && (
              <p className="num mt-0.5 text-xs text-ink-3">
                {pro
                  ? `${ktToKmh(d.windKt)} km/h · ${ktToMph(d.windKt)} mph`
                  : `${ktToMph(d.windKt)} mph · ${d.windKt} kt`}
              </p>
            )}
          </div>
          <div className="pb-1">
            <p className="label">Strength</p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
              <ConceptChip
                concept="saffir-simpson"
                focus={cat > 0 ? String(cat) : d.classification === 'TD' ? 'TD' : 'TS'}
                question={`What does ${catLabel.toLowerCase()} mean?`}
              >
                {catLabel}
              </ConceptChip>
            </p>
          </div>
        </div>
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
        {d.basin && <Tag>{d.basin} basin</Tag>}
        <Tag>{d.agency}</Tag>
      </div>

      {(d.pressureMb != null || movement) && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {movement && (
            <Fact
              label="Moving"
              value={heading(movement.dirDeg)}
              hint={
                pro
                  ? `${Math.round(movement.speedKt)} kt`
                  : `${Math.round(movement.speedKt * 1.852)} km/h`
              }
            />
          )}
          {d.pressureMb != null && <Fact label="Pressure" value={d.pressureMb} hint="mb" />}
        </div>
      )}

      {windPoints >= 2 && (
        <Section title="Intensity">
          <IntensityChart past={d.pastTrack} forecast={d.forecast} units={pro ? 'kt' : 'kmh'} />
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
              utcTime(p.time, false),
              `${p.windKt ?? '?'} kt${p.stage ? ` · ${p.stage}` : ''}`,
            ])}
          />
          {d.advisory && (
            <p className="mt-2 text-xs text-ink-3">
              Advisory {d.advisory.number}, issued {utcTime(d.advisory.issued, false)}.{' '}
              {AGENCY[d.agency] ?? d.agency}.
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
  const formed = new Date(event.startTime).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return (
    <>
      Position {relativeTime(last, now)}
      {pro && <> ({utcTime(last, false)})</>} · formed {formed}
    </>
  );
}
