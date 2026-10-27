/**
 * Draws a polar field the way a radar display does: every screen pixel looks
 * up the one gate it falls in, with no smoothing, so the beam's wedge shaped
 * gates show. A lookup table from pixel to gate is built once per view, so a
 * frame is a single pass over the pixels plus a few cached map layers.
 */

import type { Box, PolarField } from './field';
import { mulberry32 } from './noise';
import { ccColor, dbzColor, KM_PER_MILE, velColor, type Product, type Rgb } from './science';

export interface View {
  /** Center of the view, km east and north of the radar. */
  cx: number;
  cy: number;
  /** km per CSS pixel. */
  k: number;
  /** CSS pixel size. */
  w: number;
  h: number;
}

/** The largest view of `roi` that fits the box, centered. */
export function fitView(roi: Box, w: number, h: number): View {
  const kw = (roi.x1 - roi.x0) / Math.max(1, w);
  const kh = (roi.y1 - roi.y0) / Math.max(1, h);
  return { cx: (roi.x0 + roi.x1) / 2, cy: (roi.y0 + roi.y1) / 2, k: Math.max(kw, kh), w, h };
}

export const project = (v: View, x: number, y: number): [number, number] => [
  v.w / 2 + (x - v.cx) / v.k,
  v.h / 2 - (y - v.cy) / v.k,
];

export const unproject = (v: View, px: number, py: number): [number, number] => [
  v.cx + (px - v.w / 2) * v.k,
  v.cy - (py - v.h / 2) * v.k,
];

// ---------------------------------------------------------------------------
// Palettes as packed RGBA lookup tables
// ---------------------------------------------------------------------------

