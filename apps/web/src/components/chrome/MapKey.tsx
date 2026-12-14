import { HAZARDS, HAZARD_GROUPS, type HazardGroup } from '@terra/shared';
import { Shapes } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSpcOutlook } from '../../data/queries';
import { useAppStore } from '../../state/store';
import { HazardBadge } from '../ui/HazardGlyph';
import { Popover } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';
import { GROUP_LABELS } from '../../lib/groups';

/** Same ramp as the globe's fire layer, low to intense radiative power. */
const FIRE_RAMP = ['#b8361a', '#e8661a', '#ff9a3c', '#ffd27a', '#fff2cf'];

function Row({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="flex w-14 shrink-0 items-center justify-center">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm text-ink">{title}</span>
        {hint && <span className="block text-xs text-ink-3">{hint}</span>}
      </span>
    </li>
  );
}

const Swatch = ({ style }: { style: React.CSSProperties }) => (
  <span className="h-4 w-6 rounded-[4px]" style={style} />
);

/** What every mark on the globe means. A popover, so the map stays clear until you ask. */
export function MapKey() {
  const mode = useAppStore((s) => s.mode);
  const layers = useAppStore((s) => s.layers);
  const outlook = useSpcOutlook(layers.outlook);
  const pro = mode === 'meteorologist';
  const groups = [...HAZARD_GROUPS, 'other'] as HazardGroup[];
  const categorical = layers.outlook ? (outlook.data?.categorical ?? []) : [];
  const quake = HAZARDS.earthquake;
  return (
    <Popover
      label="Map key"
      side="top"
      align="end"
      fitViewport
      className="w-[320px] overflow-y-auto overscroll-contain p-4"
      trigger={(props) => (
        <Tooltip content="Map key" side="left">
          <button
            type="button"
            {...props}
            aria-label="Map key"
            className="glass duration-fast flex size-10 items-center justify-center rounded-xl text-ink-2 transition-colors hover:text-ink"
          >
            <Shapes className="size-[18px]" aria-hidden />
          </button>
        </Tooltip>
      )}
    >
      <h2 className="eyebrow">Map key</h2>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
        {groups.map((g) => (
          <li key={g} className="flex items-center gap-2 text-sm text-ink-2">
            <HazardBadge
              meta={HAZARDS[GROUP_LABELS[g].hazard]}
              variant="disc"
              size="sm"
              muted={!layers.groups[g]}
            />
            {GROUP_LABELS[g].short}
          </li>
        ))}
      </ul>

      <h3 className="label mt-5">Markers</h3>
      <ul className="mt-1">
        <Row
          icon={
            <span className="flex items-center gap-1.5">
              <span
                className="size-1.5 rounded-full"
                style={{ background: `var(${quake.colorToken})` }}
              />
              <HazardBadge meta={quake} variant="disc" size="xs" />
              <HazardBadge meta={quake} variant="disc" size="md" />
            </span>
          }
          title="Bigger means stronger"
          hint={'Small dots are minor events'}
        />
        <Row
          icon={
            <span
              className="flex rounded-full"
              style={{
                boxShadow: `0 0 0 2.5px var(--color-surface-strong), 0 0 0 4px color-mix(in oklab, var(${quake.colorToken}) 60%, transparent)`,
              }}
            >
              <HazardBadge meta={quake} variant="disc" size="sm" />
            </span>
          }
          title={pro ? 'Under an hour old, or ongoing' : 'New or still happening'}
          hint="Pulses gently on the globe"
        />
        <Row
          icon={
            <span
              className="num flex size-7 items-center justify-center rounded-full bg-[#0f1012] text-[11px] font-semibold text-[#f4f4f5]"
              style={{
                boxShadow: `inset 0 0 0 1.5px var(--globe-hazard-earthquake)`,
              }}
            >
              12
            </span>
          }
          title="A group of nearby events"
          hint="Click to zoom in"
        />
        <Row
          icon={
            <span className="rounded-md bg-[#11131a] px-1.5 py-0.5 text-[11px] font-semibold text-white">
              M7.0
            </span>
          }
          title="Labels name the biggest events"
        />
      </ul>

      {(layers.warnings || layers.watches || layers.groups.storms) && (
        <>
          <h3 className="label mt-4">Areas</h3>
          <ul className="mt-1">
            {layers.warnings && (
              <Row
                icon={
                  <Swatch
                    style={{
                      border: '2px solid var(--globe-hazard-tornado)',
                      background:
                        'color-mix(in oklab, var(--globe-hazard-tornado) 25%, transparent)',
                    }}
                  />
                }
                title={pro ? 'Warning (NWS polygon)' : 'Warning'}
                hint="Danger is happening now. Act."
              />
            )}
            {layers.watches && (
              <Row
                icon={
                  <Swatch
                    style={{
                      border: '1.5px dashed var(--globe-hazard-tornado)',
                      background:
                        'color-mix(in oklab, var(--globe-hazard-tornado) 8%, transparent)',
                    }}
                  />
                }
                title="Watch"
                hint="Conditions are right. Be ready."
              />
            )}
            <Row
              icon={
                <Swatch
                  style={{ border: '2px solid #ff4dd8', background: 'rgb(255 77 216 / 0.28)' }}
                />
              }
              title="Emergency"
              hint="The rare, most serious warnings"
            />
            {layers.groups.storms && (
              <Row
                icon={
                  <Swatch
                    style={{
                      border: '1.5px dashed rgb(255 255 255 / 0.7)',
                      background:
                        'color-mix(in oklab, var(--globe-hazard-cyclone) 20%, transparent)',
                    }}
                  />
                }
                title={pro ? 'Forecast cone' : 'Where a storm may go'}
                hint="The likely path of the center, not the storm's size"
              />
            )}
          </ul>
        </>
      )}

      {layers.groups.fires && layers.detections && (
        <>
          <h3 className="label mt-3">
            {pro ? 'FIRMS fire radiative power' : 'Satellite fire detections'}
          </h3>
          <div
            className="mt-2 h-1.5 rounded-full"
            style={{ background: `linear-gradient(90deg, ${FIRE_RAMP.join(', ')})` }}
            aria-hidden
          />
          <div className="num mt-1 flex justify-between text-xs text-ink-3">
            <span>{pro ? '1 MW' : 'Smaller'}</span>
            <span>{pro ? '1,500+ MW' : 'More intense'}</span>
          </div>
        </>
      )}

      {categorical.length > 0 && (
        <>
          <h3 className="label mt-3">SPC Day 1 outlook</h3>
          <div
            className="mt-2 flex gap-0.5"
            role="list"
            aria-label="Outlook categories, lowest to highest"
          >
            {categorical.map((f) => (
              <span
                key={f.label}
                role="listitem"
                title={f.label2}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <span
                  className="h-2 w-full rounded-[3px]"
                  style={{ background: f.fill, boxShadow: `inset 0 0 0 1px ${f.stroke}` }}
                />
                <span className="num text-[11px] text-ink-3">{f.label}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </Popover>
  );
}
