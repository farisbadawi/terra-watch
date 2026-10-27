import { describe, expect, it } from 'vitest';
import { unwrap } from './geo';

describe('unwrap', () => {
  it('keeps a track continuous across the 180 degree meridian', () => {
    expect(
      unwrap([
        [176, 14],
        [179, 15],
        [-178, 16],
        [-175, 17],
      ]),
    ).toEqual([
      [176, 14],
      [179, 15],
      [182, 16],
      [185, 17],
    ]);
  });
  it('leaves ordinary tracks alone', () => {
    expect(
      unwrap([
        [-100, 20],
        [-98, 21],
      ]),
    ).toEqual([
      [-100, 20],
      [-98, 21],
    ]);
  });
});
