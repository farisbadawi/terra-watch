/**
 * Model fields from the gateway (`/api/weather/gfs?hour=`): NOAA GFS at 1
 * degree, decoded to plain numbers. Binary layout: a uint32 header length,
 * the JSON header, padding to an even offset, then for each field nx * ny
 * uint16 values (rows north to south from 90 N, columns east from 0 E).
 */

export interface FieldHeader {
  run: string;
  valid: string;
  hour: number;
  nx: number;
  ny: number;
  lat0: number;
  lon0: number;
  dlat: number;
  dlon: number;
  fields: Array<{ name: string; unit: string; min: number; max: number }>;
  notes: string[];
}

export interface Grid {
  name: string;
  unit: string;
  nx: number;
  ny: number;
  lat0: number;
  lon0: number;
  dlat: number;
  dlon: number;
  data: Float32Array;
}

export interface FieldSet {
  header: FieldHeader;
  grids: Record<string, Grid>;
}

export function decodeFields(buffer: ArrayBuffer): FieldSet {
  const view = new DataView(buffer);
  const n = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))) as FieldHeader;
  let offset = 4 + n;
  if (offset % 2) offset += 1;
  const count = header.nx * header.ny;
  const grids: Record<string, Grid> = {};
  for (const f of header.fields) {
    const q = new Uint16Array(buffer.slice(offset, offset + count * 2));
    const data = new Float32Array(count);
    const span = f.max - f.min;
    for (let i = 0; i < count; i++) data[i] = f.min + (q[i]! / 65535) * span;
    grids[f.name] = {
      name: f.name,
      unit: f.unit,
      nx: header.nx,
      ny: header.ny,
      lat0: header.lat0,
      lon0: header.lon0,
      dlat: header.dlat,
      dlon: header.dlon,
      data,
    };
    offset += count * 2;
  }
  return { header, grids };
}

/** Bilinear value at a longitude and latitude, wrapping around the world. */
export function sample(g: Grid, lon: number, lat: number): number {
  const fx = ((((lon - g.lon0) % 360) + 360) % 360) / g.dlon;
  const fy = (lat - g.lat0) / g.dlat;
  const x0 = Math.floor(fx);
  const y0 = Math.max(0, Math.min(g.ny - 2, Math.floor(fy)));
  const tx = fx - x0;
  const ty = Math.max(0, Math.min(1, fy - y0));
  const x1 = (x0 + 1) % g.nx;
  const xa = x0 % g.nx;
  const r0 = y0 * g.nx;
  const r1 = (y0 + 1) * g.nx;
  const a = g.data[r0 + xa]!;
  const b = g.data[r0 + x1]!;
  const c = g.data[r1 + xa]!;
  const d = g.data[r1 + x1]!;
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

/** A color ramp: value stops and their colors, interpolated in between. */
export interface Ramp {
  stops: Array<[number, [number, number, number, number]]>;
}

export function rampColor(ramp: Ramp, v: number): [number, number, number, number] {
  const s = ramp.stops;
  if (v <= s[0]![0]) return s[0]![1];
  for (let i = 1; i < s.length; i++) {
    const [v1, c1] = s[i]!;
    if (v <= v1) {
      const [v0, c0] = s[i - 1]!;
      const t = (v - v0) / (v1 - v0);
      return [
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
        c0[3] + (c1[3] - c0[3]) * t,
      ];
    }
  }
  return s[s.length - 1]![1];
}

export const MERCATOR_MAX_LAT = 85.0511287798066;

/**
 * Paints a scalar field into a Web Mercator image covering the world, ready
 * for a MapLibre image source. Each output row is sampled at its true
 * latitude, so the field lines up with the map at every zoom.
 */
export function renderMercator(
  g: Grid,
  ramp: Ramp,
  transform: (v: number) => number = (v) => v,
  size = 1024,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(size, size);
  const px = image.data;
  for (let y = 0; y < size; y++) {
    const mercY = Math.PI * (1 - (2 * (y + 0.5)) / size);
    const lat = (Math.atan(Math.sinh(mercY)) * 180) / Math.PI;
    for (let x = 0; x < size; x++) {
      const lon = -180 + (360 * (x + 0.5)) / size;
      const [r, gg, b, a] = rampColor(ramp, transform(sample(g, lon, lat)));
      const i = (y * size + x) * 4;
      px[i] = r;
      px[i + 1] = gg;
      px[i + 2] = b;
      px[i + 3] = a;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const rgb = (hex: string, a = 255): [number, number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};

/** Air temperature at 2 m, in degrees Celsius. */
export const TEMPERATURE_RAMP: Ramp = {
  stops: [
    [-45, rgb('#3b0f6f', 200)],
    [-30, rgb('#5b3fbf', 200)],
    [-15, rgb('#3f7fe0', 195)],
    [-5, rgb('#5cc3e8', 190)],
    [0, rgb('#cfeff2', 185)],
    [8, rgb('#7fd38a', 185)],
    [16, rgb('#e6e15a', 190)],
    [24, rgb('#f7a43c', 195)],
    [32, rgb('#e5462f', 200)],
    [42, rgb('#8c1238', 205)],
  ],
};

/** Precipitation rate in mm/h: transparent when dry. */
export const PRECIP_RAMP: Ramp = {
  stops: [
    [0.05, rgb('#4fb3ff', 0)],
    [0.2, rgb('#4fb3ff', 150)],
    [1, rgb('#2f7fe8', 190)],
    [3, rgb('#36c35b', 205)],
    [8, rgb('#f2d33a', 215)],
    [16, rgb('#f2792f', 225)],
    [32, rgb('#d9264a', 235)],
    [60, rgb('#b31ab3', 240)],
  ],
};

/** Snow depth in centimeters: transparent when bare. */
export const SNOW_RAMP: Ramp = {
  stops: [
    [0.5, rgb('#ffffff', 0)],
    [2, rgb('#dff1ff', 150)],
    [10, rgb('#a9d4ff', 190)],
    [30, rgb('#6aa6f2', 210)],
    [80, rgb('#4a63d8', 225)],
    [200, rgb('#7a3fc2', 235)],
  ],
};

/** Wind speed in km/h, for the shading under the particles. */
export const WIND_RAMP: Ramp = {
  stops: [
    [0, rgb('#2a3f7a', 0)],
    [10, rgb('#2a6bb5', 70)],
    [25, rgb('#2fa3a0', 110)],
    [45, rgb('#c9c83a', 140)],
    [70, rgb('#e5752e', 165)],
    [100, rgb('#d12a4a', 185)],
    [140, rgb('#9b1fa6', 200)],
  ],
};

export const rampCss = (ramp: Ramp) =>
  ramp.stops.map(([, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0.55, c[3] / 255)})`);
