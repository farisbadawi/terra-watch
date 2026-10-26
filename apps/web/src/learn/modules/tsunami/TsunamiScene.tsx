import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useFrame, useInView } from '../../kit';
import {
  DEPTH_PX,
  DRAWBACK_ANCHOR,
  groundY,
  SEA_Y,
  SHORE_X,
  VIEW_H,
  VIEW_W,
  xForDepth,
} from './geometry';
import { DEPTH_RANGE, profileDepth, SHORE_DEPTH, speedKmh } from './science';

/**
 * A slice of ocean from the open sea to a beach town. The wave's speed on
 * screen is proportional to sqrt(depth), exactly as in the ocean, so it zips
 * across deep water and crawls over the shelf. Its width shrinks with its
 * speed and its height grows by Green's law. Depths are compressed and
 * heights exaggerated so everything fits; the numbers stay exact.
 */

const START_X = -260;
/** The crest hands over to the run-up here, a little before the shoreline. */
const RUNUP_X = SHORE_X - 26;
const RUNUP_SECONDS = 3.6;

/** Deep water moves this many px per second per square root of a meter of depth. */
const K = 4.6;
/** Deep water wave: half width and height in px at 7,000 m. */
const L0 = 150;
const A0 = 6.5;
const MIN_L = 24;

const sech2 = (z: number) => {
  const c = Math.cosh(Math.max(-30, Math.min(30, z)));
  return 1 / (c * c);
};

interface SceneProps {
  probeDepth: number;
  onProbe: (depthM: number) => void;
  /** Changing this starts a fresh wave from the open ocean. */
  runKey: number;
  reducedMotion: boolean;
  onRunEnd?: () => void;
}

