import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { statusResponseSchema } from '@terra/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { decodeGrib2 } from '../src/sources/gfs/decoder';
import { decodePayload } from '../src/sources/gfs/payload';
import { E2E_NOW, upstream } from './upstream';

const env = loadEnv({ LOG_LEVEL: 'silent', CACHE_DIR: '' });
const RUN = '2026-10-26T18:00:00.000Z';

/** The fake upstream, recording every call with its method and Range header. */
function recorded(down: RegExp | null = null, edit?: (url: string, body: string) => string) {
  const base = upstream(down);
  const calls: Array<{ url: string; method: string; range: string | null }> = [];
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      range: new Headers(init?.headers).get('range'),
    });
    const res = await base(url, init);
    return edit && url.endsWith('.idx') && init?.method !== 'HEAD'
      ? new Response(edit(url, await res.text()))
      : res;
  };
  return { fetch, calls };
}

const setup = (
  fake = recorded(),
  { now = E2E_NOW, cacheDir = '' }: { now?: number; cacheDir?: string } = {},
) =>
  buildApp({
    env: { ...env, CACHE_DIR: cacheDir },
    fetch: fake.fetch,
    now: () => now,
    logger: false,
  });

const fixture = (name: string) =>
  decodeGrib2(
    new Uint8Array(
      readFileSync(
        new URL(`../src/sources/gfs/fixtures/2026102618-f000-${name}.grib2`, import.meta.url),
      ),
    ),
  ).values;

describe('GET /api/weather/gfs/meta', () => {
  it('names the newest run whose last hour is posted', async () => {
    const fake = recorded();
    const res = await (await setup(fake)).inject('/api/weather/gfs/meta');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ run: RUN, hours: Array.from({ length: 17 }, (_, i) => i * 3) });
    expect(fake.calls).toEqual([
      {
        url: 'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.20261026/18/atmos/gfs.t18z.pgrb2.1p00.f048.idx',
        method: 'HEAD',
        range: null,
      },
    ]);
  });

  it('falls back to an earlier run while the newest is still posting, and caches the answer', async () => {
    const fake = recorded();
    const app = await setup(fake, { now: Date.parse('2026-10-27T03:00:00Z') });
    expect((await app.inject('/api/weather/gfs/meta')).json().run).toBe(RUN);
    await app.inject('/api/weather/gfs/meta');
    expect(fake.calls.map((c) => c.url.split('/')[3])).toEqual(['gfs.20261027', 'gfs.20261026']);
  });

  it('answers 502 and reports GFS down when no run can be found', async () => {
    const app = await setup(recorded(/amazonaws/));
    expect((await app.inject('/api/weather/gfs/meta')).statusCode).toBe(502);
    const status = statusResponseSchema.parse((await app.inject('/api/status')).json());
    expect(status.sources.find((s) => s.id === 'gfs')?.state).toBe('down');
  });
});

