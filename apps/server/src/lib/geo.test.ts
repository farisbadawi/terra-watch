import type { AreaGeometry } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { areaAnchor, asArea, haversineKm, mergeAreas, simplifyArea, simplifyLine } from './geo';

const polygon = (ring: number[][]) => ({ type: 'Polygon', coordinates: [ring] }) as AreaGeometry;

describe('geo helpers', () => {
  it('measures great circle distance', () => {
    // Toronto to Montreal is about 504 km.
    expect(haversineKm([-79.38, 43.65], [-73.57, 45.5])).toBeGreaterThan(495);
    expect(haversineKm([-79.38, 43.65], [-73.57, 45.5])).toBeLessThan(515);
  });

  it('anchors an area at its bounding box center', () => {
    expect(
      areaAnchor(
        polygon([
          [0, 0],
          [10, 0],
          [10, 4],
          [0, 4],
          [0, 0],
        ]),
      ),
    ).toEqual([5, 2]);
  });

  it('simplifies nearly straight lines and keeps corners', () => {
    const line = [
      [0, 0],
      [1, 0.0001],
      [2, 0],
      [2, 2],
    ];
    expect(simplifyLine(line, 0.01)).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
    ]);
  });

  it('drops rings that collapse and rounds coordinates', () => {
    const tiny = polygon([
      [0, 0],
      [0.00001, 0],
      [0, 0.00001],
      [0, 0],
    ]);
    expect(simplifyArea(tiny, 0.01).coordinates).toEqual([]);
  });

  it('merges areas and unwraps geometry collections', () => {
    const a = polygon([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ]);
    expect(mergeAreas([a, a])?.type).toBe('MultiPolygon');
    expect(asArea({ type: 'GeometryCollection', geometries: [] })).toBeNull();
    expect(asArea({ type: 'Point', coordinates: [0, 0] })).toBeNull();
    expect(asArea(a)).toBe(a);
  });
});
