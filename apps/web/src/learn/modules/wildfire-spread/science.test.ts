import { describe, expect, it } from 'vitest';
import {
  BURNED,
  BURNING,
  CELL_M,
  compassName,
  detections,
  downwind,
  emptyFire,
  FUELS,
  GRID_W,
  hectares,
  hillHeight,
  ignite,
  makeLandscape,
  MODIS_CELLS,
  mulberry32,
  spreadChance,
  stepFire,
  uniformLandscape,
  VIIRS_CELLS,
  type FireConditions,
  type Landscape,
} from './science';

const GRASS = FUELS[1]!;
const calm: FireConditions = { windMph: 0, windFromDeg: 270, slopeDeg: 0, dryness: 'very-dry' };

/** Burns from the center of a test landscape and returns how far it got each way. */
function burn(l: Landscape, c: FireConditions, steps: number, seed = 5) {
  const s = emptyFire(l);
  const cx = Math.floor(l.w / 2);
  const cy = Math.floor(l.h / 2);
  ignite(s, l, cx, cy, 1);
  const rand = mulberry32(seed);
  for (let i = 0; i < steps; i++) stepFire(s, l, c, rand);
  let east = 0;
  let west = 0;
  let north = 0;
  let south = 0;
  for (let k = 0; k < s.cell.length; k++) {
    if (s.cell[k] !== BURNED && s.cell[k] !== BURNING) continue;
    const x = k % l.w;
    const y = (k - x) / l.w;
    east = Math.max(east, x - cx);
    west = Math.max(west, cx - x);
    north = Math.max(north, cy - y);
    south = Math.max(south, y - cy);
  }
  return { s, east, west, north, south };
}

describe('fire spread rules', () => {
  it('spreads downwind faster than upwind', () => {
    const west = { ...calm, windMph: 20, windFromDeg: 270 };
    // A west wind blows toward the east (+x).
    expect(downwind(270).x).toBeCloseTo(1);
    expect(spreadChance(1, 0, 0, GRASS, west)).toBeGreaterThan(spreadChance(-1, 0, 0, GRASS, west));
    expect(spreadChance(1, 0, 0, GRASS, west)).toBeGreaterThan(spreadChance(0, 1, 0, GRASS, west));
    // Over many runs the head of the fire gets much further than its back.
    let ahead = 0;
    let behind = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = burn(uniformLandscape(1, 0, 81, 81), west, 50, seed);
      ahead += r.east;
      behind += r.west;
    }
    expect(ahead).toBeGreaterThan(behind * 3);
  });

  it('runs uphill faster than downhill', () => {
    expect(spreadChance(0, -1, 10, GRASS, calm)).toBeGreaterThan(
      spreadChance(0, 1, -10, GRASS, calm),
    );
    let up = 0;
    let down = 0;
    for (let seed = 1; seed <= 6; seed++) {
      // Uphill is north (toward y = 0) on the tilted test landscape.
      const r = burn(uniformLandscape(1, 25, 81, 81), calm, 50, seed);
      up += r.north;
      down += r.south;
    }
    expect(up).toBeGreaterThan(down * 2);
  });

  it('burns faster in drier fuel and struggles in damp fuel', () => {
    const order = ['damp', 'dry', 'very-dry', 'extreme'] as const;
    const chances = order.map((d) => spreadChance(1, 0, 0, GRASS, { ...calm, dryness: d }));
    for (let i = 1; i < chances.length; i++) expect(chances[i]).toBeGreaterThan(chances[i - 1]!);
    const damp = burn(uniformLandscape(1), { ...calm, dryness: 'damp' }, 80);
    const dry = burn(uniformLandscape(1), { ...calm, dryness: 'extreme' }, 80);
    expect(damp.s.burning).toBe(0);
    expect(dry.s.burned + dry.s.burning).toBeGreaterThan((damp.s.burned + damp.s.burning) * 10);
  });

  it('spreads evenly on flat ground with no wind', () => {
    expect(spreadChance(1, 0, 0, GRASS, calm)).toBeCloseTo(spreadChance(-1, 0, 0, GRASS, calm));
    expect(spreadChance(0, 1, 0, GRASS, calm)).toBeCloseTo(spreadChance(0, -1, 0, GRASS, calm));
  });

  it('never burns cells with no fuel', () => {
    const l = uniformLandscape(1, 0, 41, 41);
    // A fuel break: one column of bare ground east of the ignition.
    for (let y = 0; y < l.h; y++) l.fuel[y * l.w + 25] = 0;
    const r = burn(l, { ...calm, windMph: 30, dryness: 'extreme' }, 200);
    for (let y = 0; y < l.h; y++) expect(r.s.cell[y * l.w + 25]).toBe(0);
    for (let y = 0; y < l.h; y++)
      for (let x = 26; x < l.w; x++) expect(r.s.cell[y * l.w + x]).toBe(0);
    expect(spreadChance(1, 0, 0, FUELS[0]!, calm)).toBe(0);
  });

  it('lets every lit cell burn out eventually', () => {
    const r = burn(uniformLandscape(3, 0, 31, 31), { ...calm, dryness: 'extreme' }, 400);
    expect(r.s.burning).toBe(0);
    expect(r.s.burned).toBeGreaterThan(0);
  });
});

describe('landscape', () => {
  it('raises the hill to match the slope setting', () => {
    expect(hillHeight(0)).toBe(0);
    expect(hillHeight(20)).toBeGreaterThan(hillHeight(10));
    const flat = makeLandscape(0);
    const steep = makeLandscape(30);
    expect(Math.max(...flat.elevation)).toBe(0);
    expect(Math.max(...steep.elevation)).toBeCloseTo(hillHeight(30), 0);
    // The same fuel map whatever the slope, so a fire in progress can carry on.
    expect(steep.fuel).toEqual(flat.fuel);
  });

  it('has every fuel type plus fuel breaks', () => {
    const l = makeLandscape(20);
    for (const f of [0, 1, 2, 3]) expect(l.fuel.includes(f)).toBe(true);
  });
});

describe('satellite detections', () => {
  it('uses 375 m VIIRS and 1 km MODIS pixels', () => {
    expect(VIIRS_CELLS * CELL_M).toBe(375);
    expect(MODIS_CELLS * CELL_M).toBe(1000);
  });

  it('flags one pixel for a fire much smaller than the pixel', () => {
    const l = uniformLandscape(1, 0, GRID_W, 70);
    const s = emptyFire(l);
    ignite(s, l, 50, 20, 0);
    expect(s.burning).toBe(1);
    expect(hectares(1)).toBeCloseTo(0.0625);
    expect(detections(s, l.w, l.h, VIIRS_CELLS)).toHaveLength(1);
    expect(detections(s, l.w, l.h, MODIS_CELLS)).toHaveLength(1);
  });

  it('flags more VIIRS pixels than MODIS pixels for the same fire', () => {
    const l = uniformLandscape(1, 0, GRID_W, 70);
    const s = emptyFire(l);
    // A 750 m square of active fire in the corner of the map.
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) s.cell[y * l.w + x] = BURNING;
    expect(detections(s, l.w, l.h, VIIRS_CELLS)).toHaveLength(4);
    expect(detections(s, l.w, l.h, MODIS_CELLS)).toHaveLength(1);
  });
});

describe('compass', () => {
  it('names directions', () => {
    expect(compassName(270)).toBe('west');
    expect(compassName(270 + 180)).toBe('east');
    expect(compassName(45)).toBe('northeast');
  });
});
