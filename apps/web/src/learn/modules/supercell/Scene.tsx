import { motion } from 'motion/react';
import { RotateCcw, RotateCw } from 'lucide-react';
import { useEffectEvent, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useInView } from '../../kit';
import { horizonY, makeCamera, project, type Projected } from './projection';
import { organizedSpin, SHEAR, TORNADO_DRAWN_FROM, updraftStrength, type StageId } from './science';

/**
 * A supercell seen from the southwest over the plains, at dusk. Wind blows
 * from the west and gets faster with height, so the air near the ground rolls
 * around a north to south axis (the "tube"). The updraft lifts the tube into an
 * arch: its south leg spins counterclockwise and becomes the mesocyclone.
 * Every moving part is a 3D point projected by a small camera, and one
 * animation loop writes the results straight into the SVG.
 */

const VIEW_W = 960;
const VIEW_H = 540;

const CAM = makeCamera({
  pos: [-17, -21, 3.2],
  target: [1.5, 0, 4.8],
  focal: 800,
  cx: 500,
  cy: 286,
});
const HORIZON = horizonY(CAM);

/**
 * Gentle vertical exaggeration near the ground, so the low level action (the
 * tube, wall cloud, and tornado) reads at storm scale. It is 1:1 above a few km.
 */
const warpZ = (z: number) => z + 1.6 * (1 - Math.exp(-z / 1.2));
const proj = (x: number, y: number, z: number, out: Projected) => project(CAM, x, y, warpZ(z), out);

/** Tube: north to south, centered under the storm. Units are roughly kilometers. */
const TUBE_L = 8;
const TUBE_R = 0.8;
const TUBE_Z = 0.9;
const TUBE_SAMPLES = 44;
const PLATEAU = 0.09;
const RAMP = 0.145;
/** Where the arch's south (counterclockwise) leg stands: the mesocyclone. */
const MESO_X = 0;
const MESO_Y = -2 * TUBE_L * (PLATEAU + RAMP / 2);
const MESO_R = 2.1;
const CLOUD_BASE = 1.7;
/** A wind profile mast west of the storm. */
const MAST_X = -10;
const MAST_Y = 5;
const MAST_LEVELS = [0.5, 2.3, 4.1, 5.9];

interface Params {
  /** Visibility of the spinning tube. */
  tube: number;
  /** How far the updraft has lifted the tube. */
  lift: number;
  /** Updraft moving onto the counterclockwise leg. */
  split: number;
  updraft: number;
  /** Storm growth, 0 (a small cumulus) to 1 (a mature supercell). */
  cloud: number;
  meso: number;
  rfd: number;
  wall: number;
  tornado: number;
  wind: number;
  moisture: number;
  front: number;
  inflow: number;
  bubble: number;
}

const ZERO: Params = {
  tube: 0,
  lift: 0,
  split: 0,
  updraft: 0,
  cloud: 0.14,
  meso: 0,
  rfd: 0,
  wall: 0,
  tornado: 0,
  wind: 0.25,
  moisture: 0.3,
  front: 0,
  inflow: 0,
  bubble: 0,
};

const STAGE_PARAMS: Record<StageId, Params> = {
  ingredients: { ...ZERO, wind: 1, moisture: 1, front: 1, bubble: 1 },
  shear: { ...ZERO, tube: 1, wind: 1, moisture: 0.45, front: 0.2 },
  tilt: { ...ZERO, tube: 1, lift: 1, updraft: 1, cloud: 0.58, wind: 0.5, inflow: 0.45 },
  mesocyclone: {
    ...ZERO,
    lift: 1,
    split: 1,
    updraft: 0.8,
    cloud: 1,
    meso: 1,
    wall: 0.55,
    inflow: 1,
  },
  rfd: { ...ZERO, lift: 1, split: 1, updraft: 0.5, cloud: 1, meso: 1, rfd: 1, wall: 1, inflow: 1 },
  tornado: {
    ...ZERO,
    lift: 1,
    split: 1,
    updraft: 0.5,
    cloud: 1,
    meso: 1,
    rfd: 1,
    wall: 1,
    tornado: 1,
    inflow: 1,
  },
};

interface Target {
  p: Params;
  /** Shear, 0 to 1 of the slider range. */
  s: number;
  /** Updraft strength, 0 to 1. */
  u: number;
  /** Organized rotation the scene draws, 0 to 1. */
  spin: number;
}

const targetFor = (stage: StageId, shear: number, cape: number): Target => ({
  p: STAGE_PARAMS[stage],
  s: shear / SHEAR.max,
  u: updraftStrength(cape),
  spin: organizedSpin(shear, cape),
});

/** Per second rates for easing toward the stage. The tornado builds slowly, from the ground up. */
const RATE: Partial<Record<keyof Params, number>> = { tornado: 0.5, cloud: 1.5, lift: 1.7 };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const smoother = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 at the tube ends, 1 under the updraft, with steep sides so the legs stand nearly upright. */
const bump = (s: number) =>
  smoother(0.5 - PLATEAU - RAMP, 0.5 - PLATEAU, s) *
  (1 - smoother(0.5 + PLATEAU, 0.5 + PLATEAU + RAMP, s));

/** Deterministic pseudo random numbers so the scene is identical on every load. */
const rand = (i: number, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const f1 = (n: number) => n.toFixed(1);

// Scratch outputs for projection inside the loop.
const A: Projected = { x: 0, y: 0, d: 0 };
const B: Projected = { x: 0, y: 0, d: 0 };
const C: Projected = { x: 0, y: 0, d: 0 };

/** Path of a horizontal circle, counterclockwise seen from above. */
function ringPath(
  cx: number,
  cy: number,
  z: number,
  r: number,
  n = 28,
  from = 0,
  to = Math.PI * 2,
): string {
  let d = '';
  for (let j = 0; j <= n; j++) {
    const a = from + ((to - from) * j) / n;
    proj(cx + r * Math.cos(a), cy + r * Math.sin(a), z, A);
    d += `${j ? 'L' : 'M'}${f1(A.x)},${f1(A.y)}`;
  }
  return to - from >= Math.PI * 2 - 1e-6 ? `${d}Z` : d;
}

/**
 * Arrowhead on the near side of a horizontal ring, pointing the way air moves
 * when it turns counterclockwise (seen from above).
 */
function ringArrow(cx: number, cy: number, z: number, r: number, size: number): string {
  const a = Math.atan2(CAM.py - cy, CAM.px - cx);
  proj(cx + r * Math.cos(a), cy + r * Math.sin(a), z, A);
  proj(cx + r * Math.cos(a + 0.12), cy + r * Math.sin(a + 0.12), z, B);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const l = Math.hypot(dx, dy) || 1;
  const nx = dx / l;
  const ny = dy / l;
  const tipX = A.x + nx * size;
  const tipY = A.y + ny * size;
  return `M${f1(tipX)},${f1(tipY)}L${f1(A.x - ny * size * 0.7)},${f1(A.y + nx * size * 0.7)}L${f1(A.x + ny * size * 0.7)},${f1(A.y - nx * size * 0.7)}Z`;
}

/**
 * Outline of an upright cylinder or cone between two heights: the far half of
 * the top ring, then the near half of the bottom ring.
 */
function cylinderPath(
  cx: number,
  cy: number,
  zTop: number,
  zBot: number,
  rTop: number,
  rBot: number,
  n = 14,
): string {
  const hx = cx - CAM.px;
  const hy = cy - CAM.py;
  const hl = Math.hypot(hx, hy) || 1;
  const ux = hx / hl;
  const uy = hy / hl;
  const px = uy;
  const py = -ux;
  let d = '';
  for (let j = 0; j <= n; j++) {
    const a = (Math.PI * j) / n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    proj(cx + rTop * (c * px + s * ux), cy + rTop * (c * py + s * uy), zTop, A);
    d += `${j ? 'L' : 'M'}${f1(A.x)},${f1(A.y)}`;
  }
  for (let j = 0; j <= n; j++) {
    const a = Math.PI + (Math.PI * j) / n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    proj(cx + rBot * (c * px - s * ux), cy + rBot * (c * py - s * uy), zBot, A);
    d += `L${f1(A.x)},${f1(A.y)}`;
  }
  return `${d}Z`;
}

/** A closed path through the midpoints of a polygon, rounding every corner. */
function roundedClosed(pts: [number, number][]): string {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[i]!;
    const p1 = pts[(i + 1) % n]!;
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    d += i === 0 ? `M${f1(mx)},${f1(my)}` : `Q${f1(p0[0])},${f1(p0[1])} ${f1(mx)},${f1(my)}`;
  }
  const first = pts[0]!;
  const p1 = pts[1 % n]!;
  return `${d}Q${f1(first[0])},${f1(first[1])} ${f1((first[0] + p1[0]) / 2)},${f1((first[1] + p1[1]) / 2)}Z`;
}

