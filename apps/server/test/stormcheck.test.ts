import { readFileSync } from 'node:fs';
import {
  gfsPointResponseSchema,
  spcOutlookResponseSchema,
  stormCheckResponseSchema,
} from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { decodeGrib2 } from '../src/sources/gfs/decoder';
import { upstream } from './upstream';

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });
/** Five minutes after the October 28 recordings: a Tornado Watch over Minneapolis, a warning in New Mexico. */
const NOW = Date.parse('2026-10-28T23:05:00Z');

const fx = (name: string) =>
  readFileSync(new URL(`../src/sources/stormcheck/fixtures/${name}`, import.meta.url), 'utf8');
const EMPTY = '{"type":"FeatureCollection","features":[]}';

/**
 * The October 28 recordings on top of the shared fake upstream: point alerts
 * by place, the storm warnings, the outlooks for Days 1 to 3, and the MDs.
 */
function recorded({ down = null as RegExp | null, points = {} as Record<string, string> } = {}) {
  const base = upstream(down);
  const calls: string[] = [];
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (down?.test(url)) throw new Error('connect ECONNREFUSED');
    const point = /alerts\/active\?status=actual&point=(-?[\d.]+),(-?[\d.]+)$/.exec(url);
    if (point) {
      const body = points[`${Number(point[1])},${Number(point[2])}`];
      return body === 'outside'
        ? new Response(fx('point-outside.json'), { status: 400 })
        : new Response(body ?? EMPTY);
    }
    if (/alerts\/active\?status=actual&event=/.test(url))
      return new Response(fx('1028-nws-storm-alerts.json'));
    if (/spc_mcd\.geojson/.test(url)) return new Response(fx('1028-mcd.json'));
    const outlook = /day(\d)otlk_(\w+)\.nolyr/.exec(url);
    if (outlook) {
      try {
        return new Response(fx(`1028-day${outlook[1]}otlk_${outlook[2]}.json`));
      } catch {
        return new Response('not found', { status: 404 });
      }
    }
    return base(url, init);
  };
  return { fetch, calls };
}

const setup = (fake = recorded(), now = NOW) =>
  buildApp({ env, fetch: fake.fetch, now: () => now, logger: false });

const MINNEAPOLIS = '44.98,-93.27';

describe('GET /api/stormcheck', () => {
  it('reads the outlooks, the watch, and the discussions for a US place', async () => {
    const fake = recorded({ points: { [MINNEAPOLIS]: fx('1028-point-minneapolis.json') } });
    const res = await (await setup(fake)).inject('/api/stormcheck?lat=44.98&lon=-93.27');
    expect(res.statusCode).toBe(200);
    const body = stormCheckResponseSchema.parse(res.json());

    expect(body.coverage).toEqual({ nws: true, spc: true });
    expect(body.outlooks.map((o) => [o.day, o.ok, o.category])).toEqual([
      [1, true, 'SLGT'],
      [2, true, null],
      [3, true, null],
    ]);
    expect(body.outlooks[0]).toMatchObject({ tornado: 5, hail: 15, cig: { tornado: 1 } });
    expect(body.alerts.map((a) => [a.event, a.tier])).toEqual([['Tornado Watch', 'watch']]);
    // MD 2415 (Tornado Watch 698) covers the Twin Cities; the expired ones are gone.
    expect(body.discussions[0]).toMatchObject({ number: 2415, inside: true, distanceKm: 0 });
    expect(body.discussions.every((d) => Date.parse(d.expires) > NOW)).toBe(true);
    // The only warned storm is in New Mexico, far outside the radius.
    expect(body.storms).toEqual([]);
    expect(body.sources).toEqual([
      { id: 'nws', ok: true, stale: false },
      { id: 'spc', ok: true, stale: false },
      { id: 'iem', ok: true, stale: false },
    ]);
    expect(res.headers['cache-control']).toBe('public, max-age=30');
  });

  it('lists a warned storm heading for a place, with its arrival time', async () => {
    // About 20 km southeast of the New Mexico storm, on its track, outside the warned area.
    const res = await (await setup()).inject('/api/stormcheck?lat=33.152&lon=-105.132');
    const body = stormCheckResponseSchema.parse(res.json());
    expect(body.alerts).toEqual([]);
    const [storm] = body.storms;
    expect(storm).toMatchObject({
      event: 'Severe Thunderstorm Warning',
      areaDesc: 'Lincoln, NM',
      maxHailIn: 1,
      maxWindMph: 60,
      motion: { towardDeg: 140, speedKt: 5 },
      etaMin: 123,
      bearingDeg: 320,
      fixAgeMin: 7,
    });
    expect(storm!.distanceKm).toBeCloseTo(18.9, 0);
    expect(storm!.warnedAreaKm).toBeGreaterThan(0);
  });

  it('does not list a warning that already covers the place as a storm nearby', async () => {
    const fake = recorded({ points: { '33.29,-105.27': fx('1028-point-lincoln-nm.json') } });
    const body = stormCheckResponseSchema.parse(
      (await (await setup(fake)).inject('/api/stormcheck?lat=33.29&lon=-105.27')).json(),
    );
    expect(body.alerts.map((a) => a.event)).toEqual(['Severe Thunderstorm Warning']);
    expect(body.storms).toEqual([]);
  });

  it('says so outside the US and asks SPC nothing', async () => {
    const fake = recorded({ points: { '48.85,2.35': 'outside' } });
    const res = await (await setup(fake)).inject('/api/stormcheck?lat=48.85&lon=2.35');
    const body = stormCheckResponseSchema.parse(res.json());
    expect(body).toMatchObject({
      coverage: { nws: false, spc: false },
      outlooks: [],
      alerts: [],
      discussions: [],
      storms: [],
      sources: [{ id: 'nws', ok: true, stale: false }],
    });
    expect(fake.calls.some((u) => u.includes('spc.noaa.gov'))).toBe(false);
  });

  it('covers Alaska with NWS alerts but no SPC outlook', async () => {
    const body = stormCheckResponseSchema.parse(
      (await (await setup()).inject('/api/stormcheck?lat=61.2&lon=-149.9')).json(),
    );
    expect(body.coverage).toEqual({ nws: true, spc: false });
    expect(body.outlooks).toEqual([]);
  });

  it('flags the NWS as unavailable instead of claiming there are no alerts', async () => {
    const fake = recorded({ down: /api\.weather\.gov/ });
    const body = stormCheckResponseSchema.parse(
      (await (await setup(fake)).inject('/api/stormcheck?lat=44.98&lon=-93.27')).json(),
    );
    expect(body.coverage).toEqual({ nws: true, spc: true });
    expect(body.sources[0]).toEqual({ id: 'nws', ok: false, stale: false });
    expect(body.outlooks[0]!.category).toBe('SLGT');
  });

  it('caches the point alerts for a minute', async () => {
    const fake = recorded();
    const app = await setup(fake);
    await app.inject('/api/stormcheck?lat=44.98&lon=-93.27');
    await app.inject('/api/stormcheck?lat=44.98&lon=-93.27');
    expect(fake.calls.filter((u) => u.includes('point=')).length).toBe(1);
  });

  it('validates the point', async () => {
    const app = await setup();
    for (const q of ['', '?lat=44', '?lat=91&lon=0', '?lat=0&lon=181', '?lat=a&lon=b'])
      expect((await app.inject(`/api/stormcheck${q}`)).statusCode, q).toBe(400);
  });
});

