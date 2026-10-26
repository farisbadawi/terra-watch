import { describe, expect, it } from 'vitest';
import {
  ARC_SLAB_DEPTH_KM,
  BOUNDARIES,
  DEPTH_COLORS,
  depthClass,
  hypocenters,
  MAX_QUAKE_DEPTH_KM,
  parseFocus,
  slabPath,
  slabXAtDepth,
  type BoundaryKind,
} from './science';

describe('earthquake depths by boundary', () => {
  it('keeps ridge earthquakes within 30 km and transform ones within 20 km', () => {
    for (const q of hypocenters('divergent')) expect(q.depth).toBeLessThanOrEqual(30);
    for (const q of hypocenters('transform')) expect(q.depth).toBeLessThanOrEqual(20);
  });

  it('only subduction zones have intermediate and deep earthquakes', () => {
    const deep = (k: BoundaryKind) =>
      hypocenters(k).filter((q) => depthClass(q.depth) === 'deep').length;
    expect(deep('convergent')).toBeGreaterThan(5);
    expect(deep('divergent')).toBe(0);
    expect(deep('transform')).toBe(0);
    for (const q of hypocenters('convergent'))
      expect(q.depth).toBeLessThanOrEqual(MAX_QUAKE_DEPTH_KM);
  });

  it('matches the stated deepest depth for each boundary', () => {
    expect(BOUNDARIES.divergent.deepestKm).toBe(30);
    expect(BOUNDARIES.transform.deepestKm).toBe(20);
    expect(BOUNDARIES.convergent.deepestKm).toBe(700);
  });

  it('is the same picture every time', () => {
    expect(hypocenters('convergent')).toEqual(hypocenters('convergent'));
  });
});

describe('slab geometry', () => {
  it('sinks steadily and steepens with depth', () => {
    const path = slabPath();
    for (let i = 1; i < path.length; i++) {
      expect(path[i]!.z).toBeGreaterThan(path[i - 1]!.z);
      expect(path[i]!.dip).toBeGreaterThanOrEqual(path[i - 1]!.dip);
    }
    expect(path[path.length - 1]!.z).toBeGreaterThanOrEqual(700);
  });

  it('puts the volcanic arc above the 100 km slab depth, inland of the trench', () => {
    const x = slabXAtDepth(ARC_SLAB_DEPTH_KM);
    expect(x).toBeGreaterThan(100);
    expect(x).toBeLessThan(400);
  });
});

describe('focus and colors', () => {
  it('reads boundary names and examples', () => {
    expect(parseFocus('divergent')).toBe('divergent');
    expect(parseFocus('Mid-Atlantic Ridge')).toBe('divergent');
    expect(parseFocus('subduction')).toBe('convergent');
    expect(parseFocus('japan trench')).toBe('convergent');
    expect(parseFocus('san-andreas')).toBe('transform');
    expect(parseFocus(undefined)).toBe('convergent');
  });

  it('darkens the earthquake color with depth (one hue, monotone lightness)', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    expect(lum(DEPTH_COLORS.shallow)).toBeGreaterThan(lum(DEPTH_COLORS.intermediate));
    expect(lum(DEPTH_COLORS.intermediate)).toBeGreaterThan(lum(DEPTH_COLORS.deep));
  });
});
