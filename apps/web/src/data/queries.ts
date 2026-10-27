import { isEarthquake, type EarthquakeEvent, type HazardEvent } from '@terra/shared';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { decodeFields } from '../map/fields';
import { alignFrames } from '../map/WeatherController';
import type { WeatherLayerDef } from '../map/weatherCatalog';
import { useAppStore } from '../state/store';
import {
  fetchEarthquakes,
  fetchEventDetail,
  fetchFires,
  fetchLiveEvents,
  fetchMesoscale,
  fetchPlaces,
  fetchSpcOutlook,
  fetchStatus,
  fetchGfsHour,
  fetchGfsMeta,
  fetchReverseGeocode,
  fetchWeatherFrames,
} from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: (attempt) => Math.min(8000, 1000 * 2 ** attempt),
      refetchOnWindowFocus: true,
    },
  },
});

/** Live earthquakes for the current window. Refreshes every minute, matching the USGS feed cadence. */
export function useEarthquakes() {
  const liveWindow = useAppStore((s) => s.liveWindow);
  const minMagnitude = useAppStore((s) => s.minMagnitude);
  return useQuery({
    queryKey: ['events', 'earthquake', liveWindow, minMagnitude],
    queryFn: ({ signal }) => fetchEarthquakes(liveWindow, minMagnitude, signal),
    refetchInterval: 60_000,
    staleTime: 30_000,
    // Keep showing the previous window while the next one loads: no flash, no layout shift.
    placeholderData: keepPreviousData,
  });
}

export function useEarthquakeList(): EarthquakeEvent[] {
  const { data } = useEarthquakes();
  return useMemo(() => (data?.events ?? []).filter(isEarthquake), [data]);
}

