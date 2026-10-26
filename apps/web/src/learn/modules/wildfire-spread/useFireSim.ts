import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame, useInView } from '../../kit';
import {
  BURNED,
  BURNING,
  CELL_M,
  detections,
  downwind,
  emptyFire,
  FUELS,
  GRID_H,
  GRID_W,
  hectares,
  hillHeight,
  hillShape,
  HILL,
  ignite as igniteCells,
  makeLandscape,
  MODIS_CELLS,
  mulberry32,
  roadX,
  STEP_HZ,
  stepFire,
  VIIRS_CELLS,
  type Dryness,
  type FireConditions,
  type FireState,
  type Landscape,
} from './science';

/**
 * Runs and draws the fire sandbox. The automaton steps at a fixed rate; the
 * canvas is redrawn every frame from small offscreen layers:
 *   fuel texture (changes with dryness) x hill shading (changes with slope)
 *   x burn scar, + additive fire glow and bloom, + drifting smoke.
 * Everything per frame writes straight to the canvas, nothing goes through React.
 */

export type SatelliteView = 'off' | 'viirs' | 'modis';

export interface FireStats {
  burningHa: number;
  burnedHa: number;
  viirs: number;
  modis: number;
  running: boolean;
  started: boolean;
}

const EMPTY_STATS: FireStats = {
  burningHa: 0,
  burnedHa: 0,
  viirs: 0,
  modis: 0,
  running: false,
  started: false,
};

const FUEL_PX = 8;
const SHADE_PX = 4;
/** Burn scar and flames are drawn at 4 pixels per cell. */
const SUB = 4;
const MAX_SMOKE = 260;
export const DEFAULT_IGNITION = { x: 22, y: 36 } as const;

