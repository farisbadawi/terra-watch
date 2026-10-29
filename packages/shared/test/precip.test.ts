import { describe, expect, it } from 'vitest';
import { decodeDbz, decodePtype, precipColor, PTYPE } from '../src/precip';

describe('MRMS tile decoding', () => {
  it('reads reflectivity back from the NCEP color scale', () => {
    // The lookup works at 5 bits per channel, so it may be one dBZ off: invisible on a map.
    expect(Math.abs(decodeDbz(0x0f, 0xd6, 0x17) - 22)).toBeLessThanOrEqual(1);
    expect(Math.abs(decodeDbz(0xfa, 0xdf, 0x00) - 37)).toBeLessThanOrEqual(1);
    expect(Math.abs(decodeDbz(0xc9, 0x09, 0x0a) - 50)).toBeLessThanOrEqual(1);
  });

  it('maps precipitation type colors to rain, snow, and hail', () => {
    expect(decodePtype(0x04, 0x50, 0xa4)).toBe(PTYPE.rain);
    expect(decodePtype(0xc8, 0xc8, 0xc8)).toBe(PTYPE.snow);
    expect(decodePtype(0x96, 0x00, 0x96)).toBe(PTYPE.hail);
    expect(decodePtype(0xff, 0x32, 0x32)).toBe(PTYPE.rain);
  });

  it('hides drizzle-level noise and paints snow in blue', () => {
    expect(precipColor(PTYPE.rain, 5)[3]).toBe(0);
    const snow = precipColor(PTYPE.snow, 25);
    expect(snow[2]).toBeGreaterThan(snow[0]);
  });
});
