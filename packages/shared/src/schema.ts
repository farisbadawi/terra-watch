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
  kind: z.literal('earthquake'),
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

export const gdacsAlertSchema = z.enum(['green', 'orange', 'red']);
export type GdacsAlert = z.infer<typeof gdacsAlertSchema>;

const areaGeometrySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(positionSchema)) }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(z.array(z.array(positionSchema))),
  }),
]);
export type AreaGeometry = z.infer<typeof areaGeometrySchema>;

export const trackPointSchema = z.object({
  time: isoTime,
  lon: z.number(),
  lat: z.number(),
  windKt: z.number().nullable(),
  pressureMb: z.number().nullable(),
  /** Saffir-Simpson category, 0 below hurricane strength. */
  category: z.number().int().min(0).max(5).nullable(),
  /** Short stage code from the agency, for example HU, TS, TD, EX. */
  stage: z.string().nullable(),
});
export type TrackPoint = z.infer<typeof trackPointSchema>;

/** Tropical cyclones, from NHC (Atlantic, East and Central Pacific) or GDACS and EONET elsewhere. */
export const cycloneDetailsSchema = z.object({
  kind: z.literal('cyclone'),
  name: z.string(),
  basin: z.string().nullable(),
  /** Agency classification code: HU, TS, TD, STS, PTC, TY, STY, TC. */
  classification: z.string(),
  classLabel: z.string(),
  category: z.number().int().min(0).max(5).nullable(),
  windKt: z.number().nullable(),
  gustKt: z.number().nullable(),
  pressureMb: z.number().nullable(),
  movement: z.object({ dirDeg: z.number(), speedKt: z.number() }).nullable(),
  advisory: z.object({ number: z.string(), issued: isoTime, url: z.url().nullable() }).nullable(),
  pastTrack: z.array(trackPointSchema),
  forecast: z.array(trackPointSchema),
  cone: areaGeometrySchema.nullable(),
  gdacsAlert: gdacsAlertSchema.nullable(),
  countries: z.array(z.string()),
  agency: z.string(),
});
export type CycloneDetails = z.infer<typeof cycloneDetailsSchema>;

/** NWS watches and warnings (United States). */
export const alertDetailsSchema = z.object({
  kind: z.literal('alert'),
  alertType: z.enum(['warning', 'watch']),
  event: z.string(),
  headline: z.string().nullable(),
  description: z.string(),
  instruction: z.string().nullable(),
  areaDesc: z.string(),
  sender: z.string(),
  expires: isoTime,
  ends: isoTime.nullable(),
  nwsSeverity: z.string(),
  certainty: z.string(),
  urgency: z.string(),
  /** RADAR INDICATED or OBSERVED, for tornado warnings. */
  tornadoDetection: z.string().nullable(),
  /** Impact based damage threat tag. */
  damageThreat: z.enum(['considerable', 'destructive', 'catastrophic']).nullable(),
  /** Particularly Dangerous Situation. */
  pds: z.boolean(),
  /** Tornado Emergency or Flash Flood Emergency. */
  emergency: z.boolean(),
  maxHailIn: z.number().nullable(),
  maxWindMph: z.number().nullable(),
  /**
   * Storm motion: `dirDeg` is the direction the storm is heading toward (NWS
   * sends where it comes from; the gateway converts), plus where the storm
   * was and when, if the warning says.
   */
  motion: z
    .object({
      dirDeg: z.number(),
      speedKt: z.number(),
      lat: z.number().nullable().default(null),
      lon: z.number().nullable().default(null),
      time: isoTime.nullable().default(null),
    })
    .nullable(),
  vtec: z.string().nullable(),
});
export type AlertDetails = z.infer<typeof alertDetailsSchema>;

