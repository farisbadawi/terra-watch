/**
 * Deterministic noise for the simulated radar. Real radar data is never
 * smooth: storms have lumpy texture at every scale, and every gate carries a
 * little random error. Hashing keeps every picture the same from one render
 * to the next, so nothing shimmers unless a new scan arrives.
 */

/** 32 bit integer hash of three integers. */
export function hash32(a: number, b: number, c: number): number {
  let h =
    Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash to [0, 1). */
export const hash01 = (a: number, b: number, c: number) => hash32(a, b, c) / 4294967296;

/** Hash to [-1, 1). */
export const hashSigned = (a: number, b: number, c: number) => hash01(a, b, c) * 2 - 1;

/** Small seeded random number generator (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise in [-1, 1]. */
export function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash01(xi, yi, seed);
  const b = hash01(xi + 1, yi, seed);
  const c = hash01(xi, yi + 1, seed);
  const d = hash01(xi + 1, yi + 1, seed);
  return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1;
}

/** Fractal noise: octaves of value noise, each twice as fine and half as strong. Roughly [-1, 1]. */
export function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * f, y * f, seed + i * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/**
 * Fractal noise baked into a grid, in km, so the field can sample it many
 * thousands of times per frame. Covers `n * cellKm` km centered on zero, and
 * wraps beyond that.
 */
export class NoiseTex {
  readonly data: Float32Array;
  readonly n: number;
  readonly cellKm: number;
  private readonly half: number;

  constructor(seed: number, featureKm: number, octaves = 4, n = 192, cellKm = 0.5) {
    this.n = n;
    this.cellKm = cellKm;
    this.half = (n * cellKm) / 2;
    this.data = new Float32Array(n * n);
    const k = cellKm / featureKm;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        // Stretch the result a little: fbm rarely reaches its extremes.
        this.data[j * n + i] = Math.max(-1, Math.min(1, fbm(i * k, j * k, seed, octaves) * 1.6));
      }
    }
  }

  sample(xKm: number, yKm: number): number {
    const n = this.n;
    const gx = (xKm + this.half) / this.cellKm;
    const gy = (yKm + this.half) / this.cellKm;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const x0 = ((ix % n) + n) % n;
    const y0 = ((iy % n) + n) % n;
    const x1 = x0 + 1 === n ? 0 : x0 + 1;
    const y1 = y0 + 1 === n ? 0 : y0 + 1;
    const d = this.data;
    const a = d[y0 * n + x0]!;
    const b = d[y0 * n + x1]!;
    const c = d[y1 * n + x0]!;
    const e = d[y1 * n + x1]!;
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  }
}

const cache = new Map<string, NoiseTex>();

/** Shared textures: building one takes a few milliseconds, so each is made once. */
export function noiseTex(seed: number, featureKm: number, octaves = 4): NoiseTex {
  const key = `${seed}:${featureKm}:${octaves}`;
  let tex = cache.get(key);
  if (!tex) {
    tex = new NoiseTex(seed, featureKm, octaves);
    cache.set(key, tex);
  }
  return tex;
}
