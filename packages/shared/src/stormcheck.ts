import { z } from 'zod';
import { sourceIdSchema } from './schema';

/**
 * Storm check: what the official products say about one place, in the order
 * forecasters work (outlooks days ahead, watches hours ahead, warnings
 * minutes ahead), plus the GFS model at that point.
 */

const isoTime = z.iso.datetime({ offset: true });

/** SPC categorical risk, lowest to highest. TSTM is general (non severe) thunderstorms. */
export const SPC_CATEGORIES = ['TSTM', 'MRGL', 'SLGT', 'ENH', 'MDT', 'HIGH'] as const;
export const spcCategorySchema = z.enum(SPC_CATEGORIES);
export type SpcCategory = z.infer<typeof spcCategorySchema>;

/** One SPC convective outlook day, read at a point. */
export const pointOutlookSchema = z.object({
  day: z.number().int().min(1).max(3),
  /** False when the outlook could not be fetched; every value below is then null. */
  ok: z.boolean(),
  issued: isoTime.nullable(),
  valid: isoTime.nullable(),
  expires: isoTime.nullable(),
  forecaster: z.string().nullable(),
  /** The highest band the point sits in, or null outside every band (no thunderstorms forecast). */
  category: spcCategorySchema.nullable(),
  /** Chance of each hazard within 25 miles of the point, percent; null below the lowest line drawn. */
  tornado: z.number().nullable(),
  wind: z.number().nullable(),
  hail: z.number().nullable(),
  /** Day 3: the chance of any severe weather within 25 miles, percent. */
  severe: z.number().nullable(),
  /** Conditional intensity level at the point, 0 where none is drawn. */
  cig: z.object({
    tornado: z.number().int(),
    wind: z.number().int(),
    hail: z.number().int(),
    severe: z.number().int(),
  }),
  stale: z.boolean(),
});
export type PointOutlook = z.infer<typeof pointOutlookSchema>;

const motionSchema = z.object({
  /** Direction the storm is heading toward, degrees clockwise from north. */
  dirDeg: z.number(),
  speedKt: z.number(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  time: isoTime.nullable(),
});

/** Any active NWS alert whose area covers the point. */
export const pointAlertSchema = z.object({
  /** The same id the live feed uses (`nws:...`), so the event panel can open it. */
  id: z.string(),
  event: z.string(),
  tier: z.enum(['warning', 'watch', 'advisory', 'statement']),
  headline: z.string().nullable(),
  description: z.string(),
  instruction: z.string().nullable(),
  areaDesc: z.string(),
  sender: z.string(),
  onset: isoTime.nullable(),
  /** When it ends (or expires, when the NWS gives no end time). */
  ends: isoTime,
  nwsSeverity: z.string(),
  certainty: z.string(),
  urgency: z.string(),
  tornadoDetection: z.string().nullable(),
  damageThreat: z.enum(['considerable', 'destructive', 'catastrophic']).nullable(),
  pds: z.boolean(),
  emergency: z.boolean(),
  maxHailIn: z.number().nullable(),
  maxWindMph: z.number().nullable(),
  motion: motionSchema.nullable(),
  vtec: z.string().nullable(),
});
export type PointAlert = z.infer<typeof pointAlertSchema>;

/** A warned storm near the point (tornado or severe thunderstorm warning), with where it is heading. */
export const nearbyStormSchema = z.object({
  id: z.string(),
  event: z.string(),
  areaDesc: z.string(),
  ends: isoTime,
  tornadoDetection: z.string().nullable(),
  damageThreat: z.enum(['considerable', 'destructive', 'catastrophic']).nullable(),
  pds: z.boolean(),
  emergency: z.boolean(),
  maxHailIn: z.number().nullable(),
  maxWindMph: z.number().nullable(),
  /** Where the storm is estimated to be now, from the warning's position fix and motion. */
  position: z.object({ lat: z.number(), lon: z.number() }).nullable(),
  /** From the point to the storm (or to the warning's edge when it gives no position), km. */
  distanceKm: z.number(),
  /** Direction from the point to the storm, degrees clockwise from north. */
  bearingDeg: z.number(),
  /** From the point to the edge of the warned area, km (0 would mean inside it). */
  warnedAreaKm: z.number(),
  motion: z.object({ towardDeg: z.number(), speedKt: z.number() }).nullable(),
  /** Minutes until it reaches the point at its current motion; null when it is not heading this way. */
  etaMin: z.number().nullable(),
  /** How far its projected center line passes from the point, km, when it is heading this way. */
  passKm: z.number().nullable(),
  /** Minutes since the warning's position fix. */
  fixAgeMin: z.number().nullable(),
});
export type NearbyStorm = z.infer<typeof nearbyStormSchema>;

/** An SPC mesoscale discussion covering or near the point. */
export const nearbyDiscussionSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  concerning: z.string(),
  watchProbability: z.number().nullable(),
  issued: isoTime,
  expires: isoTime,
  url: z.url(),
  inside: z.boolean(),
  distanceKm: z.number(),
  bearingDeg: z.number(),
});
export type NearbyDiscussion = z.infer<typeof nearbyDiscussionSchema>;

export const stormCheckResponseSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  coverage: z.object({
    /** The NWS issues watches and warnings here (the US and its territories). */
    nws: z.boolean(),
    /** SPC outlooks cover the point (the lower 48 states and nearby waters). */
    spc: z.boolean(),
  }),
  /** Days 1 to 3, empty outside SPC coverage. */
  outlooks: z.array(pointOutlookSchema),
  /** Most urgent first. */
  alerts: z.array(pointAlertSchema),
  discussions: z.array(nearbyDiscussionSchema),
  /** Heading this way first (soonest first), then by distance. */
  storms: z.array(nearbyStormSchema),
  /** Each agency asked, and whether it answered (stale: a cached copy while it is failing). */
  sources: z.array(z.object({ id: sourceIdSchema, ok: z.boolean(), stale: z.boolean() })),
  checkedAt: isoTime,
});
export type StormCheckResponse = z.infer<typeof stormCheckResponseSchema>;

export const gfsPointSchema = z.object({
  hour: z.number().int(),
  valid: isoTime,
  tempC: z.number(),
  /** 10 m wind. */
  windMs: z.number(),
  /** Direction the wind blows from, degrees clockwise from north. */
  windFromDeg: z.number(),
  /** Precipitation (rain, or snow as melted water), mean rate over the 3 hours ending at `valid`, mm/h. */
  precipMmH: z.number(),
  snowDepthCm: z.number(),
});
export type GfsPoint = z.infer<typeof gfsPointSchema>;

/** The next 48 hours of the GFS at a point, sampled bilinearly from the 1 degree grid. */
export const gfsPointResponseSchema = z.object({
  run: isoTime,
  lat: z.number(),
  lon: z.number(),
  gridDeg: z.number(),
  points: z.array(gfsPointSchema),
  notes: z.array(z.string()),
});
export type GfsPointResponse = z.infer<typeof gfsPointResponseSchema>;
