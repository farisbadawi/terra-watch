import { describe, expect, it } from 'vitest';
import { coordinates, describeLocation, directionWord } from './location';

const place = (
  name: string,
  cc: string,
  admin1: string,
  country: string,
  distanceKm: number,
  bearingDeg: number,
) => ({
  name,
  admin1,
  country,
  countryCode: cc,
  distanceKm,
  bearingDeg,
});

describe('location in words', () => {
  it('names the sea and the nearest city for a storm at sea', () => {
    const d = describeLocation(
      {
        lat: 31.2,
        lon: 127.4,
        place: place('Jeju City', 'KR', 'Jeju-do', 'South Korea', 264, 158),
        water: 'East China Sea',
      },
      { overWater: 'Over the' },
    );
    expect(d).toEqual({
      water: 'Over the East China Sea',
      nearby: '260 km south of Jeju City, South Korea',
    });
  });

  it('uses the state for US places and says "in" when the point is in town', () => {
    const d = describeLocation({
      lat: 29.76,
      lon: -95.37,
      place: place('Houston', 'US', 'Texas', 'United States', 3, 10),
      water: null,
    });
    expect(d).toEqual({ water: null, nearby: 'In Houston, Texas' });
  });

  it('drops a far away town in the open ocean', () => {
    const d = describeLocation({
      lat: 0,
      lon: -140,
      place: place('Honolulu', 'US', 'Hawaii', 'United States', 3061, 138),
      water: 'South Pacific Ocean',
    });
    expect(d).toEqual({ water: 'In the South Pacific Ocean', nearby: null });
  });

  it('formats compass words and coordinates', () => {
    expect(directionWord(263)).toBe('west');
    expect(directionWord(-10)).toBe('north');
    expect(coordinates(-33.9, 151.2)).toBe('33.90° S, 151.20° E');
  });
});
