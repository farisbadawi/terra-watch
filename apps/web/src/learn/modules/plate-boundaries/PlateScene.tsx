import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useRef, type CSSProperties } from 'react';
import { useFrame, useInView } from '../../kit';
import {
  boundaryX,
  depthToY,
  DX,
  DY,
  FX0,
  FX1,
  FY1,
  KM,
  SY,
  top,
  VIEW_H,
  VIEW_W,
  type Layer,
} from './geometry';
import {
  ARC_SLAB_DEPTH_KM,
  DEPTH_COLORS,
  depthClass,
  hypocenters,
  slabPath,
  slabXAtDepth,
  type BoundaryKind,
} from './science';

/**
 * A block of the Earth's outer layers, cut open. The front face is a cross
 * section drawn on one linear depth scale (the same for all three boundaries,
 * so their earthquake depths compare honestly). The top face shows the surface
 * in perspective, where the plates' motion is easiest to see. Plate motion,
 * earthquakes, rising water and magma are driven by one animation loop.
 */

interface PlateSceneProps {
  kind: BoundaryKind;
  highlight: Layer | null;
  reducedMotion: boolean;
}

const pt = (p: { x: number; y: number }) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

export function PlateScene({ kind, highlight, reducedMotion }: PlateSceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const flow = useRef<(SVGPathElement | null)[]>([]);
  const stripes = useRef<(SVGLineElement | null)[]>([]);
  const pops = useRef<(SVGCircleElement | null)[]>([]);
  const epiPops = useRef<(SVGCircleElement | null)[]>([]);
  const drops = useRef<(SVGCircleElement | null)[]>([]);
  const road = useRef<(SVGPathElement | null)[]>([]);
  const glow = useRef<SVGEllipseElement>(null);

  const bx = boundaryX(kind);
  const quakes = useMemo(() => hypocenters(kind), [kind]);
  const slab = useMemo(() => slabPath(), []);
  const geo = useMemo(() => geometry(kind, slab), [kind, slab]);
  const seeds = useMemo(
    () =>
      quakes.map((_, i) => ({ period: 2.6 + ((i * 37) % 23) / 7, phase: ((i * 53) % 97) / 97 })),
    [quakes],
  );
  // Each earthquake also gets an epicenter on the surface, spread along the boundary.
  const epicenters = useMemo(
    () => quakes.map((q, i) => top(bx + q.x * KM, 0.08 + (((i * 61) % 89) / 89) * 0.84)),
    [quakes, bx],
  );

  useFrame((_dt, t) => {
    // Plate flow: bands move along each plate's centerline.
    flow.current.forEach((p) => {
      p?.setAttribute('stroke-dashoffset', (-(t * 14) % 60).toFixed(1));
    });
    // Surface stripes on the top face.
    stripes.current.forEach((line, i) => {
      if (!line) return;
      const s = stripeAt(kind, i, t, bx);
      if (!s) {
        line.setAttribute('opacity', '0');
        return;
      }
      const a = top(s.x, s.v0);
      const b = top(s.x, s.v1);
      line.setAttribute('x1', a.x.toFixed(1));
      line.setAttribute('y1', a.y.toFixed(1));
      line.setAttribute('x2', b.x.toFixed(1));
      line.setAttribute('y2', b.y.toFixed(1));
      line.setAttribute('opacity', s.opacity.toFixed(2));
    });
    // Earthquakes pop one after another.
    seeds.forEach((s, i) => {
      const p = ((t / s.period + s.phase) % 1) * 4;
      const ring = pops.current[i];
      const epi = epiPops.current[i];
      const r = (2 + p * 14).toFixed(1);
      const o = p > 1 ? '0' : ((1 - p) * 0.9).toFixed(2);
      ring?.setAttribute('r', r);
      ring?.setAttribute('opacity', o);
      epi?.setAttribute('r', r);
      epi?.setAttribute('opacity', p > 1 ? '0' : ((1 - p) * 0.6).toFixed(2));
    });
    // Water rising from the slab into the mantle wedge.
    drops.current.forEach((d, i) => {
      if (!d || !geo.drip) return;
      const p = (t * 0.22 + i / drops.current.length) % 1;
      const from = geo.drip.from;
      const to = geo.drip.to;
      const wobble = Math.sin(p * 9 + i) * 4;
      d.setAttribute('cx', (from.x + (to.x - from.x) * p + wobble).toFixed(1));
      d.setAttribute('cy', (from.y + (to.y - from.y) * p).toFixed(1));
      d.setAttribute('opacity', (Math.sin(p * Math.PI) * 0.9).toFixed(2));
    });
    // Transform fault: a road across it is offset in sudden slips.
    if (kind === 'transform') {
      const cycle = 3.2;
      const k = Math.floor(t / cycle) % 5;
      const within = (t % cycle) / cycle;
      const slip = (k + (within > 0.86 ? Math.min(1, (within - 0.86) / 0.04) : 0)) * 0.055;
      road.current.forEach((r, side) => {
        if (!r) return;
        const dir = side === 0 ? 1 : -1;
        const v = 0.5 + dir * slip;
        const x0 = side === 0 ? FX0 + 10 : bx;
        const x1 = side === 0 ? bx : FX1 - 10;
        r.setAttribute('d', `M${pt(top(x0, v))} L${pt(top(x1, v))}`);
        r.setAttribute(
          'opacity',
          k === 4 && within > 0.7 ? (1 - (within - 0.7) / 0.3).toFixed(2) : '1',
        );
      });
      glow.current?.setAttribute('opacity', within > 0.86 && within < 0.96 ? '0.9' : '0');
    }
  }, inView && !reducedMotion);

  const dim = (layer: Layer): CSSProperties => ({
    opacity: highlight && highlight !== layer ? 0.18 : 1,
    transition: 'opacity 220ms',
  });

  const topFace = `M${pt(top(FX0, 0))} L${pt(top(FX1, 0))} L${pt(top(FX1, 1))} L${pt(top(FX0, 1))} Z`;
  const sideFace = `M${FX1},${SY} L${FX1 + DX},${SY - DY} L${FX1 + DX},${FY1 - DY} L${FX1},${FY1} Z`;

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="pb-mantle" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5b2d22" />
          <stop offset="0.45" stopColor="#3b1d1c" />
          <stop offset="1" stopColor="#1d1117" />
        </linearGradient>
        <linearGradient id="pb-ocean-plate" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5b6577" />
          <stop offset="1" stopColor="#353c4b" />
        </linearGradient>
        <linearGradient id="pb-cont-plate" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8a7458" />
          <stop offset="1" stopColor="#5a4a3a" />
        </linearGradient>
        <radialGradient id="pb-melt" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#ff6a2b" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff6a2b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pb-plume" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#ff6a2b" stopOpacity="0" />
          <stop offset="0.7" stopColor="#ff7a33" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0.9" />
        </linearGradient>
        <filter id="pb-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <clipPath id="pb-front">
          <rect x={FX0} y={SY - 40} width={FX1 - FX0} height={FY1 - SY + 40} />
        </clipPath>
      </defs>

      {/* Shadow under the block, then the mantle and the cut faces */}
      <ellipse
        cx={(FX0 + FX1 + DX) / 2}
        cy={FY1 - 6}
        rx={(FX1 - FX0) / 2 + 40}
        ry="20"
        fill="#000"
        opacity="0.4"
        filter="url(#pb-blur)"
      />
      <rect x={FX0} y={SY} width={FX1 - FX0} height={FY1 - SY} fill="url(#pb-mantle)" />
      <path d={sideFace} fill="#2a1816" />
      <path d={sideFace} fill="#000" opacity="0.35" />
      {[100, 300, 700].map((d) => (
        <g key={d} stroke="#f4d9c8" strokeDasharray="4 6">
          <line
            x1={FX0}
            x2={FX1}
            y1={depthToY(d)}
            y2={depthToY(d)}
            strokeOpacity={d === 700 ? 0.22 : 0.1}
          />
          <line
            x1={FX1}
            x2={FX1 + DX}
            y1={depthToY(d)}
            y2={depthToY(d) - DY}
            strokeOpacity="0.25"
          />
        </g>
      ))}

      <AnimatePresence mode="wait" initial={false}>
        <motion.g
          key={kind}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.35 }}
        >
          {/* Magma: rising under ridges, or melt above the slab */}
          <g style={dim('volcanoes')} clipPath="url(#pb-front)">
            {geo.plume && <path d={geo.plume} fill="url(#pb-plume)" />}
            {geo.melt && (
              <ellipse
                cx={geo.melt.x}
                cy={geo.melt.y}
                rx={geo.melt.rx}
                ry={geo.melt.ry}
                fill="url(#pb-melt)"
              />
            )}
            {geo.conduit && (
              <path
                d={geo.conduit}
                stroke="#ff8a3d"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />
            )}
            {geo.drip &&
              Array.from({ length: 7 }, (_, i) => (
                <circle
                  key={i}
                  ref={(el) => {
                    drops.current[i] = el;
                  }}
                  r="3.6"
                  fill="#9ad6ff"
                  opacity={reducedMotion ? 0.7 : 0}
                  cx={geo.drip!.from.x + (geo.drip!.to.x - geo.drip!.from.x) * (i / 7)}
                  cy={geo.drip!.from.y + (geo.drip!.to.y - geo.drip!.from.y) * (i / 7)}
                />
              ))}
          </g>

          {/* Plates on the front face */}
          <g style={dim('motion')} clipPath="url(#pb-front)">
            {geo.water && <path d={geo.water} fill="#1d5f8f" />}
            {geo.plates.map((p, i) => (
              <path key={i} d={p.d} fill={p.fill} />
            ))}
            {geo.flows.map((f, i) => (
              <path
                key={i}
                ref={(el) => {
                  flow.current[i] = el;
                }}
                d={f.d}
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.1"
                strokeWidth={f.width}
                strokeDasharray="3 27"
              />
            ))}
            {geo.fault && (
              <path
                d={geo.fault}
                stroke="#ffe7cc"
                strokeWidth="2"
                strokeDasharray="5 4"
                fill="none"
              />
            )}
            {kind === 'transform' && <TransformSymbols bx={bx} />}
          </g>

          {/* Top face: the surface in perspective */}
          <path d={topFace} fill={geo.topFill} />
          {geo.topLand && <path d={geo.topLand} fill="#7a6a4f" />}
          <g style={dim('motion')}>
            {Array.from({ length: 14 }, (_, i) => (
              <line
                key={i}
                ref={(el) => {
                  stripes.current[i] = el;
                }}
                stroke="#ffffff"
                strokeOpacity="0.35"
                strokeWidth="1.5"
                opacity="0"
              />
            ))}
            {geo.topLine && (
              <path d={geo.topLine} stroke={geo.topLineColor} strokeWidth="3" fill="none" />
            )}
            {kind === 'transform' &&
              [0, 1].map((side) => (
                <path
                  key={side}
                  ref={(el) => {
                    road.current[side] = el;
                  }}
                  d={`M${pt(top(side === 0 ? FX0 + 10 : bx, 0.5))} L${pt(top(side === 0 ? bx : FX1 - 10, 0.5))}`}
                  stroke="#e9e1d1"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              ))}
            {geo.arrows.map((a, i) => (
              <path key={i} d={a} fill="#ffffff" opacity="0.9" />
            ))}
          </g>
          <path d={topFace} fill="none" stroke="#ffffff" strokeOpacity="0.18" />

          {/* Epicenters: where each earthquake is right above, on the surface */}
          <g style={dim('quakes')}>
            {epicenters.map((p, i) => {
              const color = DEPTH_COLORS[depthClass(quakes[i]!.depth)];
              return (
                <g key={i}>
                  <circle
                    ref={(el) => {
                      epiPops.current[i] = el;
                    }}
                    cx={p.x}
                    cy={p.y}
                    r="2"
                    fill="none"
                    stroke={color}
                    strokeWidth="1.2"
                    opacity="0"
                  />
                  <circle cx={p.x} cy={p.y} r="1.8" fill={color} opacity="0.75" />
                </g>
              );
            })}
          </g>

          {/* Volcanoes on the surface */}
          <g style={dim('volcanoes')}>
            {geo.volcanoes.map((v, i) => (
              <g key={i}>
                <ellipse
                  cx={v.x}
                  cy={v.y - v.h * 0.9}
                  rx={v.w * 0.8}
                  ry={v.h * 0.6}
                  fill="#ff8a3d"
                  opacity="0.25"
                  filter="url(#pb-blur)"
                />
                <path
                  d={`M${v.x - v.w} ${v.y} L${v.x - 3} ${v.y - v.h} L${v.x + 3} ${v.y - v.h} L${v.x + v.w} ${v.y} Z`}
                  fill="#4d3b33"
                />
                <path
                  d={`M${v.x - 3} ${v.y - v.h} L${v.x + 3} ${v.y - v.h} L${v.x + 1} ${v.y - v.h + 6} L${v.x - 1.5} ${v.y - v.h + 5} Z`}
                  fill="#ff8a3d"
                />
              </g>
            ))}
          </g>

          {/* Earthquakes */}
          <g style={dim('quakes')}>
            {kind === 'transform' && (
              <ellipse
                ref={glow}
                cx={bx}
                cy={SY + 6}
                rx="30"
                ry="10"
                fill="#ffc070"
                opacity="0"
                filter="url(#pb-blur)"
              />
            )}
            {quakes.map((q, i) => {
              const cx = bx + q.x * KM;
              const cy = depthToY(q.depth);
              const color = DEPTH_COLORS[depthClass(q.depth)];
              return (
                <g key={i}>
                  <circle
                    ref={(el) => {
                      pops.current[i] = el;
                    }}
                    cx={cx}
                    cy={cy}
                    r="2"
                    fill="none"
                    stroke={color}
                    strokeWidth="1.5"
                    opacity="0"
                  />
                  <circle cx={cx} cy={cy} r="2.6" fill={color} stroke="#120b02" strokeWidth="0.8" />
                </g>
              );
            })}
          </g>
        </motion.g>
      </AnimatePresence>
    </svg>
  );
}

