import type { PlacesData } from './search';

export interface TownAhead {
  name: string;
  admin1: string | null;
  country: string;
  countryCode: string;
  population: number;
  /** Minutes after the storm's fix time until it reaches the town, at its current motion. */
  etaMin: number;
  /** How far the town sits off the projected center line, km. */
  offsetKm: number;
}

export interface PathQuery {
  lat: number;
  lon: number;
  /** Direction the storm is heading toward, degrees clockwise from north. */
  towardDeg: number;
  speedKt: number;
  /** How far ahead to look, in minutes. */
  minutes: number;
}

const KM_PER_DEG = 111.32;

/**
 * Towns ahead of a storm if it keeps its current motion: within a swath that
 * starts about 8 km wide on each side and widens as the projection grows less
 * certain (about 1 km more on each side for every 7 km ahead). Ordered by
 * arrival time. A rough guide: storms turn, speed up, and weaken.
 */
export function townsInPath(data: PlacesData, q: PathQuery, limit = 10): TownAhead[] {
  const speedKmh = q.speedKt * 1.852;
  if (!(speedKmh > 1)) return [];
  const reach = (speedKmh * q.minutes) / 60;
  const rad = (q.towardDeg * Math.PI) / 180;
  const ux = Math.sin(rad);
  const uy = Math.cos(rad);
  const cosLat = Math.cos((q.lat * Math.PI) / 180);
  const pad = (reach + 30) / KM_PER_DEG;
  const out: TownAhead[] = [];
  for (const [name, , cc, admin1, lat, lon, pop] of data.cities) {
    if (Math.abs(lat - q.lat) > pad || Math.abs(lon - q.lon) * cosLat > pad) continue;
    const x = (lon - q.lon) * KM_PER_DEG * cosLat;
    const y = (lat - q.lat) * KM_PER_DEG;
    const along = x * ux + y * uy;
    if (along < -2 || along > reach) continue;
    const offset = Math.abs(x * uy - y * ux);
    if (offset > 8 + Math.max(0, along) * 0.15) continue;
    out.push({
      name,
      admin1,
      country: data.countryNames[cc] ?? cc,
      countryCode: cc,
      population: pop,
      etaMin: Math.max(0, Math.round((Math.max(0, along) / speedKmh) * 60)),
      offsetKm: Math.round(offset * 10) / 10,
    });
  }
  return out.sort((a, b) => a.etaMin - b.etaMin || b.population - a.population).slice(0, limit);
}
