import type { HazardEvent } from '@terra/shared';
import { useMemo } from 'react';
import { useAllEvents } from '../../data/queries';
import { distanceKm } from '../../map/radar';

/** How far each kind of storm counts as nearby: cyclones are big and travel far. */
const RADIUS_KM: Partial<Record<HazardEvent['hazardType'], number>> = {
  'tropical-cyclone': 1500,
  'severe-storm': 400,
  tornado: 300,
  flood: 300,
  snow: 300,
};

export interface NearbyLive {
  event: HazardEvent;
  distanceKm: number;
  bearingDeg: number;
}

function bearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r);
  const x =
    Math.cos(lat1 * r) * Math.sin(lat2 * r) -
    Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r);
  return (((Math.atan2(y, x) / r) % 360) + 360) % 360;
}

/** Storm events from the app's own live feeds (GDACS, EONET, NHC) near a place, nearest first. */
export function useNearbyLive(lat: number, lon: number): NearbyLive[] {
  const events = useAllEvents();
  return useMemo(
    () =>
      events
        .filter((e) => e.source !== 'nws' && RADIUS_KM[e.hazardType] != null)
        .map((e) => ({
          event: e,
          distanceKm: distanceKm(lat, lon, e.anchor[1], e.anchor[0]),
          bearingDeg: bearing(lat, lon, e.anchor[1], e.anchor[0]),
        }))
        .filter((n) => n.distanceKm <= RADIUS_KM[n.event.hazardType]!)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 4),
    [events, lat, lon],
  );
}
