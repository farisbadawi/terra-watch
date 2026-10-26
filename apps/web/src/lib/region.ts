import zones from './zones.json';

export interface Region {
  lon: number;
  lat: number;
  zone: string | null;
}

const ZONES: Record<string, number[]> = zones;

/**
 * Approximates where the viewer is from their time zone alone: no permission
 * prompt, no network lookup, nothing leaves the browser. Good enough to frame
 * the opening shot on the right part of the world.
 */
export function regionFromTimeZone(
  zone: string | undefined = safeZone(),
  offsetMinutes = new Date().getTimezoneOffset(),
): Region {
  const [lat, lon] = (zone && ZONES[zone]) || [];
  if (lat != null && lon != null) return { lat, lon, zone: zone ?? null };
  // Unknown zone (UTC, Etc/GMT+3, ...): longitude from the UTC offset, a mid latitude.
  const offsetLon = Math.max(-180, Math.min(180, (-offsetMinutes / 60) * 15));
  return { lat: 25, lon: offsetLon, zone: zone ?? null };
}

/**
 * The opening shot: a `?at=lat,lon` deep link when present, otherwise the
 * viewer's region from their time zone.
 */
export function initialView(
  search = typeof location === 'undefined' ? '' : location.search,
): Region {
  const at = new URLSearchParams(search).get('at');
  const [lat, lon] = (at ?? '').split(',').map(Number);
  if (at && lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    return { lat, lon, zone: null };
  }
  return regionFromTimeZone();
}

function safeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
