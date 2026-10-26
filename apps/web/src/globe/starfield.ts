import { SkyBox } from 'cesium';

/**
 * A procedural star field rendered to six cube faces. Sparse, crisp pinpoint
 * stars with a realistic brightness distribution read as premium; the default
 * Cesium sky map is softer and busier.
 */

const FACES = [
  'positiveX',
  'negativeX',
  'positiveY',
  'negativeY',
  'positiveZ',
  'negativeZ',
] as const;

/** Small deterministic PRNG so the sky is identical on every load. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Star tints from blue white through white to warm, weighted toward white. */
const TINTS = [
  '#cfdcff',
  '#e3eaff',
  '#f4f6ff',
  '#ffffff',
  '#ffffff',
  '#fff6e8',
  '#ffe9cf',
  '#ffd9b0',
];

function drawFace(size: number, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const rand = mulberry32(seed);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);

  // Faint large scale variation so the sky is not a flat void.
  for (let i = 0; i < 3; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.35 + rand() * 0.4);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${40 + rand() * 30}, ${50 + rand() * 30}, ${90 + rand() * 50}, 0.05)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const count = Math.round((size * size) / 1100);
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    // Power law: most stars are faint, very few are bright.
    const m = rand() ** 6;
    const alpha = 0.16 + m * 0.84;
    const radius = 0.45 + m * 1.35;
    const tint = TINTS[Math.floor(rand() * TINTS.length)] ?? '#ffffff';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (m > 0.55) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 5);
      glow.addColorStop(0, 'rgba(210, 225, 255, 0.22)');
      glow.addColorStop(1, 'rgba(210, 225, 255, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

export function createStarfield(size = 2048): SkyBox {
  const sources = Object.fromEntries(
    FACES.map((face, i) => [face, drawFace(size, 0x7e77a + i * 977)]),
  );
  return new SkyBox({ sources });
}
