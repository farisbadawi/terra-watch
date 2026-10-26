import {
  cycloneSeverity,
  gdacsSeverity,
  saffirSimpsonCategory,
  tidyDashes,
  wildfireSeverity,
  type AreaGeometry,
  type GdacsAlert,
  type HazardEvent,
  type HazardType,
  type Severity,
  type TrackPoint,
} from '@terra/shared';
import { z } from 'zod';
import { asArea, mergeAreas, simplifyArea } from '../../lib/geo';
import { utcIso } from '../../lib/tracked';
import { cycloneClass, cycloneLabel } from '../eonet/normalize';

const props = z.object({
  eventtype: z.string(),
  eventid: z.number(),
  episodeid: z.number(),
  eventname: z.string().nullable().optional(),
  name: z.string(),
  alertlevel: z.string(),
  alertscore: z.number().nullable().optional(),
  iscurrent: z.string().optional(),
  country: z.string().nullable().optional(),
  fromdate: z.string(),
  todate: z.string().nullable().optional(),
  datemodified: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  url: z.object({ geometry: z.string().optional(), report: z.string().optional() }).partial(),
  affectedcountries: z
    .array(z.object({ countryname: z.string().optional() }).passthrough())
    .nullable()
    .optional(),
  severitydata: z
    .object({
      severity: z.number().nullable().optional(),
      severitytext: z.string().nullable().optional(),
      severityunit: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const feature = z.object({
  type: z.literal('Feature'),
  geometry: z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number(), z.number()]) }),
  properties: props,
});
type GdacsFeature = z.infer<typeof feature>;

/** GDACS earthquakes duplicate USGS, so only these types are used. */
const TYPES: Record<string, HazardType | undefined> = {
  TC: 'tropical-cyclone',
  FL: 'flood',
  VO: 'volcano',
  DR: 'drought',
  WF: 'wildfire',
};

const alertOf = (level: string): GdacsAlert | null => {
  const l = level.toLowerCase();
  return l === 'green' || l === 'orange' || l === 'red' ? l : null;
};