/** Preliminary local storm reports collected by SPC. */
export const stormReportDetailsSchema = z.object({
  kind: z.literal('storm-report'),
  reportType: z.enum(['tornado', 'wind', 'hail']),
  /** EF rating as reported, often unknown until a survey. */
  rating: z.string().nullable(),
  hailIn: z.number().nullable(),
  windMph: z.number().nullable(),
  location: z.string(),
  county: z.string(),
  state: z.string(),
  comments: z.string(),
  office: z.string().nullable(),
});
export type StormReportDetails = z.infer<typeof stormReportDetailsSchema>;

/** Natural events tracked by EONET and GDACS (fires, floods, volcanoes, storms, ice). */
export const naturalEventDetailsSchema = z.object({
  kind: z.literal('natural-event'),
  categories: z.array(z.string()),
  agency: z.string().nullable(),
  gdacsAlert: gdacsAlertSchema.nullable(),
  alertScore: z.number().nullable(),
  severityText: z.string().nullable(),
  countries: z.array(z.string()),
  reportUrl: z.url().nullable(),
  /** Positions and measurements over time, oldest first. */
  history: z.array(
    z.object({
      time: isoTime,
      lon: z.number(),
      lat: z.number(),
      value: z.number().nullable(),
      unit: z.string().nullable(),
    }),
  ),
});
export type NaturalEventDetails = z.infer<typeof naturalEventDetailsSchema>;

export const eventDetailsSchema = z.discriminatedUnion('kind', [
  earthquakeDetailsSchema,
  cycloneDetailsSchema,
  alertDetailsSchema,
  stormReportDetailsSchema,
  naturalEventDetailsSchema,
]);
export type EventDetails = z.infer<typeof eventDetailsSchema>;

export const hazardEventSchema = z.object({
  ...baseEvent,
  hazardType: hazardTypeSchema,
  details: eventDetailsSchema,
});
export type HazardEvent = z.infer<typeof hazardEventSchema>;

export const earthquakeEventSchema = z.object({
  ...baseEvent,
  hazardType: z.literal('earthquake'),
  details: earthquakeDetailsSchema,
});
export type EarthquakeEvent = z.infer<typeof earthquakeEventSchema>;

type EventWith<D> = Omit<HazardEvent, 'details'> & { details: D };
export type CycloneEvent = EventWith<CycloneDetails>;
export type AlertEvent = EventWith<AlertDetails>;
export type StormReportEvent = EventWith<StormReportDetails>;
export type NaturalEvent = EventWith<NaturalEventDetails>;

export const isEarthquake = (e: HazardEvent): e is EarthquakeEvent =>
  e.details.kind === 'earthquake';
export const isCyclone = (e: HazardEvent): e is CycloneEvent => e.details.kind === 'cyclone';
export const isAlert = (e: HazardEvent): e is AlertEvent => e.details.kind === 'alert';
export const isStormReport = (e: HazardEvent): e is StormReportEvent =>
  e.details.kind === 'storm-report';
export const isNaturalEvent = (e: HazardEvent): e is NaturalEvent =>
  e.details.kind === 'natural-event';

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

export const liveSourceMetaSchema = z.object({
  id: sourceIdSchema,
  ok: z.boolean(),
  stale: z.boolean(),
  count: z.number().int(),
  fetchedAt: isoTime.nullable(),
});

/** Every non earthquake hazard, merged and de-duplicated across sources. */
export const liveEventsResponseSchema = z.object({
  events: z.array(hazardEventSchema),
  meta: z.object({
    fetchedAt: isoTime,
    window: liveWindowSchema,
    sources: z.array(liveSourceMetaSchema),
  }),
});
export type LiveEventsResponse = z.infer<typeof liveEventsResponseSchema>;

/**
 * Satellite fire detections in a compact columnar form: one array per field,
 * the same length, so tens of thousands of points stay small on the wire.
 */
