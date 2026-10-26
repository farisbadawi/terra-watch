import { describe, expect, it } from 'vitest';
import {
  columnRange,
  DRAWN_COLUMN_KM,
  formatCube,
  formatVolume,
  JET_ALTITUDE_KM,
  levelFor,
  parseFocus,
  tangible,
  VEI_COLORS,
  VEI_LEVELS,
  volumeRange,
  type Vei,
} from './science';

describe('VEI table (USGS, after Newhall and Self 1982)', () => {
  it('has nine levels whose volume ranges join without gaps', () => {
    expect(VEI_LEVELS).toHaveLength(9);
    for (let i = 1; i < VEI_LEVELS.length; i++)
      expect(VEI_LEVELS[i]!.minM3).toBe(VEI_LEVELS[i - 1]!.maxM3);
    expect(VEI_LEVELS[8]!.maxM3).toBeNull();
  });

  it('is logarithmic: ten times more material per step from VEI 2 up', () => {
    for (let i = 3; i <= 8; i++) expect(VEI_LEVELS[i]!.minM3 / VEI_LEVELS[i - 1]!.minM3).toBe(10);
    // VEI 1 is the exception: it spans two orders of magnitude.
    expect(VEI_LEVELS[1]!.maxM3! / VEI_LEVELS[1]!.minM3).toBe(100);
  });

  it('uses the published thresholds and column heights', () => {
    expect(volumeRange(levelFor(0))).toBe('under 10,000 m³');
    expect(volumeRange(levelFor(4))).toBe('0.1 km³ to 1 km³');
    expect(volumeRange(levelFor(8))).toBe('over 1,000 km³');
    expect(columnRange(levelFor(0))).toBe('under 100 m');
    expect(columnRange(levelFor(3))).toBe('3 to 15 km');
    expect(columnRange(levelFor(4))).toBe('10 to 25 km');
    expect(columnRange(levelFor(6))).toBe('over 25 km');
  });

  it('reaches the stratosphere from VEI 3 up', () => {
    expect(VEI_LEVELS.slice(0, 3).every((l) => l.stratosphere === 'none')).toBe(true);
    expect(levelFor(3).stratosphere).toBe('possible');
    expect(levelFor(4).stratosphere).toBe('definite');
  });

  it('keeps the drawn column inside the published range and never shrinking', () => {
    for (const l of VEI_LEVELS) {
      const drawn = DRAWN_COLUMN_KM[l.vei];
      expect(drawn).toBeGreaterThanOrEqual(l.columnMinKm);
      if (l.columnMaxKm != null) expect(drawn).toBeLessThanOrEqual(l.columnMaxKm);
    }
    for (let v = 1; v <= 8; v++)
      expect(DRAWN_COLUMN_KM[v as Vei]).toBeGreaterThanOrEqual(DRAWN_COLUMN_KM[(v - 1) as Vei]);
  });

  it('has the verified examples at the right levels', () => {
    expect(levelFor(5).example?.title).toMatch(/St\. Helens/);
    expect(levelFor(6).example?.title).toMatch(/Pinatubo/);
    expect(levelFor(7).example?.title).toMatch(/Tambora/);
    expect(levelFor(8).example?.title).toMatch(/Yellowstone/);
  });
});

describe('tangible comparisons', () => {
  it('turns volumes into pools and cubes', () => {
    expect(tangible(levelFor(1))).toBe('Enough to fill 4 to 400 Olympic swimming pools.');
    expect(formatCube(1e9)).toBe('1 km');
    expect(formatCube(1e7)).toBe('220 m');
    expect(formatVolume(150e9)).toBe('150 km³');
  });

  it('says a VEI 8 cube would stand taller than jets fly (about 9 km)', () => {
    expect(JET_ALTITUDE_KM).toBeCloseTo(9.14, 2);
    expect(Math.cbrt(1e12) / 1000).toBeGreaterThan(JET_ALTITUDE_KM);
  });
});

describe('controls', () => {
  it('reads focus values', () => {
    expect(parseFocus('6')).toBe(6);
    expect(parseFocus('VEI 7')).toBe(7);
    expect(parseFocus('vei4')).toBe(4);
    expect(parseFocus('Pinatubo')).toBe(6);
    expect(parseFocus('mount st. helens')).toBe(5);
    expect(parseFocus(undefined)).toBe(5);
    expect(parseFocus('12')).toBe(5);
  });

  it('uses a ramp that gets lighter at every step', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (let i = 1; i < VEI_COLORS.length; i++)
      expect(lum(VEI_COLORS[i]!)).toBeGreaterThan(lum(VEI_COLORS[i - 1]!));
  });
});
