import * as THREE from 'three';
import { rng, type Bin, type Rand } from './util';

/**
 * Procedural surface textures, painted on canvases at startup. The app ships
 * no third party art, so grass, asphalt, siding, shingles, bark, and the rest
 * are drawn here. Every tiling texture wraps seamlessly; each one notes how
 * many meters a single tile covers so materials can repeat it at true scale.
 */

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h = w): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: false });
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

/** Tileable value noise, summed over octaves, painted at low resolution. */
function noiseField(size: number, period: number, octaves: number, seed: number): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  let p = period;
  for (let o = 0; o < octaves; o++) {
    const lat = new Float32Array(p * p);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * p;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const r0 = (y0 % p) * p;
      const r1 = ((y0 + 1) % p) * p;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * p;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const c0 = x0 % p;
        const c1 = (x0 + 1) % p;
        const a = lat[r0 + c0]! + (lat[r0 + c1]! - lat[r0 + c0]!) * sx;
        const b = lat[r1 + c0]! + (lat[r1 + c1]! - lat[r1 + c0]!) * sx;
        out[y * size + x]! += (a + (b - a) * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.5;
    p *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
}

/** Paints a noise field through a color ramp onto a small canvas, to be scaled up smoothly. */
function rampCanvas(
  size: number,
  field: Float32Array,
  stops: Array<[number, [number, number, number]]>,
): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const v = field[i]!;
    let k = 0;
    while (k < stops.length - 2 && v > stops[k + 1]![0]) k++;
    const [p0, c0] = stops[k]!;
    const [p1, c1] = stops[k + 1]!;
    const t = Math.min(1, Math.max(0, (v - p0) / (p1 - p0)));
    img.data[i * 4] = c0[0] + (c1[0] - c0[0]) * t;
    img.data[i * 4 + 1] = c0[1] + (c1[1] - c0[1]) * t;
    img.data[i * 4 + 2] = c0[2] + (c1[2] - c0[2]) * t;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Draws a small canvas over a big one with smoothing, tiled 3x3 so the wrap stays seamless. */
function drawTiled(ctx: Ctx, src: HTMLCanvasElement, w: number, h: number, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) ctx.drawImage(src, dx * w, dy * h, w, h);
  ctx.restore();
}

/** Per pixel grain, added in place. */
function grain(ctx: Ctx, w: number, h: number, amount: number, r: Rand) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] = d[i]! + n;
    d[i + 1] = d[i + 1]! + n;
    d[i + 2] = d[i + 2]! + n;
  }
  ctx.putImageData(img, 0, 0);
}

/** Draws with wraparound, so strokes that cross an edge continue on the other side. */
function wrapped(
  w: number,
  h: number,
  x: number,
  y: number,
  pad: number,
  draw: (x: number, y: number) => void,
) {
  draw(x, y);
  if (x < pad) draw(x + w, y);
  if (x > w - pad) draw(x - w, y);
  if (y < pad) draw(x, y + h);
  if (y > h - pad) draw(x, y - h);
}

const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

export interface TextureSet {
  /** 4 m tile. */
  grass: THREE.Texture;
  /** 4 m tile. */
  asphalt: THREE.Texture;
  asphaltRough: THREE.Texture;
  /** 2 m tile. */
  concrete: THREE.Texture;
  /** 2.56 m tile, 16 laps. */
  siding: THREE.Texture;
  sidingBump: THREE.Texture;
  /** 1 m by 0.84 m tile: 3 tabs across, 6 courses. */
  shingles: THREE.Texture;
  shinglesBump: THREE.Texture;
  /** 2.44 m tile of oriented strand board decking. */
  osb: THREE.Texture;
  /** 1 m around by 2 m tall. */
  bark: THREE.Texture;
  barkBump: THREE.Texture;
  /** Bare wood under the bark. */
  sapwood: THREE.Texture;
  /** Weathered wood grain, 0.5 m by 2 m. */
  wood: THREE.Texture;
  /** 1 m tile. */
  brick: THREE.Texture;
  /** 1 m tile of ribbed aluminum siding. */
  metal: THREE.Texture;
  /** 1 m tile of vertical vinyl skirting. */
  skirting: THREE.Texture;
  /** Alpha cutout card of a leaf cluster. */
  leaves: THREE.Texture;
  /** 2 by 2 atlas of soft cloud puffs (alpha). */
  puff: THREE.Texture;
  /** A lit room seen through a window, for emissive maps. */
  room: THREE.Texture;
  /** Soft round contact shadow. */
  blob: THREE.Texture;
  /** White radial glow for lamps and flashes. */
  glow: THREE.Texture;
  /** Floorboards, 2 m tile. */
  floor: THREE.Texture;
  /** Tileable fractal noise for shaders: three independent fields in r, g, b. */
  noise: THREE.Texture;
  /** Alpha cutout of a tuft of grass blades. */
  blades: THREE.Texture;
}

