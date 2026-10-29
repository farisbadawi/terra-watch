import {
  HAZARDS,
  isAlert,
  isCyclone,
  isEarthquake,
  isNaturalEvent,
  isStormReport,
  type HazardEvent,
  type PictogramId,
  type Severity,
} from '@terra/shared';
import { depth, magnitude, relativeTime } from './format';

export const KMH_PER_KT = 1.852;
export const MPH_PER_KT = 1.150779;

export const ktToKmh = (kt: number) => Math.round(kt * KMH_PER_KT);
export const ktToMph = (kt: number) => Math.round(kt * MPH_PER_KT);
export const mphToKmh = (mph: number) => Math.round(mph * 1.609344);

const compass = (deg: number) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8]!;
export const heading = (deg: number) =>
  ({
    N: 'north',
    NE: 'northeast',
    E: 'east',
    SE: 'southeast',
    S: 'south',
    SW: 'southwest',
    W: 'west',
    NW: 'northwest',
  })[compass(deg)]!;

/** The short badge shown at the start of a list row. */
export interface Chip {
  text: string;
  /** Severity drives the chip tint (same ramp everywhere). */
  severity: Severity;
  /** Accessible expansion of the badge. */
  label: string;
}

export function chipFor(e: HazardEvent): Chip {
  if (isEarthquake(e))
    return {
      text: magnitude(e.magnitude),
      severity: e.severity,
      label: `Magnitude ${magnitude(e.magnitude)}`,
    };
  if (isCyclone(e)) {
    const c = e.details.category;
    const text = c && c > 0 ? `C${c}` : e.details.classification === 'TD' ? 'TD' : 'TS';
    return {
      text,
      severity: e.severity,
      label: c && c > 0 ? `Category ${c}` : e.details.classLabel,
    };
  }
  if (isAlert(e)) {
    // NWS product codes, so a warning never reads like a storm report.
    const watch = e.details.alertType === 'watch';
    const tornado = e.details.event.startsWith('Tornado');
    const text = e.details.event.startsWith('Flash')
      ? 'FFW'
      : tornado
        ? watch
          ? 'TOA'
          : 'TOR'
        : watch
          ? 'SVA'
          : 'SVR';
    return {
      text,
      severity: e.severity,
      label: e.details.event,
    };
  }
  if (isStormReport(e)) {
    const d = e.details;
    if (d.reportType === 'hail' && d.hailIn != null)
      return {
        text: `${d.hailIn.toFixed(2).replace(/0$/, '')}"`,
        severity: e.severity,
        label: `${d.hailIn} inch hail`,
      };
    if (d.reportType === 'wind' && d.windMph != null)
      return { text: String(d.windMph), severity: e.severity, label: `${d.windMph} mph wind` };
    return {
      text:
        d.reportType === 'tornado'
          ? (d.rating ?? 'RPT')
          : d.reportType === 'hail'
            ? 'HAIL'
            : 'WIND',
      severity: e.severity,
      label: `${d.reportType} report`,
    };
  }
  const label = HAZARDS[e.hazardType].label;
  if (
    e.hazardType === 'wildfire' &&
    e.magnitude != null &&
    (e.magnitudeUnit === 'ha' || e.magnitudeUnit === 'acres')
  ) {
    const v = e.magnitude;
    const text = v >= 1000 ? `${(v / 1000).toFixed(v >= 10_000 ? 0 : 1)}k` : String(Math.round(v));
    return { text, severity: e.severity, label: `${label}, ${formatMeasure(v, e.magnitudeUnit)}` };
  }
  const SHORT: Partial<Record<string, string>> = {
    wildfire: 'FIRE',
    volcano: 'VOLC',
    flood: 'FLOOD',
    drought: 'DRY',
    'sea-lake-ice': 'ICE',
    'dust-haze': 'DUST',
    landslide: 'SLIDE',
    snow: 'SNOW',
  };
  return {
    text: SHORT[e.hazardType] ?? label.slice(0, 4).toUpperCase(),
    severity: e.severity,
    label,
  };
}

