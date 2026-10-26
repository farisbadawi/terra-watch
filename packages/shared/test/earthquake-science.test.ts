import { describe, expect, it } from 'vitest';
import {
  depthClass,
  energyRatio,
  energyStepSentence,
  familiarComparison,
  formatTnt,
  friendlyNumber,
  intensityDescription,
  magnitudeClass,
  toRoman,
} from '../src/science/earthquake';

describe('energy math', () => {
  it('releases about 32 times more energy per whole magnitude step', () => {
    expect(energyRatio(6.1, 5.1)).toBeCloseTo(31.62, 1);
    expect(energyRatio(7, 5)).toBeCloseTo(1000, 0);
  });

  it('matches the classic Hiroshima comparison at magnitude 6', () => {
    expect(formatTnt(6)).toBe('15 kilotons of TNT');
    expect(familiarComparison(6)).toBe('about the same energy as the Hiroshima atomic bomb');
  });

  it('expresses big quakes as multiples of a benchmark', () => {
    expect(familiarComparison(7)).toBe('about 32 times the energy of the Hiroshima atomic bomb');
  });

  it('expresses smaller quakes as a share of the next benchmark', () => {
    expect(familiarComparison(5.5)).toBe('about 18% of the energy of the Hiroshima atomic bomb');
  });

  it('returns null when no benchmark is close enough', () => {
    expect(familiarComparison(4.6)).toBeNull();
  });

  it('builds the one step comparison sentence', () => {
    expect(energyStepSentence(6.1)).toBe(
      'A magnitude 6.1 releases about 32 times more energy than a 5.1, and about 1,000 times more than a 4.1.',
    );
  });

  it('rounds to friendly figures', () => {
    expect(friendlyNumber(31.62)).toBe('32');
    expect(friendlyNumber(1000)).toBe('1,000');
    expect(friendlyNumber(31622)).toBe('32,000');
    expect(friendlyNumber(4.18)).toBe('4.2');
  });
});

describe('classifications', () => {
  it('classifies magnitude with USGS class names', () => {
    expect(magnitudeClass(2.9)).toBe('Micro');
    expect(magnitudeClass(5.2)).toBe('Moderate');
    expect(magnitudeClass(8.0)).toBe('Great');
  });

  it('classifies depth', () => {
    expect(depthClass(10)).toBe('shallow');
    expect(depthClass(150)).toBe('intermediate');
    expect(depthClass(600)).toBe('deep');
  });

  it('describes intensity in everyday terms', () => {
    expect(toRoman(6.4)).toBe('VI');
    expect(intensityDescription(6.4).label).toBe('Strong');
    expect(intensityDescription(0).label).toBe('Not felt');
  });
});
