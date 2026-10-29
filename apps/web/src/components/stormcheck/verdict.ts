import type {
  NearbyStorm,
  PointAlert,
  PointOutlook,
  SpcCategory,
  StormCheckResponse,
} from '@terra/shared';

/**
 * The plain language answer at the top of a storm check, and the ladder
 * under it. Only official products decide it (SPC outlooks, NWS watches and
 * warnings, warned storms' own motion); nothing here forecasts on its own.
 */

/** How urgent the answer is. Each maps to one status color, always with an icon and words. */
export type Tone = 'calm' | 'info' | 'watch' | 'act' | 'danger';

export interface Verdict {
  tone: Tone;
  title: string;
  detail: string;
  /** The product the answer rests on, whose instructions the panel shows first. */
  alert: PointAlert | null;
}

export type RungId = 'days' | 'hours' | 'minutes';

export interface Rung {
  id: RungId;
  /** Something is in effect on this rung for the place. */
  lit: boolean;
  /** False where the agencies behind this rung do not cover the place. */
  covered: boolean;
  tone: Tone;
  status: string;
  /** SPC category on the days rung, for its own color. */
  category: SpcCategory | null;
}

/** Each SPC category in SPC's own words, with its level out of 5 (TSTM is not a level). */
export const CATEGORY: Record<
  SpcCategory,
  { name: string; level: number | null; phrase: string; tone: Tone }
> = {
  TSTM: {
    name: 'General thunderstorms',
    level: null,
    phrase: 'Thunderstorms possible',
    tone: 'info',
  },
  MRGL: { name: 'Marginal', level: 1, phrase: 'Isolated severe storms possible', tone: 'info' },
  SLGT: { name: 'Slight', level: 2, phrase: 'Scattered severe storms possible', tone: 'watch' },
  ENH: { name: 'Enhanced', level: 3, phrase: 'Numerous severe storms possible', tone: 'watch' },
  MDT: { name: 'Moderate', level: 4, phrase: 'Widespread severe storms likely', tone: 'act' },
  HIGH: { name: 'High', level: 5, phrase: 'Widespread severe storms expected', tone: 'act' },
};

/** SPC's own fills, so the outlook reads the way it does on spc.noaa.gov. */
export const SPC_COLORS: Record<SpcCategory, string> = {
  TSTM: '#C1E9C1',
  MRGL: '#66A366',
  SLGT: '#FFE066',
  ENH: '#FFA366',
  MDT: '#E06666',
  HIGH: '#EE99EE',
};

const SEVERE: SpcCategory[] = ['MRGL', 'SLGT', 'ENH', 'MDT', 'HIGH'];
export const isSevere = (c: SpcCategory | null) => c != null && SEVERE.includes(c);
const rankOf = (c: SpcCategory | null) => (c == null ? -1 : ['TSTM', ...SEVERE].indexOf(c));

/** Storm warnings that answer "is a storm here": convective, tropical, winter, wind, and flood. */
const STORM_WARNINGS = new Set([
  'Tornado Warning',
  'Extreme Wind Warning',
  'Severe Thunderstorm Warning',
  'Flash Flood Warning',
  'Hurricane Warning',
  'Typhoon Warning',
  'Storm Surge Warning',
  'Tropical Storm Warning',
  'Snow Squall Warning',
  'Blizzard Warning',
  'Ice Storm Warning',
  'Winter Storm Warning',
  'High Wind Warning',
  'Dust Storm Warning',
  'Flood Warning',
]);
const STORM_WATCHES = new Set([
  'Tornado Watch',
  'Severe Thunderstorm Watch',
  'Hurricane Watch',
  'Typhoon Watch',
  'Storm Surge Watch',
  'Tropical Storm Watch',
  'Flash Flood Watch',
  'Flood Watch',
  'Winter Storm Watch',
  'High Wind Watch',
]);

export const isStormAlert = (a: PointAlert) =>
  STORM_WARNINGS.has(a.event) || STORM_WATCHES.has(a.event);

/** "Thursday": the SPC day is 12 UTC to 12 UTC, named by its first date in UTC. */
export function outlookDayName(valid: string | null, short = false): string {
  if (!valid) return '';
  const day = new Date(Date.parse(valid) - 12 * 3_600_000);
  return day.toLocaleDateString('en-US', { weekday: short ? 'short' : 'long', timeZone: 'UTC' });
}

