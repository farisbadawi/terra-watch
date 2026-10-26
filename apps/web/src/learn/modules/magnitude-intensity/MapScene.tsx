import { motion } from 'motion/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { cn } from '../../../components/ui/cn';
import { useFrame, useInView } from '../../kit';
import {
  clampPin,
  clientToKm,
  epicentralKm,
  EX,
  EY,
  pct,
  PX_PER_KM,
  toView,
  TOWNS,
  VIEW_H,
  VIEW_W,
  type Point,
} from './map';
import {
  hypocentralKm,
  intensityAt,
  intensityLevel,
  mmiColor,
  mmiInk,
  roman,
  type intensityBands,
} from './science';

/**
 * A map of the country around an epicenter, seen from above. Rings show where
 * the typical shaking drops to each intensity level; you can drag your own
 * pin anywhere on it. Seismic waves are drawn by one animation loop that
 * writes straight to the SVG, and they emerge at the surface the way a real
 * wavefront does: at the epicenter first, later and wider for deeper sources.
 */

/** Time is sped up: on screen, waves cover this many km each second (faster for deep sources, so they still arrive soon). */
const waveSpeed = (depthKm: number) => 62 * Math.max(1, Math.sqrt(depthKm / 40));
const WAVE_GAP_KM = 30;

type Bands = ReturnType<typeof intensityBands>;

interface MapSceneProps {
  bands: Bands;
  depthKm: number;
  pin: Point;
  onPin: (p: Point) => void;
  /** Changing this number sends a fresh set of waves out from the source. */
  quakeKey: number;
  reducedMotion: boolean;
  /** Called once per quake, when the waves reach your pin. */
  onArrive?: () => void;
  onWavesDone?: () => void;
}

/* Hand drawn topography: wobbly contour rings around three ridges. */
function contour(cx: number, cy: number, r: number, seed: number) {
  const pts: string[] = [];
  for (let k = 0; k <= 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const wobble =
      1 +
      0.16 * Math.sin(a * 3 + seed) +
      0.08 * Math.sin(a * 5 + seed * 2.3) +
      0.05 * Math.sin(a * 9 + seed);
    pts.push(
      `${(cx + Math.cos(a) * r * wobble * 1.35).toFixed(1)},${(cy + Math.sin(a) * r * wobble * 0.8).toFixed(1)}`,
    );
  }
  return `M${pts.join(' L')}Z`;
}

const RIDGES = [
  { cx: 640, cy: 150, rings: [30, 58, 86, 114], seed: 1.3 },
  { cx: 300, cy: 420, rings: [24, 48, 74, 100, 126], seed: 4.1 },
  { cx: 820, cy: 470, rings: [26, 52, 80], seed: 2.2 },
];

const COAST =
  'M0 0 L148 0 C132 40 156 70 138 104 C118 142 150 170 134 212 C120 250 96 268 112 306 C128 344 104 380 118 420 C132 462 108 500 120 540 C126 566 112 586 118 600 L0 600 Z';