describe('GET /api/outlooks/spc?day=3', () => {
  it('serves Day 3 with its any severe probability', async () => {
    const res = await (await setup()).inject('/api/outlooks/spc?day=3');
    expect(res.statusCode).toBe(200);
    const body = spcOutlookResponseSchema.parse(res.json());
    expect(body.day).toBe(3);
    expect(body.categorical.map((f) => f.label)).toEqual(['TSTM']);
    expect(body.severe).toEqual([]);
    expect((await (await setup()).inject('/api/outlooks/spc?day=4')).statusCode).toBe(400);
  });
});

describe('GET /api/weather/gfs/point', () => {
  const tmp = decodeGrib2(
    new Uint8Array(
      readFileSync(
        new URL('../src/sources/gfs/fixtures/2026102618-f000-tmp.grib2', import.meta.url),
      ),
    ),
  ).values;
  // Minneapolis sits between grid rows 45 and 46 (45 N, 44 N) and columns 266 and 267.
  const bilinear = (lat: number, lon: number) => {
    const r = 90 - lat;
    const c = lon < 0 ? lon + 360 : lon;
    const r0 = Math.floor(r);
    const c0 = Math.floor(c);
    const at = (rr: number, cc: number) => tmp[rr * 360 + cc]!;
    const fr = r - r0;
    const fc = c - c0;
    const top = at(r0, c0) * (1 - fc) + at(r0, c0 + 1) * fc;
    const bottom = at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c0 + 1) * fc;
    return top * (1 - fr) + bottom * fr - 273.15;
  };

  it('samples all 17 hours of the run at the point', async () => {
    const fake = recorded();
    const app = await setup(fake, Date.parse('2026-10-26T21:30:00Z'));
    const res = await app.inject('/api/weather/gfs/point?lat=44.98&lon=-93.27');
    expect(res.statusCode).toBe(200);
    const body = gfsPointResponseSchema.parse(res.json());
    expect(body.run).toBe('2026-10-26T18:00:00.000Z');
    expect(body.gridDeg).toBe(1);
    expect(body.points.map((p) => p.hour)).toEqual(Array.from({ length: 17 }, (_, i) => i * 3));
    expect(body.points[1]!.valid).toBe('2026-10-26T21:00:00.000Z');
    // The recorded upstream serves the same analysis fields for every hour.
    for (const p of body.points) expect(p.tempC).toBeCloseTo(bilinear(44.98, -93.27), 1);
    expect(body.points.every((p) => p.precipMmH >= 0 && p.windMs >= 0)).toBe(true);

    // A second place reuses the decoded hours: no new requests to AWS.
    const count = fake.calls.length;
    const other = await app.inject('/api/weather/gfs/point?lat=35.3&lon=-97.6');
    expect(other.statusCode).toBe(200);
    expect(fake.calls.length).toBe(count);
    expect(gfsPointResponseSchema.parse(other.json()).points[0]!.tempC).toBeCloseTo(
      bilinear(35.3, -97.6),
      1,
    );
  });

  it('validates the point and answers 502 when the model cannot be reached', async () => {
    const app = await setup(recorded(), Date.parse('2026-10-26T21:30:00Z'));
    for (const q of ['', '?lat=95&lon=0', '?lat=0&lon=-200'])
      expect((await app.inject(`/api/weather/gfs/point${q}`)).statusCode, q).toBe(400);
    const down = await setup(recorded({ down: /amazonaws/ }), Date.parse('2026-10-26T21:30:00Z'));
    expect((await down.inject('/api/weather/gfs/point?lat=1&lon=1')).statusCode).toBe(502);
  });
});
