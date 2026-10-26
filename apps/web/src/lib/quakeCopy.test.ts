import { describe, expect, it } from 'vitest';
import { faultStyle, magTypeDescription, placePhrase } from './quakeCopy';

describe('faultStyle', () => {
  it.each([
    [0, 'strike-slip'],
    [175, 'strike-slip'],
    [-170, 'strike-slip'],
    [90, 'reverse'],
    [-90, 'normal'],
    [-118.74, 'normal'],
    [45, 'oblique'],
    [270, 'normal'],
  ] as const)('rake %s is %s', (rake, style) => {
    expect(faultStyle(rake)).toBe(style);
  });
});

describe('magTypeDescription', () => {
  it('is case insensitive and has a fallback', () => {
    expect(magTypeDescription('Mww')).toMatch(/W phase/);
    expect(magTypeDescription(null)).toMatch(/contributing network/);
  });
});

describe('placePhrase', () => {
  it.each([
    ['74 km SE of Rasht, Tajikistan', '74 km SE of Rasht, Tajikistan'],
    ['South of the Fiji Islands', 'south of the Fiji Islands'],
    ['Central Mid-Atlantic Ridge', 'in the central Mid-Atlantic Ridge'],
    ['Bonin Islands, Japan region', 'in the Bonin Islands, Japan region'],
    ['Off the coast of Oregon', 'off the coast of Oregon'],
    ['Tonga', 'in Tonga'],
  ])('%s', (place, phrase) => {
    expect(placePhrase(place)).toBe(phrase);
  });
});