export function MapScene({
  bands,
  depthKm,
  pin,
  onPin,
  quakeKey,
  reducedMotion,
  onArrive,
  onWavesDone,
}: MapSceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const rings = useRef<(SVGCircleElement | null)[]>([]);
  const glow = useRef<SVGCircleElement>(null);
  const hypo = useRef<SVGCircleElement>(null);
  const dragging = useRef(false);

  const wave = useRef({ start: -1, active: false, arrived: false });
  useEffect(() => {
    if (quakeKey > 0 && !reducedMotion) wave.current = { start: -1, active: true, arrived: false };
  }, [quakeKey, reducedMotion]);

  const pinR = hypocentralKm(epicentralKm(pin), depthKm);

  useFrame((_dt, t) => {
    const w = wave.current;
    if (!w.active) {
      rings.current.forEach((r) => r?.setAttribute('opacity', '0'));
      glow.current?.setAttribute('opacity', '0');
      hypo.current?.setAttribute('opacity', '0');
      return;
    }
    if (w.start < 0) w.start = t;
    const travelled = (t - w.start) * waveSpeed(depthKm);
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      // Rings 0 and 1 are the first waves (glow and core), 2 and 3 the stronger ones behind.
      const wave = i < 2 ? 0 : 1;
      const front = travelled - wave * WAVE_GAP_KM;
      // Where a sphere of radius `front` around the hypocenter meets the ground.
      const surface = front > depthKm ? Math.sqrt(front * front - depthKm * depthKm) : 0;
      const fade = Math.max(0, 1 - surface / 300) ** 0.8;
      const strength = (wave === 0 ? 0.45 : 0.95) * (i % 2 ? 1 : 0.5);
      ring.setAttribute('r', (surface * PX_PER_KM).toFixed(1));
      ring.setAttribute('opacity', surface > 0 ? (strength * fade).toFixed(3) : '0');
    });
    const flash = Math.max(0, 1 - Math.abs(travelled - depthKm) / 120);
    glow.current?.setAttribute('opacity', (flash * 0.9).toFixed(3));
    hypo.current?.setAttribute(
      'opacity',
      (0.35 + 0.65 * Math.max(0, 1 - travelled / 260)).toFixed(3),
    );
    if (!w.arrived && travelled - WAVE_GAP_KM >= pinR) {
      w.arrived = true;
      onArrive?.();
    }
    if (travelled - WAVE_GAP_KM > Math.hypot(depthKm, 420)) {
      w.active = false;
      onWavesDone?.();
    }
  }, inView && !reducedMotion);

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onPin(clientToKm(e.currentTarget, e.clientX, e.clientY));
  };
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current) onPin(clientToKm(e.currentTarget, e.clientX, e.clientY));
  };
  const endDrag = () => {
    dragging.current = false;
  };

  const you = toView(pin);
  const epi = { x: EX, y: EY };
  const inset = useMemo(() => insetGeometry(depthKm, epicentralKm(pin)), [depthKm, pin]);

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full touch-none select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      style={{ cursor: 'crosshair' }}
    >
      <defs>
        <radialGradient id="mi-land" cx="0.55" cy="0.45" r="0.75">
          <stop offset="0" stopColor="#17233a" />
          <stop offset="0.7" stopColor="#101a2c" />
          <stop offset="1" stopColor="#0b1322" />
        </radialGradient>
        <linearGradient id="mi-sea" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#050b18" />
          <stop offset="1" stopColor="#0a1730" />
        </linearGradient>
        <radialGradient id="mi-epi-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe7cc" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffaa34" stopOpacity="0" />
        </radialGradient>
        <filter id="mi-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id="mi-blur2" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>

      {/* Land, ridges, and sea */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#mi-land)" />
      <g filter="url(#mi-soft)" opacity="0.7">
        <ellipse cx="640" cy="150" rx="170" ry="90" fill="#1c2a44" />
        <ellipse cx="300" cy="420" rx="190" ry="110" fill="#1a2740" />
        <ellipse cx="820" cy="470" rx="120" ry="70" fill="#1a2740" />
      </g>
      <g fill="none" stroke="#aabeeb" strokeOpacity="0.07" strokeWidth="1.2">
        {RIDGES.flatMap((r) =>
          r.rings.map((rr, i) => (
            <path key={`${r.cx}-${rr}`} d={contour(r.cx, r.cy, rr, r.seed + i * 0.4)} />
          )),
        )}
      </g>
      <path d={COAST} fill="url(#mi-sea)" />
      <path d={COAST} fill="none" stroke="#5bb1fe" strokeOpacity="0.22" strokeWidth="1.5" />
      {/* River and roads */}
      <path
        d="M960 210 C860 230 820 300 700 330 C600 356 560 300 470 360 C390 412 300 380 230 440 C190 474 150 470 118 500"
        fill="none"
        stroke="#4d86c9"
        strokeOpacity="0.32"
        strokeWidth="2.2"
      />
      <path
        d={(() => {
          const c = toView(TOWNS[2]!);
          const h = toView(TOWNS[0]!);
          const v = toView(TOWNS[1]!);
          return `M${c.x} ${c.y} C${c.x + 120} ${c.y + 30} ${h.x - 140} ${h.y - 30} ${h.x} ${h.y} S${v.x - 120} ${v.y - 50} ${v.x} ${v.y} S${v.x + 160} ${v.y + 40} 960 ${v.y + 70}`;
        })()}
        fill="none"
        stroke="#dfe6f2"
        strokeOpacity="0.14"
        strokeWidth="2"
      />

      {/* Intensity bands: the typical shaking, strongest at the center */}
      <g>
        {Array.from({ length: 10 }, (_, i) => i + 2).map((level) => {
          const band = bands.find((b) => b.level === level);
          const r = band ? band.radiusKm * PX_PER_KM : 0;
          const color = mmiColor(level);
          return (
            <motion.circle
              key={level}
              cx={EX}
              cy={EY}
              initial={{ r: 0 }}
              animate={{ r, opacity: band ? 1 : 0 }}
              transition={
                reducedMotion ? { duration: 0 } : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }
              }
              fill={color}
              fillOpacity={level <= 3 ? 0.035 : level <= 5 ? 0.07 : 0.12}
              stroke={color}
              strokeOpacity={level <= 3 ? 0.4 : 0.65}
              strokeWidth={level <= 3 ? 1.2 : 1.6}
            />
          );
        })}
      </g>

      {/* Waves, the epicenter, and the line to you */}
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          ref={(el) => {
            rings.current[i] = el;
          }}
          cx={EX}
          cy={EY}
          r="0"
          fill="none"
          stroke={i % 2 ? '#fff4e6' : '#ffc070'}
          strokeWidth={i % 2 ? 2.5 : 9}
          filter={i % 2 ? undefined : 'url(#mi-blur2)'}
          opacity="0"
        />
      ))}
      <line
        x1={epi.x}
        y1={epi.y}
        x2={you.x}
        y2={you.y}
        stroke="#eef2f8"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        strokeDasharray="5 6"
      />
      <circle ref={glow} cx={EX} cy={EY} r="60" fill="url(#mi-epi-glow)" opacity="0" />
      <circle cx={EX} cy={EY} r="16" fill="#ffaa34" opacity="0.25" filter="url(#mi-blur2)" />
      <path
        d={starPath(EX, EY, 13, 5.5)}
        fill="#ffe7cc"
        stroke="#3a2205"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Towns */}
      {TOWNS.map((town) => {
        const p = toView(town);
        return (
          <g key={town.id}>
            <rect
              x={p.x - 5}
              y={p.y - 5}
              width="10"
              height="10"
              rx="2"
              fill="#eef2f8"
              opacity="0.85"
            />
            <rect x={p.x - 2} y={p.y - 2} width="4" height="4" rx="1" fill="#0b1322" />
          </g>
        );
      })}

      {/* Side view: the hypocenter below the epicenter, and the straight line up to you */}
      <g className="max-sm:hidden">
        <rect x="16" y="446" width="312" height="138" rx="14" fill="#060a14" fillOpacity="0.78" />
        <rect
          x="16"
          y="446"
          width="312"
          height="138"
          rx="14"
          fill="none"
          stroke="#aabeeb"
          strokeOpacity="0.14"
        />
        <line
          x1="30"
          x2="250"
          y1={INSET.ground}
          y2={INSET.ground}
          stroke="#eef2f8"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        {[70, 300, 700].map((d) => (
          <line
            key={d}
            x1="30"
            x2="250"
            y1={inset.depthY(d)}
            y2={inset.depthY(d)}
            stroke="#aabeeb"
            strokeOpacity="0.16"
            strokeDasharray="3 5"
          />
        ))}
        <line
          x1={INSET.cx}
          y1={inset.hypoY}
          x2={inset.youX}
          y2={INSET.ground}
          stroke="#eef2f8"
          strokeOpacity="0.6"
          strokeWidth="1.5"
          strokeDasharray="4 5"
        />
        <line
          x1={INSET.cx}
          y1={INSET.ground}
          x2={INSET.cx}
          y2={inset.hypoY}
          stroke="#ffaa34"
          strokeOpacity="0.5"
        />
        <circle
          ref={hypo}
          cx={INSET.cx}
          cy={inset.hypoY}
          r="11"
          fill="#ffaa34"
          opacity="0"
          filter="url(#mi-blur2)"
        />
        <path
          d={starPath(INSET.cx, inset.hypoY, 7, 3)}
          fill="#ffe7cc"
          stroke="#3a2205"
          strokeWidth="1"
        />
        <path d={starPath(INSET.cx, INSET.ground, 5, 2.2)} fill="#ffe7cc" opacity="0.7" />
        <circle
          cx={inset.youX}
          cy={INSET.ground}
          r="4.5"
          fill="#7cf5a0"
          stroke="#03140a"
          strokeWidth="1.5"
        />
      </g>

      {/* Scale bar */}
      <g transform={`translate(${VIEW_W - 160} ${VIEW_H - 30})`}>
        <rect x="0" y="-3" width={50 * PX_PER_KM} height="6" rx="3" fill="#eef2f8" opacity="0.7" />
        <rect
          x={25 * PX_PER_KM}
          y="-3"
          width={25 * PX_PER_KM}
          height="6"
          rx="0"
          fill="#0b1322"
          opacity="0.6"
        />
      </g>
    </svg>
  );
}