export function createTextures(bin: Bin, anisotropy: number): TextureSet {
  const tex = (c: HTMLCanvasElement, color = true, repeat = true) => {
    const t = bin.add(new THREE.CanvasTexture(c));
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };

  // Grass: patchy green and dry straw, with thousands of short blades on top.
  const grass = (() => {
    const W = 512;
    const [c, ctx] = canvas(W);
    const base = rampCanvas(128, noiseField(128, 6, 4, 11), [
      [0.2, [44, 58, 30]],
      [0.48, [62, 76, 38]],
      [0.62, [78, 84, 46]],
      [0.8, [96, 92, 58]],
    ]);
    drawTiled(ctx, base, W, W);
    const r = rng(12);
    const tones = [
      [52, 70, 34],
      [70, 88, 42],
      [88, 98, 52],
      [40, 52, 28],
      [104, 100, 64],
      [60, 80, 36],
    ] as const;
    ctx.lineCap = 'round';
    for (let i = 0; i < 16000; i++) {
      const t = tones[(r() * tones.length) | 0]!;
      const x = r() * W;
      const y = r() * W;
      const a = r() * Math.PI * 2;
      const len = 2 + r() * 6;
      ctx.strokeStyle = rgb(t[0], t[1], t[2], 0.35 + r() * 0.45);
      ctx.lineWidth = 0.8 + r() * 1.1;
      wrapped(W, W, x, y, 8, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        ctx.stroke();
      });
    }
    grain(ctx, W, W, 14, r);
    return tex(c);
  })();

  // Asphalt: dark binder with light aggregate; a wet sheen comes from the roughness map.
  const [asphalt, asphaltRough] = (() => {
    const W = 512;
    const [c, ctx] = canvas(W);
    const base = rampCanvas(128, noiseField(128, 5, 4, 21), [
      [0.2, [44, 45, 47]],
      [0.8, [66, 66, 66]],
    ]);
    drawTiled(ctx, base, W, W);
    const r = rng(22);
    for (let i = 0; i < 9000; i++) {
      const v = 70 + r() * 70;
      ctx.fillStyle = rgb(v, v, v * 0.97, 0.25 + r() * 0.45);
      const s = 0.6 + r() * 1.8;
      ctx.fillRect(r() * W, r() * W, s, s);
    }
    // Sealed cracks.
    ctx.strokeStyle = 'rgba(20,20,22,0.55)';
    for (let k = 0; k < 4; k++) {
      ctx.lineWidth = 1 + r() * 2;
      ctx.beginPath();
      let x = r() * W;
      let y = r() * W;
      ctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += (r() - 0.5) * 40;
        y += r() * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    grain(ctx, W, W, 22, r);
    const rough = rampCanvas(128, noiseField(128, 4, 4, 23), [
      [0.3, [95, 95, 95]],
      [0.55, [150, 150, 150]],
      [0.75, [205, 205, 205]],
    ]);
    const [rc, rctx] = canvas(256);
    drawTiled(rctx, rough, 256, 256);
    return [tex(c), tex(rc, false)];
  })();

  const concrete = (() => {
    const W = 256;
    const [c, ctx] = canvas(W);
    drawTiled(
      ctx,
      rampCanvas(64, noiseField(64, 4, 4, 31), [
        [0.25, [132, 130, 124]],
        [0.8, [170, 168, 160]],
      ]),
      W,
      W,
    );
    const r = rng(32);
    for (let i = 0; i < 1600; i++) {
      const v = r() < 0.5 ? 100 : 196;
      ctx.fillStyle = rgb(v, v, v, 0.25);
      ctx.fillRect(r() * W, r() * W, 1, 1);
    }
    grain(ctx, W, W, 16, r);
    return tex(c);
  })();

  // Lap siding: 16 courses, each shaded under the lip of the one above.
  const [siding, sidingBump] = (() => {
    const W = 512;
    const lap = W / 16;
    const [c, ctx] = canvas(W);
    const [b, bctx] = canvas(W);
    const r = rng(41);
    const grainField = rampCanvas(128, noiseField(128, 8, 3, 42), [
      [0, [0, 0, 0]],
      [1, [255, 255, 255]],
    ]);
    for (let i = 0; i < 16; i++) {
      const y = i * lap;
      const g = ctx.createLinearGradient(0, y, 0, y + lap);
      g.addColorStop(0, '#a39a86');
      g.addColorStop(0.18, '#c4baa3');
      g.addColorStop(0.9, '#d6ccb5');
      g.addColorStop(1, '#8c8473');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, lap);
      const gb = bctx.createLinearGradient(0, y, 0, y + lap);
      gb.addColorStop(0, '#202020');
      gb.addColorStop(0.15, '#707070');
      gb.addColorStop(0.92, '#e0e0e0');
      gb.addColorStop(1, '#ffffff');
      bctx.fillStyle = gb;
      bctx.fillRect(0, y, W, lap);
    }
    ctx.globalCompositeOperation = 'soft-light';
    drawTiled(ctx, grainField, W, W, 0.35);
    ctx.globalCompositeOperation = 'source-over';
    // Faint butt joints and grime streaks.
    for (let i = 0; i < 16; i++) {
      const x = r() * W;
      ctx.fillStyle = 'rgba(90,82,70,0.35)';
      ctx.fillRect(x, i * (W / 16) + 2, 1.5, W / 16 - 3);
    }
    grain(ctx, W, W, 8, r);
    return [tex(c), tex(b, false)];
  })();

  // Three tab asphalt shingles: 6 courses of 3 tabs per tile, half tab offset per course.
  const [shingles, shinglesBump] = (() => {
    const W = 510;
    const H = 432;
    const course = H / 6;
    const tab = W / 3;
    const [c, ctx] = canvas(W, H);
    const [b, bctx] = canvas(W, H);
    const r = rng(51);
    bctx.fillStyle = '#b0b0b0';
    bctx.fillRect(0, 0, W, H);
    for (let row = 0; row < 6; row++) {
      const y = row * course;
      const off = (row % 2) * (tab / 2);
      // Three tones per course, reused across the wrap so the tile stays seamless.
      const tones = [0, 1, 2].map(() => [54 + r() * 26, r() * 8] as const);
      for (let k = -1; k < 4; k++) {
        const x = k * tab + off;
        const [v, warm] = tones[(k + 3) % 3]!;
        ctx.fillStyle = rgb(v + warm, v + warm * 0.6, v - 2);
        ctx.fillRect(x, y, tab, course);
      }
      // Shadow under each course's butt edge, then the slot between tabs.
      const g = ctx.createLinearGradient(0, y, 0, y + course);
      g.addColorStop(0, 'rgba(0,0,0,0.5)');
      g.addColorStop(0.12, 'rgba(0,0,0,0.12)');
      g.addColorStop(0.85, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.06)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, course);
      const gb = bctx.createLinearGradient(0, y, 0, y + course);
      gb.addColorStop(0, '#303030');
      gb.addColorStop(0.15, '#909090');
      gb.addColorStop(1, '#f0f0f0');
      bctx.fillStyle = gb;
      bctx.fillRect(0, y, W, course);
      for (let k = -1; k < 4; k++) {
        const x = k * tab + off;
        ctx.fillStyle = 'rgba(14,14,16,0.85)';
        ctx.fillRect(x - 1.5, y, 3, course);
        bctx.fillStyle = '#101010';
        bctx.fillRect(x - 1.5, y, 3, course);
      }
    }
    // Granules.
    const img = ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (r() - 0.5) * 36 + (r() < 0.02 ? 30 : 0);
      img.data[i] = img.data[i]! + n;
      img.data[i + 1] = img.data[i + 1]! + n;
      img.data[i + 2] = img.data[i + 2]! + n;
    }
    ctx.putImageData(img, 0, 0);
    return [tex(c), tex(b, false)];
  })();

  // Oriented strand board decking, 2.44 m per tile: two 4 by 8 foot sheets with their
  // seams, nail lines over the rafters, and scraps of black roofing felt.
  const osb = (() => {
    const W = 512;
    const [c, ctx] = canvas(W);
    ctx.fillStyle = '#a89070';
    ctx.fillRect(0, 0, W, W);
    const r = rng(61);
    for (let i = 0; i < 2600; i++) {
      const v = r();
      ctx.fillStyle = rgb(140 + v * 70, 116 + v * 56, 80 + v * 40, 0.5);
      const x = r() * W;
      const y = r() * W;
      const a = r() * Math.PI;
      const len = 8 + r() * 20;
      const wid = 3 + r() * 5;
      wrapped(W, W, x, y, 24, (px, py) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a);
        ctx.fillRect(-len / 2, -wid / 2, len, wid);
        ctx.restore();
      });
    }
    ctx.fillStyle = 'rgba(40,30,20,0.7)';
    ctx.fillRect(0, 0, W, 2);
    ctx.fillRect(0, W / 2 - 1, W, 2);
    ctx.fillRect(0, 0, 2, W);
    ctx.fillStyle = 'rgba(30,24,18,0.45)';
    for (let x = 32; x < W; x += 102) for (let y = 4; y < W; y += 14) ctx.fillRect(x, y, 2, 2);
    for (let k = 0; k < 7; k++) {
      ctx.fillStyle = `rgba(22,22,24,${0.75 + r() * 0.2})`;
      ctx.beginPath();
      const cx = r() * W;
      const cy = r() * W;
      const n = 6;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2;
        const d = 12 + r() * 34;
        ctx.lineTo(cx + Math.cos(a) * d * 1.6, cy + Math.sin(a) * d * 0.6);
      }
      ctx.fill();
    }
    grain(ctx, W, W, 14, r);
    return tex(c);
  })();

  // Bark: deep vertical furrows from noise stretched along the trunk.
  const barkPair = (light: boolean, seed: number) => {
    const w = 64;
    const h = 64;
    const f = noiseField(64, 16, 3, seed);
    const [s, sctx] = canvas(w, h);
    const img = sctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Sample with a vertical stretch so ridges run up the trunk.
        const v = f[((y >> 2) * w + x) % f.length]!;
        const ridge = Math.pow(Math.abs(Math.sin(x * 0.55 + v * 5)), 0.6);
        const t = 0.35 * v + 0.65 * ridge;
        const i = (y * w + x) * 4;
        if (light) {
          img.data[i] = 168 + t * 46;
          img.data[i + 1] = 156 + t * 44;
          img.data[i + 2] = 132 + t * 40;
        } else {
          img.data[i] = 46 + t * 52;
          img.data[i + 1] = 40 + t * 46;
          img.data[i + 2] = 34 + t * 40;
        }
        img.data[i + 3] = 255;
      }
    sctx.putImageData(img, 0, 0);
    const [c, ctx] = canvas(256, 512);
    drawTiled(ctx, s, 256, 512);
    grain(ctx, 256, 512, light ? 10 : 18, rng(seed + 1));
    if (light) {
      // Streaks where the bark tore away.
      const r = rng(seed + 2);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = rgb(120 + r() * 40, 96 + r() * 30, 64, 0.3);
        ctx.fillRect(r() * 256, r() * 512, 1 + r() * 2, 30 + r() * 120);
      }
    }
    return c;
  };
  const barkCanvas = barkPair(false, 71);
  const bark = tex(barkCanvas);
  const barkBump = tex(barkCanvas, false);
  const sapwood = tex(barkPair(true, 81));

  const wood = (() => {
    const [c, ctx] = canvas(128, 512);
    ctx.fillStyle = '#6f5c48';
    ctx.fillRect(0, 0, 128, 512);
    const r = rng(91);
    for (let i = 0; i < 90; i++) {
      const v = r();
      ctx.strokeStyle = rgb(80 + v * 60, 66 + v * 48, 52 + v * 34, 0.5);
      ctx.lineWidth = 0.6 + r() * 2;
      const x = r() * 128;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (r() - 0.5) * 10, 170, x + (r() - 0.5) * 10, 340, x, 512);
      ctx.stroke();
    }
    grain(ctx, 128, 512, 14, r);
    return tex(c);
  })();

  const brick = (() => {
    const W = 256;
    const rows = 16;
    const rh = W / rows;
    const bw = W / 5;
    const [c, ctx] = canvas(W);
    ctx.fillStyle = '#8f877c';
    ctx.fillRect(0, 0, W, W);
    const r = rng(101);
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw / 2);
      for (let k = -1; k < 6; k++) {
        const v = r();
        ctx.fillStyle = rgb(118 + v * 40, 52 + v * 22, 40 + v * 16);
        ctx.fillRect(k * bw + off + 1.5, row * rh + 1.5, bw - 3, rh - 3);
      }
    }
    grain(ctx, W, W, 22, r);
    return tex(c);
  })();

  // Ribbed aluminum siding for the mobile home.
  const metal = (() => {
    const W = 256;
    const [c, ctx] = canvas(W);
    for (let i = 0; i < 8; i++) {
      const y = i * 32;
      const g = ctx.createLinearGradient(0, y, 0, y + 32);
      g.addColorStop(0, '#cfcabd');
      g.addColorStop(0.45, '#e9e5da');
      g.addColorStop(0.55, '#ddd8cc');
      g.addColorStop(1, '#b9b4a8');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, 32);
    }
    grain(ctx, W, W, 6, rng(111));
    return tex(c);
  })();

  const skirting = (() => {
    const W = 256;
    const [c, ctx] = canvas(W);
    for (let i = 0; i < 8; i++) {
      const x = i * 32;
      const g = ctx.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, '#a9a69d');
      g.addColorStop(0.5, '#cfccc3');
      g.addColorStop(1, '#9c998f');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 32, W);
    }
    // Mud splashed along the bottom.
    const g = ctx.createLinearGradient(0, W * 0.7, 0, W);
    g.addColorStop(0, 'rgba(70,60,44,0)');
    g.addColorStop(1, 'rgba(70,60,44,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    grain(ctx, W, W, 8, rng(121));
    return tex(c);
  })();

  // A cluster of broad leaves on a transparent card.
  const leaves = (() => {
    const W = 256;
    const [c, ctx] = canvas(W);
    const r = rng(131);
    const greens = [
      [46, 70, 30],
      [58, 84, 36],
      [70, 96, 42],
      [38, 58, 26],
      [84, 104, 48],
    ] as const;
    ctx.strokeStyle = 'rgba(70,52,36,1)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.moveTo(W / 2, W / 2);
      const a = r() * Math.PI * 2;
      ctx.lineTo(W / 2 + Math.cos(a) * 90, W / 2 + Math.sin(a) * 90);
      ctx.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 100;
      const x = W / 2 + Math.cos(a) * d;
      const y = W / 2 + Math.sin(a) * d;
      const g = greens[(r() * greens.length) | 0]!;
      const len = 14 + r() * 12;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r() * Math.PI * 2);
      ctx.fillStyle = rgb(g[0], g[1], g[2]);
      ctx.beginPath();
      ctx.ellipse(0, 0, len, len * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgb(g[0] * 0.7, g[1] * 0.7, g[2] * 0.7, 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.restore();
    }
    const t = tex(c, true, false);
    t.premultiplyAlpha = false;
    return t;
  })();

  // Soft puffs for clouds, dust, and debris, four variants in a 2 by 2 atlas.
  const puff = (() => {
    const S = 128;
    const [c, ctx] = canvas(S * 2);
    for (let v = 0; v < 4; v++) {
      const f = noiseField(S, 4, 5, 141 + v);
      const img = ctx.createImageData(S, S);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const dx = (x + 0.5) / S - 0.5;
          const dy = (y + 0.5) / S - 0.5;
          const d = Math.sqrt(dx * dx + dy * dy) * 2;
          const n = f[y * S + x]!;
          const a = Math.max(0, 1 - d * (0.75 + n * 0.6));
          const i = (y * S + x) * 4;
          const shade = 200 + n * 55;
          img.data[i] = shade;
          img.data[i + 1] = shade;
          img.data[i + 2] = shade;
          img.data[i + 3] = Math.pow(a, 1.4) * 255 * (0.6 + n * 0.6);
        }
      ctx.putImageData(img, (v % 2) * S, (v >> 1) * S);
    }
    return tex(c, false, false);
  })();

  // A warm room behind glass: ceiling glow, curtains at the edges, furniture shadow.
  const room = (() => {
    const W = 128;
    const [c, ctx] = canvas(W);
    const g = ctx.createRadialGradient(W * 0.55, W * 0.25, 4, W * 0.5, W * 0.4, W * 0.8);
    g.addColorStop(0, '#ffe2a8');
    g.addColorStop(0.45, '#d98f48');
    g.addColorStop(1, '#4a2a16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = 'rgba(40,22,14,0.75)';
    ctx.fillRect(W * 0.1, W * 0.72, W * 0.55, W * 0.28);
    const curtain = ctx.createLinearGradient(0, 0, W * 0.22, 0);
    curtain.addColorStop(0, 'rgba(120,52,40,0.95)');
    curtain.addColorStop(1, 'rgba(120,52,40,0)');
    ctx.fillStyle = curtain;
    ctx.fillRect(0, 0, W * 0.22, W);
    ctx.save();
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.fillRect(0, 0, W * 0.22, W);
    ctx.restore();
    return tex(c, true, false);
  })();

  const blob = (() => {
    const W = 64;
    const [c, ctx] = canvas(W);
    const g = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    return tex(c, false, false);
  })();

  const glow = (() => {
    const W = 64;
    const [c, ctx] = canvas(W);
    const g = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    return tex(c, true, false);
  })();

  const floor = (() => {
    const W = 256;
    const [c, ctx] = canvas(W);
    const r = rng(151);
    for (let i = 0; i < 16; i++) {
      for (let k = -1; k < 3; k++) {
        const v = r();
        ctx.fillStyle = rgb(120 + v * 30, 82 + v * 20, 50 + v * 14);
        const off = (i * 37) % 128;
        ctx.fillRect(k * 128 + off, i * 16, 127, 15);
      }
    }
    grain(ctx, W, W, 10, r);
    return tex(c);
  })();

  const noise = (() => {
    const S = 256;
    const [c, ctx] = canvas(S);
    const r = noiseField(S, 4, 5, 161);
    const g = noiseField(S, 8, 4, 162);
    const b = noiseField(S, 6, 5, 163);
    const img = ctx.createImageData(S, S);
    // A gentle contrast stretch around the middle, so the fields use more of the range.
    for (let i = 0; i < S * S; i++) {
      img.data[i * 4] = Math.min(255, Math.max(0, (r[i]! - 0.5) * 1.5 * 255 + 128));
      img.data[i * 4 + 1] = Math.min(255, Math.max(0, (g[i]! - 0.5) * 1.5 * 255 + 128));
      img.data[i * 4 + 2] = Math.min(255, Math.max(0, (b[i]! - 0.5) * 1.5 * 255 + 128));
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = tex(c, false);
    t.anisotropy = 1;
    return t;
  })();

  const blades = (() => {
    const W = 128;
    const [c, ctx] = canvas(W);
    const r = rng(171);
    for (let i = 0; i < 34; i++) {
      const x = W * (0.15 + r() * 0.7);
      const h = W * (0.45 + r() * 0.55);
      const lean = (r() - 0.5) * W * 0.35;
      const v = r();
      ctx.fillStyle = rgb(78 + v * 44, 92 + v * 40, 44 + v * 22);
      ctx.beginPath();
      ctx.moveTo(x - 2.2, W);
      ctx.quadraticCurveTo(x + lean * 0.4, W - h * 0.6, x + lean, W - h);
      ctx.quadraticCurveTo(x + lean * 0.4 + 1, W - h * 0.6, x + 2.2, W);
      ctx.closePath();
      ctx.fill();
    }
    const t = tex(c, true, false);
    return t;
  })();

  return {
    noise,
    blades,
    grass,
    asphalt,
    asphaltRough,
    concrete,
    siding,
    sidingBump,
    shingles,
    shinglesBump,
    osb,
    bark,
    barkBump,
    sapwood,
    wood,
    brick,
    metal,
    skirting,
    leaves,
    puff,
    room,
    blob,
    glow,
    floor,
  };
}

/** Clones a texture with its own repeat, so one canvas can tile at several scales. */
export function tiled(
  bin: Bin,
  t: THREE.Texture,
  metersX: number,
  metersY = metersX,
): THREE.Texture {
  const c = bin.add(t.clone());
  c.repeat.set(1 / metersX, 1 / metersY);
  c.needsUpdate = true;
  return c;
}
