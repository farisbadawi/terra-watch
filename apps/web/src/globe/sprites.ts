/**
 * Marker textures, drawn once on canvas and cached as data URLs (Cesium dedupes
 * billboard images by URL, so every marker of a kind shares one atlas slot).
 * Drawn at 2x so they stay crisp on high density displays.
 */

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

const LABEL_FONT = "600 24px 'Inter Variable'";

/** Sprites with text are only cached once the web font is ready, so none keep a fallback face. */
const fontReady = () =>
  typeof document === 'undefined' || !document.fonts || document.fonts.check(LABEL_FONT);
if (typeof document !== 'undefined' && document.fonts) void document.fonts.load(LABEL_FONT);

function rgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Bright core: white hot center fading through the hazard color. */
export const coreSprite = (color: string) =>
  sprite(`core:${color}`, 64, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, rgba(color, 1));
    g.addColorStop(0.62, rgba(color, 0.95));
    g.addColorStop(0.8, rgba(color, 0.35));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

/** Soft bloom halo with a gaussian like falloff. */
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

/** Thin glowing ring, used for live pulses and severe ripples. */
export const ringSprite = (color: string, weight = 1) =>
  sprite(`ring:${color}:${weight}`, 128, (ctx, s) => {
    const c = s / 2;
    const r = c - 8;
    ctx.shadowColor = rgba(color, 0.9);
    ctx.shadowBlur = 6;
    ctx.strokeStyle = rgba(color, 0.95);
    ctx.lineWidth = 2.4 * weight;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  });

/** Selection reticle: two concentric rings in the accent color. */
export const selectionSprite = (color: string) =>
  sprite(`selection:${color}`, 128, (ctx, s) => {
    const c = s / 2;
    ctx.shadowColor = rgba(color, 0.8);
    ctx.shadowBlur = 8;
    ctx.strokeStyle = rgba(color, 1);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, c - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(color, 0.4);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, c - 24, 0, Math.PI * 2);
    ctx.stroke();
  });

/** Compact count label: "7", "48", "120", "1.2k". Keeps the number of cluster textures small. */
export function clusterLabel(count: number): string {
  if (count < 100) return String(count);
  if (count < 1000) return String(Math.round(count / 10) * 10);
  return `${(count / 1000).toFixed(count < 10_000 ? 1 : 0)}k`;
}

/** Cluster: a translucent glass disc with a glowing rim and the count baked in. */
export const clusterSprite = (color: string, label: string) =>
  sprite(
    `cluster:${color}:${label}`,
    112,
    (ctx, s) => {
      const c = s / 2;
      const r = c * 0.5;

      const glow = ctx.createRadialGradient(c, c, r * 0.6, c, c, c);
      glow.addColorStop(0, rgba(color, 0.32));
      glow.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);

      const body = ctx.createRadialGradient(c, c - r * 0.35, 0, c, c, r);
      body.addColorStop(0, 'rgba(14, 18, 30, 0.72)');
      body.addColorStop(1, 'rgba(8, 11, 20, 0.86)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = rgba(color, 0.9);
      ctx.shadowBlur = 8;
      ctx.strokeStyle = rgba(color, 0.95);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#f4f6fb';
      const fontSize = label.length >= 4 ? 21 : label.length === 3 ? 24 : 27;
      ctx.font = `600 ${fontSize}px 'Inter Variable', ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, c, c + 1.5);
    },
    fontReady(),
  );

/** Reads a design token at runtime so the globe and the UI share one palette. */
export function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}