/**
 * How geologists draw sideways motion in a cross section: a cross is the tail
 * of an arrow moving away from you, a dot is its tip coming toward you.
 */
function TransformSymbols({ bx }: { bx: number }) {
  const y = SY + 23;
  return (
    <g stroke="#ffffff" strokeWidth="2" fill="none" opacity="0.85">
      <circle cx={bx - 70} cy={y} r="10" />
      <path
        d={`M${bx - 77} ${y - 7} L${bx - 63} ${y + 7} M${bx - 63} ${y - 7} L${bx - 77} ${y + 7}`}
      />
      <circle cx={bx + 70} cy={y} r="10" />
      <circle cx={bx + 70} cy={y} r="2.5" fill="#ffffff" />
    </g>
  );
}

interface Geometry {
  plates: Array<{ d: string; fill: string }>;
  flows: Array<{ d: string; width: number }>;
  water?: string;
  fault?: string;
  plume?: string;
  melt?: { x: number; y: number; rx: number; ry: number };
  conduit?: string;
  drip?: { from: { x: number; y: number }; to: { x: number; y: number } };
  topFill: string;
  topLand?: string;
  topLine?: string;
  topLineColor?: string;
  arrows: string[];
  volcanoes: Array<{ x: number; y: number; w: number; h: number }>;
}

