import type { NearbyStorm, PointAlert } from '@terra/shared';
import { Navigation, RadioTower, ShieldAlert } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { radarSitesQuery } from '../../data/queries';
import { useIsDesktop, useNow } from '../../lib/hooks';
import { showOnMap } from '../../lib/switchSurface';
import { nearestSite } from '../../map/radar';
import { useAppStore } from '../../state/store';
import { LESSONS, WARNING_ACTION } from './copy';
import { OpenDetails, Timing } from './HoursCard';
import { Action, Card, Chip, Empty, LearnLink, LearnRow, Teach } from './parts';
import { TONE, tint } from './tone';
import { useStormCheck } from './store';
import { clock, compass, hailSize, minutes, mph, type Tone } from './verdict';

const toneOf = (event: string, a: { emergency: boolean; damageThreat: string | null }): Tone =>
  event === 'Tornado Warning' || a.emergency || a.damageThreat === 'destructive' ? 'danger' : 'act';

function Tags({
  a,
}: {
  a: Pick<
    PointAlert,
    'tornadoDetection' | 'maxHailIn' | 'maxWindMph' | 'damageThreat' | 'pds' | 'emergency'
  >;
}) {
  const tags = [
    a.emergency ? 'Emergency' : null,
    a.pds && !a.emergency ? 'Particularly dangerous situation' : null,
    a.damageThreat
      ? `${a.damageThreat.charAt(0).toUpperCase()}${a.damageThreat.slice(1)} damage threat`
      : null,
    a.tornadoDetection
      ? a.tornadoDetection === 'OBSERVED'
        ? 'Tornado observed'
        : 'Radar indicated'
      : null,
    a.maxWindMph != null ? `Gusts to ${a.maxWindMph} mph` : null,
    a.maxHailIn != null ? `Hail to ${hailSize(a.maxHailIn)}` : null,
  ].filter(Boolean) as string[];
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <Chip key={t}>{t}</Chip>
      ))}
    </div>
  );
}