const pack = (c: Rgb | null, a = 255) =>
  c ? (((a & 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0 : 0;

/** Faded copy of a color for pixels outside a highlighted band. */
const BG: Rgb = [14, 16, 20];
const fade = (c: Rgb | null): Rgb | null =>
  c
    ? [
        Math.round(BG[0] + (c[0] - BG[0]) * 0.16),
        Math.round(BG[1] + (c[1] - BG[1]) * 0.16),
        Math.round(BG[2] + (c[2] - BG[2]) * 0.16),
      ]
    : null;

interface Palette {
  min: number;
  scale: number;
  lut: Uint32Array;
  dim: Uint32Array;
}

function palette(
  min: number,
  max: number,
  scale: number,
  color: (v: number) => Rgb | null,
): Palette {
  const n = Math.round((max - min) * scale) + 1;
  const lut = new Uint32Array(n);
  const dim = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const c = color(min + i / scale);
    lut[i] = pack(c);
    dim[i] = pack(fade(c));
  }
  return { min, scale, lut, dim };
}

const PALETTES: Record<Product, Palette> = {
  dbz: palette(-30, 90, 2, dbzColor),
  vel: palette(-140, 140, 1, velColor),
  cc: palette(0, 1.1, 400, ccColor),
};

// ---------------------------------------------------------------------------
// A made up stretch of plains: counties, two highways, a river, small towns
// ---------------------------------------------------------------------------

export interface Town {
  name: string;
  x: number;
  y: number;
}

export interface BaseMap {
  counties: Array<Array<[number, number]>>;
  roads: Array<Array<[number, number]>>;
  river: Array<[number, number]>;
  towns: Town[];
}

export function makeBaseMap(seed = 7): BaseMap {
  const rand = mulberry32(seed);
  const jitter = () => (rand() - 0.5) * 3;
  const step = 29;
  const n = 7;
  const counties: Array<Array<[number, number]>> = [];
  // County lines on a slightly irregular survey grid, as across the Plains.
  for (let i = -n; i <= n; i++) {
    const base = i * step + 9;
    const v: Array<[number, number]> = [];
    const h: Array<[number, number]> = [];
    for (let j = -n; j <= n + 1; j++) {
      const t = j * step + 9;
      v.push([base + jitter(), t]);
      h.push([t, base + jitter() * 0.6]);
    }
    counties.push(v, h);
  }
  const road = (pts: Array<[number, number]>) => pts;
  const roads = [
    road([
      [-160, -88],
      [-80, -48],
      [-30, -21],
      [12, 2],
      [60, 30],
      [110, 58],
      [170, 92],
    ]),
    road([
      [-24, -160],
      [-20, -60],
      [-14, 10],
      [-10, 80],
      [-6, 170],
    ]),
    road([
      [-170, 34],
      [-60, 37],
      [20, 40],
      [90, 44],
      [170, 47],
    ]),
  ];
  const river: Array<[number, number]> = [];
  for (let i = 0; i <= 60; i++) {
    const x = -170 + i * 5.8;
    river.push([x, -32 + 14 * Math.sin(i * 0.37) + 6 * Math.sin(i * 1.1) + x * 0.18]);
  }
  const towns: Town[] = [
    { name: 'Ashford', x: 50.5, y: 30.5 },
    { name: 'Millbrook', x: 23, y: 9 },
    { name: 'Cedar Gap', x: 58, y: 17 },
    { name: 'Halsey', x: -16, y: 31 },
    { name: 'Dunmore', x: 8, y: -27 },
    { name: 'Orrin', x: 66, y: 46 },
    { name: 'Wexley', x: -38, y: -6 },
    { name: 'Tamsin', x: 34, y: -18 },
    { name: 'Pryor Lake', x: -9, y: 62 },
    { name: 'Lindell', x: 88, y: 24 },
    { name: 'Corwin', x: -62, y: 28 },
    { name: 'Bramble', x: 52, y: -44 },
  ];
  return { counties, roads, river, towns };
}

export const BASE_MAP = makeBaseMap();

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

export interface DrawOptions {
  product: Product;
  /** Only show pixels in [lo, hi); fade the rest. */
  highlight?: readonly [number, number] | null;
  /** Fade everything (used while a scene is waiting for an answer). */
  dimAll?: boolean;
}

const RING_STEPS_MI = [5, 10, 20, 25, 50];

export class RadarRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly data: HTMLCanvasElement;
  private readonly under: HTMLCanvasElement;
  private readonly over: HTMLCanvasElement;
  private img: ImageData | null = null;
  private buf: Uint32Array | null = null;
  private lut: Int32Array | null = null;
  private lutKey = '';
  private view: View | null = null;
  private dpr = 1;
  private pw = 0;
  private ph = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.data = document.createElement('canvas');
    this.under = document.createElement('canvas');
    this.over = document.createElement('canvas');
  }

  /** Set the CSS size, density, and view. Rebuilds caches only when something changed. */
  configure(
    view: View,
    dpr: number,
    field: PolarField,
    bare = false,
    map: BaseMap = BASE_MAP,
  ): void {
    const d = Math.min(2, Math.max(1, dpr));
    const pw = Math.max(1, Math.round(view.w * d));
    const ph = Math.max(1, Math.round(view.h * d));
    const key = `${pw}x${ph}:${view.cx.toFixed(3)},${view.cy.toFixed(3)},${view.k.toFixed(6)}:${field.nR}:${bare}`;
    if (key === this.lutKey) return;
    this.lutKey = key;
    this.view = view;
    this.dpr = pw / view.w;
    this.pw = pw;
    this.ph = ph;
    for (const c of [this.canvas, this.data, this.under, this.over]) {
      c.width = pw;
      c.height = ph;
    }
    const ctx = this.data.getContext('2d');
    if (!ctx) return;
    this.img = ctx.createImageData(pw, ph);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.lut = buildLut(view, pw, ph, field);
    this.drawUnder(map);
    this.drawOver(map, bare);
  }

  draw(field: PolarField, opts: DrawOptions): void {
    const ctx = this.canvas.getContext('2d');
    const dctx = this.data.getContext('2d');
    const { buf, lut, img } = this;
    if (!ctx || !dctx || !buf || !lut || !img) return;
    const pal = PALETTES[opts.product];
    const arr = field[opts.product];
    const { min, scale, lut: on, dim } = pal;
    const last = on.length - 1;
    const hl = opts.highlight;
    const lo = hl ? hl[0] : -Infinity;
    const hi = hl ? hl[1] : Infinity;
    const all = opts.dimAll === true;
    for (let p = 0; p < buf.length; p++) {
      const gi = lut[p]!;
      if (gi < 0) {
        buf[p] = 0;
        continue;
      }
      const v = arr[gi]!;
      if (v !== v) {
        buf[p] = 0;
        continue;
      }
      let i = Math.round((v - min) * scale);
      if (i < 0) i = 0;
      else if (i > last) i = last;
      buf[p] = all || v < lo || v >= hi ? dim[i]! : on[i]!;
    }
    dctx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, this.pw, this.ph);
    ctx.drawImage(this.under, 0, 0);
    ctx.drawImage(this.data, 0, 0);
    ctx.drawImage(this.over, 0, 0);
  }

  private drawUnder(map: BaseMap): void {
    const ctx = this.under.getContext('2d');
    const v = this.view;
    if (!ctx || !v) return;
    const d = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgb(14 16 20)';
    ctx.fillRect(0, 0, this.pw, this.ph);
    // A faint vignette, like a backlit screen.
    const g = ctx.createRadialGradient(
      this.pw / 2,
      this.ph / 2,
      0,
      this.pw / 2,
      this.ph / 2,
      Math.hypot(this.pw, this.ph) / 1.6,
    );
    g.addColorStop(0, 'rgb(255 255 255 / 0.025)');
    g.addColorStop(1, 'rgb(0 0 0 / 0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.pw, this.ph);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    stroke(ctx, v, [map.river], 'rgb(90 130 190 / 0.22)', 1.4);
    stroke(ctx, v, map.counties, 'rgb(170 180 200 / 0.09)', 0.8);
    stroke(ctx, v, map.roads, 'rgb(205 180 140 / 0.16)', 1.1);
  }

  /** Counties, rings, towns, and the radar site. `bare` keeps only lines, for small insets. */
  private drawOver(map: BaseMap, bare: boolean): void {
    const ctx = this.over.getContext('2d');
    const v = this.view;
    if (!ctx || !v) return;
    const d = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.pw, this.ph);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    stroke(ctx, v, map.counties, 'rgb(225 230 240 / 0.13)', 0.7);
    stroke(ctx, v, map.roads, 'rgb(230 205 160 / 0.2)', 0.9);

    // Range rings around the radar, with a label on each.
    const spanMi = (v.w * v.k) / KM_PER_MILE;
    const stepMi =
      RING_STEPS_MI.find((s) => (s * KM_PER_MILE) / v.k >= 74) ??
      RING_STEPS_MI[RING_STEPS_MI.length - 1]!;
    const [sx, sy] = project(v, 0, 0);
    const farMi = (Math.hypot(Math.abs(sx) + v.w, Math.abs(sy) + v.h) * v.k) / KM_PER_MILE;
    // Labels go off to one side of the bearing toward the view center: in view,
    // but clear of the storm, which usually sits in the middle.
    const bearing = Math.abs(v.cx) + Math.abs(v.cy) < 1 ? Math.PI / 4 : Math.atan2(v.cy, v.cx);
    const offsets = [0.75, -0.75, 1.15, -1.15, 1.55, -1.55, 0.4, -0.4];
    ctx.font = '500 10px "Inter Variable", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Where the site marker or the arrow toward it sits, so ring labels stay clear of it.
    const siteIn = sx >= 0 && sx <= v.w && sy >= 0 && sy <= v.h;
    const edge = siteIn ? [sx, sy] : edgePoint(v, sx, sy);
    for (let mi = stepMi; mi <= Math.min(farMi, spanMi * 3 + stepMi); mi += stepMi) {
      const rpx = (mi * KM_PER_MILE) / v.k;
      ctx.beginPath();
      ctx.arc(sx, sy, rpx, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgb(255 255 255 / 0.16)';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([]);
      ctx.stroke();
      if (bare) continue;
      const keepOut = Math.min(v.w, v.h) * 0.26;
      for (const o of offsets) {
        const tx = sx + Math.cos(bearing + o) * rpx;
        const ty = sy - Math.sin(bearing + o) * rpx;
        const inside = tx > 18 && tx < v.w - 18 && ty > 12 && ty < v.h - 12;
        const clear =
          Math.hypot(tx - edge[0]!, ty - edge[1]!) > 64 &&
          Math.hypot(tx - v.w / 2, ty - v.h / 2) > keepOut;
        if (inside && clear) {
          halo(ctx, `${mi} mi`, tx, ty, 'rgb(255 255 255 / 0.6)');
          break;
        }
      }
    }
    // Spokes every 45 degrees, very faint.
    ctx.strokeStyle = 'rgb(255 255 255 / 0.06)';
    ctx.lineWidth = 0.7;
    const far = Math.hypot(v.w, v.h) * 2;
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sin(ang) * far, sy - Math.cos(ang) * far);
      ctx.stroke();
    }

    if (bare) return;

    // Towns.
    ctx.textAlign = 'left';
    ctx.font = '500 11px "Inter Variable", system-ui, sans-serif';
    for (const t of map.towns) {
      const [px, py] = project(v, t.x, t.y);
      const tw = ctx.measureText(t.name).width;
      if (px < 4 || py < 10 || px + 7 + tw > v.w - 4 || py > v.h - 8) continue;
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
      ctx.strokeStyle = 'rgb(0 0 0 / 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fill();
      halo(ctx, t.name, px + 5, py - 0.5, 'rgb(255 255 255 / 0.78)');
    }

    // The radar site, or an arrow toward it when it is off screen.
    if (sx >= 0 && sx <= v.w && sy >= 0 && sy <= v.h) {
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(255 255 255)';
      ctx.strokeStyle = 'rgb(0 0 0 / 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(14 16 20)';
      ctx.fill();
      ctx.font = '600 11px "Inter Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      halo(ctx, 'Radar', sx + 8, sy + 0.5, 'rgb(255 255 255)');
    } else {
      const [ex, ey] = edgePoint(v, sx, sy);
      const dx = sx - v.w / 2;
      const dy = sy - v.h / 2;
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fillStyle = 'rgb(255 255 255 / 0.9)';
      ctx.strokeStyle = 'rgb(0 0 0 / 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
      const miles = Math.round(Math.hypot(v.cx, v.cy) / KM_PER_MILE);
      ctx.font = '600 10px "Inter Variable", system-ui, sans-serif';
      ctx.textAlign = dx > 0 ? 'right' : 'left';
      halo(
        ctx,
        `Radar, ${miles} mi`,
        ex + (dx > 0 ? -10 : 10),
        ey + (dy > 0 ? -10 : 10),
        'rgb(255 255 255 / 0.9)',
      );
    }
  }
}