/** Arc from the current point that bulges outward on a clockwise outline: a cauliflower lobe. */
const lobe = (x: number, y: number, fromX: number, fromY: number, puff = 0.62) => {
  const r = Math.max(1, Math.hypot(x - fromX, y - fromY) * puff);
  return `A${f1(r)},${f1(r)} 0 0 1 ${f1(x)},${f1(y)}`;
};

/** A short curved streak trailing a particle: the last `len` of its path, as a polyline. */
function streak(at: (q: number, out: Projected) => Projected, ph: number, len: number): string {
  let d = '';
  for (let j = 0; j <= 4; j++) {
    at(Math.max(0, ph - len + (len * j) / 4), C);
    d += `${j ? 'L' : 'M'}${f1(C.x)},${f1(C.y)}`;
  }
  return d;
}

/**
 * Rear flank downdraft path: air sinks on the back (west) side of the
 * mesocyclone, then wraps counterclockwise around it near the ground.
 */
function rfdAt(q: number, lane: number, out: Projected): Projected {
  if (q < 0.4) {
    const k = (q / 0.4) ** 1.6;
    return proj(
      lerp(-4.4 + lane * 1.3, -3.05 + lane * 0.3, k) - 1.1 * Math.sin(Math.PI * k),
      lerp(MESO_Y + 1.4 + lane * 1.1, MESO_Y + 0.55 + lane * 0.2, k),
      lerp(6.8, 0.35, k),
      out,
    );
  }
  const k = (q - 0.4) / 0.6;
  const a = Math.atan2(0.55, -3.05) + k * 3.3;
  const r = lerp(3.1, 2.05, k) + lane * 0.3;
  return proj(MESO_X + r * Math.cos(a), MESO_Y + r * Math.sin(a), 0.35 + 0.25 * k, out);
}

/** Static ground: a patchwork of fields fading into haze at the horizon. */
const FIELDS = (() => {
  const tones = ['#2d3826', '#323d29', '#38402d', '#2a3323', '#3a3a2a', '#303a2a'];
  const out: { d: string; fill: string }[] = [];
  const size = 4;
  for (let gx = -40; gx < 60; gx += size) {
    for (let gy = -18; gy < 80; gy += size) {
      const corners: [number, number][] = [
        [gx, gy],
        [gx + size, gy],
        [gx + size, gy + size],
        [gx, gy + size],
      ];
      let ok = true;
      let d = '';
      corners.forEach(([x, y], k) => {
        proj(x, y, 0, A);
        if (A.d < 2) ok = false;
        d += `${k ? 'L' : 'M'}${f1(A.x)},${f1(A.y)}`;
      });
      if (!ok) continue;
      const i = (gx + 40) * 31 + (gy + 18);
      out.push({ d: `${d}Z`, fill: tones[Math.floor(rand(i, 3) * tones.length)]! });
    }
  }
  return out;
})();

/** Section roads along some field edges. */
const ROADS = (() => {
  let d = '';
  for (const x of [-12, 4, 20]) {
    proj(x, -8, 0, A);
    proj(x, 90, 0, B);
    d += `M${f1(A.x)},${f1(A.y)}L${f1(B.x)},${f1(B.y)}`;
  }
  for (const y of [-4, 12, 36]) {
    proj(-40, y, 0, A);
    proj(60, y, 0, B);
    d += `M${f1(A.x)},${f1(A.y)}L${f1(B.x)},${f1(B.y)}`;
  }
  return d;
})();

/** Cold front on the ground just west of the storm: the "lift" ingredient. */
const FRONT = (() => {
  const pts: [number, number][] = [];
  for (let k = 0; k <= 26; k++) {
    const y = -13 + k * 1.6;
    pts.push([-2.6 + 0.12 * y + Math.sin(y * 0.35) * 0.5, y]);
  }
  let line = '';
  pts.forEach(([x, y], k) => {
    proj(x, y, 0.02, A);
    line += `${k ? 'L' : 'M'}${f1(A.x)},${f1(A.y)}`;
  });
  let teeth = '';
  for (let k = 1; k < pts.length - 1; k += 2) {
    const [x, y] = pts[k]!;
    // Triangles point east, the way the cold air pushes.
    proj(x, y - 0.5, 0.02, A);
    proj(x, y + 0.5, 0.02, B);
    proj(x + 0.8, y, 0.02, C);
    teeth += `M${f1(A.x)},${f1(A.y)}L${f1(C.x)},${f1(C.y)}L${f1(B.x)},${f1(B.y)}Z`;
  }
  // Air pushed up along the front.
  proj(-1.6, -3, 0.1, A);
  proj(-1.1, -3, 2.2, B);
  const lift = `M${f1(A.x)},${f1(A.y)}L${f1(B.x)},${f1(B.y)}`;
  const liftHead = `M${f1(B.x)},${f1(B.y - 9)}L${f1(B.x - 6)},${f1(B.y + 2)}L${f1(B.x + 6)},${f1(B.y + 2)}Z`;
  return { line, teeth, lift, liftHead };
})();

/** The broad region of sinking, wrapping air, drawn under the moving streaks. */
const RFD_RIBBON = (() => {
  const o: Projected = { x: 0, y: 0, d: 0 };
  let d = '';
  for (let j = 0; j <= 40; j++) {
    rfdAt(0.04 + (0.9 * j) / 40, 0, o);
    d += `${j ? 'L' : 'M'}${f1(o.x)},${f1(o.y)}`;
  }
  return d;
})();

/** Clear slot: a bright crescent where sinking dry air wraps around the wall cloud. */
const CLEAR_SLOT = ringPath(MESO_X, MESO_Y, CLOUD_BASE - 0.25, MESO_R + 0.7, 24, 1.9, 4.6);

const MOISTURE = ringPath(5, -8, 0.15, 6.5, 32);

interface Particle {
  a: number;
  b: number;
  c: number;
  d: number;
}

