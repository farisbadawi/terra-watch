import { AnimatePresence, motion, type MotionStyle } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useFrame, useInView } from '../../kit';
import type { Cig, Hazard } from './science';
import type { DayRunner } from './simulation';

/**
 * A stylized regional map under a convective outlook: nested probability
 * contours, an optional hatched intensity area, and a "you" pin with the
 * 25 mile circle SPC's probabilities refer to. Simulated days drop reports
 * on the map; the ones inside the circle are the days that count.
 */

const VIEW_W = 960;
const VIEW_H = 540;
const PIN = { x: 548, y: 296 };
/** 25 miles on this map, in view box units. */
const R25 = 88;
const BLOB_CENTER = { x: 470, y: 282 };
/** Each contour is the outer one scaled toward the pin, so they nest without crossing. */
const RING_SCALES = [1, 0.8, 0.645, 0.525, 0.43, 0.35, 0.285];

/** Report colors as on SPC's storm report maps. */
const REPORT_COLOR: Record<Hazard, string> = {
  tornado: '#ff5a4e',
  wind: '#5aa0ff',
  hail: '#4fd17a',
};

const pivot = (x: number, y: number): MotionStyle => ({
  transformBox: 'view-box',
  originX: x / VIEW_W,
  originY: y / VIEW_H,
});

type Pt = { x: number; y: number };

function blob(
  center: Pt,
  rx: number,
  ry: number,
  tiltDeg: number,
  waves: [number, number, number][],
  n = 72,
): Pt[] {
  const rot = (tiltDeg * Math.PI) / 180;
  const pts: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2;
    const r = 1 + waves.reduce((a, [amp, f, ph]) => a + amp * Math.sin(f * t + ph), 0);
    const ex = Math.cos(t) * rx * r;
    const ey = Math.sin(t) * ry * r;
    pts.push({
      x: center.x + ex * Math.cos(rot) - ey * Math.sin(rot),
      y: center.y + ex * Math.sin(rot) + ey * Math.cos(rot),
    });
  }
  return pts;
}

