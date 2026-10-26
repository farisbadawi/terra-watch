import { describe, expect, it } from 'vitest';
import { clampSeverity, earthquakeSeverity } from '../src/severity';

const quake = (
  magnitude: number | null,
  alert: 'green' | 'yellow' | 'orange' | 'red' | null = null,
  depthKm = 10,
) => earthquakeSeverity({ magnitude, alert, depthKm });

describe('earthquakeSeverity', () => {
  it.each([
    [2.5, 0],
    [3.99, 0],
    [4.0, 1],
    [4.9, 1],
    [5.0, 2],
    [5.99, 2],
    [6.0, 3],
    [6.9, 3],
    [7.0, 4],
    [9.1, 4],
  ] as const)('maps magnitude %s to severity %s', (magnitude, expected) => {
    expect(quake(magnitude)).toBe(expected);
  });

  it('treats a missing magnitude as minor', () => {
    expect(quake(null)).toBe(0);
  });

  it('raises severity for yellow, orange, and red PAGER alerts', () => {
    expect(quake(5.4, 'yellow')).toBe(3);
    expect(quake(5.4, 'orange')).toBe(4);
    expect(quake(4.2, 'red')).toBe(4);
  });

  it('never lowers magnitude based severity because of a green alert', () => {
    expect(quake(6.5, 'green')).toBe(3);
    expect(quake(3.0, 'green')).toBe(1);
  });

  it('caps deep focus quakes with a green alert at High', () => {
    expect(quake(7.6, 'green', 580)).toBe(3);
    // Without a PAGER assessment we do not second guess the magnitude.
    expect(quake(7.6, null, 580)).toBe(4);
    // A non green alert means PAGER expects real impact, so no cap.
    expect(quake(7.6, 'orange', 580)).toBe(4);
  });
});

describe('clampSeverity', () => {
  it('rounds and clamps into the 0 to 4 range', () => {
    expect(clampSeverity(-3)).toBe(0);
    expect(clampSeverity(2.4)).toBe(2);
    expect(clampSeverity(2.6)).toBe(3);
    expect(clampSeverity(11)).toBe(4);
  });
});
