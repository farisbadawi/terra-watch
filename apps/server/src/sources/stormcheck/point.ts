import {
  SPC_CATEGORIES,
  type AreaGeometry,
  type OutlookFeature,
  type PointOutlook,
  type SpcCategory,
  type SpcOutlookResponse,
} from '@terra/shared';
import { haversineKm } from '../../lib/geo';

type Ring = number[][];

const KM_PER_DEG = 111.32;
const rad = (d: number) => (d * Math.PI) / 180;

const polygons = (g: AreaGeometry): Ring[][] =>
  g.type === 'Polygon' ? [g.coordinates] : g.coordinates;

/**
 * Point in area. Crossings are counted over every ring of a polygon, so a
 * hole counts as outside. SPC "nolyr" bands have holes where the next level
 * up sits, which is what makes "the highest band at a point" well defined.
 */
export function inArea(geometry: AreaGeometry, lon: number, lat: number): boolean {
  return polygons(geometry).some((rings) => {
    let inside = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi = 0, yi = 0] = ring[i]!;
        const [xj = 0, yj = 0] = ring[j]!;
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
    }
    return inside;
  });
}

/** Shortest distance from a point to an area's outline, km (0 inside). Planar around the point. */
export function distanceToAreaKm(geometry: AreaGeometry, lon: number, lat: number): number {
  if (inArea(geometry, lon, lat)) return 0;
  const kx = KM_PER_DEG * Math.cos(rad(lat));
  let best = Infinity;
  for (const rings of polygons(geometry)) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [ax = 0, ay = 0] = ring[i - 1]!;
        const [bx = 0, by = 0] = ring[i]!;
        const x1 = (ax - lon) * kx;
        const y1 = (ay - lat) * KM_PER_DEG;
        const dx = (bx - ax) * kx;
        const dy = (by - ay) * KM_PER_DEG;
        const len = dx * dx + dy * dy;
        const t = len > 0 ? Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / len)) : 0;
        best = Math.min(best, Math.hypot(x1 + t * dx, y1 + t * dy));
      }
    }
  }
  return best;
}

/** Initial great circle bearing from `a` to `b`, degrees clockwise from north. */
export function bearingDeg(a: readonly [number, number], b: readonly [number, number]): number {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x =
    Math.cos(rad(lat1)) * Math.sin(rad(lat2)) -
    Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

/** The lower 48 and nearby waters, where SPC outlooks apply. NWS coverage is decided by the NWS. */
export const inSpcDomain = (lat: number, lon: number) =>
  lat >= 24 && lat <= 50 && lon >= -125.5 && lon <= -66.5;

/** The highest ranked feature containing the point, by `rank` (null ranks are ignored). */
function highest(
  features: readonly OutlookFeature[],
  lon: number,
  lat: number,
  rank: (label: string) => number | null,
): number | null {
  let best: number | null = null;
  for (const f of features) {
    const r = rank(f.label);
    if (r == null || (best != null && r <= best)) continue;
    if (inArea(f.geometry, lon, lat)) best = r;
  }
  return best;
}

const categoryRank = (label: string) => {
  const i = SPC_CATEGORIES.indexOf(label as SpcCategory);
  return i === -1 ? null : i;
};
/** "0.15" is 15 percent. */
const percent = (label: string) =>
  /^0?\.\d+$/.test(label) ? Math.round(Number(label) * 100) : null;
const cigLevel = (label: string) => (/^CIG(\d)$/.exec(label) ? Number(label.slice(3)) : null);

/** What one outlook day says at a point. */
export function outlookAtPoint(o: SpcOutlookResponse, lon: number, lat: number): PointOutlook {
  const cat = highest(o.categorical, lon, lat, categoryRank);
  const cig = (features: readonly OutlookFeature[]) => highest(features, lon, lat, cigLevel) ?? 0;
  return {
    day: o.day,
    ok: true,
    issued: o.issued,
    valid: o.valid,
    expires: o.expires,
    forecaster: o.forecaster,
    category: cat == null ? null : SPC_CATEGORIES[cat]!,
    tornado: highest(o.tornado, lon, lat, percent),
    wind: highest(o.wind, lon, lat, percent),
    hail: highest(o.hail, lon, lat, percent),
    severe: highest(o.severe, lon, lat, percent),
    cig: {
      tornado: cig(o.cig.tornado),
      wind: cig(o.cig.wind),
      hail: cig(o.cig.hail),
      severe: cig(o.cig.severe),
    },
    stale: o.stale,
  };
}

/** An outlook day that could not be fetched. */
export const missingOutlook = (day: number): PointOutlook => ({
  day,
  ok: false,
  issued: null,
  valid: null,
  expires: null,
  forecaster: null,
  category: null,
  tornado: null,
  wind: null,
  hail: null,
  severe: null,
  cig: { tornado: 0, wind: 0, hail: 0, severe: 0 },
  stale: false,
});

export interface StormFix {
  lat: number;
  lon: number;
  /** When the storm was at lat, lon (ms since the epoch). */
  time: number;
  towardDeg: number;
  speedKt: number;
}

export interface Approach {
  /** Where the storm is now if it kept its motion since the fix. */
  lat: number;
  lon: number;
  distanceKm: number;
  /** From the place to the storm. */
  bearingDeg: number;
  /** Minutes until it reaches the place, or null when it is not heading there (or too far out). */
  etaMin: number | null;
  /** How far its center line passes from the place, km, when it is heading there. */
  passKm: number | null;
}

/** Slower than this a storm is treated as stationary: no arrival time is given. */
const MIN_SPEED_KT = 3;

/**
 * Where a warned storm is and whether it is heading for a place, if it keeps
 * the motion in its warning. The storm is first moved from its position fix
 * to now; the place then counts as ahead of it when it lies inside a swath
 * that starts about 8 km wide on each side and widens about 1 km for every
 * 7 km ahead, the same swath as the towns in a storm's path (geonames/path.ts).
 * Arrival times past `maxMinutes` are not given: storms turn, speed up,
 * split, and weaken, and the warning's motion says nothing about that.
 */
export function approach(
  fix: StormFix,
  place: { lat: number; lon: number },
  now: number,
  maxMinutes = 180,
): Approach {
  const speedKmh = fix.speedKt * 1.852;
  const traveled = speedKmh * Math.max(0, (now - fix.time) / 3_600_000);
  const ux = Math.sin(rad(fix.towardDeg));
  const uy = Math.cos(rad(fix.towardDeg));
  const cosLat = Math.cos(rad(fix.lat));
  const lat = fix.lat + (uy * traveled) / KM_PER_DEG;
  const lon = fix.lon + (ux * traveled) / (KM_PER_DEG * cosLat);

  // The place in km east (x) and north (y) of the storm, along and across its motion.
  const x = (place.lon - lon) * KM_PER_DEG * Math.cos(rad((lat + place.lat) / 2));
  const y = (place.lat - lat) * KM_PER_DEG;
  const along = x * ux + y * uy;
  const across = Math.abs(x * uy - y * ux);
  const ahead =
    fix.speedKt >= MIN_SPEED_KT && along > -2 && across <= 8 + Math.max(0, along) * 0.15;
  const eta = ahead ? (Math.max(0, along) / speedKmh) * 60 : null;
  const inReach = eta != null && eta <= maxMinutes;

  return {
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    distanceKm: Math.round(haversineKm([place.lon, place.lat], [lon, lat]) * 10) / 10,
    bearingDeg: bearingDeg([place.lon, place.lat], [lon, lat]),
    etaMin: inReach ? Math.round(eta) : null,
    passKm: inReach ? Math.round(across * 10) / 10 : null,
  };
}
