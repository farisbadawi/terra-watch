import type { AreaGeometry } from '@terra/shared';

type Ring = number[][];

const EARTH_RADIUS_KM = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: readonly [number, number], b: readonly [number, number]): number {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function rings(geometry: AreaGeometry): Ring[] {
  return geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
}

/** Center of the bounding box of the outer rings. Good enough for markers and camera targets. */
export function areaAnchor(geometry: AreaGeometry): [number, number] {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const outers =
    geometry.type === 'Polygon'
      ? [geometry.coordinates[0] ?? []]
      : geometry.coordinates.map((p) => p[0] ?? []);
  for (const ring of outers) {
    for (const [lon = 0, lat = 0] of ring) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }
  if (!Number.isFinite(minLon)) return [0, 0];
  return [round((minLon + maxLon) / 2, 4), round((minLat + maxLat) / 2, 4)];
}

export const round = (n: number, digits: number) => Number(n.toFixed(digits));

function perpendicularDistance(p: number[], a: number[], b: number[]): number {
  const [px = 0, py = 0] = p;
  const [ax = 0, ay = 0] = a;
  const [bx = 0, by = 0] = b;
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Ramer-Douglas-Peucker line simplification, iterative to avoid deep recursion on big rings. */
export function simplifyLine(points: Ring, tolerance: number): Ring {
  if (points.length <= 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let maxDist = 0;
    let index = -1;
    for (let i = start + 1; i < end; i++) {
      const d = perpendicularDistance(points[i]!, points[start]!, points[end]!);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (index !== -1 && maxDist > tolerance) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplifies and rounds every ring, dropping rings that collapse below a triangle. */
export function simplifyArea(geometry: AreaGeometry, tolerance = 0.005, digits = 4): AreaGeometry {
  const fix = (ring: Ring): Ring | null => {
    const s = simplifyLine(ring, tolerance).map(([x = 0, y = 0]) => [
      round(x, digits),
      round(y, digits),
    ]);
    return s.length >= 4 ? s : null;
  };
  if (geometry.type === 'Polygon') {
    const r = geometry.coordinates.map(fix).filter((x): x is Ring => x != null);
    return { type: 'Polygon', coordinates: r as [number, number][][] };
  }
  const polys = geometry.coordinates
    .map((poly) => poly.map(fix).filter((x): x is Ring => x != null))
    .filter((poly) => poly.length > 0);
  return { type: 'MultiPolygon', coordinates: polys as [number, number][][][] };
}

/** Merges polygons and multipolygons into one MultiPolygon. */
export function mergeAreas(geometries: AreaGeometry[]): AreaGeometry | null {
  const polys = geometries.flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates));
  if (polys.length === 0) return null;
  return { type: 'MultiPolygon', coordinates: polys };
}

export const ringCount = (g: AreaGeometry) => rings(g).length;

/** Accepts any GeoJSON geometry and returns it as an area, or null for points and lines. */
export function asArea(geometry: unknown): AreaGeometry | null {
  const g = geometry as { type?: string; coordinates?: unknown; geometries?: unknown[] } | null;
  if (!g) return null;
  if (g.type === 'Polygon' || g.type === 'MultiPolygon') return g as AreaGeometry;
  if (g.type === 'GeometryCollection' && Array.isArray(g.geometries)) {
    return mergeAreas(g.geometries.map(asArea).filter((x): x is AreaGeometry => x != null));
  }
  return null;
}
