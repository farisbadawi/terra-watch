import {
  eventDetailResponseSchema,
  eventsResponseSchema,
  statusResponseSchema,
  type EventDetailResponse,
  type EventsResponse,
  type LiveWindow,
  type StatusResponse,
} from '@terra/shared';
import type { z } from 'zod';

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
