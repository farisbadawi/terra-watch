import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  CONVERSION,
  MAX_CIG,
  PROBABILITY_LEVELS,
  TORNADO_INTENSITY,
  asFrequency,
  circleAreaSqMi,
  clampCig,
  convert,
  likelyRange,
  parseFocus,
  representative,
  simulateDays,
  type Category,
  type Cig,
  type Hazard,
} from './science';

const HAZARDS: Hazard[] = ['tornado', 'wind', 'hail'];
const rank = (c: Category) => CATEGORIES.findIndex((d) => d.id === c);

describe('SPC outlook facts', () => {
  it('uses the six categories in order with SPC fill colors', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual(['TSTM', 'MRGL', 'SLGT', 'ENH', 'MDT', 'HIGH']);
    expect(CATEGORIES.map((c) => c.fill)).toEqual([
      '#C1E9C1',
      '#66A366',
      '#FFE066',
      '#FFA366',
      '#E06666',
      '#EE99EE',
    ]);
  });

  it('matches spot checks from the March 2026 conversion tables', () => {
    expect(convert('tornado', 15, 0)).toEqual({ kind: 'category', category: 'ENH' });
    expect(convert('tornado', 15, 2)).toEqual({ kind: 'category', category: 'MDT' });
    expect(convert('tornado', 30, 2)).toEqual({ kind: 'category', category: 'HIGH' });
    expect(convert('tornado', 60, 0)).toEqual({ kind: 'category', category: 'ENH' });
    expect(convert('tornado', 5, 3)).toEqual({ kind: 'unused' });
    expect(convert('wind', 45, 3)).toEqual({ kind: 'category', category: 'HIGH' });
    expect(convert('hail', 60, 2)).toEqual({ kind: 'category', category: 'MDT' });
    expect(convert('hail', 30, 3)).toEqual({ kind: 'unused' });
    expect(convert('tornado', 0, 0)).toEqual({ kind: 'below' });
  });

  it('never lowers the category as probability or intensity rises', () => {
    for (const h of HAZARDS) {
      const levels = PROBABILITY_LEVELS[h];
      expect(Object.keys(CONVERSION[h]).map(Number)).toEqual([...levels]);
      for (let c = 0; c <= MAX_CIG[h]; c++) {
        let last = -1;
        for (const p of levels) {
          const r = convert(h, p, c as Cig);
          if (r.kind !== 'category') continue;
          expect(rank(r.category)).toBeGreaterThanOrEqual(last);
          last = rank(r.category);
        }
      }
      for (const p of levels) {
        let last = -1;
        for (let c = 0; c <= MAX_CIG[h]; c++) {
          const r = convert(h, p, c as Cig);
          if (r.kind !== 'category') continue;
          expect(rank(r.category)).toBeGreaterThanOrEqual(last);
          last = rank(r.category);
        }
      }
    }
  });

  it('has a representative forecast that really converts to each category', () => {
    for (const h of HAZARDS) {
      for (const c of CATEGORIES) {
        const s = representative(c.id, h);
        const r = convert(s.hazard, s.probability, s.cig);
        if (c.id === 'TSTM') expect(r.kind).toBe('below');
        else expect(r).toEqual({ kind: 'category', category: c.id });
      }
    }
    expect(representative('HIGH', 'hail').hazard).toBe('tornado');
  });

  it('keeps the tornado intensity shares from SPC', () => {
    expect(TORNADO_INTENSITY.map((t) => t.ef2plus)).toEqual([7, 20, 30, 40]);
    expect(TORNADO_INTENSITY.map((t) => t.ef3plus)).toEqual([1, 6, 12, 19]);
  });

  it('reads focus values in many notations', () => {
    expect(parseFocus('ENH')).toEqual({ hazard: 'tornado', probability: 15, cig: 0 });
    expect(parseFocus('moderate')).toEqual({ hazard: 'tornado', probability: 30, cig: 1 });
    expect(parseFocus('HIGH')).toEqual({ hazard: 'tornado', probability: 30, cig: 2 });
    expect(parseFocus('TSTM').probability).toBe(0);
    expect(parseFocus('tornado:15')).toEqual({ hazard: 'tornado', probability: 15, cig: 0 });
    expect(parseFocus('tornado:0.30')).toEqual({ hazard: 'tornado', probability: 30, cig: 0 });
    expect(parseFocus('wind 30%')).toEqual({ hazard: 'wind', probability: 30, cig: 0 });
    expect(parseFocus('hail:15')).toEqual({ hazard: 'hail', probability: 15, cig: 0 });
    expect(parseFocus('CIG2')).toEqual({ hazard: 'tornado', probability: 15, cig: 2 });
    expect(parseFocus('cig 3')).toEqual({ hazard: 'tornado', probability: 15, cig: 3 });
    expect(parseFocus('tornado:30:CIG2')).toEqual({ hazard: 'tornado', probability: 30, cig: 2 });
    expect(parseFocus('hail:CIG3').cig).toBe(2);
    expect(parseFocus('tornado:5:CIG3')).toEqual({ hazard: 'tornado', probability: 5, cig: 2 });
    expect(parseFocus('tornado:12').probability).toBe(10);
    expect(parseFocus('<2')).toEqual({ hazard: 'tornado', probability: 0, cig: 0 });
    expect(parseFocus(undefined)).toEqual({ hazard: 'tornado', probability: 15, cig: 0 });
    expect(parseFocus('nonsense')).toEqual({ hazard: 'tornado', probability: 15, cig: 0 });
    expect(clampCig('wind', 5, 3)).toBe(2);
  });

  it('runs a fair simulation that settles near the probability', () => {
    for (const p of [2, 15, 45]) {
      const days = simulateDays(p, 20000, 7);
      const share = (days.filter(Boolean).length / days.length) * 100;
      expect(Math.abs(share - p)).toBeLessThan(1);
    }
    expect(simulateDays(15, 50, 3)).toEqual(simulateDays(15, 50, 3));
  });

  it('gives an honest range for chance alone', () => {
    const [lo, hi] = likelyRange(15, 100);
    expect(lo).toBeGreaterThanOrEqual(8);
    expect(lo).toBeLessThanOrEqual(10);
    expect(hi).toBeGreaterThanOrEqual(20);
    expect(hi).toBeLessThanOrEqual(22);
    expect(likelyRange(0, 100)).toEqual([0, 0]);
  });

  it('describes probabilities as frequencies and the circle area', () => {
    expect(asFrequency(15)).toBe('about 1 day in 7');
    expect(asFrequency(2)).toBe('1 day in 50');
    expect(Math.round(circleAreaSqMi())).toBe(1963);
  });
});
