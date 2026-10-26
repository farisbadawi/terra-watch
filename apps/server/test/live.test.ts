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
import { E2E_NOW, upstream } from './upstream';

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });
const NOW = E2E_NOW;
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

    // The recorded tornado warning ended at 05:15Z, long before NOW.
    expect(body.events.some((e) => isAlert(e) && e.details.event === 'Tornado Warning')).toBe(
      false,
    );
    expect(body.events.some((e) => e.source === 'spc')).toBe(true);
    // Sorted by severity first.
    const sev = body.events.map((e) => e.severity);
    expect([...sev].sort((a, b) => b - a)).toEqual(sev);
  });

  it('shows warnings only while they are in effect', async () => {
    const during = buildApp({
      env,
      fetch: upstream(),
      now: () => Date.parse('2026-10-26T05:00:00Z'),
      logger: false,
    });
    const body = liveEventsResponseSchema.parse(
      (await (await during).inject('/api/events/live?window=week')).json(),
    );
    const tornado = body.events.find((e) => isAlert(e) && e.details.event === 'Tornado Warning');
    expect(tornado?.title).toBe('Tornado Warning: Hudspeth, TX');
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