describe('GET /api/weather/gfs', () => {
  it('returns the decoded fields for an hour in the binary format', async () => {
    const fake = recorded();
    const res = await (await setup(fake)).inject('/api/weather/gfs?hour=3');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/octet-stream');

    const { header, fields } = decodePayload(new Uint8Array(res.rawPayload));
    expect(header).toMatchObject({
      run: RUN,
      valid: '2026-10-26T21:00:00.000Z',
      hour: 3,
      nx: 360,
      ny: 181,
      lat0: 90,
      lon0: 0,
      dlat: -1,
      dlon: 1,
    });
    expect(header.fields.map((f) => [f.name, f.unit])).toEqual([
      ['u', 'm/s'],
      ['v', 'm/s'],
      ['t2m', 'K'],
      ['prate', 'kg m-2 s-1'],
      ['snod', 'm'],
    ]);
    expect(header.fields[2]).toMatchObject({
      min: expect.closeTo(212.655, 3),
      max: expect.closeTo(317.055, 3),
    });
    expect(header.notes).toEqual([
      'prate: average over forecast hours 0 to 3',
      'snod: 34543 points with no data (open water) are sent as 0',
    ]);

    // Every value survives quantization to within one step of the GRIB value.
    const grib = {
      u: fixture('ugrd'),
      v: fixture('vgrd'),
      t2m: fixture('tmp'),
      prate: fixture('prate'),
      snod: fixture('snod'),
    };
    for (const f of header.fields) {
      const step = (f.max - f.min) / 65535;
      const sent = fields[f.name]!;
      const want = grib[f.name];
      let worst = 0;
      for (let i = 0; i < want.length; i++)
        worst = Math.max(worst, Math.abs(sent[i]! - (Number.isNaN(want[i]) ? 0 : want[i]!)));
      expect(worst, f.name).toBeLessThanOrEqual(step * 0.51);
    }

    // One HEAD for the run, the inventory, then one Range request per field.
    expect(fake.calls.map((c) => c.method)).toEqual([
      'HEAD',
      'GET',
      'GET',
      'GET',
      'GET',
      'GET',
      'GET',
    ]);
    expect(fake.calls[1]!.url).toMatch(/\.f003\.idx$/);
    const ranges = fake.calls.slice(2).map((c) => c.range);
    expect(ranges.every((r) => r != null && /^bytes=\d+-\d*$/.test(r))).toBe(true);
    // The averaged PRATE is the last message, so its range runs to the end of the file.
    expect(ranges).toContainEqual(expect.stringMatching(/^bytes=\d+-$/));
  });

  it('describes the analysis precipitation rate at hour 0', async () => {
    const res = await (await setup()).inject('/api/weather/gfs?hour=0');
    const { header } = decodePayload(new Uint8Array(res.rawPayload));
    expect(header.valid).toBe(RUN);
    expect(header.notes[0]).toBe('prate: instantaneous rate at the analysis time');
  });

  it("uses hour 3's precipitation when hour 0 has none, and says so", async () => {
    const fake = recorded(null, (url, body) =>
      url.includes('.f000.')
        ? body
            .split('\n')
            .filter((l) => !l.includes(':PRATE:'))
            .join('\n')
        : body,
    );
    const res = await (await setup(fake)).inject('/api/weather/gfs?hour=0');
    expect(res.statusCode).toBe(200);
    const { header } = decodePayload(new Uint8Array(res.rawPayload));
    expect(header.notes[0]).toBe(
      "prate: missing from this hour, so this is hour 3's average over forecast hours 0 to 3",
    );
    expect(header.fields[3]!.max).toBeGreaterThan(0);
    expect(fake.calls.some((c) => c.url.endsWith('.f003.idx'))).toBe(true);
  });

  it('serves a repeated hour from memory', async () => {
    const fake = recorded();
    const app = await setup(fake);
    const first = await app.inject('/api/weather/gfs?hour=6');
    const count = fake.calls.length;
    const second = await app.inject('/api/weather/gfs?hour=6');
    expect(fake.calls.length).toBe(count);
    expect(second.rawPayload.equals(first.rawPayload)).toBe(true);
  });

  it('compresses the payload when the client accepts it', async () => {
    const res = await (
      await setup()
    ).inject({
      url: '/api/weather/gfs?hour=0',
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(res.headers['content-encoding']).toBe('br');
  });

  it('validates the hour', async () => {
    const app = await setup();
    for (const q of ['', '?hour=', '?hour=4', '?hour=51', '?hour=-3', '?hour=3.5', '?hour=0x3'])
      expect((await app.inject(`/api/weather/gfs${q}`)).statusCode, q).toBe(400);
  });

  it('answers 502 when a field cannot be fetched', async () => {
    const app = await setup(recorded(/pgrb2\.1p00\.f009$/));
    expect((await app.inject('/api/weather/gfs?hour=9')).statusCode).toBe(502);
  });
});

describe('GFS disk cache', () => {
  let dir = '';
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('keeps decoded hours across restarts and only the newest runs', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'terra-gfs-'));
    await mkdir(path.join(dir, 'gfs', '2026102500'), { recursive: true });
    await mkdir(path.join(dir, 'gfs', '2026102606'));
    const first = await setup(recorded(), { cacheDir: dir });
    const fresh = await first.inject('/api/weather/gfs?hour=3');
    expect(fresh.statusCode).toBe(200);
    expect((await readdir(path.join(dir, 'gfs'))).sort()).toEqual(['2026102606', '2026102618']);
    expect(await readdir(path.join(dir, 'gfs', '2026102618'))).toEqual(['f003.bin']);

    // After a restart the GRIB file is unreachable, but the decoded hour is on disk.
    const fake = recorded(/pgrb2\.1p00\.f003/);
    const second = await setup(fake, { cacheDir: dir });
    const cached = await second.inject('/api/weather/gfs?hour=3');
    expect(cached.statusCode).toBe(200);
    expect(cached.rawPayload.equals(fresh.rawPayload)).toBe(true);
    expect(fake.calls.map((c) => c.method)).toEqual(['HEAD']);
  });
});