function WarningBlock({ a, now }: { a: PointAlert; now: number }) {
  const tone = toneOf(a.event, a);
  const { color, icon: Icon } = TONE[tone];
  return (
    <li
      className="flex flex-col gap-2.5 rounded-lg p-3"
      style={{ background: tint(color, 12), boxShadow: `inset 0 0 0 1px ${tint(color, 50)}` }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Icon className="size-4 shrink-0" style={{ color }} aria-hidden />
          {a.event}
        </p>
        <Timing a={a} now={now} />
      </div>
      <Tags a={a} />
      <div className="rounded-md bg-surface-raised p-2.5 shadow-hairline">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <ShieldAlert className="size-3.5 text-status-warn" aria-hidden />
          What the NWS says to do
        </p>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink-2">
          {a.instruction ?? WARNING_ACTION[a.event] ?? WARNING_ACTION.default}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-ink-3">{a.sender}</span>
        <OpenDetails id={a.id} />
      </div>
    </li>
  );
}

function StormRow({ s, now }: { s: NearbyStorm; now: number }) {
  const tornado = s.event === 'Tornado Warning';
  const coming = s.etaMin != null;
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-raised shadow-hairline"
        style={
          coming
            ? { boxShadow: `inset 0 0 0 1.5px ${TONE[tornado ? 'act' : 'watch'].color}` }
            : undefined
        }
      >
        {s.motion ? (
          <Navigation
            className="size-3.5 text-ink-2"
            // The icon points northeast at rest.
            style={{ transform: `rotate(${s.motion.towardDeg - 45}deg)` }}
            aria-hidden
          />
        ) : (
          <span className="size-1.5 rounded-full bg-ink-3" aria-hidden />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink">
          <span className="font-semibold">
            {tornado ? 'Tornado warning' : 'Severe thunderstorm warning'}
          </span>
          <span className="text-ink-3"> · {s.areaDesc}</span>
        </p>
        <p className="num text-xs text-ink-2">
          {Math.round(s.distanceKm)} km {compass(s.bearingDeg)}
          {s.motion
            ? s.motion.speedKt >= 3
              ? `, moving ${compass(s.motion.towardDeg)} at ${mph(s.motion.speedKt)} mph`
              : ', nearly stationary'
            : ''}
        </p>
      </div>
      <p className="num shrink-0 text-right text-sm font-semibold text-ink">
        {coming ? (
          <>
            {s.etaMin! < 1 ? 'Now' : minutes(s.etaMin!).replace('about ', '')}
            <span className="block text-xs font-normal text-ink-3">
              {s.etaMin! < 1
                ? 'passing over'
                : `about ${clock(new Date(now + s.etaMin! * 60_000).toISOString())}`}
            </span>
          </>
        ) : (
          <span className="text-xs font-normal text-ink-3">Not heading here</span>
        )}
      </p>
    </li>
  );
}

/** Opens the live radar centered on the place: the nearest NWS radar in the US, worldwide rain elsewhere. */
export function RadarButton({
  lat,
  lon,
  rotation,
  us,
}: {
  lat: number;
  lon: number;
  rotation: boolean;
  us: boolean;
}) {
  const queryClient = useQueryClient();
  const desktop = useIsDesktop();
  const open = async () => {
    const s = useAppStore.getState();
    s.select(null);
    const site = us
      ? nearestSite(await queryClient.fetchQuery(radarSitesQuery).catch(() => []), lat, lon)
      : null;
    if (site) {
      s.setWeather(rotation ? 'storm-velocity' : 'storm-reflectivity');
      s.setRadarSite(site.id, true);
    } else s.setWeather(us ? 'radar' : 'rain');
    // On a phone the sheet would cover the map, so it steps aside.
    if (!desktop) useStormCheck.getState().setOpen(false);
    await showOnMap({ lat, lon, zoom: site ? 8.6 : 6 });
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      className="flex w-full items-center gap-3 rounded-lg bg-surface-raised p-3 text-left shadow-hairline transition-colors hover:bg-hover"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink">
        <RadioTower className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">
          {us ? 'Open the live radar here' : 'Open live rain on the map'}
        </span>
        <span className="block text-xs text-ink-3">
          {us
            ? rotation
              ? 'The nearest NWS radar, showing rotation (velocity)'
              : 'The nearest NWS radar, showing rain and hail cores'
            : 'Worldwide rain from satellites, centered here'}
        </span>
      </span>
    </button>
  );
}

/** Minutes ahead: warnings covering the place, and warned storms around it with where they are heading. */
export function MinutesCard({
  warnings,
  storms,
  others,
  lat,
  lon,
}: {
  warnings: PointAlert[];
  storms: NearbyStorm[];
  others: PointAlert[];
  lat: number;
  lon: number;
}) {
  const now = useNow(10_000);
  const tornado =
    warnings.some((a) => a.event === 'Tornado Warning') ||
    storms.some((s) => s.event === 'Tornado Warning');
  const hail = [...warnings, ...storms].find((a) => a.maxHailIn != null)?.maxHailIn ?? null;
  const flood = warnings.some(
    (a) => a.event.startsWith('Flash Flood') || a.event.startsWith('Flood'),
  );
  const lead = warnings[0]?.event;
  return (
    <Card id="storm-minutes" step={3} scale="Minutes ahead" title="Warnings and storms nearby">
      {warnings.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {warnings.map((a) => (
            <WarningBlock key={a.id} a={a} now={now} />
          ))}
        </ul>
      ) : (
        <Empty>No warning covers this place right now.</Empty>
      )}

      {storms.length > 0 ? (
        <div>
          <p className="label">Warned storms within 250 km</p>
          <ul className="divide-y divide-line">
            {storms.map((s) => (
              <StormRow key={s.id} s={s} now={now} />
            ))}
          </ul>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">
            Arrival times use the motion in each warning. Storms turn, speed up, and weaken: act on
            warnings, not on these estimates.
          </p>
        </div>
      ) : (
        <Empty>No warned storms within 250 km.</Empty>
      )}

      {others.length > 0 && (
        <p className="text-xs text-ink-3">
          Also in effect here: {others.map((a) => a.event).join(', ')}.
        </p>
      )}

      <RadarButton lat={lat} lon={lon} rotation={tornado} us />

      <Action>
        {lead && WARNING_ACTION[lead]
          ? WARNING_ACTION[lead]
          : 'When a warning is issued for you, act at once: it means the danger is happening or about to.'}
      </Action>
      <LearnRow>
        <LearnLink moduleId="watch-warning" focus="warning" label="Watch vs warning" />
        <LearnLink moduleId="radar" focus={tornado ? 'velocity' : undefined} label="Read radar" />
        {tornado && <LearnLink moduleId="ef-scale" label="The EF scale" />}
        {hail != null && <LearnLink moduleId="hail-size" focus={String(hail)} label="Hail sizes" />}
        {flood && <LearnLink moduleId="flood-depth" label="Why floodwater is deadly" />}
      </LearnRow>
      <Teach lesson={LESSONS.minutes} />
    </Card>
  );
}
