import { describe, expect, it } from 'vitest';
import {
  carState,
  DEPTHS,
  displacedPerFoot,
  NWS,
  parseFocus,
  personState,
  relativePush,
  SMALL_CAR,
  truckState,
} from './science';

describe('NWS flood depth rules', () => {
  it("uses the Turn Around Don't Drown numbers", () => {
    expect(NWS.knocksOverAdult).toBe(6);
    expect(NWS.carriesAwayMostCars).toBe(12);
    expect(NWS.carriesAwayTrucks).toBe(24);
  });

  it('knocks a person over in 6 inches of moving water, not 3', () => {
    expect(personState(3, 'moving')).toBe('wading');
    expect(personState(6, 'moving')).toBe('swept');
    expect(personState(24, 'moving')).toBe('swept');
  });

  it('does not sweep anyone away in still water', () => {
    for (const d of DEPTHS) {
      expect(personState(d.inches, 'still')).not.toBe('swept');
      expect(carState(d.inches, 'still')).not.toBe('swept');
      expect(truckState(d.inches, 'still')).not.toBe('swept');
    }
  });

  it('stalls cars at 6 inches, floats them at a foot, and carries them off in moving water', () => {
    expect(carState(0, 'moving')).toBe('dry');
    expect(carState(3, 'moving')).toBe('wet');
    expect(carState(6, 'still')).toBe('stalled');
    expect(carState(6, 'moving')).toBe('stalled');
    expect(carState(12, 'still')).toBe('floating');
    expect(carState(12, 'moving')).toBe('swept');
  });

  it('carries trucks away only in 2 feet of moving water', () => {
    expect(truckState(18, 'moving')).toBe('wet');
    expect(truckState(24, 'moving')).toBe('swept');
    expect(truckState(24, 'still')).toBe('wet');
  });

  it('never gets safer as moving water gets deeper', () => {
    const rank = { dry: 0, wading: 1, wet: 1, stalled: 2, floating: 3, swept: 4 } as const;
    for (let i = 1; i < DEPTHS.length; i++) {
      const a = DEPTHS[i - 1]!.inches;
      const b = DEPTHS[i]!.inches;
      expect(rank[personState(b, 'moving')]).toBeGreaterThanOrEqual(rank[personState(a, 'moving')]);
      expect(rank[carState(b, 'moving')]).toBeGreaterThanOrEqual(rank[carState(a, 'moving')]);
      expect(rank[truckState(b, 'moving')]).toBeGreaterThanOrEqual(rank[truckState(a, 'moving')]);
    }
  });
});

describe('physics of moving water (NWS)', () => {
  it('pushes four times as hard at twice the speed', () => {
    expect(relativePush(2)).toBe(4);
    expect(relativePush(3)).toBe(9);
  });

  it('floats a small car: a foot of displaced water outweighs it', () => {
    expect(displacedPerFoot()).toBe(4805);
    expect(displacedPerFoot()).toBeGreaterThan(SMALL_CAR.weightLb);
  });
});

describe('metric conversions', () => {
  it('matches each depth step to the nearest centimeter', () => {
    for (const d of DEPTHS) expect(d.cm).toBe(Math.round(d.inches * 2.54));
  });
});

describe('focus parsing', () => {
  it('reads depths and currents', () => {
    expect(parseFocus('6')).toEqual({ inches: 6, current: 'moving' });
    expect(parseFocus('12in')).toEqual({ inches: 12, current: 'moving' });
    expect(parseFocus('1ft')).toEqual({ inches: 12, current: 'moving' });
    expect(parseFocus('2 ft still')).toEqual({ inches: 24, current: 'still' });
    expect(parseFocus('still')).toEqual({ inches: 6, current: 'still' });
    expect(parseFocus(undefined)).toEqual({ inches: 6, current: 'moving' });
    expect(parseFocus('10')).toEqual({ inches: 12, current: 'moving' });
  });
});
