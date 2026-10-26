import { describe, expect, it } from 'vitest';
import {
  damageFor,
  DEATHS_BY_CAUSE,
  isMajor,
  levelFor,
  levelForKnots,
  levelForWind,
  STORM_LEVELS,
  surgeNote,
  waterShare,
  windRange,
  type CoastDamage,
} from './science';

describe('Saffir-Simpson scale facts', () => {
  it('uses the NHC wind ranges with no gaps, in mph, knots, and km/h', () => {
    for (let i = 1; i < STORM_LEVELS.length; i++) {
      const prev = STORM_LEVELS[i - 1]!;
      const l = STORM_LEVELS[i]!;
      expect(l.mphMin).toBe(prev.mphMax! + 1);
      expect(l.ktMin).toBe(prev.ktMax! + 1);
      expect(l.kmhMin).toBe(prev.kmhMax! + 1);
    }
    expect(windRange(levelFor('3'))).toBe('111 to 129');
    expect(windRange(levelFor('5'))).toBe('157+');
    expect(windRange(levelFor('TD'))).toBe('up to 38');
    expect(windRange(levelFor('4'), 'kt')).toBe('113 to 136');
    expect(windRange(levelFor('1'), 'kmh')).toBe('119 to 153');
  });

  it('finds the category for a sustained wind in mph', () => {
    expect(levelForWind(30).id).toBe('TD');
    expect(levelForWind(38).id).toBe('TD');
    expect(levelForWind(39).id).toBe('TS');
    expect(levelForWind(73).id).toBe('TS');
    expect(levelForWind(74).id).toBe('1');
    expect(levelForWind(95).id).toBe('1');
    expect(levelForWind(96).id).toBe('2');
    expect(levelForWind(110).id).toBe('2');
    expect(levelForWind(111).id).toBe('3');
    expect(levelForWind(129).id).toBe('3');
    expect(levelForWind(130).id).toBe('4');
    expect(levelForWind(156).id).toBe('4');
    expect(levelForWind(157).id).toBe('5');
    expect(levelForWind(190).id).toBe('5');
  });

  it('finds the category for a sustained wind in knots, the unit NHC forecasts in', () => {
    expect(levelForKnots(33).id).toBe('TD');
    expect(levelForKnots(34).id).toBe('TS');
    expect(levelForKnots(64).id).toBe('1');
    expect(levelForKnots(83).id).toBe('2');
    expect(levelForKnots(96).id).toBe('3');
    expect(levelForKnots(113).id).toBe('4');
    expect(levelForKnots(137).id).toBe('5');
  });

  it('calls Category 3 and up major hurricanes', () => {
    expect(isMajor(110)).toBe(false);
    expect(isMajor(111)).toBe(true);
    expect(STORM_LEVELS.filter((l) => l.major).map((l) => l.id)).toEqual(['3', '4', '5']);
  });

  it('reads focus values forgivingly and defaults to Category 3', () => {
    expect(levelFor('4').id).toBe('4');
    expect(levelFor('Cat 2').id).toBe('2');
    expect(levelFor('category 5').id).toBe('5');
    expect(levelFor('H1').id).toBe('1');
    expect(levelFor('ts').id).toBe('TS');
    expect(levelFor('TD').id).toBe('TD');
    expect(levelFor(undefined).id).toBe('3');
  });

  it('keeps every scene representative wind inside its own range', () => {
    for (const l of STORM_LEVELS) expect(levelForWind(l.sceneMph).id).toBe(l.id);
  });
});

describe('deaths by cause (Rappaport 2014)', () => {
  it('adds up to 100% and shows water causes most deaths', () => {
    expect(DEATHS_BY_CAUSE.reduce((a, c) => a + c.share, 0)).toBe(100);
    expect(waterShare()).toBe(88);
    const surge = DEATHS_BY_CAUSE.find((c) => c.id === 'surge')!;
    const wind = DEATHS_BY_CAUSE.find((c) => c.id === 'wind')!;
    expect(surge.share).toBe(49);
    expect(wind.share).toBe(8);
  });
});

describe('coastal scene damage', () => {
  it('never makes damage less severe as the wind increases', () => {
    const keys: (keyof CoastDamage)[] = ['house', 'tree', 'palms', 'lines', 'pole'];
    for (let i = 1; i < STORM_LEVELS.length; i++) {
      for (const k of keys)
        expect(Number(damageFor(i)[k])).toBeGreaterThanOrEqual(Number(damageFor(i - 1)[k]));
      expect(damageFor(i).outage || !damageFor(i - 1).outage).toBe(true);
    }
  });

  it('shows no wind damage below hurricane strength', () => {
    expect(damageFor(0).house).toBe(0);
    expect(damageFor(1).house).toBe(0);
    expect(damageFor(2).house).toBeGreaterThan(0);
  });

  it('describes deeper surge as more dangerous', () => {
    expect(surgeNote(0).title).toBe('No surge');
    const titles = [1, 4, 7, 10, 15].map((ft) => surgeNote(ft).title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
