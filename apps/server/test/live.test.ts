import { readFileSync } from 'node:fs';
import {
  firesResponseSchema,
  isAlert,
  isCyclone,
  liveEventsResponseSchema,
  mesoscaleResponseSchema,
  spcOutlookResponseSchema,
  statusResponseSchema,
} from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';

const fx = (p: string) => readFileSync(new URL(`../src/sources/${p}`, import.meta.url), 'utf8');
const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });

/** Serves recorded upstream payloads by URL. `down` makes chosen hosts fail. */
function upstream(down: RegExp | null = null) {
  const routes: Array<[RegExp, () => string]> = [
    [/eonet\.gsfc\.nasa\.gov/, () => fx('eonet/fixtures/events.json')],
    [/gdacsapi\/api\/events/, () => fx('gdacs/fixtures/events.json')],
    [/gdacsapi\/api\/polygons/, () => fx('gdacs/fixtures/tc-geometry.json')],
    [/CurrentStorms\.json/, () => fx('nhc/fixtures/current-storms.json')],
    [/MapServer\?f=json/, () => fx('nhc/fixtures/mapserver.json')],
    [/MapServer\/162\/query/, () => fx('nhc/fixtures/ep2-forecast-points.json')],
    [/MapServer\/164\/query/, () => fx('nhc/fixtures/ep2-forecast-cone.json')],
    [/MapServer\/167\/query/, () => fx('nhc/fixtures/ep2-past-points.json')],
    [/MapServer\/\d+\/query/, () => '{"features":[]}'],
    [/api\.weather\.gov\/alerts/, () => fx('nws/fixtures/alerts.json')],
    [/api\.weather\.gov\/zones/, () => fx('nws/fixtures/zone-NMC003.json')],
    [/climo\/reports\/\d+_rpts\.csv/, () => fx('spc/fixtures/reports-260518.csv')],
    [/day1otlk_(\w+)\.nolyr/, () => '{"features":[]}'],
    [/spc_mcd\.geojson/, () => fx('spc/fixtures/mcd.json')],
    [/firms\.modaps/, () => fx('firms/fixtures/viirs-24h.csv')],
  ];
  return async (url: string) => {
    if (down?.test(url)) throw new Error('connect ECONNREFUSED');
    const outlook = /day1otlk_(\w+)\.nolyr/.exec(url);
    if (outlook) return new Response(fx(`spc/fixtures/day1otlk_${outlook[1]}.json`));
    const hit = routes.find(([re]) => re.test(url));
    return hit ? new Response(hit[1]()) : new Response('not found', { status: 404 });
  };
}

const NOW = Date.parse('2026-10-26T21:30:00Z');
const setup = (down: RegExp | null = null) =>
  buildApp({ env, fetch: upstream(down), now: () => NOW, logger: false });

describe('GET /api/events/live', () => {
  it('merges every source into valid, de-duplicated events', async () => {
    const app = await setup();
    const res = await app.inject('/api/events/live?window=week');
    expect(res.statusCode).toBe(200);
    const body = liveEventsResponseSchema.parse(res.json());
    expect(body.meta.sources.every((s) => s.ok)).toBe(true);

    const cyclones = body.events.filter(isCyclone);
    const names = cyclones.map((c) => c.details.name.toLowerCase());
    // Vance comes from NHC only, even though GDACS and EONET also list it.
    expect(names.filter((n) => n === 'vance')).toHaveLength(1);
    expect(cyclones.find((c) => c.details.name === 'Vance')?.source).toBe('nhc');
    // Arnab is outside NHC basins, so GDACS supplies it with its track and cone.
    const arnab = cyclones.find((c) => c.details.name === 'Arnab');
    expect(arnab?.source).toBe('gdacs');
    expect(arnab?.details.forecast.length).toBeGreaterThan(0);

    expect(body.events.some((e) => isAlert(e) && e.details.event === 'Tornado Warning')).toBe(true);
    expect(body.events.some((e) => e.source === 'spc')).toBe(true);
    // Sorted by severity first.
    const sev = body.events.map((e) => e.severity);
    expect([...sev].sort((a, b) => b - a)).toEqual(sev);
  });

  it('keeps serving the other sources when one agency is down', async () => {
    const app = await setup(/gdacs\.org/);
    const body = liveEventsResponseSchema.parse(
      (await app.inject('/api/events/live?window=day')).json(),
    );
    expect(body.meta.sources.find((s) => s.id === 'gdacs')?.ok).toBe(false);
    expect(body.meta.sources.find((s) => s.id === 'nhc')?.ok).toBe(true);
    expect(body.events.length).toBeGreaterThan(0);
    const status = statusResponseSchema.parse((await app.inject('/api/status')).json());
    expect(status.sources.find((s) => s.id === 'gdacs')?.state).toBe('down');
  });

  it('rejects an unknown window', async () => {
    const app = await setup();
    expect((await app.inject('/api/events/live?window=decade')).statusCode).toBe(400);
  });
});

describe('layer endpoints', () => {
  it('serves binned fire detections for the planet and raw ones for a region', async () => {
    const app = await setup();
    const planet = firesResponseSchema.parse((await app.inject('/api/fires')).json());
    expect(planet.cellDeg).toBe(0.25);
    expect(planet.count).toBe(planet.lat.length);
    expect(planet.detections).toBeGreaterThan(100);
    const region = firesResponseSchema.parse(
      (await app.inject('/api/fires?bbox=-180,-90,180,90')).json(),
    );
    expect(region.cellDeg).toBe(0);
    expect(region.count).toBe(region.detections);
    expect((await app.inject('/api/fires?bbox=nope')).statusCode).toBe(400);
  });

  it('serves the SPC outlook with categorical bands and CIG hatching', async () => {
    const app = await setup();
    const body = spcOutlookResponseSchema.parse(
      (await app.inject('/api/outlooks/spc?day=1')).json(),
    );
    expect(body.categorical.map((f) => f.label)).toContain('MDT');
    expect(body.cig.tornado.length).toBe(2);
  });

  it('serves mesoscale discussions and answers 502 when IEM is down', async () => {
    const app = await setup();
    // The recorded discussions are from May 2026, so none are active at NOW.
    expect(
      mesoscaleResponseSchema.parse((await app.inject('/api/mesoscale')).json()).discussions,
    ).toEqual([]);
    const broken = await setup(/mesonet\.agron/);
    expect((await broken.inject('/api/mesoscale')).statusCode).toBe(502);
  });
});
