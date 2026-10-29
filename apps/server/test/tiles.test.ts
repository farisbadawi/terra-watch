import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  'base64',
);

function upstream() {
  const calls: string[] = [];
  const fetch = async (url: string) => {
    calls.push(url);
    if (url.includes('/2026-10-27T01:00:00Z/')) return new Response('missing', { status: 404 });
    if (url.includes('gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/')) {
      return new Response(
        '<Domains><DimensionDomain><Domain>2026-10-27T00:30:00Z/2026-10-27T01:00:00Z/PT10M</Domain></DimensionDomain></Domains>',
      );
    }
    if (
      url.includes('gibs.earthdata.nasa.gov') ||
      url.includes('mesonet.agron.iastate.edu/cache')
    ) {
      return new Response(PNG, { headers: { 'content-type': 'image/png' } });
    }
    if (url.includes('json/tms.json')) {
      return new Response(
        JSON.stringify({
          services: [{ id: 'ridge_uscomp_n0q', utc_valid: '2026-10-27T02:35:00Z' }],
        }),
      );
    }
    return new Response('not found', { status: 404 });
  };
  return { fetch, calls };
}

describe('weather tiles', () => {
  it('proxies an allowed layer once and serves repeats from memory', async () => {
    const up = upstream();
    const app = await buildApp({ env, fetch: up.fetch, logger: false });
    const url = '/api/tiles/goes-east-ir/2026-10-27T00:50:00Z/3/2/3.png';
    const first = await app.inject(url);
    expect(first.statusCode).toBe(200);
    expect(first.headers['content-type']).toBe('image/png');
    await app.inject(url);
    expect(up.calls.filter((c) => c.includes('GOES-East_ABI_Band13'))).toHaveLength(1);
    // GIBS order is z/y/x.
    expect(up.calls[0]).toContain('/GoogleMapsCompatible_Level6/3/3/2.png');
  });

  it('rejects unknown layers, bad keys, and tiles beyond the source zoom', async () => {
    const app = await buildApp({ env, fetch: upstream().fetch, logger: false });
    expect((await app.inject('/api/tiles/nope/2026-10-27T00:50:00Z/1/0/0.png')).statusCode).toBe(
      404,
    );
    expect((await app.inject('/api/tiles/goes-east-ir/latest/1/0/0.png')).statusCode).toBe(400);
    expect(
      (await app.inject('/api/tiles/goes-east-ir/2026-10-27T00:50:00Z/9/0/0.png')).statusCode,
    ).toBe(400);
  });

  it('serves single radar sites by pattern only, never as an open proxy', async () => {
    const up = upstream();
    const app = await buildApp({ env, fetch: up.fetch, logger: false });
    await app.inject('/api/tiles/nexrad-ktlx-bvel/2026-10-27T03:49:22Z/7/29/50.png');
    expect(up.calls.at(-1)).toContain('https://opengeo.ncep.noaa.gov/geoserver/ktlx/ows?');
    expect(up.calls.at(-1)).toContain('LAYERS=ktlx_sr_bvel');
    for (const bad of [
      'nexrad-ktlx-n0q',
      'nexrad-ktl-bref',
      'nexrad-..%2Fx-bref',
      'nexrad-xtlx-bref',
    ]) {
      expect(
        (await app.inject(`/api/tiles/${bad}/2026-10-27T03:49:22Z/7/29/50.png`)).statusCode,
      ).toBe(404);
    }
  });

  it('drops frames GIBS lists before their tiles exist', async () => {
    const app = await buildApp({ env, fetch: upstream().fetch, logger: false });
    const res = await app.inject('/api/weather/frames?layer=goes-east-ir&count=3');
    const keys = (res.json() as { frames: Array<{ key: string }> }).frames.map((f) => f.key);
    expect(keys).toEqual(['2026-10-27T00:30:00Z', '2026-10-27T00:40:00Z', '2026-10-27T00:50:00Z']);
  });

  it('lists radar frames by scan time, so tiles of one frame always match', async () => {
    const app = await buildApp({ env, fetch: upstream().fetch, logger: false });
    const res = await app.inject('/api/weather/frames?layer=radar-us&count=3');
    expect((res.json() as { frames: unknown[] }).frames).toEqual([
      { time: '2026-10-27T02:25:00Z', key: '202610270225' },
      { time: '2026-10-27T02:30:00Z', key: '202610270230' },
      { time: '2026-10-27T02:35:00Z', key: '202610270235' },
    ]);
  });
});
