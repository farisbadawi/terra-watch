import {
  eventDetailResponseSchema,
  eventsResponseSchema,
  firesResponseSchema,
  geocodeResponseSchema,
  liveEventsResponseSchema,
  reverseGeocodeResponseSchema,
  mesoscaleResponseSchema,
  spcOutlookResponseSchema,
  statusResponseSchema,
  type EventDetailResponse,
  type EventsResponse,
  type FiresResponse,
  type GeocodeResponse,
  type LiveEventsResponse,
  type LiveWindow,
  type MesoscaleResponse,
  type SpcOutlookResponse,
  type StatusResponse,
} from '@terra/shared';
import { z } from 'zod';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function get<S extends z.ZodType>(
  path: string,
  schema: S,
  signal?: AbortSignal,
): Promise<z.infer<S>> {
  const res = await fetch(`${API_BASE}${path}`, {
    signal: signal ?? null,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  }
  // Validate at the boundary so a changed upstream can never crash the UI deep inside a component.
  return schema.parse(await res.json());
}

export const fetchEarthquakes = (
  window: LiveWindow,
  minMagnitude: number,
  signal?: AbortSignal,
): Promise<EventsResponse> =>
  get(
    `/events?hazard=earthquake&window=${window}&minMagnitude=${minMagnitude}`,
    eventsResponseSchema,
    signal,
  );

export const fetchEventDetail = (id: string, signal?: AbortSignal): Promise<EventDetailResponse> =>
  get(`/events/${encodeURIComponent(id)}`, eventDetailResponseSchema, signal);

export const fetchStatus = (signal?: AbortSignal): Promise<StatusResponse> =>
  get('/status', statusResponseSchema, signal);

export const fetchLiveEvents = (
  window: LiveWindow,
  signal?: AbortSignal,
): Promise<LiveEventsResponse> =>
  get(`/events/live?window=${window}`, liveEventsResponseSchema, signal);

export const fetchFires = (
  bbox: [number, number, number, number] | null,
  signal?: AbortSignal,
): Promise<FiresResponse> =>
  get(
    bbox ? `/fires?bbox=${bbox.map((n) => n.toFixed(2)).join(',')}` : '/fires',
    firesResponseSchema,
    signal,
  );

export const fetchSpcOutlook = (day: 1 | 2, signal?: AbortSignal): Promise<SpcOutlookResponse> =>
  get(`/outlooks/spc?day=${day}`, spcOutlookResponseSchema, signal);

export const fetchMesoscale = (signal?: AbortSignal): Promise<MesoscaleResponse> =>
  get('/mesoscale', mesoscaleResponseSchema, signal);

export const fetchPlaces = (q: string, signal?: AbortSignal): Promise<GeocodeResponse> =>
  get(`/geocode?q=${encodeURIComponent(q)}`, geocodeResponseSchema, signal);

const weatherFramesSchema = z.object({
  layer: z.string(),
  frames: z.array(z.object({ time: z.string(), key: z.string() })),
});

/** Frame times of one gateway weather tile layer, oldest first. */
export const fetchWeatherFrames = (layer: string, count: number, signal?: AbortSignal) =>
  get(
    `/weather/frames?layer=${encodeURIComponent(layer)}&count=${count}`,
    weatherFramesSchema,
    signal,
  );

const gfsMetaSchema = z.object({ run: z.string(), hours: z.array(z.number().int()) });

/** The newest complete GFS run and its forecast hours. */
export const fetchGfsMeta = (signal?: AbortSignal) =>
  get('/weather/gfs/meta', gfsMetaSchema, signal);

/** One forecast hour of GFS fields, as the binary payload (decoded by map/fields.ts). */
export async function fetchGfsHour(hour: number, signal?: AbortSignal): Promise<ArrayBuffer> {
  const res = await fetch(`${API_BASE}/weather/gfs?hour=${hour}`, { signal: signal ?? null });
  if (!res.ok) throw new ApiError(`Forecast unavailable (${res.status})`, res.status);
  return res.arrayBuffer();
}

export const fetchReverseGeocode = (lat: number, lon: number, signal?: AbortSignal) =>
  get(
    `/geocode/reverse?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`,
    reverseGeocodeResponseSchema,
    signal,
  );

const pathResponseSchema = z.object({
  towns: z.array(
    z.object({
      name: z.string(),
      admin1: z.string().nullable(),
      country: z.string(),
      countryCode: z.string(),
      population: z.number(),
      etaMin: z.number(),
      offsetKm: z.number(),
    }),
  ),
});
export type TownAhead = z.infer<typeof pathResponseSchema>['towns'][number];

/** Towns ahead of a storm at its current motion. */
export const fetchPath = (
  q: { lat: number; lon: number; toward: number; speedKt: number; minutes: number },
  signal?: AbortSignal,
) =>
  get(
    `/path?lat=${q.lat.toFixed(3)}&lon=${q.lon.toFixed(3)}&toward=${Math.round(q.toward)}&speedKt=${Math.round(q.speedKt)}&minutes=${q.minutes}`,
    pathResponseSchema,
    signal,
  );

const radarSitesSchema = z.object({
  sites: z.array(z.object({ id: z.string(), name: z.string(), lat: z.number(), lon: z.number() })),
});

/** The NWS WSR-88D radars. */
export const fetchRadarSites = (signal?: AbortSignal) =>
  get('/radar/sites', radarSitesSchema, signal);
