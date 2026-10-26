import { motion, type MotionStyle } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useInView } from '../../kit';
import type { CarState, Current, PersonState, TruckState } from './science';

/**
 * A flooded street at night: a person, a car, and a pickup truck, with a depth
 * marker post for scale (to scale: 24 px per foot). Water level, ripples,
 * current streaks, rain rings, and headlights are written straight to the SVG
 * every frame; being knocked over or carried away is animated with Motion.
 */

const VIEW_W = 960;
const VIEW_H = 540;
/** The road surface. Everything stands on this line. */
const STREET = 440;
/** Pixels per foot. */
const FT = 24;

const pivot = (x: number, y: number): MotionStyle => ({
  transformBox: 'view-box',
  originX: x / VIEW_W,
  originY: y / VIEW_H,
});

/** Coming back after being carried off: reappear in place, fading in. */
const RETURN = {
  x: { duration: 0 },
  y: { duration: 0 },
  rotate: { duration: 0 },
  opacity: { duration: 0.6 },
} as const;

const PERSON_X = 132;
const GAUGE_X = 196;
const CAR = { x: 232, w: 336, wheelR: 13, clearance: 12 } as const;
const TRUCK = { x: 604, w: 444, wheelR: 16, clearance: 19 } as const;
const LAMPS = [338, 796] as const;
const HOUSES = [
  { x: 6, w: 210, h: 150 },
  { x: 432, w: 236, h: 170 },
  { x: 726, w: 214, h: 138 },
] as const;

interface SceneProps {
  inches: number;
  current: Current;
  person: PersonState;
  car: CarState;
  truck: TruckState;
  reducedMotion: boolean;
}

