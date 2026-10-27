import type { ReverseGeocodeResponse } from '@terra/shared';
import type { PlacesData } from './search';

export interface MarineData {
  areas: Array<{ name: string; bbox: [number, number, number, number]; rings: number[][][] }>;
}

const R = 6371;
const rad = Math.PI / 180;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin((lon2 - lon1) * rad) * Math.cos(lat2 * rad);
  const x =
    Math.cos(lat1 * rad) * Math.sin(lat2 * rad) -
    Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lon2 - lon1) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

function inRing(ring: number[][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i]!;
    const [xj = 0, yj = 0] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The named sea or ocean at a point, smallest area first (seas win over oceans). */
export function seaAt(marine: MarineData, lat: number, lon: number): string | null {
  for (const area of marine.areas) {
    const [w, s, e, n] = area.bbox;
    if (lat < s || lat > n || lon < w || lon > e) continue;
    if (area.rings.some((ring) => inRing(ring, lon, lat))) return area.name;
  }
  return null;
}

/**
 * The town people would use to describe a point: among the places nearly as
 * close as the nearest one, the biggest, with seats of government preferred
 * (GeoNames sometimes gives a neighborhood a whole city's population).
 * Returns null beyond 3,000 km (the middle of an ocean).
 */
export function nearestPlace(
  data: PlacesData,
  lat: number,
  lon: number,
): ReverseGeocodeResponse['place'] {
  let best = Infinity;
  const near: Array<{ d: number; row: PlacesData['cities'][number] }> = [];
  for (const row of data.cities) {
    // Cheap prefilter: skip anything clearly farther than the best so far.
    if (Math.abs(row[4] - lat) * 111 > Math.max(best * 1.6, best + 40)) continue;
    const d = distanceKm(lat, lon, row[4], row[5]);
    if (d < best) best = d;
    near.push({ d, row });
  }
  if (!Number.isFinite(best) || best > 3000) return null;
  const reach = Math.max(best * 1.6, best + 40);
  let pick: (typeof near)[number] | null = null;
  // Population, a small bonus for seats of government, and a penalty for being farther than the nearest.
  const score = (c: (typeof near)[number]) =>
    Math.log10(Math.max(1, c.row[6])) +
    0.25 * (c.row[7] ?? 0) -
    2 * Math.log10(Math.max(1, c.d) / Math.max(1, best));
  for (const c of near) if (c.d <= reach && (!pick || score(c) > score(pick))) pick = c;
  if (!pick) return null;
  const [name, , cc, admin1, plat, plon] = pick.row;
  return {
    name,
    admin1,
    country: data.countryNames[cc] ?? cc,
    countryCode: cc,
    distanceKm: Math.round(pick.d),
    bearingDeg: Math.round(bearingDeg(plat, plon, lat, lon)),
  };
}
