import {
  alertSeverity,
  tidyDashes,
  type AlertDetails,
  type AlertEvent,
  type AreaGeometry,
  type HazardType,
  reflow,
} from '@terra/shared';
import { z } from 'zod';
import { areaAnchor, asArea, simplifyArea } from '../../lib/geo';

/** The storm based products Terra Watch shows. */
export const NWS_EVENTS = [
  'Tornado Warning',
  'Severe Thunderstorm Warning',
  'Flash Flood Warning',
  'Tornado Watch',
  'Severe Thunderstorm Watch',
] as const;

const HAZARD: Record<string, HazardType> = {
  'Tornado Warning': 'tornado',
  'Tornado Watch': 'tornado',
  'Severe Thunderstorm Warning': 'severe-storm',
  'Severe Thunderstorm Watch': 'severe-storm',
  'Flash Flood Warning': 'flood',
};

const props = z.object({
  id: z.string(),
  event: z.string(),
  headline: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  instruction: z.string().nullable().optional(),
  areaDesc: z.string().default(''),
  senderName: z.string().default('National Weather Service'),
  sent: z.string(),
  effective: z.string().nullable().optional(),
  onset: z.string().nullable().optional(),
  expires: z.string(),
  ends: z.string().nullable().optional(),
  severity: z.string().default('Unknown'),
  certainty: z.string().default('Unknown'),
  urgency: z.string().default('Unknown'),
  messageType: z.string().default('Alert'),
  affectedZones: z.array(z.string()).default([]),
  parameters: z.record(z.string(), z.array(z.string())).default({}),
});

const feature = z.object({ geometry: z.unknown().nullable(), properties: props });
export type NwsFeature = z.infer<typeof feature>;

export function parseNwsAlerts(input: unknown): NwsFeature[] {
  const fc = z.object({ features: z.array(z.unknown()).default([]) }).parse(input);
  return fc.features.map((f) => feature.safeParse(f)).flatMap((r) => (r.success ? [r.data] : []));
}

const first = (p: Record<string, string[]>, key: string) => p[key]?.[0] ?? null;

/** VTEC action codes that mean the product is over: cancelled or expired. */
export function isEnded(f: NwsFeature): boolean {
  if (f.properties.messageType === 'Cancel') return true;
  const vtec = first(f.properties.parameters, 'VTEC') ?? '';
  return /^\/O\.(CAN|EXP)\./.test(vtec);
}

/** "2026-10-26T05:10:00-00:00...storm...252DEG...16KT...31.83,-105.76" */
/**
 * eventMotionDescription, like "2026-10-26T19:35:00-00:00...storm...311DEG...4KT...33.12,-105.3".
 * NWS gives the direction the storm comes FROM (meteorological convention: 311 degrees
 * is a storm moving southeast); this returns the direction it is heading toward.
 */
export function parseMotion(text: string | null): {
  dirDeg: number;
  speedKt: number;
  lat: number | null;
  lon: number | null;
  time: string | null;
} | null {
  const m = /(\d{1,3})DEG\.\.\.(\d{1,3})KT/.exec(text ?? '');
  if (!m) return null;
  const at = /KT\.\.\.(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(text ?? '');
  const when = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^.]*)\.\.\./.exec(text ?? '');
  const t = when ? Date.parse(when[1]!) : NaN;
  return {
    dirDeg: (Number(m[1]) + 180) % 360,
    speedKt: Number(m[2]),
    lat: at ? Number(at[1]) : null,
    lon: at ? Number(at[2]) : null,
    time: Number.isFinite(t) ? new Date(t).toISOString() : null,
  };
}

const toIso = (s: string | null | undefined) => (s ? new Date(s).toISOString() : null);

/** Lists the first few areas: "Catron, NM; Cibola, NM and 2 more". */
export function shortArea(areaDesc: string, max = 3): string {
  const parts = areaDesc
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= max) return parts.join('; ');
  return `${parts.slice(0, max).join('; ')} and ${parts.length - max} more`;
}

