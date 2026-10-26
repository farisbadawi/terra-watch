import { describe, expect, it } from 'vitest';
import {
  CHILE_1960,
  COMPARISONS,
  depthFromSlider,
  heightFactor,
  parseFocus,
  profileDepth,
  profilePosition,
  sliderFromDepth,
  speedKmh,
  speedMph,
  speedMs,
  speedVerdict,
  wavelengthFactor,
} from './science';

describe('shallow water wave speed, c = sqrt(g d)', () => {
  it('matches NOAA: almost 765 km/h (475 mph) in 4,600 m of water', () => {
    expect(speedKmh(4600)).toBeCloseTo(765, -1);
    expect(speedMph(4600)).toBeGreaterThan(470);
    expect(speedMph(4600)).toBeLessThan(476);
  });

  it('matches tsunami.gov: about 475 mph in 15,000 feet of water', () => {
    expect(speedMph(15000 * 0.3048)).toBeCloseTo(475, -1);
  });

  it('slows to car speeds near shore, as NOAA describes (30 to 50 km/h)', () => {
    expect(speedKmh(10)).toBeGreaterThan(30);
    expect(speedKmh(20)).toBeLessThan(51);
  });

  it('doubles when the water is four times deeper', () => {
    expect(speedMs(4000) / speedMs(1000)).toBeCloseTo(2, 10);
  });
});

describe("shoaling: Green's law and wavelength", () => {
  it('grows height with depth to the power minus 1/4', () => {
    expect(heightFactor(4000)).toBe(1);
    expect(heightFactor(250)).toBeCloseTo(2, 10); // 16 times shallower
    expect(heightFactor(10, 4000)).toBeCloseTo(400 ** 0.25, 10);
  });

  it('shortens the wavelength with the speed', () => {
    expect(wavelengthFactor(1000)).toBeCloseTo(0.5, 10);
    expect(wavelengthFactor(10) / wavelengthFactor(40)).toBeCloseTo(speedMs(10) / speedMs(40), 10);
  });
});

describe('familiar comparisons', () => {
  it('uses the published speeds', () => {
    const byId = Object.fromEntries(COMPARISONS.map((c) => [c.id, c.kmh]));
    expect(byId.jet).toBe(985);
    expect(byId.sprinter).toBeCloseTo(37.58, 2);
  });

  it('describes the speed in plain words at both ends', () => {
    expect(speedVerdict(5000)).toMatch(/jetliner/);
    expect(speedVerdict(10)).toMatch(/sprinter/);
  });
});

describe('the 1960 Chile tsunami', () => {
  it('reached Hawaii before Japan, the same day', () => {
    const [hawaii, japan] = CHILE_1960.arrivals;
    expect(hawaii!.hours).toBe(15);
    expect(japan!.hours).toBe(22);
    expect(CHILE_1960.magnitude).toBe(9.5);
  });
});

describe('controls and scene', () => {
  it('maps the log depth slider both ways', () => {
    expect(depthFromSlider(0)).toBe(10);
    expect(depthFromSlider(1)).toBe(7000);
    for (const d of [10, 50, 200, 1000, 4000]) expect(depthFromSlider(sliderFromDepth(d))).toBe(d);
  });

  it('draws a sea floor that only gets shallower toward shore', () => {
    expect(profileDepth(0)).toBeCloseTo(7000, 6);
    for (let u = 0; u < 1; u += 0.01) expect(profileDepth(u + 0.01)).toBeLessThan(profileDepth(u));
    for (const d of [10, 100, 1000, 6000])
      expect(profileDepth(profilePosition(d))).toBeCloseTo(d, 3);
  });

  it('reads focus values', () => {
    expect(parseFocus('4000')).toEqual({ depthM: 4000 });
    expect(parseFocus('4,000 m')).toEqual({ depthM: 4000 });
    expect(parseFocus('2km')).toEqual({ depthM: 2000 });
    expect(parseFocus('shore')).toEqual({ depthM: 10 });
    expect(parseFocus('99999')).toEqual({ depthM: 7000 });
    expect(parseFocus('warning')).toEqual({});
  });
});