/** Closed Catmull-Rom spline through the points, as cubic Bezier segments. */
function smoothPath(pts: Pt[]): string {
  const n = pts.length;
  const at = (i: number) => pts[((i % n) + n) % n]!;
  let d = `M${at(0).x.toFixed(1)} ${at(0).y.toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `${d}Z`;
}

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

const OUTER = blob(BLOB_CENTER, 430, 252, -22, [
  [0.1, 2, 0.6],
  [0.06, 3, 2.1],
  [0.035, 5, 0.3],
]);
const RINGS = RING_SCALES.map((s) =>
  OUTER.map((p) => ({ x: PIN.x + s * (p.x - PIN.x), y: PIN.y + s * (p.y - PIN.y) })),
);
const RING_PATHS = RINGS.map(smoothPath);

/**
 * Where each contour's label sits: the point on the ring nearest a preferred
 * direction from the pin, kept inside the part of the map that stays visible
 * on phones and clear of the overlay controls. Directions alternate so labels
 * never pile up.
 */
const SAFE = { x0: 172, x1: 800, y0: 100, y1: 428 };
const LABELS = RINGS.map((ring, i) => {
  const want = ((i % 2 ? 158 : 204) * Math.PI) / 180;
  let best = ring[0]!;
  let bestErr = Infinity;
  for (const p of ring) {
    if (p.x < SAFE.x0 || p.x > SAFE.x1 || p.y < SAFE.y0 || p.y > SAFE.y1) continue;
    const pa = Math.atan2(p.y - PIN.y, p.x - PIN.x);
    const err = Math.abs(Math.atan2(Math.sin(pa - want), Math.cos(pa - want)));
    if (err < bestErr) {
      bestErr = err;
      best = p;
    }
  }
  return best;
});

/** The first few days get a caption, so you can follow them one at a time. */
const CAPTION_DAYS = 12;
const EVENT_SHORT: Record<Hazard, string> = {
  tornado: 'a tornado',
  wind: 'damaging wind',
  hail: 'large hail',
};

const CIG_AREA = smoothPath(
  blob({ x: PIN.x + 30, y: PIN.y - 8 }, 205, 118, -22, [
    [0.08, 2, 1.4],
    [0.05, 3, 0.2],
    [0.03, 6, 2.2],
  ]),
);

/* Static map: counties, a state line, rivers, highways, towns. */
const COUNTY_V = Array.from({ length: 15 }, (_, i) => {
  const x0 = 18 + i * 66 + ((i * 37) % 13) - 6;
  const pts = Array.from({ length: 10 }, (_, k) => {
    const y = k * 62;
    const x = x0 + (((i + 3) * (k + 1) * 29) % 9) - 4;
    return `${x},${y}`;
  });
  return `M${pts.join(' L')}`;
});
const COUNTY_H = Array.from({ length: 10 }, (_, j) => {
  const y0 = 20 + j * 58 + ((j * 23) % 11) - 5;
  const pts = Array.from({ length: 17 }, (_, k) => {
    const x = k * 62;
    const y = y0 + (((j + 5) * (k + 2) * 31) % 7) - 3;
    return `${x},${y}`;
  });
  return `M${pts.join(' L')}`;
});
const STATE_LINE = 'M0 196 L180 188 L310 206 L330 360 L346 540';
const RIVERS = [
  'M-10 120 C 90 140, 150 90, 250 132 S 400 210, 470 190 S 610 120, 700 150 S 860 230, 980 210',
  'M120 560 C 160 470, 250 450, 300 400 S 380 330, 420 340 S 520 380, 560 430 S 640 520, 700 560',
];
const HIGHWAYS = [
  'M-10 330 L240 318 L520 342 L760 326 L980 338',
  'M640 -10 L622 160 L604 300 L596 420 L580 560',
  'M60 -10 L150 140 L260 270 L360 420 L430 560',
];
const TOWNS: [number, number, number][] = [
  [604, 300, 4.2],
  [512, 262, 2.6],
  [430, 344, 3.2],
  [700, 236, 2.8],
  [262, 268, 3.6],
  [780, 330, 2.4],
  [150, 150, 2.6],
  [360, 140, 2.2],
  [850, 140, 3],
  [640, 420, 2.6],
  [214, 420, 2.4],
  [880, 450, 2.8],
  [470, 470, 2.2],
];

const HIT_POOL = 160;
const DECOY_POOL = 18;

interface SceneProps {
  hazard: Hazard;
  /** Number of contours drawn (0 when below the lowest line). */
  rings: number;
  /** Ramp color index for each drawn ring, outer first. */
  ringColors: string[];
  ringLabels: string[];
  cig: Cig;
  runner: DayRunner;
  live: boolean;
  reducedMotion: boolean;
}

export function Scene({
  hazard,
  rings,
  ringColors,
  ringLabels,
  cig,
  runner,
  live,
  reducedMotion,
}: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const hitEls = useRef<(SVGGElement | null)[]>([]);
  const decoyEls = useRef<(SVGGElement | null)[]>([]);
  const pulse = useRef<SVGCircleElement>(null);
  const fx = useRef({
    hitBirth: new Float64Array(HIT_POOL).fill(-1),
    decoyBirth: new Float64Array(DECOY_POOL).fill(-1),
    hitCount: 0,
    decoyCount: 0,
    pulseAt: -1,
    now: 0,
  });
  const innerRing = rings > 0 ? RINGS[rings - 1]! : null;
  const innerRef = useRef(innerRing);
  useEffect(() => {
    innerRef.current = innerRing;
  }, [innerRing]);
  const hazardRef = useRef(hazard);
  useEffect(() => {
    hazardRef.current = hazard;
  }, [hazard]);
  const caption = useRef<SVGTextElement>(null);

  // Draw each simulated day as it arrives. Writes go straight to the SVG.
  useEffect(() => {
    const place = (el: SVGGElement | null | undefined, x: number, y: number, angle: number) => {
      if (!el) return;
      el.setAttribute(
        'transform',
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)}) scale(1.3)`,
      );
    };
    const say = (index: number, hit: boolean) => {
      const el = caption.current;
      if (!el) return;
      if (index >= CAPTION_DAYS) {
        el.setAttribute('opacity', '0');
        return;
      }
      el.textContent = hit
        ? `Day ${index + 1}: ${EVENT_SHORT[hazardRef.current]} within 25 miles`
        : `Day ${index + 1}: nothing within 25 miles`;
      el.setAttribute('fill', hit ? REPORT_COLOR[hazardRef.current] : '#e6ebf2');
      el.setAttribute('opacity', '1');
    };
    const draw = (hit: boolean, instant: boolean, index = -1) => {
      const f = fx.current;
      if (!instant && index >= 0) say(index, hit);
      const now = performance.now() / 1000;
      if (hit) {
        const slot = f.hitCount++ % HIT_POOL;
        const r = R25 * 0.82 * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        place(
          hitEls.current[slot],
          PIN.x + Math.cos(a) * r,
          PIN.y + Math.sin(a) * r,
          -25 - Math.random() * 30,
        );
        f.hitBirth[slot] = instant ? 0 : now;
        if (instant) hitEls.current[slot]?.setAttribute('opacity', '0.55');
        if (!instant) f.pulseAt = now;
      }
      if (instant) return;
      const ring = innerRef.current;
      const decoys = (Math.random() < 0.55 ? 1 : 0) + (Math.random() < 0.25 ? 1 : 0);
      for (let k = 0; k < decoys && ring; k++) {
        for (let tries = 0; tries < 12; tries++) {
          const p = { x: 60 + Math.random() * 840, y: 40 + Math.random() * 460 };
          if (Math.hypot(p.x - PIN.x, p.y - PIN.y) < R25 + 16 || !inside(p, ring)) continue;
          const slot = f.decoyCount++ % DECOY_POOL;
          place(decoyEls.current[slot], p.x, p.y, -25 - Math.random() * 30);
          f.decoyBirth[slot] = now;
          break;
        }
      }
    };
    const clear = () => {
      const f = fx.current;
      f.hitBirth.fill(-1);
      f.decoyBirth.fill(-1);
      f.hitCount = 0;
      f.decoyCount = 0;
      f.pulseAt = -1;
      hitEls.current.forEach((el) => el?.setAttribute('opacity', '0'));
      decoyEls.current.forEach((el) => el?.setAttribute('opacity', '0'));
      pulse.current?.setAttribute('opacity', '0');
      caption.current?.setAttribute('opacity', '0');
    };
    // Days already run before this scene subscribed (for example after a theme change).
    clear();
    runner.results.forEach((hit) => draw(hit, true));
    return runner.subscribe({
      onReset: clear,
      onDay: (i, hit, _hits, instant) => draw(hit, instant, i),
    });
  }, [runner]);

  // Settle every mark at its resting look when nothing is animating.
  useEffect(() => {
    if (live && !reducedMotion) return;
    const f = fx.current;
    hitEls.current.forEach((el, i) => {
      if (el && f.hitBirth[i]! >= 0) el.setAttribute('opacity', '0.55');
    });
    decoyEls.current.forEach((el) => el?.setAttribute('opacity', '0'));
    pulse.current?.setAttribute('opacity', '0');
    caption.current?.setAttribute('opacity', '0');
  }, [live, reducedMotion]);

  useFrame(
    () => {
      const f = fx.current;
      const now = performance.now() / 1000;
      for (let i = 0; i < HIT_POOL; i++) {
        const born = f.hitBirth[i]!;
        if (born <= 0) continue;
        const age = now - born;
        const o = age < 0.12 ? age / 0.12 : Math.max(0.55, 1 - (age - 0.12) * 0.6);
        hitEls.current[i]?.setAttribute('opacity', o.toFixed(2));
      }
      for (let i = 0; i < DECOY_POOL; i++) {
        const born = f.decoyBirth[i]!;
        if (born < 0) continue;
        const age = now - born;
        const o = age < 0.1 ? (age / 0.1) * 0.5 : Math.max(0, 0.5 - (age - 0.1) * 0.9);
        decoyEls.current[i]?.setAttribute('opacity', o.toFixed(2));
        if (o <= 0) f.decoyBirth[i] = -1;
      }
      if (f.pulseAt > 0) {
        const age = now - f.pulseAt;
        const o = Math.max(0, 1 - age / 0.45);
        pulse.current?.setAttribute('opacity', o.toFixed(2));
        pulse.current?.setAttribute('r', (R25 + age * 26).toFixed(1));
      }
    },
    inView && live && !reducedMotion,
  );

  const report = REPORT_COLOR[hazard];
  const hatch = cig === 0 ? null : `url(#spc-cig${cig})`;

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="spc-land" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#1a2026" />
          <stop offset="0.6" stopColor="#141a1f" />
          <stop offset="1" stopColor="#0e1216" />
        </linearGradient>
        <radialGradient id="spc-vignette" cx="0.57" cy="0.55" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id="spc-pinglow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#dfe8f7" stopOpacity="0.12" />
          <stop offset="1" stopColor="#dfe8f7" stopOpacity="0" />
        </radialGradient>
        <filter id="spc-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <filter id="spc-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        {[1, 2, 3].map((level) => (
          <pattern
            key={level}
            id={`spc-cig${level}`}
            width={level === 1 ? 14 : 10}
            height={level === 1 ? 14 : 10}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={level === 1 ? 14 : 10}
              stroke="#f2f5fa"
              strokeOpacity={0.24 + level * 0.05}
              strokeWidth={level === 3 ? 1.8 : 1.5}
            />
            {level === 3 && (
              <line
                x1="0"
                y1="5"
                x2="10"
                y2="5"
                stroke="#f2f5fa"
                strokeOpacity="0.28"
                strokeWidth="1.4"
              />
            )}
          </pattern>
        ))}
      </defs>

      {/* Land with soft relief */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#spc-land)" />
      <g filter="url(#spc-soft)" opacity="0.7">
        <ellipse cx="180" cy="120" rx="220" ry="110" fill="#242a22" />
        <ellipse cx="760" cy="420" rx="260" ry="120" fill="#20261f" />
        <ellipse cx="520" cy="200" rx="200" ry="80" fill="#1d242a" />
        <ellipse cx="120" cy="470" rx="180" ry="90" fill="#262622" />
      </g>
      <g stroke="#c9d3e3" strokeOpacity="0.06" strokeWidth="1" fill="none">
        {COUNTY_V.map((d) => (
          <path key={d} d={d} />
        ))}
        {COUNTY_H.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path
        d={STATE_LINE}
        stroke="#c9d3e3"
        strokeOpacity="0.16"
        strokeWidth="1.6"
        strokeDasharray="10 5 2 5"
        fill="none"
      />
      <g fill="none" stroke="#2e4a66" strokeOpacity="0.8" strokeLinecap="round">
        {RIVERS.map((d, i) => (
          <path key={d} d={d} strokeWidth={i === 0 ? 2.6 : 2} />
        ))}
      </g>
      <g fill="none" stroke="#4d4636" strokeOpacity="0.75" strokeWidth="1.6">
        {HIGHWAYS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill="#cfc7b4">
        {TOWNS.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} opacity="0.5" />
        ))}
      </g>

      {/* Probability contours, outer (lowest) first */}
      <AnimatePresence initial={false}>
        {RING_PATHS.slice(0, rings).map((d, i) => (
          <motion.g
            key={`ring-${i}`}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
            style={pivot(PIN.x, PIN.y)}
          >
            <motion.path
              d={d}
              animate={{ fill: ringColors[i], stroke: ringColors[i] }}
              transition={{ duration: reducedMotion ? 0 : 0.3 }}
              fillOpacity="0.075"
              strokeOpacity="0.9"
              strokeWidth="2"
            />
          </motion.g>
        ))}
      </AnimatePresence>

      {/* Conditional intensity area */}
      <AnimatePresence>
        {hatch && (
          <motion.g
            key="cig"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.35 }}
          >
            <path d={CIG_AREA} fill={hatch} />
            <path
              d={CIG_AREA}
              fill="none"
              stroke="#f2f5fa"
              strokeOpacity="0.55"
              strokeWidth="1.4"
              strokeDasharray="7 5"
            />
          </motion.g>
        )}
      </AnimatePresence>

      {/* Contour labels */}
      <g className="num" fontSize="19" fontWeight="650" paintOrder="stroke">
        {LABELS.slice(0, rings).map((p, i) => (
          <text
            key={`label-${i}`}
            x={p.x}
            y={p.y}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={ringColors[i]}
            stroke="#0f1418"
            strokeWidth="5"
            strokeLinejoin="round"
          >
            {ringLabels[i]}
          </text>
        ))}
      </g>

      {/* Decoy reports: real tornadoes elsewhere that do not count for you */}
      <g>
        {Array.from({ length: DECOY_POOL }, (_, i) => (
          <g
            key={i}
            ref={(el) => {
              decoyEls.current[i] = el;
            }}
            opacity="0"
          >
            <ReportMark hazard={hazard} color="#d9dee8" />
          </g>
        ))}
      </g>

      {/* The 25 mile circle */}
      <circle cx={PIN.x} cy={PIN.y} r={R25 * 1.6} fill="url(#spc-pinglow)" />
      <circle
        cx={PIN.x}
        cy={PIN.y}
        r={R25}
        fill="#ffffff"
        fillOpacity="0.035"
        stroke="#eef3f9"
        strokeOpacity="0.85"
        strokeWidth="1.8"
        strokeDasharray="7 6"
      />
      <circle
        ref={pulse}
        cx={PIN.x}
        cy={PIN.y}
        r={R25}
        fill="none"
        stroke={report}
        strokeWidth="3"
        opacity="0"
      />
      <line
        x1={PIN.x}
        y1={PIN.y}
        x2={PIN.x + R25}
        y2={PIN.y}
        stroke="#eef3f9"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeDasharray="3 4"
      />
      <text
        x={PIN.x + R25 / 2 + 8}
        y={PIN.y - 10}
        textAnchor="middle"
        fontSize="15"
        fontWeight="600"
        fill="#eef3f9"
        fillOpacity="0.85"
        stroke="#0f1418"
        strokeWidth="4"
        paintOrder="stroke"
        className="num"
      >
        25 mi
      </text>

      {/* Reports inside the circle: the days that count */}
      <g>
        {Array.from({ length: HIT_POOL }, (_, i) => (
          <g
            key={i}
            ref={(el) => {
              hitEls.current[i] = el;
            }}
            opacity="0"
          >
            <ReportMark hazard={hazard} color={report} glow />
          </g>
        ))}
      </g>

      {/* You */}
      <g>
        <ellipse cx={PIN.x} cy={PIN.y + 1} rx="7" ry="2.6" fill="#000" opacity="0.45" />
        <path
          d={`M${PIN.x} ${PIN.y} C ${PIN.x - 4} ${PIN.y - 9}, ${PIN.x - 12} ${PIN.y - 14}, ${PIN.x - 12} ${PIN.y - 24} A 12 12 0 1 1 ${PIN.x + 12} ${PIN.y - 24} C ${PIN.x + 12} ${PIN.y - 14}, ${PIN.x + 4} ${PIN.y - 9}, ${PIN.x} ${PIN.y} Z`}
          fill="#f4f7fb"
          stroke="#0f1418"
          strokeOpacity="0.6"
          strokeWidth="1"
        />
        <circle cx={PIN.x} cy={PIN.y - 24} r="4.6" fill="#0f1418" />
        <text
          x={PIN.x}
          y={PIN.y - 46}
          textAnchor="middle"
          fontSize="16"
          fontWeight="700"
          fill="#ffffff"
          stroke="#0f1418"
          strokeWidth="5"
          paintOrder="stroke"
        >
          You
        </text>
      </g>

      <rect width={VIEW_W} height={VIEW_H} fill="url(#spc-vignette)" pointerEvents="none" />
      <text
        ref={caption}
        x={PIN.x}
        y={PIN.y + R25 + 32}
        textAnchor="middle"
        fontSize="20"
        fontWeight="650"
        stroke="#0f1418"
        strokeWidth="6"
        strokeLinejoin="round"
        paintOrder="stroke"
        opacity="0"
        className="num"
        aria-hidden
      />
    </svg>
  );
}

/** A storm report: a short track for tornadoes, a gust mark for wind, a stone for hail. */
function ReportMark({ hazard, color, glow }: { hazard: Hazard; color: string; glow?: boolean }) {
  if (hazard === 'tornado')
    return (
      <>
        {glow && (
          <line
            x1="-11"
            x2="11"
            y1="0"
            y2="0"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.45"
            filter="url(#spc-glow)"
          />
        )}
        <line
          x1="-11"
          x2="11"
          y1="0"
          y2="0"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="11" cy="0" r="2.6" fill="#fff" opacity="0.9" />
      </>
    );
  if (hazard === 'wind')
    return (
      <>
        {glow && <circle r="9" fill={color} opacity="0.4" filter="url(#spc-glow)" />}
        <path
          d="M-9 -3 L5 -3 M-6 3 L9 3 M5 -3 L1 -7 M9 3 L5 7"
          stroke={color}
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
      </>
    );
  return (
    <>
      {glow && <circle r="9" fill={color} opacity="0.45" filter="url(#spc-glow)" />}
      <circle r="5" fill={color} />
      <circle r="1.8" cx="-1.4" cy="-1.4" fill="#fff" opacity="0.7" />
    </>
  );
}
