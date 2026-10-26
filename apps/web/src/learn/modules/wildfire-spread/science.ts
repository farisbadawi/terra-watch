/**
 * Wildfire spread sandbox: facts and a deliberately simple fire model.
 *
 * The model is a probabilistic cellular automaton, a teaching toy and not a
 * fire behavior prediction tool. It follows the qualitative rules land
 * managers teach (NPS, "Wildland fire behavior"): fire moves faster uphill
 * than downhill or on flat ground, wind pushes fire toward new fuel, and
 * moist fuel slows burning because the heat must first drive the water off.
 * The strength of each effect is tuned for clarity, not calibrated.
 *
 * Satellite facts: NASA Earthdata FIRMS FAQ and the VIIRS 375 m active fire
 * product page. VIIRS pixels are about 375 m and MODIS pixels about 1 km
 * (both grow toward the edge of the swath). A detection marks the center of a
 * pixel that contains one or more fires, not the size or shape of the fire.
 * Fire radiative power (FRP) is the rate of radiant energy given off by all
 * the fires in a pixel, in megawatts.
 */

export const GRID_W = 120;
export const GRID_H = 70;
/** Each cell is a 25 m square, so the map is 3 km by 1.75 km. */
export const CELL_M = 25;
export const CELL_HA = (CELL_M * CELL_M) / 10_000;

export const VIIRS_M = 375;
export const MODIS_M = 1000;
export const VIIRS_CELLS = VIIRS_M / CELL_M;
export const MODIS_CELLS = MODIS_M / CELL_M;

/** Simulation steps per second of animation. */
export const STEP_HZ = 10;

export const UNBURNED = 0;
export const BURNING = 1;
export const BURNED = 2;

export interface Fuel {
  id: 'none' | 'grass' | 'shrub' | 'forest';
  label: string;
  /** Relative ease of catching fire from a burning neighbor. */
  spread: number;
  /** How many steps a cell keeps burning once lit. Heavier fuels burn longer. */
  burnSteps: number;
}

/** Indexed by the values stored in Landscape.fuel. */
export const FUELS: readonly Fuel[] = [
  { id: 'none', label: 'No fuel (water, road)', spread: 0, burnSteps: 0 },
  { id: 'grass', label: 'Grass', spread: 1, burnSteps: 4 },
  { id: 'shrub', label: 'Shrubs', spread: 0.75, burnSteps: 7 },
  { id: 'forest', label: 'Forest', spread: 0.5, burnSteps: 12 },
];

export type Dryness = 'damp' | 'dry' | 'very-dry' | 'extreme';

export const DRYNESS: Record<Dryness, { label: string; factor: number; note: string }> = {
  damp: {
    label: 'Damp',
    factor: 0.12,
    note: 'Wet fuel soaks up heat as its water boils off, so the fire struggles and often goes out.',
  },
  dry: {
    label: 'Dry',
    factor: 0.42,
    note: 'Dry enough to carry a fire, but it creeps unless wind or slope helps.',
  },
  'very-dry': {
    label: 'Very dry',
    factor: 0.72,
    note: 'Little moisture left to slow it down. The fire spreads steadily in every direction.',
  },
  extreme: {
    label: 'Extreme',
    factor: 1,
    note: 'Bone dry fuel lights almost at once. With wind, a fire like this outruns anyone on foot.',
  },
};

export const DRYNESS_ORDER: readonly Dryness[] = ['damp', 'dry', 'very-dry', 'extreme'];

export interface FireConditions {
  windMph: number;
  /** Meteorological convention: the direction the wind blows from. 270 is a west wind. */
  windFromDeg: number;
  /** Steepest slope of the hill, degrees. */
  slopeDeg: number;
  dryness: Dryness;
}

/** Tuning constants for the toy model. */
const BASE = 0.2;
const P_MAX = 0.6;
const K_WIND = 0.12;
const WIND_SIDE = 0.6;
const K_SLOPE = 0.06;
const DIAGONAL = 0.62;

/** Unit vector the wind blows toward, in grid coordinates (x east, y south). */
export function downwind(windFromDeg: number): { x: number; y: number } {
  const r = (windFromDeg * Math.PI) / 180;
  return { x: -Math.sin(r), y: Math.cos(r) };
}

/**
 * Chance per step that a burning cell lights one neighbor.
 * `dx` and `dy` point from the burning cell to the neighbor (each -1, 0, or 1);
 * `rise` is how many meters higher the neighbor sits.
 */
