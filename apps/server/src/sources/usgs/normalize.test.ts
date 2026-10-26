import { earthquakeEventSchema } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import detailFixture from './fixtures/detail-us6000u43g.json';
import feedFixture from './fixtures/feed-sample.json';
import { normalizeDetail, normalizeFeature, normalizeFeed, wrapLongitude } from './normalize';
import type { UsgsFeature } from './schema';

const feature = (
  overrides: Partial<UsgsFeature['properties']> = {},
  coordinates: [number, number, number | null] = [-122.4, 37.8, 8.2],
): UsgsFeature => ({
  type: 'Feature',
  id: 'nc12345',
  geometry: { type: 'Point', coordinates },
  properties: {
    mag: 4.23,
    place: '10 km NE of Somewhere, CA',
    time: Date.UTC(2026, 9, 26, 12, 0, 0),
    updated: Date.UTC(2026, 9, 26, 12, 5, 0),
    tz: null,
    url: 'https://earthquake.usgs.gov/earthquakes/eventpage/nc12345',
    detail: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail/nc12345.geojson',
    felt: 12,
    cdi: 3.4,
    mmi: null,
    alert: null,
    status: 'automatic',
    tsunami: 0,
    sig: 280,
    net: 'nc',
    code: '12345',
    types: ',dyfi,origin,phase-data,',
    nst: 41,
    dmin: 0.0123,
    rms: 0.11,
    gap: 54,
    magType: 'md',
    type: 'earthquake',
    ...overrides,
  },
});

describe('normalizeFeed (real USGS sample)', () => {
  const { events, skipped } = normalizeFeed(feedFixture);

  it('keeps every earthquake and every result matches the shared schema', () => {
    expect(skipped).toBe(0);
    expect(events).toHaveLength(feedFixture.features.length);
    for (const event of events) expect(() => earthquakeEventSchema.parse(event)).not.toThrow();
  });

  it('sorts newest first', () => {
    const times = events.map((e) => e.startTime);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('maps PAGER orange on the M7.0 Tibet quake to Extreme', () => {
    const tibet = events.find((e) => e.sourceEventId === 'us6000u43g');
    expect(tibet).toBeDefined();
    expect(tibet?.severity).toBe(4);
    expect(tibet?.details.alert).toBe('orange');
    expect(tibet?.details.mmi).toBe(8.2);
    expect(tibet?.magnitudeUnit).toBe('mww');
  });

  it('carries the USGS tsunami flag through as a boolean', () => {
    const flagged = events.filter((e) => e.details.tsunamiFlag);
    expect(flagged.length).toBeGreaterThan(0);
  });

  it('skips non earthquake events and malformed features', () => {
    const blast = feature({ type: 'quarry blast' });
    const result = normalizeFeed({
      type: 'FeatureCollection',
      metadata: {},
      features: [blast, { nope: true }, feature()],
    });
    expect(result.events).toHaveLength(1);
    expect(result.skipped).toBe(2);
  });

  it('rejects a payload that is not a feature collection', () => {
    expect(() => normalizeFeed({ hello: 'world' })).toThrow();
  });
});

describe('normalizeFeature edge cases', () => {
  it('builds ids, times, geometry, and rounded details', () => {
    const event = normalizeFeature(feature());
    expect(event.id).toBe('usgs:nc12345');
    expect(event.startTime).toBe('2026-10-26T12:00:00.000Z');
    expect(event.geometry).toEqual({ type: 'Point', coordinates: [-122.4, 37.8] });
    expect(event.anchor).toEqual([-122.4, 37.8]);
    expect(event.magnitude).toBe(4.23);
    expect(event.severity).toBe(1);
    expect(event.details.depthKm).toBe(8.2);
    expect(event.details.products).toEqual(['dyfi', 'origin', 'phase-data']);
    expect(event.details.minDistanceDeg).toBe(0.012);
  });

  it('handles a missing magnitude, place, and depth', () => {
    const event = normalizeFeature(
      feature({ mag: null, place: null, magType: null }, [10.5, -3.25, null]),
    );
    expect(event.magnitude).toBeNull();
    expect(event.severity).toBe(0);
    expect(event.title).toBe('Earthquake at 3.25°S, 10.50°E');
    expect(event.magnitudeUnit).toBe('M');
    expect(event.details.depthKm).toBe(0);
  });

  it('wraps longitudes past the antimeridian', () => {
    expect(wrapLongitude(181)).toBe(-179);
    expect(wrapLongitude(-181)).toBe(179);
    expect(normalizeFeature(feature({}, [180.5, 51, 30])).anchor[0]).toBeCloseTo(-179.5);
  });

  it('ignores unknown alert values and capitalizes places', () => {
    const event = normalizeFeature(
      feature({ alert: 'pending', place: 'central Mid-Atlantic Ridge' }),
    );
    expect(event.details.alert).toBeNull();
    expect(event.title).toBe('Central Mid-Atlantic Ridge');
  });

  it('keeps negative depths for events above sea level', () => {
    expect(normalizeFeature(feature({}, [-155.3, 19.4, -1.2])).details.depthKm).toBe(-1.2);
  });
});

describe('normalizeDetail', () => {
  const { event, extras } = normalizeDetail(detailFixture);

  it('normalizes the base event like the feed does', () => {
    expect(event.id).toBe('usgs:us6000u43g');
    expect(event.severity).toBe(4);
  });

  it('extracts location uncertainty and the focal mechanism', () => {
    expect(extras.horizontalErrorKm).toBe(7);
    expect(extras.depthErrorKm).toBe(1.8);
    expect(extras.magnitudeError).toBe(0.04);
    expect(extras.focalMechanism).toEqual({ strike: 175.16, dip: 56.56, rake: -118.74 });
  });

  it('links to the products that exist', () => {
    expect(extras.shakemapUrl).toBe(
      'https://earthquake.usgs.gov/earthquakes/eventpage/us6000u43g/shakemap',
    );
    expect(extras.pagerUrl).toMatch(/\/pager$/);
    expect(extras.dyfiUrl).toMatch(/\/dyfi$/);
  });

  it('turns the USGS key points into plain text with no dashes or markup', () => {
    expect(extras.keyPoints.length).toBeGreaterThan(0);
    for (const point of extras.keyPoints) {
      expect(point).not.toMatch(/[<>\u2013\u2014]/);
    }
  });
});