/** Where the line from the view center toward an off screen point meets the edge. */
function edgePoint(v: View, sx: number, sy: number): [number, number] {
  const cx = v.w / 2;
  const cy = v.h / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const s = Math.min((v.w / 2 - 18) / Math.abs(dx || 1e-6), (v.h / 2 - 18) / Math.abs(dy || 1e-6));
  return [cx + dx * s, cy + dy * s];
}

function stroke(
  ctx: CanvasRenderingContext2D,
  v: View,
  lines: Array<Array<[number, number]>>,
  color: string,
  width: number,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const line of lines) {
    line.forEach(([x, y], i) => {
      const [px, py] = project(v, x, y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  }
  ctx.stroke();
}

function halo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgb(8 9 12 / 0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Pixel to gate index, -1 where there is no gate. */
function buildLut(view: View, pw: number, ph: number, field: PolarField): Int32Array {
  const lut = new Int32Array(pw * ph);
  const kx = (view.w * view.k) / pw;
  const ky = (view.h * view.k) / ph;
  const x0 = view.cx - (view.w * view.k) / 2;
  const y0 = view.cy + (view.h * view.k) / 2;
  const { nR, nAz, gateKm, azStepDeg } = field;
  const toAz = 180 / Math.PI / azStepDeg;
  for (let j = 0; j < ph; j++) {
    const y = y0 - (j + 0.5) * ky;
    const row = j * pw;
    for (let i = 0; i < pw; i++) {
      const x = x0 + (i + 0.5) * kx;
      const ri = Math.floor(Math.sqrt(x * x + y * y) / gateKm);
      if (ri >= nR) {
        lut[row + i] = -1;
        continue;
      }
      let a = Math.atan2(x, y) * toAz;
      if (a < 0) a += nAz;
      lut[row + i] = (Math.floor(a) % nAz) * nR + ri;
    }
  }
  return lut;
}
