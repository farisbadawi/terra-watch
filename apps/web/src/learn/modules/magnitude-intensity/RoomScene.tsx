import { motion, type MotionStyle, type Transition } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useFrame, useInView } from '../../kit';
import { shakePixels, type RoomState } from './science';

/**
 * A living room at the spot where you dropped your pin. The floor shakes with
 * a few overlapping frequencies, and the hanging lamp is a real damped
 * pendulum driven by that motion, so it lags, swings, and settles on its own.
 * Damage follows the USGS Modified Mercalli descriptions, level by level.
 */

const VIEW_W = 480;
const VIEW_H = 360;
const FLOOR = 282;
const LAMP = { x: 272, y: 30, length: 84 } as const;

const pivot = (x: number, y: number): MotionStyle => ({
  transformBox: 'view-box',
  originX: x / VIEW_W,
  originY: y / VIEW_H,
});

const fall: Transition = { duration: 0.7, ease: [0.5, 0, 0.75, 0.4] };
const settle: Transition = { duration: 0.5, ease: [0.2, 0, 0, 1] };

/* Ground motion: overlapping sines (Hz, relative amplitude, phase). Visual only. */
const WAVES_X = [
  [1.7, 0.62, 0],
  [2.9, 0.38, 1.3],
  [0.85, 0.22, 0.4],
] as const;

interface RoomSceneProps {
  /** Median intensity at your pin, unrounded. */
  mmi: number;
  room: RoomState;
  /** Each change starts (or extends) a burst of shaking. */
  pokeKey: number;
  /** How long the burst holds at full strength, in seconds. */
  holdSeconds: number;
  reducedMotion: boolean;
}

