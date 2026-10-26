import { describe, expect, it } from 'vitest';
import { buildIndex, fold, searchPlaces, type PlacesData } from './search';

const data: PlacesData = {
  countryNames: { FR: 'France', US: 'United States', BR: 'Brazil', GE: 'Georgia' },
  countries: [
    ['France', 'FR', 46.6, 2.4, 67_000_000, 12],
    ['Georgia', 'GE', 42.0, 43.5, 3_700_000, 4],
  ],
  cities: [
    ['Paris', 0, 'FR', 'Ile-de-France', 48.853, 2.349, 2_138_551],
    ['Paris', 0, 'US', 'Texas', 33.661, -95.556, 24_171],
    ['São Paulo', 'Sao Paulo', 'BR', 'Sao Paulo', -23.548, -46.636, 10_021_295],
    ['Atlanta', 0, 'US', 'Georgia', 33.749, -84.388, 498_715],
  ],
};
const index = buildIndex(data);

describe('place search', () => {
  it('folds accents and punctuation', () => {
    expect(fold('São Paulo!')).toBe('sao paulo');
  });

  it('ranks the bigger match first and supports "city, region"', () => {
    expect(searchPlaces(index, 'paris')[0]?.countryCode).toBe('FR');
    expect(searchPlaces(index, 'paris, tex')[0]?.admin1).toBe('Texas');
    expect(searchPlaces(index, 'sao')[0]?.name).toBe('São Paulo');
  });

  it('prefers a country over a region of the same name, and ignores tiny queries', () => {
    expect(searchPlaces(index, 'georgia')[0]?.kind).toBe('country');
    expect(searchPlaces(index, 'p')).toEqual([]);
  });
});
