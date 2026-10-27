import { describe, expect, it } from 'vitest';
import { decodeFields, rampColor, sample, TEMPERATURE_RAMP } from './fields';

/** Builds a payload exactly as the gateway does: uint32 length, JSON header, pad to even, uint16 fields. */
function payload(values: Record<string, number[]>, nx = 4, ny = 3) {
  const fields = Object.entries(values).map(([name, v]) => ({
    name,
    unit: 'x',
    min: Math.min(...v),
    max: Math.max(...v),
  }));
  const header = new TextEncoder().encode(
    JSON.stringify({
      run: 'r',
      valid: 'v',
      hour: 3,
      nx,
      ny,
      lat0: 90,
      lon0: 0,
      dlat: -90,
      dlon: 90,
      fields,
      notes: [],
    }),
  );
  let offset = 4 + header.length;
  if (offset % 2) offset += 1;
  const buf = new ArrayBuffer(offset + fields.length * nx * ny * 2);
  new DataView(buf).setUint32(0, header.length, true);
  new Uint8Array(buf, 4, header.length).set(header);
  fields.forEach((f, k) => {
    const q = new Uint16Array(buf, offset + k * nx * ny * 2, nx * ny);
    values[f.name]!.forEach(
      (v, i) => (q[i] = f.max === f.min ? 0 : Math.round(((v - f.min) / (f.max - f.min)) * 65535)),
    );
  });
  return buf;
}

describe('GFS field payloads', () => {
  const t = [0, 10, 20, 30, 0, 10, 20, 30, 0, 10, 20, 30];
  it('decodes every field in header order, padding included', () => {
    const fs = decodeFields(payload({ u: t, t2m: t.map((x) => x + 270) }));
    expect(Object.keys(fs.grids)).toEqual(['u', 't2m']);
    expect(fs.grids.u!.data[1]).toBeCloseTo(10, 2);
    expect(fs.grids.t2m!.data[3]).toBeCloseTo(300, 2);
  });

  it('samples bilinearly and wraps across the date line', () => {
    const g = decodeFields(payload({ u: t })).grids.u!;
    expect(sample(g, 45, 90)).toBeCloseTo(5, 2);
    // 315 E sits between column 3 (30) and column 0 again (0).
    expect(sample(g, -45, 0)).toBeCloseTo(15, 2);
  });

  it('keeps a constant field constant', () => {
    const g = decodeFields(payload({ snod: new Array(12).fill(0) })).grids.snod!;
    expect(g.data.every((v) => v === 0)).toBe(true);
  });
});

describe('ramps', () => {
  it('clamps at both ends and interpolates between stops', () => {
    expect(rampColor(TEMPERATURE_RAMP, -100)).toEqual(TEMPERATURE_RAMP.stops[0]![1]);
    expect(rampColor(TEMPERATURE_RAMP, 100)).toEqual(TEMPERATURE_RAMP.stops.at(-1)![1]);
    const mid = rampColor(TEMPERATURE_RAMP, 4);
    expect(mid[1]).toBeGreaterThan(TEMPERATURE_RAMP.stops[5]![1][1] - 1);
  });
});
