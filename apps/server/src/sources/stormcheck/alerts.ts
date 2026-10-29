import { reflow, tidyDashes, type PointAlert } from '@terra/shared';
import { alertId, alertTags, isEnded, parseNwsAlerts, shortArea } from '../nws/normalize';

/** Every active alert whose area covers a point. The NWS answers 400 for points it does not cover. */
export const pointAlertsUrl = (lat: number, lon: number) =>
  `https://api.weather.gov/alerts/active?status=actual&point=${lat.toFixed(3)},${lon.toFixed(3)}`;

/**
 * Storm products first, most urgent first. Anything else (marine, heat,
 * air quality) follows by tier and NWS severity.
 */
const PRIORITY = [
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
  'Special Weather Statement',
];

const TIERS: PointAlert['tier'][] = ['warning', 'watch', 'advisory', 'statement'];
const SEVERITY = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];

export function alertTier(event: string): PointAlert['tier'] {
  if (/Warning$|^Evacuation Immediate$|Emergency Message$/.test(event)) return 'warning';
  if (/Watch$/.test(event)) return 'watch';
  if (/Advisory$/.test(event)) return 'advisory';
  return 'statement';
}

const rank = (list: readonly string[], value: string) => {
  const i = list.indexOf(value);
  return i === -1 ? list.length : i;
};

const iso = (s: string | null | undefined) => (s ? new Date(s).toISOString() : null);

/** "/O.CON.KABQ.SV.W.0123.../" names one warning across its updates: office, product, number. */
const vtecKey = (vtec: string | null) =>
  /^\/O\.\w+\.(\w+\.\w+\.\w\.\d+)\./.exec(vtec ?? '')?.[1] ?? null;

/** The point query's alerts, minus anything that has ended by `now`, most urgent first. */
export function parsePointAlerts(input: unknown, now: number): PointAlert[] {
  const latest = new Map<string, { alert: PointAlert; sent: number }>();
  // A cancellation can be listed next to the warning it ends.
  const cancelled = new Map<string, number>();
  for (const f of parseNwsAlerts(input)) {
    const p = f.properties;
    const ends = iso(p.ends ?? p.expires)!;
    if (isEnded(f)) {
      const key = vtecKey(p.parameters.VTEC?.[0] ?? null);
      if (key) cancelled.set(key, Math.max(cancelled.get(key) ?? 0, Date.parse(p.sent)));
      continue;
    }
    if (Date.parse(ends) <= now) continue;
    const alert: PointAlert = {
      id: `nws:${alertId(f)}`,
      event: p.event,
      tier: alertTier(p.event),
      headline: p.headline ? tidyDashes(p.headline) : null,
      // Bulletins open with their AWIPS product code ("SVRABQ") on a line of its own.
      description: tidyDashes(reflow((p.description ?? '').replace(/^[A-Z0-9]{4,9}\n+/, ''))),
      instruction: p.instruction ? tidyDashes(reflow(p.instruction)) : null,
      areaDesc: shortArea(p.areaDesc, 3),
      sender: p.senderName,
      onset: iso(p.onset ?? p.effective),
      ends,
      nwsSeverity: p.severity,
      certainty: p.certainty,
      urgency: p.urgency,
      ...alertTags(f),
    };
    // An update can be listed next to the message it replaces; keep the newest of each warning.
    const key = vtecKey(alert.vtec) ?? alert.id;
    const sent = Date.parse(p.sent);
    const seen = latest.get(key);
    if (!seen || sent > seen.sent) latest.set(key, { alert, sent });
  }
  return [...latest.entries()]
    .filter(([key, x]) => (cancelled.get(key) ?? -Infinity) < x.sent)
    .map(([, x]) => x.alert)
    .sort(
      (a, b) =>
        rank(TIERS, a.tier) - rank(TIERS, b.tier) ||
        rank(PRIORITY, a.event) - rank(PRIORITY, b.event) ||
        rank(SEVERITY, a.nwsSeverity) - rank(SEVERITY, b.nwsSeverity) ||
        a.ends.localeCompare(b.ends),
    );
}
