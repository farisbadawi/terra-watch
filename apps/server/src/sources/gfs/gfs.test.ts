import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeGrib2, GribError, type GribField } from './decoder';
import { findEntry, parseIdx } from './idx';
import { decodePayload, encodePayload, readPayloadHeader } from './payload';

// Real 1.0 degree messages from the 2026-10-26 18z run, hour 0, fetched with Range requests from
// noaa-gfs-bdp-pds. The expected values below were cross checked with ecCodes 2.50.0, which
// agreed at every grid point to float32 precision (and on every SNOD bitmap point).
const grib = (name: string) =>
  new Uint8Array(
    readFileSync(new URL(`./fixtures/2026102618-f000-${name}.grib2`, import.meta.url)),
  );
const idx = readFileSync(new URL('./fixtures/2026102618-f003.idx', import.meta.url), 'utf8');

const at = (f: GribField, row: number, col: number) => f.values[row * f.grid.nx + col]!;
const row = (f: GribField, r: number) =>
  Array.from(f.values.subarray(r * f.grid.nx, (r + 1) * f.grid.nx));
const range = (values: ArrayLike<number>) => {
  const finite = Array.from(values).filter(Number.isFinite);
  return [Math.min(...finite), Math.max(...finite)];
};

/** Byte offset of section `n` in a message, for corrupting one field in the error tests. */
function section(bytes: Uint8Array, n: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let p = 16; p < bytes.length - 4; p += view.getUint32(p)) if (bytes[p + 4] === n) return p;
  throw new Error(`no section ${n}`);
}

