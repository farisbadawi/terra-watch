import { describe, expect, it } from 'vitest';
import { nearestSite, rangeRings, siteLayerDef, sitesNear, type RadarSite } from './radar';
import { weatherLayer } from './weatherCatalog';

const SITES: RadarSite[] = [
  { id: 'ktlx', name: 'Oklahoma City', lat: 35.333, lon: -97.278 },
  { id: 'kinx', name: 'Tulsa', lat: 36.175, lon: -95.564 },
  { id: 'khgx', name: 'Houston', lat: 29.472, lon: -95.079 },
];

describe('radar sites', () => {
  it('orders radars by distance and picks the nearest that can see the point', () => {
    expect(sitesNear(SITES, 35.33, -97.49, 2).map((s) => s.id)).toEqual(['ktlx', 'kinx']);
    expect(nearestSite(SITES, 35.33, -97.49)?.id).toBe('ktlx');
    // The middle of the Atlantic is outside the network.
    expect(nearestSite(SITES, 30, -40)).toBeNull();
  });

  it('draws closed range rings at the right distance', () => {
    const ring = rangeRings(SITES[0]!, [100]).features[0]!.geometry as GeoJSON.LineString;
    const [lon, lat] = ring.coordinates[0]!;
    // Due north first: 100 km is about 0.9 degrees of latitude.
    expect(lat! - 35.333).toBeCloseTo(0.9, 1);
    expect(lon).toBeCloseTo(-97.278, 3);
    expect(ring.coordinates.at(-1)![1]).toBeCloseTo(lat!, 6);
  });

  it('binds a storm radar layer to one site', () => {
    const def = siteLayerDef(weatherLayer('storm-velocity')!, SITES[0]!);
    expect(def.sources.map((s) => s.tile)).toEqual(['nexrad-ktlx-bvel']);
    expect(def.sources[0]!.bounds![1]).toBeLessThan(35.333);
  });
});
