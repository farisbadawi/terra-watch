import { describe, expect, it } from 'vitest';
import { coordinate, depth, magnitude, relativeTime, shortAge, utcTime } from './format';
import { initialView, regionFromTimeZone } from './region';

const now = Date.UTC(2026, 9, 26, 12, 0, 0);
const ago = (ms: number) => new Date(now - ms).toISOString();

describe('format', () => {
  it('formats relative and compact ages', () => {
    expect(relativeTime(ago(10_000), now)).toBe('just now');
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 min ago');
    expect(relativeTime(ago(26 * 3_600_000), now)).toBe('yesterday');
    expect(relativeTime(ago(4 * 86_400_000), now)).toBe('4 days ago');
    expect(shortAge(ago(3 * 3_600_000), now)).toBe('3h');
    expect(shortAge(ago(2 * 86_400_000), now)).toBe('2d');
  });

  it('formats UTC times, magnitudes, depths, and coordinates', () => {
    expect(utcTime('2026-10-26T19:38:04.946Z')).toBe('2026-10-26 19:38:04 UTC');
    expect(magnitude(6.149)).toBe('6.1');
    expect(magnitude(null)).toBe('?');
    expect(depth(7.93)).toBe('7.9 km');
    expect(depth(641.8)).toBe('642 km');
    expect(coordinate(-3.25, 10.5)).toBe('3.25°S  10.50°E');
  });
});

describe('regionFromTimeZone', () => {
  it('uses the zone table when the zone is known', () => {
    expect(regionFromTimeZone('America/Toronto')).toMatchObject({ lat: 43.6, lon: -79.4 });
    expect(regionFromTimeZone('Asia/Calcutta').lat).toBeCloseTo(22.5);
  });

  it('falls back to the UTC offset for unknown zones', () => {
    expect(regionFromTimeZone('Etc/GMT+5', 300)).toMatchObject({ lat: 25, lon: -75 });
  });
});

describe('initialView', () => {
  it('honors a valid ?at= deep link and ignores a malformed one', () => {
    expect(initialView('?at=35.7,139.7')).toMatchObject({ lat: 35.7, lon: 139.7 });
    expect(initialView('?at=999,0').zone).not.toBeNull();
    expect(initialView('?at=banana').lat).not.toBeNaN();
  });
});
