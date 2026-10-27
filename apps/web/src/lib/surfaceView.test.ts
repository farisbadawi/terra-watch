import { describe, expect, it } from 'vitest';
import { globeHeightForZoom, zoomForGlobeHeight } from './surfaceView';

describe('surface view conversion', () => {
  it('round trips', () => {
    const z = zoomForGlobeHeight(12_000, 29.76, 1440);
    expect(globeHeightForZoom(z, 29.76, 1440)).toBeCloseTo(12_000, 3);
  });
  it('keeps the same ground width: 12 km up over Houston at 1,440 px is about 9.6 m per pixel, zoom 12.8', () => {
    const z = zoomForGlobeHeight(12_000, 29.76, 1440);
    const metersPerPixel = (40_075_016.686 * Math.cos((29.76 * Math.PI) / 180)) / (512 * 2 ** z);
    expect(metersPerPixel * 1440).toBeCloseTo(12_000 * 1.1547, 0);
    expect(z).toBeCloseTo(12.79, 1);
  });
});