describe('GRIB2 decoder (GFS 1.0 degree, template 5.3)', () => {
  const u = decodeGrib2(grib('ugrd'));
  const v = decodeGrib2(grib('vgrd'));
  const t = decodeGrib2(grib('tmp'));

  it('reads the regular lat/lon grid in GFS native order', () => {
    for (const f of [u, v, t])
      expect(f.grid).toEqual({ nx: 360, ny: 181, lat0: 90, lon0: 0, dlat: -1, dlon: 1 });
    expect(u.values).toHaveLength(360 * 181);
    expect(u.referenceTime.toISOString()).toBe('2026-10-26T18:00:00.000Z');
  });

  it('identifies each parameter from sections 0 and 4', () => {
    expect([u.discipline, u.category, u.number]).toEqual([0, 2, 2]);
    expect([v.discipline, v.category, v.number]).toEqual([0, 2, 3]);
    expect([t.discipline, t.category, t.number]).toEqual([0, 0, 0]);
    expect(u.productTemplate).toBe(0);
  });

  it('decodes 10 m wind and 2 m temperature to plausible ranges', () => {
    const [uMin, uMax] = range(u.values);
    const [vMin, vMax] = range(v.values);
    const [tMin, tMax] = range(t.values);
    expect(uMin).toBeCloseTo(-25.727, 3);
    expect(uMax).toBeCloseTo(26.173, 3);
    expect(vMin).toBeCloseTo(-26.665, 3);
    expect(vMax).toBeCloseTo(40.905, 3);
    expect(tMin).toBeCloseTo(212.655, 3);
    expect(tMax).toBeCloseTo(317.055, 3);
  });

  it('matches known grid values', () => {
    // [row, column] is [90 - lat, lon]: the North Pole, the Gulf of Guinea, the eastern Pacific.
    expect(at(u, 0, 0)).toBeCloseTo(-5.28713, 4);
    expect(at(u, 90, 0)).toBeCloseTo(0.92287, 4);
    expect(at(u, 130, 200)).toBeCloseTo(9.75287, 4);
    expect(at(v, 0, 0)).toBeCloseTo(2.58466, 4);
    expect(at(v, 130, 200)).toBeCloseTo(-3.13534, 4);
    expect(at(t, 90, 0)).toBeCloseTo(299.45469, 3);
    expect(at(t, 45, 100)).toBeCloseTo(266.95469, 3);
  });

  it('gives each pole one value: constant temperature, and wind that only rotates', () => {
    for (const r of [0, 180]) {
      const temps = row(t, r);
      expect(Math.max(...temps) - Math.min(...temps)).toBeLessThan(1e-3);
      // u and v describe one vector seen from every meridian, so the speed is the same everywhere.
      const speeds = row(u, r).map((x, i) => Math.hypot(x, row(v, r)[i]!));
      expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(0.02);
      expect(Math.max(...row(u, r)) - Math.min(...row(u, r))).toBeGreaterThan(5);
    }
    expect(at(t, 0, 0)).toBeCloseTo(257.35469, 3);
    expect(at(t, 180, 0)).toBeCloseTo(241.65469, 3);
  });

  it('decodes precipitation rate', () => {
    const p = decodeGrib2(grib('prate'));
    expect([p.discipline, p.category, p.number]).toEqual([0, 1, 7]);
    const [min, max] = range(p.values);
    expect(min).toBe(0);
    expect(max).toBeCloseTo(0.0050992, 7);
    expect(at(p, 180, 0)).toBeCloseTo(5.6e-6, 9);
  });

  it('applies the bitmap GFS sends with snow depth (land and sea ice only)', () => {
    const s = decodeGrib2(grib('snod'));
    expect([s.discipline, s.category, s.number]).toEqual([0, 1, 11]);
    expect(Array.from(s.values).filter(Number.isNaN)).toHaveLength(34_543);
    const [min, max] = range(s.values);
    expect(min).toBe(0);
    expect(max).toBeCloseTo(2.2682, 4);
    expect(at(s, 0, 0)).toBeCloseTo(0.21396, 5);
    expect(at(s, 180, 0)).toBeCloseTo(1.21596, 5);
    expect(at(s, 90, 0)).toBeNaN(); // open ocean
  });

  it('refuses what it does not implement instead of guessing', () => {
    expect(() => decodeGrib2(new Uint8Array(64))).toThrow(GribError);
    expect(() => decodeGrib2(grib('ugrd').subarray(0, 5000))).toThrow(/Truncated/);

    const missing = grib('ugrd');
    missing[section(missing, 5) + 22] = 1;
    expect(() => decodeGrib2(missing)).toThrow(/Missing value management 1/);

    const simple = grib('ugrd');
    simple[section(simple, 5) + 10] = 0;
    expect(() => decodeGrib2(simple)).toThrow(/template 5\.0/);

    const bitmap = grib('ugrd');
    bitmap[section(bitmap, 6) + 5] = 254;
    expect(() => decodeGrib2(bitmap)).toThrow(/Bitmap indicator 254/);

    const order = grib('ugrd');
    order[section(order, 5) + 47] = 3;
    expect(() => decodeGrib2(order)).toThrow(/order 3/);
  });
});

describe('GRIB inventory (.idx)', () => {
  const entries = parseIdx(idx);

  it('parses every line and ends each message where the next starts', () => {
    expect(entries).toHaveLength(743);
    expect(entries[0]).toMatchObject({
      message: '1',
      variable: 'PRMSL',
      level: 'mean sea level',
      forecast: '3 hour fcst',
    });
    expect(entries[0]!.range).toEqual({ start: 0, end: entries[1]!.range.start - 1 });
    expect(entries.at(-1)!.range.end).toBeNull();
  });

  it('finds fields by variable and level whatever the forecast descriptor', () => {
    const tmp = findEntry(entries, 'TMP', '2 m above ground')!;
    expect(tmp.forecast).toBe('3 hour fcst');
    // The size of the message as downloaded from AWS.
    expect(tmp.range.end! - tmp.range.start + 1).toBe(47_552);
    expect(findEntry(entries, 'UGRD', '10 m above ground')?.message).toBe('588');
    expect(findEntry(entries, 'TMP', '3 m above ground')).toBeUndefined();
  });

  it('prefers the averaged precipitation rate when asked', () => {
    expect(findEntry(entries, 'PRATE', 'surface')?.forecast).toBe('3 hour fcst');
    expect(findEntry(entries, 'PRATE', 'surface', true)).toMatchObject({
      forecast: '0-3 hour ave fcst',
      range: { start: 34_710_178 },
    });
    // Hour 0 only has the analysis entry, which still counts.
    const f000 = parseIdx('589:34339801:d=2026102618:PRATE:surface:anl:\n');
    expect(findEntry(f000, 'PRATE', 'surface', true)?.forecast).toBe('anl');
  });

  it('gives fields of one multi field message the same byte range', () => {
    const multi = parseIdx(
      [
        '1:0:d=2026102618:HGT:surface:anl:',
        '2.1:100:d=2026102618:UGRD:10 m above ground:anl:',
        '2.2:100:d=2026102618:VGRD:10 m above ground:anl:',
        '3:250:d=2026102618:TMP:2 m above ground:anl:',
      ].join('\n'),
    );
    expect(multi.map((e) => e.range)).toEqual([
      { start: 0, end: 99 },
      { start: 100, end: 249 },
      { start: 100, end: 249 },
      { start: 250, end: null },
    ]);
  });
});

