import type { PointOutlook, SpcCategory } from '@terra/shared';
import { Map as MapIcon } from 'lucide-react';
import { globeController } from '../../globe/controller';
import { useAppStore } from '../../state/store';
import { LESSONS, OUTLOOK_ACTION } from './copy';
import { Action, Card, Chip, Empty, LearnLink, LearnRow, Teach } from './parts';
import { CATEGORY, SPC_COLORS, clock, isSevere, outlookDayName } from './verdict';

const LEVELS: SpcCategory[] = ['MRGL', 'SLGT', 'ENH', 'MDT', 'HIGH'];

/** Five steps in SPC's colors, filled up to the level; the words beside it carry the level too. */
function RiskMeter({ category }: { category: SpcCategory | null }) {
  const level = category ? (CATEGORY[category].level ?? 0) : 0;
  return (
    <span className="grid w-full grid-cols-5 gap-0.5" aria-hidden>
      {LEVELS.map((c, i) => (
        <span
          key={c}
          className="h-1.5 rounded-full"
          style={
            i < level
              ? { background: SPC_COLORS[c] }
              : category === 'TSTM' && i === 0
                ? // General thunderstorms sit below level 1: an outline in SPC's thunderstorm green.
                  { boxShadow: 'inset 0 0 0 1.5px #55BB55' }
                : { background: 'var(--color-active)' }
          }
        />
      ))}
    </span>
  );
}

function DayRow({ o }: { o: PointOutlook }) {
  const c = o.category ? CATEGORY[o.category] : null;
  const words = !o.ok
    ? 'Not available'
    : !c
      ? 'No thunderstorms'
      : c.level == null
        ? 'Thunderstorms'
        : `${c.name}, ${c.level} of 5`;
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)_7.5rem] items-center gap-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">
          {o.day === 1 ? 'Today' : outlookDayName(o.valid, true) || `Day ${o.day}`}
        </span>
        <span className="num block text-2xs text-ink-3">Day {o.day}</span>
      </span>
      <RiskMeter category={o.ok ? o.category : null} />
      <span
        className={`num text-right text-sm ${c?.level ? 'font-semibold text-ink' : 'text-ink-3'}`}
      >
        {words}
      </span>
    </li>
  );
}

const pct = (n: number | null) => (n == null ? null : `${n}%`);

/** Days ahead: the SPC convective outlooks for Days 1 to 3 at the place. */
export function DaysCard({
  outlooks,
  lat,
  lon,
}: {
  outlooks: PointOutlook[];
  lat: number;
  lon: number;
}) {
  const setLayer = useAppStore((s) => s.setLayer);
  const select = useAppStore((s) => s.select);
  const d1 = outlooks[0];
  const d3 = outlooks[2];
  const severe = d1?.ok && isSevere(d1.category);
  const top = outlooks.find((o) => o.ok && isSevere(o.category));

  const showOnGlobe = () => {
    setLayer('outlook', true);
    select(null);
    globeController.current?.flyToPlace({
      name: '',
      admin1: null,
      country: '',
      countryCode: '',
      lat,
      lon,
      population: 0,
      kind: 'country',
      extentDeg: 10,
    });
  };

  return (
    <Card id="storm-days" step={1} scale="Days ahead" title="Convective outlooks">
      <ul className="-my-1 divide-y divide-line">
        {outlooks.map((o) => (
          <DayRow key={o.day} o={o} />
        ))}
      </ul>

      {severe && d1 && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['Tornado', d1.tornado, 'tornado', 'under 2%'],
              ['Wind', d1.wind, 'wind', 'under 5%'],
              ['Hail', d1.hail, 'hail', 'under 5%'],
            ] as const
          ).map(([label, value, hazard, below]) => (
            <Chip key={label}>
              {label} <span className="num font-semibold text-ink">{pct(value) ?? below}</span>
              <span className="sr-only"> chance within 25 miles ({hazard})</span>
            </Chip>
          ))}
          {d1.cig.tornado > 0 && <Chip>Tornado intensity level {d1.cig.tornado}</Chip>}
          {d1.cig.wind > 0 && <Chip>Wind intensity level {d1.cig.wind}</Chip>}
          {d1.cig.hail > 0 && <Chip>Hail intensity level {d1.cig.hail}</Chip>}
        </div>
      )}
      {severe && (
        <p className="-mt-1 text-xs text-ink-3">Chance within 25 miles of this place today.</p>
      )}
      {d3?.ok && d3.severe != null && (
        <p className="text-sm text-ink-2">
          Day 3: a {d3.severe}% chance of any severe weather within 25 miles.
        </p>
      )}
      {outlooks.every((o) => !o.ok) && <Empty>The SPC outlook could not be loaded just now.</Empty>}

      <Action>{OUTLOOK_ACTION[d1?.ok && d1.category ? d1.category : 'none']}</Action>

      {d1?.ok && d1.issued && (
        <p className="num text-xs text-ink-3">
          Day 1 issued {clock(d1.issued)}
          {d1.forecaster ? ` by forecaster ${d1.forecaster}` : ''}
          {d1.expires ? `, valid until ${clock(d1.expires)}` : ''}.
          {d1.stale ? ' Showing the last copy while SPC refreshes.' : ''}
        </p>
      )}

      <div>
        <button
          type="button"
          onClick={showOnGlobe}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-raised px-3 text-xs font-medium text-ink-2 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
        >
          <MapIcon className="size-3.5 text-ink-3" aria-hidden />
          See the Day 1 outlook on the globe
        </button>
      </div>

      <LearnRow>
        <LearnLink
          moduleId="spc-outlooks"
          focus={top?.category ?? d1?.category ?? undefined}
          label="Reading an SPC outlook"
        />
        <LearnLink moduleId="supercell" label="How a supercell forms" />
      </LearnRow>
      <Teach lesson={LESSONS.days} />
    </Card>
  );
}
