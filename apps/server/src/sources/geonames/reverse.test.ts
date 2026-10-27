import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nearestPlace, seaAt, type MarineData } from './reverse';
import type { PlacesData } from './search';

const places = JSON.parse(
  readFileSync(new URL('../../../data/places.json', import.meta.url), 'utf8'),
) as PlacesData;
const marine = JSON.parse(
  readFileSync(new URL('../../../data/marine.json', import.meta.url), 'utf8'),
) as MarineData;

describe('reverse geocoding', () => {
  it('describes a storm at sea from the nearest notable city', () => {
    const p = nearestPlace(places, 31.2, 127.4)!;
    // Jeju City is the closest city of any size, about 265 km to the north northwest.
    expect(p.name).toBe('Jeju City');
    expect(p.distanceKm).toBeGreaterThan(220);
    expect(p.distanceKm).toBeLessThan(300);
    expect(p.bearingDeg).toBeGreaterThan(120);
    expect(p.bearingDeg).toBeLessThan(180);
    expect(seaAt(marine, 31.2, 127.4)).toBe('East China Sea');
  });

  it('prefers the real city over a neighborhood GeoNames gives a city sized population', () => {
    expect(nearestPlace(places, 16, 85.8)!.name).toBe('Visakhapatnam');
  });

  it('finds the town for a point inside it, and no sea on land', () => {
    const p = nearestPlace(places, 29.76, -95.37)!;
    expect(p.name).toBe('Houston');
    expect(p.admin1).toBe('Texas');
    expect(p.distanceKm).toBeLessThan(5);
    expect(seaAt(marine, 29.76, -95.37)).toBeNull();
  });

  it('names a sea before the ocean around it', () => {
    expect(seaAt(marine, 15, -75)).toBe('Caribbean Sea');
    expect(seaAt(marine, 30, -40)).toBe('North Atlantic Ocean');
  });
});