const INSET = { cx: 120, ground: 484, bottom: 572, kmPx: 0.58 } as const;

function insetGeometry(depthKm: number, epiKm: number) {
  // Depth is compressed (square root) so shallow and deep sources both fit.
  const depthY = (d: number) => INSET.ground + (INSET.bottom - INSET.ground) * Math.sqrt(d / 700);
  return {
    depthY,
    hypoY: depthY(depthKm),
    youX: Math.min(246, INSET.cx + epiKm * INSET.kmPx),
  };
}

function starPath(cx: number, cy: number, outer: number, inner: number) {
  const pts: string[] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? inner : outer;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return `M${pts.join(' L')}Z`;
}

/** Labels, town readings, and the draggable pin, drawn as HTML so text stays crisp at any size. */
export function MapOverlay({
  bands,
  magnitude,
  depthKm,
  pin,
  onPin,
  pinLabel,
}: {
  bands: Bands;
  magnitude: number;
  depthKm: number;
  pin: Point;
  onPin: (p: Point) => void;
  pinLabel: string;
}) {
  const you = toView(pin);
  const youLevel = intensityLevel(intensityAt(magnitude, epicentralKm(pin), depthKm));
  const [focused, setFocused] = useState(false);
  const drag = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const inset = insetGeometry(depthKm, epicentralKm(pin));

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 25 : 5;
    const moves: Record<string, Point> = {
      ArrowRight: { x: step, y: 0 },
      ArrowLeft: { x: -step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    };
    if (e.key === 'Home') {
      e.preventDefault();
      onPin({ x: 0, y: 0 });
      return;
    }
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onPin(clampPin({ x: pin.x + m.x, y: pin.y + m.y }));
  };

  // Ring labels sit along a ray toward the upper right, inside each band.
  const labels = bands
    .map((b, i) => {
      const inner = bands[i + 1]?.radiusKm ?? 0;
      const r = ((b.radiusKm + inner) / 2) * PX_PER_KM;
      const a = (-74 * Math.PI) / 180;
      return {
        level: b.level,
        x: EX + Math.cos(a) * r,
        y: EY + Math.sin(a) * r,
        width: (b.radiusKm - inner) * PX_PER_KM,
      };
    })
    .filter((l) => l.width > 22 && l.x < VIEW_W - 30 && l.y > 24);

  return (
    <div ref={frame} className="absolute inset-0">
      {labels.map((l) => (
        <span
          key={l.level}
          className="num absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-semibold tracking-wide sm:text-xs"
          style={{
            left: pct(l.x, VIEW_W),
            top: pct(l.y, VIEW_H),
            color: mmiColor(l.level),
            textShadow: '0 1px 3px rgb(0 0 0 / 0.8)',
          }}
        >
          {roman(l.level)}
        </span>
      ))}

      {TOWNS.map((town) => {
        const p = toView(town);
        const level = intensityLevel(intensityAt(magnitude, epicentralKm(town), depthKm));
        return (
          <span
            key={town.id}
            className="absolute flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 py-0.5 pr-1 pl-2 text-[10px] font-medium whitespace-nowrap text-white/90 backdrop-blur-sm sm:text-2xs"
            style={{ left: pct(p.x, VIEW_W), top: `calc(${pct(p.y, VIEW_H)} + 8px)` }}
          >
            <span className="max-sm:hidden">{town.name}</span>
            <span
              className="num rounded-full px-1.5 font-semibold"
              style={{ background: mmiColor(level), color: mmiInk(level) }}
            >
              {roman(level)}
            </span>
          </span>
        );
      })}

      <span
        className="num absolute -translate-x-1/2 text-[10px] text-white/70 sm:text-2xs"
        style={{
          left: pct(VIEW_W - 160 + 25 * PX_PER_KM, VIEW_W),
          top: `calc(${pct(VIEW_H - 30, VIEW_H)} - 22px)`,
        }}
      >
        50 km
      </span>

      <span
        className="absolute text-2xs font-medium tracking-wide text-white/60 uppercase max-sm:hidden"
        style={{ left: pct(30, VIEW_W), top: pct(452, VIEW_H) }}
      >
        Side view
      </span>
      {[
        { d: 70, text: '70 km' },
        { d: 300, text: '300 km' },
        { d: 700, text: '700 km' },
      ].map((t) => (
        <span
          key={t.d}
          className="num absolute -translate-y-1/2 text-[10px] text-white/55 max-sm:hidden"
          style={{ left: pct(258, VIEW_W), top: pct(inset.depthY(t.d), VIEW_H) }}
        >
          {t.text}
        </span>
      ))}
      <span
        className="num absolute -translate-x-full text-2xs font-medium whitespace-nowrap text-white/80 max-sm:hidden"
        style={{ left: pct(314, VIEW_W), top: pct(452, VIEW_H) }}
      >
        Source {depthKm} km down
      </span>

      <button
        type="button"
        aria-label={pinLabel}
        aria-roledescription="draggable pin"
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current && frame.current) onPin(clientToKm(frame.current, e.clientX, e.clientY));
        }}
        onPointerUp={() => {
          drag.current = false;
        }}
        onPointerCancel={() => {
          drag.current = false;
        }}
        className={cn(
          'pointer-events-auto absolute flex size-11 -translate-x-1/2 -translate-y-full cursor-grab touch-none items-end justify-center rounded-full outline-none active:cursor-grabbing',
        )}
        style={{ left: pct(you.x, VIEW_W), top: `calc(${pct(you.y, VIEW_H)} + 4px)` }}
      >
        <span
          className={cn(
            'num pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-2xs font-semibold whitespace-nowrap shadow-[0_4px_14px_-4px_rgb(0_0_0/0.7)] transition-shadow',
            focused && 'ring-2 ring-accent ring-offset-2 ring-offset-black/60',
          )}
          style={{ background: mmiColor(youLevel), color: mmiInk(youLevel) }}
        >
          You · {roman(youLevel)}
        </span>
        <svg
          viewBox="0 0 24 32"
          className="h-8 w-6 drop-shadow-[0_3px_6px_rgb(0_0_0/0.6)]"
          aria-hidden
        >
          <path
            d="M12 31 C12 31 2 18.5 2 11.5 A10 10 0 0 1 22 11.5 C22 18.5 12 31 12 31Z"
            fill="#7cf5a0"
            stroke="#03140a"
            strokeWidth="1.5"
          />
          <circle cx="12" cy="11.5" r="4" fill="#03140a" />
        </svg>
      </button>
    </div>
  );
}
