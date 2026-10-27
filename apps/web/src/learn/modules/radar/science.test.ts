import { describe, expect, it } from 'vitest';
import {
  beamHeightKm,
  beamWidthKm,
  ccClass,
  ccColor,
  CHECKLIST,
  checklistDone,
  classifyCouplet,
  DBZ_BANDS,
  DBZ_COLORS,
  dbzBand,
  dbzColor,
  dbzStep,
  formatRainRate,
  isDebrisSignature,
  KM_PER_MILE,
  MILESTONES,
  milestoneAt,
  parseFocus,
  radialComponent,
  rainRate,
  rankine,
  rotationalVelocity,
  SCENARIO_ORDER,
  SCENARIOS,
  STORM_MINUTES,
  velColor,
  velDirection,
  VERDICTS,
  FT_PER_KM,
} from './science';
import { roundOrder } from './scenarios';

describe('reflectivity', () => {
  it('uses the standard NWS table: 15 colors, 5 dBZ apart, from 5 to 75', () => {
    expect(DBZ_COLORS).toHaveLength(15);
    DBZ_COLORS.forEach((c, i) => expect(c.dbz).toBe(5 + i * 5));
    expect(dbzColor(4.9)).toBeNull();
    expect(dbzColor(52)).toEqual([0xfd, 0, 0]);
    expect(dbzColor(67)).toEqual([0xf8, 0x00, 0xfd]);
    expect(dbzColor(90)).toEqual([0xfd, 0xfd, 0xfd]);
    expect(dbzStep(47)).toBe(45);
  });

  it("follows JetStream's bands", () => {
    expect(dbzBand(12).id).toBe('clutter');
    expect(dbzBand(30).id).toBe('light');
    expect(dbzBand(45).id).toBe('moderate');
    expect(dbzBand(55).id).toBe('heavy');
    expect(dbzBand(70).id).toBe('extreme');
    // Bands tile the drawn scale with no gaps.
    for (let i = 1; i < DBZ_BANDS.length; i++) {
      expect(DBZ_BANDS[i]!.from).toBe(DBZ_BANDS[i - 1]!.to);
    }
  });

  it("matches JetStream's hourly rain rates", () => {
    expect(rainRate(10)).toBeNull();
    expect(rainRate(45)?.inHr).toBe(0.92);
    expect(rainRate(52)?.inHr).toBe(1.9);
    expect(rainRate(70)?.plus).toBe(true);
    expect(formatRainRate(10)).toBe('no rain reaching the ground');
    expect(formatRainRate(40)).toBe('about 0.45 inches an hour');
    expect(formatRainRate(55)).toBe('about 4 inches an hour');
  });
});

describe('velocity', () => {
  it('colors toward the radar green and away red, gray near zero', () => {
    const [r1, g1] = velColor(-70)!;
    expect(g1).toBeGreaterThan(200);
    expect(r1).toBeLessThan(20);
    const [r2, g2] = velColor(70)!;
    expect(r2).toBeGreaterThan(200);
    expect(g2).toBe(0);
    expect(velColor(0)).toEqual([0x77, 0x77, 0x77]);
    expect(velDirection(-12)).toBe('toward');
    expect(velDirection(12)).toBe('away');
    expect(velDirection(0.4)).toBe('across');
  });

  it('measures only the part of the wind along the beam', () => {
    // A target due north of the radar.
    expect(radialComponent(0, 20, 0, 10)).toBeCloseTo(20); // straight away
    expect(radialComponent(0, -20, 0, 10)).toBeCloseTo(-20); // straight toward
    expect(radialComponent(20, 0, 0, 10)).toBeCloseTo(0); // across the beam
    // At 45 degrees the radar sees about 71 percent of the wind.
    expect(radialComponent(20, 0, 10, 10)).toBeCloseTo(20 * Math.SQRT1_2);
    // Never more than the true wind.
    for (const [u, v, x, y] of [
      [3, 4, 1, 2],
      [-7, 2, -3, 9],
      [10, -10, 5, 0.5],
    ] as const) {
      expect(Math.abs(radialComponent(u, v, x, y))).toBeLessThanOrEqual(Math.hypot(u, v) + 1e-9);
    }
  });

  it('spins a Rankine vortex counterclockwise, fastest at the core edge', () => {
    // East of center, counterclockwise flow heads north.
    const [u, v] = rankine(2, 0, 2, 30);
    expect(u).toBeCloseTo(0);
    expect(v).toBeCloseTo(30);
    expect(Math.hypot(...rankine(1, 0, 2, 30))).toBeCloseTo(15);
    expect(Math.hypot(...rankine(4, 0, 2, 30))).toBeCloseTo(15);
    expect(Math.hypot(...rankine(4, 0, 2, 30, true, 2))).toBeCloseTo(7.5);
    expect(rankine(2, 0, 2, 30, false)[1]).toBeCloseTo(-30);
  });

  it('reads rotation the way WDTD defines it', () => {
    expect(rotationalVelocity(-60, 50)).toBe(55);
    expect(classifyCouplet(15, 1, 40)).toBe('none');
    expect(classifyCouplet(55, 0.9, 40)).toBe('tight');
    expect(classifyCouplet(40, 7, 40)).toBe('broad');
  });
});

