import { describe, expect, it } from 'vitest';
import { townsInPath } from './path';
import type { PlacesData } from './search';

const data: PlacesData = {
  countryNames: { US: 'United States' },
  countries: [],
  cities: [
    // Roughly east of the storm at 35.3 N, 97.6 W, one degree of longitude is about 91 km here.
    ['Ahead Near', 0, 'US', 'Oklahoma', 35.3, -97.4, 20_000],
    ['Ahead Far', 0, 'US', 'Oklahoma', 35.32, -97.05, 8_000],
    ['Behind', 0, 'US', 'Oklahoma', 35.3, -97.9, 50_000],
    ['Off Track', 0, 'US', 'Oklahoma', 35.7, -97.3, 60_000],
  ],
};

describe('towns in a storm path', () => {
  it('lists towns ahead in arrival order and skips the ones behind or off to the side', () => {
    // Heading due east at 30 kt (about 56 km/h) for an hour.
    const towns = townsInPath(data, {
      lat: 35.3,
      lon: -97.6,
      towardDeg: 90,
      speedKt: 30,
      minutes: 60,
    });
    expect(towns.map((t) => t.name)).toEqual(['Ahead Near', 'Ahead Far']);
    // About 18 km at 56 km/h.
    expect(towns[0]!.etaMin).toBeGreaterThan(15);
    expect(towns[0]!.etaMin).toBeLessThan(25);
  });

  it('returns nothing for a nearly stationary storm', () => {
    expect(
      townsInPath(data, { lat: 35.3, lon: -97.6, towardDeg: 90, speedKt: 0, minutes: 60 }),
    ).toEqual([]);
  });
});