export function spreadChance(
  dx: number,
  dy: number,
  rise: number,
  fuel: Fuel,
  c: FireConditions,
): number {
  if (fuel.spread === 0 || (dx === 0 && dy === 0)) return 0;
  const len = Math.hypot(dx, dy);
  const w = downwind(c.windFromDeg);
  // Wind favors spread straight downwind much more than off to the side, so a
  // wind driven fire stretches into a long head with slow flanks and a slow back.
  const alignment = (dx * w.x + dy * w.y) / len;
  const shaped = alignment > 0 ? alignment ** 3 : alignment;
  const windFactor = Math.exp(K_WIND * c.windMph * (shaped - WIND_SIDE));
  const slopeAngle = (Math.atan2(rise, len * CELL_M) * 180) / Math.PI;
  const slopeFactor = Math.exp(K_SLOPE * slopeAngle);
  const p =
    BASE *
    fuel.spread *
    DRYNESS[c.dryness].factor *
    windFactor *
    slopeFactor *
    (len > 1 ? DIAGONAL : 1);
  return Math.min(P_MAX, p);
}

export interface Landscape {
  w: number;
  h: number;
  /** Index into FUELS for each cell. */
  fuel: Uint8Array;
  /** Meters above the lowest point. */
  elevation: Float32Array;
  /** 0 to 1, the hill's shape before scaling by slope (for shading). */
  shape: Float32Array;
}

/** A seeded random number generator so the same settings give the same landscape. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(w: number, h: number, scale: number, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const gw = Math.ceil(w / scale) + 2;
  const gh = Math.ceil(h / scale) + 2;
  const grid = Float32Array.from({ length: gw * gh }, () => rand());
  const out = new Float32Array(w * h);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = x / scale;
      const gy = y / scale;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = smooth(gx - x0);
      const ty = smooth(gy - y0);
      const a = grid[y0 * gw + x0]!;
      const b = grid[y0 * gw + x0 + 1]!;
      const c = grid[(y0 + 1) * gw + x0]!;
      const d = grid[(y0 + 1) * gw + x0 + 1]!;
      out[y * w + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

/** One long hill east of center, in cell units. */
export const HILL = { cx: 76, cy: 34, sx: 15, sy: 22 } as const;

/** The hill's shape at any point, 1 at the summit falling to 0 on the flats. */
export const hillShape = (x: number, y: number) =>
  Math.exp(-(((x - HILL.cx) / HILL.sx) ** 2 + ((y - HILL.cy) / HILL.sy) ** 2) / 2);

/** The dirt road's center line, a fuel break near the east edge. */
export const roadX = (y: number) => 105 + 3 * Math.sin(y / 9);

/** The hill's height in meters when its steepest slope is `slopeDeg`. */
export function hillHeight(slopeDeg: number): number {
  // A Gaussian bump is steepest one standard deviation from its center,
  // where its gradient is height / sigma * e^(-1/2).
  const sigmaM = HILL.sx * CELL_M;
  return (Math.tan((slopeDeg * Math.PI) / 180) * sigmaM) / Math.exp(-0.5);
}

/**
 * The sandbox map: grass flats, shrubs and forest that thicken on the hill,
 * a lake, and a dirt road that acts as a fuel break.
 */
export function makeLandscape(slopeDeg: number, seed = 7): Landscape {
  const w = GRID_W;
  const h = GRID_H;
  const fuel = new Uint8Array(w * h);
  const elevation = new Float32Array(w * h);
  const shape = new Float32Array(w * h);
  const coarse = valueNoise(w, h, 14, seed);
  const fine = valueNoise(w, h, 5, seed + 1);
  const height = hillHeight(slopeDeg);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const s = hillShape(x, y);
      shape[i] = s;
      elevation[i] = s * height;
      const n = coarse[i]! * 0.7 + fine[i]! * 0.3;
      const lake = ((x - 17) / 10) ** 2 + ((y - 57) / 6.5) ** 2 + (fine[i]! - 0.5) * 0.5 < 1;
      const road = Math.abs(x - roadX(y)) < 1.05;
      if (lake || road) fuel[i] = 0;
      else if (n + s * 0.5 > 0.8) fuel[i] = 3;
      else if (n + s * 0.25 > 0.58) fuel[i] = 2;
      else fuel[i] = 1;
    }
  }
  return { w, h, fuel, elevation, shape };
}

/** A flat or evenly tilted landscape of one fuel, for tests. Uphill is north (toward y = 0). */
export function uniformLandscape(fuelIndex: number, slopeDeg = 0, w = 61, h = 61): Landscape {
  const fuel = new Uint8Array(w * h).fill(fuelIndex);
  const elevation = new Float32Array(w * h);
  const shape = new Float32Array(w * h);
  const rise = Math.tan((slopeDeg * Math.PI) / 180) * CELL_M;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) elevation[y * w + x] = (h - y) * rise;
  return { w, h, fuel, elevation, shape };
}

export interface FireState {
  cell: Uint8Array;
  burnLeft: Uint8Array;
  /** Step at which each cell caught fire, or -1. */
  litAt: Int32Array;
  step: number;
  burning: number;
  burned: number;
}

