import {
  capitalize,
  cycloneSeverity,
  saffirSimpsonCategory,
  tidyDashes,
  wildfireSeverity,
  type HazardEvent,
  type HazardType,
  type Severity,
  type TrackPoint,
} from '@terra/shared';
import { z } from 'zod';
import { asArea, areaAnchor } from '../../lib/geo';

const geometryEntry = z.object({
  magnitudeValue: z.number().nullable().optional(),
  magnitudeUnit: z.string().nullable().optional(),
  date: z.string(),
  type: z.string(),
  coordinates: z.unknown(),
});

const eonetEvent = z.object({
  id: z.string(),
  title: z.string(),
  link: z.string().optional(),
  closed: z.string().nullable().optional(),
  categories: z.array(z.object({ id: z.string(), title: z.string() })),
  sources: z.array(z.object({ id: z.string(), url: z.string() })).default([]),
  geometry: z.array(geometryEntry).min(1),
});
type EonetEvent = z.infer<typeof eonetEvent>;

const feed = z.object({ events: z.array(z.unknown()) });

/** EONET categories we show. Earthquakes come from USGS; man made events and water color are skipped. */
const CATEGORY: Record<string, HazardType | undefined> = {
  wildfires: 'wildfire',
  severeStorms: 'severe-storm',
  volcanoes: 'volcano',
  floods: 'flood',
  seaLakeIce: 'sea-lake-ice',
  drought: 'drought',
  dustHaze: 'dust-haze',
  landslides: 'landslide',
  snow: 'snow',
  tempExtremes: 'temperature-extreme',
};

const CYCLONE_TITLE =
  /^(super typhoon|typhoon|hurricane|tropical (cyclone|storm|depression)|cyclone|subtropical storm)\s+/i;

const isUrl = (u: string | undefined): u is string => !!u && z.url().safeParse(u).success;

function point(entry: z.infer<typeof geometryEntry>): [number, number] | null {
  if (entry.type !== 'Point' || !Array.isArray(entry.coordinates)) return null;
  const [lon, lat] = entry.coordinates as number[];
  return typeof lon === 'number' && typeof lat === 'number' ? [lon, lat] : null;
}

const iso = (d: string) => new Date(d).toISOString();

export function normalizeEonetEvent(e: EonetEvent): HazardEvent | null {
  const categoryId = e.categories[0]?.id ?? '';
  let hazardType = CATEGORY[categoryId];
  if (!hazardType) return null;

  const history = [...e.geometry].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const latest = history[history.length - 1]!;
  const area = asArea({ type: latest.type, coordinates: latest.coordinates });
  const latestPoint = point(latest);
  const anchor = area ? areaAnchor(area) : latestPoint;
  if (!anchor) return null;

  const title = tidyDashes(e.title.trim());
  const sourceUrl =
    e.sources.find((s) => isUrl(s.url))?.url ??
    (isUrl(e.link) ? e.link : 'https://eonet.gsfc.nasa.gov/');
  const base = {
    id: `eonet:${e.id}`,
    source: 'eonet' as const,
    sourceEventId: e.id,
    title,
    startTime: iso(history[0]!.date),
    endTime: e.closed ? iso(e.closed) : null,
    updatedTime: iso(latest.date),
    geometry: area ?? { type: 'Point' as const, coordinates: anchor },
    anchor,
    magnitude: latest.magnitudeValue ?? null,
    magnitudeUnit: latest.magnitudeUnit ?? null,
    sourceUrl,
  };

  if (hazardType === 'severe-storm' && CYCLONE_TITLE.test(title)) {
    hazardType = 'tropical-cyclone';
    const track: TrackPoint[] = history
      .map((g): TrackPoint | null => {
        const p = point(g);
        if (!p) return null;
        const windKt = g.magnitudeUnit === 'kts' ? (g.magnitudeValue ?? null) : null;
        return {
          time: iso(g.date),
          lon: p[0],
          lat: p[1],
          windKt,
          pressureMb: null,
          category: windKt == null ? null : saffirSimpsonCategory(windKt),
          stage: null,
        };
      })
      .filter((p): p is TrackPoint => p != null);
    const windKt = track[track.length - 1]?.windKt ?? null;
    const name = capitalize(title.replace(CYCLONE_TITLE, '').trim().toLowerCase());
    const category = windKt == null ? null : saffirSimpsonCategory(windKt);
    return {
      ...base,
      hazardType,
      severity: cycloneSeverity(windKt),
      details: {
        kind: 'cyclone',
        name,
        basin: null,
        classification: cycloneClass(windKt),
        classLabel: cycloneLabel(windKt, anchor[0]),
        category,
        windKt,
        gustKt: null,
        pressureMb: null,
        movement: null,
        advisory: null,
        pastTrack: track,
        forecast: [],
        cone: null,
        gdacsAlert: null,
        countries: [],
        agency: e.sources[0]?.id ?? 'EONET',
      },
    };
  }

  return {
    ...base,
    hazardType,
    severity: severityFor(hazardType, latest.magnitudeValue ?? null, latest.magnitudeUnit ?? null),
    details: {
      kind: 'natural-event',
      categories: e.categories.map((c) => c.title),
      agency: e.sources[0]?.id ?? null,
      gdacsAlert: null,
      alertScore: null,
      severityText: null,
      countries: [],
      reportUrl: isUrl(sourceUrl) ? sourceUrl : null,
      history: history
        .map((g) => {
          const p = point(g) ?? anchor;
          return {
            time: iso(g.date),
            lon: p[0],
            lat: p[1],
            value: g.magnitudeValue ?? null,
            unit: g.magnitudeUnit ?? null,
          };
        })
        .slice(-60),
    },
  };
}

function severityFor(hazard: HazardType, value: number | null, unit: string | null): Severity {
  if (hazard === 'wildfire') return wildfireSeverity(unit === 'acres' ? value : null);
  if (hazard === 'sea-lake-ice') return 0;
  if (hazard === 'volcano' || hazard === 'flood') return 2;
  return 1;
}

export function cycloneClass(windKt: number | null): string {
  if (windKt == null) return 'TC';
  if (windKt >= 64) return 'HU';
  if (windKt >= 34) return 'TS';
  return 'TD';
}

/** Hurricane in the Atlantic and East Pacific, typhoon in the West Pacific, cyclone elsewhere. */
export function cycloneLabel(windKt: number | null, lon: number): string {
  if (windKt == null || windKt < 34)
    return windKt == null ? 'Tropical cyclone' : 'Tropical depression';
  if (windKt < 64) return 'Tropical storm';
  if (lon > 100 && lon < 180) return windKt >= 130 ? 'Super typhoon' : 'Typhoon';
  if (lon <= -30 || lon >= 180 || lon < -180) return 'Hurricane';
  return 'Cyclone';
}

export function normalizeEonet(input: unknown): { events: HazardEvent[]; skipped: number } {
  const parsed = feed.parse(input);
  const events: HazardEvent[] = [];
  let skipped = 0;
  for (const raw of parsed.events) {
    const e = eonetEvent.safeParse(raw);
    const n = e.success ? normalizeEonetEvent(e.data) : null;
    if (n) events.push(n);
    else skipped++;
  }
  return { events, skipped };
}