describe('GFS payload format', () => {
  const header = {
    run: '2026-10-26T18:00:00.000Z',
    valid: '2026-10-26T21:00:00.000Z',
    hour: 3,
    nx: 4,
    ny: 3,
    lat0: 90,
    lon0: 0,
    dlat: -1,
    dlon: 1,
    notes: [] as string[],
  };
  const ramp = Float32Array.from({ length: 12 }, (_, i) => -10 + i * 2.5);

  it('writes the header length, the JSON header, and even aligned uint16 fields', () => {
    for (const notes of [[], ['x'], ['xy']]) {
      const bytes = encodePayload({ ...header, notes }, [{ name: 'u', unit: 'm/s', values: ramp }]);
      const n = new DataView(bytes.buffer).getUint32(0, true);
      const json = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
      expect(json).toMatchObject({ hour: 3, nx: 4, ny: 3, notes });
      expect(json.fields).toEqual([{ name: 'u', unit: 'm/s', min: -10, max: 17.5 }]);
      const start = (4 + n + 1) & ~1;
      expect(bytes.length - start).toBe(12 * 2);
      const q = new DataView(bytes.buffer, start);
      expect(q.getUint16(0, true)).toBe(0);
      expect(q.getUint16(22, true)).toBe(65535);
    }
  });

  it('round trips values within one quantization step', () => {
    const t = Float32Array.from({ length: 12 }, (_, i) => 250 + Math.sin(i) * 30);
    const bytes = encodePayload(header, [
      { name: 'u', unit: 'm/s', values: ramp },
      { name: 't2m', unit: 'K', values: t },
    ]);
    const { header: h, fields } = decodePayload(bytes);
    expect(h.fields.map((f) => f.name)).toEqual(['u', 't2m']);
    const step = (h.fields[1]!.max - h.fields[1]!.min) / 65535;
    fields.t2m!.forEach((x, i) => expect(Math.abs(x - t[i]!)).toBeLessThanOrEqual(step));
    fields.u!.forEach((x, i) => expect(x).toBeCloseTo(ramp[i]!, 3));
  });

  it('handles constant fields and non finite values', () => {
    const zeros = new Float32Array(12);
    const holes = Float32Array.from(ramp, (x, i) => (i === 5 ? NaN : x));
    const { header: h, fields } = decodePayload(
      encodePayload(header, [
        { name: 'prate', unit: 'kg m-2 s-1', values: zeros },
        { name: 'snod', unit: 'm', values: holes },
      ]),
    );
    expect(h.fields[0]).toMatchObject({ min: 0, max: 0 });
    expect(Array.from(fields.prate!)).toEqual(Array.from(zeros));
    expect(fields.snod![5]).toBe(-10);
  });

  it('rejects a payload whose length does not match its header', () => {
    const bytes = encodePayload(header, [{ name: 'u', unit: 'm/s', values: ramp }]);
    expect(readPayloadHeader(bytes).hour).toBe(3);
    expect(() => readPayloadHeader(bytes.subarray(0, bytes.length - 2))).toThrow(/length/);
  });
});
