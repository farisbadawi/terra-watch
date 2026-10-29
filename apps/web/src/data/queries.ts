import {
  isEarthquake,
  type EarthquakeEvent,
  type EventsResponse,
  type HazardEvent,
  type LiveEventsResponse,
} from '@terra/shared';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { decodeFields } from '../map/fields';
import { alignFrames } from '../map/WeatherController';
import { siteLayerDef, type RadarSite } from '../map/radar';
import { weatherLayer, type WeatherLayerDef } from '../map/weatherCatalog';
import { useAppStore } from '../state/store';
import { readSnapshot, writeSnapshot } from './snapshot';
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
  fetchPath,
  fetchRadarSites,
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
    queryFn: async ({ signal }) => {
      const data = await fetchEarthquakes(liveWindow, minMagnitude, signal);
      writeSnapshot(`quakes:${liveWindow}:${minMagnitude}`, data);
      return data;
    },
    // Paint the last thing this browser saw at once, then refresh straight away.
    initialData: () => readSnapshot<EventsResponse>(`quakes:${liveWindow}:${minMagnitude}`)?.data,
    // Counted as stale, so it is refetched at once while it shows.
    initialDataUpdatedAt: 0,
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
    queryFn: async ({ signal }) => {
      const data = await fetchLiveEvents(liveWindow, signal);
      writeSnapshot(`live:${liveWindow}`, data);
      return data;
    },
    initialData: () => readSnapshot<LiveEventsResponse>(`live:${liveWindow}`)?.data,
    // Counted as stale, so it is refetched at once while it shows.
    initialDataUpdatedAt: 0,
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
    queryKey: ['weather-frames', def?.id, def?.sources.map((s) => s.tile).join(',')],
    enabled: def != null && def.kind === 'raster' && def.sources.length > 0,
    refetchInterval: def?.timeline === 'daily' ? 30 * 60_000 : 3 * 60_000,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const layer = def!;
      const step = layer.frameStep ?? 1;
      const tiles = layer.sources.map((s) => s.tile);
      const results = await Promise.allSettled(
        tiles.map((t) => fetchWeatherFrames(t, layer.frames * step + 6, signal)),
      );
      const bySource: Record<string, Array<{ time: string; key: string }>> = {};
      tiles.forEach((t, i) => {
        const r = results[i];
        if (r?.status === 'fulfilled') bySource[t] = r.value.frames;
      });
      const aligned = alignFrames(layer, bySource);
      // Every Nth frame counted back from the newest, so the loop always ends on now.
      return aligned.filter((_, i) => (aligned.length - 1 - i) % step === 0).slice(-layer.frames);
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

/** Towns in a storm's path, if it keeps its motion. */
export function useStormPath(
  q: { lat: number; lon: number; toward: number; speedKt: number; minutes: number } | null,
) {
  return useQuery({
    queryKey: [
      'path',
      q &&
        `${q.lat.toFixed(3)},${q.lon.toFixed(3)},${Math.round(q.toward)},${Math.round(q.speedKt)},${q.minutes}`,
    ],
    queryFn: ({ signal }) => fetchPath(q!, signal),
    enabled: q != null,
    staleTime: 5 * 60_000,
  });
}

export const radarSitesQuery = {
  queryKey: ['radar-sites'],
  queryFn: ({ signal }: { signal?: AbortSignal }) => fetchRadarSites(signal).then((r) => r.sites),
  staleTime: Infinity,
};

/** The NWS radar network (changes rarely, loaded once). */
export function useRadarSites(enabled = true) {
  return useQuery({ ...radarSitesQuery, enabled });
}

/**
 * The weather layer on the map, ready to draw: storm radar layers are bound
 * to the chosen radar here (null until one is chosen).
 */
export function useActiveWeather(): {
  base: WeatherLayerDef | null;
  def: WeatherLayerDef | null;
  site: RadarSite | null;
} {
  const base = weatherLayer(useAppStore((s) => s.weather));
  const siteId = useAppStore((s) => s.radarSite);
  const sites = useRadarSites(base?.site != null).data;
  return useMemo(() => {
    if (!base?.site) return { base, def: base, site: null };
    const site = sites?.find((s) => s.id === siteId) ?? null;
    return { base, def: site ? siteLayerDef(base, site) : null, site };
  }, [base, sites, siteId]);
}