export function emptyFire(l: Landscape): FireState {
  return {
    cell: new Uint8Array(l.w * l.h),
    burnLeft: new Uint8Array(l.w * l.h),
    litAt: new Int32Array(l.w * l.h).fill(-1),
    step: 0,
    burning: 0,
    burned: 0,
  };
}

/** Lights the burnable cells within `radius` of (x, y). Returns how many caught. */
export function ignite(s: FireState, l: Landscape, x: number, y: number, radius = 1): number {
  let lit = 0;
  for (let j = -radius; j <= radius; j++) {
    for (let i = -radius; i <= radius; i++) {
      const cx = Math.round(x) + i;
      const cy = Math.round(y) + j;
      if (cx < 0 || cy < 0 || cx >= l.w || cy >= l.h || i * i + j * j > radius * radius + 0.5)
        continue;
      const k = cy * l.w + cx;
      const f = FUELS[l.fuel[k]!]!;
      if (f.spread === 0 || s.cell[k] !== UNBURNED) continue;
      s.cell[k] = BURNING;
      s.burnLeft[k] = f.burnSteps;
      s.litAt[k] = s.step;
      s.burning++;
      lit++;
    }
  }
  return lit;
}

const NEIGHBORS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

/** Advances the fire one step. Cells lit during a step start spreading on the next one. */
export function stepFire(s: FireState, l: Landscape, c: FireConditions, rand: () => number): void {
  const { w, h } = l;
  const next: number[] = [];
  for (let k = 0; k < s.cell.length; k++) {
    if (s.cell[k] !== BURNING) continue;
    const x = k % w;
    const y = (k - x) / w;
    const z = l.elevation[k]!;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (s.cell[n] !== UNBURNED) continue;
      const fuel = FUELS[l.fuel[n]!]!;
      if (fuel.spread === 0) continue;
      if (rand() < spreadChance(dx, dy, l.elevation[n]! - z, fuel, c)) next.push(n);
    }
    const left = s.burnLeft[k]! - 1;
    s.burnLeft[k] = left;
    if (left <= 0) {
      s.cell[k] = BURNED;
      s.burning--;
      s.burned++;
    }
  }
  s.step++;
  for (const n of next) {
    if (s.cell[n] !== UNBURNED) continue;
    s.cell[n] = BURNING;
    s.burnLeft[n] = FUELS[l.fuel[n]!]!.burnSteps;
    s.litAt[n] = s.step;
    s.burning++;
  }
}

/**
 * Satellite pixels (of `pxCells` cells on a side) that contain at least one
 * burning cell. Returns pixel indices, row by row. A real detection is placed
 * at the pixel's center, however small the fire inside it.
 */
export function detections(s: FireState, w: number, h: number, pxCells: number): number[] {
  const cols = Math.ceil(w / pxCells);
  const found = new Set<number>();
  for (let k = 0; k < s.cell.length; k++) {
    if (s.cell[k] !== BURNING) continue;
    const x = k % w;
    const y = (k - x) / w;
    found.add(Math.floor(y / pxCells) * cols + Math.floor(x / pxCells));
  }
  void h;
  return [...found].sort((a, b) => a - b);
}

/** Furthest burned or burning distance from (x0, y0) in each compass direction, in cells. */
export function reach(
  s: FireState,
  w: number,
  x0: number,
  y0: number,
): { east: number; west: number; north: number; south: number } {
  const r = { east: 0, west: 0, north: 0, south: 0 };
  for (let k = 0; k < s.cell.length; k++) {
    if (s.cell[k] === UNBURNED) continue;
    const x = k % w;
    const y = (k - x) / w;
    if (y === y0) {
      r.east = Math.max(r.east, x - x0);
      r.west = Math.max(r.west, x0 - x);
    }
    if (x === x0) {
      r.south = Math.max(r.south, y - y0);
      r.north = Math.max(r.north, y0 - y);
    }
  }
  return r;
}

export const COMPASS = [
  { deg: 0, short: 'N', name: 'north' },
  { deg: 45, short: 'NE', name: 'northeast' },
  { deg: 90, short: 'E', name: 'east' },
  { deg: 135, short: 'SE', name: 'southeast' },
  { deg: 180, short: 'S', name: 'south' },
  { deg: 225, short: 'SW', name: 'southwest' },
  { deg: 270, short: 'W', name: 'west' },
  { deg: 315, short: 'NW', name: 'northwest' },
] as const;

export const compassName = (deg: number) =>
  COMPASS.find((c) => c.deg === (((Math.round(deg / 45) * 45) % 360) + 360) % 360)?.name ?? 'north';

export const hectares = (cells: number) => cells * CELL_HA;