/** Impact tags, sizes, and motion from an alert's parameters and text. */
export function alertTags(f: NwsFeature) {
  const p = f.properties;
  const params = p.parameters;
  const threatRaw = (
    first(params, 'tornadoDamageThreat') ??
    first(params, 'thunderstormDamageThreat') ??
    first(params, 'flashFloodDamageThreat') ??
    ''
  ).toLowerCase();
  const damageThreat: AlertDetails['damageThreat'] =
    threatRaw === 'considerable' || threatRaw === 'destructive' || threatRaw === 'catastrophic'
      ? threatRaw
      : null;
  const text =
    `${p.headline ?? ''} ${p.description ?? ''} ${first(params, 'NWSheadline') ?? ''}`.toUpperCase();
  const emergency =
    damageThreat === 'catastrophic' || /TORNADO EMERGENCY|FLASH FLOOD EMERGENCY/.test(text);
  const pds =
    (p.event === 'Tornado Warning' && damageThreat === 'considerable') ||
    /PARTICULARLY DANGEROUS SITUATION/.test(text);
  const hail = Number(first(params, 'maxHailSize'));
  const wind = Number.parseInt(first(params, 'maxWindGust') ?? '', 10);
  return {
    tornadoDetection: first(params, 'tornadoDetection'),
    damageThreat,
    pds,
    emergency,
    maxHailIn: Number.isFinite(hail) && hail > 0 ? hail : null,
    maxWindMph: Number.isFinite(wind) && wind > 0 ? wind : null,
    motion: parseMotion(first(params, 'eventMotionDescription')),
    vtec: first(params, 'VTEC'),
  };
}

/** The id without the OID prefix every NWS alert shares. */
export const alertId = (f: NwsFeature) =>
  f.properties.id.replace(/^urn:oid:2\.49\.0\.1\.840\.0\./, '');

/**
 * Normalizes one NWS alert. `zoneGeometry` supplies an area for zone based
 * products (watches) that arrive without a polygon.
 */
export function normalizeNwsAlert(
  f: NwsFeature,
  zoneGeometry?: AreaGeometry | null,
): AlertEvent | null {
  const p = f.properties;
  const hazardType = HAZARD[p.event];
  if (!hazardType || isEnded(f)) return null;
  const polygon = asArea(f.geometry) ?? zoneGeometry ?? null;
  if (!polygon) return null;
  const geometry = simplifyArea(polygon, 0.004, 4);
  const anchor = areaAnchor(geometry);
  const tags = alertTags(f);
  const { damageThreat, pds, emergency } = tags;
  const alertType = p.event.endsWith('Watch') ? 'watch' : 'warning';
  const sourceEventId = alertId(f);
  const [lon, lat] = anchor;

  return {
    id: `nws:${sourceEventId}`,
    source: 'nws',
    sourceEventId,
    hazardType,
    title: `${p.event}: ${shortArea(p.areaDesc, 2)}`,
    startTime: toIso(p.onset ?? p.effective ?? p.sent)!,
    endTime: toIso(p.ends ?? p.expires),
    updatedTime: toIso(p.sent),
    geometry,
    anchor,
    severity: alertSeverity({ event: p.event, damageThreat, pds, emergency }),
    magnitude: null,
    magnitudeUnit: null,
    // The forecast page for the warned area lists every active hazard in plain language.
    sourceUrl: `https://forecast.weather.gov/MapClick.php?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`,
    details: {
      kind: 'alert',
      alertType,
      event: p.event,
      headline: p.headline ? tidyDashes(p.headline) : null,
      description: tidyDashes(reflow(p.description ?? '')),
      instruction: p.instruction ? tidyDashes(reflow(p.instruction)) : null,
      areaDesc: p.areaDesc,
      sender: p.senderName,
      expires: toIso(p.expires)!,
      ends: toIso(p.ends),
      nwsSeverity: p.severity,
      certainty: p.certainty,
      urgency: p.urgency,
      ...tags,
    },
  };
}

/** County or forecast zone ids from affectedZones URLs, e.g. "NMC003". */
export const zoneIds = (f: NwsFeature) =>
  f.properties.affectedZones
    .map((url) => /\/zones\/(county|forecast|fire)\/([A-Z0-9]+)$/.exec(url))
    .flatMap((m) => (m ? [{ type: m[1]!, id: m[2]! }] : []));