const makeParticles = (n: number, salt: number): Particle[] =>
  Array.from({ length: n }, (_, i) => ({
    a: rand(i, salt),
    b: rand(i, salt + 1),
    c: rand(i, salt + 2),
    d: rand(i, salt + 3),
  }));

const TUBE_DOTS = 96;
const UP_DOTS = 48;
const INFLOW = 28;
const RFD = 32;
const DEBRIS = 18;
const LUMPS = 12;
const MESO_RINGS = 5;
const TUBE_RINGS = 8;

interface SceneProps {
  stage: StageId;
  shear: number;
  cape: number;
  reducedMotion: boolean;
}

export function Scene({ stage, shear, cape, reducedMotion }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);

  const target = useRef(targetFor(stage, shear, cape));
  const cur = useRef<Target | null>(null);

  const tubeBody = useRef<SVGPathElement>(null);
  const tubeRings = useRef<(SVGPathElement | null)[]>([]);
  const tubeHeads = useRef<(SVGPathElement | null)[]>([]);
  const tubeDots = useRef<(SVGCircleElement | null)[]>([]);
  const upDots = useRef<(SVGCircleElement | null)[]>([]);
  const cloud = useRef<SVGGElement>(null);
  const tower = useRef<SVGPathElement>(null);
  const towerShade = useRef<SVGPathElement>(null);
  const towerClip = useRef<SVGPathElement>(null);
  const lumps = useRef<(SVGCircleElement | null)[]>([]);
  const core = useRef<SVGPathElement>(null);
  const anvil = useRef<SVGPathElement>(null);
  const anvilShade = useRef<SVGPathElement>(null);
  const base = useRef<SVGPathElement>(null);
  const rain = useRef<SVGGElement>(null);
  const rainPath = useRef<SVGPathElement>(null);
  const mesoG = useRef<SVGGElement>(null);
  const mesoBands = useRef<(SVGPathElement | null)[]>([]);
  const mesoUnder = useRef<(SVGPathElement | null)[]>([]);
  const mesoHeads = useRef<(SVGPathElement | null)[]>([]);
  const wall = useRef<SVGPathElement>(null);
  const wallBands = useRef<(SVGPathElement | null)[]>([]);
  const slot = useRef<SVGPathElement>(null);
  const tornadoG = useRef<SVGGElement>(null);
  const funnel = useRef<SVGPathElement>(null);
  const funnelCore = useRef<SVGPathElement>(null);
  const tBands = useRef<(SVGPathElement | null)[]>([]);
  const debrisCloud = useRef<SVGEllipseElement>(null);
  const debris = useRef<(SVGRectElement | null)[]>([]);
  const inflow = useRef<(SVGPathElement | null)[]>([]);
  const rfd = useRef<(SVGPathElement | null)[]>([]);
  const rfdRibbon = useRef<SVGPathElement>(null);
  const bubble = useRef<SVGCircleElement>(null);
  const arrows = useRef<(SVGPathElement | null)[]>([]);
  const heads = useRef<(SVGPathElement | null)[]>([]);
  const haze = useRef<SVGPathElement>(null);
  const front = useRef<SVGGElement>(null);
  const mast = useRef<SVGGElement>(null);
  const mastPole = useRef<SVGLineElement>(null);

  const parts = useMemo(
    () => ({
      tube: makeParticles(TUBE_DOTS, 1),
      up: makeParticles(UP_DOTS, 7),
      inflow: makeParticles(INFLOW, 13),
      rfd: makeParticles(RFD, 19),
      debris: makeParticles(DEBRIS, 23),
    }),
    [],
  );
  // Live state for each particle (angle, height, or phase), seeded from the table above.
  const live = useRef<{
    tube: number[];
    up: number[];
    upA: number[];
    inflow: number[];
    rfd: number[];
  } | null>(null);
  if (live.current == null) {
    live.current = {
      tube: parts.tube.map((p) => p.b * Math.PI * 2),
      up: parts.up.map((p) => p.a),
      upA: parts.up.map((p) => p.b * Math.PI * 2),
      inflow: parts.inflow.map((p) => p.a),
      rfd: parts.rfd.map((p) => p.a),
    };
  }

  const draw = (dt: number, t: number, snap: boolean, intro = false) => {
    const tg = target.current;
    if (!cur.current || snap) {
      cur.current = { p: { ...tg.p }, s: tg.s, u: tg.u, spin: tg.spin };
      // Arriving on the tornado step with motion on: let it spin up from the ground.
      if (intro) cur.current.p.tornado = 0;
    }
    const c = cur.current;
    if (!snap) {
      for (const k of Object.keys(c.p) as (keyof Params)[]) {
        const rate = RATE[k] ?? 2.4;
        c.p[k] += (tg.p[k] - c.p[k]) * (1 - Math.exp(-rate * dt));
      }
      c.s += (tg.s - c.s) * (1 - Math.exp(-3 * dt));
      c.u += (tg.u - c.u) * (1 - Math.exp(-3 * dt));
      c.spin += (tg.spin - c.spin) * (1 - Math.exp(-3 * dt));
    }
    const p = c.p;
    const s = c.s;
    const u = c.u;
    const rot = s * u;
    const spin = c.spin;
    const L = live.current!;

    // The updraft drifts onto the counterclockwise leg as the storm becomes a supercell.
    const ux = MESO_X;
    const uy = lerp(0, MESO_Y, p.split);
    const top = CLOUD_BASE + 0.4 + p.cloud * (2.4 + 5.2 * u);
    const grown = smooth(0.02, 0.2, p.cloud) * smooth(0, 0.05, u);

    // ---- Cloud tower: one cauliflower outline, lit from the west ----
    cloud.current?.setAttribute('opacity', f1(grown));
    if (grown > 0.005 && tower.current) {
      const mature = smooth(0.15, 0.7, p.cloud);
      const wKm = 1.2 + 2.1 * mature;
      const n = 6;
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      let scale = 1;
      for (let k = 0; k <= n; k++) {
        const h = k / n;
        const z = lerp(CLOUD_BASE + 0.1, top, h);
        proj(ux + 0.9 * h * mature, uy + 0.3 * h, z, A);
        scale = CAM.focal / A.d;
        const w =
          wKm * (1 - 0.16 * h + 0.1 * Math.sin(h * 3.1 + 0.4)) * scale +
          Math.sin(t * 0.45 + k * 1.9) * 1.6;
        left.push([A.x - w, A.y]);
        right.push([A.x + w * 0.92, A.y]);
      }
      proj(ux + 0.9 * mature, uy + 0.3, top, B);
      const wTop = wKm * 0.84 * scale;
      const boil = Math.sin(t * 0.6) * 1.5;
      const l0 = left[0]!;
      let d = `M${f1(l0[0])},${f1(l0[1])}`;
      for (let k = 1; k <= n; k++) {
        const prev = left[k - 1]!;
        const pt = left[k]!;
        d += lobe(pt[0], pt[1], prev[0], prev[1], 0.6 + 0.06 * Math.sin(k * 2.3 + t * 0.3));
      }
      const lt = left[n]!;
      const rt = right[n]!;
      const d1x = B.x - wTop * 0.45;
      const d1y = B.y - wTop * 0.62 - boil;
      const d2x = B.x + wTop * 0.42;
      const d2y = B.y - wTop * 0.55 + boil;
      d += lobe(d1x, d1y, lt[0], lt[1], 0.58);
      d += lobe(d2x, d2y, d1x, d1y, 0.6);
      d += lobe(rt[0], rt[1], d2x, d2y, 0.58);
      for (let k = n - 1; k >= 0; k--) {
        const prev = right[k + 1]!;
        const pt = right[k]!;
        d += lobe(pt[0], pt[1], prev[0], prev[1], 0.58 + 0.06 * Math.sin(k * 1.7 + t * 0.35));
      }
      const r0 = right[0]!;
      d += `Q${f1((r0[0] + l0[0]) / 2)},${f1(l0[1] + (r0[0] - l0[0]) * 0.14)} ${f1(l0[0])},${f1(l0[1])}Z`;
      tower.current.setAttribute('d', d);
      towerShade.current?.setAttribute('d', d);
      towerClip.current?.setAttribute('d', d);
      lumps.current.forEach((el, k) => {
        if (!el) return;
        const h = (k + 0.5) / LUMPS;
        const side = rand(k, 41) - 0.5;
        proj(ux + 0.9 * h * mature, uy + 0.3 * h, lerp(CLOUD_BASE + 0.4, top, h), A);
        const sc = CAM.focal / A.d;
        el.setAttribute('cx', f1(A.x + side * wKm * 1.3 * sc));
        el.setAttribute('cy', f1(A.y + Math.sin(t * 0.3 + k) * 2));
        el.setAttribute('r', f1(wKm * (0.42 + 0.2 * rand(k, 43)) * sc));
      });
      // A darker cutaway down the middle so the moving air inside reads clearly.
      core.current?.setAttribute(
        'd',
        cylinderPath(
          ux + 0.25,
          uy,
          Math.max(CLOUD_BASE + 0.4, top - 1.4),
          CLOUD_BASE + 0.2,
          1.7,
          1.9,
        ),
      );
      core.current?.setAttribute('opacity', f1(smooth(0.3, 0.6, p.cloud) * (0.2 + 0.35 * spin)));
    }

    // ---- Anvil: a flat top spreading downwind (east), the classic textbook profile ----
    const anvilT = smooth(0.5, 1, p.cloud);
    if (anvil.current) {
      const mature = smooth(0.15, 0.7, p.cloud);
      proj(ux + 0.9 * mature, uy + 0.3, top, A);
      const sc = CAM.focal / A.d;
      const w = (1.2 + 2.1 * mature) * 0.85 * sc;
      const len = 40 + 360 * anvilT;
      const back = 20 + 50 * anvilT;
      const thick = (0.7 + 1.2 * anvilT) * sc;
      const ty = A.y - 0.1 * sc;
      const pts: [number, number][] = [
        [A.x - w - back, ty + thick * 0.6],
        [A.x - w - back * 0.7, ty - 3],
        [A.x, ty - 7],
        [A.x + w + len * 0.5, ty - 6],
        [A.x + w + len, ty - 1],
        [A.x + w + len + 30, ty + thick * 0.3],
        [A.x + w + len - 6, ty + thick * 0.6],
        [A.x + w + len * 0.45, ty + thick * 0.85],
        [A.x + w * 0.5, ty + thick * 1.3],
        [A.x - w * 0.8, ty + thick * 1.15],
      ];
      const d = roundedClosed(pts);
      anvil.current.setAttribute('d', d);
      anvilShade.current?.setAttribute('d', d);
      anvil.current.setAttribute('opacity', f1(anvilT));
      anvilShade.current?.setAttribute('opacity', f1(anvilT));
    }
    // ---- Flat, dark cloud base and the rain core ahead of the updraft ----
    const baseT = smooth(0.35, 0.85, p.cloud);
    base.current?.setAttribute(
      'd',
      cylinderPath(ux + 4.2, uy + 1.6, CLOUD_BASE + 0.45, CLOUD_BASE, 5.4, 5.1, 18),
    );
    base.current?.setAttribute('opacity', f1(baseT));
    if (rain.current && rainPath.current) {
      const rx = ux + 8;
      const ry = uy + 2.2;
      proj(rx - 2, ry, CLOUD_BASE, A);
      proj(rx + 2.4, ry, CLOUD_BASE, B);
      const q3 = proj(rx + 3, ry + 0.4, 0, { x: 0, y: 0, d: 0 });
      proj(rx - 2.4, ry - 0.2, 0, C);
      rainPath.current.setAttribute(
        'd',
        `M${f1(A.x)},${f1(A.y)}L${f1(B.x)},${f1(B.y)}L${f1(q3.x)},${f1(q3.y)}L${f1(C.x)},${f1(C.y)}Z`,
      );
      rain.current.setAttribute('opacity', f1(smooth(0.7, 1, p.cloud) * grown * 0.85));
    }

    // ---- Tube: horizontal spin from shear, tilted upright by the updraft ----
    const amp = p.lift * u * 6.6;
    const shearVis = smooth(0, 0.12, s);
    const tubeVis = p.tube * shearVis;
    const omega = 3.4 * s;
    const centerY = (si: number) => -TUBE_L + 2 * TUBE_L * si;
    const centerZ = (si: number) => TUBE_Z + amp * bump(si);
    const slope = (si: number) => (amp * (bump(si + 0.002) - bump(si - 0.002))) / 0.004;

    if (tubeBody.current) {
      if (tubeVis < 0.01) tubeBody.current.setAttribute('opacity', '0');
      else {
        const left: string[] = [];
        const right: string[] = [];
        for (let i = 0; i <= TUBE_SAMPLES; i++) {
          const si = i / TUBE_SAMPLES;
          proj(0, centerY(si - 0.004), centerZ(si - 0.004), A);
          proj(0, centerY(si + 0.004), centerZ(si + 0.004), B);
          let tx = B.x - A.x;
          let ty = B.y - A.y;
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          proj(0, centerY(si), centerZ(si), A);
          const taper = Math.sqrt(Math.sin(Math.PI * (si * 0.98 + 0.01)));
          const rr = ((TUBE_R * CAM.focal) / A.d) * (0.35 + 0.65 * taper);
          left.push(`${f1(A.x - ty * rr)},${f1(A.y + tx * rr)}`);
          right.unshift(`${f1(A.x + ty * rr)},${f1(A.y - tx * rr)}`);
        }
        tubeBody.current.setAttribute('d', `M${left.join('L')}L${right.join('L')}Z`);
        tubeBody.current.setAttribute('opacity', f1(tubeVis));
      }
    }
    tubeRings.current.forEach((el, k) => {
      if (!el) return;
      const si = 0.1 + (k * 0.8) / (TUBE_RINGS - 1);
      const y = centerY(si);
      const z = centerZ(si);
      const m = slope(si);
      const tl = Math.hypot(2 * TUBE_L, m);
      const ty = (2 * TUBE_L) / tl;
      const tz = m / tl;
      let d = '';
      for (let j = 0; j <= 20; j++) {
        const a = (j / 20) * Math.PI * 2;
        const r = TUBE_R * 0.98;
        proj(r * Math.cos(a), y + r * Math.sin(a) * tz, z - r * Math.sin(a) * ty, A);
        d += `${j ? 'L' : 'M'}${f1(A.x)},${f1(A.y)}`;
      }
      el.setAttribute('d', d);
      el.setAttribute('opacity', f1(tubeVis * 0.45));
    });
    // Arrowheads on the top of the end rings: the top of the tube rolls east, with the faster wind.
    tubeHeads.current.forEach((el, k) => {
      if (!el) return;
      const si = k === 0 ? 0.1 : 0.9;
      const y = centerY(si);
      const z = centerZ(si) + TUBE_R;
      proj(0, y, z, A);
      proj(0.35, y, z, B);
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const l = Math.hypot(dx, dy) || 1;
      const nx = dx / l;
      const ny = dy / l;
      const sz = 7;
      el.setAttribute(
        'd',
        `M${f1(A.x + nx * sz)},${f1(A.y + ny * sz)}L${f1(A.x - ny * sz * 0.7)},${f1(A.y + nx * sz * 0.7)}L${f1(A.x + ny * sz * 0.7)},${f1(A.y - nx * sz * 0.7)}Z`,
      );
      el.setAttribute('opacity', f1(tubeVis * 0.95));
    });
    parts.tube.forEach((pt, i) => {
      const el = tubeDots.current[i];
      if (!el) return;
      L.tube[i]! += omega * dt * (0.85 + 0.3 * pt.c);
      const si = 0.02 + pt.a * 0.96;
      const y = centerY(si);
      const z = centerZ(si);
      const m = slope(si);
      const tl = Math.hypot(2 * TUBE_L, m);
      const ty = (2 * TUBE_L) / tl;
      const tz = m / tl;
      const r = TUBE_R * (0.45 + 0.55 * pt.d);
      const ca = Math.cos(L.tube[i]!);
      const sa = Math.sin(L.tube[i]!);
      // Ring offset: east, plus the binormal (0, tz, -ty).
      const ox = r * ca;
      const oy = r * sa * tz;
      const oz = -r * sa * ty;
      proj(ox, y + oy, z + oz, A);
      const away = (ox * CAM.f[0] + oy * CAM.f[1] + oz * CAM.f[2]) / r;
      const ends = smooth(0, 0.08, si) * smooth(1, 0.92, si);
      el.setAttribute('cx', f1(A.x));
      el.setAttribute('cy', f1(A.y));
      el.setAttribute('r', f1(Math.max(1.2, (0.09 * CAM.focal) / A.d)));
      el.setAttribute('opacity', f1(tubeVis * ends * (0.66 - 0.36 * away)));
    });

    // ---- Updraft: rising warm air, swirling once the storm rotates ----
    const mesoVis = p.meso * spin;
    const swirl = mesoVis * (0.35 + 1.4 * rot);
    const climb = 0.5 + 2.8 * u;
    const upVis = p.updraft * smooth(0, 0.08, u);
    const span = Math.max(0.5, top - 1);
    parts.up.forEach((pt, i) => {
      const el = upDots.current[i];
      if (!el) return;
      L.up[i] = (L.up[i]! + (climb * dt * (0.8 + 0.4 * pt.c)) / span) % 1;
      L.upA[i]! += swirl * dt * (1.2 - 0.5 * pt.d);
      const h = 0.35 + L.up[i]! * span;
      const rad = (0.25 + 1.35 * Math.sqrt(pt.d)) * (1 + 0.15 * p.split);
      proj(ux + rad * Math.cos(L.upA[i]!), uy + rad * Math.sin(L.upA[i]!), h, A);
      el.setAttribute('cx', f1(A.x));
      el.setAttribute('cy', f1(A.y));
      el.setAttribute('r', f1(Math.max(1.1, (0.085 * CAM.focal) / A.d)));
      el.setAttribute(
        'opacity',
        f1(upVis * smooth(0, 0.12, L.up[i]!) * smooth(1, 0.8, L.up[i]!) * 0.9),
      );
    });

    // ---- Mesocyclone: counterclockwise rings around the rotating updraft ----
    mesoG.current?.setAttribute('opacity', f1(mesoVis));
    if (mesoVis > 0.005) {
      const bandSpin = t * (30 + 150 * rot);
      for (let k = 0; k < MESO_RINGS; k++) {
        const z = CLOUD_BASE + 0.6 + k * 1.2;
        const r = MESO_R * (1 - k * 0.03);
        const d = ringPath(MESO_X, MESO_Y, z, r, 32);
        const band = mesoBands.current[k];
        band?.setAttribute('d', d);
        band?.setAttribute('stroke-dashoffset', f1(-(bandSpin * (1 - k * 0.08)) % 400));
        band?.setAttribute('opacity', f1(1 - k * 0.12));
        mesoUnder.current[k]?.setAttribute('d', d);
        mesoHeads.current[k]?.setAttribute('d', ringArrow(MESO_X, MESO_Y, z, r, 7));
        mesoHeads.current[k]?.setAttribute('opacity', f1(1 - k * 0.12));
      }
    }

    // ---- Wall cloud and clear slot ----
    const wallVis = p.wall * spin * grown;
    const zw = CLOUD_BASE - 0.6 * p.wall;
    wall.current?.setAttribute('d', cylinderPath(MESO_X, MESO_Y, CLOUD_BASE + 0.02, zw, 2.1, 1.55));
    wall.current?.setAttribute('opacity', f1(wallVis));
    wallBands.current.forEach((el, k) => {
      if (!el) return;
      const f = 0.3 + k * 0.4;
      el.setAttribute(
        'd',
        ringPath(MESO_X, MESO_Y, lerp(zw, CLOUD_BASE, f), lerp(1.55, 2.1, f), 26, 3.3, 6.4),
      );
      el.setAttribute('stroke-dashoffset', f1(-(t * (24 + 120 * rot)) % 300));
      el.setAttribute('opacity', f1(wallVis * 0.6));
    });
    slot.current?.setAttribute('opacity', f1(p.rfd * spin * grown * 0.5));

    // ---- Tornado: spins up from the ground, under the wall cloud ----
    const tVis =
      p.tornado * smooth(TORNADO_DRAWN_FROM - 0.1, TORNADO_DRAWN_FROM + 0.1, spin) * grown;
    tornadoG.current?.setAttribute('opacity', tVis < 0.01 ? '0' : '1');
    if (tVis >= 0.01 && funnel.current && funnelCore.current) {
      const grow = clamp01(p.tornado * 1.05);
      const reach = zw * smooth(0, 1, grow);
      const samples = 14;
      const left: string[] = [];
      const right: string[] = [];
      const cl: string[] = [];
      const cr: string[] = [];
      for (let k = 0; k <= samples; k++) {
        const z = (reach * k) / samples;
        const f = z / zw;
        const wob = Math.sin(t * 1.7 + z * 2.4) * 0.12 * (1 - f);
        proj(MESO_X + 0.15 + wob, MESO_Y - 0.1, z, A);
        const half = ((0.2 + 0.8 * f ** 1.5) * CAM.focal) / A.d;
        left.push(`${f1(A.x - half)},${f1(A.y)}`);
        right.unshift(`${f1(A.x + half)},${f1(A.y)}`);
        cl.push(`${f1(A.x - half * 0.35)},${f1(A.y)}`);
        cr.unshift(`${f1(A.x + half * 0.35)},${f1(A.y)}`);
      }
      funnel.current.setAttribute('d', `M${left.join('L')}L${right.join('L')}Z`);
      funnelCore.current.setAttribute('d', `M${cl.join('L')}L${cr.join('L')}Z`);
      const condensed = smooth(0.45, 0.95, grow);
      funnel.current.setAttribute('opacity', f1(tVis * (0.35 + 0.6 * condensed)));
      funnelCore.current.setAttribute('opacity', f1(tVis * 0.25 * condensed));
      tBands.current.forEach((el, k) => {
        if (!el) return;
        const z = reach * (0.12 + k * 0.2);
        const f = z / zw;
        el.setAttribute('d', ringPath(MESO_X + 0.15, MESO_Y - 0.1, z, 0.2 + 0.8 * f ** 1.5, 18));
        el.setAttribute('stroke-dashoffset', f1(-(t * 220) % 200));
        el.setAttribute('opacity', f1(tVis * 0.55 * smooth(0.05, 0.3, grow)));
      });
      if (debrisCloud.current) {
        proj(MESO_X + 0.15, MESO_Y - 0.1, 0.12, A);
        debrisCloud.current.setAttribute('cx', f1(A.x));
        debrisCloud.current.setAttribute('cy', f1(A.y));
        debrisCloud.current.setAttribute('rx', f1(((0.55 + 0.35 * grow) * CAM.focal) / A.d));
        debrisCloud.current.setAttribute('ry', f1(((0.22 + 0.12 * grow) * CAM.focal) / A.d));
        debrisCloud.current.setAttribute('opacity', f1(tVis * 0.75 * smooth(0, 0.25, grow)));
      }
      parts.debris.forEach((pt, i) => {
        const el = debris.current[i];
        if (!el) return;
        const a = pt.a * Math.PI * 2 + t * (2.2 + pt.b * 1.5);
        const r = 0.2 + 0.55 * pt.c;
        proj(MESO_X + 0.15 + r * Math.cos(a), MESO_Y - 0.1 + r * Math.sin(a), 0.05 + 0.4 * pt.d, A);
        el.setAttribute('x', f1(A.x));
        el.setAttribute('y', f1(A.y));
        el.setAttribute('opacity', f1(tVis * smooth(0, 0.2, grow) * 0.9));
      });
    }

    // ---- Warm, moist inflow and the rear flank downdraft ----
    const inVis = p.inflow * smooth(0, 0.08, u);
    parts.inflow.forEach((pt, i) => {
      const el = inflow.current[i];
      if (!el) return;
      L.inflow[i] = (L.inflow[i]! + dt * 0.16 * (0.8 + 0.4 * pt.b)) % 1;
      const ph = L.inflow[i]!;
      const lane = (pt.c - 0.5) * 2;
      const at = (q: number, out: Projected) => {
        if (q < 0.8) {
          const k = q / 0.8;
          const x0 = 12 + lane * 1.2;
          const y0 = -10 - lane * 2.4;
          const x1 = 5.5 + lane * 0.8;
          const y1 = -7 - lane * 1.4;
          const x2 = ux + 0.9;
          const y2 = uy - 0.5;
          const x = (1 - k) ** 2 * x0 + 2 * (1 - k) * k * x1 + k * k * x2;
          const y = (1 - k) ** 2 * y0 + 2 * (1 - k) * k * y1 + k * k * y2;
          return proj(x, y, 0.3 + 0.2 * k, out);
        }
        const k = (q - 0.8) / 0.2;
        return proj(ux + 0.9 - 0.4 * k, uy - 0.5 + 0.2 * k, 0.5 + 2.2 * k, out);
      };
      el.setAttribute('d', streak(at, ph, 0.07));
      el.setAttribute('opacity', f1(inVis * smooth(0, 0.1, ph) * smooth(1, 0.85, ph) * 0.95));
    });
    const rfdVis = p.rfd * spin * grown;
    rfdRibbon.current?.setAttribute('opacity', f1(rfdVis * 0.28));
    parts.rfd.forEach((pt, i) => {
      const el = rfd.current[i];
      if (!el) return;
      L.rfd[i] = (L.rfd[i]! + dt * 0.2 * (0.8 + 0.4 * pt.b)) % 1;
      const ph = L.rfd[i]!;
      const lane = (pt.c - 0.5) * 2;
      el.setAttribute(
        'd',
        streak((q, out) => rfdAt(q, lane, out), ph, 0.06),
      );
      el.setAttribute('opacity', f1(rfdVis * smooth(0, 0.08, ph) * smooth(1, 0.82, ph)));
    });

    // ---- Ingredients: a warm bubble rising, moisture, the front ----
    if (bubble.current) {
      const k = (t * 0.32) % 1;
      proj(ux + 0.3, uy - 0.2, 0.6 + k * 3.6 * (0.3 + 0.7 * u), A);
      bubble.current.setAttribute('cx', f1(A.x));
      bubble.current.setAttribute('cy', f1(A.y));
      bubble.current.setAttribute('r', f1(((0.7 + 0.25 * k) * CAM.focal) / A.d));
      bubble.current.setAttribute(
        'opacity',
        f1(p.bubble * smooth(0, 0.15, k) * smooth(1, 0.7, k) * smooth(0, 0.05, u)),
      );
    }
    haze.current?.setAttribute('opacity', f1(p.moisture * 0.55));
    front.current?.setAttribute('opacity', f1(p.front));

    // ---- Wind profile: arrows grow with height as shear increases ----
    mast.current?.setAttribute('opacity', f1(p.wind));
    MAST_LEVELS.forEach((z, k) => {
      const el = arrows.current[k];
      const head = heads.current[k];
      if (!el || !head) return;
      const knots = 5 + (s * SHEAR.max * z) / 6;
      const len = 0.35 + knots * 0.075;
      proj(MAST_X, MAST_Y, z, A);
      proj(MAST_X + len, MAST_Y, z, B);
      el.setAttribute('d', `M${f1(A.x)},${f1(A.y)}L${f1(B.x)},${f1(B.y)}`);
      el.setAttribute('stroke-dashoffset', f1(-(t * (8 + knots * 1.4)) % 200));
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const dl = Math.hypot(dx, dy) || 1;
      const nx = dx / dl;
      const ny = dy / dl;
      const hs = 9;
      head.setAttribute(
        'd',
        `M${f1(B.x + nx * hs * 0.6)},${f1(B.y + ny * hs * 0.6)}L${f1(B.x - nx * hs * 0.6 - ny * hs * 0.55)},${f1(B.y - ny * hs * 0.6 + nx * hs * 0.55)}L${f1(B.x - nx * hs * 0.6 + ny * hs * 0.55)},${f1(B.y - ny * hs * 0.6 - nx * hs * 0.55)}Z`,
      );
    });
    if (mastPole.current) {
      proj(MAST_X, MAST_Y, 0, A);
      proj(MAST_X, MAST_Y, 6.4, B);
      mastPole.current.setAttribute('x1', f1(A.x));
      mastPole.current.setAttribute('y1', f1(A.y));
      mastPole.current.setAttribute('x2', f1(B.x));
      mastPole.current.setAttribute('y2', f1(B.y));
    }
  };

  // New targets every time the stage or a slider changes. With reduced motion
  // (and for the very first frame) the scene jumps straight to them.
  const drawStatic = useEffectEvent((intro: boolean) => draw(0, 4.2, true, intro));
  useLayoutEffect(() => {
    target.current = targetFor(stage, shear, cape);
    if (reducedMotion || !cur.current) drawStatic(!reducedMotion);
  }, [reducedMotion, stage, shear, cape]);

  useFrame((dt, t) => draw(dt, t + 4.2, false), inView && !reducedMotion);

  return (
    <>
      <svg
        ref={root}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <defs>
          <linearGradient id="sc-sky" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#11172a" />
            <stop offset="0.4" stopColor="#2a3150" />
            <stop offset="0.72" stopColor="#6a6378" />
            <stop offset="0.9" stopColor="#c08e6e" />
            <stop offset="1" stopColor="#e2b083" />
          </linearGradient>
          <radialGradient id="sc-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffc58a" stopOpacity="0.8" />
            <stop offset="1" stopColor="#ffc58a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sc-haze" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#a58f80" stopOpacity="0.9" />
            <stop offset="0.22" stopColor="#6d6a63" stopOpacity="0.35" />
            <stop offset="1" stopColor="#0c100b" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="sc-tower" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#f3dcc2" />
            <stop offset="0.35" stopColor="#d3cfd2" />
            <stop offset="0.75" stopColor="#8f94a6" />
            <stop offset="1" stopColor="#5a6074" />
          </linearGradient>
          <linearGradient id="sc-tower-shade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1a1e2c" stopOpacity="0" />
            <stop offset="0.55" stopColor="#1a1e2c" stopOpacity="0.08" />
            <stop offset="1" stopColor="#1a1e2c" stopOpacity="0.72" />
          </linearGradient>
          <radialGradient id="sc-lump" cx="0.35" cy="0.3" r="0.7">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sc-anvil" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#efd9c4" />
            <stop offset="0.5" stopColor="#b2b2bd" />
            <stop offset="1" stopColor="#80869a" />
          </linearGradient>
          <linearGradient id="sc-anvil-shade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1a1e2c" stopOpacity="0" />
            <stop offset="0.5" stopColor="#1a1e2c" stopOpacity="0.15" />
            <stop offset="1" stopColor="#1a1e2c" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="sc-base" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#4a4f63" />
            <stop offset="1" stopColor="#23263280" />
          </linearGradient>
          <linearGradient id="sc-wall" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#3f4457" />
            <stop offset="1" stopColor="#252834" />
          </linearGradient>
          <linearGradient id="sc-funnel" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#3f4554" stopOpacity="0.85" />
            <stop offset="0.5" stopColor="#9aa1b0" stopOpacity="0.95" />
            <stop offset="1" stopColor="#353a48" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="sc-rain" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#59617a" stopOpacity="0.95" />
            <stop offset="1" stopColor="#6b7387" stopOpacity="0.45" />
          </linearGradient>
          <clipPath id="sc-tower-clip">
            <path ref={towerClip} />
          </clipPath>
          <filter id="sc-blur1" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
          <filter id="sc-blur6" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <filter id="sc-blur10" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          <filter id="sc-blur14" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
        </defs>

        {/* Sky at dusk, sun low in the west (left) */}
        <rect width={VIEW_W} height={VIEW_H} fill="url(#sc-sky)" />
        <ellipse cx="70" cy={HORIZON} rx="440" ry="130" fill="url(#sc-glow)" />
        <g filter="url(#sc-blur14)" opacity="0.75">
          <ellipse cx="860" cy={HORIZON - 22} rx="240" ry="28" fill="#4c4c5c" />
          <ellipse cx="200" cy={HORIZON - 14} rx="230" ry="16" fill="#a68a7c" />
          <ellipse cx="600" cy="40" rx="520" ry="60" fill="#161b2d" />
        </g>

        {/* Ground: fields, section roads, haze toward the horizon */}
        <rect y={HORIZON} width={VIEW_W} height={VIEW_H - HORIZON} fill="#2b3424" />
        {FIELDS.map((f, i) => (
          <path key={i} d={f.d} fill={f.fill} />
        ))}
        <path d={ROADS} stroke="#9a8a72" strokeOpacity="0.28" strokeWidth="1.2" fill="none" />
        <rect y={HORIZON} width={VIEW_W} height={VIEW_H - HORIZON} fill="url(#sc-haze)" />
        <path ref={haze} d={MOISTURE} fill="#5fc0b6" filter="url(#sc-blur14)" opacity="0" />
        <g ref={front} opacity="0">
          <path
            d={FRONT.line}
            stroke="#7fb2ff"
            strokeWidth="3"
            fill="none"
            strokeLinejoin="round"
          />
          <path d={FRONT.teeth} fill="#7fb2ff" />
          <path
            d={FRONT.lift}
            stroke="#cfe0ff"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
          <path d={FRONT.liftHead} fill="#cfe0ff" />
        </g>

        {/* Rain core ahead of the updraft, behind the tower */}
        <g ref={rain} opacity="0">
          <path ref={rainPath} fill="url(#sc-rain)" filter="url(#sc-blur6)" />
        </g>

        {/* Storm cloud: anvil, base, then the tower */}
        <path ref={anvil} fill="url(#sc-anvil)" opacity="0" filter="url(#sc-blur1)" />
        <path ref={anvilShade} fill="url(#sc-anvil-shade)" opacity="0" />
        <path ref={base} fill="url(#sc-base)" opacity="0" filter="url(#sc-blur6)" />
        <g ref={cloud} opacity="0">
          <path ref={tower} fill="url(#sc-tower)" filter="url(#sc-blur1)" />
          <g clipPath="url(#sc-tower-clip)">
            {Array.from({ length: LUMPS }, (_, k) => (
              <circle
                key={k}
                ref={(el) => {
                  lumps.current[k] = el;
                }}
                fill="url(#sc-lump)"
              />
            ))}
            <path ref={core} fill="#141829" filter="url(#sc-blur14)" opacity="0" />
          </g>
          <path ref={towerShade} fill="url(#sc-tower-shade)" />
        </g>

        {/* Clear slot and wall cloud under the rotation */}
        <path
          ref={slot}
          d={CLEAR_SLOT}
          fill="none"
          stroke="#f6d8ab"
          strokeWidth="14"
          strokeLinecap="round"
          filter="url(#sc-blur6)"
          opacity="0"
        />
        <path ref={wall} fill="url(#sc-wall)" filter="url(#sc-blur1)" opacity="0" />
        {[0, 1].map((k) => (
          <path
            key={k}
            ref={(el) => {
              wallBands.current[k] = el;
            }}
            fill="none"
            stroke="#c7cedd"
            strokeWidth="1.4"
            strokeDasharray="16 12"
            opacity="0"
          />
        ))}

        {/* Mesocyclone rings: a dark underlay keeps them readable over bright cloud */}
        <g ref={mesoG} opacity="0">
          {Array.from({ length: MESO_RINGS }, (_, k) => (
            <g key={k}>
              <path
                ref={(el) => {
                  mesoUnder.current[k] = el;
                }}
                fill="none"
                stroke="#120d24"
                strokeOpacity="0.35"
                strokeWidth="5"
              />
              <path
                ref={(el) => {
                  mesoBands.current[k] = el;
                }}
                fill="none"
                stroke="#e2d6ff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray="30 16"
              />
              <path
                ref={(el) => {
                  mesoHeads.current[k] = el;
                }}
                fill="#e2d6ff"
                stroke="#120d24"
                strokeOpacity="0.4"
                strokeWidth="1"
              />
            </g>
          ))}
        </g>

        {/* The spinning tube */}
        <path
          ref={tubeBody}
          fill="#a9cdf7"
          fillOpacity="0.16"
          stroke="#d6e7ff"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          opacity="0"
        />
        {Array.from({ length: TUBE_RINGS }, (_, k) => (
          <path
            key={k}
            ref={(el) => {
              tubeRings.current[k] = el;
            }}
            fill="none"
            stroke="#e3efff"
            strokeWidth="1"
            opacity="0"
          />
        ))}
        {[0, 1].map((k) => (
          <path
            key={k}
            ref={(el) => {
              tubeHeads.current[k] = el;
            }}
            fill="#eef5ff"
            opacity="0"
          />
        ))}
        {parts.tube.map((_, i) => (
          <circle
            key={i}
            ref={(el) => {
              tubeDots.current[i] = el;
            }}
            fill="#eef5ff"
            opacity="0"
          />
        ))}

        {/* Rising warm air */}
        {parts.up.map((_, i) => (
          <circle
            key={i}
            ref={(el) => {
              upDots.current[i] = el;
            }}
            fill="#ffd9a3"
            opacity="0"
          />
        ))}
        <circle
          ref={bubble}
          fill="#f4a65f"
          fillOpacity="0.55"
          stroke="#ffd2a1"
          strokeOpacity="0.8"
          opacity="0"
        />

        {/* Inflow (warm, moist) and the rear flank downdraft (cool, dry) */}
        {parts.inflow.map((_, i) => (
          <path
            key={i}
            ref={(el) => {
              inflow.current[i] = el;
            }}
            fill="none"
            stroke="#ffc27a"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0"
          />
        ))}
        <path
          ref={rfdRibbon}
          d={RFD_RIBBON}
          fill="none"
          stroke="#9cc1f2"
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#sc-blur10)"
          opacity="0"
        />
        {parts.rfd.map((_, i) => (
          <path
            key={i}
            ref={(el) => {
              rfd.current[i] = el;
            }}
            fill="none"
            stroke="#a6c8f5"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0"
          />
        ))}

        {/* Tornado */}
        <g ref={tornadoG} opacity="0">
          <ellipse ref={debrisCloud} fill="#7a6650" filter="url(#sc-blur6)" opacity="0" />
          <path ref={funnel} fill="url(#sc-funnel)" />
          <path ref={funnelCore} fill="#eef1f6" />
          {[0, 1, 2, 3, 4].map((k) => (
            <path
              key={k}
              ref={(el) => {
                tBands.current[k] = el;
              }}
              fill="none"
              stroke="#f6f8fb"
              strokeWidth="1.2"
              strokeDasharray="10 8"
              opacity="0"
            />
          ))}
          {parts.debris.map((_, i) => (
            <rect
              key={i}
              ref={(el) => {
                debris.current[i] = el;
              }}
              width="2.6"
              height="1.6"
              fill={['#8a7a64', '#5b4636', '#d8c9ae'][i % 3]}
              opacity="0"
            />
          ))}
        </g>

        {/* Wind profile mast */}
        <g ref={mast} opacity="0">
          <line ref={mastPole} stroke="#d9e2f2" strokeOpacity="0.55" strokeWidth="1.5" />
          {MAST_LEVELS.map((z, k) => (
            <g key={z}>
              <path
                ref={(el) => {
                  arrows.current[k] = el;
                }}
                stroke="#e9f0fb"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="12 7"
                fill="none"
              />
              <path
                ref={(el) => {
                  heads.current[k] = el;
                }}
                fill="#e9f0fb"
              />
            </g>
          ))}
        </g>
      </svg>
      <Labels stage={stage} shear={shear} cape={cape} />
    </>
  );
}