/** An arrow on the top face pointing across it, from (x0, v) to (x1, v). */
const arrowOnTop = (x0: number, x1: number, v: number) => arrow(top(x0, v), top(x1, v));
/** An arrow on the top face running front to back, at x, from v0 to v1. */
const arrowAlong = (x: number, v0: number, v1: number) => arrow(top(x, v0), top(x, v1));

function arrow(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const w = 5;
  const head = 12;
  const n = { x: -Math.sin(ang), y: Math.cos(ang) };
  const d = { x: Math.cos(ang), y: Math.sin(ang) };
  const tail = { x: b.x - d.x * head, y: b.y - d.y * head };
  return `M${a.x + n.x * w} ${a.y + n.y * w} L${tail.x + n.x * w} ${tail.y + n.y * w} L${tail.x + n.x * w * 2.4} ${tail.y + n.y * w * 2.4} L${b.x} ${b.y} L${tail.x - n.x * w * 2.4} ${tail.y - n.y * w * 2.4} L${tail.x - n.x * w} ${tail.y - n.y * w} L${a.x - n.x * w} ${a.y - n.y * w} Z`;
}

function geometry(kind: BoundaryKind, slab: ReturnType<typeof slabPath>): Geometry {
  const bx = boundaryX(kind);
  const waterDepth = 9;

  if (kind === 'divergent') {
    // Plates thin toward the ridge, where hot rock rises.
    const thick = (x: number) => 10 + 34 * Math.min(1, Math.abs(x - bx) / 330);
    const sea = (x: number) => SY + waterDepth + 5 * Math.min(1, Math.abs(x - bx) / 260);
    const side = (from: number, to: number) => {
      const xs: number[] = [];
      const step = (to - from) / 30;
      for (let i = 0; i <= 30; i++) xs.push(from + step * i);
      const upper = xs.map((x) => `${x.toFixed(1)},${sea(x).toFixed(1)}`);
      const lower = [...xs]
        .reverse()
        .map((x) => `${x.toFixed(1)},${(sea(x) + thick(x)).toFixed(1)}`);
      return `M${upper.join(' L')} L${lower.join(' L')} Z`;
    };
    const center = (from: number, to: number) => {
      const xs = [from, (from + to) / 2, to];
      return `M${xs.map((x) => `${x.toFixed(1)},${(sea(x) + thick(x) / 2).toFixed(1)}`).join(' L')}`;
    };
    return {
      plates: [
        { d: side(FX0, bx - 3), fill: 'url(#pb-ocean-plate)' },
        { d: side(bx + 3, FX1), fill: 'url(#pb-ocean-plate)' },
      ],
      flows: [
        { d: center(bx - 6, FX0), width: 22 },
        { d: center(bx + 6, FX1), width: 22 },
      ],
      water: `M${FX0},${SY} L${FX1},${SY} L${FX1},${sea(FX1)} L${bx},${sea(bx)} L${FX0},${sea(FX0)} Z`,
      plume: `M${bx - 120},${FY1} C${bx - 70},${SY + 150} ${bx - 18},${SY + 60} ${bx - 6},${SY + 12} L${bx + 6},${SY + 12} C${bx + 18},${SY + 60} ${bx + 70},${SY + 150} ${bx + 120},${FY1} Z`,
      melt: { x: bx, y: SY + 26, rx: 34, ry: 16 },
      conduit: `M${bx},${SY + 24} L${bx},${SY + 4}`,
      topFill: '#1d5f8f',
      topLine: `M${pt(top(bx, 0))} L${pt(top(bx, 1))}`,
      topLineColor: '#ff9a4d',
      arrows: [arrowOnTop(bx - 50, bx - 170, 0.5), arrowOnTop(bx + 50, bx + 170, 0.5)],
      volcanoes: [{ ...top(bx, 0.62), w: 14, h: 12 }],
    };
  }

  if (kind === 'transform') {
    const t = 46;
    const block = (from: number, to: number) =>
      `M${from},${SY} L${to},${SY} L${to},${SY + t} L${from},${SY + t} Z`;
    return {
      plates: [
        { d: block(FX0, bx - 1), fill: 'url(#pb-cont-plate)' },
        { d: block(bx + 1, FX1), fill: 'url(#pb-cont-plate)' },
      ],
      flows: [],
      fault: `M${bx},${SY} L${bx},${SY + t + 6}`,
      topFill: '#6f6250',
      topLine: `M${pt(top(bx, 0))} L${pt(top(bx, 1))}`,
      topLineColor: '#ffe7cc',
      // West side away from you (north), east side toward you, as on the San Andreas.
      arrows: [arrowAlong(bx - 110, 0.15, 0.85), arrowAlong(bx + 110, 0.85, 0.15)],
      volcanoes: [],
    };
  }

  // Convergent: an ocean plate bends down at the trench and sinks.
  const toXY = (p: { x: number; z: number }) => ({
    x: bx + p.x * KM,
    y: SY + waterDepth + p.z * KM,
  });
  const thickKm = 80;
  const topPts = slab.map(toXY);
  const bottomPts = slab.map((p) => {
    const q = toXY(p);
    return { x: q.x - Math.sin(p.dip) * thickKm * KM, y: q.y + Math.cos(p.dip) * thickKm * KM };
  });
  const oceanTop = SY + waterDepth;
  const oceanBottom = oceanTop + thickKm * KM;
  const slabPoly = `M${FX0},${oceanTop} L${topPts.map(pt).join(' L')} L${[...bottomPts].reverse().map(pt).join(' L')} L${FX0},${oceanBottom} Z`;
  const centerPts = slab.map((p) => {
    const q = toXY(p);
    return {
      x: q.x - Math.sin(p.dip) * thickKm * 0.5 * KM,
      y: q.y + Math.cos(p.dip) * thickKm * 0.5 * KM,
    };
  });
  const flowPath = `M${FX0},${(oceanTop + oceanBottom) / 2} L${centerPts.map(pt).join(' L')}`;

  // Overriding plate: from the trench to the right edge, above the slab.
  const contThick = 100 * KM;
  const contPts: string[] = [];
  for (let x = bx; x <= FX1; x += 10) {
    const relKm = (x - bx) / KM;
    const slabTopY =
      SY + waterDepth + (relKm <= slab[slab.length - 1]!.x ? zAt(slab, relKm) : 999) * KM;
    contPts.push(`${x},${Math.min(SY + contThick, slabTopY).toFixed(1)}`);
  }
  const contPoly = `M${bx},${SY - 2} L${FX1},${SY - 4} L${FX1},${SY + contThick} L${contPts.reverse().join(' L')} Z`;

  const arcKm = slabXAtDepth(ARC_SLAB_DEPTH_KM, slab);
  const arcX = bx + arcKm * KM;
  const slab100 = { x: arcX, y: depthToY(ARC_SLAB_DEPTH_KM + 6) };
  const meltAt = { x: arcX - 8, y: depthToY(62) };

  return {
    plates: [
      { d: slabPoly, fill: 'url(#pb-ocean-plate)' },
      { d: contPoly, fill: 'url(#pb-cont-plate)' },
    ],
    flows: [{ d: flowPath, width: thickKm * KM - 4 }],
    water: `M${FX0},${SY} L${bx + 4},${SY} L${bx},${oceanTop + 4} L${FX0},${oceanTop} Z`,
    melt: { x: meltAt.x, y: meltAt.y, rx: 32, ry: 38 },
    conduit: `M${meltAt.x},${meltAt.y - 18} C${meltAt.x + 2},${SY + 22} ${arcX},${SY + 12} ${arcX},${SY - 4}`,
    drip: { from: slab100, to: { x: meltAt.x, y: meltAt.y + 16 } },
    topFill: '#1d5f8f',
    topLand: `M${pt(top(bx, 0))} L${pt(top(FX1, 0))} L${pt(top(FX1, 1))} L${pt(top(bx, 1))} Z`,
    topLine: `M${pt(top(bx, 0))} L${pt(top(bx, 1))}`,
    topLineColor: '#0b2238',
    arrows: [arrowOnTop(bx - 190, bx - 60, 0.5)],
    volcanoes: [0.2, 0.5, 0.8].map((v, i) => ({
      ...top(arcX + (i - 1) * 6, v),
      w: 15 - i * 2,
      h: 15 - i * 2,
    })),
  };
}

