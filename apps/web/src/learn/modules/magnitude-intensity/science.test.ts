import { describe, expect, it } from 'vitest';
import {
  caveatsFor,
  depthFromSlider,
  distanceForIntensity,
  energy,
  intensityAt,
  intensityAtHypocentral,
  intensityBands,
  intensityLevel,
  intensitySigma,
  MMI_COLORS,
  parseFocus,
  roomFor,
  scenarioForLevel,
  sliderFromDepth,
  type RoomState,
} from './science';

describe('Allen, Wald and Worden (2012) hypocentral intensity equation', () => {
  // Reference values from an independent port of OpenQuake's AllenEtAl2012Rhypo.
  it.each([
    [6.5, 10, 7.7269, 1.1307],
    [6.5, 50, 5.8603, 0.8842],
    [6.5, 100, 4.959, 0.8384],
    [6.5, 200, 4.0455, 0.8248],
    [5.0, 10, 5.9736, 1.1307],
    [7.9, 10, 8.2577, 1.1307],
    [7.0, 30, 7.1583, 0.9562],
  ])('M%f at %f km gives MMI %f (sigma %f)', (m, r, mmi, sigma) => {
    expect(intensityAtHypocentral(m, r)).toBeCloseTo(mmi, 3);
    expect(intensitySigma(r)).toBeCloseTo(sigma, 3);
  });

  it('uses the straight line distance to the hypocenter', () => {
    expect(intensityAt(6.5, 30, 40)).toBeCloseTo(intensityAtHypocentral(6.5, 50), 6);
  });

  it('weakens with distance and depth, strengthens with magnitude', () => {
    for (let r = 0; r < 400; r += 5) {
      expect(intensityAt(6.5, r + 5, 10)).toBeLessThan(intensityAt(6.5, r, 10));
    }
    expect(intensityAt(6.5, 0, 100)).toBeLessThan(intensityAt(6.5, 0, 10));
    expect(intensityAt(7.5, 40, 10)).toBeGreaterThan(intensityAt(6.5, 40, 10));
  });

  it('never reports less than I', () => {
    expect(intensityAt(4, 600, 600)).toBe(1);
  });

  it('inverts cleanly: the distance for a level gives back that level', () => {
    const r = distanceForIntensity(7, 10, 6)!;
    expect(intensityAt(7, r, 10)).toBeCloseTo(6, 4);
    expect(distanceForIntensity(5, 300, 8)).toBeNull();
  });

  it('draws nested bands, strongest innermost', () => {
    const bands = intensityBands(7, 10);
    expect(bands.length).toBeGreaterThan(4);
    for (let i = 1; i < bands.length; i++)
      expect(bands[i]!.radiusKm).toBeLessThan(bands[i - 1]!.radiusKm);
  });

  it('flags values outside the fitted range', () => {
    expect(caveatsFor(6.5, 50)).toHaveLength(0);
    expect(caveatsFor(9, 50).map((c) => c.kind)).toEqual(['magnitude']);
    expect(caveatsFor(6.5, 600).map((c) => c.kind)).toEqual(['distance']);
  });
});

describe('magnitude energy ladder', () => {
  it('is about 32 times per whole step and 1,000 times per two', () => {
    expect(energy.ratio(7, 6)).toBeCloseTo(31.62, 1);
    expect(energy.ratio(8, 6)).toBeCloseTo(1000, 6);
  });
});

describe('focus parsing', () => {
  it('reads magnitudes, intensities, and depth words', () => {
    expect(parseFocus('6.5')).toEqual({ magnitude: 6.5 });
    expect(parseFocus('M7')).toEqual({ magnitude: 7 });
    expect(parseFocus('VIII')).toEqual({ mmi: 8 });
    expect(parseFocus('8')).toEqual({ mmi: 8 });
    expect(parseFocus('mmi 4')).toEqual({ mmi: 4 });
    expect(parseFocus('deep')).toEqual({ depthKm: 600 });
    expect(parseFocus('shallow')).toEqual({ depthKm: 10 });
    expect(parseFocus('nonsense')).toEqual({});
    expect(parseFocus(undefined)).toEqual({});
  });

  it('builds a scenario that lands on the requested intensity', () => {
    for (const level of [3, 5, 7, 8]) {
      const s = scenarioForLevel(level, 6.5, 10);
      expect(intensityLevel(intensityAt(s.magnitude, s.epicentralKm, 10))).toBe(level);
    }
    // VIII is out of reach for a 5.0, so the magnitude rises.
    expect(scenarioForLevel(8, 5, 10).magnitude).toBeGreaterThan(5);
  });
});

describe('controls and illustration', () => {
  it('maps the depth slider both ways', () => {
    expect(depthFromSlider(0)).toBe(1);
    expect(depthFromSlider(1)).toBe(700);
    for (const d of [10, 70, 300, 600]) expect(depthFromSlider(sliderFromDepth(d))).toBe(d);
  });

  it('never makes the room less damaged as intensity rises', () => {
    const keys: (keyof RoomState)[] = ['objects', 'picture', 'bookcase', 'cracks', 'frame'];
    for (let level = 2; level <= 12; level++)
      for (const k of keys)
        expect(Number(roomFor(level)[k])).toBeGreaterThanOrEqual(Number(roomFor(level - 1)[k]));
  });

  it('uses a ramp that gets lighter at every step', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (let i = 1; i < MMI_COLORS.length; i++)
      expect(lum(MMI_COLORS[i]!)).toBeGreaterThan(lum(MMI_COLORS[i - 1]!));
  });
});
