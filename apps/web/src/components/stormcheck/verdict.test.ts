import type { NearbyStorm, PointAlert, PointOutlook, StormCheckResponse } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { chances, dayPart, ladder, minutes, outlookDayName, verdict } from './verdict';

const NOW = Date.parse('2026-10-28T20:00:00Z');

const outlook = (day: number, over: Partial<PointOutlook> = {}): PointOutlook => ({
  day,
  ok: true,
  issued: '2026-10-28T19:30:00.000Z',
  valid: new Date(Date.parse('2026-10-28T12:00:00Z') + (day - 1) * 86_400_000).toISOString(),
  expires: new Date(Date.parse('2026-10-29T12:00:00Z') + (day - 1) * 86_400_000).toISOString(),
  forecaster: 'Wendt',
  category: null,
  tornado: null,
  wind: null,
  hail: null,
  severe: null,
  cig: { tornado: 0, wind: 0, hail: 0, severe: 0 },
  stale: false,
  ...over,
});

const alert = (event: string, over: Partial<PointAlert> = {}): PointAlert => ({
  id: `nws:${event}`,
  event,
  tier: event.endsWith('Watch') ? 'watch' : event.endsWith('Warning') ? 'warning' : 'advisory',
  headline: null,
  description: '',
  instruction: null,
  areaDesc: 'Hennepin, MN',
  sender: 'NWS Twin Cities/Chanhassen MN',
  onset: '2026-10-28T19:00:00.000Z',
  ends: '2026-10-29T02:00:00.000Z',
  nwsSeverity: 'Severe',
  certainty: 'Likely',
  urgency: 'Immediate',
  tornadoDetection: null,
  damageThreat: null,
  pds: false,
  emergency: false,
  maxHailIn: null,
  maxWindMph: null,
  motion: null,
  vtec: null,
  ...over,
});

const storm = (over: Partial<NearbyStorm> = {}): NearbyStorm => ({
  id: 'nws:storm',
  event: 'Severe Thunderstorm Warning',
  areaDesc: 'Wright, MN',
  ends: '2026-10-28T21:00:00.000Z',
  tornadoDetection: null,
  damageThreat: null,
  pds: false,
  emergency: false,
  maxHailIn: 1,
  maxWindMph: 60,
  position: { lat: 45, lon: -93.6 },
  distanceKm: 26,
  bearingDeg: 225,
  warnedAreaKm: 4,
  motion: { towardDeg: 45, speedKt: 26 },
  etaMin: 34,
  passKm: 2,
  fixAgeMin: 5,
  ...over,
});

const check = (over: Partial<StormCheckResponse> = {}): StormCheckResponse => ({
  lat: 44.98,
  lon: -93.27,
  coverage: { nws: true, spc: true },
  outlooks: [outlook(1), outlook(2), outlook(3)],
  alerts: [],
  discussions: [],
  storms: [],
  sources: [
    { id: 'nws', ok: true, stale: false },
    { id: 'spc', ok: true, stale: false },
  ],
  checkedAt: '2026-10-28T20:00:00.000Z',
  ...over,
});

