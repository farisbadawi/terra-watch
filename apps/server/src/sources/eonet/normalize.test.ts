import { hazardEventSchema, isCyclone, isNaturalEvent } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/events.json';
import { cycloneLabel, normalizeEonet } from './normalize';

describe('normalizeEonet (real sample)', () => {
  const { events } = normalizeEonet(fixture);

  it('produces valid shared events for every category it keeps', () => {
    expect(events.length).toBeGreaterThan(5);
    for (const e of events) expect(() => hazardEventSchema.parse(e)).not.toThrow();
  });

  it('turns named tropical systems into cyclones with a wind track in knots', () => {
    const arnab = events.find((e) => e.title.includes('Arnab'));
    expect(arnab?.hazardType).toBe('tropical-cyclone');
    if (!arnab || !isCyclone(arnab)) throw new Error('expected cyclone');
    expect(arnab.details.name).toBe('Arnab');
    expect(arnab.details.pastTrack.length).toBeGreaterThan(1);
    expect(arnab.details.windKt).toBe(80);
    expect(arnab.details.category).toBe(1);
  });

  it('keeps wildfires and ice as natural events with their history', () => {
    const fire = events.find((e) => e.hazardType === 'wildfire');
    expect(fire && isNaturalEvent(fire)).toBe(true);
    const ice = events.find((e) => e.hazardType === 'sea-lake-ice');
    expect(ice?.severity).toBe(0);
  });

  it('skips categories that other sources own', () => {
    const quake = {
      id: 'EONET_1',
      title: 'Earthquake',
      categories: [{ id: 'earthquakes', title: 'Earthquakes' }],
      sources: [],
      geometry: [{ date: '2026-10-26T00:00:00Z', type: 'Point', coordinates: [0, 0] }],
    };
    expect(normalizeEonet({ events: [quake] }).events).toHaveLength(0);
  });
});

describe('cycloneLabel', () => {
  it('names storms by basin and strength', () => {
    expect(cycloneLabel(30, -60)).toBe('Tropical depression');
    expect(cycloneLabel(50, 140)).toBe('Tropical storm');
    expect(cycloneLabel(90, -60)).toBe('Hurricane');
    expect(cycloneLabel(90, 140)).toBe('Typhoon');
    expect(cycloneLabel(140, 140)).toBe('Super typhoon');
    expect(cycloneLabel(90, 87)).toBe('Cyclone');
  });
});