/** One line of context under a row title. */
export function subtitleFor(e: HazardEvent, now = Date.now()): string {
  const when = relativeTime(e.startTime, now);
  if (isEarthquake(e))
    return `${when} · ${depth(e.details.depthKm)} deep${e.details.felt ? ` · felt by ${e.details.felt.toLocaleString('en-US')}` : ''}`;
  if (isCyclone(e)) {
    const d = e.details;
    const wind = d.windKt != null ? `${ktToKmh(d.windKt)} km/h winds` : d.classLabel;
    return `${wind}${d.movement ? ` · moving ${heading(d.movement.dirDeg)}` : ''} · ${d.agency}`;
  }
  if (isAlert(e)) {
    const tags = [
      e.details.emergency ? 'Emergency' : e.details.pds ? 'Particularly dangerous' : null,
      e.details.tornadoDetection === 'OBSERVED' ? 'Tornado observed' : null,
    ].filter(Boolean);
    return [...tags, e.details.sender.replace(/^NWS\s+/, 'NWS ')].join(' · ');
  }
  if (isStormReport(e)) return `${when} · ${e.details.county} County, ${e.details.state}`;
  if (isNaturalEvent(e)) return `${when} · ${e.details.agency ?? e.source.toUpperCase()}`;
  return when;
}

/**
 * Heading and speed from the last two track fixes, for agencies that publish a
 * track but no motion vector. Null if the fixes are too close in time.
 */
export function trackMotion(
  points: ReadonlyArray<{ time: string; lon: number; lat: number }>,
): { dirDeg: number; speedKt: number } | null {
  if (points.length < 2) return null;
  const a = points[points.length - 2]!;
  const b = points[points.length - 1]!;
  const hours = (Date.parse(b.time) - Date.parse(a.time)) / 3_600_000;
  if (!(hours >= 1)) return null;
  const rad = Math.PI / 180;
  const [φ1, φ2] = [a.lat * rad, b.lat * rad];
  const Δλ = (b.lon - a.lon) * rad;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const dirDeg = (Math.atan2(y, x) / rad + 360) % 360;
  const h = Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const nm = 2 * 3440.065 * Math.asin(Math.sqrt(h));
  return { dirDeg: Math.round(dirDeg), speedKt: Math.round((nm / hours) * 10) / 10 };
}

export function formatMeasure(value: number, unit: string): string {
  const v =
    value >= 100 ? Math.round(value).toLocaleString('en-US') : String(Math.round(value * 10) / 10);
  if (unit === 'ha') return `${v} ha`;
  if (unit === 'acres') return `${v} acres`;
  if (unit === 'kts' || unit === 'kt') return `${ktToKmh(value)} km/h`;
  if (unit === 'NM^2') return `${v} sq nmi`;
  return `${v} ${unit}`;
}

/** A plain language sentence for the "What's happening now" digest. */
export function digestSentence(e: HazardEvent, now = Date.now()): string {
  if (isEarthquake(e)) {
    return `A magnitude ${magnitude(e.magnitude)} earthquake struck ${e.details.place ?? 'offshore'} ${relativeTime(e.startTime, now)}.`;
  }
  if (isCyclone(e)) {
    const d = e.details;
    const strength =
      d.category && d.category > 0
        ? `category ${d.category} winds`
        : d.windKt != null
          ? `winds near ${ktToKmh(d.windKt)} km/h`
          : 'organized winds';
    const where = d.countries.length
      ? ` GDACS rates the risk for ${d.countries.slice(0, 2).join(' and ')} ${d.gdacsAlert ?? ''}.`.replace(
          / \.$/,
          '.',
        )
      : '';
    return `${e.title} has ${strength}${d.movement ? ` and is moving ${heading(d.movement.dirDeg)}` : ''}.${where}`;
  }
  if (isAlert(e)) {
    const d = e.details;
    const what = d.emergency
      ? `${d.event.replace('Warning', 'Emergency')}`
      : d.pds
        ? `Particularly dangerous ${d.event.toLowerCase()}`
        : d.event;
    return `${what} for ${shortAreaList(d.areaDesc)}, until ${new Date(d.ends ?? d.expires).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`;
  }
  if (isStormReport(e))
    return `${e.title.replace(':', ' near')} ${relativeTime(e.startTime, now)}.`;
  const size =
    e.magnitude != null && e.magnitudeUnit
      ? `, about ${formatMeasure(e.magnitude, e.magnitudeUnit)}`
      : '';
  return `${e.title}${size}.`;
}