interface LabelDef {
  id: string;
  text: string;
  at: [number, number, number];
  stages: StageId[];
  icon?: ReactNode;
  /** Only shown when the scene actually draws the thing it names. */
  needs?: 'tube' | 'storm' | 'spin' | 'tornado';
  /** Hidden on small stages to keep the scene readable. */
  secondary?: boolean;
}

function Labels({ stage, shear, cape }: { stage: StageId; shear: number; cape: number }) {
  const spin = organizedSpin(shear, cape);
  const drawn = {
    tube: shear >= 5,
    storm: cape > 0,
    spin: spin > 0.15,
    tornado: spin >= TORNADO_DRAWN_FROM,
  };
  const u = updraftStrength(cape);
  const tiltTop = CLOUD_BASE + 0.4 + 0.58 * (2.4 + 5.2 * u);
  const defs: LabelDef[] = [
    { id: 'moisture', text: 'Moisture', at: [6.5, -9.5, 0.3], stages: ['ingredients'] },
    { id: 'instability', text: 'Instability', at: [3.4, -0.6, 4.4], stages: ['ingredients'] },
    {
      id: 'lift',
      text: 'Lift',
      at: [-0.6, -4.2, 0.1],
      stages: ['ingredients'],
      secondary: true,
    },
    {
      id: 'shear',
      text: 'Wind shear',
      at: [MAST_X + 2.6, MAST_Y, 7.1],
      stages: ['ingredients', 'shear'],
    },
    {
      needs: 'tube',
      id: 'tube',
      text: 'Spinning tube of air',
      at: [0, -5.8, TUBE_Z + 1.6],
      stages: ['shear'],
    },
    {
      needs: 'tube',
      id: 'ccw',
      text: 'Counterclockwise',
      at: [1.2, MESO_Y - 0.8, 3.4],
      stages: ['tilt'],
      icon: <RotateCcw className="size-3" aria-hidden />,
    },
    {
      needs: 'tube',
      id: 'cw',
      text: 'Clockwise',
      at: [-1, -MESO_Y + 0.8, 3.4],
      stages: ['tilt'],
      icon: <RotateCw className="size-3" aria-hidden />,
      secondary: true,
    },
    {
      needs: 'storm',
      id: 'updraft',
      text: 'Updraft',
      at: [0.4, 0, Math.max(3, tiltTop + 0.9)],
      stages: ['tilt'],
    },
    {
      needs: 'spin',
      id: 'meso',
      text: 'Mesocyclone',
      at: [MESO_X - 3.3, MESO_Y, 4.6],
      stages: ['mesocyclone'],
    },
    {
      needs: 'spin',
      id: 'rfd',
      text: 'Rear flank downdraft',
      at: [-6.6, MESO_Y + 1.8, 4.6],
      stages: ['rfd'],
    },
    {
      needs: 'spin',
      id: 'wall',
      text: 'Wall cloud',
      at: [MESO_X + 3, MESO_Y - 0.6, CLOUD_BASE - 0.5],
      stages: ['rfd', 'tornado'],
      secondary: true,
    },
    {
      needs: 'tornado',
      id: 'tornado',
      text: 'Tornado',
      at: [MESO_X + 2.8, MESO_Y - 1.4, 0.35],
      stages: ['tornado'],
    },
  ];
  const o: Projected = { x: 0, y: 0, d: 0 };
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {defs.map((l) => {
        proj(l.at[0], l.at[1], l.at[2], o);
        const on = l.stages.includes(stage) && (!l.needs || drawn[l.needs]);
        return (
          <motion.span
            key={l.id}
            initial={false}
            animate={{ opacity: on ? 1 : 0, y: on ? 0 : 4 }}
            transition={{ duration: 0.35, delay: on ? 0.3 : 0 }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-2xs font-medium whitespace-nowrap text-white/90 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] backdrop-blur-sm ${l.secondary ? 'hidden sm:inline-flex' : 'inline-flex'}`}
            style={{ left: `${(o.x / VIEW_W) * 100}%`, top: `${(o.y / VIEW_H) * 100}%` }}
          >
            {l.icon}
            {l.text}
          </motion.span>
        );
      })}
    </div>
  );
}
