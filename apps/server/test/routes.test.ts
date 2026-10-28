import {
  eventDetailResponseSchema,
  eventsResponseSchema,
  statusResponseSchema,
} from '@terra/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import detailFixture from '../src/sources/usgs/fixtures/detail-us6000u43g.json';
import feedFixture from '../src/sources/usgs/fixtures/feed-sample.json';

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });

function fakeUpstream() {
  const calls: string[] = [];
  let failing = false;
  const fetch = async (url: string) => {
    calls.push(url);
    if (failing) throw new Error('connect ECONNREFUSED');
    if (url.includes('/detail/us6000u43g')) return Response.json(detailFixture);
    if (url.includes('/detail/')) return new Response('not found', { status: 404 });
    return Response.json(feedFixture);
  };
  return { fetch, calls, fail: (value: boolean) => (failing = value) };
}

async function setup() {
  let now = Date.UTC(2026, 9, 26);
  const upstream = fakeUpstream();
  const app = await buildApp({ env, fetch: upstream.fetch, now: () => now, logger: false });
  return { app, upstream, advance: (ms: number) => (now += ms) };
}

describe('GET /api/events', () => {
  it('returns normalized earthquakes that match the shared schema', async () => {
    const { app, upstream } = await setup();
    const res = await app.inject('/api/events?window=week&minMagnitude=2.5');
    expect(res.statusCode).toBe(200);
    const body = eventsResponseSchema.parse(res.json());
    expect(body.meta).toMatchObject({
      source: 'usgs',
      window: 'week',
      stale: false,
      minMagnitude: 2.5,
    });
    expect(body.events.length).toBe(feedFixture.features.length);
    expect(upstream.calls[0]).toBe(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
    );
  });

  it('picks the smallest feed that covers the requested magnitude and filters within it', async () => {
    const { app, upstream } = await setup();
    const res = await app.inject('/api/events?window=day&minMagnitude=5');
    expect(upstream.calls[0]).toContain('/4.5_day.geojson');
    const body = eventsResponseSchema.parse(res.json());
    expect(body.events.every((e) => (e.magnitude ?? 0) >= 5)).toBe(true);
  });

  it('rejects invalid query parameters', async () => {
    const { app } = await setup();
    expect((await app.inject('/api/events?window=year')).statusCode).toBe(400);
    expect((await app.inject('/api/events?minMagnitude=banana')).statusCode).toBe(400);
  });

  it('serves stale data and reports the source as degraded when USGS goes down', async () => {
    const { app, upstream, advance } = await setup();
    await app.inject('/api/events?window=week');
    upstream.fail(true);
    advance(5 * 60_000);
    const res = await app.inject('/api/events?window=week');
    expect(res.statusCode).toBe(200);
    expect(eventsResponseSchema.parse(res.json()).meta.stale).toBe(true);
    // The old data is served at once; the failed refresh behind it marks the source degraded.
    await vi.waitFor(async () => {
      const status = statusResponseSchema.parse((await app.inject('/api/status')).json());
      expect(status.sources.find((s) => s.id === 'usgs')?.state).toBe('degraded');
    });
  });

  it('answers 502 and reports the source as down when there is nothing cached', async () => {
    const { app, upstream } = await setup();
    upstream.fail(true);
    const res = await app.inject('/api/events?window=month');
    expect(res.statusCode).toBe(502);
    const status = statusResponseSchema.parse((await app.inject('/api/status')).json());
    expect(status.sources.find((s) => s.id === 'usgs')?.state).toBe('down');
  });
});

describe('GET /api/events/:id', () => {
  it('returns the event with detail extras', async () => {
    const { app } = await setup();
    const res = await app.inject('/api/events/usgs:us6000u43g');
    expect(res.statusCode).toBe(200);
    const body = eventDetailResponseSchema.parse(res.json());
    expect(body.extras?.focalMechanism).not.toBeNull();
  });

  it('validates the id and passes through a 404 from the source', async () => {
    const { app } = await setup();
    expect((await app.inject('/api/events/not-an-id')).statusCode).toBe(400);
    expect((await app.inject('/api/events/usgs:zz0000000')).statusCode).toBe(404);
  });
});

describe('GET /api/status', () => {
  it('starts every data source as unknown', async () => {
    const { app } = await setup();
    const status = statusResponseSchema.parse((await app.inject('/api/status')).json());
    expect(status.sources.map((s) => s.id)).toEqual([
      'usgs',
      'eonet',
      'gdacs',
      'firms',
      'nhc',
      'nws',
      'spc',
      'iem',
      'gfs',
    ]);
    expect(status.sources.every((s) => s.state === 'unknown')).toBe(true);
  });
});
