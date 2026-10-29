import {
  gfsPointResponseSchema,
  stormCheckResponseSchema,
  type GfsPointResponse,
  type StormCheckResponse,
} from '@terra/shared';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { ApiError } from '../../data/api';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';

async function get<S extends z.ZodType>(path: string, schema: S, signal?: AbortSignal) {
  const res = await fetch(`${API_BASE}${path}`, {
    signal: signal ?? null,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  }
  return schema.parse(await res.json()) as z.infer<S>;
}

const point = (lat: number, lon: number) => `lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`;

/** Outlooks, alerts, and nearby storms for a place. Warnings change by the minute, so it polls. */
export function useStormCheckData(place: { lat: number; lon: number } | null) {
  return useQuery<StormCheckResponse>({
    queryKey: ['stormcheck', place && point(place.lat, place.lon)],
    queryFn: ({ signal }) =>
      get(`/stormcheck?${point(place!.lat, place!.lon)}`, stormCheckResponseSchema, signal),
    enabled: place != null,
    refetchInterval: 60_000,
    // A refresh keeps the place's last answer on screen; a new place never shows the old one.
    staleTime: 30_000,
  });
}

/** The next 48 hours of GFS at the place. A new run lands every 6 hours. */
export function useGfsPoint(place: { lat: number; lon: number } | null) {
  return useQuery<GfsPointResponse>({
    queryKey: ['gfs-point', place && `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`],
    queryFn: ({ signal }) =>
      get(
        `/weather/gfs/point?lat=${place!.lat.toFixed(2)}&lon=${place!.lon.toFixed(2)}`,
        gfsPointResponseSchema,
        signal,
      ),
    enabled: place != null,
    staleTime: 20 * 60_000,
    refetchInterval: 30 * 60_000,
  });
}
