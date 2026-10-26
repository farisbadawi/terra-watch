import type { HazardEvent } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { chipFor, digest, digestSentence, formatMeasure, heading, ktToKmh } from './hazardFormat';
import { trackMotion } from './hazardFormat';

const base = {
  source: 'usgs' as const,
  sourceEventId: 'x',
  endTime: null,
  updatedTime: null,
  geometry: { type: 'Point' as const, coordinates: [0, 0] as [number, number] },
  anchor: [0, 0] as [number, number],
  magnitude: null,
  magnitudeUnit: null,
  sourceUrl: 'https://example.com/',
};
const NOW = Date.parse('2026-10-26T20:00:00Z');

const quake = (id: string, m: number, severity: 0 | 1 | 2 | 3 | 4): HazardEvent => ({
  ...base,
  id,
  title: 'Somewhere',
  hazardType: 'earthquake',
  startTime: '2026-10-26T18:00:00.000Z',
  severity,
  magnitude: m,
  magnitudeUnit: 'mww',
  details: {
    kind: 'earthquake',
    depthKm: 10,
    place: '10 km N of Town',
    magType: 'mww',
    felt: null,
    cdi: null,
    mmi: null,
    alert: null,
    tsunamiFlag: false,
    significance: 500,
    reviewStatus: 'reviewed',
    network: 'us',
    stationCount: null,
    azimuthalGapDeg: null,
    rmsSec: null,
    minDistanceDeg: null,
    products: [],
    timezoneOffsetMin: null,
  },
});

const hurricane: HazardEvent = {
  ...base,
  id: 'nhc:al1',
  source: 'nhc',
  title: 'Hurricane Example',
  hazardType: 'tropical-cyclone',
  startTime: '2026-10-25T00:00:00.000Z',
  severity: 4,
  details: {
    kind: 'cyclone',
    name: 'Example',
    basin: 'AL',
    classification: 'HU',
    classLabel: 'Hurricane',
    category: 4,
    windKt: 120,
    gustKt: null,
    pressureMb: 940,
    movement: { dirDeg: 275, speedKt: 10 },
    advisory: null,
    pastTrack: [],
    forecast: [],
    cone: null,
    gdacsAlert: null,
    countries: [],
    agency: 'NHC',
  },
};

describe('hazard formatting', () => {
  it('makes compact chips per hazard', () => {
    expect(chipFor(quake('a', 6.42, 3)).text).toBe('6.4');
    expect(chipFor(hurricane)).toMatchObject({ text: 'C4', label: 'Category 4' });
  });

  it('converts units and headings', () => {
    expect(ktToKmh(100)).toBe(185);
    expect(heading(275)).toBe('west');
    expect(formatMeasure(5827, 'ha')).toBe('5,827 ha');
  });

  it('writes digest sentences in plain language', () => {
    expect(digestSentence(hurricane, NOW)).toBe(
      'Hurricane Example has category 4 winds and is moving west.',
    );
    expect(digestSentence(quake('a', 6.42, 3), NOW)).toBe(
      'A magnitude 6.4 earthquake struck 10 km N of Town 2 hr ago.',
    );
  });

  it('picks the most significant event per hazard group, skipping minor ones', () => {
    const picked = digest(
      [quake('small', 4.1, 1), quake('big', 7.1, 4), quake('mid', 6.1, 3), hurricane],
      3,
      NOW,
    );
    expect(picked.map((e) => e.id)).toEqual(['nhc:al1', 'big']);
  });
});

describe('trackMotion', () => {
  it('derives heading and speed from the last two fixes', () => {
    // One degree of latitude north in 6 hours is 60 nautical miles, so 10 kt due north.
    const m = trackMotion([
      { time: '2026-10-26T00:00:00Z', lon: 85, lat: 15 },
      { time: '2026-10-26T06:00:00Z', lon: 85, lat: 16 },
    ]);
    expect(m?.dirDeg).toBe(0);
    expect(m?.speedKt).toBeCloseTo(10, 0);
  });
  it('heads west for a decreasing longitude', () => {
    const m = trackMotion([
      { time: '2026-10-26T00:00:00Z', lon: 86, lat: 16 },
      { time: '2026-10-26T12:00:00Z', lon: 85, lat: 16 },
    ]);
    expect(m!.dirDeg).toBeGreaterThan(265);
    expect(m!.dirDeg).toBeLessThan(275);
  });
  it('returns null without enough time between fixes', () => {
    expect(trackMotion([{ time: '2026-10-26T00:00:00Z', lon: 1, lat: 1 }])).toBeNull();
    expect(
      trackMotion([
        { time: '2026-10-26T00:00:00Z', lon: 1, lat: 1 },
        { time: '2026-10-26T00:10:00Z', lon: 1.1, lat: 1 },
      ]),
    ).toBeNull();
  });
});
