import type { AlertDetails, HazardEvent, HazardType } from '@terra/shared';
import { ktToMph } from '../../../lib/hazardFormat';

/** Words the panels show for upstream codes and names. Pure, so it is unit tested. */

const NBSP = '\u00a0';

/**
 * Splits a leading type off a title when the kicker above it already names
 * it: "Tornado report: 3 SE Danbury, WI" under "Tornado report", "Tropical
 * Storm Vance" under "Tropical Storm", "Flood in Peru" under "Flood". Only a
 * colon, "in", or a space before a name counts, so "Flood risk" stays whole.
 */
export function splitTitle(
  title: string,
  kinds: ReadonlyArray<string | null | undefined>,
): { prefix: string; rest: string } {
  for (const kind of kinds) {
    if (!kind || title.length <= kind.length + 1) continue;
    if (title.slice(0, kind.length).toLowerCase() !== kind.toLowerCase()) continue;
    const gap = /^(?::\s*|\s+in\s+|\s+)(?=[\p{Lu}\d])/u.exec(title.slice(kind.length));
    if (gap)
      return {
        prefix: title.slice(0, kind.length + gap[0].length),
        rest: title.slice(kind.length + gap[0].length),
      };
  }
  return { prefix: '', rest: title };
}

const POINTS = 'N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW';
const OFFSET = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s+(${POINTS})\\s+(.+)$`);

/**
 * Storm report places are written the NWS way, "2 SW Grove City": two
 * miles southwest of it. `plain` spells that out; either way the distance
 * and direction never break across lines.
 */
export function reportPlace(location: string, plain: boolean): string {
  const m = OFFSET.exec(location.trim());
  if (!m) return tidyName(location);
  const [, miles, dir, town] = m;
  return plain
    ? `${miles}${NBSP}mi${NBSP}${dir} of ${tidyName(town!)}`
    : `${miles}${NBSP}${dir} ${tidyName(town!)}`;
}

/** Keeps "197 km", "60 mph", and NWS offsets like "2 SW" on one line. */
export const keepTogether = (text: string) =>
  text
    .replace(/(\d)\s+(km|mi|mph|km\/h|kt|ha|acres|in|inch|inches|cm)\b/g, `$1${NBSP}$2`)
    .replace(new RegExp(`\\b(\\d+)\\s+(${POINTS})\\b(?=\\s)`, 'g'), `$1${NBSP}$2`);

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s(/-])(\p{Ll})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

/**
 * Tidies a name typed into an upstream system: collapses runs of spaces and
 * calms ALL CAPS runs ("BEE HAVEN (2)" to "Bee Haven (2)"), leaving short
 * codes such as state abbreviations alone.
 */
export function tidyName(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(', ')
    .map((part) => {
      const letters = part.replace(/[^\p{L}]/gu, '');
      return letters.length >= 4 && letters === letters.toUpperCase() ? titleCase(part) : part;
    })
    .join(', ')
    .replace(/\bAfb\b/g, 'AFB');
}

const STATES = new Set(
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU AS VI MP DC'.split(
    ' ',
  ),
);

/** "NWS El Paso Tx/Santa Teresa NM" with its state codes in capitals. */
export const tidyOffice = (sender: string) =>
  sender
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([A-Z][a-z])(?=\/|$)/g, (code) =>
      STATES.has(code.toUpperCase()) ? code.toUpperCase() : code,
    );

/** "El Paso, TX": where the issuing NWS office is, for a sentence. Null if the name does not parse. */
export function officePlace(sender: string): string | null {
  const first = tidyOffice(sender)
    .replace(/^NWS\s+/, '')
    .split('/')[0]!
    .trim();
  const m = /^(.+?)\s+([A-Z]{2})$/.exec(first);
  return m ? `${m[1]},${NBSP}${m[2]}` : first || null;
}

const BASINS: Record<string, string> = {
  AL: 'Atlantic',
  AT: 'Atlantic',
  EP: 'Eastern Pacific',
  CP: 'Central Pacific',
  WP: 'Western Pacific',
  IO: 'North Indian Ocean',
  NI: 'North Indian Ocean',
  SI: 'South Indian Ocean',
  SH: 'Southern Hemisphere',
  SP: 'South Pacific',
  AU: 'Australian region',
};

/** "Eastern Pacific" for "EP"; unknown codes stay as they are. */
export const basinName = (code: string) => BASINS[code.toUpperCase()] ?? code;

/**
 * Who reported or forecast an event. `system` marks a database rather than an
 * agency, which Explorer leaves out.
 */
const AGENCIES: Record<string, { name: string; system?: true }> = {
  NHC: { name: 'National Hurricane Center' },
  CPHC: { name: 'Central Pacific Hurricane Center' },
  JTWC: { name: 'Joint Typhoon Warning Center' },
  NOAA: { name: 'NOAA' },
  NATICE: { name: 'U.S. National Ice Center' },
  IRWIN: { name: 'Integrated Reporting of Wildland Fire Information', system: true },
  GWIS: { name: 'Global Wildfire Information System', system: true },
  GLOFAS: { name: 'Global Flood Awareness System', system: true },
  GDACS: { name: 'Global Disaster Alert and Coordination System' },
};

/** The plain name for an agency code (null for internal systems), or the full name for tooltips. */
export function agencyName(code: string, plain: boolean): string | null {
  const a = AGENCIES[code.toUpperCase()];
  if (!a) return code;
  return plain ? (a.system ? null : a.name) : a.name;
}

/** Footer credits: the short name on screen, the full one on hover. */
export const SOURCE_NAMES = {
  usgs: { name: 'USGS', full: 'U.S. Geological Survey, Earthquake Hazards Program' },
  nhc: { name: 'NHC', full: 'NOAA National Hurricane Center' },
  jtwc: { name: 'JTWC', full: 'Joint Typhoon Warning Center' },
  nws: { name: 'NWS', full: 'NOAA National Weather Service' },
  spc: { name: 'SPC', full: 'NOAA Storm Prediction Center, preliminary reports' },
  gdacs: { name: 'GDACS', full: 'Global Disaster Alert and Coordination System' },
  eonet: { name: 'NASA EONET', full: 'NASA Earth Observatory Natural Event Tracker' },
} as const;

/**
 * Winds read in km/h everywhere, with this quieter line under them: mph, and
 * knots for forecasters.
 */
export const windSub = (kt: number, pro: boolean) =>
  pro ? `${ktToMph(kt)} mph · ${Math.round(kt)} kt` : `${ktToMph(kt)} mph`;

/** "1.75 in" hail with its size in centimeters. */
export const hailCm = (inches: number) => `${(inches * 2.54).toFixed(1)} cm`;

const US_ZONES: Record<string, number> = {
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  MST: -420,
  MDT: -360,
  PST: -480,
  PDT: -420,
  AKST: -540,
  AKDT: -480,
  HST: -600,
  HDT: -540,
  AST: -240,
  ADT: -180,
  SST: -660,
  ChST: 600,
};

/** The UTC offset an ISO time was written with, in minutes; null for UTC ("Z") or none. */
export function isoOffset(iso: string): number | null {
  const m = /([+-])(\d{2}):?(\d{2})$/.exec(iso);
  if (!m) return null;
  const min = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
  return min === 0 && m[1] === '-' ? null : min;
}

/**
 * The time zone at the warned area: from the offset NWS writes into its ISO
 * times when that survives, otherwise from the zone the headline names
 * ("until October 29 at 11:45AM HST"). Null when neither says.
 */
export function alertZone(
  d: Pick<AlertDetails, 'expires' | 'ends' | 'headline' | 'description'>,
): { offsetMin: number; label: string } | null {
  const offset = isoOffset(d.ends ?? d.expires);
  if (offset != null) return { offsetMin: offset, label: utcOffsetLabel(offset) };
  const text = `${d.headline ?? ''} ${d.description.slice(0, 400)}`;
  const named = [...text.matchAll(/\b\d{1,2}:?\d{2}\s?[AP]M\s+([A-Z][A-Za-z]{1,3}T)\b/g)].map(
    (m) => m[1]!,
  );
  const abbr = named.reverse().find((z) => z in US_ZONES);
  return abbr ? { offsetMin: US_ZONES[abbr]!, label: abbr } : null;
}

/** A "UTC+5:30" style label for an offset in minutes, with a true minus sign. */
export function utcOffsetLabel(min: number): string {
  if (min === 0) return 'UTC';
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return `UTC${min < 0 ? '\u2212' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** The wall clock time at a fixed UTC offset: "11:45 AM". */
export function clockAt(iso: string, offsetMin: number): string {
  return new Date(Date.parse(iso) + offsetMin * 60_000).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

/** The viewer's own UTC offset at a moment, in minutes. */
export const viewerOffset = (iso: string) => -new Date(iso).getTimezoneOffset();

/** What an id says about its hazard, for links to events that have left the feed. */
export function hazardFromId(id: string): HazardType | null {
  if (id.startsWith('usgs:')) return 'earthquake';
  if (id.startsWith('nhc:')) return 'tropical-cyclone';
  const gdacs = /^gdacs:([A-Z]{2})/.exec(id)?.[1];
  const byCode: Record<string, HazardType> = {
    TC: 'tropical-cyclone',
    WF: 'wildfire',
    FL: 'flood',
    VO: 'volcano',
    DR: 'drought',
    EQ: 'earthquake',
  };
  if (gdacs) return byCode[gdacs] ?? null;
  if (id.startsWith('spc:t')) return 'tornado';
  if (id.startsWith('spc:')) return 'severe-storm';
  return null;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const areas = (s: string) =>
  s
    .split(/;| and \d+ more/)
    .map(norm)
    .filter(Boolean);

/**
 * The live event that took over from one that left the feed: a warning of
 * the same type over any of the same counties (NWS gives every update a new
 * id), a storm of the same name, or the one event with the same title.
 */
export function findSuccessor(
  events: readonly HazardEvent[],
  gone: { id: string; title: string; hazardType: HazardType | null },
): HazardEvent | null {
  const candidates = events.filter(
    (e) => e.id !== gone.id && (!gone.hazardType || e.hazardType === gone.hazardType),
  );
  const latest = (list: HazardEvent[]) =>
    list.sort(
      (a, b) => Date.parse(b.updatedTime ?? b.startTime) - Date.parse(a.updatedTime ?? a.startTime),
    )[0] ?? null;

  const colon = gone.title.indexOf(': ');
  if (colon > 0) {
    const type = gone.title.slice(0, colon);
    const ours = new Set(areas(gone.title.slice(colon + 2)));
    const warnings = candidates.filter(
      (e) =>
        e.details.kind === 'alert' &&
        e.details.event === type &&
        areas(e.title.slice(e.title.indexOf(': ') + 2)).some((a) => ours.has(a)),
    );
    if (warnings.length) return latest(warnings);
  }
  if (gone.hazardType === 'tropical-cyclone') {
    const name = norm(gone.title.split(' ').at(-1) ?? '');
    return latest(
      candidates.filter((e) => e.details.kind === 'cyclone' && norm(e.details.name) === name),
    );
  }
  // Titles like "Flood in Peru" repeat across events, so only a unique match counts.
  const same = candidates.filter((e) => norm(e.title) === norm(gone.title));
  return same.length === 1 ? same[0]! : null;
}
