import { memo, useMemo } from 'react';
import { seeded, sizeT, type HailId } from './science';

/**
 * Drawings of the hailstone and of each object on the NWS hail chart. Every
 * drawing is centered on the origin and is exactly 200 units wide (a nominal
 * radius of 100), with its lowest point at y = 100, so the scene can scale it
 * by radius and rest it on the ruler.
 */

const f = (n: number) => n.toFixed(1);

type Pt = [number, number];

/** Closed Catmull-Rom curve through the points, as cubic Beziers. */
function smoothPath(pts: Pt[]): string {
  const n = pts.length;
  const at = (i: number) => pts[((i % n) + n) % n]!;
  let d = `M${f(at(0)[0])} ${f(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
}

interface Knob {
  angle: number;
  height: number;
  width: number;
}

function blobPoints(
  rand: () => number,
  radius: number,
  lump: number,
  knobs: Knob[],
  cx = 0,
  cy = 0,
  n = 80,
): Pt[] {
  const harmonics = [2, 3, 4, 5, 6].map((k) => ({
    k,
    amp: (lump * (0.45 + rand())) / Math.sqrt(k),
    phase: rand() * Math.PI * 2,
  }));
  const pts: Pt[] = [];
  for (let j = 0; j < n; j++) {
    const theta = (j / n) * Math.PI * 2;
    let rr = 1;
    for (const h of harmonics) rr += h.amp * Math.sin(h.k * theta + h.phase);
    for (const kn of knobs) {
      const diff = Math.atan2(Math.sin(theta - kn.angle), Math.cos(theta - kn.angle));
      rr += kn.height * Math.exp(-((diff / kn.width) ** 2));
    }
    pts.push([cx + radius * rr * Math.cos(theta), cy + radius * rr * Math.sin(theta)]);
  }
  return pts;
}

interface StoneShape {
  outer: string;
  layers: { d: string; cloudy: boolean }[];
  bubbles: { x: number; y: number; r: number }[];
}

/**
 * Small stones are nearly round and mostly opaque. Bigger ones carry more
 * alternating layers of clear and cloudy ice and grow lumps on the outside.
 */
function buildStone(inches: number, seed = 11): StoneShape {
  const t = sizeT(inches);
  const rand = seeded(seed + Math.round(inches * 100));
  const lump = 0.012 + 0.05 * t;
  const knobs: Knob[] = [];
  if (t > 0.5) {
    const count = Math.round(3 + 8 * ((t - 0.5) / 0.5));
    for (let i = 0; i < count; i++) {
      knobs.push({
        angle: (i / count) * Math.PI * 2 + rand() * 0.5,
        height: (0.03 + 0.12 * ((t - 0.5) / 0.5)) * (0.5 + rand() * 0.7),
        width: 0.12 + rand() * 0.14,
      });
    }
  }
  const outerPts = blobPoints(rand, 100, lump, knobs);
  // Normalize: exactly 200 wide, centered on x = 0, lowest point at y = 100.
  const xs = outerPts.map((p) => p[0]);
  const ys = outerPts.map((p) => p[1]);
  const s = 200 / (Math.max(...xs) - Math.min(...xs));
  const dx = -((Math.max(...xs) + Math.min(...xs)) / 2) * s;
  const dy = 100 - Math.max(...ys) * s;
  const norm = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [x * s + dx, y * s + dy]);

  const count = 1 + Math.round(t * 4);
  const coreX = (rand() - 0.5) * 14;
  const coreY = (rand() - 0.5) * 14;
  const layers: StoneShape['layers'] = [];
  const bubbles: StoneShape['bubbles'] = [];
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const frac = count === 1 ? 0.6 : 0.86 - (i / (count - 1)) * 0.56;
    const cloudy = last || i % 2 === 0;
    const k = (i + 1) / count;
    const pts = blobPoints(rand, 100 * frac, lump * 0.6, [], coreX * k, coreY * k, 56);
    layers.push({ d: smoothPath(norm(pts)), cloudy });
    if (cloudy) {
      const nb = Math.round(4 + 10 * t * frac);
      for (let b = 0; b < nb; b++) {
        const a = rand() * Math.PI * 2;
        const rr = 100 * frac * (0.3 + 0.55 * rand());
        const [bx, by] = norm([[coreX * k + Math.cos(a) * rr, coreY * k + Math.sin(a) * rr]])[0]!;
        bubbles.push({ x: bx, y: by, r: 1.2 + rand() * 2.4 });
      }
    }
  }
  return { outer: smoothPath(norm(outerPts)), layers, bubbles };
}

export const Hailstone = memo(function Hailstone({
  inches,
  seed,
  glow = true,
}: {
  inches: number;
  seed?: number;
  glow?: boolean;
}) {
  const shape = useMemo(() => buildStone(inches, seed), [inches, seed]);
  return (
    <g>
      {glow && <circle cx="0" cy="0" r="128" fill="url(#hs-ice-glow)" />}
      <path d={shape.outer} fill="url(#hs-ice-shell)" />
      {shape.layers.map((l, i) => (
        <path
          key={i}
          d={l.d}
          fill={l.cloudy ? 'rgb(248 251 255 / 0.56)' : 'rgb(150 190 226 / 0.34)'}
          stroke={l.cloudy ? 'rgb(255 255 255 / 0.4)' : 'rgb(110 150 195 / 0.3)'}
          strokeWidth="1.2"
        />
      ))}
      {shape.bubbles.map((b, i) => (
        <circle key={i} cx={f(b.x)} cy={f(b.y)} r={f(b.r)} fill="rgb(255 255 255 / 0.75)" />
      ))}
      <path d={shape.outer} fill="url(#hs-ice-shade)" />
      <path d={shape.outer} fill="none" stroke="rgb(214 232 248 / 0.45)" strokeWidth="1.2" />
      <path d={shape.outer} fill="none" stroke="url(#hs-rim)" strokeWidth="3.5" />
      <ellipse
        cx="-34"
        cy="-38"
        rx="26"
        ry="12"
        transform="rotate(-32 -34 -38)"
        fill="#ffffff"
        opacity="0.5"
        filter="url(#hs-blur3)"
      />
      <ellipse
        cx="-40"
        cy="-44"
        rx="8"
        ry="4"
        transform="rotate(-32 -40 -44)"
        fill="#ffffff"
        opacity="0.9"
      />
    </g>
  );
});

/** Base, light, and shadow colors for each object's radial shading. */
const PALETTE: Record<Exclude<HailId, 'record'>, [string, string, string]> = {
  pea: ['#c3e78a', '#73b240', '#3a6a1c'],
  marble: ['#e2f2ff', '#86bfeb', '#2d649c'],
  penny: ['#f4c39c', '#c27944', '#6f3d1f'],
  nickel: ['#f3f5f7', '#b9bfc7', '#6b737d'],
  quarter: ['#f6f8fa', '#c4cad2', '#717a85'],
  'half-dollar': ['#f6f8fa', '#c1c7cf', '#6d7681'],
  'ping-pong': ['#ffffff', '#f2f4f6', '#b9c1ca'],
  'golf-ball': ['#ffffff', '#eef1f4', '#aab4bf'],
  lime: ['#cdee7a', '#82b63b', '#3f6b19'],
  'tennis-ball': ['#f5fa96', '#d3e23a', '#8a9819'],
  baseball: ['#fffdf7', '#eee8d9', '#b3a991'],
  apple: ['#ff9a82', '#d63a2b', '#741512'],
  softball: ['#fbfba4', '#e5e44a', '#a09d20'],
  grapefruit: ['#ffcd9e', '#f08d4e', '#ad4b25'],
  cd: ['#f4f7fb', '#cbd3dc', '#8f9aa7'],
};

/** Gradients and filters shared by every drawing. Render once inside <defs>. */
export function ArtDefs() {
  return (
    <>
      {Object.entries(PALETTE).map(([id, [light, base, dark]]) => (
        <radialGradient key={id} id={`hs-${id}`} cx="0.38" cy="0.32" r="0.78">
          <stop offset="0" stopColor={light} />
          <stop offset="0.55" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      ))}
      <radialGradient id="hs-sphere-shade" cx="0.36" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
        <stop offset="0.28" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.8" stopColor="#000000" stopOpacity="0" />
        <stop offset="1" stopColor="#000000" stopOpacity="0.3" />
      </radialGradient>
      <radialGradient id="hs-ice-shell" cx="0.4" cy="0.35" r="0.75">
        <stop offset="0" stopColor="#f1f7ff" stopOpacity="0.82" />
        <stop offset="0.7" stopColor="#c9def2" stopOpacity="0.66" />
        <stop offset="1" stopColor="#9fc0de" stopOpacity="0.8" />
      </radialGradient>
      <radialGradient id="hs-ice-shade" cx="0.34" cy="0.3" r="0.85">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
        <stop offset="0.6" stopColor="#1c3350" stopOpacity="0" />
        <stop offset="1" stopColor="#1c3350" stopOpacity="0.38" />
      </radialGradient>
      <radialGradient id="hs-ice-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.6" stopColor="#bcdcff" stopOpacity="0.1" />
        <stop offset="1" stopColor="#bcdcff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="hs-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
        <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.85" stopColor="#5d7fa3" stopOpacity="0" />
        <stop offset="1" stopColor="#5d7fa3" stopOpacity="0.5" />
      </linearGradient>
      <linearGradient id="hs-cd-rainbow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ff9ad5" />
        <stop offset="0.25" stopColor="#9ad8ff" />
        <stop offset="0.5" stopColor="#b9ffb4" />
        <stop offset="0.75" stopColor="#fff1a1" />
        <stop offset="1" stopColor="#ff9ad5" />
      </linearGradient>
      <clipPath id="hs-clip-ball">
        <circle cx="0" cy="0" r="100" />
      </clipPath>
      <filter id="hs-blur3" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </>
  );
}

const Sphere = ({ id, children }: { id: string; children?: React.ReactNode }) => (
  <g>
    <circle cx="0" cy="0" r="100" fill={`url(#hs-${id})`} />
    {children && <g clipPath="url(#hs-clip-ball)">{children}</g>}
    <circle cx="0" cy="0" r="100" fill="url(#hs-sphere-shade)" />
  </g>
);

/** Points along a cubic Bezier, with unit normals, for stitches. */
function bezierSamples(p: [Pt, Pt, Pt, Pt], count: number) {
  const out: { x: number; y: number; nx: number; ny: number; tx: number; ty: number }[] = [];
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const u = 1 - t;
    const x =
      u ** 3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t ** 3 * p[3][0];
    const y =
      u ** 3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t ** 3 * p[3][1];
    const dx =
      3 * u * u * (p[1][0] - p[0][0]) +
      6 * u * t * (p[2][0] - p[1][0]) +
      3 * t * t * (p[3][0] - p[2][0]);
    const dy =
      3 * u * u * (p[1][1] - p[0][1]) +
      6 * u * t * (p[2][1] - p[1][1]) +
      3 * t * t * (p[3][1] - p[2][1]);
    const len = Math.hypot(dx, dy) || 1;
    out.push({ x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len });
  }
  return out;
}

