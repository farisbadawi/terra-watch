import { hazardEventSchema } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import cone from './fixtures/ep2-forecast-cone.json';
import forecastPoints from './fixtures/ep2-forecast-points.json';
import pastPoints from './fixtures/ep2-past-points.json';
import current from './fixtures/current-storms.json';
import mapserver from './fixtures/mapserver.json';
import {
  classLabel,
  layerIds,
  normalizeNhcStorm,
  parseCurrentStorms,
  parseDtg,
  parseValidTime,
} from './normalize';

describe('NHC storms (real sample: Vance and Olana)', () => {
  const storms = parseCurrentStorms(current);

  it('reads every active storm', () => {
    expect(storms.map((s) => s.name)).toEqual(['Vance', 'Olana']);
  });

  it('builds a full cyclone with past track, forecast, and cone', () => {
    const vance = normalizeNhcStorm(storms[0]!, { forecastPoints, cone, pastPoints });
    expect(() => hazardEventSchema.parse(vance)).not.toThrow();
    expect(vance.title).toBe('Tropical Storm Vance');
    expect(vance.details.windKt).toBe(55);
    expect(vance.details.category).toBe(0);
    expect(vance.details.forecast).toHaveLength(7);
    expect(vance.details.forecast[0]?.time).toBe('2026-10-26T18:00:00.000Z');
    expect(vance.details.forecast.at(-1)?.stage).toBe('STD');
    expect(vance.details.pastTrack.length).toBe(33);
    expect(vance.details.cone).not.toBeNull();
    // 6 mph forward speed is about 5.2 knots.
    expect(vance.details.movement).toEqual({ dirDeg: 280, speedKt: 5.2 });
    expect(vance.severity).toBe(2);
  });

  it('still produces a storm when the GIS layers are unavailable', () => {
    const olana = normalizeNhcStorm(storms[1]!);
    expect(olana.title).toBe('Tropical Depression Olana');
    expect(olana.details.forecast).toEqual([]);
    expect(olana.severity).toBe(1);
  });

  it('resolves ArcGIS layer ids by name per storm bin', () => {
    expect(layerIds(mapserver, 'EP2')).toEqual({
      'Forecast Points': 162,
      'Forecast Cone': 164,
      'Past Points': 167,
    });
    expect(layerIds(mapserver, 'ZZ9')).toEqual({});
  });
});

describe('NHC time formats', () => {
  it('parses valid times and rolls into the next month', () => {
    expect(parseValidTime('27/0600', '2026-10-26T21:00:00.000Z')).toBe('2026-10-27T06:00:00.000Z');
    expect(parseValidTime('01/1200', '2026-10-30T21:00:00.000Z')).toBe('2026-11-01T12:00:00.000Z');
    expect(parseValidTime('01/1200', '2026-12-31T21:00:00.000Z')).toBe('2027-01-01T12:00:00.000Z');
  });

  it('parses date time groups', () => {
    expect(parseDtg(2026101818)).toBe('2026-10-18T18:00:00.000Z');
    expect(parseDtg('bad')).toBeNull();
  });

  it('labels classifications', () => {
    expect(classLabel('hu')).toBe('Hurricane');
    expect(classLabel('XX')).toBe('Tropical Cyclone');
  });
});