export function RoomScene({ mmi, room, pokeKey, holdSeconds, reducedMotion }: RoomSceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const shaker = useRef<SVGGElement>(null);
  const lamp = useRef<SVGGElement>(null);
  const light = useRef<SVGEllipseElement>(null);
  const cups = useRef<(SVGGElement | null)[]>([]);
  const sim = useRef({ theta: 0, omega: 0, env: 0, holdUntil: 0, t: 0 });

  useEffect(() => {
    if (pokeKey > 0) sim.current.holdUntil = sim.current.t + holdSeconds;
  }, [pokeKey, holdSeconds]);

  const amplitude = shakePixels(mmi);
  const rattles = room.objects >= 1;

  useFrame((dt, t) => {
    const s = sim.current;
    s.t = t;
    const target = t < s.holdUntil ? 1 : 0;
    s.env += (target - s.env) * (1 - Math.exp(-dt * (target > s.env ? 6 : 1.3)));
    const a = amplitude * s.env;

    let x = 0;
    let accel = 0;
    for (const [f, k, phase] of WAVES_X) {
      const w = 2 * Math.PI * f;
      x += a * k * Math.sin(w * t + phase);
      accel -= a * k * w * w * Math.sin(w * t + phase);
    }
    const y = a * 0.3 * Math.sin(2 * Math.PI * 3.4 * t + 0.7);

    // Damped pendulum, driven by the ceiling's sideways acceleration.
    const w0 = 2 * Math.PI * 0.72;
    const alpha =
      -w0 * w0 * Math.sin(s.theta) -
      2 * 0.035 * w0 * s.omega -
      (accel / LAMP.length) * Math.cos(s.theta);
    s.omega += alpha * dt;
    s.theta = Math.max(-0.95, Math.min(0.95, s.theta + s.omega * dt));

    shaker.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    lamp.current?.setAttribute(
      'transform',
      `rotate(${((s.theta * 180) / Math.PI).toFixed(2)} ${LAMP.x} ${LAMP.y})`,
    );
    const bx = LAMP.x + Math.sin(s.theta) * (LAMP.length + 30);
    light.current?.setAttribute('cx', bx.toFixed(1));
    cups.current.forEach((cup, i) => {
      if (!cup) return;
      const hop = rattles
        ? Math.max(0, Math.sin(2 * Math.PI * (6.5 + i) * t + i * 2)) * a * 0.22
        : 0;
      cup.setAttribute('transform', `translate(0 ${(-hop).toFixed(2)})`);
    });
  }, inView && !reducedMotion);

  const crack = (shown: boolean, delay = 0) => ({
    initial: false as const,
    animate: { pathLength: shown ? 1 : 0, opacity: shown ? 1 : 0 },
    transition: { duration: shown ? 0.6 : 0.3, delay: shown ? delay : 0 },
  });

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="mi-wall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2b2a35" />
          <stop offset="1" stopColor="#3a3640" />
        </linearGradient>
        <linearGradient id="mi-floor" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5a4535" />
          <stop offset="1" stopColor="#2e231c" />
        </linearGradient>
        <radialGradient id="mi-lamp-light" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.34" />
          <stop offset="0.6" stopColor="#ffb860" stopOpacity="0.1" />
          <stop offset="1" stopColor="#ffb860" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mi-night" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0d1630" />
          <stop offset="1" stopColor="#24305a" />
        </linearGradient>
        <filter id="mi-room-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <g ref={shaker}>
        <motion.g
          animate={{ skewX: room.frame === 2 ? -6 : room.frame === 1 ? -3.5 : 0 }}
          transition={{ type: 'spring', stiffness: 60, damping: 14 }}
          style={pivot(VIEW_W / 2, FLOOR)}
        >
          {/* Wall, ceiling, and the light pool from the lamp */}
          <rect x="-60" y="0" width={VIEW_W + 120} height={FLOOR} fill="url(#mi-wall)" />
          <ellipse ref={light} cx={LAMP.x} cy="170" rx="230" ry="170" fill="url(#mi-lamp-light)" />
          <rect x="-60" y="0" width={VIEW_W + 120} height="30" fill="#1b1b23" />
          <rect x="-60" y="28" width={VIEW_W + 120} height="4" fill="#45414d" />

          {/* Window onto a night street */}
          <g>
            <rect x="34" y="62" width="114" height="136" rx="3" fill="#d9d2c4" />
            <rect x="41" y="69" width="100" height="122" fill="url(#mi-night)" />
            <path
              d="M41 191 L41 150 L62 150 L62 130 L84 130 L84 158 L104 158 L104 140 L126 140 L126 166 L141 166 L141 191 Z"
              fill="#0a0f1f"
            />
            {[
              [48, 156],
              [70, 138],
              [74, 148],
              [92, 164],
              [112, 148],
              [130, 172],
            ].map(([wx, wy]) => (
              <rect
                key={`${wx}-${wy}`}
                x={wx}
                y={wy}
                width="5"
                height="5"
                fill="#ffd27a"
                opacity="0.8"
              />
            ))}
            <rect x="89" y="69" width="5" height="122" fill="#d9d2c4" />
            <rect x="41" y="126" width="100" height="5" fill="#d9d2c4" />
            <rect x="28" y="196" width="126" height="7" rx="2" fill="#cfc7b7" />
          </g>

          {/* Cracks in the plaster */}
          <g fill="none" stroke="#14121a" strokeLinecap="round" strokeLinejoin="round">
            <motion.path
              d="M150 64 L166 50 L172 40 L186 33"
              strokeWidth="1.6"
              {...crack(room.cracks >= 1)}
            />
            <motion.path
              d="M330 33 L322 48 L330 60 L324 76"
              strokeWidth="1.6"
              {...crack(room.cracks >= 1, 0.1)}
            />
            <motion.path
              d="M148 198 L166 214 L172 232 L190 246 L198 270"
              strokeWidth="2.6"
              {...crack(room.cracks >= 3)}
            />
            <motion.path
              d="M148 62 L170 84 L178 104 L200 116 L214 138"
              strokeWidth="2.6"
              {...crack(room.cracks >= 3, 0.15)}
            />
            <motion.path
              d="M34 62 L20 46 L10 40"
              strokeWidth="2.2"
              {...crack(room.cracks >= 3, 0.2)}
            />
          </g>

          {/* Picture on a nail: tilts, then falls */}
          <motion.g
            animate={
              room.picture === 2
                ? { rotate: -18, x: -6, y: 166 }
                : room.picture === 1
                  ? { rotate: 9, x: 0, y: 0 }
                  : { rotate: 0, x: 0, y: 0 }
            }
            transition={room.picture === 2 ? fall : { type: 'spring', stiffness: 70, damping: 9 }}
            style={pivot(200, 74)}
          >
            <path d="M200 74 L172 96 M200 74 L228 96" stroke="#9a948a" strokeWidth="1" />
            <rect x="164" y="94" width="72" height="54" rx="2" fill="#7a5a3c" />
            <rect x="170" y="100" width="60" height="42" fill="#c7d6dd" />
            <path d="M170 142 L188 120 L200 130 L214 112 L230 132 L230 142 Z" fill="#5f7d6a" />
            <circle cx="216" cy="108" r="5" fill="#f2d38a" />
          </motion.g>
          <circle cx="200" cy="74" r="1.8" fill="#bdb6aa" />

          {/* Baseboard and floor */}
          <rect x="-60" y={FLOOR - 8} width={VIEW_W + 120} height="8" fill="#4a4550" />
          <rect
            x="-60"
            y={FLOOR}
            width={VIEW_W + 120}
            height={VIEW_H - FLOOR}
            fill="url(#mi-floor)"
          />
          {[296, 314, 336].map((y) => (
            <line
              key={y}
              x1="-60"
              x2={VIEW_W + 60}
              y1={y}
              y2={y}
              stroke="#1f1712"
              strokeOpacity="0.5"
            />
          ))}

          {/* Fallen plaster */}
          <motion.g
            initial={false}
            animate={{ opacity: room.cracks >= 2 ? 1 : 0 }}
            transition={settle}
          >
            <path d="M160 286 L168 280 L176 285 L172 290 Z" fill="#d8d0c2" />
            <path d="M184 292 L190 287 L196 291 Z" fill="#cfc6b7" />
            <path d="M300 288 L306 283 L314 288 L308 292 Z" fill="#d8d0c2" />
          </motion.g>

          {/* Armchair: slides when heavy furniture starts to move */}
          <motion.g
            animate={room.chairSlides ? { x: 30, rotate: -4 } : { x: 0, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 50, damping: 12 }}
            style={pivot(86, FLOOR)}
          >
            <rect x="40" y="214" width="92" height="40" rx="12" fill="#3d5a73" />
            <rect x="34" y="236" width="104" height="34" rx="10" fill="#4a6c88" />
            <rect x="30" y="226" width="20" height="46" rx="8" fill="#3d5a73" />
            <rect x="122" y="226" width="20" height="46" rx="8" fill="#3d5a73" />
            <rect x="40" y="270" width="6" height="12" fill="#2a2420" />
            <rect x="126" y="270" width="6" height="12" fill="#2a2420" />
          </motion.g>

          {/* Table, plate, and cups that rattle */}
          <rect x="172" y="232" width="128" height="8" rx="2" fill="#8a6446" />
          <rect x="180" y="240" width="6" height={FLOOR - 240} fill="#6e4f37" />
          <rect x="286" y="240" width="6" height={FLOOR - 240} fill="#6e4f37" />
          <ellipse cx="234" cy="230" rx="20" ry="3.5" fill="#e9e4da" />
          <g
            ref={(el) => {
              cups.current[0] = el;
            }}
          >
            <rect x="192" y="216" width="14" height="15" rx="2" fill="#e05a47" />
            <path d="M206 220 q6 0 6 5 q0 5 -6 5" fill="none" stroke="#e05a47" strokeWidth="2" />
          </g>
          <g
            ref={(el) => {
              cups.current[1] = el;
            }}
          >
            <motion.g
              animate={
                room.objects >= 2 ? { x: 52, y: 52, rotate: 100 } : { x: 0, y: 0, rotate: 0 }
              }
              transition={room.objects >= 2 ? fall : settle}
              style={pivot(272, 224)}
            >
              <rect x="264" y="216" width="14" height="15" rx="2" fill="#f2c14e" />
              <path d="M278 220 q6 0 6 5 q0 5 -6 5" fill="none" stroke="#f2c14e" strokeWidth="2" />
            </motion.g>
          </g>

          {/* Bookcase: a few books fall, then the whole case goes over */}
          <motion.g
            animate={room.bookcase === 2 ? { rotate: -76, x: 0 } : { rotate: 0, x: 0 }}
            transition={room.bookcase === 2 ? { duration: 0.9, ease: [0.55, 0, 0.8, 0.3] } : settle}
            style={pivot(352, FLOOR)}
          >
            <rect x="352" y="118" width="104" height={FLOOR - 118} rx="3" fill="#6b4a33" />
            <rect x="358" y="124" width="92" height={FLOOR - 130} fill="#3a281d" />
            {[164, 206, 248].map((y) => (
              <rect key={y} x="358" y={y} width="92" height="5" fill="#6b4a33" />
            ))}
            {BOOKS.map((b, i) => (
              <motion.rect
                key={i}
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx="1"
                fill={b.color}
                animate={
                  b.falls && room.bookcase >= 1
                    ? { x: b.fx, y: b.fy, rotate: b.fr }
                    : { x: 0, y: 0, rotate: 0 }
                }
                transition={b.falls && room.bookcase >= 1 ? { ...fall, delay: i * 0.03 } : settle}
                style={{ transformBox: 'fill-box', originX: 0.5, originY: 0.5 }}
              />
            ))}
          </motion.g>
          {/* Vase on top: unstable objects tip over */}
          <motion.g
            animate={room.objects >= 2 ? { x: -6, y: 154, rotate: -96 } : { x: 0, y: 0, rotate: 0 }}
            transition={room.objects >= 2 ? fall : settle}
            style={pivot(404, 118)}
          >
            <path
              d="M396 118 C392 108 394 100 398 96 L410 96 C414 100 416 108 412 118 Z"
              fill="#5bb1a8"
            />
            <path
              d="M402 96 C398 84 392 80 386 78 M406 96 C410 82 418 78 424 78"
              stroke="#4f8a5e"
              strokeWidth="2"
              fill="none"
            />
          </motion.g>

          {/* Ceiling beam gives way at the strongest levels */}
          <motion.g
            initial={false}
            animate={{ rotate: room.frame === 2 ? 16 : 0, opacity: room.frame === 2 ? 1 : 0 }}
            transition={{ duration: 0.8, ease: [0.55, 0, 0.8, 0.3] }}
            style={pivot(60, 30)}
          >
            <rect x="40" y="26" width="300" height="12" rx="2" fill="#5a4a3e" />
          </motion.g>
          <motion.g
            initial={false}
            animate={{ opacity: room.frame === 2 ? 1 : 0 }}
            transition={{ ...settle, delay: 0.5 }}
          >
            <path d="M300 282 L318 262 L336 270 L352 256 L372 282 Z" fill="#8c8478" />
            <path d="M318 262 L340 248" stroke="#5a4a3e" strokeWidth="6" />
          </motion.g>

          {/* Hanging lamp: a pendulum hung from the ceiling */}
          <g ref={lamp}>
            <line
              x1={LAMP.x}
              y1={LAMP.y}
              x2={LAMP.x}
              y2={LAMP.y + LAMP.length}
              stroke="#15141a"
              strokeWidth="1.6"
            />
            <path
              d={`M${LAMP.x - 26} ${LAMP.y + LAMP.length + 24} L${LAMP.x - 12} ${LAMP.y + LAMP.length} L${LAMP.x + 12} ${LAMP.y + LAMP.length} L${LAMP.x + 26} ${LAMP.y + LAMP.length + 24} Z`}
              fill="#d9a441"
            />
            <ellipse
              cx={LAMP.x}
              cy={LAMP.y + LAMP.length + 26}
              rx="18"
              ry="7"
              fill="#fff1c9"
              filter="url(#mi-room-blur)"
            />
            <ellipse cx={LAMP.x} cy={LAMP.y + LAMP.length + 24} rx="26" ry="3" fill="#ffe3a3" />
          </g>
          <rect x={LAMP.x - 8} y={LAMP.y - 2} width="16" height="5" rx="2" fill="#2a2830" />
        </motion.g>
      </g>
    </svg>
  );
}

