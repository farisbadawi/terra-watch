import {
  capitalize,
  earthquakeSeverity,
  htmlListItems,
  htmlToText,
  pagerAlertSchema,
  tidyDashes,
  type EarthquakeEvent,
  type EarthquakeExtras,
} from '@terra/shared';
import {
  usgsDetailSchema,
  usgsFeatureSchema,
  usgsFeedSchema,
  type UsgsDetail,
  type UsgsFeature,
} from './schema';

/** Wraps a longitude into the range -180 to 180, leaving in-range values untouched. */
export const wrapLongitude = (lon: number): number =>
  lon >= -180 && lon <= 180 ? lon : Number((((((lon + 180) % 360) + 360) % 360) - 180).toFixed(6));

const round = (value: number | null, digits: number): number | null =>
  value == null || !Number.isFinite(value) ? null : Number(value.toFixed(digits));

const cleanPlace = (place: string | null): string | null => {
  const trimmed = place?.trim();
  return trimmed ? capitalize(tidyDashes(trimmed)) : null;
};

const fallbackTitle = (lat: number, lon: number): string =>
  `Earthquake at ${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;

export function normalizeFeature(feature: UsgsFeature): EarthquakeEvent {
  const p = feature.properties;
  const [rawLon, lat, rawDepth] = feature.geometry.coordinates;
  const lon = wrapLongitude(rawLon);
  const depthKm = round(rawDepth ?? 0, 2) ?? 0;
  const magnitude = round(p.mag, 2);
  const alert = pagerAlertSchema.safeParse(p.alert).data ?? null;
  const place = cleanPlace(p.place);

  return {
    id: `usgs:${feature.id}`,
    source: 'usgs',
    sourceEventId: feature.id,
    hazardType: 'earthquake',
    title: place ?? fallbackTitle(lat, lon),
    startTime: new Date(p.time).toISOString(),
    endTime: null,
    updatedTime: p.updated == null ? null : new Date(p.updated).toISOString(),
    geometry: { type: 'Point', coordinates: [lon, lat] },
    anchor: [lon, lat],
    severity: earthquakeSeverity({ magnitude, depthKm, alert }),
    magnitude,
    magnitudeUnit: p.magType ?? 'M',
    sourceUrl: p.url,
    details: {
      kind: 'earthquake',
      depthKm,
      place,
      magType: p.magType,
      felt: p.felt == null ? null : Math.round(p.felt),
      cdi: round(p.cdi, 1),
      mmi: round(p.mmi, 1),
      alert,
      tsunamiFlag: p.tsunami === 1,
      significance: p.sig,
      reviewStatus: p.status,
      network: p.net,
      stationCount: p.nst == null ? null : Math.round(p.nst),
      azimuthalGapDeg: round(p.gap, 0),
      rmsSec: round(p.rms, 2),
      minDistanceDeg: round(p.dmin, 3),
      products: (p.types ?? '').split(',').filter(Boolean),
      timezoneOffsetMin: p.tz ?? null,
    },
  };
}

export interface NormalizedFeed {
  events: EarthquakeEvent[];
  /** Features that failed validation or are not earthquakes (quarry blasts, explosions). */
  skipped: number;
}

export function normalizeFeed(input: unknown): NormalizedFeed {
  const feed = usgsFeedSchema.parse(input);
  const events: EarthquakeEvent[] = [];
  let skipped = 0;
  for (const raw of feed.features) {
    const parsed = usgsFeatureSchema.safeParse(raw);
    if (!parsed.success || parsed.data.properties.type !== 'earthquake') {
      skipped++;
      continue;
    }
    events.push(normalizeFeature(parsed.data));
  }
  events.sort((a, b) => b.startTime.localeCompare(a.startTime));
  return { events, skipped };
}

const num = (value: string | null | undefined): number | null => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const firstProduct = (detail: UsgsDetail, type: string) => detail.properties.products[type]?.[0];

export function normalizeDetail(input: unknown): {
  event: EarthquakeEvent;
  extras: EarthquakeExtras;
} {
  const detail = usgsDetailSchema.parse(input);
  const event = normalizeFeature(detail);
  const origin = firstProduct(detail, 'origin')?.properties ?? {};
  const mechanism =
    firstProduct(detail, 'moment-tensor')?.properties ??
    firstProduct(detail, 'focal-mechanism')?.properties;
  const strike = num(mechanism?.['nodal-plane-1-strike']);
  const dip = num(mechanism?.['nodal-plane-1-dip']);
  const rake = num(mechanism?.['nodal-plane-1-rake']);
  const page = detail.properties.url;
  const has = (type: string) => detail.properties.products[type] !== undefined;

  const summaryHtml = Object.values(firstProduct(detail, 'general-text')?.contents ?? {})
    .map((c) => c.bytes ?? '')
    .join('\n');
  const keyPoints = htmlListItems(summaryHtml);
  if (keyPoints.length === 0 && summaryHtml.trim()) keyPoints.push(htmlToText(summaryHtml));

  return {
    event,
    extras: {
      horizontalErrorKm: round(num(origin['horizontal-error']), 1),
      depthErrorKm: round(num(origin['vertical-error']), 1),
      magnitudeError: round(num(origin['magnitude-error']), 2),
      focalMechanism: strike != null && dip != null && rake != null ? { strike, dip, rake } : null,
      shakemapUrl: has('shakemap') ? `${page}/shakemap` : null,
      pagerUrl: has('losspager') ? `${page}/pager` : null,
      dyfiUrl: has('dyfi') ? `${page}/dyfi` : null,
      keyPoints: keyPoints.slice(0, 6),
    },
  };
}
