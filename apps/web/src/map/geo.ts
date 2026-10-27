/**
 * Keeps a path continuous across the 180 degree meridian: each longitude is
 * shifted by whole turns to sit within 180 degrees of the previous one, so a
 * track from 176 E to 176 W is drawn 8 degrees long, not 352.
 */
export function unwrap(coords: number[][]): number[][] {
  const out: number[][] = [];
  let prev: number | null = null;
  for (const [lon = 0, lat = 0] of coords) {
    let x = lon;
    if (prev != null) while (x - prev > 180) x -= 360;
    if (prev != null) while (x - prev < -180) x += 360;
    out.push([x, lat]);
    prev = x;
  }
  return out;
}

export function unwrapGeometry(g: GeoJSON.Geometry): GeoJSON.Geometry {
  if (g.type === 'Polygon') return { ...g, coordinates: g.coordinates.map(unwrap) };
  if (g.type === 'MultiPolygon')
    return { ...g, coordinates: g.coordinates.map((p) => p.map(unwrap)) };
  return g;
}