function zAt(slab: ReturnType<typeof slabPath>, xKm: number): number {
  for (let i = 1; i < slab.length; i++) {
    const a = slab[i - 1]!;
    const b = slab[i]!;
    if (b.x >= xKm) return a.z + ((xKm - a.x) / (b.x - a.x)) * (b.z - a.z);
  }
  return slab[slab.length - 1]!.z;
}

/** Stripes on the top face: they ride away from ridges and toward trenches. */
function stripeAt(kind: BoundaryKind, i: number, t: number, bx: number) {
  const speed = 16;
  const spacing = 34;
  if (kind === 'divergent') {
    const side = i % 2 === 0 ? -1 : 1;
    const k = Math.floor(i / 2);
    const d = ((t * speed + k * spacing) % (spacing * 7)) + 6;
    const x = bx + side * d;
    if (x < FX0 + 4 || x > FX1 - 4) return null;
    return { x, v0: 0.04, v1: 0.96, opacity: Math.min(1, d / 30) * 0.9 };
  }
  if (kind === 'convergent') {
    const d = (t * speed + i * spacing) % (spacing * 14);
    const x = FX0 + 6 + d;
    if (x > bx - 4) return null;
    return { x, v0: 0.04, v1: 0.96, opacity: Math.min(1, (bx - x) / 40) * 0.9 };
  }
  return null;
}
