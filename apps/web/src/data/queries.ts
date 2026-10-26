import type { EarthquakeEvent } from '@terra/shared';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAppStore } from '../state/store';
import { fetchEarthquakes, fetchEventDetail, fetchStatus } from './api';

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
  return useMemo(
    () => (data?.events ?? []).filter((e): e is EarthquakeEvent => e.hazardType === 'earthquake'),
    [data],
  );
}

export function useSelectedEvent(): EarthquakeEvent | null {
  const id = useAppStore((s) => s.selectedId);
  const events = useEarthquakeList();
  const detail = useEventDetail(id);
  return useMemo(() => {
    if (!id) return null;
    const fromList = events.find((e) => e.id === id);
    if (fromList) return fromList;
    const fromDetail = detail.data?.event;
    return fromDetail?.hazardType === 'earthquake' ? fromDetail : null;
  }, [id, events, detail.data]);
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