describe('correlation coefficient', () => {
  it("sorts targets into JetStream's three groups", () => {
    expect(ccClass(0.99)).toBe('uniform');
    expect(ccClass(0.9)).toBe('mixed');
    expect(ccClass(0.8)).toBe('mixed');
    expect(ccClass(0.6)).toBe('non-weather');
  });

  it('draws debris blue and rain pink', () => {
    const debris = ccColor(0.65)!;
    expect(debris[2]).toBeGreaterThan(debris[0]);
    const rain = ccColor(0.99)!;
    expect(rain[0]).toBeGreaterThan(200);
  });

  it('needs all three tells for a debris signature', () => {
    expect(isDebrisSignature(0.6, 50, 'tight')).toBe(true);
    expect(isDebrisSignature(0.6, 50, 'broad')).toBe(false);
    expect(isDebrisSignature(0.6, 30, 'tight')).toBe(false);
    // Hail can dip into the 0.8s: not debris.
    expect(isDebrisSignature(0.86, 65, 'tight')).toBe(false);
  });
});

describe('the beam', () => {
  it('climbs and widens with distance as JetStream describes', () => {
    const at100 = 100 * KM_PER_MILE;
    // "At 100 miles, the beam is nearly 2 miles wide."
    const wideMi = beamWidthKm(at100) / KM_PER_MILE;
    expect(wideMi).toBeGreaterThan(1.6);
    expect(wideMi).toBeLessThan(2);
    // "About 1,000 feet for every 10 miles."
    expect(beamWidthKm(10 * KM_PER_MILE) * FT_PER_KM).toBeGreaterThan(850);
    expect(beamWidthKm(10 * KM_PER_MILE) * FT_PER_KM).toBeLessThan(1050);
    // The lowest beam is roughly 2 miles up at 100 miles.
    const upMi = beamHeightKm(at100) / KM_PER_MILE;
    expect(upMi).toBeGreaterThan(1.6);
    expect(upMi).toBeLessThan(2.4);
    expect(beamHeightKm(20)).toBeLessThan(beamHeightKm(60));
  });
});

describe('timeline and checklist', () => {
  it('runs milestones in order across the storm', () => {
    for (let i = 1; i < MILESTONES.length; i++) {
      expect(MILESTONES[i]!.at).toBeGreaterThan(MILESTONES[i - 1]!.at);
    }
    expect(MILESTONES.at(-1)!.at).toBeLessThan(STORM_MINUTES);
    expect(milestoneAt(33).id).toBe('hook');
  });

  it('warns on the couplet before debris confirms it', () => {
    const at = (id: string) => CHECKLIST.find((s) => s.id === id)!.at;
    expect(at('couplet')).toBeLessThan(at('warning'));
    expect(at('warning')).toBeLessThan(at('debris'));
    expect(checklistDone(0)).toBe(0);
    expect(checklistDone(STORM_MINUTES)).toBe(CHECKLIST.length);
  });
});

describe('game', () => {
  it('has one scenario per verdict', () => {
    const answers = SCENARIO_ORDER.map((id) => SCENARIOS[id].answer);
    expect(new Set(answers).size).toBe(SCENARIO_ORDER.length);
    for (const a of answers) expect(VERDICTS.some((v) => v.id === a)).toBe(true);
  });

  it('shuffles the first four and ends with rotation, then the tornado', () => {
    for (const seed of [1, 2, 3, 9]) {
      const order = roundOrder(seed);
      expect(new Set(order).size).toBe(6);
      expect(order.slice(-2)).toEqual(['broad', 'tornadic']);
    }
    expect(roundOrder(1)).not.toEqual(roundOrder(2));
  });
});

describe('focus', () => {
  it('maps focus strings to sections', () => {
    expect(parseFocus('velocity').section).toBe('velocity');
    expect(parseFocus('radar-reflectivity').section).toBe('reflectivity');
    expect(parseFocus('debris-signature').section).toBe('debris');
    expect(parseFocus('game').section).toBe('game');
    expect(parseFocus('hook')).toEqual({ section: 'growth', minute: 34 });
    expect(parseFocus(undefined).section).toBeNull();
    expect(parseFocus('nonsense').section).toBeNull();
  });
});