/** "today" or "tonight" at the place, from its solar time (good enough for words, not for clocks). */
export function dayPart(now: number, lon: number): 'today' | 'tonight' {
  const hour =
    (new Date(now).getUTCHours() + new Date(now).getUTCMinutes() / 60 + lon / 15 + 48) % 24;
  return hour >= 18 || hour < 5 ? 'tonight' : 'today';
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** "6:00 PM" later today, "Fri 6:00 AM" on another day (the viewer's time zone). */
export function when(iso: string, now: number): string {
  const sameDay = new Date(iso).toDateString() === new Date(now).toDateString();
  return sameDay
    ? clock(iso)
    : new Date(iso).toLocaleString(undefined, {
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
}

/** A product that has been issued but whose window has not opened yet. */
export const upcoming = (a: { onset: string | null }, now: number) =>
  a.onset != null && Date.parse(a.onset) > now;

const lower = (event: string) => event.charAt(0).toLowerCase() + event.slice(1).toLowerCase();
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'An' : 'A');

/** "about 25 min", or past an hour to the nearest quarter: "about 2 hr 15 min". */
export function minutes(n: number): string {
  if (n < 1) return 'now';
  if (n < 60) return `about ${n} min`;
  const quarters = Math.round(n / 15);
  const h = Math.floor(quarters / 4);
  const m = (quarters % 4) * 15;
  return m ? `about ${h} hr ${m} min` : `about ${h} hr`;
}

/** Hail in inches the way the NWS says it: "1 inch", "1.75 inches". */
export const hailSize = (inches: number) =>
  `${Number(inches.toFixed(2))} ${inches > 1 ? 'inches' : 'inch'}`;

const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
];
export const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!;

export const mph = (kt: number) => Math.round(kt * 1.150779);

/** What a severe thunderstorm brings, in the warning's own numbers. */
function threats(a: { maxHailIn: number | null; maxWindMph: number | null }): string {
  const parts = [
    a.maxWindMph != null ? `gusts to ${a.maxWindMph} mph` : null,
    a.maxHailIn != null ? `hail up to ${hailSize(a.maxHailIn)}` : null,
  ].filter(Boolean);
  return parts.length ? `${parts.join(' and ')}. ` : '';
}

function warningVerdict(a: PointAlert): Verdict {
  const v = (tone: Tone, title: string, detail: string): Verdict => ({
    tone,
    title,
    detail,
    alert: a,
  });
  switch (a.event) {
    case 'Tornado Warning':
      return v(
        'danger',
        a.emergency
          ? 'A tornado emergency covers this place: take shelter now'
          : 'A tornado warning covers this place: take shelter now',
        `${a.tornadoDetection === 'OBSERVED' ? 'A tornado has been seen. ' : 'Radar shows rotation that can produce a tornado. '}Go to a basement, or an interior room on the lowest floor away from windows, until ${clock(a.ends)}.`,
      );
    case 'Extreme Wind Warning':
      return v(
        'danger',
        'An extreme wind warning covers this place: take shelter now',
        'Winds of hurricane strength are expected within the hour. Shelter as you would for a tornado.',
      );
    case 'Severe Thunderstorm Warning': {
      const destructive = a.damageThreat === 'destructive';
      return v(
        destructive ? 'danger' : 'act',
        destructive
          ? 'A destructive thunderstorm warning covers this place: take shelter now'
          : 'A severe thunderstorm warning covers this place: go indoors now',
        `${capital(threats(a))}Stay inside, away from windows, until ${clock(a.ends)}.`,
      );
    }
    case 'Flash Flood Warning':
      return v(
        a.emergency ? 'danger' : 'act',
        a.emergency
          ? 'A flash flood emergency covers this place: get to higher ground now'
          : 'A flash flood warning covers this place: move to higher ground',
        'Never drive or walk into flood water. Just 12 inches of rushing water can carry away most cars.',
      );
    default:
      return v(
        /Hurricane|Typhoon|Storm Surge/.test(a.event) ? 'danger' : 'act',
        `${article(a.event)} ${lower(a.event)} covers this place`,
        'Follow the National Weather Service and your local officials. Their instructions are below.',
      );
  }
}

const capital = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function watchVerdict(a: PointAlert, now: number): Verdict {
  const title = upcoming(a, now)
    ? `${article(a.event)} ${lower(a.event)} for this place begins ${when(a.onset!, now)}`
    : `${article(a.event)} ${lower(a.event)} covers this place until ${when(a.ends, now)}`;
  const detail =
    a.event === 'Tornado Watch'
      ? 'Tornadoes are possible in and near the watch. Nothing may be happening yet: know where you would shelter, and keep a way to get warnings.'
      : a.event === 'Severe Thunderstorm Watch'
        ? 'Storms with damaging wind or large hail are possible. Nothing may be happening yet: keep a way to get warnings.'
        : 'Conditions could turn dangerous. Keep a way to get warnings, and follow your local officials.';
  return {
    tone: 'watch',
    title,
    detail,
    alert: a,
  };
}

function approachVerdict(s: NearbyStorm): Verdict {
  const tornado = s.event === 'Tornado Warning';
  const motion = s.motion
    ? `, moving ${compass(s.motion.towardDeg)} at ${mph(s.motion.speedKt)} mph`
    : '';
  return {
    tone: tornado ? 'act' : 'watch',
    title: tornado
      ? `A tornado warned storm is heading this way, ${minutes(s.etaMin ?? 0)} out`
      : `A severe storm is heading this way, ${minutes(s.etaMin ?? 0)} out`,
    detail: `It is ${Math.round(s.distanceKm)} km to the ${compass(s.bearingDeg)}${motion}, at the motion in its warning. Storms turn and weaken; be ready to act if a warning is issued for you.`,
    alert: null,
  };
}

function outlookTitle(o: PointOutlook, now: number, lon: number): string {
  const c = CATEGORY[o.category!];
  const when = o.day === 1 ? dayPart(now, lon) : outlookDayName(o.valid);
  if (o.category === 'TSTM') return `Thunderstorms possible ${when}, not expected to be severe`;
  return `${c.phrase} ${when}: ${c.name.toLowerCase()} risk`;
}

/** "a 5% chance of a tornado and 15% of large hail within 25 miles". */
export function chances(o: PointOutlook): string | null {
  const all: Array<[number | null, string]> = [
    [o.tornado, 'a tornado'],
    [o.wind, 'damaging wind'],
    [o.hail, 'large hail'],
    [o.severe, 'any severe weather'],
  ];
  const parts = all.filter((p): p is [number, string] => p[0] != null);
  if (!parts.length) return null;
  const words = parts.map(([pct, what], i) =>
    i === 0
      ? `${/^(8|11|18)/.test(String(pct)) ? 'an' : 'a'} ${pct}% chance of ${what}`
      : `${pct}% of ${what}`,
  );
  const list =
    words.length === 1 ? words[0]! : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  return `${list} within 25 miles`;
}

export interface VerdictContext {
  now: number;
  /** Storm events from the app's live feeds near a place outside NWS coverage. */
  nearbyLive?: Array<{ title: string; distanceKm: number; cyclone: boolean }>;
  /** Who issues warnings where the NWS does not, e.g. "Météo-France". */
  service?: string | null;
  country?: string | null;
}

export function verdict(check: StormCheckResponse, ctx: VerdictContext): Verdict {
  const { now } = ctx;
  if (!check.coverage.nws) {
    const near = ctx.nearbyLive?.[0];
    return {
      tone: near ? 'watch' : 'info',
      title: `Storm warnings here come from ${ctx.service ?? (ctx.country ? `${ctx.country}'s national weather service` : 'the national weather service')}`,
      detail: near
        ? `${near.title} is ${Math.round(near.distanceKm)} km away. Follow the official warnings for this place. Below: the GFS model and live events nearby.`
        : 'The NWS and SPC cover the US only. Below: what the GFS model shows for the next 48 hours, and live events nearby.',
      alert: null,
    };
  }

  const nws = check.sources.find((s) => s.id === 'nws');
  if (nws && !nws.ok)
    return {
      tone: 'watch',
      title: 'Warnings could not be checked right now',
      detail:
        'The National Weather Service did not answer. Until it does, check weather.gov or local news before relying on this page.',
      alert: null,
    };

  const storms = check.alerts.filter(isStormAlert);
  const warning = storms.find((a) => a.tier === 'warning');
  if (warning) return warningVerdict(warning);

  const soon = check.storms.find((s) => s.etaMin != null && s.etaMin <= 60);
  if (soon) return approachVerdict(soon);

  const watch = storms.find((a) => a.tier === 'watch');
  if (watch) return watchVerdict(watch, now);

  const later = check.storms.find((s) => s.etaMin != null);
  if (later)
    return {
      ...approachVerdict(later),
      tone: 'watch',
      title: `A warned storm could reach this place in ${minutes(later.etaMin!)}`,
    };

  const md = check.discussions.find((d) => d.inside && (d.watchProbability ?? 0) >= 40);
  if (md)
    return {
      tone: 'watch',
      title: 'Forecasters are weighing a watch for this area',
      detail: `SPC mesoscale discussion ${md.number} covers this place: ${md.concerning.toLowerCase()}. Chance of a watch: ${md.watchProbability}%.`,
      alert: null,
    };

  const [d1, ...later2] = check.outlooks;
  if (d1?.ok && d1.category) {
    const c = CATEGORY[d1.category];
    const odds = chances(d1);
    return {
      tone: c.tone,
      title: outlookTitle(d1, now, check.lon),
      detail:
        d1.category === 'TSTM'
          ? 'When thunder roars, go indoors: lightning can strike miles from the storm.'
          : `${odds ? `SPC gives ${odds}. ` : ''}Keep a way to get warnings ${dayPart(now, check.lon)}.`,
      alert: null,
    };
  }

  const ahead = later2
    .filter((o) => o.ok && o.category)
    .sort((a, b) => rankOf(b.category) - rankOf(a.category))[0];
  const outlooksFailed = check.coverage.spc && check.outlooks.every((o) => !o.ok);
  const quiet = 'No watches or warnings cover this place.';
  if (ahead && isSevere(ahead.category)) {
    const c = CATEGORY[ahead.category!];
    return {
      tone: 'info',
      title: `Quiet today, severe storms possible ${outlookDayName(ahead.valid)}`,
      detail: `SPC has a ${c.name.toLowerCase()} risk here for ${outlookDayName(ahead.valid)} (level ${c.level} of 5). Outlooks sharpen as the day nears, so check back.`,
      alert: null,
    };
  }
  return {
    tone: 'calm',
    title: 'No storms expected today',
    detail: !check.coverage.spc
      ? `${quiet} SPC outlooks cover the lower 48 states; your NWS office's forecast covers storms here.`
      : outlooksFailed
        ? `${quiet} The SPC outlook could not be loaded just now.`
        : ahead
          ? `${quiet} Thunderstorms are possible ${outlookDayName(ahead.valid)}, not expected to be severe.`
          : `${quiet} SPC sees no thunderstorms here through ${outlookDayName(check.outlooks.at(-1)?.valid ?? null) || 'the next three days'}.`,
    alert: null,
  };
}

/** The three rungs: outlooks days ahead, watches hours ahead, warnings minutes ahead. */
export function ladder(check: StormCheckResponse): Rung[] {
  const covered = check.coverage.nws;
  const storms = check.alerts.filter(isStormAlert);
  const top = check.outlooks
    .filter((o) => o.ok && o.category)
    .sort((a, b) => rankOf(b.category) - rankOf(a.category) || a.day - b.day)[0];
  const days: Rung = {
    id: 'days',
    covered: check.coverage.spc,
    lit: top != null && isSevere(top.category),
    tone: top ? CATEGORY[top.category!].tone : 'calm',
    category: top?.category ?? null,
    status: !covered
      ? 'Not covered here'
      : !check.coverage.spc
        ? 'No SPC outlook here'
        : !top
          ? 'No storms forecast'
          : top.category === 'TSTM'
            ? `Thunderstorms ${top.day === 1 ? 'today' : outlookDayName(top.valid, true)}`
            : `${CATEGORY[top.category!].name} risk ${top.day === 1 ? 'today' : outlookDayName(top.valid, true)}`,
  };

  const watch = storms.find((a) => a.tier === 'watch');
  const md = check.discussions.find((d) => d.inside);
  const hours: Rung = {
    id: 'hours',
    covered,
    lit: watch != null || md != null,
    tone: watch ? 'watch' : md ? 'info' : 'calm',
    category: null,
    status: !covered
      ? 'Not covered here'
      : watch
        ? watch.event
        : md
          ? `Discussion ${md.number}`
          : 'No watches',
  };

  const warning = storms.find((a) => a.tier === 'warning');
  const coming = check.storms.find((s) => s.etaMin != null);
  const minutesRung: Rung = {
    id: 'minutes',
    covered,
    lit: warning != null || coming != null,
    tone: warning ? warningVerdict(warning).tone : coming ? 'watch' : 'calm',
    category: null,
    status: !covered
      ? 'Not covered here'
      : warning
        ? warning.event
        : coming
          ? `Storm ${minutes(coming.etaMin!).replace('about ', '')} away`
          : 'No warnings',
  };
  return [days, hours, minutesRung];
}
