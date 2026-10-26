import { z } from 'zod';
import { HAZARD_TYPES } from './hazards';
import { SOURCE_IDS } from './sources';

/** [longitude, latitude] with an optional altitude or depth as the third value. */
export const positionSchema = z.tuple([z.number(), z.number()], z.number());

export const geometrySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: positionSchema }),
  z.object({ type: z.literal('MultiPoint'), coordinates: z.array(positionSchema) }),
  z.object({ type: z.literal('LineString'), coordinates: z.array(positionSchema) }),
  z.object({ type: z.literal('MultiLineString'), coordinates: z.array(z.array(positionSchema)) }),
  z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(positionSchema)) }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(z.array(z.array(positionSchema))),
  }),
]);
export type Geometry = z.infer<typeof geometrySchema>;

export const severitySchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const hazardTypeSchema = z.enum(HAZARD_TYPES);
export const sourceIdSchema = z.enum(SOURCE_IDS);

const isoTime = z.iso.datetime({ offset: true });

const baseEvent = {
  /** Globally unique: `${source}:${sourceEventId}`. */
  id: z.string().min(1),
  source: sourceIdSchema,
  sourceEventId: z.string().min(1),
  title: z.string(),
  startTime: isoTime,
  endTime: isoTime.nullable(),
  updatedTime: isoTime.nullable(),
  geometry: geometrySchema,
  /** A representative [lon, lat] used for markers, clustering, and camera targets. */
  anchor: z.tuple([z.number(), z.number()]),
  severity: severitySchema,
  magnitude: z.number().nullable(),
  magnitudeUnit: z.string().nullable(),
  sourceUrl: z.url(),
};

export const pagerAlertSchema = z.enum(['green', 'yellow', 'orange', 'red']);

export const earthquakeDetailsSchema = z.object({
  depthKm: z.number(),
  place: z.string().nullable(),
  magType: z.string().nullable(),
  /** Number of "Did You Feel It?" reports. */
  felt: z.number().int().nullable(),
  /** Maximum reported community intensity (MMI scale). */
  cdi: z.number().nullable(),
  /** Maximum estimated instrumental intensity from ShakeMap (MMI scale). */
  mmi: z.number().nullable(),
  alert: pagerAlertSchema.nullable(),
  /** USGS flag: large event in an oceanic region. It does not mean a tsunami occurred. */
  tsunamiFlag: z.boolean(),
  significance: z.number(),
  reviewStatus: z.string(),
  network: z.string(),
  stationCount: z.number().int().nullable(),
  azimuthalGapDeg: z.number().nullable(),
  rmsSec: z.number().nullable(),
  minDistanceDeg: z.number().nullable(),
  products: z.array(z.string()),
  timezoneOffsetMin: z.number().nullable(),
});
export type EarthquakeDetails = z.infer<typeof earthquakeDetailsSchema>;

export const earthquakeEventSchema = z.object({
  ...baseEvent,
  hazardType: z.literal('earthquake'),
  details: earthquakeDetailsSchema,
});
export type EarthquakeEvent = z.infer<typeof earthquakeEventSchema>;

export const genericEventSchema = z.object({
  ...baseEvent,
  hazardType: hazardTypeSchema.exclude(['earthquake']),
  details: z.record(z.string(), z.unknown()),
});
export type GenericHazardEvent = z.infer<typeof genericEventSchema>;

export const hazardEventSchema = z.union([earthquakeEventSchema, genericEventSchema]);
export type HazardEvent = z.infer<typeof hazardEventSchema>;

export const LIVE_WINDOWS = ['day', 'week', 'month'] as const;
export const liveWindowSchema = z.enum(LIVE_WINDOWS);
export type LiveWindow = z.infer<typeof liveWindowSchema>;

export const eventsResponseSchema = z.object({
  events: z.array(hazardEventSchema),
  meta: z.object({
    source: sourceIdSchema,
    fetchedAt: isoTime,
    /** True when the upstream failed and we served the last good copy. */
    stale: z.boolean(),
    count: z.number().int(),
    window: liveWindowSchema,
    minMagnitude: z.number().nullable(),
  }),
});
export type EventsResponse = z.infer<typeof eventsResponseSchema>;

/** Extra fields only available from the per-event detail endpoint. */
export const earthquakeExtrasSchema = z.object({
  horizontalErrorKm: z.number().nullable(),
  depthErrorKm: z.number().nullable(),
  magnitudeError: z.number().nullable(),
  focalMechanism: z.object({ strike: z.number(), dip: z.number(), rake: z.number() }).nullable(),
  shakemapUrl: z.url().nullable(),
  pagerUrl: z.url().nullable(),
  dyfiUrl: z.url().nullable(),
  /** Plain text key points from the USGS event summary, when one has been written. */
  keyPoints: z.array(z.string()),
});
export type EarthquakeExtras = z.infer<typeof earthquakeExtrasSchema>;

export const eventDetailResponseSchema = z.object({
  event: hazardEventSchema,
  extras: earthquakeExtrasSchema.nullable(),
  fetchedAt: isoTime,
});
export type EventDetailResponse = z.infer<typeof eventDetailResponseSchema>;

export const sourceHealthSchema = z.object({
  id: sourceIdSchema,
  state: z.enum(['ok', 'degraded', 'down', 'unknown']),
  lastSuccessAt: isoTime.nullable(),
  lastErrorAt: isoTime.nullable(),
  lastError: z.string().nullable(),
  latencyMs: z.number().nullable(),
});
export type SourceHealth = z.infer<typeof sourceHealthSchema>;

export const statusResponseSchema = z.object({
  sources: z.array(sourceHealthSchema),
  checkedAt: isoTime,
});
export type StatusResponse = z.infer<typeof statusResponseSchema>;