/** Every non earthquake hazard (cyclones, alerts, fires, floods, volcanoes, storm reports). */
export function useLiveEvents() {
  const liveWindow = useAppStore((s) => s.liveWindow);
  return useQuery({
    queryKey: ['events', 'live', liveWindow],
    queryFn: ({ signal }) => fetchLiveEvents(liveWindow, signal),
    refetchInterval: 60_000,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

/** Earthquakes and everything else, as one list. */
export function useAllEvents(): HazardEvent[] {
  const quakes = useEarthquakeList();
  const { data } = useLiveEvents();
  return useMemo(() => [...quakes, ...(data?.events ?? [])], [quakes, data]);
}

export function useSelectedEvent(): HazardEvent | null {
  const id = useAppStore((s) => s.selectedId);
  const events = useAllEvents();
  const detail = useEventDetail(id?.startsWith('usgs:') ? id : null);
  return useMemo(() => {
    if (!id) return null;
    return events.find((e) => e.id === id) ?? detail.data?.event ?? null;
  }, [id, events, detail.data]);
}

/** Satellite fire detections: binned for the planet, raw for the region in view when zoomed in. */
export function useFires(enabled: boolean) {
  const view = useAppStore((s) => s.view);
  const bbox = view && view.height < 1_800_000 ? view.bbox : null;
  const key = bbox ? bbox.map((n) => n.toFixed(1)).join(',') : 'planet';
  return useQuery({
    queryKey: ['fires', key],
    queryFn: ({ signal }) => fetchFires(bbox, signal),
    enabled,
    refetchInterval: 15 * 60_000,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useSpcOutlook(enabled: boolean, day: 1 | 2 = 1) {
  return useQuery({
    queryKey: ['spc-outlook', day],
    queryFn: ({ signal }) => fetchSpcOutlook(day, signal),
    enabled,
    refetchInterval: 5 * 60_000,
    staleTime: 2 * 60_000,
  });
}

export function useMesoscale(enabled: boolean) {
  return useQuery({
    queryKey: ['mesoscale'],
    queryFn: ({ signal }) => fetchMesoscale(signal),
    enabled,
    refetchInterval: 3 * 60_000,
    staleTime: 60_000,
  });
}

export function usePlaces(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: ['places', query.toLowerCase()],
    queryFn: ({ signal }) => fetchPlaces(query, signal),
    enabled: query.length >= 2,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
}

export function useEventDetail(id: string | null) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: ({ signal }) => fetchEventDetail(id as string, signal),
    enabled: id != null,
    staleTime: 60_000,
  });
}

export function useSourceStatus() {
  return useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => fetchStatus(signal),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

/** Frames of a weather layer, every source lined up on one timeline. Refreshed every few minutes. */
export function useWeatherFrames(def: WeatherLayerDef | null) {
  return useQuery({
    queryKey: ['weather-frames', def?.id],
    enabled: def != null && def.kind === 'raster',
    refetchInterval: def?.timeline === 'daily' ? 30 * 60_000 : 3 * 60_000,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const layer = def!;
      const results = await Promise.allSettled(
        layer.sources.map((s) => fetchWeatherFrames(s.tile, layer.frames + 6, signal)),
      );
      const bySource: Record<string, Array<{ time: string; key: string }>> = {};
      layer.sources.forEach((s, i) => {
        const r = results[i];
        if (r?.status === 'fulfilled') bySource[s.tile] = r.value.frames;
      });
      return alignFrames(layer, bySource).slice(-layer.frames);
    },
  });
}

/** The newest GFS run and its forecast hours. */
export function useGfsMeta(enabled: boolean) {
  return useQuery({
    queryKey: ['gfs-meta'],
    queryFn: ({ signal }) => fetchGfsMeta(signal),
    enabled,
    refetchInterval: 15 * 60_000,
    staleTime: 10 * 60_000,
  });
}

/** Decoded GFS fields for one forecast hour of the current run. */
export function useGfsHour(run: string | undefined, hour: number | null) {
  return useQuery({
    queryKey: ['gfs', run, hour],
    queryFn: async ({ signal }) => decodeFields(await fetchGfsHour(hour!, signal)),
    enabled: run != null && hour != null,
    staleTime: Infinity,
    gcTime: 20 * 60_000,
    placeholderData: keepPreviousData,
  });
}

/**
 * The timeline of any weather layer: observed frames for imagery, forecast
 * hours for model fields. `key` is the tile key or the forecast hour.
 */
export function useLayerFrames(def: WeatherLayerDef | null): Array<{ time: string; key: string }> {
  const raster = useWeatherFrames(def?.kind === 'raster' ? def : null);
  const meta = useGfsMeta(def?.kind === 'field');
  return useMemo(() => {
    if (!def) return [];
    if (def.kind === 'raster')
      return (raster.data ?? []).map((f) => ({ time: f.time, key: f.time }));
    const m = meta.data;
    if (!m) return [];
    const run = Date.parse(m.run);
    return m.hours.map((h) => ({
      time: new Date(run + h * 3_600_000).toISOString(),
      key: String(h),
    }));
  }, [def, raster.data, meta.data]);
}

/** Where a timeline opens: the newest observation, or the forecast hour nearest to now. */
export function defaultFrame(
  frames: ReadonlyArray<{ time: string }>,
  def: WeatherLayerDef | null,
  now = Date.now(),
): number {
  if (!frames.length) return -1;
  if (def?.timeline !== 'forecast') return frames.length - 1;
  let best = 0;
  frames.forEach((f, i) => {
    if (Math.abs(Date.parse(f.time) - now) < Math.abs(Date.parse(frames[best]!.time) - now))
      best = i;
  });
  return best;
}

/** Where a point is, in words (nearest notable town, the sea it is over). Never changes, so cached for good. */
export function useReverseGeocode(lat: number | null, lon: number | null) {
  const key = lat == null || lon == null ? null : `${lat.toFixed(2)},${lon.toFixed(2)}`;
  return useQuery({
    queryKey: ['reverse', key],
    queryFn: ({ signal }) => fetchReverseGeocode(lat!, lon!, signal),
    enabled: key != null,
    staleTime: Infinity,
    gcTime: 60 * 60_000,
  });
}