describe('storm check verdict', () => {
  it('is calm and says why when nothing is forecast', () => {
    const v = verdict(check(), { now: NOW });
    expect(v.tone).toBe('calm');
    expect(v.title).toBe('No storms expected today');
    expect(v.detail).toMatch(/no thunderstorms here through Friday/);
  });

  it('reads the Day 1 outlook in SPC words, with its chances', () => {
    const v = verdict(
      check({
        outlooks: [outlook(1, { category: 'SLGT', tornado: 5, hail: 15 }), outlook(2), outlook(3)],
      }),
      { now: NOW },
    );
    expect(v.tone).toBe('watch');
    expect(v.title).toBe('Scattered severe storms possible today: slight risk');
    expect(v.detail).toBe(
      'SPC gives a 5% chance of a tornado and 15% of large hail within 25 miles. Keep a way to get warnings today.',
    );
    const tstm = verdict(check({ outlooks: [outlook(1, { category: 'TSTM' })] }), { now: NOW });
    expect(tstm.title).toBe('Thunderstorms possible today, not expected to be severe');
    expect(tstm.tone).toBe('info');
  });

  it('looks ahead to Day 2 and 3 when today is quiet', () => {
    const v = verdict(
      check({
        outlooks: [outlook(1), outlook(2, { category: 'MRGL' }), outlook(3, { category: 'ENH' })],
      }),
      { now: NOW },
    );
    expect(v.title).toBe('Quiet today, severe storms possible Friday');
    expect(v.detail).toMatch(/enhanced risk here for Friday \(level 3 of 5\)/);
  });

  it('puts warnings above everything, and says what to do', () => {
    const tornado = verdict(
      check({
        alerts: [
          alert('Tornado Watch'),
          alert('Tornado Warning', { tornadoDetection: 'OBSERVED' }),
        ],
        outlooks: [outlook(1, { category: 'MDT' })],
      }),
      { now: NOW },
    );
    expect(tornado.tone).toBe('danger');
    expect(tornado.title).toBe('A tornado warning covers this place: take shelter now');
    expect(tornado.detail).toMatch(/^A tornado has been seen\. Go to a basement/);
    expect(tornado.alert?.event).toBe('Tornado Warning');

    const emergency = verdict(check({ alerts: [alert('Tornado Warning', { emergency: true })] }), {
      now: NOW,
    });
    expect(emergency.title).toBe('A tornado emergency covers this place: take shelter now');

    const svr = verdict(
      check({ alerts: [alert('Severe Thunderstorm Warning', { maxWindMph: 60, maxHailIn: 1 })] }),
      { now: NOW },
    );
    expect(svr.tone).toBe('act');
    expect(svr.title).toBe('A severe thunderstorm warning covers this place: go indoors now');
    expect(svr.detail).toMatch(/^Gusts to 60 mph and hail up to 1 inch\. Stay inside/);
  });

  it('ignores alerts that are not about storms', () => {
    const v = verdict(check({ alerts: [alert('Frost Advisory'), alert('Red Flag Warning')] }), {
      now: NOW,
    });
    expect(v.tone).toBe('calm');
  });

  it('ranks an approaching warned storm above a watch, and a watch above the outlook', () => {
    const base = { alerts: [alert('Tornado Watch')], outlooks: [outlook(1, { category: 'ENH' })] };
    const coming = verdict(check({ ...base, storms: [storm()] }), { now: NOW });
    expect(coming.title).toBe('A severe storm is heading this way, about 34 min out');
    expect(coming.detail).toMatch(/26 km to the southwest, moving northeast at 30 mph/);

    const watch = verdict(check(base), { now: NOW });
    expect(watch.tone).toBe('watch');
    expect(watch.title).toMatch(/^A tornado watch covers this place until /);

    // Farther out than an hour, the watch still leads.
    const far = verdict(check({ ...base, storms: [storm({ etaMin: 95 })] }), { now: NOW });
    expect(far.title).toMatch(/^A tornado watch/);
  });

  it('says when a watch that has not started yet begins', () => {
    const v = verdict(
      check({
        alerts: [
          alert('Flood Watch', {
            onset: '2026-10-30T13:00:00.000Z',
            ends: '2026-10-31T01:00:00.000Z',
          }),
        ],
      }),
      { now: NOW },
    );
    expect(v.tone).toBe('watch');
    expect(v.title).toMatch(/^A flood watch for this place begins \w{3} /);
  });

  it('never says all clear when the NWS could not be reached', () => {
    const v = verdict(check({ sources: [{ id: 'nws', ok: false, stale: false }] }), { now: NOW });
    expect(v.title).toBe('Warnings could not be checked right now');
  });

  it('sends people outside the US to their own weather service', () => {
    const outside = check({
      coverage: { nws: false, spc: false },
      outlooks: [],
      lat: 48.85,
      lon: 2.35,
    });
    expect(verdict(outside, { now: NOW, service: 'Météo-France', country: 'France' }).title).toBe(
      'Storm warnings here come from Météo-France',
    );
    expect(verdict(outside, { now: NOW, country: 'Chile' }).title).toBe(
      "Storm warnings here come from Chile's national weather service",
    );
    const near = verdict(outside, {
      now: NOW,
      country: 'Japan',
      nearbyLive: [{ title: 'Typhoon Kai', distanceKm: 320.4, cyclone: true }],
    });
    expect(near.tone).toBe('watch');
    expect(near.detail).toMatch(/^Typhoon Kai is 320 km away/);
  });
});

describe('the ladder', () => {
  it('lights the rungs that are active, in the order forecasters work', () => {
    const rungs = ladder(
      check({
        outlooks: [outlook(1, { category: 'SLGT' }), outlook(2), outlook(3)],
        alerts: [alert('Tornado Watch')],
        storms: [storm()],
      }),
    );
    expect(rungs.map((r) => [r.id, r.lit, r.status])).toEqual([
      ['days', true, 'Slight risk today'],
      ['hours', true, 'Tornado Watch'],
      ['minutes', true, 'Storm 34 min away'],
    ]);
  });

  it('stays dark when nothing is in effect, and says where nobody covers', () => {
    expect(ladder(check()).map((r) => r.lit)).toEqual([false, false, false]);
    const outside = ladder(check({ coverage: { nws: false, spc: false }, outlooks: [] }));
    expect(outside.map((r) => [r.covered, r.status])).toEqual([
      [false, 'Not covered here'],
      [false, 'Not covered here'],
      [false, 'Not covered here'],
    ]);
  });
});

describe('words', () => {
  it('names SPC days by their UTC date and parts of the day by solar time', () => {
    expect(outlookDayName('2026-10-29T12:00:00+00:00')).toBe('Thursday');
    // The 01 UTC Day 1 still belongs to the day before.
    expect(outlookDayName('2026-10-29T01:00:00+00:00')).toBe('Wednesday');
    expect(dayPart(Date.parse('2026-10-28T20:00:00Z'), -93)).toBe('today');
    expect(dayPart(Date.parse('2026-10-29T02:00:00Z'), -93)).toBe('tonight');
  });

  it('formats time spans and chances', () => {
    expect(minutes(0)).toBe('now');
    expect(minutes(34)).toBe('about 34 min');
    expect(minutes(123)).toBe('about 2 hr');
    expect(minutes(135)).toBe('about 2 hr 15 min');
    expect(chances(outlook(3, { severe: 15 }))).toBe(
      'a 15% chance of any severe weather within 25 miles',
    );
    expect(chances(outlook(1))).toBeNull();
  });
});
