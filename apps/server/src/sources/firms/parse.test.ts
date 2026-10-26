import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { binFires, parseFirmsCsv } from './parse';

const csv = readFileSync(new URL('./fixtures/viirs-24h.csv', import.meta.url), 'utf8');

describe('FIRMS VIIRS CSV', () => {
  const cols = parseFirmsCsv(csv);

  it('produces equal length columns for every detection', () => {
    const n = cols.lat.length;
    expect(n).toBeGreaterThan(100);
    for (const key of ['lon', 'frp', 'confidence', 'time', 'day'] as const)
      expect(cols[key]).toHaveLength(n);
  });

  it('decodes confidence, day or night, and time', () => {
    expect(cols.confidence.every((c) => c >= 0 && c <= 2)).toBe(true);
    expect(cols.day.every((d) => d === 0 || d === 1)).toBe(true);
    // Minutes since epoch for late October 2026.
    expect(cols.time[0]).toBeGreaterThan(Date.parse('2026-10-20T00:00:00Z') / 60000);
  });

  it('ignores a file without the expected header', () => {
    expect(parseFirmsCsv('not,a,firms,file\n1,2,3,4').lat).toHaveLength(0);
  });
});

describe('binFires', () => {
  const cols = parseFirmsCsv(csv);

  it('keeps every detection when binned, and none are lost', () => {
    const binned = binFires(cols, 1);
    expect(binned.lat.length).toBeLessThan(cols.lat.length);
    expect(binned.n.reduce((a, b) => a + b, 0)).toBe(cols.lat.length);
    const totalFrp = cols.frp.reduce((a, b) => a + b, 0);
    expect(binned.frp.reduce((a, b) => a + b, 0)).toBeCloseTo(totalFrp, 0);
  });

  it('returns raw points inside a bounding box, including one across the antimeridian', () => {
    const all = binFires(cols, 0, [-180, -90, 180, 90]);
    expect(all.lat.length).toBe(cols.lat.length);
    const none = binFires(cols, 0, [10, 10, 10.0001, 10.0001]);
    expect(none.lat.length).toBe(0);
    const wrap = binFires(cols, 0, [170, -90, -170, 90]);
    expect(wrap.lon.every((lon) => lon >= 170 || lon <= -170)).toBe(true);
  });
});
