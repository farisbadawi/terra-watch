import { hazardEventSchema, isCyclone, isNaturalEvent } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import events from './fixtures/events.json';
import tcGeometry from './fixtures/tc-geometry.json';
import {
  normalizeGdacsFeature,
  parseCycloneGeometry,
  parseGdacsFeatures,
  parseTrackLabel,
  stormName,
} from './normalize';

describe('GDACS events (real sample)', () => {
  const features = parseGdacsFeatures(events);
  const normalized = features.map((f) => normalizeGdacsFeature(f)).filter((e) => e != null);

  it('drops GDACS earthquakes (USGS is the source of record) and validates the rest', () => {
    expect(features.some((f) => f.properties.eventtype === 'EQ')).toBe(true);
    expect(normalized.every((e) => e.hazardType !== 'earthquake')).toBe(true);
    for (const e of normalized) expect(() => hazardEventSchema.parse(e)).not.toThrow();
  });

  it('converts cyclone wind from km/h to knots and keeps the red alert', () => {
    const arnab = normalized.find((e) => e.title.endsWith('Arnab'));
    if (!arnab || !isCyclone(arnab)) throw new Error('expected cyclone');
    expect(arnab.details.windKt).toBe(100);
    expect(arnab.details.category).toBe(3);
    expect(arnab.details.gdacsAlert).toBe('red');
    expect(arnab.severity).toBe(4);
    expect(arnab.details.countries).toContain('India');
  });

  it('rates wildfires by burned area as well as the alert color', () => {
    const fire = normalized.find((e) => e.hazardType === 'wildfire');
    if (!fire || !isNaturalEvent(fire)) throw new Error('expected wildfire');
    expect(fire.magnitudeUnit).toBe('ha');
    // About 5,800 ha (14,000 acres) of a green alert fire is Moderate, not High.
    expect(fire.severity).toBe(2);
  });

  it('cleans up storm names', () => {
    expect(stormName('ARNAB-26', '')).toBe('Arnab');
    expect(stormName('IN-FA-26', '')).toBe('In-fa');
    expect(stormName(null, 'Tropical Cyclone VANCE-26')).toBe('Vance');
  });
});

describe('GDACS cyclone geometry', () => {
  it('splits the track into past and forecast around the advisory time', () => {
    const g = parseCycloneGeometry(tcGeometry);
    expect(g.pastTrack.length).toBe(4);
    expect(g.forecast.length).toBe(6);
    expect(g.pastTrack[0]?.time).toBe('2026-10-26T00:00:00.000Z');
    expect(g.forecast[0]?.stage).toBe('HU');
    expect(g.cone?.type).toBe('MultiPolygon');
  });

  it('parses track labels across a year boundary', () => {
    expect(parseTrackLabel('01/01 06:00 UTC', '2026-12-31T18:00:00.000Z')).toBe(
      '2027-01-01T06:00:00.000Z',
    );
    expect(parseTrackLabel('nonsense', '2026-12-31T18:00:00.000Z')).toBeNull();
  });
});