export const firesResponseSchema = z.object({
  fetchedAt: isoTime,
  stale: z.boolean(),
  hours: z.number(),
  /** Grid cell size in degrees when detections are binned, 0 for raw detections. */
  cellDeg: z.number(),
  /** Total detections represented (raw points, or the sum over cells). */
  detections: z.number().int(),
  count: z.number().int(),
  /** Detections per point (1 for raw). */
  n: z.array(z.number().int()),
  lon: z.array(z.number()),
  lat: z.array(z.number()),
  /** Fire radiative power, MW (summed per cell when binned). */
  frp: z.array(z.number()),
  /** 0 low, 1 nominal, 2 high confidence. */
  confidence: z.array(z.number().int()),
  /** Minutes since the Unix epoch. */
  time: z.array(z.number().int()),
  /** 1 for daytime detection, 0 for night. */
  day: z.array(z.number().int()),
});
export type FiresResponse = z.infer<typeof firesResponseSchema>;

export const outlookFeatureSchema = z.object({
  label: z.string(),
  label2: z.string(),
  fill: z.string(),
  stroke: z.string(),
  geometry: areaGeometrySchema,
});
export type OutlookFeature = z.infer<typeof outlookFeatureSchema>;

export const spcOutlookResponseSchema = z.object({
  day: z.number().int().min(1).max(3),
  issued: isoTime.nullable(),
  valid: isoTime.nullable(),
  expires: isoTime.nullable(),
  forecaster: z.string().nullable(),
  /** Non overlapping bands: TSTM, MRGL, SLGT, ENH, MDT, HIGH. */
  categorical: z.array(outlookFeatureSchema),
  tornado: z.array(outlookFeatureSchema),
  wind: z.array(outlookFeatureSchema),
  hail: z.array(outlookFeatureSchema),
  /** Day 3 only: SPC draws one probability for any severe weather instead of one per hazard. */
  severe: z.array(outlookFeatureSchema).default([]),
  /** Conditional Intensity Groups, drawn as hatching. */
  cig: z.object({
    tornado: z.array(outlookFeatureSchema),
    wind: z.array(outlookFeatureSchema),
    hail: z.array(outlookFeatureSchema),
    severe: z.array(outlookFeatureSchema).default([]),
  }),
  fetchedAt: isoTime,
  stale: z.boolean(),
});
export type SpcOutlookResponse = z.infer<typeof spcOutlookResponseSchema>;

export const mesoscaleDiscussionSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  issued: isoTime,
  expires: isoTime,
  concerning: z.string(),
  /** Chance a watch will be issued, percent. */
  watchProbability: z.number().nullable(),
  url: z.url(),
  geometry: areaGeometrySchema,
});
export type MesoscaleDiscussion = z.infer<typeof mesoscaleDiscussionSchema>;

export const mesoscaleResponseSchema = z.object({
  discussions: z.array(mesoscaleDiscussionSchema),
  fetchedAt: isoTime,
  stale: z.boolean(),
});
export type MesoscaleResponse = z.infer<typeof mesoscaleResponseSchema>;

export const placeSchema = z.object({
  name: z.string(),
  admin1: z.string().nullable(),
  country: z.string(),
  countryCode: z.string(),
  lat: z.number(),
  lon: z.number(),
  population: z.number().int(),
  kind: z.enum(['city', 'country']),
  /** Suggested view extent in degrees for countries. */
  extentDeg: z.number().nullable(),
});
export type Place = z.infer<typeof placeSchema>;

export const geocodeResponseSchema = z.object({ query: z.string(), places: z.array(placeSchema) });
export type GeocodeResponse = z.infer<typeof geocodeResponseSchema>;

/** Where a point is, in words: the nearest notable town and the sea it is over, if any. */
export const reverseGeocodeResponseSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  place: z
    .object({
      name: z.string(),
      admin1: z.string().nullable(),
      country: z.string(),
      countryCode: z.string(),
      /** Great circle distance from the place to the point, km. */
      distanceKm: z.number(),
      /** Direction from the place to the point, degrees clockwise from north. */
      bearingDeg: z.number(),
    })
    .nullable(),
  /** Named sea or ocean the point lies in (Natural Earth marine areas), if any. */
  water: z.string().nullable(),
});
export type ReverseGeocodeResponse = z.infer<typeof reverseGeocodeResponseSchema>;
