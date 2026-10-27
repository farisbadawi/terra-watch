import type { AlertEvent } from '@terra/shared';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { countdown, utcTime } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { ConceptChip } from '../../../learn/ConceptChip';
import { useAppStore } from '../../../state/store';
import { DataRows, DetailShell, Fact, LearnLinks, Section, Tag } from './parts';
import { SeeOnRadar } from './SeeOnRadar';
import { StormPath } from './StormPath';

export function AlertDetail({ event, onClose }: { event: AlertEvent; onClose: () => void }) {
  const mode = useAppStore((s) => s.mode);
  const now = useNow(10_000);
  const [showText, setShowText] = useState(false);
  const d = event.details;
  const until = d.ends ?? d.expires;
  const warning = d.alertType === 'warning';
  const tornado = d.event.startsWith('Tornado');
  const flood = d.event.startsWith('Flash Flood');

  return (
    <DetailShell
      event={event}
      onClose={onClose}
      kicker={d.event}
      source={{ label: 'NOAA National Weather Service', linkLabel: 'Forecast for this area' }}
      place="none"
      hero={
        <div className="mt-5">
          <p className="label">{warning ? 'Warning ends in' : 'Watch ends in'}</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight text-ink">
            {countdown(until, now)}
          </p>
          <p className="num mt-0.5 text-xs text-ink-3">
            until{' '}
            {new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{' '}
            local time
          </p>
        </div>
      }
    >
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Tag>
          <ConceptChip
            concept="watch-warning"
            focus={warning ? 'warning' : 'watch'}
            question={warning ? 'Warning or watch?' : 'Watch or warning?'}
          >
            {warning ? 'Warning' : 'Watch'}
          </ConceptChip>
        </Tag>
        {d.tornadoDetection && (
          <Tag>{d.tornadoDetection === 'OBSERVED' ? 'Tornado observed' : 'Radar indicated'}</Tag>
        )}
        {d.damageThreat && (
          <Tag
            tone={
              d.damageThreat === 'catastrophic' || d.damageThreat === 'destructive'
                ? 'critical'
                : 'warn'
            }
          >
            <ConceptChip
              concept="damage-threat"
              focus={d.damageThreat}
              question="What do damage threat tags mean?"
            >
              {d.damageThreat} damage threat
            </ConceptChip>
          </Tag>
        )}
        {d.pds && !d.emergency && <Tag tone="warn">Particularly dangerous situation</Tag>}
        {d.emergency && (
          <Tag tone="critical">{tornado ? 'Tornado emergency' : 'Flash flood emergency'}</Tag>
        )}
      </div>

      {(d.emergency || d.instruction) && (
        <div
          className={`mt-4 rounded-md p-3 text-sm ${d.emergency ? 'bg-status-critical/12 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-critical)_45%,transparent)]' : 'bg-surface-raised shadow-hairline'}`}
        >
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <ShieldAlert className="size-4 text-status-warn" aria-hidden />
            What the National Weather Service says to do
          </p>
          <p className="mt-1.5 leading-relaxed whitespace-pre-line text-ink-2">
            {d.instruction ?? 'Take protective action now if you are in the warned area.'}
          </p>
          <p className="mt-2 text-xs text-ink-3">
            Shown for awareness. Terra Watch is not an official warning service: follow the NWS and
            local officials.
          </p>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        {d.maxHailIn != null && (
          <Fact
            label="Hail up to"
            value={
              <ConceptChip
                concept="hail-size"
                focus={String(d.maxHailIn)}
                question="How big is that?"
              >
                {d.maxHailIn.toFixed(2)}
              </ConceptChip>
            }
            hint="inches"
          />
        )}
        {d.maxWindMph != null && <Fact label="Gusts up to" value={d.maxWindMph} hint="mph" />}
      </div>

      {warning && (tornado || d.event.startsWith('Severe Thunderstorm')) && (
        <SeeOnRadar event={event} rotation={tornado} />
      )}
      {warning && <StormPath event={event} />}

      {mode === 'explorer' && (
        <Section title="What this means">
          <p>
            {warning
              ? tornado
                ? 'A tornado is happening or about to happen inside the outlined area, seen by spotters or detected on radar. Warnings are drawn around the storm itself, so they move and update as it travels.'
                : flood
                  ? 'Flash flooding is happening or about to happen inside the outlined area. Water can rise in minutes, and just 12 inches (30 cm) of rushing water can carry away most cars.'
                  : 'A severe thunderstorm is happening or about to happen inside the outlined area, with damaging wind gusts of 58 mph or more, hail an inch or larger, or both.'
              : 'Conditions over this area could produce severe weather in the next few hours. Nothing may be happening yet, so stay alert and have a plan.'}
          </p>
        </Section>
      )}

      <Section title="Area">
        <p>{d.areaDesc}</p>
      </Section>

      {d.description && (
        <Section
          title="Full text"
          aside={
            <button
              type="button"
              onClick={() => setShowText((s) => !s)}
              className="text-xs font-medium text-accent-text hover:underline"
            >
              {showText ? 'Hide' : 'Show'}
            </button>
          }
        >
          {showText && (
            <p className="text-xs leading-relaxed whitespace-pre-line text-ink-2">
              {d.description}
            </p>
          )}
        </Section>
      )}

      {mode === 'meteorologist' && (
        <Section title="Product">
          <DataRows
            rows={[
              ['Issued', utcTime(event.updatedTime ?? event.startTime)],
              ['Expires', utcTime(d.expires)],
              ['Severity, certainty, urgency', `${d.nwsSeverity}, ${d.certainty}, ${d.urgency}`],
              ['Office', d.sender],
              ...(d.vtec ? ([['VTEC', d.vtec]] as Array<[string, string]>) : []),
            ]}
          />
        </Section>
      )}

      <LearnLinks
        items={[
          {
            concept: 'watch-warning',
            focus: warning ? 'warning' : 'watch',
            label: 'Watch vs warning',
          },
          ...(tornado
            ? [
                { concept: 'supercell' as const, label: 'How tornadoes form' },
                { concept: 'ef' as const, label: 'The EF scale' },
              ]
            : []),
          ...(d.maxHailIn != null
            ? [{ concept: 'hail-size' as const, focus: String(d.maxHailIn), label: 'Hail sizes' }]
            : []),
          ...(d.event.startsWith('Flash')
            ? [{ concept: 'flood-depth' as const, label: 'Why floodwater is deadly' }]
            : []),
        ]}
      />
    </DetailShell>
  );
}