/** "ARNAB-26" becomes "Arnab", "IN-FA-26" becomes "In-fa", "THREE-C-26" becomes "Three-c". */
export function stormName(eventname: string | null | undefined, fallback: string): string {
  const raw = (eventname || fallback).replace(/^Tropical Cyclone\s+/i, '').replace(/-\d{2}$/, '');
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

const KMH_PER_KT = 1.852;
const ACRES_PER_HA = 2.4710538;

export interface CycloneGeometry {
  pastTrack: TrackPoint[];
  forecast: TrackPoint[];
  cone: AreaGeometry | null;
}

export function normalizeGdacsFeature(
  f: GdacsFeature,
  geometry?: CycloneGeometry,
): HazardEvent | null {
  const p = f.properties;
  const hazardType = TYPES[p.eventtype];
  if (!hazardType) return null;
  const alert = alertOf(p.alertlevel);
  const [lon, lat] = f.geometry.coordinates;
  const start = utcIso(p.fromdate) ?? new Date().toISOString();
  const countries = (p.affectedcountries ?? [])
    .map((c) => c.countryname)
    .filter((c): c is string => !!c);
  const severityValue = p.severitydata?.severity ?? null;
  const unit = p.severitydata?.severityunit ?? null;
  const reportUrl = p.url.report && z.url().safeParse(p.url.report).success ? p.url.report : null;

  const base = {
    id: `gdacs:${p.eventtype}${p.eventid}`,
    source: 'gdacs' as const,
    sourceEventId: `${p.eventtype}${p.eventid}`,
    startTime: start,
    endTime: p.iscurrent === 'true' ? null : utcIso(p.todate),
    updatedTime: utcIso(p.datemodified),
    geometry: { type: 'Point' as const, coordinates: [lon, lat] as [number, number] },
    anchor: [lon, lat] as [number, number],
    sourceUrl: reportUrl ?? 'https://www.gdacs.org/',
  };

  if (hazardType === 'tropical-cyclone') {
    const windKt =
      unit === 'km/h' && severityValue != null ? Math.round(severityValue / KMH_PER_KT) : null;
    const name = stormName(p.eventname, p.name);
    const label = cycloneLabel(windKt, lon);
    return {
      ...base,
      hazardType,
      title: `${label} ${name}`,
      severity: cycloneSeverity(windKt, alert),
      magnitude: windKt,
      magnitudeUnit: windKt == null ? null : 'kt',
      details: {
        kind: 'cyclone',
        name,
        basin: null,
        classification: cycloneClass(windKt),
        classLabel: label,
        category: windKt == null ? null : saffirSimpsonCategory(windKt),
        windKt,
        gustKt: null,
        pressureMb: null,
        movement: null,
        advisory: null,
        pastTrack: geometry?.pastTrack ?? [],
        forecast: geometry?.forecast ?? [],
        cone: geometry?.cone ?? null,
        gdacsAlert: alert,
        countries,
        agency: p.source ?? 'GDACS',
      },
    };
  }

  const severity: Severity =
    hazardType === 'wildfire'
      ? (Math.max(
          gdacsSeverity(alert),
          wildfireSeverity(
            unit === 'ha' && severityValue != null ? severityValue * ACRES_PER_HA : null,
          ),
        ) as Severity)
      : (Math.max(1, gdacsSeverity(alert)) as Severity);

  return {
    ...base,
    hazardType,
    title: tidyDashes(p.name),
    severity,
    magnitude: severityValue,
    magnitudeUnit: unit,
    details: {
      kind: 'natural-event',
      categories: [p.eventtype],
      agency: p.source ?? null,
      gdacsAlert: alert,
      alertScore: p.alertscore ?? null,
      severityText: p.severitydata?.severitytext ? tidyDashes(p.severitydata.severitytext) : null,
      countries,
      reportUrl,
      history: [],
    },
  };
}

export function parseGdacsFeatures(input: unknown): GdacsFeature[] {
  const fc = z.object({ features: z.array(z.unknown()) }).parse(input);
  return fc.features.map((f) => feature.safeParse(f)).flatMap((r) => (r.success ? [r.data] : []));
}

const geomFeature = z.object({
  geometry: z.object({ type: z.string(), coordinates: z.unknown() }),
  properties: z
    .object({
      Class: z.string().optional(),
      polygonlabel: z.string().optional(),
      polygondate: z.string().optional(),
      forecast: z.boolean().nullable().optional(),
    })
    .passthrough(),
});

/** "26/10 18:00 UTC" with the year taken from the advisory date (handles a December to January rollover). */
export function parseTrackLabel(label: string, advisoryIso: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(label);
  if (!m) return null;
  const advisory = new Date(advisoryIso);
  let year = advisory.getUTCFullYear();
  const month = Number(m[2]) - 1;
  if (month === 0 && advisory.getUTCMonth() === 11) year += 1;
  if (month === 11 && advisory.getUTCMonth() === 0) year -= 1;
  const t = Date.UTC(year, month, Number(m[1]), Number(m[3]), Number(m[4]));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/**
 * GDACS TC geometry: "Point_Polygon_Point_n" markers along the track (labelled
 * with their time), "Line_Line_n" segments labelled with the storm stage
 * (HU, TS, TD), and a "Poly_Cones" uncertainty cone. Points after the
 * advisory time are the forecast.
 */
export function parseCycloneGeometry(input: unknown): CycloneGeometry {
  const fc = z.object({ features: z.array(z.unknown()) }).parse(input);
  const features = fc.features
    .map((f) => geomFeature.safeParse(f))
    .flatMap((r) => (r.success ? [r.data] : []));
  const advisory =
    utcIso(features.find((f) => f.properties.polygondate)?.properties.polygondate) ??
    new Date().toISOString();

  const segments = features
    .filter((f) => f.properties.Class?.startsWith('Line_Line') && f.geometry.type === 'LineString')
    .map((f) => ({
      coords: f.geometry.coordinates as number[][],
      stage: f.properties.polygonlabel ?? null,
    }));
  const stageAt = (lon: number, lat: number) =>
    segments.find((s) =>
      s.coords.some(([x = 0, y = 0]) => Math.abs(x - lon) < 0.06 && Math.abs(y - lat) < 0.06),
    )?.stage ?? null;

  const points: TrackPoint[] = [];
  for (const f of features) {
    if (!f.properties.Class?.startsWith('Point_Polygon_Point')) continue;
    const ring = asArea(f.geometry);
    const coords = ring?.type === 'Polygon' ? ring.coordinates[0] : undefined;
    const time = parseTrackLabel(f.properties.polygonlabel ?? '', advisory);
    if (!coords?.length || !time) continue;
    // Each track marker is a tiny polygon; its vertex average is the position.
    const lon = Number((coords.reduce((a, c) => a + (c[0] ?? 0), 0) / coords.length).toFixed(2));
    const lat = Number((coords.reduce((a, c) => a + (c[1] ?? 0), 0) / coords.length).toFixed(2));
    points.push({
      time,
      lon,
      lat,
      windKt: null,
      pressureMb: null,
      category: null,
      stage: stageAt(lon, lat),
    });
  }
  points.sort((a, b) => a.time.localeCompare(b.time));
  const cone = mergeAreas(
    features
      .filter((f) => f.properties.Class === 'Poly_Cones')
      .map((f) => asArea(f.geometry))
      .filter((g): g is AreaGeometry => g != null),
  );
  return {
    pastTrack: points.filter((p) => p.time <= advisory),
    forecast: points.filter((p) => p.time > advisory),
    cone: cone ? simplifyArea(cone, 0.02, 3) : null,
  };
}
