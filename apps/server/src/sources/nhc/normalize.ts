import {
  cycloneSeverity,
  saffirSimpsonCategory,
  type AreaGeometry,
  type CycloneEvent,
  type TrackPoint,
} from '@terra/shared';
import { z } from 'zod';
import { asArea, mergeAreas, simplifyArea } from '../../lib/geo';

/** ArcGIS reprojects from Web Mercator, which leaves float noise like -105.8999999996. */
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

const storm = z.object({
  id: z.string(),
  binNumber: z.string(),
  name: z.string(),
  classification: z.string(),
  intensity: z.union([z.string(), z.number()]),
  pressure: z.union([z.string(), z.number()]).nullable().optional(),
  latitudeNumeric: z.number(),
  longitudeNumeric: z.number(),
  movementDir: z.number().nullable().optional(),
  /** NHC gives forward speed in mph. */
  movementSpeed: z.number().nullable().optional(),
  lastUpdate: z.string(),
  publicAdvisory: z
    .object({ advNum: z.string(), issuance: z.string(), url: z.string() })
    .partial()
    .nullable()
    .optional(),
  forecastGraphics: z.object({ url: z.string() }).partial().nullable().optional(),
});
export type NhcStorm = z.infer<typeof storm>;

export function parseCurrentStorms(input: unknown): NhcStorm[] {
  const parsed = z.object({ activeStorms: z.array(z.unknown()).default([]) }).parse(input);
  return parsed.activeStorms
    .map((s) => storm.safeParse(s))
    .flatMap((r) => (r.success ? [r.data] : []));
}

const CLASS_LABELS: Record<string, string> = {
  TD: 'Tropical Depression',
  TS: 'Tropical Storm',
  HU: 'Hurricane',
  MH: 'Hurricane',
  STD: 'Subtropical Depression',
  STS: 'Subtropical Storm',
  PTC: 'Potential Tropical Cyclone',
  PT: 'Post-Tropical Cyclone',
  TC: 'Tropical Cyclone',
};

export const classLabel = (code: string) => CLASS_LABELS[code.toUpperCase()] ?? 'Tropical Cyclone';

const MPH_PER_KT = 1.150779;

/** ArcGIS layers we read for each storm, looked up by name (for example "EP2 Forecast Cone"). */
export const NHC_LAYERS = ['Forecast Points', 'Forecast Cone', 'Past Points'] as const;
export type NhcLayer = (typeof NHC_LAYERS)[number];

export function layerIds(mapServer: unknown, bin: string): Partial<Record<NhcLayer, number>> {
  const parsed = z
    .object({ layers: z.array(z.object({ id: z.number(), name: z.string() })) })
    .parse(mapServer);
  const out: Partial<Record<NhcLayer, number>> = {};
  for (const name of NHC_LAYERS) {
    const hit = parsed.layers.find((l) => l.name === `${bin} ${name}`);
    if (hit) out[name] = hit.id;
  }
  return out;
}

const pointFeature = z.object({
  geometry: z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.record(z.string(), z.unknown()),
});

const features = (fc: unknown) =>
  z
    .object({ features: z.array(z.unknown()).default([]) })
    .parse(fc ?? { features: [] })
    .features.map((f) => pointFeature.safeParse(f))
    .flatMap((r) => (r.success ? [r.data] : []));

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** "27/0600" (day/HHMM UTC) resolved against the advisory time, rolling into the next month when needed. */
export function parseValidTime(label: string, advisoryIso: string): string | null {
  const m = /^(\d{1,2})\/(\d{2})(\d{2})$/.exec(label.trim());
  if (!m) return null;
  const adv = new Date(advisoryIso);
  let year = adv.getUTCFullYear();
  let month = adv.getUTCMonth();
  const day = Number(m[1]);
  if (day < adv.getUTCDate() - 15) month += 1;
  if (month > 11) {
    month = 0;
    year += 1;
  }
  return new Date(Date.UTC(year, month, day, Number(m[2]), Number(m[3]))).toISOString();
}

/** 2026101818 (YYYYMMDDHH, UTC). */
export function parseDtg(dtg: unknown): string | null {
  const s = String(dtg ?? '');
  if (!/^\d{10}$/.test(s)) return null;
  return new Date(
    Date.UTC(
      Number(s.slice(0, 4)),
      Number(s.slice(4, 6)) - 1,
      Number(s.slice(6, 8)),
      Number(s.slice(8, 10)),
    ),
  ).toISOString();
}