/** Fuel colors by dryness: grass, shrub, forest canopy. Wetter fuel reads greener. */
export const PALETTE: Record<Dryness, { grass: RGB; shrub: RGB; forest: RGB }> = {
  damp: { grass: [72, 96, 54], shrub: [56, 82, 48], forest: [34, 62, 38] },
  dry: { grass: [110, 108, 64], shrub: [82, 90, 52], forest: [42, 66, 40] },
  'very-dry': { grass: [134, 118, 72], shrub: [96, 92, 54], forest: [50, 68, 40] },
  extreme: { grass: [152, 128, 80], shrub: [110, 96, 56], forest: [60, 70, 42] },
};
type RGB = [number, number, number];

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise2(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d')!;

function renderFuel(l: Landscape, dryness: Dryness): HTMLCanvasElement {
  const w = l.w * FUEL_PX;
  const h = l.h * FUEL_PX;
  const canvas = makeCanvas(w, h);
  const ctx = ctx2d(canvas);
  const img = ctx.createImageData(w, h);
  const pal = PALETTE[dryness];
  const colors: RGB[] = [[30, 56, 74], pal.grass, pal.shrub, pal.forest];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      // Jitter the lookup so fuel patches get organic edges instead of square cells.
      const jx = (noise2(px / 6, py / 6) - 0.5) * 1.3;
      const jy = (noise2(px / 6 + 40, py / 6 + 40) - 0.5) * 1.3;
      const cx = Math.min(l.w - 1, Math.max(0, Math.floor(px / FUEL_PX + jx)));
      const cy = Math.min(l.h - 1, Math.max(0, Math.floor(py / FUEL_PX + jy)));
      const f = l.fuel[cy * l.w + cx]!;
      const grain = 0.9 + 0.12 * noise2(px / 2.5, py / 2.5) + 0.1 * noise2(px / 24, py / 24);
      let [r, g, b] = colors[f]!;
      if (f === 0) {
        // Lake: deeper toward the middle, a little sheen.
        const depth =
          1 - Math.min(1, Math.hypot((px / FUEL_PX - 17) / 10, (py / FUEL_PX - 57) / 6.5));
        r = 34 - depth * 12;
        g = 66 - depth * 16;
        b = 88 - depth * 14;
      }
      const k = (py * w + px) * 4;
      img.data[k] = r * grain;
      img.data[k + 1] = g * grain;
      img.data[k + 2] = b * grain;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Dirt road: a clean stroke on top of the cells it occupies.
  ctx.lineCap = 'round';
  const road = new Path2D();
  for (let y = -1; y <= l.h + 1; y += 0.5) {
    const x = roadX(y) * FUEL_PX + FUEL_PX / 2;
    if (y === -1) road.moveTo(x, y * FUEL_PX);
    else road.lineTo(x, y * FUEL_PX);
  }
  ctx.strokeStyle = 'rgb(70 58 44)';
  ctx.lineWidth = FUEL_PX * 2.5;
  ctx.stroke(road);
  ctx.strokeStyle = 'rgb(150 130 98)';
  ctx.lineWidth = FUEL_PX * 1.9;
  ctx.stroke(road);
  ctx.setLineDash([FUEL_PX * 0.8, FUEL_PX * 1.6]);
  ctx.strokeStyle = 'rgb(120 102 76 / 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke(road);
  ctx.setLineDash([]);

  // Canopies and shrubs as soft dots, lit from the northwest.
  const rand = mulberry32(99);
  const [fr, fg, fb] = pal.forest;
  const [sr, sg, sb] = pal.shrub;
  for (let cy = 0; cy < l.h; cy++) {
    for (let cx = 0; cx < l.w; cx++) {
      const f = l.fuel[cy * l.w + cx]!;
      if (f < 2) continue;
      const count = f === 3 ? 2 : rand() < 0.55 ? 1 : 0;
      for (let n = 0; n < count; n++) {
        const x = (cx + 0.2 + rand() * 0.6) * FUEL_PX;
        const y = (cy + 0.2 + rand() * 0.6) * FUEL_PX;
        const r = (f === 3 ? 0.34 + rand() * 0.18 : 0.18 + rand() * 0.1) * FUEL_PX;
        ctx.fillStyle = 'rgb(10 14 8 / 0.35)';
        ctx.beginPath();
        ctx.arc(x + r * 0.35, y + r * 0.35, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          f === 3
            ? `rgb(${fr * 0.8} ${fg * 0.8} ${fb * 0.8})`
            : `rgb(${sr * 0.85} ${sg * 0.85} ${sb * 0.85})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          f === 3
            ? `rgb(${fr * 1.25} ${fg * 1.2} ${fb * 1.1} / 0.7)`
            : `rgb(${sr * 1.2} ${sg * 1.15} ${sb * 1.1} / 0.6)`;
        ctx.beginPath();
        ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return canvas;
}

/** Neutral gray where flat; lighter on slopes facing the northwest light, darker away. Contours every 25 m. */
function renderShade(slopeDeg: number): HTMLCanvasElement {
  const w = GRID_W * SHADE_PX;
  const h = GRID_H * SHADE_PX;
  const canvas = makeCanvas(w, h);
  const ctx = ctx2d(canvas);
  const img = ctx.createImageData(w, h);
  const height = hillHeight(slopeDeg);
  const light = [-0.55, -0.6, 0.58];
  const ln = Math.hypot(light[0]!, light[1]!, light[2]!);
  const L = light.map((v) => v / ln);
  const flat = L[2]!;
  const interval = 25;
  const mPerPx = CELL_M / SHADE_PX;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = px / SHADE_PX;
      const y = py / SHADE_PX;
      const s = hillShape(x, y);
      const z = s * height;
      // Analytic gradient of the Gaussian hill, meters per meter.
      const gx = (z * (-(x - HILL.cx) / HILL.sx ** 2)) / CELL_M;
      const gy = (z * (-(y - HILL.cy) / HILL.sy ** 2)) / CELL_M;
      const nl = Math.hypot(gx, gy, 1);
      const shade = (-gx * L[0]! - gy * L[1]! + L[2]!) / nl;
      let v = 128 + (shade - flat) * 260;
      if (z > 4) {
        const f = z / interval;
        const fw = (Math.hypot(gx, gy) * mPerPx) / interval;
        const d = Math.abs(f - Math.round(f)) / Math.max(fw, 1e-4);
        const line = Math.max(0, 1 - d / 0.9);
        v -= line * 34;
      }
      const k = (py * w + px) * 4;
      img.data[k] = v;
      img.data[k + 1] = v;
      img.data[k + 2] = v;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function smokeSprite(): HTMLCanvasElement {
  const c = makeCanvas(64, 64);
  const ctx = ctx2d(c);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgb(196 188 180 / 1)');
  g.addColorStop(0.5, 'rgb(170 162 156 / 0.55)');
  g.addColorStop(1, 'rgb(150 144 140 / 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

interface Sim {
  landscape: Landscape;
  fire: FireState;
  rand: () => number;
  fuelLayer: HTMLCanvasElement | null;
  fuelKey: string;
  shadeLayer: HTMLCanvasElement | null;
  shadeKey: number;
  /** Per cell colors for the burn scar and the glow, packed as RGBA. */
  scarCell: Uint32Array;
  glowCell: Uint32Array;
  /** Which cell each high resolution pixel shows, jittered to match the fuel patches. */
  lookup: Int32Array;
  scar: HTMLCanvasElement;
  scarImg: ImageData;
  glowHi: HTMLCanvasElement;
  glowHiImg: ImageData;
  glow: HTMLCanvasElement;
  glowImg: ImageData;
  bloom60: HTMLCanvasElement;
  bloom30: HTMLCanvasElement;
  sprite: HTMLCanvasElement;
  smoke: Float32Array;
  smokeCount: number;
  smokeAcc: number;
  burningList: Int32Array;
  burningLen: number;
  acc: number;
  /** Steps left for embers to cool after the fire goes out. */
  afterglow: number;
  statsAt: number;
  ignitions: Array<{ x: number; y: number }>;
}

const SMOKE_FIELDS = 7; // x, y, vx, vy, age, life, size
const AFTERGLOW_STEPS = 26;

/** Same jitter as the fuel texture, so burn edges follow the patch edges. */
function makeLookup(): Int32Array {
  const w = GRID_W * SUB;
  const h = GRID_H * SUB;
  const out = new Int32Array(w * h);
  const k = FUEL_PX / SUB;
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const px = u * k + k / 2;
      const py = v * k + k / 2;
      const jx = (noise2(px / 6, py / 6) - 0.5) * 1.3;
      const jy = (noise2(px / 6 + 40, py / 6 + 40) - 0.5) * 1.3;
      const cx = Math.min(GRID_W - 1, Math.max(0, Math.floor(px / FUEL_PX + jx)));
      const cy = Math.min(GRID_H - 1, Math.max(0, Math.floor(py / FUEL_PX + jy)));
      out[v * w + u] = cy * GRID_W + cx;
    }
  }
  return out;
}

function createSim(slopeDeg: number): Sim {
  const landscape = makeLandscape(slopeDeg);
  const scar = makeCanvas(GRID_W * SUB, GRID_H * SUB);
  const glowHi = makeCanvas(GRID_W * SUB, GRID_H * SUB);
  const glow = makeCanvas(GRID_W, GRID_H);
  return {
    landscape,
    fire: emptyFire(landscape),
    rand: mulberry32(1),
    fuelLayer: null,
    fuelKey: '',
    shadeLayer: null,
    shadeKey: -1,
    scarCell: new Uint32Array(GRID_W * GRID_H),
    glowCell: new Uint32Array(GRID_W * GRID_H),
    lookup: makeLookup(),
    scar,
    scarImg: ctx2d(scar).createImageData(scar.width, scar.height),
    glowHi,
    glowHiImg: ctx2d(glowHi).createImageData(glowHi.width, glowHi.height),
    glow,
    glowImg: ctx2d(glow).createImageData(GRID_W, GRID_H),
    bloom60: makeCanvas(GRID_W / 2, GRID_H / 2),
    bloom30: makeCanvas(GRID_W / 4, Math.ceil(GRID_H / 4)),
    sprite: smokeSprite(),
    smoke: new Float32Array(MAX_SMOKE * SMOKE_FIELDS),
    smokeCount: 0,
    smokeAcc: 0,
    burningList: new Int32Array(GRID_W * GRID_H),
    burningLen: 0,
    acc: 0,
    afterglow: 0,
    statsAt: 0,
    ignitions: [],
  };
}

function collectBurning(s: Sim) {
  let n = 0;
  const cells = s.fire.cell;
  for (let k = 0; k < cells.length; k++) if (cells[k] === BURNING) s.burningList[n++] = k;
  s.burningLen = n;
}

function computeStats(s: Sim): FireStats {
  const f = s.fire;
  return {
    burningHa: hectares(f.burning),
    burnedHa: hectares(f.burned + f.burning),
    viirs: detections(f, GRID_W, GRID_H, VIIRS_CELLS).length,
    modis: detections(f, GRID_W, GRID_H, MODIS_CELLS).length,
    running: f.burning > 0,
    started: f.burned + f.burning > 0,
  };
}

export function useFireSim({
  conditions,
  paused,
  satellite,
  reducedMotion,
}: {
  conditions: FireConditions;
  paused: boolean;
  satellite: SatelliteView;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inView = useInView(canvasRef);
  const sim = useRef<Sim | null>(null);
  const [stats, setStats] = useState<FireStats>(EMPTY_STATS);
  const [cursor, setCursorState] = useState<{ x: number; y: number }>({
    x: DEFAULT_IGNITION.x,
    y: DEFAULT_IGNITION.y,
  });
  const cursorRef = useRef({ ...cursor, visible: false });
  const live = useRef({ conditions, paused, satellite, reducedMotion });
  useLayoutEffect(() => {
    live.current = { conditions, paused, satellite, reducedMotion };
  });

  const ensure = useCallback((): Sim => {
    if (!sim.current) sim.current = createSim(live.current.conditions.slopeDeg);
    return sim.current;
  }, []);

  const draw = useCallback((t: number) => {
    const canvas = canvasRef.current;
    const s = sim.current;
    if (!canvas || !s) return;
    const { conditions: c, satellite: sat, reducedMotion: still } = live.current;
    const fuelKey = c.dryness;
    if (!s.fuelLayer || s.fuelKey !== fuelKey) {
      s.fuelLayer = renderFuel(s.landscape, c.dryness);
      s.fuelKey = fuelKey;
    }
    if (!s.shadeLayer || s.shadeKey !== c.slopeDeg) {
      s.shadeLayer = renderShade(c.slopeDeg);
      s.shadeKey = c.slopeDeg;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const cs = W / GRID_W;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(s.fuelLayer, 0, 0, W, H);
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(s.shadeLayer, 0, 0, W, H);

    // Burn scar (multiply) and fire glow (additive): colors per cell first,
    // then spread onto the jittered high resolution layers.
    const f = s.fire;
    const scarCell = s.scarCell;
    const glowCell = s.glowCell;
    const step = f.step;
    // Little endian RGBA packing: alpha in the high byte.
    const pack = (r: number, g: number, b: number, a: number) =>
      ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    const WHITE = pack(255, 255, 255, 255);
    for (let k = 0; k < f.cell.length; k++) {
      const state = f.cell[k];
      if (state === BURNED) {
        const age = step - f.litAt[k]!;
        const v = 44 + Math.min(26, age * 0.12);
        scarCell[k] = pack(v + 6, v, v - 4, 255);
        const cooling = age - FUELS[s.landscape.fuel[k]!]!.burnSteps;
        if (cooling < 24 && !still) {
          const e = (1 - cooling / 24) * 0.5;
          glowCell[k] = pack(170 * e, 34 * e, 8 * e, 255 * e);
        } else glowCell[k] = 0;
      } else if (state === BURNING) {
        scarCell[k] = pack(150, 110, 90, 255);
        const total = FUELS[s.landscape.fuel[k]!]!.burnSteps;
        const life = Math.min(1, (step - f.litAt[k]!) / total);
        const flicker = still ? 0.9 : 0.62 + 0.3 * hash(k, Math.floor(t * 14));
        // Fresh flames are white hot yellow, older ones deepen to orange and red.
        glowCell[k] = pack(
          255 * flicker,
          (226 - life * 150) * flicker,
          (120 - life * 110) * flicker,
          255,
        );
      } else {
        scarCell[k] = WHITE;
        glowCell[k] = 0;
      }
    }
    const scarHi = new Uint32Array(s.scarImg.data.buffer);
    const glowHi = new Uint32Array(s.glowHiImg.data.buffer);
    const lookup = s.lookup;
    for (let i = 0; i < lookup.length; i++) {
      const k = lookup[i]!;
      scarHi[i] = scarCell[k]!;
      glowHi[i] = glowCell[k]!;
    }
    new Uint32Array(s.glowImg.data.buffer).set(glowCell);
    ctx2d(s.scar).putImageData(s.scarImg, 0, 0);
    ctx2d(s.glowHi).putImageData(s.glowHiImg, 0, 0);
    ctx2d(s.glow).putImageData(s.glowImg, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(s.scar, 0, 0, W, H);

    if (f.burning > 0 || s.smokeCount > 0 || f.burned > 0) {
      const b60 = ctx2d(s.bloom60);
      b60.clearRect(0, 0, s.bloom60.width, s.bloom60.height);
      b60.drawImage(s.glow, 0, 0, s.bloom60.width, s.bloom60.height);
      const b30 = ctx2d(s.bloom30);
      b30.clearRect(0, 0, s.bloom30.width, s.bloom30.height);
      b30.drawImage(s.bloom60, 0, 0, s.bloom30.width, s.bloom30.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(s.glowHi, 0, 0, W, H);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(s.bloom60, 0, 0, W, H);
      ctx.globalAlpha = 0.7;
      ctx.drawImage(s.bloom30, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // Smoke drifts downwind, growing and thinning.
    ctx.globalCompositeOperation = 'source-over';
    const sm = s.smoke;
    for (let i = 0; i < s.smokeCount; i++) {
      const o = i * SMOKE_FIELDS;
      const age = sm[o + 4]!;
      const life = sm[o + 5]!;
      const p = age / life;
      const size = (sm[o + 6]! + p * 7) * cs;
      ctx.globalAlpha = 0.16 * Math.sin(Math.PI * Math.min(1, p)) * (1 - p * 0.3);
      ctx.drawImage(s.sprite, sm[o]! * cs - size / 2, sm[o + 1]! * cs - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    // Satellite pixels: a grid, and the pixels with fire in them, marked at their centers.
    if (sat !== 'off') {
      const px = sat === 'viirs' ? VIIRS_CELLS : MODIS_CELLS;
      const size = px * cs;
      ctx.strokeStyle = 'rgb(255 255 255 / 0.16)';
      ctx.lineWidth = Math.max(1, cs * 0.12);
      ctx.beginPath();
      for (let x = size; x < W - 1; x += size) {
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, H);
      }
      for (let y = size; y < H - 1; y += size) {
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(W, Math.round(y) + 0.5);
      }
      ctx.stroke();
      const cols = Math.ceil(GRID_W / px);
      const found = detections(f, GRID_W, GRID_H, px);
      for (const d of found) {
        const x = (d % cols) * size;
        const y = Math.floor(d / cols) * size;
        const w = Math.min(size, W - x);
        const h = Math.min(size, H - y);
        ctx.fillStyle = 'rgb(255 122 40 / 0.2)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgb(255 160 90 / 0.95)';
        ctx.lineWidth = Math.max(1.5, cs * 0.22);
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        const r = Math.max(3, cs * 0.5);
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ff8a3a';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, cs * 0.18);
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
    }

    // Cinematic vignette.
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.68);
    v.addColorStop(0, 'rgb(0 0 0 / 0)');
    v.addColorStop(1, 'rgb(4 6 12 / 0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    // Keyboard and pointer cursor.
    const cur = cursorRef.current;
    if (cur.visible) {
      const x = (cur.x + 0.5) * cs;
      const y = (cur.y + 0.5) * cs;
      const r = cs * 1.8;
      ctx.lineWidth = Math.max(1.5, cs * 0.2);
      ctx.strokeStyle = 'rgb(255 255 255 / 0.95)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.moveTo(x - r * 1.7, y);
      ctx.lineTo(x - r * 1.2, y);
      ctx.moveTo(x + r * 1.2, y);
      ctx.lineTo(x + r * 1.7, y);
      ctx.moveTo(x, y - r * 1.7);
      ctx.lineTo(x, y - r * 1.2);
      ctx.moveTo(x, y + r * 1.2);
      ctx.lineTo(x, y + r * 1.7);
      ctx.stroke();
    }
  }, []);

  const publish = useCallback((force = false) => {
    const s = sim.current;
    if (!s) return;
    const now = performance.now();
    if (!force && now - s.statsAt < 250) return;
    s.statsAt = now;
    const next = computeStats(s);
    setStats((prev) =>
      prev.burnedHa === next.burnedHa &&
      prev.burningHa === next.burningHa &&
      prev.viirs === next.viirs &&
      prev.modis === next.modis &&
      prev.running === next.running
        ? prev
        : next,
    );
  }, []);

  /** Reduced motion: no animation, so jump straight to the finished burn. */
  const burnOut = useCallback(() => {
    const s = ensure();
    s.fire = emptyFire(s.landscape);
    s.rand = mulberry32(1);
    for (const p of s.ignitions) igniteCells(s.fire, s.landscape, p.x, p.y, 1);
    for (let i = 0; i < 3000 && s.fire.burning > 0; i++)
      stepFire(s.fire, s.landscape, live.current.conditions, s.rand);
    s.smokeCount = 0;
  }, [ensure]);

  // Slope reshapes the hill (the fuel map stays the same, so a fire in progress carries on).
  useEffect(() => {
    const s = ensure();
    const next = makeLandscape(conditions.slopeDeg);
    s.landscape = next;
    if (reducedMotion && s.ignitions.length) burnOut();
    draw(0);
    publish(true);
  }, [conditions.slopeDeg, ensure, draw, reducedMotion, burnOut, publish]);

  useEffect(() => {
    if (!reducedMotion) {
      draw(performance.now() / 1000);
      return;
    }
    const s = ensure();
    if (s.ignitions.length) burnOut();
    draw(0);
    publish(true);
  }, [
    conditions.windMph,
    conditions.windFromDeg,
    conditions.dryness,
    satellite,
    reducedMotion,
    ensure,
    burnOut,
    draw,
    publish,
  ]);

  // Canvas resolution follows its box and the screen density.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      draw(performance.now() / 1000);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw]);

  const ignite = useCallback(
    (x: number, y: number) => {
      const s = ensure();
      const cx = Math.max(0, Math.min(GRID_W - 1, Math.round(x)));
      const cy = Math.max(0, Math.min(GRID_H - 1, Math.round(y)));
      s.ignitions.push({ x: cx, y: cy });
      if (live.current.reducedMotion) burnOut();
      else {
        igniteCells(s.fire, s.landscape, cx, cy, 1);
        collectBurning(s);
      }
      draw(performance.now() / 1000);
      publish(true);
    },
    [ensure, burnOut, draw, publish],
  );

  const reset = useCallback(() => {
    const s = ensure();
    s.fire = emptyFire(s.landscape);
    s.ignitions = [];
    s.smokeCount = 0;
    s.burningLen = 0;
    s.rand = mulberry32(1);
    draw(performance.now() / 1000);
    publish(true);
  }, [ensure, draw, publish]);

  const setCursor = useCallback(
    (x: number, y: number, visible = true) => {
      const nx = Math.max(0, Math.min(GRID_W - 1, Math.round(x)));
      const ny = Math.max(0, Math.min(GRID_H - 1, Math.round(y)));
      cursorRef.current = { x: nx, y: ny, visible };
      setCursorState((c) => (c.x === nx && c.y === ny ? c : { x: nx, y: ny }));
      if (live.current.reducedMotion || !sim.current?.fire.burning) draw(performance.now() / 1000);
    },
    [draw],
  );

  const hideCursor = useCallback(() => {
    cursorRef.current = { ...cursorRef.current, visible: false };
    draw(performance.now() / 1000);
  }, [draw]);

  useFrame((dt, t) => {
    const s = sim.current;
    if (!s) return;
    const { conditions: c, paused: hold } = live.current;
    const f = s.fire;
    // Keep the clock running a little after the last flame so the embers cool off.
    if (!hold && (f.burning > 0 || s.afterglow > 0)) {
      s.acc += dt;
      const interval = 1 / STEP_HZ;
      let stepped = false;
      while (s.acc >= interval) {
        s.acc -= interval;
        const wasBurning = f.burning > 0;
        stepFire(f, s.landscape, c, s.rand);
        if (wasBurning && f.burning === 0) s.afterglow = AFTERGLOW_STEPS;
        else if (!wasBurning) s.afterglow = Math.max(0, s.afterglow - 1);
        stepped = true;
      }
      if (stepped) collectBurning(s);
    } else if (
      f.burning === 0 &&
      s.afterglow === 0 &&
      s.smokeCount === 0 &&
      !cursorRef.current.visible
    ) {
      // Nothing is moving: leave the last frame on screen.
      return;
    }
    // Smoke: spawn over burning cells, drift with the wind.
    const sm = s.smoke;
    const wv = downwind(c.windFromDeg);
    const drift = 0.8 + c.windMph * 0.34;
    if (!hold && s.burningLen > 0) {
      // A steady trickle sized to the fire, so the plume keeps flowing instead of
      // filling the particle budget in one burst.
      s.smokeAcc += dt * Math.min(MAX_SMOKE / 7, 6 + s.burningLen * 0.25);
      const spawn = Math.floor(s.smokeAcc);
      s.smokeAcc -= spawn;
      for (let i = 0; i < spawn && s.smokeCount < MAX_SMOKE; i++) {
        const k = s.burningList[Math.floor(Math.random() * s.burningLen)]!;
        const o = s.smokeCount * SMOKE_FIELDS;
        sm[o] = (k % GRID_W) + Math.random();
        sm[o + 1] = Math.floor(k / GRID_W) + Math.random();
        sm[o + 2] = wv.x * drift + (Math.random() - 0.5) * 0.8;
        sm[o + 3] = wv.y * drift + (Math.random() - 0.5) * 0.8;
        sm[o + 4] = 0;
        sm[o + 5] = 5 + Math.random() * 4;
        sm[o + 6] = 1.4 + Math.random() * 1.2;
        s.smokeCount++;
      }
    }
    if (!hold) {
      for (let i = 0; i < s.smokeCount; i++) {
        const o = i * SMOKE_FIELDS;
        sm[o] = sm[o]! + sm[o + 2]! * dt;
        sm[o + 1] = sm[o + 1]! + sm[o + 3]! * dt;
        sm[o + 4] = sm[o + 4]! + dt;
        if (sm[o + 4]! >= sm[o + 5]!) {
          // Swap the last particle into this slot.
          s.smokeCount--;
          const last = s.smokeCount * SMOKE_FIELDS;
          for (let j = 0; j < SMOKE_FIELDS; j++) sm[o + j] = sm[last + j]!;
          i--;
        }
      }
    }
    draw(t);
    publish();
  }, inView && !reducedMotion);

  return { canvasRef, stats, ignite, reset, cursor, setCursor, hideCursor };
}