export function TsunamiScene({ probeDepth, onProbe, runKey, reducedMotion, onRunEnd }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const water = useRef<SVGPathElement>(null);
  const crest = useRef<SVGPathElement>(null);
  const body = useRef<SVGPathElement>(null);
  /** A chip that rides above the crest with the wave's real speed. */
  const speedChip = useRef<HTMLSpanElement>(null);
  /** A caption that appears while the sea draws back. */
  const drawbackChip = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);

  const xs = useMemo(() => {
    const out: number[] = [];
    for (let x = -10; x <= VIEW_W + 10; x += 4) out.push(x);
    return out;
  }, []);
  const ground = useMemo(() => xs.map(groundY), [xs]);
  const groundPath = useMemo(
    () =>
      `M${xs.map((x, i) => `${x},${ground[i]!.toFixed(1)}`).join(' L')} L${VIEW_W + 10},${VIEW_H} L-10,${VIEW_H} Z`,
    [xs, ground],
  );
  // A band of sand along the shelf and beach, thickest on land, so there are no hard edges.
  const sandPath = useMemo(() => {
    const pts = xs.filter((x) => x >= SHORE_X - 110);
    const thick = (x: number) => Math.max(0, Math.min(16, ((x - (SHORE_X - 110)) / 110) * 16));
    const topPts = pts.map((x) => `${x},${groundY(x).toFixed(1)}`);
    const bottomPts = [...pts].reverse().map((x) => `${x},${(groundY(x) + thick(x)).toFixed(1)}`);
    return `M${topPts.join(' L')} L${bottomPts.join(' L')} Z`;
  }, [xs]);
  const grassPath = useMemo(() => {
    const pts = xs.filter((x) => x >= SHORE_X + 40);
    const topPts = pts.map((x) => `${x},${(groundY(x) - 0.5).toFixed(1)}`);
    const bottomPts = [...pts].reverse().map((x) => `${x},${(groundY(x) + 4).toFixed(1)}`);
    return `M${topPts.join(' L')} L${bottomPts.join(' L')} Z`;
  }, [xs]);

  const run = useRef({ phase: 'idle' as 'travel' | 'runup' | 'idle', xc: START_X, runupStart: 0 });
  useEffect(() => {
    if (runKey > 0 && !reducedMotion) run.current = { phase: 'travel', xc: START_X, runupStart: 0 };
  }, [runKey, reducedMotion]);

  const probeX = xForDepth(probeDepth);

  /**
   * Water surface and outline for a wave centered at xc. `flood` (0 to 1) is
   * the run-up: the crest gives way to water climbing the beach.
   */
  const draw = (xc: number, t: number, flood = 0) => {
    const local = xc <= SHORE_X ? profileDepth(Math.max(0, xc) / SHORE_X) : SHORE_DEPTH;
    const L = Math.max(MIN_L, L0 * Math.sqrt(Math.max(SHORE_DEPTH, local) / DEPTH_RANGE.max));
    const crestA = A0 * (DEPTH_RANGE.max / Math.max(SHORE_DEPTH, local)) ** 0.25;
    const A = crestA * (1 - Math.min(1, flood * 1.4));
    const floodLevel = SEA_Y - crestA * 1.25 * flood;
    const lead = xc + 2.3 * L;
    const top: string[] = [];
    const ridge: string[] = [];
    const hump: string[] = [];
    let shoreEta = 0;
    xs.forEach((x, i) => {
      const g = ground[i]!;
      const swell = Math.sin(x * 0.045 + t * 1.3) * 0.8 + Math.sin(x * 0.11 - t * 1.9) * 0.4;
      // A crest with a trough running ahead of it: the trough is why the sea can draw back first.
      const eta = A * (sech2((x - xc) / L) - 0.95 * sech2((x - lead) / (1.4 * L)));
      let s = SEA_Y - eta - swell * (x < SHORE_X ? 1 : 0);
      if (flood > 0) {
        // The flood surface eases back down to sea level offshore, with no hard edge.
        const w = Math.max(0, Math.min(1, (x - (xc - 4 * L)) / (4 * L)));
        s = Math.min(s, SEA_Y - (SEA_Y - floodLevel) * w * w * (3 - 2 * w));
      }
      const y = Math.min(s, g);
      top.push(`${x},${y.toFixed(1)}`);
      if (s < g - 0.5 && (Math.abs(x - xc) < 3 * L || (flood > 0.05 && x > xc - 2 * L)))
        ridge.push(`${x},${y.toFixed(1)}`);
      if (Math.abs(x - xc) < 2.6 * L || (flood > 0 && x > xc - 2.6 * L))
        hump.push(`${x},${Math.min(SEA_Y, y).toFixed(1)}`);
      if (Math.abs(x - (SHORE_X - 24)) <= 2) shoreEta = Math.min(shoreEta, eta);
    });
    const bottom = xs
      .map((x, i) => `${x},${ground[i]!.toFixed(1)}`)
      .reverse()
      .join(' L');
    water.current?.setAttribute('d', `M${top.join(' L')} L${bottom} Z`);
    crest.current?.setAttribute('d', ridge.length > 1 ? `M${ridge.join(' L')}` : '');
    // The raised water itself, lit a little brighter than the sea around it.
    const first = hump[0]?.split(',')[0];
    const last = hump[hump.length - 1]?.split(',')[0];
    body.current?.setAttribute(
      'd',
      hump.length > 1 ? `M${first},${SEA_Y} L${hump.join(' L')} L${last},${SEA_Y} Z` : '',
    );

    const chip = speedChip.current;
    if (chip) {
      const visible = xc > 20 && flood < 0.15;
      chip.style.opacity = visible ? '1' : '0';
      if (visible) {
        chip.style.left = `${(Math.max(40, Math.min(VIEW_W - 60, xc)) / VIEW_W) * 100}%`;
        chip.style.top = `${((SEA_Y - A - 30) / VIEW_H) * 100}%`;
        chip.textContent = `${Math.round(speedKmh(Math.max(SHORE_DEPTH, local))).toLocaleString('en-US')} km/h`;
      }
    }
    const drawback = drawbackChip.current;
    if (drawback) {
      // The trough has reached the beach while the crest is still offshore.
      drawback.style.opacity = shoreEta < -3 && xc < SHORE_X - 10 ? '1' : '0';
    }
  };

  useFrame((dt, t) => {
    const r = run.current;
    if (r.phase === 'travel') {
      const local = profileDepth(Math.max(0, r.xc) / SHORE_X);
      r.xc += K * Math.sqrt(Math.max(SHORE_DEPTH, local)) * dt;
      if (r.xc >= RUNUP_X) {
        r.phase = 'runup';
        r.runupStart = t;
      }
    }
    if (r.phase === 'runup') {
      const p = (t - r.runupStart) / RUNUP_SECONDS;
      // Rise quickly, linger, then drain back to the sea.
      const flood =
        p < 0.3 ? 1 - (1 - p / 0.3) ** 3 : p < 0.5 ? 1 : Math.max(0, 1 - ((p - 0.5) / 0.5) ** 1.5);
      draw(RUNUP_X, t, flood);
      if (p >= 1) {
        r.phase = 'idle';
        onRunEnd?.();
      }
      return;
    }
    // Idle: park the wave far offshore so the sea is calm.
    draw(r.phase === 'travel' ? r.xc : START_X - 1200, t);
  }, inView && !reducedMotion);

  // Static frame: the wave sits over the probe, at the height and width it would have there.
  useEffect(() => {
    if (reducedMotion) draw(probeX, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, probeX]);

  const setFromPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const u = Math.max(0, Math.min(1, x / SHORE_X));
    onProbe(Math.max(DEPTH_RANGE.min, Math.min(DEPTH_RANGE.max, profileDepth(u))));
  };

  const probeFloor = groundY(probeX);

  return (
    <>
      <svg
        ref={root}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="h-full w-full touch-none select-none"
        preserveAspectRatio="xMidYMid slice"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setFromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && setFromPointer(e)}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        style={{ cursor: 'ew-resize' }}
      >
        <defs>
          <linearGradient id="ts-sky" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#0b1430" />
            <stop offset="0.65" stopColor="#24375f" />
            <stop offset="1" stopColor="#5d6f8f" />
          </linearGradient>
          <radialGradient id="ts-glow" cx="0.82" cy="1" r="0.55">
            <stop offset="0" stopColor="#f6c48a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#f6c48a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ts-water" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1d5f8f" />
            <stop offset="0.35" stopColor="#0d3558" />
            <stop offset="1" stopColor="#04111f" />
          </linearGradient>
          <linearGradient id="ts-shallow" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0.6" stopColor="#3fb7c9" stopOpacity="0" />
            <stop offset="0.86" stopColor="#3fb7c9" stopOpacity="0.38" />
          </linearGradient>
          <linearGradient id="ts-rock" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#3a3a44" />
            <stop offset="1" stopColor="#15151c" />
          </linearGradient>
          <linearGradient id="ts-sand" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#d8c39a" />
            <stop offset="1" stopColor="#8f7a5a" />
          </linearGradient>
        </defs>

        {/* Evening sky */}
        <rect width={VIEW_W} height={SEA_Y + 2} fill="url(#ts-sky)" />
        <rect width={VIEW_W} height={SEA_Y + 2} fill="url(#ts-glow)" />
        <circle cx="330" cy="66" r="15" fill="#f3efe4" opacity="0.85" />
        <circle cx="330" cy="66" r="34" fill="#f3efe4" opacity="0.06" />
        <g fill="#c9d3e6" opacity="0.12">
          <ellipse cx="180" cy="70" rx="120" ry="12" />
          <ellipse cx="420" cy="110" rx="160" ry="10" />
          <ellipse cx="640" cy="54" rx="90" ry="8" />
        </g>

        {/* Water, then the sea floor and land drawn on top of its lower edge */}
        <path
          ref={water}
          fill="url(#ts-water)"
          d={`M-10,${SEA_Y} L${VIEW_W + 10},${SEA_Y} L${VIEW_W + 10},${VIEW_H} L-10,${VIEW_H} Z`}
        />
        <rect
          x="0"
          y={SEA_Y}
          width={SHORE_X + 20}
          height={DEPTH_PX}
          fill="url(#ts-shallow)"
          opacity="0.8"
          pointerEvents="none"
          style={{ mixBlendMode: 'screen' }}
        />
        <path ref={body} fill="#5fc4e8" opacity="0.28" />
        <path d={groundPath} fill="url(#ts-rock)" />
        <path d={groundPath} fill="none" stroke="#6b7486" strokeOpacity="0.5" strokeWidth="1.5" />
        <path d={sandPath} fill="url(#ts-sand)" />
        <path d={grassPath} fill="#4f7a4c" />
        <path
          ref={crest}
          fill="none"
          stroke="#e8f6ff"
          strokeOpacity="0.85"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Beach town */}
        <g>
          {[
            { x: 872, w: 30, h: 24, roof: '#b6543f' },
            { x: 908, w: 36, h: 30, roof: '#5f7d6a' },
          ].map((h) => {
            const base = groundY(h.x + h.w / 2);
            return (
              <g key={h.x}>
                <rect x={h.x} y={base - h.h} width={h.w} height={h.h} fill="#e9e1d1" />
                <path
                  d={`M${h.x - 4} ${base - h.h} L${h.x + h.w / 2} ${base - h.h - 14} L${h.x + h.w + 4} ${base - h.h} Z`}
                  fill={h.roof}
                />
                <rect x={h.x + h.w / 2 - 4} y={base - 12} width="8" height="12" fill="#6e4f37" />
                <rect
                  x={h.x + 5}
                  y={base - h.h + 6}
                  width="7"
                  height="7"
                  fill="#ffd27a"
                  opacity="0.85"
                />
              </g>
            );
          })}
          {[848, 952].map((x) => {
            const base = groundY(x);
            return (
              <g key={x}>
                <path
                  d={`M${x} ${base} Q${x + 4} ${base - 26} ${x + 2} ${base - 48}`}
                  stroke="#5b4636"
                  strokeWidth="3"
                  fill="none"
                />
                <path
                  d={`M${x + 2} ${base - 48} q-16 -2 -24 10 M${x + 2} ${base - 48} q14 -6 24 4 M${x + 2} ${base - 48} q-6 -12 -18 -14 M${x + 2} ${base - 48} q8 -12 20 -12`}
                  stroke="#3f6b4a"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            );
          })}
        </g>

        {/* Depth probe */}
        <line
          x1={probeX}
          x2={probeX}
          y1={SEA_Y + 3}
          y2={probeFloor - 2}
          stroke="#eef2f8"
          strokeOpacity="0.6"
          strokeWidth="1.5"
          strokeDasharray="4 5"
        />
        <circle cx={probeX} cy={probeFloor} r="5" fill="#5bb1fe" stroke="#04111f" strokeWidth="2" />
        <circle cx={probeX} cy={SEA_Y} r="4" fill="#eef2f8" />
      </svg>
      <span
        ref={speedChip}
        className="num pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-full bg-white/90 px-2 py-0.5 text-2xs font-semibold whitespace-nowrap text-[#04111f] opacity-0 shadow-[0_4px_14px_-4px_rgb(0_0_0/0.6)] transition-opacity duration-300 sm:text-xs"
        style={{ left: '0%', top: '30%' }}
        aria-hidden
      />
      <span
        ref={drawbackChip}
        className="pointer-events-none absolute -translate-x-1/2 rounded-full bg-status-warn px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-[#1a1100] opacity-0 transition-opacity duration-300 sm:px-2.5 sm:py-1 sm:text-xs"
        style={DRAWBACK_ANCHOR}
        aria-hidden
      >
        The sea is drawing back
      </span>
    </>
  );
}