const shortAreaList = (areaDesc: string) => {
  const parts = areaDesc
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length <= 2
    ? parts.join(' and ')
    : `${parts.slice(0, 2).join(', ')} and ${parts.length - 2} more`;
};

/**
 * Ranks events for the digest: severity first, then anything ongoing or
 * official (warnings, cyclones), then recency. At most one per hazard group.
 */
export function digest(events: readonly HazardEvent[], limit = 3, now = Date.now()): HazardEvent[] {
  const score = (e: HazardEvent) => {
    const ageH = (now - Date.parse(e.startTime)) / 3_600_000;
    const recency = Math.max(0, 1 - ageH / 72);
    const official = isAlert(e) || isCyclone(e) ? 1.5 : 0;
    const emergency = isAlert(e) && (e.details.emergency || e.details.pds) ? 5 : 0;
    return e.severity * 4 + official + emergency + recency * 2;
  };
  const picked: HazardEvent[] = [];
  const groups = new Set<string>();
  for (const e of [...events].sort((a, b) => score(b) - score(a))) {
    const g = HAZARDS[e.hazardType].group;
    if (groups.has(g) || e.severity < 2) continue;
    groups.add(g);
    picked.push(e);
    if (picked.length >= limit) break;
  }
  return picked;
}

/** Significance sort for lists: the digest's ranking without the one-per-group rule. */
export function significance(e: HazardEvent, now = Date.now()): number {
  const ageH = (now - Date.parse(e.startTime)) / 3_600_000;
  return e.severity * 10 + (isAlert(e) || isCyclone(e) ? 4 : 0) + Math.max(0, 6 - ageH / 12);
}

/** The one number a list row leads with, and a short caption under it. */
export function rowMetric(e: HazardEvent, now = Date.now()): { value: string; caption?: string } {
  if (isEarthquake(e)) return { value: `M${magnitude(e.magnitude)}` };
  if (isCyclone(e)) {
    const c = e.details.category ?? 0;
    return { value: c > 0 ? `Cat ${c}` : e.details.classification === 'TD' ? 'TD' : 'TS' };
  }
  if (isAlert(e)) {
    const ms = Date.parse(e.details.ends ?? e.details.expires) - now;
    if (ms <= 0) return { value: 'Ended' };
    const min = Math.round(ms / 60_000);
    return {
      value:
        min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`,
      caption: 'left',
    };
  }
  if (isStormReport(e)) {
    const d = e.details;
    if (d.reportType === 'hail' && d.hailIn != null)
      return { value: `${d.hailIn.toFixed(2).replace(/0$/, '')} in`, caption: 'hail' };
    if (d.reportType === 'wind' && d.windMph != null)
      return { value: `${d.windMph} mph`, caption: 'gust' };
    return { value: d.rating ?? 'Tornado', caption: d.rating ? 'rating' : undefined };
  }
  if (e.magnitude != null && (e.magnitudeUnit === 'ha' || e.magnitudeUnit === 'acres')) {
    const v = e.magnitude;
    return {
      value:
        v >= 1000
          ? `${(v / 1000).toFixed(v >= 10_000 ? 0 : 1)}k ${e.magnitudeUnit}`
          : formatMeasure(v, e.magnitudeUnit),
    };
  }
  return { value: '' };
}

/** Storm reports use the pictogram of what was reported. */
export function glyphFor(event: HazardEvent): PictogramId {
  if (event.details.kind === 'storm-report') {
    const t = event.details.reportType;
    return t === 'hail' ? 'hail' : t === 'wind' ? 'wind' : 'tornado';
  }
  return HAZARDS[event.hazardType].glyph;
}

/**
 * The title for a list row. Storm reports drop their type (the badge and the
 * metric column already say it) so the place is what shows: "Tornado report:
 * 3 SE Danbury, WI" reads "3 mi SE of Danbury, WI".
 */
export function rowTitle(e: HazardEvent): string {
  if (!isStormReport(e)) return e.title;
  const place = e.title.slice(e.title.indexOf(':') + 1).trim();
  const m = /^(\d+(?:\.\d+)?) ([NSEW]{1,3}) (.+)$/.exec(place);
  return m ? `${m[1]} mi ${m[2]} of ${m[3]}` : place;
}
