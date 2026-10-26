import { describe, expect, it } from 'vitest';
import {
  damageFor,
  EF_LEVELS,
  levelFor,
  RATED_TORNADOES_2007_2025,
  violentShares,
  windRange,
  type DamageState,
} from './science';

describe('EF scale facts', () => {
  it('uses the official SPC wind ranges with no gaps', () => {
    for (let i = 1; i < EF_LEVELS.length; i++) {
      expect(EF_LEVELS[i]!.mphMin).toBe((EF_LEVELS[i - 1]!.mphMax ?? 0) + 1);
    }
    expect(windRange(levelFor('EF3'))).toBe('136 to 165');
    expect(windRange(levelFor('EF5'))).toBe('over 200');
    expect(windRange(levelFor('EF0'), 'kmh')).toBe('105 to 137');
  });

  it('counts add up to the database total and shares to 100%', () => {
    expect(EF_LEVELS.reduce((a, l) => a + l.count, 0)).toBe(RATED_TORNADOES_2007_2025);
    expect(EF_LEVELS.reduce((a, l) => a + l.share, 0)).toBeCloseTo(100, 0);
    expect(EF_LEVELS.reduce((a, l) => a + l.deathShare, 0)).toBeCloseTo(100, 0);
  });

  it('shows how violent tornadoes are rare but deadly', () => {
    const v = violentShares();
    expect(v.share).toBeLessThan(0.5);
    expect(v.deathShare).toBeGreaterThan(55);
  });

  it('parses ratings forgivingly and defaults to EF3', () => {
    expect(levelFor('ef4').rating).toBe('EF4');
    expect(levelFor('F2').rating).toBe('EF2');
    expect(levelFor(undefined).rating).toBe('EF3');
  });

  it('never makes damage less severe as the rating increases', () => {
    const keys: (keyof DamageState)[] = ['house', 'mobileHome', 'tree', 'car', 'pole'];
    for (let i = 1; i < 6; i++) {
      for (const k of keys) expect(damageFor(i)[k]).toBeGreaterThanOrEqual(damageFor(i - 1)[k]);
    }
  });
});