/* Books on three shelves. `falls` books end up on the floor (offsets relative to where they stand). */
const BOOKS: Array<{
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  falls?: boolean;
  fx?: number;
  fy?: number;
  fr?: number;
}> = [
  { x: 362, y: 134, w: 10, h: 30, color: '#b6543f' },
  { x: 373, y: 138, w: 8, h: 26, color: '#d9b45a' },
  { x: 382, y: 132, w: 12, h: 32, color: '#4f7a8c', falls: true, fx: -60, fy: 116, fr: -90 },
  { x: 395, y: 140, w: 9, h: 24, color: '#7d5b8c' },
  { x: 405, y: 136, w: 11, h: 28, color: '#5f8a5e' },
  { x: 362, y: 178, w: 12, h: 28, color: '#c98544' },
  { x: 375, y: 182, w: 9, h: 24, color: '#3f5f7a', falls: true, fx: -42, fy: 80, fr: 80 },
  { x: 385, y: 176, w: 11, h: 30, color: '#a8443a' },
  { x: 420, y: 180, w: 10, h: 26, color: '#d9b45a' },
  { x: 431, y: 184, w: 13, h: 22, color: '#6e8b74', falls: true, fx: -12, fy: 84, fr: -84 },
  { x: 362, y: 222, w: 30, h: 26, color: '#55473e' },
  { x: 396, y: 226, w: 10, h: 22, color: '#8c5f96' },
  { x: 408, y: 220, w: 12, h: 28, color: '#4f7a8c' },
];