const track = (
  windKt: number | null,
  rest: Omit<TrackPoint, 'windKt' | 'category'>,
): TrackPoint => ({
  ...rest,
  windKt,
  category: windKt == null ? null : saffirSimpsonCategory(windKt),
});

export interface NhcLayers {
  forecastPoints?: unknown;
  cone?: unknown;
  pastPoints?: unknown;
}

export function normalizeNhcStorm(s: NhcStorm, layers: NhcLayers = {}): CycloneEvent {
  const windKt = num(s.intensity);
  const advisoryIso = s.publicAdvisory?.issuance
    ? new Date(s.publicAdvisory.issuance).toISOString()
    : new Date(s.lastUpdate).toISOString();

  const forecast = features(layers.forecastPoints)
    .map((f) => {
      const time = parseValidTime(String(f.properties.validtime ?? ''), advisoryIso);
      if (!time) return null;
      const [lon, lat] = f.geometry.coordinates.map(round4) as [number, number];
      return track(num(f.properties.maxwind), {
        time,
        lon,
        lat,
        pressureMb: num(f.properties.mslp),
        stage: String(f.properties.stormtype ?? '') || null,
      });
    })
    .filter((p): p is TrackPoint => p != null)
    .sort((a, b) => a.time.localeCompare(b.time));

  const pastTrack = features(layers.pastPoints)
    .map((f) => {
      const time = parseDtg(f.properties.dtg);
      if (!time) return null;
      const [lon, lat] = f.geometry.coordinates.map(round4) as [number, number];
      return track(num(f.properties.intensity), {
        time,
        lon,
        lat,
        pressureMb: num(f.properties.mslp),
        stage: String(f.properties.stormtype ?? '') || null,
      });
    })
    .filter((p): p is TrackPoint => p != null)
    .sort((a, b) => a.time.localeCompare(b.time));

  const coneParts = z
    .object({ features: z.array(z.object({ geometry: z.unknown() })).default([]) })
    .safeParse(layers.cone ?? { features: [] });
  const cones = (coneParts.success ? coneParts.data.features : [])
    .map((f) => asArea(f.geometry))
    .filter((g): g is AreaGeometry => g != null);
  const coneMerged = mergeAreas(cones);

  const label = classLabel(s.classification);
  const category = windKt == null ? null : saffirSimpsonCategory(windKt);
  const name = s.name;
  const anchor: [number, number] = [s.longitudeNumeric, s.latitudeNumeric];
  const url = s.forecastGraphics?.url ?? s.publicAdvisory?.url ?? 'https://www.nhc.noaa.gov/';

  return {
    id: `nhc:${s.id}`,
    source: 'nhc',
    sourceEventId: s.id,
    hazardType: 'tropical-cyclone',
    title: `${label} ${name}`,
    startTime: pastTrack[0]?.time ?? advisoryIso,
    endTime: null,
    updatedTime: new Date(s.lastUpdate).toISOString(),
    geometry: { type: 'Point', coordinates: anchor },
    anchor,
    severity: cycloneSeverity(windKt),
    magnitude: windKt,
    magnitudeUnit: 'kt',
    sourceUrl: url,
    details: {
      kind: 'cyclone',
      name,
      basin: s.id.slice(0, 2).toUpperCase(),
      classification: s.classification.toUpperCase(),
      classLabel: label,
      category,
      windKt,
      gustKt: null,
      pressureMb: num(s.pressure),
      movement:
        s.movementDir != null && s.movementSpeed != null
          ? { dirDeg: s.movementDir, speedKt: Number((s.movementSpeed / MPH_PER_KT).toFixed(1)) }
          : null,
      advisory: s.publicAdvisory?.advNum
        ? {
            number: s.publicAdvisory.advNum,
            issued: advisoryIso,
            url: s.publicAdvisory.url ?? null,
          }
        : null,
      pastTrack,
      forecast,
      cone: coneMerged ? simplifyArea(coneMerged, 0.02, 3) : null,
      gdacsAlert: null,
      countries: [],
      agency: 'NHC',
    },
  };
}
