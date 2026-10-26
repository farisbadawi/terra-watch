import { describe, expect, it } from 'vitest';
import {
  fallBandFor,
  fallSpeedText,
  formatSize,
  HAIL_RAMP,
  HAIL_RAMP_LIGHT,
  HAIL_SIZES,
  nearestSize,
  parseInches,
  poundsAndOunces,
  RECORD,
  severityFor,
  sizeFor,
} from './science';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

describe('NWS hail size chart', () => {
  it('lists every size from pea to the record, in increasing order', () => {
    expect(HAIL_SIZES).toHaveLength(16);
    for (let i = 1; i < HAIL_SIZES.length; i++) {
      expect(HAIL_SIZES[i]!.inches).toBeGreaterThan(
        HAIL_SIZES[i - 1]!.inchesMax ?? HAIL_SIZES[i - 1]!.inches,
      );
    }
    expect(new Set(HAIL_SIZES.map((s) => s.id)).size).toBe(16);
    expect(new Set(HAIL_SIZES.map((s) => s.label)).size).toBe(16);
  });

  it('uses the NWS table values', () => {
    const inches = Object.fromEntries(HAIL_SIZES.map((s) => [s.id, s.inches]));
    expect(inches).toMatchObject({
      pea: 0.25,
      penny: 0.75,
      nickel: 0.88,
      quarter: 1,
      'golf-ball': 1.75,
      lime: 2,
      'tennis-ball': 2.5,
      baseball: 2.75,
      softball: 4,
      grapefruit: 4.5,
      record: 8,
    });
    expect(formatSize(sizeFor('pea'))).toBe('0.25 to 0.375');
    expect(formatSize(sizeFor('cd'))).toBe('4.75 to 5.00');
    expect(formatSize(sizeFor('golf ball'), 'cm')).toBe('4.4');
  });

  it('draws the severe line at 1 inch and significant severe at 2 inches', () => {
    expect(severityFor(0.88)).toBe('not-severe');
    expect(severityFor(1)).toBe('severe');
    expect(severityFor(1.75)).toBe('severe');
    expect(severityFor(2)).toBe('significant');
    expect(severityFor(8)).toBe('significant');
  });

  it('matches the NSSL fall speed ranges and covers every chart size', () => {
    expect(fallSpeedText(fallBandFor(0.75)!)).toBe('9 to 25');
    expect(fallSpeedText(fallBandFor(1)!)).toBe('25 to 40');
    expect(fallSpeedText(fallBandFor(1.75)!)).toBe('25 to 40');
    expect(fallSpeedText(fallBandFor(2)!)).toBe('44 to 72');
    expect(fallSpeedText(fallBandFor(4)!)).toBe('44 to 72');
    expect(fallSpeedText(fallBandFor(4.5)!)).toBe('over 100');
    expect(fallSpeedText(fallBandFor(4.5)!, 'kmh')).toBe('over 161');
    expect(fallBandFor(1.9)).toBeNull();
    for (const s of HAIL_SIZES) expect(fallBandFor(s.inches)).not.toBeNull();
  });

  it('keeps the record facts consistent', () => {
    expect(poundsAndOunces(RECORD.weightLb)).toEqual({ pounds: 1, ounces: 15 });
    expect(RECORD.diameterIn).toBeGreaterThan(RECORD.previous.diameter.inches);
    expect(RECORD.weightLb).toBeGreaterThan(RECORD.previous.weight.pounds);
    expect(RECORD.previous.circumferenceIn).toBeGreaterThan(RECORD.circumferenceIn);
  });

  it('ramps lightness monotonically, one color per size', () => {
    expect(HAIL_RAMP).toHaveLength(HAIL_SIZES.length);
    for (let i = 1; i < HAIL_RAMP.length; i++) {
      expect(luminance(HAIL_RAMP[i]!)).toBeGreaterThan(luminance(HAIL_RAMP[i - 1]!));
      expect(luminance(HAIL_RAMP_LIGHT[i]!)).toBeLessThan(luminance(HAIL_RAMP_LIGHT[i - 1]!));
    }
    expect(HAIL_RAMP_LIGHT).toHaveLength(HAIL_SIZES.length);
  });
});

describe('focus parsing', () => {
  it('reads sizes in many notations', () => {
    expect(parseInches('1.75')).toBe(1.75);
    expect(parseInches('1.75in')).toBe(1.75);
    expect(parseInches('2"')).toBe(2);
    expect(parseInches('3/4')).toBe(0.75);
    expect(parseInches('1 3/4')).toBe(1.75);
    expect(parseInches('1¾')).toBe(1.75);
    expect(parseInches('2.54 cm')).toBeCloseTo(1);
    expect(parseInches('golf ball')).toBeNull();
    expect(parseInches('1.75 apples')).toBeNull();
  });

  it('snaps sizes to the nearest chart entry', () => {
    expect(sizeFor('1.75').id).toBe('golf-ball');
    expect(sizeFor('1.75in').id).toBe('golf-ball');
    expect(sizeFor('2"').id).toBe('lime');
    expect(sizeFor('0.75').id).toBe('penny');
    expect(sizeFor('0.3').id).toBe('pea');
    expect(sizeFor('44 mm').id).toBe('golf-ball');
    expect(sizeFor('6').id).toBe('cd');
    expect(sizeFor('7.9').id).toBe('record');
    expect(nearestSize(5).id).toBe('cd');
  });

  it('reads object names forgivingly', () => {
    expect(sizeFor('golf ball').id).toBe('golf-ball');
    expect(sizeFor('golf-ball').id).toBe('golf-ball');
    expect(sizeFor('Golf ball size hail').id).toBe('golf-ball');
    expect(sizeFor('quarter').id).toBe('quarter');
    expect(sizeFor('Softball').id).toBe('softball');
    expect(sizeFor('record').id).toBe('record');
    expect(sizeFor('vivian').id).toBe('record');
    expect(sizeFor('ping-pong').id).toBe('ping-pong');
  });

  it('defaults to golf ball', () => {
    expect(sizeFor(undefined).id).toBe('golf-ball');
    expect(sizeFor('nonsense').id).toBe('golf-ball');
  });
});
