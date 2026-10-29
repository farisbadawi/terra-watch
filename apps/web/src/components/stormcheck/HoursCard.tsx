import type { NearbyDiscussion, PointAlert } from '@terra/shared';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useGfsPoint } from './data';
import { useAllEvents } from '../../data/queries';
import { countdown } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { LESSONS, WATCH_ACTION } from './copy';
import { GfsChart } from './GfsChart';
import type { Units } from './units';
import { Action, Card, Empty, LearnLink, LearnRow, Teach } from './parts';
import { TONE, tint } from './tone';
import { clock, compass, upcoming, when } from './verdict';

/** Opens the event panel when the live feed has the product, so its map outline and text are one click away. */
export function OpenDetails({ id }: { id: string }) {
  const known = useAllEvents().some((e) => e.id === id);
  const select = useAppStore((s) => s.select);
  if (!known) return null;
  return (
    <button
      type="button"
      onClick={() => select(id, { fly: true })}
      className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-2 hover:text-ink"
    >
      Details and map
      <ChevronRight className="size-3.5" aria-hidden />
    </button>
  );
}

/** When a product runs: a countdown once it is in effect, its window while it is still ahead. */
export function Timing({ a, now }: { a: PointAlert; now: number }) {
  const soon = Date.parse(a.ends) - now < 24 * 3_600_000;
  return (
    <p className="num shrink-0 text-right text-xs text-ink-2">
      {upcoming(a, now) ? (
        <>
          Starts {when(a.onset!, now)}
          <span className="block text-ink-3">until {when(a.ends, now)}</span>
        </>
      ) : soon ? (
        <>
          Ends in {countdown(a.ends, now).toLowerCase()}
          <span className="block text-ink-3">at {clock(a.ends)}</span>
        </>
      ) : (
        <>Until {when(a.ends, now)}</>
      )}
    </p>
  );
}

function WatchRow({ a, now }: { a: PointAlert; now: number }) {
  const color = TONE.watch.color;
  return (
    <li
      className="rounded-lg p-3"
      style={{ background: tint(color, 10), boxShadow: `inset 0 0 0 1px ${tint(color, 40)}` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{a.event}</p>
          <p className="truncate text-xs text-ink-3">{a.areaDesc}</p>
        </div>
        <Timing a={a} now={now} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-ink-3">{a.sender}</span>
        <OpenDetails id={a.id} />
      </div>
    </li>
  );
}

function DiscussionRow({ md }: { md: NearbyDiscussion }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-sm text-ink">
          <span className="font-semibold">Discussion {md.number}</span>
          <span className="text-ink-3">
            {' '}
            ·{' '}
            {md.inside
              ? 'over this place'
              : `${Math.round(md.distanceKm)} km ${compass(md.bearingDeg)}`}
          </span>
        </p>
        <p className="text-xs text-ink-2 first-letter:uppercase">{md.concerning.toLowerCase()}</p>
        {md.watchProbability != null && (
          <p className="num text-xs text-ink-3">Chance of a watch: {md.watchProbability}%</p>
        )}
      </div>
      <a
        href={md.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-ink-2 hover:text-ink"
      >
        Read it
        <ArrowUpRight className="size-3.5" aria-hidden />
      </a>
    </li>
  );
}

/** Hours ahead: the watches covering the place and SPC's discussions over or near it. */
export function HoursCard({
  watches,
  discussions,
  spc,
}: {
  watches: PointAlert[];
  discussions: NearbyDiscussion[];
  spc: boolean;
}) {
  const now = useNow(30_000);
  return (
    <Card id="storm-hours" step={2} scale="Hours ahead" title="Watches and discussions">
      {watches.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {watches.map((a) => (
            <WatchRow key={a.id} a={a} now={now} />
          ))}
        </ul>
      ) : (
        <Empty>No watch covers this place right now.</Empty>
      )}
      {spc &&
        (discussions.length > 0 ? (
          <ul className="-my-1 divide-y divide-line">
            {discussions.map((md) => (
              <DiscussionRow key={md.id} md={md} />
            ))}
          </ul>
        ) : (
          <Empty>No SPC mesoscale discussion within 150 km.</Empty>
        ))}
      <Action>{WATCH_ACTION}</Action>
      <LearnRow>
        <LearnLink moduleId="watch-warning" focus="watch" label="Watch vs warning" />
      </LearnRow>
      <Teach lesson={LESSONS.hours} />
    </Card>
  );
}

const UNITS_KEY = 'terra-watch:units';

function initialUnits(): Units {
  try {
    const saved = localStorage.getItem(UNITS_KEY);
    if (saved === 'metric' || saved === 'imperial') return saved;
  } catch {
    /* ignore */
  }
  return /-(US|LR|MM)\b/.test(navigator.language) ? 'imperial' : 'metric';
}

/** The GFS model's next 48 hours at the place: guidance, clearly not an official forecast. */
export function ModelCard({ lat, lon, step }: { lat: number; lon: number; step?: number }) {
  const gfs = useGfsPoint({ lat, lon });
  const now = useNow(60_000);
  const [units, setUnits] = useState<Units>(initialUnits);
  const toggle = () => {
    const next = units === 'metric' ? 'imperial' : 'metric';
    setUnits(next);
    try {
      localStorage.setItem(UNITS_KEY, next);
    } catch {
      /* ignore */
    }
  };
  return (
    <Card
      id="storm-model"
      step={step}
      scale="Next 48 hours"
      title="What the GFS model shows"
      aside={
        <button
          type="button"
          onClick={toggle}
          aria-label={units === 'metric' ? 'Show °F and mph' : 'Show °C and km/h'}
          className="num h-7 shrink-0 rounded-md px-2 text-xs font-medium text-ink-3 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
        >
          {units === 'metric' ? '°C, km/h' : '°F, mph'}
        </button>
      }
    >
      {gfs.data ? (
        <GfsChart points={gfs.data.points} units={units} now={now} />
      ) : gfs.isError ? (
        <Empty>The model could not be loaded just now.</Empty>
      ) : (
        <div className="flex flex-col gap-2" aria-busy>
          <span className="skeleton block h-4 w-3/4" />
          <span className="skeleton block h-40 w-full rounded-md" />
        </div>
      )}
      <p className="text-xs leading-relaxed text-ink-3">
        Raw model guidance from NOAA, about 100 km across, not an official forecast. It cannot see
        single thunderstorms.
        {gfs.data ? ` Run of ${clock(gfs.data.run)}.` : ''}
      </p>
      <Teach lesson={LESSONS.model} />
    </Card>
  );
}
