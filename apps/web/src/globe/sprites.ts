/**
 * Marker textures, drawn once on canvas and cached as data URLs (Cesium dedupes
 * billboard images by URL, so every marker of a kind shares one atlas slot).
 * Drawn at 4x so they stay crisp on high density displays.
 *
 * The visual language matches the interface: a hazard is a colored badge with
 * its pictogram, minor events are small dots, and labels are dark pills.
 */
import type { PictogramId } from '@terra/shared';
import { PICTOGRAMS, PICTOGRAM_GRID } from '../design/pictograms';

const cache = new Map<string, string>();

function sprite(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  cacheable = true,
): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const url = canvas.toDataURL('image/png');
  if (cacheable) cache.set(key, url);
  return url;
}

const FONT_FAMILY = "'Geist Variable', ui-sans-serif, system-ui, sans-serif";
const LABEL_FONT = `600 24px ${FONT_FAMILY}`;

/** Sprites with text are only cached once the web font is ready, so none keep a fallback face. */
const fontReady = () =>
  typeof document === 'undefined' || !document.fonts || document.fonts.check(LABEL_FONT);
if (typeof document !== 'undefined' && document.fonts) void document.fonts.load(LABEL_FONT);

function rgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const INK = '#0b0d12';
const paths = new Map<string, Path2D>();
const path2d = (d: string) => {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    paths.set(d, p);
  }
  return p;
};

/** Draws a pictogram centered at (cx, cy) with the given size. */
function drawPictogram(
  ctx: CanvasRenderingContext2D,
  id: PictogramId,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / PICTOGRAM_GRID, size / PICTOGRAM_GRID);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const part of PICTOGRAMS[id]) {
    if (part.fill) {
      ctx.fill(path2d(part.d));
    } else {
      ctx.lineWidth = 2.2;
      ctx.stroke(path2d(part.d));
    }
  }
  ctx.restore();
}

/**
 * The hazard badge: a colored disc with a white rim, a soft drop shadow, and
 * the pictogram in dark ink. Drawn into 128 px with room for the shadow; the
 * disc fills the middle 96 px, so a billboard of size S shows a disc of 0.75 S.
 */
export const BADGE_FILL = 0.75;
export const badgeSprite = (glyph: PictogramId, color: string) =>
  sprite(`badge:${glyph}:${color}`, 128, (ctx, s) => {
    const c = s / 2;
    const r = (s * BADGE_FILL) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const body = ctx.createLinearGradient(0, c - r, 0, c + r);
    body.addColorStop(0, color);
    body.addColorStop(1, rgba(color, 1));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(c, c, r - 5, 0, Math.PI * 2);
    ctx.fill();
    // A faint top light, so the disc reads as a physical button rather than a flat dot.
    const sheen = ctx.createLinearGradient(0, c - r, 0, c);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fill();
    drawPictogram(ctx, glyph, c, c, r * 1.12, INK);
  });

/** Minor events: a small solid dot with a dark rim, so it holds up on bright imagery. */
export const dotSprite = (color: string) =>
  sprite(`dot:${color}`, 48, (ctx, s) => {
    const c = s / 2;
    const r = s * 0.36;
    ctx.fillStyle = 'rgba(5, 6, 9, 0.7)';
    ctx.beginPath();
    ctx.arc(c, c, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
  });

/** Soft bloom behind extreme events. */
export const haloSprite = (color: string) =>
  sprite(`halo:${color}`, 128, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    const stops = 10;
    for (let i = 0; i <= stops; i++) {
      const t = i / stops;
      g.addColorStop(t, rgba(color, 0.5 * Math.exp(-((t * 2.6) ** 2))));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

/** Thin ring for the live pulse. */
export const ringSprite = (color: string, weight = 1) =>
  sprite(`ring:${color}:${weight}`, 128, (ctx, s) => {
    const c = s / 2;
    ctx.strokeStyle = rgba(color, 0.95);
    ctx.lineWidth = 3 * weight;
    ctx.beginPath();
    ctx.arc(c, c, c - 6, 0, Math.PI * 2);
    ctx.stroke();
  });

/** Selection: a crisp white ring with a dark outline, readable on any imagery. */
export const selectionSprite = (color: string) =>
  sprite(`selection:${color}`, 128, (ctx, s) => {
    const c = s / 2;
    const r = c - 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(color, 1);
    ctx.lineWidth = 4.5;
    ctx.stroke();
  });

/** Compact count label: "7", "48", "120", "1.2k". Keeps the number of cluster textures small. */
export function clusterLabel(count: number): string {
  if (count < 100) return String(count);
  if (count < 1000) return String(Math.round(count / 10) * 10);
  return `${(count / 1000).toFixed(count < 10_000 ? 1 : 0)}k`;
}

/** Cluster: a disc in the hazard's color with a white rim and the count in dark ink. */
export const clusterSprite = (color: string, label: string) =>
  sprite(
    `cluster:${color}:${label}`,
    128,
    (ctx, s) => {
      const c = s / 2;
      const r = (s * BADGE_FILL) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(c, c, r - 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      const fontSize = label.length >= 4 ? 28 : label.length === 3 ? 32 : 38;
      ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, c, c + 2);
    },
    fontReady(),
  );

/** A map label: white text on a dark pill. Returns the texture and its size in CSS px. */
export function labelSprite(text: string): { url: string; width: number; height: number } {
  const scale = 2;
  const fontPx = 12 * scale;
  const padX = 7 * scale;
  const h = 20 * scale;
  const key = `label:${text}`;
  const measure = document.createElement('canvas').getContext('2d');
  if (measure) measure.font = `600 ${fontPx}px ${FONT_FAMILY}`;
  const w = Math.ceil((measure?.measureText(text).width ?? text.length * 7 * scale) + padX * 2);
  const url = (() => {
    const hit = cache.get(key);
    if (hit) return hit;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(12, 13, 17, 0.86)';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, h / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f5f6f8';
      ctx.font = `600 ${fontPx}px ${FONT_FAMILY}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, padX, h / 2 + 1);
    }
    const data = canvas.toDataURL('image/png');
    if (fontReady()) cache.set(key, data);
    return data;
  })();
  return { url, width: w / scale, height: h / scale };
}

/** Reads a design token at runtime so the globe and the UI share one palette. */
export function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Forecast position marker: a small dark disc with the NHC stage letter (D, S, H, M). */
export const stageSprite = (color: string, letter: string) =>
  sprite(
    `stage:${color}:${letter}`,
    64,
    (ctx, s) => {
      const c = s / 2;
      ctx.fillStyle = 'rgba(12, 13, 17, 0.9)';
      ctx.beginPath();
      ctx.arc(c, c, c - 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(color, 0.95);
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = '#f5f6f8';
      ctx.font = `700 26px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, c, c + 2);
    },
    fontReady(),
  );