const SEAMS: [Pt, Pt, Pt, Pt][] = [
  [
    [-64, -77],
    [-12, -34],
    [-12, 34],
    [-64, 77],
  ],
  [
    [64, -77],
    [12, -34],
    [12, 34],
    [64, 77],
  ],
];
const seamD = (p: [Pt, Pt, Pt, Pt]) =>
  `M${p[0][0]} ${p[0][1]} C${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]} ${p[3][0]} ${p[3][1]}`;

function Stitches({ size, color }: { size: number; color: string }) {
  return (
    <>
      {SEAMS.map((seam, s) => (
        <g key={s}>
          <path d={seamD(seam)} stroke="rgb(0 0 0 / 0.12)" strokeWidth="3" fill="none" />
          {bezierSamples(seam, 13).map((p, i) => (
            <path
              key={i}
              d={`M${f(p.x + p.nx * size - p.tx * 3)} ${f(p.y + p.ny * size - p.ty * 3)} L${f(p.x + p.tx * 2)} ${f(p.y + p.ty * 2)} L${f(p.x - p.nx * size - p.tx * 3)} ${f(p.y - p.ny * size - p.ty * 3)}`}
              stroke={color}
              strokeWidth={size * 0.32}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </g>
      ))}
    </>
  );
}

const PORES = Array.from({ length: 70 }, (_, i) => {
  const a = i * 2.39996;
  const r = 96 * Math.sqrt((i + 0.5) / 70);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, s: 1.2 + (i % 3) * 0.5 };
});

const DIMPLES = (() => {
  const out: { x: number; y: number; r: number }[] = [];
  for (let row = -6; row <= 6; row++) {
    for (let col = -6; col <= 6; col++) {
      const x = col * 16 + (row % 2 ? 8 : 0);
      const y = row * 14;
      const d = Math.hypot(x, y);
      if (d > 92) continue;
      out.push({ x, y, r: 6.2 * Math.sqrt(Math.max(0.15, 1 - (d / 100) ** 2)) });
    }
  }
  return out;
})();

function Coin({ id, reeded }: { id: string; reeded?: boolean }) {
  return (
    <g>
      <circle cx="0" cy="0" r="100" fill={`url(#hs-${id})`} />
      {reeded && (
        <circle
          cx="0"
          cy="0"
          r="98"
          fill="none"
          stroke="rgb(0 0 0 / 0.28)"
          strokeWidth="4"
          strokeDasharray="2 2.6"
        />
      )}
      <circle cx="0" cy="0" r="90" fill="none" stroke="rgb(0 0 0 / 0.22)" strokeWidth="3" />
      <circle cx="0" cy="0" r="86" fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="1.5" />
      {/* An embossed profile, lit from the upper left */}
      <g opacity="0.55">
        <path
          d="M-6 -52 C 22 -56 38 -34 34 -8 C 32 6 40 10 36 18 C 30 22 34 30 26 34 C 22 50 4 50 -6 52 L-10 66 L-44 66 C-38 44 -46 28 -46 6 C-46 -30 -32 -50 -6 -52 Z"
          fill="rgb(0 0 0 / 0.22)"
          transform="translate(3 3)"
        />
        <path
          d="M-6 -52 C 22 -56 38 -34 34 -8 C 32 6 40 10 36 18 C 30 22 34 30 26 34 C 22 50 4 50 -6 52 L-10 66 L-44 66 C-38 44 -46 28 -46 6 C-46 -30 -32 -50 -6 -52 Z"
          fill="rgb(255 255 255 / 0.28)"
        />
      </g>
      <circle cx="0" cy="0" r="100" fill="url(#hs-sphere-shade)" opacity="0.6" />
    </g>
  );
}

/** One object from the NWS chart, 200 units wide, resting on y = 100. */
export const ObjectArt = memo(function ObjectArt({ id }: { id: HailId }) {
  switch (id) {
    case 'pea':
      return <Sphere id="pea" />;
    case 'marble':
      return (
        <Sphere id="marble">
          <path
            d="M-78 34 C-30 -46 18 46 78 -34 C34 12 -16 -30 -78 34 Z"
            fill="#ff8a3d"
            opacity="0.85"
          />
          <path d="M-70 30 C-26 -30 16 32 70 -30" stroke="#ffd3a8" strokeWidth="3" fill="none" />
        </Sphere>
      );
    case 'penny':
      return <Coin id="penny" />;
    case 'nickel':
      return <Coin id="nickel" />;
    case 'quarter':
      return <Coin id="quarter" reeded />;
    case 'half-dollar':
      return <Coin id="half-dollar" reeded />;
    case 'ping-pong':
      return (
        <Sphere id="ping-pong">
          <ellipse
            cx="0"
            cy="0"
            rx="100"
            ry="26"
            fill="none"
            stroke="rgb(0 0 0 / 0.08)"
            strokeWidth="2"
          />
        </Sphere>
      );
    case 'golf-ball':
      return (
        <Sphere id="golf-ball">
          {DIMPLES.map((d, i) => (
            <g key={i}>
              <circle cx={d.x} cy={d.y} r={d.r} fill="rgb(40 55 75 / 0.13)" />
              <circle
                cx={d.x + d.r * 0.25}
                cy={d.y + d.r * 0.25}
                r={d.r * 0.55}
                fill="rgb(255 255 255 / 0.5)"
              />
            </g>
          ))}
        </Sphere>
      );
    case 'lime':
      return (
        <g>
          <ellipse cx="0" cy="8" rx="100" ry="92" fill="url(#hs-lime)" />
          {PORES.map((p, i) => (
            <circle key={i} cx={p.x} cy={8 + p.y * 0.92} r={p.s} fill="rgb(30 60 10 / 0.18)" />
          ))}
          <ellipse cx="-100" cy="8" rx="7" ry="9" fill="#5f8f26" />
          <ellipse cx="0" cy="8" rx="100" ry="92" fill="url(#hs-sphere-shade)" />
        </g>
      );
    case 'tennis-ball':
      return (
        <Sphere id="tennis-ball">
          {SEAMS.map((s, i) => (
            <path
              key={i}
              d={seamD(s)}
              stroke="#fbfdf0"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
            />
          ))}
        </Sphere>
      );
    case 'baseball':
      return (
        <Sphere id="baseball">
          <Stitches size={8} color="#c8372d" />
        </Sphere>
      );
    case 'softball':
      return (
        <Sphere id="softball">
          <Stitches size={9} color="#d23b2e" />
        </Sphere>
      );
    case 'apple':
      return (
        <g>
          <path
            d="M14 -84 C 22 -100 30 -112 40 -120"
            stroke="#5b3a22"
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M22 -96 C 46 -122 82 -112 88 -98 C 62 -84 40 -84 22 -96 Z" fill="#5f9a36" />
          <path
            d="M0 -70 C 34 -100 100 -92 100 -16 C 100 52 56 100 24 98 C 10 97 -10 97 -24 98 C -56 100 -100 52 -100 -16 C -100 -92 -34 -100 0 -70 Z"
            fill="url(#hs-apple)"
          />
          <path
            d="M0 -70 C 34 -100 100 -92 100 -16 C 100 52 56 100 24 98 C 10 97 -10 97 -24 98 C -56 100 -100 52 -100 -16 C -100 -92 -34 -100 0 -70 Z"
            fill="url(#hs-sphere-shade)"
          />
          <ellipse
            cx="-44"
            cy="-44"
            rx="16"
            ry="9"
            fill="#ffffff"
            opacity="0.35"
            transform="rotate(-30 -44 -44)"
          />
        </g>
      );
    case 'grapefruit':
      return (
        <Sphere id="grapefruit">
          {PORES.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.s} fill="rgb(120 40 10 / 0.16)" />
          ))}
          <circle cx="30" cy="-40" r="6" fill="rgb(120 60 20 / 0.35)" />
        </Sphere>
      );
    case 'cd':
      return (
        <g>
          <circle cx="0" cy="0" r="100" fill="url(#hs-cd)" />
          <circle cx="0" cy="0" r="100" fill="url(#hs-cd-rainbow)" opacity="0.5" />
          <circle
            cx="0"
            cy="0"
            r="97"
            fill="none"
            stroke="rgb(255 255 255 / 0.5)"
            strokeWidth="2"
          />
          <circle
            cx="0"
            cy="0"
            r="40"
            fill="none"
            stroke="rgb(255 255 255 / 0.4)"
            strokeWidth="2"
          />
          <circle cx="0" cy="0" r="34" fill="rgb(226 234 244 / 0.75)" />
          <circle cx="0" cy="0" r="14" fill="#1b2133" />
          <path
            d="M-70 -70 L-10 -10"
            stroke="#ffffff"
            strokeWidth="14"
            opacity="0.18"
            strokeLinecap="round"
          />
        </g>
      );
    case 'record':
      return <Hailstone inches={8} glow={false} />;
  }
});
