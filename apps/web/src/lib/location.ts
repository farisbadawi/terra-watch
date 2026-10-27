import type { ReverseGeocodeResponse } from '@terra/shared';

const DIRECTIONS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
];

/** Eight point compass word for a bearing in degrees. */
export const directionWord = (deg: number) =>
  DIRECTIONS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!;

/** "Houston, Texas" in the US (where states are how people say it), "Jeju City, South Korea" elsewhere. */
export function placeName(p: NonNullable<ReverseGeocodeResponse['place']>): string {
  const region = p.countryCode === 'US' && p.admin1 ? p.admin1 : p.country;
  return region && region !== p.name ? `${p.name}, ${region}` : p.name;
}

const km = (d: number) =>
  `${(d >= 100 ? Math.round(d / 10) * 10 : Math.round(d)).toLocaleString('en-US')} km`;

/**
 * A location in words: the sea it is over (if any) and its distance and
 * direction from the nearest notable town. Beyond 1,500 km only the sea is
 * named, since "3,000 km from Honolulu" helps nobody.
 */
export function describeLocation(r: ReverseGeocodeResponse, opts: { overWater?: string } = {}) {
  const p = r.place;
  const water = r.water ? `${opts.overWater ?? 'In the'} ${r.water}` : null;
  let nearby: string | null = null;
  if (p && p.distanceKm <= 10) nearby = `In ${placeName(p)}`;
  else if (p && p.distanceKm <= 1500)
    nearby = `${km(p.distanceKm)} ${directionWord(p.bearingDeg)} of ${placeName(p)}`;
  return { water, nearby };
}

/** "31.20° N, 127.40° E". */
export function coordinates(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
}