export function Scene({ inches, current, person, car, truck, reducedMotion }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const water = useRef<SVGPathElement>(null);
  const sheen = useRef<SVGPathElement>(null);
  const streaks = useRef<(SVGLineElement | null)[]>([]);
  const rings = useRef<(SVGEllipseElement | null)[]>([]);
  const rain = useRef<(SVGLineElement | null)[]>([]);
  const floaters = useRef<(SVGGElement | null)[]>([]);
  const wakes = useRef<(SVGPathElement | null)[]>([]);
  const reflections = useRef<(SVGRectElement | null)[]>([]);
  const personBody = useRef<SVGGElement>(null);
  const carBob = useRef<SVGGElement>(null);
  const truckBob = useRef<SVGGElement>(null);
  const hazards = useRef<(SVGCircleElement | null)[]>([]);
  const gaugeMark = useRef<SVGGElement>(null);

  const props = useRef({ inches, current, person, car, truck });
  useLayoutEffect(() => {
    props.current = { inches, current, person, car, truck };
  });
  // The water rises from a dry street when the scene first appears.
  const level = useRef(reducedMotion ? inches : 0);
  const flow = useRef(current === 'moving' ? 1 : 0);

  const seeds = useMemo(
    () => ({
      streaks: Array.from({ length: 26 }, (_, i) => ({
        x: rand01(i * 5 + 1) * 1100,
        depth: rand01(i * 5 + 2),
        len: 24 + rand01(i * 5 + 3) * 50,
        speed: 0.7 + rand01(i * 5 + 4) * 0.7,
      })),
      rings: Array.from({ length: 12 }, (_, i) => ({
        x: 40 + rand01(i * 3 + 7) * 880,
        phase: rand01(i * 3 + 8),
        near: rand01(i * 3 + 9),
      })),
      rain: Array.from({ length: 70 }, (_, i) => ({
        x: rand01(i * 4 + 11) * 1000,
        y: rand01(i * 4 + 12) * 560,
        len: 12 + rand01(i * 4 + 13) * 16,
        speed: 0.8 + rand01(i * 4 + 14) * 0.5,
      })),
      floaters: Array.from({ length: 5 }, (_, i) => ({
        x: rand01(i * 2 + 31) * 1000,
        speed: 0.6 + rand01(i * 2 + 32) * 0.5,
      })),
    }),
    [],
  );

  const update = (dt: number, t: number) => {
    const p = props.current;
    const k = 1 - Math.exp(-dt * 2.4);
    level.current += (p.inches - level.current) * k;
    flow.current += ((p.current === 'moving' ? 1 : 0) - flow.current) * k;
    const animate = !reducedMotion;
    const tt = animate ? t : 0;
    const depthPx = (level.current / 12) * FT;
    const surface = STREET - depthPx;
    const wet = level.current > 0.3;
    const f = flow.current;

    // Surface: gentle ripples when still, a choppy downstream train when moving.
    const amp = wet ? 0.8 + f * 2.2 + Math.min(1.5, depthPx / 20) : 0;
    const wave = (x: number) =>
      Math.sin(x * 0.045 - tt * (1 + f * 5)) * amp +
      Math.sin(x * 0.11 - tt * (1.6 + f * 7)) * amp * 0.4;
    const pts: string[] = [];
    for (let x = -20; x <= 980; x += 12) pts.push(`${x},${(surface + wave(x)).toFixed(1)}`);
    water.current?.setAttribute(
      'd',
      wet ? `M${pts.join(' L')} L980 ${VIEW_H + 4} L-20 ${VIEW_H + 4} Z` : '',
    );
    sheen.current?.setAttribute('d', wet ? `M${pts.join(' L')}` : '');

    gaugeMark.current?.setAttribute('transform', `translate(0 ${surface.toFixed(1)})`);
    gaugeMark.current?.setAttribute('opacity', wet ? '1' : '0');

    // Current streaks inside the water, racing downstream.
    streaks.current.forEach((line, i) => {
      const s = seeds.streaks[i];
      if (!line || !s) return;
      const visible = wet && f > 0.05 && depthPx > 4;
      if (!visible) {
        line.setAttribute('opacity', '0');
        return;
      }
      const x = ((s.x + tt * 240 * s.speed) % 1120) - 80;
      const y = surface + 3 + s.depth * Math.max(2, Math.min(VIEW_H - surface - 6, depthPx + 70));
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('x2', (x + s.len).toFixed(1));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('y2', y.toFixed(1));
      line.setAttribute('opacity', (f * (0.35 - s.depth * 0.22)).toFixed(2));
    });

    // Rain rings on still water.
    rings.current.forEach((ring, i) => {
      const s = seeds.rings[i];
      if (!ring || !s) return;
      if (!wet || !animate) {
        ring.setAttribute('opacity', '0');
        return;
      }
      const phase = (tt * 0.9 + s.phase) % 1;
      const y = surface + 6 + s.near * 80;
      ring.setAttribute('cx', (s.x - f * ((tt * 120) % 400)).toFixed(1));
      ring.setAttribute('cy', y.toFixed(1));
      ring.setAttribute('rx', (2 + phase * 16).toFixed(1));
      ring.setAttribute('ry', (0.6 + phase * 3).toFixed(1));
      ring.setAttribute('opacity', ((1 - phase) * 0.5 * (1 - f)).toFixed(2));
    });

    // Leaves and sticks riding the current.
    floaters.current.forEach((g, i) => {
      const s = seeds.floaters[i];
      if (!g || !s) return;
      if (!wet || f < 0.05) {
        g.setAttribute('opacity', '0');
        return;
      }
      const x = ((s.x + tt * 180 * s.speed * f) % 1100) - 60;
      g.setAttribute('opacity', '0.9');
      g.setAttribute(
        'transform',
        `translate(${x.toFixed(1)} ${(surface + wave(x) + 1).toFixed(1)}) rotate(${(Math.sin(tt * 2 + i) * 12).toFixed(1)})`,
      );
    });

    // Water piles up on the upstream side of anything standing in the flow.
    const wakeAt = [
      { x: PERSON_X - 10, gone: p.person === 'swept' },
      { x: CAR.x - 2, gone: p.car === 'swept' || p.car === 'floating' },
      { x: TRUCK.x - 2, gone: p.truck === 'swept' },
    ];
    wakes.current.forEach((path, i) => {
      const w = wakeAt[i];
      if (!path || !w) return;
      if (!wet || w.gone || f < 0.05) {
        path.setAttribute('opacity', '0');
        return;
      }
      const h = 2 + f * Math.min(8, depthPx * 0.3) + (animate ? Math.sin(tt * 9 + i) * 1.2 : 0);
      path.setAttribute(
        'd',
        `M${w.x - 16} ${surface + 1} Q${w.x - 4} ${surface - h} ${w.x + 6} ${surface - h * 0.6} L${w.x + 6} ${surface + 3} Z`,
      );
      path.setAttribute('opacity', (0.75 * f).toFixed(2));
    });

    // Streetlight reflections shimmer on the water.
    reflections.current.forEach((r, i) => {
      if (!r) return;
      r.setAttribute('y', (surface + 2).toFixed(1));
      r.setAttribute('height', Math.max(0, VIEW_H - surface).toFixed(1));
      r.setAttribute(
        'opacity',
        wet ? (0.28 + (animate ? Math.sin(tt * 3 + i) * 0.06 : 0)).toFixed(2) : '0.12',
      );
    });

    // Rain.
    rain.current.forEach((line, i) => {
      const s = seeds.rain[i];
      if (!line || !s) return;
      const travel = tt * 640 * s.speed;
      const y = ((s.y + travel) % 600) - 40;
      const x = ((s.x + travel * 0.18) % 1000) - 20;
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('x2', (x + s.len * 0.18).toFixed(1));
      line.setAttribute('y2', (y + s.len).toFixed(1));
    });

    // Bodies: the person leans into moving water, floating vehicles bob.
    const lean =
      p.person === 'wading'
        ? f * Math.min(1, depthPx / 12) * (3 + (animate ? Math.sin(tt * 3.1) * 2 : 0))
        : 0;
    personBody.current?.setAttribute(
      'transform',
      `rotate(${(-lean).toFixed(2)} ${PERSON_X} ${STREET})`,
    );
    const bob = (amount: number, phase: number) =>
      animate ? Math.sin(tt * 1.8 + phase) * amount : 0;
    const carLift = p.car === 'floating' || p.car === 'swept' ? 5 + bob(2.5, 0) : 0;
    carBob.current?.setAttribute(
      'transform',
      `translate(0 ${(-carLift).toFixed(1)}) rotate(${(carLift ? bob(1.6, 1) : 0).toFixed(2)} ${CAR.x + CAR.w / 2} ${STREET})`,
    );
    const truckLift = p.truck === 'swept' ? 6 + bob(2.5, 2) : 0;
    truckBob.current?.setAttribute('transform', `translate(0 ${(-truckLift).toFixed(1)})`);
    const blink = p.car === 'stalled' || p.car === 'floating' || p.car === 'swept';
    const on = blink && (!animate || Math.floor(tt * 1.6) % 2 === 0);
    hazards.current.forEach((h) => h?.setAttribute('opacity', on ? '1' : '0'));
  };

  const updateRef = useRef(update);
  useLayoutEffect(() => {
    updateRef.current = update;
  });
  useFrame((dt, t) => updateRef.current(dt, t), inView && !reducedMotion);
  useEffect(() => {
    if (reducedMotion) updateRef.current(60, 0);
  }, [reducedMotion, inches, current, person, car, truck]);

  const lightsOn = car === 'dry' || car === 'wet';
  const truckLightsOn = truck !== 'swept';

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="fd-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0c1426" />
          <stop offset="0.6" stopColor="#1b2742" />
          <stop offset="1" stopColor="#34405a" />
        </linearGradient>
        <linearGradient id="fd-road" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2a2d33" />
          <stop offset="1" stopColor="#15171b" />
        </linearGradient>
        <linearGradient id="fd-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#7a6c50" stopOpacity="0.78" />
          <stop offset="0.12" stopColor="#5e533e" stopOpacity="0.84" />
          <stop offset="1" stopColor="#2b261d" stopOpacity="0.95" />
        </linearGradient>
        <radialGradient id="fd-lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd68a" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fd-cone" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffd68a" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffd68a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="fd-beam" x1="1" x2="0" y1="0" y2="0">
          <stop offset="0" stopColor="#f4f1df" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f4f1df" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="fd-reflect" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffd68a" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd68a" stopOpacity="0" />
        </linearGradient>
        <filter id="fd-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id="fd-soft" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>

      {/* Night sky and the houses across the street */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#fd-sky)" />
      <g filter="url(#fd-soft)" opacity="0.8">
        <ellipse cx="200" cy="60" rx="320" ry="70" fill="#10172a" />
        <ellipse cx="720" cy="40" rx="380" ry="80" fill="#10172a" />
      </g>
      {/* Houses across the street, a few windows lit */}
      {HOUSES.map((house, hi) => (
        <g key={house.x}>
          <path
            d={`M${house.x - 12} ${424 - house.h} L${house.x + house.w / 2} ${424 - house.h - 52} L${house.x + house.w + 12} ${424 - house.h} Z`}
            fill="#1c2233"
          />
          <rect x={house.x} y={424 - house.h} width={house.w} height={house.h} fill="#262d40" />
          {[0, 1].map((row) =>
            [0, 1, 2].map((col) => {
              const lit = (row * 3 + col + hi) % 3 !== 1;
              const x = house.x + 24 + col * ((house.w - 74) / 2);
              const y = 424 - house.h + 22 + row * (house.h / 2 - 6);
              return (
                <g key={`${row}-${col}`}>
                  {lit && (
                    <rect
                      x={x - 6}
                      y={y - 6}
                      width="38"
                      height="42"
                      fill="#f0b45e"
                      opacity="0.28"
                      filter="url(#fd-blur)"
                    />
                  )}
                  <rect
                    x={x}
                    y={y}
                    width="26"
                    height="30"
                    rx="1.5"
                    fill={lit ? '#e9b86a' : '#171c29'}
                    opacity={lit ? 0.85 : 1}
                  />
                  <path
                    d={`M${x + 13} ${y} V${y + 30} M${x} ${y + 15} H${x + 26}`}
                    stroke="#262d40"
                    strokeWidth="2"
                  />
                </g>
              );
            }),
          )}
        </g>
      ))}
      <g fill="#121827">
        <circle cx="330" cy="318" r="58" />
        <circle cx="294" cy="350" r="40" />
        <circle cx="690" cy="330" r="44" />
        <rect x="322" y="340" width="14" height="84" />
        <rect x="684" y="350" width="12" height="74" />
      </g>
      <rect
        x="0"
        y="380"
        width={VIEW_W}
        height="46"
        fill="#3a4660"
        opacity="0.3"
        filter="url(#fd-soft)"
      />
      <rect x="0" y="424" width={VIEW_W} height="16" fill="#3a3f48" />

      {/* Streetlights */}
      {LAMPS.map((x) => (
        <g key={x}>
          <path
            d={`M${x - 70} ${STREET} L${x - 8} 252 L${x + 8} 252 L${x + 70} ${STREET} Z`}
            fill="url(#fd-cone)"
          />
          <rect x={x - 3} y="250" width="6" height={STREET - 250} fill="#454b56" />
          <rect x={x - 14} y="244" width="28" height="8" rx="3" fill="#5a606c" />
          <ellipse cx={x} cy="254" rx="40" ry="26" fill="url(#fd-lamp)" />
          <ellipse cx={x} cy="253" rx="10" ry="4" fill="#fff1cf" />
        </g>
      ))}

      {/* Road */}
      <rect x="0" y={STREET} width={VIEW_W} height={VIEW_H - STREET} fill="url(#fd-road)" />
      <line x1="0" x2={VIEW_W} y1={STREET + 1} y2={STREET + 1} stroke="#5a5f68" strokeWidth="2" />
      <line
        x1="0"
        x2={VIEW_W}
        y1="492"
        y2="492"
        stroke="#c9b25a"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeDasharray="34 30"
      />

      {/* Road closed barricade */}
      <g>
        <rect x="34" y="402" width="5" height="38" fill="#c9ccd2" />
        <rect x="86" y="402" width="5" height="38" fill="#c9ccd2" />
        <rect x="26" y="388" width="74" height="18" rx="2" fill="#f2f2ee" />
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M${30 + i * 18} 406 L${40 + i * 18} 388 L${48 + i * 18} 388 L${38 + i * 18} 406 Z`}
            fill="#e8762b"
          />
        ))}
        <rect x="18" y="364" width="90" height="22" rx="3" fill="#f2f2ee" />
        <text x="63" y="379" fontSize="10" fontWeight="700" fill="#1a1d24" textAnchor="middle">
          ROAD CLOSED
        </text>
      </g>

      {/* Depth marker post, in feet */}
      <g>
        <rect x={GAUGE_X - 5} y={STREET - 3.3 * FT} width="10" height={3.3 * FT} fill="#eef0f2" />
        {Array.from({ length: 7 }, (_, i) => (
          <rect
            key={i}
            x={GAUGE_X - 5}
            y={STREET - (i / 2) * FT - 1}
            width={i % 2 === 0 ? 10 : 6}
            height="2"
            fill="#1d2430"
          />
        ))}
        {[1, 2, 3].map((ft) => (
          <text
            key={ft}
            x={GAUGE_X - 9}
            y={STREET - ft * FT + 4}
            fontSize="11"
            fontWeight="700"
            fill="#e6ebf2"
            textAnchor="end"
            className="num"
          >
            {ft}
          </text>
        ))}
        <text
          x={GAUGE_X}
          y={STREET - 3.3 * FT - 5}
          fontSize="10"
          fontWeight="600"
          fill="#c9d2de"
          textAnchor="middle"
        >
          ft
        </text>
      </g>

      {/* Pickup truck (front half in frame) */}
      <motion.g
        animate={
          truck === 'swept'
            ? { x: 520, rotate: 5, opacity: [1, 1, 0] }
            : { x: 0, rotate: 0, opacity: 1 }
        }
        transition={
          truck === 'swept'
            ? { duration: 4.2, ease: [0.45, 0, 0.6, 1], times: [0, 0.8, 1] }
            : RETURN
        }
        style={pivot(TRUCK.x + 160, STREET)}
      >
        <g ref={truckBob}>
          {truckLightsOn && (
            <path
              d={`M${TRUCK.x + 4} ${STREET - 52} L${TRUCK.x - 200} ${STREET - 70} L${TRUCK.x - 200} ${STREET - 6} Z`}
              fill="url(#fd-beam)"
            />
          )}
          <path
            d={`M${TRUCK.x} ${STREET - TRUCK.clearance} L${TRUCK.x} ${STREET - 70} Q${TRUCK.x + 4} ${STREET - 84} ${TRUCK.x + 30} ${STREET - 86} L${TRUCK.x + 104} ${STREET - 90} L${TRUCK.x + 132} ${STREET - 146} L${TRUCK.x + 236} ${STREET - 148} L${TRUCK.x + 244} ${STREET - 92} L${TRUCK.x + TRUCK.w} ${STREET - 92} L${TRUCK.x + TRUCK.w} ${STREET - TRUCK.clearance} Z`}
            fill="#5f7383"
          />
          <path
            d={`M${TRUCK.x + 116} ${STREET - 92} L${TRUCK.x + 138} ${STREET - 140} L${TRUCK.x + 184} ${STREET - 141} L${TRUCK.x + 184} ${STREET - 92} Z`}
            fill="#a9c2d6"
            opacity="0.85"
          />
          <path
            d={`M${TRUCK.x + 192} ${STREET - 92} L${TRUCK.x + 192} ${STREET - 141} L${TRUCK.x + 230} ${STREET - 142} L${TRUCK.x + 236} ${STREET - 92} Z`}
            fill="#a9c2d6"
            opacity="0.85"
          />
          <rect
            x={TRUCK.x}
            y={STREET - TRUCK.clearance - 10}
            width={TRUCK.w}
            height="10"
            fill="#4a5b68"
          />
          <rect x={TRUCK.x - 4} y={STREET - 46} width="10" height="20" rx="3" fill="#2f3a44" />
          <rect
            x={TRUCK.x + 2}
            y={STREET - 66}
            width="8"
            height="12"
            rx="2"
            fill={truckLightsOn ? '#fffbe6' : '#8a949c'}
          />
          {[TRUCK.x + 66, TRUCK.x + 340].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={STREET - TRUCK.wheelR} r={TRUCK.wheelR + 3} fill="#14161a" />
              <circle cx={cx} cy={STREET - TRUCK.wheelR} r={TRUCK.wheelR - 6} fill="#8a909a" />
            </g>
          ))}
        </g>
      </motion.g>

      {/* Car */}
      <motion.g
        animate={
          car === 'swept'
            ? { x: 820, rotate: -7, opacity: [1, 1, 0] }
            : { x: 0, rotate: 0, opacity: 1 }
        }
        transition={
          car === 'swept' ? { duration: 3.8, ease: [0.4, 0, 0.6, 1], times: [0, 0.82, 1] } : RETURN
        }
        style={pivot(CAR.x + CAR.w / 2, STREET)}
      >
        <g ref={carBob}>
          {lightsOn && (
            <path
              d={`M${CAR.x + 4} ${STREET - 38} L${CAR.x - 180} ${STREET - 56} L${CAR.x - 180} ${STREET - 2} Z`}
              fill="url(#fd-beam)"
            />
          )}
          <path
            d={`M${CAR.x} ${STREET - CAR.clearance} L${CAR.x + 2} ${STREET - 46} Q${CAR.x + 6} ${STREET - 56} ${CAR.x + 30} ${STREET - 60} L${CAR.x + 96} ${STREET - 64} L${CAR.x + 132} ${STREET - 106} Q${CAR.x + 140} ${STREET - 112} ${CAR.x + 154} ${STREET - 112} L${CAR.x + 236} ${STREET - 110} Q${CAR.x + 250} ${STREET - 108} ${CAR.x + 262} ${STREET - 96} L${CAR.x + 290} ${STREET - 66} L${CAR.x + 326} ${STREET - 60} Q${CAR.x + CAR.w} ${STREET - 56} ${CAR.x + CAR.w} ${STREET - 40} L${CAR.x + CAR.w} ${STREET - CAR.clearance} Z`}
            fill="#b5473b"
          />
          <path
            d={`M${CAR.x + 108} ${STREET - 64} L${CAR.x + 138} ${STREET - 102} L${CAR.x + 190} ${STREET - 104} L${CAR.x + 190} ${STREET - 64} Z`}
            fill="#a9c2d6"
            opacity="0.85"
          />
          <path
            d={`M${CAR.x + 198} ${STREET - 64} L${CAR.x + 198} ${STREET - 104} L${CAR.x + 236} ${STREET - 103} Q${CAR.x + 246} ${STREET - 101} ${CAR.x + 254} ${STREET - 92} L${CAR.x + 274} ${STREET - 64} Z`}
            fill="#a9c2d6"
            opacity="0.85"
          />
          <rect
            x={CAR.x + 4}
            y={STREET - CAR.clearance - 8}
            width={CAR.w - 8}
            height="8"
            fill="#8e352c"
          />
          <rect
            x={CAR.x}
            y={STREET - 50}
            width="12"
            height="9"
            rx="2"
            fill={lightsOn ? '#fffbe6' : '#9aa0a8'}
          />
          <rect x={CAR.x + CAR.w - 8} y={STREET - 50} width="8" height="10" rx="2" fill="#7a1f1a" />
          {[
            [CAR.x + 6, STREET - 36],
            [CAR.x + CAR.w - 6, STREET - 36],
          ].map(([cx, cy], i) => (
            <circle
              key={i}
              ref={(el) => {
                hazards.current[i] = el;
              }}
              cx={cx}
              cy={cy}
              r="5"
              fill="#ffb02e"
              opacity="0"
            />
          ))}
          {[CAR.x + 64, CAR.x + CAR.w - 66].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={STREET - CAR.wheelR} r={CAR.wheelR + 2} fill="#14161a" />
              <circle cx={cx} cy={STREET - CAR.wheelR} r={CAR.wheelR - 5} fill="#8a909a" />
            </g>
          ))}
        </g>
      </motion.g>

      {/* Person in a rain jacket */}
      <motion.g
        animate={
          person === 'swept'
            ? { x: 980, y: 20, rotate: 78, opacity: [1, 1, 0] }
            : { x: 0, y: 0, rotate: 0, opacity: 1 }
        }
        transition={
          person === 'swept' ? { duration: 3, ease: [0.4, 0, 0.7, 1], times: [0, 0.85, 1] } : RETURN
        }
        style={pivot(PERSON_X, STREET)}
      >
        <g ref={personBody}>
          <path
            d={`M${PERSON_X - 10} ${STREET} L${PERSON_X - 8} ${STREET - 62} L${PERSON_X - 1} ${STREET - 62} L${PERSON_X - 2} ${STREET} Z`}
            fill="#2b3446"
          />
          <path
            d={`M${PERSON_X + 2} ${STREET} L${PERSON_X + 1} ${STREET - 62} L${PERSON_X + 8} ${STREET - 62} L${PERSON_X + 10} ${STREET} Z`}
            fill="#26303f"
          />
          <path
            d={`M${PERSON_X - 14} ${STREET - 60} L${PERSON_X - 16} ${STREET - 104} Q${PERSON_X} ${STREET - 116} ${PERSON_X + 16} ${STREET - 104} L${PERSON_X + 14} ${STREET - 60} Z`}
            fill="#e3b23c"
          />
          <path
            d={`M${PERSON_X - 16} ${STREET - 100} L${PERSON_X - 22} ${STREET - 70}`}
            stroke="#d4a332"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d={`M${PERSON_X + 16} ${STREET - 100} L${PERSON_X + 22} ${STREET - 72}`}
            stroke="#d4a332"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx={PERSON_X} cy={STREET - 124} r="11" fill="#c99a78" />
          <path
            d={`M${PERSON_X - 13} ${STREET - 124} Q${PERSON_X} ${STREET - 146} ${PERSON_X + 13} ${STREET - 124} Z`}
            fill="#d4a332"
          />
        </g>
      </motion.g>

      {/* Light reflections, then the floodwater over everything it covers */}
      {LAMPS.map((x, i) => (
        <rect
          key={x}
          ref={(el) => {
            reflections.current[i] = el;
          }}
          x={x - 9}
          y={STREET}
          width="18"
          height="0"
          fill="url(#fd-reflect)"
          filter="url(#fd-blur)"
        />
      ))}
      <path ref={water} fill="url(#fd-water)" />
      <path ref={sheen} fill="none" stroke="#c9b68e" strokeOpacity="0.55" strokeWidth="1.6" />
      <g stroke="#d9c9a3" strokeWidth="1.4" strokeLinecap="round">
        {seeds.streaks.map((_, i) => (
          <line
            key={i}
            ref={(el) => {
              streaks.current[i] = el;
            }}
            opacity="0"
          />
        ))}
      </g>
      <g fill="none" stroke="#e2d6b8" strokeWidth="1">
        {seeds.rings.map((_, i) => (
          <ellipse
            key={i}
            ref={(el) => {
              rings.current[i] = el;
            }}
            opacity="0"
          />
        ))}
      </g>
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          ref={(el) => {
            wakes.current[i] = el;
          }}
          fill="#e8dcc0"
          opacity="0"
        />
      ))}
      {seeds.floaters.map((_, i) => (
        <g
          key={i}
          ref={(el) => {
            floaters.current[i] = el;
          }}
          opacity="0"
        >
          {i % 2 ? (
            <rect x="-14" y="-2" width="28" height="4" rx="2" fill="#5a4636" />
          ) : (
            <ellipse rx="6" ry="2.5" fill="#6d7a3e" />
          )}
        </g>
      ))}
      <g ref={gaugeMark} opacity="0">
        <path d={`M${GAUGE_X + 8} 0 L${GAUGE_X + 17} -5 L${GAUGE_X + 17} 5 Z`} fill="#f2f5f8" />
      </g>

      <g stroke="#b9c6d8" strokeWidth="1.1" strokeLinecap="round" opacity="0.35">
        {seeds.rain.map((_, i) => (
          <line
            key={i}
            ref={(el) => {
              rain.current[i] = el;
            }}
          />
        ))}
      </g>
    </svg>
  );
}

function rand01(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
