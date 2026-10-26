import type { EarthquakeEvent } from '@terra/shared';
import { useMemo } from 'react';
import { useEarthquakeList } from '../../data/queries';
import { useAppStore } from '../../state/store';

export function useSortedEvents(): EarthquakeEvent[] {
  const events = useEarthquakeList();
  const sortBy = useAppStore((s) => s.sortBy);
  return useMemo(() => {
    if (sortBy === 'time') return events;
    return [...events].sort(
      (a, b) => (b.magnitude ?? -9) - (a.magnitude ?? -9) || b.startTime.localeCompare(a.startTime),
    );
  }, [events, sortBy]);
}

export interface Summary {
  count: number;
  largest: EarthquakeEvent | null;
  strongCount: number;
  lastHour: number;
}

export function summarize(events: readonly EarthquakeEvent[], now = Date.now()): Summary {
  let largest: EarthquakeEvent | null = null;
  let strongCount = 0;
  let lastHour = 0;
  for (const e of events) {
    if (!largest || (e.magnitude ?? -9) > (largest.magnitude ?? -9)) largest = e;
    if ((e.magnitude ?? 0) >= 5) strongCount++;
    if (now - Date.parse(e.startTime) < 3_600_000) lastHour++;
  }
  return { count: events.length, largest, strongCount, lastHour };
}
