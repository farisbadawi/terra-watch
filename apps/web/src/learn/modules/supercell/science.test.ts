import { describe, expect, it } from 'vitest';
import { makeCamera, project } from './projection';
import {
  CAPE,
  levelOf,
  MODE_COPY,
  rotationStrength,
  SHEAR,
  STAGE_COLORS,
  STAGES,
  stageFor,
  stormMode,
  TORNADIC_SHARE_AS_FEW_AS,
  updraftStrength,
} from './science';

describe('supercell stages', () => {
  it('has six ordered stages with unique ids and one color each', () => {
    expect(STAGES.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(STAGES.map((s) => s.id)).size).toBe(STAGES.length);
    expect(STAGE_COLORS).toHaveLength(STAGES.length);
  });

  it('reads focus values by id, name, alias, and number', () => {
    expect(stageFor('rfd').id).toBe('rfd');
    expect(stageFor('Downdraft').id).toBe('rfd');
    expect(stageFor('rear-flank downdraft').id).toBe('rfd');
    expect(stageFor('Rear Flank Downdraft').id).toBe('rfd');
    expect(stageFor('wind_shear').id).toBe('shear');
    expect(stageFor('meso').id).toBe('mesocyclone');
    expect(stageFor('tornadogenesis').id).toBe('tornado');
    expect(stageFor('1').id).toBe('ingredients');
    expect(stageFor('stage 3').id).toBe('tilt');
    expect(stageFor('6').id).toBe('tornado');
  });

  it('falls back to the mesocyclone for missing or unknown focus values', () => {
    expect(stageFor(undefined).id).toBe('mesocyclone');
    expect(stageFor('').id).toBe('mesocyclone');
    expect(stageFor('9').id).toBe('mesocyclone');
    expect(stageFor('hurricane').id).toBe('mesocyclone');
  });

  it('never uses en or em dashes in copy', () => {
    const dashes = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
    const copy = [
      ...STAGES.flatMap((s) => [s.title, s.summary, s.name]),
      ...Object.values(MODE_COPY).flatMap((m) => [m.title, m.body]),
    ];
    for (const text of copy) expect(text).not.toMatch(dashes);
  });
});

describe('teaching model', () => {
  it('has no rotation without shear or without instability', () => {
    expect(rotationStrength(0, 3000)).toBe(0);
    expect(rotationStrength(60, 0)).toBe(0);
    expect(levelOf(rotationStrength(0, 3000))).toBe('none');
  });

  it('grows with shear and with instability, and stays between 0 and 1', () => {
    expect(rotationStrength(50, 2500)).toBeGreaterThan(rotationStrength(30, 2500));
    expect(rotationStrength(50, 4000)).toBeGreaterThan(rotationStrength(50, 1000));
    expect(rotationStrength(SHEAR.max, CAPE.max)).toBe(1);
    expect(rotationStrength(200, 20000)).toBe(1);
  });

  it('gives the updraft a square root response to CAPE', () => {
    expect(updraftStrength(CAPE.max / 4)).toBeCloseTo(0.5);
    expect(updraftStrength(CAPE.max)).toBe(1);
  });

  it('matches the SPC guide: supercells commonly with 35 to 40 kt of shear or more', () => {
    expect(stormMode(SHEAR.supercellFrom, 2000)).toBe('supercell');
    expect(stormMode(30, 2000)).toBe('organizing');
    expect(stormMode(10, 2000)).toBe('disorganized');
    expect(stormMode(50, 0)).toBe('no-storm');
  });

  it('keeps the tornadic share honest: only a minority of supercells', () => {
    expect(TORNADIC_SHARE_AS_FEW_AS).toBeLessThan(0.5);
  });
});

describe('scene camera', () => {
  it('projects the target to the chosen screen point and keeps up as up', () => {
    const cam = makeCamera({ pos: [-10, -20, 4], target: [0, 0, 3], focal: 800, cx: 480, cy: 260 });
    const o = { x: 0, y: 0, d: 0 };
    project(cam, 0, 0, 3, o);
    expect(o.x).toBeCloseTo(480);
    expect(o.y).toBeCloseTo(260);
    const low = project(cam, 0, 0, 0, { x: 0, y: 0, d: 0 }).y;
    const high = project(cam, 0, 0, 8, { x: 0, y: 0, d: 0 }).y;
    expect(high).toBeLessThan(low);
  });
});
